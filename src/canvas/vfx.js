import { BigNumber } from '../core/bigNumber.js';
import { getBattleSprite } from './spriteFactory.js';

/**
 * 东方水墨浮世绘打击感特效池（点杀泰坦 2 级震撼版，DPR CSS 坐标）
 * - 8 角漫画星芒爆点（Starburst）与扩张水墨冲击波环（Shockwave）
 * - 书法毛笔锥形弧光斩击波 + ink_splash.png 飞溅贴花
 * - 暴击全屏边缘赤金闪光 + 6px 重震屏
 * - 巨神活态元素特效：雷戟电弧（drawLightningArc）与焚天余烬/魔烟（emitBossEmbers）
 * - 分级伤害飘字与 5–8 枚弹跳贝塞尔磁吸金币
 */
export class VFXManager {
  constructor() {
    this.slashes = [];
    this.starbursts = [];
    this.shockwaves = [];
    this.inkStamps = [];
    this.particles = [];
    this.damageTexts = [];
    this.coins = [];
    this.overlaySparkles = [];
    this.ambientPetals = [];
    this.activeBanner = null;
    this.bannerQueue = [];
    this.heavenlySwords = [];
    this.warCryWaves = [];
    this.beams = [];
    this.companionBolts = [];
    this.heroSkills = [];
    this.impactFrames = [];

    this.shakeMag = 0;
    this.shakeTime = 0;
    this.shakeDuration = 0.18;
    this.shakeX = 0;
    this.shakeY = 0;

    this.critFlashTime = 0;
    this.critFlashDuration = 0.12;

    this.feverSparkAcc = 0;
    this.petalAcc = 0;

    this._nextTextId = 1;
    this._nextBannerId = 1;
    this.hitDistortion = {
      active: false,
      x: 0,
      y: 0,
      age: 0,
      life: 0.24,
      strength: 0,
      chroma: 0,
    };
  }

  triggerHitDistortion(cssX, cssY, strength = 6, chroma = 2.5, life = 0.24) {
    const hd = this.hitDistortion;
    const keepCurrent = hd.active && hd.strength * (1 - hd.age / hd.life) > strength * 1.15;
    if (keepCurrent) {
      hd.chroma = Math.max(hd.chroma, chroma);
      return;
    }
    hd.active = true;
    hd.x = cssX;
    hd.y = cssY;
    hd.age = 0;
    hd.life = Math.max(0.08, life);
    hd.strength = strength;
    hd.chroma = chroma;
  }

  get eventBanners() {
    return this.activeBanner ? [this.activeBanner] : [];
  }

  clearBossBanners() {
    const isBossBanner = (b) => b && (b.title?.includes('头目') || b.title?.includes('巨神'));
    this.bannerQueue = this.bannerQueue.filter((b) => !isBossBanner(b));
    if (isBossBanner(this.activeBanner)) {
      this.activeBanner = this.bannerQueue.shift() ?? null;
    }
  }

  spawnEventBanner(title, subtitle = '', tone = 'gold', life = 1.65) {
    const lastQueued = this.bannerQueue.length > 0 ? this.bannerQueue[this.bannerQueue.length - 1] : null;
    if (
      (this.activeBanner && this.activeBanner.title === title && this.activeBanner.subtitle === subtitle) ||
      (lastQueued && lastQueued.title === title && lastQueued.subtitle === subtitle)
    ) {
      return;
    }
    this.bannerQueue.push({
      id: this._nextBannerId++,
      title,
      subtitle,
      tone,
      age: 0,
      life,
    });
    if (this.bannerQueue.length > 5) {
      this.bannerQueue.shift();
    }
    if (!this.activeBanner) {
      this.activeBanner = this.bannerQueue.shift() ?? null;
    }
  }

  spawnImpactFrame(cssX, cssY, isHeavy = false) {
    if (this.impactFrames.length >= 2) {
      this.impactFrames.shift();
    }
    this.impactFrames.push({
      x: cssX,
      y: cssY,
      isHeavy,
      rot: Math.random() * Math.PI,
      age: 0,
      life: isHeavy ? 0.068 : 0.050,
    });
  }

  spawnSlash(cssX, cssY, isCrit = false, isFever = false, dir = 1, style = 'normal', strikeInfo = null) {
    const pattern = strikeInfo?.pattern ?? (style === 'heavenly' ? 'heavenly' : (style === 'shadow' ? 'shadow' : 'normal'));
    const ox = strikeInfo?.originX ?? (cssX - dir * 28);
    const oy = strikeInfo?.originY ?? (cssY + 72);

    const pushArc = (opts) => {
      this.slashes.push({
        kind: 'arc',
        x: opts.x,
        y: opts.y,
        tilt: opts.tilt,
        foreshorten: opts.foreshorten ?? 0.50,
        radius: opts.radius,
        startA: opts.startA,
        sweep: opts.sweep,
        thickness: opts.thickness,
        dir: opts.dir,
        isCrit,
        isFever,
        style: opts.style ?? style,
        pattern: opts.pattern ?? pattern,
        delay: opts.delay ?? 0,
        age: 0,
        life: opts.life,
      });
    };

    if (pattern === 'pierce_thrust') {
      const dx = cssX - ox;
      const dy = cssY - oy;
      const ang = Math.atan2(dy, dx);
      this.slashes.push({
        kind: 'thrust',
        x: ox,
        y: oy,
        tx: cssX + Math.cos(ang) * 48,
        ty: cssY + Math.sin(ang) * 48,
        angle: ang,
        length: Math.max(142, Math.min(205, Math.hypot(dx, dy) + 64)),
        width: isCrit ? 34 : 26,
        dir,
        isCrit,
        isFever,
        style,
        pattern,
        delay: 0,
        age: 0,
        life: isCrit ? 0.28 : 0.22,
      });
    } else if (pattern === 'cross_x') {
      // 终结双段十字斩 + 耀眼交叉闪刃
      pushArc({
        x: cssX - 8,
        y: cssY - 2,
        tilt: -0.66,
        foreshorten: 0.44,
        radius: isCrit ? 96 : 82,
        startA: -Math.PI * 0.62,
        sweep: Math.PI * 1.24,
        thickness: isCrit ? 22 : 18,
        dir: 1,
        life: 0.30,
      });
      pushArc({
        x: cssX + 8,
        y: cssY + 4,
        tilt: 0.66,
        foreshorten: 0.44,
        radius: isCrit ? 98 : 84,
        startA: -Math.PI * 0.58,
        sweep: Math.PI * 1.22,
        thickness: isCrit ? 24 : 19,
        dir: -1,
        delay: 0.045,
        life: 0.32,
        style: isCrit ? 'deadly' : style,
      });
      this.spawnStarburst(cssX, cssY, true, true);
    } else if (pattern === 'cleave_down') {
      pushArc({
        x: cssX + (Math.random() * 12 - 6),
        y: cssY + 4,
        tilt: 0.72,
        foreshorten: 0.46,
        radius: isCrit ? 90 : 72,
        startA: -Math.PI * 0.88,
        sweep: Math.PI * 1.22,
        thickness: isCrit ? 22 : 16,
        dir: 1,
        life: isCrit ? 0.28 : 0.23,
      });
    } else if (pattern === 'uppercut_up') {
      pushArc({
        x: cssX + (Math.random() * 12 - 6),
        y: cssY + 2,
        tilt: -0.68,
        foreshorten: 0.45,
        radius: isCrit ? 92 : 74,
        startA: Math.PI * 0.22,
        sweep: Math.PI * 1.20,
        thickness: isCrit ? 22 : 16,
        dir: -1,
        life: isCrit ? 0.28 : 0.23,
      });
    } else if (pattern === 'aerial_ring') {
      pushArc({
        x: cssX,
        y: cssY,
        tilt: dir > 0 ? 0.24 : -0.24,
        foreshorten: 0.42,
        radius: isCrit ? 102 : 86,
        startA: -Math.PI * 0.85,
        sweep: Math.PI * 1.65,
        thickness: isCrit ? 21 : 16,
        dir,
        life: 0.30,
      });
      pushArc({
        x: cssX,
        y: cssY - 4,
        tilt: dir > 0 ? -0.35 : 0.35,
        foreshorten: 0.52,
        radius: isCrit ? 82 : 68,
        startA: -Math.PI * 0.65,
        sweep: Math.PI * 1.28,
        thickness: isCrit ? 14 : 11,
        dir: -dir,
        delay: 0.03,
        life: 0.24,
      });
    } else if (pattern === 'shadow') {
      pushArc({
        x: cssX + (Math.random() * 20 - 10),
        y: cssY + (Math.random() * 18 - 9),
        tilt: (Math.random() * 1.8 - 0.9),
        foreshorten: 0.48,
        radius: 64 + Math.random() * 18,
        startA: -Math.PI * 0.62,
        sweep: Math.PI * 1.18,
        thickness: 14,
        dir,
        style: 'shadow',
        life: 0.20,
      });
    } else if (pattern === 'heavenly') {
      pushArc({
        x: cssX,
        y: cssY + 8,
        tilt: 0.05,
        foreshorten: 0.38,
        radius: 112,
        startA: -Math.PI * 0.85,
        sweep: Math.PI * 1.7,
        thickness: 26,
        dir: 1,
        style: 'heavenly',
        life: 0.34,
      });
    } else {
      pushArc({
        x: cssX + (Math.random() * 14 - 7),
        y: cssY + (Math.random() * 12 - 6),
        tilt: (dir > 0 ? -0.45 : 0.45) + (Math.random() * 0.4 - 0.2),
        foreshorten: 0.50,
        radius: isCrit ? 86 : 68,
        startA: -Math.PI * 0.64,
        sweep: Math.PI * 1.22,
        thickness: isCrit ? 20 : 14,
        dir,
        life: isCrit ? 0.26 : 0.21,
      });
    }

    if (style === 'fire') {
      for (let i = 0; i < 6; i++) {
        this.emitBossEmbers(cssX + (Math.random() * 44 - 22), cssY + (Math.random() * 34 - 17), i % 2 === 0 ? '#FFD000' : '#FF3D00', 1, false);
      }
    }
  }

  spawnStarburst(cssX, cssY, isCrit = false, isFever = false) {
    this.starbursts.push({
      x: cssX,
      y: cssY,
      primaryLen: isCrit ? 114 : (isFever ? 84 : 66),
      primaryW: isCrit ? 10 : 6.5,
      secondaryLen: isCrit ? 62 : 38,
      rot: (Math.random() * 0.6 - 0.3) - 0.28,
      isCrit,
      isFever,
      age: 0,
      life: isCrit ? 0.19 : 0.13,
    });
  }

  spawnShockwave(cssX, cssY, isCrit = false, isKill = false) {
    this.shockwaves.push({
      x: cssX,
      y: cssY,
      startR: isKill ? 26 : 16,
      endR: isKill ? 175 : (isCrit ? 118 : 74),
      lineW: isKill ? 9 : (isCrit ? 5.5 : 3.5),
      color: isKill ? '#FFD000' : (isCrit ? '#E60023' : '#00E5FF'),
      tilt: (Math.random() * 0.28 - 0.14),
      foreshorten: isKill ? 0.42 : 0.48,
      rot: Math.random() * Math.PI * 2,
      age: 0,
      life: isKill ? 0.42 : (isCrit ? 0.28 : 0.20),
    });
    if (isCrit || isKill) {
      this.triggerHitDistortion(cssX, cssY, isKill ? 10 : 6.5, isKill ? 3.8 : 2.2, isKill ? 0.30 : 0.22);
    }
  }

  triggerCritFlash() {
    this.critFlashTime = this.critFlashDuration;
  }

  spawnInkStamp(cssX, cssY, isCrit = false, dir = 1) {
    const spikeCount = isCrit ? 7 : 5;
    const baseAngle = dir > 0 ? -0.42 : Math.PI + 0.42;
    const spikes = [];
    for (let i = 0; i < spikeCount; i++) {
      const spread = (i / Math.max(1, spikeCount - 1) - 0.5) * 2.1 + (Math.random() * 0.28 - 0.14);
      spikes.push({
        angle: baseAngle + spread,
        len: (isCrit ? 38 : 26) + Math.random() * (isCrit ? 38 : 22),
        w: (isCrit ? 7.5 : 5.5) + Math.random() * 4,
        color: i % 3 === 0 ? '#E60023' : (i % 3 === 1 ? '#0D0D10' : '#FFD000'),
      });
    }
    const drops = [];
    const dropCount = isCrit ? 9 : 5;
    for (let i = 0; i < dropCount; i++) {
      const a = baseAngle + (Math.random() * 2.8 - 1.4);
      const dist = 20 + Math.random() * (isCrit ? 52 : 34);
      drops.push({
        x: Math.cos(a) * dist,
        y: Math.sin(a) * dist * 0.72,
        rx: 3 + Math.random() * 5,
        ry: 1.5 + Math.random() * 2.2,
        a,
        color: i % 2 === 0 ? '#0D0D10' : '#E60023',
      });
    }
    this.inkStamps.push({
      x: cssX,
      y: cssY,
      spikes,
      drops,
      age: 0,
      life: isCrit ? 0.30 : 0.22,
    });
  }

  spawnHitParticles(cssX, cssY, isCrit = false, isFever = false, pattern = 'normal') {
    if (this.particles.length > 560) return;
    const count = isCrit ? 30 : 15;
    const biasAngle = pattern === 'uppercut_up' ? -0.9 : (pattern === 'cleave_down' ? 0.7 : 0);
    for (let i = 0; i < count; i++) {
      const a = pattern === 'pierce_thrust'
        ? (Math.random() * 0.9 - 0.45)
        : (Math.random() * Math.PI * 2 + biasAngle * 0.15);
      const spd = (isCrit ? 190 : 125) + Math.random() * (isCrit ? 260 : 165);
      const roll = Math.random();
      let kind = 'spark';
      let color = '#FFD000';
      let size = 3 + Math.random() * 3;
      let additive = false;
      if (roll < 0.56) {
        kind = 'spark';
        color = isFever || isCrit ? (Math.random() < 0.55 ? '#FFFFFF' : '#FFD000') : (Math.random() < 0.5 ? '#FFD000' : '#E60023');
        size = 2.4 + Math.random() * 2.4;
        additive = true;
      } else if (roll < 0.80) {
        kind = 'shard';
        color = Math.random() < 0.5 ? '#0D0D10' : '#E60023';
        size = 4.2 + Math.random() * 4.2;
      } else {
        kind = 'petal';
        color = Math.random() < 0.5 ? '#FFD000' : '#F6B8C4';
        size = 4.5 + Math.random() * 2.5;
      }
      this.particles.push({
        kind,
        additive,
        x: cssX + (Math.random() * 16 - 8),
        y: cssY + (Math.random() * 16 - 8),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (kind === 'spark' ? 20 : 50),
        gravity: kind === 'petal' ? 95 : (kind === 'spark' ? 140 : 310),
        size,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 12,
        color,
        age: 0,
        life: kind === 'spark' ? (0.18 + Math.random() * 0.16) : (0.28 + Math.random() * 0.24),
      });
    }
  }

  emitBossEmbers(x, y, color = '#FF9F2E', count = 1, isSmoke = false) {
    if (this.particles.length > 600) return;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: 'dot',
        additive: !isSmoke,
        x: x + (Math.random() * 16 - 8),
        y: y + (Math.random() * 10 - 5),
        vx: (Math.random() * 28 - 14),
        vy: isSmoke ? (-20 - Math.random() * 24) : (-42 - Math.random() * 48),
        gravity: isSmoke ? -18 : -40,
        size: isSmoke ? (7 + Math.random() * 6) : (2.5 + Math.random() * 2.5),
        rot: 0,
        vRot: 0,
        color,
        age: 0,
        life: isSmoke ? (0.65 + Math.random() * 0.45) : (0.35 + Math.random() * 0.35),
      });
    }
  }

  drawLightningArc(ctx, x0, y0, x1, y1, color = '#FFD000', glowColor = '#FFFFFF', segments = 6, jitter = 11) {
    const pts = [[x0, y0]];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const offset = (Math.random() * 2 - 1) * jitter;
      pts.push([x0 + dx * t + nx * offset, y0 + dy * t + ny * offset]);
    }
    pts.push([x1, y1]);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = color;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();

    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.restore();
  }

  spawnDeathBurst(cssX, cssY) {
    this.spawnInkStamp(cssX, cssY + 12, true, 1);
    this.spawnInkStamp(cssX, cssY + 6, true, -1);
    this.spawnShockwave(cssX, cssY, true, true);
    this.spawnStarburst(cssX, cssY, true, true);
    this.spawnImpactFrame(cssX, cssY, true);
    this.triggerHitDistortion(cssX, cssY, 11, 4.2, 0.32);
    for (let i = 0; i < 52; i++) {
      if (this.particles.length >= 600) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 140 + Math.random() * 290;
      const colors = ['#0D0D10', '#E60023', '#FFD000', '#FFFFFF', '#9B4DFF'];
      this.particles.push({
        kind: i % 3 === 0 ? 'shard' : (i % 3 === 1 ? 'spark' : 'petal'),
        additive: i % 3 === 1,
        x: cssX + (Math.random() * 54 - 27),
        y: cssY + (Math.random() * 44 - 22),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 95,
        gravity: i % 3 === 1 ? 180 : 340,
        size: 3.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        color: colors[i % colors.length],
        age: 0,
        life: 0.36 + Math.random() * 0.32,
      });
    }
    this.triggerShake(6.5);
    this.triggerCritFlash();
  }

  spawnHeavenlySword(cssX, cssY) {
    this.heavenlySwords.push({
      x: cssX,
      targetY: cssY,
      age: 0,
      life: 0.56,
      impacted: false,
    });
    this.spawnShockwave(cssX, cssY + 16, true, true);
    this.spawnInkStamp(cssX, cssY + 12, true, 1);
    this.spawnImpactFrame(cssX, cssY, true);
    this.triggerHitDistortion(cssX, cssY, 12, 4.5, 0.34);
    this.triggerShake(8);
    this.triggerCritFlash();
  }

  spawnWarCryWave(cssW, cssH) {
    for (let i = 0; i < 3; i++) {
      this.warCryWaves.push({
        x: cssW * 0.5,
        y: cssH * 0.34,
        startR: 18 + i * 16,
        endR: Math.max(cssW, cssH) * 0.65,
        delay: i * 0.1,
        age: 0,
        life: 0.65,
      });
    }
    this.triggerShake(3.5);
  }

  spawnDeadlyBurst(cssX, cssY) {
    this.spawnStarburst(cssX, cssY, true, true);
    this.spawnStarburst(cssX + (Math.random() * 14 - 7), cssY + (Math.random() * 12 - 6), true, false);
    this.spawnInkStamp(cssX, cssY + 8, true, 1);
    this.spawnImpactFrame(cssX, cssY, true);
    this.triggerHitDistortion(cssX, cssY, 9, 4.0, 0.26);
    for (let i = 0; i < 24; i++) {
      if (this.particles.length >= 600) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 190 + Math.random() * 230;
      this.particles.push({
        kind: i % 2 === 0 ? 'spark' : 'shard',
        additive: i % 2 === 0,
        x: cssX,
        y: cssY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        gravity: 200,
        size: 3.2 + Math.random() * 3.8,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        color: i % 3 === 0 ? '#FFD000' : (i % 3 === 1 ? '#FFFFFF' : '#E60023'),
        age: 0,
        life: 0.28 + Math.random() * 0.22,
      });
    }
  }

  spawnSpiritFlameBeam(fromX, fromY, toX, toY) {
    this.beams.push({
      x0: fromX,
      y0: fromY,
      x1: toX,
      y1: toY,
      age: 0,
      life: 0.34,
      color: '#00E5FF',
      core: '#FFFFFF',
      width: 14,
    });
    this.spawnShockwave(toX, toY, true, false);
    for (let i = 0; i < 16; i++) {
      this.emitBossEmbers(toX + (Math.random() * 36 - 18), toY + (Math.random() * 28 - 14), i % 2 === 0 ? '#00E5FF' : '#FFFFFF', 1, false);
    }
    this.triggerShake(4.5);
  }

  spawnShieldBreak(cssX, cssY) {
    this.spawnShockwave(cssX, cssY, true, true);
    this.spawnStarburst(cssX, cssY, true, true);
    this.triggerHitDistortion(cssX, cssY, 9, 3.5, 0.28);
    for (let i = 0; i < 24; i++) {
      if (this.particles.length >= 600) break;
      const a = (Math.PI * 2 * i) / 24 + (Math.random() * 0.25 - 0.125);
      const spd = 155 + Math.random() * 210;
      this.particles.push({
        kind: 'shard',
        additive: i % 3 !== 2,
        x: cssX + Math.cos(a) * 34,
        y: cssY + Math.sin(a) * 28,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 60,
        gravity: 280,
        size: 6 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 16,
        color: i % 3 === 0 ? '#00E5FF' : (i % 3 === 1 ? '#FFFFFF' : '#FFD000'),
        age: 0,
        life: 0.38 + Math.random() * 0.22,
      });
    }
    this.triggerShake(4.5);
  }

  spawnEscortBurst(cssX, cssY, color = '#E60023') {
    this.spawnShockwave(cssX, cssY, true, false);
    this.spawnInkStamp(cssX, cssY, false, cssX > 195 ? 1 : -1);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 110 + Math.random() * 190;
      this.particles.push({
        kind: i % 2 === 0 ? 'spark' : 'shard',
        x: cssX + (Math.random() * 16 - 8),
        y: cssY + (Math.random() * 14 - 7),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 55,
        gravity: 260,
        size: 3.4 + Math.random() * 3.4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        color: i % 3 === 0 ? color : (i % 3 === 1 ? '#FFD000' : '#FFFFFF'),
        age: 0,
        life: 0.28 + Math.random() * 0.2,
      });
    }
  }

  spawnCompanionBolt(fromX, fromY, toX, toY, role = 'melee', heroId = 0) {
    if (this.companionBolts.length >= 20) return;
    const tx = toX + (Math.random() * 44 - 22);
    const ty = toY + (Math.random() * 36 - 18);
    const side = fromX < toX ? -1 : 1;
    const arcLift = heroId === 7 ? 38 : (heroId === 2 || heroId === 9 ? 54 : 28);
    const ctrlX = (fromX + tx) * 0.5 + side * (22 + Math.random() * 22);
    const ctrlY = Math.min(fromY, ty) - arcLift;

    const kindMap = {
      2: 'talisman',
      4: 'kunai',
      5: 'fireball',
      7: 'cannon',
      8: 'ice_wave',
      9: 'yinyang',
      10: 'royal_wave',
    };
    const kind = kindMap[heroId] ?? (role === 'magic' ? 'fireball' : (role === 'ranged' ? 'talisman' : 'blade_wave'));

    this.companionBolts.push({
      x0: fromX,
      y0: fromY,
      cx: ctrlX,
      cy: ctrlY,
      x1: tx,
      y1: ty,
      heroId,
      role,
      kind,
      side,
      age: 0,
      life: kind === 'cannon' ? 0.24 : 0.20,
      bursted: false,
    });
  }

  spawnHeroSignatureSkill(hero, fromX, fromY, toX, toY) {
    const sk = hero?.skill;
    if (!sk) return;
    if (this.heroSkills.length >= 10) {
      this.heroSkills.shift();
    }
    const lifeMap = {
      iaido_triple: 0.56,
      ofuda_seal: 0.64,
      buddha_palm: 0.60,
      shuriken_storm: 0.58,
      meteor_flame: 0.66,
      earth_cleave: 0.58,
      mortar_barrage: 0.66,
      frost_domain: 0.62,
      taiji_array: 0.68,
      asura_rift: 0.66,
    };
    const kind = sk.vfxKind ?? 'iaido_triple';
    this.heroSkills.push({
      kind,
      x0: fromX,
      y0: fromY,
      x: toX,
      y: toY,
      color: sk.color ?? '#FFD000',
      heroId: hero.id ?? 0,
      age: 0,
      life: lifeMap[kind] ?? 0.60,
    });

    // 配套轻冲击反馈（让每个伙伴绝技都清晰抢眼）
    this.spawnShockwave(toX, toY, true, false);
    this.spawnStarburst(toX, toY, kind === 'asura_rift' || kind === 'meteor_flame', true);
    this.triggerHitDistortion(toX, toY, 5.5, 2.0, 0.22);
    for (let i = 0; i < 6; i++) {
      this.emitBossEmbers(toX + (Math.random() * 52 - 26), toY + (Math.random() * 38 - 19), sk.color ?? '#FFD000', 1, false);
    }
    this.triggerShake(kind === 'asura_rift' || kind === 'meteor_flame' ? 5.2 : 3.2);
  }

  triggerShake(amplitudePx = 4) {
    this.shakeMag = Math.max(this.shakeMag, amplitudePx);
    this.shakeTime = this.shakeDuration;
  }

  getShakeOffset() {
    return { x: this.shakeX, y: this.shakeY };
  }

  spawnDamageText(normX, normY, text, isCrit = false, isFever = false, opts = null) {
    if (this.damageTexts.length >= 26) {
      this.damageTexts.shift();
    }
    const jitterX = (Math.random() * 0.14 - 0.07);
    const jitterY = (Math.random() * 0.06 - 0.03);
    this.damageTexts.push({
      id: this._nextTextId++,
      nx: Math.max(0.14, Math.min(0.86, normX + jitterX)),
      ny: Math.max(0.12, Math.min(0.7, normY + jitterY)),
      text,
      isCrit,
      isFever,
      color: opts?.color ?? null,
      tag: opts?.tag ?? (isCrit ? '暴击!' : null),
      sizeMult: opts?.sizeMult ?? 1,
      driftX: (Math.random() * 26 - 13),
      age: 0,
      life: isCrit || opts?.tag ? 0.8 : 0.62,
    });
  }

  spawnCoinFountain(originX, originY, groundY, targetX, targetY, totalGoldBN, onCoinArrive) {
    const count = 5 + Math.floor(Math.random() * 4);
    const total = BigNumber.from(totalGoldBN);
    const chunks = [];

    if (total.lte(1000)) {
      const intTotal = Math.max(0, Math.round(total.toNumber()));
      const base = Math.floor(intTotal / count);
      const rem = intTotal - base * count;
      for (let i = 0; i < count; i++) {
        chunks.push(BigNumber.from(base + (i < rem ? 1 : 0)));
      }
    } else {
      const base = total.div(count).floor();
      let assigned = BigNumber.ZERO;
      for (let i = 0; i < count; i++) {
        if (i === count - 1) {
          const rest = total.sub(assigned);
          chunks.push(rest.isNegative() ? BigNumber.ZERO : rest);
        } else {
          chunks.push(base);
          assigned = assigned.add(base);
        }
      }
    }

    const MAX_ACTIVE_COINS = 32;
    if (this.coins.length >= MAX_ACTIVE_COINS) {
      if (typeof onCoinArrive === 'function') onCoinArrive(total);
      return;
    }
    const allowedCount = Math.min(count, MAX_ACTIVE_COINS - this.coins.length);
    for (let i = 0; i < count; i++) {
      if (i >= allowedCount) {
        if (typeof onCoinArrive === 'function') onCoinArrive(chunks[i]);
        continue;
      }
      const spread = (i / Math.max(1, count - 1) - 0.5) * 165 + (Math.random() * 34 - 17);
      this.coins.push({
        phase: 'bounce',
        x: originX + (Math.random() * 18 - 9),
        y: originY + (Math.random() * 14 - 7),
        vx: spread,
        vy: -(125 + Math.random() * 95),
        groundY: groundY + (Math.random() * 12 - 6),
        bounced: false,
        settleTime: 0,
        startX: 0,
        startY: 0,
        ctrlX: 0,
        ctrlY: 0,
        targetX,
        targetY,
        flyTime: 0,
        flyDuration: 0.4 + Math.random() * 0.16,
        goldChunk: chunks[i],
        onCoinArrive,
        spin: Math.random() * Math.PI * 2,
      });
    }
  }

  emitAmbientPetals(cssW, cssH, dt, themeIndex = 1) {
    this.petalAcc += dt;
    const rate = themeIndex === 4 || themeIndex === 3 ? 0.28 : 0.56;
    const maxCount = themeIndex === 4 ? 28 : 20;
    if (this.petalAcc < rate || this.ambientPetals.length >= maxCount) return;
    this.petalAcc = 0;

    if (themeIndex === 3) {
      // 赤焰魔山：上飘火星余烬
      this.ambientPetals.push({
        x: cssW * (0.08 + Math.random() * 0.84),
        y: cssH * (0.65 + Math.random() * 0.3),
        vx: Math.random() * 22 - 11,
        vy: -26 - Math.random() * 26,
        rot: 0,
        vRot: 0,
        size: 2.8 + Math.random() * 2.2,
        sway: Math.random() * Math.PI * 2,
        color: Math.random() < 0.5 ? '#FFE478' : '#FF6B2B',
        shape: 'dot',
        age: 0,
        life: 3.2 + Math.random() * 1.8,
      });
    } else if (themeIndex === 4) {
      // 寒雪鸟居：飘落霜雪
      this.ambientPetals.push({
        x: cssW * Math.random(),
        y: -8,
        vx: -10 + Math.random() * 20,
        vy: 22 + Math.random() * 20,
        rot: 0,
        vRot: 0,
        size: 2.5 + Math.random() * 2.2,
        sway: Math.random() * Math.PI * 2,
        color: Math.random() < 0.7 ? '#F3F8FA' : '#C9E1E8',
        shape: 'dot',
        age: 0,
        life: 6.0 + Math.random() * 2.5,
      });
    } else if (themeIndex === 2) {
      // 浮世狂澜：浪沫水雾
      this.ambientPetals.push({
        x: cssW * (0.1 + Math.random() * 0.8),
        y: cssH * (0.52 + Math.random() * 0.35),
        vx: 16 + Math.random() * 18,
        vy: -8 - Math.random() * 12,
        rot: 0,
        vRot: 0,
        size: 2.8 + Math.random() * 2.5,
        sway: Math.random() * Math.PI * 2,
        color: Math.random() < 0.5 ? '#E6F4F7' : '#8EC5D6',
        shape: 'dot',
        age: 0,
        life: 3.4 + Math.random() * 1.8,
      });
    } else if (themeIndex === 5) {
      // 墨渊天宫：紫金灵尘
      this.ambientPetals.push({
        x: cssW * (0.05 + Math.random() * 0.9),
        y: cssH * (0.2 + Math.random() * 0.65),
        vx: Math.random() * 14 - 7,
        vy: -14 - Math.random() * 16,
        rot: 0,
        vRot: 0,
        size: 2.8 + Math.random() * 2.2,
        sway: Math.random() * Math.PI * 2,
        color: Math.random() < 0.5 ? '#FFE478' : '#C792EA',
        shape: 'dot',
        age: 0,
        life: 4.0 + Math.random() * 2.0,
      });
    } else {
      // 烟雨松林：樱花瓣
      this.ambientPetals.push({
        x: cssW * (0.68 + Math.random() * 0.34),
        y: cssH * (0.35 + Math.random() * 0.25),
        vx: -18 - Math.random() * 18,
        vy: 14 + Math.random() * 16,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 3.5,
        size: 3.5 + Math.random() * 2,
        sway: Math.random() * Math.PI * 2,
        color: '#F6B8C4',
        shape: 'petal',
        age: 0,
        life: 4.5 + Math.random() * 2.5,
      });
    }
  }

  emitFeverEdgeSparks(cssW, cssH, dt) {
    this.feverSparkAcc += dt;
    if (this.feverSparkAcc < 0.04) return;
    this.feverSparkAcc = 0;

    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = -55 - Math.random() * 55;
    if (edge === 0) { x = 6 + Math.random() * 14; y = Math.random() * cssH; vx = 20; }
    else if (edge === 1) { x = cssW - 6 - Math.random() * 14; y = Math.random() * cssH; vx = -20; }
    else if (edge === 2) { x = Math.random() * cssW; y = cssH - 28; }
    else { x = Math.random() * cssW; y = 8 + Math.random() * 16; vy = 32; }

    this.particles.push({
      kind: 'dot',
      additive: true,
      x,
      y,
      vx,
      vy,
      gravity: -50,
      size: 2.5 + Math.random() * 2,
      rot: 0,
      vRot: 0,
      color: Math.random() < 0.65 ? '#FFE478' : '#F2B705',
      age: 0,
      life: 0.35 + Math.random() * 0.25,
    });
  }

  update(dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / this.shakeDuration;
      const mag = this.shakeMag * decay;
      this.shakeX = (Math.random() * 2 - 1) * mag;
      this.shakeY = (Math.random() * 2 - 1) * mag;
      if (this.shakeTime === 0) {
        this.shakeMag = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }

    if (this.critFlashTime > 0) {
      this.critFlashTime = Math.max(0, this.critFlashTime - dt);
    }

    if (this.hitDistortion.active) {
      this.hitDistortion.age += dt;
      if (this.hitDistortion.age >= this.hitDistortion.life) {
        this.hitDistortion.active = false;
        this.hitDistortion.strength = 0;
        this.hitDistortion.chroma = 0;
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      if (s.delay > 0) {
        s.delay = Math.max(0, s.delay - dt);
        continue;
      }
      s.age += dt;
      if (s.age >= s.life) this.slashes.splice(i, 1);
    }
    for (let i = this.starbursts.length - 1; i >= 0; i--) {
      this.starbursts[i].age += dt;
      if (this.starbursts[i].age >= this.starbursts[i].life) this.starbursts.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].age += dt;
      if (this.shockwaves[i].age >= this.shockwaves[i].life) this.shockwaves.splice(i, 1);
    }
    for (let i = this.inkStamps.length - 1; i >= 0; i--) {
      this.inkStamps[i].age += dt;
      if (this.inkStamps[i].age >= this.inkStamps[i].life) this.inkStamps.splice(i, 1);
    }
    for (let i = this.impactFrames.length - 1; i >= 0; i--) {
      this.impactFrames[i].age += dt;
      if (this.impactFrames[i].age >= this.impactFrames[i].life) this.impactFrames.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) { this.particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
    }

    for (let i = this.ambientPetals.length - 1; i >= 0; i--) {
      const pt = this.ambientPetals[i];
      pt.age += dt;
      if (pt.age >= pt.life) { this.ambientPetals.splice(i, 1); continue; }
      pt.x += (pt.vx + Math.sin(pt.age * 2.5 + pt.sway) * 14) * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vRot * dt;
    }

    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      this.damageTexts[i].age += dt;
      if (this.damageTexts[i].age >= this.damageTexts[i].life) this.damageTexts.splice(i, 1);
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.spin += dt * 11;
      if (c.phase === 'bounce') {
        c.vy += 540 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (c.y >= c.groundY) {
          c.y = c.groundY;
          if (!c.bounced) {
            c.bounced = true;
            c.vy = -Math.abs(c.vy) * 0.46;
            c.vx *= 0.62;
          } else {
            c.vx = 0;
            c.vy = 0;
            c.settleTime += dt;
            if (c.settleTime >= 0.055) {
              c.phase = 'magnet';
              c.startX = c.x;
              c.startY = c.y;
              c.ctrlX = c.startX + (Math.random() < 0.5 ? -56 : 56);
              c.ctrlY = Math.min(c.startY, c.targetY) - (40 + Math.random() * 65);
              c.flyTime = 0;
            }
          }
        }
      } else {
        c.flyTime += dt;
        const rawT = Math.min(1, c.flyTime / c.flyDuration);
        const t = rawT * rawT;
        const inv = 1 - t;
        c.x = inv * inv * c.startX + 2 * inv * t * c.ctrlX + t * t * c.targetX;
        c.y = inv * inv * c.startY + 2 * inv * t * c.ctrlY + t * t * c.targetY;
        if (rawT >= 1) {
          if (typeof c.onCoinArrive === 'function') c.onCoinArrive(c.goldChunk);
          for (let s = 0; s < 4; s++) {
            const a = (Math.PI * 2 * s) / 4 + Math.random() * 0.6;
            this.overlaySparkles.push({
              x: c.targetX,
              y: c.targetY,
              vx: Math.cos(a) * (30 + Math.random() * 35),
              vy: Math.sin(a) * (30 + Math.random() * 35),
              age: 0,
              life: 0.22,
              color: s % 2 === 0 ? '#FFE478' : '#F2B705',
            });
          }
          this.coins.splice(i, 1);
        }
      }
    }

    for (let i = this.overlaySparkles.length - 1; i >= 0; i--) {
      const sp = this.overlaySparkles[i];
      sp.age += dt;
      if (sp.age >= sp.life) { this.overlaySparkles.splice(i, 1); continue; }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
    }

    if (this.activeBanner) {
      const speed = this.bannerQueue.length >= 2 ? 1.45 : 1.0;
      this.activeBanner.age += dt * speed;
      if (this.activeBanner.age >= this.activeBanner.life) {
        this.activeBanner = this.bannerQueue.shift() ?? null;
      }
    } else if (this.bannerQueue.length > 0) {
      this.activeBanner = this.bannerQueue.shift() ?? null;
    }

    for (let i = this.heavenlySwords.length - 1; i >= 0; i--) {
      this.heavenlySwords[i].age += dt;
      if (this.heavenlySwords[i].age >= this.heavenlySwords[i].life) {
        this.heavenlySwords.splice(i, 1);
      }
    }

    for (let i = this.warCryWaves.length - 1; i >= 0; i--) {
      this.warCryWaves[i].age += dt;
      if (this.warCryWaves[i].age >= this.warCryWaves[i].life + this.warCryWaves[i].delay) {
        this.warCryWaves.splice(i, 1);
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].age += dt;
      if (this.beams[i].age >= this.beams[i].life) {
        this.beams.splice(i, 1);
      }
    }

    for (let i = this.companionBolts.length - 1; i >= 0; i--) {
      const b = this.companionBolts[i];
      b.age += dt;
      if (b.kind === 'cannon' && !b.bursted && b.age >= b.life * 0.92) {
        b.bursted = true;
        this.emitBossEmbers(b.x1, b.y1, '#FF8F26', 2, false);
        this.emitBossEmbers(b.x1, b.y1, '#E6DCC8', 1, true);
      }
      if (b.age >= b.life) {
        this.companionBolts.splice(i, 1);
      }
    }

    for (let i = this.heroSkills.length - 1; i >= 0; i--) {
      this.heroSkills[i].age += dt;
      if (this.heroSkills[i].age >= this.heroSkills[i].life) {
        this.heroSkills.splice(i, 1);
      }
    }
  }

  renderEventBanners(ctx, cssWidth, cssHeight, dpr) {
    const b = this.activeBanner;
    if (!b) return;

    const toneMap = {
      gold: { bg: '#0D0D10', border: '#FFD000', shadow: '#E60023', title: '#FFD000', sub: '#FFFFFF' },
      crimson: { bg: '#E60023', border: '#FFD000', shadow: '#0D0D10', title: '#FFFFFF', sub: '#FFD000' },
      purple: { bg: '#201036', border: '#9B4DFF', shadow: '#E60023', title: '#FFD000', sub: '#FFFFFF' },
      cyan: { bg: '#0D0D10', border: '#00E5FF', shadow: '#E60023', title: '#00E5FF', sub: '#FFFFFF' },
    };

    const p = Math.min(1, b.age / Math.max(0.01, b.life));
    const inAlpha = p < 0.14 ? p / 0.14 : 1;
    const outAlpha = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
    const alpha = inAlpha * outAlpha;
    const rise = p * 10;
    const style = toneMap[b.tone] ?? toneMap.gold;

    const cx = cssWidth * 0.5;
    const cy = Math.max(66, cssHeight * 0.23) - rise;
    const estLen = Math.max(b.title.length * 14, b.subtitle ? b.subtitle.length * 10 : 0);
    const boxW = Math.min(cssWidth - 28, Math.max(176, estLen + 36));
    const boxH = b.subtitle ? 38 : 28;
    const maxTextW = Math.max(80, boxW - 18);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.transform(1, 0, -0.18, 1, 0, 0);

    // 硬偏移波普投影
    ctx.fillStyle = style.shadow;
    ctx.fillRect(-boxW * 0.5 + 4, -boxH * 0.5 + 4, boxW, boxH);

    ctx.fillStyle = style.bg;
    ctx.strokeStyle = style.border;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);
    ctx.strokeRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);

    ctx.font = 'italic 900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = style.title;
    ctx.fillText(b.title, 0, b.subtitle ? -6 : 0, maxTextW);

    if (b.subtitle) {
      ctx.font = 'italic 800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = style.sub;
      ctx.fillText(b.subtitle, 0, 10, maxTextW);
    }
    ctx.restore();
  }

  renderAmbientPetals(ctx, dpr) {
    if (this.ambientPetals.length === 0) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    for (const pt of this.ambientPetals) {
      const fade = Math.min(1, pt.age * 1.4) * (pt.age > pt.life - 1 ? (pt.life - pt.age) : 1);
      ctx.globalAlpha = Math.max(0, fade * 0.84);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color || '#F6B8C4';
      if (pt.shape === 'dot') {
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size, pt.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  renderBattleVFX(ctx, dpr) {
    ctx.save();
    ctx.scale(dpr, dpr);

    // 0. 战吼号令金色战鼓波纹（透视倾斜椭圆双环）
    for (const w of this.warCryWaves) {
      if (w.age < w.delay) continue;
      const p = Math.min(1, (w.age - w.delay) / w.life);
      const ease = 1 - Math.pow(1 - p, 2);
      const r = w.startR + (w.endR - w.startR) * ease;
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(1, 0.56);
      ctx.globalAlpha = (1 - p) * 0.78;
      ctx.strokeStyle = '#E60023';
      ctx.lineWidth = Math.max(2, 8 * (1 - p * 0.65));
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.03, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FFD000';
      ctx.lineWidth = Math.max(1.5, 4 * (1 - p * 0.6));
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 0.5 伙伴按职业定制的曲线贝塞尔弹道（符箓/苦无/炎球/炮弹/冰刃/阴阳阵/剑气）
    for (const b of this.companionBolts) {
      const p = Math.min(1, b.age / b.life);
      const inv = 1 - p;
      const px = inv * inv * b.x0 + 2 * inv * p * b.cx + p * p * b.x1;
      const py = inv * inv * b.y0 + 2 * inv * p * b.cy + p * p * b.y1;
      const txDeriv = 2 * inv * (b.cx - b.x0) + 2 * p * (b.x1 - b.cx);
      const tyDeriv = 2 * inv * (b.cy - b.y0) + 2 * p * (b.y1 - b.cy);
      const ang = Math.atan2(tyDeriv, txDeriv);

      const tTail = Math.max(0, p - 0.36);
      const invT = 1 - tTail;
      const bx = invT * invT * b.x0 + 2 * invT * tTail * b.cx + tTail * tTail * b.x1;
      const by = invT * invT * b.y0 + 2 * invT * tTail * b.cy + tTail * tTail * b.y1;

      ctx.save();
      ctx.globalAlpha = Math.max(0.1, (1 - p * 0.45));

      if (b.kind === 'talisman') {
        // 神社巫女：赤金御札旋转飞符
        ctx.strokeStyle = 'rgba(230, 0, 35, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.translate(px, py);
        ctx.rotate(ang + p * 14);
        ctx.fillStyle = '#0D0D10';
        ctx.fillRect(-7, -4.5, 14, 9);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-5.5, -3.2, 11, 6.4);
        ctx.fillStyle = '#E60023';
        ctx.fillRect(-3.5, -1.2, 7, 2.4);
        ctx.fillStyle = '#FFD000';
        ctx.fillRect(-1.2, -3.2, 2.4, 6.4);
      } else if (b.kind === 'fireball') {
        // 离火方士：烈焰流星拖尾火球
        ctx.strokeStyle = 'rgba(255, 61, 0, 0.72)';
        ctx.lineWidth = 7 * (1 - p * 0.3);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.strokeStyle = '#FFD000';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.translate(px, py);
        ctx.fillStyle = '#E60023';
        ctx.beginPath();
        ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFD000';
        ctx.beginPath();
        ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'cannon') {
        // 机关炮匠：重型黄铜炮弹 + 硝烟尾迹
        ctx.strokeStyle = 'rgba(230, 220, 200, 0.52)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = '#0D0D10';
        ctx.beginPath();
        ctx.ellipse(0, 0, 9.5, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFD000';
        ctx.beginPath();
        ctx.ellipse(1, 0, 6.8, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FF5A1F';
        ctx.beginPath();
        ctx.arc(-8, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'ice_wave') {
        // 霜雪剑豪：极光冰蓝斩波
        ctx.translate(px, py);
        ctx.rotate(ang);
        this.drawTaperedCrescent(ctx, 13, -1.1, 1.1, 7.5, '#0D0D10');
        this.drawTaperedCrescent(ctx, 13, -1.05, 1.05, 5.2, '#00E5FF');
        this.drawTaperedCrescent(ctx, 13.5, -0.8, 0.8, 2.4, '#FFFFFF');
      } else if (b.kind === 'yinyang') {
        // 阴阳大宗师：旋转八卦太极法轮
        ctx.translate(px, py);
        ctx.rotate(p * 16);
        ctx.fillStyle = '#0D0D10';
        ctx.beginPath();
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#00E5FF';
        ctx.beginPath();
        ctx.arc(0, 0, 7.6, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fill();
        ctx.fillStyle = '#FFD000';
        ctx.beginPath();
        ctx.arc(0, 0, 7.6, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, -3.5, 1.8, 0, Math.PI * 2);
        ctx.arc(0, 3.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'kunai') {
        // 暗影忍者：疾影赤黑苦无
        ctx.strokeStyle = 'rgba(230, 0, 35, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = '#0D0D10';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-4, -4);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#E60023';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // 近战剑豪/修罗皇：弯月剑气弧（修罗皇为红金王道波）
        const isRoyal = b.kind === 'royal_wave';
        ctx.translate(px, py);
        ctx.rotate(ang);
        this.drawTaperedCrescent(ctx, isRoyal ? 16 : 11, -1.0, 1.0, isRoyal ? 8.5 : 5.8, '#0D0D10');
        this.drawTaperedCrescent(ctx, isRoyal ? 16 : 11, -0.95, 0.95, isRoyal ? 5.8 : 3.6, isRoyal ? '#E60023' : '#FFD000');
        this.drawTaperedCrescent(ctx, isRoyal ? 16.5 : 11.4, -0.75, 0.75, isRoyal ? 2.8 : 1.8, isRoyal ? '#FFD000' : '#FFFFFF');
      }
      ctx.restore();
    }

    // 1. 透视倾斜断弧冲击波（Perspective Broken-Arc Shockwaves）
    for (const sw of this.shockwaves) {
      const p = sw.age / sw.life;
      const ease = 1 - Math.pow(1 - p, 3);
      const r = sw.startR + (sw.endR - sw.startR) * ease;
      const alpha = (1 - p) * 0.90;
      const segs = 4;
      const rotNow = sw.rot + p * 0.75;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sw.x, sw.y);
      ctx.rotate(sw.tilt ?? 0);
      ctx.scale(1, sw.foreshorten ?? 0.46);
      ctx.lineCap = 'butt';

      for (let k = 0; k < segs; k++) {
        const a0 = rotNow + (Math.PI * 2 * k) / segs;
        const span = (Math.PI * 2 / segs) * (0.64 - p * 0.16);
        ctx.strokeStyle = '#0D0D10';
        ctx.lineWidth = Math.max(2, sw.lineW * (1 - p * 0.5) + 3.2);
        ctx.beginPath();
        ctx.arc(0, 0, r, a0, a0 + span);
        ctx.stroke();

        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1.4, sw.lineW * (1 - p * 0.58));
        ctx.beginPath();
        ctx.arc(0, 0, r, a0, a0 + span);
        ctx.stroke();
      }
      // 内圈高速白金细环
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1, 2.2 * (1 - p));
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.80, rotNow + 0.4, rotNow + 1.8);
      ctx.arc(0, 0, r * 0.80, rotNow + 3.5, rotNow + 4.9);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 非对称飞白锋刃爆刺与定向泼墨点
    for (const st of this.inkStamps) {
      const p = st.age / st.life;
      const ease = 1 - Math.pow(1 - p, 3);
      const alpha = (1 - p * p) * 0.92;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(st.x, st.y);

      for (const sp of st.spikes ?? []) {
        const reach = sp.len * (0.45 + 0.72 * ease);
        const halfW = sp.w * (1 - p * 0.65);
        ctx.save();
        ctx.rotate(sp.angle);
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(reach * 0.28, -halfW);
        ctx.lineTo(reach, 0);
        ctx.lineTo(reach * 0.28, halfW);
        ctx.closePath();
        ctx.fillStyle = sp.color;
        ctx.fill();
        ctx.restore();
      }

      for (const dr of st.drops ?? []) {
        ctx.save();
        ctx.translate(dr.x * (0.55 + 0.6 * ease), dr.y * (0.55 + 0.6 * ease));
        ctx.rotate(dr.a);
        ctx.fillStyle = dr.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, dr.rx, dr.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 3. 动漫透视贝塞尔甩尾刀光 & 破空直线突刺光矛
    for (const s of this.slashes) {
      if (s.delay > 0) continue;
      if (s.kind === 'thrust') {
        this.drawThrustCone(ctx, s);
      } else {
        this.drawAnimeSlashArc(ctx, s);
      }
    }

    // 3.5 天降圣击：层叠赤金光柱 + 锐利流光巨剑 + 地面透视裂纹
    for (const sw of this.heavenlySwords) {
      const p = sw.age / sw.life;
      const dropP = Math.min(1, p / 0.28);
      const easeDrop = dropP * dropP * dropP;
      const fade = p > 0.48 ? Math.max(0, 1 - (p - 0.48) / 0.52) : 1;
      const tipY = -80 + (sw.targetY + 100) * easeDrop;

      ctx.save();
      ctx.globalAlpha = fade;

      // 多层光柱
      const beamW = 64 * (1 - p * 0.42);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bg = ctx.createLinearGradient(sw.x - beamW, 0, sw.x + beamW, 0);
      bg.addColorStop(0, 'rgba(230, 0, 35, 0)');
      bg.addColorStop(0.28, 'rgba(255, 208, 0, 0.34)');
      bg.addColorStop(0.5, 'rgba(255, 255, 255, 0.90)');
      bg.addColorStop(0.72, 'rgba(255, 208, 0, 0.34)');
      bg.addColorStop(1, 'rgba(230, 0, 35, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(sw.x - beamW, 0, beamW * 2, tipY + 26);
      ctx.restore();

      // 落地透视裂纹与符阵环
      if (dropP >= 0.85) {
        const impP = Math.min(1, (p - 0.24) / 0.76);
        ctx.save();
        ctx.translate(sw.x, sw.targetY + 20);
        ctx.scale(1, 0.38);
        ctx.strokeStyle = '#FFD000';
        ctx.lineWidth = Math.max(1.5, 4.5 * (1 - impP));
        ctx.beginPath();
        ctx.arc(0, 0, 28 + impP * 92, 0, Math.PI * 2);
        ctx.stroke();

        const crackCount = 6;
        for (let k = 0; k < crackCount; k++) {
          const ca = (Math.PI * 2 * k) / crackCount + 0.35;
          const clen = 42 + impP * 86;
          ctx.strokeStyle = k % 2 === 0 ? '#0D0D10' : '#E60023';
          ctx.lineWidth = Math.max(1.5, 5 * (1 - impP * 0.6));
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ca + 0.14) * clen * 0.45, Math.sin(ca + 0.14) * clen * 0.45);
          ctx.lineTo(Math.cos(ca) * clen, Math.sin(ca) * clen);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 修长锐利圣剑轮廓
      ctx.translate(sw.x, tipY);
      ctx.fillStyle = '#0D0D10';
      ctx.beginPath();
      ctx.moveTo(0, 26);
      ctx.lineTo(-14, -28);
      ctx.lineTo(-11, -184);
      ctx.lineTo(11, -184);
      ctx.lineTo(14, -28);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFD000';
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.lineTo(-9.5, -24);
      ctx.lineTo(-7.5, -178);
      ctx.lineTo(7.5, -178);
      ctx.lineTo(9.5, -24);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(-3.2, -176);
      ctx.lineTo(3.2, -176);
      ctx.closePath();
      ctx.fill();

      // 凌厉斜切护手与赤红剑柄
      ctx.fillStyle = '#0D0D10';
      ctx.beginPath();
      ctx.moveTo(-42, -186);
      ctx.lineTo(0, -172);
      ctx.lineTo(42, -186);
      ctx.lineTo(34, -198);
      ctx.lineTo(0, -186);
      ctx.lineTo(-34, -198);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFD000';
      ctx.beginPath();
      ctx.moveTo(-36, -187);
      ctx.lineTo(0, -176);
      ctx.lineTo(36, -187);
      ctx.lineTo(30, -194);
      ctx.lineTo(0, -184);
      ctx.lineTo(-30, -194);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#E60023';
      ctx.fillRect(-5, -228, 10, 42);
      ctx.restore();
    }

    // 3.8 灵兽毛毛青蓝灵焰光束
    for (const bm of this.beams) {
      const p = bm.age / bm.life;
      const alpha = 1 - p * p;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0D0D10';
      ctx.lineWidth = bm.width * (1 - p * 0.45) + 5;
      ctx.beginPath();
      ctx.moveTo(bm.x0, bm.y0);
      ctx.lineTo(bm.x1, bm.y1);
      ctx.stroke();

      ctx.strokeStyle = bm.color;
      ctx.lineWidth = bm.width * (1 - p * 0.5);
      ctx.beginPath();
      ctx.moveTo(bm.x0, bm.y0);
      ctx.lineTo(bm.x1, bm.y1);
      ctx.stroke();

      ctx.strokeStyle = bm.core;
      ctx.lineWidth = Math.max(2, bm.width * 0.4 * (1 - p * 0.5));
      ctx.beginPath();
      ctx.moveTo(bm.x0, bm.y0);
      ctx.lineTo(bm.x1, bm.y1);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 十字拉丝高光闪刃（Anamorphic Diamond Cross-Flare）
    for (const sb of this.starbursts) {
      const p = sb.age / sb.life;
      const scale = p < 0.24 ? 0.5 + (p / 0.24) * 0.72 : Math.max(0.2, 1.22 - (p - 0.24) * 1.15);
      const alpha = 1 - p * p;
      const pLen = sb.primaryLen ?? 72;
      const pW = sb.primaryW ?? 7;
      const sLen = sb.secondaryLen ?? 42;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.translate(sb.x, sb.y);
      ctx.rotate(sb.rot);
      ctx.scale(scale, scale);

      const drawDiamond = (len, w, col) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(0, -w * 0.5);
        ctx.lineTo(len * 0.5, 0);
        ctx.lineTo(0, w * 0.5);
        ctx.closePath();
        ctx.fill();
      };

      const rimCol = sb.isCrit ? '#E60023' : (sb.isFever ? '#FFD000' : '#E60023');
      // 外层色散菱芒
      drawDiamond(pLen * 1.16, pW * 1.9, rimCol);
      ctx.save();
      ctx.rotate(Math.PI * 0.5);
      drawDiamond(sLen * 1.15, pW * 1.4, '#FFD000');
      ctx.restore();

      // 内层白炽十字刃
      drawDiamond(pLen, pW * 0.85, '#FFFFFF');
      ctx.save();
      ctx.rotate(Math.PI * 0.5);
      drawDiamond(sLen, pW * 0.65, '#FFFFFF');
      ctx.restore();

      // 细斜角星芒
      ctx.save();
      ctx.rotate(Math.PI * 0.25);
      drawDiamond(sLen * 0.78, 2.4, '#FFD000');
      ctx.rotate(Math.PI * 0.5);
      drawDiamond(sLen * 0.78, 2.4, '#FFFFFF');
      ctx.restore();

      ctx.restore();
    }

    // 4.5 10 位伙伴专属可视化绝技特效
    if (this.heroSkills.length > 0) {
      this.renderHeroSignatureSkills(ctx);
    }

    // 5. 粒子（速度拉丝火花 / 锐利碎刃 / 花瓣 / 魔烟）
    for (const pt of this.particles) {
      const alpha = 1 - pt.age / pt.life;
      ctx.save();
      ctx.globalAlpha = pt.size >= 7 && pt.kind === 'dot' ? alpha * 0.34 : alpha;
      if (pt.kind === 'spark') {
        const spd = Math.hypot(pt.vx, pt.vy);
        const len = Math.max(8, Math.min(34, spd * 0.088));
        const ang = Math.atan2(pt.vy, pt.vx);
        ctx.translate(pt.x, pt.y);
        ctx.rotate(ang);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.moveTo(-len * 0.65, 0);
        ctx.lineTo(0, -pt.size * 0.52);
        ctx.lineTo(len * 0.35, 0);
        ctx.lineTo(0, pt.size * 0.52);
        ctx.closePath();
        ctx.fill();
      } else if (pt.kind === 'shard') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.moveTo(0, -pt.size * 0.9);
        ctx.lineTo(pt.size * 0.65, 0.2 * pt.size);
        ctx.lineTo(-pt.size * 0.55, pt.size * 0.55);
        ctx.closePath();
        ctx.fill();
      } else if (pt.kind === 'petal') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size, pt.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(pt.x, pt.y);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  renderHeroSignatureSkills(ctx) {
    for (const hs of this.heroSkills) {
      const p = Math.min(1, hs.age / hs.life);
      const fade = p > 0.62 ? Math.max(0, 1 - (p - 0.62) / 0.38) : 1;
      const cx = hs.x;
      const cy = hs.y;

      ctx.save();
      ctx.globalAlpha = fade;

      if (hs.kind === 'iaido_triple') {
        // 1. 游方剑徒：三连居合斜斩
        for (let i = 0; i < 3; i++) {
          const sp = Math.max(0, Math.min(1, (p - i * 0.14) / 0.52));
          if (sp <= 0 || sp >= 1) continue;
          ctx.save();
          ctx.translate(cx + (i - 1) * 16, cy + (i - 1) * 14);
          ctx.rotate(-0.62 + i * 0.26);
          ctx.scale(1, 0.44);
          ctx.globalAlpha = fade * (1 - sp * 0.8);
          this.drawWhipCrescent(ctx, 74 + i * 10, -1.2, -1.2 + sp * 2.5, 16, '#0D0D10');
          this.drawWhipCrescent(ctx, 74 + i * 10, -1.1, -1.1 + sp * 2.35, 11, '#E60023');
          this.drawWhipCrescent(ctx, 74 + i * 10, -0.95, -0.95 + sp * 2.1, 5.5, '#FFD000');
          ctx.restore();
        }
      } else if (hs.kind === 'ofuda_seal') {
        // 2. 神社巫女：旋转破魔符阵 + 5 枚御札爆散
        const spin = p * 4.2;
        const r = 42 + p * 46;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(spin);
        ctx.strokeStyle = '#E60023';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
        ctx.stroke();
        // 五芒星
        ctx.strokeStyle = '#FFD000';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let k = 0; k <= 5; k++) {
          const a = -Math.PI * 0.5 + (k * 4 * Math.PI) / 5;
          const px = Math.cos(a) * r * 0.84;
          const py = Math.sin(a) * r * 0.84;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        for (let i = 0; i < 5; i++) {
          const a = (Math.PI * 2 * i) / 5;
          const tx = Math.cos(a) * (r + p * 18);
          const ty = Math.sin(a) * (r + p * 18);
          ctx.save();
          ctx.translate(tx, ty);
          ctx.rotate(a + Math.PI * 0.5);
          ctx.fillStyle = '#0D0D10';
          ctx.fillRect(-6, -11, 12, 22);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(-4.5, -9, 9, 18);
          ctx.fillStyle = '#E60023';
          ctx.fillRect(-1.5, -6.5, 3, 13);
          ctx.restore();
        }
        ctx.restore();
      } else if (hs.kind === 'buddha_palm') {
        // 3. 少林行者：金色金刚罗汉巨掌压下
        const drop = Math.min(1, p / 0.35);
        const s = 1.9 - 0.9 * (1 - Math.pow(1 - drop, 3));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(s, s);
        ctx.strokeStyle = '#FFD000';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 56 + p * 26, 0, Math.PI * 2);
        ctx.stroke();
        // 简化掌印剪影
        ctx.fillStyle = 'rgba(255, 208, 0, 0.36)';
        ctx.strokeStyle = '#0D0D10';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(0, 12, 28, 30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const fingers = [[-24, -18, -0.35], [-10, -32, -0.12], [6, -34, 0.05], [20, -26, 0.25], [-34, 8, -0.85]];
        for (const [fx, fy, fr] of fingers) {
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(fr);
          ctx.fillStyle = '#FFD000';
          ctx.beginPath();
          ctx.ellipse(0, 0, 7.5, 19, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = '#0D0D10';
        ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('佛', 0, 12);
        ctx.restore();
      } else if (hs.kind === 'shuriken_storm') {
        // 4. 暗影忍者：5 枚赤黑回旋手里剑自两侧包夹聚爆
        for (let i = 0; i < 5; i++) {
          const t = Math.min(1, p * 1.45 - i * 0.05);
          if (t < 0) continue;
          const side = i % 2 === 0 ? -1 : 1;
          const startX = cx + side * (120 + i * 16);
          const startY = cy + (i - 2) * 34;
          const ease = 1 - Math.pow(1 - t, 3);
          const px = startX + (cx - startX) * ease;
          const py = startY + (cy - startY) * ease - Math.sin(t * Math.PI) * 26 * side;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(t * 22);
          ctx.fillStyle = '#0D0D10';
          for (let b = 0; b < 4; b++) {
            ctx.rotate(Math.PI * 0.5);
            ctx.beginPath();
            ctx.moveTo(0, -3);
            ctx.lineTo(14, 0);
            ctx.lineTo(0, 3.5);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = '#FF3D5A';
          ctx.beginPath();
          ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (hs.kind === 'meteor_flame') {
        // 5. 离火方士：烈焰陨石天降砸爆
        const impactT = 0.48;
        if (p < impactT) {
          const t = p / impactT;
          const ease = t * t;
          const mx = cx + 115 * (1 - ease);
          const my = cy - 160 * (1 - ease);
          ctx.strokeStyle = 'rgba(255, 107, 26, 0.72)';
          ctx.lineWidth = 18;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(mx + 44, my - 62);
          ctx.lineTo(mx, my);
          ctx.stroke();
          ctx.fillStyle = '#0D0D10';
          ctx.beginPath();
          ctx.arc(mx, my, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FF6B1A';
          ctx.beginPath();
          ctx.arc(mx, my, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFD000';
          ctx.beginPath();
          ctx.arc(mx, my, 10, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const ep = (p - impactT) / (1 - impactT);
          const r = 24 + ep * 96;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.fillStyle = `rgba(255, 107, 26, ${(1 - ep) * 0.6})`;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFD000';
          ctx.lineWidth = Math.max(2, 6 * (1 - ep));
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (hs.kind === 'earth_cleave') {
        // 6. 玄甲武士：裂地赤金重斩波 + 锯齿地裂
        const rise = Math.min(1, p / 0.42);
        ctx.save();
        ctx.translate(cx, cy + 28);
        ctx.strokeStyle = '#0D0D10';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(-78, 8);
        ctx.lineTo(-28, -4);
        ctx.lineTo(0, 12);
        ctx.lineTo(36, -6);
        ctx.lineTo(82, 10);
        ctx.stroke();
        ctx.strokeStyle = '#E60023';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        // 破空上升斩浪
        ctx.translate(0, -rise * 64);
        this.drawWhipCrescent(ctx, 56, -Math.PI * 0.85, -Math.PI * 0.15, 20 * (1 - p * 0.4), '#0D0D10');
        this.drawWhipCrescent(ctx, 56, -Math.PI * 0.82, -Math.PI * 0.18, 13 * (1 - p * 0.4), '#E60023');
        this.drawWhipCrescent(ctx, 56, -Math.PI * 0.76, -Math.PI * 0.24, 6 * (1 - p * 0.4), '#FFD000');
        ctx.restore();
      } else if (hs.kind === 'mortar_barrage') {
        // 7. 机关炮匠：三连黄铜炮弹抛物线齐轰
        for (let i = 0; i < 3; i++) {
          const t = Math.max(0, Math.min(1, (p - i * 0.14) / 0.56));
          if (t <= 0) continue;
          const tx = cx + (i - 1) * 34;
          const ty = cy + (i === 1 ? -14 : 12);
          if (t < 0.72) {
            const ft = t / 0.72;
            const bx = hs.x0 + (tx - hs.x0) * ft;
            const by = hs.y0 + (ty - hs.y0) * ft - Math.sin(ft * Math.PI) * 92;
            ctx.fillStyle = '#0D0D10';
            ctx.beginPath();
            ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFD000';
            ctx.beginPath();
            ctx.arc(bx, by, 4.8, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const bp = (t - 0.72) / 0.28;
            const br = 14 + bp * 38;
            ctx.fillStyle = `rgba(255, 184, 0, ${(1 - bp) * 0.82})`;
            ctx.beginPath();
            ctx.arc(tx, ty, br, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
        }
      } else if (hs.kind === 'frost_domain') {
        // 8. 霜雪剑豪：极冰剑域 6 根冰晶刺爆出 + 六边形寒霜阵
        const grow = Math.min(1, p / 0.35);
        ctx.save();
        ctx.translate(cx, cy + 20);
        ctx.strokeStyle = '#00E5FF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i + p * 0.6;
          const r = 68;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.42);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.42);
        }
        ctx.closePath();
        ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const sx = (i - 2.5) * 24;
          const sh = (46 + (i % 2) * 28) * grow;
          ctx.fillStyle = '#0D0D10';
          ctx.beginPath();
          ctx.moveTo(sx - 9, 4);
          ctx.lineTo(sx, -sh - 4);
          ctx.lineTo(sx + 9, 4);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = i % 2 === 0 ? '#00E5FF' : '#D8FAFF';
          ctx.beginPath();
          ctx.moveTo(sx - 6, 2);
          ctx.lineTo(sx, -sh);
          ctx.lineTo(sx + 6, 2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (hs.kind === 'taiji_array') {
        // 9. 阴阳大宗师：旋转太极八卦法阵
        const r = 54 + Math.sin(p * Math.PI) * 18;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p * 4.5);
        ctx.strokeStyle = '#0D0D10';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#00E5FF';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        // 太极阴阳鱼
        const tr = r * 0.62;
        ctx.fillStyle = '#00E5FF';
        ctx.beginPath();
        ctx.arc(0, 0, tr, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fill();
        ctx.fillStyle = '#FFD000';
        ctx.beginPath();
        ctx.arc(0, 0, tr, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();
        ctx.fillStyle = '#0D0D10';
        ctx.beginPath();
        ctx.arc(0, -tr * 0.5, tr * 0.18, 0, Math.PI * 2);
        ctx.arc(0, tr * 0.5, tr * 0.18, 0, Math.PI * 2);
        ctx.fill();
        // 八卦虚线外环
        ctx.setLineDash([12, 8]);
        ctx.strokeStyle = '#FFD000';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (hs.kind === 'asura_rift') {
        // 10. 斩神修罗皇：紫金双十字空间裂隙 + 雷电
        const open = Math.sin(Math.min(1, p * 1.35) * Math.PI);
        const w = Math.max(4, 24 * open);
        const len = 108 + p * 34;
        ctx.save();
        ctx.translate(cx, cy);
        for (const ang of [-0.68, 0.68]) {
          ctx.save();
          ctx.rotate(ang);
          ctx.fillStyle = '#0D0D10';
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.lineTo(0, -w);
          ctx.lineTo(len, 0);
          ctx.lineTo(0, w);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#9B4DFF';
          ctx.beginPath();
          ctx.moveTo(-len * 0.92, 0);
          ctx.lineTo(0, -w * 0.68);
          ctx.lineTo(len * 0.92, 0);
          ctx.lineTo(0, w * 0.68);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FFD000';
          ctx.beginPath();
          ctx.moveTo(-len * 0.82, 0);
          ctx.lineTo(0, -w * 0.3);
          ctx.lineTo(len * 0.82, 0);
          ctx.lineTo(0, w * 0.3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        this.drawLightningArc(ctx, -78, -52, 78, 52, '#B57BFF', '#FFD000', 5, 10);
        this.drawLightningArc(ctx, -78, 52, 78, -52, '#E60023', '#FFFFFF', 5, 10);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  getSlashPalette(s) {
    let outerCol = 'rgba(230, 0, 35, 0.62)';
    let midCol = s.isCrit || s.isFever ? '#FFD000' : '#E60023';
    let coreCol = '#FFFFFF';
    if (s.style === 'fire') {
      outerCol = 'rgba(230, 0, 35, 0.72)';
      midCol = '#FF3D00';
      coreCol = '#FFD000';
    } else if (s.style === 'deadly') {
      outerCol = 'rgba(255, 208, 0, 0.75)';
      midCol = '#E60023';
      coreCol = '#FFFFFF';
    } else if (s.style === 'shadow') {
      outerCol = 'rgba(155, 77, 255, 0.68)';
      midCol = '#9B4DFF';
      coreCol = '#FFFFFF';
    } else if (s.style === 'heavenly') {
      outerCol = 'rgba(255, 208, 0, 0.80)';
      midCol = '#FFD000';
      coreCol = '#FFFFFF';
    }
    return { outerCol, midCol, coreCol };
  }

  drawAnimeSlashArc(ctx, s) {
    const p = Math.min(1, s.age / s.life);
    const alpha = 1 - p * p;
    const headP = 1 - Math.pow(1 - Math.min(1, p * 2.8), 3);
    const tailRaw = Math.max(0, (p - 0.14) / 0.86);
    const tailP = tailRaw * tailRaw;
    if (headP - tailP <= 0.02) return;

    const a0 = s.startA + s.sweep * tailP * s.dir;
    const a1 = s.startA + s.sweep * headP * s.dir;
    const { outerCol, midCol, coreCol } = this.getSlashPalette(s);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.tilt ?? 0);
    ctx.scale(1, s.foreshorten ?? 0.50);

    // 1. 加色辉光拖影
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.62;
    this.drawWhipCrescent(ctx, s.radius, a0, a1, s.thickness * 1.55, outerCol);
    ctx.restore();

    // 2. 曜黑 P5 硬边缘描边
    this.drawWhipCrescent(ctx, s.radius + 1.5, a0, a1, s.thickness * 1.02, '#0D0D10');

    // 3. 主色彩锐利刀身
    this.drawWhipCrescent(ctx, s.radius, a0, a1, s.thickness * 0.68, midCol);

    // 4. 白炽刃心
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.drawWhipCrescent(ctx, s.radius - 1, a0, a1, Math.max(2.6, s.thickness * 0.34), coreCol);
    ctx.restore();

    // 5. 内外破空速度裂丝（消除僵硬单弧感）
    this.drawWhipCrescent(ctx, s.radius - s.thickness * 0.85, a0 + 0.08 * s.dir, a1 - 0.04 * s.dir, Math.max(1.8, s.thickness * 0.20), coreCol);
    this.drawWhipCrescent(ctx, s.radius + s.thickness * 0.72, a0 + 0.14 * s.dir, a1, Math.max(1.4, s.thickness * 0.15), midCol);

    if (s.style === 'deadly' || s.pattern === 'cross_x') {
      const ax = Math.cos(a0) * s.radius;
      const ay = Math.sin(a0) * s.radius;
      const bx = Math.cos(a1) * s.radius;
      const by = Math.sin(a1) * s.radius;
      this.drawLightningArc(ctx, ax, ay, bx, by, '#FFD000', '#FFFFFF', 4, 8);
    }
    ctx.restore();
  }

  drawThrustCone(ctx, s) {
    const p = Math.min(1, s.age / s.life);
    const alpha = 1 - p * p;
    const extend = 1 - Math.pow(1 - Math.min(1, p * 3.0), 3);
    const len = s.length * (0.45 + 0.65 * extend);
    const w = s.width * (1 - p * 0.68);
    const { outerCol, midCol, coreCol } = this.getSlashPalette(s);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);

    // 3 道破空音爆透视椭圆环
    for (let i = 0; i < 3; i++) {
      const ringT = Math.max(0, Math.min(1, p * 1.4 - i * 0.18));
      const rx = len * (0.28 + i * 0.24);
      const ry = (14 + i * 5) * (0.5 + 0.9 * ringT);
      ctx.strokeStyle = i === 1 ? '#0D0D10' : midCol;
      ctx.lineWidth = Math.max(1.4, (4.2 - i * 0.8) * (1 - ringT * 0.65));
      ctx.beginPath();
      ctx.ellipse(rx, 0, Math.max(3, ry * 0.32), ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 辉光长枪锐锥
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = outerCol;
    ctx.beginPath();
    ctx.moveTo(-18, -w * 0.65);
    ctx.lineTo(len * 1.06, 0);
    ctx.lineTo(-18, w * 0.65);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#0D0D10';
    ctx.beginPath();
    ctx.moveTo(-10, -w * 0.48);
    ctx.lineTo(len * 1.02, 0);
    ctx.lineTo(-10, w * 0.48);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = midCol;
    ctx.beginPath();
    ctx.moveTo(-4, -w * 0.32);
    ctx.lineTo(len * 0.98, 0);
    ctx.lineTo(-4, w * 0.32);
    ctx.lineTo(4, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.14);
    ctx.lineTo(len * 0.94, 0);
    ctx.lineTo(0, w * 0.14);
    ctx.closePath();
    ctx.fill();

    this.drawLightningArc(ctx, 0, 0, len * 0.92, 0, '#FFD000', '#FFFFFF', 5, 7);
    ctx.restore();
  }

  renderImpactFrames(ctx, cssW, cssH, dpr) {
    if (this.impactFrames.length === 0) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    for (const f of this.impactFrames) {
      const p = f.age / f.life;
      const alpha = (1 - p) * (f.isHeavy ? 0.34 : 0.22);
      ctx.save();
      ctx.globalAlpha = alpha;
      // 极短焦距黑白红漫画集中楔角（聚焦战斗中心，绝不致盲）
      const wedges = f.isHeavy ? 14 : 10;
      const outerR = Math.hypot(cssW, cssH);
      const innerR = f.isHeavy ? 72 : 96;
      for (let i = 0; i < wedges; i++) {
        const a = f.rot + (Math.PI * 2 * i) / wedges;
        const spread = (i % 3 === 0 ? 0.085 : 0.045);
        ctx.fillStyle = i % 2 === 0 ? '#0D0D10' : '#E60023';
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(a) * innerR, f.y + Math.sin(a) * innerR);
        ctx.lineTo(f.x + Math.cos(a - spread) * outerR, f.y + Math.sin(a - spread) * outerR);
        ctx.lineTo(f.x + Math.cos(a + spread) * outerR, f.y + Math.sin(a + spread) * outerR);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  renderCritEdgeFlash(ctx, w, h, dpr) {
    if (this.critFlashTime <= 0) return;
    const p = this.critFlashTime / this.critFlashDuration;
    ctx.save();
    ctx.globalAlpha = p * 0.65;
    ctx.strokeStyle = '#E60023';
    ctx.lineWidth = Math.round(18 * dpr);
    ctx.strokeRect(0, 0, w, h);
    ctx.strokeStyle = '#FFD000';
    ctx.lineWidth = Math.round(4 * dpr);
    ctx.strokeRect(2 * dpr, 2 * dpr, w - 4 * dpr, h - 4 * dpr);
    ctx.restore();
  }

  drawWhipCrescent(ctx, radius, a0, a1, maxWidth, color) {
    const steps = 18;
    const outer = [];
    const inner = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = a0 + (a1 - a0) * t;
      // 非对称甩尾轮廓：尾部针尖细拉、中前段爆发加宽、刃尖锐收
      const env = Math.pow(Math.sin(t * Math.PI), 1.25) * (0.45 + 0.55 * t);
      const w = env * maxWidth;
      outer.push([Math.cos(a) * (radius + w * 0.62), Math.sin(a) * (radius + w * 0.62)]);
      inner.push([Math.cos(a) * (radius - w * 0.38), Math.sin(a) * (radius - w * 0.38)]);
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(outer[0][0], outer[0][1]);
    for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i][0], outer[i][1]);
    for (let i = inner.length - 1; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  drawTaperedCrescent(ctx, radius, a0, a1, maxWidth, color) {
    this.drawWhipCrescent(ctx, radius, a0, a1, maxWidth, color);
  }

  renderTextLayer(ctx, cssWidth, cssHeight, dpr) {
    if (this.damageTexts.length === 0) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const t of this.damageTexts) {
      const p = t.age / t.life;
      const easeOut = 1 - Math.pow(1 - p, 2);
      const x = t.nx * cssWidth + t.driftX * easeOut;
      const y = t.ny * cssHeight - easeOut * (t.isCrit ? 58 : 38);
      const alpha = p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 1;

      const baseSize = (t.isCrit ? 26 : 17) * (t.sizeMult ?? 1);
      const popScale = p < 0.14 ? 0.7 + (p / 0.14) * (t.isCrit ? 0.56 : 0.34) : (t.isCrit ? 1.04 : 1.0);
      const fontSize = Math.round(baseSize * popScale);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.transform(1, 0, -0.18, 1, 0, 0);
      ctx.font = `italic 900 ${fontSize}px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
      ctx.lineJoin = 'round';

      if (t.isCrit) {
        ctx.fillStyle = '#E60023';
        ctx.fillText(t.text, 3, 3);
      }
      ctx.lineWidth = t.isCrit ? 5.2 : 3.8;
      ctx.strokeStyle = '#0D0D10';
      ctx.strokeText(t.text, 0, 0);

      ctx.fillStyle = t.color || (t.isCrit ? '#FFD000' : (t.isFever ? '#FFD000' : '#FFFFFF'));
      ctx.fillText(t.text, 0, 0);

      if (t.tag) {
        ctx.font = 'italic 900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = '#0D0D10';
        ctx.strokeText(t.tag, 0, -fontSize * 0.78);
        ctx.fillStyle = t.color ? '#FFFFFF' : '#E60023';
        ctx.fillText(t.tag, 0, -fontSize * 0.78);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  renderOverlayCoins(ctx, dpr) {
    if (this.coins.length === 0 && this.overlaySparkles.length === 0) return;

    const coinSprite = getBattleSprite('coin_pixel');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    for (const c of this.coins) {
      const spinScale = Math.max(0.45, Math.abs(Math.cos(c.spin)));
      const size = 20;
      const drawW = Math.max(8, size * spinScale);
      if (coinSprite) {
        ctx.drawImage(coinSprite, c.x - drawW / 2, c.y - size / 2, drawW, size);
      } else {
        ctx.fillStyle = '#F2B705';
        ctx.beginPath();
        ctx.arc(c.x, c.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const sp of this.overlaySparkles) {
      const alpha = 1 - sp.age / sp.life;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  clear() {
    this.slashes.length = 0;
    this.starbursts.length = 0;
    this.shockwaves.length = 0;
    this.inkStamps.length = 0;
    this.particles.length = 0;
    this.damageTexts.length = 0;
    this.coins.length = 0;
    this.overlaySparkles.length = 0;
    this.activeBanner = null;
    this.bannerQueue.length = 0;
    this.heavenlySwords.length = 0;
    this.warCryWaves.length = 0;
    this.beams.length = 0;
    this.companionBolts.length = 0;
    this.heroSkills.length = 0;
    this.impactFrames.length = 0;
    this.shakeMag = 0;
    this.shakeTime = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.critFlashTime = 0;
    this.hitDistortion.active = false;
    this.hitDistortion.strength = 0;
    this.hitDistortion.chroma = 0;
    this.hitDistortion.age = 0;
  }
}
