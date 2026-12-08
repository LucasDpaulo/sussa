export const countdownSeconds = 3;
export const alarmLabels = { relogio: 'Relógio', curto: 'Curto', alarme: 'Alarme', toque: 'Toque' };
export const defaultAlarm = 'relogio';

export class Mixer {
  constructor() { this.channels = {}; this.muted = false; this.volume = 60; this.pending = {}; this.levels = {}; }
  async start() {
    if (!this.ctx) {
      this.ctx = new AudioContext(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.master.gain.value = this.muted ? 0 : this.volume / 100;
    }
    await this.ctx.resume();
  }
  async set(name, volume) {
    this.levels[name] = volume;
    if (name !== 'master' && volume === 0 && !this.channels[name] && !this.pending[name]) return;
    await this.start();
    if (name === 'master') { this.volume = volume; this.master.gain.setTargetAtTime(this.muted ? 0 : volume / 100, this.ctx.currentTime, .1); return; }
    if (name === 'rain') {
      if (!this.channels.rain) {
        this.pending.rain ??= this.loadRain().finally(() => { delete this.pending.rain; });
        await this.pending.rain;
      }
      this.channels.rain.gain.setTargetAtTime(this.levels.rain / 100, this.ctx.currentTime, .3);
      return;
    }
    if (!this.channels[name]) {
      const gain = this.ctx.createGain(); gain.gain.value = 0; gain.connect(this.master);
      if (name === 'delta' || name === 'theta') {
        const merger = this.ctx.createChannelMerger(2);
        [180, 180 + (name === 'delta' ? 3 : 6)].forEach((hz, i) => { const osc = this.ctx.createOscillator(); osc.frequency.value = hz; osc.connect(merger, 0, i); osc.start(); });
        merger.connect(gain);
      } else {
        const buffer = this.ctx.createBuffer(2, this.ctx.sampleRate * 8, this.ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const data = buffer.getChannelData(c); let last = 0; for (let i = 0; i < data.length; i++) { const noise = Math.random() * 2 - 1; last = (last + .02 * noise) / 1.02; data[i] = name === 'rain' ? noise * .3 : last * 3.5; } }
        const source = this.ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
        const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = name === 'rain' ? 3000 : name === 'fire' ? 600 : 900;
        source.connect(filter); filter.connect(gain); source.start();
        if (name === 'ocean') { const lfo = this.ctx.createOscillator(); const depth = this.ctx.createGain(); lfo.frequency.value = .12; depth.gain.value = 300; lfo.connect(depth); depth.connect(filter.frequency); lfo.start(); }
      }
      this.channels[name] = gain;
    }
    this.channels[name].gain.setTargetAtTime(volume / 100 * (['delta','theta'].includes(name) ? .12 : .7), this.ctx.currentTime, .1);
  }
  async loadRain() {
    const response = await fetch('/assets/audio/rain.mp3');
    if (!response.ok) throw new Error('Chuva local indisponível');
    const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
    const gain = this.ctx.createGain(); gain.gain.value = 0; gain.connect(this.master);
    const source = this.ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
    source.connect(gain); source.start(); this.channels.rain = gain;
  }
  async attachMusic(audio) {
    await this.start();
    if (this.music) return;
    this.music = this.ctx.createGain(); this.music.gain.value = 0;
    this.musicPan = this.ctx.createStereoPanner();
    this.musicDepth = this.ctx.createGain(); this.musicDepth.gain.value = 0;
    this.musicLfo = this.ctx.createOscillator(); this.musicLfo.frequency.value = 1 / 24;
    this.musicLfo.connect(this.musicDepth); this.musicDepth.connect(this.musicPan.pan); this.musicLfo.start();
    this.ctx.createMediaElementSource(audio).connect(this.musicPan);
    this.musicPan.connect(this.music); this.music.connect(this.master);
  }
  setMusicVolume(value) { this.music?.gain.setTargetAtTime(value / 100, this.ctx.currentTime, .25); }
  setSpatial(enabled) { this.musicDepth?.gain.setTargetAtTime(enabled ? .35 : 0, this.ctx.currentTime, .5); }
  loadAlarmBuffer(name) {
    this.alarmBuffers ??= new Map();
    if (!this.alarmBuffers.has(name)) {
      const loading = fetch(`/assets/audio/${name}.mp3`)
        .then(response => {
          if (!response.ok) throw new Error('Áudio do alarme indisponível');
          return response.arrayBuffer();
        })
        .then(bytes => this.ctx.decodeAudioData(bytes))
        .catch(error => { this.alarmBuffers.delete(name); throw error; });
      this.alarmBuffers.set(name, loading);
    }
    return this.alarmBuffers.get(name);
  }
  async alarm({ sound = defaultAlarm, volume = 70 } = {}, phase = 'finish', secondsLeft = countdownSeconds) {
    this.alarmNodes?.forEach(source => source.stop());
    const nodes = this.alarmNodes = [];
    if (sound === 'none' || volume <= 0 || this.muted) return;
    await this.start();
    const [countdown, finish] = await Promise.all([
      phase !== 'finish' && this.loadAlarmBuffer('piano-countdown'),
      phase !== 'tick' && this.loadAlarmBuffer(Object.hasOwn(alarmLabels, sound) ? sound : defaultAlarm)
    ]);
    if (this.alarmNodes !== nodes || this.muted) return;
    const start = this.ctx.currentTime;
    const play = (buffer, delay, offset, duration) => {
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = volume / 100;
      if (buffer === finish && duration < buffer.duration) {
        const end = start + delay + duration;
        gain.gain.setValueAtTime(volume / 100, end - .15);
        gain.gain.linearRampToValueAtTime(0, end);
      }
      source.connect(gain);
      gain.connect(this.master);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.start(start + delay, offset, duration);
      nodes.push(source);
    };
    if (countdown) {
      const preview = phase === 'preview';
      play(countdown, 0, preview ? 0 : countdownSeconds - secondsLeft, preview ? countdownSeconds : 1);
    }
    if (finish) {
      const maxSeconds = sound === 'toque' ? 4 : 3;
      play(finish, countdown ? countdownSeconds : 0, 0, Math.min(finish.duration, maxSeconds));
    }
  }
  async mute(muted) {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : this.volume / 100, this.ctx.currentTime, .1);
  }
}
