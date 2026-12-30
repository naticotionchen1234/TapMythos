import { BigNumber } from './bigNumber.js';
import { getMonsterHp, computeMultipliers } from './formulas.js';
import { DEFAULT_SKILLS, syncSkillUnlocks } from '../data/skills.js';
import { DEFAULT_HEROES } from '../data/heroes.js';
import { DEFAULT_TALENT_PATHS, syncTalentPoints } from '../data/talents.js';
import { createMonsterForState, DEFAULT_STAGE_THEMES } from '../data/stages.js';

export const SAVE_STORAGE_KEY = 'tap_mythos_save_v1';
const SAVE_SCHEMA_VERSION = 1;

function encodeBase64Utf8(str) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function decodeBase64Utf8(b64) {
  const clean = String(b64 || '').trim().replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(clean, 'base64').toString('utf8');
  }
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function serializeState(state) {
  const skillsOut = {};
  for (const [id, s] of Object.entries(state.skills ?? {})) {
    skillsOut[id] = {
      level: Math.max(0, Math.floor(s?.level ?? 0)),
      activeRemaining: Math.max(0, Number(s?.activeRemaining ?? 0)),
      activeTotal: Math.max(0, Number(s?.activeTotal ?? 0)),
      cooldownRemaining: Math.max(0, Number(s?.cooldownRemaining ?? 0)),
      cooldownTotal: Math.max(0, Number(s?.cooldownTotal ?? 0)),
      fromFairy: Boolean(s?.fromFairy),
    };
  }

  return {
    v: SAVE_SCHEMA_VERSION,
    savedAt: Date.now(),
    stage: Math.max(1, Math.floor(state.stage ?? 1)),
    highestStage: Math.max(1, Math.floor(state.highestStage ?? 1)),
    wave: Math.max(1, Math.floor(state.wave ?? 1)),
    bossFailed: Boolean(state.bossFailed),
    gold: BigNumber.from(state.gold).toJSON(),
    relics: BigNumber.from(state.relics).toJSON(),
    totalRelicsEarned: BigNumber.from(state.totalRelicsEarned).toJSON(),
    prestigeCount: Math.max(0, Math.floor(state.prestigeCount ?? 0)),
    swordmasterLevel: Math.max(1, Math.floor(state.swordmasterLevel ?? 1)),
    mana: Math.max(0, Number(state.mana ?? 100)),
    pet: {
      unlocked: Boolean(state.pet?.unlocked),
      tapCounter: Math.max(0, Math.floor(state.pet?.tapCounter ?? 0)),
    },
    skills: skillsOut,
    heroes: { ...(state.heroes ?? {}) },
    heroStars: { ...(state.heroStars ?? {}) },
    artifacts: { ...(state.artifacts ?? {}) },
    equipment: {
      weapon: state.equipment?.weapon ?? null,
      head: state.equipment?.head ?? null,
      charm: state.equipment?.charm ?? null,
    },
    pendingEquipmentDrop: state.pendingEquipmentDrop ?? null,
    firstMajorBossDropClaimed: { ...(state.firstMajorBossDropClaimed ?? {}) },
    talentPointsTotal: Math.max(0, Math.floor(state.talentPointsTotal ?? 0)),
    talentPointsSpent: Math.max(0, Math.floor(state.talentPointsSpent ?? 0)),
    talents: { ...(state.talents ?? {}) },
    settings: {
      muted: Boolean(state.settings?.muted),
      numberFormat: state.settings?.numberFormat === 'scientific' ? 'scientific' : 'suffix',
      ads: {
        enabled: state.settings?.ads?.enabled !== false,
        bossRevive: state.settings?.ads?.bossRevive !== false,
        rewardDouble: state.settings?.ads?.rewardDouble !== false,
        manaRefill: state.settings?.ads?.manaRefill !== false,
      },
    },
    ui: {
      hasTapped: Boolean(state.ui?.hasTapped),
      tutorialStep: Math.max(0, Math.min(3, Math.floor(state.ui?.tutorialStep ?? 0))),
    },
    stats: {
      totalTaps: Math.max(0, Math.floor(state.stats?.totalTaps ?? 0)),
      totalKills: Math.max(0, Math.floor(state.stats?.totalKills ?? 0)),
      lastSaveTime: Date.now(),
    },
  };
}

export function deserializeState(raw, config = null, data = {}) {
  if (!raw || typeof raw !== 'object' || raw.v !== SAVE_SCHEMA_VERSION) {
    return null;
  }
  const fresh = createInitialState(config);
  const stage = Math.max(1, Math.floor(Number(raw.stage) || 1));
  const highestStage = Math.max(stage, Math.floor(Number(raw.highestStage) || stage));
  const monstersPerStage = config?.balance?.monsters_per_stage ?? 5;

  fresh.stage = stage;
  fresh.highestStage = highestStage;
  fresh.wave = Math.max(1, Math.min(monstersPerStage, Math.floor(Number(raw.wave) || 1)));
  fresh.isBoss = false;
  fresh.isMajorBoss = false;
  fresh.bossFailed = Boolean(raw.bossFailed);
  fresh.gold = BigNumber.fromJSON(raw.gold);
  fresh.relics = BigNumber.fromJSON(raw.relics);
  fresh.totalRelicsEarned = BigNumber.fromJSON(raw.totalRelicsEarned);
  if (fresh.gold.isNegative()) fresh.gold = BigNumber.ZERO;
  if (fresh.relics.isNegative()) fresh.relics = BigNumber.ZERO;

  fresh.prestigeCount = Math.max(0, Math.floor(Number(raw.prestigeCount) || 0));
  fresh.swordmasterLevel = Math.max(1, Math.floor(Number(raw.swordmasterLevel) || 1));

  if (raw.skills && typeof raw.skills === 'object') {
    for (const id of Object.keys(fresh.skills)) {
      const s = raw.skills[id];
      if (!s || typeof s !== 'object') continue;
      fresh.skills[id] = {
        level: Math.max(0, Math.floor(Number(s.level) || 0)),
        activeRemaining: Math.max(0, Number(s.activeRemaining) || 0),
        activeTotal: Math.max(0, Number(s.activeTotal) || 0),
        cooldownRemaining: Math.max(0, Number(s.cooldownRemaining) || 0),
        cooldownTotal: Math.max(0, Number(s.cooldownTotal) || 0),
        fromFairy: Boolean(s.fromFairy),
      };
    }
  }
  syncSkillUnlocks(fresh, data.skills ?? config?.skills ?? DEFAULT_SKILLS);

  if (raw.heroes && typeof raw.heroes === 'object') {
    for (const id of Object.keys(fresh.heroes)) {
      fresh.heroes[id] = Math.max(0, Math.floor(Number(raw.heroes[id]) || 0));
    }
  }

  if (raw.heroStars && typeof raw.heroStars === 'object') {
    for (const id of Object.keys(fresh.heroStars)) {
      fresh.heroStars[id] = Math.max(0, Math.min(5, Math.floor(Number(raw.heroStars[id]) || 0)));
    }
  }

  fresh.artifacts = {};
  if (raw.artifacts && typeof raw.artifacts === 'object') {
    for (const [id, lv] of Object.entries(raw.artifacts)) {
      const num = Math.max(0, Math.floor(Number(lv) || 0));
      if (num > 0) fresh.artifacts[id] = num;
    }
  }

  if (raw.equipment && typeof raw.equipment === 'object') {
    for (const slot of ['weapon', 'head', 'charm']) {
      const it = raw.equipment[slot];
      fresh.equipment[slot] = it && typeof it === 'object' && it.slot === slot ? it : null;
    }
  }
  fresh.pendingEquipmentDrop =
    raw.pendingEquipmentDrop && typeof raw.pendingEquipmentDrop === 'object' && raw.pendingEquipmentDrop.slot
      ? raw.pendingEquipmentDrop
      : null;

  fresh.firstMajorBossDropClaimed =
    raw.firstMajorBossDropClaimed && typeof raw.firstMajorBossDropClaimed === 'object'
      ? { ...raw.firstMajorBossDropClaimed }
      : {};

  if (raw.talents && typeof raw.talents === 'object') {
    for (const key of Object.keys(fresh.talents)) {
      fresh.talents[key] = Math.max(0, Math.floor(Number(raw.talents[key]) || 0));
    }
  }
  fresh.talentPointsTotal = Math.max(0, Math.floor(Number(raw.talentPointsTotal) || 0));
  syncTalentPoints(fresh);
  let spentSum = 0;
  for (const v of Object.values(fresh.talents)) spentSum += v;
  fresh.talentPointsSpent = Math.min(fresh.talentPointsTotal, spentSum);

  fresh.pet.unlocked = Boolean(raw.pet?.unlocked) || highestStage > (config?.balance?.pet_fluffer?.unlock_stage ?? 3);
  fresh.pet.tapCounter = Math.max(0, Math.min(20, Math.floor(Number(raw.pet?.tapCounter) || 0)));

  if (raw.settings && typeof raw.settings === 'object') {
    fresh.settings.muted = Boolean(raw.settings.muted);
    fresh.settings.numberFormat = raw.settings.numberFormat === 'scientific' ? 'scientific' : 'suffix';
    if (raw.settings.ads && typeof raw.settings.ads === 'object') {
      fresh.settings.ads = {
        enabled: raw.settings.ads.enabled !== false,
        bossRevive: raw.settings.ads.bossRevive !== false,
        rewardDouble: raw.settings.ads.rewardDouble !== false,
        manaRefill: raw.settings.ads.manaRefill !== false,
      };
    }
  }
  if (raw.stats && typeof raw.stats === 'object') {
    fresh.stats.totalTaps = Math.max(0, Math.floor(Number(raw.stats.totalTaps) || 0));
    fresh.stats.totalKills = Math.max(0, Math.floor(Number(raw.stats.totalKills) || 0));
    fresh.stats.lastSaveTime = Number(raw.stats.lastSaveTime || raw.savedAt) || Date.now();
  }
  fresh.ui.hasTapped = Boolean(raw.ui?.hasTapped) || fresh.stats.totalTaps > 0;
  if (raw.ui && raw.ui.tutorialStep !== undefined) {
    fresh.ui.tutorialStep = Math.max(0, Math.min(3, Math.floor(Number(raw.ui.tutorialStep) || 0)));
  } else {
    fresh.ui.tutorialStep = fresh.stats.totalTaps > 0 || fresh.swordmasterLevel > 1 || fresh.stage > 1 ? 3 : 0;
  }

  const mults = computeMultipliers(fresh, data, config);
  fresh.maxMana = mults.manaMax;
  fresh.manaRegen = mults.manaRegen;
  fresh.skillManaReduce = mults.skillManaReduce ?? 0;
  fresh.mana = Math.max(0, Math.min(fresh.maxMana, Number(raw.mana ?? fresh.maxMana)));

  fresh.monster = createMonsterForState(fresh, mults, config, data.themes ?? DEFAULT_STAGE_THEMES);

  return { state: fresh, savedAt: Number(raw.savedAt || raw.stats?.lastSaveTime) || Date.now() };
}

export function createInitialState(config = null) {
  const balance = config?.balance ?? {};
  const manaMax = balance.base_mana_max ?? 100;
  const manaRegen = balance.base_mana_regen_per_sec ?? 1.6;
  const bossTimer = balance.boss_timer_seconds ?? 30;
  const comboTarget = balance.fever?.combo_target ?? 50;
  const initialMonsterHp = getMonsterHp(1, false, false, balance);

  const skillDefs = config?.skills ?? DEFAULT_SKILLS;
  const skills = {};
  for (const skill of skillDefs) {
    skills[skill.id] = {
      level: 0,
      activeRemaining: 0,
      activeTotal: 0,
      cooldownRemaining: 0,
      cooldownTotal: 0,
      fromFairy: false,
    };
  }

  const heroDefs = config?.heroes ?? DEFAULT_HEROES;
  const heroes = {};
  const heroStars = {};
  for (const hero of heroDefs) {
    heroes[hero.id] = 0;
    heroStars[hero.id] = 0;
  }

  const talents = {};
  const talentPaths = config?.talents ?? null;
  if (talentPaths) {
    for (const nodes of Object.values(talentPaths)) {
      for (const node of nodes) {
        talents[node.id] = 0;
      }
    }
  } else {
    for (const path of DEFAULT_TALENT_PATHS) {
      for (const node of path.nodes) {
        talents[node.id] = 0;
      }
    }
  }

  return {
    stage: 1,
    highestStage: 1,
    wave: 1,
    isBoss: false,
    isMajorBoss: false,
    bossFailed: false,
    failedBossSnapshot: null,
    bossTimer,
    bossMaxTimer: bossTimer,

    monster: {
      name: '青林小鬼',
      type: 'normal',
      spriteKey: 'mob_c1_pine_goblin',
      hp: initialMonsterHp,
      maxHp: initialMonsterHp,
    },

    fairy: {
      active: false,
      x: -40,
      y: 78,
      baseY: 78,
      vx: 36,
      age: 0,
      duration: 12,
      nextSpawnIn: 68,
    },

    gold: BigNumber.ZERO,
    relics: BigNumber.ZERO,
    totalRelicsEarned: BigNumber.ZERO,
    prestigeCount: 0,

    swordmasterLevel: 1,
    mana: manaMax,
    maxMana: manaMax,
    manaRegen,
    skillManaReduce: 0,

    fever: {
      charge: 0,
      combo: 0,
      energy: 0,
      comboTarget,
      active: false,
      remaining: 0,
      recentTapTimestamps: [],
      lastTapTime: 0,
    },

    pet: {
      unlocked: false,
      tapCounter: 0,
    },

    skills,
    heroes,
    heroStars,
    artifacts: {},

    equipment: {
      weapon: null,
      head: null,
      charm: null,
    },
    pendingEquipmentDrop: null,
    firstMajorBossDropClaimed: {},

    talentPointsTotal: 0,
    talentPointsSpent: 0,
    talents,

    ui: {
      activeTab: 'hero',
      buyMode: 'x1',
      settingsOpen: false,
      hasTapped: false,
      tutorialStep: 0,
    },

    settings: {
      muted: false,
      numberFormat: 'suffix',
      ads: {
        enabled: true,
        bossRevive: true,
        rewardDouble: true,
        manaRefill: true,
      },
    },

    stats: {
      totalTaps: 0,
      totalKills: 0,
      lastSaveTime: Date.now(),
    },
  };
}

/**
 * 轻量响应式状态容器（支持 localStorage 自动存档与 Base64 存档码导入导出）
 */
export class GameStore {
  constructor(config = null, data = {}) {
    this.config = config;
    this.data = data;
    this.state = createInitialState(config);
    this.listeners = new Set();
  }

  getState() {
    return this.state;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(reason = 'update') {
    for (const listener of this.listeners) {
      listener(this.state, reason);
    }
  }

  setActiveTab(tabId) {
    const valid = ['hero', 'heroes', 'artifacts', 'equipment', 'talents'];
    if (!valid.includes(tabId) || this.state.ui.activeTab === tabId) return;
    this.state.ui.activeTab = tabId;
    this.notify('tab');
  }

  setBuyMode(mode) {
    const valid = ['x1', 'x10', 'max'];
    if (!valid.includes(mode) || this.state.ui.buyMode === mode) return;
    this.state.ui.buyMode = mode;
    this.notify('buyMode');
  }

  toggleSettings(forceOpen) {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !this.state.ui.settingsOpen;
    if (this.state.ui.settingsOpen === next) return;
    this.state.ui.settingsOpen = next;
    this.notify('settings');
  }

  toggleMute() {
    this.state.settings.muted = !this.state.settings.muted;
    this.notify('mute');
  }

  toggleNumberFormat() {
    this.state.settings.numberFormat =
      this.state.settings.numberFormat === 'suffix' ? 'scientific' : 'suffix';
    this.notify('format');
  }

  toggleAdSetting(key) {
    const valid = ['enabled', 'bossRevive', 'rewardDouble', 'manaRefill'];
    if (!valid.includes(key)) return false;
    if (!this.state.settings.ads || typeof this.state.settings.ads !== 'object') {
      this.state.settings.ads = {
        enabled: true,
        bossRevive: true,
        rewardDouble: true,
        manaRefill: true,
      };
    }
    this.state.settings.ads[key] = this.state.settings.ads[key] === false;
    this.notify('ads');
    return this.state.settings.ads[key];
  }

  saveToStorage() {
    if (typeof localStorage === 'undefined') return false;
    try {
      const payload = serializeState(this.state);
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      this.state.stats.lastSaveTime = payload.savedAt;
      return true;
    } catch (err) {
      console.warn('保存存档失败：', err);
      return false;
    }
  }

  loadFromStorage() {
    if (typeof localStorage === 'undefined') return { loaded: false, offlineSeconds: 0 };
    try {
      const text = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!text) return { loaded: false, offlineSeconds: 0 };
      const parsed = JSON.parse(text);
      const restored = deserializeState(parsed, this.config, this.data);
      if (!restored) return { loaded: false, offlineSeconds: 0 };
      this.state = restored.state;
      const offlineSeconds = Math.max(0, (Date.now() - restored.savedAt) / 1000);
      return { loaded: true, offlineSeconds };
    } catch (err) {
      console.warn('读取存档失败：', err);
      return { loaded: false, offlineSeconds: 0 };
    }
  }

  exportSaveBase64() {
    const payload = serializeState(this.state);
    return encodeBase64Utf8(JSON.stringify(payload));
  }

  importSaveBase64(code) {
    try {
      const trimmed = String(code || '').trim();
      if (!trimmed) return { ok: false, error: '存档码为空' };
      const jsonText = decodeBase64Utf8(trimmed);
      const parsed = JSON.parse(jsonText);
      const restored = deserializeState(parsed, this.config, this.data);
      if (!restored) return { ok: false, error: '存档格式无效或版本不兼容' };
      this.state = restored.state;
      this.saveToStorage();
      this.notify('load');
      return { ok: true };
    } catch {
      return { ok: false, error: '存档码损坏，无法解析' };
    }
  }

  resetProgress() {
    this.state = createInitialState(this.config);
    const mults = computeMultipliers(this.state, this.data, this.config);
    this.state.monster = createMonsterForState(this.state, mults, this.config, this.data.themes ?? DEFAULT_STAGE_THEMES, () => 0.99);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(SAVE_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    this.saveToStorage();
    this.notify('reset');
  }
}

