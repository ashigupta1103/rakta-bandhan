import { donorsFor, list, show, type Group } from './blood.ts';

export interface BloodRequest {
  group: Group;
  part: 'red' | 'platelets' | 'plasma' | 'unsure';
  units: number;
  place: string;
  /** Local time from the form, "2026-12-23T18:00". */
  until: string;
  contact: string;
}

const PARTS = { red: 'blood', platelets: 'platelets', plasma: 'plasma', unsure: 'blood' };

/** "Wed 23 Dec, 6:00 pm". Read as written, so the phone's time zone cannot shift it. */
export function when(local: string): string {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(local)) return '';
  const date = new Date(`${local.slice(0, 16)}:00Z`);
  if (Number.isNaN(+date)) return '';
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date).replace(',', '');
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(date).toLowerCase();
  return `${day}, ${time.replace(/\s/g, ' ')}`;
}

/** The message a family sends: what, who can help, where, until when, whom to call. */
export function writeRequest(r: BloodRequest): string {
  const stop = when(r.until);
  return [
    `${show(r.group)} ${PARTS[r.part]} needed, ${r.units} ${r.units === 1 ? 'unit' : 'units'}`,
    // Platelets and plasma follow other rules, so only the hospital can say who matches.
    r.part === 'red' ? `Donors who are ${list(donorsFor(r.group), 'or')} can help.` : 'Please ask the hospital which blood groups can help.',
    '',
    r.place.trim() && `Where: ${r.place.trim()}`,
    stop && `Needed by: ${stop}`,
    r.contact.trim() && `Contact: ${r.contact.trim()}`,
    '',
    stop ? `Please stop sharing this after ${stop}.` : 'Please check that it is still needed before you share it.',
    'Blood is never bought or sold.',
  ]
    .filter((line) => typeof line === 'string')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}
