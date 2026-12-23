// The website and the app must never disagree about who can give to whom.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { GROUPS, answer, donorsFor, patientsFor } from '../src/lib/blood.ts';
import { THREADS } from '../src/lib/loom.ts';

const dart = readFileSync(new URL('../../lib/services/backend.dart', import.meta.url), 'utf8');
const table = dart.slice(dart.indexOf('const bloodCompatibility'), dart.indexOf('};', dart.indexOf('const bloodCompatibility')));
const app = Object.fromEntries(
  [...table.matchAll(/'([ABO]+[+-])': \[([^\]]+)\]/g)].map(([, to, from]) => [to, [...from.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()]),
);

test('the site matches the app for all eight groups', () => {
  assert.equal(Object.keys(app).length, 8);
  for (const g of GROUPS) assert.deepEqual([...donorsFor(g)].sort(), app[g], g);
});

test('both directions agree and every match is a thread', () => {
  for (const d of GROUPS) for (const p of GROUPS) assert.equal(patientsFor(d).includes(p), donorsFor(p).includes(d));
  assert.equal(THREADS.length, 27);
});

test('answers read as plain sentences', () => {
  assert.equal(answer('need', 'O-'), 'O\u2212 can receive from O\u2212.');
  assert.equal(answer('need', 'B+'), 'B+ can receive from O\u2212, O+, B\u2212 or B+.');
  assert.equal(answer('give', 'O+'), 'O+ can give to O+, A+, B+ and AB+.');
});
