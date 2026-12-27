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
    this.eventBanners = [];
    this.heavenlySwords = [];
    this.warCryWaves = [];
    this.beams = [];
    this.companionBolts = [];

    this.shakeMag = 0;
    this.shakeTime = 0;
    this.shakeDuration = 0.18;
    this.shakeX = 0;
    this.shakeY = 0;

    this.critFlashTime = 0;
    this.critFlashDuration = 0.12;

    this.feverSparkAcc = 0;
    this.petalAcc = 0;
  }

  spawnEventBanner(title, subtitle = '', tone = 'gold', life = 1.65) {
    // 最多同时保留 2 条，避免遮挡战斗画面
    if (this.eventBanners.length >= 2) {
      this.eventBanners.shift();
    }
    this.eventBanners.push({
      title,
      subtitle,
      tone,
      age: 0,
      life,
    });
  }

  spawnSlash(cssX, cssY, isCrit = false, isFever = false, dir = 1, style = 'normal') {
    const angle = (Math.random() * 1.8 - 0.9) + (dir > 0 ? -0.35 : 0.35);
    const radius = isCrit || style === 'heavenly' ? 74 + Math.random() * 20 : 54 + Math.random() * 16;
    this.slashes.push({
      x: cssX + (Math.random() * 18 - 9),
      y: cssY + (Math.random() * 16 - 8),
      angle,
      radius,
      sweep: isCrit || style === 'heavenly' ? Math.PI * 1.18 : Math.PI * 0.92,
      thickness: isCrit || style === 'heavenly' ? 19 : (style === 'fire' ? 15 : 11),
      dir,
      isCrit,
      isFever,
      style,
      age: 0,
      life: isCrit || style === 'heavenly' ? 0.27 : 0.2,
    });
    if (style === 'fire') {
      for (let i = 0; i < 6; i++) {
        this.emitBossEmbers(cssX + (Math.random() * 44 - 22), cssY + (Math.random() * 34 - 17), i % 2 === 0 ? '#FFE478' : '#FF5A1F', 1, false);
      }
    }
  }

  spawnStarburst(cssX, cssY, isCrit = false, isFever = false) {
    this.starbursts.push({
      x: cssX,
      y: cssY,
      outerR: isCrit ? 54 : 28,
      innerR: isCrit ? 14 : 8,
      spikes: isCrit ? 10 : 8,
      rot: Math.random() * Math.PI,
      isCrit,
      isFever,
      age: 0,
      life: isCrit ? 0.15 : 0.1,
    });
  }

  spawnShockwave(cssX, cssY, isCrit = false, isKill = false) {
    this.shockwaves.push({
      x: cssX,
      y: cssY,
      startR: isKill ? 24 : 14,
      endR: isKill ? 185 : (isCrit ? 118 : 72),
      lineW: isKill ? 10 : (isCrit ? 6 : 3.5),
      color: isKill ? '#F2B705' : (isCrit ? '#C93B2B' : '#2E8B8B'),
      age: 0,
      life: isKill ? 0.44 : (isCrit ? 0.28 : 0.2),
    });
  }

  triggerCritFlash() {
    this.critFlashTime = this.critFlashDuration;
  }

  spawnInkStamp(cssX, cssY, isCrit = false) {
    this.inkStamps.push({
      x: cssX + (Math.random() * 22 - 11),
      y: cssY + (Math.random() * 14 - 7),
      scale: isCrit ? 0.92 : 0.65,
      flip: Math.random() < 0.5 ? -1 : 1,
      age: 0,
      life: isCrit ? 0.3 : 0.22,
    });
  }

  spawnHitParticles(cssX, cssY, isCrit = false, isFever = false) {
    const count = isCrit ? 18 : 10;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isCrit ? 120 : 72) + Math.random() * (isCrit ? 170 : 105);
      const roll = Math.random();
      let kind = 'dot';
      let color = '#221D1A';
      let size = 3 + Math.random() * 2.5;
      if (roll < 0.26) {
        color = '#221D1A';
      } else if (roll < 0.52) {
        kind = 'petal';
        color = Math.random() < 0.5 ? '#F6B8C4' : '#FCE1E6';
        size = 4.5 + Math.random() * 2.5;
      } else if (roll < 0.80 || isFever) {
        color = isFever || isCrit ? '#FFE478' : '#F2B705';
      } else {
        color = isCrit ? '#C93B2B' : '#5BC2BE';
      }
      this.particles.push({
        kind,
        x: cssX + (Math.random() * 16 - 8),
        y: cssY + (Math.random() * 16 - 8),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 50,
        gravity: kind === 'petal' ? 95 : 270,
        size,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        color,
        age: 0,
        life: 0.28 + Math.random() * 0.28,
      });
    }
  }

  emitBossEmbers(x, y, color = '#FF9F2E', count = 1, isSmoke = false) {
    if (this.particles.length > 130) return;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: 'dot',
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

  drawLightningArc(ctx, x0, y0, x1, y1, color = '#FFE478', glowColor = '#FFF8D6', segments = 6, jitter = 11) {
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
    this.spawnInkStamp(cssX, cssY + 18, true);
    this.spawnShockwave(cssX, cssY, true, true);
    this.spawnStarburst(cssX, cssY, true, true);
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 95 + Math.random() * 230;
      const colors = ['#221D1A', '#7A786D', '#C93B2B', '#F2B705', '#F3E9D2'];
      this.particles.push({
        kind: i % 4 === 0 ? 'petal' : 'dot',
        x: cssX + (Math.random() * 64 - 32),
        y: cssY + (Math.random() * 54 - 27),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 105,
        gravity: 340,
        size: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        age: 0,
        life: 0.45 + Math.random() * 0.35,
      });
    }
    this.triggerShake(6);
    this.triggerCritFlash();
  }

  spawnHeavenlySword(cssX, cssY) {
    this.heavenlySwords.push({
      x: cssX,
      targetY: cssY,
      age: 0,
      life: 0.48,
      impacted: false,
    });
    this.spawnShockwave(cssX, cssY, true, true);
    this.spawnInkStamp(cssX, cssY + 12, true);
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
    this.spawnInkStamp(cssX, cssY + 8, true);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 130 + Math.random() * 180;
      this.particles.push({
        kind: 'dot',
        x: cssX,
        y: cssY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        gravity: 220,
        size: 3 + Math.random() * 3.5,
        rot: 0,
        vRot: 0,
        color: i % 3 === 0 ? '#FFE478' : (i % 3 === 1 ? '#221D1A' : '#C93B2B'),
        age: 0,
        life: 0.35 + Math.random() * 0.25,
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
      color: '#2E8B8B',
      core: '#D8FFFF',
      width: 14,
    });
    this.spawnShockwave(toX, toY, true, false);
    for (let i = 0; i < 16; i++) {
      this.emitBossEmbers(toX + (Math.random() * 36 - 18), toY + (Math.random() * 28 - 14), i % 2 === 0 ? '#64CBC7' : '#D8FFFF', 1, false);
    }
    this.triggerShake(4.5);
  }

  spawnCompanionBolt(fromX, fromY, toX, toY, role = 'melee') {
    if (this.companionBolts.length >= 16) return;
    const colorMap = {
      melee: '#F3E9D2',
      ranged: '#F2B705',
      magic: '#64CBC7',
      all: '#C93B2B',
    };
    this.companionBolts.push({
      x0: fromX,
      y0: fromY,
      x1: toX + (Math.random() * 34 - 17),
      y1: toY + (Math.random() * 30 - 15),
      color: colorMap[role] ?? '#F3E9D2',
      age: 0,
      life: 0.16,
    });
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
    const rate = themeIndex === 4 || themeIndex === 3 ? 0.36 : 0.72;
    const maxCount = themeIndex === 4 ? 18 : 12;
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

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].age += dt;
      if (this.slashes[i].age >= this.slashes[i].life) this.slashes.splice(i, 1);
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

    for (let i = this.eventBanners.length - 1; i >= 0; i--) {
      this.eventBanners[i].age += dt;
      if (this.eventBanners[i].age >= this.eventBanners[i].life) {
        this.eventBanners.splice(i, 1);
      }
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
      this.companionBolts[i].age += dt;
      if (this.companionBolts[i].age >= this.companionBolts[i].life) {
        this.companionBolts.splice(i, 1);
      }
    }
  }

  renderEventBanners(ctx, cssWidth, cssHeight, dpr) {
    if (this.eventBanners.length === 0) return;

    const toneMap = {
      gold: { bg: '#0D0D10', border: '#FFD000', shadow: '#E60023', title: '#FFD000', sub: '#FFFFFF' },
      crimson: { bg: '#E60023', border: '#FFD000', shadow: '#0D0D10', title: '#FFFFFF', sub: '#FFD000' },
      purple: { bg: '#201036', border: '#9B4DFF', shadow: '#E60023', title: '#FFD000', sub: '#FFFFFF' },
      cyan: { bg: '#0D0D10', border: '#00E5FF', shadow: '#E60023', title: '#00E5FF', sub: '#FFFFFF' },
    };

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < this.eventBanners.length; i++) {
      const b = this.eventBanners[i];
      const p = b.age / b.life;
      const inAlpha = p < 0.14 ? p / 0.14 : 1;
      const outAlpha = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
      const alpha = inAlpha * outAlpha;
      const rise = p * 14;
      const style = toneMap[b.tone] ?? toneMap.gold;

      const cx = cssWidth * 0.5;
      const cy = cssHeight * 0.16 + i * 42 - rise;
      const boxW = Math.min(cssWidth - 32, Math.max(166, b.title.length * 14 + 40));
      const boxH = b.subtitle ? 38 : 28;

      ctx.save();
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
      ctx.fillText(b.title, 0, b.subtitle ? -6 : 0);

      if (b.subtitle) {
        ctx.font = 'italic 800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = style.sub;
        ctx.fillText(b.subtitle, 0, 10);
      }
      ctx.restore();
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

    // 0. 战吼号令金色战鼓波纹
    for (const w of this.warCryWaves) {
      if (w.age < w.delay) continue;
      const p = Math.min(1, (w.age - w.delay) / w.life);
      const ease = 1 - Math.pow(1 - p, 2);
      const r = w.startR + (w.endR - w.startR) * ease;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.72;
      ctx.strokeStyle = '#F2B705';
      ctx.lineWidth = Math.max(2, 7 * (1 - p * 0.7));
      ctx.beginPath();
      ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FFE478';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w.x, w.y, r * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 0.5 伙伴协战流光弹道
    for (const b of this.companionBolts) {
      const p = b.age / b.life;
      const headT = Math.min(1, p * 1.4);
      const tailT = Math.max(0, headT - 0.55);
      const hx = b.x0 + (b.x1 - b.x0) * headT;
      const hy = b.y0 + (b.y1 - b.y0) * headT;
      const tx = b.x0 + (b.x1 - b.x0) * tailT;
      const ty = b.y0 + (b.y1 - b.y0) * tailT;
      ctx.save();
      ctx.globalAlpha = (1 - p * 0.85) * 0.9;
      ctx.strokeStyle = '#221D1A';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.restore();
    }

    // 1. 扩张水墨冲击波环（Shockwaves）
    for (const sw of this.shockwaves) {
      const p = sw.age / sw.life;
      const ease = 1 - Math.pow(1 - p, 3);
      const r = sw.startR + (sw.endR - sw.startR) * ease;
      const alpha = (1 - p) * 0.88;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#221D1A';
      ctx.lineWidth = sw.lineW * (1 - p * 0.5) + 2;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1.5, sw.lineW * (1 - p * 0.6));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 程序化波普红黑墨爆与漫画碎刃（避免使用包含人物插画的 ink_splash.png）
    for (const st of this.inkStamps) {
      const p = st.age / st.life;
      const alpha = (1 - p * p) * 0.88;
      const sc = st.scale * (0.65 + p * 0.55);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(st.x, st.y);
      ctx.scale(st.flip * sc, sc);

      ctx.beginPath();
      const rays = 10;
      for (let i = 0; i < rays * 2; i++) {
        const a = (Math.PI * 2 * i) / (rays * 2);
        const r = i % 2 === 0 ? (28 + (i % 4) * 5) : 10;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.72);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.72);
      }
      ctx.closePath();
      ctx.fillStyle = '#0D0D10';
      ctx.fill();
      ctx.strokeStyle = '#E60023';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + 0.25;
        const r = i % 2 === 0 ? 18 : 7;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.7);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.7);
      }
      ctx.closePath();
      ctx.fillStyle = '#E60023';
      ctx.fill();
      ctx.restore();
    }

    // 3. 波普斜切高对比刀光弧（红/曜黑/纯白/电金/电青/虚空紫）
    for (const s of this.slashes) {
      const p = s.age / s.life;
      const alpha = 1 - p * p;
      const sweepNow = s.sweep * Math.min(1, p * 2.4);
      const startAngle = s.angle - s.sweep * 0.5;
      const endAngle = startAngle + sweepNow * s.dir;

      let outerCol = 'rgba(230, 0, 35, 0.55)';
      let midCol = s.isCrit ? '#FFD000' : (s.isFever ? '#FFD000' : '#E60023');
      let coreCol = s.isCrit || s.isFever ? '#FFFFFF' : '#FFD000';
      if (s.style === 'fire') {
        outerCol = 'rgba(230, 0, 35, 0.65)';
        midCol = '#FF3D00';
        coreCol = '#FFD000';
      } else if (s.style === 'deadly') {
        outerCol = 'rgba(255, 208, 0, 0.68)';
        midCol = '#E60023';
        coreCol = '#FFFFFF';
      } else if (s.style === 'shadow') {
        outerCol = 'rgba(155, 77, 255, 0.62)';
        midCol = '#9B4DFF';
        coreCol = '#FFFFFF';
      } else if (s.style === 'heavenly') {
        outerCol = 'rgba(255, 208, 0, 0.75)';
        midCol = '#FFD000';
        coreCol = '#FFFFFF';
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x, s.y);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.6;
      this.drawTaperedCrescent(ctx, s.radius, startAngle, endAngle, s.thickness * 1.45, outerCol);
      ctx.restore();

      this.drawTaperedCrescent(ctx, s.radius, startAngle, endAngle, s.thickness * 0.92, '#0D0D10');
      this.drawTaperedCrescent(ctx, s.radius - 0.5, startAngle, endAngle, s.thickness * 0.6, midCol);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      this.drawTaperedCrescent(ctx, s.radius - 1, startAngle, endAngle, Math.max(2.4, s.thickness * 0.34), coreCol);
      ctx.restore();

      if (s.style === 'deadly') {
        const ax = Math.cos(startAngle) * s.radius;
        const ay = Math.sin(startAngle) * s.radius;
        const bx = Math.cos(endAngle) * s.radius;
        const by = Math.sin(endAngle) * s.radius;
        this.drawLightningArc(ctx, ax, ay, bx, by, '#FFD000', '#FFFFFF', 4, 7);
      }

      ctx.restore();
    }

    // 3.5 天降圣击：巨型光墨神剑破云劈落
    for (const sw of this.heavenlySwords) {
      const p = sw.age / sw.life;
      const dropP = Math.min(1, p / 0.32);
      const easeDrop = dropP * dropP;
      const fade = p > 0.45 ? Math.max(0, 1 - (p - 0.45) / 0.55) : 1;
      const tipY = -60 + (sw.targetY + 80) * easeDrop;

      ctx.save();
      ctx.globalAlpha = fade;

      // 光柱余晖
      const beamW = 54 * (1 - p * 0.45);
      const bg = ctx.createLinearGradient(sw.x - beamW, 0, sw.x + beamW, 0);
      bg.addColorStop(0, 'rgba(242, 183, 5, 0)');
      bg.addColorStop(0.5, 'rgba(255, 244, 178, 0.72)');
      bg.addColorStop(1, 'rgba(242, 183, 5, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(sw.x - beamW, 0, beamW * 2, tipY + 20);

      // 巨剑剑身与水墨描边
      ctx.translate(sw.x, tipY);
      ctx.fillStyle = '#221D1A';
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(-18, -22);
      ctx.lineTo(-14, -150);
      ctx.lineTo(14, -150);
      ctx.lineTo(18, -22);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFE478';
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(-12, -20);
      ctx.lineTo(-9, -146);
      ctx.lineTo(9, -146);
      ctx.lineTo(12, -20);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-3.5, -144, 7, 144);

      // 护手横锷
      ctx.fillStyle = '#221D1A';
      ctx.fillRect(-36, -158, 72, 14);
      ctx.fillStyle = '#F2B705';
      ctx.fillRect(-32, -155, 64, 8);
      ctx.fillStyle = '#C93B2B';
      ctx.fillRect(-6, -192, 12, 34);
      ctx.restore();
    }

    // 3.8 灵兽毛毛青蓝灵焰光束
    for (const bm of this.beams) {
      const p = bm.age / bm.life;
      const alpha = 1 - p * p;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#221D1A';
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

    // 4. 8/10 角漫画星芒爆点（Starburst）
    for (const sb of this.starbursts) {
      const p = sb.age / sb.life;
      const scale = p < 0.28 ? 0.55 + (p / 0.28) * 0.65 : 1.2 - (p - 0.28) * 0.4;
      const alpha = 1 - p * p;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sb.x, sb.y);
      ctx.rotate(sb.rot);
      ctx.scale(scale, scale);

      ctx.beginPath();
      const total = sb.spikes * 2;
      for (let i = 0; i < total; i++) {
        const r = i % 2 === 0 ? sb.outerR : sb.innerR;
        const a = (Math.PI * 2 * i) / total;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = sb.isCrit ? '#FFE478' : (sb.isFever ? '#FFF2A6' : '#FFFBF0');
      ctx.strokeStyle = sb.isCrit ? '#C93B2B' : '#F2B705';
      ctx.lineWidth = sb.isCrit ? 3.5 : 2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. 粒子（樱花瓣 / 墨点 / 火星 / 魔烟）
    for (const pt of this.particles) {
      const alpha = 1 - pt.age / pt.life;
      ctx.save();
      ctx.globalAlpha = pt.size >= 7 ? alpha * 0.36 : alpha;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      if (pt.kind === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size, pt.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * 0.5, 0, Math.PI * 2);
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

  drawTaperedCrescent(ctx, radius, a0, a1, maxWidth, color) {
    const steps = 16;
    const outer = [];
    const inner = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = a0 + (a1 - a0) * t;
      const w = Math.sin(t * Math.PI) * maxWidth;
      outer.push([Math.cos(a) * (radius + w * 0.5), Math.sin(a) * (radius + w * 0.5)]);
      inner.push([Math.cos(a) * (radius - w * 0.5), Math.sin(a) * (radius - w * 0.5)]);
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(outer[0][0], outer[0][1]);
    for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i][0], outer[i][1]);
    for (let i = inner.length - 1; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
    ctx.closePath();
    ctx.fill();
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
    this.eventBanners.length = 0;
    this.heavenlySwords.length = 0;
    this.warCryWaves.length = 0;
    this.beams.length = 0;
    this.companionBolts.length = 0;
    this.shakeMag = 0;
    this.shakeTime = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.critFlashTime = 0;
  }
}
