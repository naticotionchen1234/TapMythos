/**
 * 第 5 步极简 3 槽装备掉落与自动分解系统
 * 严格对齐 docs/01_狂点巨神录_手机竖屏详细游戏策划案.md：
 * - 槽位：武器（斩妖刃，全伤/点击）/ 头饰（浪人笠，伙伴总 DPS）/ 护符（勾玉符，全金币/暴击率）
 * - 品质：普通白(1.0x) / 稀有蓝(1.8x) / 史诗紫(3.5x) / 传说橙(7.5x)
 * - 掉落：逢 5/0 关大 Boss 首次必掉，后续 35% 概率在画布地面掉落发光装备球
 */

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
  let summaryText = '';

  if (slotObj.key === 'weapon') {
    allDmgMult = Number((1 + 0.35 * power).toFixed(2));
    tapDmgMult = Number((1 + 0.45 * power).toFixed(2));
    summaryText = `全伤 ×${allDmgMult.toFixed(2)} · 点击 ×${tapDmgMult.toFixed(2)}`;
  } else if (slotObj.key === 'head') {
    heroDpsMult = Number((1 + 0.65 * power).toFixed(2));
    summaryText = `伙伴总 DPS ×${heroDpsMult.toFixed(2)}`;
  } else {
    allGoldMult = Number((1 + 0.40 * power).toFixed(2));
    critChanceAdd = Number(Math.min(0.20, 0.015 * rarity.mult + safeStage * 0.0008).toFixed(3));
    summaryText = `全金币 ×${allGoldMult.toFixed(2)} · 暴击 +${(critChanceAdd * 100).toFixed(1)}%`;
  }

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
