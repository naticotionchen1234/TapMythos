import { BigNumber } from '../core/bigNumber.js';
import { getNextArtifactCost, getArtifactUpgradeCost } from '../core/formulas.js';

export const CATEGORY_LABELS = {
  economy: '经济',
  damage: '输出',
  utility: '循环',
};

const ARTIFACT_DESCS = {
  book_of_shadows: '转生结算圣物总量 +15%/级',
  greed_cup: '所有来源金币获取 +20%/级',
  fortune_compass: '宝箱妖出现率 +1.5%/级 且掉落金币 +25%/级',
  titan_blade: '全来源伤害 +15%/级',
  berserk_gauntlet: '主角点击伤害 +25%/级',
  yokai_banner: '全体伙伴 DPS +25%/级',
  dragon_fang: '暴击伤害倍率 +30%/级',
  time_hourglass: '所有主动技能持续时间 +10%/级',
  spirit_gourd: '法力自然恢复速度 +15%/级',
  portal_scroll: '鸟居传送妖出现率 +0.8%/级',
  reaper_scythe: '关卡 Boss 血量降低 -3%/级（最高 -45%）',
  armor_hammer: '溢出溅射最大击穿怪物数 +1 只/级',
};

export const DEFAULT_ARTIFACTS = [
  { id: 'book_of_shadows', name: '暗影秘典', category: 'economy', per_level: 0.15, stat: 'relic_mult', max_level: null },
  { id: 'greed_cup', name: '贪婪圣杯', category: 'economy', per_level: 0.2, stat: 'all_gold_mult', max_level: null },
  { id: 'fortune_compass', name: '招财罗盘', category: 'economy', per_level: 0.25, stat: 'chesterson_boost', max_level: 20 },
  { id: 'titan_blade', name: '泰坦之刃', category: 'damage', per_level: 0.15, stat: 'all_dmg_mult', max_level: null },
  { id: 'berserk_gauntlet', name: '狂战护手', category: 'damage', per_level: 0.25, stat: 'tap_dmg_mult', max_level: null },
  { id: 'yokai_banner', name: '百鬼战旗', category: 'damage', per_level: 0.25, stat: 'hero_dps_mult', max_level: null },
  { id: 'dragon_fang', name: '龙牙吊坠', category: 'damage', per_level: 0.3, stat: 'crit_dmg_mult', max_level: null },
  { id: 'time_hourglass', name: '时光沙漏', category: 'utility', per_level: 0.1, stat: 'skill_duration_mult', max_level: 20 },
  { id: 'spirit_gourd', name: '聚灵葫芦', category: 'utility', per_level: 0.15, stat: 'mana_regen_mult', max_level: 20 },
  { id: 'portal_scroll', name: '破界卷轴', category: 'utility', per_level: 0.008, stat: 'portar_rate_add', max_level: 10 },
  { id: 'reaper_scythe', name: '无常镰刀', category: 'utility', per_level: -0.03, stat: 'boss_hp_reduce', max_level: 15 },
  { id: 'armor_hammer', name: '破甲重锤', category: 'utility', per_level: 1, stat: 'splash_count_add', max_level: 10 },
];

export function mergeArtifactsConfig(configArtifacts) {
  const source = Array.isArray(configArtifacts) && configArtifacts.length > 0 ? configArtifacts : DEFAULT_ARTIFACTS;
  return source.map((a) => ({
    ...a,
    desc: ARTIFACT_DESCS[a.id] ?? '',
    categoryLabel: CATEGORY_LABELS[a.category] ?? a.category,
  }));
}

export function drawRandomArtifact(state, artifactsConfig = DEFAULT_ARTIFACTS, rng = Math.random) {
  if (!state.artifacts) state.artifacts = {};
  const unowned = artifactsConfig.filter((a) => !(state.artifacts[a.id] > 0));
  if (unowned.length === 0) {
    return { ok: false, reason: 'all_owned', artifact: null, cost: BigNumber.ZERO };
  }
  const ownedCount = artifactsConfig.length - unowned.length;
  const cost = getNextArtifactCost(ownedCount);
  if (state.relics.lt(cost)) {
    return { ok: false, reason: 'insufficient_relics', artifact: null, cost };
  }
  state.relics = state.relics.sub(cost);
  if (state.relics.isNegative()) state.relics = BigNumber.ZERO;
  const pickIdx = Math.min(unowned.length - 1, Math.floor(rng() * unowned.length));
  const picked = unowned[pickIdx];
  state.artifacts[picked.id] = 1;
  return { ok: true, artifact: picked, cost };
}

export function upgradeOwnedArtifact(state, artifactConfig, buyMode = 'x1') {
  const curLv = state.artifacts?.[artifactConfig?.id] ?? 0;
  if (!artifactConfig || curLv <= 0) {
    return { ok: false, reason: 'not_owned', levels: 0, cost: BigNumber.ZERO };
  }
  const info = getArtifactUpgradeCost(artifactConfig, curLv, buyMode, state.relics);
  if (info.isMaxed || !info.canAfford || info.levels <= 0) {
    return { ok: false, reason: info.isMaxed ? 'maxed' : 'insufficient_relics', levels: 0, cost: info.cost };
  }
  state.relics = state.relics.sub(info.cost);
  if (state.relics.isNegative()) state.relics = BigNumber.ZERO;
  state.artifacts[artifactConfig.id] = curLv + info.levels;
  return { ok: true, levels: info.levels, cost: info.cost, newLevel: curLv + info.levels };
}

export function formatArtifactBonus(artifact, level) {
  const lv = Math.max(0, Math.floor(level));
  if (lv <= 0 || !artifact) return '未激活';
  if (artifact.id === 'fortune_compass') {
    return `率+${(lv * 1.5).toFixed(1)}% / 金+${lv * 25}%`;
  }
  if (artifact.id === 'portal_scroll') {
    return `出现率+${(lv * 0.8).toFixed(1)}%`;
  }
  if (artifact.id === 'reaper_scythe') {
    return `Boss血量-${Math.min(45, lv * 3)}%`;
  }
  if (artifact.id === 'armor_hammer') {
    return `溅射+${lv}只`;
  }
  return `+${Math.round(lv * artifact.per_level * 100)}%`;
}

