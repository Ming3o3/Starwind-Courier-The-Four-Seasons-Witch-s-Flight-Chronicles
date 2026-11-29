/**
 * Joe Hisaishi-Inspired Pastoral Waltz & Weather Soundscape Synthesizer (Pure Web Audio API)
 * Zero external audio files required — generates felt piano/celesta arpeggios,
 * woodwind melodies, dynamic slipstream wind, rain patter, thunder, chimes, and cat meows.
 */
export class GhibliAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;

    this.windGain = null;
    this.windFilter = null;
    this.rainGain = null;

    this.musicTimer = 0;
    this.stepIndex = 0;
    this.currentMood = 'pastoral'; // 'pastoral' | 'night' | 'storm'
  }

  init() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    this._setupContinuousAmbience();
    this.started = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0.0 : 0.55, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  setBackgroundPaused(paused) {
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!paused && this.ctx.state === 'suspended' && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
  }

  _createPinkNoiseBuffer() {
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  _setupContinuousAmbience() {
    const noiseBuf = this._createPinkNoiseBuffer();

    // 1. Flight Wind Slipstream
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.08;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    windSrc.start();

    // 2. Rain / Sandstorm Patter Layer
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;

    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'highpass';
    this.rainFilter.frequency.value = 1400;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;

    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.master);
    rainSrc.start();
  }

  update(dt, speed, rollAbs, weather, timeOfDay) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Modulate wind rush by airspeed & banking angle
    const speedNorm = Math.min(1.8, speed / 32.0);
    const tornadoBoost = weather === 'tornado' ? 0.18 : 0.0;
    const sandBoost = weather === 'sandstorm' ? 0.12 : 0.0;
    this.windFilter.frequency.setTargetAtTime(280 + speedNorm * 260 + rollAbs * 220, now, 0.1);
    this.windGain.gain.setTargetAtTime(0.06 + speedNorm * 0.08 + tornadoBoost + sandBoost, now, 0.12);

    // Rain / Sand high-frequency texture
    let targetRain = 0.0;
    if (weather === 'rain') {
      targetRain = 0.14;
      this.rainFilter.frequency.setTargetAtTime(1600, now, 0.2);
    } else if (weather === 'thunderstorm') {
      targetRain = 0.22;
      this.rainFilter.frequency.setTargetAtTime(1350, now, 0.2);
    } else if (weather === 'sandstorm') {
      targetRain = 0.15;
      this.rainFilter.frequency.setTargetAtTime(750, now, 0.2);
    }
    this.rainGain.gain.setTargetAtTime(targetRain, now, 0.25);

    // Mood selection for Joe Hisaishi waltz sequencer (3/4 waltz pulse!)
    if (weather === 'thunderstorm' || weather === 'tornado') {
      this.currentMood = 'storm';
    } else if (timeOfDay === 'night') {
      this.currentMood = 'night';
    } else {
      this.currentMood = 'pastoral';
    }

    const beatInterval = this.currentMood === 'storm' ? 0.24 : (this.currentMood === 'night' ? 0.42 : 0.31);
    this.musicTimer += dt;
    if (this.musicTimer >= beatInterval) {
      this.musicTimer -= beatInterval;
      this._playWaltzStep();
    }
  }

  _playPianoNote(freq, duration = 0.65, volume = 0.09, wave = 'triangle') {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.0, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 4.5, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.4, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    const overGain = this.ctx.createGain();
    overGain.gain.value = 0.22;

    osc.connect(filter);
    overtone.connect(overGain);
    overGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration + 0.04);
    overtone.stop(now + duration + 0.04);
  }

  _playWaltzStep() {
    // 3/4 Waltz chords & singing upper melody inspired by Kiki's "A Town with an Ocean View"
    const pastoralProg = [
      { bass: 174.61, chord: [261.63, 349.23, 440.00], mel: [523.25, 587.33, 659.25] }, // Fmaj7
      { bass: 196.00, chord: [293.66, 392.00, 493.88], mel: [659.25, 587.33, 783.99] }, // G6
      { bass: 164.81, chord: [246.94, 329.63, 392.00], mel: [659.25, 523.25, 493.88] }, // Em7
      { bass: 220.00, chord: [261.63, 329.63, 440.00], mel: [523.25, 440.00, 392.00] }  // Am7
    ];
    const nightProg = [
      { bass: 130.81, chord: [261.63, 329.63, 392.00], mel: [783.99, 659.25, 523.25] },
      { bass: 146.83, chord: [293.66, 369.99, 440.00], mel: [659.25, 587.33, 880.00] },
      { bass: 164.81, chord: [246.94, 329.63, 493.88], mel: [783.99, 587.33, 493.88] },
      { bass: 174.61, chord: [261.63, 349.23, 440.00], mel: [523.25, 659.25, 587.33] }
    ];
    const stormProg = [
      { bass: 110.00, chord: [220.00, 261.63, 329.63], mel: [440.00, 523.25, 493.88] }, // Am
      { bass: 146.83, chord: [220.00, 293.66, 349.23], mel: [587.33, 523.25, 440.00] }, // Dm
      { bass: 130.81, chord: [196.00, 261.63, 311.13], mel: [493.88, 440.00, 392.00] }, // Cm/G
      { bass: 164.81, chord: [246.94, 329.63, 415.30], mel: [659.25, 587.33, 493.88] }  // E7
    ];

    const prog = this.currentMood === 'storm' ? stormProg : (this.currentMood === 'night' ? nightProg : pastoralProg);
    const bar = Math.floor(this.stepIndex / 6) % prog.length;
    const beatInWaltz = this.stepIndex % 3;
    const harmony = prog[bar];

    if (beatInWaltz === 0) {
      // Oom - warm bass note
      this._playPianoNote(harmony.bass, 0.72, 0.085, 'triangle');
      if (Math.random() < 0.85) {
        const mNote = harmony.mel[Math.floor(this.stepIndex / 3) % harmony.mel.length];
        this._playPianoNote(mNote, 0.85, 0.068, 'sine');
      }
    } else {
      // Pah - Pah waltz accompaniment chords
      const cNote = harmony.chord[(beatInWaltz - 1 + bar) % harmony.chord.length];
      this._playPianoNote(cNote, 0.36, 0.045, 'triangle');
      if (beatInWaltz === 2 && Math.random() < 0.55) {
        const grace = harmony.mel[(bar + 1) % harmony.mel.length];
        this._playPianoNote(grace, 0.45, 0.052, 'sine');
      }
    }

    this.stepIndex++;
  }

  playCollectStar() {
    if (!this.started || this.muted) return;
    this._playPianoNote(880, 0.25, 0.11, 'sine');
    setTimeout(() => this._playPianoNote(1174.66, 0.35, 0.10, 'sine'), 55);
  }

  playNearMiss() {
    if (!this.started || this.muted) return;
    this._playPianoNote(659.25, 0.18, 0.08, 'triangle');
    setTimeout(() => this._playPianoNote(987.77, 0.28, 0.09, 'sine'), 45);
  }

  playBoostChime() {
    if (!this.started || this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this._playPianoNote(n, 0.42, 0.095, 'sine'), idx * 45);
    });
  }

  playThunderBoom() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const buf = this._createPinkNoiseBuffer();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.9);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + 2.2);
  }

  playCatMeow() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(790, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.28);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.32);
  }
}
