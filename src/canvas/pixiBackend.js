import {
  WebGLRenderer,
  Container,
  Sprite,
  Graphics,
  Text,
  Texture,
  ImageSource,
  CanvasSource,
  Rectangle,
  ParticleContainer,
  Particle,
} from '../../vendor/pixi.min.mjs';
import {
  getAtlasImages,
  getAtlasFrames,
  getBattleSprite,
  MONSTER_VARIANT_STYLES,
} from './spriteFactory.js';
import { MONSTER_VARIANTS } from '../data/stages.js';
import {
  EnemyEffectFilter,
  DissolveFilter,
  SlashGlowFilter,
  HitDistortionFilter,
  SilhouetteFilter,
} from './shaders.js';

const COMPANION_SLOTS = [
  { id: 1, xRatio: 0.24, yRatio: 0.87, size: 46 },
  { id: 2, xRatio: 0.76, yRatio: 0.87, size: 46 },
  { id: 3, xRatio: 0.14, yRatio: 0.84, size: 43 },
  { id: 4, xRatio: 0.86, yRatio: 0.84, size: 43 },
  { id: 5, xRatio: 0.08, yRatio: 0.78, size: 40 },
  { id: 6, xRatio: 0.92, yRatio: 0.78, size: 40 },
  { id: 7, xRatio: 0.20, yRatio: 0.75, size: 39 },
  { id: 8, xRatio: 0.80, yRatio: 0.75, size: 39 },
  { id: 9, xRatio: 0.12, yRatio: 0.70, size: 38 },
  { id: 10, xRatio: 0.88, yRatio: 0.70, size: 44 },
];

const RARITY_ORB_COLORS = {
  common: { core: '#FFFFFF', ring: '#B0B8C8', glow: 'rgba(255, 255, 255, 0.6)' },
  rare: { core: '#B6F5FF', ring: '#00E5FF', glow: 'rgba(0, 229, 255, 0.78)' },
  epic: { core: '#EED6FF', ring: '#9B4DFF', glow: 'rgba(155, 77, 255, 0.85)' },
  legendary: { core: '#FFF6B2', ring: '#FFD000', glow: 'rgba(255, 208, 0, 0.92)' },
};

const BANNER_TONES = {
  gold: { bg: '#0D0D10', border: '#FFD000', shadow: '#E60023', title: '#FFD000', sub: '#FFFFFF' },
  crimson: { bg: '#E60023', border: '#FFD000', shadow: '#0D0D10', title: '#FFFFFF', sub: '#FFD000' },
  purple: { bg: '#201036', border: '#9B4DFF', shadow: '#E60023', title: '#FFD000', sub: '#FFFFFF' },
  cyan: { bg: '#0D0D10', border: '#00E5FF', shadow: '#E60023', title: '#00E5FF', sub: '#FFFFFF' },
};

const FONT_STACK = '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif';

const colorCache = new Map();
function parseColor(str) {
  if (!str) return { hex: 0xffffff, alpha: 1 };
  if (typeof str === 'number') return { hex: str, alpha: 1 };
  const hit = colorCache.get(str);
  if (hit) return hit;

  let res = { hex: 0xffffff, alpha: 1 };
  if (str[0] === '#') {
    const clean = str.slice(1);
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      res = { hex: (r << 16) | (g << 8) | b, alpha: 1 };
    } else if (clean.length >= 6) {
      res = { hex: parseInt(clean.slice(0, 6), 16), alpha: 1 };
    }
  } else if (str.startsWith('rgba') || str.startsWith('rgb')) {
    const nums = str.match(/[\d.]+/g);
    if (nums && nums.length >= 3) {
      const r = Math.max(0, Math.min(255, Math.round(Number(nums[0]))));
      const g = Math.max(0, Math.min(255, Math.round(Number(nums[1]))));
      const b = Math.max(0, Math.min(255, Math.round(Number(nums[2]))));
      const a = nums.length >= 4 ? Math.max(0, Math.min(1, Number(nums[3]))) : 1;
      res = { hex: (r << 16) | (g << 8) | b, alpha: a };
    }
  }
  colorCache.set(str, res);
  return res;
}

function buildParticleAtlasCanvas() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 32);

  // [0..32] spark: sharp elongated white diamond
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(2, 16);
  ctx.lineTo(18, 9);
  ctx.lineTo(30, 16);
  ctx.lineTo(18, 23);
  ctx.closePath();
  ctx.fill();

  // [32..64] shard: crisp angular triangle
  ctx.beginPath();
  ctx.moveTo(48, 3);
  ctx.lineTo(60, 21);
  ctx.lineTo(37, 27);
  ctx.closePath();
  ctx.fill();

  // [64..96] petal: soft oval
  ctx.beginPath();
  ctx.ellipse(80, 16, 12, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // [96..128] dot: soft radial glow
  const g = ctx.createRadialGradient(112, 16, 1, 112, 16, 14);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(112, 16, 14, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function buildSoftGlowCanvas() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function buildWhipCrescentPoints(cx, cy, tilt, foreshorten, radius, a0, a1, maxWidth, steps = 18) {
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const pts = new Array((steps + 1) * 4);
  const outer = [];
  const inner = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = a0 + (a1 - a0) * t;
    const env = Math.pow(Math.sin(t * Math.PI), 1.25) * (0.45 + 0.55 * t);
    const w = env * maxWidth;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ox = ca * (radius + w * 0.62);
    const oy = sa * (radius + w * 0.62) * foreshorten;
    const ix = ca * (radius - w * 0.38);
    const iy = sa * (radius - w * 0.38) * foreshorten;
    outer.push(cx + ox * cosT - oy * sinT, cy + ox * sinT + oy * cosT);
    inner.push(cx + ix * cosT - iy * sinT, cy + ix * sinT + iy * cosT);
  }
  let idx = 0;
  for (let i = 0; i < outer.length; i++) pts[idx++] = outer[i];
  for (let i = inner.length - 2; i >= 0; i -= 2) {
    pts[idx++] = inner[i];
    pts[idx++] = inner[i + 1];
  }
  return pts;
}

function transformPt(cx, cy, rot, sx, sy, lx, ly) {
  const ex = lx * sx;
  const ey = ly * sy;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [cx + ex * c - ey * s, cy + ex * s + ey * c];
}

function transformPoly(cx, cy, rot, sx, sy, localPts) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const out = new Array(localPts.length);
  for (let i = 0; i < localPts.length; i += 2) {
    const ex = localPts[i] * sx;
    const ey = localPts[i + 1] * sy;
    out[i] = cx + ex * c - ey * s;
    out[i + 1] = cy + ex * s + ey * c;
  }
  return out;
}

function drawDashedEllipse(g, cx, cy, rx, ry, segs, duty, rotOffset, strokeOpts) {
  const step = (Math.PI * 2) / segs;
  const subSteps = 5;
  for (let k = 0; k < segs; k++) {
    const a0 = rotOffset + k * step;
    const span = step * duty;
    for (let s = 0; s <= subSteps; s++) {
      const a = a0 + (span * s) / subSteps;
      const px = cx + Math.cos(a) * rx;
      const py = cy + Math.sin(a) * ry;
      if (s === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke(strokeOpts);
  }
}

function drawArcPoly(g, cx, cy, rx, ry, tilt, a0, a1, strokeOpts, steps = 16) {
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    const px = cx + lx * cosT - ly * sinT;
    const py = cy + lx * sinT + ly * cosT;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.stroke(strokeOpts);
}

function drawLightningPoly(g, x0, y0, x1, y1, colorStr, glowStr, segments = 6, jitter = 11, alpha = 1) {
  const pts = [[x0, y0]];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const off = (Math.random() * 2 - 1) * jitter;
    pts.push([x0 + dx * t + nx * off, y0 + dy * t + ny * off]);
  }
  pts.push([x1, y1]);

  const c1 = parseColor(colorStr);
  const c2 = parseColor(glowStr);
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.stroke({ color: c1.hex, alpha: c1.alpha * alpha, width: 4.5, cap: 'round', join: 'round' });

  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.stroke({ color: c2.hex, alpha: c2.alpha * alpha, width: 1.8, cap: 'round', join: 'round' });
}

function createGlowSprite(tex, anchor = 0.5) {
  const s = new Sprite(tex);
  s.anchor.set(anchor);
  s.visible = false;
  return s;
}

export class PixiBattleBackend {
  constructor() {
    this.canvas = null;
    this.renderer = null;
    this.backendName = 'pixi-webgl2';
    this.stage = null;
    this.textures = new Map();
    this.bgTextures = new Map();
    this.atlasSources = [];
    this.particleTex = {};
    this.softGlowTex = null;
    this.particleSource = null;
    this.glowSource = null;

    this.enemyEffectFilter = null;
    this.escortFilters = [];
    this.slashGlowFilter = null;
    this.hitDistortionFilter = null;
    this.silFilters = null;
    this.shaderOk = {
      enemy: true,
      dissolve: true,
      glow: true,
      distort: true,
      silhouette: true,
    };
    this._peakParticles = 0;
    this._peakDissolves = 0;

    this.deathGhosts = [];
    this.textSlots = [];
    this.banner = null;
    this.width = 375;
    this.height = 330;
    this.dpr = 1;
    this.ready = false;
    this._lastEnemyThemeIdx = 0;
  }

  async init(canvas, cssWidth, cssHeight, dpr) {
    this.canvas = canvas;
    this.width = Math.max(100, cssWidth || 375);
    this.height = Math.max(100, cssHeight || 330);
    this.dpr = Math.min(2.5, Math.max(1, dpr || 1));

    this.renderer = new WebGLRenderer();
    await this.renderer.init({
      canvas,
      width: this.width,
      height: this.height,
      resolution: this.dpr,
      autoDensity: false,
      backgroundColor: 0x0d0d10,
      antialias: true,
      powerPreference: 'high-performance',
      preferWebGLVersion: 2,
    });

    const glVer = this.renderer.context?.webGLVersion ?? 2;
    this.backendName = glVer === 2 ? 'pixi-webgl2' : 'pixi-webgl1';

    this._buildTextures();
    this._buildFilters();
    this._buildSceneGraph();
    this._verifyShaders();
    this.ready = true;
    return this.backendName;
  }

  _verifyShaders() {
    const checks = [
      ['enemy', this.enemyEffectFilter],
      ['dissolve', this.deathGhosts[0]?.filter],
      ['glow', this.slashGlowFilter],
      ['distort', this.hitDistortionFilter],
      ['silhouette', this.silFilters?.red],
    ];
    const gl = this.renderer?.gl;
    const failed = [];
    for (const [name, filter] of checks) {
      let ok = false;
      try {
        const progData = filter?.glProgram ? this.renderer.shader._getProgramData(filter.glProgram) : null;
        ok = Boolean(progData?.program && gl && gl.getProgramParameter(progData.program, gl.LINK_STATUS));
        if (!ok) {
          const info = progData?.program && gl ? gl.getProgramInfoLog(progData.program) : 'no program';
          console.error(`Shader link failed [${name}]:`, info);
        }
      } catch (err) {
        console.error(`Shader compile error [${name}]:`, err);
        ok = false;
      }
      this.shaderOk[name] = ok;
      if (!ok) failed.push(name);
    }

    if (!this.shaderOk.dissolve) {
      for (const g of this.deathGhosts) g.sprite.filters = null;
    }

    if (this.canvas?.dataset) {
      this.canvas.dataset.engine = this.backendName;
      this.canvas.dataset.shaders = failed.length === 0 ? '5/5:ok' : `${5 - failed.length}/5:fail(${failed.join(',')})`;
      this.canvas.dataset.peakParticles = '0';
      this.canvas.dataset.peakDissolves = '0';
    }
  }

  _buildTextures() {
    // 1. 仅 3 张雪碧图合图上传 GPU，切片 53 帧
    const atlasImgs = getAtlasImages();
    const sourcesByAtlas = new Map();
    for (const [atlasKey, img] of atlasImgs.entries()) {
      const src = new ImageSource({ resource: img });
      sourcesByAtlas.set(atlasKey, src);
      this.atlasSources.push(src);
    }

    const frames = getAtlasFrames();
    for (const [spriteKey, entry] of frames.entries()) {
      const src = sourcesByAtlas.get(entry.atlasKey);
      if (!src) continue;
      const { x, y, w, h } = entry.frame;
      this.textures.set(spriteKey, new Texture({
        source: src,
        frame: new Rectangle(x, y, w, h),
      }));
    }

    // 2. 背景图纹理（如未就绪则在 renderFrame 中懒补）
    for (let i = 1; i <= 5; i++) {
      this._ensureBgTexture(i);
    }

    // 3. 2 张轻量程序化 GPU 共享纹理：粒子图集 + 柔和径向光晕
    this.particleSource = new CanvasSource({ resource: buildParticleAtlasCanvas() });
    this.particleTex = {
      spark: new Texture({ source: this.particleSource, frame: new Rectangle(0, 0, 32, 32) }),
      shard: new Texture({ source: this.particleSource, frame: new Rectangle(32, 0, 32, 32) }),
      petal: new Texture({ source: this.particleSource, frame: new Rectangle(64, 0, 32, 32) }),
      dot: new Texture({ source: this.particleSource, frame: new Rectangle(96, 0, 32, 32) }),
    };

    this.glowSource = new CanvasSource({ resource: buildSoftGlowCanvas() });
    this.softGlowTex = new Texture({ source: this.glowSource });
  }

  _ensureBgTexture(themeIndex) {
    if (this.bgTextures.has(themeIndex)) return this.bgTextures.get(themeIndex);
    const img = getBattleSprite(`bg_stage_${themeIndex}`);
    if (!img) return null;
    const src = new ImageSource({ resource: img });
    const tex = new Texture({ source: src });
    this.bgTextures.set(themeIndex, tex);
    return tex;
  }

  _getSpriteTex(key) {
    return this.textures.get(key) ?? null;
  }

  _buildFilters() {
    this.enemyEffectFilter = new EnemyEffectFilter();
    this.escortFilters = [new EnemyEffectFilter(), new EnemyEffectFilter(), new EnemyEffectFilter()];
    this.slashGlowFilter = new SlashGlowFilter(0.92, 2.0);
    this.hitDistortionFilter = new HitDistortionFilter();
    this.silFilters = {
      red: new SilhouetteFilter([0.902, 0.0, 0.137]),
      gold: new SilhouetteFilter([1.0, 0.816, 0.0]),
      dark: new SilhouetteFilter([0.051, 0.051, 0.063]),
    };
  }

  _makeParticlePool(count) {
    const dynProps = {
      position: true,
      rotation: true,
      vertex: true,
      uvs: true,
      color: true,
    };
    const container = new ParticleContainer({ dynamicProperties: dynProps });
    const pool = [];
    for (let i = 0; i < count; i++) {
      const p = new Particle({
        texture: this.particleTex.dot,
        anchorX: 0.5,
        anchorY: 0.5,
        x: -9999,
        y: -9999,
        scaleX: 0,
        scaleY: 0,
        alpha: 0,
      });
      pool.push(p);
      container.addParticle(p);
    }
    return { container, pool };
  }

  _buildSceneGraph() {
    this.stage = new Container();

    // 世界层（震屏 + 条件 HitDistortionFilter）
    this.worldContainer = new Container();
    this.worldContainer.filterArea = new Rectangle(0, 0, this.width, this.height);
    this.stage.addChild(this.worldContainer);

    // 1. 背景
    this.bgSprite = new Sprite(Texture.EMPTY);
    this.worldContainer.addChild(this.bgSprite);

    // 2. 光照 / God-rays / 暗角 / 速度线 + 石灯笼/光环辉光
    this.lightingGraphics = new Graphics();
    this.worldContainer.addChild(this.lightingGraphics);

    this.lightingGlowLayer = new Container();
    this.lightingGlowLayer.blendMode = 'add';
    this.brazierGlowL = createGlowSprite(this.softGlowTex);
    this.brazierGlowR = createGlowSprite(this.softGlowTex);
    this.haloGlow = createGlowSprite(this.softGlowTex);
    this.lightingGlowLayer.addChild(this.brazierGlowL, this.brazierGlowR, this.haloGlow);
    this.worldContainer.addChild(this.lightingGlowLayer);

    // 3. 主题环境微粒池 (40)
    const amb = this._makeParticlePool(40);
    this.ambientParticleContainer = amb.container;
    this.ambientPool = amb.pool;
    this.worldContainer.addChild(this.ambientParticleContainer);

    // 4. 腰后翻涌云雾 (6)
    this.backCloudsLayer = new Container();
    this.backClouds = [];
    for (let i = 0; i < 6; i++) {
      const s = createGlowSprite(this.softGlowTex);
      this.backClouds.push(s);
      this.backCloudsLayer.addChild(s);
    }
    this.worldContainer.addChild(this.backCloudsLayer);

    // 5. 浮石 (4)
    this.rocksLayer = new Container();
    this.rocksLayer.alpha = 0.28;
    this.rockSprites = [];
    for (let i = 0; i < 4; i++) {
      const s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5);
      s.visible = false;
      this.rockSprites.push(s);
      this.rocksLayer.addChild(s);
    }
    this.worldContainer.addChild(this.rocksLayer);

    // 6. 敌人阴影与专属光环/漩涡
    this.enemyShadowGraphics = new Graphics();
    this.worldContainer.addChild(this.enemyShadowGraphics);

    this.enemyGlowLayer = new Container();
    this.enemySpecialGlow = createGlowSprite(this.softGlowTex);
    this.enemyMidasGlow = createGlowSprite(this.softGlowTex);
    this.enemyMidasGlow.blendMode = 'add';
    this.enemyVortexGraphics = new Graphics();
    this.enemyGlowLayer.addChild(this.enemySpecialGlow, this.enemyVortexGraphics);
    this.worldContainer.addChild(this.enemyGlowLayer);

    // 7. 护卫编队 (最多 3)
    this.escortsLayer = new Container();
    this.escortSlots = [];
    for (let i = 0; i < 3; i++) {
      const sprite = new Sprite(Texture.EMPTY);
      sprite.anchor.set(0.5, 1);
      sprite.visible = false;
      this.escortSlots.push({ sprite, filter: this.escortFilters[i] });
      this.escortsLayer.addChild(sprite);
    }
    this.worldContainer.addChild(this.escortsLayer);

    // 8. 怪物背后配件
    this.enemyAccBackGraphics = new Graphics();
    this.worldContainer.addChild(this.enemyAccBackGraphics);

    // 9. 疾影残影
    this.enemyAgileGhost = new Sprite(Texture.EMPTY);
    this.enemyAgileGhost.anchor.set(0.5, 1);
    this.enemyAgileGhost.alpha = 0.24;
    this.enemyAgileGhost.visible = false;
    this.worldContainer.addChild(this.enemyAgileGhost);

    // 10. 主怪物精灵
    this.enemySprite = new Sprite(Texture.EMPTY);
    this.enemySprite.anchor.set(0.5, 1);
    this.worldContainer.addChild(this.enemySprite);

    // 点金之手加色辉光覆体
    this.worldContainer.addChild(this.enemyMidasGlow);

    // 11. 死亡溶解幽灵池 (4, 独立 DissolveFilter)
    this.deathGhostLayer = new Container();
    this.deathGhosts = [];
    for (let i = 0; i < 4; i++) {
      const sprite = new Sprite(Texture.EMPTY);
      sprite.anchor.set(0.5, 1);
      sprite.visible = false;
      const filter = new DissolveFilter();
      sprite.filters = [filter];
      this.deathGhosts.push({
        active: false,
        sprite,
        filter,
        age: 0,
        life: 0.44,
        baseX: 0,
        baseY: 0,
        baseW: 0,
        baseH: 0,
        flipX: 1,
        rot: 0,
      });
      this.deathGhostLayer.addChild(sprite);
    }
    this.worldContainer.addChild(this.deathGhostLayer);

    // 12. 怪物前景配件 / 护盾 / 雷电
    this.enemyAccFrontGraphics = new Graphics();
    this.worldContainer.addChild(this.enemyAccFrontGraphics);

    // 13. 腰前薄雾 (6)
    this.frontCloudsLayer = new Container();
    this.frontClouds = [];
    for (let i = 0; i < 6; i++) {
      const s = createGlowSprite(this.softGlowTex);
      this.frontClouds.push(s);
      this.frontCloudsLayer.addChild(s);
    }
    this.worldContainer.addChild(this.frontCloudsLayer);

    // 14. 祥瑞精灵
    this.fairyLayer = new Container();
    this.fairyLayer.visible = false;
    this.fairyGlow = createGlowSprite(this.softGlowTex);
    this.fairySprite = new Sprite(Texture.EMPTY);
    this.fairySprite.anchor.set(0.5);
    this.fairyRing = new Graphics();
    this.fairyLayer.addChild(this.fairyGlow, this.fairySprite, this.fairyRing);
    this.worldContainer.addChild(this.fairyLayer);

    // 15. 10 位伙伴槽位
    this.companionsLayer = new Container();
    this.companionNodes = COMPANION_SLOTS.map(() => {
      const group = new Container();
      group.visible = false;
      const gfx = new Graphics();
      const aura = createGlowSprite(this.softGlowTex);
      const trail = new Sprite(Texture.EMPTY);
      trail.anchor.set(0.5, 1);
      trail.visible = false;
      const hero = new Sprite(Texture.EMPTY);
      hero.anchor.set(0.5, 1);
      group.addChild(gfx, aura, trail, hero);
      this.companionsLayer.addChild(group);
      return { group, gfx, aura, trail, hero };
    });
    this.worldContainer.addChild(this.companionsLayer);

    // 16. 暗影分身
    this.shadowCloneLayer = new Container();
    this.shadowCloneLayer.visible = false;
    this.cloneTrail1 = new Sprite(Texture.EMPTY);
    this.cloneTrail1.anchor.set(0.5, 1);
    this.cloneTrail2 = new Sprite(Texture.EMPTY);
    this.cloneTrail2.anchor.set(0.5, 1);
    this.cloneGlow = createGlowSprite(this.softGlowTex);
    this.cloneSprite = new Sprite(Texture.EMPTY);
    this.cloneSprite.anchor.set(0.5, 1);
    this.shadowCloneLayer.addChild(this.cloneTrail2, this.cloneTrail1, this.cloneGlow, this.cloneSprite);
    this.worldContainer.addChild(this.shadowCloneLayer);

    // 17. 掉落发光装备球
    this.equipOrbLayer = new Container();
    this.equipOrbLayer.visible = false;
    this.equipGlow = createGlowSprite(this.softGlowTex);
    this.equipGfx = new Graphics();
    this.equipIcon = new Sprite(Texture.EMPTY);
    this.equipIcon.anchor.set(0.5);
    this.equipBadgeText = new Text({
      text: '点击拾取',
      style: {
        fontFamily: FONT_STACK,
        fontSize: 10,
        fontWeight: '900',
        fontStyle: 'italic',
        fill: '#FFFFFF',
      },
    });
    this.equipBadgeText.anchor.set(0.5);
    this.equipBadgeText.skew.x = -0.18;
    this.equipOrbLayer.addChild(this.equipGlow, this.equipGfx, this.equipIcon, this.equipBadgeText);
    this.worldContainer.addChild(this.equipOrbLayer);

    // 18. 随行灵兽·毛毛
    this.petLayer = new Container();
    this.petLayer.visible = false;
    this.petGfx = new Graphics();
    this.petGlow = createGlowSprite(this.softGlowTex);
    this.petSprite = new Sprite(Texture.EMPTY);
    this.petSprite.anchor.set(0.5, 0.55);
    this.petLayer.addChild(this.petGfx, this.petGlow, this.petSprite);
    this.worldContainer.addChild(this.petLayer);

    // 19. 主角浪人剑圣（战意光环 + 阴影 + 10 残影 + 本体）
    this.swordmasterLayer = new Container();
    this.smFireGlow = createGlowSprite(this.softGlowTex);
    this.smShadowGraphics = new Graphics();
    this.smGhostSprites = [];
    for (let i = 0; i < 10; i++) {
      const gs = new Sprite(Texture.EMPTY);
      gs.anchor.set(0.5, 1);
      gs.visible = false;
      this.smGhostSprites.push(gs);
    }
    this.smSprite = new Sprite(Texture.EMPTY);
    this.smSprite.anchor.set(0.5, 1);
    this.swordmasterLayer.addChild(this.smFireGlow, this.smShadowGraphics, ...this.smGhostSprites, this.smSprite);
    this.worldContainer.addChild(this.swordmasterLayer);

    // 20. 基础 VFX（战吼波纹 / 伙伴弹道 / 冲击波 / 飞白泼墨）
    this.vfxBaseGraphics = new Graphics();
    this.worldContainer.addChild(this.vfxBaseGraphics);

    // 21. 刀光辉光层（条件 SlashGlowFilter）
    this.slashGlowContainer = new Container();
    this.slashNormalGraphics = new Graphics();
    this.slashAddGraphics = new Graphics();
    this.slashAddGraphics.blendMode = 'add';
    this.slashGlowContainer.addChild(this.slashNormalGraphics, this.slashAddGraphics);
    this.worldContainer.addChild(this.slashGlowContainer);

    // 22-23. 双层 GPU 粒子容器（普通 + 加色辉光，各 320 槽）
    const pNorm = this._makeParticlePool(320);
    this.particlesNormalContainer = pNorm.container;
    this.particlesNormalPool = pNorm.pool;
    this.worldContainer.addChild(this.particlesNormalContainer);

    const pAdd = this._makeParticlePool(320);
    this.particlesAddContainer = pAdd.container;
    this.particlesAddContainer.blendMode = 'add';
    this.particlesAddPool = pAdd.pool;
    this.worldContainer.addChild(this.particlesAddContainer);

    // 屏幕叠加层（不受震屏与屏幕扭曲影响）
    this.screenOverlayContainer = new Container();
    this.stage.addChild(this.screenOverlayContainer);

    // 24. FEVER 边缘 / 冲击帧 / 暴击边闪
    this.overlayEffectsGraphics = new Graphics();
    this.screenOverlayContainer.addChild(this.overlayEffectsGraphics);

    // 25. 伤害飘字池 (28)
    this.damageTextLayer = new Container();
    for (let i = 0; i < 28; i++) {
      const container = new Container();
      container.visible = false;
      container.skew.x = -0.18;
      const shadowText = new Text({
        text: '',
        style: { fontFamily: FONT_STACK, fontSize: 26, fontWeight: '900', fontStyle: 'italic', fill: '#E60023' },
      });
      shadowText.anchor.set(0.5);
      shadowText.position.set(3, 3);
      shadowText.visible = false;

      const mainText = new Text({
        text: '',
        style: {
          fontFamily: FONT_STACK,
          fontSize: 20,
          fontWeight: '900',
          fontStyle: 'italic',
          fill: '#FFFFFF',
          stroke: { color: '#0D0D10', width: 4, join: 'round' },
        },
      });
      mainText.anchor.set(0.5);

      const tagText = new Text({
        text: '',
        style: {
          fontFamily: FONT_STACK,
          fontSize: 11,
          fontWeight: '900',
          fontStyle: 'italic',
          fill: '#E60023',
          stroke: { color: '#0D0D10', width: 3.2, join: 'round' },
        },
      });
      tagText.anchor.set(0.5);
      tagText.visible = false;

      container.addChild(shadowText, mainText, tagText);
      this.damageTextLayer.addChild(container);
      this.textSlots.push({ container, shadowText, mainText, tagText, lastId: -1 });
    }
    this.screenOverlayContainer.addChild(this.damageTextLayer);

    // 26. FIFO 事件横幅
    const bContainer = new Container();
    bContainer.visible = false;
    bContainer.skew.x = -0.18;
    const bBg = new Graphics();
    const bTitle = new Text({
      text: '',
      style: { fontFamily: FONT_STACK, fontSize: 13, fontWeight: '900', fontStyle: 'italic', fill: '#FFD000' },
    });
    bTitle.anchor.set(0.5);
    const bSub = new Text({
      text: '',
      style: { fontFamily: FONT_STACK, fontSize: 10, fontWeight: '800', fontStyle: 'italic', fill: '#FFFFFF' },
    });
    bSub.anchor.set(0.5);
    bContainer.addChild(bBg, bTitle, bSub);
    this.banner = { container: bContainer, bg: bBg, titleText: bTitle, subText: bSub, lastId: -1 };
    this.screenOverlayContainer.addChild(bContainer);
  }

  resize(cssWidth, cssHeight, dpr) {
    if (!this.renderer) return;
    this.width = Math.max(100, cssWidth);
    this.height = Math.max(100, cssHeight);
    this.dpr = Math.min(2.5, Math.max(1, dpr));
    this.renderer.resize(this.width, this.height, this.dpr);
    if (this.worldContainer?.filterArea) {
      this.worldContainer.filterArea.width = this.width;
      this.worldContainer.filterArea.height = this.height;
    }
  }

  spawnDeathGhost(snapshot) {
    if (!snapshot) return;
    const tex = this._getSpriteTex(snapshot.spriteKey);
    if (!tex) return;

    let slot = this.deathGhosts.find((g) => !g.active);
    if (!slot) {
      slot = this.deathGhosts.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest), this.deathGhosts[0]);
    }
    slot.active = true;
    slot.age = 0;
    slot.life = 0.44;
    slot.baseX = snapshot.x;
    slot.baseY = snapshot.y;
    slot.baseW = snapshot.drawW;
    slot.baseH = snapshot.drawH;
    slot.flipX = snapshot.flipX || 1;
    slot.rot = snapshot.rot || 0;

    slot.sprite.texture = tex;
    slot.sprite.position.set(slot.baseX, slot.baseY);
    slot.sprite.width = slot.baseW;
    slot.sprite.height = slot.baseH;
    slot.sprite.scale.x = Math.abs(slot.sprite.scale.x) * slot.flipX;
    slot.sprite.rotation = slot.rot;
    slot.sprite.visible = true;

    const u = slot.filter.u;
    u.uProgress = 0;
    u.uSeed = Math.random();
    const vStyle = MONSTER_VARIANT_STYLES[snapshot.variantId];
    if (vStyle) {
      u.uEdgeColorA[0] = vStyle.primary[0] / 255;
      u.uEdgeColorA[1] = vStyle.primary[1] / 255;
      u.uEdgeColorA[2] = vStyle.primary[2] / 255;
      u.uEdgeColorB[0] = vStyle.highlight[0] / 255;
      u.uEdgeColorB[1] = vStyle.highlight[1] / 255;
      u.uEdgeColorB[2] = vStyle.highlight[2] / 255;
    } else {
      u.uEdgeColorA[0] = 0.902; u.uEdgeColorA[1] = 0.0; u.uEdgeColorA[2] = 0.137;
      u.uEdgeColorB[0] = 1.0; u.uEdgeColorB[1] = 0.816; u.uEdgeColorB[2] = 0.0;
    }
  }

  getActiveDeathGhostCount() {
    let n = 0;
    for (const g of this.deathGhosts) {
      if (g.active) n++;
    }
    return n;
  }

  clearTransient() {
    for (const g of this.deathGhosts) {
      g.active = false;
      g.age = 0;
      g.sprite.visible = false;
    }
    for (const slot of this.textSlots) {
      slot.lastId = -1;
      slot.container.visible = false;
    }
    if (this.banner) {
      this.banner.lastId = -1;
      this.banner.container.visible = false;
    }
  }

  renderFrame(fc) {
    if (!this.ready || !this.renderer) return null;
    const {
      dt,
      time,
      cw,
      ch,
      state,
      profile,
      theme,
      themeLight,
      vfx,
      shake,
      floatingRocks,
      flashTime,
      rimFlashTime,
      hitBounceTime,
      jitterTime,
      recoilAngle,
      slamTime,
      popInTime,
      heroAttackTimers,
      heroSkillTimers,
      petBlastTime,
      cloneStrikeFlash,
      swordmasterPose,
      smAfterimages,
      equipOrbPt,
      petPt,
      titanCenter,
    } = fc;

    const isFever = Boolean(state.fever?.active);
    const isBoss = Boolean(state.isBoss);
    const isMajorBoss = Boolean(state.isMajorBoss);
    const isEnraged = Boolean(state.monster?.enraged);
    const midasActive = (state.skills?.hand_of_midas?.activeRemaining ?? 0) > 0;
    const warCryActive = (state.skills?.war_cry?.activeRemaining ?? 0) > 0;
    const fireSwordActive = (state.skills?.fire_sword?.activeRemaining ?? 0) > 0;
    const shadowCloneActive = (state.skills?.shadow_clone?.activeRemaining ?? 0) > 0;

    // 震屏 + 条件 HitDistortionFilter
    this.worldContainer.position.set(shake.x, shake.y);
    const hd = vfx?.hitDistortion;
    const hasDistort = this.shaderOk.distort && Boolean((hd && hd.active) || isFever);
    if (hasDistort) {
      const du = this.hitDistortionFilter.u;
      du.uTime = time;
      du.uFever = isFever ? 1 : 0;
      if (hd && hd.active) {
        const hp = Math.min(1, hd.age / Math.max(0.01, hd.life));
        const fade = 1 - hp;
        du.uCenter[0] = Math.max(0.05, Math.min(0.95, hd.x / Math.max(1, cw)));
        du.uCenter[1] = Math.max(0.05, Math.min(0.95, hd.y / Math.max(1, ch)));
        du.uWaveRadius = 0.04 + hp * 0.42;
        du.uWaveWidth = 0.055 + hp * 0.045;
        du.uDistortStrength = hd.strength * fade * fade;
        du.uChromaStrength = hd.chroma * fade;
      } else {
        du.uDistortStrength = 0;
        du.uChromaStrength = 0;
      }
      if (this.worldContainer.filters !== this._distortArr) {
        this._distortArr = [this.hitDistortionFilter];
        this.worldContainer.filters = this._distortArr;
      }
    } else if (this.worldContainer.filters !== null) {
      this.worldContainer.filters = null;
    }

    // 1. 背景
    this._updateBackdrop(cw, ch, theme.index);

    // 2. 光照 / God-rays / 暗角 / 速度线
    this._updateArenaLighting(cw, ch, time, profile, themeLight, isFever, isBoss, isMajorBoss, isEnraged);

    // 3. 环境微粒
    this._updateAmbientParticles(vfx);

    // 4. 云雾层
    this._updateClouds(this.backClouds, cw, ch * 0.74, time, 0.16, 10, themeLight.cloud);
    this._updateClouds(this.frontClouds, cw, ch * 0.80, time, 0.12, -7, themeLight.mist);

    // 5. 浮石
    this._updateFloatingRocks(floatingRocks, titanCenter, time);

    // 6-12. 主怪物、护卫、配件、护盾、特效 Shader
    const enemySnapshot = this._updateEnemy({
      cw,
      ch,
      anchorX: cw * 0.5,
      anchorBottomY: ch * profile.anchorYRatio,
      profile,
      state,
      time,
      flashTime,
      rimFlashTime,
      hitBounceTime,
      jitterTime,
      recoilAngle,
      slamTime,
      popInTime,
      isEnraged,
      midasActive,
      titanCenter,
    });

    // 11. 死亡水墨灼烧溶解幽灵
    this._updateDeathGhosts(dt);

    // 14. 祥瑞精灵
    this._updateFairy(state.fairy, time);

    // 15. 伙伴半圆站位
    this._updateCompanions(cw, ch, state, time, warCryActive, titanCenter, heroAttackTimers, heroSkillTimers);

    // 16. 暗影分身
    this._updateShadowClone(cw, ch, time, shadowCloneActive, cloneStrikeFlash);

    // 17. 发光装备球
    this._updateEquipOrb(equipOrbPt, state.pendingEquipmentDrop, time);

    // 18. 随行灵兽·毛毛
    this._updatePetFluffer(petPt, state, time, petBlastTime);

    // 19. 主角浪人剑圣 + 红/金/曜黑纯剪影残影
    this._updateSwordmaster(cw * 0.5, ch * 0.90, time, fireSwordActive, swordmasterPose, smAfterimages);

    // 20-21. VFX（基础图形 + GPU 辉光刀光层）
    this._updateBattleVFX(vfx);

    // 22-23. 双层 GPU 粒子容器
    this._updateCombatParticles(vfx);

    // 24. 屏幕叠加特效（FEVER 边框、冲击楔角、暴击边闪）
    this._updateOverlayEffects(cw, ch, time, isFever, vfx);

    // 25. 伤害飘字池
    this._updateDamageTexts(cw, ch, vfx);

    // 26. FIFO 事件横幅
    this._updateBanner(cw, ch, vfx);

    const curParticles = (vfx?.particles?.length ?? 0) + (vfx?.ambientPetals?.length ?? 0);
    if (curParticles > this._peakParticles) {
      this._peakParticles = curParticles;
      if (this.canvas?.dataset) this.canvas.dataset.peakParticles = String(curParticles);
    }
    const curDissolves = this.getActiveDeathGhostCount();
    if (curDissolves > this._peakDissolves) {
      this._peakDissolves = curDissolves;
      if (this.canvas?.dataset) this.canvas.dataset.peakDissolves = String(curDissolves);
    }

    this.renderer.render(this.stage);
    return enemySnapshot;
  }

  _updateBackdrop(cw, ch, themeIndex) {
    const tex = this._ensureBgTexture(themeIndex) || this._ensureBgTexture(1);
    if (!tex) {
      this.bgSprite.visible = false;
      return;
    }
    this.bgSprite.visible = true;
    if (this.bgSprite.texture !== tex) {
      this.bgSprite.texture = tex;
    }
    const pad = 8;
    const tw = cw + pad * 2;
    const th = ch + pad * 2;
    const iw = tex.width || 780;
    const ih = tex.height || 740;
    const scale = Math.max(tw / iw, th / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    this.bgSprite.position.set(-pad + (tw - dw) * 0.5, -pad + (th - dh) * 0.55);
    this.bgSprite.width = dw;
    this.bgSprite.height = dh;
  }

  _updateArenaLighting(cw, ch, time, profile, themeLight, isFever, isBoss, isMajorBoss, isEnraged) {
    const g = this.lightingGraphics;
    g.clear();

    if (themeLight?.tint) {
      const tc = parseColor(themeLight.tint);
      g.rect(-8, -8, cw + 16, ch + 16).fill({ color: tc.hex, alpha: tc.alpha });
    }

    // 体积月光斜射光束（分层柔和三角/梯形）
    const rc = parseColor(themeLight?.rayColor ?? 'rgba(195, 224, 255, 0.11)');
    const rayShift = Math.sin(time * 0.6) * 8;
    for (let i = 0; i < 3; i++) {
      const rx0 = cw * (0.14 + i * 0.18) + rayShift;
      const rwTop = 32 + i * 12;
      const rwBot = 86 + i * 22;
      g.poly([
        rx0, -8,
        rx0 + rwTop, -8,
        rx0 + cw * 0.30 + rwBot, ch * 0.96,
        rx0 + cw * 0.30, ch * 0.96,
      ]).fill({ color: rc.hex, alpha: rc.alpha * 0.85 });
    }

    // 戏剧性暗角边框（四角柔压暗）
    const vigStr = isEnraged
      ? 'rgba(96, 0, 18, 0.52)'
      : (isMajorBoss ? 'rgba(54, 4, 24, 0.46)' : (isBoss ? themeLight.bossVig : themeLight.vig));
    const vc = parseColor(vigStr);
    const band = Math.max(24, cw * 0.16);
    g.rect(-8, -8, cw + 16, band * 0.65).fill({ color: vc.hex, alpha: vc.alpha * 0.48 });
    g.rect(-8, ch - band * 0.72, cw + 16, band * 0.85).fill({ color: vc.hex, alpha: vc.alpha * 0.65 });
    g.rect(-8, -8, band * 0.55, ch + 16).fill({ color: vc.hex, alpha: vc.alpha * 0.42 });
    g.rect(cw - band * 0.55 + 8, -8, band * 0.55, ch + 16).fill({ color: vc.hex, alpha: vc.alpha * 0.42 });

    // P5 波普斜向速度线
    if (isBoss || isMajorBoss || isFever || isEnraged) {
      const lineCount = isEnraged ? 20 : (isFever ? 16 : 11);
      const slide = (time * (isEnraged ? 340 : 220)) % 64;
      const lc = parseColor(
        isEnraged ? 'rgba(230, 0, 35, 0.34)' : (isFever ? 'rgba(255, 208, 0, 0.20)' : 'rgba(230, 0, 35, 0.22)')
      );
      const lw = isEnraged ? 2.8 : (isFever ? 2.6 : 2.0);
      for (let i = 0; i < lineCount; i++) {
        const yBase = (i * (ch / lineCount) + slide) % (ch + 40) - 20;
        const xOff = (i % 2 === 0 ? -18 : cw * 0.62);
        const len = 72 + (i % 3) * 34;
        g.moveTo(xOff, yBase)
          .lineTo(xOff + len, yBase - len * 0.24)
          .stroke({ color: lc.hex, alpha: lc.alpha, width: lw });
      }
    }

    // 石灯笼/火盆暖光晕（GPU add blend）
    const bc = parseColor(themeLight?.brazierColor ?? 'rgba(255, 166, 62, 0.30)');
    const fL = 0.85 + 0.15 * Math.sin(time * 9.3);
    const fR = 0.85 + 0.15 * Math.sin(time * 10.7 + 1.4);
    this.brazierGlowL.visible = true;
    this.brazierGlowL.position.set(cw * 0.14, ch * 0.64);
    this.brazierGlowL.width = this.brazierGlowL.height = 136 * fL;
    this.brazierGlowL.tint = bc.hex;
    this.brazierGlowL.alpha = bc.alpha * 1.1;

    this.brazierGlowR.visible = true;
    this.brazierGlowR.position.set(cw * 0.86, ch * 0.64);
    this.brazierGlowR.width = this.brazierGlowR.height = 136 * fR;
    this.brazierGlowR.tint = bc.hex;
    this.brazierGlowR.alpha = bc.alpha * 1.1;

    // 怪物背后脉冲光晕
    const pulse = 0.08 * Math.sin(time * 2.8);
    const haloR = isFever ? 172 : (isBoss ? 156 : 116);
    this.haloGlow.visible = true;
    this.haloGlow.position.set(cw * 0.5, ch * 0.40);
    this.haloGlow.width = this.haloGlow.height = haloR * 2.1;
    if (isFever) {
      this.haloGlow.tint = 0xffd000;
      this.haloGlow.alpha = Math.min(1, 0.42 + pulse);
    } else {
      const hc = parseColor(profile.haloColor);
      this.haloGlow.tint = hc.hex;
      this.haloGlow.alpha = Math.min(1, hc.alpha * 1.25 + pulse * 0.5);
    }
  }

  _updateClouds(sprites, cw, yCenter, time, alpha, speed, colorStr) {
    const cc = parseColor(colorStr);
    const span = cw + 140;
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i];
      const raw = (i * (span / 6) + time * speed) % span;
      const cx = raw - 70;
      const rx = 56 + (i % 3) * 18;
      const ry = 18 + (i % 2) * 8;
      const cy = yCenter + Math.sin(time * 1.1 + i * 1.7) * 4;
      s.visible = true;
      s.position.set(cx, cy);
      s.width = rx * 2;
      s.height = ry * 2.4;
      s.tint = cc.hex;
      s.alpha = alpha;
    }
  }

  _updateFloatingRocks(rocks, titanCenter, time) {
    for (let i = 0; i < this.rockSprites.length; i++) {
      const rock = rocks[i];
      const sp = this.rockSprites[i];
      if (!rock) {
        sp.visible = false;
        continue;
      }
      const tex = this._getSpriteTex(rock.key);
      if (!tex) {
        sp.visible = false;
        continue;
      }
      if (sp.texture !== tex) sp.texture = tex;
      sp.visible = true;
      sp.width = tex.width * rock.scale;
      sp.height = tex.height * rock.scale;
      sp.position.set(
        titanCenter.x + rock.ox,
        titanCenter.y + rock.oy + Math.sin(time * rock.speed + rock.phase) * rock.amp
      );
    }
  }

  _updateEnemy(opts) {
    const {
      anchorX,
      anchorBottomY,
      profile,
      state,
      time,
      flashTime,
      rimFlashTime,
      hitBounceTime,
      jitterTime,
      recoilAngle,
      slamTime,
      popInTime,
      isEnraged,
      midasActive,
      titanCenter,
    } = opts;

    const shadowG = this.enemyShadowGraphics;
    const vortexG = this.enemyVortexGraphics;
    const backG = this.enemyAccBackGraphics;
    const frontG = this.enemyAccFrontGraphics;
    shadowG.clear();
    vortexG.clear();
    backG.clear();
    frontG.clear();
    this.enemySpecialGlow.visible = false;
    this.enemyMidasGlow.visible = false;
    this.enemyAgileGhost.visible = false;

    const monster = state.monster ?? {};
    const variantId = monster.variant ?? 'normal';
    const vMeta = MONSTER_VARIANTS[variantId] ?? MONSTER_VARIANTS.normal;
    const tex = this._getSpriteTex(profile.spriteKey) || this._getSpriteTex('asura_titan');
    if (!tex) {
      this.enemySprite.visible = false;
      for (const es of this.escortSlots) es.sprite.visible = false;
      return null;
    }

    const iw = tex.width;
    const ih = tex.height;
    const hRatio = state.isMajorBoss && profile.majorHeightRatio ? profile.majorHeightRatio : profile.heightRatio;
    const rawScaleMult = monster.scaleMult ?? 1.0;
    const behavior = monster.behavior ?? (profile.isColossal ? 'colossus' : 'standard');
    const accessories = Array.isArray(monster.accessories) ? monster.accessories : [];
    const hasCrown = accessories.includes('crown_horns');
    const hasTopHalo = accessories.includes('halo_wheel') || accessories.includes('thunder_drums');
    const hoverAmp = (profile.hoverAmp || behavior === 'hover') ? (profile.hoverAmp || 7) : 0;

    // 完整保留 v3.5 防裁头安全边距算法
    const topSafeMargin = Math.max(
      this.height * 0.08,
      24 + (hasCrown ? 22 : 0) + (hasTopHalo ? 10 : 0) + hoverAmp
    );
    const maxSafeHeight = Math.max(88, (anchorBottomY - topSafeMargin) / 1.045);
    const baseHeight = Math.min(this.height * 0.76, this.height * hRatio * rawScaleMult, maxSafeHeight);
    const maxSafeWidth = this.width * 0.92;
    const baseScale = Math.min(baseHeight / ih, maxSafeWidth / iw);

    const breathSpeed = isEnraged ? 4.4 : (behavior === 'colossus' ? 2.0 : (behavior === 'agile' ? 4.2 : 3.0));
    const breath = Math.sin(time * breathSpeed);
    let scaleY = 1 + (behavior === 'colossus' ? 0.028 : 0.036) * breath;
    let scaleX = 1 - (behavior === 'colossus' ? 0.014 : 0.018) * breath;
    let dropOffsetY = hoverAmp > 0 ? Math.sin(time * 2.6) * hoverAmp : 0;
    let driftX = 0;
    let rot = recoilAngle + (behavior === 'hover' ? Math.sin(time * 1.9) * 0.035 : 0);

    if (behavior === 'agile' && monster.formation !== 'twins') {
      driftX = Math.sin(time * 2.6) * 18;
      dropOffsetY += Math.sin(time * 5.2) * 4;
    }

    const escorts = Array.isArray(monster.escorts) ? monster.escorts : [];
    const aliveEscorts = escorts.filter((e) => e.alive);
    if (monster.formation === 'twins' && aliveEscorts.length > 0) {
      driftX += -46;
    }

    if (slamTime > 0) {
      const p = 1 - slamTime / 0.28;
      if (p < 0.72) {
        const dropT = p / 0.72;
        dropOffsetY -= 74 * (1 - dropT * dropT);
        scaleY *= 1.08;
        scaleX *= 0.94;
      } else {
        const bounceT = (p - 0.72) / 0.28;
        const sq = Math.sin(bounceT * Math.PI);
        scaleY *= 1 - 0.14 * sq;
        scaleX *= 1 + 0.12 * sq;
      }
    } else if (popInTime > 0) {
      const t = 1 - popInTime / 0.15;
      const pop = 0.68 + 0.32 * t;
      scaleX *= pop;
      scaleY *= pop;
    }

    if (hitBounceTime > 0) {
      const p = hitBounceTime / 0.14;
      const bounce = Math.sin(p * Math.PI);
      scaleY *= 1 - 0.1 * bounce;
      scaleX *= 1 + 0.08 * bounce;
    }

    let jx = 0;
    let jy = 0;
    if (jitterTime > 0) {
      jx = (Math.random() * 2 - 1) * (profile.isColossal || isEnraged ? 4.5 : 3);
      jy = (Math.random() * 2 - 1) * (profile.isColossal || isEnraged ? 3.2 : 2.2);
    }

    const drawW = iw * baseScale * scaleX;
    const drawH = ih * baseScale * scaleY;
    const mainX = anchorX + driftX;
    const flipX = monster.flipX ? -1 : 1;
    const minBottomY = topSafeMargin + drawH;
    const safeBottomY = slamTime > 0 ? (anchorBottomY + dropOffsetY) : Math.max(anchorBottomY + dropOffsetY, minBottomY);

    // 1. 护卫 / 双生编队
    for (let i = 0; i < this.escortSlots.length; i++) {
      const slot = this.escortSlots[i];
      const es = escorts[i];
      if (!es || !es.alive) {
        slot.sprite.visible = false;
        continue;
      }
      const eTex = this._getSpriteTex(es.spriteKey);
      if (!eTex) {
        slot.sprite.visible = false;
        continue;
      }
      const eRatio = monster.formation === 'twins' ? (hRatio * 0.80) : 0.36;
      const eScale = (this.height * eRatio) / eTex.height;
      const eBreath = Math.sin(time * 3.4 + i * 2.1 + 1.0);
      const ew = eTex.width * eScale * (1 - 0.02 * eBreath);
      const eh = eTex.height * eScale * (1 + 0.03 * eBreath);
      const ex = anchorX + (es.offsetX ?? (es.side * 82));
      const ey = anchorBottomY + (monster.formation === 'twins' ? 0 : 12) + Math.sin(time * 2.8 + i * 1.9) * 3;
      const eFlip = es.side > 0 ? -1 : 1;

      shadowG.ellipse(ex, ey - 6, ew * 0.36, 9).fill({ color: 0x0a0a0e, alpha: 0.50 });

      if (slot.sprite.texture !== eTex) slot.sprite.texture = eTex;
      slot.sprite.visible = true;
      slot.sprite.position.set(ex + jx * 0.65, ey + jy * 0.65);
      slot.sprite.width = ew;
      slot.sprite.height = eh;
      slot.sprite.scale.x = Math.abs(slot.sprite.scale.x) * eFlip;

      const eVar = es.variant && es.variant !== 'normal' && MONSTER_VARIANT_STYLES[es.variant];
      const needEscFilter = this.shaderOk.enemy && Boolean(eVar || flashTime > 0);
      if (needEscFilter) {
        const ef = slot.filter;
        ef.setVariant(es.variant, MONSTER_VARIANT_STYLES);
        ef.u.uTime = time;
        ef.u.uFlash = flashTime > 0 ? Math.min(1, flashTime / 0.06) : 0;
        ef.u.uRimStrength = 0;
        ef.u.uEnraged = 0;
        ef.u.uMidas = 0;
        if (slot.sprite.filters !== slot._filterArr) {
          slot._filterArr = [ef];
          slot.sprite.filters = slot._filterArr;
        }
      } else if (slot.sprite.filters !== null) {
        slot.sprite.filters = null;
      }
    }

    // 2. 主体脚下阴影
    shadowG.ellipse(mainX, anchorBottomY - 10, drawW * 0.42, 16)
      .fill({ color: isEnraged ? 0x780016 : 0x0a0a0e, alpha: isEnraged ? 0.62 : 0.56 });

    // 3. 特殊怪专属光环 / 异色晕光
    if (profile.aura === 'portal') {
      const r = drawW * 0.46;
      const cyP = safeBottomY - drawH * 0.45;
      this.enemySpecialGlow.visible = true;
      this.enemySpecialGlow.position.set(mainX, cyP);
      this.enemySpecialGlow.width = this.enemySpecialGlow.height = r * 2.3;
      this.enemySpecialGlow.tint = 0x9b4dff;
      this.enemySpecialGlow.alpha = 0.62;
      drawDashedEllipse(vortexG, mainX, cyP, r * 0.9, r * 0.9, 10, 0.58, time * 2.6, {
        color: 0xebd2ff,
        alpha: 0.72,
        width: 2,
      });
    } else if (profile.aura === 'gold') {
      const pulse = 0.85 + 0.15 * Math.sin(time * 5.2);
      this.enemySpecialGlow.visible = true;
      this.enemySpecialGlow.position.set(mainX, safeBottomY - drawH * 0.48);
      this.enemySpecialGlow.width = this.enemySpecialGlow.height = drawW * 1.12 * pulse;
      this.enemySpecialGlow.tint = 0xffd000;
      this.enemySpecialGlow.alpha = 0.62;
    } else if (profile.aura === 'mana') {
      const pulse = 0.85 + 0.15 * Math.sin(time * 5.2);
      this.enemySpecialGlow.visible = true;
      this.enemySpecialGlow.position.set(mainX, safeBottomY - drawH * 0.5);
      this.enemySpecialGlow.width = this.enemySpecialGlow.height = drawW * 1.24 * pulse;
      this.enemySpecialGlow.tint = 0x00e5ff;
      this.enemySpecialGlow.alpha = 0.62;
    } else if (isEnraged || vMeta.haloColor) {
      const pulse = 0.85 + 0.15 * Math.sin(time * 5.2);
      const col = parseColor(isEnraged ? 'rgba(230, 0, 35, 0.56)' : vMeta.haloColor);
      this.enemySpecialGlow.visible = true;
      this.enemySpecialGlow.position.set(mainX, safeBottomY - drawH * 0.5);
      this.enemySpecialGlow.width = this.enemySpecialGlow.height = drawW * (isEnraged ? 1.32 : 1.0) * pulse;
      this.enemySpecialGlow.tint = col.hex;
      this.enemySpecialGlow.alpha = Math.min(0.85, col.alpha * 1.3);
    }

    // 4. 程序化背后剪影配件层
    if (accessories.length > 0) {
      this._drawAccessoriesBack(backG, mainX + jx, safeBottomY + jy - drawH * 0.52, drawW, drawH, accessories, vMeta, isEnraged, time);
    }

    // 5. 疾影词条移动残影
    if (behavior === 'agile' && flashTime <= 0) {
      const lagX = Math.sin(time * 2.6 - 0.35) * 18;
      if (this.enemyAgileGhost.texture !== tex) this.enemyAgileGhost.texture = tex;
      this.enemyAgileGhost.visible = true;
      this.enemyAgileGhost.position.set(anchorX + lagX, safeBottomY);
      this.enemyAgileGhost.width = drawW;
      this.enemyAgileGhost.height = drawH;
      this.enemyAgileGhost.scale.x = Math.abs(this.enemyAgileGhost.scale.x) * flipX;
      this.enemyAgileGhost.rotation = rot * 0.8;
    }

    // 6. 主怪物精灵 + 条件 EnemyEffectFilter GPU 着色器
    if (this.enemySprite.texture !== tex) this.enemySprite.texture = tex;
    this.enemySprite.visible = true;
    this.enemySprite.position.set(mainX + jx, safeBottomY + jy);
    this.enemySprite.width = drawW;
    this.enemySprite.height = drawH;
    this.enemySprite.scale.x = Math.abs(this.enemySprite.scale.x) * flipX;
    this.enemySprite.rotation = rot;

    const hasVariant = Boolean(variantId && variantId !== 'normal' && MONSTER_VARIANT_STYLES[variantId]);
    const needMainFilter = this.shaderOk.enemy && (hasVariant || flashTime > 0 || rimFlashTime > 0 || isEnraged || midasActive);
    if (needMainFilter) {
      const ef = this.enemyEffectFilter;
      ef.setVariant(variantId, MONSTER_VARIANT_STYLES);
      ef.u.uTime = time;
      ef.u.uFlash = flashTime > 0 ? Math.min(1, flashTime / 0.06) : 0;
      ef.u.uRimStrength = rimFlashTime > 0 ? Math.min(1, rimFlashTime / 0.095) : 0;
      ef.u.uEnraged = isEnraged ? 1 : 0;
      ef.u.uMidas = midasActive ? 1 : 0;
      if (this.enemySprite.filters !== this._enemyFilterArr) {
        this._enemyFilterArr = [ef];
        this.enemySprite.filters = this._enemyFilterArr;
      }
    } else if (this.enemySprite.filters !== null) {
      this.enemySprite.filters = null;
    }

    // 点金之手加色光辉
    if (midasActive) {
      const pulse = 0.72 + 0.28 * Math.sin(time * 7);
      this.enemyMidasGlow.visible = true;
      this.enemyMidasGlow.position.set(titanCenter.x, titanCenter.y);
      this.enemyMidasGlow.width = this.enemyMidasGlow.height = 184 * pulse;
      this.enemyMidasGlow.tint = 0xffe876;
      this.enemyMidasGlow.alpha = 0.42;
    }

    // 8. 巨神混沌/雷戟周身电弧 + 9. 前景配件 + 10. 六边形护盾
    const cxLocal = mainX + jx;
    const cyLocal = safeBottomY + jy - drawH * 0.52;
    if (profile.isColossal && (profile.bossFx === 'chaos' || profile.bossFx === 'storm') && Math.sin(time * 13) > 0.35) {
      const a0 = time * (profile.bossFx === 'chaos' ? 2.2 : 1.9);
      const rx = drawW * 0.35;
      const ry = drawH * 0.29;
      drawLightningPoly(
        frontG,
        cxLocal + Math.cos(a0) * rx,
        safeBottomY + jy - drawH * 0.57 + Math.sin(a0) * ry,
        cxLocal + Math.cos(a0 + 0.78) * rx,
        safeBottomY + jy - drawH * 0.57 + Math.sin(a0 + 0.78) * ry,
        profile.bossFx === 'chaos' ? '#9B4DFF' : '#00E5FF',
        profile.bossFx === 'chaos' ? '#FFD000' : '#FFFFFF',
        4,
        7
      );
    }

    if (accessories.length > 0) {
      this._drawAccessoriesFront(frontG, cxLocal, cyLocal, drawW, drawH, accessories, vMeta, isEnraged, time);
    }

    if (monster.hasShield && !monster.shieldBroken) {
      const rShield = Math.max(drawW, drawH) * 0.48 * (0.94 + 0.06 * Math.sin(time * 7));
      const syShield = safeBottomY + jy - drawH * 0.50;
      const hexPts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        hexPts.push(cxLocal + Math.cos(a) * rShield, syShield + Math.sin(a) * rShield * 0.92);
      }
      frontG.poly(hexPts)
        .fill({ color: 0x00e5ff, alpha: 0.12 })
        .stroke({ color: 0x00e5ff, width: 2.8, alpha: 0.95 });
      drawDashedEllipse(frontG, cxLocal, syShield, rShield * 0.94, rShield * 0.86, 12, 0.52, -time * 1.1, {
        color: 0xffd000,
        alpha: 0.65,
        width: 1.4,
      });
    }

    return {
      spriteKey: profile.spriteKey,
      variantId,
      x: mainX + jx,
      y: safeBottomY + jy,
      drawW,
      drawH,
      flipX,
      rot,
    };
  }

  _drawAccessoriesBack(g, cx, cy, drawW, drawH, accessories, vMeta, isEnraged, time) {
    const speedMult = isEnraged ? 2.1 : 1.0;
    const accent = parseColor(isEnraged ? '#FFD000' : (vMeta?.particleColor ?? '#FFD000')).hex;

    for (const acc of accessories) {
      if (acc === 'halo_wheel') {
        const r = Math.min(92, Math.max(54, drawH * 0.38));
        const wy = cy - drawH * 0.08;
        const spin = time * 0.7 * speedMult;
        const alpha = isEnraged ? 0.88 : 0.72;
        g.circle(cx, wy, r).stroke({ color: 0x0d0d10, width: 8, alpha });
        g.circle(cx, wy, r).stroke({ color: isEnraged ? 0xe60023 : accent, width: 3.6, alpha });
        for (let i = 0; i < 8; i++) {
          const a = spin + (Math.PI * 2 * i) / 8;
          g.poly(transformPoly(cx, wy, a, 1, 1, [r - 2, -6, r + 16, 0, r - 2, 6]))
            .fill({ color: i % 2 === 0 ? 0xffd000 : 0xe60023, alpha });
        }
        drawDashedEllipse(g, cx, wy, r * 0.76, r * 0.76, 14, 0.56, spin, {
          color: 0xffd000,
          width: 2,
          alpha,
        });
      } else if (acc === 'thunder_drums') {
        const rx = Math.min(108, drawW * 0.56);
        const ry = Math.min(82, drawH * 0.44);
        const dyCenter = cy - drawH * 0.04;
        const count = 5;
        const pts = [];
        for (let i = 0; i < count; i++) {
          const a = Math.PI * 1.12 + (Math.PI * 0.76 * i) / (count - 1);
          pts.push([cx + Math.cos(a) * rx, dyCenter + Math.sin(a) * ry]);
        }
        drawArcPoly(g, cx, dyCenter, rx, ry, 0, Math.PI * 1.12, Math.PI * 1.88, {
          color: isEnraged ? 0xe60023 : 0xffd000,
          width: 2.6,
        }, 16);
        for (const [dx, dy] of pts) {
          g.circle(dx, dy, 12.5).fill(0x0d0d10);
          g.circle(dx, dy, 9.5).fill(0xffd000);
          const spin = time * 1.4 * speedMult;
          const dc = isEnraged ? 0xe60023 : 0x0d0d10;
          for (let t = 0; t < 3; t++) {
            const ta = spin + (Math.PI * 2 * t) / 3 - Math.PI * 0.5;
            g.circle(dx + Math.cos(ta) * 3.6, dy + Math.sin(ta) * 3.6, 2.2).fill(dc);
          }
        }
        if (Math.sin(time * 14) > 0.35) {
          const k = Math.floor(time * 6) % (count - 1);
          drawLightningPoly(g, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], vMeta?.particleColor ?? '#FFD000', '#FFFFFF', 3, 5);
        }
      } else if (acc === 'blade_array') {
        const rx = Math.max(58, drawW * 0.56);
        for (let i = 0; i < 6; i++) {
          const side = i < 3 ? -1 : 1;
          const idx = i % 3;
          const by = cy - drawH * 0.24 + idx * drawH * 0.22 + Math.sin(time * 3.8 + i) * 5;
          const bx = cx + side * (rx + (idx === 1 ? 14 : 2));
          const rot = side * (-0.42 + idx * 0.22);
          g.poly(transformPoly(bx, by, rot, 1, 1, [0, -20, side * 7, 2, 0, 14, -side * 5, 2])).fill(0x0d0d10);
          g.poly(transformPoly(bx, by, rot, 1, 1, [0, -16, side * 4, 2, 0, 10, -side * 3, 2]))
            .fill(isEnraged ? 0xe60023 : accent);
        }
      } else if (acc === 'chains') {
        const chY = cy + drawH * 0.08;
        for (const side of [-1, 1]) {
          const rot = side * (0.28 + Math.sin(time * 2.1 + side) * 0.05);
          for (let link = 0; link < 5; link++) {
            const [lx, ly] = transformPt(cx, chY, rot, 1, 1, side * (drawW * 0.34 + link * 12), -link * 10 + Math.sin(time * 3 + link) * 2);
            g.ellipse(lx, ly, 7, 3.8).stroke({ color: link % 2 === 0 ? 0x0d0d10 : 0xffd000, width: 3.2 });
          }
        }
      } else if (acc === 'wisp_orbit' || acc === 'talisman_ring') {
        this._drawOrbitItems(g, cx, cy, Math.max(58, drawW * 0.52), drawH * 0.24, acc, vMeta, speedMult, false, time);
      }
    }
  }

  _drawAccessoriesFront(g, cx, cy, drawW, drawH, accessories, vMeta, isEnraged, time) {
    const speedMult = isEnraged ? 2.1 : 1.0;
    for (const acc of accessories) {
      if (acc === 'wisp_orbit' || acc === 'talisman_ring') {
        this._drawOrbitItems(g, cx, cy, Math.max(58, drawW * 0.52), drawH * 0.24, acc, vMeta, speedMult, true, time);
      } else if (acc === 'crown_horns') {
        const crownY = cy - drawH * 0.54 + Math.sin(time * 3.8) * 3;
        g.poly(transformPoly(cx, crownY, 0, 1, 1, [-22, 6, -26, -12, -9, -2, 0, -18, 9, -2, 26, -12, 22, 6]))
          .fill(0x0d0d10);
        g.poly(transformPoly(cx, crownY, 0, 1, 1, [-18, 3, -21, -8, -8, 1, 0, -13, 8, 1, 21, -8, 18, 3]))
          .fill(isEnraged ? 0xe60023 : 0xffd000);
      }
    }
  }

  _drawOrbitItems(g, cx, cy, rx, ry, kind, vMeta, speedMult, frontPass, time) {
    const count = kind === 'wisp_orbit' ? 4 : 5;
    for (let i = 0; i < count; i++) {
      const a = time * 1.9 * speedMult + (Math.PI * 2 * i) / count;
      const sinA = Math.sin(a);
      if (frontPass ? sinA < 0 : sinA >= 0) continue;
      const ox = cx + Math.cos(a) * rx;
      const oy = cy + sinA * ry;
      if (kind === 'wisp_orbit') {
        const col = parseColor(vMeta?.particleColor ?? '#00E5FF').hex;
        g.circle(ox, oy, 11).fill({ color: col, alpha: 0.45 });
        g.circle(ox, oy, 6).fill({ color: col, alpha: 0.85 });
        g.circle(ox, oy, 2.8).fill(0xffffff);
      } else {
        const rot = Math.sin(time * 4 + i) * 0.16;
        g.poly(transformPoly(ox, oy, rot, 1, 1, [-5.5, -10, 5.5, -10, 5.5, 10, -5.5, 10])).fill(0x0d0d10);
        g.poly(transformPoly(ox, oy, rot, 1, 1, [-4, -8.5, 4, -8.5, 4, 8.5, -4, 8.5])).fill(0xffffff);
        g.poly(transformPoly(ox, oy, rot, 1, 1, [-1.5, -6, 1.5, -6, 1.5, 6, -1.5, 6])).fill(0xe60023);
      }
    }
  }

  _updateDeathGhosts(dt) {
    for (const g of this.deathGhosts) {
      if (!g.active) continue;
      g.age += dt;
      if (g.age >= g.life) {
        g.active = false;
        g.sprite.visible = false;
        continue;
      }
      const p = Math.min(1, g.age / g.life);
      g.filter.u.uProgress = p;
      // 轻微上浮膨胀消散，配合 burning-ink shader
      g.sprite.position.set(g.baseX, g.baseY - p * 18);
      g.sprite.width = g.baseW * (1 + p * 0.08);
      g.sprite.height = g.baseH * (1 + p * 0.08);
      g.sprite.scale.x = Math.abs(g.sprite.scale.x) * g.flipX;
      g.sprite.alpha = Math.max(0, 1 - p * p * 0.45);
    }
  }

  _updateFairy(fairy, time) {
    if (!fairy?.active) {
      this.fairyLayer.visible = false;
      return;
    }
    const tex = this._getSpriteTex('fairy');
    if (!tex) {
      this.fairyLayer.visible = false;
      return;
    }
    this.fairyLayer.visible = true;
    const targetH = 44;
    const dw = (tex.width / tex.height) * targetH;
    const pulse = 0.9 + 0.12 * Math.sin(time * 8);

    this.fairyGlow.visible = true;
    this.fairyGlow.position.set(fairy.x, fairy.y);
    this.fairyGlow.width = this.fairyGlow.height = 64 * pulse;
    this.fairyGlow.tint = 0xfff0a8;
    this.fairyGlow.alpha = 0.68;

    if (this.fairySprite.texture !== tex) this.fairySprite.texture = tex;
    this.fairySprite.position.set(fairy.x, fairy.y);
    this.fairySprite.width = dw;
    this.fairySprite.height = targetH;

    this.fairyRing.clear();
    drawDashedEllipse(this.fairyRing, fairy.x, fairy.y, 24 * pulse, 24 * pulse, 12, 0.52, time * 1.4, {
      color: 0xffe478,
      alpha: 0.85,
      width: 1.6,
    });
  }

  _updateCompanions(cw, ch, state, time, warCryActive, titan, heroAttackTimers, heroSkillTimers) {
    for (let i = 0; i < COMPANION_SLOTS.length; i++) {
      const slot = COMPANION_SLOTS[i];
      const node = this.companionNodes[i];
      const lv = state.heroes?.[slot.id] ?? 0;
      if (lv <= 0) {
        node.group.visible = false;
        continue;
      }
      const tex = this._getSpriteTex(`hero_${slot.id}`);
      if (!tex) {
        node.group.visible = false;
        continue;
      }

      const dh = slot.size;
      const dw = (tex.width / tex.height) * dh;
      const baseX = cw * slot.xRatio;
      const baseY = ch * slot.yRatio;
      const facing = slot.xRatio > 0.55 ? -1 : 1;

      const breath = Math.sin(time * 3.5 + slot.id * 1.15);
      const swayX = Math.sin(time * 1.85 + slot.id * 0.9) * 2.0;
      let scaleX = 1 - 0.018 * breath;
      let scaleY = 1 + 0.032 * breath;
      let ox = swayX;
      let oy = Math.sin(time * 3.2 + slot.id * 1.1) * 1.6;
      let rot = 0;
      let trailX = 0;
      let trailY = 0;
      let trailAlpha = 0;
      let castRingAlpha = 0;
      let castRingCol = 0x00e5ff;

      const atk = heroAttackTimers.get(slot.id);
      if (atk && atk.rem > 0) {
        const p = 1 - atk.rem / atk.dur;
        const dx = titan.x - baseX;
        const dy = (titan.y + 38) - baseY;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;

        if (atk.role === 'melee' || atk.role === 'all') {
          let lungeDist = 0;
          if (p < 0.18) {
            lungeDist = -6 * (p / 0.18);
            scaleX *= 1.04;
            scaleY *= 0.94;
          } else if (p < 0.45) {
            const dashT = (p - 0.18) / 0.27;
            const ease = 1 - Math.pow(1 - dashT, 3);
            lungeDist = -6 + 32 * ease;
            scaleX *= 1.09;
            scaleY *= 0.93;
            trailX = -ux * 11 * ease;
            trailY = -uy * 11 * ease;
            trailAlpha = 0.34 * (1 - dashT * 0.3);
          } else {
            const recT = (p - 0.45) / 0.55;
            const ease = 1 - Math.pow(1 - recT, 2);
            lungeDist = 26 * (1 - ease);
            trailX = -ux * 7 * (1 - ease);
            trailY = -uy * 7 * (1 - ease);
            trailAlpha = 0.2 * (1 - recT);
          }
          ox += ux * lungeDist;
          oy += uy * lungeDist;
          rot = (facing * (lungeDist / 26)) * 0.22;
        } else {
          let recoilDist = 0;
          if (p < 0.22) {
            const cT = p / 0.22;
            scaleY *= 1 - 0.08 * cT;
            scaleX *= 1 + 0.05 * cT;
            castRingAlpha = 0.85 * cT;
          } else {
            const rT = (p - 0.22) / 0.78;
            const kick = Math.sin(Math.min(1, rT * 2.2) * Math.PI);
            recoilDist = 10 * kick * (1 - rT * 0.65);
            rot = -facing * 0.14 * kick * (1 - rT * 0.6);
            castRingAlpha = (1 - rT) * 0.9;
          }
          ox -= ux * recoilDist;
          oy -= uy * recoilDist * 0.5;
          castRingCol = slot.id === 2 || slot.id === 7 ? 0xffd000 : (slot.id === 5 ? 0xe60023 : 0x00e5ff);
        }
      }

      const skFx = heroSkillTimers.get(slot.id);
      const starLv = state.heroStars?.[slot.id] ?? 0;
      if (skFx && skFx.rem > 0) {
        const sp = 1 - skFx.rem / skFx.dur;
        const hop = Math.sin(sp * Math.PI);
        oy -= hop * 14;
        scaleX *= 1 + 0.14 * hop;
        scaleY *= 1 + 0.14 * hop;
      }

      const cx = baseX + ox;
      const bottomY = baseY + oy;
      node.group.visible = true;

      const gfx = node.gfx;
      gfx.clear();
      const shadowScale = Math.max(0.55, 1 - Math.abs(oy) / 70);
      gfx.ellipse(cx, baseY + 1, dw * 0.36 * shadowScale, 4.5 * shadowScale).fill({ color: 0x0a0a0e, alpha: 0.56 });

      if (starLv > 0) {
        const sPulse = 0.55 + 0.25 * Math.sin(time * 4 + slot.id);
        gfx.ellipse(cx, baseY + 1, dw * (0.44 + starLv * 0.03), 6.5 + starLv * 0.6)
          .stroke({ color: 0xffd000, width: 1.6 + starLv * 0.3, alpha: Math.min(0.95, 0.35 + starLv * 0.12) * sPulse });
      }

      if (castRingAlpha > 0.05) {
        gfx.ellipse(cx, baseY, dw * 0.52, 8).stroke({ color: castRingCol, width: 2, alpha: castRingAlpha });
      }

      if (skFx && skFx.rem > 0) {
        const sp = skFx.rem / skFx.dur;
        node.aura.visible = true;
        node.aura.position.set(cx, bottomY - dh * 0.5);
        node.aura.width = node.aura.height = dw * (1.9 + (1 - sp) * 0.7);
        node.aura.tint = parseColor(skFx.color ?? '#FFD000').hex;
        node.aura.alpha = sp * 0.85;
      } else if (warCryActive) {
        const pulse = 0.8 + 0.2 * Math.sin(time * 10 + slot.id);
        node.aura.visible = true;
        node.aura.position.set(cx, bottomY - dh * 0.5);
        node.aura.width = node.aura.height = dw * 1.44 * pulse;
        node.aura.tint = 0xffd000;
        node.aura.alpha = 0.55;
      } else {
        node.aura.visible = false;
      }

      if (trailAlpha > 0.04) {
        if (node.trail.texture !== tex) node.trail.texture = tex;
        node.trail.visible = true;
        node.trail.alpha = trailAlpha;
        node.trail.position.set(cx + trailX, bottomY + trailY);
        node.trail.width = dw * scaleX;
        node.trail.height = dh * scaleY;
        node.trail.scale.x = Math.abs(node.trail.scale.x) * facing;
        node.trail.rotation = rot * 0.8;
      } else {
        node.trail.visible = false;
      }

      if (node.hero.texture !== tex) node.hero.texture = tex;
      node.hero.position.set(cx, bottomY);
      node.hero.width = dw * scaleX;
      node.hero.height = dh * scaleY;
      node.hero.scale.x = Math.abs(node.hero.scale.x) * facing;
      node.hero.rotation = rot;
    }
  }

  _updateShadowClone(cw, ch, time, active, flash) {
    if (!active) {
      this.shadowCloneLayer.visible = false;
      return;
    }
    const tex = this._getSpriteTex('hero_shadow_clone');
    if (!tex) {
      this.shadowCloneLayer.visible = false;
      return;
    }
    this.shadowCloneLayer.visible = true;
    const dh = this.height * 0.165;
    const dw = (tex.width / tex.height) * dh;
    const flashP = flash > 0 ? flash / 0.16 : 0;
    const orbitX = cw * 0.5 + Math.cos(time * 3.8) * 58;
    const orbitY = ch * 0.79 + Math.sin(time * 7.6) * 8 - flashP * 14;
    const facing = Math.cos(time * 3.8) > 0 ? -1 : 1;

    const placeTrail = (sp, gIdx, alpha) => {
      if (sp.texture !== tex) sp.texture = tex;
      sp.position.set(cw * 0.5 + Math.cos(time * 3.8 - gIdx * 0.24) * 58, ch * 0.79 + Math.sin(time * 7.6 - gIdx * 0.24) * 8);
      sp.width = dw;
      sp.height = dh;
      sp.scale.x = Math.abs(sp.scale.x) * facing;
      sp.alpha = alpha;
    };
    placeTrail(this.cloneTrail1, 1, 0.34);
    placeTrail(this.cloneTrail2, 2, 0.18);

    this.cloneGlow.visible = true;
    this.cloneGlow.position.set(orbitX, orbitY - dh * 0.45);
    this.cloneGlow.width = this.cloneGlow.height = dh * (1.44 + flashP * 0.5);
    this.cloneGlow.tint = flashP > 0 ? 0xffd000 : 0x9b4dff;
    this.cloneGlow.alpha = flashP > 0 ? 0.65 : 0.48;

    if (this.cloneSprite.texture !== tex) this.cloneSprite.texture = tex;
    this.cloneSprite.position.set(orbitX, orbitY);
    this.cloneSprite.width = dw * (1 + flashP * 0.08);
    this.cloneSprite.height = dh * (1 - flashP * 0.04);
    this.cloneSprite.scale.x = Math.abs(this.cloneSprite.scale.x) * facing;
    this.cloneSprite.alpha = 0.88;
  }

  _updateEquipOrb(pt, drop, time) {
    if (!drop) {
      this.equipOrbLayer.visible = false;
      return;
    }
    this.equipOrbLayer.visible = true;
    const x = pt.x;
    const y = pt.y + Math.sin(time * 4.2) * 5;
    const colors = RARITY_ORB_COLORS[drop.rarity] ?? RARITY_ORB_COLORS.common;
    const pulse = 0.9 + 0.14 * Math.sin(time * 6);

    this.equipGlow.visible = true;
    this.equipGlow.position.set(x, y);
    this.equipGlow.width = this.equipGlow.height = 60 * pulse;
    this.equipGlow.tint = parseColor(colors.ring).hex;
    this.equipGlow.alpha = 0.72;

    const g = this.equipGfx;
    g.clear();
    g.circle(x, y, 18)
      .fill({ color: 0x0d0d10, alpha: 0.92 })
      .stroke({ color: parseColor(colors.ring).hex, width: 2.6 });

    // 黑底金边斜切角标
    const bx = x;
    const by = y + 27;
    const sk = -0.18;
    const rectPts = (rx0, ry0, rw, rh) => [
      bx + rx0 + ry0 * sk, by + ry0,
      bx + rx0 + rw + ry0 * sk, by + ry0,
      bx + rx0 + rw + (ry0 + rh) * sk, by + ry0 + rh,
      bx + rx0 + (ry0 + rh) * sk, by + ry0 + rh,
    ];
    g.poly(rectPts(-26, -7, 56, 16)).fill(0xe60023);
    g.poly(rectPts(-28, -9, 56, 16)).fill(0x0d0d10).stroke({ color: 0xffd000, width: 1.6 });

    const iconTex = this._getSpriteTex(`equip_${drop.slot}`);
    if (iconTex) {
      if (this.equipIcon.texture !== iconTex) this.equipIcon.texture = iconTex;
      this.equipIcon.visible = true;
      this.equipIcon.position.set(x, y);
      this.equipIcon.width = 24;
      this.equipIcon.height = 24;
    } else {
      this.equipIcon.visible = false;
    }
    this.equipBadgeText.position.set(x, y + 26);
  }

  _updatePetFluffer(pt, state, time, petBlastTime) {
    if (!state.pet?.unlocked) {
      this.petLayer.visible = false;
      return;
    }
    const tex = this._getSpriteTex('pet_fluffer');
    if (!tex) {
      this.petLayer.visible = false;
      return;
    }
    this.petLayer.visible = true;
    const bob = Math.sin(time * 4.5 + 0.8) * 3;
    const leap = petBlastTime > 0 ? -Math.sin((petBlastTime / 0.28) * Math.PI) * 26 : 0;
    const cx = pt.x;
    const cy = pt.y + bob + leap;
    const dh = 38;
    const dw = (tex.width / tex.height) * dh;
    const charge = Math.min(1, (state.pet?.tapCounter ?? 0) / 20);

    const g = this.petGfx;
    g.clear();
    g.ellipse(cx, pt.y + 16, 16, 4.5).fill({ color: 0x0a0a0e, alpha: 0.50 });
    g.circle(cx, cy, 20).stroke({ color: 0x0d0d10, width: 3, alpha: 0.65 });
    if (charge > 0) {
      const a0 = -Math.PI * 0.5;
      g.moveTo(cx + Math.cos(a0) * 20, cy + Math.sin(a0) * 20)
        .arc(cx, cy, 20, a0, a0 + charge * Math.PI * 2)
        .stroke({ color: 0x00e5ff, width: 2.6 });
    }

    this.petGlow.visible = true;
    this.petGlow.position.set(cx, cy);
    this.petGlow.width = this.petGlow.height = 52;
    this.petGlow.tint = 0x00e5ff;
    this.petGlow.alpha = 0.42;

    if (this.petSprite.texture !== tex) this.petSprite.texture = tex;
    this.petSprite.position.set(cx, cy);
    this.petSprite.width = dw;
    this.petSprite.height = dh;
  }

  _updateSwordmaster(anchorX, anchorBottomY, time, fireSwordActive, pose, afterimages) {
    if (!pose) {
      this.swordmasterLayer.visible = false;
      return;
    }
    this.swordmasterLayer.visible = true;
    const tex = this._getSpriteTex(pose.key) || this._getSpriteTex('swordmaster_idle');
    if (!tex) return;

    if (fireSwordActive) {
      const pulse = 0.85 + 0.15 * Math.sin(time * 12);
      this.smFireGlow.visible = true;
      this.smFireGlow.position.set(pose.drawX, pose.drawY - pose.drawH * 0.48);
      this.smFireGlow.width = this.smFireGlow.height = pose.drawH * 1.44 * pulse;
      this.smFireGlow.tint = 0xff6e18;
      this.smFireGlow.alpha = 0.58;
    } else {
      this.smFireGlow.visible = false;
    }

    const sg = this.smShadowGraphics;
    sg.clear();
    const shadowScale = Math.max(0.45, 1 - pose.heightOffGround / 115);
    sg.ellipse(pose.shadowX, anchorBottomY - 2, pose.drawW * 0.34 * shadowScale, 6 * shadowScale)
      .fill({ color: 0x0a0a0e, alpha: 0.56 * shadowScale });

    // 10 槽纯色剪影残影（零 CPU Canvas 烘烤，复用 3 个 GPU SilhouetteFilter）
    for (let i = 0; i < this.smGhostSprites.length; i++) {
      const sp = this.smGhostSprites[i];
      const g = afterimages[i];
      if (!g) {
        sp.visible = false;
        continue;
      }
      const gp = g.age / g.life;
      const alpha = Math.max(0, (1 - gp) * 0.55);
      if (alpha <= 0.01) {
        sp.visible = false;
        continue;
      }
      const gTex = this._getSpriteTex(g.key);
      if (!gTex) {
        sp.visible = false;
        continue;
      }
      if (sp.texture !== gTex) sp.texture = gTex;
      const gCfg = pose.posesTable[g.key] ?? pose.posesTable.swordmaster_idle;
      const gScale = (this.height * gCfg.heightRatio) / gTex.height;
      const gw = gTex.width * gScale * g.sx;
      const gh = gTex.height * gScale * g.sy;
      const gLift = gTex.height * gScale * gCfg.footPad;

      sp.visible = true;
      sp.alpha = alpha;
      sp.position.set(g.x + gCfg.anchorBiasX * g.facing, g.y + gLift);
      sp.width = gw;
      sp.height = gh;
      sp.scale.x = Math.abs(sp.scale.x) * g.facing;
      sp.rotation = g.rot;
      if (this.shaderOk.silhouette) {
        const sf = this.silFilters[g.tint] ?? this.silFilters.red;
        if (sp._silTint !== g.tint) {
          sp._silTint = g.tint;
          sp.filters = [sf];
        }
      } else if (sp.filters !== null) {
        sp.filters = null;
      }
    }

    if (this.smSprite.texture !== tex) this.smSprite.texture = tex;
    this.smSprite.position.set(pose.drawX + pose.anchorBiasX * pose.facing, pose.drawY + pose.footLift);
    this.smSprite.width = pose.drawW;
    this.smSprite.height = pose.drawH;
    this.smSprite.scale.x = Math.abs(this.smSprite.scale.x) * pose.facing;
    this.smSprite.rotation = pose.rot;
  }

  _updateBattleVFX(vfx) {
    const baseG = this.vfxBaseGraphics;
    const normG = this.slashNormalGraphics;
    const addG = this.slashAddGraphics;
    baseG.clear();
    normG.clear();
    addG.clear();
    if (!vfx) return;

    // 0. 战吼号令金色战鼓波纹
    for (const w of vfx.warCryWaves) {
      if (w.age < w.delay) continue;
      const p = Math.min(1, (w.age - w.delay) / w.life);
      const ease = 1 - Math.pow(1 - p, 2);
      const r = w.startR + (w.endR - w.startR) * ease;
      const a = (1 - p) * 0.78;
      baseG.ellipse(w.x, w.y, r * 1.03, r * 1.03 * 0.56).stroke({ color: 0xe60023, width: Math.max(2, 8 * (1 - p * 0.65)), alpha: a });
      baseG.ellipse(w.x, w.y, r * 0.94, r * 0.94 * 0.56).stroke({ color: 0xffd000, width: Math.max(1.5, 4 * (1 - p * 0.6)), alpha: a });
    }

    // 0.5 伙伴按职业定制贝塞尔弹道
    for (const b of vfx.companionBolts) {
      const p = Math.min(1, b.age / b.life);
      const inv = 1 - p;
      const px = inv * inv * b.x0 + 2 * inv * p * b.cx + p * p * b.x1;
      const py = inv * inv * b.y0 + 2 * inv * p * b.cy + p * p * b.y1;
      const txD = 2 * inv * (b.cx - b.x0) + 2 * p * (b.x1 - b.cx);
      const tyD = 2 * inv * (b.cy - b.y0) + 2 * p * (b.y1 - b.cy);
      const ang = Math.atan2(tyD, txD);
      const tTail = Math.max(0, p - 0.36);
      const invT = 1 - tTail;
      const bx = invT * invT * b.x0 + 2 * invT * tTail * b.cx + tTail * tTail * b.x1;
      const by = invT * invT * b.y0 + 2 * invT * tTail * b.cy + tTail * tTail * b.y1;
      const a = Math.max(0.1, 1 - p * 0.45);

      if (b.kind === 'talisman') {
        baseG.moveTo(bx, by).lineTo(px, py).stroke({ color: 0xe60023, width: 3, alpha: 0.55 * a });
        const rot = ang + p * 14;
        baseG.poly(transformPoly(px, py, rot, 1, 1, [-7, -4.5, 7, -4.5, 7, 4.5, -7, 4.5])).fill({ color: 0x0d0d10, alpha: a });
        baseG.poly(transformPoly(px, py, rot, 1, 1, [-5.5, -3.2, 5.5, -3.2, 5.5, 3.2, -5.5, 3.2])).fill({ color: 0xffffff, alpha: a });
        baseG.poly(transformPoly(px, py, rot, 1, 1, [-3.5, -1.2, 3.5, -1.2, 3.5, 1.2, -3.5, 1.2])).fill({ color: 0xe60023, alpha: a });
        baseG.poly(transformPoly(px, py, rot, 1, 1, [-1.2, -3.2, 1.2, -3.2, 1.2, 3.2, -1.2, 3.2])).fill({ color: 0xffd000, alpha: a });
      } else if (b.kind === 'fireball') {
        baseG.moveTo(bx, by).lineTo(px, py).stroke({ color: 0xff3d00, width: 7 * (1 - p * 0.3), alpha: 0.72 * a, cap: 'round' });
        addG.moveTo(bx, by).lineTo(px, py).stroke({ color: 0xffd000, width: 3, alpha: a, cap: 'round' });
        baseG.circle(px, py, 7.5).fill({ color: 0xe60023, alpha: a });
        addG.circle(px, py, 4.8).fill({ color: 0xffd000, alpha: a });
        addG.circle(px, py, 2.2).fill({ color: 0xffffff, alpha: a });
      } else if (b.kind === 'cannon') {
        baseG.moveTo(bx, by).lineTo(px, py).stroke({ color: 0xe6dcc8, width: 6, alpha: 0.52 * a, cap: 'round' });
        baseG.ellipse(px, py, 9.5, 5.2).fill({ color: 0x0d0d10, alpha: a });
        baseG.ellipse(px + Math.cos(ang), py + Math.sin(ang), 6.8, 3.2).fill({ color: 0xffd000, alpha: a });
        baseG.circle(px - Math.cos(ang) * 8, py - Math.sin(ang) * 8, 4).fill({ color: 0xff5a1f, alpha: a });
      } else if (b.kind === 'ice_wave') {
        normG.poly(buildWhipCrescentPoints(px, py, ang, 1, 13, -1.1, 1.1, 7.5, 10)).fill({ color: 0x0d0d10, alpha: a });
        normG.poly(buildWhipCrescentPoints(px, py, ang, 1, 13, -1.05, 1.05, 5.2, 10)).fill({ color: 0x00e5ff, alpha: a });
        addG.poly(buildWhipCrescentPoints(px, py, ang, 1, 13.5, -0.8, 0.8, 2.4, 8)).fill({ color: 0xffffff, alpha: a });
      } else if (b.kind === 'yinyang') {
        const rot = p * 16;
        baseG.circle(px, py, 9.5).fill({ color: 0x0d0d10, alpha: a });
        baseG.circle(px, py, 7.6).fill({ color: 0x00e5ff, alpha: a });
        baseG.moveTo(px, py).arc(px, py, 7.6, rot + Math.PI * 0.5, rot + Math.PI * 1.5).closePath().fill({ color: 0xffd000, alpha: a });
        baseG.circle(px - Math.sin(rot) * 3.5, py + Math.cos(rot) * 3.5, 1.8).fill({ color: 0xffffff, alpha: a });
        baseG.circle(px + Math.sin(rot) * 3.5, py - Math.cos(rot) * 3.5, 1.8).fill({ color: 0xffffff, alpha: a });
      } else if (b.kind === 'kunai') {
        baseG.moveTo(bx, by).lineTo(px, py).stroke({ color: 0xe60023, width: 2.6, alpha: 0.72 * a });
        baseG.poly(transformPoly(px, py, ang, 1, 1, [10, 0, -4, -4, -8, 0, -4, 4]))
          .fill({ color: 0x0d0d10, alpha: a })
          .stroke({ color: 0xe60023, width: 1.5, alpha: a });
      } else {
        const isRoyal = b.kind === 'royal_wave';
        normG.poly(buildWhipCrescentPoints(px, py, ang, 1, isRoyal ? 16 : 11, -1.0, 1.0, isRoyal ? 8.5 : 5.8, 10))
          .fill({ color: 0x0d0d10, alpha: a });
        normG.poly(buildWhipCrescentPoints(px, py, ang, 1, isRoyal ? 16 : 11, -0.95, 0.95, isRoyal ? 5.8 : 3.6, 10))
          .fill({ color: isRoyal ? 0xe60023 : 0xffd000, alpha: a });
        addG.poly(buildWhipCrescentPoints(px, py, ang, 1, isRoyal ? 16.5 : 11.4, -0.75, 0.75, isRoyal ? 2.8 : 1.8, 8))
          .fill({ color: isRoyal ? 0xffd000 : 0xffffff, alpha: a });
      }
    }

    // 1. 透视断弧冲击波
    for (const sw of vfx.shockwaves) {
      const p = sw.age / sw.life;
      const ease = 1 - Math.pow(1 - p, 3);
      const r = sw.startR + (sw.endR - sw.startR) * ease;
      const alpha = (1 - p) * 0.90;
      const rotNow = sw.rot + p * 0.75;
      const fs = sw.foreshorten ?? 0.46;
      const tilt = sw.tilt ?? 0;
      const col = parseColor(sw.color).hex;
      for (let k = 0; k < 4; k++) {
        const a0 = rotNow + (Math.PI * 2 * k) / 4;
        const span = (Math.PI * 0.5) * (0.64 - p * 0.16);
        drawArcPoly(baseG, sw.x, sw.y, r, r * fs, tilt, a0, a0 + span, {
          color: 0x0d0d10, width: Math.max(2, sw.lineW * (1 - p * 0.5) + 3.2), alpha,
        }, 8);
        drawArcPoly(baseG, sw.x, sw.y, r, r * fs, tilt, a0, a0 + span, {
          color: col, width: Math.max(1.4, sw.lineW * (1 - p * 0.58)), alpha,
        }, 8);
      }
      drawArcPoly(addG, sw.x, sw.y, r * 0.80, r * 0.80 * fs, tilt, rotNow + 0.4, rotNow + 1.8, {
        color: 0xffffff, width: Math.max(1, 2.2 * (1 - p)), alpha,
      }, 8);
      drawArcPoly(addG, sw.x, sw.y, r * 0.80, r * 0.80 * fs, tilt, rotNow + 3.5, rotNow + 4.9, {
        color: 0xffffff, width: Math.max(1, 2.2 * (1 - p)), alpha,
      }, 8);
    }

    // 2. 非对称飞白锋刃爆刺与定向泼墨点
    for (const st of vfx.inkStamps) {
      const p = st.age / st.life;
      const ease = 1 - Math.pow(1 - p, 3);
      const alpha = (1 - p * p) * 0.92;
      for (const sp of st.spikes ?? []) {
        const reach = sp.len * (0.45 + 0.72 * ease);
        const halfW = sp.w * (1 - p * 0.65);
        baseG.poly(transformPoly(st.x, st.y, sp.angle, 1, 1, [-4, 0, reach * 0.28, -halfW, reach, 0, reach * 0.28, halfW]))
          .fill({ color: parseColor(sp.color).hex, alpha });
      }
      for (const dr of st.drops ?? []) {
        baseG.ellipse(st.x + dr.x * (0.55 + 0.6 * ease), st.y + dr.y * (0.55 + 0.6 * ease), dr.rx, dr.ry)
          .fill({ color: parseColor(dr.color).hex, alpha });
      }
    }

    // 3. 刀光辉光层（条件开启 SlashGlowFilter）
    let hasGlow = false;

    for (const s of vfx.slashes) {
      if (s.delay > 0) continue;
      hasGlow = true;
      if (s.kind === 'thrust') {
        this._drawThrustCone(normG, addG, s, vfx);
      } else {
        this._drawAnimeSlashArc(normG, addG, s, vfx);
      }
    }

    // 3.5 天降圣击
    for (const sw of vfx.heavenlySwords) {
      hasGlow = true;
      const p = sw.age / sw.life;
      const dropP = Math.min(1, p / 0.28);
      const easeDrop = dropP * dropP * dropP;
      const fade = p > 0.48 ? Math.max(0, 1 - (p - 0.48) / 0.52) : 1;
      const tipY = -80 + (sw.targetY + 100) * easeDrop;
      const beamW = 64 * (1 - p * 0.42);

      addG.rect(sw.x - beamW, 0, beamW * 2, tipY + 26).fill({ color: 0xffd000, alpha: 0.26 * fade });
      addG.rect(sw.x - beamW * 0.52, 0, beamW * 1.04, tipY + 26).fill({ color: 0xffe478, alpha: 0.45 * fade });
      addG.rect(sw.x - beamW * 0.22, 0, beamW * 0.44, tipY + 26).fill({ color: 0xffffff, alpha: 0.88 * fade });

      if (dropP >= 0.85) {
        const impP = Math.min(1, (p - 0.24) / 0.76);
        const r = 28 + impP * 92;
        addG.ellipse(sw.x, sw.targetY + 20, r, r * 0.38).stroke({ color: 0xffd000, width: Math.max(1.5, 4.5 * (1 - impP)), alpha: fade });
        for (let k = 0; k < 6; k++) {
          const ca = (Math.PI * 2 * k) / 6 + 0.35;
          const clen = 42 + impP * 86;
          baseG.moveTo(sw.x, sw.targetY + 20)
            .lineTo(sw.x + Math.cos(ca + 0.14) * clen * 0.45, sw.targetY + 20 + Math.sin(ca + 0.14) * clen * 0.45 * 0.38)
            .lineTo(sw.x + Math.cos(ca) * clen, sw.targetY + 20 + Math.sin(ca) * clen * 0.38)
            .stroke({ color: k % 2 === 0 ? 0x0d0d10 : 0xe60023, width: Math.max(1.5, 5 * (1 - impP * 0.6)), alpha: fade });
        }
      }

      normG.poly(transformPoly(sw.x, tipY, 0, 1, 1, [0, 26, -14, -28, -11, -184, 11, -184, 14, -28])).fill({ color: 0x0d0d10, alpha: fade });
      normG.poly(transformPoly(sw.x, tipY, 0, 1, 1, [0, 18, -9.5, -24, -7.5, -178, 7.5, -178, 9.5, -24])).fill({ color: 0xffd000, alpha: fade });
      addG.poly(transformPoly(sw.x, tipY, 0, 1, 1, [0, 12, -3.2, -176, 3.2, -176])).fill({ color: 0xffffff, alpha: fade });
      normG.poly(transformPoly(sw.x, tipY, 0, 1, 1, [-42, -186, 0, -172, 42, -186, 34, -198, 0, -186, -34, -198])).fill({ color: 0x0d0d10, alpha: fade });
      normG.poly(transformPoly(sw.x, tipY, 0, 1, 1, [-36, -187, 0, -176, 36, -187, 30, -194, 0, -184, -30, -194])).fill({ color: 0xffd000, alpha: fade });
      normG.rect(sw.x - 5, tipY - 228, 10, 42).fill({ color: 0xe60023, alpha: fade });
    }

    // 3.8 灵兽毛毛青蓝灵焰光束
    for (const bm of vfx.beams) {
      hasGlow = true;
      const p = bm.age / bm.life;
      const a = 1 - p * p;
      normG.moveTo(bm.x0, bm.y0).lineTo(bm.x1, bm.y1).stroke({ color: 0x0d0d10, width: bm.width * (1 - p * 0.45) + 5, cap: 'round', alpha: a });
      addG.moveTo(bm.x0, bm.y0).lineTo(bm.x1, bm.y1).stroke({ color: parseColor(bm.color).hex, width: bm.width * (1 - p * 0.5), cap: 'round', alpha: a });
      addG.moveTo(bm.x0, bm.y0).lineTo(bm.x1, bm.y1).stroke({ color: parseColor(bm.core).hex, width: Math.max(2, bm.width * 0.4 * (1 - p * 0.5)), cap: 'round', alpha: a });
    }

    // 4. 十字拉丝高光闪刃
    for (const sb of vfx.starbursts) {
      hasGlow = true;
      const p = sb.age / sb.life;
      const scale = p < 0.24 ? 0.5 + (p / 0.24) * 0.72 : Math.max(0.2, 1.22 - (p - 0.24) * 1.15);
      const a = 1 - p * p;
      const pLen = sb.primaryLen ?? 72;
      const pW = sb.primaryW ?? 7;
      const sLen = sb.secondaryLen ?? 42;
      const rimCol = sb.isCrit ? 0xe60023 : (sb.isFever ? 0xffd000 : 0xe60023);
      const diamond = (len, w, rotOff, color) => {
        addG.poly(transformPoly(sb.x, sb.y, sb.rot + rotOff, scale, scale, [-len * 0.5, 0, 0, -w * 0.5, len * 0.5, 0, 0, w * 0.5]))
          .fill({ color, alpha: a });
      };
      diamond(pLen * 1.16, pW * 1.9, 0, rimCol);
      diamond(sLen * 1.15, pW * 1.4, Math.PI * 0.5, 0xffd000);
      diamond(pLen, pW * 0.85, 0, 0xffffff);
      diamond(sLen, pW * 0.65, Math.PI * 0.5, 0xffffff);
      diamond(sLen * 0.78, 2.4, Math.PI * 0.25, 0xffd000);
      diamond(sLen * 0.78, 2.4, Math.PI * 0.75, 0xffffff);
    }

    // 4.5 10 位伙伴专属绝技
    if (vfx.heroSkills.length > 0) {
      hasGlow = true;
      this._drawHeroSkills(normG, addG, vfx.heroSkills);
    }

    // 仅在有发光刀光/技能时挂载 SlashGlowFilter，空闲零 FBO 开销
    if (hasGlow && this.shaderOk.glow) {
      if (this.slashGlowContainer.filters !== this._glowArr) {
        this._glowArr = [this.slashGlowFilter];
        this.slashGlowContainer.filters = this._glowArr;
      }
    } else if (this.slashGlowContainer.filters !== null) {
      this.slashGlowContainer.filters = null;
    }
  }

  _drawAnimeSlashArc(normG, addG, s, vfx) {
    const p = Math.min(1, s.age / s.life);
    const alpha = 1 - p * p;
    const headP = 1 - Math.pow(1 - Math.min(1, p * 2.8), 3);
    const tailRaw = Math.max(0, (p - 0.14) / 0.86);
    const tailP = tailRaw * tailRaw;
    if (headP - tailP <= 0.02) return;

    const a0 = s.startA + s.sweep * tailP * s.dir;
    const a1 = s.startA + s.sweep * headP * s.dir;
    const pal = vfx.getSlashPalette(s);
    const oc = parseColor(pal.outerCol);
    const mc = parseColor(pal.midCol);
    const cc = parseColor(pal.coreCol);
    const tilt = s.tilt ?? 0;
    const fs = s.foreshorten ?? 0.50;

    addG.poly(buildWhipCrescentPoints(s.x, s.y, tilt, fs, s.radius, a0, a1, s.thickness * 1.55))
      .fill({ color: oc.hex, alpha: oc.alpha * alpha * 0.72 });
    normG.poly(buildWhipCrescentPoints(s.x, s.y, tilt, fs, s.radius + 1.5, a0, a1, s.thickness * 1.02))
      .fill({ color: 0x0d0d10, alpha });
    normG.poly(buildWhipCrescentPoints(s.x, s.y, tilt, fs, s.radius, a0, a1, s.thickness * 0.68))
      .fill({ color: mc.hex, alpha });
    addG.poly(buildWhipCrescentPoints(s.x, s.y, tilt, fs, s.radius - 1, a0, a1, Math.max(2.6, s.thickness * 0.34)))
      .fill({ color: cc.hex, alpha });

    addG.poly(buildWhipCrescentPoints(s.x, s.y, tilt, fs, s.radius - s.thickness * 0.85, a0 + 0.08 * s.dir, a1 - 0.04 * s.dir, Math.max(1.8, s.thickness * 0.20), 12))
      .fill({ color: cc.hex, alpha: alpha * 0.85 });
    normG.poly(buildWhipCrescentPoints(s.x, s.y, tilt, fs, s.radius + s.thickness * 0.72, a0 + 0.14 * s.dir, a1, Math.max(1.4, s.thickness * 0.15), 12))
      .fill({ color: mc.hex, alpha: alpha * 0.85 });

    if (s.style === 'deadly' || s.pattern === 'cross_x') {
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);
      const lx0 = Math.cos(a0) * s.radius;
      const ly0 = Math.sin(a0) * s.radius * fs;
      const lx1 = Math.cos(a1) * s.radius;
      const ly1 = Math.sin(a1) * s.radius * fs;
      drawLightningPoly(
        addG,
        s.x + lx0 * cosT - ly0 * sinT,
        s.y + lx0 * sinT + ly0 * cosT,
        s.x + lx1 * cosT - ly1 * sinT,
        s.y + lx1 * sinT + ly1 * cosT,
        '#FFD000',
        '#FFFFFF',
        4,
        8,
        alpha
      );
    }
  }

  _drawThrustCone(normG, addG, s, vfx) {
    const p = Math.min(1, s.age / s.life);
    const alpha = 1 - p * p;
    const extend = 1 - Math.pow(1 - Math.min(1, p * 3.0), 3);
    const len = s.length * (0.45 + 0.65 * extend);
    const w = s.width * (1 - p * 0.68);
    const pal = vfx.getSlashPalette(s);
    const oc = parseColor(pal.outerCol);
    const mc = parseColor(pal.midCol);
    const cc = parseColor(pal.coreCol);
    const cosA = Math.cos(s.angle);
    const sinA = Math.sin(s.angle);

    for (let i = 0; i < 3; i++) {
      const ringT = Math.max(0, Math.min(1, p * 1.4 - i * 0.18));
      const rx = len * (0.28 + i * 0.24);
      const ry = (14 + i * 5) * (0.5 + 0.9 * ringT);
      drawArcPoly(normG, s.x + cosA * rx, s.y + sinA * rx, Math.max(3, ry * 0.32), ry, s.angle, 0, Math.PI * 2, {
        color: i === 1 ? 0x0d0d10 : mc.hex,
        width: Math.max(1.4, (4.2 - i * 0.8) * (1 - ringT * 0.65)),
        alpha,
      }, 14);
    }

    addG.poly(transformPoly(s.x, s.y, s.angle, 1, 1, [-18, -w * 0.65, len * 1.06, 0, -18, w * 0.65, -4, 0]))
      .fill({ color: oc.hex, alpha: oc.alpha * alpha });
    normG.poly(transformPoly(s.x, s.y, s.angle, 1, 1, [-10, -w * 0.48, len * 1.02, 0, -10, w * 0.48, 0, 0]))
      .fill({ color: 0x0d0d10, alpha });
    normG.poly(transformPoly(s.x, s.y, s.angle, 1, 1, [-4, -w * 0.32, len * 0.98, 0, -4, w * 0.32, 4, 0]))
      .fill({ color: mc.hex, alpha });
    addG.poly(transformPoly(s.x, s.y, s.angle, 1, 1, [0, -w * 0.14, len * 0.94, 0, 0, w * 0.14]))
      .fill({ color: cc.hex, alpha });
    drawLightningPoly(addG, s.x, s.y, s.x + cosA * len * 0.92, s.y + sinA * len * 0.92, '#FFD000', '#FFFFFF', 5, 7, alpha);
  }

  _drawHeroSkills(normG, addG, skills) {
    for (const hs of skills) {
      const p = Math.min(1, hs.age / hs.life);
      const fade = p > 0.62 ? Math.max(0, 1 - (p - 0.62) / 0.38) : 1;
      const cx = hs.x;
      const cy = hs.y;

      if (hs.kind === 'iaido_triple') {
        for (let i = 0; i < 3; i++) {
          const sp = Math.max(0, Math.min(1, (p - i * 0.14) / 0.52));
          if (sp <= 0 || sp >= 1) continue;
          const a = fade * (1 - sp * 0.8);
          const ox = cx + (i - 1) * 16;
          const oy = cy + (i - 1) * 14;
          const tilt = -0.62 + i * 0.26;
          normG.poly(buildWhipCrescentPoints(ox, oy, tilt, 0.44, 74 + i * 10, -1.2, -1.2 + sp * 2.5, 16, 14)).fill({ color: 0x0d0d10, alpha: a });
          normG.poly(buildWhipCrescentPoints(ox, oy, tilt, 0.44, 74 + i * 10, -1.1, -1.1 + sp * 2.35, 11, 14)).fill({ color: 0xe60023, alpha: a });
          addG.poly(buildWhipCrescentPoints(ox, oy, tilt, 0.44, 74 + i * 10, -0.95, -0.95 + sp * 2.1, 5.5, 14)).fill({ color: 0xffd000, alpha: a });
        }
      } else if (hs.kind === 'ofuda_seal') {
        const spin = p * 4.2;
        const r = 42 + p * 46;
        normG.circle(cx, cy, r * 0.88).stroke({ color: 0xe60023, width: 3, alpha: fade });
        const starPts = [];
        for (let k = 0; k <= 5; k++) {
          const a = spin - Math.PI * 0.5 + (k * 4 * Math.PI) / 5;
          starPts.push(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84);
        }
        addG.poly(starPts, false).stroke({ color: 0xffd000, width: 2.4, alpha: fade });
        for (let i = 0; i < 5; i++) {
          const a = spin + (Math.PI * 2 * i) / 5;
          const tx = cx + Math.cos(a) * (r + p * 18);
          const ty = cy + Math.sin(a) * (r + p * 18);
          const rot = a + Math.PI * 0.5;
          normG.poly(transformPoly(tx, ty, rot, 1, 1, [-6, -11, 6, -11, 6, 11, -6, 11])).fill({ color: 0x0d0d10, alpha: fade });
          normG.poly(transformPoly(tx, ty, rot, 1, 1, [-4.5, -9, 4.5, -9, 4.5, 9, -4.5, 9])).fill({ color: 0xffffff, alpha: fade });
          normG.poly(transformPoly(tx, ty, rot, 1, 1, [-1.5, -6.5, 1.5, -6.5, 1.5, 6.5, -1.5, 6.5])).fill({ color: 0xe60023, alpha: fade });
        }
      } else if (hs.kind === 'buddha_palm') {
        const drop = Math.min(1, p / 0.35);
        const s = 1.9 - 0.9 * (1 - Math.pow(1 - drop, 3));
        addG.circle(cx, cy, (56 + p * 26) * s).stroke({ color: 0xffd000, width: 4, alpha: fade });
        normG.ellipse(cx, cy + 12 * s, 28 * s, 30 * s)
          .fill({ color: 0xffd000, alpha: 0.36 * fade })
          .stroke({ color: 0x0d0d10, width: 3.5, alpha: fade });
        const fingers = [[-24, -18, -0.35], [-10, -32, -0.12], [6, -34, 0.05], [20, -26, 0.25], [-34, 8, -0.85]];
        for (const [fx, fy, fr] of fingers) {
          const fPts = [];
          for (let i = 0; i < 10; i++) {
            const a = (Math.PI * 2 * i) / 10;
            fPts.push(Math.cos(a) * 7.5, Math.sin(a) * 19);
          }
          normG.poly(transformPoly(cx + fx * s, cy + fy * s, fr, s, s, fPts))
            .fill({ color: 0xffd000, alpha: fade })
            .stroke({ color: 0x0d0d10, width: 3, alpha: fade });
        }
      } else if (hs.kind === 'shuriken_storm') {
        for (let i = 0; i < 5; i++) {
          const t = Math.min(1, p * 1.45 - i * 0.05);
          if (t < 0) continue;
          const side = i % 2 === 0 ? -1 : 1;
          const sx0 = cx + side * (120 + i * 16);
          const sy0 = cy + (i - 2) * 34;
          const ease = 1 - Math.pow(1 - t, 3);
          const px = sx0 + (cx - sx0) * ease;
          const py = sy0 + (cy - sy0) * ease - Math.sin(t * Math.PI) * 26 * side;
          for (let b = 0; b < 4; b++) {
            normG.poly(transformPoly(px, py, t * 22 + b * Math.PI * 0.5, 1, 1, [0, -3, 14, 0, 0, 3.5])).fill({ color: 0x0d0d10, alpha: fade });
          }
          addG.circle(px, py, 3.5).fill({ color: 0xff3d5a, alpha: fade });
        }
      } else if (hs.kind === 'meteor_flame') {
        const impactT = 0.48;
        if (p < impactT) {
          const t = p / impactT;
          const ease = t * t;
          const mx = cx + 115 * (1 - ease);
          const my = cy - 160 * (1 - ease);
          addG.moveTo(mx + 44, my - 62).lineTo(mx, my).stroke({ color: 0xff6b1a, width: 18, cap: 'round', alpha: 0.72 * fade });
          normG.circle(mx, my, 22).fill({ color: 0x0d0d10, alpha: fade });
          normG.circle(mx, my, 17).fill({ color: 0xff6b1a, alpha: fade });
          addG.circle(mx, my, 10).fill({ color: 0xffd000, alpha: fade });
        } else {
          const ep = (p - impactT) / (1 - impactT);
          const r = 24 + ep * 96;
          addG.circle(cx, cy, r * 0.72).fill({ color: 0xff6b1a, alpha: (1 - ep) * 0.6 * fade });
          addG.circle(cx, cy, r).stroke({ color: 0xffd000, width: Math.max(2, 6 * (1 - ep)), alpha: fade });
        }
      } else if (hs.kind === 'earth_cleave') {
        const rise = Math.min(1, p / 0.42);
        const cy2 = cy + 28;
        const crack = [cx - 78, cy2 + 8, cx - 28, cy2 - 4, cx, cy2 + 12, cx + 36, cy2 - 6, cx + 82, cy2 + 10];
        normG.poly(crack, false).stroke({ color: 0x0d0d10, width: 8, alpha: fade });
        addG.poly(crack, false).stroke({ color: 0xe60023, width: 3.5, alpha: fade });
        const wy = cy2 - rise * 64;
        normG.poly(buildWhipCrescentPoints(cx, wy, 0, 1, 56, -Math.PI * 0.85, -Math.PI * 0.15, 20 * (1 - p * 0.4), 14)).fill({ color: 0x0d0d10, alpha: fade });
        normG.poly(buildWhipCrescentPoints(cx, wy, 0, 1, 56, -Math.PI * 0.82, -Math.PI * 0.18, 13 * (1 - p * 0.4), 14)).fill({ color: 0xe60023, alpha: fade });
        addG.poly(buildWhipCrescentPoints(cx, wy, 0, 1, 56, -Math.PI * 0.76, -Math.PI * 0.24, 6 * (1 - p * 0.4), 12)).fill({ color: 0xffd000, alpha: fade });
      } else if (hs.kind === 'mortar_barrage') {
        for (let i = 0; i < 3; i++) {
          const t = Math.max(0, Math.min(1, (p - i * 0.14) / 0.56));
          if (t <= 0) continue;
          const tx = cx + (i - 1) * 34;
          const ty = cy + (i === 1 ? -14 : 12);
          if (t < 0.72) {
            const ft = t / 0.72;
            const bx = hs.x0 + (tx - hs.x0) * ft;
            const by = hs.y0 + (ty - hs.y0) * ft - Math.sin(ft * Math.PI) * 92;
            normG.circle(bx, by, 7.5).fill({ color: 0x0d0d10, alpha: fade });
            addG.circle(bx, by, 4.8).fill({ color: 0xffd000, alpha: fade });
          } else {
            const bp = (t - 0.72) / 0.28;
            addG.circle(tx, ty, 14 + bp * 38)
              .fill({ color: 0xffb800, alpha: (1 - bp) * 0.82 * fade })
              .stroke({ color: 0xffffff, width: 2.5, alpha: fade });
          }
        }
      } else if (hs.kind === 'frost_domain') {
        const grow = Math.min(1, p / 0.35);
        const cy2 = cy + 20;
        const hex = [];
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i + p * 0.6;
          hex.push(cx + Math.cos(a) * 68, cy2 + Math.sin(a) * 68 * 0.42);
        }
        addG.poly(hex).stroke({ color: 0x00e5ff, width: 3, alpha: fade });
        for (let i = 0; i < 6; i++) {
          const sx = cx + (i - 2.5) * 24;
          const sh = (46 + (i % 2) * 28) * grow;
          normG.poly([sx - 9, cy2 + 4, sx, cy2 - sh - 4, sx + 9, cy2 + 4]).fill({ color: 0x0d0d10, alpha: fade });
          addG.poly([sx - 6, cy2 + 2, sx, cy2 - sh, sx + 6, cy2 + 2]).fill({ color: i % 2 === 0 ? 0x00e5ff : 0xd8faff, alpha: fade });
        }
      } else if (hs.kind === 'taiji_array') {
        const r = 54 + Math.sin(p * Math.PI) * 18;
        const rot = p * 4.5;
        normG.circle(cx, cy, r).stroke({ color: 0x0d0d10, width: 6, alpha: fade });
        addG.circle(cx, cy, r).stroke({ color: 0x00e5ff, width: 2.6, alpha: fade });
        const tr = r * 0.62;
        normG.circle(cx, cy, tr).fill({ color: 0x00e5ff, alpha: fade });
        normG.moveTo(cx, cy).arc(cx, cy, tr, rot + Math.PI * 0.5, rot + Math.PI * 1.5).closePath().fill({ color: 0xffd000, alpha: fade });
        normG.circle(cx - Math.sin(rot) * tr * 0.5, cy + Math.cos(rot) * tr * 0.5, tr * 0.18).fill({ color: 0x0d0d10, alpha: fade });
        normG.circle(cx + Math.sin(rot) * tr * 0.5, cy - Math.cos(rot) * tr * 0.5, tr * 0.18).fill({ color: 0x0d0d10, alpha: fade });
        drawDashedEllipse(addG, cx, cy, r * 1.18, r * 1.18, 12, 0.58, rot, { color: 0xffd000, width: 3, alpha: fade });
      } else if (hs.kind === 'asura_rift') {
        const open = Math.sin(Math.min(1, p * 1.35) * Math.PI);
        const w = Math.max(4, 24 * open);
        const len = 108 + p * 34;
        for (const ang of [-0.68, 0.68]) {
          normG.poly(transformPoly(cx, cy, ang, 1, 1, [-len, 0, 0, -w, len, 0, 0, w])).fill({ color: 0x0d0d10, alpha: fade });
          addG.poly(transformPoly(cx, cy, ang, 1, 1, [-len * 0.92, 0, 0, -w * 0.68, len * 0.92, 0, 0, w * 0.68])).fill({ color: 0x9b4dff, alpha: fade });
          addG.poly(transformPoly(cx, cy, ang, 1, 1, [-len * 0.82, 0, 0, -w * 0.3, len * 0.82, 0, 0, w * 0.3])).fill({ color: 0xffd000, alpha: fade });
        }
        drawLightningPoly(addG, cx - 78, cy - 52, cx + 78, cy + 52, '#B57BFF', '#FFD000', 5, 10, fade);
        drawLightningPoly(addG, cx - 78, cy + 52, cx + 78, cy - 52, '#E60023', '#FFFFFF', 5, 10, fade);
      }
    }
  }

  _updateAmbientParticles(vfx) {
    const src = vfx?.ambientPetals ?? [];
    const pool = this.ambientPool;
    const len = Math.min(src.length, pool.length);
    for (let i = 0; i < len; i++) {
      const pt = src[i];
      const p = pool[i];
      const fade = Math.min(1, pt.age * 1.4) * (pt.age > pt.life - 1 ? Math.max(0, pt.life - pt.age) : 1);
      p.texture = pt.shape === 'dot' ? this.particleTex.dot : this.particleTex.petal;
      p.x = pt.x;
      p.y = pt.y;
      p.rotation = pt.rot || 0;
      const sc = pt.shape === 'dot' ? (pt.size * 0.55) / 14 : pt.size / 12;
      p.scaleX = sc;
      p.scaleY = pt.shape === 'dot' ? sc : sc * 0.85;
      p.tint = parseColor(pt.color || '#F6B8C4').hex;
      p.alpha = Math.max(0, fade * 0.84);
    }
    for (let i = len; i < pool.length; i++) {
      const p = pool[i];
      if (p.alpha !== 0) {
        p.alpha = 0;
        p.scaleX = 0;
        p.scaleY = 0;
        p.x = -9999;
        p.y = -9999;
      }
    }
  }

  _updateCombatParticles(vfx) {
    const src = vfx?.particles ?? [];
    const nPool = this.particlesNormalPool;
    const aPool = this.particlesAddPool;
    let ni = 0;
    let ai = 0;

    for (let i = 0; i < src.length; i++) {
      const pt = src[i];
      const isAdd = Boolean(pt.additive);
      const p = isAdd ? (ai < aPool.length ? aPool[ai++] : null) : (ni < nPool.length ? nPool[ni++] : null);
      if (!p) continue;

      const alpha = Math.max(0, 1 - pt.age / pt.life);
      p.x = pt.x;
      p.y = pt.y;
      p.tint = parseColor(pt.color || '#FFD000').hex;

      if (pt.kind === 'spark') {
        const spd = Math.hypot(pt.vx, pt.vy);
        const len = Math.max(8, Math.min(34, spd * 0.088));
        p.texture = this.particleTex.spark;
        p.rotation = Math.atan2(pt.vy, pt.vx);
        p.scaleX = len / 28;
        p.scaleY = Math.max(0.18, pt.size / 14);
        p.alpha = alpha;
      } else if (pt.kind === 'shard') {
        p.texture = this.particleTex.shard;
        p.rotation = pt.rot || 0;
        const sc = Math.max(0.2, pt.size / 10);
        p.scaleX = sc;
        p.scaleY = sc;
        p.alpha = alpha;
      } else if (pt.kind === 'petal') {
        p.texture = this.particleTex.petal;
        p.rotation = pt.rot || 0;
        const sc = Math.max(0.2, pt.size / 12);
        p.scaleX = sc;
        p.scaleY = sc * 0.85;
        p.alpha = alpha;
      } else {
        p.texture = this.particleTex.dot;
        p.rotation = 0;
        const sc = Math.max(0.16, (pt.size * 0.5) / 10);
        p.scaleX = sc;
        p.scaleY = sc;
        p.alpha = pt.size >= 7 ? alpha * 0.34 : alpha;
      }
    }

    for (let i = ni; i < nPool.length; i++) {
      const p = nPool[i];
      if (p.alpha !== 0) {
        p.alpha = 0;
        p.scaleX = 0;
        p.scaleY = 0;
        p.x = -9999;
        p.y = -9999;
      }
    }
    for (let i = ai; i < aPool.length; i++) {
      const p = aPool[i];
      if (p.alpha !== 0) {
        p.alpha = 0;
        p.scaleX = 0;
        p.scaleY = 0;
        p.x = -9999;
        p.y = -9999;
      }
    }
  }

  _updateOverlayEffects(cw, ch, time, isFever, vfx) {
    const g = this.overlayEffectsGraphics;
    g.clear();

    if (isFever) {
      const pulse = 0.58 + 0.35 * Math.sin(time * 12);
      g.rect(0, 0, cw, ch).stroke({ color: 0xe60023, width: 12, alpha: pulse });
      g.rect(2, 2, cw - 4, ch - 4).stroke({ color: 0xffd000, width: 3.5, alpha: pulse });
    }

    if (vfx?.impactFrames?.length) {
      const outerR = Math.hypot(cw, ch);
      for (const f of vfx.impactFrames) {
        const p = f.age / f.life;
        const alpha = (1 - p) * (f.isHeavy ? 0.34 : 0.22);
        const wedges = f.isHeavy ? 14 : 10;
        const innerR = f.isHeavy ? 72 : 96;
        for (let i = 0; i < wedges; i++) {
          const a = f.rot + (Math.PI * 2 * i) / wedges;
          const spread = i % 3 === 0 ? 0.085 : 0.045;
          g.poly([
            f.x + Math.cos(a) * innerR, f.y + Math.sin(a) * innerR,
            f.x + Math.cos(a - spread) * outerR, f.y + Math.sin(a - spread) * outerR,
            f.x + Math.cos(a + spread) * outerR, f.y + Math.sin(a + spread) * outerR,
          ]).fill({ color: i % 2 === 0 ? 0x0d0d10 : 0xe60023, alpha });
        }
      }
    }

    if (vfx && vfx.critFlashTime > 0) {
      const p = vfx.critFlashTime / vfx.critFlashDuration;
      g.rect(0, 0, cw, ch).stroke({ color: 0xe60023, width: 18, alpha: p * 0.65 });
      g.rect(2, 2, cw - 4, ch - 4).stroke({ color: 0xffd000, width: 4, alpha: p * 0.65 });
    }
  }

  _updateDamageTexts(cw, ch, vfx) {
    const list = vfx?.damageTexts ?? [];
    for (let i = 0; i < this.textSlots.length; i++) {
      const slot = this.textSlots[i];
      const t = list[i];
      if (!t) {
        if (slot.container.visible) slot.container.visible = false;
        continue;
      }
      if (slot.lastId !== t.id) {
        slot.lastId = t.id;
        const baseSize = (t.isCrit ? 26 : 17) * (t.sizeMult ?? 1);
        const fillCol = t.color || (t.isCrit ? '#FFD000' : (t.isFever ? '#FFD000' : '#FFFFFF'));
        slot.mainText.text = t.text;
        slot.mainText.style.fontSize = Math.round(baseSize);
        slot.mainText.style.fill = fillCol;
        slot.mainText.style.stroke = { color: '#0D0D10', width: t.isCrit ? 5.2 : 3.8, join: 'round' };

        if (t.isCrit) {
          slot.shadowText.visible = true;
          slot.shadowText.text = t.text;
          slot.shadowText.style.fontSize = Math.round(baseSize);
        } else {
          slot.shadowText.visible = false;
        }

        if (t.tag) {
          slot.tagText.visible = true;
          slot.tagText.text = t.tag;
          slot.tagText.style.fill = t.color ? '#FFFFFF' : '#E60023';
          slot.tagText.position.set(0, -baseSize * 0.78);
        } else {
          slot.tagText.visible = false;
        }
      }

      const p = t.age / t.life;
      const easeOut = 1 - Math.pow(1 - p, 2);
      const x = t.nx * cw + t.driftX * easeOut;
      const y = t.ny * ch - easeOut * (t.isCrit ? 58 : 38);
      const alpha = p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 1;
      const popScale = p < 0.14 ? 0.7 + (p / 0.14) * (t.isCrit ? 0.56 : 0.34) : (t.isCrit ? 1.04 : 1.0);

      slot.container.visible = true;
      slot.container.position.set(x, y);
      slot.container.scale.set(popScale);
      slot.container.alpha = alpha;
    }
  }

  _updateBanner(cw, ch, vfx) {
    const b = vfx?.activeBanner;
    const bn = this.banner;
    if (!b) {
      bn.container.visible = false;
      return;
    }
    if (bn.lastId !== b.id) {
      bn.lastId = b.id;
      const style = BANNER_TONES[b.tone] ?? BANNER_TONES.gold;
      const estLen = Math.max(b.title.length * 14, b.subtitle ? b.subtitle.length * 10 : 0);
      const boxW = Math.min(cw - 28, Math.max(176, estLen + 36));
      const boxH = b.subtitle ? 38 : 28;
      bn.bg.clear();
      bn.bg.rect(-boxW * 0.5 + 4, -boxH * 0.5 + 4, boxW, boxH).fill(parseColor(style.shadow).hex);
      bn.bg.rect(-boxW * 0.5, -boxH * 0.5, boxW, boxH)
        .fill(parseColor(style.bg).hex)
        .stroke({ color: parseColor(style.border).hex, width: 2.4 });
      bn.titleText.text = b.title;
      bn.titleText.style.fill = style.title;
      bn.titleText.position.set(0, b.subtitle ? -6 : 0);
      if (b.subtitle) {
        bn.subText.visible = true;
        bn.subText.text = b.subtitle;
        bn.subText.style.fill = style.sub;
        bn.subText.position.set(0, 10);
      } else {
        bn.subText.visible = false;
      }
    }

    const p = Math.min(1, b.age / Math.max(0.01, b.life));
    const inA = p < 0.14 ? p / 0.14 : 1;
    const outA = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
    bn.container.visible = true;
    bn.container.position.set(cw * 0.5, Math.max(54, ch * 0.19) - p * 10);
    bn.container.alpha = inA * outA;
  }

  destroy() {
    this.ready = false;
    try {
      this.enemyEffectFilter?.destroy?.();
      for (const f of this.escortFilters) f?.destroy?.();
      this.slashGlowFilter?.destroy?.();
      this.hitDistortionFilter?.destroy?.();
      for (const g of this.deathGhosts) g.filter?.destroy?.();
      if (this.silFilters) {
        Object.values(this.silFilters).forEach((f) => f?.destroy?.());
      }
      this.particleSource?.destroy?.();
      this.glowSource?.destroy?.();
      for (const src of this.atlasSources) src?.destroy?.();
      this.renderer?.destroy?.({ releaseGlobalResources: false });
    } catch (err) {
      console.warn('PixiBattleBackend destroy warning:', err);
    }
    this.renderer = null;
  }
}
