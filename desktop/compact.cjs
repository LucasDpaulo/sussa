// Reutiliza a janela existente para manter o timer, os players e o armazenamento.
function createCompactWindow(window, screen, notify, { pinSupported = true, syncTaskbar } = {}) {
  let previous = null;
  let compactPinned = pinSupported;
  let compactBounds = null;
  let busy = false;
  const state = () => ({ active: previous !== null, pinned: pinSupported && previous !== null && window.isAlwaysOnTop(), pinSupported });
  const publish = () => { const value = state(); notify(value); return value; };
  async function toggle() {
    if (busy) return state();
    busy = true;
    try {
      if (!previous) {
        const saved = { bounds: window.getNormalBounds(), maximized: window.isMaximized(), fullscreen: window.isFullScreen(), minimum: window.getMinimumSize(), pinned: window.isAlwaysOnTop() };
        if (saved.fullscreen) {
          await new Promise((resolve, reject) => {
            const timer = setTimeout(() => { window.removeListener('leave-full-screen', done); reject(new Error('Saia da tela cheia e tente novamente.')); }, 3000);
            function done() { clearTimeout(timer); resolve(); }
            window.once('leave-full-screen', done);
            window.setFullScreen(false);
          });
        }
        if (saved.maximized) window.unmaximize();
        previous = saved;
        const area = screen.getDisplayMatching(compactBounds || saved.bounds).workArea;
        window.setMinimumSize(260, 72);
        const width = Math.min(compactBounds?.width ?? 420, area.width);
        const height = Math.min(compactBounds?.height ?? 300, area.height);
        const right = area.x + area.width - width;
        const bottom = area.y + area.height - height;
        window.setBounds({
          x: Math.max(area.x, Math.min(compactBounds?.x ?? right - 20, right)),
          y: Math.max(area.y, Math.min(compactBounds?.y ?? bottom - 40, bottom)),
          width, height
        });
        window.setAlwaysOnTop(compactPinned);
      } else {
        compactPinned = pinSupported && window.isAlwaysOnTop();
        compactBounds = window.getNormalBounds();
        const saved = previous;
        previous = null;
        window.setAlwaysOnTop(saved.pinned);
        window.setMinimumSize(...saved.minimum);
        const area = screen.getDisplayMatching(saved.bounds).workArea;
        window.setBounds({ ...saved.bounds, x: Math.max(area.x, Math.min(saved.bounds.x, area.x + area.width - saved.bounds.width)), y: Math.max(area.y, Math.min(saved.bounds.y, area.y + area.height - saved.bounds.height)) });
        if (saved.maximized) window.maximize();
        if (saved.fullscreen) window.setFullScreen(true);
      }
      if (process.platform === 'linux') {
        window.setSkipTaskbar(previous !== null);
        await syncTaskbar?.(previous !== null);
      }
      return publish();
    } finally { busy = false; }
  }
  function pin(value) {
    if (pinSupported && previous && typeof value === 'boolean') window.setAlwaysOnTop(value);
    return publish();
  }
  return { toggle, pin, state };
}
module.exports = { createCompactWindow };
