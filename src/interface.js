import { mountGlassSelect } from './vendor/liquid-glass-select.js';
import { panelMotion } from './panel-motion.js';

// Small, cancellable transitions; reduced motion also applies to JS animations.
const transitions = new WeakMap();
export function transitionSurface(element, open, done = () => {}) {
  const previous = transitions.get(element);
  const from = previous ? { opacity: getComputedStyle(element).opacity, transform: getComputedStyle(element).transform } : null;
  previous?.cancel();
  const resting = { opacity: 1, transform: 'translateY(0) scale(1)' };
  const collapsed = { opacity: 0, transform: 'translateY(6px) scale(.975)' };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { transitions.delete(element); done(); return; }
  const duration = open ? 220 : 160;
  const animation = element.animate([from || (open ? collapsed : resting), open ? resting : collapsed], {
    duration, easing: open ? 'cubic-bezier(.2,.8,.2,1)' : 'cubic-bezier(.4,0,1,1)', fill: 'both'
  });
  transitions.set(element, animation);
  const finish = () => {
    if (transitions.get(element) !== animation) return;
    transitions.delete(element); done(); animation.cancel();
  };
  animation.finished.then(finish).catch(() => {});
  // Com a janela coberta ou escondida, o navegador pode parar de desenhar e a animação não termina;
  // o estado final (fechar o diálogo, por exemplo) não pode depender disso.
  setTimeout(finish, duration + 150);
}

// Floating panels unfold at their saved location, independently of the sidebar.
const panelMotions = new WeakMap();

export function finishPanelMotion(panel) {
  panelMotions.get(panel)?.finish();
}

export function transitionPanel(panel, open, done) {
  const previous = panelMotions.get(panel);
  const state = previous?.snapshot();
  previous?.cancel();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }

  const {left, top, width, height} = panel.getBoundingClientRect();
  const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius);
  const {frames, duration} = panelMotion(width, height, radius, open, state);
  if (!duration) { done(); return; }

  // The temporary lens supplies the luminous rim while the real glass and
  // its content move together. Neither layer changes the panel layout.
  const lens = document.createElement('div');
  lens.className = 'panel-lens';
  lens.setAttribute('aria-hidden', 'true');
  lens.dataset.glassSkip = '';
  Object.assign(lens.style, {
    left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`,
    zIndex: panel.style.zIndex
  });
  panel.after(lens);
  panel.dataset.unfolding = '';
  const options = {duration, fill: 'both'};
  const shell = [], reveal = [], content = [];
  for (const {w, h, r, shift, blur, state} of frames) {
    const sx = w / width, sy = h / height;
    const transform = `translateY(${shift}px) scale(${sx},${sy})`;
    const borderRadius = `${r / sx}px / ${r / sy}px`;
    shell.push({transform, borderRadius, opacity: state.visibility * (1 - state.content)});
    reveal.push({transform, clipPath: `inset(0 round ${borderRadius})`, opacity: Math.min(1, state.content * 2)});
    content.push({opacity: state.content, filter: `blur(${blur}px)`});
  }
  const surface = panel.animate(reveal, options);
  const animations = [surface, lens.animate(shell, options)];
  for (const child of panel.children) {
    if (child.matches('.workspace-card-surface, .sr-only, [hidden], [popover]')) continue;
    const alpha = Number(getComputedStyle(child).opacity);
    animations.push(child.animate(content.map(({opacity, filter}) => ({opacity: opacity * alpha, filter})), options));
  }
  function snapshot() {
    const index = Math.round(surface.currentTime / duration * (frames.length - 1));
    return frames[Math.min(index, frames.length - 1)].state;
  }
  function cancel() {
    clearTimeout(timeout);
    window.removeEventListener('resize', finish);
    panelMotions.delete(panel);
    delete panel.dataset.unfolding;
    animations.forEach(animation => animation.cancel());
    lens.remove();
  }
  function finish() {
    if (panelMotions.get(panel)?.finish !== finish) return;
    cancel();
    done();
  }
  const timeout = setTimeout(finish, duration + 150);
  panelMotions.set(panel, {cancel, finish, snapshot});
  window.addEventListener('resize', finish, {once: true});
  surface.finished.then(finish, () => {});
}

export function initDialogs() {
  document.querySelectorAll('dialog').forEach(dialog => {
    // Initial dialog focus must not activate contextual help.
    const heading = dialog.querySelector('h2');
    if (heading) {
      heading.tabIndex = -1;
      heading.setAttribute('autofocus', '');
    }
    const nativeShow = dialog.showModal.bind(dialog), nativeClose = dialog.close.bind(dialog);
    let closing = false;
    dialog.showModal = () => { closing = false; nativeShow(); transitionSurface(dialog, true); };
    dialog.close = value => {
      if (!dialog.open || closing) return;
      closing = true;
      transitionSurface(dialog, false, () => { nativeClose(value); closing = false; });
    };
    dialog.addEventListener('cancel', event => { event.preventDefault(); dialog.close(); });
    let outside = false;
    const isOutside = event => {
      const r = dialog.getBoundingClientRect();
      return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
    };
    dialog.addEventListener('pointerdown', event => { outside = event.target === dialog && isOutside(event); });
    dialog.addEventListener('click', event => { if (outside && event.target === dialog && isOutside(event)) dialog.close(); outside = false; });
  });
}

const paths = {
  fullscreen: '<path d="M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4"/>',
  appearance: '<circle cx="12" cy="12" r="3.2"/><path d="M10 3h4l.6 2.2 1.8 1 2.2-.6 2 3.5-1.6 1.6v2.6l1.6 1.6-2 3.5-2.2-.6-1.8 1L14 21h-4l-.6-2.2-1.8-1-2.2.6-2-3.5L5 13.3v-2.6L3.4 9.1l2-3.5 2.2.6 1.8-1Z"/>',
  hero: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6M12 2v3"/>',
  notes: '<rect x="4" y="3" width="16" height="18" rx="4"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  tasks: '<rect x="4" y="4" width="16" height="17" rx="4"/><path d="m8 12 3 3 5-6M9 4V2h6v2"/>',
  sound: '<path d="m11 5-5 4H3v6h3l5 4zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>',
  rain: '<path d="M7 14H6a4 4 0 0 1-.6-7.9A6 6 0 0 1 17 5a4.5 4.5 0 0 1 1 8.9M8 17l-1 3M13 16l-1 3M18 17l-1 3"/>',
  ocean: '<path d="M3 7c3-4 6 4 9 0s6 4 9 0M3 12c3-4 6 4 9 0s6 4 9 0M3 17c3-4 6 4 9 0s6 4 9 0"/>',
  fire: '<path d="M12 3c1 5 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 3-6 0 3 2 4 2 4s2-4 1-9Z"/>',
  waves: '<path d="M2 12h3l3-7 5 14 3-7h6"/>',
  player: '<path d="M9 17V5l11-2v12M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
  stats: '<path d="M4 20V4M4 20h17M9 16v-5M14 16V7M19 16v-8"/>',
  spaces: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="15.5" cy="8.5" r="1.5"/><path d="m3 17 6-6 5 5 3-3 4 4"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  minimize: '<path d="M6 12h12"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>',
  muted: '<path d="m11 5-5 4H3v6h3l5 4zM16 9.5l5 5M21 9.5l-5 5"/>',
  fitContain: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><rect x="7" y="8.5" width="10" height="7" rx="1"/>',
  fitCover: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>'
};
export const icon = name => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;

// Keep secondary explanations available without competing with the controls.
export function initContextHelp() {
  const groups = [
    ['#viewport-1-winner-notes', 'Sobre as notas', ['.notes-help']],
    ['#viewport-1-winner-stats', 'Sobre as estatísticas', ['.stats-help', '.stats-footer>span']],
    ['#viewport-1-winner-spaces', 'Sobre os ambientes', ['.panel-content>.hint', '.panel-content>small']],
    ['#viewport-1-winner-player', 'Sobre a mídia', ['.hint']],
    ['#viewport-1-winner-sound', 'Sobre os sons', ['.hint', 'details>small']],
    ['#viewport-1-winner-tasks', 'Sobre as tarefas', ['footer']],
    ['#settings', 'Sobre as configurações', [':scope>p']],
  ];
  let active = null;
  for (const [selector, title, selectors] of groups) {
    const host = document.querySelector(selector);
    const notes = selectors.flatMap(s => [...host.querySelectorAll(s)]).filter(note => !note.id);
    if (!notes.length) continue;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'info-button'; button.textContent = 'i';
    button.setAttribute('aria-label', title); button.setAttribute('aria-expanded', 'false');
    const popup = document.createElement('div');
    popup.id = `help-${host.id}`; popup.className = 'info-popover'; popup.popover = 'auto';
    popup.setAttribute('role', 'region'); popup.setAttribute('aria-label', title);
    button.setAttribute('aria-controls', popup.id);
    const heading = document.createElement('strong'); heading.textContent = title; popup.append(heading);
    for (const note of notes) { const p = document.createElement('div'); p.className = 'info-copy'; p.append(...note.childNodes); popup.append(p); note.remove(); }
    const header = host.querySelector('.window-handle') || host.querySelector('header');
    header.insertBefore(button, header.querySelector('.drag-dots') || header.querySelector('[data-close]'));
    host.append(popup);
    let pinned = false, timer;
    const close = () => { clearTimeout(timer); popup.hidePopover(); pinned = false; };
    const position = () => {
      const r = button.getBoundingClientRect();
      popup.style.left = `${Math.max(12, Math.min(r.right-popup.offsetWidth, innerWidth-popup.offsetWidth-12))}px`;
      popup.style.top = `${Math.max(12, r.bottom+8+popup.offsetHeight>innerHeight-12 ? r.top-popup.offsetHeight-8 : r.bottom+8)}px`;
    };
    const show = () => { clearTimeout(timer); if (active && active !== close) active(); active = close; popup.showPopover(); position(); };
    const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (!pinned && !button.matches(':hover') && !popup.matches(':hover') && !popup.contains(document.activeElement) && document.activeElement !== button) close(); }, 180); };
    button.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
    button.addEventListener('pointerleave', later);
    button.addEventListener('focus', show);
    button.addEventListener('blur', later);
    button.addEventListener('click', () => { if (pinned) { close(); } else { show(); pinned = true; } });
    popup.addEventListener('pointerenter', () => clearTimeout(timer));
    popup.addEventListener('pointerleave', later); popup.addEventListener('focusout', later);
    popup.addEventListener('toggle', () => { const open = popup.matches(':popover-open'); button.setAttribute('aria-expanded', String(open)); if (!open) pinned = false; });
    host.addEventListener('close', close);
    window.addEventListener('resize', close);
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.querySelector('.info-popover:popover-open')) {
      e.preventDefault(); e.stopImmediatePropagation(); active?.();
    }
  }, true);
  // Closing a tool or entering focus mode also dismisses its help.
  document.addEventListener('click', e => { if (e.target.closest('.close-button,[data-panel],#stats-shortcut')) active?.(); }, true);
  new MutationObserver(() => { if (document.body.classList.contains('focus-hidden')) active?.(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

export function initRoomMenu() {
  document.querySelectorAll('select').forEach(enhanceSelect);
}

function enhanceSelect(select) {
  const accessibleName = select.getAttribute('aria-label') || [...(select.closest('label')?.childNodes || [])].filter(node=>node.nodeType===3).map(node=>node.textContent.trim()).join(' ') || 'Selecionar opção';
  const host = document.createElement('div');
  host.id = ({ 'cycle-mode': 'cycle-glass-select', 'alarm-sound': 'sound-glass-select' })[select.id] || select.id + '-glass-select';
  host.className = 'glass-select-control';
  host.addEventListener('pointermove', event => {
    const button = event.target.closest('[data-glass-host]');
    if (!button || event.pointerType === 'touch') return;
    const rect = button.getBoundingClientRect();
    button.style.setProperty('--rim-x', 100 * (event.clientX - rect.left) / rect.width + '%');
    button.style.setProperty('--rim-y', 100 * (event.clientY - rect.top) / rect.height + '%');
  });
  select.hidden = true;
  select.after(host);
  mountGlassSelect(host, select, accessibleName);
}
