export const supportDeliveryMode = (enabled: boolean, emulator: boolean) => !enabled ? 'disabled' : emulator ? 'local-only' : 'send';

export type ChannelResult = 'sent' | 'skipped' | 'failed';

/** One channel failing while the other got through is 'partial', not 'failed'. */
export function deliveryState(push: ChannelResult, email: ChannelResult): 'sent' | 'partial' | 'failed' | 'no-channel' {
  const results = [push, email];
  if (results.includes('failed')) return results.includes('sent') ? 'partial' : 'failed';
  return results.includes('sent') ? 'sent' : 'no-channel';
}

export function supportContent(body: string) {
  if (!body.trim() || body.length > 2000) throw new Error('Invalid support reply');
  const escaped = body.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  return { subject: 'A reply from Rakta Bandhan support', text: `${body}\n\nOpen Help & support → My reports in Rakta Bandhan.`,
    html: `<p style="white-space:pre-wrap">${escaped}</p><p>Open Help &amp; support → My reports in Rakta Bandhan.</p>` };
}
