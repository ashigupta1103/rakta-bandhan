import { test } from 'node:test';
import assert from 'node:assert/strict';

import { alertRadiusKm, cellsCovering, distanceKm, encodeGeohash } from '../geo';
import { eligibleDonor, expiryDue, isQuietHourIST, requestLimit, stuckMatchAction } from '../lifecycle';

const H = 3600 * 1000;
const at = (ms: number) => ({ toMillis: () => ms });
const NOW = Date.UTC(2026, 9, 28, 6, 0); // 11:30 IST

test('alert radius grows with urgency', () => {
  assert.equal(alertRadiusKm('normal'), 15);
  assert.equal(alertRadiusKm('urgent'), 25);
  assert.equal(alertRadiusKm('critical'), 40);
  assert.equal(alertRadiusKm(undefined), 15, 'anything unknown is treated as normal');
});

test('the 40 km critical radius is covered by a bounded set of cells', () => {
  const lat = 13.0827;
  const lng = 80.2707;
  const cells = cellsCovering(lat, lng, 40, 4);
  assert.ok(cells.length <= 40, `too many range queries: ${cells.length}`);
  for (let deg = 0; deg < 360; deg += 10) {
    const r = (deg * Math.PI) / 180;
    const pLat = lat + (39.9 / 111.32) * Math.sin(r);
    const pLng = lng + (39.9 / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.cos(r);
    assert.ok(distanceKm(lat, lng, pLat, pLng) < 40.5);
    assert.ok(cells.includes(encodeGeohash(pLat, pLng, 4)), `edge point at ${deg}° not covered`);
  }
});

test('quiet hours are 22:00 to 07:00 India time', () => {
  const ist = (h: number, m = 0) => Date.UTC(2026, 9, 28, h, m) - 5.5 * H;
  assert.equal(isQuietHourIST(ist(21, 59)), false);
  assert.equal(isQuietHourIST(ist(22, 0)), true);
  assert.equal(isQuietHourIST(ist(2, 30)), true);
  assert.equal(isQuietHourIST(ist(6, 59)), true);
  assert.equal(isQuietHourIST(ist(7, 0)), false);
  assert.equal(isQuietHourIST(ist(12, 0)), false);
});

test('donors are filtered by their request_alerts choice', () => {
  const donor = (extra = {}) => ({ fcm_token: 't', lat: 13, lng: 80, ...extra });
  const normal = { requester_uid: 'r', urgency: 'normal' };
  const critical = { requester_uid: 'r', urgency: 'critical' };
  assert.equal(eligibleDonor('d', donor(), normal, NOW), true, 'missing = all');
  assert.equal(eligibleDonor('d', donor({ request_alerts: 'all' }), normal, NOW), true);
  assert.equal(eligibleDonor('d', donor({ request_alerts: 'urgent' }), normal, NOW), false);
  assert.equal(eligibleDonor('d', donor({ request_alerts: 'urgent' }), critical, NOW), true);
  assert.equal(eligibleDonor('d', donor({ request_alerts: 'urgent' }), { urgency: 'urgent' }, NOW), true);
  assert.equal(eligibleDonor('d', donor({ request_alerts: 'off' }), critical, NOW), false);
});

test('donors who are the requester, banned, busy, resting or unreachable are skipped', () => {
  const donor = (extra = {}) => ({ fcm_token: 't', lat: 13, lng: 80, ...extra });
  const req = { requester_uid: 'r', urgency: 'urgent' };
  assert.equal(eligibleDonor('r', donor(), req, NOW), false);
  assert.equal(eligibleDonor('d', donor({ is_banned: true }), req, NOW), false);
  assert.equal(eligibleDonor('d', donor({ active_request_id: 'x' }), req, NOW), false);
  assert.equal(eligibleDonor('d', donor({ fcm_token: '' }), req, NOW), false);
  assert.equal(eligibleDonor('d', donor({ lat: '13' }), req, NOW), false);
  assert.equal(eligibleDonor('d', donor({ reactivation_scheduled_at: at(NOW + 1) }), req, NOW), false);
  assert.equal(eligibleDonor('d', donor({ reactivation_scheduled_at: at(NOW - 1) }), req, NOW), true);
});

test('a requester may have 2 live requests and raise 5 a day', () => {
  const r = (id: string, hoursBefore: number, status = 'expired', extra = {}) =>
    ({ id, status, created_at: at(NOW - hoursBefore * H), ...extra });
  assert.equal(requestLimit('new', NOW, []), null);
  assert.equal(requestLimit('new', NOW, [r('new', 0, 'open')]), null, 'the new request itself never counts');
  assert.equal(requestLimit('new', NOW, [r('a', 1, 'open')]), null);
  assert.equal(requestLimit('new', NOW, [r('a', 1, 'open'), r('b', 2, 'matched')]), 'active');
  assert.equal(requestLimit('new', NOW, [r('a', 1), r('b', 2), r('c', 3), r('d', 4)]), null);
  assert.equal(requestLimit('new', NOW, [r('a', 1), r('b', 2), r('c', 3), r('d', 4), r('e', 5, 'cancelled')]), 'daily');
  assert.equal(requestLimit('new', NOW, [r('a', 1), r('b', 2), r('c', 3), r('d', 4), r('e', 25)]), null, 'older than a day');
});

test('refused retries and later requests do not count against a new one', () => {
  const r = (id: string, msBefore: number, extra = {}) => ({ id, status: 'open', created_at: at(NOW - msBefore), ...extra });
  const refused = [1, 2, 3, 4, 5, 6].map((i) => r(`x${i}`, i * H, { status: 'cancelled', cancel_reason: 'limit' }));
  assert.equal(requestLimit('new', NOW, refused), null);
  assert.equal(requestLimit('new', NOW, [r('a', -1000), r('b', -2000)]), null, 'raised after this one');
  // Two raised in the same instant: the lower id counts as first.
  assert.equal(requestLimit('b', NOW, [r('old', H), r('a', 0)]), 'active');
  assert.equal(requestLimit('a', NOW, [r('old', H), r('b', 0)]), null);
});

test('a request expires only once 6 server hours have passed', () => {
  const open = (extra = {}) => ({ status: 'open', created_at: at(NOW - 7 * H), expires_at: at(NOW - H), ...extra });
  assert.equal(expiryDue(open(), NOW), true);
  assert.equal(expiryDue(open({ status: 'matched' }), NOW), false);
  assert.equal(expiryDue(open({ expires_at: at(NOW + H) }), NOW), false);
  assert.equal(expiryDue(open({ created_at: at(NOW - H) }), NOW), false, 'phone clock ran fast');
  assert.equal(expiryDue(open({ released_at: at(NOW - H) }), NOW), false, 'released an hour ago');
  assert.equal(expiryDue(open({ released_at: at(NOW - 6 * H) }), NOW), true);
  assert.equal(expiryDue(open({ created_at: undefined }), NOW), true, 'no server time: trust expires_at');
});

test('quiet matches: nudges at 2 h and 4 h, once each', () => {
  const m = (hours: number, extra = {}) => ({ status: 'matched', matched_at: at(NOW - hours * H), ...extra });
  assert.equal(stuckMatchAction(m(1), NOW), null);
  assert.deepEqual(stuckMatchAction(m(2), NOW), { kind: 'nudge', donor: true, requester: false });
  assert.equal(stuckMatchAction(m(3, { nudged_donor_at: at(NOW - H) }), NOW), null);
  assert.deepEqual(stuckMatchAction(m(5, { nudged_donor_at: at(NOW - H) }), NOW), { kind: 'nudge', donor: false, requester: true });
  assert.deepEqual(stuckMatchAction(m(5), NOW), { kind: 'nudge', donor: true, requester: true }, 'a missed run catches up');
  assert.equal(stuckMatchAction(m(5, { nudged_donor_at: at(0), last_message: { text: 'hi' } }), NOW), null, 'they are talking');
  assert.equal(stuckMatchAction(m(5, { chat_closed_by: 'r' }), NOW), null, 'blocked: nobody to nudge');
  assert.equal(stuckMatchAction(m(5, { requester_deleted: true }), NOW), null);
  assert.equal(stuckMatchAction(m(5, { requester_confirmed_at: at(NOW - H) }), NOW), null, 'a confirmation stops the nudges');
  assert.equal(stuckMatchAction({ ...m(30), status: 'open' }, NOW), null);
  assert.equal(stuckMatchAction({ status: 'matched' }, NOW), null, 'no matched_at');
});

test('quiet matches: one side confirmed for 48 h completes, nobody in 24 h releases', () => {
  const m = (hours: number, extra = {}) => ({ status: 'matched', matched_at: at(NOW - hours * H), nudged_donor_at: at(0), nudged_requester_at: at(0), ...extra });
  assert.deepEqual(stuckMatchAction(m(60, { donor_confirmed_at: at(NOW - 48 * H) }), NOW), { kind: 'complete', side: 'donor_only' });
  assert.deepEqual(stuckMatchAction(m(60, { requester_confirmed_at: at(NOW - 49 * H) }), NOW), { kind: 'complete', side: 'requester_only' });
  assert.equal(stuckMatchAction(m(60, { donor_confirmed_at: at(NOW - 47 * H) }), NOW), null, 'confirmed, waiting for the other side');
  assert.deepEqual(stuckMatchAction(m(24), NOW), { kind: 'release' });
  assert.equal(stuckMatchAction(m(23.9), NOW), null);
  assert.deepEqual(stuckMatchAction(m(24, { requester_deleted: true }), NOW), { kind: 'cancel' });
});
