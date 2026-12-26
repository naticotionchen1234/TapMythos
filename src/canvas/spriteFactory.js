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
  hero_1: './assets/icons/hero_swordmaster.png',
  hero_2: './assets/icons/hero_2.png',
  hero_3: './assets/icons/hero_1.png',
  hero_4: './assets/icons/hero_4.png',
  hero_5: './assets/icons/hero_3.png',
  hero_6: './assets/icons/hero_6.png',
  hero_7: './assets/icons/hero_2.png',
  hero_8: './assets/sprites/swordmaster_thrust.png',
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
  titan_storm_asura: './assets/sprites/titan_storm_asura.png',
  titan_flame_asura: './assets/sprites/titan_flame_asura.png',
  asura_titan: './assets/sprites/asura_titan.png',
  asura_defeated: './assets/sprites/asura_defeated.png',
  tengu: './assets/sprites/tengu.png',
  minion: './assets/sprites/minion.png',
  chesterson: './assets/sprites/chesterson.png',
  portar: './assets/sprites/portar.png',
  manni_mana: './assets/sprites/manni_mana.png',
  fairy: './assets/icons/fairy.png',
  floating_rock_1: './assets/sprites/floating_rock_1.png',
  floating_rock_2: './assets/sprites/floating_rock_2.png',
  floating_rock_3: './assets/sprites/floating_rock_3.png',
  swordmaster_idle: './assets/sprites/swordmaster_idle.png',
  swordmaster_slash: './assets/sprites/swordmaster_slash.png',
  swordmaster_thrust: './assets/sprites/swordmaster_thrust.png',
  swordmaster_spin: './assets/sprites/swordmaster_spin.png',
  coin_pixel: './assets/sprites/coin.png',
  ink_splash: './assets/sprites/ink_splash.png',
  hero_1: './assets/icons/hero_swordmaster.png',
  hero_2: './assets/icons/hero_2.png',
  hero_3: './assets/icons/hero_1.png',
  hero_4: './assets/icons/hero_4.png',
  hero_5: './assets/icons/hero_3.png',
  hero_6: './assets/icons/hero_6.png',
  hero_7: './assets/icons/hero_2.png',
  hero_8: './assets/sprites/swordmaster_thrust.png',
  hero_9: './assets/icons/hero_9.png',
  hero_10: './assets/icons/hero_10.png',
  hero_shadow_clone: './assets/icons/hero_shadow_clone.png',
  pet_fluffer: './assets/icons/pet_fluffer.png',
  equip_weapon: './assets/icons/weapon.png',
  equip_head: './assets/icons/head.png',
  equip_charm: './assets/icons/charm.png',
};

const FLASHABLE_MONSTERS = new Set([
  'titan_storm_asura',
  'titan_flame_asura',
  'asura_titan',
  'tengu',
  'minion',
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

// ── 兜底程序化 16×16 像素图标（仅用于图鉴未包含的齿轮与天赋印记）──
const FALLBACK_COLORS = {
  '.': null,
  k: '#221D1A',
  c: '#E4D5B7',
  g: '#F2B705',
  y: '#FFE478',
  b: '#A87C04',
  r: '#C93B2B',
  j: '#2E8B8B',
  l: '#5BC2BE',
  p: '#F3E9D2',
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
