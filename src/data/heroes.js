export const MAX_HERO_STAR = 5;

export const ROLE_LABELS = {
  melee: '近战',
  ranged: '远程',
  magic: '法术',
  all: '全能',
};

const MILESTONE_LABELS = {
  self_x2: '自身×2',
  self_x3: '自身×3',
  self_x4: '自身×4',
  all_dmg_15pct: '全伤+15%',
  all_dmg_20pct: '全伤+20%',
  all_dmg_25pct: '全伤+25%',
  all_dmg_40pct: '全伤+40%',
  all_dmg_x2: '全伤×2',
  tap_inherit_1pct: '点击继承DPS+1%',
  tap_inherit_1_5pct: '点击继承DPS+1.5%',
  tap_inherit_2pct: '点击继承DPS+2%',
  tap_inherit_3pct: '点击继承DPS+3%',
  crit_chance_2pct: '暴击率+2%',
  crit_chance_3pct: '暴击率+3%',
  all_gold_20pct: '全金币+20%',
  tap_dmg_25pct: '点击+25%',
  crit_dmg_30pct: '暴伤+30%',
  crit_dmg_50pct: '暴伤+50%',
  hero_dps_25pct: '伙伴DPS+25%',
  hero_dps_35pct: '伙伴DPS+35%',
  skill_cd_minus_5pct: '技能耗蓝-10%',
  boss_dmg_25pct: '头目伤+25%',
  chesterson_gold_40pct: '宝箱金+40%',
  mana_max_plus_20: '法力上限+20',
};

export const DEFAULT_HEROES = [
  {
    id: 1,
    name: '游方剑徒',
    role: 'melee',
    base_cost: 6,
    base_dps: 1.5,
    milestones: { 25: 'self_x2', 50: 'all_dmg_15pct', 100: 'tap_inherit_1pct', 200: 'self_x4' },
    skill: { name: '居合三连闪', desc: '每5.5s三连居合斩击', intervalSec: 5.5, dmgMult: 3.2, vfxKind: 'iaido_triple', color: '#FFD000', tag: '居合闪!' },
  },
  {
    id: 2,
    name: '神社巫女',
    role: 'ranged',
    base_cost: 100,
    base_dps: 16,
    milestones: { 25: 'self_x2', 50: 'crit_chance_2pct', 100: 'all_gold_20pct', 200: 'self_x4' },
    skill: { name: '破魔符阵', desc: '每6.5s引爆符阵并爆金币', intervalSec: 6.5, dmgMult: 2.8, vfxKind: 'ofuda_seal', color: '#E60023', tag: '破魔阵!', bonusGoldRatio: 0.45 },
  },
  {
    id: 3,
    name: '少林行者',
    role: 'melee',
    base_cost: 1800,
    base_dps: 190,
    milestones: { 25: 'self_x2', 50: 'tap_dmg_25pct', 100: 'all_dmg_20pct', 200: 'self_x4' },
    skill: { name: '金刚罗汉掌', desc: '每6.0s金色佛掌震击', intervalSec: 6.0, dmgMult: 3.6, vfxKind: 'buddha_palm', color: '#FFD000', tag: '罗汉掌!' },
  },
  {
    id: 4,
    name: '暗影忍者',
    role: 'melee',
    base_cost: 34000,
    base_dps: 2400,
    milestones: { 25: 'self_x2', 50: 'crit_dmg_30pct', 100: 'tap_inherit_1_5pct', 200: 'self_x4' },
    skill: { name: '手里剑风暴', desc: '每5.0s齐射5枚回旋苦无', intervalSec: 5.0, dmgMult: 3.4, vfxKind: 'shuriken_storm', color: '#FF3D5A', tag: '影手里剑!' },
  },
  {
    id: 5,
    name: '离火方士',
    role: 'magic',
    base_cost: 650000,
    base_dps: 32000,
    milestones: { 25: 'self_x2', 50: 'hero_dps_25pct', 100: 'skill_cd_minus_5pct', 200: 'self_x4' },
    skill: { name: '陨炎天降', desc: '每7.0s召唤烈焰陨石砸落', intervalSec: 7.0, dmgMult: 4.0, vfxKind: 'meteor_flame', color: '#FF6B1A', tag: '陨炎破!' },
  },
  {
    id: 6,
    name: '玄甲武士',
    role: 'melee',
    base_cost: 13000000,
    base_dps: 450000,
    milestones: { 25: 'self_x2', 50: 'boss_dmg_25pct', 100: 'all_dmg_25pct', 200: 'self_x4' },
    skill: { name: '裂地重斩', desc: '每6.5s赤金裂地剑波', intervalSec: 6.5, dmgMult: 4.2, vfxKind: 'earth_cleave', color: '#E60023', tag: '裂地斩!' },
  },
  {
    id: 7,
    name: '机关炮匠',
    role: 'ranged',
    base_cost: 280000000,
    base_dps: 6800000,
    milestones: { 25: 'self_x2', 50: 'chesterson_gold_40pct', 100: 'tap_inherit_2pct', 200: 'self_x4' },
    skill: { name: '轰雷连炮', desc: '每6.0s三连黄铜重炮齐轰', intervalSec: 6.0, dmgMult: 4.0, vfxKind: 'mortar_barrage', color: '#FFB800', tag: '连环炮!' },
  },
  {
    id: 8,
    name: '霜雪剑豪',
    role: 'melee',
    base_cost: 6200000000,
    base_dps: 105000000,
    milestones: { 25: 'self_x2', 50: 'crit_chance_3pct', 100: 'hero_dps_35pct', 200: 'self_x4' },
    skill: { name: '极冰剑域', desc: '每6.5s寒霜冰棘爆发', intervalSec: 6.5, dmgMult: 4.2, vfxKind: 'frost_domain', color: '#00E5FF', tag: '极冰域!' },
  },
  {
    id: 9,
    name: '阴阳大宗师',
    role: 'magic',
    base_cost: 145000000000,
    base_dps: 1700000000,
    milestones: { 25: 'self_x2', 50: 'mana_max_plus_20', 100: 'all_dmg_40pct', 200: 'self_x4' },
    skill: { name: '太极八卦阵', desc: '每7.5s法阵重创并回+3MP', intervalSec: 7.5, dmgMult: 4.5, vfxKind: 'taiji_array', color: '#00E5FF', tag: '八卦阵!', bonusMana: 3 },
  },
  {
    id: 10,
    name: '斩神修罗皇',
    role: 'all',
    base_cost: 3600000000000,
    base_dps: 29000000000,
    milestones: { 25: 'self_x3', 50: 'crit_dmg_50pct', 100: 'tap_inherit_3pct', 200: 'all_dmg_x2' },
    skill: { name: '修罗斩神域', desc: '每7.0s紫金双十字斩裂空间', intervalSec: 7.0, dmgMult: 5.5, vfxKind: 'asura_rift', color: '#B57BFF', tag: '斩神域!' },
  },
];

export function getHeroMilestoneItems(milestones) {
  if (!milestones) return [];
  return ['25', '50', '100', '200']
    .filter((lv) => milestones[lv])
    .map((lv) => ({
      lv: Number(lv),
      code: milestones[lv],
      label: `Lv.${lv} ${MILESTONE_LABELS[milestones[lv]] ?? milestones[lv]}`,
    }));
}

export function formatHeroMilestones(milestones) {
  return getHeroMilestoneItems(milestones)
    .map((m) => `Lv.${m.lv}:${MILESTONE_LABELS[m.code] ?? m.code}`)
    .join(' / ');
}

export function mergeHeroesConfig(configHeroes) {
  if (!Array.isArray(configHeroes) || configHeroes.length === 0) return DEFAULT_HEROES;
  const defaultsById = new Map(DEFAULT_HEROES.map((h) => [h.id, h]));
  return configHeroes.map((h) => {
    const def = defaultsById.get(h.id);
    return {
      ...(def ?? {}),
      ...h,
      skill: h.skill ?? def?.skill ?? null,
    };
  });
}
