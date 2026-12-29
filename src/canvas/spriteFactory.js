/**
 * 东方水墨浮世绘 / 波普神域精灵与图标资产工厂（v3.6 WebP + 雪碧图合图版）
 * - 5 张背景与 29 张 UI 图标直接加载 WebP
 * - 53 张战斗精灵打包于 3 张 <=2048×2048 WebP 雪碧图合图（零冷启动 CPU 像素烘烤）
 * - Canvas2D 回退与 #fx-overlay-canvas 铜钱精灵按需懒切片并缓存
 */

const iconCache = new Map();
const battleSpriteCache = new Map();
const atlasImages = new Map();
const atlasFrames = new Map();

const REF_ICON_PATHS = {
  coin: './assets/icons/coin.webp',
  relic: './assets/icons/relic.webp',
  oni: './assets/icons/oni.webp',
  swordmaster: './assets/icons/hero_swordmaster.webp',
  skill_heavenly_strike: './assets/icons/skill_heavenly_strike.webp',
  skill_fire_sword: './assets/icons/skill_fire_sword.webp',
  skill_war_cry: './assets/icons/skill_war_cry.webp',
  skill_hand_of_midas: './assets/icons/skill_hand_of_midas.webp',
  skill_deadly_strike: './assets/icons/skill_deadly_strike.webp',
  skill_shadow_clone: './assets/icons/skill_shadow_clone.webp',
  weapon: './assets/icons/weapon.webp',
  head: './assets/icons/head.webp',
  charm: './assets/icons/charm.webp',
  artifact_economy: './assets/icons/artifact_economy.webp',
  artifact_damage: './assets/icons/artifact_damage.webp',
  artifact_utility: './assets/icons/artifact_utility.webp',
  hero_1: './assets/icons/hero_1.webp',
  hero_2: './assets/icons/hero_2.webp',
  hero_3: './assets/icons/hero_3.webp',
  hero_4: './assets/icons/hero_4.webp',
  hero_5: './assets/icons/hero_5.webp',
  hero_6: './assets/icons/hero_6.webp',
  hero_7: './assets/icons/hero_7.webp',
  hero_8: './assets/icons/hero_8.webp',
  hero_9: './assets/icons/hero_9.webp',
  hero_10: './assets/icons/hero_10.webp',
  pet_fluffer: './assets/icons/pet_fluffer.webp',
  fairy: './assets/icons/fairy.webp',
};

const BG_ASSET_PATHS = {
  bg_stage_1: './assets/bg/stage_1_pine_forest.webp',
  bg_stage_2: './assets/bg/stage_2_ukiyo_waves.webp',
  bg_stage_3: './assets/bg/stage_3_flame_mountain.webp',
  bg_stage_4: './assets/bg/stage_4_snow_torii.webp',
  bg_stage_5: './assets/bg/stage_5_ink_palace.webp',
};

const ATLAS_SPECS = {
  titans: {
    image: './assets/atlas/atlas_titans.webp',
    json: './assets/atlas/atlas_titans.json',
  },
  mobs: {
    image: './assets/atlas/atlas_mobs.webp',
    json: './assets/atlas/atlas_mobs.json',
  },
  combat: {
    image: './assets/atlas/atlas_combat.webp',
    json: './assets/atlas/atlas_combat.json',
  },
};

const DERIVED_SUFFIXES = [
  { suffix: '_flash', color: '#FFFDF8' },
  { suffix: '_rim', color: '#FFBE3B' },
  { suffix: '_ghost_red', color: '#E60023' },
  { suffix: '_ghost_gold', color: '#FFD000' },
  { suffix: '_ghost_dark', color: '#0D0D10' },
];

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

function sliceFrameToCanvas(entry) {
  const { image, frame } = entry;
  const canvas = document.createElement('canvas');
  canvas.width = frame.w;
  canvas.height = frame.h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
  return canvas;
}

let preloadPromise = null;

export function preloadAllAssets() {
  if (preloadPromise) return preloadPromise;

  const tasks = [];

  // 1. 仅拉取 3 张雪碧图合图 (JSON + WebP)
  for (const [atlasKey, spec] of Object.entries(ATLAS_SPECS)) {
    tasks.push(
      (async () => {
        try {
          const [metaResp, img] = await Promise.all([
            fetch(spec.json),
            loadImage(spec.image),
          ]);
          if (!metaResp.ok) {
            throw new Error(`Failed to load atlas metadata: ${spec.json} (HTTP ${metaResp.status})`);
          }
          const meta = await metaResp.json();
          atlasImages.set(atlasKey, img);
          const frames = meta?.frames ?? {};
          for (const [spriteKey, info] of Object.entries(frames)) {
            if (info?.frame) {
              atlasFrames.set(spriteKey, {
                atlasKey,
                image: img,
                frame: info.frame,
              });
            }
          }
        } catch (err) {
          console.warn(err.message);
        }
      })()
    );
  }

  // 2. 拉取 5 张章节 WebP 背景图
  for (const [key, src] of Object.entries(BG_ASSET_PATHS)) {
    tasks.push(
      loadImage(src)
        .then((img) => {
          battleSpriteCache.set(key, img);
        })
        .catch((err) => {
          console.warn(err.message);
        })
    );
  }

  // 3. 并行预暖 UI 图标缓存（去重，不阻塞战斗首帧渲染管线像素烘烤）
  const uniqueIconUrls = new Set(Object.values(REF_ICON_PATHS));
  for (const src of uniqueIconUrls) {
    tasks.push(
      loadImage(src).catch((err) => {
        console.warn(err.message);
      })
    );
  }

  preloadPromise = Promise.all(tasks);
  return preloadPromise;
}

export function getAtlasImages() {
  return atlasImages;
}

export function getAtlasFrames() {
  return atlasFrames;
}

export function getAtlasFrame(key) {
  return atlasFrames.get(key) ?? null;
}

export function getBattleSprite(key) {
  if (!key) return null;
  if (battleSpriteCache.has(key)) {
    return battleSpriteCache.get(key);
  }

  // 按需懒生成派生白闪/描边/残影（仅 Canvas2D 回退时触发，WebGL2 主路径零 CPU 烘烤）
  for (const { suffix, color } of DERIVED_SUFFIXES) {
    if (key.endsWith(suffix)) {
      const baseKey = key.slice(0, -suffix.length);
      const base = getBattleSprite(baseKey);
      if (!base || typeof document === 'undefined') return null;
      const derived = buildFlashCanvas(base, color);
      battleSpriteCache.set(key, derived);
      return derived;
    }
  }

  // 按需懒切片雪碧图帧（用于 #fx-overlay-canvas 铜钱与 Canvas2D 回退）
  const entry = atlasFrames.get(key);
  if (entry && typeof document !== 'undefined') {
    const sliced = sliceFrameToCanvas(entry);
    battleSpriteCache.set(key, sliced);
    return sliced;
  }

  return null;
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
      if ((sat > 55 && lum > 95) || lum > 196) {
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
