import { GameStore } from './core/state.js';
import { BigNumber, formatBigNumber } from './core/bigNumber.js';
import {
  computeMultipliers,
  computeTapDamage,
  computePetFlufferDamage,
  getSwordmasterUpgradeCost,
  getSkillUpgradeCost,
  getSkillManaCost,
  getSkillDurationSeconds,
  getSkillCooldownSeconds,
  getHeroUpgradeCost,
  getHeroStarUpgradeCost,
  getHeroSingleEffectiveDps,
  getHeroTotalDps,
  getMonsterGold,
  computePrestigePreview,
  computeOfflineRewards,
} from './core/formulas.js';
import { mergeSkillsConfig, syncSkillUnlocks } from './data/skills.js';
import { mergeHeroesConfig, MAX_HERO_STAR } from './data/heroes.js';
import { mergeArtifactsConfig, drawRandomArtifact, upgradeOwnedArtifact } from './data/artifacts.js';
import {
  rollStageMajorBossDrop,
  shouldDropMajorBossEquipment,
  equipItemAndSalvageOld,
  salvageEquipmentItem,
  enhanceEquippedItem,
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
  await renderer.init();
  window.__TAP_MYTHOS_ENGINE__ = {
    version: '3.6',
    get backend() { return renderer.renderBackend; },
    get activeParticles() { return vfx.particles.length + vfx.ambientPetals.length; },
    get activeDissolves() { return renderer.pixi ? renderer.pixi.getActiveDeathGhostCount() : 0; },
  };

  const stageShell = document.getElementById('stage-shell');
  function syncViewportStage() {
    const vv = window.visualViewport;
    const vw = Math.round(vv ? vv.width : (window.innerWidth || document.documentElement.clientWidth || 375));
    const vh = Math.round(vv ? vv.height : (window.innerHeight || document.documentElement.clientHeight || 740));
    const root = document.documentElement;
    root.style.setProperty('--app-vw', `${vw}px`);
    root.style.setProperty('--app-vh', `${vh}px`);
    let padTop = 0;
    let padBot = 0;
    let padLeft = 0;
    let padRight = 0;
    if (stageShell) {
      const cs = window.getComputedStyle(stageShell);
      padTop = parseFloat(cs.paddingTop) || 0;
      padBot = parseFloat(cs.paddingBottom) || 0;
      padLeft = parseFloat(cs.paddingLeft) || 0;
      padRight = parseFloat(cs.paddingRight) || 0;
    }
    const isDesktop = vw > vh && vw >= 640;
    const padX = isDesktop ? 24 : 0;
    const padY = isDesktop ? 16 : 0;
    const availW = Math.max(240, vw - padLeft - padRight - padX);
    const availH = Math.max(320, vh - padTop - padBot - padY);
    const logicalW = 375;
    const logicalH = isDesktop
      ? 780
      : Math.max(680, Math.min(834, Math.round((availH / availW) * logicalW)));
    const scale = Math.min(availW / logicalW, availH / logicalH);
    root.style.setProperty('--stage-w', `${logicalW}px`);
    root.style.setProperty('--stage-h', `${logicalH}px`);
    root.style.setProperty('--stage-scale', scale.toFixed(4));
    if (stageShell) stageShell.classList.toggle('is-desktop-frame', isDesktop);
    renderer.resize();
  }
  syncViewportStage();

  function getGoldTargetPoint() {
    const frameRect = appFrame.getBoundingClientRect();
    const frameW = appFrame.clientWidth || 375;
    const frameH = appFrame.clientHeight || 740;
    const scaleX = frameRect.width > 0 ? frameRect.width / frameW : 1;
    const scaleY = frameRect.height > 0 ? frameRect.height / frameH : 1;
    if (!goldIconEl) {
      return { x: frameW - 54, y: 24, frameRect, scaleX, scaleY };
    }
    const iconRect = goldIconEl.getBoundingClientRect();
    return {
      x: (iconRect.left - frameRect.left + iconRect.width * 0.5) / scaleX,
      y: (iconRect.top - frameRect.top + iconRect.height * 0.5) / scaleY,
      frameRect,
      scaleX,
      scaleY,
    };
  }

  function syncTutorialProgress(state) {
    if ((state.ui?.tutorialStep ?? 3) !== 0) return;
    const smCost = getSwordmasterUpgradeCost(state.swordmasterLevel, 'x1', state.gold, config);
    if ((state.stats?.totalTaps ?? 0) >= 1 && state.gold.gte(smCost.cost)) {
      state.ui.tutorialStep = 1;
      store.saveToStorage();
      hud.renderTutorial?.(state);
    }
  }

  function spawnGoldCoins(goldAmount) {
    if (BigNumber.from(goldAmount).lte(0)) return;
    const { x: targetX, y: targetY, frameRect, scaleX, scaleY } = getGoldTargetPoint();
    const titanScreen = renderer.getTitanScreenPoint(frameRect, scaleX, scaleY);
    const groundY = renderer.getCliffGroundY(frameRect, scaleY);
    vfx.spawnCoinFountain(titanScreen.x, titanScreen.y, groundY, targetX, targetY, goldAmount, (chunk) => {
      if (!chunk.isZero()) {
        const st = store.getState();
        st.gold = st.gold.add(chunk);
        syncTutorialProgress(st);
        hud.pulseGold();
        audio.playCoin();
        store.notify('gold');
      }
    });
  }

  const maxTps = config?.meta?.max_taps_per_second ?? 25;
  const feverCfg = config?.balance?.fever ?? {};
  const feverComboTarget = feverCfg.combo_target ?? 50;
  const feverDecayDelayMs = (feverCfg.combo_decay_delay_sec ?? 2.5) * 1000;
  const feverDecayPerSec = feverCfg.combo_decay_per_sec ?? 8;
  const skillById = new Map(data.skills.map((s) => [s.id, s]));
  const heroById = new Map(data.heroes.map((h) => [h.id, h]));
  const heroRoleById = new Map(data.heroes.map((h) => [h.id, h.role]));
  const petUnlockStage = config?.balance?.pet_fluffer?.unlock_stage ?? 3;
  const petTapsReq = config?.balance?.pet_fluffer?.taps_per_trigger ?? 20;
  const heroSkillTimers = new Map();

  const hud = new HUDController(store, data.skills, data.themes, audio, {
    onSkipTutorial() {
      const state = store.getState();
      if ((state.ui?.tutorialStep ?? 3) >= 3) return;
      state.ui.tutorialStep = 3;
      store.saveToStorage();
      hud.showToast('已跳过新手引导，尽情斩妖除魔', 1800);
      store.notify('tutorial');
    },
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
      renderer.clearTransient?.();
      hud.clearCutIn?.();
      heroSkillTimers.clear();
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
      renderer.clearTransient?.();
      hud.clearCutIn?.();
      heroSkillTimers.clear();
    },
    onConfirmReset() {
      store.resetProgress();
      const st = store.getState();
      audio.setMuted(Boolean(st.settings?.muted));
      lastThemeIndex = getStageTheme(st.stage, data.themes).index;
      vfx.clear();
      renderer.clearTransient?.();
      hud.clearCutIn?.();
      heroSkillTimers.clear();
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
        st.isMajorBoss = false;
        st.bossFailed = false;
        const m = computeMultipliers(st, data, config);
        st.monster = createMonsterForState(st, m, config, data.themes);
        lastThemeIndex = getStageTheme(st.stage, data.themes).index;
        vfx.clearBossBanners?.();
        hud.clearCutIn?.();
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
    const preview = computePrestigePreview(state, data, config);
    hud.openPrestigeModal(preview, state.settings.numberFormat);
  }

  const panels = new PanelsController(store, data, hud, {
    onUpgradeSwordmaster() {
      const state = store.getState();
      const buyInfo = getSwordmasterUpgradeCost(state.swordmasterLevel, state.ui.buyMode, state.gold, config);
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
      if ((state.ui?.tutorialStep ?? 3) <= 1) {
        state.ui.tutorialStep = 2;
        hud.showToast('太棒了！连点满 50 击触发 FEVER 狂热！', 2200);
      }
      store.notify('upgrade');
    },
    onUpgradeSkill(skillId) {
      const state = store.getState();
      const skill = skillById.get(skillId);
      const skState = state.skills?.[skillId];
      if (!skill || !skState || skState.level <= 0) return;
      const cost = getSkillUpgradeCost(skill, skState.level, state.stage);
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
      const growth = config?.balance?.hero_cost_growth ?? 1.28;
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
        vfx.spawnEventBanner(`伙伴加入 · ${hero.name}！`, `已登崖协战 · 绝技「${hero.skill?.name ?? '协击'}」`, 'cyan', 1.8);
      } else {
        for (const ms of [25, 50, 100, 200]) {
          if (prevLv < ms && nextLv >= ms && hero.milestones?.[String(ms)]) {
            vfx.spawnEventBanner(`${hero.name} · Lv.${ms} 突破！`, '强力被动效果已激活', 'gold', 2.0);
          }
        }
      }
      if ((state.ui?.tutorialStep ?? 3) <= 1) {
        state.ui.tutorialStep = 2;
        hud.showToast('太棒了！连点满 50 击触发 FEVER 狂热！', 2200);
      }
      store.notify('upgrade');
    },
    onStarUpHero(heroId) {
      const state = store.getState();
      const hero = heroById.get(Number(heroId));
      if (!hero) return;
      const lv = state.heroes[hero.id] ?? 0;
      if (lv <= 0) return;
      if (!state.heroStars) state.heroStars = {};
      const curStar = state.heroStars[hero.id] ?? 0;
      if (curStar >= MAX_HERO_STAR) return;
      const info = getHeroStarUpgradeCost(hero, curStar, state.stage);
      if (info.isMaxed || state.gold.lt(info.cost)) {
        hud.showToast('金币不足，无法升星');
        return;
      }
      state.gold = state.gold.sub(info.cost);
      if (state.gold.isNegative()) state.gold = BigNumber.ZERO;
      state.heroStars[hero.id] = info.nextStar;
      audio.unlock();
      audio.playArtifactDraw();
      vfx.spawnEventBanner(`${hero.name} 升星 ★${info.nextStar}！`, '本体 DPS ×1.6 · 联动点按增强', 'gold', 2.0);
      hud.showToast(`「${hero.name}」升至 ★${info.nextStar}！`, 2000);
      store.notify('upgrade');
    },
    onEnhanceEquipment(slotKey) {
      const state = store.getState();
      const res = enhanceEquippedItem(state, slotKey, state.stage);
      if (!res.ok) {
        const msgMap = {
          empty_slot: '该槽位尚未穿戴装备',
          maxed: '装备已达强化上限 (+30)',
          no_gold: '金币不足，无法强化',
        };
        hud.showToast(msgMap[res.reason] ?? '无法强化');
        return;
      }
      audio.unlock();
      audio.playUpgrade();
      hud.showToast(`「${res.item.name}」强化至 +${res.newLevel}！（${res.item.summaryText}）`, 2000);
      store.notify('equipment');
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
  const SAVE_REASONS = new Set(['prestige', 'artifact', 'equipment', 'talent', 'upgrade', 'mute', 'format', 'stage', 'fairy', 'skill', 'tutorial']);
  store.subscribe((state, reason) => {
    hud.render(state);
    if (reason === 'gold') {
      panels.syncAffordability(state);
    } else if (reason !== 'tap' && reason !== 'fever' && reason !== 'tick' && reason !== 'skill' && reason !== 'tutorial') {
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
  const onViewportChange = () => {
    syncViewportStage();
    hud.renderTutorial?.(store.getState());
  };
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('orientationchange', onViewportChange);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onViewportChange);
    window.visualViewport.addEventListener('scroll', onViewportChange);
  }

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
    renderer.triggerMonsterDeath?.();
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

    // 逢 5/0 关大 Boss 装备球掉落（首次必掉，后续 35%，5/10/15 填满三槽，25 关保底稀有+武器）
    for (const cs of clearedList) {
      if (shouldDropMajorBossEquipment(state, cs)) {
        if (state.pendingEquipmentDrop) {
          salvageEquipmentItem(state, state.pendingEquipmentDrop);
        }
        const drop = rollStageMajorBossDrop(state, cs);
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
      const majorMult = config?.balance?.major_boss_hp_mult ?? 18;
      vfx.spawnEventBanner(
        res.isMajorBoss ? `巨神降临！×${majorMult} 血量` : '头目降临！限时 30s',
        res.newMonster.name,
        res.isMajorBoss ? 'purple' : 'crimson',
        1.85
      );
      if (res.isMajorBoss) {
        hud.triggerCutIn('MAJOR BOSS!', res.newMonster.name, 'oni', 'purple', 950);
      }
      renderer.triggerMonsterEntrance(true);
    } else {
      if (!state.isBoss) {
        vfx.clearBossBanners?.();
        if (res.stageCleared || res.portarJump > 0) {
          hud.clearCutIn?.();
        }
      }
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
    renderer.triggerMonsterHit(slashDir, {
      hitX,
      hitY,
      heavy: isCrit || isDeadlyCrit || strikeInfo.isFinisher || options.slashStyle === 'heavenly',
    });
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

  let lastNoManaPromptAt = 0;

  function castSkill(skillId) {
    const state = store.getState();
    const skill = skillById.get(skillId);
    if (!skill) return;
    const skState = state.skills[skillId];
    const unlocked = state.swordmasterLevel >= skill.unlock_level || (skState?.level ?? 0) > 0;
    if (!unlocked) {
      hud.showToast(`「${skill.name}」需浪人剑圣 Lv.${skill.unlock_level} 解锁`, 1800, {
        throttleKey: `skill_reject_${skillId}`,
        throttleMs: 1200,
      });
      return;
    }
    if (skState.activeRemaining > 0) {
      hud.showToast(`「${skill.name}」持续生效中`, 1800, {
        throttleKey: `skill_reject_${skillId}`,
        throttleMs: 1200,
      });
      return;
    }
    if (skState.cooldownRemaining > 0) {
      hud.showToast(`「${skill.name}」调息中 (${skState.cooldownRemaining.toFixed(1)}s)`, 1800, {
        throttleKey: `skill_reject_${skillId}`,
        throttleMs: 1200,
      });
      return;
    }
    const mults = computeMultipliers(state, data, config);
    const manaCost = getSkillManaCost(skill, mults);
    if (state.mana < manaCost) {
      const nowMs = performance.now();
      if (nowMs - lastNoManaPromptAt < 2000) return;
      lastNoManaPromptAt = nowMs;
      hud.pulseManaDrain?.(0, true);
      hud.showToast(`灵力不足（需 ${manaCost} MP，当前 ${Math.floor(state.mana)}）`, 1800, {
        throttleKey: 'mana_shortage',
        throttleMs: 2000,
      });
      return;
    }

    audio.unlock();
    audio.playSkillCast(skill.id);
    state.mana = Math.max(0, state.mana - manaCost);
    hud.pulseManaDrain?.(manaCost, false);
    const cd = getSkillCooldownSeconds(skill, mults);

    if (skill.id === 'heavenly_strike') {
      const tc = renderer.getTitanCssCenter();
      if (cd > 0) {
        skState.cooldownTotal = cd;
        skState.cooldownRemaining = cd;
      }
      vfx.spawnHeavenlySword(tc.x, tc.y);
      vfx.spawnEventBanner('天降圣击！', `消耗 ${manaCost}MP · 伤害 ×${Math.round(mults.heavenlyStrikeMult)}`, 'gold', 1.7);
      hud.triggerCutIn('天降圣击!', `伤害 ×${Math.round(mults.heavenlyStrikeMult)}`, skill.iconKey, 'gold', 820);
      store.notify('skill');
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
    skState.cooldownRemaining = 0;
    skState.cooldownTotal = 0;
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
    store.notify('skill');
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
    const cssX = rect.width > 0 ? ((event.clientX - rect.left) * renderer.cssWidth) / rect.width : 0;
    const cssY = rect.height > 0 ? ((event.clientY - rect.top) * renderer.cssHeight) / rect.height : 0;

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

    // 狂热连击（与手速解耦）：累计满 50 击立即触发 8s FEVER
    if (!state.fever.active) {
      const mults = computeMultipliers(state, data, config);
      state.fever.comboTarget = feverComboTarget;
      state.fever.combo = Math.min(feverComboTarget, (state.fever.combo ?? 0) + 1);
      state.fever.charge = state.fever.combo / feverComboTarget;
      if (state.fever.combo >= feverComboTarget) {
        state.fever.active = true;
        state.fever.remaining = mults.feverDuration;
        state.fever.combo = 0;
        state.fever.charge = 1;
        vfx.triggerShake(3.5);
        vfx.spawnEventBanner('狂热连击燃起！', `满${feverComboTarget}击触发 · 伤害×${mults.feverTapMult} · 暴击+30%`, 'gold', 1.5);
        hud.triggerCutIn('FEVER!', `DAMAGE ×${mults.feverTapMult} · CRIT +30%`, 'swordmaster', 'gold', 760);
        if ((state.ui?.tutorialStep ?? 3) < 3) {
          state.ui.tutorialStep = 3;
          store.saveToStorage();
          hud.showToast('新手引导完成！尽情斩妖除魔', 2400);
        }
      }
    }

    const normX = renderer.cssWidth > 0 ? Math.max(0.1, Math.min(0.9, cssX / renderer.cssWidth)) : 0.5;
    const normY = renderer.cssHeight > 0 ? Math.max(0.1, Math.min(0.85, cssY / renderer.cssHeight)) : 0.43;
    executeStrike(normX, normY, { countForPet: true, manualOrClone: true });
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    handleBattleTap(event);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // 主循环：驱动狂热条、Boss 30s 倒计时、被动回蓝、祥瑞精灵、主动技能冷却/暗影分身、伙伴 DPS 与十绝技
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
    state.skillManaReduce = mults.skillManaReduce ?? 0;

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

    // 2. 狂热连击条（Combo-Driven Fever）
    const fever = state.fever;
    const prevCharge = fever.charge;
    const prevActive = fever.active;
    const prevComboInt = Math.floor(fever.combo ?? 0);
    pruneTapTimestamps(fever.recentTapTimestamps, now);
    fever.comboTarget = feverComboTarget;

    if (fever.active) {
      fever.remaining = Math.max(0, fever.remaining - dt);
      fever.charge = mults.feverDuration > 0 ? fever.remaining / mults.feverDuration : 0;
      if (fever.remaining <= 0) {
        fever.active = false;
        fever.combo = 0;
        fever.charge = 0;
      }
    } else if ((fever.combo ?? 0) > 0 && now - fever.lastTapTime > feverDecayDelayMs) {
      fever.combo = Math.max(0, (fever.combo ?? 0) - feverDecayPerSec * dt);
      fever.charge = feverComboTarget > 0 ? fever.combo / feverComboTarget : 0;
    }
    if (prevActive !== fever.active || Math.abs(prevCharge - fever.charge) > 0.004 || Math.floor(fever.combo ?? 0) !== prevComboInt) {
      hudDirty = true;
    }

    // 3. 主动技能持续时间与纯耗蓝调息（仅 cd > 0 时进入冷却，含暗影分身 8/s 自动挥砍）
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
            if (cd > 0) {
              skState.cooldownTotal = cd;
              skState.cooldownRemaining = cd;
            } else {
              skState.cooldownTotal = 0;
              skState.cooldownRemaining = 0;
            }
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
    const totalHeroDps = getHeroTotalDps(state, data.heroes, mults);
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

      // 4.5 10 位伙伴专属可视化绝技定时触发
      const titanCenter = renderer.getTitanCssCenter();
      const fmtNow = state.settings.numberFormat;
      for (const hero of data.heroes) {
        const lv = state.heroes[hero.id] ?? 0;
        if (lv <= 0 || !hero.skill) continue;
        const star = state.heroStars?.[hero.id] ?? 0;
        const elapsed = (heroSkillTimers.get(hero.id) ?? 0) + dt * mults.skillHeroSpeedMult * (1 + star * 0.08);
        if (elapsed >= hero.skill.intervalSec) {
          heroSkillTimers.set(hero.id, elapsed - hero.skill.intervalSec);
          const singleDps = getHeroSingleEffectiveDps(hero, state, mults, data.heroes);
          let burstDmg = singleDps.mul(hero.skill.dmgMult).mul(1 + star * 0.25);
          if (state.isBoss) burstDmg = burstDmg.mul(mults.bossDmgMult);
          const origin = renderer.triggerHeroSkill(hero.id, hero.skill.color);
          vfx.spawnHeroSignatureSkill(hero, origin.x, origin.y, titanCenter.x, titanCenter.y);
          renderer.triggerMonsterHit(origin.x < titanCenter.x ? 1 : -1);
          vfx.spawnDamageText(0.5, 0.31, formatBigNumber(burstDmg, fmtNow), false, false, {
            color: hero.skill.color,
            tag: hero.skill.tag,
            sizeMult: 0.96,
          });
          if (hero.skill.bonusGoldRatio) {
            const gBonus = getMonsterGold(state.stage, 'normal', mults, config?.balance).mul(hero.skill.bonusGoldRatio).ceil();
            spawnGoldCoins(gBonus);
          }
          if (hero.skill.bonusMana) {
            state.mana = Math.min(state.maxMana, state.mana + hero.skill.bonusMana);
            hud.pulseMana();
          }
          const skRes = applyDamageWithSplash(state, burstDmg, mults, config, data.themes, { allowBossSplash: false });
          if (skRes.killedCount > 0) {
            applyStrikeResult(state, skRes, titanCenter, fmtNow);
            store.notify(skRes.stageCleared || skRes.enteredBoss || skRes.portarJump > 0 ? 'stage' : 'tap');
          } else {
            checkMonsterPhaseTransitions(state, titanCenter);
            hudDirty = true;
          }
        } else {
          heroSkillTimers.set(hero.id, elapsed);
        }
      }
    }

    // 5. Boss 30s 倒计时（超时退回刷怪 + 脉冲「再战头目」+ 明确循环提示）
    if (state.isBoss) {
      const beforeSec = Math.ceil(state.bossTimer);
      const bossRes = tickBossTimer(state, dt, mults, config, data.themes);
      if (bossRes.timedOut) {
        vfx.clearBossBanners?.();
        hud.clearCutIn?.();
        vfx.spawnEventBanner('打不过？刷金升级后再战', '当前可无限刷金变强 · 升级后点左上角「再战头目」', 'gold', 3.4);
        hud.showToast('打不过？刷金升级后再战！升级后点左上角「再战头目」', 3600);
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
