import { mountTimerPopup, MORPH, smooth, stepSpring } from './vendor/liquid-glass-select.js';

export function menuPosition(panel, width, viewportWidth, viewportHeight) {
  const left = Math.max(12, Math.min(panel.left + (panel.width - width) / 2, viewportWidth - width - 12));
  // Keep enough space to scroll when the timer is parked at the bottom.
  const lift = Math.max(0, Math.min(panel.top - 12, panel.bottom + 10 + 180 + 12 - viewportHeight));
  const top = panel.bottom + 10 - lift;
  return {left, top, lift, maxHeight: viewportHeight - top - 12};
}

// Fallback for browsers without WebGL2.
export function menuFrames(source, width, height, {dx, dy}) {
  const lead = {x:0, v:0}, cross = {x:0, v:0}, calm = {x:0, v:0}, drop = {x:0, v:0};
  const frames = [];
  const dt = 1 / 60;
  for (let i = 0; i <= 48; i++) {
    const x = i === 48 ? 1 : cross.x;
    const y = i === 48 ? 1 : lead.x;
    const sx = x + (1 - x) * source.width / width;
    const sy = y + (1 - y) * source.height / height;
    const offset = i === 48 ? 0 : MORPH.drop * Math.max(0, y - drop.x);
    frames.push({
      transform: `translate(${dx * (1 - x)}px, ${dy * (1 - y) - offset}px) scale(${sx}, ${sy})`,
      opacity: smooth(0, MORPH.contentFade, calm.x),
      borderRadius: 28 + 110 * (1 - smooth(MORPH.cornersFrom, 1, calm.x)) + 'px'
    });
    stepSpring(lead, 1, {omega:MORPH.openSpeed, zeta:MORPH.openDamping}, dt);
    stepSpring(cross, 1, {omega:MORPH.crossSpeed, zeta:MORPH.crossDamping}, dt);
    stepSpring(calm, 1, {omega:MORPH.calmSpeed, zeta:1}, dt);
    if (i * dt >= MORPH.dropDelay - MORPH.openDelay) {
      stepSpring(drop, 1, {omega:MORPH.dropSpeed, zeta:MORPH.dropDamping}, dt);
    }
  }
  return frames;
}

export function initTimerDropdown({panel, trigger, config, form, prepare}) {
  form.dataset.glassList = '';
  mountTimerPopup(trigger, config);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let animation, timeout;

  function reposition() {
    if (config.hidden) return;
    panel.style.removeProperty('translate');
    const bounds = panel.getBoundingClientRect();
    config.style.width = Math.max(320, bounds.width) + 'px';
    const pos = menuPosition(bounds, config.offsetWidth, innerWidth, innerHeight);
    if (pos.lift) panel.style.translate = `0 -${pos.lift}px`;
    config.style.left = pos.left + 'px';
    config.style.top = pos.top + 'px';
    config.style.setProperty('--timer-available', Math.max(60, pos.maxHeight - 2 * config.clientTop) + 'px');
  }

  function dismiss() {
    clearTimeout(timeout);
    animation?.cancel();
    animation = null;
    config.hidden = true;
    config.removeAttribute('data-open');
    config.removeAttribute('data-ending-style');
    panel.style.removeProperty('translate');
    trigger.setAttribute('aria-expanded', 'false');
  }

  function fallback(open) {
    if (!animation) {
      const source = trigger.getBoundingClientRect();
      const target = config.getBoundingClientRect();
      const frames = menuFrames(source, target.width, target.height, {
        dx: source.left + source.width / 2 - target.left - target.width / 2,
        dy: source.top + source.height / 2 - target.top - target.height / 2
      });
      animation = new Animation(new KeyframeEffect(config, frames, {duration:(frames.length - 1) * 1000 / 60, fill:'both'}));
      animation.onfinish = () => {
        if (!config.hasAttribute('data-open')) dismiss();
        else {
          animation.cancel();
          animation = null;
        }
      };
    }
    animation.playbackRate = open ? 1 : -MORPH.closePace;
    animation.play();
  }

  // Software rendering can take longer than the watchdog interval.
  // Only force dismissal if the lens has stopped making progress.
  function watchClose() {
    const zoom = form.style.getPropertyValue('--glass-zoom');
    timeout = setTimeout(() => {
      if (form.style.getPropertyValue('--glass-zoom') === zoom) dismiss();
      else watchClose();
    }, 4000);
  }

  function toggle(open) {
    clearTimeout(timeout);
    if (open && config.hidden) {
      config.hidden = false;
      form.scrollTop = 0;
      prepare();
      reposition();
    }
    trigger.setAttribute('aria-expanded', String(open));
    config.toggleAttribute('data-open', open);
    config.removeAttribute('data-ending-style');
    if (open) config.focus({preventScroll:true});
    if (reduced.matches) {
      if (!open) dismiss();
    } else if (config.hasAttribute('data-glass-off')) {
      fallback(open);
    } else if (!open) {
      config.dataset.endingStyle = '';
      // GlassPopup finishes the hold animation once the lens reaches the gear.
      watchClose();
    }
  }

  config.addEventListener('animationend', event => {
    if (event.target.parentElement === config && event.target.hasAttribute('data-glass-hold')
      && config.hasAttribute('data-ending-style')) dismiss();
  });
  function close() {
    toggle(false);
    trigger.focus({preventScroll:true});
  }
  trigger.addEventListener('click', () => toggle(!config.hasAttribute('data-open')));
  document.addEventListener('pointerdown', event => {
    if (!config.hasAttribute('data-open') || trigger.contains(event.target) || config.contains(event.target)
      || event.target.closest('[data-glass-popup]')) return;
    toggle(false);
  }, true);
  form.addEventListener('submit', close);
  return {close, dismiss, reposition};
}
