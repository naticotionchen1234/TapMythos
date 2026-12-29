import { BigNumber } from './bigNumber.js';
import { getEffectiveEquipmentStats } from '../data/equipment.js';
import { MAX_HERO_STAR } from '../data/heroes.js';

/**
 * v3.5 真机适配与节奏精修数值公式与 8 乘区伤害体系（对齐 01 号策划案与 config/game_config.json）
 * TotalDmg = BaseDmg * M_hero * M_artifact * M_gear * M_prestige * M_talent * M_skill * M_fever * M_crit
 */

export function getSwordmasterTapDamage(level) {
  const lv = Math.max(1, Math.floor(level));
  return BigNumber.from(1.9).mul(BigNumber.from(1.26).pow(lv - 1));
}

export function getSwordmasterUpgradeCost(level, buyMode = 'x1', currentGold = BigNumber.ZERO, config = null) {
  const base = BigNumber.from(config?.balance?.swordmaster_cost_base ?? 10);
  const growth = config?.balance?.swordmaster_cost_growth ?? 1.25;
  const start = Math.max(0, Math.floor(level) - 1);
  return computeGeometricBulkCost(base, growth, start, buyMode, currentGold);
}

export function getHeroUpgradeCost(baseCost, currentLevel, buyMode = 'x1', currentGold = BigNumber.ZERO, growth = 1.27) {
  return computeGeometricBulkCost(BigNumber.from(baseCost), growth, Math.max(0, Math.floor(currentLevel)), buyMode, currentGold);
}

export function getHeroStarUpgradeCost(heroConfig, currentStar = 0, stage = 1) {
  const star = Math.max(0, Math.floor(currentStar));
  if (!heroConfig || star >= MAX_HERO_STAR) {
    return { cost: BigNumber.ZERO, isMaxed: true, nextStar: MAX_HERO_STAR };
  }
  const base = Math.max(25, (heroConfig.base_cost ?? 6) * 4);
  const cost = BigNumber.from(base)
    .mul(BigNumber.from(3.2).pow(star))
    .mul(BigNumber.from(1.34).pow(Math.max(0, Math.floor(stage) - 1)))
    .ceil();
  return { cost, isMaxed: false, nextStar: star + 1 };
}

export function getHeroTapLinkRatio(heroConfig, level, starLevel = 0) {
  if (!heroConfig || level <= 0) return 0;
  const lv = Math.max(1, Math.floor(level));
  const star = Math.max(0, Math.floor(starLevel));
  const tierBase = 0.10 + Math.min(9, Math.max(0, (heroConfig.id ?? 1) - 1)) * 0.014;
  const lvBonus = 1 + Math.log2(1 + lv) * 0.14;
  const starBonus = 1 + star * 0.22;
  const msMult = (lv >= 25 ? 1.2 : 1) * (lv >= 200 ? 1.35 : 1);
  return tierBase * lvBonus * starBonus * msMult;
}

export function getHeroDps(heroConfig, level, starLevel = 0) {
  if (!heroConfig || level <= 0) return BigNumber.ZERO;
  let mult = 1;
  if (heroConfig.milestones) {
    if (level >= 25 && heroConfig.milestones['25'] === 'self_x2') mult *= 2;
    if (level >= 25 && heroConfig.milestones['25'] === 'self_x3') mult *= 3;
    if (level >= 200 && heroConfig.milestones['200'] === 'self_x4') mult *= 4;
  }
  const starMult = Math.pow(1.6, Math.max(0, Math.floor(starLevel)));
  return BigNumber.from(heroConfig.base_dps).mul(level).mul(mult * starMult);
}

/**
 * 计算伙伴总 DPS 明细并执行 45% 期望点按 DPS 硬封顶（占总伤约 31%，战吼号令可在此之上临时爆发）
 */
export function getCompanionDpsBreakdown(state, heroesConfig = [], multsOrHeroMult = BigNumber.ONE) {
  const isMultsObj = Boolean(
    multsOrHeroMult &&
    typeof multsOrHeroMult === 'object' &&
    multsOrHeroMult.allDmg &&
    multsOrHeroMult.tapDmgMult
  );
  const baseCritChance = isMultsObj
    ? (multsOrHeroMult.baseCritChance ?? Math.max(0.1, (multsOrHeroMult.critChance ?? 0.1) - (state?.fever?.active ? 0.3 : 0)))
    : 0.1;
  const critMult = isMultsObj ? (multsOrHeroMult.critDmgMult ?? 3.0) : 3.0;
  const expectedCritFactor = 1 + Math.min(0.95, Math.max(0, baseCritChance)) * Math.max(0, critMult - 1);
  const baseTapDps = getSwordmasterTapDamage(state?.swordmasterLevel ?? 1).mul(3.5).mul(expectedCritFactor);
  const refTapDps = isMultsObj
    ? baseTapDps.mul(multsOrHeroMult.allDmg).mul(multsOrHeroMult.tapDmgMult)
    : baseTapDps.mul(BigNumber.from(multsOrHeroMult));
  const baseHeroMult = isMultsObj
    ? (multsOrHeroMult.heroBaseDpsMult ?? multsOrHeroMult.heroDpsMult ?? BigNumber.ONE)
    : BigNumber.from(multsOrHeroMult);
  const heroOnlyMult = isMultsObj ? (multsOrHeroMult.heroOnlyDpsMult ?? BigNumber.ONE) : BigNumber.ONE;
  const skillHeroMult = isMultsObj ? (multsOrHeroMult.skillHeroDpsMult ?? 1) : 1;
  const capRatio = isMultsObj ? (multsOrHeroMult.companionDpsCapRatio ?? 0.45) : 0.45;

  const rawById = new Map();
  let rawBaseTotal = BigNumber.ZERO;
  if (state?.heroes && Array.isArray(heroesConfig)) {
    for (const hero of heroesConfig) {
      const lv = state.heroes[hero.id] ?? 0;
      if (lv > 0) {
        const star = state.heroStars?.[hero.id] ?? 0;
        const intrinsic = getHeroDps(hero, lv, star).mul(0.85).mul(baseHeroMult);
        const synergy = refTapDps.mul(getHeroTapLinkRatio(hero, lv, star)).mul(heroOnlyMult);
        const rawSingle = intrinsic.add(synergy);
        rawById.set(hero.id, rawSingle);
        rawBaseTotal = rawBaseTotal.add(rawSingle);
      }
    }
  }

  const capBase = refTapDps.mul(capRatio);
  const isCapped = rawBaseTotal.gt(capBase);
  const capScale = isCapped && rawBaseTotal.gt(0) ? Math.min(1, capBase.div(rawBaseTotal).toNumber()) : 1;
  const cappedBaseTotal = isCapped ? capBase : rawBaseTotal;
  const totalDps = cappedBaseTotal.mul(skillHeroMult);

  return {
    totalDps,
    cappedBaseTotal,
    rawBaseTotal,
    capBase,
    capScale,
    isCapped,
    skillHeroMult,
    capRatio,
    rawById,
  };
}

export function getHeroSingleEffectiveDps(heroConfig, state, multsOrHeroMult = BigNumber.ONE, heroesConfig = null) {
  if (!heroConfig) return BigNumber.ZERO;
  const lv = state?.heroes?.[heroConfig.id] ?? 0;
  if (lv <= 0) return BigNumber.ZERO;
  if (Array.isArray(heroesConfig) && heroesConfig.length > 0) {
    const bd = getCompanionDpsBreakdown(state, heroesConfig, multsOrHeroMult);
    const raw = bd.rawById.get(heroConfig.id) ?? BigNumber.ZERO;
    return raw.mul(bd.capScale).mul(bd.skillHeroMult);
  }
  return getCompanionDpsBreakdown(state, [heroConfig], multsOrHeroMult).totalDps;
}

export function getHeroTotalDps(state, heroesConfig = [], multsOrHeroMult = BigNumber.ONE) {
  return getCompanionDpsBreakdown(state, heroesConfig, multsOrHeroMult).totalDps;
}

export function getSkillEffectMult(level) {
  return 1 + Math.max(0, Math.floor(level) - 1) * 0.2;
}

export function getSkillUpgradeCost(skillConfig, currentLevel, stage = 1) {
  const unlockLv = skillConfig?.unlock_level ?? 5;
  const base = Math.ceil(16 * Math.pow(1.09, unlockLv));
  return BigNumber.from(base)
    .mul(BigNumber.from(1.85).pow(Math.max(0, Math.floor(currentLevel) - 1)))
    .mul(BigNumber.from(1.33).pow(Math.max(0, Math.floor(stage) - 1)))
    .ceil();
}

export function getSkillManaCost(skillConfig, mults = null) {
  const base = skillConfig?.mana_cost ?? 20;
  const reduce = mults?.skillManaReduce ?? 0;
  return Math.max(5, Math.round(base * (1 - reduce)));
}

export function getSkillDurationSeconds(skillConfig, mults = null) {
  const base = skillConfig?.duration ?? 0;
  if (base <= 0) return 0;
  return base * (mults?.skillDurationMult ?? 1);
}

export function getSkillCooldownSeconds(skillConfig, mults = null) {
  const base = skillConfig?.cooldown ?? 0;
  if (base <= 0) return 0;
  const reduce = mults?.skillCdReduce ?? 0;
  return Math.max(0.5, base * (1 - reduce));
}

/**
 * 汇总全部 7 大独立乘区与衍生数值（伙伴突破/神器/装备/天赋/主动技能/狂热）
 */
export function computeMultipliers(state, data = {}, config = null) {
  const balance = config?.balance ?? {};
  const feverCfg = balance.fever ?? {};
  const spCfg = balance.special_spawns ?? {};

  const heroesCfg = data.heroes ?? config?.heroes ?? [];
  const artifacts = state?.artifacts ?? {};
  const talents = state?.talents ?? {};
  const skills = state?.skills ?? {};
  const equip = state?.equipment ?? {};

  // 1) 伙伴突破被动
  let heroAllDmg = 1;
  let heroTapDmg = 1;
  let heroDpsBonus = 1;
  let heroBossDmg = 1;
  let heroGold = 1;
  let heroChestersonGold = 1;
  let heroCritChance = 0;
  let heroCritDmgAdd = 0;
  let tapInheritRatio = 0;
  let manaMaxBonus = 0;
  let skillCdReduce = 0;
  let skillManaReduce = 0;

  for (const h of heroesCfg) {
    const lv = state?.heroes?.[h.id] ?? 0;
    const ms = h.milestones ?? {};
    if (lv >= 50) {
      const m50 = ms['50'];
      if (m50 === 'all_dmg_15pct') heroAllDmg *= 1.15;
      else if (m50 === 'crit_chance_2pct') heroCritChance += 0.02;
      else if (m50 === 'tap_dmg_25pct') heroTapDmg *= 1.25;
      else if (m50 === 'crit_dmg_30pct') heroCritDmgAdd += 0.3;
      else if (m50 === 'hero_dps_25pct') heroDpsBonus *= 1.25;
      else if (m50 === 'boss_dmg_25pct') heroBossDmg *= 1.25;
      else if (m50 === 'chesterson_gold_40pct') heroChestersonGold *= 1.4;
      else if (m50 === 'crit_chance_3pct') heroCritChance += 0.03;
      else if (m50 === 'mana_max_plus_20') manaMaxBonus += 20;
      else if (m50 === 'crit_dmg_50pct') heroCritDmgAdd += 0.5;
    }
    if (lv >= 100) {
      const m100 = ms['100'];
      if (m100 === 'tap_inherit_1pct') tapInheritRatio += 0.01;
      else if (m100 === 'all_gold_20pct') heroGold *= 1.2;
      else if (m100 === 'all_dmg_20pct') heroAllDmg *= 1.2;
      else if (m100 === 'tap_inherit_1_5pct') tapInheritRatio += 0.015;
      else if (m100 === 'skill_cd_minus_5pct') {
        skillCdReduce += 0.05;
        skillManaReduce += 0.10;
      }
      else if (m100 === 'all_dmg_25pct') heroAllDmg *= 1.25;
      else if (m100 === 'tap_inherit_2pct') tapInheritRatio += 0.02;
      else if (m100 === 'hero_dps_35pct') heroDpsBonus *= 1.35;
      else if (m100 === 'all_dmg_40pct') heroAllDmg *= 1.4;
      else if (m100 === 'tap_inherit_3pct') tapInheritRatio += 0.03;
    }
    if (lv >= 200 && ms['200'] === 'all_dmg_x2') {
      heroAllDmg *= 2;
    }
  }

  // 2) 12 件神器独立乘区
  const artBook = artifacts.book_of_shadows ?? 0;
  const artCup = artifacts.greed_cup ?? 0;
  const artCompass = Math.min(20, artifacts.fortune_compass ?? 0);
  const artBlade = artifacts.titan_blade ?? 0;
  const artGauntlet = artifacts.berserk_gauntlet ?? 0;
  const artBanner = artifacts.yokai_banner ?? 0;
  const artFang = artifacts.dragon_fang ?? 0;
  const artHourglass = Math.min(20, artifacts.time_hourglass ?? 0);
  const artGourd = Math.min(20, artifacts.spirit_gourd ?? 0);
  const artPortal = Math.min(10, artifacts.portal_scroll ?? 0);
  const artScythe = Math.min(15, artifacts.reaper_scythe ?? 0);
  const artHammer = Math.min(10, artifacts.armor_hammer ?? 0);

  const relicMult = 1 + artBook * 0.15;
  const artGoldMult = 1 + artCup * 0.2;
  const artAllDmg = 1 + artBlade * 0.15;
  const artTapDmg = 1 + artGauntlet * 0.25;
  const artHeroDps = 1 + artBanner * 0.25;
  const artCritDmg = 1 + artFang * 0.3;
  const skillDurationMult = 1 + artHourglass * 0.1;
  const manaRegenMult = 1 + artGourd * 0.15;
  const bossHpScale = Math.max(0.55, 1 - artScythe * 0.03);

  // 3) 3 槽装备加成（兼容强化等级 +1..+30 与旧存档快照）
  const wepStats = getEffectiveEquipmentStats(equip.weapon);
  const headStats = getEffectiveEquipmentStats(equip.head);
  const charmStats = getEffectiveEquipmentStats(equip.charm);
  const gearAllDmg = wepStats.allDmgMult;
  const gearTapDmg = wepStats.tapDmgMult;
  const gearHeroDps = headStats.heroDpsMult;
  const gearGold = charmStats.allGoldMult;
  const gearCritChance = charmStats.critChanceAdd;

  // 4) 9 节点天赋树加成（第 6 步实装加点）
  const sharpLv = talents.sharp_edge ?? 0;
  const wildInkLv = talents.wild_ink ?? 0;
  const heavenPunishLv = talents.heaven_punish ?? 0;
  const comradesLv = talents.comrades ?? 0;
  const wealthLv = talents.wealth_gather ?? 0;
  const auspiciousLv = talents.auspicious_qi ?? 0;

  const talentTapDmg = 1 + sharpLv * 0.4;
  const talentHeroDps = 1 + comradesLv * 0.4;
  const talentGold = 1 + wealthLv * 0.4;
  const feverDuration = (feverCfg.duration_seconds ?? 8) + (wildInkLv > 0 ? 4 : 0);
  const feverTapMult = wildInkLv > 0 ? 3.0 : (feverCfg.tap_damage_mult ?? 2.0);
  const specialRateBoost = auspiciousLv > 0 ? 1.5 : 1.0;

  // 5) 主动技能实时 Buff（支持手动施放、等级成长与祥瑞精灵免费触发）
  const skillLevelMult = (id) => getSkillEffectMult(Math.max(1, skills[id]?.level ?? 1));
  const fireSwordActive = (skills.fire_sword?.activeRemaining ?? 0) > 0;
  const warCryActive = (skills.war_cry?.activeRemaining ?? 0) > 0;
  const midasActive = (skills.hand_of_midas?.activeRemaining ?? 0) > 0;
  const deadlyActive = (skills.deadly_strike?.activeRemaining ?? 0) > 0;

  const skillTapMult = fireSwordActive ? 2.4 * skillLevelMult('fire_sword') : 1;
  const skillHeroDpsMult = warCryActive ? 3 * skillLevelMult('war_cry') : 1;
  const skillHeroSpeedMult = warCryActive ? 2 : 1;
  const skillGoldMult = midasActive ? 4 * skillLevelMult('hand_of_midas') : 1;
  const deadlyCritChance = deadlyActive ? Math.min(0.75, 0.25 * skillLevelMult('deadly_strike')) : 0;
  const heavenlyStrikeMult = 12 * skillLevelMult('heavenly_strike');
  const shadowCloneMult = skillLevelMult('shadow_clone');
  const midasTapGoldRatio = 0.25 * skillLevelMult('hand_of_midas');

  // 汇总 8 大独立乘区（新增转生永久圣物神威 M_prestige）
  const M_hero_all = BigNumber.from(heroAllDmg);
  const M_artifact_all = BigNumber.from(artAllDmg);
  const M_gear_all = BigNumber.from(gearAllDmg);
  const M_prestige = getPrestigeDamageMult(state?.totalRelicsEarned ?? 0);

  const allDmg = M_hero_all.mul(M_artifact_all).mul(M_gear_all).mul(M_prestige);
  const tapDmgMult = BigNumber.from(heroTapDmg).mul(artTapDmg).mul(gearTapDmg).mul(talentTapDmg);
  const heroOnlyDpsMult = BigNumber.from(heroDpsBonus).mul(artHeroDps).mul(gearHeroDps).mul(talentHeroDps);
  const heroBaseDpsMult = allDmg.mul(heroOnlyDpsMult);
  const heroDpsMult = heroBaseDpsMult.mul(skillHeroDpsMult);
  const allGoldMult = BigNumber.from(heroGold).mul(artGoldMult).mul(gearGold).mul(talentGold).mul(skillGoldMult);
  const chestersonGoldMult = (1 + artCompass * 0.25) * heroChestersonGold;

  const baseCritChance = 0.1 + heroCritChance + gearCritChance;
  const critChance = Math.min(0.95, baseCritChance + (state?.fever?.active ? (feverCfg.crit_chance_bonus ?? 0.3) : 0));
  const critDmgMult = (3.0 + heroCritDmgAdd) * artCritDmg;

  return {
    // 独立乘区明细（便于调试与展示）
    buckets: {
      M_hero: M_hero_all,
      M_artifact: M_artifact_all,
      M_gear: M_gear_all,
      M_prestige,
      M_talent_tap: BigNumber.from(talentTapDmg),
      M_skill_tap: BigNumber.from(skillTapMult),
      M_fever: BigNumber.from(state?.fever?.active ? feverTapMult : 1),
    },
    allDmg,
    prestigeDmgMult: M_prestige,
    tapDmgMult,
    heroOnlyDpsMult,
    heroBaseDpsMult,
    skillHeroDpsMult,
    heroDpsMult,
    companionDpsCapRatio: balance.companion_dps_cap_ratio ?? 0.45,
    skillHeroSpeedMult,
    skillTapMult,
    heavenlyStrikeMult,
    shadowCloneMult,
    midasTapGoldRatio,
    bossDmgMult: BigNumber.from(heroBossDmg),
    allGoldMult,
    chestersonGoldMult,
    baseCritChance,
    critChance,
    critDmgMult,
    deadlyCritChance,
    tapInheritRatio,
    feverTapMult,
    feverDuration,
    splashMaxCount: 1 + artHammer,
    canSplashThroughBoss: heavenPunishLv > 0,
    chestersonRate: Math.min(0.65, ((spCfg.chesterson_rate ?? 0.08) + artCompass * 0.015) * specialRateBoost),
    portarRate: Math.min(0.3, (spCfg.portar_rate ?? 0.03) + artPortal * 0.008),
    manniManaRate: spCfg.manni_mana_rate ?? 0.05,
    manniManaRestore: spCfg.manni_mana_restore ?? 20,
    portarStageSkip: spCfg.portar_stage_skip ?? 5,
    fairyGoldMult: 15,
    fairyRateBoost: specialRateBoost,
    bossHpScale,
    relicMult,
    skillDurationMult,
    skillCdReduce: Math.min(0.4, skillCdReduce),
    skillManaReduce: Math.min(0.4, skillManaReduce),
    manaMax: (balance.base_mana_max ?? 100) + manaMaxBonus,
    manaRegen: (balance.base_mana_regen_per_sec ?? 1.6) * manaRegenMult,
  };
}

/**
 * 怪物血量公式：
 * - HP_normal(s) = floor(16 * 1.56^(s - 1) * (s > 25 ? 1.25^(s - 25) : 1))
 * - HP_boss(s) = HP_normal(s) * (s % 5 === 0 ? 10 : 6) * bossHpScale
 */
export function getMonsterHp(stage, isBoss = false, isMajorBoss = false, balance = null, bossHpScale = 1) {
  const hpBase = balance?.hp_base ?? 20;
  const hpGrowth = balance?.hp_growth ?? 1.46;
  const post25Stage = balance?.hp_post25_stage ?? 25;
  const post25Extra = balance?.hp_post25_extra_mult ?? 1.25;
  const normalBossMult = balance?.normal_boss_hp_mult ?? 13;
  const majorBossMult = balance?.major_boss_hp_mult ?? 18;

  let hp = BigNumber.from(hpBase).mul(BigNumber.from(hpGrowth).pow(Math.max(0, stage - 1)));
  if (stage > post25Stage && post25Extra > 1) {
    hp = hp.mul(BigNumber.from(post25Extra).pow(stage - post25Stage));
  }
  hp = hp.floor();
  if (isBoss) {
    const bossMult = isMajorBoss ? majorBossMult : normalBossMult;
    hp = hp.mul(bossMult * bossHpScale).floor();
  }
  return hp.lt(1) ? BigNumber.ONE : hp;
}

/**
 * 金币掉落公式：
 * - Gold_normal(s) = ceil(2 * 1.31^(s - 1))
 * - Boss: ×6；宝箱妖: ×10 * chestersonGoldMult；祥瑞精灵: ×15
 */
export function getMonsterGold(stage, monsterType = 'normal', mults = null, balance = null) {
  const goldBase = balance?.gold_base ?? 2;
  const goldGrowth = balance?.gold_growth ?? 1.31;
  const bossGoldMult = balance?.boss_gold_mult ?? 6;

  let gold = BigNumber.from(goldBase).mul(BigNumber.from(goldGrowth).pow(Math.max(0, stage - 1))).ceil();

  if (monsterType === 'boss' || monsterType === 'major_boss') {
    gold = gold.mul(bossGoldMult);
  } else if (monsterType === 'chesterson') {
    const cMult = balance?.special_spawns?.chesterson_gold_mult ?? 10;
    gold = gold.mul(cMult).mul(mults?.chestersonGoldMult ?? 1);
  } else if (monsterType === 'fairy') {
    gold = gold.mul(mults?.fairyGoldMult ?? 15);
  }

  if (mults?.allGoldMult) {
    gold = gold.mul(mults.allGoldMult);
  }
  return gold.ceil();
}

/**
 * 计算单次点击最终伤害：
 * BaseDmg = TapDmg(L) + DPS_heroes * alpha_inherit
 * TotalDmg = BaseDmg * M_hero * M_artifact * M_gear * M_talent * M_skill * M_fever * M_crit
 */
export function computeTapDamage(state, data = {}, config = null, options = {}) {
  const rng = options.rng ?? Math.random;
  const skillOverrideMult = options.skillMult ?? 1;
  const mults = options.mults ?? computeMultipliers(state, data, config);

  const heroTotalDps = getHeroTotalDps(state, data.heroes ?? config?.heroes ?? [], mults);
  const baseTap = getSwordmasterTapDamage(state.swordmasterLevel);
  const baseDmg = baseTap.add(heroTotalDps.mul(mults.tapInheritRatio));

  let dmg = baseDmg
    .mul(mults.allDmg)
    .mul(mults.tapDmgMult)
    .mul(mults.skillTapMult)
    .mul(skillOverrideMult);

  if (state?.isBoss) {
    dmg = dmg.mul(mults.bossDmgMult);
  }
  if (state?.fever?.active) {
    dmg = dmg.mul(mults.feverTapMult);
  }

  const isCrit = options.forceCrit ?? (rng() < mults.critChance);
  let isDeadlyCrit = false;
  if (isCrit) {
    dmg = dmg.mul(mults.critDmgMult);
    if (mults.deadlyCritChance > 0 && rng() < mults.deadlyCritChance) {
      isDeadlyCrit = true;
      dmg = dmg.mul(mults.critDmgMult);
    }
  }

  return {
    damage: dmg,
    isCrit,
    isDeadlyCrit,
    mults,
  };
}

export function computePetFlufferDamage(state, data = {}, config = null, mults = null) {
  const m = mults ?? computeMultipliers(state, data, config);
  const tapRes = computeTapDamage(state, data, config, { mults: m, forceCrit: false });
  let heroDps = getHeroTotalDps(state, data.heroes ?? config?.heroes ?? [], m).mul(m.skillHeroSpeedMult);
  if (state?.isBoss) {
    heroDps = heroDps.mul(m.bossDmgMult);
  }
  const dmgMult = config?.balance?.pet_fluffer?.damage_mult ?? 7;
  return tapRes.damage.add(heroDps).mul(dmgMult);
}

export function getNextArtifactCost(ownedCount) {
  const n = Math.max(0, Math.floor(ownedCount));
  return BigNumber.from(1.35).pow(n).mul(3).ceil();
}

export function getArtifactUpgradeCost(artifactConfig, currentLevel = 1, buyMode = 'x1', currentRelics = BigNumber.ZERO) {
  const maxLv = artifactConfig?.max_level ?? null;
  const lv = Math.max(1, Math.floor(currentLevel));
  if (maxLv !== null && lv >= maxLv) {
    return { levels: 0, cost: BigNumber.ZERO, canAfford: false, isMaxed: true };
  }
  const base = BigNumber.from(maxLv ? 2 : 1);
  const growth = 1.25;
  const raw = computeGeometricBulkCost(base, growth, lv, buyMode, currentRelics);
  if (maxLv !== null && lv + raw.levels > maxLv) {
    const capLevels = maxLv - lv;
    const capped = computeGeometricBulkCost(base, growth, lv, `fixed:${capLevels}`, currentRelics);
    return { ...capped, isMaxed: false };
  }
  return { ...raw, isMaxed: false };
}

export function getPrestigeDamageMult(totalRelicsEarned) {
  const earned = BigNumber.from(totalRelicsEarned ?? 0);
  if (earned.lte(0)) return BigNumber.ONE;
  return BigNumber.ONE.add(earned.mul(0.25));
}

export function getPrestigeRelics(stage, unlockStage = 40, relicMult = 1) {
  if (stage < unlockStage) return BigNumber.ZERO;
  const anchor = Math.max(5, unlockStage - 5);
  return BigNumber.from((stage - anchor) / 5).pow(1.85).mul(10).mul(relicMult).floor();
}

export function getShrinkEarthRatio(shrinkLevel = 0) {
  const lv = Math.max(0, Math.floor(shrinkLevel));
  if (lv === 0) return 0;
  if (lv === 1) return 0.3;
  if (lv === 2) return 0.4;
  return 0.5;
}

export function getPrestigeStartStage(highestStage, shrinkLevel = 0) {
  const maxSt = Math.max(1, Math.floor(highestStage));
  const ratio = getShrinkEarthRatio(shrinkLevel);
  if (ratio <= 0 || maxSt <= 1) return 1;
  return Math.max(1, Math.min(maxSt - 1, Math.floor(maxSt * ratio)));
}

export function computePrestigePreview(state, data = {}, config = null) {
  const unlockStage = config?.balance?.prestige_unlock_stage ?? 40;
  const mults = computeMultipliers(state, data, config);
  const currentStage = Math.max(1, Math.floor(state?.stage ?? 1));
  const highestStage = Math.max(currentStage, Math.floor(state?.highestStage ?? currentStage));
  const unlocked = highestStage >= unlockStage || currentStage >= unlockStage || (state?.prestigeCount ?? 0) > 0;

  const targetStage = Math.max(currentStage, unlockStage);
  const pendingRelics = getPrestigeRelics(currentStage, unlockStage, mults.relicMult);
  const previewRelics = currentStage >= unlockStage
    ? pendingRelics
    : getPrestigeRelics(unlockStage, unlockStage, mults.relicMult);

  const earnedBefore = BigNumber.from(state?.totalRelicsEarned ?? 0);
  const currentPrestigeMult = getPrestigeDamageMult(earnedBefore);
  const afterPrestigeMult = getPrestigeDamageMult(earnedBefore.add(previewRelics));
  const damageGainMult = afterPrestigeMult.div(currentPrestigeMult);

  const startStage = getPrestigeStartStage(Math.max(highestStage, targetStage), state?.talents?.shrink_earth ?? 0);
  const stagesToClimb = Math.max(1, targetStage - startStage);
  const dmgGainNum = Math.max(1, Math.min(1e6, damageGainMult.toNumber()));
  const splashFactor = Math.min(4, Math.max(1.5, 1 + (mults.splashMaxCount ?? 2) * 0.55));
  const speedBoost = Math.min(3.5, Math.max(1, Math.log2(1 + dmgGainNum) * 0.95));
  const portarFactor = 1 + (mults.portarRate ?? 0.03) * (mults.portarStageSkip ?? 5) * 0.8;
  const secPerStage = Math.max(2.0, 11.5 / (splashFactor * 0.55 * speedBoost * portarFactor));
  const estimatedMinutes = Math.max(0.5, Math.round(((stagesToClimb * secPerStage) / 60) * 10) / 10);

  const totalArtifacts = data?.artifacts?.length ?? config?.artifacts?.length ?? 12;
  let ownedCount = Object.keys(state?.artifacts ?? {}).length;
  let simRelics = BigNumber.from(state?.relics ?? 0).add(previewRelics);
  let canDrawCount = 0;
  while (ownedCount < totalArtifacts) {
    const drawCost = getNextArtifactCost(ownedCount);
    if (simRelics.lt(drawCost)) break;
    simRelics = simRelics.sub(drawCost);
    ownedCount += 1;
    canDrawCount += 1;
  }

  return {
    unlocked,
    canPrestige: currentStage >= unlockStage && pendingRelics.gt(0),
    unlockStage,
    currentStage,
    targetStage,
    highestStage,
    startStage,
    pendingRelics,
    previewRelics,
    currentPrestigeMult,
    afterPrestigeMult,
    damageGainMult,
    estimatedMinutes,
    canDrawCount,
    recommend: dmgGainNum >= 1.5,
  };
}

/**
 * 8 小时上限离线挂机收益（受「卧游」天赋 ×2 加成）
 */
export function computeOfflineRewards(state, offlineSeconds, data = {}, config = null) {
  if (!Number.isFinite(offlineSeconds) || offlineSeconds < 60) return null;
  const maxHours = config?.balance?.offline_max_hours ?? 8;
  const maxSec = maxHours * 3600;
  const wasCapped = offlineSeconds > maxSec;
  const cappedSeconds = Math.min(offlineSeconds, maxSec);

  const mults = computeMultipliers(state, data, config);
  const heroesCfg = data.heroes ?? config?.heroes ?? [];
  const dreamMult = (state.talents?.dream_journey ?? 0) > 0 ? 2 : 1;
  const heroDps = getHeroTotalDps(state, heroesCfg, mults).mul(dreamMult);
  if (heroDps.lte(0)) return null;

  const balance = config?.balance ?? {};
  const monstersPerStage = balance.monsters_per_stage ?? 5;
  let simStage = Math.max(1, state.stage);
  const highestCap = Math.max(simStage, state.highestStage);
  let remainingSec = cappedSeconds;
  let goldEarned = BigNumber.ZERO;
  let stagesPushed = 0;

  // 若处于低于历史最高层，则模拟离线推关直到追平历史最高层或耗尽时间
  while (simStage < highestCap && remainingSec > 0 && stagesPushed < 400) {
    const mHp = getMonsterHp(simStage, false, false, balance, 1);
    const bHp = getMonsterHp(simStage, true, simStage % 5 === 0, balance, mults.bossHpScale);
    const totalHp = mHp.mul(monstersPerStage).add(bHp);
    const secToClear = totalHp.div(heroDps).toNumber();
    if (!Number.isFinite(secToClear) || secToClear > remainingSec || secToClear <= 0) {
      break;
    }
    const effectiveSec = Math.max(1.5, secToClear);
    if (effectiveSec > remainingSec) break;
    remainingSec -= effectiveSec;
    const gNormal = getMonsterGold(simStage, 'normal', mults, balance);
    const gBoss = getMonsterGold(simStage, 'boss', mults, balance);
    goldEarned = goldEarned.add(gNormal.mul(monstersPerStage)).add(gBoss);
    simStage += 1;
    stagesPushed += 1;
  }

  // 剩余时间按当前层普通小怪挂机刷金
  if (remainingSec > 0) {
    const mHp = getMonsterHp(simStage, false, false, balance, 1);
    const gNormal = getMonsterGold(simStage, 'normal', mults, balance);
    const rawKills = heroDps.mul(remainingSec).div(mHp).toNumber();
    const effectiveKills = Number.isFinite(rawKills) ? Math.min(rawKills, remainingSec * 4) : remainingSec * 4;
    const farmGold = gNormal.mul(Math.max(1, Math.floor(effectiveKills * 0.75)));
    goldEarned = goldEarned.add(farmGold);
  }

  goldEarned = goldEarned.ceil();
  if (goldEarned.lte(0)) return null;

  return {
    offlineSeconds,
    cappedSeconds,
    wasCapped,
    dreamMult,
    goldEarned,
    stagesPushed,
    newStage: simStage,
  };
}

function computeGeometricBulkCost(baseCost, growth, currentLevel, buyMode, currentGold) {
  const r = BigNumber.from(growth);
  const rMinusOne = growth - 1;
  const firstCost = baseCost.mul(r.pow(currentLevel));

  const sumForCount = (count) => {
    if (count <= 0) return BigNumber.ZERO;
    if (count === 1) return firstCost.ceil();
    return firstCost.mul(r.pow(count).sub(1)).div(rMinusOne).ceil();
  };

  if (typeof buyMode === 'string' && buyMode.startsWith('fixed:')) {
    const n = Math.max(1, parseInt(buyMode.slice(6), 10) || 1);
    const total = sumForCount(n);
    return { levels: n, cost: total, canAfford: currentGold.gte(total) };
  }

  if (buyMode === 'x10') {
    return { levels: 10, cost: sumForCount(10), canAfford: currentGold.gte(sumForCount(10)) };
  }

  if (buyMode === 'max') {
    const gold = BigNumber.from(currentGold);
    if (gold.lt(firstCost.ceil())) {
      return { levels: 1, cost: firstCost.ceil(), canAfford: false };
    }
    const ratio = gold.mul(rMinusOne).div(firstCost).add(1);
    const approxN = Math.floor((Math.log10(ratio.m) + ratio.e) / Math.log10(growth));
    let levels = Math.max(1, approxN);
    while (levels > 1 && sumForCount(levels).gt(gold)) {
      levels -= 1;
    }
    while (sumForCount(levels + 1).lte(gold) && levels < 5000) {
      levels += 1;
    }
    return { levels, cost: sumForCount(levels), canAfford: true };
  }

  const singleCost = firstCost.ceil();
  return { levels: 1, cost: singleCost, canAfford: currentGold.gte(singleCost) };
}
