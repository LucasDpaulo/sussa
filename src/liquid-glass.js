import { mountTabLens } from './vendor/liquid-glass-select.js';

export function initLiquidGlass() {
  const reduced = matchMedia('(prefers-reduced-transparency: reduce)');

  function alignSelection(tabs) {
    if (tabs.hasAttribute('data-tab-lens') || tabs.classList.contains('liquid-held')) return;
    const selected = tabs.querySelector('button.active,button[aria-pressed=true]');
    if (!selected) return;
    tabs.style.setProperty('--selection-left', `${selected.offsetLeft}px`);
    tabs.style.setProperty('--selection-top', `${selected.offsetTop}px`);
    tabs.style.setProperty('--selection-width', `${selected.offsetWidth}px`);
    tabs.style.setProperty('--selection-height', `${selected.offsetHeight}px`);
  }

  // Mantém o indicador e o arraste simples se a lente WebGL estiver indisponível.
  document.querySelectorAll('.mode-tabs,.yt-tabs:not(.yt-account)').forEach(tabs => {
    tabs.classList.add('liquid-tabs');
    const indicator = document.createElement('span');
    indicator.className = 'liquid-mode-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    tabs.prepend(indicator);
    let unmount;
    function updateLens() {
      const enabled = !reduced.matches;
      if (enabled && !unmount) unmount = mountTabLens(tabs);
      if (!enabled && unmount) { unmount(); unmount = undefined; }
      alignSelection(tabs);
    }
    updateLens();
    reduced.addEventListener('change', updateLens);
    tabs.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const buttons = [...tabs.querySelectorAll('button:enabled')].filter(b => b.offsetWidth);
      const index = buttons.indexOf(event.target);
      if (index < 0) return;
      event.preventDefault();
      const next = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons.at(-1)
        : buttons[(index + (event.key === 'ArrowLeft' ? -1 : 1) + buttons.length) % buttons.length];
      next.focus();
      next.click();
    });
    new ResizeObserver(() => alignSelection(tabs)).observe(tabs);
    new MutationObserver(() => alignSelection(tabs)).observe(tabs, {
      subtree: true, attributes: true, attributeFilter: ['class','aria-pressed','hidden']
    });
    let drag, suppressClick = false;
    tabs.addEventListener('pointerdown', event => {
      if (unmount || event.button !== 0) return;
      const button = event.target.closest('button.active,button[aria-pressed=true]');
      if (!button) return;
      const buttons = [...tabs.querySelectorAll('button')].filter(item => !item.hidden && item.offsetWidth);
      drag = { id: event.pointerId, startX: event.clientX, left: button.offsetLeft, width: button.offsetWidth, moved: false, target: button, buttons };
      tabs.classList.add('liquid-held');
      tabs.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    tabs.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      const delta = event.clientX - drag.startX;
      drag.moved ||= Math.abs(delta) > 4;
      if (!drag.moved) return;
      const buttons = drag.buttons;
      tabs.classList.add('liquid-dragging');
      const left = Math.max(buttons[0].offsetLeft, Math.min(buttons.at(-1).offsetLeft, drag.left + delta));
      tabs.style.setProperty('--selection-left', `${left}px`);
      tabs.style.setProperty('--liquid-stretch', String(1 + Math.min(Math.abs(delta) / 450, .16)));
      const center = left + drag.width / 2;
      drag.target = buttons.reduce((best, candidate) => Math.abs(candidate.offsetLeft + candidate.offsetWidth / 2 - center) < Math.abs(best.offsetLeft + best.offsetWidth / 2 - center) ? candidate : best);
      event.preventDefault();
    });
    const finishDrag = (event, cancelled = false) => {
      if (!drag || event.pointerId !== drag.id) return;
      const finished = drag;
      drag = undefined;
      tabs.classList.remove('liquid-held', 'liquid-dragging');
      tabs.style.removeProperty('--liquid-stretch');
      if (!cancelled && finished.moved) {
        finished.target.click();
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 0);
      }
      alignSelection(tabs);
      if (tabs.hasPointerCapture(event.pointerId)) tabs.releasePointerCapture(event.pointerId);
    };
    tabs.addEventListener('pointerup', event => finishDrag(event));
    tabs.addEventListener('pointercancel', event => finishDrag(event, true));
    tabs.addEventListener('lostpointercapture', event => finishDrag(event, true));
    tabs.addEventListener('keydown', event => {
      if (event.key === 'Escape' && drag) { finishDrag({ pointerId: drag.id }, true); event.preventDefault(); }
    });
    tabs.addEventListener('click', event => {
      if (suppressClick && event.detail !== 0) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
  });
}
