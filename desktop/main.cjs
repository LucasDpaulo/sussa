const { app, BrowserWindow, protocol, net, ipcMain, Menu, shell, Tray, nativeImage, Notification, dialog, screen } = require('electron');
const path = require('node:path');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { mkdirSync, rmSync } = require('node:fs');
const { openStore } = require('./store.cjs');
const youtube = require('./youtube.cjs');
const { createCompactWindow } = require('./compact.cjs');
const origin = 'app://workspace';
const root = path.resolve(__dirname, '..');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
// A stable directory preserves data when the application is updated.
app.setPath('userData', path.join(app.getPath('appData'), 'sussa'));
let audioPanel;
let compactTray;
let gnomeTray;
function clearCompactTray() {
  gnomeTray?.stdin.end();
  gnomeTray = null;
  compactTray?.destroy();
  compactTray = null;
}
async function openCompactFullscreen() {
  if (!compact?.state().active) return;
  await compact.toggle();
  if (compact.state().active) return;
  window.show();
  window.setFullScreen(true);
  window.focus();
}
function compactChanged(state) {
  window.webContents.send('compact:changed', state);
  if (!state.active || tray) return clearCompactTray();
  if (compactTray || gnomeTray) return;
  const icon = nativeImage.createFromPath(path.join(root, 'assets', 'icon.png')).resize({ width: 24, height: 24 });

  function locateCompact() {
    if (!compact?.state().active) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.moveTop();
    window.focus();
  }
  function nativeTray() {
    compactTray = new Tray(icon);
    configureNativeTray();
  }
  if (process.platform === 'linux' && process.env.XDG_CURRENT_DESKTOP?.toLowerCase().includes('gnome')) {
    const source = require('node:fs').readFileSync(path.join(__dirname, 'gnome-compact-tray.py'), 'utf8');
    const iconPath = app.isPackaged ? process.execPath : path.join(root, 'assets', 'icon.png');
    const iconName = app.isPackaged ? 'sussa' : iconPath;
    const child = require('node:child_process').spawn('/usr/bin/python3', ['-u', '-c', source, iconName], { stdio: ['pipe', 'pipe', 'ignore'] });
    gnomeTray = child;
    child.stdin.on('error', () => {});
    require('node:readline').createInterface({ input: child.stdout }).on('line', command => {
      if (gnomeTray !== child) return;
      if (command === 'locate') locateCompact();
      if (command === 'fullscreen') openCompactFullscreen();
      if (command === 'quit') app.quit();
    });
    function fallback() {
      if (gnomeTray !== child) return;
      gnomeTray = null;
      nativeTray();
    }
    child.once('error', fallback);
    child.once('exit', fallback);
    return;
  }
  nativeTray();
  function configureNativeTray() {
  compactTray.setToolTip('Sussa · Mostrar miniatura');
  compactTray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir em tela cheia', click: openCompactFullscreen },
    { label: 'Sair', click: () => app.quit() }
  ]));
  compactTray.on('click', locateCompact);
  if (process.platform !== 'linux') compactTray.on('double-click', () => compactTray?.popUpContextMenu());
  }
}
let window, compact, store, tray = null, trayInfo = null, trayMenuKey = '', trayIcons = 0, timerRunning = false, quitting = false, closeHintShown = false, trayHintShown = false;
// Modo na barra: a janela fica escondida (sem desenhar nada) e o timer aparece como ícone.
function sendTray(command) { window?.webContents.send('tray:command', command); }
function volumeBar({ volume, muted }) {
  const filled = muted ? 0 : Math.round(volume / 10);
  return `${muted ? '🔇' : volume < 40 ? '🔈' : volume < 75 ? '🔉' : '🔊'}  ${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)}  ${muted ? 'Mudo' : `${volume}%`}`;
}
function refreshTrayMenu() {
  if (!tray) return;
  const info = trayInfo ?? { title: 'Sussa', detail: '', action: '', volume: 0, muted: false };
  const audio = window.webContents.isCurrentlyAudible() || info.muted;
  const key = JSON.stringify([info.title, info.detail, info.action, info.volume, info.muted, audio]);
  if (key === trayMenuKey) return;
  trayMenuKey = key;
  tray.setToolTip(info.detail ? `Sussa · ${info.title} · ${info.detail}` : 'Sussa');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: info.title, enabled: false },
    ...(info.detail ? [{ label: info.detail, enabled: false }] : []),
    ...(info.action ? [{ label: info.action, click: () => sendTray('toggle') }] : []),
    { label: 'Controles de áudio…', click: showAudioPanel },
    { type: 'separator' },
    ...(process.platform === 'win32' ? [{ label: 'Mostrar contador ao lado do relógio…', click: showWindowsTrayHelp }] : []),
    { label: 'Abrir Sussa (duplo clique no tempo)', click: leaveTray },
    { label: 'Sair', click: () => app.quit() }
  ]));
}
function showAudioPanel() {
  if (audioPanel && !audioPanel.isDestroyed()) { audioPanel.show(); audioPanel.focus(); return; }
  audioPanel = new BrowserWindow({ width: 340, height: 245, resizable: false, alwaysOnTop: true, autoHideMenuBar: true, title: 'Áudio · Sussa', backgroundColor: '#292d34', webPreferences: { preload: path.join(__dirname, 'audio-preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
  audioPanel.loadFile(path.join(__dirname, 'audio-panel.html'));
  audioPanel.webContents.once('did-finish-load', () => audioPanel?.webContents.send('audio:state', trayInfo));
  audioPanel.on('closed', () => { audioPanel = null; });
}
async function showWindowsTrayHelp() {
  const { response } = await dialog.showMessageBox({ type: 'info', title: 'Contador ao lado do relógio',
    message: 'Arraste o contador de dentro da seta para perto do relógio do Windows.',
    detail: 'O Windows controla quais ícones ficam visíveis. Você também pode ativar o Sussa nas configurações da barra de tarefas, na seção de ícones da bandeja do sistema ou área de notificação.',
    buttons: ['Entendi', 'Abrir configurações da barra'], defaultId: 0, cancelId: 0 });
  if (response === 1) await shell.openExternal('ms-settings:taskbar').catch(() => {});
}
function enterTray() {
  if (!window || tray) return;
  clearCompactTray();
  const image = nativeImage.createFromPath(path.join(root, 'assets', 'icon.png')).resize({ width: 32, height: 32 });
  if (process.platform === 'win32') {
    // Executáveis sem assinatura precisam de um GUID por caminho. Mantém a identidade
    // entre entradas no modo barra e atualizações instaladas no mesmo diretório.
    const hash = createHash('sha256').update(`sussa-tray:${process.execPath.toLowerCase()}`).digest('hex');
    const guid = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
    tray = new Tray(image, guid);
  } else tray = new Tray(image);
  // Linux: um clique abre o menu e o duplo clique chega como "ativar", que reabre a janela.
  tray.on('click', () => process.platform === 'linux' ? leaveTray() : tray.popUpContextMenu());
  tray.on('double-click', leaveTray);
  trayMenuKey = ''; refreshTrayMenu();
  window.hide();
  sendTray('entered');
  if (process.platform === 'win32' && !trayHintShown) {
    trayHintShown = true;
    tray.displayBalloon({ title: 'Contador ao lado do relógio', content: 'Se o contador ficou dentro da seta, arraste-o para perto do relógio. O menu do contador também tem uma opção de ajuda.', noSound: true, respectQuietTime: true });
  }
}
function leaveTray({ restoreCompact = true } = {}) {
  if (!tray) return;
  tray.destroy(); tray = null; trayInfo = null;
  window.show(); window.focus();
  sendTray('exited');
  if (restoreCompact && compact?.state().active) openCompactFullscreen();
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (tray) leaveTray(); else if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.whenReady().then(async () => {
    mkdirSync(app.getPath('userData'), { recursive: true });
    store = openStore(path.join(app.getPath('userData'), 'workspace.sqlite'));
    // Versões antigas guardavam o login da conta Google aqui; o recurso foi removido, então o arquivo é apagado.
    rmSync(path.join(app.getPath('userData'), 'google.json'), { force: true });
    protocol.handle('app', async request => {
      const url = new URL(request.url);
      const name = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      if (url.host !== 'workspace' || !(/^\/index\.html$/.test(name) || /^\/(src|assets)\/[\w./-]+$/.test(name))) return new Response('Não encontrado', { status: 404 });
      const file = path.resolve(root, '.' + name);
      if (!file.startsWith(root + path.sep)) return new Response('Não encontrado', { status: 404 });
      const response = await net.fetch(pathToFileURL(file).href);
      const headers = new Headers(response.headers);
      headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://i.ytimg.com; media-src 'self' blob: https:; frame-src https://www.youtube.com https://www.youtube-nocookie.com https://open.spotify.com https://embed.music.apple.com; connect-src 'self'; object-src 'none'; base-uri 'none'");
      return new Response(response.body, { status: response.status, headers });
    });
    function trusted(event) { return event.senderFrame === window?.webContents.mainFrame && event.senderFrame.url === origin + '/'; }
    ipcMain.on('storage:read', (event, key) => {
      try { if (!trusted(event) || key !== 'meu-espaco-v1') throw new Error('Acesso inválido'); event.returnValue = { value: store.getItem(key) }; }
      catch { event.returnValue = { error: 'Não foi possível ler os dados locais' }; }
    });
    ipcMain.on('storage:write', (event, key, value) => {
      try { if (!trusted(event)) throw new Error('Acesso inválido'); store.setItem(key, value); event.returnValue = { ok: true }; }
      catch { event.returnValue = { error: 'Não foi possível salvar os dados locais' }; }
    });
    const guarded = fn => (event, ...args) => { if (!trusted(event)) throw new Error('Acesso inválido'); return fn(...args); };
    ipcMain.handle('youtube:page', (event, id, cursor) => { if (!trusted(event)) throw new Error('Acesso inválido'); return youtube.channelPage(String(id), cursor ?? null); });
    ipcMain.handle('youtube:channel', (event, id) => { if (!trusted(event)) throw new Error('Acesso inválido'); return youtube.channelVideos(String(id)); });
    ipcMain.handle('youtube:embeddable', (event, id) => { if (!trusted(event)) throw new Error('Acesso inválido'); return youtube.embeddable(String(id)); });
    let updating = false;
    ipcMain.handle('app:update', guarded(async () => {
      if (!app.isPackaged) return 'A atualização está disponível no aplicativo instalado.';
      if (updating) return;
      updating = true;
      try {
        await require('./update.cjs').startUpdate(root);
        app.quit();
      } catch (error) {
        updating = false;
        console.error(error);
        return 'Não foi possível iniciar o atualizador no terminal.';
      }
    }));
    ipcMain.on('app:open-data', event => { if (trusted(event)) shell.openPath(app.getPath('userData')); });
    ipcMain.on('audio:set', (event, info) => {
      if (!audioPanel || event.sender !== audioPanel.webContents || !info || !['master', 'video'].includes(info.kind) || !Number.isFinite(info.value)) return;
      sendTray({ type: 'volume', kind: info.kind, value: Math.max(0, Math.min(100, info.value)) });
    });
    ipcMain.on('tray:running', (event, running) => { if (trusted(event)) timerRunning = running === true; });
    ipcMain.on('tray:enter', event => { if (trusted(event)) enterTray(); });
    ipcMain.on('tray:muted', (event, muted) => { if (trusted(event)) { window.webContents.setAudioMuted(muted === true); refreshTrayMenu(); } });
    ipcMain.on('tray:update', (event, info) => {
      if (!trusted(event) || !tray || !info || typeof info !== 'object') return;
      const text = value => typeof value === 'string' ? value.slice(0, 80) : '';
      trayInfo = { title: text(info.title) || 'Sussa', detail: text(info.detail), action: text(info.action), volume: Math.max(0, Math.min(100, Math.round(Number(info.volume)) || 0)), muted: info.muted === true, videoVolume: Math.max(0, Math.min(100, Number(info.videoVolume) || 0)), videoActive: info.videoActive === true };
      audioPanel?.webContents.send('audio:state', trayInfo);
      if (info.icon instanceof Uint8Array && info.icon.byteLength < 100_000) {
        const image = nativeImage.createFromBuffer(Buffer.from(info.icon));
        if (!image.isEmpty()) { tray.setImage(image); trayIcons++; }
      }
      refreshTrayMenu();
    });
    window = new BrowserWindow({ frame: false, width: 1280, height: 850, minWidth: 390, minHeight: 600, title: 'Sussa', icon: path.join(root, 'assets', 'icon.png'), backgroundColor: '#191c22', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    const supportsPin = process.platform !== 'linux' || process.argv.includes('--ozone-platform=x11') || (!process.env.WAYLAND_DISPLAY && process.env.XDG_SESSION_TYPE !== 'wayland');
    const taskbarHelper = app.isPackaged
      ? path.join(process.resourcesPath, 'x11-taskbar')
      : path.join(root, 'artifacts', 'x11-taskbar');
    compact = createCompactWindow(window, screen, compactChanged, {
      pinSupported: supportsPin,
      syncTaskbar: process.platform === 'linux' && process.env.DISPLAY && supportsPin
        ? async hidden => {
          const handle = window.getNativeWindowHandle().readUInt32LE();
          try {
            await execFile(
              taskbarHelper, [String(handle), hidden ? 'hide' : 'show'], { timeout: 2000 }
            );
          } catch (error) { console.warn('Não foi possível atualizar a dock via X11:', error.message); }
        } : undefined
    });
    ipcMain.handle('window:control', guarded(action => {
      if (action === 'close') window.close();
      else if (action === 'minimize') window.minimize();
      else if (action === 'maximize') { if (window.isMaximized()) window.unmaximize(); else window.maximize(); }
    }));
    ipcMain.handle('compact:state', guarded(() => compact.state()));
    ipcMain.handle('compact:toggle', guarded(() => { if (tray) leaveTray({ restoreCompact: false }); return compact.toggle(); }));
    ipcMain.handle('compact:pin', guarded(value => compact.pin(value)));
    // X com o timer rodando: vai para a barra. Parado: fecha. "Sair" (barra, menu ou Ctrl+Q) sempre fecha.
    window.on('close', event => {
      if (quitting || !timerRunning) return;
      event.preventDefault();
      enterTray();
      if (!closeHintShown && Notification.isSupported()) {
        closeHintShown = true;
        new Notification({ title: 'O Sussa continua na barra', body: 'O timer segue rodando. Para fechar de vez, clique no número e escolha Sair.', icon: path.join(root, 'assets', 'icon.png'), silent: true }).show();
      }
    });
    // O player incorporado do YouTube exige que apps se identifiquem pelo Referer com o ID do app
    // (developers.google.com/youtube/terms/required-minimum-functionality); sem isso, dá "Erro 153".
    window.webContents.session.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/embed/*', 'https://www.youtube.com/embed/*'] }, (details, callback) => {
      callback({ requestHeaders: { ...details.requestHeaders, Referer: 'https://io.github.lucasdpaulo.sussa/' } });
    });
    window.webContents.on('audio-state-changed', () => refreshTrayMenu());
    window.webContents.on('will-navigate', event => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.session.setPermissionRequestHandler((contents, permission, callback) => callback(contents === window.webContents && permission === 'notifications'));
    // Sem barra de menu: os atalhos que ela oferecia continuam valendo direto na janela.
    Menu.setApplicationMenu(null);
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const key = input.key.toLowerCase(), ctrl = input.control || input.meta, contents = window.webContents;
      const actions = {
        m: ctrl && enterTray, q: ctrl && (() => app.quit()), f11: () => { if (!compact.state().active) window.setFullScreen(!window.isFullScreen()); },
        '=': ctrl && (() => contents.setZoomLevel(contents.getZoomLevel() + 0.5)), '+': ctrl && (() => contents.setZoomLevel(contents.getZoomLevel() + 0.5)),
        '-': ctrl && (() => contents.setZoomLevel(contents.getZoomLevel() - 0.5)), 0: ctrl && (() => contents.setZoomLevel(0))
      };
      if (actions[key]) { event.preventDefault(); actions[key](); }
    });
    await window.loadURL(origin + '/');
  }).catch(error => { console.error(error); app.exit(1); });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => store?.close());
}
// Usado pelo teste de fumaça do desktop.
module.exports = { trayState: () => ({ running: timerRunning, active: Boolean(tray), info: trayInfo, icons: trayIcons, visible: Boolean(window?.isVisible()), muted: Boolean(window?.webContents.isAudioMuted()) }), leaveTray };
