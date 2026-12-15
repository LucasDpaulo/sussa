// Red and green encode the horizontal and vertical offsets of a convex lens with a rounded rim.
function lensMap(width, height, radius, rim, radial = false) {
  const canvas = document.createElement('canvas');
  const viewport = Math.max(innerWidth, innerHeight, 1);
  const reachX = 127 * innerWidth / viewport, reachY = 127 * innerHeight / viewport;
  const scale = Math.min(.5, 512 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const dx = (x + .5) * width / canvas.width - width / 2;
      const dy = (y + .5) * height / canvas.height - height / 2;
      const qx = Math.abs(dx) - width / 2 + radius;
      const qy = Math.abs(dy) - height / 2 + radius;
      const corner = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const depth = radius - corner - Math.min(Math.max(qx, qy), 0);
      const i = 4 * (y * canvas.width + x);
      if (radial) {
        // A borda comprime uma faixa da cena em direção ao centro do card.
        const distance = Math.max(1, Math.hypot(dx, dy));
        const t = Math.max(0, 1 - Math.max(0, depth) / rim);
        const reach = t ** 12;
        image.data[i] = 128 - reachX * dx / distance * reach;
        image.data[i + 1] = 128 - reachY * dy / distance * reach;
        image.data[i + 2] = 255 * t ** 4;
        image.data[i + 3] = 255;
        continue;
      }
      const bend = Math.max(0, 1 - Math.max(0, depth) / rim) ** 2;
      const nx = corner ? Math.max(0, qx) / corner : Number(qx >= qy);
      const ny = corner ? Math.max(0, qy) / corner : Number(qy > qx);
      // Vary magnification across both axes so straight lines bow through the lens.
      const u = dx / (width / 2);
      const v = dy / (height / 2);
      const curvature = .92 * (1 - .48 * u * u) * (1 - .48 * v * v);
      const lensX = u * curvature;
      const lensY = v * curvature;
      image.data[i] = 128 - 126 * (lensX * (1 - bend) + bend * nx * Math.sign(dx));
      image.data[i + 1] = 128 - 126 * (lensY * (1 - bend) + bend * ny * Math.sign(dy));
      // Blue masks the outer lip for the stronger, edge-only refraction.
      const lip = Math.max(0, Math.min(1, 1 - depth / rim));
      image.data[i + 2] = 255 * lip * lip * (3 - 2 * lip);
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export function initPanelGlass() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  document.body.append(svg);
  const defs = document.createElementNS(ns, 'defs');
  svg.append(defs);
  const panels = document.querySelectorAll('#workspace-ui>.floating-panel,#viewport-1-winner-nav,.top-group,dialog,#scene-bar,#timer-config');
  const reduced = matchMedia('(prefers-reduced-transparency: reduce)');
  const sizes = new WeakMap();
  const scene = document.getElementById('scene');
  const observer = new ResizeObserver(entries => {
    const targets = entries.some(entry => entry.target === scene) ? panels : entries.map(entry => entry.target);
    for (const target of targets) {
      const width = target.offsetWidth, height = target.offsetHeight;
      if (!width || !height) continue;
      const radius = Math.min(parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0, width / 2, height / 2);
      const key = [width, height, radius, innerWidth, innerHeight].join('/');
      if (sizes.get(target) === key) continue;
      sizes.set(target, key);
      const id = 'panel-lens-' + Array.prototype.indexOf.call(panels, target);
      let filter = defs.querySelector('#' + id);
      if (!filter) {
        filter = document.createElementNS(ns, 'filter');
        filter.id = id;
        filter.setAttribute('x', '0%');
        filter.setAttribute('y', '0%');
        filter.setAttribute('width', '100%');
        filter.setAttribute('height', '100%');
        filter.setAttribute('color-interpolation-filters', 'sRGB');
        // Nos cards sobre vídeo, só a borda deve desviar o fundo.
        filter.innerHTML = `
          <feImage preserveAspectRatio="none" result="rim"/>
          <feDisplacementMap in="SourceGraphic" in2="rim" scale="52" xChannelSelector="R" yChannelSelector="G" result="edge"/>
          <feColorMatrix in="rim" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="lip"/>
          <feComposite in="edge" in2="lip" operator="in" result="edgeOnly"/>
          <feComposite in="edgeOnly" in2="SourceGraphic" operator="over"/>`;
        defs.append(filter);

        // O desfoque da borda suaviza a cena já refratada.
        const cardFilter = filter.cloneNode(false);
        cardFilter.id = id + '-card';
        cardFilter.innerHTML = `
          <feImage preserveAspectRatio="none" result="rim"/>
          <feDisplacementMap in="SourceGraphic" in2="rim" xChannelSelector="R" yChannelSelector="G" result="bent"/>
          <feGaussianBlur in="bent" stdDeviation="3" edgeMode="duplicate" result="edge"/>
          <feGaussianBlur in="SourceGraphic" stdDeviation="7" edgeMode="duplicate" result="center"/>
          <feColorMatrix in="rim" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="lip"/>
          <feComposite in="edge" in2="lip" operator="in" result="edgeOnly"/>
          <feComposite in="edgeOnly" in2="center" operator="over"/>`;
        defs.append(cardFilter);
        target.style.setProperty('--card-refraction', 'url(#' + cardFilter.id + ')');
      }
      const rim = Math.min(42, width / 5, height / 5);
      const map = lensMap(width, height, radius, rim);
      filter.firstElementChild.setAttribute('href', map);
      const cardFilter = defs.querySelector('#' + id + '-card');
      cardFilter.firstElementChild.setAttribute('href', lensMap(width, height, radius, Math.min(width, height) * .35, true));
      // Como no shader, o deslocamento máximo é 6,5% por eixo da janela.
      cardFilter.querySelector('feDisplacementMap').setAttribute('scale', .13 * Math.max(innerWidth, innerHeight));
      target.style.setProperty('--panel-refraction', 'url(#' + id + ')');
    }
  });
  // Keep the last map stretched while the grip moves. Re-observing the
  // player schedules a measurement even if the last move already painted.
  const player = document.getElementById('viewport-1-winner-player');
  player.addEventListener('resize-start', () => observer.unobserve(player));
  player.addEventListener('resize-end', () => {
    if (!reduced.matches) observer.observe(player);
  });
  function sync() {
    observer.disconnect();
    if (!reduced.matches) {
      observer.observe(scene);
      panels.forEach(panel => observer.observe(panel));
    }
  }
  reduced.addEventListener('change', sync);
  sync();
}
