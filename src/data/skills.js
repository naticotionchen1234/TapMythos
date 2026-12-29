export const DEFAULT_SKILLS = [
  {
    id: 'heavenly_strike',
    name: '天降圣击',
    unlock_level: 5,
    mana_cost: 25,
    duration: 0,
    cooldown: 1.5,
    effect: 'instant_tap_x12_splash',
    desc: '消耗灵力瞬发点击伤害 ×12 巨剑斩击，溢出可溅射多怪',
    iconKey: 'skill_heavenly_strike',
  },
  {
    id: 'fire_sword',
    name: '烈焰之刃',
    unlock_level: 15,
    mana_cost: 35,
    duration: 18,
    cooldown: 0,
    effect: 'tap_damage_x2_4',
    desc: '持续 18s 点击伤害 ×2.4，刀光化作赤红烈焰弧斩（灵力驱动）',
    iconKey: 'skill_fire_sword',
  },
  {
    id: 'war_cry',
    name: '战吼号令',
    unlock_level: 25,
    mana_cost: 40,
    duration: 18,
    cooldown: 0,
    effect: 'hero_speed_x2_dps_x3',
    desc: '持续 18s 全体伙伴攻速 ×2、伤害 ×3（灵力驱动）',
    iconKey: 'skill_war_cry',
  },
  {
    id: 'hand_of_midas',
    name: '点金之手',
    unlock_level: 35,
    mana_cost: 35,
    duration: 18,
    cooldown: 0,
    effect: 'tap_gold_and_drop_x4',
    desc: '持续 18s 点击额外爆铜钱，击杀金币掉落 ×4（灵力驱动）',
    iconKey: 'skill_hand_of_midas',
  },
  {
    id: 'deadly_strike',
    name: '致命一击',
    unlock_level: 50,
    mana_cost: 40,
    duration: 18,
    cooldown: 0,
    effect: 'deadly_crit_25pct',
    desc: '持续 18s 获得 25% 概率触发二次暴击（灵力驱动）',
    iconKey: 'skill_deadly_strike',
  },
  {
    id: 'shadow_clone',
    name: '暗影分身',
    unlock_level: 70,
    mana_cost: 50,
    duration: 20,
    cooldown: 0,
    effect: 'auto_tap_8_per_sec',
    desc: '持续 20s 召唤墨影分身以 8 次/秒自动高速斩击（灵力驱动）',
    iconKey: 'skill_shadow_clone',
  },
];

export function mergeSkillsConfig(configSkills) {
  if (!Array.isArray(configSkills) || configSkills.length === 0) return DEFAULT_SKILLS;
  const metaMap = new Map(DEFAULT_SKILLS.map((s) => [s.id, s]));
  return configSkills.map((s) => ({
    ...(metaMap.get(s.id) ?? {}),
    ...s,
  }));
}

export function syncSkillUnlocks(state, skillsConfig = DEFAULT_SKILLS) {
  const unlocked = [];
  if (!state?.skills) return unlocked;
  for (const skill of skillsConfig) {
    if (!state.skills[skill.id]) {
      state.skills[skill.id] = {
        level: 0,
        activeRemaining: 0,
        activeTotal: 0,
        cooldownRemaining: 0,
        cooldownTotal: 0,
        fromFairy: false,
      };
    }
    if (state.swordmasterLevel >= skill.unlock_level && (state.skills[skill.id].level ?? 0) === 0) {
      state.skills[skill.id].level = 1;
      unlocked.push(skill);
    }
  }
  return unlocked;
}
