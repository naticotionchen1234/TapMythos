import { BigNumber } from '../core/bigNumber.js';
import {
  getMonsterHp,
  getMonsterGold,
  computeMultipliers,
  getPrestigeRelics,
  getPrestigeStartStage,
} from '../core/formulas.js';

export const DEFAULT_STAGE_THEMES = [
  {
    index: 1,
    stages: '1-10',
    name: '烟雨松林',
    palette_hint: '青墨松绿',
    boss_name: '木甲阿修罗',
    boss_sprite: 'titan_wood_asura',
    monster_names: ['青林小鬼', '苔石妖仆', '竹影山精', '松烟邪灵'],
    monster_sprites: ['mob_c1_pine_goblin', 'asura_titan', 'mob_c1_bamboo_spirit', 'minion'],
    sky_top: '#EFE4CA',
    sky_bottom: '#DCE2D6',
    far_mountain: '#A7B5AA',
    mid_mountain: '#6B8278',
    near_hill: '#3C5249',
    pine_dark: '#22332D',
    pine_light: '#3E6053',
    mist: '#F3E9D2',
    water: '#2E8B8B',
    rock: '#4C433B',
  },
  {
    index: 2,
    stages: '11-20',
    name: '浮世狂澜',
    palette_hint: '靛蓝海浪',
    boss_name: '怒涛修罗王',
    boss_sprite: 'titan_storm_asura',
    monster_names: ['海坊主', '潮影鬼', '浮浪蟹妖', '蜃楼灵'],
    monster_sprites: ['mob_c2_umibozu', 'tengu', 'mob_c2_wave_crab', 'minion'],
    sky_top: '#EFE5D1',
    sky_bottom: '#C9D6DE',
    far_mountain: '#8AA0B2',
    mid_mountain: '#4E6B84',
    near_hill: '#2B4257',
    pine_dark: '#1D2D3D',
    pine_light: '#2E8B8B',
    mist: '#F3E9D2',
    water: '#2E8B8B',
    rock: '#3D3735',
  },
  {
    index: 3,
    stages: '21-30',
    name: '赤焰魔山',
    palette_hint: '朱红熔岩',
    boss_name: '炼狱四臂修罗',
    boss_sprite: 'titan_flame_asura',
    monster_names: ['火鬼', '熔岩童子', '焦炭妖兵', '赤烟鬼面'],
    monster_sprites: ['asura_titan', 'mob_c3_lava_imp', 'mob_c3_cinder_oni', 'mob_c3_cinder_oni'],
    sky_top: '#F0DFC2',
    sky_bottom: '#DFB69D',
    far_mountain: '#B27C6D',
    mid_mountain: '#7B463B',
    near_hill: '#492520',
    pine_dark: '#2B1815',
    pine_light: '#C93B2B',
    mist: '#EED6BC',
    water: '#C93B2B',
    rock: '#362722',
  },
  {
    index: 4,
    stages: '31-40',
    name: '寒雪鸟居',
    palette_hint: '素白霜青',
    boss_name: '霜魄魔神',
    boss_sprite: 'titan_frost_asura',
    monster_names: ['雪妖', '霜角鬼', '冰柱精', '寒雾妖狐'],
    monster_sprites: ['mob_c4_snow_demon', 'asura_titan', 'mob_c4_snow_demon', 'mob_c4_ice_fox'],
    sky_top: '#F3E9D2',
    sky_bottom: '#DCE7EA',
    far_mountain: '#B5C8CD',
    mid_mountain: '#7D99A1',
    near_hill: '#4C646B',
    pine_dark: '#28363A',
    pine_light: '#DCE7EA',
    mist: '#F7F1E3',
    water: '#2E8B8B',
    rock: '#494745',
  },
  {
    index: 5,
    stages: '41-50',
    name: '墨渊天宫',
    palette_hint: '紫金玄墨',
    boss_name: '混沌古神',
    boss_sprite: 'titan_chaos_god',
    monster_names: ['虚空天狗', '玄墨力士', '紫雷鬼卒', '古神残影'],
    monster_sprites: ['mob_c5_void_tengu', 'asura_titan', 'mob_c5_thunder_guard', 'minion'],
    sky_top: '#E8DEC8',
    sky_bottom: '#C9BDD4',
    far_mountain: '#8F7A9F',
    mid_mountain: '#5A416E',
    near_hill: '#352543',
    pine_dark: '#221D1A',
    pine_light: '#6C3B9E',
    mist: '#E9DFCE',
    water: '#6C3B9E',
    rock: '#312633',
  },
];

const NORMAL_SPRITE_CYCLE = ['asura_titan', 'tengu', 'minion'];

export function mergeStageThemesConfig(configThemes) {
  if (!Array.isArray(configThemes) || configThemes.length === 0) return DEFAULT_STAGE_THEMES;
  return configThemes.map((t, idx) => ({
    ...(DEFAULT_STAGE_THEMES[idx] ?? DEFAULT_STAGE_THEMES[0]),
    ...t,
  }));
}

export function getStageTheme(stage, themes = DEFAULT_STAGE_THEMES) {
  const index = Math.floor((Math.max(1, stage) - 1) / 10) % themes.length;
  return themes[index];
}

export function isMajorBossStage(stage) {
  return stage >= 5 && stage % 5 === 0;
}

/**
 * 根据当前关卡/波次/特殊事件概率生成怪物对象
 * - Boss / 大头目（每 5 关 ×10 血量）：使用对应章节专属四臂巨神原画
 * - 普通波次：判定 鸟居传送妖（仅低于历史最高层生效）→ 吞金宝箱妖 → 聚灵水鬼 → 章节专属妖魔
 */
export function createMonsterForState(state, mults = null, config = null, themes = DEFAULT_STAGE_THEMES, rng = Math.random) {
  const balance = config?.balance ?? {};
  const theme = getStageTheme(state.stage, themes);

  if (state.isBoss) {
    const isMajor = isMajorBossStage(state.stage);
    state.isMajorBoss = isMajor;
    const hp = getMonsterHp(state.stage, true, isMajor, balance, mults?.bossHpScale ?? 1);
    const spriteKey = theme.boss_sprite ?? (isMajor ? 'titan_storm_asura' : 'titan_flame_asura');
    return {
      name: isMajor ? `【巨神】${theme.boss_name}` : theme.boss_name,
      type: isMajor ? 'major_boss' : 'boss',
      spriteKey,
      hp,
      maxHp: hp,
    };
  }

  state.isMajorBoss = false;
  const hp = getMonsterHp(state.stage, false, false, balance, 1);

  const portarRate = state.stage < state.highestStage ? (mults?.portarRate ?? balance?.special_spawns?.portar_rate ?? 0.03) : 0;
  const chestersonRate = mults?.chestersonRate ?? balance?.special_spawns?.chesterson_rate ?? 0.08;
  const manniRate = mults?.manniManaRate ?? balance?.special_spawns?.manni_mana_rate ?? 0.05;

  const roll = rng();
  if (roll < portarRate) {
    return {
      name: '鸟居传送妖',
      type: 'portar',
      spriteKey: 'portar',
      hp,
      maxHp: hp,
    };
  }
  if (roll < portarRate + chestersonRate) {
    return {
      name: '吞金宝箱妖',
      type: 'chesterson',
      spriteKey: 'chesterson',
      hp,
      maxHp: hp,
    };
  }
  if (roll < portarRate + chestersonRate + manniRate) {
    return {
      name: '聚灵水鬼',
      type: 'manni',
      spriteKey: 'manni_mana',
      hp,
      maxHp: hp,
    };
  }

  const names = theme.monster_names ?? ['青林小鬼'];
  const nameIdx = Math.max(0, state.wave - 1) % names.length;
  const sprites = theme.monster_sprites ?? NORMAL_SPRITE_CYCLE;
  return {
    name: names[nameIdx],
    type: 'normal',
    spriteKey: sprites[nameIdx % sprites.length],
    hp,
    maxHp: hp,
  };
}

/**
 * 伤害结算 + 溢出溅射（Overflow Splash）+ 波次/Boss/特殊怪推进
 * - 默认溅射上限为 2 只（破甲重锤每级 +1），遇到 Boss 或传送门跳关时停止
 * - options.allowBossSplash 为 true 时（天诛天赋 + 天降圣击）允许跨 Boss 跳关
 */
export function applyDamageWithSplash(state, damageBN, mults = null, config = null, themes = DEFAULT_STAGE_THEMES, options = {}) {
  const balance = config?.balance ?? {};
  const monstersPerStage = balance.monsters_per_stage ?? 5;
  const bossMaxTimer = balance.boss_timer_seconds ?? 30;
  const rng = options.rng ?? Math.random;
  const splashMaxCount = mults?.splashMaxCount ?? 2;
  const allowBossSplash = Boolean(options.allowBossSplash);

  const summary = {
    killedCount: 0,
    splashedCount: 0,
    killedTypes: [],
    totalGold: BigNumber.ZERO,
    manaRestored: 0,
    portarJump: 0,
    stageCleared: false,
    clearedStage: 0,
    clearedStages: [],
    enteredBoss: false,
    isMajorBoss: false,
    newMonster: state.monster,
  };

  let remaining = BigNumber.from(damageBN);
  if (remaining.lte(0)) return summary;

  // 对当前目标造成伤害
  if (remaining.lt(state.monster.hp)) {
    state.monster.hp = state.monster.hp.sub(remaining);
    return summary;
  }

  // 循环结算击杀与溢出溅射
  let portarTriggered = false;
  let firstKill = true;

  while (true) {
    const killed = state.monster;
    const needed = killed.hp;
    remaining = remaining.sub(needed);
    if (remaining.lt(0)) remaining = BigNumber.ZERO;

    summary.killedCount += 1;
    summary.killedTypes.push(killed.type);
    if (!firstKill) {
      summary.splashedCount += 1;
    }
    firstKill = false;
    state.stats.totalKills += 1;

    // 发放金币
    const goldGain = getMonsterGold(state.stage, killed.type, mults, balance);
    summary.totalGold = summary.totalGold.add(goldGain);

    // 聚灵水鬼：恢复 +20 MP
    if (killed.type === 'manni') {
      const manaGain = mults?.manniManaRestore ?? balance?.special_spawns?.manni_mana_restore ?? 20;
      const before = state.mana;
      state.mana = Math.min(state.maxMana, state.mana + manaGain);
      summary.manaRestored += Math.round(state.mana - before);
    }

    // 鸟居传送妖：低于历史最高层时直接 +5 关
    if (killed.type === 'portar' && state.stage < state.highestStage) {
      const skip = mults?.portarStageSkip ?? balance?.special_spawns?.portar_stage_skip ?? 5;
      const targetStage = Math.min(state.highestStage, state.stage + skip);
      summary.portarJump = targetStage - state.stage;
      state.stage = targetStage;
      state.wave = 1;
      state.isBoss = false;
      state.isMajorBoss = false;
      state.bossFailed = false;
      state.bossTimer = bossMaxTimer;
      portarTriggered = true;
    } else if (state.isBoss) {
      // 击杀关卡头目：推进下一关并更新历史最高层
      summary.stageCleared = true;
      summary.clearedStage = state.stage;
      summary.clearedStages.push(state.stage);
      state.stage += 1;
      if (state.stage > state.highestStage) {
        state.highestStage = state.stage;
      }
      state.wave = 1;
      state.isBoss = false;
      state.isMajorBoss = false;
      state.bossFailed = false;
      state.bossTimer = bossMaxTimer;
    } else if (state.bossFailed) {
      // Boss 超时后的无限刷小怪循环（不自动进 Boss）
      state.wave = (state.wave % monstersPerStage) + 1;
      state.isBoss = false;
      state.isMajorBoss = false;
    } else if (state.wave < monstersPerStage) {
      state.wave += 1;
    } else {
      // 5 只小怪清空 -> 进入 30s 限时头目战
      state.isBoss = true;
      state.isMajorBoss = isMajorBossStage(state.stage);
      state.bossTimer = bossMaxTimer;
      state.bossMaxTimer = bossMaxTimer;
      summary.enteredBoss = true;
      summary.isMajorBoss = state.isMajorBoss;
    }

    // 生成下一只怪物
    state.monster = createMonsterForState(state, mults, config, themes, rng);
    summary.newMonster = state.monster;

    // 判定是否继续溢出溅射
    const blockedByBoss = state.isBoss && !allowBossSplash;
    const blockedByStageClear = summary.stageCleared && !allowBossSplash;
    if (
      remaining.lte(0) ||
      summary.splashedCount >= splashMaxCount ||
      portarTriggered ||
      blockedByBoss ||
      blockedByStageClear
    ) {
      break;
    }

    if (remaining.lt(state.monster.hp)) {
      state.monster.hp = state.monster.hp.sub(remaining);
      break;
    }
  }

  return summary;
}

/**
 * Boss 限时倒计时：超时不死亡不掉级，退回普通小怪无限刷金并弹出「再战头目」
 */
export function tickBossTimer(state, dt, mults = null, config = null, themes = DEFAULT_STAGE_THEMES, rng = Math.random) {
  if (!state.isBoss) return { timedOut: false };
  const bossMaxTimer = config?.balance?.boss_timer_seconds ?? 30;
  state.bossTimer = Math.max(0, state.bossTimer - dt);
  if (state.bossTimer <= 0) {
    state.isBoss = false;
    state.isMajorBoss = false;
    state.bossFailed = true;
    state.wave = 1;
    state.bossTimer = bossMaxTimer;
    state.monster = createMonsterForState(state, mults, config, themes, rng);
    return { timedOut: true, newMonster: state.monster };
  }
  return { timedOut: false };
}

/**
 * 点击顶栏「再战头目」按钮重开本关 Boss
 */
export function retryStageBoss(state, mults = null, config = null, themes = DEFAULT_STAGE_THEMES, rng = Math.random) {
  const bossMaxTimer = config?.balance?.boss_timer_seconds ?? 30;
  state.bossFailed = false;
  state.isBoss = true;
  state.isMajorBoss = isMajorBossStage(state.stage);
  state.bossTimer = bossMaxTimer;
  state.bossMaxTimer = bossMaxTimer;
  state.monster = createMonsterForState(state, mults, config, themes, rng);
  return {
    enteredBoss: true,
    isMajorBoss: state.isMajorBoss,
    newMonster: state.monster,
  };
}

export function scheduleNextFairyDelay(config = null, mults = null, rng = Math.random) {
  const range = config?.balance?.special_spawns?.fairy_interval_sec ?? [60, 90];
  const min = range[0] ?? 60;
  const max = range[1] ?? 90;
  const boost = mults?.fairyRateBoost ?? 1;
  return (min + rng() * Math.max(1, max - min)) / boost;
}

/**
 * 祥瑞精灵奖励：50% 大额金币（当前小怪 ×25），50% 免费随机释放一个未激活主动技能
 */
export function resolveFairyReward(state, mults = null, data = {}, config = null, rng = Math.random) {
  const skillsList = data.skills ?? config?.skills ?? [];
  const inactiveSkills = skillsList.filter((s) => (state.skills?.[s.id]?.activeRemaining ?? 0) <= 0);

  if (rng() < 0.5 || inactiveSkills.length === 0) {
    const amount = getMonsterGold(state.stage, 'fairy', mults, config?.balance);
    return { type: 'gold', amount };
  }

  const pickIdx = Math.min(inactiveSkills.length - 1, Math.floor(rng() * inactiveSkills.length));
  return { type: 'skill', skill: inactiveSkills[pickIdx] };
}

/**
 * 轮回转生：重置关卡、金币、剑圣、伙伴与技能；保留圣物、神器、装备、天赋点、历史最高层
 */
export function performPrestige(state, data = {}, config = null, rng = Math.random) {
  const balance = config?.balance ?? {};
  const unlockStage = balance.prestige_unlock_stage ?? 15;
  const bossMaxTimer = balance.boss_timer_seconds ?? 30;
  const mults = computeMultipliers(state, data, config);

  if (state.stage < unlockStage) {
    return { ok: false, reason: 'stage_locked', relicsGain: BigNumber.ZERO, startStage: state.stage };
  }

  const relicsGain = getPrestigeRelics(state.stage, unlockStage, mults.relicMult);
  if (relicsGain.lte(0)) {
    return { ok: false, reason: 'zero_relics', relicsGain: BigNumber.ZERO, startStage: state.stage };
  }

  state.relics = state.relics.add(relicsGain);
  state.totalRelicsEarned = state.totalRelicsEarned.add(relicsGain);
  state.prestigeCount = (state.prestigeCount ?? 0) + 1;

  const startStage = getPrestigeStartStage(state.highestStage, state.talents?.shrink_earth ?? 0);
  state.stage = startStage;
  state.wave = 1;
  state.isBoss = false;
  state.isMajorBoss = false;
  state.bossFailed = false;
  state.bossTimer = bossMaxTimer;
  state.bossMaxTimer = bossMaxTimer;

  state.gold = BigNumber.ZERO;
  state.swordmasterLevel = 1;
  state.pendingEquipmentDrop = null;

  for (const id of Object.keys(state.heroes ?? {})) {
    state.heroes[id] = 0;
  }
  for (const id of Object.keys(state.skills ?? {})) {
    state.skills[id] = {
      level: 0,
      activeRemaining: 0,
      activeTotal: 0,
      cooldownRemaining: 0,
      cooldownTotal: 0,
      fromFairy: false,
    };
  }

  const postMults = computeMultipliers(state, data, config);
  state.maxMana = postMults.manaMax;
  state.mana = postMults.manaMax;
  state.manaRegen = postMults.manaRegen;

  state.fever.charge = 0;
  state.fever.active = false;
  state.fever.remaining = 0;
  state.fever.recentTapTimestamps = [];

  state.pet.unlocked = state.highestStage > (balance.pet_fluffer?.unlock_stage ?? 3);
  state.pet.tapCounter = 0;

  state.monster = createMonsterForState(state, postMults, config, data.themes ?? DEFAULT_STAGE_THEMES, rng);

  return { ok: true, relicsGain, startStage, prestigeCount: state.prestigeCount };
}

