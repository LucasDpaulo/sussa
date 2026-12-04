// Keep the original image out of the small, frequently saved workspace preferences.
async function backgroundFile(file) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('sussa-background', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('images', file ? 'readwrite' : 'readonly');
      const store = tx.objectStore('images');
      const request = file ? store.put(file, 'background') : store.get('background');
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export function initLocalBackground(panel, { restore, apply, report }) {
  const button = panel.querySelector('#choose-background');
  const input = panel.querySelector('#background-file');
  let currentUrl;
  let busy = false;
  async function load(file) {
    if (busy) return;
    busy = true;
    button.disabled = true;
    let url;
    try {
      const image = file || await backgroundFile();
      if (!image) throw new Error();
      url = URL.createObjectURL(image);
      const probe = new Image();
      probe.src = url;
      await probe.decode();
      if (file) await backgroundFile(file);
      apply(url, Boolean(file));
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      currentUrl = url;
    } catch {
      if (url) URL.revokeObjectURL(url);
      report(file ? 'Não foi possível usar essa imagem como fundo.' : 'Não foi possível carregar o fundo salvo.');
    } finally {
      busy = false;
      button.disabled = false;
      input.value = '';
    }
  }
  button.onclick = () => input.click();
  input.onchange = () => { if (input.files[0]) load(input.files[0]); };
  panel.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
  panel.addEventListener('drop', event => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    load(event.dataTransfer.files[0]);
  });
  if (restore) load();
}
