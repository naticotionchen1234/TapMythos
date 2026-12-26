/**
 * Web Audio API 东方风格零素材实时合成音效引擎
 * - 普通挥刀：高频白噪声短包络滤波，模拟竹刃破风声
 * - 暴击/致命：叠加低频正弦下潜太鼓重击（狂热态整体音高 ×1.15）
 * - 金币拾取：五声音阶（C/D/E/G/A）高频清脆三角波
 * - 升级/抽神器：古筝琶音式五声上行和弦 + 铜锣泛音
 */

const PENTATONIC_COIN = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0]; // C6 D6 E6 G6 A6
const PENTATONIC_GUZHENG = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export class SynthAudio {
  constructor() {
    this.muted = false;
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.lastTapMs = 0;
    this.lastCoinMs = 0;
    this.coinNoteIdx = 0;
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
      return this.ctx;
    } catch {
      return null;
    }
  }

  buildNoiseBuffer() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 0.25);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.015);
    }
  }

  isMuted() {
    return this.muted;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // iOS Safari 首次点击播放 1 采样静音缓冲激活音频管线
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  canPlay() {
    return !this.muted && this.ctx && this.masterGain && this.ctx.state === 'running';
  }

  playTap(isCrit = false, isFever = false) {
    if (!this.canPlay()) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTapMs < 38) return;
    this.lastTapMs = nowMs;

    const ctx = this.ctx;
    const t = ctx.currentTime;
    const pitch = isFever ? 1.15 : 1.0;

    // 1. 竹刃破风（带通白噪声短包络）
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((isCrit ? 2200 : 2800) * pitch, t);
      filter.frequency.exponentialRampToValueAtTime(900 * pitch, t + 0.075);
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(isCrit ? 0.34 : 0.22, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.095);
    }

    // 2. 暴击叠加太鼓重击（低频正弦下潜）
    if (isCrit) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145 * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(48 * pitch, t + 0.16);
      gain.gain.setValueAtTime(0.55, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  playDeadlyCrit(isFever = false) {
    if (!this.canPlay()) return;
    this.playTap(true, isFever);
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const pitch = isFever ? 1.15 : 1.0;

    // 清脆居合刀鸣
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1800 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(920 * pitch, t + 0.18);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  playClick() {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(410, t + 0.045);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  playCoin() {
    if (!this.canPlay()) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCoinMs < 55) return;
    this.lastCoinMs = nowMs;

    const ctx = this.ctx;
    const t = ctx.currentTime;
    const freq = PENTATONIC_COIN[this.coinNoteIdx % PENTATONIC_COIN.length];
    this.coinNoteIdx += 1;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.setValueAtTime(freq * 1.125, t + 0.032);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  playUpgrade() {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = PENTATONIC_GUZHENG.slice(2, 7);
    notes.forEach((freq, i) => {
      const st = t + i * 0.038;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.18, st + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.26);
    });
  }

  playArtifactDraw() {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // 古筝七音大琶音上行
    PENTATONIC_GUZHENG.slice(0, 7).forEach((freq, i) => {
      const st = t + i * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 1.5, st);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.22, st + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.48);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.5);
    });
    // 寺庙铜锣余韵
    const gong = ctx.createOscillator();
    const gGain = ctx.createGain();
    gong.type = 'sine';
    gong.frequency.setValueAtTime(110, t);
    gong.frequency.exponentialRampToValueAtTime(98, t + 0.8);
    gGain.gain.setValueAtTime(0.32, t);
    gGain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    gong.connect(gGain);
    gGain.connect(this.masterGain);
    gong.start(t);
    gong.stop(t + 0.9);
  }

  playSkillCast(skillId) {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (skillId === 'heavenly_strike') {
      this.playDeadlyCrit(true);
      return;
    }
    const baseFreq = skillId === 'war_cry' ? 196 : (skillId === 'shadow_clone' ? 220 : 329.63);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, t);
    filter.frequency.exponentialRampToValueAtTime(520, t + 0.25);
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, t + 0.22);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  playSpiritFlame() {
    if (!this.canPlay()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(1280, t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.28);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }
}
