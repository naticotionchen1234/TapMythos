import { BigNumber } from './bigNumber.js';

/**
 * 仅当 URL 查询参数包含 ?debug=1 时启用遥测记录器与浮层面板（普通玩家零开销）
 */
export function isDebugModeEnabled(search = '') {
  try {
    const raw = search || (typeof location !== 'undefined' ? location.search : '');
    if (!raw) return false;
    const params = new URLSearchParams(raw);
    return params.get('debug') === '1';
  } catch {
    return false;
  }
}

function createEmptyDamageBucket() {
  return {
    tap: BigNumber.ZERO,
    hero: BigNumber.ZERO,
    heroSkill: BigNumber.ZERO,
    pet: BigNumber.ZERO,
    activeSkill: BigNumber.ZERO,
    total: BigNumber.ZERO,
  };
}

function addDamageToBucket(bucket, source, amountBN) {
  const bn = BigNumber.from(amountBN);
  if (bn.lte(0)) return;
  const key =
    source === 'hero' || source === 'heroSkill' || source === 'pet' || source === 'activeSkill'
      ? source
      : 'tap';
  bucket[key] = bucket[key].add(bn);
  bucket.total = bucket.total.add(bn);
}

function toSharePct(part, total) {
  if (!total || total.lte(0)) return 0;
  const val = part.div(total).toNumber() * 100;
  return Number.isFinite(val) ? Number(val.toFixed(1)) : 0;
}

/**
 * 关卡级遥测记录器（浏览器 ?debug=1 面板与 scripts/measure_wall.mjs 共用同一套数据结构）
 */
export class StageTelemetryRecorder {
  constructor(initialStage = 1) {
    this.reset(initialStage);
  }

  reset(initialStage = 1) {
    const st = Math.max(1, Math.floor(Number(initialStage) || 1));
    this.elapsedSec = 0;
    this.currentStage = st;
    this.firstWallStage = null;
    this.firstWallSec = null;
    this.totalBossFails = 0;
    this.overallDmg = createEmptyDamageBucket();
    this.stageMap = new Map();
    this._ensureStage(st);
  }

  _ensureStage(stageNum) {
    const s = Math.max(1, Math.floor(Number(stageNum) || this.currentStage || 1));
    let rec = this.stageMap.get(s);
    if (!rec) {
      rec = {
        stage: s,
        enteredAtSec: Number(this.elapsedSec.toFixed(2)),
        clearedAtSec: null,
        durationSec: 0,
        bossAttempts: 0,
        bossFails: 0,
        taps: 0,
        dmg: createEmptyDamageBucket(),
        snapshotDps: {
          tapDps: 0,
          heroDps: 0,
          heroShareTheoryPct: 0,
        },
        swordmasterLevel: 1,
        hiredHeroes: 0,
        goldEnd: '0',
      };
      this.stageMap.set(s, rec);
    }
    return rec;
  }

  tick(dt, stageNum = this.currentStage) {
    const safeDt = Math.max(0, Number(dt) || 0);
    this.elapsedSec += safeDt;
    const s = Math.max(1, Math.floor(Number(stageNum) || this.currentStage));
    this.currentStage = s;
    const rec = this._ensureStage(s);
    rec.durationSec += safeDt;
  }

  recordTap(stageNum = this.currentStage) {
    const rec = this._ensureStage(stageNum);
    rec.taps += 1;
  }

  recordDamage(source, damageBN, stageNum = this.currentStage) {
    const rec = this._ensureStage(stageNum);
    addDamageToBucket(rec.dmg, source, damageBN);
    addDamageToBucket(this.overallDmg, source, damageBN);
  }

  recordBossEnter(stageNum = this.currentStage) {
    const rec = this._ensureStage(stageNum);
    rec.bossAttempts += 1;
  }

  recordBossFail(stageNum = this.currentStage, elapsedSec = this.elapsedSec) {
    const rec = this._ensureStage(stageNum);
    rec.bossFails += 1;
    this.totalBossFails += 1;
    if (this.firstWallStage === null) {
      this.firstWallStage = rec.stage;
      this.firstWallSec = Math.max(0, Number(elapsedSec) || this.elapsedSec);
    }
  }

  recordSnapshot(stageNum = this.currentStage, snapshot = null) {
    if (!snapshot) return;
    const rec = this._ensureStage(stageNum);
    if (snapshot.tapDps !== undefined || snapshot.heroDps !== undefined) {
      const tapDpsNum = BigNumber.from(snapshot.tapDps ?? 0).toNumber();
      const heroDpsNum = BigNumber.from(snapshot.heroDps ?? 0).toNumber();
      const sum = tapDpsNum + heroDpsNum;
      rec.snapshotDps = {
        tapDps: Number.isFinite(tapDpsNum) ? Number(tapDpsNum.toFixed(1)) : 0,
        heroDps: Number.isFinite(heroDpsNum) ? Number(heroDpsNum.toFixed(1)) : 0,
        heroShareTheoryPct: sum > 0 ? Number(((heroDpsNum / sum) * 100).toFixed(1)) : 0,
      };
    }
    if (snapshot.swordmasterLevel !== undefined) {
      rec.swordmasterLevel = Math.max(1, Math.floor(Number(snapshot.swordmasterLevel) || 1));
    }
    if (snapshot.hiredHeroes !== undefined) {
      rec.hiredHeroes = Math.max(0, Math.floor(Number(snapshot.hiredHeroes) || 0));
    }
    if (snapshot.goldEnd !== undefined) {
      rec.goldEnd = String(snapshot.goldEnd);
    }
  }

  recordStageClear(clearedStage, nextStage, elapsedSec = this.elapsedSec, snapshot = null) {
    const rec = this._ensureStage(clearedStage);
    rec.clearedAtSec = Number((Number(elapsedSec) || this.elapsedSec).toFixed(2));
    if (snapshot) {
      this.recordSnapshot(clearedStage, snapshot);
    }
    const nxt = Math.max(1, Math.floor(Number(nextStage) || (clearedStage + 1)));
    this.currentStage = nxt;
    this._ensureStage(nxt);
  }

  getStageRows() {
    const rows = [];
    const sorted = Array.from(this.stageMap.values()).sort((a, b) => a.stage - b.stage);
    for (const rec of sorted) {
      const total = rec.dmg.total;
      const companionTotal = rec.dmg.hero.add(rec.dmg.heroSkill);
      rows.push({
        stage: rec.stage,
        enteredAtSec: Number(rec.enteredAtSec.toFixed(1)),
        clearedAtSec: rec.clearedAtSec === null ? null : Number(rec.clearedAtSec.toFixed(1)),
        durationSec: Number(rec.durationSec.toFixed(1)),
        bossAttempts: rec.bossAttempts,
        bossFails: rec.bossFails,
        taps: rec.taps,
        dpsBreakdown: {
          tapDmg: rec.dmg.tap.format('suffix', 1),
          heroDmg: rec.dmg.hero.format('suffix', 1),
          heroSkillDmg: rec.dmg.heroSkill.format('suffix', 1),
          petDmg: rec.dmg.pet.format('suffix', 1),
          activeSkillDmg: rec.dmg.activeSkill.format('suffix', 1),
          totalDmg: total.format('suffix', 1),
          tapSharePct: toSharePct(rec.dmg.tap, total),
          heroSharePct: toSharePct(companionTotal, total),
          petSharePct: toSharePct(rec.dmg.pet, total),
          activeSkillSharePct: toSharePct(rec.dmg.activeSkill, total),
        },
        snapshotDps: { ...rec.snapshotDps },
        swordmasterLevel: rec.swordmasterLevel,
        hiredHeroes: rec.hiredHeroes,
        goldEnd: rec.goldEnd,
      });
    }
    return rows;
  }

  getSummary() {
    const total = this.overallDmg.total;
    const companionTotal = this.overallDmg.hero.add(this.overallDmg.heroSkill);
    return {
      elapsedSec: Number(this.elapsedSec.toFixed(1)),
      elapsedMin: Number((this.elapsedSec / 60).toFixed(2)),
      currentStage: this.currentStage,
      firstWallStage: this.firstWallStage,
      firstWallMin: this.firstWallSec === null ? null : Number((this.firstWallSec / 60).toFixed(2)),
      totalBossFails: this.totalBossFails,
      overallDpsBreakdown: {
        tapPct: toSharePct(this.overallDmg.tap, total),
        heroPct: toSharePct(this.overallDmg.hero, total),
        heroSkillPct: toSharePct(this.overallDmg.heroSkill, total),
        companionTotalPct: toSharePct(companionTotal, total),
        petPct: toSharePct(this.overallDmg.pet, total),
        activeSkillPct: toSharePct(this.overallDmg.activeSkill, total),
      },
      stages: this.getStageRows(),
    };
  }

  exportJSON() {
    return JSON.stringify(this.getSummary(), null, 2);
  }
}
