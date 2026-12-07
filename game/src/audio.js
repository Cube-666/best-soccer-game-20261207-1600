// audio.js — every sound is synthesised with WebAudio: boot thumps, the
// referee's whistle, a crowd that swells on a goal, post clangs, UI clicks.
// No audio files, so the game stays a handful of text files that play
// offline. The context is created on the first user gesture, as browsers
// require; until then every call is a silent no-op.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }

  // A short sine thump with a pitch drop — a boot meeting leather.
  thump(freq, volume, seconds) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(38, freq * 0.42), t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  kick(power = 0.5) {
    this.thump(120 + power * 90, 0.25 + power * 0.5, 0.16);
  }

  pass() {
    this.thump(150, 0.22, 0.11);
  }

  tackle() {
    this.thump(84, 0.4, 0.2);
  }

  // Metallic ring when the ball kisses the post.
  post() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    for (const freq of [1244, 1866]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.72);
    }
  }

  // Referee whistle: a shrill square wave wobbled by a fast LFO.
  whistle(blasts = 1) {
    if (!this.ctx || this.muted) return;
    for (let i = 0; i < blasts; i++) {
      const t = this.ctx.currentTime + i * 0.34;
      const dur = blasts > 1 && i === blasts - 1 ? 0.55 : 0.22;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      lfo.frequency.value = 38;
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain).connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.07, t + 0.02);
      gain.gain.setValueAtTime(0.07, t + dur - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + dur + 0.02);
      lfo.stop(t + dur + 0.02);
    }
  }

  // Crowd roar: filtered noise that swells and settles. Bigger for a goal
  // than for a near miss.
  cheer(big = true) {
    if (!this.ctx || this.muted) return;
    const seconds = big ? 2.4 : 1.1;
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const f = i / data.length;
      const envelope = Math.min(1, f * 6) * (1 - f * 0.75);
      data[i] = (Math.random() * 2 - 1) * envelope;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = big ? 950 : 760;
    filter.Q.value = 0.55;
    const gain = this.ctx.createGain();
    gain.gain.value = big ? 0.85 : 0.4;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  click() {
    this.thump(660, 0.12, 0.06);
  }

  // A little two-note sting when the final whistle confirms a win.
  fanfare() {
    if (!this.ctx || this.muted) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      const t = this.ctx.currentTime + i * 0.16;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }
}
