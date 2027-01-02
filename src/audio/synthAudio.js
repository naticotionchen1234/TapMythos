/**
 * Web Audio API 东方风格零素材实时合成音效引擎
 * - 普通挥刀：高频白噪声短包络滤波，模拟竹刃破风声
 * - 暴击/致命：叠加低频正弦下潜太鼓重击（狂热态整体音高 ×1.15）
 * - 金币拾取：五声音阶（C/D/E/G/A）高频清脆三角波
 * - 升级/抽神器：古筝琶音式五声上行和弦 + 铜锣泛音
 */

const PENTATONIC_COIN = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0]; // C6 D6 E6 G6 A6
const PENTATONIC_GUZHENG = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

const ATTACK_SFX_URLS = {
  normal: './assets/audio/attack_normal.mp3',
  crit: './assets/audio/attack_crit.mp3',
  deadly: './assets/audio/attack_deadly.mp3',
};

const ATTACK_SFX_KEYS = Object.keys(ATTACK_SFX_URLS);

export class SynthAudio {
  constructor() {
    this.muted = false;
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.lastTapMs = 0;
    this.lastCoinMs = 0;
    this.coinNoteIdx = 0;

    // 真实 CC0 攻击音效采样缓存（方案 5：P5 雷刃）
    this.rawSampleCache = new Map();
    this.sampleBuffers = new Map();
    this._preloadPromise = null;
    this._decodeStarted = new Set();
  }

  preloadSamples() {
    if (typeof fetch !== 'function') return Promise.resolve();
    if (this._preloadPromise) return this._preloadPromise;
    this._preloadPromise = Promise.all(
      ATTACK_SFX_KEYS.map(async (key) => {
        if (this.rawSampleCache.has(key) || this.sampleBuffers.has(key)) return;
        try {
          const resp = await fetch(ATTACK_SFX_URLS[key]);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const arrBuf = await resp.arrayBuffer();
          this.rawSampleCache.set(key, arrBuf);
        } catch (err) {
          console.warn(`未能预加载攻击音效 ${key}，将回退合成音：`, err);
        }
      })
    ).then(() => {
      if (this.ctx) this.decodePreloadedSamples();
    });
    return this._preloadPromise;
  }

  decodePreloadedSamples() {
    const ctx = this.ctx;
    if (!ctx || typeof ctx.decodeAudioData !== 'function') return;
    for (const key of ATTACK_SFX_KEYS) {
      if (this.sampleBuffers.has(key) || this._decodeStarted.has(key)) continue;
      const raw = this.rawSampleCache.get(key);
      if (!raw) continue;
      this._decodeStarted.add(key);
      ctx
        .decodeAudioData(raw.slice(0))
        .then((decoded) => {
          this.sampleBuffers.set(key, decoded);
        })
        .catch((err) => {
          this._decodeStarted.delete(key);
          console.warn(`解码攻击音效 ${key} 失败，将回退合成音：`, err);
        });
    }
  }

  getAttackAudioState() {
    const readyKeys = ATTACK_SFX_KEYS.filter((k) => this.sampleBuffers.has(k));
    return {
      loadedCount: readyKeys.length,
      totalCount: ATTACK_SFX_KEYS.length,
      readyKeys,
    };
  }

  playSample(key, { rate = 1.0, gain = 1.0 } = {}) {
    const buf = this.sampleBuffers.get(key);
    if (!buf || !this.ctx || !this.masterGain) return false;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    if (this.ctx) {
      this.decodePreloadedSamples();
      return this.ctx;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.62;
      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -8;
        this.compressor.knee.value = 12;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.003;
        this.compressor.release.value = 0.08;
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      } else {
        this.masterGain.connect(this.ctx.destination);
      }
      this.buildNoiseBuffer();
      this.preloadSamples();
      this.decodePreloadedSamples();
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
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.015);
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
    this.decodePreloadedSamples();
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

  playTap(isCrit = false, isFever = false, options = {}) {
    if (!this.canPlay()) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTapMs < 38) return;
    this.lastTapMs = nowMs;

    // 优先播放 P5 雷刃真实采样（带微音高随机变化，避免 6/s 连斩单调）
    if (isCrit || options?.isFinisher) {
      const rate = (0.97 + Math.random() * 0.06) * (isFever ? 1.08 : 1.0);
      if (this.playSample('crit', { rate, gain: isCrit ? 0.96 : 0.88 })) return;
    } else {
      const rate = (0.93 + Math.random() * 0.14) * (isFever ? 1.12 : 1.0);
      if (this.playSample('normal', { rate, gain: 0.88 })) return;
    }

    const ctx = this.ctx;
    const t = ctx.currentTime;
    const pitch = isFever ? 1.15 : 1.0;

    // 回退：竹刃破风（带通白噪声短包络）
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

    // 回退：暴击叠加太鼓重击（低频正弦下潜）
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
    const rate = (0.98 + Math.random() * 0.05) * (isFever ? 1.08 : 1.0);
    if (this.playSample('deadly', { rate, gain: 1.0 })) return;

    this.playTap(true, isFever);
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const pitch = isFever ? 1.15 : 1.0;

    // 回退：清脆居合刀鸣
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
