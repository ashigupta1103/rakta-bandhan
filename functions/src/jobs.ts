// Scheduled work, kept separate from the schedule itself (index.ts) so the
// emulator smoke test can run it directly.

import { DocumentData, DocumentReference, FieldValue, QueryDocumentSnapshot, Timestamp, Transaction } from 'firebase-admin/firestore';

import { db } from './app';
import { dueForReactivation, REQUEST_HOURS, stuckMatchAction } from './lifecycle';

const HOUR = 3600 * 1000;

export interface PushTarget {
  uid: string;
  token: string;
}

// Two writes per donor; keep every commit within 400 writes.
const PAGE = 200;
/** A safety stop: 50 pages is 10,000 donors in one run. */
const MAX_PAGES = 50;

/**
 * Switches donors whose rest period has ended back to available (private and
 * public docs) and clears the schedule, so a later manual switch-off isn't
 * overridden. Banned donors are skipped. `notify` receives the ones with a
 * push token. The app does the same when a donor opens it
 * (Backend.maybeReactivate); this covers donors who don't. Returns the count.
 */
export async function reactivateDueDonors(nowMs: number, notify: (targets: PushTarget[]) => Promise<unknown>): Promise<number> {
  let total = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const snap = await db
      .collection('donors')
      .where('is_available', '==', false)
      .where('is_banned', '==', false)
      .where('reactivation_scheduled_at', '<=', Timestamp.fromMillis(nowMs))
      .limit(PAGE)
      .get();
    const due = snap.docs.filter((d) => dueForReactivation(d.data(), nowMs));
    if (due.length === 0) break;

    const batch = db.batch();
    for (const doc of due) {
      batch.update(doc.ref, { is_available: true, reactivation_scheduled_at: FieldValue.delete() });
      batch.set(db.doc(`donors_public/${doc.id}`), { is_available: true, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    }
    await batch.commit();
    total += due.length;

    const targets = due.flatMap((d) => {
      const token = d.get('fcm_token');
      return typeof token === 'string' && token.length > 0 ? [{ uid: d.id, token }] : [];
    });
    if (targets.length > 0) await notify(targets);
    // A donor the check above skipped would match the query forever.
    if (snap.size < PAGE || due.length < snap.size) break;
  }
  return total;
}

/**
 * Inside [tx]: a matched request goes back to other donors (as
 * Backend.releaseMatch does), or is cancelled with [cancelReason], and the
 * donor's one-match lock is freed if it still points here. It reads, so call
 * it before any other write in the transaction. onRequestUpdated then resets
 * the window and the last match's state (startFreshMatch).
 */
export async function freeMatch(
  tx: Transaction,
  ref: DocumentReference,
  donorId: string | undefined,
  nowMs: number,
  cancelReason?: string,
): Promise<void> {
  const donorRef = donorId ? db.collection('donors').doc(donorId) : null;
  const donor = donorRef ? await tx.get(donorRef) : null;
  tx.update(ref, cancelReason
    ? { status: 'cancelled', cancel_reason: cancelReason, cancelled_at: FieldValue.serverTimestamp() }
    : {
        status: 'open',
        matched_donor_id: null,
        matched_donor_name: null,
        matched_donor_username: FieldValue.delete(),
        matched_at: null,
        released_at: FieldValue.serverTimestamp(),
        expires_at: Timestamp.fromMillis(nowMs + REQUEST_HOURS * HOUR),
        auto_released_at: FieldValue.serverTimestamp(),
      });
  if (donorRef && donor?.get('active_request_id') === ref.id) tx.update(donorRef, { active_request_id: null });
}

export type StuckNotice = 'nudge_donor' | 'nudge_requester' | 'released';
type Notify = (to: string, what: StuckNotice, requestId: string, req: DocumentData) => Promise<unknown>;
type Notice = [to: string | undefined, what: StuckNotice, req: DocumentData];

/**
 * Settles matches that went quiet (lifecycle.stuckMatchAction): nudges,
 * completes on one side's word after 48 h, or frees the donor after 24 h.
 * Each request is re-read in a transaction, so a confirmation that lands
 * meanwhile wins. Returns how many requests it changed.
 */
export async function settleQuietMatches(nowMs: number, notify: Notify): Promise<number> {
  let changed = 0;
  let cursor: QueryDocumentSnapshot | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    let query = db
      .collection('requests')
      .where('status', '==', 'matched')
      .where('matched_at', '<=', Timestamp.fromMillis(nowMs - 2 * HOUR))
      .orderBy('matched_at')
      .limit(PAGE);
    if (cursor) query = query.startAfter(cursor);
    const snap = await query.get();
    const results = await Promise.all(snap.docs.map((doc) => resolveStuckMatch(doc.ref, nowMs)));
    for (const [i, notices] of results.entries()) {
      if (notices === null) continue;
      changed++;
      for (const [to, what, req] of notices) if (to) await notify(to, what, snap.docs[i].id, req);
    }
    if (snap.size < PAGE) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return changed;
}

async function resolveStuckMatch(ref: DocumentReference, nowMs: number): Promise<Notice[] | null> {
  return db.runTransaction(async (tx) => {
    const req = (await tx.get(ref)).data();
    const action = req ? stuckMatchAction(req, nowMs) : null;
    if (!req || !action) return null;
    const donorId = req.matched_donor_id as string | undefined;
    const now = FieldValue.serverTimestamp();
    switch (action.kind) {
      case 'nudge':
        tx.update(ref, {
          ...(action.donor ? { nudged_donor_at: now } : {}),
          ...(action.requester ? { nudged_requester_at: now } : {}),
        });
        return [
          ...(action.donor ? [[donorId, 'nudge_donor', req] as Notice] : []),
          ...(action.requester ? [[req.requester_uid, 'nudge_requester', req] as Notice] : []),
        ];
      case 'complete':
        // onRequestUpdated's fulfilled branch applies the donor's rest period and record, and tells both.
        tx.update(ref, { status: 'fulfilled', fulfilled_at: now, auto_completed: action.side });
        return [];
      case 'cancel':
        // The matched→cancelled push already tells the donor.
        await freeMatch(tx, ref, donorId, nowMs, 'requester_gone');
        return [];
      case 'release':
        await freeMatch(tx, ref, donorId, nowMs);
        return [[donorId, 'released', req]];
    }
  });
}

/**
 * Critical requests still open 30 minutes after they were raised: every
 * admin with a push token hears once per request (`ops_alerted_at`).
 * Returns how many requests were alerted.
 */
export async function alertOpsOnCritical(
  nowMs: number,
  notify: (targets: PushTarget[], requestId: string, req: DocumentData) => Promise<unknown>,
): Promise<number> {
  const snap = await db
    .collection('requests')
    .where('status', '==', 'open')
    .where('urgency', '==', 'critical')
    .where('created_at', '<=', Timestamp.fromMillis(nowMs - 30 * 60 * 1000))
    .orderBy('created_at', 'desc')
    .limit(100)
    .get();
  const due = snap.docs.filter((d) => !d.get('ops_alerted_at'));
  if (due.length === 0) return 0;
  const admins = await db.collection('admins').get();
  const profiles = admins.empty ? [] : await db.getAll(...admins.docs.map((a) => db.collection('donors').doc(a.id)));
  const targets = profiles.flatMap((p) => {
    const token = p.get('fcm_token');
    return typeof token === 'string' && token.length > 0 ? [{ uid: p.id, token }] : [];
  });
  for (const doc of due) {
    // Marked first: an admin may miss a retry, but is never paged twice.
    await doc.ref.update({ ops_alerted_at: FieldValue.serverTimestamp() });
    if (targets.length > 0) await notify(targets, doc.id, doc.data());
  }
  return due.length;
}
