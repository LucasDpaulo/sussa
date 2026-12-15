// Adapted from GlassPopup's bottom morph (vendor/liquid-glass-select/LICENSE).
// The trigger lives at the saved panel centre instead of on the sidebar.
import { MORPH as m, smooth, stepSpring } from './vendor/liquid-glass-select.js';

export function panelMotion(width, height, radius, open, previous) {
  const seedW = Math.min(146, width), seedH = Math.min(48, height);
  const tall = height - seedH >= width - seedW;
  const spring = (x = open ? 0 : 1) => ({ x, v: 0 });
  const state = previous ? structuredClone(previous) : {
    lead: spring(), cross: spring(), calm: spring(), drop: spring(), recoil: spring(0),
    content: open ? 0 : 1, visibility: open ? 0 : 1
  };
  const { lead, cross, calm, drop, recoil } = state;
  if (open && !previous) recoil.v = m.kick / m.weight;
  const goal = Number(open);
  const dt = 1 / 60;
  const frames = [];
  // Sample the kit's analytical springs for the browser animation timeline.
  // Retain velocities so a second click can reverse an unfinished motion.
  for (let i = 0; i <= 90; i++) {
    const time = i * dt;
    const x = tall ? cross.x : lead.x;
    const y = tall ? lead.x : cross.x;
    const w = seedW + (width - seedW) * x;
    const h = seedH + (height - seedH) * y;
    const round = Math.min(w, h) / 2;
    const r = round + (radius - round) * smooth(m.cornersFrom, 1, calm.x);
    const lift = -m.throw * recoil.x * (1 - y);
    const shift = lift + m.drop * Math.max(0, lead.x - drop.x);
    const blur = m.contentBlur * (1 - smooth(0, 1, calm.x));
    frames.push({ w, h, r, shift, blur, state: structuredClone(state) });
    const distance = Math.max(...[lead, cross, calm, drop].map(s => Math.abs(s.x - goal)));
    if (distance < .004 && Math.abs(shift) < .25) break;

    function advance(s, speed, damping = 1) {
      stepSpring(s, goal, {omega: open ? speed : m.closeSpeed, zeta: open ? damping : 1}, dt);
    }
    if (!open || previous || time >= m.openDelay) {
      advance(lead, m.openSpeed, m.openDamping);
      advance(cross, m.crossSpeed, m.crossDamping);
      advance(calm, m.calmSpeed);
    }
    if (!open || previous || time >= m.dropDelay) advance(drop, m.dropSpeed, m.dropDamping);
    stepSpring(recoil, 0, {
      omega: open ? m.swingSpeed / Math.sqrt(m.weight) : m.closeSpeed,
      zeta: open ? m.swingDamping : 1
    }, dt);
    const focus = smooth(0, m.contentFade, calm.x);
    state.content = open ? Math.min(focus, state.content + dt / m.closeFade) : Math.min(focus, Math.max(0, state.content - dt / m.closeFade));
    state.visibility = open ? Math.min(1, state.visibility + dt / .06)
      : Math.min(state.visibility, smooth(.004, .08, lead.x));
  }
  // Play the sampled curve faster without losing frames when reversing it.
  const speed = open ? 1.35 : 1.25;
  return {frames, duration: (frames.length - 1) * dt * 1000 / speed};
}
