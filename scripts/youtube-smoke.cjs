// Teste de interação isolado: não usa conta, rede nem dados pessoais.
const { app, BrowserWindow, session } = require('electron');
const { writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const directory = process.env.SUSSA_YOUTUBE_TEST_DIRECTORY;
if (!directory) throw new Error('Execute npm run test:youtube para usar um perfil temporário.');
app.setPath('userData', directory);
const timeout = setTimeout(() => app.exit(1), 30000);
process.on('uncaughtException', error => { console.error(error); app.exit(1); });
app.whenReady().then(async () => {
  try {
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['https://*/*'] }, (_, done) => done({ cancel: true }));
    const window = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
    const file = join(directory, 'catalog.html');
    writeFileSync(file, `<!doctype html><link rel="stylesheet" href="${pathToFileURL(resolve('src/workspace.css')).href}"><body class="workspace"><div id="scene"></div><div id="now-favorite"></div><div id="youtube-slot"></div><style>.workspace #youtube-catalog {height:400px;max-height:none;width:700px} #yt-grid {display:grid;grid-template-columns:repeat(3,1fr)} .yt-card {height:100px} img {display:none}</style></body>`);
    await window.loadFile(file);
    console.log(await window.webContents.executeJavaScript(`(async () => {
      let fail = false;
      const calls = [];
      window.desktopYouTube = {
        page: async (id, cursor) => {
          calls.push({id, cursor});
          await new Promise(r => setTimeout(r, 20));
          if (fail) throw Error('offline');
          return { videos: Array.from({length: 6}, (_, i) => ({id: id + ':' + (i + (cursor ? 5 : 0)), title: 'Study ocean forest city rain night ' + i, channel: id, published: ''})), nextCursor: cursor ? null : 'next' };
        }, embeddable: async () => true
      };
      const {initYouTubeCatalog} = await import(${JSON.stringify(pathToFileURL(resolve('src/youtube.js')).href)});
      const preferences = {scene:'forest', videoUrl:''};
      const updateNow = initYouTubeCatalog({preferences, save(){}, toast(){}, play(video){
        Object.assign(preferences, {scene:'youtube', videoUrl:'https://youtu.be/' + video.id, videoTitle:video.title, videoChannel:video.channel});
        updateNow();
      }});
      const $ = s => document.querySelector(s);
      const wait = async fn => { for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Timed out: '+$('#yt-status').textContent); };
      const count = () => document.querySelectorAll('.yt-card').length;
      $('#open-youtube').click();
      await wait(()=>count()===30 && !$('#yt-more').disabled);
      const dialog = $('#youtube-catalog');
      const results = $('.yt-results');
      const headerTop = dialog.querySelector('header').getBoundingClientRect().top;
      results.scrollTop = results.scrollHeight;
      if (!results.scrollTop || dialog.scrollTop || dialog.querySelector('header').getBoundingClientRect().top !== headerTop) throw Error('Unexpected scroll positions: '+[results.scrollTop,results.scrollHeight,results.clientHeight,dialog.scrollTop,headerTop,dialog.querySelector('header').getBoundingClientRect().top,getComputedStyle(dialog).display]);
      await wait(()=>count()===60);
      $('#yt-more').click();
      await wait(()=>count()===66 && $('#yt-more').disabled);
      if(new Set([...document.querySelectorAll('.yt-card')].map(v=>v.dataset.video)).size!==66)throw Error('Duplicate cards');
      fail = true;
      $('[data-yt-category=sea]').click();
      if(count()!==66 || !$('#yt-grid').inert || $('#yt-grid').getAttribute('aria-busy')!=='true')throw Error('Category switch removed the previous list before loading');
      await wait(()=>$('#yt-status').textContent.includes('não responderam'));
      if(count())throw Error('Previous category remained visible');
      if($('#yt-grid').inert || $('#yt-grid').hasAttribute('aria-busy'))throw Error('Grid remained blocked after loading');
      fail = false;
      $('#yt-more').click();
      await wait(()=>count()===30);
      $('[data-yt-period=day]').click();
      await wait(()=>$('#yt-status').textContent.includes('Nenhum'));
      if(count())throw Error('Period filter ignored');
      $('[data-yt-category=rain]').click();
      await wait(()=>$('#yt-status').textContent.includes('Nenhum'));
      $('[data-yt-period=night]').click();
      await wait(()=>count()===30);
      if(![...document.querySelectorAll('.yt-title')].every(v=>v.textContent.includes('rain')))throw Error('Rain category ignored');
      $('[data-yt-category=lofi]').click();
      $('[data-yt-category=study]').click();
      await wait(()=>count()===30);
      await new Promise(r=>setTimeout(r,80));
      if(![...document.querySelectorAll('.yt-card')].every(v=>v.dataset.video.startsWith('UC')))throw Error('Invalid cards');
      if($('[data-yt-category=study]').getAttribute('aria-pressed')!=='true'||count()!==30)throw Error('Stale response changed category');
      const previousCalls = calls.length;
      $('[data-yt-category=study]').click();
      if(calls.length!==previousCalls || $('#yt-grid').inert)throw Error('Selected category triggered another load');
      const firstVideo = $('.yt-card').dataset.video;
      const previousOrder = [...document.querySelectorAll('.yt-card')].map(card => card.dataset.video).join();
      $('.yt-star').click();
      $('#yt-refresh').click();
      await wait(()=> !$('#yt-refresh').disabled && [...document.querySelectorAll('.yt-card')].map(card => card.dataset.video).join() !== previousOrder);
      $('[data-yt-category=favorites]').click();
      if(count()!==1 || $('.yt-card').dataset.video!==firstVideo)throw Error('Favorite missing');
      $('.yt-star').click();
      if(count() || !$('#yt-status').textContent.includes('estrela'))throw Error('Favorite removal failed');
      $('[data-yt-category=link]').click();
      $('#yt-link-url').value = 'https://youtu.be/abcdefghijk';
      $('#yt-link-form').requestSubmit();
      await wait(()=>!dialog.open);
      $('#now-favorite button').click();
      $('#open-youtube').click();
      $('[data-yt-category=favorites]').click();
      if ($('.yt-card')?.dataset.video !== 'abcdefghijk') throw Error('Link favorite missing');
      dialog.close();

      const {initSceneBar} = await import(${JSON.stringify(pathToFileURL(resolve('src/scene-bar.js')).href)});
      let sought;
      const bar = initSceneBar({preferences, isVideoScene:()=>true, isPaused:()=>false, seek:time=>{sought=time;}});
      const frame = document.createElement('iframe');
      document.body.append(frame);
      bar.listen(frame);
      window.dispatchEvent(new MessageEvent('message', {origin:'https://www.youtube-nocookie.com', source:frame.contentWindow,
        data:JSON.stringify({event:'infoDelivery',info:{duration:300,currentTime:90}})}));
      if ($('#bar-time').textContent !== '1:30' || $('#bar-duration').textContent !== '5:00' || $('#bar-seek').getAttribute('aria-valuetext') !== '1:30 / 5:00' || $('#bar-timeline').hidden) throw Error('Timeline missing');
      $('#bar-seek').value = 12;
      $('#bar-seek').dispatchEvent(new Event('change'));
      if (sought !== 12) throw Error('Seeking backward failed');
      bar.listen(null);
      if (!$('#bar-timeline').hidden) throw Error('Stale timeline');
      return 'PASS: link favorites, video timeline, refresh, favorites, scrolling, pagination, deduplication, retry, smooth category switching, stale responses and repeated selection';
    })()`));
  } catch (error) { console.error(error); process.exitCode = 1; }
  finally { clearTimeout(timeout); app.quit(); }
});
