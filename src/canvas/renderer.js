import { getBattleSprite, getMonsterVariantSprite } from './spriteFactory.js';
import { getStageTheme, MONSTER_VARIANTS } from '../data/stages.js';
import { PixiBattleBackend } from './pixiBackend.js';

const COMPANION_SLOTS = [
  { id: 1, xRatio: 0.24, yRatio: 0.87, size: 46 },
  { id: 2, xRatio: 0.76, yRatio: 0.87, size: 46 },
  { id: 3, xRatio: 0.14, yRatio: 0.84, size: 43 },
  { id: 4, xRatio: 0.86, yRatio: 0.84, size: 43 },
  { id: 5, xRatio: 0.08, yRatio: 0.78, size: 40 },
  { id: 6, xRatio: 0.92, yRatio: 0.78, size: 40 },
  { id: 7, xRatio: 0.20, yRatio: 0.75, size: 39 },
  { id: 8, xRatio: 0.80, yRatio: 0.75, size: 39 },
  { id: 9, xRatio: 0.12, yRatio: 0.70, size: 38 },
  { id: 10, xRatio: 0.88, yRatio: 0.70, size: 44 },
];

// 主角 5 姿态校准表：按实际躯干像素高度（dark_h）归一化，保证动作切换时人物头身比例完全一致
const SWORDMASTER_POSES = {
  swordmaster_idle: { heightRatio: 0.24, footPad: 0.025, anchorBiasX: 0 },
  swordmaster_slash: { heightRatio: 0.265, footPad: 0.030, anchorBiasX: -2 },
  swordmaster_uppercut: { heightRatio: 0.26, footPad: 0.022, anchorBiasX: 2 },
  swordmaster_thrust: { heightRatio: 0.215, footPad: 0.036, anchorBiasX: -4 },
  swordmaster_spin: { heightRatio: 0.24, footPad: 0.033, anchorBiasX: 0 },
};

// 5 段连招编舞（无缝衔接不断招，含左右换位、突刺、抛物线跃劈与双段十字终结）
const COMBO_MOVES = [
  {
    pattern: 'cleave_down',
    key: 'swordmaster_slash',
    duration: 0.25,
    facing: 1,
    startX: -14,
    peakX: -26,
    endX: -8,
    startY: 0,
    peakY: -28,
    endY: 0,
    tilt: 0.10,
    ghostTints: ['red', 'gold'],
    ghostStep: 0.065,
    isFinisher: false,
  },
  {
    pattern: 'uppercut_up',
    key: 'swordmaster_uppercut',
    duration: 0.26,
    facing: -1,
    startX: 10,
    peakX: 38,
    endX: 14,
    startY: 5,
    peakY: -26,
    endY: 0,
    tilt: -0.12,
    ghostTints: ['gold', 'red'],
    ghostStep: 0.065,
    isFinisher: false,
  },
  {
    pattern: 'pierce_thrust',
    key: 'swordmaster_thrust',
    duration: 0.24,
    facing: 1,
    startX: -36,
    peakX: 14,
    endX: -6,
    startY: 4,
    peakY: -34,
    endY: 0,
    tilt: 0.05,
    ghostTints: ['red', 'gold'],
    ghostStep: 0.06,
    isFinisher: false,
  },
  {
    pattern: 'aerial_ring',
    key: 'swordmaster_spin',
    duration: 0.32,
    facing: 1,
    isAerial: true,
    startX: -20,
    peakX: 26,
    endX: 8,
    jumpHeight: 62,
    ghostTints: ['gold', 'red', 'dark'],
    ghostStep: 0.07,
    isFinisher: false,
  },
  {
    pattern: 'cross_x',
    key: 'swordmaster_slash',
    keyPhase2: 'swordmaster_uppercut',
    duration: 0.34,
    facing: 1,
    facingPhase2: -1,
    isFinisher: true,
    startX: -48,
    peakX: 46,
    endX: 10,
    startY: -26,
    peakY: -44,
    endY: 0,
    tilt: 0.14,
    ghostTints: ['red', 'dark', 'gold', 'red'],
    ghostStep: 0.055,
  },
];

const THEME_LIGHTING = {
  1: { vig: 'rgba(13, 10, 12, 0.22)', bossVig: 'rgba(42, 6, 12, 0.36)', rayColor: 'rgba(255, 198, 92, 0.11)', brazierColor: 'rgba(255, 152, 32, 0.34)', cloud: '#4A2B22', mist: '#C4683A', tint: null, monsterFilter: 'none' },
  2: { vig: 'rgba(8, 16, 28, 0.24)', bossVig: 'rgba(18, 10, 36, 0.38)', rayColor: 'rgba(0, 229, 255, 0.10)', brazierColor: 'rgba(255, 196, 0, 0.26)', cloud: '#1D3C58', mist: '#48A8D8', tint: 'rgba(0, 110, 180, 0.06)', monsterFilter: 'none' },
  3: { vig: 'rgba(28, 6, 6, 0.26)', bossVig: 'rgba(58, 6, 10, 0.42)', rayColor: 'rgba(255, 108, 36, 0.12)', brazierColor: 'rgba(255, 110, 20, 0.40)', cloud: '#5C1E14', mist: '#D94B24', tint: 'rgba(200, 28, 12, 0.08)', monsterFilter: 'none' },
  4: { vig: 'rgba(10, 18, 30, 0.20)', bossVig: 'rgba(16, 26, 48, 0.34)', rayColor: 'rgba(0, 229, 255, 0.12)', brazierColor: 'rgba(110, 240, 255, 0.28)', cloud: '#3B5C78', mist: '#A8DCFF', tint: 'rgba(60, 150, 210, 0.06)', monsterFilter: 'none' },
  5: { vig: 'rgba(18, 6, 28, 0.28)', bossVig: 'rgba(42, 6, 48, 0.44)', rayColor: 'rgba(155, 77, 255, 0.12)', brazierColor: 'rgba(255, 208, 0, 0.32)', cloud: '#331A52', mist: '#9B4DFF', tint: 'rgba(92, 24, 148, 0.08)', monsterFilter: 'none' },
};

const RARITY_ORB_COLORS = {
  common: { core: '#FFFFFF', ring: '#B0B8C8', glow: 'rgba(255, 255, 255, 0.6)' },
  rare: { core: '#B6F5FF', ring: '#00E5FF', glow: 'rgba(0, 229, 255, 0.78)' },
  epic: { core: '#EED6FF', ring: '#9B4DFF', glow: 'rgba(155, 77, 255, 0.85)' },
  legendary: { core: '#FFF6B2', ring: '#FFD000', glow: 'rgba(255, 208, 0, 0.92)' },
};

const ENEMY_PROFILES = {
  titan_wood_asura: {
    key: 'titan_wood_asura',
    spriteKey: 'titan_wood_asura',
    heightRatio: 0.70,
    majorHeightRatio: 0.72,
    anchorYRatio: 0.83,
    isColossal: true,
    bossFx: 'wood',
    haloColor: 'rgba(0, 230, 118, 0.30)',
    weakpointColor: '#00E676',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  titan_storm_asura: {
    key: 'titan_storm_asura',
    spriteKey: 'titan_storm_asura',
    heightRatio: 0.70,
    majorHeightRatio: 0.72,
    anchorYRatio: 0.83,
    isColossal: true,
    bossFx: 'storm',
    haloColor: 'rgba(0, 229, 255, 0.34)',
    weakpointColor: '#00E5FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  titan_flame_asura: {
    key: 'titan_flame_asura',
    spriteKey: 'titan_flame_asura',
    heightRatio: 0.70,
    majorHeightRatio: 0.72,
    anchorYRatio: 0.83,
    isColossal: true,
    bossFx: 'flame',
    haloColor: 'rgba(255, 92, 24, 0.38)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  titan_frost_asura: {
    key: 'titan_frost_asura',
    spriteKey: 'titan_frost_asura',
    heightRatio: 0.70,
    majorHeightRatio: 0.72,
    anchorYRatio: 0.83,
    isColossal: true,
    bossFx: 'frost',
    haloColor: 'rgba(0, 229, 255, 0.36)',
    weakpointColor: '#84F4FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  titan_chaos_god: {
    key: 'titan_chaos_god',
    spriteKey: 'titan_chaos_god',
    heightRatio: 0.70,
    majorHeightRatio: 0.72,
    anchorYRatio: 0.83,
    isColossal: true,
    bossFx: 'chaos',
    haloColor: 'rgba(155, 77, 255, 0.40)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  asura_titan: {
    key: 'asura_titan',
    spriteKey: 'asura_titan',
    heightRatio: 0.62,
    anchorYRatio: 0.79,
    isColossal: false,
    haloColor: 'rgba(230, 0, 35, 0.28)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  tengu: {
    key: 'tengu',
    spriteKey: 'tengu',
    heightRatio: 0.56,
    anchorYRatio: 0.76,
    isColossal: false,
    hoverAmp: 8,
    haloColor: 'rgba(230, 0, 35, 0.24)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  minion: {
    key: 'minion',
    spriteKey: 'minion',
    heightRatio: 0.54,
    anchorYRatio: 0.78,
    isColossal: false,
    haloColor: 'rgba(230, 0, 35, 0.24)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c1_pine_goblin: {
    key: 'mob_c1_pine_goblin',
    spriteKey: 'mob_c1_pine_goblin',
    heightRatio: 0.56,
    anchorYRatio: 0.79,
    isColossal: false,
    haloColor: 'rgba(0, 230, 118, 0.22)',
    weakpointColor: '#00E676',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c1_bamboo_spirit: {
    key: 'mob_c1_bamboo_spirit',
    spriteKey: 'mob_c1_bamboo_spirit',
    heightRatio: 0.60,
    anchorYRatio: 0.79,
    isColossal: false,
    haloColor: 'rgba(0, 230, 118, 0.24)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c2_umibozu: {
    key: 'mob_c2_umibozu',
    spriteKey: 'mob_c2_umibozu',
    heightRatio: 0.60,
    anchorYRatio: 0.78,
    isColossal: false,
    hoverAmp: 6,
    haloColor: 'rgba(0, 229, 255, 0.26)',
    weakpointColor: '#00E5FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c2_wave_crab: {
    key: 'mob_c2_wave_crab',
    spriteKey: 'mob_c2_wave_crab',
    heightRatio: 0.54,
    anchorYRatio: 0.80,
    isColossal: false,
    haloColor: 'rgba(0, 229, 255, 0.24)',
    weakpointColor: '#00E5FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c3_lava_imp: {
    key: 'mob_c3_lava_imp',
    spriteKey: 'mob_c3_lava_imp',
    heightRatio: 0.58,
    anchorYRatio: 0.79,
    isColossal: false,
    haloColor: 'rgba(255, 92, 24, 0.28)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c3_cinder_oni: {
    key: 'mob_c3_cinder_oni',
    spriteKey: 'mob_c3_cinder_oni',
    heightRatio: 0.62,
    anchorYRatio: 0.80,
    isColossal: false,
    haloColor: 'rgba(230, 0, 35, 0.28)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c4_snow_demon: {
    key: 'mob_c4_snow_demon',
    spriteKey: 'mob_c4_snow_demon',
    heightRatio: 0.60,
    anchorYRatio: 0.79,
    isColossal: false,
    haloColor: 'rgba(0, 229, 255, 0.26)',
    weakpointColor: '#84F4FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c4_ice_fox: {
    key: 'mob_c4_ice_fox',
    spriteKey: 'mob_c4_ice_fox',
    heightRatio: 0.56,
    anchorYRatio: 0.79,
    isColossal: false,
    haloColor: 'rgba(0, 229, 255, 0.30)',
    weakpointColor: '#84F4FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c5_void_tengu: {
    key: 'mob_c5_void_tengu',
    spriteKey: 'mob_c5_void_tengu',
    heightRatio: 0.60,
    anchorYRatio: 0.76,
    isColossal: false,
    hoverAmp: 8,
    haloColor: 'rgba(155, 77, 255, 0.30)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_c5_thunder_guard: {
    key: 'mob_c5_thunder_guard',
    spriteKey: 'mob_c5_thunder_guard',
    heightRatio: 0.62,
    anchorYRatio: 0.80,
    isColossal: false,
    haloColor: 'rgba(155, 77, 255, 0.32)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_new_hyakume: {
    key: 'mob_new_hyakume',
    spriteKey: 'mob_new_hyakume',
    heightRatio: 0.56,
    anchorYRatio: 0.74,
    isColossal: false,
    hoverAmp: 10,
    haloColor: 'rgba(155, 77, 255, 0.34)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_new_orochi: {
    key: 'mob_new_orochi',
    spriteKey: 'mob_new_orochi',
    heightRatio: 0.62,
    anchorYRatio: 0.80,
    isColossal: false,
    haloColor: 'rgba(230, 0, 35, 0.30)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_new_kasa: {
    key: 'mob_new_kasa',
    spriteKey: 'mob_new_kasa',
    heightRatio: 0.58,
    anchorYRatio: 0.79,
    isColossal: false,
    hoverAmp: 5,
    haloColor: 'rgba(230, 0, 35, 0.28)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_new_gashadokuro: {
    key: 'mob_new_gashadokuro',
    spriteKey: 'mob_new_gashadokuro',
    heightRatio: 0.62,
    anchorYRatio: 0.75,
    isColossal: false,
    hoverAmp: 9,
    haloColor: 'rgba(0, 229, 255, 0.32)',
    weakpointColor: '#00E5FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  mob_new_karakuri: {
    key: 'mob_new_karakuri',
    spriteKey: 'mob_new_karakuri',
    heightRatio: 0.54,
    anchorYRatio: 0.81,
    isColossal: false,
    haloColor: 'rgba(255, 208, 0, 0.32)',
    weakpointColor: '#00E5FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: null,
  },
  chesterson: {
    key: 'chesterson',
    spriteKey: 'chesterson',
    heightRatio: 0.50,
    anchorYRatio: 0.78,
    isColossal: false,
    haloColor: 'rgba(255, 208, 0, 0.50)',
    weakpointColor: '#FFD000',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: 'gold',
  },
  portar: {
    key: 'portar',
    spriteKey: 'portar',
    heightRatio: 0.60,
    anchorYRatio: 0.78,
    isColossal: false,
    haloColor: 'rgba(155, 77, 255, 0.50)',
    weakpointColor: '#D7B2FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: 'portal',
  },
  manni_mana: {
    key: 'manni_mana',
    spriteKey: 'manni_mana',
    heightRatio: 0.52,
    anchorYRatio: 0.74,
    isColossal: false,
    hoverAmp: 9,
    haloColor: 'rgba(0, 229, 255, 0.52)',
    weakpointColor: '#00E5FF',
    eyes: [],
    weakpoint: null,
    lightning: null,
    flames: [],
    aura: 'mana',
  },
};

export function getEnemyProfile(spriteKey) {
  return ENEMY_PROFILES[spriteKey] ?? ENEMY_PROFILES.asura_titan;
}

/**
 * v3.0 波普神域豪华版分层渲染器：
 * - 5 套波普纯场景 + 5 尊章节专属四臂巨神 + 10 只章节新小怪 + 3 种特殊怪
 * - 10 位独立伙伴半圆站位 + Boss/FEVER 斜向速度线与红金张力晕影
 * - 暗影分身残影环绕 + 灵兽毛毛（白狐）蓄能环与灵焰跃击
 * - 发光装备球（黑底金边斜切角标）+ 无框祥瑞精灵飞行点击
 */
export class BattleRenderer {
  constructor(canvas, overlayCanvas, store, themes, vfx) {
    this.canvas = canvas;
    // 严禁在 WebGL2 初始化前调用 canvas.getContext('2d')，否则画布将被永久锁定为 2D 上下文
    this.ctx = null;
    this.pixi = null;
    this.renderBackend = 'pending';
    this._lastEnemyTransform = null;

    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas ? overlayCanvas.getContext('2d') : null;
    this.store = store;
    this.themes = themes;
    this.vfx = vfx;

    this.cssWidth = 0;
    this.cssHeight = 0;
    this.overlayCssWidth = 0;
    this.overlayCssHeight = 0;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.time = 0;

    // 动作与打击状态机
    this.flashTime = 0;
    this.rimFlashTime = 0;
    this.hitBounceTime = 0;
    this.weakpointFlare = 0;
    this.recoilAngle = 0;
    this.jitterTime = 0;
    this.slamTime = 0;
    this.slamLanded = true;
    this.popInTime = 0;
    this.lungeTime = 0;
    this.slashDir = 1;
    this.attackIndex = 0;
    this.attackKeys = ['swordmaster_slash', 'swordmaster_uppercut', 'swordmaster_thrust', 'swordmaster_spin'];
    this.comboStep = -1;
    this.comboResetTimer = 0;
    this.aerialCycle = 1;
    this.actionTimer = 0;
    this.actionDuration = 0;
    this.currentMove = null;
    this.smOffsetX = 0;
    this.smOffsetY = 0;
    this.smLastKey = 'swordmaster_idle';
    this.smLastFacing = 1;
    this.smAfterimages = [];
    this.smGhostAcc = 0;
    this.smGhostIdx = 0;
    this.hitstopTimer = 0;
    this.smIdleSparkAcc = 0;
    this.cloneStrikeFlash = 0;

    this.heroAttackTimers = new Map();
    this.heroSkillTimers = new Map();
    this.petBlastTime = 0;
    this.midasSparkAcc = 0;

    this.emberAcc = 0;
    this.lightningAcc = 0;
    this.lightningSeed = 0;

    this.floatingRocks = [
      { key: 'floating_rock_1', ox: -152, oy: -48, scale: 0.17, amp: 7, speed: 1.7, phase: 0.4 },
      { key: 'floating_rock_2', ox: 150, oy: -36, scale: 0.16, amp: 8, speed: 2.0, phase: 1.9 },
      { key: 'floating_rock_3', ox: -148, oy: 42, scale: 0.19, amp: 6, speed: 1.4, phase: 3.2 },
      { key: 'floating_rock_1', ox: 146, oy: 54, scale: 0.16, amp: 7, speed: 2.2, phase: 4.5 },
    ];

    this.resize(true);
    this.observer = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) {
      this.observer.observe(canvas.parentElement);
    }
    const appFrame = document.getElementById('app-frame');
    if (appFrame) {
      this.observer.observe(appFrame);
    }
  }

  async init() {
    try {
      const backend = new PixiBattleBackend();
      await backend.init(this.canvas, this.cssWidth || 375, this.cssHeight || 330, this.dpr);
      this.pixi = backend;
      this.renderBackend = backend.backendName;
    } catch (err) {
      console.warn('PixiJS WebGL 初始化失败，自动回退 Canvas2D：', err);
      this.pixi = null;
      this.ctx = this.canvas.getContext('2d');
      this.renderBackend = 'canvas2d';
      if (this.canvas?.dataset) this.canvas.dataset.engine = 'canvas2d';
    }
    this.resize(true);
    return this.renderBackend;
  }

  resize(force = false) {
    const parent = this.canvas.parentElement;
    const width = Math.max(100, parent ? parent.clientWidth : 375);
    const height = Math.max(100, parent ? parent.clientHeight : 330);

    const frame = this.overlayCanvas?.parentElement || document.getElementById('app-frame');
    let stageScale = 1;
    if (frame && frame.clientWidth > 0) {
      const fRect = frame.getBoundingClientRect();
      if (fRect.width > 0) stageScale = fRect.width / frame.clientWidth;
    }
    const dpr = Math.min(2.5, Math.max(1, (window.devicePixelRatio || 1) * stageScale));

    let fw = 0;
    let fh = 0;
    if (this.overlayCanvas) {
      fw = Math.max(100, frame ? frame.clientWidth : width);
      fh = Math.max(100, frame ? frame.clientHeight : 740);
    }

    if (
      !force &&
      width === this.cssWidth &&
      height === this.cssHeight &&
      Math.abs(dpr - this.dpr) < 0.01 &&
      fw === this.overlayCssWidth &&
      fh === this.overlayCssHeight
    ) {
      return;
    }

    this.dpr = dpr;
    this.cssWidth = width;
    this.cssHeight = height;

    if (this.pixi?.ready) {
      this.pixi.resize(width, height, this.dpr);
    } else if (this.ctx) {
      this.canvas.width = Math.round(width * this.dpr);
      this.canvas.height = Math.round(height * this.dpr);
      this.ctx.imageSmoothingEnabled = true;
      this.ctx.imageSmoothingQuality = 'high';
    }

    if (this.overlayCanvas) {
      this.overlayCssWidth = fw;
      this.overlayCssHeight = fh;
      this.overlayCanvas.width = Math.round(fw * this.dpr);
      this.overlayCanvas.height = Math.round(fh * this.dpr);
      if (this.overlayCtx) {
        this.overlayCtx.imageSmoothingEnabled = true;
        this.overlayCtx.imageSmoothingQuality = 'high';
      }
    }
  }

  getTitanCssCenter() {
    return {
      x: this.cssWidth * 0.5,
      y: this.cssHeight * 0.44,
    };
  }

  getTitanScreenPoint(appFrameRect, scaleX = 1, scaleY = 1) {
    const canvasRect = this.canvas.getBoundingClientRect();
    const { x, y } = this.getTitanCssCenter();
    const sx = scaleX > 0 ? scaleX : 1;
    const sy = scaleY > 0 ? scaleY : 1;
    return {
      x: (canvasRect.left - appFrameRect.left) / sx + x,
      y: (canvasRect.top - appFrameRect.top) / sy + y,
    };
  }

  getCliffGroundY(appFrameRect, scaleY = 1) {
    const canvasRect = this.canvas.getBoundingClientRect();
    const sy = scaleY > 0 ? scaleY : 1;
    return (canvasRect.top - appFrameRect.top) / sy + this.cssHeight * 0.84;
  }

  hitTestFairy(cssX, cssY) {
    const fairy = this.store.getState().fairy;
    if (!fairy?.active) return false;
    const dist = Math.hypot(cssX - fairy.x, cssY - fairy.y);
    return dist <= 38;
  }

  getEquipmentOrbCssPoint() {
    return {
      x: this.cssWidth * 0.25,
      y: this.cssHeight * 0.72,
    };
  }

  hitTestEquipmentOrb(cssX, cssY) {
    const drop = this.store.getState().pendingEquipmentDrop;
    if (!drop) return false;
    const pt = this.getEquipmentOrbCssPoint();
    return Math.hypot(cssX - pt.x, cssY - pt.y) <= 34;
  }

  getPetCssPoint() {
    return {
      x: this.cssWidth * 0.36,
      y: this.cssHeight * 0.84,
    };
  }

  triggerPetBlast() {
    this.petBlastTime = 0.28;
  }

  triggerHeroAttack(heroIds = [], roleById = null) {
    const titan = this.getTitanCssCenter();
    for (const id of heroIds) {
      const hid = Number(id);
      const role = roleById?.get(hid) ?? 'melee';
      this.heroAttackTimers.set(hid, { rem: 0.28, dur: 0.28, role });
      const slot = COMPANION_SLOTS.find((s) => s.id === hid);
      if (slot && this.vfx) {
        const fx = this.cssWidth * slot.xRatio;
        const fy = this.cssHeight * slot.yRatio - 18;
        this.vfx.spawnCompanionBolt(fx, fy, titan.x, titan.y, role, hid);
      }
    }
  }

  triggerHeroSkill(heroId, color = '#FFD000') {
    const hid = Number(heroId);
    this.heroSkillTimers.set(hid, { rem: 0.45, dur: 0.45, color });
    const slot = COMPANION_SLOTS.find((s) => s.id === hid);
    if (slot) {
      return {
        x: this.cssWidth * slot.xRatio,
        y: this.cssHeight * slot.yRatio - 22,
      };
    }
    return {
      x: this.cssWidth * 0.5,
      y: this.cssHeight * 0.80,
    };
  }

  pushSwordmasterAfterimage(key, x, y, facing, rot, sx, sy, tint = 'red', life = 0.19) {
    if (this.smAfterimages.length >= 10) {
      this.smAfterimages.shift();
    }
    this.smAfterimages.push({ key, x, y, facing, rot, sx, sy, tint, age: 0, life });
  }

  triggerSwordmasterLunge(opts = {}) {
    const anchorX = this.cssWidth * 0.5;
    const anchorBottomY = this.cssHeight * 0.90;

    if (opts.fromClone) {
      this.cloneStrikeFlash = 0.16;
      const cloneX = anchorX + Math.cos(this.time * 3.8) * 56;
      const cloneY = this.cssHeight * 0.79 + Math.sin(this.time * 7.6) * 8 - 28;
      return {
        dir: Math.cos(this.time * 3.8) > 0 ? -1 : 1,
        pattern: 'shadow',
        comboStep: Math.max(0, this.comboStep),
        originX: cloneX,
        originY: cloneY,
        isFinisher: false,
      };
    }

    // 在上一帧位置留下一道残影，保证连点瞬移有连贯轨迹感
    if (this.smLastKey) {
      const tint = this.comboStep % 2 === 0 ? 'gold' : 'red';
      this.pushSwordmasterAfterimage(
        this.smLastKey,
        anchorX + this.smOffsetX,
        anchorBottomY + this.smOffsetY,
        this.smLastFacing,
        0,
        1,
        1,
        tint,
        0.16
      );
    }

    if (this.comboResetTimer <= 0) {
      this.comboStep = 0;
    } else {
      this.comboStep = (this.comboStep + 1) % COMBO_MOVES.length;
    }
    this.comboResetTimer = 1.15;

    const baseMove = COMBO_MOVES[this.comboStep];
    let facing = baseMove.facing;
    if (baseMove.isAerial) {
      facing = this.aerialCycle;
      this.aerialCycle = -this.aerialCycle;
    }
    const move = { ...baseMove, facing };
    this.currentMove = move;
    this.actionDuration = move.duration;
    this.actionTimer = move.duration;
    this.lungeTime = move.duration;
    this.smGhostAcc = 0;
    this.smGhostIdx = 0;
    this.slashDir = move.facing;
    this.attackIndex = this.comboStep;

    if (opts.isCrit || opts.isDeadlyCrit || move.isFinisher) {
      this.hitstopTimer = Math.max(this.hitstopTimer, move.isFinisher ? 0.032 : 0.022);
    }

    // 突刺/跃劈起步地面扬尘
    if (this.vfx && (move.pattern === 'pierce_thrust' || move.pattern === 'aerial_ring')) {
      this.vfx.emitBossEmbers(anchorX + this.smOffsetX, anchorBottomY - 6, '#F2E7CF', 2, true);
    }

    return {
      dir: move.facing,
      pattern: opts.forcePattern ?? move.pattern,
      comboStep: this.comboStep,
      originX: anchorX + move.peakX,
      originY: anchorBottomY + (move.peakY ?? -30) - 42,
      isFinisher: Boolean(move.isFinisher),
    };
  }

  triggerMonsterHit(dir = 1, opts = null) {
    this.flashTime = 0.06;
    this.rimFlashTime = 0.095;
    this.hitBounceTime = 0.14;
    this.weakpointFlare = 0.16;
    this.jitterTime = 0.11;
    this.recoilAngle = (dir >= 0 ? 1 : -1) * 0.048;
    if (opts && opts.hitX != null && this.vfx?.triggerHitDistortion) {
      const heavy = Boolean(opts.heavy);
      this.vfx.triggerHitDistortion(
        opts.hitX,
        opts.hitY,
        heavy ? 8 : 2.8,
        heavy ? 3.2 : 0.6,
        heavy ? 0.24 : 0.14
      );
    }
  }

  triggerMonsterDeath() {
    if (this.pixi?.ready && this._lastEnemyTransform) {
      this.pixi.spawnDeathGhost(this._lastEnemyTransform);
    }
  }

  clearTransient() {
    this.pixi?.clearTransient?.();
    this._lastEnemyTransform = null;
  }

  triggerMonsterEntrance(isBossSlam = false) {
    if (isBossSlam) {
      this.slamTime = 0.28;
      this.slamLanded = false;
      this.popInTime = 0;
    } else {
      this.popInTime = 0.15;
      this.slamTime = 0;
      this.slamLanded = true;
    }
  }

  render(dt) {
    // 打击顿帧（Hitstop）：角色/怪物微慢放定格，粒子与震屏保持凌厉
    let animDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      animDt = dt * 0.18;
    }

    this.time += animDt;
    if (this.flashTime > 0) this.flashTime = Math.max(0, this.flashTime - dt);
    if (this.rimFlashTime > 0) this.rimFlashTime = Math.max(0, this.rimFlashTime - dt);
    if (this.hitBounceTime > 0) this.hitBounceTime = Math.max(0, this.hitBounceTime - animDt);
    if (this.weakpointFlare > 0) this.weakpointFlare = Math.max(0, this.weakpointFlare - dt);
    if (this.jitterTime > 0) this.jitterTime = Math.max(0, this.jitterTime - dt);
    if (this.popInTime > 0) this.popInTime = Math.max(0, this.popInTime - dt);
    if (this.cloneStrikeFlash > 0) this.cloneStrikeFlash = Math.max(0, this.cloneStrikeFlash - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - animDt);
      this.lungeTime = this.actionTimer;
      if (this.actionTimer <= 0) {
        this.currentMove = null;
      }
    } else {
      this.lungeTime = 0;
      const damp = Math.pow(0.0005, dt);
      this.smOffsetX *= damp;
      this.smOffsetY *= damp;
      if (Math.abs(this.smOffsetX) < 0.2) this.smOffsetX = 0;
      if (Math.abs(this.smOffsetY) < 0.2) this.smOffsetY = 0;
    }

    for (let i = this.smAfterimages.length - 1; i >= 0; i--) {
      this.smAfterimages[i].age += dt;
      if (this.smAfterimages[i].age >= this.smAfterimages[i].life) {
        this.smAfterimages.splice(i, 1);
      }
    }

    if (this.petBlastTime > 0) this.petBlastTime = Math.max(0, this.petBlastTime - dt);
    this.recoilAngle *= Math.pow(0.002, dt);

    for (const [id, info] of this.heroAttackTimers.entries()) {
      const next = info.rem - animDt;
      if (next <= 0) this.heroAttackTimers.delete(id);
      else info.rem = next;
    }

    for (const [id, info] of this.heroSkillTimers.entries()) {
      const next = info.rem - animDt;
      if (next <= 0) this.heroSkillTimers.delete(id);
      else info.rem = next;
    }

    if (this.slamTime > 0) {
      this.slamTime = Math.max(0, this.slamTime - dt);
      if (this.slamTime <= 0.08 && !this.slamLanded) {
        this.slamLanded = true;
        if (this.vfx) {
          const tc = this.getTitanCssCenter();
          this.vfx.spawnShockwave(tc.x, this.cssHeight * 0.72, true, true);
          this.vfx.triggerShake(5);
        }
      }
    }

    const cw = this.cssWidth;
    const ch = this.cssHeight;
    const dpr = this.dpr;
    const state = this.store.getState();
    const profile = getEnemyProfile(state.monster?.spriteKey);
    const theme = getStageTheme(state.stage, this.themes);
    const themeLight = THEME_LIGHTING[theme.index] ?? THEME_LIGHTING[1];

    if (this.vfx) {
      this.vfx.emitAmbientPetals(cw, ch, dt, theme.index);
      if (state.fever.active) {
        this.vfx.emitFeverEdgeSparks(cw, ch, dt);
      }
      // 统一推进环境/异色/巨神/点金粒子发射，确保 WebGL2 与 Canvas2D 粒子完全一致
      const m = state.monster ?? {};
      const vId = m.variant ?? 'normal';
      const vMeta = MONSTER_VARIANTS[vId] ?? MONSTER_VARIANTS.normal;
      const isEnraged = Boolean(m.enraged);
      const tc = this.getTitanCssCenter();
      if (vId !== 'normal' || isEnraged) {
        this.emberAcc += dt;
        const rate = isEnraged ? 0.065 : 0.13;
        if (this.emberAcc > rate) {
          this.emberAcc = 0;
          const ox = (Math.random() - 0.5) * cw * 0.34;
          const oy = (Math.random() - 0.5) * ch * 0.32;
          const col = isEnraged ? (Math.random() < 0.5 ? '#E60023' : '#FFD000') : vMeta.particleColor;
          this.vfx.emitBossEmbers(tc.x + ox, tc.y + oy, col, 1, vId === 'venom' || vId === 'shadow');
        }
      }
      if (profile.isColossal && this.pixi?.ready) {
        this.emberAcc += dt;
        if (profile.bossFx === 'flame' && this.emberAcc > 0.085) {
          this.emberAcc = 0;
          this.vfx.emitBossEmbers(tc.x + (Math.random() - 0.5) * cw * 0.36, tc.y + (Math.random() - 0.5) * ch * 0.34, Math.random() < 0.5 ? '#FFD000' : '#E60023', 1, false);
        } else if (profile.bossFx === 'wood' && this.emberAcc > 0.11) {
          this.emberAcc = 0;
          this.vfx.emitBossEmbers(tc.x + (Math.random() - 0.5) * cw * 0.36, tc.y + (Math.random() - 0.5) * ch * 0.34, Math.random() < 0.5 ? '#00E676' : '#FFD000', 1, false);
        } else if (profile.bossFx === 'frost' && this.emberAcc > 0.095) {
          this.emberAcc = 0;
          this.vfx.emitBossEmbers(tc.x + (Math.random() - 0.5) * cw * 0.38, tc.y + (Math.random() - 0.5) * ch * 0.36, Math.random() < 0.6 ? '#00E5FF' : '#FFFFFF', 1, false);
        } else if ((profile.bossFx === 'chaos' || profile.bossFx === 'storm') && this.emberAcc > 0.10) {
          this.emberAcc = 0;
          const cCol = profile.bossFx === 'chaos' ? (Math.random() < 0.55 ? '#9B4DFF' : '#FFD000') : (Math.random() < 0.55 ? '#00E5FF' : '#FFD000');
          this.vfx.emitBossEmbers(tc.x + (Math.random() - 0.5) * cw * 0.38, tc.y + (Math.random() - 0.5) * ch * 0.36, cCol, 1, false);
        }
      }
      if ((state.skills?.hand_of_midas?.activeRemaining ?? 0) > 0 && this.pixi?.ready) {
        this.midasSparkAcc += dt;
        if (this.midasSparkAcc > 0.08) {
          this.midasSparkAcc = 0;
          this.vfx.emitBossEmbers(tc.x + (Math.random() * 110 - 55), tc.y + (Math.random() * 90 - 45), '#FFE478', 1, false);
        }
      }
      if (state.fairy?.active && this.pixi?.ready && Math.random() < dt * 16) {
        this.vfx.emitBossEmbers(state.fairy.x - 10, state.fairy.y, Math.random() < 0.5 ? '#FFE478' : '#64CBC7', 1, false);
      }
    }

    const shake = this.vfx ? this.vfx.getShakeOffset() : { x: 0, y: 0 };
    const titanCenter = this.getTitanCssCenter();

    if (this.pixi?.ready) {
      const swordmasterPose = this.updateSwordmasterState(cw * 0.5, ch * 0.90, dt);
      this._lastEnemyTransform = this.pixi.renderFrame({
        dt,
        time: this.time,
        cw,
        ch,
        state,
        profile,
        theme,
        themeLight,
        vfx: this.vfx,
        shake,
        floatingRocks: this.floatingRocks,
        flashTime: this.flashTime,
        rimFlashTime: this.rimFlashTime,
        hitBounceTime: this.hitBounceTime,
        jitterTime: this.jitterTime,
        recoilAngle: this.recoilAngle,
        slamTime: this.slamTime,
        popInTime: this.popInTime,
        heroAttackTimers: this.heroAttackTimers,
        heroSkillTimers: this.heroSkillTimers,
        petBlastTime: this.petBlastTime,
        cloneStrikeFlash: this.cloneStrikeFlash,
        swordmasterPose,
        smAfterimages: this.smAfterimages,
        equipOrbPt: this.getEquipmentOrbCssPoint(),
        petPt: this.getPetCssPoint(),
        titanCenter,
      });

      if (this.overlayCtx) {
        this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
        if (this.vfx) {
          this.vfx.renderOverlayCoins(this.overlayCtx, dpr);
        }
      }
      return;
    }

    if (!this.ctx) return;
    const ctx = this.ctx;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(shake.x, shake.y);

    // 1. 东方水墨浮世绘 5 主题原画背景 + 压暗戏剧性暗角
    this.drawBackdropCover(ctx, cw, ch, theme.index);
    this.drawArenaLighting(ctx, cw, ch, profile, themeLight, state.fever.active, state.isBoss, state.isMajorBoss, Boolean(state.monster?.enraged));

    // 主题环境微粒（樱花/浪沫/余烬/霜雪/灵尘）
    if (this.vfx) {
      this.vfx.renderAmbientPetals(ctx, 1);
    }

    // 2. 怪物腰后翻涌云雾层（HD-2D 深色幽雾，避免遮挡石阶层次）
    this.drawRollingBattleClouds(ctx, cw, ch * 0.74, 0.16, 10, themeLight.cloud);

    // 3. 两侧外缘微弱浮石（低透明度融入深色神域景深）
    ctx.save();
    ctx.globalAlpha = 0.28;
    for (const rock of this.floatingRocks) {
      const img = getBattleSprite(rock.key);
      if (!img) continue;
      const rw = (img.naturalWidth || img.width) * rock.scale;
      const rh = (img.naturalHeight || img.height) * rock.scale;
      const rx = titanCenter.x + rock.ox;
      const ry = titanCenter.y + rock.oy + Math.sin(this.time * rock.speed + rock.phase) * rock.amp;
      ctx.drawImage(img, rx - rw / 2, ry - rh / 2, rw, rh);
    }
    ctx.restore();

    // 4. 当前怪物（普通怪 / 3 种特殊怪 / 超巨型神魔 Boss）
    this.drawCurrentEnemy(ctx, cw * 0.5, ch * profile.anchorYRatio, profile, state, dt);

    // 点金之手：金色光辉覆体
    if ((state.skills?.hand_of_midas?.activeRemaining ?? 0) > 0) {
      this.drawMidasEnemyOverlay(ctx, titanCenter.x, titanCenter.y, dt);
    }

    // 5. 腰前翻涌薄雾层
    this.drawRollingBattleClouds(ctx, cw, ch * 0.80, 0.12, -7, themeLight.mist);

    // 6. 空中飞过的祥瑞精灵（Fairy）
    if (state.fairy?.active) {
      this.drawFairy(ctx, state.fairy, dt);
    }

    // 7. 地面半圆站位的东方伙伴队列（最多 10 位）
    this.drawCompanions(ctx, cw, ch, state);

    // 7.3 暗影分身环绕残影
    if ((state.skills?.shadow_clone?.activeRemaining ?? 0) > 0) {
      this.drawShadowClone(ctx, cw, ch);
    }

    // 7.5 发光装备球掉落（逢 5/0 关大 Boss）
    if (state.pendingEquipmentDrop) {
      this.drawEquipmentDropOrb(ctx, cw, ch, state.pendingEquipmentDrop);
    }

    // 7.7 随行灵兽·毛毛（白狐，第 3 关通关后自动解锁）
    if (state.pet?.unlocked) {
      this.drawPetFluffer(ctx, cw, ch, state);
    }

    // 8. 前景石崖站台上的浪人剑圣（~24% 屏高，5 段连招位移动画 + 残影）
    this.drawSwordmaster(ctx, cw * 0.5, ch * 0.90, state, dt);

    ctx.restore();

    // 9. 冲击波环、水墨飞溅贴花、书法刀光、天降圣剑、灵焰光束、星芒爆点与粒子
    if (this.vfx) {
      ctx.save();
      ctx.translate(shake.x * dpr, shake.y * dpr);
      this.vfx.renderBattleVFX(ctx, dpr);
      ctx.restore();
    }

    // 10. 狂热态鎏金四边、暴击 2 帧冲击闪帧 & 边缘闪光
    if (state.fever.active) {
      this.drawFeverVignette(ctx, this.canvas.width, this.canvas.height, dpr);
    }
    if (this.vfx) {
      if (typeof this.vfx.renderImpactFrames === 'function') {
        this.vfx.renderImpactFrames(ctx, cw, ch, dpr);
      }
      this.vfx.renderCritEdgeFlash(ctx, this.canvas.width, this.canvas.height, dpr);
    }

    // 11. 伤害飘字 & 事件横幅
    if (this.vfx) {
      this.vfx.renderTextLayer(ctx, cw, ch, dpr);
      this.vfx.renderEventBanners(ctx, cw, ch, dpr);
    }

    // 12. 全画框叠加画布：弹跳磁吸原画金币
    if (this.overlayCtx) {
      this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
      if (this.vfx) {
        this.vfx.renderOverlayCoins(this.overlayCtx, dpr);
      }
    }
  }

  drawBackdropCover(ctx, cw, ch, themeIndex = 1) {
    const bg = getBattleSprite(`bg_stage_${themeIndex}`) || getBattleSprite('bg_stage_1');
    const pad = 8;
    const tw = cw + pad * 2;
    const th = ch + pad * 2;
    if (!bg) {
      ctx.fillStyle = '#151720';
      ctx.fillRect(-pad, -pad, tw, th);
      return;
    }
    const iw = bg.naturalWidth || bg.width;
    const ih = bg.naturalHeight || bg.height;
    const scale = Math.max(tw / iw, th / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(bg, -pad + (tw - dw) * 0.5, -pad + (th - dh) * 0.55, dw, dh);
  }

  drawArenaLighting(ctx, cw, ch, profile, themeLight, isFever, isBoss, isMajorBoss, isEnraged = false) {
    if (themeLight?.tint) {
      ctx.fillStyle = themeLight.tint;
      ctx.fillRect(-8, -8, cw + 16, ch + 16);
    }

    // HD-2D 体积月光斜射光束（God-rays）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rayCol = themeLight?.rayColor ?? 'rgba(195, 224, 255, 0.11)';
    const rayShift = Math.sin(this.time * 0.6) * 8;
    for (let i = 0; i < 3; i++) {
      const rx0 = cw * (0.14 + i * 0.18) + rayShift;
      const rwTop = 32 + i * 12;
      const rwBot = 86 + i * 22;
      const g = ctx.createLinearGradient(rx0, -8, rx0 + cw * 0.28, ch * 0.92);
      g.addColorStop(0, rayCol);
      g.addColorStop(0.65, rayCol);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(rx0, -8);
      ctx.lineTo(rx0 + rwTop, -8);
      ctx.lineTo(rx0 + cw * 0.30 + rwBot, ch * 0.96);
      ctx.lineTo(rx0 + cw * 0.30, ch * 0.96);
      ctx.closePath();
      ctx.fill();
    }

    // 左右石灯笼/火盆闪烁暖光晕
    const bFlickL = 0.85 + 0.15 * Math.sin(this.time * 9.3);
    const bFlickR = 0.85 + 0.15 * Math.sin(this.time * 10.7 + 1.4);
    const bCol = themeLight?.brazierColor ?? 'rgba(255, 166, 62, 0.30)';
    for (const [bx, by, flick] of [[cw * 0.14, ch * 0.64, bFlickL], [cw * 0.86, ch * 0.64, bFlickR]]) {
      const r = 68 * flick;
      const bg = ctx.createRadialGradient(bx, by, 4, bx, by, r);
      bg.addColorStop(0, bCol);
      bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 戏剧性压暗暗角
    const vig = ctx.createRadialGradient(cw * 0.5, ch * 0.44, ch * 0.22, cw * 0.5, ch * 0.46, cw * 0.78);
    vig.addColorStop(0, 'rgba(10, 10, 14, 0)');
    vig.addColorStop(1, isEnraged ? 'rgba(96, 0, 18, 0.52)' : (isMajorBoss ? 'rgba(54, 4, 24, 0.46)' : (isBoss ? themeLight.bossVig : themeLight.vig)));
    ctx.fillStyle = vig;
    ctx.fillRect(-8, -8, cw + 16, ch + 16);

    // P5 波普斜向速度线与红金张力晕影（Boss / 巨神 / 狂暴 / FEVER 激活时）
    if (isBoss || isMajorBoss || isFever || isEnraged) {
      ctx.save();
      const lineCount = isEnraged ? 20 : (isFever ? 16 : 11);
      const slide = (this.time * (isEnraged ? 340 : 220)) % 64;
      ctx.strokeStyle = isEnraged ? 'rgba(230, 0, 35, 0.34)' : (isFever ? 'rgba(255, 208, 0, 0.20)' : 'rgba(230, 0, 35, 0.22)');
      ctx.lineWidth = isEnraged ? 2.8 : (isFever ? 2.6 : 2.0);
      for (let i = 0; i < lineCount; i++) {
        const yBase = (i * (ch / lineCount) + slide) % (ch + 40) - 20;
        const xOff = (i % 2 === 0 ? -18 : cw * 0.62);
        const len = 72 + (i % 3) * 34;
        ctx.beginPath();
        ctx.moveTo(xOff, yBase);
        ctx.lineTo(xOff + len, yBase - len * 0.24);
        ctx.stroke();
      }
      ctx.restore();
    }

    const pulse = 0.08 * Math.sin(this.time * 2.8);
    const haloR = isFever ? 172 : (isBoss ? 156 : 116);
    const halo = ctx.createRadialGradient(cw * 0.5, ch * 0.40, 14, cw * 0.5, ch * 0.40, haloR);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (isFever) {
      halo.addColorStop(0, `rgba(255, 208, 0, ${0.44 + pulse})`);
      halo.addColorStop(0.55, `rgba(230, 0, 35, ${0.24 + pulse * 0.5})`);
    } else {
      halo.addColorStop(0, 'rgba(255, 238, 200, 0.14)');
      halo.addColorStop(0.55, profile.haloColor);
    }
    halo.addColorStop(1, 'rgba(255, 208, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cw * 0.5, ch * 0.40, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawRollingBattleClouds(ctx, cw, yCenter, alpha, speed, color) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const span = cw + 140;
    for (let i = 0; i < 6; i++) {
      const raw = (i * (span / 6) + this.time * speed) % span;
      const cx = raw - 70;
      const rx = 56 + (i % 3) * 18;
      const ry = 18 + (i % 2) * 8;
      const cy = yCenter + Math.sin(this.time * 1.1 + i * 1.7) * 4;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(243, 233, 210, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawCurrentEnemy(ctx, anchorX, anchorBottomY, profile, state, dt) {
    const monster = state.monster ?? {};
    const variantId = monster.variant ?? 'normal';
    const vMeta = MONSTER_VARIANTS[variantId] ?? MONSTER_VARIANTS.normal;
    const baseImg = getMonsterVariantSprite(profile.spriteKey, variantId) || getBattleSprite(profile.spriteKey) || getBattleSprite('asura_titan');
    if (!baseImg) return;

    const iw = baseImg.naturalWidth || baseImg.width;
    const ih = baseImg.naturalHeight || baseImg.height;
    const hRatio = state.isMajorBoss && profile.majorHeightRatio ? profile.majorHeightRatio : profile.heightRatio;
    const rawScaleMult = monster.scaleMult ?? 1.0;
    const behavior = monster.behavior ?? (profile.isColossal ? 'colossus' : 'standard');
    const isEnraged = Boolean(monster.enraged);
    const accessories = Array.isArray(monster.accessories) ? monster.accessories : [];
    const hasCrown = accessories.includes('crown_horns');
    const hasTopHalo = accessories.includes('halo_wheel') || accessories.includes('thunder_drums');
    const hoverAmp = (profile.hoverAmp || behavior === 'hover') ? (profile.hoverAmp || 7) : 0;
    const topSafeMargin = Math.max(
      this.cssHeight * 0.08,
      24 + (hasCrown ? 22 : 0) + (hasTopHalo ? 10 : 0) + hoverAmp
    );
    const maxSafeHeight = Math.max(88, (anchorBottomY - topSafeMargin) / 1.045);
    const baseHeight = Math.min(this.cssHeight * 0.76, this.cssHeight * hRatio * rawScaleMult, maxSafeHeight);
    const maxSafeWidth = this.cssWidth * 0.92;
    const baseScale = Math.min(baseHeight / ih, maxSafeWidth / iw);

    const breathSpeed = isEnraged ? 4.4 : (behavior === 'colossus' ? 2.0 : (behavior === 'agile' ? 4.2 : 3.0));
    const breath = Math.sin(this.time * breathSpeed);
    let scaleY = 1 + (behavior === 'colossus' ? 0.028 : 0.036) * breath;
    let scaleX = 1 - (behavior === 'colossus' ? 0.014 : 0.018) * breath;
    let dropOffsetY = hoverAmp > 0 ? Math.sin(this.time * 2.6) * hoverAmp : 0;
    let driftX = 0;
    let rot = this.recoilAngle + (behavior === 'hover' ? Math.sin(this.time * 1.9) * 0.035 : 0);

    if (behavior === 'agile' && monster.formation !== 'twins') {
      driftX = Math.sin(this.time * 2.6) * 18;
      dropOffsetY += Math.sin(this.time * 5.2) * 4;
    }

    // 双生编队：副体存活时并列左右站位，击破后平滑归中
    const escorts = Array.isArray(monster.escorts) ? monster.escorts : [];
    const aliveEscorts = escorts.filter((e) => e.alive);
    if (monster.formation === 'twins' && aliveEscorts.length > 0) {
      driftX += -46;
    }

    if (this.slamTime > 0) {
      const p = 1 - this.slamTime / 0.28;
      if (p < 0.72) {
        const dropT = p / 0.72;
        dropOffsetY -= 74 * (1 - dropT * dropT);
        scaleY *= 1.08;
        scaleX *= 0.94;
      } else {
        const bounceT = (p - 0.72) / 0.28;
        const sq = Math.sin(bounceT * Math.PI);
        scaleY *= 1 - 0.14 * sq;
        scaleX *= 1 + 0.12 * sq;
      }
    } else if (this.popInTime > 0) {
      const t = 1 - this.popInTime / 0.15;
      const pop = 0.68 + 0.32 * t;
      scaleX *= pop;
      scaleY *= pop;
    }

    if (this.hitBounceTime > 0) {
      const p = this.hitBounceTime / 0.14;
      const bounce = Math.sin(p * Math.PI);
      scaleY *= 1 - 0.1 * bounce;
      scaleX *= 1 + 0.08 * bounce;
    }

    let jx = 0;
    let jy = 0;
    if (this.jitterTime > 0) {
      jx = (Math.random() * 2 - 1) * (profile.isColossal || isEnraged ? 4.5 : 3);
      jy = (Math.random() * 2 - 1) * (profile.isColossal || isEnraged ? 3.2 : 2.2);
    }

    const drawW = iw * baseScale * scaleX;
    const drawH = ih * baseScale * scaleY;
    const leftX = -drawW * 0.5;
    const topY = -drawH;
    const mainX = anchorX + driftX;
    const flipX = monster.flipX ? -1 : 1;
    const minBottomY = topSafeMargin + drawH;
    const safeBottomY = this.slamTime > 0 ? (anchorBottomY + dropOffsetY) : Math.max(anchorBottomY + dropOffsetY, minBottomY);

    // 1. 三人护卫 / 双生并列：先绘制存活的侧翼护卫（形成多怪压迫构图）
    if (aliveEscorts.length > 0) {
      for (let i = 0; i < escorts.length; i++) {
        const es = escorts[i];
        if (!es.alive) continue;
        const eImg = getMonsterVariantSprite(es.spriteKey, es.variant) || getBattleSprite(es.spriteKey);
        if (!eImg) continue;
        const eiw = eImg.naturalWidth || eImg.width;
        const eih = eImg.naturalHeight || eImg.height;
        const eRatio = monster.formation === 'twins' ? (hRatio * 0.80) : 0.36;
        const eScale = (this.cssHeight * eRatio) / eih;
        const eBreath = Math.sin(this.time * 3.4 + i * 2.1 + 1.0);
        const ew = eiw * eScale * (1 - 0.02 * eBreath);
        const eh = eih * eScale * (1 + 0.03 * eBreath);
        const ex = anchorX + (es.offsetX ?? (es.side * 82));
        const ey = anchorBottomY + (monster.formation === 'twins' ? 0 : 12) + Math.sin(this.time * 2.8 + i * 1.9) * 3;
        const eFlip = es.side > 0 ? -1 : 1;

        ctx.save();
        ctx.fillStyle = 'rgba(10, 10, 14, 0.50)';
        ctx.beginPath();
        ctx.ellipse(ex, ey - 6, ew * 0.36, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(ex + jx * 0.65, ey + jy * 0.65);
        ctx.scale(eFlip, 1);
        if (this.flashTime > 0) {
          const ef = getBattleSprite(`${es.spriteKey}_flash`) || eImg;
          ctx.drawImage(ef, -ew * 0.5, -eh, ew, eh);
        } else {
          ctx.drawImage(eImg, -ew * 0.5, -eh, ew, eh);
        }
        ctx.restore();
      }
    }

    // 2. 主体脚下高对比接触阴影
    ctx.save();
    const shGrad = ctx.createRadialGradient(mainX, anchorBottomY - 10, 10, mainX, anchorBottomY - 10, drawW * 0.42);
    shGrad.addColorStop(0, isEnraged ? 'rgba(120, 0, 22, 0.62)' : 'rgba(10, 10, 14, 0.56)');
    shGrad.addColorStop(1, 'rgba(10, 10, 14, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(mainX, anchorBottomY - 10, drawW * 0.42, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. 特殊怪专属光环 / 异色变种晕光
    if (profile.aura === 'portal') {
      this.drawPortalVortex(ctx, mainX, safeBottomY - drawH * 0.45, drawW * 0.46);
    } else if (profile.aura === 'gold') {
      this.drawSpecialGlow(ctx, mainX, safeBottomY - drawH * 0.48, drawW * 0.56, 'rgba(255, 208, 0, 0.52)', '#FFD000');
    } else if (profile.aura === 'mana') {
      this.drawSpecialGlow(ctx, mainX, safeBottomY - drawH * 0.5, drawW * 0.62, 'rgba(0, 229, 255, 0.54)', '#00E5FF');
    } else if (isEnraged || vMeta.haloColor) {
      const auraCol = isEnraged ? 'rgba(230, 0, 35, 0.48)' : vMeta.haloColor;
      this.drawSpecialGlow(ctx, mainX, safeBottomY - drawH * 0.5, drawW * (isEnraged ? 0.66 : 0.50), auraCol, isEnraged ? '#FFD000' : vMeta.particleColor);
    }

    // 4. 程序化背后剪影配件层（法轮 / 雷神太鼓 / 断链 / 悬浮剑阵 / 鬼火&符环后半圈）
    if (accessories.length > 0) {
      this.drawMonsterAccessoriesBack(ctx, mainX + jx, safeBottomY + jy - drawH * 0.52, drawW, drawH, accessories, vMeta, isEnraged);
    }

    // 5. 疾影词条移动残影
    if (behavior === 'agile' && this.flashTime <= 0) {
      const lagX = Math.sin(this.time * 2.6 - 0.35) * 18;
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.translate(anchorX + lagX, safeBottomY);
      ctx.rotate(rot * 0.8);
      ctx.scale(flipX, 1);
      ctx.drawImage(baseImg, leftX, topY, drawW, drawH);
      ctx.restore();
    }

    ctx.translate(mainX + jx, safeBottomY + jy);
    ctx.rotate(rot);

    // 6. 主体绘制（应用 horizontal flipX 镜像与受击白闪/狂暴赤红脉冲）
    ctx.save();
    ctx.scale(flipX, 1);
    if (this.flashTime > 0) {
      const flashImg = getBattleSprite(`${profile.spriteKey}_flash`) || baseImg;
      ctx.drawImage(flashImg, leftX, topY, drawW, drawH);
    } else {
      ctx.drawImage(baseImg, leftX, topY, drawW, drawH);
      if (this.rimFlashTime > 0 || isEnraged) {
        const rimImg = getBattleSprite(`${profile.spriteKey}_rim`);
        if (rimImg) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const enragePulse = isEnraged ? (0.16 + 0.14 * Math.sin(this.time * 12)) : 0;
          ctx.globalAlpha = Math.max(enragePulse, (this.rimFlashTime / 0.095) * 0.45);
          ctx.drawImage(rimImg, leftX, topY, drawW, drawH);
          ctx.restore();
        }
      }
    }
    ctx.restore();

    // 7. 异色变种 / 狂暴环境微粒
    if (this.vfx && (variantId !== 'normal' || isEnraged)) {
      this.emberAcc += dt;
      const emitRate = isEnraged ? 0.065 : 0.13;
      if (this.emberAcc > emitRate) {
        this.emberAcc = 0;
        const ox = (Math.random() - 0.5) * drawW * 0.72;
        const oy = -(0.28 + Math.random() * 0.58) * drawH;
        const col = isEnraged ? (Math.random() < 0.5 ? '#E60023' : '#FFD000') : vMeta.particleColor;
        this.vfx.emitBossEmbers(mainX + jx + ox, safeBottomY + jy + oy, col, 1, variantId === 'venom' || variantId === 'shadow');
      }
    }

    // 8. 超巨神五系专属周身能量特效（木/雷/火/冰/混沌）
    if (profile.isColossal && this.vfx) {
      if (profile.bossFx === 'flame') {
        this.emberAcc += dt;
        if (this.emberAcc > 0.085) {
          this.emberAcc = 0;
          const ox = (Math.random() - 0.5) * drawW * 0.72;
          const oy = -(0.35 + Math.random() * 0.56) * drawH;
          this.vfx.emitBossEmbers(mainX + jx + ox, anchorBottomY + dropOffsetY + jy + oy, Math.random() < 0.5 ? '#FFD000' : '#E60023', 1, false);
        }
      } else if (profile.bossFx === 'wood') {
        this.emberAcc += dt;
        if (this.emberAcc > 0.11) {
          this.emberAcc = 0;
          const ox = (Math.random() - 0.5) * drawW * 0.74;
          const oy = -(0.28 + Math.random() * 0.56) * drawH;
          this.vfx.emitBossEmbers(mainX + jx + ox, anchorBottomY + dropOffsetY + jy + oy, Math.random() < 0.5 ? '#00E676' : '#FFD000', 1, false);
        }
      } else if (profile.bossFx === 'frost') {
        this.emberAcc += dt;
        if (this.emberAcc > 0.095) {
          this.emberAcc = 0;
          const ox = (Math.random() - 0.5) * drawW * 0.78;
          const oy = -(0.32 + Math.random() * 0.58) * drawH;
          this.vfx.emitBossEmbers(mainX + jx + ox, anchorBottomY + dropOffsetY + jy + oy, Math.random() < 0.6 ? '#00E5FF' : '#FFFFFF', 1, false);
        }
      } else if (profile.bossFx === 'chaos') {
        this.lightningAcc += dt;
        if (this.lightningAcc > 0.09) {
          this.lightningAcc = 0;
          this.lightningSeed = Math.random();
          const ox = (Math.random() - 0.5) * drawW * 0.78;
          const oy = -(0.30 + Math.random() * 0.58) * drawH;
          this.vfx.emitBossEmbers(mainX + jx + ox, anchorBottomY + dropOffsetY + jy + oy, Math.random() < 0.55 ? '#9B4DFF' : '#FFD000', 1, false);
        }
        if (this.lightningSeed > 0.6) {
          const a0 = this.time * 2.2 + this.lightningSeed * 6.28;
          const rx = drawW * 0.36;
          const ry = drawH * 0.30;
          this.vfx.drawLightningArc(
            ctx,
            Math.cos(a0) * rx,
            -drawH * 0.56 + Math.sin(a0) * ry,
            Math.cos(a0 + 0.8) * rx,
            -drawH * 0.56 + Math.sin(a0 + 0.8) * ry,
            '#9B4DFF',
            '#FFD000',
            4,
            7
          );
        }
      } else if (profile.bossFx === 'storm') {
        this.lightningAcc += dt;
        if (this.lightningAcc > 0.11) {
          this.lightningAcc = 0;
          this.lightningSeed = Math.random();
          if (Math.random() < 0.65) {
            const ox = (Math.random() - 0.5) * drawW * 0.76;
            const oy = -(0.32 + Math.random() * 0.55) * drawH;
            this.vfx.emitBossEmbers(mainX + jx + ox, anchorBottomY + dropOffsetY + jy + oy, Math.random() < 0.55 ? '#00E5FF' : '#FFD000', 1, false);
          }
        }
        if (this.lightningSeed > 0.58) {
          const a0 = this.time * 1.9 + this.lightningSeed * 6.28;
          const rx = drawW * 0.34;
          const ry = drawH * 0.28;
          const cxL = 0;
          const cyL = -drawH * 0.58;
          this.vfx.drawLightningArc(
            ctx,
            cxL + Math.cos(a0) * rx,
            cyL + Math.sin(a0) * ry,
            cxL + Math.cos(a0 + 0.75) * rx,
            cyL + Math.sin(a0 + 0.75) * ry,
            '#00E5FF',
            '#FFFFFF',
            4,
            6
          );
        }
      }
    }

    // 9. 前景配件层（冠角 / 鬼火&符环前半圈）
    if (accessories.length > 0) {
      this.drawMonsterAccessoriesFront(ctx, 0, -drawH * 0.52, drawW, drawH, accessories, vMeta, isEnraged);
    }

    // 10. 可破碎六边形能量护盾（血量 <= 50% 触发碎盾特效）
    if (monster.hasShield && !monster.shieldBroken) {
      this.drawHexShield(ctx, 0, -drawH * 0.50, Math.max(drawW, drawH) * 0.48);
    }

    ctx.restore();
  }

  drawMonsterAccessoriesBack(ctx, cx, cy, drawW, drawH, accessories, vMeta, isEnraged) {
    const speedMult = isEnraged ? 2.1 : 1.0;
    const accent = isEnraged ? '#FFD000' : (vMeta?.particleColor ?? '#FFD000');

    for (const acc of accessories) {
      if (acc === 'halo_wheel') {
        const r = Math.min(92, Math.max(54, drawH * 0.38));
        ctx.save();
        ctx.translate(cx, cy - drawH * 0.08);
        ctx.rotate(this.time * 0.7 * speedMult);
        ctx.globalAlpha = isEnraged ? 0.88 : 0.72;
        ctx.strokeStyle = '#0D0D10';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = isEnraged ? '#E60023' : accent;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        // 8 道尖刺外辐
        const spikes = 8;
        for (let i = 0; i < spikes; i++) {
          const a = (Math.PI * 2 * i) / spikes;
          ctx.save();
          ctx.rotate(a);
          ctx.fillStyle = i % 2 === 0 ? '#FFD000' : '#E60023';
          ctx.beginPath();
          ctx.moveTo(r - 2, -6);
          ctx.lineTo(r + 16, 0);
          ctx.lineTo(r - 2, 6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.setLineDash([7, 5]);
        ctx.strokeStyle = '#FFD000';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (acc === 'thunder_drums') {
        const rx = Math.min(108, drawW * 0.56);
        const ry = Math.min(82, drawH * 0.44);
        const count = 5;
        ctx.save();
        ctx.translate(cx, cy - drawH * 0.04);
        const pts = [];
        for (let i = 0; i < count; i++) {
          const a = Math.PI * 1.12 + (Math.PI * 0.76 * i) / (count - 1);
          const dx = Math.cos(a) * rx;
          const dy = Math.sin(a) * ry;
          pts.push([dx, dy]);
        }
        // 太鼓连接雷环弧
        ctx.strokeStyle = isEnraged ? '#E60023' : '#FFD000';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        for (const [dx, dy] of pts) {
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(this.time * 1.4 * speedMult);
          ctx.fillStyle = '#0D0D10';
          ctx.beginPath();
          ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFD000';
          ctx.beginPath();
          ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = isEnraged ? '#E60023' : '#0D0D10';
          ctx.beginPath();
          ctx.arc(0, -3.6, 2.2, 0, Math.PI * 2);
          ctx.arc(3.1, 2.0, 2.2, 0, Math.PI * 2);
          ctx.arc(-3.1, 2.0, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (this.vfx && Math.sin(this.time * 14) > 0.35) {
          const k = Math.floor(this.time * 6) % (count - 1);
          this.vfx.drawLightningArc(ctx, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], accent, '#FFFFFF', 3, 5);
        }
        ctx.restore();
      } else if (acc === 'blade_array') {
        const blades = 6;
        const rx = Math.max(58, drawW * 0.56);
        ctx.save();
        ctx.translate(cx, cy);
        for (let i = 0; i < blades; i++) {
          const side = i < 3 ? -1 : 1;
          const idx = i % 3;
          const by = -drawH * 0.24 + idx * drawH * 0.22 + Math.sin(this.time * 3.8 + i) * 5;
          const bx = side * (rx + (idx === 1 ? 14 : 2));
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(side * (-0.42 + idx * 0.22));
          ctx.fillStyle = '#0D0D10';
          ctx.beginPath();
          ctx.moveTo(0, -20);
          ctx.lineTo(side * 7, 2);
          ctx.lineTo(0, 14);
          ctx.lineTo(-side * 5, 2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = isEnraged ? '#E60023' : accent;
          ctx.beginPath();
          ctx.moveTo(0, -16);
          ctx.lineTo(side * 4, 2);
          ctx.lineTo(0, 10);
          ctx.lineTo(-side * 3, 2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (acc === 'chains') {
        ctx.save();
        ctx.translate(cx, cy + drawH * 0.08);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.rotate(side * (0.28 + Math.sin(this.time * 2.1 + side) * 0.05));
          for (let link = 0; link < 5; link++) {
            const lx = side * (drawW * 0.34 + link * 12);
            const ly = -link * 10 + Math.sin(this.time * 3 + link) * 2;
            ctx.strokeStyle = link % 2 === 0 ? '#0D0D10' : '#FFD000';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.ellipse(lx, ly, 7, 3.8, side * 0.5, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
      } else if (acc === 'wisp_orbit' || acc === 'talisman_ring') {
        this.drawOrbitItems(ctx, cx, cy, Math.max(58, drawW * 0.52), drawH * 0.24, acc, vMeta, speedMult, false);
      }
    }
  }

  drawMonsterAccessoriesFront(ctx, cx, cy, drawW, drawH, accessories, vMeta, isEnraged) {
    const speedMult = isEnraged ? 2.1 : 1.0;
    for (const acc of accessories) {
      if (acc === 'wisp_orbit' || acc === 'talisman_ring') {
        this.drawOrbitItems(ctx, cx, cy, Math.max(58, drawW * 0.52), drawH * 0.24, acc, vMeta, speedMult, true);
      } else if (acc === 'crown_horns') {
        const crownY = cy - drawH * 0.54 + Math.sin(this.time * 3.8) * 3;
        ctx.save();
        ctx.translate(cx, crownY);
        ctx.fillStyle = '#0D0D10';
        ctx.beginPath();
        ctx.moveTo(-22, 6);
        ctx.lineTo(-26, -12);
        ctx.lineTo(-9, -2);
        ctx.lineTo(0, -18);
        ctx.lineTo(9, -2);
        ctx.lineTo(26, -12);
        ctx.lineTo(22, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = isEnraged ? '#E60023' : '#FFD000';
        ctx.beginPath();
        ctx.moveTo(-18, 3);
        ctx.lineTo(-21, -8);
        ctx.lineTo(-8, 1);
        ctx.lineTo(0, -13);
        ctx.lineTo(8, 1);
        ctx.lineTo(21, -8);
        ctx.lineTo(18, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  drawOrbitItems(ctx, cx, cy, rx, ry, kind, vMeta, speedMult, frontPass) {
    const count = kind === 'wisp_orbit' ? 4 : 5;
    for (let i = 0; i < count; i++) {
      const a = this.time * 1.9 * speedMult + (Math.PI * 2 * i) / count;
      const sinA = Math.sin(a);
      if (frontPass ? sinA < 0 : sinA >= 0) continue;
      const ox = cx + Math.cos(a) * rx;
      const oy = cy + sinA * ry;
      ctx.save();
      ctx.translate(ox, oy);
      if (kind === 'wisp_orbit') {
        const col = vMeta?.particleColor ?? '#00E5FF';
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 12);
        g.addColorStop(0, '#FFFFFF');
        g.addColorStop(0.45, col);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.rotate(Math.sin(this.time * 4 + i) * 0.16);
        ctx.fillStyle = '#0D0D10';
        ctx.fillRect(-5.5, -10, 11, 20);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-4, -8.5, 8, 17);
        ctx.fillStyle = '#E60023';
        ctx.fillRect(-1.5, -6, 3, 12);
      }
      ctx.restore();
    }
  }

  drawHexShield(ctx, cx, cy, r) {
    const pulse = 0.94 + 0.06 * Math.sin(this.time * 7);
    const radius = r * pulse;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius * 0.92;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 229, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 208, 0, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -this.time * 32;
    ctx.stroke();
    ctx.restore();
  }

  drawPortalVortex(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 2.6);
    const g = ctx.createRadialGradient(0, 0, 6, 0, 0, r * 1.15);
    g.addColorStop(0, 'rgba(220, 180, 255, 0.7)');
    g.addColorStop(0.55, 'rgba(108, 59, 158, 0.52)');
    g.addColorStop(1, 'rgba(108, 59, 158, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 210, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawSpecialGlow(ctx, cx, cy, r, midColor, ringColor) {
    const pulse = 0.85 + 0.15 * Math.sin(this.time * 5.2);
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r * pulse);
    g.addColorStop(0, ringColor);
    g.addColorStop(0.45, midColor);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawFairy(ctx, fairy, dt) {
    const img = getBattleSprite('fairy');
    if (!img) return;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const targetH = 44;
    const dw = (iw / ih) * targetH;
    const dh = targetH;

    // 祥瑞金青尾迹
    if (this.vfx && Math.random() < dt * 16) {
      this.vfx.emitBossEmbers(fairy.x - 10, fairy.y, Math.random() < 0.5 ? '#FFE478' : '#64CBC7', 1, false);
    }

    ctx.save();
    const pulse = 0.9 + 0.12 * Math.sin(this.time * 8);
    const g = ctx.createRadialGradient(fairy.x, fairy.y, 4, fairy.x, fairy.y, 32 * pulse);
    g.addColorStop(0, 'rgba(255, 240, 168, 0.72)');
    g.addColorStop(0.55, 'rgba(91, 194, 190, 0.34)');
    g.addColorStop(1, 'rgba(242, 183, 5, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fairy.x, fairy.y, 32 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(img, fairy.x - dw * 0.5, fairy.y - dh * 0.5, dw, dh);

    // 提示点击小金圈
    ctx.strokeStyle = 'rgba(255, 228, 120, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(fairy.x, fairy.y, 24 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawWeakpointRing(ctx, wx, wy, color) {
    const flare = this.weakpointFlare > 0 ? this.weakpointFlare / 0.16 : 0;
    const baseR = 14 + flare * 8;
    const alpha = 0.28 + flare * 0.65 + 0.1 * Math.sin(this.time * 4);
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(this.time * 0.9);
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6 + flare * 1.4;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawMidasEnemyOverlay(ctx, cx, cy, dt) {
    ctx.save();
    const pulse = 0.72 + 0.28 * Math.sin(this.time * 7);
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 92 * pulse);
    g.addColorStop(0, 'rgba(255, 232, 118, 0.36)');
    g.addColorStop(0.55, 'rgba(242, 183, 5, 0.22)');
    g.addColorStop(1, 'rgba(242, 183, 5, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 92 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.midasSparkAcc += dt;
    if (this.midasSparkAcc > 0.08 && this.vfx) {
      this.midasSparkAcc = 0;
      this.vfx.emitBossEmbers(cx + (Math.random() * 110 - 55), cy + (Math.random() * 90 - 45), '#FFE478', 1, false);
    }
  }

  drawCompanions(ctx, cw, ch, state) {
    const warCryActive = (state.skills?.war_cry?.activeRemaining ?? 0) > 0;
    const titan = this.getTitanCssCenter();

    for (const slot of COMPANION_SLOTS) {
      const lv = state.heroes?.[slot.id] ?? 0;
      if (lv <= 0) continue;
      const img = getBattleSprite(`hero_${slot.id}`);
      if (!img) continue;

      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const dh = slot.size;
      const dw = (iw / ih) * dh;

      const baseX = cw * slot.xRatio;
      const baseY = ch * slot.yRatio;
      const isRightSide = slot.xRatio > 0.55;
      const facing = isRightSide ? -1 : 1;

      // 错峰待机呼吸与微摆
      const breath = Math.sin(this.time * 3.5 + slot.id * 1.15);
      const swayX = Math.sin(this.time * 1.85 + slot.id * 0.9) * 2.0;
      let scaleX = 1 - 0.018 * breath;
      let scaleY = 1 + 0.032 * breath;
      let ox = swayX;
      let oy = Math.sin(this.time * 3.2 + slot.id * 1.1) * 1.6;
      let rot = 0;
      let trailX = 0;
      let trailY = 0;
      let trailAlpha = 0;
      let castRingAlpha = 0;
      let castRingCol = '#00E5FF';

      const atk = this.heroAttackTimers.get(slot.id);
      if (atk && atk.rem > 0) {
        const p = 1 - atk.rem / atk.dur; // 0 -> 1
        const dx = titan.x - baseX;
        const dy = (titan.y + 38) - baseY;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;

        if (atk.role === 'melee' || atk.role === 'all') {
          let lungeDist = 0;
          if (p < 0.18) {
            // 蓄力微后撤
            lungeDist = -6 * (p / 0.18);
            scaleX *= 1.04;
            scaleY *= 0.94;
          } else if (p < 0.45) {
            // 爆发朝 Boss 定向突进 26px
            const dashT = (p - 0.18) / 0.27;
            const ease = 1 - Math.pow(1 - dashT, 3);
            lungeDist = -6 + 32 * ease;
            scaleX *= 1.09;
            scaleY *= 0.93;
            trailX = -ux * 11 * ease;
            trailY = -uy * 11 * ease;
            trailAlpha = 0.34 * (1 - dashT * 0.3);
          } else {
            // 回位缓冲
            const recT = (p - 0.45) / 0.55;
            const ease = 1 - Math.pow(1 - recT, 2);
            lungeDist = 26 * (1 - ease);
            trailX = -ux * 7 * (1 - ease);
            trailY = -uy * 7 * (1 - ease);
            trailAlpha = 0.2 * (1 - recT);
          }
          ox += ux * lungeDist;
          oy += uy * lungeDist;
          rot = (facing * (lungeDist / 26)) * 0.22;
        } else {
          // 远程 / 法术：下蹲蓄能 -> 反向后坐力 10px + 脚底光阵脉冲
          let recoilDist = 0;
          if (p < 0.22) {
            const cT = p / 0.22;
            scaleY *= 1 - 0.08 * cT;
            scaleX *= 1 + 0.05 * cT;
            castRingAlpha = 0.85 * cT;
          } else {
            const rT = (p - 0.22) / 0.78;
            const kick = Math.sin(Math.min(1, rT * 2.2) * Math.PI);
            recoilDist = 10 * kick * (1 - rT * 0.65);
            rot = -facing * 0.14 * kick * (1 - rT * 0.6);
            castRingAlpha = (1 - rT) * 0.9;
          }
          ox -= ux * recoilDist;
          oy -= uy * recoilDist * 0.5;
          castRingCol = slot.id === 2 || slot.id === 7 ? '#FFD000' : (slot.id === 5 ? '#E60023' : '#00E5FF');
        }
      }

      const skFx = this.heroSkillTimers.get(slot.id);
      const starLv = state.heroStars?.[slot.id] ?? 0;
      if (skFx && skFx.rem > 0) {
        const sp = 1 - skFx.rem / skFx.dur;
        const hop = Math.sin(sp * Math.PI);
        oy -= hop * 14;
        scaleX *= 1 + 0.14 * hop;
        scaleY *= 1 + 0.14 * hop;
      }

      const cx = baseX + ox;
      const bottomY = baseY + oy;

      ctx.save();
      // 脚下接触阴影（随位移跟随缩放）
      const shadowScale = Math.max(0.55, 1 - Math.abs(oy) / 70);
      ctx.fillStyle = 'rgba(10, 10, 14, 0.56)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 1, dw * 0.36 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // 伙伴升星脚底金环
      if (starLv > 0) {
        ctx.save();
        const sPulse = 0.55 + 0.25 * Math.sin(this.time * 4 + slot.id);
        ctx.globalAlpha = Math.min(0.95, 0.35 + starLv * 0.12) * sPulse;
        ctx.strokeStyle = '#FFD000';
        ctx.lineWidth = 1.6 + starLv * 0.3;
        ctx.beginPath();
        ctx.ellipse(cx, baseY + 1, dw * (0.44 + starLv * 0.03), 6.5 + starLv * 0.6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 伙伴释放专属绝技时的爆发光环
      if (skFx && skFx.rem > 0) {
        const sp = skFx.rem / skFx.dur;
        const sg = ctx.createRadialGradient(cx, bottomY - dh * 0.5, 2, cx, bottomY - dh * 0.5, dw * (0.95 + (1 - sp) * 0.35));
        sg.addColorStop(0, '#FFFFFF');
        sg.addColorStop(0.45, skFx.color ?? '#FFD000');
        sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.save();
        ctx.globalAlpha = sp * 0.85;
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(cx, bottomY - dh * 0.5, dw * (0.95 + (1 - sp) * 0.35), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 远程 / 法术施法脚底能量环
      if (castRingAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = castRingAlpha;
        ctx.strokeStyle = castRingCol;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, baseY, dw * 0.52, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (warCryActive) {
        const pulse = 0.8 + 0.2 * Math.sin(this.time * 10 + slot.id);
        const wg = ctx.createRadialGradient(cx, bottomY - dh * 0.5, 2, cx, bottomY - dh * 0.5, dw * 0.72 * pulse);
        wg.addColorStop(0, 'rgba(255, 208, 0, 0.55)');
        wg.addColorStop(0.55, 'rgba(230, 0, 35, 0.40)');
        wg.addColorStop(1, 'rgba(230, 0, 35, 0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(cx, bottomY - dh * 0.5, dw * 0.72 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      // 近战突进残影
      if (trailAlpha > 0.04) {
        ctx.save();
        ctx.globalAlpha = trailAlpha;
        ctx.translate(cx + trailX, bottomY + trailY);
        ctx.rotate(rot * 0.8);
        ctx.scale(facing * scaleX, scaleY);
        ctx.drawImage(img, -dw * 0.5, -dh, dw, dh);
        ctx.restore();
      }

      ctx.translate(cx, bottomY);
      ctx.rotate(rot);
      ctx.scale(facing * scaleX, scaleY);
      ctx.drawImage(img, -dw * 0.5, -dh, dw, dh);
      ctx.restore();
    }
  }

  drawShadowClone(ctx, cw, ch) {
    const img = getBattleSprite('hero_shadow_clone');
    if (!img) return;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const dh = this.cssHeight * 0.165;
    const dw = (iw / ih) * dh;

    const flashP = this.cloneStrikeFlash > 0 ? this.cloneStrikeFlash / 0.16 : 0;
    const orbitX = cw * 0.5 + Math.cos(this.time * 3.8) * 58;
    const orbitY = ch * 0.79 + Math.sin(this.time * 7.6) * 8 - flashP * 14;
    const facing = Math.cos(this.time * 3.8) > 0 ? -1 : 1;

    ctx.save();
    // 双层残影尾迹
    for (let g = 2; g >= 1; g--) {
      const ghostX = cw * 0.5 + Math.cos(this.time * 3.8 - g * 0.24) * 58;
      const ghostY = ch * 0.79 + Math.sin(this.time * 7.6 - g * 0.24) * 8;
      ctx.save();
      ctx.globalAlpha = g === 1 ? 0.34 : 0.18;
      ctx.translate(ghostX, ghostY);
      ctx.scale(facing, 1);
      ctx.drawImage(img, -dw * 0.5, -dh, dw, dh);
      ctx.restore();
    }

    // 紫红魔气光环
    ctx.globalAlpha = 0.88;
    const pg = ctx.createRadialGradient(orbitX, orbitY - dh * 0.45, 4, orbitX, orbitY - dh * 0.45, dh * (0.72 + flashP * 0.25));
    pg.addColorStop(0, flashP > 0 ? 'rgba(255, 208, 0, 0.65)' : 'rgba(215, 178, 255, 0.55)');
    pg.addColorStop(0.55, flashP > 0 ? 'rgba(230, 0, 35, 0.48)' : 'rgba(155, 77, 255, 0.36)');
    pg.addColorStop(1, 'rgba(155, 77, 255, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(orbitX, orbitY - dh * 0.45, dh * (0.72 + flashP * 0.25), 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(orbitX, orbitY);
    ctx.scale(facing * (1 + flashP * 0.08), 1 - flashP * 0.04);
    ctx.drawImage(img, -dw * 0.5, -dh, dw, dh);
    ctx.restore();
  }

  drawEquipmentDropOrb(ctx, cw, ch, drop) {
    const pt = this.getEquipmentOrbCssPoint();
    const bob = Math.sin(this.time * 4.2) * 5;
    const x = pt.x;
    const y = pt.y + bob;
    const colors = RARITY_ORB_COLORS[drop.rarity] ?? RARITY_ORB_COLORS.common;
    const iconImg = getBattleSprite(`equip_${drop.slot}`);

    ctx.save();
    const pulse = 0.9 + 0.14 * Math.sin(this.time * 6);
    const og = ctx.createRadialGradient(x, y, 4, x, y, 30 * pulse);
    og.addColorStop(0, colors.core);
    og.addColorStop(0.52, colors.glow);
    og.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(x, y, 30 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(13, 13, 16, 0.92)';
    ctx.strokeStyle = colors.ring;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (iconImg) {
      ctx.drawImage(iconImg, x - 12, y - 12, 24, 24);
    }

    // 黑底金边斜切角标（确保亮雪/熔岩背景下 100% 清晰可读）
    ctx.save();
    ctx.translate(x, y + 27);
    ctx.transform(1, 0, -0.18, 1, 0, 0);
    ctx.fillStyle = '#E60023';
    ctx.fillRect(-26, -7, 56, 16);
    ctx.fillStyle = '#0D0D10';
    ctx.strokeStyle = '#FFD000';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-28, -9, 56, 16);
    ctx.strokeRect(-28, -9, 56, 16);
    ctx.font = 'italic 900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('点击拾取', 0, -1);
    ctx.restore();
    ctx.restore();
  }

  drawPetFluffer(ctx, cw, ch, state) {
    const img = getBattleSprite('pet_fluffer');
    if (!img) return;
    const pt = this.getPetCssPoint();
    const bob = Math.sin(this.time * 4.5 + 0.8) * 3;
    const leap = this.petBlastTime > 0 ? -Math.sin((this.petBlastTime / 0.28) * Math.PI) * 26 : 0;
    const cx = pt.x;
    const cy = pt.y + bob + leap;

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const dh = 38;
    const dw = (iw / ih) * dh;

    const charge = Math.min(1, (state.pet?.tapCounter ?? 0) / 20);

    ctx.save();
    // 灵兽接触阴影
    ctx.fillStyle = 'rgba(10, 10, 14, 0.50)';
    ctx.beginPath();
    ctx.ellipse(cx, pt.y + 16, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 灵兽脚下蓄能环（20 次点击喷射青蓝灵焰）
    ctx.strokeStyle = 'rgba(13, 13, 16, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.stroke();

    if (charge > 0) {
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, -Math.PI * 0.5, -Math.PI * 0.5 + charge * Math.PI * 2);
      ctx.stroke();
    }

    const pg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
    pg.addColorStop(0, 'rgba(216, 255, 255, 0.48)');
    pg.addColorStop(0.6, 'rgba(0, 229, 255, 0.22)');
    pg.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(img, cx - dw * 0.5, cy - dh * 0.55, dw, dh);
    ctx.restore();
  }

  updateSwordmasterState(anchorX, anchorBottomY, dt = 0.016) {
    let key = 'swordmaster_idle';
    let facing = 1;
    let rot = 0;
    let scaleX = 1;
    let scaleY = 1;
    let drawX = anchorX + this.smOffsetX;
    let drawY = anchorBottomY + this.smOffsetY;
    let shadowX = drawX;
    let heightOffGround = 0;

    if (this.currentMove && this.actionTimer > 0) {
      const m = this.currentMove;
      const p = Math.min(1, Math.max(0, 1 - this.actionTimer / Math.max(0.01, this.actionDuration)));
      key = m.key;
      facing = m.facing;

      if (m.pattern === 'cross_x') {
        if (p < 0.45) {
          const t = p / 0.45;
          const ease = 1 - Math.pow(1 - t, 3);
          this.smOffsetX = m.startX + (m.peakX * 0.25 - m.startX) * ease;
          this.smOffsetY = m.startY + (m.peakY - m.startY) * ease;
          rot = 0.16 * Math.sin(t * Math.PI);
          scaleX = 1.09;
          scaleY = 0.93;
        } else {
          key = m.keyPhase2;
          facing = m.facingPhase2;
          const t = (p - 0.45) / 0.55;
          if (t < 0.42) {
            const dash = 1 - Math.pow(1 - t / 0.42, 3);
            this.smOffsetX = m.peakX * 0.25 + (m.peakX - m.peakX * 0.25) * dash;
            this.smOffsetY = m.peakY + (m.peakY * 0.45 - m.peakY) * dash;
            rot = -0.15 * (1 - dash * 0.4);
            scaleX = 1.11;
            scaleY = 0.92;
          } else {
            const rec = (t - 0.42) / 0.58;
            const easeOut = 1 - Math.pow(1 - rec, 2);
            this.smOffsetX = m.peakX + (m.endX - m.peakX) * easeOut;
            this.smOffsetY = m.peakY * 0.45 * (1 - easeOut);
            const sq = Math.sin(rec * Math.PI);
            scaleX = 1 + 0.08 * sq;
            scaleY = 1 - 0.08 * sq;
          }
        }
        heightOffGround = Math.max(0, -this.smOffsetY);
      } else if (m.isAerial) {
        const ease = 1 - Math.pow(1 - p, 2);
        this.smOffsetX = m.startX + (m.peakX - m.startX) * Math.min(1, p * 1.15);
        if (p > 0.78) {
          const rec = (p - 0.78) / 0.22;
          this.smOffsetX = m.peakX + (m.endX - m.peakX) * rec;
          const sq = Math.sin(rec * Math.PI);
          scaleX = 1 + 0.11 * sq;
          scaleY = 1 - 0.12 * sq;
        }
        const airY = Math.sin(p * Math.PI) * m.jumpHeight;
        this.smOffsetY = -airY;
        heightOffGround = airY;
        rot = facing * Math.sin(p * Math.PI * 2) * 0.22;
        if (p < 0.78) {
          scaleX = 1.03;
          scaleY = 1.04 - 0.06 * ease;
        }
      } else {
        if (p < 0.16) {
          const t = p / 0.16;
          this.smOffsetX = m.startX * t;
          this.smOffsetY = m.startY * t;
          scaleX = 1 + 0.04 * t;
          scaleY = 1 - 0.05 * t;
          rot = -facing * 0.05 * t;
        } else if (p < 0.42) {
          const t = (p - 0.16) / 0.26;
          const ease = 1 - Math.pow(1 - t, 3);
          this.smOffsetX = m.startX + (m.peakX - m.startX) * ease;
          this.smOffsetY = m.startY + (m.peakY - m.startY) * ease;
          rot = facing * m.tilt * ease;
          if (m.pattern === 'pierce_thrust') {
            scaleX = 1.13;
            scaleY = 0.91;
          } else {
            scaleX = 1.06;
            scaleY = 0.95;
          }
        } else if (p < 0.68) {
          const t = (p - 0.42) / 0.26;
          this.smOffsetX = m.peakX + (m.endX - m.peakX) * (t * 0.18);
          this.smOffsetY = m.peakY * (1 - t * 0.12);
          rot = facing * m.tilt * (1 - t * 0.3);
          const settle = Math.sin(t * Math.PI);
          scaleX = 1 + 0.05 * settle;
          scaleY = 1 - 0.05 * settle;
        } else {
          const t = (p - 0.68) / 0.32;
          const ease = 1 - Math.pow(1 - t, 2);
          this.smOffsetX = m.peakX + (m.endX - m.peakX) * (0.18 + 0.82 * ease);
          this.smOffsetY = m.peakY * 0.88 * (1 - ease);
          rot = facing * m.tilt * 0.7 * (1 - ease);
          const sq = Math.sin(t * Math.PI);
          scaleX = 1 + 0.05 * sq;
          scaleY = 1 - 0.05 * sq;
        }
        heightOffGround = Math.max(0, -this.smOffsetY);
      }

      drawX = anchorX + this.smOffsetX;
      drawY = anchorBottomY + this.smOffsetY;
      shadowX = drawX;

      this.smGhostAcc += dt;
      if (this.smGhostAcc >= m.ghostStep && this.smGhostIdx < m.ghostTints.length) {
        this.smGhostAcc = 0;
        const tint = m.ghostTints[this.smGhostIdx++];
        this.pushSwordmasterAfterimage(key, drawX, drawY, facing, rot, scaleX, scaleY, tint, m.isFinisher ? 0.24 : 0.19);
      }
    } else {
      const breath = Math.sin(this.time * 3.4);
      const sway = Math.sin(this.time * 1.7);
      this.smOffsetX += sway * 0.06;
      drawX = anchorX + this.smOffsetX + sway * 3.5;
      drawY = anchorBottomY + this.smOffsetY;
      shadowX = drawX;
      scaleY = 1 + 0.036 * breath;
      scaleX = 1 - 0.020 * breath;
      rot = Math.sin(this.time * 1.7 - 0.5) * 0.024;

      this.smIdleSparkAcc += dt;
      if (this.smIdleSparkAcc > 0.36 && this.vfx) {
        this.smIdleSparkAcc = 0;
        this.vfx.emitBossEmbers(drawX + 26, drawY - this.cssHeight * 0.16, Math.random() < 0.6 ? '#FFD000' : '#FFFFFF', 1, false);
      }
    }

    this.smLastKey = key;
    this.smLastFacing = facing;

    const poseCfg = SWORDMASTER_POSES[key] ?? SWORDMASTER_POSES.swordmaster_idle;
    let iw = 241;
    let ih = 270;
    const pixiTex = this.pixi?.ready ? this.pixi._getSpriteTex(key) || this.pixi._getSpriteTex('swordmaster_idle') : null;
    if (pixiTex) {
      iw = pixiTex.width;
      ih = pixiTex.height;
    } else {
      const img = getBattleSprite(key) || getBattleSprite('swordmaster_idle');
      if (img) {
        iw = img.naturalWidth || img.width;
        ih = img.naturalHeight || img.height;
      }
    }
    const baseHeight = this.cssHeight * poseCfg.heightRatio;
    const baseScale = baseHeight / ih;
    const drawW = iw * baseScale * scaleX;
    const drawH = ih * baseScale * scaleY;
    const footLift = ih * baseScale * poseCfg.footPad;

    return {
      key,
      facing,
      rot,
      scaleX,
      scaleY,
      drawX,
      drawY,
      drawW,
      drawH,
      footLift,
      anchorBiasX: poseCfg.anchorBiasX,
      shadowX,
      heightOffGround,
      posesTable: SWORDMASTER_POSES,
    };
  }

  drawSwordmaster(ctx, anchorX, anchorBottomY, state, dt = 0.016) {
    const pose = this.updateSwordmasterState(anchorX, anchorBottomY, dt);
    const { key, facing, rot, drawX, drawY, drawW, drawH, footLift, anchorBiasX, shadowX, heightOffGround } = pose;
    const img = getBattleSprite(key) || getBattleSprite('swordmaster_idle');
    if (!img) return;
    const fireSwordActive = (state?.skills?.fire_sword?.activeRemaining ?? 0) > 0;

    ctx.save();
    // 1. 烈焰之刃随主角位置跟随的赤金战意光环
    if (fireSwordActive) {
      const pulse = 0.85 + 0.15 * Math.sin(this.time * 12);
      const fg = ctx.createRadialGradient(drawX, drawY - drawH * 0.48, 8, drawX, drawY - drawH * 0.48, drawH * 0.72 * pulse);
      fg.addColorStop(0, 'rgba(255, 208, 0, 0.56)');
      fg.addColorStop(0.55, 'rgba(230, 0, 35, 0.40)');
      fg.addColorStop(1, 'rgba(230, 0, 35, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(drawX, drawY - drawH * 0.48, drawH * 0.72 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 动态地面接触阴影（随角色水平跟随并随起跳高度缩放）
    const shadowScale = Math.max(0.45, 1 - heightOffGround / 115);
    ctx.fillStyle = `rgba(10, 10, 14, ${(0.56 * shadowScale).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(shadowX, anchorBottomY - 2, drawW * 0.34 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. 动作红/金/曜黑残影队列
    for (const g of this.smAfterimages) {
      const gp = g.age / g.life;
      const alpha = Math.max(0, (1 - gp) * 0.55);
      if (alpha <= 0.01) continue;
      const gImg = getBattleSprite(`${g.key}_ghost_${g.tint}`) || getBattleSprite(g.key);
      if (!gImg) continue;
      const gCfg = SWORDMASTER_POSES[g.key] ?? SWORDMASTER_POSES.swordmaster_idle;
      const giw = gImg.naturalWidth || gImg.width;
      const gih = gImg.naturalHeight || gImg.height;
      const gScale = (this.cssHeight * gCfg.heightRatio) / gih;
      const gw = giw * gScale * g.sx;
      const gh = gih * gScale * g.sy;
      const gLift = gih * gScale * gCfg.footPad;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(g.x, g.y + gLift);
      ctx.rotate(g.rot);
      ctx.scale(g.facing, 1);
      ctx.drawImage(gImg, -gw * 0.5 + gCfg.anchorBiasX, -gh, gw, gh);
      ctx.restore();
    }

    // 4. 绘制当前主角姿态
    ctx.translate(drawX, drawY + footLift);
    ctx.rotate(rot);
    ctx.scale(facing, 1);
    ctx.drawImage(img, -drawW * 0.5 + anchorBiasX, -drawH, drawW, drawH);
    ctx.restore();
  }

  drawFeverVignette(ctx, w, h, dpr) {
    const pulse = 0.58 + 0.35 * Math.sin(this.time * 12);
    const thickness = Math.round(12 * dpr);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#E60023';
    ctx.lineWidth = thickness;
    ctx.strokeRect(0, 0, w, h);
    ctx.strokeStyle = '#FFD000';
    ctx.lineWidth = Math.max(2, Math.round(3.5 * dpr));
    ctx.strokeRect(2 * dpr, 2 * dpr, w - 4 * dpr, h - 4 * dpr);
    ctx.restore();
  }

  destroy() {
    this.observer?.disconnect();
    this.pixi?.destroy?.();
    this.pixi = null;
  }
}
