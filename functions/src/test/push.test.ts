import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildMessage } from '../index';

const aps = (channel: Parameters<typeof buildMessage>[1]['channel']) =>
  buildMessage('t', { title: 'T', body: 'B', channel, data: {} }).apns?.payload?.aps;

test('iPhone: urgent rings the bundled sound, night requests are silent, others chime', () => {
  assert.equal(aps('urgent_alerts')?.sound, 'urgent_alert.wav');
  assert.equal(aps('urgent_alerts')?.['interruption-level'], 'time-sensitive');
  assert.equal(aps('requests_quiet')?.sound, undefined);
  assert.equal(aps('requests_quiet')?.['interruption-level'], 'passive');
  assert.equal(aps('requests')?.sound, 'default');
});
