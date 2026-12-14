import { embedUrl } from './core.js';
import { categories, pickVideos, refreshVideos } from './youtube-catalog.js';

// No desktop, o processo principal busca os feeds; na versão web, o servidor local faz isso.
const api = window.desktopYouTube ?? {
  page: async (id, cursor) => { const r = await fetch(`/api/youtube/page/${id}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`); if (!r.ok) throw new Error('Catálogo indisponível'); return r.json(); },
  channel: async id => { const r = await fetch(`/api/youtube/channel/${id}`); if (!r.ok) throw new Error('Feed indisponível'); return r.json(); },
  embeddable: async id => { const r = await fetch(`/api/youtube/embeddable/${id}`); return r.ok ? r.json() : true; }
};
const periods = [['all', 'Todos'], ['day', 'Dia'], ['night', 'Noite']];

export function initYouTubeCatalog({ preferences, save, toast, play }) {
  const prefs = preferences.youtube = { category: 'study', period: 'all', ...preferences.youtube };
  delete prefs.collection;
  if (!Array.isArray(prefs.favorites)) prefs.favorites = [];
  if (!['favorites', 'link'].includes(prefs.category) && !categories.some(c => c.id === prefs.category)) prefs.category = 'study';
  const feeds = new Map();
  let request = 0;
  let paging = null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const dialog = document.createElement('dialog');
  dialog.id = 'youtube-catalog';
  dialog.innerHTML = `<header><h2>Explorar YouTube</h2><button data-close aria-label="Fechar">×</button></header>
    <div class="yt-filters"><div class="yt-category-row"><div class="yt-tabs" role="group" aria-label="Categoria">${categories.map(c => `<button type="button" data-yt-category="${c.id}">${c.title}</button>`).join('')}<button type="button" data-yt-category="link">Link</button><button type="button" data-yt-category="favorites" title="Favoritos" aria-label="Favoritos">★</button></div>
    <button type="button" id="yt-refresh" title="Mostrar outras opções" aria-label="Mostrar outras opções"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10a8 8 0 1 0-1.8 7.2M20 5v5h-5"/></svg></button></div>
    <div class="yt-tabs yt-period" role="group" aria-label="Período">${periods.map(([id, label]) => `<button type="button" data-yt-period="${id}">${label}</button>`).join('')}</div></div>
    <div class="yt-results" data-glass-skip><form id="yt-link-form" hidden>
      <label for="yt-link-url">Link do vídeo do YouTube</label>
      <div><input id="yt-link-url" type="url" placeholder="Cole o link do vídeo" required><button class="primary" type="submit">Salvar</button></div>
    </form>
    <p id="yt-status" role="status"></p><div id="yt-grid"></div><button type="button" id="yt-more" hidden>Carregar mais vídeos</button>
    <p class="hint">Os vídeos tocam como fundo pelo player oficial do YouTube e podem exibir anúncios. O som, a pausa e o enquadramento ficam na barra do rodapé da tela.</p></div>`;
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  const results = $('.yt-results');
  const grid = $('#yt-grid');
  const linkForm = $('#yt-link-form');
  const linkInput = $('#yt-link-url');
  linkInput.value = prefs.savedLink || '';
  linkInput.oninput = () => linkInput.setCustomValidity('');
  linkForm.onsubmit = async event => {
    event.preventDefault();
    const value = linkInput.value.trim();
    const url = embedUrl(value);
    if (!url?.startsWith('https://www.youtube-nocookie.com/embed/')) {
      linkInput.setCustomValidity('Cole um link de vídeo do YouTube.');
      linkInput.reportValidity();
      return;
    }
    const id = url.split('/').pop();
    const current = request;
    const allowed = await api.embeddable(id).catch(() => true);
    if (!dialog.open || current !== request || value !== linkInput.value.trim()) return;
    if (!allowed) {
      $('#yt-status').textContent = 'O autor não permite reproduzir este vídeo como fundo. Escolha outro link.';
      return;
    }
    prefs.savedLink = value;
    play({ id, title: 'Vídeo do seu link', channel: 'YouTube' }, { music: false });
    dialog.close();
  };
  function beginUpdate() {
    grid.inert = true;
    grid.setAttribute('aria-busy', 'true');
    grid.classList.add('is-updating');
  }
  function finishUpdate() {
    grid.inert = false;
    grid.removeAttribute('aria-busy');
    grid.classList.remove('is-updating');
    if (!reducedMotion.matches && dialog.open) {
      grid.getAnimations().forEach(animation => animation.cancel());
      grid.animate([{ opacity: .4, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }], {
        duration: 240, easing: 'cubic-bezier(.22,.8,.25,1)'
      });
    }
  }
  dialog.querySelector('[data-close]').onclick = () => dialog.close();

  const open = document.createElement('button');
  open.id = 'open-youtube'; open.type = 'button'; open.className = 'primary workspace-glass-button';
  open.textContent = '▶ Explorar vídeos do YouTube';
  open.onclick = () => { dialog.showModal(); render(); };
  document.querySelector('#youtube-slot')?.append(open);

  function card(video, category) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'yt-card'; button.dataset.video = video.id;
    button.classList.toggle('active', preferences.scene === 'youtube' && preferences.videoUrl.endsWith(video.id));
    const img = document.createElement('img');
    img.src = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    const title = document.createElement('span'); title.className = 'yt-title'; title.textContent = video.title;
    const channel = document.createElement('small'); channel.textContent = video.channel;
    button.append(img, title, channel);
    button.onclick = async () => {
      button.disabled = true;
      // Se a verificação falhar por rede, tenta tocar mesmo assim.
      const allowed = await api.embeddable(video.id).catch(() => true);
      if (!allowed) { button.classList.add('blocked'); button.title = 'O autor não permite tocar este vídeo fora do YouTube.'; return toast('Este vídeo só pode ser visto no YouTube. Escolha outro.'); }
      button.disabled = false;
      play(video, { music: Boolean(category.music) });
      dialog.close();
    };
    const wrapper = document.createElement('div');
    wrapper.className = 'yt-option';
    wrapper.append(button, favoriteButton(video, category.music));
    return wrapper;
  }

  function favoriteButton(video, music) {
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'yt-star';
    star.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m12 2 3.1 6.4 7.1 1-5.1 5 1.2 7.1-6.3-3.4-6.3 3.4 1.2-7.1-5.1-5 7.1-1Z"/></svg>`;
    function updateStar() {
      const saved = prefs.favorites.some(item => item.id === video.id);
      star.title = saved ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
      star.setAttribute('aria-label', star.title + ': ' + video.title);
      star.setAttribute('aria-pressed', String(saved));
    }
    star.onclick = () => {
      const index = prefs.favorites.findIndex(item => item.id === video.id);
      if (index >= 0) prefs.favorites.splice(index, 1);
      else prefs.favorites.unshift({ ...video, music: Boolean(music) });
      save();
      if (!star.closest('#now-favorite')) updateNowPlaying();
      if (dialog.open && prefs.category === 'favorites') render();
      else {
        updateStar();
        if (index < 0 && !reducedMotion.matches) {
          star.animate([
            { transform: 'scale(.85)' },
            { transform: 'scale(1.35)', offset: .45 },
            { transform: 'scale(1)' }
          ], { duration: 300, easing: 'ease-out' });
        }
      }
    };
    updateStar();
    return star;
  }

  function updateNowPlaying() {
    const slot = document.querySelector('#now-favorite');
    if (!slot) return;
    const id = embedUrl(preferences.videoUrl || '')?.split('/').pop();
    slot.replaceChildren();
    if (preferences.scene === 'youtube' && id) {
      slot.append(favoriteButton({ id, title: preferences.videoTitle, channel: preferences.videoChannel }, preferences.videoMusic));
    }
  }

  const more = $('#yt-more');
  const refresh = $('#yt-refresh');
  refresh.onclick = () => {
    if (!paging || paging.busy) return;
    paging.replace = true;
    results.scrollTop = 0;
    loadMore(true);
  };
  more.onclick = () => loadMore();
  results.addEventListener('scroll', () => {
    if (!more.hidden && !more.disabled && results.scrollHeight - results.scrollTop - results.clientHeight < 450) loadMore();
  });
  dialog.addEventListener('close', () => { request++; paging = null; grid.inert = false; grid.classList.remove('is-updating'); grid.removeAttribute('aria-busy'); });

  async function loadMore(shuffle = false) {
    const state = paging;
    if (!state || state.busy || state.current !== request) return;
    state.busy = true;
    refresh.disabled = true;
    more.disabled = true;
    more.textContent = 'Carregando mais vídeos…';
    let failed = false;
    try {
      let candidates = pickVideos(state.category, state.channels.map(c => c.videos), state.period, Infinity).filter(v => !state.seen.has(v.id));
      // Uma rodada por interação: filtros estreitos podem não encontrar itens nesta página.
      const quota = Math.ceil(30 / state.channels.length);
      const matching = channel => pickVideos(state.category, [channel.videos], state.period, Infinity);
      const pending = state.channels.filter(channel => !channel.done && (candidates.length < 30 ||
        (shuffle && matching(channel).filter(video => !state.seen.has(video.id)).length < quota)));
      if (pending.length) {
        const results = await Promise.allSettled(pending.map(async channel => {
          const page = await api.page(channel.id, channel.cursor);
          channel.videos.push(...page.videos);
          channel.done = !page.nextCursor || page.nextCursor === channel.cursor;
          channel.cursor = page.nextCursor;
        }));
        failed = results.some(r => r.status === 'rejected');
        if (state.current !== request) return;
        candidates = pickVideos(state.category, state.channels.map(c => c.videos), state.period, Infinity).filter(v => !state.seen.has(v.id));
      }
      const visible = new Set([...grid.querySelectorAll('[data-video]')].map(button => button.dataset.video));
      const batch = shuffle ? refreshVideos(state.channels.map(matching), state.seen, visible) : candidates.slice(0, 30);
      const cards = batch.map(video => { state.seen.add(video.id); return card(video, state.category); });
      if (state.replace && cards.length === 0 && state.seen.size) {
        state.replace = false;
      } else if (state.replace) {
        grid.replaceChildren(...cards);
        state.replace = false;
        finishUpdate();
      } else grid.append(...cards);
      const hasMore = candidates.some(video => !state.seen.has(video.id)) || state.channels.some(c => !c.done);
      more.hidden = !hasMore;
      $('#yt-status').textContent = failed ? 'Alguns canais não responderam. Tente carregar mais novamente.' : !state.seen.size ? (hasMore ? 'Nenhum resultado nesta página. Continue buscando mais vídeos.' : 'Nenhum vídeo encontrado com esse filtro.') : '';
      more.textContent = failed ? 'Tentar carregar mais vídeos' : 'Carregar mais vídeos';
      if (!hasMore && state.seen.size) { more.hidden = false; more.textContent = 'Você chegou ao fim dos vídeos deste filtro.'; }
      more.disabled = !hasMore;
    } catch {
      if (state.current !== request) return;
      if (state.replace) finishUpdate();
      $('#yt-status').textContent = 'Não foi possível carregar mais vídeos. Tente novamente.';
      more.textContent = 'Tentar novamente'; more.disabled = false;
    } finally { state.busy = false; if (state.current === request) refresh.disabled = false; }
  }

  async function render() {
    const current = ++request;
    paging = null; more.hidden = true; more.disabled = false;
    beginUpdate();
    results.scrollTop = 0;
    dialog.querySelectorAll('[data-yt-category]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ytCategory === prefs.category));
    linkForm.hidden = prefs.category !== 'link';
    refresh.hidden = prefs.category === 'link' || prefs.category === 'favorites';
    if (prefs.category === 'favorites') {
      $('.yt-period').hidden = true;
      grid.replaceChildren(...prefs.favorites.map(video => card(video, video)));
      finishUpdate();
      $('#yt-status').textContent = prefs.favorites.length ? '' : 'Marque a estrela de um vídeo para salvá-lo aqui.';
      return;
    }
    if (!linkForm.hidden) {
      $('.yt-period').hidden = true;
      grid.replaceChildren();
      finishUpdate();
      $('#yt-status').textContent = '';
      linkInput.focus();
      return;
    }
    const category = categories.find(c => c.id === prefs.category);
    dialog.querySelectorAll('[data-yt-category]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ytCategory === category.id));
    dialog.querySelectorAll('[data-yt-period]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ytPeriod === prefs.period));
    $('.yt-period').hidden = !category.period;
    $('#yt-status').textContent = 'Carregando vídeos…';
    // Mantém as páginas já carregadas por categoria durante esta sessão.
    if (feeds.has(category.id) && Date.now() - feeds.get(category.id).at > 2 * 60 * 60 * 1000) feeds.delete(category.id);
    if (!feeds.has(category.id)) {
      const channels = Object.keys(category.channels).map(id => ({ id, videos: [], cursor: null, done: false }));
      channels.at = Date.now();
      feeds.set(category.id, channels);
    }
    paging = { current, category, period: category.period ? prefs.period : 'all', channels: feeds.get(category.id), seen: new Set(), busy: false, replace: true };
    more.hidden = false;
    await loadMore();
  }

  dialog.addEventListener('click', event => {
    const category = event.target.closest('[data-yt-category]')?.dataset.ytCategory;
    const period = event.target.closest('[data-yt-period]')?.dataset.ytPeriod;
    if ((category && category === prefs.category) || (period && period === prefs.period)) return;
    if (category) prefs.category = category;
    if (period) prefs.period = period;
    if (category || period) { save(); render(); }
  });
  return updateNowPlaying;
}
