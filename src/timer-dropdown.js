// GlassPopup's growing menu, adapted for an inline form with a fixed trigger.
// See vendor/liquid-glass-select/LICENSE.
import { MENU, smooth, stepSpring } from './vendor/liquid-glass-select.js';

export function menuFrames(open, previous) {
  const spring = {
    omega: 2 * Math.PI / (open ? MENU.open : MENU.close),
    zeta: 1 - (open ? MENU.openBounce : MENU.closeBounce)
  };
  const motion = previous ? {...previous} : {x: open ? 0 : 1, v: 0, content: open ? 0 : 1};
  const frames = [];
  const dt = 1 / 60;
  for (let i = 0; i < 120; i++) {
    const p = Math.max(0, motion.x);
    const rest = Math.abs(p - Number(open)) < .001 && Math.abs(motion.v) < .025;
    const x = p >= 1 ? p : p ** MENU.follow;
    const y = p >= 1 ? p : 1 - (1 - p) ** MENU.lead;
    frames.push({x, y, motion: {...motion}});
    if (rest) break;
    stepSpring(motion, Number(open), spring, dt);
    const reveal = smooth(MENU.contentFrom, MENU.contentTo, motion.x);
    motion.content = open ? Math.min(reveal, motion.content + dt / MENU.closeFade)
      : Math.max(0, Math.min(reveal, motion.content - dt / MENU.closeFade));
  }
  return frames;
}

export function initTimerDropdown({panel, config, form, prepare, reposition, closedTop}) {
  const trigger = config.querySelector('summary');
  const footer = config.parentElement;
  let running, closedHeight;

  function toggle(open) {
    const previous = running?.snapshot();
    running?.cancel();
    if (!config.open) {
      if (!open) return;
      closedHeight = panel.offsetHeight;
      config.open = true;
      prepare();
      reposition();
    }
    const finish = () => {
      if (!open) panel.scrollTop = 0;
      config.open = open;
      reposition();
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || panel.hidden) return finish();

    const source = trigger.getBoundingClientRect();
    const target = form.getBoundingClientRect();
    const parent = footer.getBoundingClientRect();
    const frame = panel.getBoundingClientRect();
    if (!target.width || !target.height) return finish();
    const frames = menuFrames(open, previous);
    if (frames.length < 2) return finish();
    const radius = parseFloat(getComputedStyle(form).borderTopLeftRadius);
    const panelRadius = getComputedStyle(panel).borderTopLeftRadius;
    const delta = closedTop(closedHeight) - frame.top;
    const lens = document.createElement('span');
    lens.className = 'timer-dropdown-lens';
    lens.setAttribute('aria-hidden', 'true');
    footer.append(lens);

    const shell = [], reveal = [], outer = [], scroll = [];
    const scrollTop = panel.scrollTop;
    for (const {x, y, motion} of frames) {
      const p = motion.x;
      // The gear is on the right. Keep the left-aligned labels soft until
      // the moving edge is close to their inset.
      const content = motion.content * smooth(.66, .98, x);
      const w = source.width + (target.width - source.width) * x;
      const h = source.height + (target.height - source.height) * y;
      const left = (source.left - target.left) * (1 - x);
      const top = (source.top - target.top) * (1 - y);
      const half = Math.min(w, h) / 2;
      const own = source.height / 2 + (radius - source.height / 2) * p;
      const round = Math.max(own, MENU.round * 2 * half);
      const r = Math.min(half, round + (own - round) * smooth(MENU.roundFrom, MENU.roundUntil, p));
      shell.push({
        left: (target.left - parent.left + left) + 'px',
        top: (target.top - parent.top + top) + 'px',
        width: w + 'px', height: h + 'px', borderRadius: r + 'px',
        opacity: smooth(0, MENU.frostTo, p) * (1 - content)
      });
      reveal.push({
        clipPath: `inset(${top}px ${target.width - left - w}px ${target.height - top - h}px ${left}px round ${r}px)`,
        opacity: content, filter: `blur(${MENU.contentBlur * (1 - content)}px)`
      });
      // Reveal the parent glass along with the menu, keeping bottom anchors
      // in place without resizing the panel or its WebGL canvas each frame.
      const remaining = Math.max(0, 1 - y);
      if (scrollTop) scroll.push({transform: `translateY(${scrollTop * remaining}px)`});
      outer.push({
        clipPath: `inset(0 0 ${Math.max(0, frame.height - closedHeight) * remaining}px round ${panelRadius})`,
        transform: `translateY(${delta * remaining}px)`
      });
    }
    const duration = (frames.length - 1) * 1000 / 60;
    const options = {duration, fill: 'both'};
    const surface = form.animate(reveal, options);
    const animations = [surface, lens.animate(shell, options), panel.animate(outer, options)];
    if (scrollTop) {
      for (const child of panel.querySelectorAll(':scope > .timer-body, :scope > .window-handle')) {
        animations.push(child.animate(scroll, options));
      }
    }
    function cancel() {
      clearTimeout(timeout);
      window.removeEventListener('resize', complete);
      animations.forEach(a => a.cancel());
      lens.remove();
      running = null;
    }
    function complete() {
      if (running?.cancel !== cancel) return;
      cancel();
      finish();
    }
    const timeout = setTimeout(complete, duration + 150);
    running = {
      open, cancel, complete,
      snapshot: () => frames[Math.round(surface.currentTime / duration * (frames.length - 1))].motion
    };
    window.addEventListener('resize', complete, {once: true});
    surface.finished.then(complete, () => {});
  }

  trigger.addEventListener('click', event => {
    event.preventDefault();
    toggle(!(running?.open ?? config.open));
  });
  config.addEventListener('toggle', () => {
    if (!config.open) running?.cancel();
  });
  form.addEventListener('submit', () => toggle(false));
  return {
    close: () => toggle(false),
    finish: () => running?.complete()
  };
}
