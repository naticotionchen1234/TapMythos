import { BigNumber } from '../core/bigNumber.js';

/**
 * 第 5 步极简 3 槽装备掉落与自动分解系统
 * 严格对齐 docs/01_狂点巨神录_手机竖屏详细游戏策划案.md：
 * - 槽位：武器（斩妖刃，全伤/点击）/ 头饰（浪人笠，伙伴总 DPS）/ 护符（勾玉符，全金币/暴击率）
 * - 品质：普通白(1.0x) / 稀有蓝(1.8x) / 史诗紫(3.5x) / 传说橙(7.5x)
 * - 掉落：逢 5/0 关大 Boss 首次必掉，后续 35% 概率在画布地面掉落发光装备球
 * - v3.3 强化：消耗金币强化已穿戴装备（上限 +30，费用随强化等级与当前关卡增长）
 */

export const MAX_EQUIP_ENHANCE = 30;

export const EQUIP_SLOTS = [
  { key: 'weapon', name: '武器 · 斩妖刃', statHint: '全伤害 / 点击伤害', iconKey: 'weapon' },
  { key: 'head', name: '头饰 · 浪人笠', statHint: '伙伴总 DPS', iconKey: 'head' },
  { key: 'charm', name: '护符 · 勾玉符', statHint: '全金币 / 暴击率', iconKey: 'charm' },
];

export const EQUIP_RARITIES = [
  { key: 'common', label: '普通', mult: 1.0, weight: 52, salvageBase: 1, color: '#8A8174' },
  { key: 'rare', label: '稀有', mult: 1.8, weight: 30, salvageBase: 2, color: '#2E8B8B' },
  { key: 'epic', label: '史诗', mult: 3.5, weight: 14, salvageBase: 4, color: '#6C3B9E' },
  { key: 'legendary', label: '传说', mult: 7.5, weight: 4, salvageBase: 8, color: '#D98E00' },
];

const RARITY_BY_KEY = new Map(EQUIP_RARITIES.map((r) => [r.key, r]));
const ENHANCE_RARITY_BASE = {
  common: 14,
  rare: 22,
  epic: 36,
  legendary: 58,
};

const ITEM_NAMES = {
  weapon: {
    common: ['竹纹斩妖刃', '青钢打刀', '松烟浪人刀'],
    rare: ['寒玉太刀', '沧浪斩铁剑', '赤纹居合刃'],
    epic: ['鬼切修罗刃', '紫电妖刀', '业火名刀'],
    legendary: ['天丛云神锋', '八荒弑神刃', '墨渊龙吟剑'],
  },
  head: {
    common: ['青竹浪人笠', '旧麻斗笠', '松风编笠'],
    rare: ['玄铁阵笠', '苍玉护额笠', '狐火竹笠'],
    epic: ['幽冥鬼面笠', '绯樱武将盔', '玄武镇岳笠'],
    legendary: ['修罗皇金冠', '天狗神羽笠', '太古墨龙冕'],
  },
  charm: {
    common: ['木刻勾玉符', '素绳平安符', '竹节灵玉'],
    rare: ['苍玉镇魂勾', '碧波招财佩', '赤绳辟邪符'],
    epic: ['紫晶妖狐玉', '阴阳八卦符', '绯月神乐铃'],
    legendary: ['八咫镜勾玉', '九尾天命佩', '混沌创世符'],
  },
};

function pickWeightedRarity(rng = Math.random) {
  const totalWeight = EQUIP_RARITIES.reduce((s, r) => s + r.weight, 0);
  let roll = rng() * totalWeight;
  for (const r of EQUIP_RARITIES) {
    if (roll < r.weight) return r;
    roll -= r.weight;
  }
  return EQUIP_RARITIES[0];
}

function formatEquipSummary(slotKey, stats) {
  if (slotKey === 'weapon') {
    return `全伤 ×${stats.allDmgMult.toFixed(2)} · 点击 ×${stats.tapDmgMult.toFixed(2)}`;
  }
  if (slotKey === 'head') {
    return `伙伴总 DPS ×${stats.heroDpsMult.toFixed(2)}`;
  }
  return `全金币 ×${stats.allGoldMult.toFixed(2)} · 暴击 +${(stats.critChanceAdd * 100).toFixed(1)}%`;
}

export function getEffectiveEquipmentStats(item) {
  if (!item) {
    return {
      enhanceLevel: 0,
      allDmgMult: 1,
      tapDmgMult: 1,
      heroDpsMult: 1,
      allGoldMult: 1,
      critChanceAdd: 0,
      score: 0,
      summaryText: '',
    };
  }
  const enh = Math.max(0, Math.floor(item.enhanceLevel ?? 0));
  const scale = 1 + enh * 0.25;
  const baseAllDmg = item.baseAllDmgMult ?? item.allDmgMult ?? 1;
  const baseTapDmg = item.baseTapDmgMult ?? item.tapDmgMult ?? 1;
  const baseHeroDps = item.baseHeroDpsMult ?? item.heroDpsMult ?? 1;
  const baseAllGold = item.baseAllGoldMult ?? item.allGoldMult ?? 1;
  const baseCrit = item.baseCritChanceAdd ?? item.critChanceAdd ?? 0;
  const baseScore = item.baseScore ?? item.score ?? 0;

  const allDmgMult = Number((1 + (baseAllDmg - 1) * scale).toFixed(2));
  const tapDmgMult = Number((1 + (baseTapDmg - 1) * scale).toFixed(2));
  const heroDpsMult = Number((1 + (baseHeroDps - 1) * scale).toFixed(2));
  const allGoldMult = Number((1 + (baseAllGold - 1) * scale).toFixed(2));
  const critChanceAdd = Number(Math.min(0.28, baseCrit + enh * 0.005).toFixed(3));
  const score = Math.round(baseScore * scale);
  const summaryText = formatEquipSummary(item.slot, {
    allDmgMult,
    tapDmgMult,
    heroDpsMult,
    allGoldMult,
    critChanceAdd,
  });

  return {
    enhanceLevel: enh,
    allDmgMult,
    tapDmgMult,
    heroDpsMult,
    allGoldMult,
    critChanceAdd,
    score,
    summaryText,
  };
}

export function getEquipmentEnhanceCost(item, stage = 1) {
  if (!item) {
    return { cost: BigNumber.ZERO, isMaxed: false, nextLevel: 1 };
  }
  const enhLv = Math.max(0, Math.floor(item.enhanceLevel ?? 0));
  if (enhLv >= MAX_EQUIP_ENHANCE) {
    return { cost: BigNumber.ZERO, isMaxed: true, nextLevel: MAX_EQUIP_ENHANCE };
  }
  const rarityBase = ENHANCE_RARITY_BASE[item.rarity] ?? 60;
  const cost = BigNumber.from(rarityBase)
    .mul(BigNumber.from(1.55).pow(enhLv))
    .mul(BigNumber.from(1.34).pow(Math.max(0, Math.floor(stage) - 1)))
    .ceil();
  return { cost, isMaxed: false, nextLevel: enhLv + 1 };
}

export function enhanceEquippedItem(state, slotKey, stage = 1) {
  const item = state?.equipment?.[slotKey] ?? null;
  if (!item) return { ok: false, reason: 'empty_slot' };

  const info = getEquipmentEnhanceCost(item, stage);
  if (info.isMaxed) return { ok: false, reason: 'maxed' };
  if (BigNumber.from(state.gold).lt(info.cost)) {
    return { ok: false, reason: 'no_gold', cost: info.cost };
  }

  state.gold = BigNumber.from(state.gold).sub(info.cost);
  if (state.gold.isNegative()) state.gold = BigNumber.ZERO;

  // 兼容旧存档：首次强化前固化基础词条快照
  if (item.baseAllDmgMult === undefined) item.baseAllDmgMult = item.allDmgMult ?? 1;
  if (item.baseTapDmgMult === undefined) item.baseTapDmgMult = item.tapDmgMult ?? 1;
  if (item.baseHeroDpsMult === undefined) item.baseHeroDpsMult = item.heroDpsMult ?? 1;
  if (item.baseAllGoldMult === undefined) item.baseAllGoldMult = item.allGoldMult ?? 1;
  if (item.baseCritChanceAdd === undefined) item.baseCritChanceAdd = item.critChanceAdd ?? 0;
  if (item.baseScore === undefined) item.baseScore = item.score ?? 0;

  item.enhanceLevel = Math.max(0, Math.floor(item.enhanceLevel ?? 0)) + 1;
  const eff = getEffectiveEquipmentStats(item);
  item.allDmgMult = eff.allDmgMult;
  item.tapDmgMult = eff.tapDmgMult;
  item.heroDpsMult = eff.heroDpsMult;
  item.allGoldMult = eff.allGoldMult;
  item.critChanceAdd = eff.critChanceAdd;
  item.score = eff.score;
  item.summaryText = eff.summaryText;

  return { ok: true, item, cost: info.cost, newLevel: item.enhanceLevel };
}

export function rollEquipmentDrop(stage, rng = Math.random, forcedSlot = null, forcedRarityKey = null) {
  const safeStage = Math.max(5, Math.floor(stage));
  const slotObj = forcedSlot
    ? EQUIP_SLOTS.find((s) => s.key === forcedSlot) ?? EQUIP_SLOTS[0]
    : EQUIP_SLOTS[Math.min(EQUIP_SLOTS.length - 1, Math.floor(rng() * EQUIP_SLOTS.length))];
  const rarity = forcedRarityKey && RARITY_BY_KEY.has(forcedRarityKey)
    ? RARITY_BY_KEY.get(forcedRarityKey)
    : pickWeightedRarity(rng);

  const namePool = ITEM_NAMES[slotObj.key][rarity.key];
  const name = namePool[Math.min(namePool.length - 1, Math.floor(rng() * namePool.length))];

  const stageScale = 1 + (safeStage - 1) * 0.08;
  const power = rarity.mult * stageScale;

  let allDmgMult = 1;
  let tapDmgMult = 1;
  let heroDpsMult = 1;
  let allGoldMult = 1;
  let critChanceAdd = 0;

  if (slotObj.key === 'weapon') {
    allDmgMult = Number((1 + 0.35 * power).toFixed(2));
    tapDmgMult = Number((1 + 0.45 * power).toFixed(2));
  } else if (slotObj.key === 'head') {
    heroDpsMult = Number((1 + 0.65 * power).toFixed(2));
  } else {
    allGoldMult = Number((1 + 0.40 * power).toFixed(2));
    critChanceAdd = Number(Math.min(0.20, 0.015 * rarity.mult + safeStage * 0.0008).toFixed(3));
  }

  const summaryText = formatEquipSummary(slotObj.key, {
    allDmgMult,
    tapDmgMult,
    heroDpsMult,
    allGoldMult,
    critChanceAdd,
  });
  const salvageRelics = Math.max(1, Math.floor(rarity.salvageBase * (1 + Math.floor(safeStage / 10) * 0.5)));
  const score = Math.round(power * 100);

  return {
    id: `${slotObj.key}_${safeStage}_${Math.floor(rng() * 1e6)}`,
    slot: slotObj.key,
    slotLabel: slotObj.name,
    rarity: rarity.key,
    rarityLabel: rarity.label,
    rarityColor: rarity.color,
    name,
    stage: safeStage,
    enhanceLevel: 0,
    baseAllDmgMult: allDmgMult,
    baseTapDmgMult: tapDmgMult,
    baseHeroDpsMult: heroDpsMult,
    baseAllGoldMult: allGoldMult,
    baseCritChanceAdd: critChanceAdd,
    baseScore: score,
    allDmgMult,
    tapDmgMult,
    heroDpsMult,
    allGoldMult,
    critChanceAdd,
    score,
    salvageRelics,
    summaryText,
  };
}

export function shouldDropMajorBossEquipment(state, clearedStage, rng = Math.random) {
  if (clearedStage < 5 || clearedStage % 5 !== 0) return false;
  if (!state.firstMajorBossDropClaimed) state.firstMajorBossDropClaimed = {};
  if (!state.firstMajorBossDropClaimed[clearedStage]) {
    state.firstMajorBossDropClaimed[clearedStage] = true;
    return true;
  }
  return rng() < 0.35;
}

export function rollStageMajorBossDrop(state, clearedStage, rng = Math.random) {
  const stageNum = Math.floor(clearedStage);
  let forcedSlot = null;
  let forcedRarityKey = null;

  if (stageNum === 5 && !state?.equipment?.weapon) {
    forcedSlot = 'weapon';
  } else if (stageNum === 10 && !state?.equipment?.charm) {
    forcedSlot = 'charm';
  } else if (stageNum === 15 && !state?.equipment?.head) {
    forcedSlot = 'head';
  } else if (stageNum === 25 && (!state?.equipment?.weapon || state.equipment.weapon.rarity === 'common')) {
    forcedSlot = 'weapon';
    const rolled = pickWeightedRarity(rng);
    forcedRarityKey = rolled.key === 'common' ? 'rare' : rolled.key;
  }

  return rollEquipmentDrop(stageNum, rng, forcedSlot, forcedRarityKey);
}

export function equipItemAndSalvageOld(state, newItem) {
  if (!state?.equipment || !newItem) {
    return { replaced: null, salvagedRelics: 0 };
  }
  const prev = state.equipment[newItem.slot] ?? null;
  state.equipment[newItem.slot] = newItem;
  let salvagedRelics = 0;
  if (prev) {
    salvagedRelics = Math.max(1, prev.salvageRelics ?? 1);
    state.relics = state.relics.add(salvagedRelics);
    state.totalRelicsEarned = state.totalRelicsEarned.add(salvagedRelics);
  }
  return { replaced: prev, salvagedRelics };
}

export function salvageEquipmentItem(state, item) {
  if (!item) return 0;
  const gain = Math.max(1, item.salvageRelics ?? 1);
  state.relics = state.relics.add(gain);
  state.totalRelicsEarned = state.totalRelicsEarned.add(gain);
  return gain;
}
