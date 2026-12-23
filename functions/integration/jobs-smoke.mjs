// The reactivation job on the emulators: it switches the right donors back on,
// pages through more than one batch, and a second run does nothing.

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

process.env.GCLOUD_PROJECT ??= 'demo-rakta-bandhan';
const require = createRequire(import.meta.url);
const { Timestamp } = require('firebase-admin/firestore');
const { db } = require('../lib/app.js'); // initialises the Admin app once
const { alertOpsOnCritical, reactivateDueDonors, settleQuietMatches } = require('../lib/jobs.js');

const past = Timestamp.fromMillis(Date.now() - 86400e3);
const future = Timestamp.fromMillis(Date.now() + 30 * 86400e3);
const resting = (extra = {}) => ({ is_available: false, is_banned: false, reactivation_scheduled_at: past, ...extra });

await db.doc('donors/due1').set(resting({ fcm_token: 'token-1' }));
await db.doc('donors_public/due1').set({ is_available: false, name: 'One' });
await db.doc('donors/due2').set(resting());
await db.doc('donors/future').set(resting({ reactivation_scheduled_at: future }));
await db.doc('donors/banned').set(resting({ is_banned: true }));
await db.doc('donors/available').set({ is_available: true, is_banned: false });
await db.doc('donors/chosen-off').set({ is_available: false, is_banned: false }); // switched off by choice, no schedule

const notified = [];
const notify = async (targets) => notified.push(...targets);
assert.equal(await reactivateDueDonors(Date.now(), notify), 2);

const get = async (id) => (await db.doc(`donors/${id}`).get()).data();
for (const id of ['due1', 'due2']) {
  const d = await get(id);
  assert.equal(d.is_available, true, id);
  assert.equal('reactivation_scheduled_at' in d, false, `${id}: schedule cleared so a later switch-off sticks`);
}
const pub = (await db.doc('donors_public/due1').get()).data();
assert.equal(pub.is_available, true);
assert.equal(pub.name, 'One', 'the public listing keeps its other fields');
assert.equal((await get('future')).is_available, false, 'rest not over');
assert.equal((await get('banned')).is_available, false, 'banned donors stay off');
assert.equal((await get('chosen-off')).is_available, false, 'no schedule: left alone');
assert.deepEqual(notified, [{ uid: 'due1', token: 'token-1' }], 'only donors with a push token are notified');
assert.equal(await reactivateDueDonors(Date.now(), notify), 0, 'a second run finds nothing');
console.log('✔ reactivateDueDonors: switches the right donors back on, tells those with a token, then does nothing');

// More than one page (200 donors / 400 writes per batch).
const bulk = db.batch();
for (let i = 0; i < 450; i++) bulk.set(db.doc(`donors/bulk${i}`), resting());
await bulk.commit();
assert.equal(await reactivateDueDonors(Date.now(), notify), 450);
assert.equal((await get('bulk449')).is_available, true);
assert.equal(await reactivateDueDonors(Date.now(), notify), 0);
console.log('✔ reactivateDueDonors: pages through 450 donors in three batches');

// Matches that went quiet.
const H = 3600e3;
const ago = (h) => Timestamp.fromMillis(Date.now() - h * H);
const match = (id, extra) => db.doc(`requests/${id}`).set({
  requester_uid: `${id}-req`, requester_name: 'Asha', blood_group: 'O+', units_needed: 1, urgency: 'normal',
  location_label: 'Apollo Hospital', status: 'matched', created_at: ago(70), ...extra,
});
await match('stuck-nudge', { matched_donor_id: 'sd1', matched_at: ago(3) });
await match('stuck-release', { matched_donor_id: 'sd2', matched_donor_name: 'D', matched_donor_username: 'd_two', matched_at: ago(25) });
await match('stuck-gone', { matched_donor_id: 'sd3', matched_at: ago(25), requester_deleted: true });
await match('stuck-complete', { matched_donor_id: 'sd4', matched_at: ago(60), donor_confirmed_at: ago(49) });
await match('stuck-fresh', { matched_donor_id: 'sd5', matched_at: ago(1) });
for (const [uid, lock] of [['sd2', 'stuck-release'], ['sd3', 'stuck-gone'], ['sd4', 'stuck-complete']]) {
  await db.doc(`donors/${uid}`).set({ is_available: false, is_banned: false, active_request_id: lock });
}
const told = [];
const tell = async (to, what, requestId) => told.push(`${what}:${to}:${requestId}`);
assert.equal(await settleQuietMatches(Date.now(), tell), 4);
const reqOf = async (id) => (await db.doc(`requests/${id}`).get()).data();
assert.ok((await reqOf('stuck-nudge')).nudged_donor_at, 'donor nudged at 2 h');
const released = await reqOf('stuck-release');
assert.equal(released.status, 'open');
assert.equal(released.matched_donor_id, null);
assert.equal('matched_donor_username' in released, false);
assert.ok(released.auto_released_at && released.released_at);
assert.equal((await get('sd2')).active_request_id, null, 'released donor lock freed');
const gone = await reqOf('stuck-gone');
assert.equal(gone.status, 'cancelled');
assert.equal(gone.cancel_reason, 'requester_gone');
assert.equal((await get('sd3')).active_request_id, null);
const done = await reqOf('stuck-complete');
assert.equal(done.status, 'fulfilled');
assert.equal(done.auto_completed, 'donor_only');
assert.equal((await reqOf('stuck-fresh')).nudged_donor_at, undefined, 'under 2 h: left alone');
assert.deepEqual(told.sort(), ['nudge_donor:sd1:stuck-nudge', 'released:sd2:stuck-release']);
assert.equal(await settleQuietMatches(Date.now(), tell), 0, 'a second run finds nothing to do');
console.log('✔ settleQuietMatches: nudges once, completes after 48 h, releases or cancels after 24 h, frees the lock');

// Critical requests unmatched for 30 minutes page the admins once.
await db.doc('admins/ops1').set({ role: 'admin' });
await db.doc('donors/ops1').set({ fcm_token: 'ops-token', is_banned: false });
await db.doc('admins/ops2').set({ role: 'admin' }); // no profile: skipped
const critical = (id, minutes) => db.doc(`requests/${id}`).set({
  requester_uid: `${id}-req`, blood_group: 'B-', urgency: 'critical', location_label: 'Apollo Hospital, Greams Road, Chennai',
  status: 'open', created_at: Timestamp.fromMillis(Date.now() - minutes * 60e3), expires_at: Timestamp.fromMillis(Date.now() + H),
});
await critical('crit-old', 40);
await critical('crit-new', 10);
const paged = [];
assert.equal(await alertOpsOnCritical(Date.now(), async (targets, id) => paged.push([id, targets])), 1);
assert.deepEqual(paged, [['crit-old', [{ uid: 'ops1', token: 'ops-token' }]]]);
assert.ok((await reqOf('crit-old')).ops_alerted_at);
assert.equal(await alertOpsOnCritical(Date.now(), async () => {}), 0, 'once per request');
console.log('✔ alertOpsOnCritical: pages every admin with a token, once, after 30 minutes');

console.log('\nJob smoke checks passed.');
process.exit(0);
