import { GameStore } from './core/state.js';
import { BigNumber, formatBigNumber } from './core/bigNumber.js';
import {
  computeMultipliers,
  computeTapDamage,
  computePetFlufferDamage,
  getSwordmasterUpgradeCost,
  getSkillUpgradeCost,
  getSkillDurationSeconds,
  getSkillCooldownSeconds,
  getHeroUpgradeCost,
  getHeroTotalDps,
  getMonsterGold,
  getPrestigeRelics,
  getPrestigeStartStage,
  computeOfflineRewards,
} from './core/formulas.js';
import { mergeSkillsConfig, syncSkillUnlocks } from './data/skills.js';
import { mergeHeroesConfig } from './data/heroes.js';
import { mergeArtifactsConfig, drawRandomArtifact, upgradeOwnedArtifact } from './data/artifacts.js';
import {
  rollEquipmentDrop,
  shouldDropMajorBossEquipment,
  equipItemAndSalvageOld,
  salvageEquipmentItem,
} from './data/equipment.js';
import { mergeTalentsConfig, syncTalentPoints, allocateTalent, respecTalents } from './data/talents.js';
import {
  mergeStageThemesConfig,
  getStageTheme,
  createMonsterForState,
  applyDamageWithSplash,
  tickBossTimer,
  retryStageBoss,
  performPrestige,
  scheduleNextFairyDelay,
  resolveFairyReward,
} from './data/stages.js';
import { preloadAllAssets } from './canvas/spriteFactory.js';
import { BattleRenderer } from './canvas/renderer.js';
import { VFXManager } from './canvas/vfx.js';
import { SynthAudio } from './audio/synthAudio.js';
import { HUDController } from './ui/hud.js';
import { PanelsController } from './ui/panels.js';

async function loadGameConfig() {
  try {
    const resp = await fetch('./config/game_config.json');
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.json();
  } catch (err) {
    console.warn('未能加载 config/game_config.json，使用内置默认配置：', err);
    return null;
  }
}

async function bootstrap() {
  const [config] = await Promise.all([loadGameConfig(), preloadAllAssets()]);
  const splash = document.getElementById('boot-splash');
  if (splash) {
    splash.classList.add('is-leaving');
    setTimeout(() => splash.classList.add('hidden'), 260);
  }

  const data = {
    skills: mergeSkillsConfig(config?.skills),
    heroes: mergeHeroesConfig(config?.heroes),
    artifacts: mergeArtifactsConfig(config?.artifacts),
    talentPaths: mergeTalentsConfig(config?.talents),
    themes: mergeStageThemesConfig(config?.stage_themes),
  };

  const store = new GameStore(config, data);
  const loadInfo = store.loadFromStorage();
  const initialState = store.getState();
  const initialMults = computeMultipliers(initialState, data, config);
  if (!loadInfo.loaded) {
    initialState.monster = createMonsterForState(initialState, initialMults, config, data.themes, () => 0.99);
  }
  initialState.fairy.nextSpawnIn = scheduleNextFairyDelay(config, initialMults);

  const audio = new SynthAudio();
  audio.setMuted(Boolean(initialState.settings?.muted));
  let pendingOfflineReward = null;
  if (loadInfo.loaded && loadInfo.offlineSeconds >= 60) {
    pendingOfflineReward = computeOfflineRewards(initialState, loadInfo.offlineSeconds, data, config);
  }
  const vfx = new VFXManager();
  const canvas = document.getElementById('battle-canvas');
  const overlayCanvas = document.getElementById('fx-overlay-canvas');
  const appFrame = document.getElementById('app-frame');
  const goldIconEl = document.getElementById('icon-coin');

  const renderer = new BattleRenderer(canvas, overlayCanvas, store, data.themes, vfx);

  function getGoldTargetPoint() {
    const frameRect = appFrame.getBoundingClientRect();
    if (!goldIconEl) {
      return { x: frameRect.width - 54, y: 24, frameRect };
    }
    const iconRect = goldIconEl.getBoundingClientRect();
    return {
      x: iconRect.left - frameRect.left + iconRect.width * 0.5,
      y: iconRect.top - frameRect.top + iconRect.height * 0.5,
      frameRect,
    };
  }

  function spawnGoldCoins(goldAmount) {
    if (BigNumber.from(goldAmount).lte(0)) return;
    const { x: targetX, y: targetY, frameRect } = getGoldTargetPoint();
    const titanScreen = renderer.getTitanScreenPoint(frameRect);
    const groundY = renderer.getCliffGroundY(frameRect);
    vfx.spawnCoinFountain(titanScreen.x, titanScreen.y, groundY, targetX, targetY, goldAmount, (chunk) => {
      if (!chunk.isZero()) {
        const st = store.getState();
        st.gold = st.gold.add(chunk);
        hud.pulseGold();
        audio.playCoin();
        store.notify('gold');
      }
    });
  }

  const maxTps = config?.meta?.max_taps_per_second ?? 25;
  const feverCfg = config?.balance?.fever ?? {};
  const feverMinTps = feverCfg.charge_min_tps ?? 6;
  const skillById = new Map(data.skills.map((s) => [s.id, s]));
  const heroById = new Map(data.heroes.map((h) => [h.id, h]));
  const heroRoleById = new Map(data.heroes.map((h) => [h.id, h.role]));
  const petUnlockStage = config?.balance?.pet_fluffer?.unlock_stage ?? 3;
  const petTapsReq = config?.balance?.pet_fluffer?.taps_per_trigger ?? 20;

  const hud = new HUDController(store, data.skills, data.themes, audio, {
    onRetryBoss() {
      const state = store.getState();
      if (!state.bossFailed) return;
      const mults = computeMultipliers(state, data, config);
      const res = retryStageBoss(state, mults, config, data.themes);
      renderer.triggerMonsterEntrance(true);
      vfx.spawnEventBanner(
        res.isMajorBoss ? '巨神降临！再战' : '头目再临！',
        `限时 ${state.bossMaxTimer}s 斩杀 ${state.monster.name}`,
        res.isMajorBoss ? 'purple' : 'crimson',
        1.8
      );
      store.notify('stage');
    },
    onCastSkill(skillId) {
      castSkill(skillId);
    },
    onEquipDrop() {
      const state = store.getState();
      const drop = state.pendingEquipmentDrop;
      if (!drop) return;
      state.pendingEquipmentDrop = null;
      const { replaced, salvagedRelics } = equipItemAndSalvageOld(state, drop);
      audio.unlock();
      audio.playUpgrade();
      const msg = replaced
        ? `已换上[${drop.rarityLabel}]${drop.name}，旧装分解 +${salvagedRelics} 圣物`
        : `已穿戴[${drop.rarityLabel}]${drop.name}`;
      hud.showToast(msg, 2400);
      vfx.spawnEventBanner(`换装 · ${drop.name}`, drop.summaryText, drop.rarity === 'legendary' ? 'gold' : 'purple', 2.0);
      store.notify('equipment');
    },
    onSalvageEquipment() {
      const state = store.getState();
      const drop = state.pendingEquipmentDrop;
      if (!drop) return;
      state.pendingEquipmentDrop = null;
      const gain = salvageEquipmentItem(state, drop);
      audio.unlock();
      audio.playCoin();
      hud.showToast(`已分解 ${drop.name}，获得 +${gain} 圣物`);
      store.notify('equipment');
    },
    onConfirmPrestige() {
      const state = store.getState();
      const res = performPrestige(state, data, config);
      if (!res.ok) {
        hud.showToast('当前尚未达到转生条件');
        return;
      }
      audio.unlock();
      audio.playArtifactDraw();
      vfx.clear();
      renderer.triggerMonsterEntrance(false);
      vfx.spawnEventBanner(
        `轮回转生 · 第 ${res.prestigeCount} 世`,
        `结算 +${formatBigNumber(res.relicsGain, state.settings.numberFormat)} 圣物 · 自第 ${res.startStage} 关启程`,
        'purple',
        2.6
      );
      hud.showToast(`轮回成功！获得 +${formatBigNumber(res.relicsGain, state.settings.numberFormat)} 圣物`, 2600);
      lastThemeIndex = getStageTheme(state.stage, data.themes).index;
      store.notify('prestige');
    },
    onAfterImport() {
      const st = store.getState();
      audio.setMuted(Boolean(st.settings?.muted));
      lastThemeIndex = getStageTheme(st.stage, data.themes).index;
      vfx.clear();
    },
    onConfirmReset() {
      store.resetProgress();
      const st = store.getState();
      audio.setMuted(Boolean(st.settings?.muted));
      lastThemeIndex = getStageTheme(st.stage, data.themes).index;
      vfx.clear();
      renderer.triggerMonsterEntrance(false);
    },
    onClaimOffline() {
      if (!pendingOfflineReward) return;
      const rw = pendingOfflineReward;
      pendingOfflineReward = null;
      const st = store.getState();
      st.gold = st.gold.add(rw.goldEarned);
      if (rw.stagesPushed > 0) {
        st.stage = Math.max(st.stage, rw.newStage);
        if (st.stage > st.highestStage) st.highestStage = st.stage;
        st.wave = 1;
        st.isBoss = false;
        st.bossFailed = false;
        const m = computeMultipliers(st, data, config);
        st.monster = createMonsterForState(st, m, config, data.themes);
        lastThemeIndex = getStageTheme(st.stage, data.themes).index;
      }
      spawnGoldCoins(rw.goldEarned);
      audio.unlock();
      audio.playUpgrade();
      hud.showToast(`已领取离线收益 +${formatBigNumber(rw.goldEarned, st.settings.numberFormat)} 金币`, 2400);
      store.saveToStorage();
      store.notify('stage');
    },
  });

  function openEquipDropModal() {
    const state = store.getState();
    const drop = state.pendingEquipmentDrop;
    if (!drop) return;
    hud.openEquipmentModal(drop, state.equipment?.[drop.slot] ?? null);
  }

  function openPrestigeModal() {
    const state = store.getState();
    const unlockStage = config?.balance?.prestige_unlock_stage ?? 15;
    const mults = computeMultipliers(state, data, config);
    const pendingRelics = getPrestigeRelics(state.stage, unlockStage, mults.relicMult);
    const startStage = getPrestigeStartStage(state.highestStage, state.talents?.shrink_earth ?? 0);
    hud.openPrestigeModal(pendingRelics, startStage, state.stage, state.highestStage, state.settings.numberFormat);
  }

  const panels = new PanelsController(store, data, hud, {
    onUpgradeSwordmaster() {
      const state = store.getState();
      const buyInfo = getSwordmasterUpgradeCost(state.swordmasterLevel, state.ui.buyMode, state.gold);
      if (!buyInfo.canAfford) return;
      state.gold = state.gold.sub(buyInfo.cost);
      if (state.gold.isNegative()) state.gold = BigNumber.ZERO;
      state.swordmasterLevel += buyInfo.levels;
      const newlyUnlocked = syncSkillUnlocks(state, data.skills);
      audio.unlock();
      audio.playUpgrade();
      for (const sk of newlyUnlocked) {
        vfx.spawnEventBanner(`习得神技 · ${sk.name}！`, sk.desc, 'gold', 2.0);
        hud.showToast(`已解锁主动技能「${sk.name}」`);
      }
      store.notify('upgrade');
    },
    onUpgradeSkill(skillId) {
      const state = store.getState();
      const skill = skillById.get(skillId);
      const skState = state.skills?.[skillId];
      if (!skill || !skState || skState.level <= 0) return;
      const cost = getSkillUpgradeCost(skill, skState.level);
      if (state.gold.lt(cost)) return;
      state.gold = state.gold.sub(cost);
      skState.level += 1;
      audio.unlock();
      audio.playUpgrade();
      hud.showToast(`「${skill.name}」升至 Lv.${skState.level}（效果 +${(skState.level - 1) * 20}%）`);
      store.notify('upgrade');
    },
    onUpgradeHero(heroId) {
      const state = store.getState();
      const hero = heroById.get(Number(heroId));
      if (!hero) return;
      const growth = config?.balance?.hero_cost_growth ?? 1.15;
      const prevLv = state.heroes[hero.id] ?? 0;
      const buyInfo = getHeroUpgradeCost(hero.base_cost, prevLv, state.ui.buyMode, state.gold, growth);
      if (!buyInfo.canAfford) return;
      state.gold = state.gold.sub(buyInfo.cost);
      if (state.gold.isNegative()) state.gold = BigNumber.ZERO;
      const nextLv = prevLv + buyInfo.levels;
      state.heroes[hero.id] = nextLv;
      audio.unlock();
      audio.playUpgrade();
      if (prevLv === 0) {
        vfx.spawnEventBanner(`伙伴加入 · ${hero.name}！`, '已登崖半圆协战', 'cyan', 1.8);
      } else {
        for (const ms of [25, 50, 100, 200]) {
          if (prevLv < ms && nextLv >= ms && hero.milestones?.[String(ms)]) {
            vfx.spawnEventBanner(`${hero.name} · Lv.${ms} 突破！`, '强力被动效果已激活', 'gold', 2.0);
          }
        }
      }
      store.notify('upgrade');
    },
    onDrawArtifact() {
      const state = store.getState();
      const res = drawRandomArtifact(state, data.artifacts);
      if (!res.ok) {
        hud.showToast(res.reason === 'all_owned' ? '已集齐全部 12 件神器' : '圣物不足');
        return;
      }
      audio.unlock();
      audio.playArtifactDraw();
      vfx.spawnEventBanner(`获得神器 · ${res.artifact.name}！`, res.artifact.desc, 'purple', 2.3);
      hud.showToast(`抽中神器「${res.artifact.name}」！`, 2200);
      store.notify('artifact');
    },
    onUpgradeArtifact(artifactId) {
      const state = store.getState();
      const def = data.artifacts.find((a) => a.id === artifactId);
      if (!def) return;
      const res = upgradeOwnedArtifact(state, def, state.ui.buyMode);
      if (!res.ok) {
        hud.showToast(res.reason === 'maxed' ? '该神器已达等级上限' : '圣物不足');
        return;
      }
      audio.unlock();
      audio.playUpgrade();
      hud.showToast(`「${def.name}」升至 Lv.${res.newLevel}`);
      store.notify('artifact');
    },
    onOpenEquipDrop: openEquipDropModal,
    onOpenPrestige: openPrestigeModal,
    onAllocateTalent(nodeId) {
      const state = store.getState();
      const res = allocateTalent(state, nodeId, data.talentPaths);
      if (!res.ok) {
        const msgMap = {
          no_points: '可用天赋点不足（每首通 10 关获 1 点）',
          prereq: '请先点亮上一层前置天赋',
          maxed: '该天赋已满级',
        };
        hud.showToast(msgMap[res.reason] ?? '无法加点');
        return;
      }
      audio.unlock();
      audio.playUpgrade();
      hud.showToast(`「${res.node.name}」升至 Lv.${res.newLevel}/${res.node.maxLevel}`);
      store.notify('talent');
    },
    onRespecTalents() {
      const state = store.getState();
      const res = respecTalents(state);
      if (!res.ok) return;
      audio.unlock();
      audio.playClick();
      hud.showToast(`已免费洗点，返还 ${res.refunded} 点天赋点`);
      store.notify('talent');
    },
  });

  // 高频点击与定时器更新时跳过底部列表 DOM 重建；金币入账仅原地刷新可买状态
  const SAVE_REASONS = new Set(['prestige', 'artifact', 'equipment', 'talent', 'upgrade', 'mute', 'format', 'stage', 'fairy']);
  store.subscribe((state, reason) => {
    hud.render(state);
    if (reason === 'gold') {
      panels.syncAffordability(state);
    } else if (reason !== 'tap' && reason !== 'fever' && reason !== 'tick') {
      panels.render(state);
    }
    if (SAVE_REASONS.has(reason)) {
      store.saveToStorage();
    }
  });

  if (pendingOfflineReward) {
    hud.openOfflineModal(pendingOfflineReward, initialState.settings.numberFormat);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      store.saveToStorage();
    }
  });
  window.addEventListener('beforeunload', () => {
    store.saveToStorage();
  });

  let lastThemeIndex = getStageTheme(store.getState().stage, data.themes).index;

  function pruneTapTimestamps(timestamps, nowMs) {
    const cutoff = nowMs - 1000;
    while (timestamps.length > 0 && timestamps[0] < cutoff) {
      timestamps.shift();
    }
  }

  function applyStrikeResult(state, res, titanCenter, fmt) {
    if (res.killedCount <= 0) return;

    vfx.spawnDeathBurst(titanCenter.x, titanCenter.y);
    spawnGoldCoins(res.totalGold);

    const clearedList = res.clearedStages ?? [];

    // 灵兽毛毛：通关第 3 关自动解锁随行
    if (!state.pet.unlocked && clearedList.some((s) => s >= petUnlockStage)) {
      state.pet.unlocked = true;
      vfx.spawnEventBanner('灵兽·毛毛加入战场！', '每累计 20 次点击喷射青蓝灵焰', 'cyan', 2.4);
      hud.showToast('随行白狐「灵兽毛毛」已解锁！');
    }

    // 天赋点：每首通 10 关获 1 点
    const gainedTP = syncTalentPoints(state);
    if (gainedTP > 0) {
      vfx.spawnEventBanner(`获得天赋点 +${gainedTP}！`, '打开「天赋」页签点亮流派', 'gold', 2.4);
      hud.showToast(`恭喜首通突破！获得 +${gainedTP} 点天赋点`);
    }

    // 画卷主题切换提示（每 10 关自动轮换背景与怪物色板）
    const nextTheme = getStageTheme(state.stage, data.themes);
    if (nextTheme.index !== lastThemeIndex) {
      lastThemeIndex = nextTheme.index;
      vfx.spawnEventBanner(`踏入新画卷 · ${nextTheme.name}`, `${nextTheme.palette_hint} · 关底「${nextTheme.boss_name}」`, 'purple', 2.4);
    }

    // 逢 5/0 关大 Boss 装备球掉落（首次必掉，后续 35%）
    for (const cs of clearedList) {
      if (shouldDropMajorBossEquipment(state, cs)) {
        if (state.pendingEquipmentDrop) {
          salvageEquipmentItem(state, state.pendingEquipmentDrop);
        }
        const drop = rollEquipmentDrop(cs);
        state.pendingEquipmentDrop = drop;
        vfx.spawnEventBanner(
          `掉落战利品 · [${drop.rarityLabel}]`,
          `点击画布发光装备球拾取 ${drop.name}`,
          drop.rarity === 'legendary' ? 'gold' : 'purple',
          2.5
        );
      }
    }

    // 特殊事件反馈横幅
    if (res.splashedCount > 0) {
      vfx.spawnEventBanner(`溢出溅射 · ${res.killedCount} 连斩！`, `斩破 +${res.splashedCount} 只后续妖魔`, 'gold', 1.5);
    }
    if (res.killedTypes.includes('chesterson')) {
      vfx.spawnEventBanner('吞金宝箱妖击破！', `暴富 +${formatBigNumber(res.totalGold, fmt)} 金币 (×10)`, 'gold', 1.9);
    }
    if (res.manaRestored > 0) {
      hud.pulseMana();
      vfx.spawnEventBanner('聚灵水鬼击破！', `恢复 +${res.manaRestored} MP 灵力`, 'cyan', 1.7);
    }
    if (res.portarJump > 0) {
      vfx.spawnEventBanner(`鸟居传送 · 跃升 +${res.portarJump} 关！`, `抵达第 ${state.stage} 关`, 'purple', 2.0);
    }
    if (res.stageCleared) {
      vfx.spawnEventBanner(`第 ${res.clearedStage} 关突破！`, `踏入第 ${state.stage} 关`, 'gold', 1.65);
    }
    if (res.enteredBoss) {
      vfx.spawnEventBanner(
        res.isMajorBoss ? '巨神降临！×10 血量' : '头目降临！限时 30s',
        res.newMonster.name,
        res.isMajorBoss ? 'purple' : 'crimson',
        1.85
      );
      if (res.isMajorBoss) {
        hud.triggerCutIn('MAJOR BOSS!', res.newMonster.name, 'oni', 'purple', 950);
      }
      renderer.triggerMonsterEntrance(true);
    } else {
      renderer.triggerMonsterEntrance(state.monster?.behavior === 'colossus');
    }
  }

  function checkMonsterPhaseTransitions(state, titanCenter) {
    const m = state.monster;
    if (!m || !m.maxHp || m.maxHp.isZero()) return false;
    const hpRatio = Math.max(0, Math.min(1, m.hp.div(m.maxHp).toNumber()));
    let changed = false;

    // 半血破碎六边形能量护盾
    if (m.hasShield && !m.shieldBroken && hpRatio <= 0.50) {
      m.shieldBroken = true;
      changed = true;
      if (typeof vfx.spawnShieldBreak === 'function') {
        vfx.spawnShieldBreak(titanCenter.x, titanCenter.y);
      }
      vfx.spawnDamageText(0.5, 0.28, '破盾!', true, false, {
        color: '#00E5FF',
        tag: 'SHIELD BREAK',
        sizeMult: 1.06,
      });
    }

    // 三人护卫 / 双生编队随血量逐一炸飞退场
    if (Array.isArray(m.escorts) && m.escorts.length > 0) {
      for (const es of m.escorts) {
        if (es.alive && hpRatio <= es.threshold) {
          es.alive = false;
          changed = true;
          if (typeof vfx.spawnEscortBurst === 'function') {
            vfx.spawnEscortBurst(titanCenter.x + (es.offsetX ?? 0), titanCenter.y + 30, es.burstColor ?? '#E60023');
          }
          vfx.triggerShake(3);
        }
      }
    }

    // Boss / 巨神 35% 血量以下进入二阶段狂暴
    if ((m.type === 'boss' || m.type === 'major_boss') && !m.enraged && hpRatio <= 0.35) {
      m.enraged = true;
      changed = true;
      vfx.spawnShockwave(titanCenter.x, titanCenter.y, true, false);
      if (typeof vfx.spawnImpactFrame === 'function') {
        vfx.spawnImpactFrame(titanCenter.x, titanCenter.y, true);
      }
      vfx.spawnEventBanner('头目狂暴！', `${m.name} 进入二阶段`, 'crimson', 1.45);
    }
    return changed;
  }

  function triggerPetFlufferBlast(state, mults, fmt) {
    const titanCenter = renderer.getTitanCssCenter();
    const petPt = renderer.getPetCssPoint();
    const dmg = computePetFlufferDamage(state, data, config, mults);

    audio.playSpiritFlame();
    renderer.triggerPetBlast();
    renderer.triggerMonsterHit(1);
    vfx.spawnSpiritFlameBeam(petPt.x, petPt.y - 12, titanCenter.x, titanCenter.y);
    vfx.spawnDamageText(0.54, 0.36, formatBigNumber(dmg, fmt), true, false, {
      color: '#64CBC7',
      tag: '灵焰!',
      sizeMult: 1.08,
    });
    const res = applyDamageWithSplash(state, dmg, mults, config, data.themes, { allowBossSplash: false });
    if (res.killedCount > 0) {
      applyStrikeResult(state, res, titanCenter, fmt);
    } else {
      checkMonsterPhaseTransitions(state, titanCenter);
    }
    if (res.stageCleared || res.enteredBoss || res.portarJump > 0) {
      store.notify('stage');
    }
  }

  function executeStrike(normX, normY, options = {}) {
    const state = store.getState();
    const mults = computeMultipliers(state, data, config);
    const fmt = state.settings.numberFormat;

    const titanCenter = renderer.getTitanCssCenter();
    const hitX = titanCenter.x + (normX - 0.5) * 115;
    const hitY = titanCenter.y + (normY - 0.44) * 95;

    const { damage, isCrit, isDeadlyCrit } = computeTapDamage(state, data, config, {
      mults,
      skillMult: options.skillMult ?? 1,
    });
    const isFever = Boolean(state.fever.active);
    const fireActive = (state.skills?.fire_sword?.activeRemaining ?? 0) > 0;
    const slashStyle = options.slashStyle ?? (isDeadlyCrit ? 'deadly' : (fireActive ? 'fire' : 'normal'));

    const strikeInfo = renderer.triggerSwordmasterLunge({
      fromClone: options.slashStyle === 'shadow',
      isCrit,
      isDeadlyCrit,
      forcePattern: options.slashStyle === 'heavenly' ? 'heavenly' : null,
    });
    const slashDir = strikeInfo.dir;
    renderer.triggerMonsterHit(slashDir);
    vfx.spawnSlash(hitX, hitY, isCrit || isDeadlyCrit, isFever, slashDir, slashStyle, strikeInfo);
    if (isDeadlyCrit) {
      vfx.spawnDeadlyBurst(hitX, hitY);
    } else {
      vfx.spawnStarburst(hitX, hitY, isCrit, isFever);
    }
    vfx.spawnHitParticles(hitX, hitY, isCrit || isDeadlyCrit, isFever, strikeInfo.pattern);
    if (isCrit || isDeadlyCrit || strikeInfo.isFinisher) {
      vfx.spawnShockwave(hitX, hitY, true, false);
      vfx.spawnInkStamp(hitX, hitY + 14, true, slashDir);
      vfx.triggerCritFlash();
      if (typeof vfx.spawnImpactFrame === 'function') {
        vfx.spawnImpactFrame(hitX, hitY, isDeadlyCrit || strikeInfo.isFinisher);
      }
    }

    const label = isDeadlyCrit ? formatBigNumber(damage, fmt) : formatBigNumber(damage, fmt);
    vfx.spawnDamageText(
      normX,
      Math.min(0.62, normY),
      label,
      isCrit || isDeadlyCrit,
      isFever,
      isDeadlyCrit ? { color: '#FFE478', tag: '致命一击!', sizeMult: 1.18 } : (options.tag ? { tag: options.tag, color: '#FFE478', sizeMult: 1.22 } : null)
    );
    vfx.triggerShake(options.slashStyle === 'heavenly' ? 8 : (strikeInfo.isFinisher ? 6.5 : (isCrit || isDeadlyCrit ? 6 : 1.8)));
    if (!options.silent) {
      if (isDeadlyCrit) audio.playDeadlyCrit(isFever);
      else audio.playTap(isCrit, isFever);
    }

    // 点金之手：每次点击额外掉落铜钱
    if (options.manualOrClone && (state.skills?.hand_of_midas?.activeRemaining ?? 0) > 0) {
      const tapGold = getMonsterGold(state.stage, 'normal', mults, config?.balance).mul(mults.midasTapGoldRatio).ceil();
      if (tapGold.gt(0)) {
        state.gold = state.gold.add(tapGold);
        hud.pulseGold();
        vfx.emitBossEmbers(hitX, hitY, '#FFE478', 2, false);
      }
    }

    const prevStage = state.stage;
    const res = applyDamageWithSplash(state, damage, mults, config, data.themes, {
      allowBossSplash: Boolean(options.allowBossSplash),
    });
    if (res.killedCount > 0) {
      applyStrikeResult(state, res, titanCenter, fmt);
    } else {
      checkMonsterPhaseTransitions(state, titanCenter);
    }

    // 灵兽毛毛蓄能（玩家手动点击累计 20 次）
    if (options.countForPet && state.pet.unlocked) {
      state.pet.tapCounter += 1;
      if (state.pet.tapCounter >= petTapsReq) {
        state.pet.tapCounter = 0;
        triggerPetFlufferBlast(state, mults, fmt);
      }
    }

    const reason = res.stageCleared || res.portarJump > 0 || res.enteredBoss || state.stage !== prevStage ? 'stage' : 'tap';
    store.notify(reason);
  }

  function castSkill(skillId) {
    const state = store.getState();
    const skill = skillById.get(skillId);
    if (!skill) return;
    const skState = state.skills[skillId];
    const unlocked = state.swordmasterLevel >= skill.unlock_level || (skState?.level ?? 0) > 0;
    if (!unlocked) {
      hud.showToast(`「${skill.name}」需浪人剑圣 Lv.${skill.unlock_level} 解锁`);
      return;
    }
    if (skState.activeRemaining > 0) {
      hud.showToast(`「${skill.name}」持续生效中`);
      return;
    }
    if (skState.cooldownRemaining > 0) {
      hud.showToast(`「${skill.name}」冷却中 (${Math.ceil(skState.cooldownRemaining)}s)`);
      return;
    }
    if (state.mana < skill.mana_cost) {
      hud.showToast(`灵力不足（需 ${skill.mana_cost} MP）`);
      return;
    }

    audio.unlock();
    audio.playSkillCast(skill.id);
    const mults = computeMultipliers(state, data, config);
    state.mana = Math.max(0, state.mana - skill.mana_cost);
    const cd = getSkillCooldownSeconds(skill, mults);

    if (skill.id === 'heavenly_strike') {
      const tc = renderer.getTitanCssCenter();
      skState.cooldownTotal = cd;
      skState.cooldownRemaining = cd;
      vfx.spawnHeavenlySword(tc.x, tc.y);
      vfx.spawnEventBanner('天降圣击！', `伤害 ×${Math.round(mults.heavenlyStrikeMult)} 破空斩落`, 'gold', 1.7);
      hud.triggerCutIn('天降圣击!', `伤害 ×${Math.round(mults.heavenlyStrikeMult)}`, skill.iconKey, 'gold', 820);
      executeStrike(0.5, 0.42, {
        skillMult: mults.heavenlyStrikeMult,
        allowBossSplash: mults.canSplashThroughBoss,
        slashStyle: 'heavenly',
        tag: '圣击!',
      });
      return;
    }

    const dur = getSkillDurationSeconds(skill, mults);
    skState.activeTotal = dur;
    skState.activeRemaining = dur;
    skState.fromFairy = false;

    if (skill.id === 'war_cry') {
      vfx.spawnWarCryWave(renderer.cssWidth, renderer.cssHeight);
      vfx.spawnEventBanner('战吼号令！', `伙伴攻速×2 · 伤害提升 (${Math.round(dur)}s)`, 'gold', 1.7);
      hud.triggerCutIn('战吼号令!', 'ALLIES OVERDRIVE', skill.iconKey, 'gold', 780);
    } else if (skill.id === 'fire_sword') {
      vfx.spawnEventBanner('烈焰之刃！', `点击伤害暴涨 (${Math.round(dur)}s)`, 'crimson', 1.6);
      hud.triggerCutIn('烈焰之刃!', 'BLAZING SLASH', skill.iconKey, 'crimson', 780);
    } else if (skill.id === 'hand_of_midas') {
      vfx.spawnEventBanner('点金之手！', `刀刀爆金币 · 击杀×4 (${Math.round(dur)}s)`, 'gold', 1.6);
      hud.triggerCutIn('点金之手!', 'GOLD RUSH ×4', skill.iconKey, 'gold', 780);
    } else if (skill.id === 'deadly_strike') {
      vfx.spawnEventBanner('致命一击！', `触发二次暴击概率开启 (${Math.round(dur)}s)`, 'purple', 1.6);
      hud.triggerCutIn('致命一击!', 'DEADLY CRIT!', skill.iconKey, 'crimson', 780);
    } else if (skill.id === 'shadow_clone') {
      vfx.spawnEventBanner('暗影分身！', `8 次/秒自动斩击 (${Math.round(dur)}s)`, 'purple', 1.6);
      hud.triggerCutIn('暗影分身!', 'SHADOW CLONE', skill.iconKey, 'purple', 780);
    }
    store.notify('tick');
  }

  function catchFairy() {
    const state = store.getState();
    const mults = computeMultipliers(state, data, config);
    const fmt = state.settings.numberFormat;

    vfx.spawnStarburst(state.fairy.x, state.fairy.y, true, true);
    vfx.spawnShockwave(state.fairy.x, state.fairy.y, true, false);
    state.fairy.active = false;
    state.fairy.nextSpawnIn = scheduleNextFairyDelay(config, mults);

    const reward = resolveFairyReward(state, mults, data, config);
    if (reward.type === 'gold') {
      spawnGoldCoins(reward.amount);
      hud.showFairyPopup('祥瑞赐福 · 天降横财', `获得 +${formatBigNumber(reward.amount, fmt)} 金币 (×25)`);
      vfx.spawnEventBanner('祥瑞精灵赐福！', `+${formatBigNumber(reward.amount, fmt)} 金币`, 'gold', 1.8);
    } else if (reward.skill) {
      const sk = reward.skill;
      if (sk.id === 'heavenly_strike') {
        const tc = renderer.getTitanCssCenter();
        vfx.spawnHeavenlySword(tc.x, tc.y);
        hud.showFairyPopup('祥瑞赐福 · 免费神技', `自动释放「${sk.name}」(×${Math.round(mults.heavenlyStrikeMult)})`);
        vfx.spawnEventBanner(`免费释放 · ${sk.name}！`, '巨剑破空斩击', 'cyan', 1.9);
        executeStrike(0.5, 0.42, {
          skillMult: mults.heavenlyStrikeMult,
          allowBossSplash: mults.canSplashThroughBoss,
          slashStyle: 'heavenly',
          tag: '圣击!',
        });
      } else {
        const dur = getSkillDurationSeconds(sk, mults);
        if (state.skills[sk.id]) {
          state.skills[sk.id].activeTotal = dur;
          state.skills[sk.id].activeRemaining = dur;
          state.skills[sk.id].fromFairy = true;
        }
        if (sk.id === 'war_cry') {
          vfx.spawnWarCryWave(renderer.cssWidth, renderer.cssHeight);
        }
        hud.showFairyPopup('祥瑞赐福 · 免费神技', `激活「${sk.name}」${Math.round(dur)}s`);
        vfx.spawnEventBanner(`免费激活 · ${sk.name}！`, `持续 ${Math.round(dur)} 秒`, 'purple', 1.9);
      }
    }
    store.notify('fairy');
  }

  function handleBattleTap(event) {
    const state = store.getState();
    const nowMs = performance.now();

    const rect = canvas.getBoundingClientRect();
    const cssX = event.clientX - rect.left;
    const cssY = event.clientY - rect.top;

    // 优先判定点击祥瑞精灵
    if (renderer.hitTestFairy(cssX, cssY)) {
      audio.unlock();
      catchFairy();
      return;
    }

    // 判定点击地面发光装备球
    if (renderer.hitTestEquipmentOrb(cssX, cssY)) {
      audio.unlock();
      openEquipDropModal();
      return;
    }

    pruneTapTimestamps(state.fever.recentTapTimestamps, nowMs);
    if (state.fever.recentTapTimestamps.length >= maxTps) {
      return;
    }

    audio.unlock();
    state.fever.recentTapTimestamps.push(nowMs);
    state.fever.lastTapTime = nowMs;
    state.stats.totalTaps += 1;
    if (!state.ui.hasTapped) {
      state.ui.hasTapped = true;
    }

    const normX = rect.width > 0 ? Math.max(0.1, Math.min(0.9, cssX / rect.width)) : 0.5;
    const normY = rect.height > 0 ? Math.max(0.1, Math.min(0.85, cssY / rect.height)) : 0.43;
    executeStrike(normX, normY, { countForPet: true, manualOrClone: true });
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    handleBattleTap(event);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // 主循环：驱动狂热条、Boss 30s 倒计时、被动回蓝、祥瑞精灵、主动技能冷却/暗影分身、伙伴 DPS 自动攻击
  let lastTime = performance.now();
  let lastHudSync = 0;
  let shadowCloneAcc = 0;
  let foxAutoTapAcc = 0;
  let heroAttackAcc = 0;
  let heroAttackCursor = 0;
  let heroDmgShowAcc = 0;

  let lastAutoSave = performance.now();

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    const state = store.getState();
    const mults = computeMultipliers(state, data, config);
    state.maxMana = mults.manaMax;
    state.manaRegen = mults.manaRegen;

    // 0. 灵狐附体天赋：灵兽毛毛每秒自动点击 3 次
    if (state.pet?.unlocked && (state.talents?.fox_spirit ?? 0) > 0) {
      foxAutoTapAcc += dt;
      if (foxAutoTapAcc >= 1 / 3) {
        foxAutoTapAcc -= 1 / 3;
        executeStrike(0.5 + (Math.random() * 0.1 - 0.05), 0.42 + (Math.random() * 0.08 - 0.04), {
          countForPet: true,
          manualOrClone: true,
          silent: true,
        });
      }
    }

    // 1. 被动回蓝
    let hudDirty = false;
    const prevManaInt = Math.floor(state.mana);
    state.mana = Math.min(state.maxMana, state.mana + state.manaRegen * dt);
    if (Math.floor(state.mana) !== prevManaInt) hudDirty = true;

    // 2. 狂热连击条（Fever）
    const fever = state.fever;
    const prevCharge = fever.charge;
    const prevActive = fever.active;
    pruneTapTimestamps(fever.recentTapTimestamps, now);
    const tps = fever.recentTapTimestamps.length;

    if (fever.active) {
      fever.remaining = Math.max(0, fever.remaining - dt);
      fever.charge = mults.feverDuration > 0 ? fever.remaining / mults.feverDuration : 0;
      if (fever.remaining <= 0) {
        fever.active = false;
        fever.charge = 0;
      }
    } else if (tps >= feverMinTps) {
      const chargeRate = 0.24 + Math.min(10, tps - feverMinTps) * 0.03;
      fever.charge = Math.min(1, fever.charge + chargeRate * dt);
      if (fever.charge >= 1) {
        fever.active = true;
        fever.remaining = mults.feverDuration;
        vfx.triggerShake(3);
        vfx.spawnEventBanner('狂热连击燃起！', `伤害×${mults.feverTapMult} · 暴击+30%`, 'gold', 1.4);
        hud.triggerCutIn('FEVER!', `DAMAGE ×${mults.feverTapMult} · CRIT +30%`, 'swordmaster', 'gold', 760);
      }
    } else if (fever.charge > 0 && now - fever.lastTapTime > 350) {
      fever.charge = Math.max(0, fever.charge - 0.14 * dt);
    }
    if (prevActive !== fever.active || Math.abs(prevCharge - fever.charge) > 0.004) {
      hudDirty = true;
    }

    // 3. 主动技能持续时间与冷却扇形（含暗影分身 8/s 自动挥砍）
    for (const [id, skState] of Object.entries(state.skills)) {
      if (skState.activeRemaining > 0) {
        const beforeSec = Math.ceil(skState.activeRemaining);
        skState.activeRemaining = Math.max(0, skState.activeRemaining - dt);
        if (Math.ceil(skState.activeRemaining) !== beforeSec) hudDirty = true;

        if (id === 'shadow_clone' && skState.activeRemaining > 0) {
          shadowCloneAcc += dt;
          if (shadowCloneAcc >= 0.125) {
            shadowCloneAcc -= 0.125;
            executeStrike(0.46 + Math.random() * 0.08, 0.4 + Math.random() * 0.08, {
              skillMult: mults.shadowCloneMult,
              slashStyle: 'shadow',
              manualOrClone: true,
              silent: true,
            });
          }
        }

        if (skState.activeRemaining <= 0) {
          skState.activeRemaining = 0;
          if (!skState.fromFairy) {
            const skDef = skillById.get(id);
            const cd = getSkillCooldownSeconds(skDef, mults);
            skState.cooldownTotal = cd;
            skState.cooldownRemaining = cd;
          }
          skState.fromFairy = false;
          hudDirty = true;
        }
      } else if (skState.cooldownRemaining > 0) {
        const beforeSec = Math.ceil(skState.cooldownRemaining);
        skState.cooldownRemaining = Math.max(0, skState.cooldownRemaining - dt);
        if (Math.ceil(skState.cooldownRemaining) !== beforeSec || skState.cooldownRemaining === 0) {
          hudDirty = true;
        }
      }
    }

    // 4. 伙伴自动协战攻击（攻速受战吼号令 ×2 加成，全员轮番出击）
    const totalHeroDps = getHeroTotalDps(state, data.heroes, mults.heroDpsMult);
    if (totalHeroDps.gt(0)) {
      heroAttackAcc += dt * mults.skillHeroSpeedMult;
      heroDmgShowAcc += dt;
      if (heroAttackAcc >= 0.25) {
        const interval = 0.25;
        heroAttackAcc -= interval;
        let dmg = totalHeroDps.mul(interval);
        if (state.isBoss) dmg = dmg.mul(mults.bossDmgMult);
        const hiredIds = data.heroes.filter((h) => (state.heroes[h.id] ?? 0) > 0).map((h) => h.id);
        const wave = [];
        const pickCount = Math.min(4, hiredIds.length);
        for (let k = 0; k < pickCount; k++) {
          wave.push(hiredIds[(heroAttackCursor + k) % hiredIds.length]);
        }
        if (hiredIds.length > 0) {
          heroAttackCursor = (heroAttackCursor + pickCount) % hiredIds.length;
        }
        renderer.triggerHeroAttack(wave, heroRoleById);
        const titanCenter = renderer.getTitanCssCenter();
        const res = applyDamageWithSplash(state, dmg, mults, config, data.themes, { allowBossSplash: false });
        if (res.killedCount > 0) {
          applyStrikeResult(state, res, titanCenter, state.settings.numberFormat);
          store.notify(res.stageCleared || res.enteredBoss || res.portarJump > 0 ? 'stage' : 'tap');
        } else {
          checkMonsterPhaseTransitions(state, titanCenter);
          if (heroDmgShowAcc >= 0.65) {
            heroDmgShowAcc = 0;
            vfx.spawnDamageText(0.5 + (Math.random() * 0.14 - 0.07), 0.34, formatBigNumber(dmg, state.settings.numberFormat), false, false, {
              color: '#AEEAE8',
              sizeMult: 0.78,
            });
          }
          hudDirty = true;
        }
      }
    }

    // 5. Boss 30s 倒计时（超时退回刷怪 + 脉冲「再战头目」）
    if (state.isBoss) {
      const beforeSec = Math.ceil(state.bossTimer);
      const bossRes = tickBossTimer(state, dt, mults, config, data.themes);
      if (bossRes.timedOut) {
        vfx.spawnEventBanner('挑战超时 · 退回刷金', '点击左上角「再战头目」重开', 'crimson', 2.2);
        renderer.triggerMonsterEntrance(false);
        store.notify('stage');
      } else if (Math.ceil(state.bossTimer) !== beforeSec) {
        hudDirty = true;
      }
    }

    // 6. 祥瑞精灵定时飞行（每 60–90 秒横穿空中 1 次）
    const fairy = state.fairy;
    if (fairy.active) {
      fairy.age += dt;
      fairy.x += fairy.vx * dt;
      fairy.y = fairy.baseY + Math.sin(fairy.age * 3.2) * 14;
      if (fairy.x > renderer.cssWidth + 40 || fairy.age >= fairy.duration) {
        fairy.active = false;
        fairy.nextSpawnIn = scheduleNextFairyDelay(config, mults);
      }
    } else {
      fairy.nextSpawnIn -= dt;
      if (fairy.nextSpawnIn <= 0) {
        fairy.active = true;
        fairy.age = 0;
        fairy.baseY = Math.max(58, renderer.cssHeight * 0.22);
        fairy.y = fairy.baseY;
        fairy.x = -28;
        fairy.vx = (renderer.cssWidth + 70) / fairy.duration;
        vfx.spawnEventBanner('祥瑞精灵现世！', '快点击空中精灵领取赐福', 'cyan', 1.8);
      }
    }

    if (now - lastAutoSave >= 10000) {
      lastAutoSave = now;
      store.saveToStorage();
    }

    if (hudDirty && now - lastHudSync >= 50) {
      lastHudSync = now;
      store.notify('tick');
    }

    vfx.update(dt);
    renderer.render(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

bootstrap();
