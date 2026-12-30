#!/usr/bin/env node
/**
 * 统一中段墙测算脚本（与浏览器 ?debug=1 共享 StageTelemetryRecorder 数据结构与真实战斗模块）
 *
 * 用法：
 *   node scripts/measure_wall.mjs
 *   node scripts/measure_wall.mjs --json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(REPO, 'config/game_config.json'), 'utf8'));

const { BigNumber } = await import(pathToFileURL(path.join(REPO, 'src/core/bigNumber.js')).href);
const formulas = await import(pathToFileURL(path.join(REPO, 'src/core/formulas.js')).href);
const stateMod = await import(pathToFileURL(path.join(REPO, 'src/core/state.js')).href);
const telemetryMod = await import(pathToFileURL(path.join(REPO, 'src/core/debugTelemetry.js')).href);
const skillsMod = await import(pathToFileURL(path.join(REPO, 'src/data/skills.js')).href);
const heroesMod = await import(pathToFileURL(path.join(REPO, 'src/data/heroes.js')).href);
const artifactsMod = await import(pathToFileURL(path.join(REPO, 'src/data/artifacts.js')).href);
const equipMod = await import(pathToFileURL(path.join(REPO, 'src/data/equipment.js')).href);
const talentsMod = await import(pathToFileURL(path.join(REPO, 'src/data/talents.js')).href);
const stagesMod = await import(pathToFileURL(path.join(REPO, 'src/data/stages.js')).href);

const data = {
  skills: skillsMod.mergeSkillsConfig(config.skills),
  heroes: heroesMod.mergeHeroesConfig(config.heroes),
  artifacts: artifactsMod.mergeArtifactsConfig(config.artifacts),
  talentPaths: talentsMod.mergeTalentsConfig(config.talents),
  themes: stagesMod.mergeStageThemesConfig(config.stage_themes),
};

const SEEDS = [101, 202, 303, 404, 505, 606, 707, 808, 909, 1010];
const PROFILES = [
  { id: 'casual_3.0tps', tps: 3.0, uptime: 0.75 },
  { id: 'active_3.5tps', tps: 3.5, uptime: 0.82 },
  { id: 'hold_auto_6.0tps', tps: 6.0, uptime: 0.85 },
  { id: 'burst_8.0tps', tps: 8.0, uptime: 0.95 },
];
const MAX_SIM_SEC = 1200; // 20 分钟实战模拟
const DT = 0.25;

function simulateProfileRun(seedInit, profile) {
  const st = stateMod.createInitialState(config);
  const tel = new telemetryMod.StageTelemetryRecorder(st.stage);
  const feverCfg = config.balance?.fever ?? {};
  const comboTarget = feverCfg.combo_target ?? 50;
  const comboDecayDelay = feverCfg.combo_decay_delay_sec ?? 1.2;
  const comboDecayPerSec = feverCfg.combo_decay_per_sec ?? 8;
  const activeIdleDelay = feverCfg.active_idle_delay_sec ?? 1.2;
  const activeIdleDecay = feverCfg.active_idle_decay_per_sec ?? 8.5;

  let seed = seedInit;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  st.monster = stagesMod.createMonsterForState(st, formulas.computeMultipliers(st, data, config), config, data.themes, rng);

  let tapAcc = 0;
  let fairyTimer = 75;
  let lastTapSec = 0;
  let farmSec = 0;
  let s4m = 0;
  let s10m = 0;
  let s15m = 0;
  let s20m = 0;
  let maxAfterGC = 0;

  function handleClears(res, mNow) {
    for (const cs of res.clearedStages ?? []) {
      const hiredCount = data.heroes.filter((h) => (st.heroes[h.id] ?? 0) > 0).length;
      tel.recordStageClear(cs, st.stage, tel.elapsedSec, {
        heroDps: formulas.getHeroTotalDps(st, data.heroes, mNow),
        swordmasterLevel: st.swordmasterLevel,
        hiredHeroes: hiredCount,
        goldEnd: st.gold.format('suffix', 1),
      });
      if (!st.pet.unlocked && cs >= (config.balance?.pet_fluffer?.unlock_stage ?? 3)) {
        st.pet.unlocked = true;
      }
      talentsMod.syncTalentPoints(st);
      while (st.talentPointsTotal > st.talentPointsSpent) {
        if (talentsMod.allocateTalent(st, 'sharp_edge', data.talentPaths).ok) continue;
        if (talentsMod.allocateTalent(st, 'wild_ink', data.talentPaths).ok) continue;
        if (talentsMod.allocateTalent(st, 'wealth_gather', data.talentPaths).ok) continue;
        break;
      }
      if (equipMod.shouldDropMajorBossEquipment(st, cs, rng)) {
        const drop = equipMod.rollStageMajorBossDrop(st, cs, rng);
        const cur = st.equipment[drop.slot];
        if (!cur || drop.score > cur.score) equipMod.equipItemAndSalvageOld(st, drop);
      }
    }
    if (res.enteredBoss) {
      tel.recordBossEnter(st.stage);
    }
  }

  for (let t = DT; t <= MAX_SIM_SEC + 1e-6; t += DT) {
    tel.tick(DT, st.stage);
    const humanActive = (t % 20) >= 20 * (1 - profile.uptime);
    const m = formulas.computeMultipliers(st, data, config);
    const feverDur = Math.max(0.1, m.feverDuration || 8);

    st.maxMana = m.manaMax;
    st.mana = Math.min(st.maxMana, st.mana + m.manaRegen * DT);

    // FEVER v3.7 宽限期与停手衰减
    const idleSec = Math.max(0, t - lastTapSec);
    if (st.fever.active) {
      const drain = idleSec <= activeIdleDelay ? (comboTarget / feverDur) : activeIdleDecay;
      st.fever.energy = Math.max(0, (st.fever.energy ?? comboTarget) - drain * DT);
      st.fever.charge = st.fever.energy / comboTarget;
      st.fever.remaining = st.fever.charge * feverDur;
      if (st.fever.energy <= 0.001) {
        st.fever.active = false;
        st.fever.energy = 0;
        st.fever.combo = 0;
        st.fever.charge = 0;
        st.fever.remaining = 0;
      }
    } else if ((st.fever.combo ?? 0) > 0 && idleSec > comboDecayDelay) {
      st.fever.combo = Math.max(0, st.fever.combo - comboDecayPerSec * DT);
      st.fever.charge = st.fever.combo / comboTarget;
    }

    for (const sk of data.skills) {
      const s = st.skills[sk.id];
      if (s.activeRemaining > 0) s.activeRemaining = Math.max(0, s.activeRemaining - DT);
      if (s.cooldownRemaining > 0) s.cooldownRemaining = Math.max(0, s.cooldownRemaining - DT);
    }

    // Boss 战放技能
    if (st.isBoss && st.bossTimer <= 29) {
      for (const id of ['fire_sword', 'war_cry', 'deadly_strike', 'heavenly_strike']) {
        const sk = data.skills.find((x) => x.id === id);
        const s = st.skills[id];
        if (!sk || !s || s.level <= 0 || s.activeRemaining > 0 || s.cooldownRemaining > 0) continue;
        const cost = formulas.getSkillManaCost(sk, m);
        if (st.mana >= cost) {
          st.mana -= cost;
          if (id === 'heavenly_strike') {
            s.cooldownRemaining = formulas.getSkillCooldownSeconds(sk, m);
            const hdmg = formulas.computeTapDamage(st, data, config, { mults: m, skillMult: m.heavenlyStrikeMult, rng }).damage;
            tel.recordDamage('activeSkill', hdmg, st.stage);
            const r = stagesMod.applyDamageWithSplash(st, hdmg, m, config, data.themes, { rng });
            if (r.killedCount > 0) st.gold = st.gold.add(r.totalGold);
            handleClears(r, m);
          } else {
            s.activeRemaining = formulas.getSkillDurationSeconds(sk, m);
          }
        }
      }
    }

    // 精灵金币奖励
    fairyTimer -= DT;
    if (fairyTimer <= 0) {
      fairyTimer = 75 / m.fairyRateBoost;
      if (rng() < 0.5) st.gold = st.gold.add(formulas.getMonsterGold(st.stage, 'fairy', m, config.balance));
    }

    // 玩家点击 / 长按连击
    if (humanActive) {
      tapAcc += profile.tps * DT;
      while (tapAcc >= 1) {
        tapAcc -= 1;
        lastTapSec = t;
        tel.recordTap(st.stage);
        if (!st.fever.active) {
          st.fever.combo = (st.fever.combo ?? 0) + 1;
          st.fever.charge = Math.min(1, st.fever.combo / comboTarget);
          if (st.fever.combo >= comboTarget) {
            st.fever.active = true;
            st.fever.energy = comboTarget;
            st.fever.combo = 0;
            st.fever.remaining = feverDur;
            st.fever.charge = 1;
          }
        }
        const hit = formulas.computeTapDamage(st, data, config, { mults: m, rng }).damage;
        tel.recordDamage('tap', hit, st.stage);
        const r = stagesMod.applyDamageWithSplash(st, hit, m, config, data.themes, { rng });
        if (r.killedCount > 0) st.gold = st.gold.add(r.totalGold);
        handleClears(r, m);

        if (st.pet.unlocked) {
          st.pet.tapCounter += 1;
          if (st.pet.tapCounter >= (config.balance?.pet_fluffer?.taps_per_trigger ?? 20)) {
            st.pet.tapCounter = 0;
            const pDmg = formulas.computePetFlufferDamage(st, data, config, m);
            tel.recordDamage('pet', pDmg, st.stage);
            const pr = stagesMod.applyDamageWithSplash(st, pDmg, m, config, data.themes, { rng });
            if (pr.killedCount > 0) st.gold = st.gold.add(pr.totalGold);
            handleClears(pr, m);
          }
        }
      }
    }

    // 伙伴自动攻击（含十绝技等效 1.18x 系数）
    const hDps = formulas.getHeroTotalDps(st, data.heroes, m);
    if (hDps.gt(0)) {
      let hDmg = hDps.mul(m.skillHeroSpeedMult).mul(1.18).mul(DT);
      if (st.isBoss) hDmg = hDmg.mul(m.bossDmgMult);
      tel.recordDamage('hero', hDmg, st.stage);
      const hr = stagesMod.applyDamageWithSplash(st, hDmg, m, config, data.themes, { rng });
      if (hr.killedCount > 0) st.gold = st.gold.add(hr.totalGold);
      handleClears(hr, m);
    }

    // Boss 超时与重挑战循环
    if (st.isBoss) {
      const bRes = stagesMod.tickBossTimer(st, DT, m, config, data.themes, rng);
      if (bRes.timedOut) {
        farmSec = 0;
        tel.recordBossFail(st.stage, tel.elapsedSec);
      }
    } else if (st.bossFailed) {
      farmSec += DT;
      if (farmSec >= 25 && st.mana >= 55) {
        stagesMod.retryStageBoss(st, m, config, data.themes, rng);
        tel.recordBossEnter(st.stage);
        farmSec = 0;
      }
    }

    // 每 5s 购置一次升级
    if (Math.abs(t % 5) < 0.01) {
      for (let buys = 0; buys < 12; buys++) {
        let bought = false;
        const sc = formulas.getSwordmasterUpgradeCost(st.swordmasterLevel, 'x1', st.gold, config);
        if (sc.canAfford) {
          st.gold = st.gold.sub(sc.cost);
          st.swordmasterLevel += 1;
          skillsMod.syncSkillUnlocks(st, data.skills);
          bought = true;
        }
        for (const h of data.heroes) {
          const lv = st.heroes[h.id] ?? 0;
          const hc = formulas.getHeroUpgradeCost(h.base_cost, lv, 'x1', st.gold, config.balance.hero_cost_growth);
          if (hc.canAfford) {
            st.gold = st.gold.sub(hc.cost);
            st.heroes[h.id] = lv + 1;
            bought = true;
          }
          if (st.heroes[h.id] > 0) {
            const stc = formulas.getHeroStarUpgradeCost(h, st.heroStars[h.id] ?? 0, st.stage);
            if (!stc.isMaxed && st.gold.gte(stc.cost)) {
              st.gold = st.gold.sub(stc.cost);
              st.heroStars[h.id] = stc.nextStar;
              bought = true;
            }
          }
        }
        for (const slot of ['weapon', 'head', 'charm']) {
          if (st.equipment[slot]) {
            const ec = equipMod.getEquipmentEnhanceCost(st.equipment[slot], st.stage);
            if (!ec.isMaxed && st.gold.gte(ec.cost)) {
              equipMod.enhanceEquippedItem(st, slot, st.stage);
              bought = true;
            }
          }
        }
        for (const sk of data.skills) {
          const lv = st.skills[sk.id]?.level ?? 0;
          if (lv > 0) {
            const c = formulas.getSkillUpgradeCost(sk, lv, st.stage);
            if (st.gold.gte(c)) {
              st.gold = st.gold.sub(c);
              st.skills[sk.id].level += 1;
              bought = true;
            }
          }
        }
        if (!bought) break;
      }
      const nextSm = formulas.getSwordmasterUpgradeCost(st.swordmasterLevel, 'x1', st.gold, config).cost;
      maxAfterGC = Math.max(maxAfterGC, st.gold.div(nextSm).toNumber());
    }

    if (Math.abs(t - 240) < 0.01) s4m = st.stage;
    if (Math.abs(t - 600) < 0.01) s10m = st.stage;
    if (Math.abs(t - 900) < 0.01) s15m = st.stage;
    if (Math.abs(t - 1200) < 0.01) s20m = st.stage;
  }

  return {
    s4m,
    s10m,
    s15m,
    s20m,
    maxAfterGC,
    summary: tel.getSummary(),
  };
}

function bandAvgDur(runs, minS, maxS) {
  const vals = [];
  for (const r of runs) {
    for (const row of r.summary.stages) {
      if (row.stage >= minS && row.stage <= maxS && row.clearedAtSec !== null) {
        vals.push(row.durationSec);
      }
    }
  }
  if (vals.length === 0) return null;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
}

function median(arr) {
  if (arr.length === 0) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

const results = PROFILES.map((profile) => {
  const runs = SEEDS.map((seed) => simulateProfileRun(seed, profile));
  const avg = (fn) => Number((runs.reduce((a, r) => a + fn(r), 0) / runs.length).toFixed(1));
  const wallStages = runs.map((r) => r.summary.firstWallStage).filter((x) => x !== null);
  const wallMins = runs.map((r) => r.summary.firstWallMin).filter((x) => x !== null);
  const overall = {
    tapPct: avg((r) => r.summary.overallDpsBreakdown.tapPct),
    companionTotalPct: avg((r) => r.summary.overallDpsBreakdown.companionTotalPct),
    petPct: avg((r) => r.summary.overallDpsBreakdown.petPct),
    activeSkillPct: avg((r) => r.summary.overallDpsBreakdown.activeSkillPct),
  };
  return {
    profile: profile.id,
    tps: profile.tps,
    uptime: profile.uptime,
    seeds: SEEDS.length,
    stages: {
      m4: avg((r) => r.s4m),
      m10: avg((r) => r.s10m),
      m15: avg((r) => r.s15m),
      m20: avg((r) => r.s20m),
    },
    firstWall: {
      hitCount: wallStages.length,
      medianStage: median(wallStages),
      minStage: wallStages.length ? Math.min(...wallStages) : null,
      maxStage: wallStages.length ? Math.max(...wallStages) : null,
      medianMin: median(wallMins),
    },
    avgBossFails: avg((r) => r.summary.totalBossFails),
    worstGoldOverCost: Number(Math.max(...runs.map((r) => r.maxAfterGC)).toFixed(2)),
    overallDpsBreakdown: overall,
    avgSecPerStageBand: {
      'S1-10': bandAvgDur(runs, 1, 10),
      'S11-25': bandAvgDur(runs, 11, 25),
      'S26-30': bandAvgDur(runs, 26, 30),
      'S31-35': bandAvgDur(runs, 31, 35),
      'S36-40': bandAvgDur(runs, 36, 40),
    },
  };
});

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ schema: 'tap_mythos_telemetry_v37', results }, null, 2));
} else {
  console.log('=== Tap Mythos v3.7 统一中段墙测算报告 (10 seeds × 20 min) ===');
  for (const r of results) {
    const fw = r.firstWall;
    const wallStr = fw.hitCount > 0
      ? `S${fw.medianStage}@${fw.medianMin}m (S${fw.minStage}-S${fw.maxStage}, ${fw.hitCount}/10)`
      : '未撞墙(0/10)';
    console.log(
      `\n[${r.profile}] tps=${r.tps} uptime=${Math.round(r.uptime * 100)}%\n` +
      `  进度: 4m=S${r.stages.m4} | 10m=S${r.stages.m10} | 15m=S${r.stages.m15} | 20m=S${r.stages.m20}\n` +
      `  首墙: ${wallStr} | 20m均败=${r.avgBossFails}次 | 最差G/C=${r.worstGoldOverCost}x\n` +
      `  伤害: 点按=${r.overallDpsBreakdown.tapPct}% 伙伴=${r.overallDpsBreakdown.companionTotalPct}% 灵兽=${r.overallDpsBreakdown.petPct}% 技能=${r.overallDpsBreakdown.activeSkillPct}%\n` +
      `  每关均时(s): S1-10=${r.avgSecPerStageBand['S1-10'] ?? '-'} | S11-25=${r.avgSecPerStageBand['S11-25'] ?? '-'} | S26-30=${r.avgSecPerStageBand['S26-30'] ?? '-'} | S31-35=${r.avgSecPerStageBand['S31-35'] ?? '-'} | S36-40=${r.avgSecPerStageBand['S36-40'] ?? '-'}`
    );
  }
}
