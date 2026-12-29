/**
 * 东方水墨浮世绘精细模型与图标资产工厂
 * - 主体精灵、背景与核心 UI 图标均直接加载自 assets/（提取自用户提供的 assets_reference/ 图鉴）
 * - 齿轮设置与天赋系印记等图鉴未覆盖的小图标保留程序化 16×16 像素兜底
 */

const iconCache = new Map();
const battleSpriteCache = new Map();

const REF_ICON_PATHS = {
  coin: './assets/icons/coin.png',
  relic: './assets/icons/relic.png',
  oni: './assets/icons/oni.png',
  swordmaster: './assets/icons/hero_swordmaster.png',
  skill_heavenly_strike: './assets/icons/skill_heavenly_strike.png',
  skill_fire_sword: './assets/icons/skill_fire_sword.png',
  skill_war_cry: './assets/icons/skill_war_cry.png',
  skill_hand_of_midas: './assets/icons/skill_hand_of_midas.png',
  skill_deadly_strike: './assets/icons/skill_deadly_strike.png',
  skill_shadow_clone: './assets/icons/skill_shadow_clone.png',
  weapon: './assets/icons/weapon.png',
  head: './assets/icons/head.png',
  charm: './assets/icons/charm.png',
  artifact_economy: './assets/icons/artifact_economy.png',
  artifact_damage: './assets/icons/artifact_damage.png',
  artifact_utility: './assets/icons/artifact_utility.png',
  hero_1: './assets/icons/hero_1.png',
  hero_2: './assets/icons/hero_2.png',
  hero_3: './assets/icons/hero_3.png',
  hero_4: './assets/icons/hero_4.png',
  hero_5: './assets/icons/hero_5.png',
  hero_6: './assets/icons/hero_6.png',
  hero_7: './assets/icons/hero_7.png',
  hero_8: './assets/icons/hero_8.png',
  hero_9: './assets/icons/hero_9.png',
  hero_10: './assets/icons/hero_10.png',
  pet_fluffer: './assets/icons/pet_fluffer.png',
  fairy: './assets/icons/fairy.png',
};

const BATTLE_ASSET_PATHS = {
  bg_stage_1: './assets/bg/stage_1_pine_forest.png',
  bg_stage_2: './assets/bg/stage_2_ukiyo_waves.png',
  bg_stage_3: './assets/bg/stage_3_flame_mountain.png',
  bg_stage_4: './assets/bg/stage_4_snow_torii.png',
  bg_stage_5: './assets/bg/stage_5_ink_palace.png',
  titan_wood_asura: './assets/sprites/titan_wood_asura.png',
  titan_storm_asura: './assets/sprites/titan_storm_asura.png',
  titan_flame_asura: './assets/sprites/titan_flame_asura.png',
  titan_frost_asura: './assets/sprites/titan_frost_asura.png',
  titan_chaos_god: './assets/sprites/titan_chaos_god.png',
  asura_titan: './assets/sprites/asura_titan.png',
  asura_defeated: './assets/sprites/asura_defeated.png',
  tengu: './assets/sprites/tengu.png',
  minion: './assets/sprites/minion.png',
  mob_c1_pine_goblin: './assets/sprites/mob_c1_pine_goblin.png',
  mob_c1_bamboo_spirit: './assets/sprites/mob_c1_bamboo_spirit.png',
  mob_c2_umibozu: './assets/sprites/mob_c2_umibozu.png',
  mob_c2_wave_crab: './assets/sprites/mob_c2_wave_crab.png',
  mob_c3_lava_imp: './assets/sprites/mob_c3_lava_imp.png',
  mob_c3_cinder_oni: './assets/sprites/mob_c3_cinder_oni.png',
  mob_c4_snow_demon: './assets/sprites/mob_c4_snow_demon.png',
  mob_c4_ice_fox: './assets/sprites/mob_c4_ice_fox.png',
  mob_c5_void_tengu: './assets/sprites/mob_c5_void_tengu.png',
  mob_c5_thunder_guard: './assets/sprites/mob_c5_thunder_guard.png',
  mob_new_hyakume: './assets/sprites/mob_new_hyakume.png',
  mob_new_orochi: './assets/sprites/mob_new_orochi.png',
  mob_new_kasa: './assets/sprites/mob_new_kasa.png',
  mob_new_gashadokuro: './assets/sprites/mob_new_gashadokuro.png',
  mob_new_karakuri: './assets/sprites/mob_new_karakuri.png',
  chesterson: './assets/sprites/chesterson.png',
  portar: './assets/sprites/portar.png',
  manni_mana: './assets/sprites/manni_mana.png',
  fairy: './assets/icons/fairy.png',
  floating_rock_1: './assets/sprites/floating_rock_1.png',
  floating_rock_2: './assets/sprites/floating_rock_2.png',
  floating_rock_3: './assets/sprites/floating_rock_3.png',
  swordmaster_idle: './assets/sprites/swordmaster_idle.png',
  swordmaster_slash: './assets/sprites/swordmaster_slash.png',
  swordmaster_uppercut: './assets/sprites/swordmaster_uppercut.png',
  swordmaster_thrust: './assets/sprites/swordmaster_thrust.png',
  swordmaster_spin: './assets/sprites/swordmaster_spin.png',
  coin_pixel: './assets/sprites/coin.png',
  ink_splash: './assets/sprites/ink_splash.png',
  hero_1: './assets/sprites/hero_1.png',
  hero_2: './assets/sprites/hero_2.png',
  hero_3: './assets/sprites/hero_3.png',
  hero_4: './assets/sprites/hero_4.png',
  hero_5: './assets/sprites/hero_5.png',
  hero_6: './assets/sprites/hero_6.png',
  hero_7: './assets/sprites/hero_7.png',
  hero_8: './assets/sprites/hero_8.png',
  hero_9: './assets/sprites/hero_9.png',
  hero_10: './assets/sprites/hero_10.png',
  hero_shadow_clone: './assets/sprites/hero_shadow_clone.png',
  pet_fluffer: './assets/icons/pet_fluffer.png',
  equip_weapon: './assets/icons/weapon.png',
  equip_head: './assets/icons/head.png',
  equip_charm: './assets/icons/charm.png',
};

const GHOSTABLE_HEROES = new Set([
  'swordmaster_idle',
  'swordmaster_slash',
  'swordmaster_uppercut',
  'swordmaster_thrust',
  'swordmaster_spin',
]);

const FLASHABLE_MONSTERS = new Set([
  'titan_wood_asura',
  'titan_storm_asura',
  'titan_flame_asura',
  'titan_frost_asura',
  'titan_chaos_god',
  'asura_titan',
  'tengu',
  'minion',
  'mob_c1_pine_goblin',
  'mob_c1_bamboo_spirit',
  'mob_c2_umibozu',
  'mob_c2_wave_crab',
  'mob_c3_lava_imp',
  'mob_c3_cinder_oni',
  'mob_c4_snow_demon',
  'mob_c4_ice_fox',
  'mob_c5_void_tengu',
  'mob_c5_thunder_guard',
  'mob_new_hyakume',
  'mob_new_orochi',
  'mob_new_kasa',
  'mob_new_gashadokuro',
  'mob_new_karakuri',
  'chesterson',
  'portar',
  'manni_mana',
]);

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load asset: ${src}`));
    img.src = src;
  });
}

function buildFlashCanvas(img, color = '#FFFDF8') {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

let preloadPromise = null;

export function preloadAllAssets() {
  if (preloadPromise) return preloadPromise;
  const entries = Object.entries(BATTLE_ASSET_PATHS).map(async ([key, src]) => {
    try {
      const img = await loadImage(src);
      battleSpriteCache.set(key, img);
      if (FLASHABLE_MONSTERS.has(key)) {
        battleSpriteCache.set(`${key}_flash`, buildFlashCanvas(img, '#FFFDF8'));
        battleSpriteCache.set(`${key}_rim`, buildFlashCanvas(img, '#FFBE3B'));
      }
      if (GHOSTABLE_HEROES.has(key)) {
        battleSpriteCache.set(`${key}_ghost_red`, buildFlashCanvas(img, '#E60023'));
        battleSpriteCache.set(`${key}_ghost_gold`, buildFlashCanvas(img, '#FFD000'));
        battleSpriteCache.set(`${key}_ghost_dark`, buildFlashCanvas(img, '#0D0D10'));
      }
    } catch (err) {
      console.warn(err.message);
    }
  });

  // 预暖 UI 图标缓存（去重）
  const uniqueIconUrls = new Set(Object.values(REF_ICON_PATHS));
  for (const src of uniqueIconUrls) {
    entries.push(
      loadImage(src).catch((err) => {
        console.warn(err.message);
      })
    );
  }

  preloadPromise = Promise.all(entries);
  return preloadPromise;
}

export function getBattleSprite(key) {
  return battleSpriteCache.get(key) ?? null;
}

export const MONSTER_VARIANT_STYLES = {
  crimson: { label: '赤煞', primary: [224, 30, 48], highlight: [255, 212, 72], shadow: [56, 10, 18] },
  frost: { label: '霜蚀', primary: [48, 198, 255], highlight: [228, 250, 255], shadow: [12, 34, 62] },
  thunder: { label: '雷殛', primary: [148, 72, 255], highlight: [255, 216, 48], shadow: [30, 12, 56] },
  shadow: { label: '影蚀', primary: [32, 28, 42], highlight: [245, 20, 54], shadow: [10, 10, 14] },
  gilded: { label: '鎏金', primary: [242, 184, 34], highlight: [255, 244, 176], shadow: [66, 44, 8] },
  venom: { label: '翠瘴', primary: [38, 224, 118], highlight: [206, 255, 96], shadow: [42, 16, 56] },
};

function clampByte(n) {
  return n < 0 ? 0 : (n > 255 ? 255 : Math.round(n));
}

function buildVariantCanvas(img, variantId) {
  const style = MONSTER_VARIANT_STYLES[variantId];
  if (!style) return img;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return img;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  const [pr, pg, pb] = style.primary;
  const [hr, hg, hb] = style.highlight;
  const [sr, sg, sb] = style.shadow;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 8) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // 保护 Persona 5 锐利黑描边不被染色糊掉
    if (lum < 34) continue;

    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const sat = maxC - minC;
    const lumNorm = lum / 255;

    let tr;
    let tg;
    let tb;
    if (variantId === 'shadow') {
      // P5 阴影怪质感：深曜黑身躯 + 高反差猩红高光与瞳纹
      if (sat > 55 && lum > 95 || lum > 196) {
        const boost = Math.min(1.25, 0.72 + lumNorm * 0.58);
        tr = hr * boost;
        tg = hg * boost;
        tb = hb * boost;
      } else {
        const dark = lumNorm * 0.44;
        tr = pr * (0.4 + dark) + 22 * dark;
        tg = pg * (0.4 + dark) + 12 * dark;
        tb = pb * (0.4 + dark) + 36 * dark;
      }
    } else {
      const hiThreshold = variantId === 'crimson' ? 180 : 175;
      if (lum > hiThreshold) {
        const ht = Math.min(1, (lum - hiThreshold) / (255 - hiThreshold));
        const midBoost = 0.78 + lumNorm * 0.34;
        tr = pr * midBoost * (1 - ht) + hr * ht;
        tg = pg * midBoost * (1 - ht) + hg * ht;
        tb = pb * midBoost * (1 - ht) + hb * ht;
      } else {
        const mt = Math.max(0, Math.min(1, (lum - 34) / (hiThreshold - 34)));
        const satLift = 0.85 + (sat / 255) * 0.25;
        tr = (sr * (1 - mt) + pr * mt) * satLift;
        tg = (sg * (1 - mt) + pg * mt) * satLift;
        tb = (sb * (1 - mt) + pb * mt) * satLift;
      }
    }

    const blend = Math.min(1, (lum - 30) / 45) * 0.88;
    d[i] = clampByte(r * (1 - blend) + tr * blend);
    d[i + 1] = clampByte(g * (1 - blend) + tg * blend);
    d[i + 2] = clampByte(b * (1 - blend) + tb * blend);
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export function getMonsterVariantSprite(spriteKey, variantId = 'normal') {
  const base = getBattleSprite(spriteKey);
  if (!base || !variantId || variantId === 'normal' || !MONSTER_VARIANT_STYLES[variantId]) {
    return base;
  }
  const cacheKey = `${spriteKey}__var_${variantId}`;
  if (battleSpriteCache.has(cacheKey)) {
    return battleSpriteCache.get(cacheKey);
  }
  try {
    if (typeof document === 'undefined') return base;
    const recolored = buildVariantCanvas(base, variantId);
    battleSpriteCache.set(cacheKey, recolored);
    return recolored;
  } catch (err) {
    console.warn(`Variant recolor failed for ${cacheKey}:`, err);
    return base;
  }
}

// ── 兜底程序化 16×16 像素图标（仅用于图鉴未包含的齿轮与天赋印记）──
const FALLBACK_COLORS = {
  '.': null,
  k: '#0D0D10',
  c: '#E60023',
  g: '#FFFFFF',
  y: '#FFD000',
  b: '#FFD000',
  r: '#E60023',
  j: '#00E5FF',
  l: '#72F5FF',
  p: '#FFFFFF',
};

const FALLBACK_SPRITES = {
  gear: [
    '................',
    '......kkkk......',
    '......kggk......',
    '..kk.kggggk.kk..',
    '.kggkkggggkkggk.',
    '.kggggkkkkggggk.',
    '..kggkcccckggk..',
    '.kggkckkkkckggk.',
    '.kggkckkkkckggk.',
    '..kggkcccckggk..',
    '.kggggkkkkggggk.',
    '.kggkkbbbbkkggk.',
    '..kk.kbbbbk.kk..',
    '......kbbk......',
    '......kkkk......',
    '................',
  ],
  talent_slash: [
    '................',
    '...........kk...',
    '.........kkrgk..',
    '........krggk...',
    '......kkrggk....',
    '.....krggkk.....',
    '...kkrgkk.......',
    '..krggk.........',
    '..kkk...........',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  talent_legion: [
    '................',
    '......kkkk......',
    '.....kjjjjk.....',
    '....kjjlljjk....',
    '...kjjkppkjjk...',
    '...kjjjjjjjjk...',
    '....kjjjjjjk....',
    '.....kcccck.....',
    '....kjjjjjjk....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  talent_fortune: [
    '................',
    '......kkkk......',
    '....kkggggkk....',
    '...kggyyyyggk...',
    '...kggkggkggk...',
    '...kggbbbbggk...',
    '....kkggggkk....',
    '......kbbk......',
    '.....kggggk.....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
};

export function isRefIcon(key) {
  return Boolean(REF_ICON_PATHS[key]);
}

export function getPixelIcon(key) {
  if (REF_ICON_PATHS[key]) {
    return REF_ICON_PATHS[key];
  }
  const safeKey = FALLBACK_SPRITES[key] ? key : 'gear';
  if (iconCache.has(safeKey)) {
    return iconCache.get(safeKey);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rows = FALLBACK_SPRITES[safeKey];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const color = FALLBACK_COLORS[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const url = canvas.toDataURL('image/png');
  iconCache.set(safeKey, url);
  return url;
}
