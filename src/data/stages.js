import { BigNumber } from '../core/bigNumber.js';
import {
  getMonsterHp,
  getMonsterGold,
  computeMultipliers,
  getPrestigeRelics,
  getPrestigeStartStage,
} from '../core/formulas.js';

export const MONSTER_VARIANTS = {
  normal: { id: 'normal', prefix: '', tagCls: '', haloColor: null, particleColor: '#FFD000', accentColor: '#FFFFFF' },
  crimson: { id: 'crimson', prefix: '赤煞', tagCls: 'type-var-crimson', haloColor: 'rgba(230, 0, 35, 0.34)', particleColor: '#FF3D00', accentColor: '#FFD000' },
  frost: { id: 'frost', prefix: '霜蚀', tagCls: 'type-var-frost', haloColor: 'rgba(0, 229, 255, 0.34)', particleColor: '#00E5FF', accentColor: '#E4FAFF' },
  thunder: { id: 'thunder', prefix: '雷殛', tagCls: 'type-var-thunder', haloColor: 'rgba(155, 77, 255, 0.36)', particleColor: '#B57BFF', accentColor: '#FFD000' },
  shadow: { id: 'shadow', prefix: '影蚀', tagCls: 'type-var-shadow', haloColor: 'rgba(230, 0, 35, 0.32)', particleColor: '#E60023', accentColor: '#0D0D10' },
  gilded: { id: 'gilded', prefix: '鎏金', tagCls: 'type-var-gilded', haloColor: 'rgba(255, 208, 0, 0.40)', particleColor: '#FFD000', accentColor: '#FFF4B0' },
  venom: { id: 'venom', prefix: '翠瘴', tagCls: 'type-var-venom', haloColor: 'rgba(0, 230, 118, 0.32)', particleColor: '#00E676', accentColor: '#CEFF60' },
};

const VARIANT_POOL = ['crimson', 'frost', 'thunder', 'shadow', 'gilded', 'venom'];
const AWAKENED_POOL = ['crimson', 'shadow', 'thunder', 'frost', 'gilded'];
const LORD_TITLES = ['领主', '妖将', '霸主', '鬼王', '统领'];
const NORMAL_ACCESSORIES = ['wisp_orbit', 'talisman_ring', 'blade_array', 'chains', 'halo_wheel'];
const LORD_ACCESSORY_PAIRS = [
  ['thunder_drums', 'crown_horns'],
  ['halo_wheel', 'wisp_orbit'],
  ['blade_array', 'talisman_ring'],
  ['halo_wheel', 'chains'],
  ['thunder_drums', 'blade_array'],
];

export const MONSTER_ROSTER = [
  { spriteKey: 'mob_c1_pine_goblin', name: '青林小鬼', chapters: [1], defaultBehavior: 'standard', escortCapable: true },
  { spriteKey: 'asura_titan', name: '苔石妖仆', chapters: [1, 3, 4, 5], defaultBehavior: 'colossus', escortCapable: true },
  { spriteKey: 'mob_c1_bamboo_spirit', name: '竹影山精', chapters: [1], defaultBehavior: 'standard', escortCapable: true },
  { spriteKey: 'minion', name: '松烟邪灵', chapters: [1, 2, 5], defaultBehavior: 'agile', escortCapable: true },
  { spriteKey: 'mob_new_kasa', name: '妖伞提灯', chapters: [1, 4], defaultBehavior: 'hover', escortCapable: true },
  { spriteKey: 'mob_c2_umibozu', name: '海坊主', chapters: [2], defaultBehavior: 'hover', escortCapable: false },
  { spriteKey: 'tengu', name: '潮影鬼', chapters: [2, 5], defaultBehavior: 'hover', escortCapable: true },
  { spriteKey: 'mob_c2_wave_crab', name: '浮浪蟹妖', chapters: [2], defaultBehavior: 'standard', escortCapable: true },
  { spriteKey: 'mob_new_orochi', name: '玄鳞妖蛇', chapters: [2, 1, 3], defaultBehavior: 'standard', escortCapable: false },
  { spriteKey: 'mob_c3_lava_imp', name: '熔岩童子', chapters: [3], defaultBehavior: 'agile', escortCapable: true },
  { spriteKey: 'mob_c3_cinder_oni', name: '焦炭妖兵', chapters: [3], defaultBehavior: 'standard', escortCapable: true },
  { spriteKey: 'mob_new_gashadokuro', name: '浮空骨铠将', chapters: [3, 5], defaultBehavior: 'hover', escortCapable: false },
  { spriteKey: 'mob_c4_snow_demon', name: '雪妖', chapters: [4], defaultBehavior: 'standard', escortCapable: true },
  { spriteKey: 'mob_c4_ice_fox', name: '寒雾妖狐', chapters: [4], defaultBehavior: 'agile', escortCapable: true },
  { spriteKey: 'mob_new_karakuri', name: '机巧傀儡兽', chapters: [4, 2, 3], defaultBehavior: 'colossus', escortCapable: false },
  { spriteKey: 'mob_c5_void_tengu', name: '虚空天狗', chapters: [5], defaultBehavior: 'hover', escortCapable: true },
  { spriteKey: 'mob_c5_thunder_guard', name: '紫雷鬼卒', chapters: [5], defaultBehavior: 'standard', escortCapable: true },
  { spriteKey: 'mob_new_hyakume', name: '百目妖瞳', chapters: [5, 1, 2], defaultBehavior: 'hover', escortCapable: true },
];

export const DEFAULT_STAGE_THEMES = [
  {
    index: 1,
    stages: '1-10',
    name: '烟雨松林',
    palette_hint: '青墨松绿',
    boss_name: '木甲阿修罗',
    boss_sprite: 'titan_wood_asura',
    monster_names: ['青林小鬼', '妖伞提灯', '竹影山精', '玄鳞妖蛇', '松烟邪灵', '苔石妖仆'],
    monster_sprites: ['mob_c1_pine_goblin', 'mob_new_kasa', 'mob_c1_bamboo_spirit', 'mob_new_orochi', 'minion', 'asura_titan'],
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
    monster_names: ['海坊主', '玄鳞妖蛇', '浮浪蟹妖', '百目妖瞳', '潮影鬼', '机巧傀儡兽'],
    monster_sprites: ['mob_c2_umibozu', 'mob_new_orochi', 'mob_c2_wave_crab', 'mob_new_hyakume', 'tengu', 'mob_new_karakuri'],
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
    monster_names: ['火鬼', '熔岩童子', '浮空骨铠将', '焦炭妖兵', '玄鳞妖蛇', '机巧傀儡兽'],
    monster_sprites: ['asura_titan', 'mob_c3_lava_imp', 'mob_new_gashadokuro', 'mob_c3_cinder_oni', 'mob_new_orochi', 'mob_new_karakuri'],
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
    monster_names: ['雪妖', '机巧傀儡兽', '寒雾妖狐', '妖伞提灯', '霜角鬼'],
    monster_sprites: ['mob_c4_snow_demon', 'mob_new_karakuri', 'mob_c4_ice_fox', 'mob_new_kasa', 'asura_titan'],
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
    monster_names: ['虚空天狗', '百目妖瞳', '紫雷鬼卒', '浮空骨铠将', '古神残影'],
    monster_sprites: ['mob_c5_void_tengu', 'mob_new_hyakume', 'mob_c5_thunder_guard', 'mob_new_gashadokuro', 'minion'],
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
  return configThemes.map((t, idx) => {
    const def = DEFAULT_STAGE_THEMES[idx] ?? DEFAULT_STAGE_THEMES[0];
    return {
      ...def,
      ...t,
      // 保留 v3.2 扩容的 5~6 种章节怪池（含 5 只新奇异剪影）
      monster_names: def.monster_names,
      monster_sprites: def.monster_sprites,
    };
  });
}

export function getStageTheme(stage, themes = DEFAULT_STAGE_THEMES) {
  const index = Math.floor((Math.max(1, stage) - 1) / 10) % themes.length;
  return themes[index];
}

export function isMajorBossStage(stage) {
  return stage >= 5 && stage % 5 === 0;
}

// 轻量确定性哈希（保证即使外部传入固定 rng=() => 0.99 也能轮换出丰富变体与剪影）
function waveHash(stage, wave, salt = 0) {
  let n = (stage * 374761393 + wave * 668265263 + salt * 2147483647) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function getRosterByKey(spriteKey) {
  return MONSTER_ROSTER.find((m) => m.spriteKey === spriteKey) ?? null;
}

/**
 * v3.2 百鬼万象怪物生成导演：
 * - 逢 5/0 关【巨神】：5 尊章节四臂巨神（>50 关轮回叠加觉醒异色与能量护盾）
 * - 普通关头目（1-4, 6-9...）：18 怪全池 × 异色 × 双配件 × 霸主/妖将称号 = 30+ 魔化精英领主
 * - 普通波次：70% 章节池 + 30% 跨章侵蚀（连续两波绝不重复骨架）+ P5 异色变种 + 双生/护卫三人组 + 配件 + 护盾
 */
export function createMonsterForState(state, mults = null, config = null, themes = DEFAULT_STAGE_THEMES, rng = Math.random) {
  const balance = config?.balance ?? {};
  const theme = getStageTheme(state.stage, themes);
  const stage = Math.max(1, state.stage ?? 1);
  const wave = Math.max(1, state.wave ?? 1);

  if (state.isBoss) {
    const isMajor = isMajorBossStage(stage);
    state.isMajorBoss = isMajor;
    const hp = getMonsterHp(stage, true, isMajor, balance, mults?.bossHpScale ?? 1);

    if (isMajor) {
      const spriteKey = theme.boss_sprite ?? 'titan_storm_asura';
      const loopCycle = Math.floor((stage - 1) / 50);
      if (loopCycle > 0) {
        const vId = AWAKENED_POOL[(loopCycle + Math.floor(stage / 5)) % AWAKENED_POOL.length];
        const v = MONSTER_VARIANTS[vId];
        return {
          name: `【觉醒】${v.prefix}·${theme.boss_name}`,
          type: 'major_boss',
          spriteKey,
          variant: vId,
          variantPrefix: v.prefix,
          formation: 'single',
          escorts: [],
          accessories: ['halo_wheel', 'thunder_drums', 'crown_horns'],
          behavior: 'colossus',
          scaleMult: 1.04,
          flipX: false,
          hasShield: true,
          shieldBroken: false,
          enraged: false,
          isEliteLord: false,
          hp,
          maxHp: hp,
        };
      }
      return {
        name: `【巨神】${theme.boss_name}`,
        type: 'major_boss',
        spriteKey,
        variant: 'normal',
        variantPrefix: '',
        formation: 'single',
        escorts: [],
        accessories: ['halo_wheel', 'crown_horns'],
        behavior: 'colossus',
        scaleMult: 1.0,
        flipX: false,
        hasShield: false,
        shieldBroken: false,
        enraged: false,
        isEliteLord: false,
        hp,
        maxHp: hp,
      };
    }

    // 普通关头目 -> 魔化精英领主（前 5 关保持本章松林主题，后续全池轮换）
    const chRoster = MONSTER_ROSTER.filter((m) => m.chapters.includes(theme.index));
    const orderedPool = stage <= 5
      ? chRoster
      : [
          ...chRoster,
          ...MONSTER_ROSTER.filter((m) => !m.chapters.includes(theme.index)),
        ];
    let pickIdx = (stage * 3 + Math.floor(waveHash(stage, 9, 1) * orderedPool.length)) % orderedPool.length;
    if (orderedPool[pickIdx].spriteKey === state._lastMonsterKey && orderedPool.length > 1) {
      pickIdx = (pickIdx + 1) % orderedPool.length;
    }
    const base = orderedPool[pickIdx];
    state._lastMonsterKey = base.spriteKey;

    const vId = VARIANT_POOL[(stage * 2 + theme.index) % VARIANT_POOL.length];
    const v = MONSTER_VARIANTS[vId];
    const lordTitle = LORD_TITLES[stage % LORD_TITLES.length];
    const accessories = LORD_ACCESSORY_PAIRS[stage % LORD_ACCESSORY_PAIRS.length];
    return {
      name: `${v.prefix}${lordTitle}·${base.name}`,
      type: 'boss',
      spriteKey: base.spriteKey,
      variant: vId,
      variantPrefix: v.prefix,
      formation: 'single',
      escorts: [],
      accessories: [...accessories],
      behavior: 'colossus',
      scaleMult: 1.24,
      flipX: stage % 3 === 0,
      hasShield: stage % 2 === 0,
      shieldBroken: false,
      enraged: false,
      isEliteLord: true,
      hp,
      maxHp: hp,
    };
  }

  state.isMajorBoss = false;
  const hp = getMonsterHp(stage, false, false, balance, 1);
  const isVeryFirstWave = stage === 1 && wave === 1;

  // 第 1 关第 1 波强制刷烟雨松林代表怪「青林小鬼」，确保首屏主题 100% 对齐
  if (isVeryFirstWave) {
    state._lastMonsterKey = 'mob_c1_pine_goblin';
    return {
      name: '青林小鬼',
      type: 'normal',
      spriteKey: 'mob_c1_pine_goblin',
      variant: 'normal',
      variantPrefix: '',
      formation: 'single',
      escorts: [],
      accessories: [],
      behavior: 'standard',
      scaleMult: 1.0,
      flipX: false,
      hasShield: false,
      shieldBroken: false,
      enraged: false,
      isEliteLord: false,
      hp,
      maxHp: hp,
    };
  }

  const portarRate = stage < state.highestStage ? (mults?.portarRate ?? balance?.special_spawns?.portar_rate ?? 0.03) : 0;
  const chestersonRate = mults?.chestersonRate ?? balance?.special_spawns?.chesterson_rate ?? 0.08;
  const manniRate = mults?.manniManaRate ?? balance?.special_spawns?.manni_mana_rate ?? 0.05;

  const roll = rng();
  if (roll < portarRate) {
    return {
      name: '鸟居传送妖',
      type: 'portar',
      spriteKey: 'portar',
      variant: 'normal',
      variantPrefix: '',
      formation: 'single',
      escorts: [],
      accessories: [],
      behavior: 'hover',
      scaleMult: 1.0,
      flipX: false,
      hasShield: false,
      shieldBroken: false,
      enraged: false,
      isEliteLord: false,
      hp,
      maxHp: hp,
    };
  }
  if (roll < portarRate + chestersonRate) {
    return {
      name: '吞金宝箱妖',
      type: 'chesterson',
      spriteKey: 'chesterson',
      variant: 'normal',
      variantPrefix: '',
      formation: 'single',
      escorts: [],
      accessories: [],
      behavior: 'standard',
      scaleMult: 1.0,
      flipX: false,
      hasShield: false,
      shieldBroken: false,
      enraged: false,
      isEliteLord: false,
      hp,
      maxHp: hp,
    };
  }
  if (roll < portarRate + chestersonRate + manniRate) {
    return {
      name: '聚灵水鬼',
      type: 'manni',
      spriteKey: 'manni_mana',
      variant: 'normal',
      variantPrefix: '',
      formation: 'single',
      escorts: [],
      accessories: [],
      behavior: 'hover',
      scaleMult: 1.0,
      flipX: false,
      hasShield: false,
      shieldBroken: false,
      enraged: false,
      isEliteLord: false,
      hp,
      maxHp: hp,
    };
  }

  // 普通波次：前 5 关锁定本章松林池；第 6 关起启用 70% 章节池 / 30% 跨章侵蚀，绝不连续重复同一骨架
  const names = theme.monster_names ?? ['青林小鬼'];
  const sprites = theme.monster_sprites ?? NORMAL_SPRITE_CYCLE;
  const hPick = waveHash(stage, wave, 11);
  const hInvade = waveHash(stage, wave, 23);
  const hVar = waveHash(stage, wave, 37);
  const hForm = waveHash(stage, wave, 53);
  const hBehav = waveHash(stage, wave, 71);
  const hAcc = waveHash(stage, wave, 89);

  let picked = null;
  if (stage >= 6 && hInvade < 0.30) {
    const others = MONSTER_ROSTER.filter((m) => !m.chapters.includes(theme.index) && m.spriteKey !== state._lastMonsterKey);
    if (others.length > 0) {
      picked = others[Math.floor(hPick * others.length) % others.length];
    }
  }
  if (!picked) {
    const chEntries = sprites.map((sk, idx) => ({
      spriteKey: sk,
      name: names[idx] ?? getRosterByKey(sk)?.name ?? '妖魔',
      defaultBehavior: getRosterByKey(sk)?.defaultBehavior ?? 'standard',
    }));
    const nonRepeat = chEntries.filter((e) => e.spriteKey !== state._lastMonsterKey);
    const pool = nonRepeat.length > 0 ? nonRepeat : chEntries;
    picked = pool[(wave + stage + Math.floor(hPick * pool.length)) % pool.length];
  }
  state._lastMonsterKey = picked.spriteKey;

  // 第 2 波起全面解锁异色、配件、编队与护盾
  let variantId = 'normal';
  if (!isVeryFirstWave && hVar < 0.58) {
    variantId = VARIANT_POOL[Math.floor(waveHash(stage, wave, 41) * VARIANT_POOL.length) % VARIANT_POOL.length];
  }
  const vMeta = MONSTER_VARIANTS[variantId];

  // 编队（三人护卫 / 双生并列）
  let formation = 'single';
  let escorts = [];
  if (!isVeryFirstWave && hForm < 0.14) {
    formation = 'trio';
    const escortPool = MONSTER_ROSTER.filter((m) => m.escortCapable && m.spriteKey !== picked.spriteKey);
    const eMeta = escortPool[Math.floor(waveHash(stage, wave, 61) * escortPool.length) % escortPool.length] ?? picked;
    const eVar = hVar < 0.35 ? VARIANT_POOL[(theme.index + wave) % VARIANT_POOL.length] : variantId;
    escorts = [
      { spriteKey: eMeta.spriteKey, variant: eVar, side: -1, offsetX: -82, threshold: 0.68, alive: true, burstColor: vMeta.particleColor },
      { spriteKey: eMeta.spriteKey, variant: eVar, side: 1, offsetX: 82, threshold: 0.34, alive: true, burstColor: vMeta.particleColor },
    ];
  } else if (!isVeryFirstWave && hForm < 0.26) {
    formation = 'twins';
    const twinVar = VARIANT_POOL[(theme.index + wave + 2) % VARIANT_POOL.length];
    escorts = [
      { spriteKey: picked.spriteKey, variant: twinVar, side: 1, offsetX: 48, threshold: 0.48, alive: true, burstColor: MONSTER_VARIANTS[twinVar].particleColor },
    ];
  }

  // 体型 & 行为词条
  let behavior = picked.defaultBehavior ?? 'standard';
  let scaleMult = 1.0;
  let flipX = waveHash(stage, wave, 97) < 0.36;
  if (!isVeryFirstWave && formation === 'single') {
    if (hBehav < 0.14) {
      behavior = 'colossus';
      scaleMult = 1.14;
    } else if (hBehav < 0.32) {
      behavior = 'agile';
      scaleMult = 0.88;
      flipX = true;
    }
  } else if (formation === 'twins') {
    scaleMult = 0.80;
    flipX = false;
  }

  // 程序化剪影配件与可破碎能量盾
  const accessories = [];
  if (!isVeryFirstWave && hAcc < 0.34) {
    accessories.push(NORMAL_ACCESSORIES[Math.floor(waveHash(stage, wave, 103) * NORMAL_ACCESSORIES.length) % NORMAL_ACCESSORIES.length]);
  }
  const hasShield = !isVeryFirstWave && waveHash(stage, wave, 113) < 0.18;

  // 组合简短响亮的怪物名称
  let displayName = picked.name;
  if (formation === 'twins') {
    displayName = `双生·${picked.name}`;
  } else if (formation === 'trio') {
    displayName = `护卫·${picked.name}`;
  } else if (vMeta.prefix) {
    displayName = `${vMeta.prefix}·${picked.name}`;
  }

  return {
    name: displayName,
    type: 'normal',
    spriteKey: picked.spriteKey,
    variant: variantId,
    variantPrefix: vMeta.prefix,
    formation,
    escorts,
    accessories,
    behavior,
    scaleMult,
    flipX,
    hasShield,
    shieldBroken: false,
    enraged: false,
    isEliteLord: false,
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
      state.failedBossSnapshot = null;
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
      state.failedBossSnapshot = null;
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
 * Boss 限时倒计时：超时不死亡不掉级，保存残血快照供激励广告复活，退回普通小怪无限刷金并弹出「再战头目」
 */
export function tickBossTimer(state, dt, mults = null, config = null, themes = DEFAULT_STAGE_THEMES, rng = Math.random) {
  if (!state.isBoss) return { timedOut: false };
  const bossMaxTimer = config?.balance?.boss_timer_seconds ?? 30;
  state.bossTimer = Math.max(0, state.bossTimer - dt);
  if (state.bossTimer <= 0) {
    state.failedBossSnapshot = state.monster
      ? {
          stage: state.stage,
          isMajorBoss: Boolean(state.isMajorBoss),
          monster: {
            ...state.monster,
            hp: BigNumber.from(state.monster.hp),
            maxHp: BigNumber.from(state.monster.maxHp),
            escorts: Array.isArray(state.monster.escorts) ? state.monster.escorts.map((e) => ({ ...e })) : [],
            accessories: Array.isArray(state.monster.accessories) ? [...state.monster.accessories] : [],
          },
        }
      : null;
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
  state.failedBossSnapshot = null;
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

/**
 * 激励广告失败复活：恢复刚才超时 Boss 的剩余血量并续加 bonusSeconds（默认 20s）继续斩杀
 */
export function reviveFailedBoss(state, bonusSeconds = 20, mults = null, config = null, themes = DEFAULT_STAGE_THEMES, rng = Math.random) {
  const snap = state.failedBossSnapshot;
  const safeBonus = Math.max(5, Number(bonusSeconds) || 20);
  if (!snap || snap.stage !== state.stage || !snap.monster) {
    return { ok: false, reason: 'no_snapshot' };
  }
  state.bossFailed = false;
  state.isBoss = true;
  state.isMajorBoss = Boolean(snap.isMajorBoss);
  state.bossTimer = safeBonus;
  state.bossMaxTimer = safeBonus;
  state.monster = {
    ...snap.monster,
    hp: BigNumber.from(snap.monster.hp),
    maxHp: BigNumber.from(snap.monster.maxHp),
    escorts: Array.isArray(snap.monster.escorts) ? snap.monster.escorts.map((e) => ({ ...e })) : [],
    accessories: Array.isArray(snap.monster.accessories) ? [...snap.monster.accessories] : [],
  };
  if (state.monster.hp.lte(0)) {
    state.monster.hp = BigNumber.ONE;
  }
  state.failedBossSnapshot = null;
  return {
    ok: true,
    enteredBoss: true,
    isMajorBoss: state.isMajorBoss,
    newMonster: state.monster,
    bonusSeconds: safeBonus,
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
  const unlockStage = balance.prestige_unlock_stage ?? 40;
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
  state.failedBossSnapshot = null;
  state.bossTimer = bossMaxTimer;
  state.bossMaxTimer = bossMaxTimer;

  state.gold = BigNumber.ZERO;
  state.swordmasterLevel = 1;
  state.pendingEquipmentDrop = null;

  for (const id of Object.keys(state.heroes ?? {})) {
    state.heroes[id] = 0;
  }
  for (const id of Object.keys(state.heroStars ?? {})) {
    state.heroStars[id] = 0;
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
  state.skillManaReduce = postMults.skillManaReduce ?? 0;

  state.fever.charge = 0;
  state.fever.combo = 0;
  state.fever.energy = 0;
  state.fever.active = false;
  state.fever.remaining = 0;
  state.fever.recentTapTimestamps = [];

  state.pet.unlocked = state.highestStage > (balance.pet_fluffer?.unlock_stage ?? 3);
  state.pet.tapCounter = 0;

  state.monster = createMonsterForState(state, postMults, config, data.themes ?? DEFAULT_STAGE_THEMES, rng);

  return { ok: true, relicsGain, startStage, prestigeCount: state.prestigeCount };
}

