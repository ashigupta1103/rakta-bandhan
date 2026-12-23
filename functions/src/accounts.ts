// What happens to the sign-in account when an admin bans, unbans or removes a
// donor. The consoles only write Firestore (is_banned, or deleting the donor
// doc); these functions carry that through to Firebase Auth, which the app
// can't touch for someone else, and take a banned member out of live
// requests. Both are idempotent.

import { onDocumentDeleted, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import * as logger from 'firebase-functions/logger';
import { FieldValue } from 'firebase-admin/firestore';

import { auth, db } from './app';
import { freeMatch } from './jobs';
import { banTransition } from './lifecycle';

const userGone = (e: unknown) => (e as { code?: string }).code === 'auth/user-not-found';

/**
 * Ban: the account is disabled (it can't sign in again) and every device is
 * has its refresh sessions revoked. Unban: it can sign in again. The rules already stop a
 * banned donor writing; this closes the sign-in door too.
 */
export const onDonorUpdated = onDocumentUpdated('donors/{uid}', async (event) => {
  const change = banTransition(event.data?.before.data(), event.data?.after.data());
  if (!change) return;
  const { uid } = event.params;
  const signIn = async () => {
    try {
      await auth.updateUser(uid, { disabled: change === 'ban' });
      if (change === 'ban') await auth.revokeRefreshTokens(uid);
      logger.info(change === 'ban' ? 'account disabled' : 'account re-enabled', { uid });
    } catch (e) {
      if (!userGone(e)) throw e;
    }
  };
  // Independent: a failure in one must not skip the other.
  await Promise.all([signIn(), change === 'ban' ? withdrawBannedMember(uid, Date.now()) : null]);
});

/**
 * A banned member stops taking part: their own open or matched requests are
 * cancelled (freeing any donor on them), they leave the public map, and a
 * request they had accepted goes back to other donors. Safe to run twice.
 */
export async function withdrawBannedMember(uid: string, nowMs: number): Promise<void> {
  const own = await db.collection('requests').where('requester_uid', '==', uid).where('status', 'in', ['open', 'matched']).get();
  for (const doc of own.docs) {
    await db.runTransaction(async (tx) => {
      const req = (await tx.get(doc.ref)).data();
      if (req?.status !== 'open' && req?.status !== 'matched') return;
      await freeMatch(tx, doc.ref, req.status === 'matched' ? req.matched_donor_id : undefined, nowMs, 'banned');
    });
  }
  await db.doc(`donors_public/${uid}`).update({ is_available: false, updated_at: FieldValue.serverTimestamp() })
    .catch((e) => { if ((e as { code?: number }).code !== 5) throw e; }); // 5 = NOT_FOUND: no public listing to hide.
  const accepted = (await db.doc(`donors/${uid}`).get()).get('active_request_id');
  if (typeof accepted !== 'string' || !accepted) return;
  const ref = db.doc(`requests/${accepted}`);
  await db.runTransaction(async (tx) => {
    const req = (await tx.get(ref)).data();
    if (req?.status === 'matched' && req.matched_donor_id === uid) await freeMatch(tx, ref, uid, nowMs);
  });
}

/**
 * Removing a donor (an admin deleting them, or the last step of in-app
 * deletion) leaves nothing behind: Firestore doesn't delete a document's
 * subcollections with it, so they go here, and so does the sign-in account.
 */
export const onDonorDeleted = onDocumentDeleted('donors/{uid}', async (event) => {
  const { uid } = event.params;
  const username = event.data?.get('username');
  if (typeof username === 'string') {
    const claim = db.doc(`usernames/${username}`);
    await db.runTransaction(async (tx) => {
      // A released name may already belong to someone else by the time this
      // event is delivered. Never remove the new owner's claim.
      if ((await tx.get(claim)).get('uid') === uid) tx.delete(claim);
    });
  }
  await db.recursiveDelete(db.doc(`donors/${uid}`));
  await db.doc(`donors_public/${uid}`).delete();
  for (const [collection, field] of [['support_submissions', 'reporter_uid'], ['support_replies', 'to_uid']]) {
    for (;;) {
      const page = await db.collection(collection).where(field, '==', uid).limit(200).get();
      if (page.empty) break;
      const batch = db.batch();
      for (const doc of page.docs) batch.delete(doc.ref);
      await batch.commit();
    }
  }
  try {
    await auth.deleteUser(uid);
  } catch (e) {
    if (!userGone(e)) throw e;
  }
  logger.info('donor removed', { uid });
});
