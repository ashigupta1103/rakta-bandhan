/**
 * useFirebaseData — Firestore hooks + admin actions for the dashboard.
 *
 * Everything here talks to Firestore directly. This project runs on the
 * Firebase Spark (free) plan — no Cloud Functions are deployed — so there
 * is no adminGetDashboardStats/adminVerifyDonor/etc. to call. Stats are
 * computed client-side from live collection data, and admin actions are
 * plain Firestore writes gated by firestore.rules' isAdmin() check (see
 * backend/BACKEND_REFERENCE.md for the full architecture note).
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  where,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  writeBatch,
  deleteField,
  getCountFromServer,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type DocumentData,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { deleteMedia, deleteIdProof } from '../lib/edge';
import { donorsQuery } from '../lib/adminQueries';
import { usePagedCollection } from './usePagedCollection';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Donor extends DocumentData {
  id: string;
  name: string;
  username?: string;
  phone: string;
  blood_group: string;
  is_verified: boolean;
  is_available: boolean;
  is_banned?: boolean;
  geohash: string;
  lat: number;
  lng: number;
  last_donation_date?: { toDate: () => Date } | null;
  reactivation_scheduled_at?: { toDate: () => Date } | null;
  created_at?: { toDate: () => Date };
}

export interface BloodRequest extends DocumentData {
  id: string;
  requester_uid: string;
  hospital_id?: string;
  location_label?: string;
  blood_group: string;
  units_needed: number;
  urgency: 'critical' | 'urgent' | 'normal';
  status: 'open' | 'matched' | 'fulfilled' | 'expired' | 'cancelled';
  lat: number;
  lng: number;
  matched_donor_id?: string;
  matched_donor_name?: string;
  matched_at?: { toDate: () => Date };
  fulfilled_at?: { toDate: () => Date };
  created_at?: { toDate: () => Date };
  expires_at?: { toDate: () => Date };
  /** Set by resolveStuckMatches when only one side confirmed within 48 h. */
  auto_completed?: 'donor_only' | 'requester_only';
  /** Why a request was closed without a donation: 'limit' | 'banned' | 'admin' | 'requester_gone'. */
  cancel_reason?: string;
}

export interface Hospital extends DocumentData {
  id: string;
  name: string;
  address: string;
  city?: string;
  state?: string;
  lat?: number;
  lng?: number;
  contact_phone: string;
  contact_email?: string;
  verified: boolean;
  created_at?: { toDate: () => Date };
}

export interface AuditEntry extends DocumentData {
  id: string;
  action: string;
  performed_by?: string;
  target_uid?: string;
  target_name?: string;
  reason?: string;
  at?: { toDate: () => Date };
}

/** Triage state on both inbox collections. A doc with no `status` is new. */
export type InboxStatus = 'new' | 'in_progress' | 'resolved';

export const INBOX_STATUSES: InboxStatus[] = ['new', 'in_progress', 'resolved'];

export const INBOX_STATUS_LABELS: Record<InboxStatus, string> = {
  new: 'New',
  in_progress: 'In progress',
  resolved: 'Resolved',
};

export interface IssueReport extends DocumentData {
  id: string;
  reporter_uid: string;
  reason: string;
  details?: string;
  status?: InboxStatus;
  admin_note?: string;
  created_at?: { toDate: () => Date };
}

export interface PartnershipInquiry extends DocumentData {
  id: string;
  requester_uid: string;
  org_name: string;
  contact_name: string;
  work_email: string;
  interest: string;
  message?: string;
  status?: InboxStatus;
  admin_note?: string;
  created_at?: { toDate: () => Date };
}

/** Chat/call abuse report (ChatService.report) — admin can update the
 * triage status but never delete one; the rules keep it a permanent
 * record regardless of outcome. */
export interface AbuseReport extends DocumentData {
  id: string;
  reporter_uid: string;
  reported_uid: string;
  request_id: string;
  /** 'story' (community post), 'request' (an open request from the feed), else a chat/call report. */
  kind?: string;
  /** Set when a community post (not a chat) was reported. */
  story_id?: string;
  reason: string;
  details?: string;
  status?: InboxStatus;
  admin_note?: string;
  created_at?: { toDate: () => Date };
}

export interface CommunityStory extends DocumentData {
  id: string;
  author_uid: string;
  author_username?: string;
  /** Legacy: new posts carry only the username. */
  author_name?: string;
  topic?: string;
  body: string;
  is_hidden?: boolean;
  created_at?: { toDate: () => Date };
}

/** How a post's author is shown: @username, the legacy name, or a placeholder. */
export function storyAuthor(s: CommunityStory): string {
  return s.author_username ? `@${s.author_username}` : s.author_name || 'A donor';
}

export interface Announcement extends DocumentData {
  id: string;
  title: string;
  body: string;
  created_at?: { toDate: () => Date };
}

export interface Testimonial extends DocumentData {
  id: string;
  quote: string;
  /** Internal only: the app shows `username`, never the registered name. */
  name: string;
  username?: string | null;
  role?: string;
  created_at?: { toDate: () => Date };
}

/** A member's own testimonial, waiting in the private review queue. */
export interface TestimonialSubmission extends DocumentData {
  id: string;
  author_uid: string;
  name: string;
  username?: string | null;
  quote: string;
  role?: string;
  consent_to_publish?: boolean;
  created_at?: { toDate: () => Date };
}

export interface DashboardStats {
  totalDonors: number;
  verifiedDonors: number;
  availableDonors: number;
  bannedUsers: number;
  totalRequests: number;
  openRequests: number;
  matchedRequests: number;
  fulfilledRequests: number;
  expiredRequests: number;
  cancelledRequests: number;
  totalHospitals: number;
  verifiedHospitals: number;
  totalDonations: number;
  donationsThisMonth: number;
  fulfillmentRate: number;
  avgResponseTimeMinutes: number;
  recentRequests: BloodRequest[];
  recentDonors: Donor[];
}

// ─── Real-time collection hooks ───────────────────────────────────────────────

/** Live donor list (all donors, newest first) */
export function useDonors(bloodGroupFilter?: string, verifiedOnly?: boolean, search = '', pending = false) {
  const base = useMemo(() => donorsQuery(bloodGroupFilter, verifiedOnly, search, pending), [bloodGroupFilter, verifiedOnly, search, pending]);
  const { items, ...page } = usePagedCollection<Donor>(base);
  return { donors: items, ...page };
}

/** Live blood requests (newest first) */
export function useRequests(statusFilter?: string) {
  const base = useMemo(() => query(collection(db, 'requests'),
    ...(statusFilter && statusFilter !== 'all' ? [where('status', '==', statusFilter)] : []), orderBy('created_at', 'desc')), [statusFilter]);
  const { items, ...page } = usePagedCollection<BloodRequest>(base);
  return { requests: items, ...page };
}

/** Live hospital list */
export function useHospitals() {
  const base = useMemo(() => query(collection(db, 'hospitals'), orderBy('created_at', 'desc')), []);
  const { items, ...page } = usePagedCollection<Hospital>(base);
  return { hospitals: items, ...page };
}

/**
 * Live "donation history" — derived from fulfilled requests rather than
 * the dormant /donation_history collection (that was written by the
 * completion flow). Donors self-report on the app, so
 * a fulfilled request *is* the donation record on Spark.
 */
export function useDonationHistory() {
  const { requests, ...page } = useRequests('fulfilled');
  const donations = useMemo(
    () =>
      [...requests].sort((a, b) => {
        const at = a.fulfilled_at?.toDate?.().getTime() ?? 0;
        const bt = b.fulfilled_at?.toDate?.().getTime() ?? 0;
        return bt - at;
      }),
    [requests]
  );
  return { donations, ...page };
}

/**
 * Live admin audit log (most recent 100) — `audit_log`, the same
 * collection the Flutter app's admin console writes to (backend.dart's
 * _logAdminAction). Ordered by `at`, the one timestamp field every
 * entry from either client always sets.
 */
export function useAuditLog() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'audit_log'), orderBy('at', 'desc'), limit(100));
    const unsub = onSnapshot(q, (snapshot) => {
      setEntries(snapshot.docs.map((d) => ({ ...d.data(), id: d.id } as AuditEntry)));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  return { entries, loading };
}

/**
 * One generic live-collection hook for the five newest-first collections the
 * Inbox and Content pages read. They differ only in name and shape, so a
 * hook each would be five copies of the same six lines.
 */
function useCollection<T>(name: string, max = 100) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, name), orderBy('created_at', 'desc'), limit(max));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
      setItems(snapshot.docs.map((d) => ({ ...d.data(), id: d.id } as T)));
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [name, max]);

  return { items, loading };
}

/** "Report an issue" submissions (Help & support in the app). */
export function useIssueReports() {
  const { items, loading } = useCollection<IssueReport>('issue_reports');
  return { reports: items, loading };
}

/** "Start a conversation" submissions (Corporate partnerships in the app). */
export function usePartnershipInquiries() {
  const { items, loading } = useCollection<PartnershipInquiry>('partnership_inquiries');
  return { inquiries: items, loading };
}

/** Chat/call abuse reports (ChatService.report) — the one inbox the
 * chat/calls branch didn't wire into either admin console. */
export function useAbuseReports() {
  const { items, loading } = useCollection<AbuseReport>('reports');
  return { reports: items, loading };
}

/** Member-posted Community stories — admin moderates (hide or delete). */
export function useCommunityStories() {
  const { items, loading } = useCollection<CommunityStory>('community_stories');
  return { stories: items, loading };
}

/** Community → What's New. Admin-authored; no user-write path exists. */
export function useAnnouncements() {
  const { items, loading } = useCollection<Announcement>('announcements');
  return { announcements: items, loading };
}

/** More → Testimonials. Curated quotes, admin-write-only per rules. */
export function useTestimonials() {
  const { items, loading } = useCollection<Testimonial>('testimonials');
  return { testimonials: items, loading };
}

/** Members' own testimonials awaiting approval — private, admin read only. */
export function useTestimonialSubmissions() {
  const { items, loading } = useCollection<TestimonialSubmission>('testimonial_submissions');
  return { submissions: items, loading };
}

/** The owner's switches in `config/features`; a missing flag means off. */
export interface FeatureFlags {
  email_verified_required?: boolean;
  phone_required?: boolean;
  server_jobs?: boolean;
  updated_at?: { toDate: () => Date };
  updated_by?: string;
}

export function useFeatureFlags() {
  const [flags, setFlags] = useState<FeatureFlags>({});
  const [loading, setLoading] = useState(true);
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'config', 'features'),
        (snap) => {
          setFlags((snap.data() as FeatureFlags | undefined) ?? {});
          setLoading(false);
        },
        () => setLoading(false)
      ),
    []
  );
  return { flags, loading };
}

/** The thread behind a chat report (admins may read any request's messages). */
export async function fetchConversation(requestId: string) {
  const snap = await getDocs(
    query(collection(db, 'requests', requestId, 'messages'), orderBy('sent_at', 'asc'), limit(200))
  );
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as DocumentData & { id: string });
}

/** The community post behind a post report; null once it has been deleted. */
export async function fetchStory(storyId: string) {
  const snap = await getDoc(doc(db, 'community_stories', storyId));
  return snap.exists() ? ({ ...snap.data(), id: snap.id } as CommunityStory) : null;
}

export async function fetchRequest(requestId: string) {
  const snap = await getDoc(doc(db, 'requests', requestId));
  return snap.exists() ? ({ ...snap.data(), id: snap.id } as DocumentData & { id: string }) : null;
}

/**
 * Registered members a broadcast reaches: the FCM topic is every signed-in
 * phone (or one blood group's), available or not. count() costs ~1 read per
 * 1,000 donors instead of downloading them.
 */
export async function countBroadcastAudience(bloodGroup?: string) {
  let q = query(collection(db, 'donors_public'));
  if (bloodGroup) q = query(q, where('blood_group', '==', bloodGroup));
  return (await getCountFromServer(q)).data().count;
}

/** Everything still waiting on an admin; drives the sidebar badges. */
export function usePendingCounts() {
  const { reports } = useIssueReports();
  const { inquiries } = usePartnershipInquiries();
  const { reports: abuse } = useAbuseReports();
  const { submissions } = useTestimonialSubmissions();
  const open = (items: { status?: string }[]) => items.filter((i) => i.status !== 'resolved').length;
  return { inbox: open(reports) + open(inquiries) + open(abuse), testimonials: submissions.length };
}

const senderCache = new Map<string, Promise<string>>();

/** "Name · @username" for a uid, read once per session from donors_public. */
export function useSender(uid?: string) {
  const [label, setLabel] = useState('');
  useEffect(() => {
    if (!uid) return;
    let live = true;
    if (!senderCache.has(uid)) {
      senderCache.set(
        uid,
        getDoc(doc(db, 'donors_public', uid))
          .then((snap) => {
            const d = snap.data();
            return d?.name ? `${d.name}${d.username ? ` · @${d.username}` : ''}` : 'Unknown member';
          })
          .catch(() => {
            senderCache.delete(uid);
            return 'Unknown member';
          })
      );
    }
    senderCache.get(uid)!.then((value) => live && setLabel(value));
    return () => {
      live = false;
    };
  }, [uid]);
  return label;
}

/** "@Raj_K " -> "raj_k": the form the app stores and shows; empty means none. */
const cleanUsername = (value?: string | null) => (value ?? '').trim().replace(/^@/, '').toLowerCase() || null;

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * The `public_stats/impact` counter behind Community → Impact. Reads 0 for a
 * stale month rather than last month's figure — same rule the Flutter client
 * applies in Backend.impactThisMonthStream.
 */
export function useImpactCounter() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'public_stats', 'impact'), (snap) => {
      const data = snap.data();
      if (!data || data.month_key !== currentMonthKey()) {
        setCount(0);
        return;
      }
      setCount(Number(data.donations_this_month ?? 0));
    });
    return () => unsub();
  }, []);

  return { count };
}

// ─── Client-computed dashboard stats (no Cloud Function) ─────────────────────

export function useDashboardStats() {
  const { donors, loading: donorsLoading } = useDonors();
  const { requests, loading: requestsLoading } = useRequests();
  const { hospitals, loading: hospitalsLoading } = useHospitals();
  const [totals, setTotals] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
    const donorsBase = collection(db, 'donors'), requestsBase = collection(db, 'requests'), hospitalsBase = collection(db, 'hospitals');
    const counts = {
      totalDonors: query(donorsBase), verifiedDonors: query(donorsBase, where('is_verified', '==', true)),
      availableDonors: query(donorsBase, where('is_available', '==', true), where('is_banned', '==', false)),
      bannedUsers: query(donorsBase, where('is_banned', '==', true)), totalRequests: query(requestsBase),
      openRequests: query(requestsBase, where('status', '==', 'open')), matchedRequests: query(requestsBase, where('status', '==', 'matched')),
      fulfilledRequests: query(requestsBase, where('status', '==', 'fulfilled')), expiredRequests: query(requestsBase, where('status', '==', 'expired')),
      cancelledRequests: query(requestsBase, where('status', '==', 'cancelled')), totalHospitals: query(hospitalsBase),
      verifiedHospitals: query(hospitalsBase, where('verified', '==', true)),
      donationsThisMonth: query(requestsBase, where('status', '==', 'fulfilled'), where('fulfilled_at', '>=', start)),
    };
    Promise.all(Object.entries(counts).map(async ([key, q]) => [key, (await getCountFromServer(q)).data().count] as const))
      .then((entries) => { if (active) { setTotals(Object.fromEntries(entries)); setError(null); } })
      .catch(() => { if (active) setError('Could not load totals. Check your access, connection and indexes.'); });
    return () => { active = false; };
  }, [donors, requests, hospitals]);
  const loading = donorsLoading || requestsLoading || hospitalsLoading || (totals === null && error === null);

  const stats = useMemo<DashboardStats>(() => {
    const withResponseTime = requests.filter((r) => r.matched_at && r.created_at);
    const avgResponseTimeMinutes = withResponseTime.length
      ? Math.round(
          withResponseTime.reduce((sum, r) => {
            const created = r.created_at!.toDate().getTime();
            const matched = r.matched_at!.toDate().getTime();
            return sum + (matched - created) / 60000;
          }, 0) / withResponseTime.length
        )
      : 0;

    const totalRequests = totals?.totalRequests ?? 0;
    const fulfillmentRate = totalRequests
      ? Math.round(((totals?.fulfilledRequests ?? 0) / totalRequests) * 100)
      : 0;

    return {
      totalDonors: totals?.totalDonors ?? 0,
      verifiedDonors: totals?.verifiedDonors ?? 0,
      availableDonors: totals?.availableDonors ?? 0,
      bannedUsers: totals?.bannedUsers ?? 0,
      totalRequests,
      openRequests: totals?.openRequests ?? 0,
      matchedRequests: totals?.matchedRequests ?? 0,
      fulfilledRequests: totals?.fulfilledRequests ?? 0,
      expiredRequests: totals?.expiredRequests ?? 0,
      cancelledRequests: totals?.cancelledRequests ?? 0,
      totalHospitals: totals?.totalHospitals ?? 0,
      verifiedHospitals: totals?.verifiedHospitals ?? 0,
      totalDonations: totals?.fulfilledRequests ?? 0,
      donationsThisMonth: totals?.donationsThisMonth ?? 0,
      fulfillmentRate,
      avgResponseTimeMinutes,
      recentRequests: requests.slice(0, 6),
      recentDonors: donors.slice(0, 6),
    };
  }, [donors, requests, totals]);

  return { stats, loading, error };
}

// ─── Client-computed analytics (no Cloud Function) ────────────────────────────

const PERIOD_DAYS: Record<'7d' | '30d' | '90d' | '12m', number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '12m': 365,
};

export function useAnalytics(period: '7d' | '30d' | '90d' | '12m' = '30d') {
  const { donors, loading: donorsLoading } = useDonors();
  const { requests, loading: requestsLoading } = useRequests();
  const { hospitals } = useHospitals();
  const loading = donorsLoading || requestsLoading;

  const data = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - PERIOD_DAYS[period]);
    const inPeriod = requests.filter((r) => (r.created_at?.toDate().getTime() ?? 0) >= cutoff.getTime());

    const bloodGroupDistribution = Object.entries(
      donors.reduce<Record<string, number>>((acc, d) => {
        acc[d.blood_group] = (acc[d.blood_group] || 0) + 1;
        return acc;
      }, {})
    ).map(([group, count]) => ({ group, count }));

    const urgencyGroups: Record<string, { total: number; fulfilled: number }> = {};
    for (const r of inPeriod) {
      const key = r.urgency || 'normal';
      urgencyGroups[key] ??= { total: 0, fulfilled: 0 };
      urgencyGroups[key].total++;
      if (r.status === 'fulfilled') urgencyGroups[key].fulfilled++;
    }
    const fulfillmentRateByUrgency = Object.entries(urgencyGroups).map(([urgency, v]) => ({
      urgency,
      total: v.total,
      fulfilled: v.fulfilled,
      rate: v.total ? Math.round((v.fulfilled / v.total) * 100) : 0,
    }));

    const dayGroups: Record<string, { total: number; fulfilled: number }> = {};
    for (const r of inPeriod) {
      const d = r.created_at?.toDate();
      if (!d) continue;
      const key = d.toISOString().slice(0, 10);
      dayGroups[key] ??= { total: 0, fulfilled: 0 };
      dayGroups[key].total++;
      if (r.status === 'fulfilled') dayGroups[key].fulfilled++;
    }
    const requestsByDay = Object.entries(dayGroups)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({ date, ...v }));

    const hospitalNameById = new Map(hospitals.map((h) => [h.id, h.name]));
    const hospitalGroups: Record<string, number> = {};
    for (const r of inPeriod) {
      if (!r.hospital_id) continue;
      hospitalGroups[r.hospital_id] = (hospitalGroups[r.hospital_id] || 0) + 1;
    }
    const topHospitals = Object.entries(hospitalGroups)
      .map(([id, requestCount]) => ({ name: hospitalNameById.get(id) || id, requestCount }))
      .sort((a, b) => b.requestCount - a.requestCount)
      .slice(0, 8);

    return {
      generatedAt: new Date().toISOString(),
      bloodGroupDistribution,
      fulfillmentRateByUrgency,
      requestsByDay,
      topHospitals,
    };
  }, [donors, requests, hospitals, period]);

  return { data, loading, error: null as string | null };
}

// ─── Admin actions (direct Firestore writes, audit-logged) ───────────────────

/**
 * Writes both the Flutter admin console's canonical fields (actor_uid,
 * action, target, at) and this dashboard's richer display fields
 * (performed_by, target_uid, target_name, reason, timestamp) into the
 * SAME `audit_log` doc — either client can read the collection and get
 * a sensible result, since Firestore doesn't enforce a fixed schema.
 */
async function logAudit(action: string, target: { uid?: string; name?: string }, reason?: string) {
  const performedBy = auth.currentUser?.email || auth.currentUser?.uid || 'admin';
  const targetLabel = [target.name, target.uid].filter(Boolean).join(' — ') || null;
  await addDoc(collection(db, 'audit_log'), {
    actor_uid: auth.currentUser?.uid || 'admin',
    action,
    target: targetLabel,
    at: serverTimestamp(),
    performed_by: performedBy,
    target_uid: target.uid || null,
    target_name: target.name || null,
    reason: reason || null,
    timestamp: serverTimestamp(),
  });
}

export function useAdminActions() {
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setActionLoading(true);
    setActionError(null);
    try {
      return await fn();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Action failed';
      setActionError(msg);
      throw e;
    } finally {
      setActionLoading(false);
    }
  }, []);

  const verifyDonor = (donorId: string, isVerified: boolean, donorName?: string) =>
    run(async () => {
      const batch = writeBatch(db);
      if (isVerified) {
        await deleteIdProof(donorId);
        // Checked IDs aren't kept — same rule as the app's adminVerifyDonor.
        batch.delete(doc(db, 'donors', donorId, 'private', 'id_proof'));
        batch.update(doc(db, 'donors', donorId), {
          is_verified: true,
          has_id_proof: false,
          id_proof_checked_at: serverTimestamp(),
          id_proof_base64: deleteField(),
          id_proof_content_type: deleteField(),
        });
      } else {
        batch.update(doc(db, 'donors', donorId), { is_verified: false });
      }
      batch.update(doc(db, 'donors_public', donorId), {
        is_verified: isVerified,
        updated_at: serverTimestamp(),
      });
      await batch.commit();
      await logAudit(isVerified ? 'VERIFY_DONOR' : 'UNVERIFY_DONOR', { uid: donorId, name: donorName });
    });

  const toggleAvailability = (donorId: string, isAvailable: boolean, donorName?: string) =>
    run(async () => {
      const batch = writeBatch(db);
      batch.update(doc(db, 'donors', donorId), { is_available: isAvailable });
      batch.update(doc(db, 'donors_public', donorId), {
        is_available: isAvailable,
        updated_at: serverTimestamp(),
      });
      await batch.commit();
      await logAudit(isAvailable ? 'ACTIVATE_DONOR' : 'DEACTIVATE_DONOR', { uid: donorId, name: donorName });
    });

  const banUser = (donorId: string, isBanned: boolean, donorName?: string, reason?: string) =>
    run(async () => {
      const batch = writeBatch(db);
      batch.update(doc(db, 'donors', donorId), {
        is_banned: isBanned,
        ...(isBanned ? { is_available: false } : {}),
      });
      batch.update(doc(db, 'donors_public', donorId), {
        ...(isBanned ? { is_available: false } : {}),
        updated_at: serverTimestamp(),
      });
      await batch.commit();
      await logAudit(isBanned ? 'BAN_USER' : 'UNBAN_USER', { uid: donorId, name: donorName }, reason);
    });

  /**
   * Removes a donor's Firestore profile (`donors` + `donors_public`). The
   * underlying Firebase Auth account is untouched — deleting or disabling
   * another user's Auth account needs the Admin SDK, which is Blaze-only.
   * `banUser` (is_banned) is the real access-lock on Spark; use this when
   * the record itself, not just access, needs to go (spam, duplicates,
   * a takedown request).
   */
  const deleteDonor = (donorId: string, name?: string) =>
    run(async () => {
      await deleteIdProof(donorId);
      const username = (await getDoc(doc(db, 'donors', donorId))).data()?.username;
      const batch = writeBatch(db);
      if (typeof username === 'string' && (await getDoc(doc(db, 'usernames', username))).data()?.uid === donorId) batch.delete(doc(db, 'usernames', username));
      batch.delete(doc(db, 'donors', donorId, 'private', 'id_proof'));
      batch.delete(doc(db, 'donors_public', donorId));
      batch.delete(doc(db, 'donors', donorId));
      await batch.commit();
      await logAudit('DELETE_DONOR', { uid: donorId, name });
    });

  /** Closes a reported or stuck request; the requester sees it as closed by the team. */
  const cancelRequest = (requestId: string) =>
    run(async () => {
      await updateDoc(doc(db, 'requests', requestId), {
        status: 'cancelled',
        cancel_reason: 'admin',
        cancelled_at: serverTimestamp(),
      });
      await logAudit('CANCEL_REQUEST', { uid: requestId });
    });

  /** Removes a request outright — spam, duplicate or test postings. */
  const deleteRequest = (requestId: string) =>
    run(async () => {
      await deleteDoc(doc(db, 'requests', requestId));
      await logAudit('DELETE_REQUEST', { uid: requestId });
    });

  const createHospital = (fields: Record<string, unknown>) =>
    run(async () => {
      const ref = await addDoc(collection(db, 'hospitals'), {
        ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
        verified: false,
        created_at: serverTimestamp(),
      });
      await logAudit('CREATE_HOSPITAL', { uid: ref.id, name: fields.name as string });
    });

  /** Edits a hospital; a field passed as undefined (an emptied latitude) is removed. */
  const updateHospital = (hospitalId: string, fields: Record<string, unknown>) =>
    run(async () => {
      const data = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === undefined ? deleteField() : v]));
      await updateDoc(doc(db, 'hospitals', hospitalId), data);
      await logAudit('UPDATE_HOSPITAL', { uid: hospitalId, name: fields.name as string });
    });

  const toggleHospitalVerified = (hospitalId: string, verified: boolean, name?: string) =>
    run(async () => {
      await updateDoc(doc(db, 'hospitals', hospitalId), { verified });
      await logAudit(verified ? 'VERIFY_HOSPITAL' : 'UNVERIFY_HOSPITAL', { uid: hospitalId, name });
    });

  const deleteHospital = (hospitalId: string, name?: string) =>
    run(async () => {
      await deleteDoc(doc(db, 'hospitals', hospitalId));
      await logAudit('DELETE_HOSPITAL', { uid: hospitalId, name });
    });

  /**
   * Writes `broadcasts/{id}`; the onBroadcast Cloud Function delivers it
   * to the FCM topic every signed-in phone subscribes to ("all", or the
   * blood group's topic) and stamps status back onto the doc. The count
   * shown is how many donors match (count() aggregation, ~1 read per
   * 1,000 donors). Topics can't filter by availability, so
   * `availableOnly` narrows the count only.
   */
  const broadcastNotification = (params: {
    title: string;
    body: string;
    bloodGroup?: string;
  }) =>
    run(async () => {
      const targeted = await countBroadcastAudience(params.bloodGroup);

      const ref = await addDoc(collection(db, 'broadcasts'), {
        title: params.title.trim().slice(0, 80),
        body: params.body.trim().slice(0, 300),
        blood_group: params.bloodGroup ?? null,
        created_by: auth.currentUser?.uid ?? null,
        created_at: serverTimestamp(),
        status: 'queued',
      });
      await logAudit('BROADCAST_NOTIFICATION', { uid: ref.id, name: params.title }, `${targeted} donor(s) matched`);

      return {
        sent: 0,
        failed: 0,
        targeted,
        message: `Queued for ${targeted} matching donor(s). Phones receive it within a minute.`,
      };
    });

  // ── Inbox triage (issue_reports / partnership_inquiries) ────────────────
  //
  // Both collections are create-only for the submitter and admin-updatable
  // per firestore.rules. Safe status/reply copies are visible to the author;
  // `admin_note` remains internal and never enters the author copy.

  const mirrorStatus = async (id: string, status: InboxStatus) => {
    const ref = doc(db, 'support_submissions', id);
    if ((await getDoc(ref)).exists()) await updateDoc(ref, { status });
  };

  const replyToSubmission = (source: string, id: string, body: string) => run(async () => {
    if (!body.trim() || body.trim().length > 2000) throw new Error('Write a reply of 1–2000 characters.');
    const data = (await getDoc(doc(db, source, id))).data();
    const owner = data?.reporter_uid ?? data?.requester_uid;
    if (typeof owner !== 'string' || !owner) throw new Error('This submission is no longer available.');
    const batch = writeBatch(db);
    batch.set(doc(db, 'support_submissions', id), {
      source_collection: source, source_id: id, reporter_uid: owner,
      title: String(data?.reason ?? data?.org_name ?? 'Support request').slice(0, 120),
      body: String(data?.details ?? data?.message ?? '').slice(0, 2000),
      status: data?.status === 'resolved' ? 'resolved' : data?.status === 'in_progress' ? 'in_progress' : 'new',
      created_at: data?.created_at ?? serverTimestamp(),
    });
    batch.set(doc(collection(db, 'support_replies')), { source_collection: source, source_id: id, to_uid: owner,
      body: body.trim(), created_by: auth.currentUser?.uid, created_at: serverTimestamp() });
    await batch.commit();
    await logAudit('support_reply', { uid: id });
  });

  const setIssueStatus = (id: string, status: InboxStatus, note?: string) =>
    run(async () => {
      await updateDoc(doc(db, 'issue_reports', id), {
        status,
        ...(note === undefined ? {} : { admin_note: note.trim() }),
        handled_by: auth.currentUser?.uid || null,
        handled_at: serverTimestamp(),
      });
      await logAudit(`issue_${status}`, { uid: id });
      await mirrorStatus(id, status);
    });

  const deleteIssueReport = (id: string) =>
    run(async () => {
      await deleteDoc(doc(db, 'issue_reports', id));
      await logAudit('delete_issue_report', { uid: id });
    });

  const setInquiryStatus = (id: string, status: InboxStatus, note?: string) =>
    run(async () => {
      await updateDoc(doc(db, 'partnership_inquiries', id), {
        status,
        ...(note === undefined ? {} : { admin_note: note.trim() }),
        handled_by: auth.currentUser?.uid || null,
        handled_at: serverTimestamp(),
      });
      await logAudit(`inquiry_${status}`, { uid: id });
      await mirrorStatus(id, status);
    });

  const deleteInquiry = (id: string) =>
    run(async () => {
      await deleteDoc(doc(db, 'partnership_inquiries', id));
      await logAudit('delete_partnership_inquiry', { uid: id });
    });

  /**
   * Chat/call abuse reports (ChatService.report). Same triage shape, but
   * firestore.rules gives admins `update` only, never `delete` — a report
   * stays on record regardless of outcome, so there is no delete action.
   */
  const setReportStatus = (id: string, status: InboxStatus, note?: string) =>
    run(async () => {
      await updateDoc(doc(db, 'reports', id), {
        status,
        ...(note === undefined ? {} : { admin_note: note.trim() }),
        handled_by: auth.currentUser?.uid || null,
        handled_at: serverTimestamp(),
      });
      await logAudit(`report_${status}`, { uid: id });
      await mirrorStatus(id, status);
    });

  // ── App content (announcements, testimonials, impact, story moderation) ──

  const saveAnnouncement = (fields: { id?: string; title: string; body: string }) =>
    run(async () => {
      const data = {
        title: fields.title.trim(),
        body: fields.body.trim(),
        updated_at: serverTimestamp(),
        author_uid: auth.currentUser?.uid || null,
      };
      if (fields.id) {
        await updateDoc(doc(db, 'announcements', fields.id), data);
        await logAudit('edit_announcement', { uid: fields.id, name: data.title });
      } else {
        // created_at is set on create only, so an edit doesn't jump the post
        // back to the top of the feed.
        const ref = await addDoc(collection(db, 'announcements'), { ...data, created_at: serverTimestamp() });
        await logAudit('publish_announcement', { uid: ref.id, name: data.title });
      }
    });

  const deleteAnnouncement = (id: string, title?: string) =>
    run(async () => {
      await deleteDoc(doc(db, 'announcements', id));
      await logAudit('delete_announcement', { uid: id, name: title });
    });

  const saveTestimonial = (fields: { id?: string; quote: string; name: string; username?: string; role: string }) =>
    run(async () => {
      const data = {
        quote: fields.quote.trim(),
        name: fields.name.trim(),
        username: cleanUsername(fields.username),
        role: fields.role.trim(),
        updated_at: serverTimestamp(),
        author_uid: auth.currentUser?.uid || null,
      };
      if (fields.id) {
        await updateDoc(doc(db, 'testimonials', fields.id), data);
        await logAudit('edit_testimonial', { uid: fields.id, name: data.name });
      } else {
        const ref = await addDoc(collection(db, 'testimonials'), { ...data, created_at: serverTimestamp() });
        await logAudit('publish_testimonial', { uid: ref.id, name: data.name });
      }
    });

  const deleteTestimonial = (id: string, name?: string) =>
    run(async () => {
      await deleteDoc(doc(db, 'testimonials', id));
      await logAudit('delete_testimonial', { uid: id, name });
    });

  /**
   * Closes a matched request as donated on a hospital's word, the admin-side
   * twin of the app's two-sided confirmation: the request becomes fulfilled,
   * the donor's 90-day rest starts, the history record is written, and the
   * impact counter goes up by one (the one place an admin may bump it).
   */
  const confirmDonation = (requestId: string) =>
    run(async () => {
      const adminUid = auth.currentUser?.uid ?? null;
      await runTransaction(db, async (tx) => {
        const reqRef = doc(db, 'requests', requestId);
        const req = (await tx.get(reqRef)).data();
        if (!req) throw new Error('Request not found.');
        if (req.status !== 'matched') throw new Error('Request is not currently matched.');
        const donorId = req.matched_donor_id as string;
        const donor = (await tx.get(doc(db, 'donors', donorId))).data();
        tx.update(reqRef, { status: 'fulfilled', fulfilled_at: serverTimestamp(), fulfilled_by: adminUid });
        if (donor?.active_request_id === requestId) {
          tx.update(doc(db, 'donors', donorId), {
            last_donation_date: serverTimestamp(),
            is_available: false,
            active_request_id: null,
            reactivation_scheduled_at: Timestamp.fromMillis(Date.now() + 90 * 86400000),
          });
          tx.update(doc(db, 'donors_public', donorId), { is_available: false, updated_at: serverTimestamp() });
          tx.set(doc(db, 'donation_history', requestId), {
            donor_id: donorId,
            request_id: requestId,
            donation_date: serverTimestamp(),
            confirmed_by: 'admin',
            verified_by: adminUid,
            hospital: req.location_label ?? '',
            blood_group: req.blood_group ?? '',
          });
        }
      });
      try {
        // Best effort, like the app: a failed bump must not fail the donation.
        await runTransaction(db, async (tx) => {
          const ref = doc(db, 'public_stats', 'impact');
          const snap = await tx.get(ref);
          const same = snap.data()?.month_key === currentMonthKey();
          tx.set(ref, {
            month_key: currentMonthKey(),
            donations_this_month: same ? Number(snap.data()?.donations_this_month ?? 0) + 1 : 1,
            updated_at: serverTimestamp(),
          });
        });
      } catch {
        /* counter only */
      }
      await logAudit('confirm_donation', { uid: requestId });
    });

  const setFeatureFlag = (key: keyof Omit<FeatureFlags, 'updated_at' | 'updated_by'>, value: boolean) =>
    run(async () => {
      await setDoc(
        doc(db, 'config', 'features'),
        { [key]: value, updated_by: auth.currentUser?.uid ?? null, updated_at: serverTimestamp() },
        { merge: true }
      );
      await logAudit(`set_${key}_${value ? 'on' : 'off'}`, {});
    });

  /** Publishes a member's testimonial (optionally edited first) and clears it from the queue in one batch. */
  const approveTestimonialSubmission = (
    id: string,
    fields: { quote: string; name: string; username?: string | null; role: string; author_uid?: string }
  ) =>
    run(async () => {
      const batch = writeBatch(db);
      const ref = doc(collection(db, 'testimonials'));
      batch.set(ref, {
        quote: fields.quote.trim(),
        name: fields.name.trim(),
        username: cleanUsername(fields.username),
        role: fields.role.trim(),
        author_uid: fields.author_uid ?? null,
        submitted_by_member: true,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      batch.delete(doc(db, 'testimonial_submissions', id));
      await batch.commit();
      await logAudit('approve_testimonial', { uid: ref.id, name: fields.name.trim() });
    });

  const rejectTestimonialSubmission = (id: string, name?: string) =>
    run(async () => {
      await deleteDoc(doc(db, 'testimonial_submissions', id));
      await logAudit('reject_testimonial', { uid: id, name });
    });

  /**
   * Overrides the Community Impact figure for the current month. The
   * +1-per-write cap in the rules applies to donors, not admins — this is
   * the correction path for a miscount or an offline-confirmed donation.
   */
  const setImpactCount = (count: number) =>
    run(async () => {
      await setDoc(doc(db, 'public_stats', 'impact'), {
        month_key: currentMonthKey(),
        donations_this_month: count,
        updated_at: serverTimestamp(),
        set_by_admin: auth.currentUser?.uid || null,
      });
      await logAudit('set_impact_count', { name: String(count) });
    });

  /** Reversible moderation — the Community feed filters `is_hidden` out. */
  const setStoryHidden = (id: string, hidden: boolean, author?: string) =>
    run(async () => {
      await updateDoc(doc(db, 'community_stories', id), {
        is_hidden: hidden,
        moderated_by: auth.currentUser?.uid || null,
        moderated_at: serverTimestamp(),
      });
      await logAudit(hidden ? 'hide_story' : 'unhide_story', { uid: id, name: author });
    });

  const deleteStory = (id: string, author?: string) =>
    run(async () => {
      const ref = doc(db, 'community_stories', id);
      const path = (await getDoc(ref)).data()?.image_path;
      if (typeof path === 'string') await deleteMedia(path);
      await deleteDoc(ref);
      await logAudit('remove_story', { uid: id, name: author });
    });

  return {
    actionLoading,
    actionError,
    verifyDonor,
    toggleAvailability,
    banUser,
    deleteDonor,
    deleteRequest,
    createHospital,
    updateHospital,
    confirmDonation,
    setFeatureFlag,
    toggleHospitalVerified,
    deleteHospital,
    broadcastNotification,
    cancelRequest,
    setIssueStatus,
    deleteIssueReport,
    setInquiryStatus,
    deleteInquiry,
    setReportStatus,
    replyToSubmission,
    saveAnnouncement,
    deleteAnnouncement,
    saveTestimonial,
    deleteTestimonial,
    approveTestimonialSubmission,
    rejectTestimonialSubmission,
    setImpactCount,
    setStoryHidden,
    deleteStory,
  };
}
