/**
 * Two threads, one from each side, tie the interlocked heart of the logo.
 * Drawn in real pixels so the heart keeps its shape at every width.
 */
const svg = document.getElementById('knot') as unknown as SVGSVGElement;

function tie() {
  const width = svg.clientWidth;
  const size = width > 800 ? 1.7 : 1.35;
  const left = width / 2 - 60 * size;
  const top = 34;
  const edge = width / 16;
  const at = (x: number, y: number) => `${(left + x * size).toFixed(1)} ${(top + y * size).toFixed(1)}`;
  const r = (20.36 * size).toFixed(2);
  const middle = width / 2;
  const tip = top + 88 * size;
  const low = tip + 42 * size + 20;
  // The left thread runs under the tip into the right side of the heart. The right thread mirrors it.
  const asker = `M${edge} -2V${tip - 40}C${edge} ${low} ${middle - 58 * size} ${tip + 58 * size} ${at(60, 88)}L${at(103.5, 44.4)}A${r} ${r} 0 0 0 ${at(74.7, 15.6)}L${at(48, 42.3)}C${at(40, 50.3)} ${at(40, 62)} ${at(48, 70)}L${at(56, 78)}`;
  const donor = `M${width - edge} -2V${tip - 40}C${width - edge} ${low} ${middle + 58 * size} ${tip + 58 * size} ${at(60, 88)}L${at(16.5, 44.4)}A${r} ${r} 0 0 1 ${at(45.3, 15.6)}L${at(72, 42.3)}C${at(80, 50.3)} ${at(80, 62)} ${at(72, 70)}L${at(64, 78)}`;
  const crossing = `M${at(52, 22.3)}L${at(68, 38.3)}`;
  svg.innerHTML = `<path class="end" d="${asker}"/><path class="gap" d="${crossing}"/><path class="end" d="${donor}"/>`;
}

tie();
new ResizeObserver(tie).observe(svg);

// Both ends draw together, once, when the heart comes into view.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && svg.getBoundingClientRect().top > innerHeight) {
  svg.style.visibility = 'hidden';
  new IntersectionObserver(
    ([entry], self) => {
      if (!entry.isIntersecting) return;
      self.disconnect();
      svg.style.visibility = '';
      for (const path of svg.querySelectorAll<SVGPathElement>('.end')) {
        const length = path.getTotalLength();
        path.animate([{ strokeDasharray: `0 ${length}` }, { strokeDasharray: `${length} 0` }], {
          duration: 1400,
          easing: 'cubic-bezier(0.77, 0, 0.175, 1)',
        });
      }
      svg.querySelector('.gap')!.animate([{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], 1400);
    },
    { threshold: 0.55 },
  ).observe(svg);
}
