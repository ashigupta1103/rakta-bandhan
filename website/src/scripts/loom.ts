import { GROUPS, answer } from '../lib/blood';
import { threadPath } from '../lib/loom';

type Side = 'give' | 'need';

const loom = document.getElementById('loom')!;
const canvas = loom.querySelector('.threads')!;
const line = document.getElementById('loom-answer')!;
const drops = [...loom.querySelectorAll<HTMLButtonElement>('.drop')];
const still = matchMedia('(prefers-reduced-motion: reduce)');

const threads = [...canvas.querySelectorAll('path')].map((path) => ({
  path,
  i: Number(path.dataset.i),
  j: Number(path.dataset.j),
  pull: 0,
  speed: 0,
  goal: 0,
}));

let frame = 0;

/** A damped spring, so a chosen thread twangs like something pulled tight. */
function settle() {
  cancelAnimationFrame(frame);
  let last = performance.now();
  const step = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.032);
    last = now;
    let moving = false;
    for (const t of threads) {
      if (still.matches) {
        t.pull = t.goal;
        t.speed = 0;
      } else {
        t.speed += (-170 * (t.pull - t.goal) - 14 * t.speed) * dt;
        t.pull += t.speed * dt;
        if (Math.abs(t.speed) > 0.01 || Math.abs(t.pull - t.goal) > 0.002) moving = true;
        else t.pull = t.goal;
      }
      t.path.setAttribute('d', threadPath(t.i, t.j, t.pull));
    }
    if (moving) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

function choose(side: Side, n: number) {
  const near = side === 'give' ? 'i' : 'j';
  const far = side === 'give' ? 'j' : 'i';
  const matches = new Set<number>();
  for (const t of threads) {
    const on = t[near] === n;
    t.goal = on ? 1 : -0.35;
    t.path.classList.toggle('on', on);
    if (on) {
      matches.add(t[far]);
      canvas.append(t.path); // Draw it above the slack ones.
    }
  }
  for (const drop of drops) {
    const mine = drop.dataset.side === side;
    const at = Number(drop.dataset.n);
    drop.setAttribute('aria-pressed', String(mine && at === n));
    drop.classList.toggle('on', mine ? at === n : matches.has(at));
  }
  loom.dataset.on = side;
  line.textContent = answer(side, GROUPS[n]);
  // The request writer opens with the group already filled in.
  const write = document.querySelector<HTMLAnchorElement>('[data-write]');
  if (write) write.href = side === 'need' ? `/need-blood#group=${encodeURIComponent(GROUPS[n])}` : '/need-blood#write';
  settle();
}

for (const drop of drops) drop.addEventListener('click', () => choose(drop.dataset.side as Side, Number(drop.dataset.n)));
