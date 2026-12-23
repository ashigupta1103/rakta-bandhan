// Bans, unbans and removals reach the sign-in account (functions/src/accounts.ts),
// on the emulators.

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const require = createRequire(import.meta.url);
const { destinationKey } = require('../lib/otp.js');

initializeApp({ projectId: 'demo-rakta-bandhan' });
const db = getFirestore();
const auth = getAuth();
const FN = 'http://127.0.0.1:5001/demo-rakta-bandhan/asia-south1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, label, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return;
    await sleep(400);
  }
  throw new Error(`timed out waiting for: ${label}`);
}

const callable = (name, data) =>
  fetch(`${FN}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) }).then((r) => r.json());

const email = `banned-${Date.now()}@example.com`;
const user = await auth.createUser({ email, emailVerified: true });
const donor = db.doc(`donors/${user.uid}`);
const username = `donor_${Date.now()}`;
await db.doc(`usernames/${username}`).set({ uid: user.uid });
const accepted = db.doc(`requests/accepted-${user.uid}`);
await donor.set({ name: 'Donor', username, email, is_banned: false, is_available: true, active_request_id: accepted.id });
await accepted.set({ requester_uid: 'someone-else', status: 'matched', matched_donor_id: user.uid, matched_donor_name: 'Donor', blood_group: 'O+' });
const ownOpen = db.doc(`requests/own-open-${user.uid}`);
await ownOpen.set({ requester_uid: user.uid, status: 'expired', blood_group: 'O+' });
await ownOpen.update({ status: 'open' }); // created as expired so the fan-out trigger leaves it alone
const ownMatched = db.doc(`requests/own-matched-${user.uid}`);
await ownMatched.set({ requester_uid: user.uid, status: 'matched', matched_donor_id: 'helper', blood_group: 'O+' });
await db.doc('donors/helper').set({ is_banned: false, active_request_id: ownMatched.id });
await db.doc(`donors/${user.uid}/private/id_proof`).set({ id_proof_base64: 'abc' });
await db.doc(`donors_public/${user.uid}`).set({ name: 'Donor' });
await db.doc(`support_submissions/${user.uid}`).set({ reporter_uid: user.uid, title: 'Help' });
await db.doc(`support_replies/${user.uid}`).set({ to_uid: user.uid, body: 'Reply' });
await sleep(1500);
assert.equal((await auth.getUser(user.uid)).disabled, false, 'an ordinary update leaves the account alone');

await donor.update({ is_banned: true, is_available: false });
await waitFor(async () => (await auth.getUser(user.uid)).disabled === true, 'account disabled after a ban');
await waitFor(async () => (await accepted.get()).get('status') === 'open', 'request the banned donor accepted is reopened');
assert.equal((await accepted.get()).get('matched_donor_id'), null);
await waitFor(async () => (await donor.get()).get('active_request_id') === null, 'banned donor lock freed');
for (const own of [ownOpen, ownMatched]) {
  await waitFor(async () => (await own.get()).get('cancel_reason') === 'banned', `${own.id} cancelled`);
}
assert.equal((await db.doc('donors/helper').get()).get('active_request_id'), null, 'the donor on a cancelled request is freed');
assert.equal((await db.doc(`donors_public/${user.uid}`).get()).get('is_available'), false, 'off the public map');
console.log('✔ a ban cancels their own requests, reopens the one they accepted, and hides them from the map');
// A banned person can't get back in with an emailed code either.
assert.equal((await callable('requestLoginCode', { email })).result?.sent, true);
const code = (await db.doc(`login_codes/${destinationKey('email', email)}`).get()).data().dev_code;
const refused = await callable('verifyLoginCode', { email, code });
assert.equal(refused.error?.status, 'PERMISSION_DENIED');
assert.match(refused.error?.message, /disabled/);
console.log('✔ a ban disables the sign-in account, and the emailed code no longer opens it');

await donor.update({ is_banned: false });
await waitFor(async () => (await auth.getUser(user.uid)).disabled === false, 'account re-enabled after an unban');
console.log('✔ an unban re-enables it');

await donor.delete();
await waitFor(async () => {
  try {
    await auth.getUser(user.uid);
    return false;
  } catch (e) {
    return e.code === 'auth/user-not-found';
  }
}, 'sign-in account removed with the donor');
await waitFor(async () => !(await db.doc(`donors/${user.uid}/private/id_proof`).get()).exists, 'ID photo doc removed with the donor');
assert.equal((await db.doc(`usernames/${username}`).get()).exists, false, 'removal releases the donor username');
await waitFor(async () => !(await db.doc(`support_replies/${user.uid}`).get()).exists, 'support replies removed');
assert.equal((await db.doc(`support_submissions/${user.uid}`).get()).exists, false);
assert.equal((await db.doc(`donors_public/${user.uid}`).get()).exists, false);
console.log('✔ removing a donor removes the sign-in account and the subcollection left behind (the ID photo doc)');

const oldUser = await auth.createUser({ email: `old-${Date.now()}@example.com` });
const reused = `reused_${Date.now()}`;
await db.doc(`donors/${oldUser.uid}`).set({ username: reused, is_banned: false });
await db.doc(`usernames/${reused}`).set({ uid: 'new-owner' });
await db.doc(`donors/${oldUser.uid}`).delete();
await waitFor(async () => {
  try { await auth.getUser(oldUser.uid); return false; } catch (e) { return e.code === 'auth/user-not-found'; }
}, 'old account removal');
assert.equal((await db.doc(`usernames/${reused}`).get()).get('uid'), 'new-owner', 'late cleanup must preserve a reused name');
console.log('✔ username cleanup preserves a new owner of a released name');

console.log('\nAccount smoke checks passed.');
process.exit(0);
