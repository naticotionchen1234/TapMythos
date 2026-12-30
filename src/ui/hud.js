import { formatBigNumber, formatHudNumber, BigNumber } from '../core/bigNumber.js';
import { getSkillManaCost, getSwordmasterUpgradeCost } from '../core/formulas.js';
import { getStageTheme } from '../data/stages.js';
import { getPixelIcon } from '../canvas/spriteFactory.js';

const PREVIEW_SAMPLE_VALUE = BigNumber.from('1.45e15'); // 1.45aa <-> 1.45e15

const MONSTER_TAG_META = {
  boss: { text: '头目', cls: 'type-boss' },
  major_boss: { text: '巨神', cls: 'type-major_boss' },
  chesterson: { text: '宝箱×10', cls: 'type-chesterson' },
  portar: { text: '跳关+5', cls: 'type-portar' },
  manni: { text: '+20MP', cls: 'type-manni' },
};

/**
 * 避免 #hud-monster-tag 与 #hud-monster-name 重复前缀，确保长怪名完整显示零省略号
 */
export function getCompactMonsterHudName(monster = {}, tagText = '') {
  let name = String(monster?.name ?? '');
  if (!name) return '';
  if (tagText && (tagText.includes('巨神'))) {
    name = name.replace(/^【(?:巨神|觉醒)】/, '');
  }
  if (tagText && name.startsWith(`${tagText}·`)) {
    name = name.slice(tagText.length + 1);
  }
  if (tagText === '群怪' && name.startsWith('护卫·')) {
    name = name.slice(3);
  }
  if (monster?.isEliteLord && name.length > 6 && monster?.variantPrefix && name.includes('·')) {
    const basePart = name.slice(name.indexOf('·') + 1);
    name = `${monster.variantPrefix}·${basePart}`;
  }
  return name;
}

export class HUDController {
  constructor(store, skills, themes, audio, callbacks = {}) {
    this.store = store;
    this.skills = skills;
    this.themes = themes;
    this.audio = audio;
    this.callbacks = callbacks;
    this.toastTimer = null;
    this.goldPopTimer = null;
    this.manaPopTimer = null;
    this.manaDrainTimer = null;
    this.fairyPopupTimer = null;
    this.tutorialTargetEl = null;
    this.toastThrottleMap = new Map();
    this.lastManaShortagePopAt = 0;

    // v3.7: 独立失败横幅 FIFO 队列（1.8s 自动消失，绝不叠字）
    this.failBannerQueue = [];
    this.activeFailBanner = null;
    this.failBannerTimer = null;

    // v3.7: 模拟激励视频播放状态
    this._mockAdTimer = null;
    this._mockAdResolve = null;

    this.el = {
      appFrame: document.getElementById('app-frame'),
      battleSection: document.getElementById('battle-section'),
      battleHint: document.getElementById('battle-hint'),
      holdAttackBadge: document.getElementById('hold-attack-badge'),
      tutorialBanner: document.getElementById('tutorial-banner'),
      tutorialStepPill: document.getElementById('tutorial-step-pill'),
      tutorialStepText: document.getElementById('tutorial-step-text'),
      btnSkipTutorial: document.getElementById('btn-skip-tutorial'),
      tutorialFinger: document.getElementById('tutorial-finger'),
      farmLoopHint: document.getElementById('farm-loop-hint'),
      farmLoopText: document.getElementById('farm-loop-text'),
      btnFarmRetryBoss: document.getElementById('btn-farm-retry-boss'),
      btnFarmReviveAd: document.getElementById('btn-farm-revive-ad'),
      btnBossReviveAd: document.getElementById('btn-boss-revive-ad'),
      feverWrap: document.querySelector('.fever-bar-wrap'),
      feverTitle: document.querySelector('.fever-title'),
      stageScrollBody: document.querySelector('.stage-scroll-body'),
      stageEn: document.getElementById('hud-stage-en'),
      stageCn: document.getElementById('hud-stage-cn'),
      wave: document.getElementById('hud-wave'),
      bossTimer: document.getElementById('hud-boss-timer'),
      retryBoss: document.getElementById('btn-retry-boss'),
      themeName: document.getElementById('hud-theme-name'),
      monsterTag: document.getElementById('hud-monster-tag'),
      monsterName: document.getElementById('hud-monster-name'),
      hpFrame: document.getElementById('hud-hp-frame'),
      hpFill: document.getElementById('hud-hp-fill'),
      hpText: document.getElementById('hud-hp-text'),
      gold: document.getElementById('hud-gold'),
      goldRow: document.getElementById('hud-gold')?.closest('.hud-res-row') ?? null,
      relics: document.getElementById('hud-relics'),
      feverFill: document.getElementById('fever-fill'),
      feverPercent: document.getElementById('fever-percent'),
      skillBar: document.getElementById('skill-bar'),
      manaBarWrap: document.querySelector('.mana-bar-wrap'),
      manaTrack: document.querySelector('.mana-track'),
      manaFill: document.getElementById('mana-fill'),
      manaText: document.getElementById('mana-text'),
      manaRegen: document.getElementById('mana-regen'),
      btnManaRefillAd: document.getElementById('btn-mana-refill-ad'),
      fairyPopup: document.getElementById('fairy-popup'),
      fairyPopupTitle: document.getElementById('fairy-popup-title'),
      fairyPopupDesc: document.getElementById('fairy-popup-desc'),
      btnFairyDoubleAd: document.getElementById('btn-fairy-double-ad'),
      btnSettings: document.getElementById('btn-settings'),
      settingsModal: document.getElementById('settings-modal'),
      btnCloseSettings: document.getElementById('btn-close-settings'),
      btnToggleMute: document.getElementById('btn-toggle-mute'),
      btnToggleFormat: document.getElementById('btn-toggle-format'),
      btnToggleAdMaster: document.getElementById('btn-toggle-ad-master'),
      btnToggleAdRevive: document.getElementById('btn-toggle-ad-revive'),
      btnToggleAdDouble: document.getElementById('btn-toggle-ad-double'),
      btnToggleAdMana: document.getElementById('btn-toggle-ad-mana'),
      formatPreviewSample: document.getElementById('format-preview-sample'),
      toast: document.getElementById('toast-banner'),
      iconOni: document.getElementById('icon-oni'),
      iconCoin: document.getElementById('icon-coin'),
      iconRelic: document.getElementById('icon-relic'),
      iconGear: document.getElementById('icon-gear'),
      equipmentModal: document.getElementById('equipment-modal'),
      equipModalBody: document.getElementById('equip-modal-body'),
      btnCloseEquip: document.getElementById('btn-close-equip'),
      btnEquipSalvage: document.getElementById('btn-equip-salvage'),
      btnEquipConfirm: document.getElementById('btn-equip-confirm'),
      prestigeModal: document.getElementById('prestige-modal'),
      prestigeModalBody: document.getElementById('prestige-modal-body'),
      btnClosePrestige: document.getElementById('btn-close-prestige'),
      btnPrestigeCancel: document.getElementById('btn-prestige-cancel'),
      btnPrestigeConfirm: document.getElementById('btn-prestige-confirm'),
      btnExportSave: document.getElementById('btn-export-save'),
      btnImportSave: document.getElementById('btn-import-save'),
      btnResetSave: document.getElementById('btn-reset-save'),
      saveCodeArea: document.getElementById('save-code-area'),
      offlineModal: document.getElementById('offline-modal'),
      offlineModalBody: document.getElementById('offline-modal-body'),
      btnCloseOffline: document.getElementById('btn-close-offline'),
      btnOfflineClaim: document.getElementById('btn-offline-claim'),
      btnOfflineDoubleAd: document.getElementById('btn-offline-double-ad'),
      adMockModal: document.getElementById('ad-mock-modal'),
      adMockLabel: document.getElementById('ad-mock-label'),
      adMockDesc: document.getElementById('ad-mock-desc'),
      adMockCountdown: document.getElementById('ad-mock-countdown'),
      adMockProgressFill: document.getElementById('ad-mock-progress-fill'),
      btnAdMockCancel: document.getElementById('btn-ad-mock-cancel'),
      btnAdMockSkip: document.getElementById('btn-ad-mock-skip'),
      btnAdMockComplete: document.getElementById('btn-ad-mock-complete'),
      p5Cutin: document.getElementById('p5-cutin-strip'),
      p5CutinImg: document.getElementById('p5-cutin-img'),
      p5CutinTitle: document.getElementById('p5-cutin-title'),
      p5CutinSub: document.getElementById('p5-cutin-sub'),
    };
    this.resetConfirmTimer = null;
    this.resetArmed = false;
    this.cutinTimer = null;

    this.initStaticIcons();
    this.renderSkillButtons();
    this.bindEvents();
    this.render(this.store.getState());
  }

  clearCutIn() {
    if (this.cutinTimer) {
      clearTimeout(this.cutinTimer);
      this.cutinTimer = null;
    }
    if (this.el.p5Cutin) {
      this.el.p5Cutin.classList.remove('is-active');
      this.el.p5Cutin.classList.add('hidden');
    }
  }

  triggerCutIn(title, subtitle = '', iconKey = 'swordmaster', tone = 'crimson', durationMs = 850) {
    if (!this.el.p5Cutin) return;
    if (this.el.p5CutinImg) {
      this.el.p5CutinImg.src = getPixelIcon(iconKey);
      this.el.p5CutinImg.alt = title;
    }
    if (this.el.p5CutinTitle) this.el.p5CutinTitle.textContent = title;
    if (this.el.p5CutinSub) {
      this.el.p5CutinSub.textContent = subtitle;
      this.el.p5CutinSub.classList.toggle('hidden', !subtitle);
    }
    this.el.p5Cutin.className = `p5-cutin-strip tone-${tone}`;
    // 重新触发入场动画
    void this.el.p5Cutin.offsetWidth;
    this.el.p5Cutin.classList.add('is-active');
    if (this.cutinTimer) clearTimeout(this.cutinTimer);
    this.cutinTimer = setTimeout(() => {
      this.el.p5Cutin?.classList.remove('is-active');
      this.el.p5Cutin?.classList.add('hidden');
    }, durationMs);
  }

  initStaticIcons() {
    this.el.iconOni.src = getPixelIcon('oni');
    this.el.iconCoin.src = getPixelIcon('coin');
    this.el.iconRelic.src = getPixelIcon('relic');
    this.el.iconGear.src = getPixelIcon('gear');
  }

  renderSkillButtons() {
    this.el.skillBar.innerHTML = '';
    for (const skill of this.skills) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-btn is-locked';
      btn.dataset.skillId = skill.id;
      btn.id = `skill-btn-${skill.id}`;
      btn.title = `${skill.name}（Lv.${skill.unlock_level}解锁）`;

      const lockBadge = document.createElement('span');
      lockBadge.className = 'skill-lock-badge';
      lockBadge.textContent = `Lv.${skill.unlock_level}`;

      const manaBadge = document.createElement('span');
      manaBadge.className = 'skill-mana-badge';
      manaBadge.textContent = `${skill.mana_cost}`;

      const activeTimer = document.createElement('span');
      activeTimer.className = 'skill-active-timer hidden';

      const cdMask = document.createElement('span');
      cdMask.className = 'skill-cd-mask hidden';
      cdMask.setAttribute('aria-hidden', 'true');

      const cdText = document.createElement('span');
      cdText.className = 'skill-cd-text hidden';

      const img = document.createElement('img');
      img.className = 'pixel-icon skill-icon';
      img.src = getPixelIcon(skill.iconKey);
      img.alt = skill.name;

      const label = document.createElement('span');
      label.className = 'skill-name';
      label.textContent = skill.name;

      btn.append(img, label, cdMask, cdText, lockBadge, manaBadge, activeTimer);
      btn.addEventListener('pointerdown', () => {
        btn._ownPointerDownAt = performance.now();
      });
      btn.addEventListener('click', () => {
        if (
          typeof this.callbacks.canTriggerSkillClick === 'function' &&
          !this.callbacks.canTriggerSkillClick(btn._ownPointerDownAt ?? 0)
        ) {
          return;
        }
        if (typeof this.callbacks.onCastSkill === 'function') {
          this.callbacks.onCastSkill(skill.id);
        }
      });

      this.el.skillBar.appendChild(btn);
    }
  }

  bindEvents() {
    this.el.btnSettings.addEventListener('click', () => {
      this.store.toggleSettings(true);
    });

    this.el.btnCloseSettings.addEventListener('click', () => {
      this.store.toggleSettings(false);
    });

    this.el.settingsModal.addEventListener('click', (event) => {
      if (event.target === this.el.settingsModal) {
        this.store.toggleSettings(false);
      }
    });

    this.el.btnToggleMute.addEventListener('click', () => {
      this.store.toggleMute();
      const muted = this.store.getState().settings.muted;
      this.audio?.setMuted(muted);
      if (!muted) this.audio?.unlock?.();
      this.showToast(muted ? '已静音' : '已开启东方合成音效');
    });

    this.el.btnToggleFormat.addEventListener('click', () => {
      this.store.toggleNumberFormat();
      const fmt = this.store.getState().settings.numberFormat;
      this.showToast(fmt === 'suffix' ? '已切换：K/M/B/aa 简写' : '已切换：科学计数法');
    });

    const bindAdSwitch = (el, key, label) => {
      el?.addEventListener('click', () => {
        const nextVal = this.store.toggleAdSetting(key);
        this.showToast(`${label}：${nextVal ? '已开启' : '已关闭'}`, 1600);
      });
    };
    bindAdSwitch(this.el.btnToggleAdMaster, 'enabled', '广告总开关');
    bindAdSwitch(this.el.btnToggleAdRevive, 'bossRevive', '失败复活广告');
    bindAdSwitch(this.el.btnToggleAdDouble, 'rewardDouble', '奖励翻倍广告');
    bindAdSwitch(this.el.btnToggleAdMana, 'manaRefill', '灵力补满广告');

    this.el.retryBoss.addEventListener('click', () => {
      if (typeof this.callbacks.onRetryBoss === 'function') {
        this.callbacks.onRetryBoss();
      }
    });

    this.el.btnFarmRetryBoss?.addEventListener('click', () => {
      if (typeof this.callbacks.onRetryBoss === 'function') {
        this.callbacks.onRetryBoss();
      }
    });

    this.el.btnFarmReviveAd?.addEventListener('click', () => {
      this.callbacks.onAdBossRevive?.();
    });

    this.el.btnBossReviveAd?.addEventListener('click', () => {
      this.callbacks.onAdBossRevive?.();
    });

    this.el.btnFairyDoubleAd?.addEventListener('click', () => {
      this.callbacks.onAdFairyDouble?.();
    });

    this.el.btnManaRefillAd?.addEventListener('click', () => {
      this.callbacks.onAdManaRefill?.();
    });

    this.el.btnSkipTutorial?.addEventListener('click', () => {
      if (typeof this.callbacks.onSkipTutorial === 'function') {
        this.callbacks.onSkipTutorial();
      }
    });

    this.el.btnCloseEquip?.addEventListener('click', () => this.closeEquipmentModal());
    this.el.equipmentModal?.addEventListener('click', (e) => {
      if (e.target === this.el.equipmentModal) this.closeEquipmentModal();
    });
    this.el.btnEquipSalvage?.addEventListener('click', () => {
      this.callbacks.onSalvageEquipment?.();
      this.closeEquipmentModal();
    });
    this.el.btnEquipConfirm?.addEventListener('click', () => {
      this.callbacks.onEquipDrop?.();
      this.closeEquipmentModal();
    });

    this.el.btnClosePrestige?.addEventListener('click', () => this.closePrestigeModal());
    this.el.btnPrestigeCancel?.addEventListener('click', () => this.closePrestigeModal());
    this.el.prestigeModal?.addEventListener('click', (e) => {
      if (e.target === this.el.prestigeModal) this.closePrestigeModal();
    });
    this.el.btnPrestigeConfirm?.addEventListener('click', () => {
      this.callbacks.onConfirmPrestige?.();
      this.closePrestigeModal();
    });

    // 第 7 步：导出/导入 Base64 存档码与二次确认重置
    this.el.btnExportSave?.addEventListener('click', () => {
      const code = this.store.exportSaveBase64();
      if (this.el.saveCodeArea) {
        this.el.saveCodeArea.value = code;
        this.el.saveCodeArea.select();
      }
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      this.showToast('已生成 Base64 存档码并尝试复制', 2200);
    });

    this.el.btnImportSave?.addEventListener('click', () => {
      const raw = this.el.saveCodeArea?.value ?? '';
      const res = this.store.importSaveBase64(raw);
      if (res.ok) {
        this.callbacks.onAfterImport?.();
        this.store.toggleSettings(false);
        this.showToast('存档导入成功！', 2200);
      } else {
        this.showToast(res.error || '存档导入失败', 2400);
      }
    });

    this.el.btnResetSave?.addEventListener('click', () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.el.btnResetSave.classList.add('is-armed');
        this.el.btnResetSave.textContent = '确认清空?';
        this.showToast('再次点击「确认清空?」将永久重置进度（5 秒内取消）', 2400);
        if (this.resetConfirmTimer) clearTimeout(this.resetConfirmTimer);
        this.resetConfirmTimer = setTimeout(() => {
          this.disarmReset();
        }, 5000);
      } else {
        this.disarmReset();
        this.callbacks.onConfirmReset?.();
        this.store.toggleSettings(false);
        this.showToast('进度已重置，重新踏上斩妖之旅', 2200);
      }
    });

    this.el.btnCloseOffline?.addEventListener('click', () => {
      this.callbacks.onClaimOffline?.(1);
      this.closeOfflineModal();
    });
    this.el.btnOfflineClaim?.addEventListener('click', () => {
      this.callbacks.onClaimOffline?.(1);
      this.closeOfflineModal();
    });
    this.el.btnOfflineDoubleAd?.addEventListener('click', () => {
      this.callbacks.onAdOfflineDouble?.();
    });

    this.el.btnAdMockCancel?.addEventListener('click', () => this.finishMockAd(false, 'cancelled'));
    this.el.btnAdMockSkip?.addEventListener('click', () => this.finishMockAd(false, 'skipped'));
    this.el.btnAdMockComplete?.addEventListener('click', () => this.finishMockAd(true, 'completed_manual'));
  }

  disarmReset() {
    this.resetArmed = false;
    if (this.resetConfirmTimer) {
      clearTimeout(this.resetConfirmTimer);
      this.resetConfirmTimer = null;
    }
    if (this.el.btnResetSave) {
      this.el.btnResetSave.classList.remove('is-armed');
      this.el.btnResetSave.textContent = '重置进度';
    }
  }

  formatDurationText(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h} 小时 ${m} 分钟`;
    return `${Math.max(1, m)} 分钟`;
  }

  openOfflineModal(reward, fmt) {
    if (!this.el.offlineModal || !this.el.offlineModalBody || !reward) return;
    const durText = this.formatDurationText(reward.cappedSeconds);
    const capNote = reward.wasCapped ? '（已达 8 小时上限）' : '';
    const dreamTag = reward.dreamMult > 1 ? '<span class="offline-tag">卧游天赋 ×2 生效中</span>' : '';
    const pushLine = reward.stagesPushed > 0
      ? `<div class="prestige-info-item">离线推关：<strong>+${reward.stagesPushed} 关</strong>（推进至第 ${reward.newStage} 关）</div>`
      : '<div class="prestige-info-item">当前处于历史最高层，伙伴已全力挂机刷金</div>';

    this.el.offlineModalBody.innerHTML = `
      <div class="offline-hero-box">
        <div class="modal-eyebrow eyebrow-gold">WELCOME BACK!</div>
        <div style="font-size:11.5px;font-weight:800;color:#FFFFFF">离线时长：${durText} ${capNote}</div>
        <div class="offline-gold-num">+${formatBigNumber(reward.goldEarned, fmt)} 金币</div>
        ${dreamTag}
      </div>
      <div class="prestige-info-list">${pushLine}</div>
    `;
    const doubleEnabled = Boolean(this.callbacks.isAdEnabled?.('rewardDouble'));
    this.el.btnOfflineDoubleAd?.classList.toggle('hidden', !doubleEnabled);
    this.el.offlineModal.classList.remove('hidden');
  }

  closeOfflineModal() {
    this.el.offlineModal?.classList.add('hidden');
  }

  playMockAd({ label, rewardDesc, durationSec = 3 }) {
    if (!this.el.adMockModal) {
      return Promise.resolve({ completed: true, reason: 'mock_no_modal' });
    }
    this.finishMockAd(false, 'replaced');
    const totalMs = Math.max(800, Math.round((Number(durationSec) || 3) * 1000));
    const startedAt = performance.now();
    if (this.el.adMockLabel) this.el.adMockLabel.textContent = label || '激励视频奖励';
    if (this.el.adMockDesc) this.el.adMockDesc.textContent = rewardDesc || '完整观看即可领奖';
    if (this.el.adMockCountdown) this.el.adMockCountdown.textContent = `${Math.ceil(totalMs / 1000)}s`;
    if (this.el.adMockProgressFill) this.el.adMockProgressFill.style.width = '0%';
    this.el.adMockModal.classList.remove('hidden');

    return new Promise((resolve) => {
      this._mockAdResolve = resolve;
      this._mockAdTimer = setInterval(() => {
        const elapsed = performance.now() - startedAt;
        const pct = Math.max(0, Math.min(100, (elapsed / totalMs) * 100));
        const remSec = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
        if (this.el.adMockProgressFill) this.el.adMockProgressFill.style.width = `${pct}%`;
        if (this.el.adMockCountdown) this.el.adMockCountdown.textContent = `${remSec}s`;
        if (elapsed >= totalMs) {
          this.finishMockAd(true, 'completed');
        }
      }, 100);
    });
  }

  finishMockAd(completed, reason = 'cancelled') {
    if (this._mockAdTimer) {
      clearInterval(this._mockAdTimer);
      this._mockAdTimer = null;
    }
    this.el.adMockModal?.classList.add('hidden');
    if (typeof this._mockAdResolve === 'function') {
      const resolve = this._mockAdResolve;
      this._mockAdResolve = null;
      resolve({ completed: Boolean(completed), reason });
    }
  }

  enqueueFailBanner({ text = '打不过？刷金升级后再战', showRetry = true, showReviveAd = false, durationMs = 1800 } = {}) {
    if (!this.el.farmLoopHint) return;
    const last = this.failBannerQueue.length > 0 ? this.failBannerQueue[this.failBannerQueue.length - 1] : null;
    if ((this.activeFailBanner && this.activeFailBanner.text === text) || (last && last.text === text)) {
      return;
    }
    this.failBannerQueue.push({
      text,
      showRetry: Boolean(showRetry),
      showReviveAd: Boolean(showReviveAd),
      durationMs: Math.max(600, Number(durationMs) || 1800),
    });
    if (this.failBannerQueue.length > 4) {
      this.failBannerQueue.shift();
    }
    this.el.farmLoopHint.dataset.queueLen = String(this.failBannerQueue.length);
    if (!this.activeFailBanner) {
      this._promoteNextFailBanner();
    }
  }

  _promoteNextFailBanner() {
    if (this.failBannerTimer) {
      clearTimeout(this.failBannerTimer);
      this.failBannerTimer = null;
    }
    const next = this.failBannerQueue.shift() ?? null;
    this.activeFailBanner = next;
    if (!this.el.farmLoopHint) return;
    if (!next) {
      this.el.farmLoopHint.classList.add('hidden');
      this.el.farmLoopHint.dataset.active = 'false';
      this.el.farmLoopHint.dataset.queueLen = '0';
      return;
    }
    if (this.el.farmLoopText) this.el.farmLoopText.textContent = next.text;
    this.el.btnFarmRetryBoss?.classList.toggle('hidden', !next.showRetry);
    this.el.btnFarmReviveAd?.classList.toggle('hidden', !next.showReviveAd);
    this.el.farmLoopHint.classList.remove('hidden');
    this.el.farmLoopHint.dataset.active = 'true';
    this.el.farmLoopHint.dataset.queueLen = String(this.failBannerQueue.length);
    this.failBannerTimer = setTimeout(() => {
      this._promoteNextFailBanner();
    }, next.durationMs);
  }

  clearFailBannerQueue() {
    this.failBannerQueue = [];
    this.activeFailBanner = null;
    if (this.failBannerTimer) {
      clearTimeout(this.failBannerTimer);
      this.failBannerTimer = null;
    }
    if (this.el.farmLoopHint) {
      this.el.farmLoopHint.classList.add('hidden');
      this.el.farmLoopHint.dataset.active = 'false';
      this.el.farmLoopHint.dataset.queueLen = '0';
    }
  }

  openEquipmentModal(dropItem, currentItem) {
    if (!this.el.equipmentModal || !this.el.equipModalBody || !dropItem) return;
    const iconUrl = getPixelIcon(dropItem.slot);
    const diff = currentItem ? dropItem.score - currentItem.score : dropItem.score;
    const diffText = currentItem
      ? (diff > 0 ? `战力评分 +${diff} ▲` : (diff < 0 ? `战力评分 ${diff} ▼` : '战力持平'))
      : '空槽直接穿戴 ▲';

    this.el.equipModalBody.innerHTML = `
      <div class="modal-eyebrow-wrap"><span class="modal-eyebrow eyebrow-crimson">NEW LOOT!</span></div>
      <div class="equip-compare-box is-new">
        <img class="equip-compare-icon" src="${iconUrl}" alt="${dropItem.name}">
        <div class="equip-compare-info">
          <div class="equip-compare-title"><span class="item-tag tag-rarity-${dropItem.rarity}">${dropItem.rarityLabel}</span> ${dropItem.name} (新战利品)</div>
          <div class="equip-compare-sub">${dropItem.summaryText}</div>
          <div class="equip-compare-sub" style="color:#FFD000">${diffText} · 分解得 ${dropItem.salvageRelics} 圣物</div>
        </div>
      </div>
      <div class="equip-compare-box">
        <img class="equip-compare-icon" src="${iconUrl}" alt="当前装备">
        <div class="equip-compare-info">
          <div class="equip-compare-title">${currentItem ? `<span class="item-tag tag-rarity-${currentItem.rarity}">${currentItem.rarityLabel}</span> ${currentItem.name} (当前)` : '当前未穿戴装备'}</div>
          <div class="equip-compare-sub">${currentItem ? `${currentItem.summaryText} · 淘汰自动分解 +${currentItem.salvageRelics} 圣物` : '点击「一键换装」立刻获得战力加成'}</div>
        </div>
      </div>
    `;
    this.el.equipmentModal.classList.remove('hidden');
  }

  closeEquipmentModal() {
    this.el.equipmentModal?.classList.add('hidden');
  }

  openPrestigeModal(preview, fmt) {
    if (!this.el.prestigeModal || !this.el.prestigeModalBody || !preview) return;
    const canConfirm = Boolean(preview.canPrestige);
    const dmgRatioNum = preview.damageGainMult.toNumber();
    const dmgRatioStr = dmgRatioNum >= 100
      ? formatBigNumber(preview.damageGainMult, fmt)
      : dmgRatioNum.toFixed(2);
    const curMultStr = preview.currentPrestigeMult.toNumber() >= 100
      ? formatBigNumber(preview.currentPrestigeMult, fmt)
      : preview.currentPrestigeMult.toNumber().toFixed(2);
    const afterMultStr = preview.afterPrestigeMult.toNumber() >= 100
      ? formatBigNumber(preview.afterPrestigeMult, fmt)
      : preview.afterPrestigeMult.toNumber().toFixed(2);

    const drawNote = preview.canDrawCount > 0
      ? `可立即抽取 ${preview.canDrawCount} 件新神器`
      : '可直接强化已有神器';
    const recClass = !canConfirm ? 'is-warn' : (preview.recommend ? 'is-rec' : '');
    const recText = !canConfirm
      ? `尚未解锁 · 推进至第 ${preview.unlockStage} 关开启`
      : (preview.recommend ? '推荐立即转生！' : '继续推关收益更高');

    this.el.prestigeModalBody.innerHTML = `
      <div class="prestige-roi-banner">
        <div class="prestige-roi-main">转生后伤害 ×${dmgRatioStr}，预计 ${preview.estimatedMinutes} 分钟回到第 ${preview.targetStage} 关</div>
        <div class="prestige-roi-sub">永久圣物神威：×${curMultStr} → ×${afterMultStr}（每累计 1 圣物永久 +25% 全伤害）</div>
        <div class="prestige-badge-rec ${recClass}">${recText}</div>
      </div>
      <div class="prestige-relic-hero">
        <div class="modal-eyebrow eyebrow-purple">${canConfirm ? 'REINCARNATION' : `PREVIEW · STAGE ${preview.unlockStage}`}</div>
        <div style="font-size:11px;opacity:0.92">${canConfirm ? '本次转生可结算圣物' : `抵达第 ${preview.unlockStage} 关首次转生预计获得`}</div>
        <div class="prestige-relic-num">+${formatBigNumber(preview.previewRelics, fmt)}</div>
        <div style="font-size:10.5px;opacity:0.9">${drawNote} · 最高第 ${preview.highestStage} 关</div>
      </div>
      <div class="prestige-info-list">
        <div class="prestige-info-item is-reset">将会重置：关卡（回至第 ${preview.startStage} 关）、金币、剑圣、伙伴等级与星级、主动技能</div>
        <div class="prestige-info-item">永久保留：圣物、永久全伤害神威、神器、已强化 3 槽装备、天赋点、灵兽毛毛与历史最高层</div>
      </div>
    `;
    if (this.el.btnPrestigeConfirm) {
      this.el.btnPrestigeConfirm.disabled = !canConfirm;
      this.el.btnPrestigeConfirm.textContent = canConfirm ? '确认转生' : `需到达第 ${preview.unlockStage} 关`;
    }
    this.el.prestigeModal.classList.remove('hidden');
  }

  closePrestigeModal() {
    this.el.prestigeModal?.classList.add('hidden');
  }

  showToast(message, durationMs = 1800, options = null) {
    if (!this.el.toast) return false;
    const throttleMs = options?.throttleMs ?? 0;
    if (throttleMs > 0) {
      const key = options.throttleKey || message;
      const now = performance.now();
      const lastAt = this.toastThrottleMap.get(key) ?? 0;
      if (now - lastAt < throttleMs) return false;
      this.toastThrottleMap.set(key, now);
    }
    this.el.toast.textContent = message;
    this.el.toast.classList.remove('hidden');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, durationMs);
    return true;
  }

  showFairyPopup(title, desc, durationMs = 2600, options = null) {
    if (!this.el.fairyPopup) return;
    this.el.fairyPopupTitle.textContent = title;
    this.el.fairyPopupDesc.textContent = desc;
    const showDouble = Boolean(options?.showDoubleAd);
    this.el.btnFairyDoubleAd?.classList.toggle('hidden', !showDouble);
    this.el.fairyPopup.classList.remove('hidden');
    if (this.fairyPopupTimer) clearTimeout(this.fairyPopupTimer);
    this.fairyPopupTimer = setTimeout(() => {
      this.hideFairyPopup();
    }, showDouble ? Math.max(durationMs, 4500) : durationMs);
  }

  hideFairyPopup() {
    if (this.fairyPopupTimer) {
      clearTimeout(this.fairyPopupTimer);
      this.fairyPopupTimer = null;
    }
    this.el.btnFairyDoubleAd?.classList.add('hidden');
    this.el.fairyPopup?.classList.add('hidden');
  }

  pulseGold() {
    if (!this.el.goldRow) return;
    this.el.goldRow.classList.add('is-gold-pop');
    if (this.goldPopTimer) clearTimeout(this.goldPopTimer);
    this.goldPopTimer = setTimeout(() => {
      this.el.goldRow?.classList.remove('is-gold-pop');
    }, 110);
  }

  pulseMana() {
    if (!this.el.manaTrack) return;
    this.el.manaTrack.classList.add('is-mana-pop');
    if (this.manaPopTimer) clearTimeout(this.manaPopTimer);
    this.manaPopTimer = setTimeout(() => {
      this.el.manaTrack?.classList.remove('is-mana-pop');
    }, 360);
  }

  pulseManaDrain(cost = 0, isShortage = false) {
    if (isShortage) {
      const now = performance.now();
      if (now - this.lastManaShortagePopAt < 2000) return false;
      this.lastManaShortagePopAt = now;
    }
    if (this.el.manaTrack) {
      this.el.manaTrack.classList.add('is-mana-drain');
      if (this.manaDrainTimer) clearTimeout(this.manaDrainTimer);
      this.manaDrainTimer = setTimeout(() => {
        this.el.manaTrack?.classList.remove('is-mana-drain');
      }, 280);
    }
    if (this.el.manaBarWrap) {
      const pop = document.createElement('span');
      pop.className = `mana-drain-pop${isShortage ? ' is-shortage' : ''}`;
      pop.textContent = isShortage ? '灵力不足' : `-${cost} MP`;
      this.el.manaBarWrap.appendChild(pop);
      setTimeout(() => pop.remove(), 660);
    }
    return true;
  }

  /**
   * 每次波次/阶段切换渲染前统一重置波次与 Boss HUD 字段，杜绝非 Boss 阶段残留 Boss 标签
   */
  resetWaveHudFields() {
    if (this.el.wave) {
      this.el.wave.textContent = '';
      this.el.wave.classList.add('hidden');
    }
    if (this.el.bossTimer) {
      this.el.bossTimer.textContent = '';
      this.el.bossTimer.classList.add('hidden');
      this.el.bossTimer.classList.remove('is-urgent');
    }
    if (this.el.monsterTag) {
      this.el.monsterTag.textContent = '';
      this.el.monsterTag.className = 'monster-type-tag hidden';
    }
    if (this.el.hpFrame) {
      this.el.hpFrame.className = 'hp-bar-frame';
      this.el.hpFrame.dataset.phase = 'normal';
    }
    if (this.el.stageScrollBody) {
      this.el.stageScrollBody.classList.remove('is-boss-retry', 'is-boss-phase', 'is-major-boss-phase');
    }
    if (this.el.retryBoss) {
      this.el.retryBoss.classList.add('hidden');
    }
    if (this.el.iconOni) {
      this.el.iconOni.alt = '怪物标记';
    }
  }

  render(state) {
    const fmt = state.settings.numberFormat;
    const theme = getStageTheme(state.stage, this.themes);
    const monstersPerStage = this.store.config?.balance?.monsters_per_stage ?? 5;
    const m = state.monster ?? {};
    const monsterType = m.type ?? 'normal';
    const isBossPhase = Boolean(state.isBoss) && (monsterType === 'boss' || monsterType === 'major_boss');
    const isMajorPhase = isBossPhase && monsterType === 'major_boss';

    // 先统一清零波次/Boss 状态字段，再按当前严格阶段写入
    this.resetWaveHudFields();

    this.el.stageEn.textContent = `STAGE ${state.stage}`;
    this.el.stageCn.textContent = `关卡 ${state.stage}`;
    this.el.themeName.textContent = theme.name;
    this.el.themeName.className = `stage-theme-tag theme-${theme.index}`;

    const tutorialStep = state.ui?.tutorialStep ?? 3;
    if (this.el.battleHint) {
      this.el.battleHint.classList.toggle('is-hidden', tutorialStep < 3 || Boolean(state.ui.hasTapped) || Boolean(state.bossFailed));
    }

    // 怪物类型 / 异色 / 护盾 / 编队 / 领主 / 狂暴角标（严格隔离非 Boss 阶段）
    if (this.el.monsterTag) {
      if (isBossPhase && monsterType === 'boss' && m.enraged) {
        this.el.monsterTag.textContent = '狂暴头目';
        this.el.monsterTag.className = 'monster-type-tag type-enraged';
      } else if (isBossPhase && monsterType === 'boss' && m.isEliteLord) {
        this.el.monsterTag.textContent = m.hasShield && !m.shieldBroken ? '护盾领主' : '领主';
        this.el.monsterTag.className = `monster-type-tag ${m.hasShield && !m.shieldBroken ? 'type-shield' : 'type-lord'}`;
      } else if (isMajorPhase && m.enraged) {
        this.el.monsterTag.textContent = '狂暴巨神';
        this.el.monsterTag.className = 'monster-type-tag type-enraged';
      } else if (isBossPhase && MONSTER_TAG_META[monsterType]) {
        const tagMeta = MONSTER_TAG_META[monsterType];
        this.el.monsterTag.textContent = tagMeta.text;
        this.el.monsterTag.className = `monster-type-tag ${tagMeta.cls}`;
      } else if (!isBossPhase && monsterType !== 'boss' && monsterType !== 'major_boss' && MONSTER_TAG_META[monsterType]) {
        const tagMeta = MONSTER_TAG_META[monsterType];
        this.el.monsterTag.textContent = tagMeta.text;
        this.el.monsterTag.className = `monster-type-tag ${tagMeta.cls}`;
      } else if (m.hasShield && !m.shieldBroken) {
        this.el.monsterTag.textContent = '护盾';
        this.el.monsterTag.className = 'monster-type-tag type-shield';
      } else if (m.formation === 'trio') {
        this.el.monsterTag.textContent = '群怪';
        this.el.monsterTag.className = 'monster-type-tag type-pack';
      } else if (m.formation === 'twins') {
        this.el.monsterTag.textContent = '双生';
        this.el.monsterTag.className = 'monster-type-tag type-pack';
      } else if (m.variant && m.variant !== 'normal' && m.variantPrefix) {
        this.el.monsterTag.textContent = m.variantPrefix;
        this.el.monsterTag.className = `monster-type-tag type-var-${m.variant}`;
      }
    }

    const activeTagText =
      this.el.monsterTag && !this.el.monsterTag.classList.contains('hidden')
        ? this.el.monsterTag.textContent
        : '';
    const compactName = getCompactMonsterHudName(m, activeTagText);
    this.el.monsterName.textContent = compactName;
    this.el.monsterName.title = m.name ?? compactName;
    this.el.monsterName.classList.toggle('is-compact', compactName.length >= 6);

    // 血条配色模式
    if (this.el.hpFrame) {
      if (isMajorPhase) {
        this.el.hpFrame.classList.add('is-boss-mode', 'is-major-boss');
        this.el.hpFrame.dataset.phase = 'major_boss';
      } else if (isBossPhase) {
        this.el.hpFrame.classList.add('is-boss-mode');
        this.el.hpFrame.dataset.phase = 'boss';
      } else if (monsterType === 'chesterson') {
        this.el.hpFrame.classList.add('is-chesterson');
        this.el.hpFrame.dataset.phase = 'chesterson';
      } else if (monsterType === 'portar') {
        this.el.hpFrame.classList.add('is-portar');
        this.el.hpFrame.dataset.phase = 'portar';
      } else if (monsterType === 'manni') {
        this.el.hpFrame.classList.add('is-manni');
        this.el.hpFrame.dataset.phase = 'manni';
      } else {
        this.el.hpFrame.classList.add('is-normal-mode');
        this.el.hpFrame.dataset.phase = 'normal';
      }
      if (isBossPhase && m.enraged) this.el.hpFrame.classList.add('is-enraged');
      else if (m.hasShield && !m.shieldBroken) this.el.hpFrame.classList.add('is-shielded');
    }

    // 关卡波次 / Boss 倒计时 / 超时「再战头目」按钮
    if (this.el.stageScrollBody) {
      this.el.stageScrollBody.classList.toggle('is-boss-retry', Boolean(state.bossFailed));
      this.el.stageScrollBody.classList.toggle('is-boss-phase', isBossPhase);
      this.el.stageScrollBody.classList.toggle('is-major-boss-phase', isMajorPhase);
    }
    if (isBossPhase) {
      if (this.el.iconOni) this.el.iconOni.alt = isMajorPhase ? '巨神标记' : '头目标记';
      this.el.bossTimer.classList.remove('hidden');
      const sec = Math.max(0, Math.ceil(state.bossTimer));
      this.el.bossTimer.textContent = `BOSS: ${sec}s`;
      this.el.bossTimer.classList.toggle('is-urgent', state.bossTimer <= 8);
    } else {
      this.el.wave.classList.remove('hidden');
      this.el.wave.textContent = state.bossFailed ? '刷金中' : `${state.wave}/${monstersPerStage}`;
    }
    this.el.retryBoss.classList.toggle('hidden', !state.bossFailed);

    // 失败复活激励广告角标（1.8s 横幅消失后仍保留可点，绝不遮挡血条和怪物）
    const reviveEnabled = Boolean(this.callbacks.isAdEnabled?.('bossRevive'));
    const hasReviveSnap = Boolean(state.bossFailed && state.failedBossSnapshot?.stage === state.stage);
    this.el.btnBossReviveAd?.classList.toggle('hidden', !(reviveEnabled && hasReviveSnap));

    const hpPct = !m.maxHp || m.maxHp.isZero()
      ? 0
      : Math.max(0, Math.min(100, m.hp.div(m.maxHp).toNumber() * 100));
    this.el.hpFill.style.width = `${hpPct}%`;
    this.el.hpText.textContent = `${formatHudNumber(m.hp ?? BigNumber.ZERO, fmt)} / ${formatHudNumber(m.maxHp ?? BigNumber.ONE, fmt)}`;

    this.el.gold.textContent = formatHudNumber(state.gold, fmt);
    this.el.relics.textContent = formatHudNumber(state.relics, fmt);

    // 狂热连击（满 50 击触发，停手 1.2s 宽限 + ~8/s 衰减）
    const comboTarget = state.fever.comboTarget ?? this.store.config?.balance?.fever?.combo_target ?? 50;
    const comboNow = Number(state.fever.combo ?? 0);
    const energyNow = Number(state.fever.energy ?? 0);
    const feverPct = Math.max(0, Math.min(100, Math.round(state.fever.charge * 100)));
    const feverActive = Boolean(state.fever.active);
    this.el.feverFill.style.width = `${feverPct}%`;
    if (this.el.battleSection) {
      this.el.battleSection.classList.toggle('is-fever-active', feverActive);
    }
    if (this.el.feverWrap) {
      this.el.feverWrap.classList.toggle('is-fever-active', feverActive);
      this.el.feverWrap.dataset.feverActive = String(feverActive);
      this.el.feverWrap.dataset.feverCombo = comboNow.toFixed(1);
      this.el.feverWrap.dataset.feverEnergy = energyNow.toFixed(1);
      this.el.feverWrap.dataset.feverDecaying = String(Boolean(state.fever.isDecaying));
    }
    if (feverActive) {
      const feverMult = (state.talents?.wild_ink ?? 0) > 0 ? 3 : 2;
      if (this.el.feverTitle) this.el.feverTitle.textContent = `狂热燃起 · 伤害×${feverMult} 暴击+30%`;
      this.el.feverPercent.textContent = `${state.fever.remaining.toFixed(1)}s`;
    } else {
      if (this.el.feverTitle) this.el.feverTitle.textContent = `狂热连击 (满${comboTarget}击触发)`;
      this.el.feverPercent.textContent = `${Math.floor(comboNow)}/${comboTarget}`;
    }

    const manaPct = state.maxMana > 0 ? Math.max(0, Math.min(100, (state.mana / state.maxMana) * 100)) : 0;
    this.el.manaFill.style.width = `${manaPct}%`;
    this.el.manaText.textContent = `${Math.floor(state.mana)} / ${state.maxMana} MP`;
    this.el.manaRegen.textContent = `+${state.manaRegen.toFixed(1)}/s`;

    // 灵力补满激励广告按钮
    if (this.el.btnManaRefillAd) {
      const manaAdEnabled = Boolean(this.callbacks.isAdEnabled?.('manaRefill'));
      this.el.btnManaRefillAd.classList.toggle('hidden', !manaAdEnabled);
      if (manaAdEnabled) {
        const cdRem = Number(this.callbacks.getAdCooldown?.('manaRefill') ?? 0);
        const manaFull = state.mana >= state.maxMana - 0.5;
        this.el.btnManaRefillAd.disabled = cdRem > 0.05 || manaFull;
        this.el.btnManaRefillAd.textContent =
          cdRem > 0.05 ? `${Math.ceil(cdRem)}s` : (manaFull ? '已满MP' : '▶ 补满MP');
      }
    }

    // 技能状态（解锁、激活发光、短调息遮罩、实时耗蓝角标、缺蓝置暗标红）
    const manaMults = { skillManaReduce: state.skillManaReduce ?? 0 };
    for (const skill of this.skills) {
      const btn = document.getElementById(`skill-btn-${skill.id}`);
      if (!btn) continue;
      const skState = state.skills?.[skill.id] ?? {};
      const unlocked = state.swordmasterLevel >= skill.unlock_level || (skState.level ?? 0) > 0;
      const effCost = getSkillManaCost(skill, manaMults);
      const activeRem = skState.activeRemaining ?? 0;
      const cdRem = skState.cooldownRemaining ?? 0;
      const cdTotal = Math.max(0.01, skState.cooldownTotal || skill.cooldown || 1.5);
      const isBuffActive = activeRem > 0;
      const isOnCd = !isBuffActive && cdRem > 0;
      const noMana = unlocked && !isBuffActive && !isOnCd && state.mana < effCost;

      btn.classList.toggle('is-locked', !unlocked && !isBuffActive);
      btn.classList.toggle('is-active-buff', isBuffActive);
      btn.classList.toggle('is-cooldown', isOnCd);
      btn.classList.toggle('is-no-mana', noMana);

      const manaBadge = btn.querySelector('.skill-mana-badge');
      if (manaBadge) {
        manaBadge.textContent = `${effCost}`;
      }

      const lockBadge = btn.querySelector('.skill-lock-badge');
      if (lockBadge) {
        lockBadge.classList.toggle('hidden', unlocked || isBuffActive);
      }

      const timerEl = btn.querySelector('.skill-active-timer');
      if (timerEl) {
        timerEl.classList.toggle('hidden', !isBuffActive);
        if (isBuffActive) timerEl.textContent = `${Math.ceil(activeRem)}s`;
      }

      const cdMask = btn.querySelector('.skill-cd-mask');
      const cdText = btn.querySelector('.skill-cd-text');
      if (cdMask && cdText) {
        cdMask.classList.toggle('hidden', !isOnCd);
        cdText.classList.toggle('hidden', !isOnCd);
        if (isOnCd) {
          const deg = Math.max(0, Math.min(360, Math.round((cdRem / cdTotal) * 360)));
          cdMask.style.setProperty('--cd-deg', `${deg}deg`);
          cdText.textContent = cdRem < 2 ? `${cdRem.toFixed(1)}s` : `${Math.ceil(cdRem)}s`;
        }
      }
    }

    // 设置弹窗状态（含 4 个广告开关）
    this.el.settingsModal.classList.toggle('hidden', !state.ui.settingsOpen);
    this.el.btnToggleMute.textContent = state.settings.muted ? '已静音' : '开启';
    this.el.btnToggleMute.classList.toggle('is-off', state.settings.muted);
    this.el.btnToggleFormat.textContent = fmt === 'suffix' ? 'K/M/B/aa' : '科学计数法';
    this.el.formatPreviewSample.textContent = formatBigNumber(PREVIEW_SAMPLE_VALUE, fmt);

    const ads = state.settings.ads ?? { enabled: true, bossRevive: true, rewardDouble: true, manaRefill: true };
    const syncSwitch = (btn, on) => {
      if (!btn) return;
      btn.textContent = on ? '开启' : '关闭';
      btn.classList.toggle('is-off', !on);
    };
    syncSwitch(this.el.btnToggleAdMaster, ads.enabled !== false);
    syncSwitch(this.el.btnToggleAdRevive, ads.bossRevive !== false);
    syncSwitch(this.el.btnToggleAdDouble, ads.rewardDouble !== false);
    syncSwitch(this.el.btnToggleAdMana, ads.manaRefill !== false);
    if (this.el.btnOfflineDoubleAd && !this.el.offlineModal?.classList.contains('hidden')) {
      this.el.btnOfflineDoubleAd.classList.toggle('hidden', !(ads.enabled !== false && ads.rewardDouble !== false));
    }

    this.renderTutorial(state);
  }

  renderTutorial(state) {
    if (this.tutorialTargetEl) {
      this.tutorialTargetEl.classList.remove('is-tutorial-target');
      this.tutorialTargetEl = null;
    }
    const banner = this.el.tutorialBanner;
    const finger = this.el.tutorialFinger;
    if (!banner || !finger) return;

    const step = state?.ui?.tutorialStep ?? 3;
    if (step >= 3 || state?.bossFailed || state?.ui?.settingsOpen) {
      banner.classList.add('hidden');
      finger.classList.add('hidden');
      return;
    }

    const fmt = state.settings.numberFormat;
    const frameEl = this.el.appFrame;
    const battleEl = this.el.battleSection;
    if (!frameEl || !battleEl) return;
    const frameRect = frameEl.getBoundingClientRect();
    const battleRect = battleEl.getBoundingClientRect();
    if (frameRect.width <= 0 || frameRect.height <= 0 || battleRect.width <= 0) return;

    const frameW = frameEl.clientWidth || 375;
    const frameH = frameEl.clientHeight || 740;
    const scaleX = frameRect.width / frameW;
    const scaleY = frameRect.height / frameH;
    const toLocalX = (vx) => (vx - frameRect.left) / scaleX;
    const toLocalY = (vy) => (vy - frameRect.top) / scaleY;

    banner.classList.remove('hidden');
    finger.classList.remove('hidden');

    const clampLeft = (x) => Math.max(24, Math.min(frameW - 24, x));
    const clampTop = (y) => Math.max(24, Math.min(frameH - 24, y));

    if (step === 0) {
      if (this.el.tutorialStepPill) this.el.tutorialStepPill.textContent = '1/3';
      const nextSmCost = getSwordmasterUpgradeCost(state.swordmasterLevel, 'x1', state.gold, this.store.config).cost;
      if (this.el.tutorialStepText) {
        this.el.tutorialStepText.textContent = (state.stats?.totalTaps ?? 0) === 0
          ? '点击屏幕攻击妖魔！'
          : `继续狂点攒金币升级 (${formatBigNumber(state.gold, fmt)}/${formatBigNumber(nextSmCost, fmt)}金)`;
      }
      finger.style.left = `${clampLeft(toLocalX(battleRect.left + battleRect.width * 0.56))}px`;
      finger.style.top = `${clampTop(toLocalY(battleRect.top + battleRect.height * 0.52))}px`;
      return;
    }

    if (step === 1) {
      if (this.el.tutorialStepPill) this.el.tutorialStepPill.textContent = '2/3';
      const onHeroTab = state.ui.activeTab === 'hero';
      const targetEl = onHeroTab
        ? document.querySelector('#panel-list .item-card.is-primary .btn-upgrade')
        : document.getElementById('tab-btn-hero');
      if (this.el.tutorialStepText) {
        this.el.tutorialStepText.textContent = onHeroTab
          ? '金币够了！点击下方升级剑圣'
          : '金币够了！切回「剑圣」点升级';
      }
      if (targetEl) {
        targetEl.classList.add('is-tutorial-target');
        this.tutorialTargetEl = targetEl;
        const tRect = targetEl.getBoundingClientRect();
        if (tRect.width > 0 && tRect.height > 0) {
          finger.style.left = `${clampLeft(toLocalX(tRect.left + tRect.width * 0.52))}px`;
          finger.style.top = `${clampTop(toLocalY(tRect.top + tRect.height * 0.72))}px`;
          return;
        }
      }
      finger.style.left = `${clampLeft(frameW * 0.80)}px`;
      finger.style.top = `${clampTop(frameH * 0.76)}px`;
      return;
    }

    // Step 2: 连点满 50 击进 FEVER
    const comboTarget = state.fever?.comboTarget ?? this.store.config?.balance?.fever?.combo_target ?? 50;
    const comboNow = Math.floor(state.fever?.combo ?? 0);
    if (this.el.tutorialStepPill) this.el.tutorialStepPill.textContent = '3/3';
    if (this.el.tutorialStepText) {
      this.el.tutorialStepText.textContent = `狂点满 ${comboTarget} 击进 FEVER！(${comboNow}/${comboTarget})`;
    }
    if (this.el.feverWrap) {
      this.el.feverWrap.classList.add('is-tutorial-target');
      this.tutorialTargetEl = this.el.feverWrap;
    }
    finger.style.left = `${clampLeft(toLocalX(battleRect.left + battleRect.width * 0.54))}px`;
    finger.style.top = `${clampTop(toLocalY(battleRect.top + battleRect.height * 0.62))}px`;
  }
}
