import assert from 'node:assert/strict';
import test from 'node:test';
import { when, writeRequest } from '../src/lib/request.ts';

const base = { group: 'B+', part: 'red', units: 2, place: ' Blood bank, Egmore ', until: '2026-12-23T18:00', contact: 'Priya, 98xxxxxx10' };

test('a full request', () => {
  assert.equal(
    writeRequest(base),
    'B+ blood needed, 2 units\nDonors who are O\u2212, O+, B\u2212 or B+ can help.\n\nWhere: Blood bank, Egmore\nNeeded by: Wed 23 Dec, 6:00 pm\nContact: Priya, 98xxxxxx10\n\nPlease stop sharing this after Wed 23 Dec, 6:00 pm.\nBlood is never bought or sold.',
  );
});

test('red-cell matches are never given for platelets, plasma or an unsure family', () => {
  for (const part of ['platelets', 'plasma', 'unsure']) {
    const text = writeRequest({ ...base, part });
    assert.match(text, /ask the hospital/);
    assert.doesNotMatch(text, /Donors who are/);
  }
});

test('empty fields leave no empty labels', () => {
  const text = writeRequest({ ...base, units: 1, place: '', until: '', contact: ' ' });
  assert.match(text, /1 unit\n/);
  assert.doesNotMatch(text, /Where:|Needed by:|Contact:|undefined|false|\n\n\n/);
});

test('times keep the clock the family typed', () => {
  assert.equal(when('2027-01-01T00:05'), 'Fri 1 Jan, 12:05 am');
  assert.equal(when('nonsense'), '');
});
