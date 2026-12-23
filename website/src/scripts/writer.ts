import { GROUPS, type Group } from '../lib/blood';
import { writeRequest, type BloodRequest } from '../lib/request';

const form = document.getElementById('writer') as HTMLFormElement;
const output = document.getElementById('message')!;
const whatsapp = document.getElementById('whatsapp') as HTMLAnchorElement;
const copy = document.getElementById('copy') as HTMLButtonElement;
const status = document.getElementById('copied')!;
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;

/** Six hours from now, to the next half hour, as the form wants it. */
function soon() {
  const at = new Date(Date.now() + 6 * 3600e3);
  at.setMinutes(at.getMinutes() < 30 ? 30 : 60, 0, 0);
  return new Date(+at - at.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
}

function update() {
  const text = writeRequest({
    group: field('group').value as Group,
    part: field('part').value as BloodRequest['part'],
    units: Math.min(20, Math.max(1, Math.round(Number(field('units').value)) || 1)),
    place: field('place').value,
    until: field('until').value,
    contact: field('contact').value,
  });
  output.textContent = text;
  whatsapp.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  status.textContent = '';
}

function groupFromLink() {
  const wanted = new URLSearchParams(location.hash.slice(1)).get('group') as Group | null;
  if (!wanted || !GROUPS.includes(wanted)) return;
  field('group').value = wanted;
  document.getElementById('write')!.scrollIntoView();
}

field('until').value = soon();
groupFromLink();
update();
form.addEventListener('input', update);
form.addEventListener('submit', (e) => e.preventDefault());
addEventListener('hashchange', () => {
  groupFromLink();
  update();
});

copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(output.textContent!);
    status.textContent = 'Copied. Paste it into any chat.';
  } catch {
    getSelection()!.selectAllChildren(output);
    status.textContent = 'The message is selected. Copy it from here.';
  }
});
