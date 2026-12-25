// The tear on the first picture. It falls out of the full stop in the headline,
// follows the pointer and grows a little with every click.
(() => {
  const screen = document.querySelector('.screen'), drop = screen.querySelector('.drop'),
        body = drop.querySelector('.body'), dot = document.querySelector('.dot');
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const css = getComputedStyle(screen);
  let home, at, to, frame = 0, stacks = 0;

  const reset = () => {
    screen.style.removeProperty('--x');
    screen.style.removeProperty('--y');
    home = { x: +css.getPropertyValue('--x'), y: +css.getPropertyValue('--y') };
    at = { ...home };
    to = { ...home };
    body.style.transform = '';
  };
  const step = () => {
    const k = calm.matches ? 1 : .15, dx = (to.x - at.x) * k, dy = (to.y - at.y) * k;
    at.x += dx;
    at.y += dy;
    const rest = Math.hypot(to.x - at.x, to.y - at.y) < .0004;
    if (rest) at = { ...to };
    screen.style.setProperty('--x', at.x.toFixed(5));
    screen.style.setProperty('--y', at.y.toFixed(5));
    // the tip trails behind the movement
    body.style.transform = rest || calm.matches ? '' : `rotate(${Math.max(-16, Math.min(16, dx * -900)).toFixed(2)}deg)`;
    frame = rest ? 0 : requestAnimationFrame(step);
  };
  const go = p => { to = p; frame ||= requestAnimationFrame(step); };
  const point = e => {
    const r = screen.getBoundingClientRect(), c = v => Math.min(1, Math.max(0, v));
    return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) };
  };

  reset();
  screen.addEventListener('pointermove', e => go(point(e)));
  screen.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') go({ ...home }); });
  screen.addEventListener('click', e => {
    go(point(e));
    stacks = Math.min(5, stacks + 1);
    screen.style.setProperty('--s', stacks);
  });
  for (const w of [699, 999]) matchMedia(`(max-width:${w}px)`).addEventListener('change', reset);

  if (calm.matches || scrollY > 200 || !body.animate) return;
  body.style.opacity = 0;
  const ready = Promise.all([document.fonts.ready, ...[...screen.querySelectorAll('img')].map(i => i.decode().catch(() => {}))]);
  Promise.race([ready, new Promise(r => setTimeout(r, 1800))]).then(() => {
    const d = dot.getBoundingClientRect(), b = drop.getBoundingClientRect(), s = d.width / b.width;
    const x = d.left + d.width / 2 - b.left - b.width / 2, y = d.top + d.height * .638 - b.top - b.height * .638;
    // sideways at a steady speed, downwards ever faster
    const fall = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i / 8).map(t => ({
      transform: `translate(${x * (1 - t)}px,${y * (1 - t * t)}px) scale(${s * (1 + .4 * t)},${s * (1 + .8 * t)})`, offset: t * .4
    }));
    body.style.opacity = '';
    drop.querySelector('.tint').animate([{ opacity: 1 }, { opacity: 1, offset: .4 }, { opacity: 0, offset: .7 }, { opacity: 0 }], 1500);
    body.animate([
      ...fall,
      { transform: `translate(0,0) scale(${s * 1.4},${s * 1.8})`, offset: .4, easing: 'cubic-bezier(.2,.9,.3,1)' },
      { transform: 'translate(0,0) scale(1.07,1.02)', offset: .72, easing: 'ease-in-out' },
      { transform: 'translate(0,0) scale(.985,1.01)', offset: .87, easing: 'ease-in-out' },
      { transform: 'translate(0,0) scale(1)' }
    ], { duration: 1500 });
    dot.animate([
      { transform: 'scale(0)', offset: 0 }, { transform: 'scale(0)', offset: .45 },
      { transform: 'scale(1.15)', offset: .8 }, { transform: 'scale(1)' }
    ], { duration: 1100, easing: 'ease-out' });
  });
})();
