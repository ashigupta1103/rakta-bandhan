// Smoke test: the triggers deploy and fire on the emulator.
//   cd functions && npm run build && npm run smoke
// Push delivery itself can't happen on the emulator (no FCM credentials),
// so each check looks for the side effect a trigger leaves in Firestore.

import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';

initializeApp({ projectId: 'demo-rakta-bandhan' });
const db = getFirestore();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, label, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const v = await fn();
    if (v) return v;
    await sleep(500);
  }
  throw new Error(`timed out waiting for: ${label}`);
}

// 1. Broadcast → onBroadcast stamps a status without contacting FCM locally.
const b = await db.collection('broadcasts').add({ title: 'Test', body: 'Hello', blood_group: 'O+', created_at: FieldValue.serverTimestamp(), status: 'queued' });
const stamped = await waitFor(async () => {
  const d = (await b.get()).data();
  return d.status !== 'queued' ? d : null;
}, 'broadcast status');
assert.equal(stamped.topic, 'bg_Opos');
assert.equal(stamped.status, 'skipped', 'local checks must not send real pushes');
console.log('✔ onBroadcast fired → status', stamped.status, 'topic', stamped.topic);

// 2. A donor with a (dead) token near a new request → onRequestCreated fans
//    out, FCM rejects the fake token, and the token is left alone or removed
//    without crashing. We verify the function ran by its log-free side
//    effect: the function must not throw, so the request stays intact.
await db.doc('donors/d1').set({
  name: 'Donor', blood_group: 'O+', is_available: true, is_banned: false, active_request_id: null,
  lat: 13.08, lng: 80.27, geohash: 'tf2ez0000', fcm_token: 'fake-token', urgent_alerts: true,
});
const req = await db.collection('requests').add({
  requester_uid: 'r1', requester_name: 'R', blood_group: 'O+', units_needed: 1, urgency: 'urgent',
  location_label: 'Apollo Hospital, Greams Road', lat: 13.06, lng: 80.25, geohash: 'tf2ez1111', status: 'open',
  created_at: FieldValue.serverTimestamp(), expires_at: Timestamp.fromMillis(Date.now() + 3600e3),
});
const created = await waitFor(async () => {
  const d = (await req.get()).data();
  return 'notified_count' in d ? d : null;
}, 'fan-out finished');
assert.equal(created.status, 'open');
assert.equal(created.notified_count, 0, 'nothing is sent from the emulator');
assert.equal(created.expires_at.toMillis(), created.created_at.toMillis() + 6 * 3600e3, 'expires_at comes from the server clock');
console.log('✔ onRequestCreated ran: expires_at reset from created_at, notified_count recorded');

// 3. Request update → onRequestUpdated handles a match without throwing.
await req.update({ status: 'matched', matched_donor_id: 'd1', matched_donor_name: 'Donor' });
await sleep(3000);
console.log('✔ onRequestUpdated ran');

// 3b. Two-sided completion → the donor's cooldown starts only at completion.
await db.doc('donors/d1').update({ active_request_id: req.id, is_available: true });
await db.doc('donors_public/d1').set({ is_available: true });
await req.update({ donor_confirmed_at: Timestamp.now() });
await sleep(2500);
let donor = (await db.doc('donors/d1').get()).data();
assert.equal(donor.is_available, true, 'the donor confirming alone must not start the cooldown');
assert.equal(donor.active_request_id, req.id);
await req.update({ requester_confirmed_at: Timestamp.now(), status: 'fulfilled', fulfilled_at: Timestamp.now() });
donor = await waitFor(async () => {
  const d = (await db.doc('donors/d1').get()).data();
  return d.active_request_id === null ? d : null;
}, 'donor completion applied');
assert.equal(donor.is_available, false);
assert.ok(donor.reactivation_scheduled_at.toMillis() > Date.now() + 89 * 86400e3, 'cooldown ~90 days');
assert.equal((await db.doc('donors_public/d1').get()).data().is_available, false);
const history = await db.collection('donation_history').where('request_id', '==', req.id).get();
assert.equal(history.size, 1, 'exactly one donation record');
assert.equal(history.docs[0].id, req.id);
const restEnds = history.docs[0].get('donation_date').toMillis() + 90 * 86400e3;
await waitFor(async () => (await db.doc('donors/d1').get()).get('reactivation_scheduled_at').toMillis() === restEnds, 'rest period from the record time');
console.log('✔ completion applied the donor cooldown once, at completion, timed from the donation record');

// 4. The Impact counter moves server-side only once config/features.server_jobs is on
//    (the free plan has no functions, so until then the app keeps it itself).
const impact = db.doc('public_stats/impact');
assert.equal((await impact.get()).exists, false, 'the earlier completion left the counter alone: server jobs were off');
await db.doc('config/features').set({ server_jobs: true });
const completed = async () => {
  const r = await db.collection('requests').add({
    requester_uid: 'r1', blood_group: 'O+', units_needed: 1, urgency: 'normal', location_label: 'Apollo Hospital', status: 'matched',
    matched_donor_id: 'nobody', donor_confirmed_at: Timestamp.now(), requester_confirmed_at: Timestamp.now(),
    created_at: Timestamp.now(), expires_at: Timestamp.fromMillis(Date.now() + 3600e3),
  });
  await r.update({ status: 'fulfilled', fulfilled_at: Timestamp.now() });
};
await completed();
let counted = await waitFor(async () => (await impact.get()).data(), 'impact counter created');
assert.equal(counted.donations_this_month, 1);
assert.match(counted.month_key, /^\d{4}-\d{2}$/);
await completed();
counted = await waitFor(async () => {
  const d = (await impact.get()).data();
  return d.donations_this_month === 2 ? d : null;
}, 'impact counter incremented');
console.log('✔ onRequestUpdated moves the Impact counter, once per completed donation, when server jobs are on');

// 5. Limits: a third live request, or a sixth in a day, is cancelled before any fan-out.
const raise = (uid, extra = {}) => db.collection('requests').add({
  requester_uid: uid, requester_name: 'L', blood_group: 'O+', units_needed: 1, urgency: 'normal',
  location_label: 'Apollo Hospital', lat: 13.06, lng: 80.25, geohash: 'tf2ez1111', status: 'open',
  created_at: FieldValue.serverTimestamp(), expires_at: Timestamp.fromMillis(Date.now() + 3600e3), ...extra,
});
const settled = (ref) => waitFor(async () => {
  const d = (await ref.get()).data();
  return d.status === 'cancelled' || 'notified_count' in d ? d : null;
}, 'request handled');
const first = await raise('limit-a');
await settled(first);
await settled(await raise('limit-a'));
const third = await settled(await raise('limit-a'));
assert.equal(third.status, 'cancelled');
assert.equal(third.cancel_reason, 'limit');
for (let i = 0; i < 5; i++) {
  await db.collection('requests').add({ requester_uid: 'limit-b', status: 'expired', created_at: Timestamp.fromMillis(Date.now() - (i + 1) * 3600e3) });
}
const sixth = await settled(await raise('limit-b'));
assert.equal(sixth.cancel_reason, 'limit');
assert.equal('notified_count' in sixth, false, 'no fan-out for a refused request');
console.log('✔ onRequestCreated refuses a third live request and a sixth in a day');

// 6. A released request starts fresh: server-timed window, no leftovers from the last donor.
await first.update({
  status: 'matched', matched_donor_id: 'd9', matched_at: Timestamp.now(), nudged_donor_at: Timestamp.now(),
  donor_confirmed_at: Timestamp.now(), chat_closed_by: 'd9', last_message: { text: 'old' },
});
const oldMessage = first.collection('messages').doc('old');
const oldCall = first.collection('calls').doc('old');
await oldMessage.set({ kind: 'text', text: 'last donor', sender_uid: 'd9', sent_at: Timestamp.now() });
await oldCall.set({ caller_uid: 'd9', callee_uid: 'r1', status: 'ended', created_at: Timestamp.now() });
await oldCall.collection('caller_candidates').doc('c').set({ candidate: 'x' });
await sleep(1500);
await first.update({ status: 'open', matched_donor_id: null, matched_at: null, released_at: FieldValue.serverTimestamp(), expires_at: Timestamp.fromMillis(Date.now() + 30 * 3600e3) });
const reopened = await waitFor(async () => {
  const d = (await first.get()).data();
  return 'nudged_donor_at' in d ? null : d;
}, 'reopened request reset');
assert.ok(Math.abs(reopened.expires_at.toMillis() - (Date.now() + 6 * 3600e3)) < 60e3, 'expires_at reset to 6 h from now');
for (const field of ['donor_confirmed_at', 'chat_closed_by', 'last_message']) assert.equal(field in reopened, false, field);
await waitFor(async () => ((await oldMessage.get()).exists || (await oldCall.get()).exists ? null : true), 'last match chat cleared');
assert.equal((await oldCall.collection('caller_candidates').get()).size, 0, 'call candidates cleared');
console.log('✔ onRequestUpdated resets a reopened request for the next donor and clears the last chat');

console.log('\nAll function smoke checks passed.');
process.exit(0);
