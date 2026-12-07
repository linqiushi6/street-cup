// Synthesised sound effects with the WebAudio API — oscillators and
// filtered noise, no audio files, nothing fetched. The context is created
// on the first user gesture, so autoplay rules never block it.
export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone({ frequency = 440, endFrequency = null, type = 'sine', duration = 0.15, volume = 0.3, when = 0 }) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime + when;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (endFrequency !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  noise({ duration = 0.2, volume = 0.3, lowpass = 1200, when = 0 }) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime + when;
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + duration);
  }

  kick() {
    this.tone({ frequency: 150, endFrequency: 55, type: 'sine', duration: 0.12, volume: 0.5 });
    this.noise({ duration: 0.06, volume: 0.2, lowpass: 900 });
  }

  pass() {
    this.tone({ frequency: 300, endFrequency: 180, type: 'triangle', duration: 0.08, volume: 0.25 });
  }

  tackle() {
    this.noise({ duration: 0.12, volume: 0.3, lowpass: 700 });
    this.tone({ frequency: 90, endFrequency: 60, type: 'sine', duration: 0.1, volume: 0.3 });
  }

  save() {
    this.noise({ duration: 0.18, volume: 0.35, lowpass: 1600 });
    this.tone({ frequency: 220, endFrequency: 330, type: 'triangle', duration: 0.14, volume: 0.25 });
  }

  whistle(times = 1) {
    for (let i = 0; i < times; i += 1) {
      this.tone({ frequency: 2350, type: 'square', duration: 0.16, volume: 0.12, when: i * 0.22 });
      this.tone({ frequency: 2350, type: 'square', duration: 0.12, volume: 0.08, when: i * 0.22 + 0.02 });
    }
  }

  goalCheer() {
    // A rising crowd swell, then a little horn fanfare.
    this.noise({ duration: 1.6, volume: 0.5, lowpass: 2400 });
    this.noise({ duration: 1.2, volume: 0.3, lowpass: 3600, when: 0.15 });
    this.tone({ frequency: 523, type: 'triangle', duration: 0.22, volume: 0.22, when: 0.05 });
    this.tone({ frequency: 659, type: 'triangle', duration: 0.22, volume: 0.22, when: 0.25 });
    this.tone({ frequency: 784, type: 'triangle', duration: 0.4, volume: 0.25, when: 0.45 });
  }

  click() {
    this.tone({ frequency: 660, type: 'sine', duration: 0.06, volume: 0.2 });
  }
}
