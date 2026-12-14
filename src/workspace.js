import { initLocalBackground } from './local-background.js';
import { initPanelGlass } from './panel-glass.js';
import { initLiquidGlass } from './liquid-glass.js';
import { embedUrl } from './core.js';
import { initYouTubeCatalog } from './youtube.js';
import { initSceneBar } from './scene-bar.js';
import { initCompact } from './compact.js';
import { panelAnchor, panelPosition } from './panel-layout.js';
import { transitionSurface, transitionPanel, finishPanelMotion, initDialogs, initContextHelp, initRoomMenu, icon } from './interface.js';

const $ = s => document.querySelector(s);
const labels = { hero:'Pomodoro', tasks:'Tarefas', notes:'Notas', sound:'Sons', player:'Mídia', stats:'Estatísticas', spaces:'Ambientes' };



export function initWorkspace({state, save, toast}) {
  document.body.classList.add('workspace');
  const preferences = state.workspace = { surfaceStyle:'glass2', autoHide:true, hideAfter:5, scene:'colors', videoUrl:'', backgroundVolume:0, positions:{}, sizes:{}, open:['hero'], ...state.workspace };
  preferences.surfaceStyle = ['solid','glass','glass2'].includes(preferences.surfaceStyle) ? preferences.surfaceStyle : 'solid';
  document.body.dataset.surfaceStyle = preferences.surfaceStyle;
  preferences.sizes = preferences.sizes?.player ? { player: preferences.sizes.player } : {};
  preferences.hideAfter = Math.min(120, Math.max(2, Number(preferences.hideAfter) || 5));
  const root = $('#viewport-1-winner'); root.id = 'workspace-ui';
  const nav = $('#viewport-1-winner-nav');
  const hero = $('#viewport-1-winner-hero');
  const roomButtons = [...hero.querySelectorAll('[data-room]')];
  const settingsForm = $('#settings-form');
  const timerParts = ['#clock','#toggle-timer','#reset','.mode-tabs','#timer-progress'].map($);
  hero.replaceChildren();
  const timerBody = document.createElement('div'); timerBody.className = 'timer-body';
  const timerRow = document.createElement('div'); timerRow.className = 'timer-row';
  timerRow.append(...timerParts.slice(0,3));
  const timerFooter = document.createElement('div'); timerFooter.className = 'timer-footer';
  timerFooter.append(timerParts[3]);
  const config = document.createElement('details'); config.id = 'timer-config';
  config.innerHTML = '<summary aria-label="Configurar tempos do Pomodoro" title="Configurar tempos">⚙</summary>';
  config.append(settingsForm); timerFooter.append(config);
  timerBody.append(timerRow,timerFooter,timerParts[4]);
  hero.append(timerBody);
  // Preserve the existing timer and room handlers while moving their controls.
  const roomActions = document.createElement('div'); roomActions.hidden = true; roomActions.append(...roomButtons); document.body.append(roomActions);
  const configTrigger = config.querySelector('summary');
  let configClosing = false;
  function closeConfig() {
    if (document.body.dataset.surfaceStyle !== 'glass2') { config.open = false; return; }
    configClosing = true;
    transitionSurface(settingsForm, false, () => { config.open = false; configClosing = false; }, configTrigger);
  }
  configTrigger.addEventListener('click', event => {
    if (config.open && document.body.dataset.surfaceStyle === 'glass2') {
      event.preventDefault();
      if (configClosing) {
        configClosing = false;
        transitionSurface(settingsForm, true, undefined, configTrigger);
      } else closeConfig();
    }
  });
  settingsForm.addEventListener('submit', () => { closeConfig(); restorePosition(hero); wake(); });
  config.addEventListener('toggle', () => {
    if(config.open && document.body.dataset.surfaceStyle === 'glass2') transitionSurface(settingsForm, true, undefined, configTrigger);
    if(config.open){for(const [mode,value] of Object.entries(state.durations))settingsForm.elements[mode].value=value;settingsForm.dispatchEvent(new Event('settings:open'));}
    restorePosition(hero); wake();
  });
  const timerRoom = document.createElement('span'); timerRoom.id='timer-room'; timerRoom.className='sr-only';hero.append(timerRoom);

  document.body.insertAdjacentHTML('afterbegin', `<div id="scene" aria-hidden="true"><div id="scene-image"></div><div id="scene-colors" hidden><img src="assets/dunas.webp" alt=""></div><div id="scene-youtube" hidden></div></div>`);
  const bar = document.createElement('div');bar.id='workspace-bar';bar.className='workspace-chrome';
  bar.innerHTML = `<div class="top-group"><span class="workspace-name">◌ Sussa</span><label class="room-select-label">Sala <select id="workspace-room" aria-label="Sala de foco"><option value="study">Estudos</option><option value="work">Trabalho</option></select></label><button id="stats-shortcut" aria-label="Abrir estatísticas" aria-controls="viewport-1-winner-stats"><span id="focus-count">0</span><span aria-hidden="true">🔥</span></button></div><div class="top-group"><button id="fullscreen" aria-label="Tela cheia" title="Tela cheia">${icon('fullscreen')}</button><button id="appearance" aria-label="Aparência" title="Aparência e modo foco">${icon('appearance')}</button></div>`;
  document.body.append(bar);
  $('#workspace-room').value=state.room;
  $('#workspace-room').onchange=e=>{roomButtons.find(b=>b.dataset.room===e.target.value).click();e.target.blur();wake();};
  nav.className='workspace-chrome';
  nav.innerHTML=Object.keys(labels).map(name=>`<button data-panel="${name}" aria-controls="viewport-1-winner-${name}" aria-expanded="false"><span>${icon(name)}</span>${labels[name]}</button>`).join('');

  const spaces=document.createElement('div');spaces.id='viewport-1-winner-spaces';
  spaces.innerHTML=`<div class="panel-content"><div id="youtube-slot"></div><button id="choose-background" class="workspace-glass-button" type="button" title="Escolha uma imagem ou arraste-a para este painel">Escolher imagem do computador</button><button type="button" id="choose-colors" class="workspace-glass-button" aria-pressed="false">Dunas</button><p class="scene-default">Dunas · Padrão do sistema</p><input id="background-file" type="file" accept="image/*" hidden><div id="scene-now" hidden><span>Tocando agora</span><b></b><small></small><div id="now-favorite"></div></div><p id="scene-status" role="status"></p><small>Foto: <a href="https://unsplash.com/photos/a-dirt-path-in-the-middle-of-a-forest-GJJdGDsoomU" target="_blank" rel="noopener">Anton Sobotyak / Unsplash ↗</a></small></div>`;
  root.append(spaces);
  const settings=$('#settings');
  settings.innerHTML=`<header><h2>Aparência e foco</h2><button data-close aria-label="Fechar">×</button></header><p>Escolha o acabamento dos painéis e controles.</p><label>Visual<select id="surface-style"><option value="solid">Sólido</option><option value="glass">Glass</option><option value="glass2">Glass 2.0</option></select></label><label>Ocultar barras<input id="auto-hide" type="checkbox" ${preferences.autoHide?'checked':''}></label><label>Tempo de espera (s)<input id="hide-after" type="number" min="2" max="120" value="${preferences.hideAfter}"></label><p class="hint">As barras superior e lateral somem após a espera. Os painéis abertos continuam visíveis. Mova o mouse, toque na tela ou pressione uma tecla para mostrar as barras novamente.</p><button id="reset-layout">Restaurar posições</button><hr><button id="notify">Ativar notificações</button>`;
  settings.querySelector('[data-close]').onclick=()=>settings.close();
  $('#notify').onclick=async()=>{if(!('Notification'in window))return toast('Este navegador não oferece notificações.');toast(await Notification.requestPermission()==='granted'?'Avisos ativados.':'Avisos não autorizados.');};
  if(window.desktopApp){const data=document.createElement('button');data.id='open-data';data.type='button';data.textContent='Abrir pasta dos dados';data.onclick=()=>window.desktopApp.openDataFolder();$('#notify').after(data);}
  if (window.desktopApp?.update) {
    const update = document.createElement('button');
    update.type = 'button';
    update.textContent = 'Atualizar e reiniciar';
    update.onclick = async () => {
      update.disabled = true;
      try {
        const error = await window.desktopApp.update();
        if (error) toast(error);
      } catch { toast('Não foi possível iniciar a atualização.'); }
      finally { update.disabled = false; }
    };
    settings.append(update);
  }
  $('#appearance').onclick=()=>{wake();settings.showModal();};
  $('#surface-style').value=preferences.surfaceStyle;
  $('#surface-style').onchange=e=>{
    preferences.surfaceStyle=e.target.value;
    document.body.dataset.surfaceStyle=preferences.surfaceStyle;
    save();
  };
  $('#auto-hide').onchange=e=>{preferences.autoHide=e.target.checked;save();wake();};
  $('#hide-after').onchange=e=>{preferences.hideAfter=Math.min(120,Math.max(2,Number(e.target.value)||5));e.target.value=preferences.hideAfter;save();wake();};
  $('#fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Não foi possível ativar a tela cheia.');}};

  let z=20, dragging=false, inactivity, youtubePaused=false, pausedForTray=false, sceneBar=null;
  const panelMap=new Map();
  function hideChrome(){
    if(document.body.classList.contains('compact-mode'))return;
    const editing=document.activeElement?.matches('input:not([type="range"]):not([type="checkbox"]):not([type="file"]),textarea,select');
    if(dragging || document.querySelector('dialog[open]') || config.open || editing) { scheduleHide();return; }
    document.body.classList.add('focus-hidden');
    [nav,bar].forEach(el=>el.inert=true);
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  }
  function scheduleHide(){clearTimeout(inactivity);if(preferences.autoHide)inactivity=setTimeout(hideChrome,preferences.hideAfter*1000);}
  function wake(){
    if(document.body.classList.contains('focus-hidden')){
      document.body.classList.remove('focus-hidden');
      [nav,bar].forEach(el=>el.inert=false);
    }
    scheduleHide();
  }
  ['pointermove','pointerdown','keydown','wheel','touchstart'].forEach(event=>document.addEventListener(event,wake,{passive:true,capture:true}));
  document.addEventListener('workspace:notice',wake);
  document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('close',wake));
  $('#stats-shortcut').onclick=()=>{setOpen('stats',true);wake();};

  function defaultPosition(name,panel){
    if(innerWidth<600)return {x:88,y:70};
    if(name==='hero')return {x:innerWidth-panel.offsetWidth-22,y:74};
    if(name==='stats')return {x:Math.max(100,(innerWidth-panel.offsetWidth)/2),y:110};
    return {x:100,y:74};
  }
  const resizeGrips=new Map();
  function positionGrip(panel){
    const grip=resizeGrips.get(panel);if(!grip)return;
    const rect=panel.getBoundingClientRect();
    grip.style.left=`${rect.right-27}px`;grip.style.top=`${rect.bottom-27}px`;
    grip.style.zIndex=Number(panel.style.zIndex||20)+1;
    grip.hidden=panel.hidden||panel.dataset.open!=='true'||panel.hasAttribute('data-unfolding');
  }
  function resizePanel(panel,width,height){
    const x=parseFloat(panel.style.left)||8,y=parseFloat(panel.style.top)||74;
    const maxWidth=Math.max(180,innerWidth-x-8),maxHeight=Math.max(140,innerHeight-y-8);
    panel.style.setProperty('width',`${Math.min(maxWidth,Math.max(260,width))}px`,'important');
    panel.style.setProperty('height',`${Math.min(maxHeight,Math.max(panel.dataset.window==='hero'?170:240,height))}px`,'important');
    panel.classList.add('user-sized');positionGrip(panel);
  }
  function applyAnchor(panel, anchor){
    const point = panelPosition(anchor, panel.offsetWidth, panel.offsetHeight, innerWidth, innerHeight);
    panel.style.left = point.x + 'px';
    panel.style.top = point.y + 'px';
    positionGrip(panel);
  }
  function setPosition(panel,x,y){
    applyAnchor(panel,{left:x,top:y});
  }
  function restorePosition(panel){
    if (panel.hidden || document.body.classList.contains('compact-mode') || panel.classList.contains('panel-dragging')) return;
    const name = panel.dataset.window;
    let anchor = preferences.positions[name];
    // Older workspaces saved the top left as fractions of the viewport.
    if (Number.isFinite(anchor?.x) && Number.isFinite(anchor?.y)) {
      anchor = panelAnchor(anchor.x * innerWidth, anchor.y * innerHeight, panel.offsetWidth, panel.offsetHeight, innerWidth, innerHeight);
      preferences.positions[name] = anchor;
    }
    if (anchor) return applyAnchor(panel,anchor);
    const point = defaultPosition(name,panel);
    setPosition(panel,point.x,point.y);
  }
  function persistPosition(name,panel){
    preferences.positions[name] = panelAnchor(parseFloat(panel.style.left), parseFloat(panel.style.top),
      panel.offsetWidth, panel.offsetHeight, innerWidth, innerHeight);
    save();
  }
  function setOpen(name,open,animate=true){
    const panel=panelMap.get(name);
    panel.dataset.open=String(open);panel.inert=!open;
    if(open)panel.hidden=false;
    const button=nav.querySelector(`[data-panel="${name}"]`);button.setAttribute('aria-expanded',String(open));button.classList.toggle('active',open);
    if(open){
      panel.style.zIndex=(z+=2);
      restorePosition(panel);
    }
    preferences.open=[...panelMap].filter(([,p])=>p.dataset.open==='true').map(([id])=>id);save();wake();
    if(!open && panel.contains(document.activeElement))button.focus({preventScroll:true});
    if(animate) transitionPanel(panel,open,()=>{
      panel.hidden=!open;
      if (open) panel.dispatchEvent(new Event('glass-move'));
      positionGrip(panel);
    });
    else panel.hidden=!open;
    positionGrip(panel);
  }
  const initiallyOpen=new Set(preferences.open);
  for(const name of Object.keys(labels)){
    const panel=$(`#viewport-1-winner-${name}`);panel.classList.add('floating-panel');panel.dataset.window=name;panelMap.set(name,panel);
    const handle=document.createElement('div');handle.className='window-handle';handle.tabIndex=0;handle.setAttribute('aria-label',`Mover janela ${labels[name]} com as setas`);
    handle.innerHTML=`<span>${labels[name]}${name==='hero'?'<span id="cycle-dots" class="cycle-dots" role="img"></span>':''}</span><span class="drag-dots" aria-hidden="true">⠿</span><button aria-label="Minimizar ${labels[name]}" title="Minimizar ${labels[name]}" class="close-button">${icon('minimize')}</button>`;
    panel.prepend(handle);
    handle.querySelector('button').onclick=()=>setOpen(name,false);
    let suppressDragClick = false;
    panel.addEventListener('click', event => {
      if (!suppressDragClick || event.detail === 0) return;
      suppressDragClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    panel.addEventListener('pointerdown', e => {
      finishPanelMotion(panel);
      suppressDragClick = false;
      panel.style.zIndex = (z += 2);
      positionGrip(panel);
      const target = e.target;
      if (e.button !== 0 || !e.isPrimary || document.body.classList.contains('compact-mode')) return;
      if (target.closest('button, a, input, textarea, select, label:not(.sound-row), summary, iframe, audio, video, [contenteditable], [popover], [role=slider], [role=button], [role=option], [draggable=true], .mode-tabs')) return;
      e.preventDefault();
      const {left, top, width, height} = panel.getBoundingClientRect();
      const grip = resizeGrips.get(panel);
      const maxX = innerWidth - width - 8, maxY = innerHeight - height - 8;
      let frame = 0, x = left, y = top;
      const paint = () => {
        frame = 0;
        const offset = `${x - left}px ${y - top}px`;
        panel.style.translate = offset;
        if (grip) grip.style.translate = offset;
        panel.dispatchEvent(new Event('glass-move'));
      };
      const {clientX, clientY, pointerId} = e;
      (target.closest('.sound-row') || panel).setPointerCapture(pointerId);
      const move = event => {
        if (event.pointerId !== pointerId) return;
        const dx = event.clientX - clientX, dy = event.clientY - clientY;
        if (!panel.classList.contains('panel-dragging')) {
          if (Math.hypot(dx, dy) < 4) return;
          panel.classList.add('panel-dragging');
          dragging = true;
        }
        x = Math.max(8, Math.min(left + dx, maxX));
        y = Math.max(64, Math.min(top + dy, maxY));
        if (!frame) frame = requestAnimationFrame(paint);
      };
      const end = event => {
        if (event.pointerId !== pointerId) return;
        panel.removeEventListener('pointermove', move);
        panel.removeEventListener('lostpointercapture', end);
        if (panel.classList.contains('panel-dragging')) {
          cancelAnimationFrame(frame);
          panel.style.translate = '';
          if (grip) grip.style.translate = '';
          setPosition(panel, x, y);
          suppressDragClick = true;
          panel.classList.remove('panel-dragging');
          panel.dispatchEvent(new Event('glass-move'));
          persistPosition(name, panel);
          dragging = false;
        }
        wake();
      };
      panel.addEventListener('pointermove', move);
      panel.addEventListener('lostpointercapture', end);
    });
    handle.addEventListener('keydown',e=>{const shifts={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]};if(!shifts[e.key]||e.target!==handle)return;e.preventDefault();const [dx,dy]=shifts[e.key];setPosition(panel,parseFloat(panel.style.left)+dx,parseFloat(panel.style.top)+dy);persistPosition(name,panel);});
    if(name==='player'){
    const grip=document.createElement('button');grip.type='button';grip.className='resize-grip';
    grip.setAttribute('aria-label',`Redimensionar ${labels[name]} com as setas`);
    grip.title='Arraste para redimensionar. Use as setas pelo teclado.';
    grip.innerHTML='<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 11 7-7m-3 7 3-3"/></svg>';
    root.append(grip);resizeGrips.set(panel,grip);
    const persistSize=()=>{preferences.sizes[name]={width:panel.offsetWidth,height:panel.offsetHeight};persistPosition(name,panel);};
    grip.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;e.preventDefault();dragging=true;wake();
      panel.style.zIndex=(z+=2);positionGrip(panel);grip.setPointerCapture(e.pointerId);
      document.body.classList.add('resizing-panel');
      const rect=panel.getBoundingClientRect(),x=e.clientX,y=e.clientY;
      const move=event=>resizePanel(panel,rect.width+event.clientX-x,rect.height+event.clientY-y);
      const end=()=>{dragging=false;document.body.classList.remove('resizing-panel');grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',end);grip.removeEventListener('pointercancel',end);persistSize();wake();};
      grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',end);grip.addEventListener('pointercancel',end);
    });
    grip.addEventListener('keydown',e=>{
      const delta={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[e.key];
      if(!delta)return;e.preventDefault();resizePanel(panel,panel.offsetWidth+delta[0],panel.offsetHeight+delta[1]);persistSize();wake();
    });
    }
    panel.hidden=true;
  }
  const panelResize = new ResizeObserver(entries => {
    for (const {target} of entries) {
      if (resizeGrips.has(target) && document.body.classList.contains('resizing-panel')) continue;
      restorePosition(target);
    }
  });
  for(const [name,panel] of panelMap){
    const size = preferences.sizes[name];
    if(size){
      panel.style.setProperty('width',size.width+'px','important');
      panel.style.setProperty('height',size.height+'px','important');
      panel.classList.add('user-sized');
    }
    setOpen(name,initiallyOpen.has(name),false);
    panelResize.observe(panel);
  }
  nav.querySelectorAll('[data-panel]').forEach(button=>button.onclick=()=>{const name=button.dataset.panel;setOpen(name,panelMap.get(name).dataset.open!=='true');});
  $('#reset-layout').onclick=()=>{preferences.positions={};preferences.sizes={};for(const panel of panelMap.values()){panel.style.removeProperty('width');panel.style.removeProperty('height');panel.classList.remove('user-sized');}for(const [name,panel]of panelMap)if(!panel.hidden){const pos=defaultPosition(name,panel);setPosition(panel,pos.x,pos.y);}save();};
  window.addEventListener('resize',()=>{
    for(const panel of panelMap.values()) restorePosition(panel);
  });

  // Fundos: vídeo do YouTube (catálogo), trilha na floresta ou fundo neutro. Os dois últimos funcionam sem internet.
  const image=$('#scene-image'),youtube=$('#scene-youtube');
  delete preferences.stillScene;
  if(!['colors','forest','neutral','youtube','local'].includes(preferences.scene)||(preferences.scene==='youtube'&&!embedUrl(preferences.videoUrl)))preferences.scene='colors';
  // O player do YouTube aceita comandos por postMessage quando carregado com enablejsapi=1.
  function youtubeCommand(func,args=[]){youtube.querySelector('iframe')?.contentWindow?.postMessage(JSON.stringify({event:'command',func,args}),'https://www.youtube-nocookie.com');}
  function youtubeVolume(){if(preferences.backgroundVolume>0){youtubeCommand('unMute');youtubeCommand('setVolume',[preferences.backgroundVolume]);}else youtubeCommand('mute');}
  function controls(){
    const now=$('#scene-now'),playing=preferences.scene==='youtube'&&preferences.videoTitle;
    now.hidden=!playing;
    now.querySelector('b').textContent=preferences.videoTitle || '';
    now.querySelector('small').textContent=preferences.videoChannel || '';
    sceneBar?.update();
  }
  $('#choose-colors').onclick = () => {
    preferences.scene = 'colors';
    save();
    applyScene();
  };
  let localUrl;
  function applyScene(){
    image.style.backgroundImage = preferences.scene === 'local' && localUrl ? 'url("' + localUrl + '")' : '';
    image.dataset.localUrl = preferences.scene === 'local' ? localUrl || '' : '';
    const colors = preferences.scene === 'colors';
    $('#scene-colors').hidden = !colors;
    $('#choose-colors').setAttribute('aria-pressed', String(colors));
    document.body.dataset.scene = preferences.scene;
    sceneBar?.listen(null);
    youtube.hidden=true;youtube.replaceChildren();image.hidden=colors;image.classList.toggle('neutral',preferences.scene==='neutral');$('#scene-status').textContent='';
    if(preferences.scene==='youtube'){
      const url=embedUrl(preferences.videoUrl),id=url.split('/').at(-1),iframe=document.createElement('iframe');
      youtubePaused=false;iframe.title='Vídeo de fundo';iframe.allow='autoplay; encrypted-media';iframe.tabIndex=-1;
      iframe.src=`${url}?autoplay=1&mute=${preferences.backgroundVolume?0:1}&controls=0&loop=1&playlist=${id}&playsinline=1&rel=0&enablejsapi=1`;
      iframe.addEventListener('load',()=>{youtubeVolume();sceneBar?.listen(iframe);});
      youtube.append(iframe);youtube.hidden=false;image.hidden=true;
    }
    updateNowPlaying();
    controls();
  }
  function togglePlay(){youtubePaused=!youtubePaused;youtubeCommand(youtubePaused?'pauseVideo':'playVideo');controls();}
  function setBackgroundVolume(value){preferences.backgroundVolume=Math.max(0,Math.min(100,value));youtubeVolume();sceneBar?.update();save();}
  document.addEventListener('sussa:video-volume', event => {
    setBackgroundVolume(event.detail);
    if (pausedForTray && preferences.backgroundVolume) { pausedForTray=false; youtubeCommand('playVideo'); }
  });
  sceneBar=initSceneBar({preferences,save,isVideoScene:()=>preferences.scene==='youtube',isPaused:()=>youtubePaused,togglePlay,seek:seconds=>youtubeCommand('seekTo',[seconds,true]),setVolume:setBackgroundVolume,
    onYoutubeState:playerState=>{if(playerState===1||playerState===2){youtubePaused=playerState===2;controls();}}});
  // Modo na barra: vídeo de fundo sem som é só imagem, então pausa para poupar bateria.
  document.addEventListener('sussa:tray',e=>{
    if(e.detail==='entered'){pausedForTray=preferences.scene==='youtube'&&!youtubePaused&&!preferences.backgroundVolume;if(pausedForTray)youtubeCommand('pauseVideo');}
    else{if(pausedForTray&&preferences.scene==='youtube')youtubeCommand('playVideo');pausedForTray=false;}
  });
  const updateNowPlaying=initYouTubeCatalog({preferences,save,toast,play:(video,{music})=>{
    Object.assign(preferences,{scene:'youtube',videoUrl:`https://www.youtube.com/watch?v=${video.id}`,videoTitle:video.title,videoChannel:video.channel,videoMusic:music});
    // Vídeos de música (study with me, lo-fi) começam com som; paisagens seguem o volume escolhido.
    if(music&&!preferences.backgroundVolume)preferences.backgroundVolume=50;
    save();applyScene();
  }});
  document.querySelectorAll('dialog [data-close]').forEach(button=>{button.classList.add('close-button');button.innerHTML=icon('close');});
  initDialogs();
  initLiquidGlass();
  initPanelGlass();
  initContextHelp();
  initRoomMenu();
  const cardHosts = document.querySelectorAll('#workspace-ui > .floating-panel, #viewport-1-winner-nav, .top-group, dialog, #scene-bar');
  const visibleCards = new Set();
  const mountedCards = new Map();
  const reducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  async function syncCards() {
    const enabled = () => document.body.dataset.surfaceStyle === 'glass2' &&
      !document.body.classList.contains('compact-mode') && !reducedTransparency.matches;
    for (const [host, unmount] of mountedCards) {
      if (enabled() && visibleCards.has(host)) continue;
      unmount();
      mountedCards.delete(host);
    }
    if (!enabled() || !visibleCards.size) return;
    const { mountWorkspaceCard, mountWorkspaceButton } = await import('./vendor/liquid-glass-select.js');
    if (!enabled()) return;
    for (const host of visibleCards) {
      if (mountedCards.has(host)) continue;
      const mount = host.matches('.workspace-glass-button') ? mountWorkspaceButton : mountWorkspaceCard;
      mountedCards.set(host, mount(host, false));
    }
  }
  const cardVisibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visibleCards.add(entry.target);
      else visibleCards.delete(entry.target);
    }
    syncCards();
  });
  // Abas, seletores, cartões de conteúdo e ferramentas de janela já têm gestos próprios.
  const separateControls = '.window-handle,.mode-tabs,.room-menu,.glass-select-control,.yt-tabs,.periods,.note-item,.yt-card,.yt-star,.resize-grip,.close-button,.info-button,.room-menu-trigger,[data-glass-popup],[data-panel],[data-room],#compact-tools,#window-controls';
  function observeAction(button) {
    if (!button.closest('.floating-panel,dialog,#workspace-bar,#scene-bar') || button.closest(separateControls)) return;
    button.classList.add('workspace-glass-button');
    cardVisibility.observe(button);
  }
  document.querySelectorAll('button').forEach(observeAction);
  const actionChanges = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches('button')) observeAction(node);
        else node.querySelectorAll('button').forEach(observeAction);
      }
      for (const node of record.removedNodes) {
        if (!(node instanceof Element) || node.isConnected) continue;
        const removed = node.matches('.workspace-glass-button') ? [node] : node.querySelectorAll('.workspace-glass-button');
        for (const button of removed) {
          cardVisibility.unobserve(button);
          visibleCards.delete(button);
          mountedCards.get(button)?.();
          mountedCards.delete(button);
        }
      }
    }
  });
  actionChanges.observe(document.body, {childList:true, subtree:true});
  cardHosts.forEach(host => cardVisibility.observe(host));
  new MutationObserver(syncCards).observe(document.body, {attributes: true, attributeFilter: ['class', 'data-surface-style', 'data-scene']});
  reducedTransparency.addEventListener('change', syncCards);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(config.open){closeConfig();config.querySelector('summary').focus();return;}
    const top=[...panelMap].filter(([,p])=>p.dataset.open==='true').sort((a,b)=>Number(b[1].style.zIndex)-Number(a[1].style.zIndex))[0];
    if(top){e.preventDefault();setOpen(top[0],false);}
  });
  initCompact({toast,state});
  initLocalBackground(spaces, {
    restore: preferences.scene === 'local',
    apply(url, selected) {
      localUrl = url;
      if (!selected && preferences.scene !== 'local') return;
      preferences.scene = 'local';
      save();
      applyScene();
      document.dispatchEvent(new Event('workspace:notice'));
    },
    report: toast
  });
  applyScene();wake();
}
