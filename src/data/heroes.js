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
  skill_cd_minus_5pct: '冷却-5%',
  boss_dmg_25pct: '头目伤+25%',
  chesterson_gold_40pct: '宝箱金+40%',
  mana_max_plus_20: '法力上限+20',
};

export const DEFAULT_HEROES = [
  { id: 1, name: '游方剑徒', role: 'melee', base_cost: 6, base_dps: 1.5, milestones: { 25: 'self_x2', 50: 'all_dmg_15pct', 100: 'tap_inherit_1pct', 200: 'self_x4' } },
  { id: 2, name: '神社巫女', role: 'ranged', base_cost: 100, base_dps: 16, milestones: { 25: 'self_x2', 50: 'crit_chance_2pct', 100: 'all_gold_20pct', 200: 'self_x4' } },
  { id: 3, name: '少林行者', role: 'melee', base_cost: 1800, base_dps: 190, milestones: { 25: 'self_x2', 50: 'tap_dmg_25pct', 100: 'all_dmg_20pct', 200: 'self_x4' } },
  { id: 4, name: '暗影忍者', role: 'melee', base_cost: 34000, base_dps: 2400, milestones: { 25: 'self_x2', 50: 'crit_dmg_30pct', 100: 'tap_inherit_1_5pct', 200: 'self_x4' } },
  { id: 5, name: '离火方士', role: 'magic', base_cost: 650000, base_dps: 32000, milestones: { 25: 'self_x2', 50: 'hero_dps_25pct', 100: 'skill_cd_minus_5pct', 200: 'self_x4' } },
  { id: 6, name: '玄甲武士', role: 'melee', base_cost: 13000000, base_dps: 450000, milestones: { 25: 'self_x2', 50: 'boss_dmg_25pct', 100: 'all_dmg_25pct', 200: 'self_x4' } },
  { id: 7, name: '机关炮匠', role: 'ranged', base_cost: 280000000, base_dps: 6800000, milestones: { 25: 'self_x2', 50: 'chesterson_gold_40pct', 100: 'tap_inherit_2pct', 200: 'self_x4' } },
  { id: 8, name: '霜雪剑豪', role: 'melee', base_cost: 6200000000, base_dps: 105000000, milestones: { 25: 'self_x2', 50: 'crit_chance_3pct', 100: 'hero_dps_35pct', 200: 'self_x4' } },
  { id: 9, name: '阴阳大宗师', role: 'magic', base_cost: 145000000000, base_dps: 1700000000, milestones: { 25: 'self_x2', 50: 'mana_max_plus_20', 100: 'all_dmg_40pct', 200: 'self_x4' } },
  { id: 10, name: '斩神修罗皇', role: 'all', base_cost: 3600000000000, base_dps: 29000000000, milestones: { 25: 'self_x3', 50: 'crit_dmg_50pct', 100: 'tap_inherit_3pct', 200: 'all_dmg_x2' } },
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
  return configHeroes.map((h) => ({ ...h }));
}
