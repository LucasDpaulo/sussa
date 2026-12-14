import { icon } from './interface.js';
import { syncVolume, syncTimeline } from './glass-slider.js';
// Keep the built-in audio controls available until the selected file has a duration.
export function initFileControls(toast) {
  const audio = document.getElementById('custom-audio');
  const controls = document.createElement('div');
  controls.id = 'file-controls';
  controls.hidden = true;
  controls.innerHTML = `<div class="file-progress">
    <button type="button" aria-label="Reproduzir áudio local">${icon('play')}</button>
    <input id="file-seek" type="range" data-timeline min="0" value="0" step="0.1" aria-label="Posição do áudio local">
    <span></span></div>
    <label class="sound-row"><span>Volume do arquivo</span>
      <input type="range" id="file-volume" min="0" max="100"><output></output>
    </label>`;
  audio.after(controls);
  const toggle = controls.querySelector('button');
  const seek = controls.querySelector('#file-seek');
  const time = controls.querySelector('.file-progress > span');
  const volume = controls.querySelector('#file-volume');
  function updateTime() {
    if (controls.hidden || seek.matches(':active')) return;
    seek.value = audio.currentTime;
    syncTimeline(seek, time, audio.duration);
  }
  function updateFile() {
    controls.hidden = !Number.isFinite(audio.duration) || audio.duration <= 0 || !!audio.error;
    if (controls.hidden) return;
    seek.max = audio.duration;
    updateTime();
  }
  function updateVolume() {
    volume.value = Math.round(audio.volume * 100);
    volume.disabled = audio.muted;
    syncVolume(volume);
  }
  function updatePlay() {
    toggle.innerHTML = icon(audio.paused ? 'play' : 'pause');
    toggle.setAttribute('aria-label', audio.paused ? 'Reproduzir áudio local' : 'Pausar áudio local');
  }
  toggle.onclick = async () => {
    if (!audio.paused) return audio.pause();
    try { await audio.play(); } catch { toast('Não foi possível reproduzir o áudio local.'); }
  };
  volume.oninput = () => { audio.volume = volume.valueAsNumber / 100; syncVolume(volume); };
  seek.oninput = () => syncTimeline(seek, time, audio.duration);
  seek.onchange = () => { audio.currentTime = seek.valueAsNumber; };
  seek.onpointercancel = updateTime;
  for (const event of ['durationchange', 'emptied', 'error']) audio.addEventListener(event, updateFile);
  for (const event of ['play', 'pause']) audio.addEventListener(event, updatePlay);
  audio.addEventListener('volumechange', updateVolume);
  audio.addEventListener('timeupdate', updateTime);
  updateVolume();
}
