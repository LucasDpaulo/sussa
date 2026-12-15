// Mantém os elementos reais do timer e do player: nenhuma sessão paralela ou iframe duplicado.
export function initCompact({ toast, state, dismissTimerSettings }) {
  const bridge = window.desktopCompact;
  if (!bridge) return;
  document.body.classList.add('desktop-frameless');
  const controls = document.createElement('div');
  controls.id = 'desktop-window-controls';
  const svg = body => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  controls.innerHTML = `
    <button data-action="minimize" aria-label="Minimizar">${svg('<path d="M5 12h14"/>')}</button>
    <button data-action="maximize" aria-label="Maximizar ou restaurar">${svg('<rect x="5" y="5" width="14" height="14" rx="2"/>')}</button>
    <button data-action="close" aria-label="Fechar">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button>`;
  controls.addEventListener('click', event => { const action = event.target.closest('button')?.dataset.action; if (action) bridge.control(action); });
  document.querySelector('#workspace-bar .top-group:last-child')?.append(controls);
  const $ = selector => document.querySelector(selector);
  const pip = svg('<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor" stroke="none"/>');
  const expand = svg('<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6"/>');
  const pin = svg('<path d="m15 3 6 6-3 1-4 4v4l-2 2-8-8 2-2h4l4-4zM9 15l-6 6"/>');
  const enter = document.createElement('button');
  enter.id = 'compact-mode'; enter.type = 'button'; enter.innerHTML = pip;
  enter.title = 'Picture-in-picture (Ctrl+Shift+P)'; enter.setAttribute('aria-label', 'Abrir modo picture-in-picture');
  $('#fullscreen')?.before(enter);
  const tools = document.createElement('div'); tools.id = 'compact-tools'; tools.hidden = true;
  tools.innerHTML = `<button type="button" id="compact-pin" aria-label="Sempre à frente" aria-pressed="false" title="Sempre à frente">${pin}</button><button type="button" id="compact-restore" aria-label="Voltar ao tamanho normal" title="Voltar ao tamanho normal (Esc)">${expand}</button>`;
  document.body.append(tools);
  const caption = document.createElement('div'); caption.id = 'compact-caption'; caption.hidden = true;
  const title = document.createElement('strong'), subtitle = document.createElement('span');
  caption.append(title, subtitle); document.body.append(caption);
  function updateCaption() {
    if (!active) return;
    const prefs = state.workspace;
    syncVideoControl();
    title.textContent = prefs.scene === 'youtube' ? prefs.videoTitle || 'YouTube' : prefs.scene === 'local' ? 'Imagem do computador' : prefs.scene === 'colors' ? 'Dunas' : prefs.scene === 'forest' ? 'Trilha na floresta' : 'Fundo neutro';
    subtitle.textContent = `${{focus:'Foco',short:'Pausa curta',long:'Pausa longa'}[state.mode]} · ${state.room === 'work' ? 'Trabalho' : 'Estudos'}`;
  }

  const videoToggle = document.createElement('button');
  videoToggle.id = 'compact-video-toggle';
  videoToggle.type = 'button';
  videoToggle.hidden = true;
  document.body.append(videoToggle);
  const syncVideoControl = () => {
    const source = $('#bar-play');
    videoToggle.hidden = !active || state.workspace.scene !== 'youtube';
    videoToggle.innerHTML = source?.innerHTML || 'Ⅱ';
    videoToggle.title = source?.title || 'Pausar vídeo';
    videoToggle.setAttribute('aria-label', videoToggle.title);
    document.body.classList.toggle('compact-has-video', active && state.workspace.scene === 'youtube');
  };
  videoToggle.onclick = () => { $('#bar-play')?.click(); syncVideoControl(); };
  if ($('#bar-play')) new MutationObserver(syncVideoControl).observe($('#bar-play'), { childList:true, attributes:true, attributeFilter:['title'] });

  let snapshot = null, active = false, pinned = false, busy = false;
  let idleTimer;
  function hideControls() {
    clearTimeout(idleTimer);
    document.body.classList.remove('compact-controls-visible');
  }
  function showControls() {
    if (!active) return;
    document.body.classList.add('compact-controls-visible');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(hideControls, 2000);
  }
  document.addEventListener('pointermove', showControls);
  document.addEventListener('pointerdown', showControls);
  document.documentElement.addEventListener('pointerleave', hideControls);
  window.addEventListener('blur', hideControls);

  function prepare() {
    if (snapshot) return;
    snapshot = [...document.querySelectorAll('#workspace-ui > .floating-panel')].map(panel => ({ panel, style: panel.getAttribute('style'), hidden: panel.hidden, inert: panel.inert }));
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    dismissTimerSettings();
    document.body.classList.add('compact-mode');
    const hero = $('#viewport-1-winner-hero'); hero.hidden = false; hero.inert = false;
    document.dispatchEvent(new Event('workspace:notice'));
  }
  function render(state) {
    active = state.active; pinned = state.pinned;
    if (active) prepare();
    else if (snapshot) {
      hideControls();
      document.body.classList.remove('compact-mode');
      for (const item of snapshot) {
        if (item.style === null) item.panel.removeAttribute('style'); else item.panel.setAttribute('style', item.style);
        item.panel.hidden = item.hidden; item.panel.inert = item.inert;
      }
      snapshot = null;
      document.dispatchEvent(new Event('workspace:notice'));
      enter.focus({ preventScroll: true });
    }
    tools.hidden = !active; caption.hidden = !active; updateCaption(); syncVideoControl();
    $('#compact-pin').setAttribute('aria-pressed', String(pinned));
    $('#compact-pin').disabled = state.pinSupported === false;
    $('#compact-pin').title = state.pinSupported === false ? 'Fixação indisponível no Wayland nativo; reabra o aplicativo pelo atalho instalado.' : pinned ? 'Desativar sempre à frente' : 'Sempre à frente';
  }
  async function toggle() {
    if (busy) return;
    busy = true;
    try { if (!active) prepare(); render(await bridge.toggle()); }
    catch (error) { render(await bridge.state()); toast(error.message || 'Não foi possível alterar o tamanho da janela.'); }
    finally { busy = false; }
  }
  enter.onclick = toggle;
  $('#compact-restore').onclick = toggle;
  $('#compact-pin').onclick = async () => {
    try {
      const requested = !pinned;
      render(await bridge.pin(requested));
      if (requested && !pinned) toast('Seu gerenciador de janelas não permitiu fixar o Sussa à frente.');
    } catch { toast('Não foi possível fixar a janela.'); }
  };
  document.addEventListener('keydown', event => {
    if ((event.key.toLowerCase() === 'p' && (event.ctrlKey || event.metaKey) && event.shiftKey) || (active && event.key === 'Escape')) {
      event.preventDefault(); event.stopImmediatePropagation(); toggle();
    }
  }, true);
  new MutationObserver(updateCaption).observe($('#clock'), { childList: true, characterData: true, subtree: true });
  bridge.onChanged(render);
  bridge.state().then(render).catch(() => {});
}
