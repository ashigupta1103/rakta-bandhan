// Small pure decisions the Cloud Functions make, with no Firebase imports so
// they can be unit-tested directly.

/** What an update to a donor doc means for their sign-in account. */
export function banTransition(
  before: { is_banned?: unknown } | undefined,
  after: { is_banned?: unknown } | undefined,
): 'ban' | 'unban' | null {
  const was = before?.is_banned === true;
  const now = after?.is_banned === true;
  if (!was && now) return 'ban';
  if (was && !now) return 'unban';
  return null;
}

/** A resting donor whose rest period has ended and who can be made available again. */
export function dueForReactivation(
  donor: { is_available?: unknown; is_banned?: unknown; reactivation_scheduled_at?: { toMillis?: () => number } | null },
  nowMs: number,
): boolean {
  if (donor.is_banned === true || donor.is_available === true) return false;
  const until = donor.reactivation_scheduled_at?.toMillis?.();
  return typeof until === 'number' && until <= nowMs;
}

/** "2026-10" in India time, the month the impact counter belongs to. */
export function monthKey(nowMs: number): string {
  return new Date(nowMs + 5.5 * 3600 * 1000).toISOString().slice(0, 7);
}

/** The impact counter after one more completed donation; a new month starts again at 1. */
export function nextImpact(
  prev: { month_key?: unknown; donations_this_month?: unknown } | undefined,
  nowMs: number,
): { month_key: string; donations_this_month: number } {
  const month = monthKey(nowMs);
  const count = prev?.month_key === month && typeof prev.donations_this_month === 'number' ? prev.donations_this_month : 0;
  return { month_key: month, donations_this_month: count + 1 };
}

/** A callable is refused when enforcement is on, it isn't the emulator, and the request carries no valid App Check token. */
export function appCheckRefused(enforce: boolean, emulator: boolean, hasValidToken: boolean): boolean {
  return enforce && !emulator && !hasValidToken;
}

// ──────────────────────────────────────────────────────── Requests

type Stamp = { toMillis?: () => number } | null | undefined;
const millis = (t: unknown): number | null =>
  typeof (t as { toMillis?: unknown } | null)?.toMillis === 'function' ? (t as { toMillis: () => number }).toMillis() : null;

const HOUR = 3600 * 1000;
/** An unanswered request stays open this long (Backend.requestExpiryHours). */
export const REQUEST_HOURS = 6;
export const MAX_ACTIVE_REQUESTS = 2;
export const MAX_REQUESTS_PER_DAY = 5;

/** 22:00–07:00 in India, when a routine request alert should not make a sound. */
export function isQuietHourIST(ms: number): boolean {
  const hour = new Date(ms + 5.5 * HOUR).getUTCHours();
  return hour >= 22 || hour < 7;
}

/** A donor who should hear about [req]: not the requester, free, reachable, rested, and opted in. */
export function eligibleDonor(
  uid: string,
  d: { [k: string]: unknown; reactivation_scheduled_at?: Stamp },
  req: { requester_uid?: unknown; urgency?: unknown },
  now: number,
): boolean {
  if (uid === req.requester_uid) return false;
  if (d.is_banned === true || d.active_request_id) return false;
  if (typeof d.fcm_token !== 'string' || d.fcm_token.length === 0) return false;
  // request_alerts: missing or 'all' = everything, 'urgent' = urgent/critical only, 'off' = none.
  if (d.request_alerts === 'off') return false;
  if (d.request_alerts === 'urgent' && req.urgency !== 'urgent' && req.urgency !== 'critical') return false;
  const until = millis(d.reactivation_scheduled_at);
  if (until !== null && until > now) return false;
  return typeof d.lat === 'number' && typeof d.lng === 'number';
}

export interface RecentRequest {
  id: string;
  status?: unknown;
  cancel_reason?: unknown;
  created_at?: Stamp;
}

/**
 * Why a new request is refused: the requester already has 2 live ones, or
 * raised 5 in the last 24 hours. Only requests raised before this one count
 * (so two raised together can't cancel each other), and ones this limit
 * already cancelled don't (so a refused retry doesn't extend the wait).
 */
export function requestLimit(id: string, createdMs: number, recent: RecentRequest[]): 'active' | 'daily' | null {
  const earlier = recent.filter((r) => {
    const t = millis(r.created_at);
    return r.id !== id && r.cancel_reason !== 'limit' && t !== null
      && t > createdMs - 24 * HOUR && (t < createdMs || (t === createdMs && r.id < id));
  });
  if (earlier.filter((r) => r.status === 'open' || r.status === 'matched').length >= MAX_ACTIVE_REQUESTS) return 'active';
  if (earlier.length >= MAX_REQUESTS_PER_DAY) return 'daily';
  return null;
}

/**
 * An open request whose time is really up. `expires_at` is written by the
 * phone, so it also has to be 6 hours since the server-stamped creation (or
 * release): a skewed clock can't close a request early.
 */
export function expiryDue(
  req: { status?: unknown; expires_at?: Stamp; released_at?: Stamp; created_at?: Stamp },
  nowMs: number,
): boolean {
  const expires = millis(req.expires_at);
  const since = millis(req.released_at) ?? millis(req.created_at);
  return req.status === 'open' && expires !== null && expires < nowMs && (since === null || since + REQUEST_HOURS * HOUR <= nowMs);
}

export type StuckAction =
  | { kind: 'complete'; side: 'donor_only' | 'requester_only' }
  | { kind: 'release' }
  | { kind: 'cancel' }
  | { kind: 'nudge'; donor: boolean; requester: boolean }
  | null;

/**
 * What to do with a match that has gone quiet: one side confirmed 48 h ago →
 * complete it; nobody confirmed in 24 h → free the donor (reopen, or cancel
 * if the requester deleted their account); otherwise a single nudge to the
 * donor after 2 h and to the requester after 4 h with no messages.
 */
export function stuckMatchAction(req: { [k: string]: unknown }, nowMs: number): StuckAction {
  if (req.status !== 'matched') return null;
  const matched = millis(req.matched_at);
  if (matched === null) return null;
  const donorAt = millis(req.donor_confirmed_at);
  const requesterAt = millis(req.requester_confirmed_at);
  const confirmedAt = donorAt ?? requesterAt;
  if ((donorAt === null) !== (requesterAt === null) && nowMs - confirmedAt! >= 48 * HOUR) {
    return { kind: 'complete', side: donorAt !== null ? 'donor_only' : 'requester_only' };
  }
  if (confirmedAt === null && nowMs - matched >= 24 * HOUR) {
    return { kind: req.requester_deleted === true ? 'cancel' : 'release' };
  }
  // A blocked chat or a deleted account has nobody to nudge; the 24 h release covers it.
  const live = !req.chat_closed_by && req.requester_deleted !== true && req.matched_donor_deleted !== true;
  const donor = live && confirmedAt === null && nowMs - matched >= 2 * HOUR && !req.nudged_donor_at;
  const requester = live && confirmedAt === null && nowMs - matched >= 4 * HOUR && !req.last_message && !req.nudged_requester_at;
  return donor || requester ? { kind: 'nudge', donor, requester } : null;
}
