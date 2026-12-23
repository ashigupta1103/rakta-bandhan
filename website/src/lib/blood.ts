/**
 * Red-cell compatibility. The app has the same table (bloodCompatibility in
 * lib/services/backend.dart); tests/blood.test.mjs fails if they ever differ.
 */
export const GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;
export type Group = (typeof GROUPS)[number];

/** A donor can give when the patient already has every antigen the donor has. */
export const canGive = (donor: Group, patient: Group) =>
  ['A', 'B', '+'].every((antigen) => !donor.includes(antigen) || patient.includes(antigen));

export const donorsFor = (patient: Group) => GROUPS.filter((g) => canGive(g, patient));
export const patientsFor = (donor: Group) => GROUPS.filter((g) => canGive(donor, g));

/** "O−" with a real minus sign, for the screen. */
export const show = (g: Group) => g.replace('-', '\u2212');
/** "O negative", for screen readers. */
export const say = (g: Group) => g.replace('-', ' negative').replace('+', ' positive');

export const list = (groups: readonly Group[], word: 'and' | 'or') =>
  groups.length < 2 ? groups.map(show).join('') : `${groups.slice(0, -1).map(show).join(', ')} ${word} ${show(groups.at(-1)!)}`;

export const answer = (side: 'give' | 'need', g: Group) =>
  side === 'give'
    ? `${show(g)} can give to ${list(patientsFor(g), 'and')}.`
    : `${show(g)} can receive from ${list(donorsFor(g), 'or')}.`;
