import { formatBigNumber, BigNumber } from '../core/bigNumber.js';
import {
  computeMultipliers,
  computeTapDamage,
  getSwordmasterUpgradeCost,
  getHeroUpgradeCost,
  getHeroStarUpgradeCost,
  getHeroTapLinkRatio,
  getHeroSingleEffectiveDps,
  getCompanionDpsBreakdown,
  getSkillEffectMult,
  getSkillUpgradeCost,
  getSkillManaCost,
  getSkillCooldownSeconds,
  getSkillDurationSeconds,
  getNextArtifactCost,
  getArtifactUpgradeCost,
  computePrestigePreview,
} from '../core/formulas.js';
import { ROLE_LABELS, getHeroMilestoneItems, MAX_HERO_STAR } from '../data/heroes.js';
import { formatArtifactBonus } from '../data/artifacts.js';
import { EQUIP_SLOTS, getEquipmentEnhanceCost, getEffectiveEquipmentStats, MAX_EQUIP_ENHANCE } from '../data/equipment.js';
import { canAllocateTalent } from '../data/talents.js';
import { getPixelIcon } from '../canvas/spriteFactory.js';

const TABS = [
  { id: 'hero', cn: '剑圣', en: 'HERO' },
  { id: 'heroes', cn: '伙伴', en: 'HEROES' },
  { id: 'artifacts', cn: '神器', en: 'ARTIFACTS' },
  { id: 'equipment', cn: '装备', en: 'GEAR' },
  { id: 'talents', cn: '天赋', en: 'TALENTS' },
];

export class PanelsController {
  constructor(store, data, hud, callbacks = {}) {
    this.store = store;
    this.data = data;
    this.skills = data.skills;
    this.heroes = data.heroes;
    this.artifacts = data.artifacts;
    this.talentPaths = data.talentPaths;
    this.hud = hud;
    this.callbacks = callbacks;
    this.affordUpdaters = [];

    this.el = {
      tabs: document.getElementById('panel-tabs'),
      list: document.getElementById('panel-list'),
      bulkButtons: Array.from(document.querySelectorAll('.btn-bulk')),
      btnPrestige: document.getElementById('btn-prestige'),
      prestigeSub: document.getElementById('prestige-sub'),
    };

    this.renderTabs();
    this.bindFooter();
    this.render(this.store.getState());
  }

  renderTabs() {
    this.el.tabs.innerHTML = '';
    for (const tab of TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'panel-tab';
      btn.id = `tab-btn-${tab.id}`;
      btn.dataset.tabId = tab.id;
      btn.setAttribute('role', 'tab');

      const cn = document.createElement('span');
      cn.className = 'tab-label-cn';
      cn.textContent = tab.cn;

      const en = document.createElement('span');
      en.className = 'tab-label-en';
      en.textContent = tab.en;

      const badge = document.createElement('span');
      badge.className = 'tab-badge hidden';
      badge.id = `tab-badge-${tab.id}`;

      btn.append(cn, en, badge);
      btn.addEventListener('click', () => {
        this.hud?.audio?.unlock?.();
        this.hud?.audio?.playClick?.();
        this.store.setActiveTab(tab.id);
      });
      this.el.tabs.appendChild(btn);
    }
  }

  bindFooter() {
    for (const btn of this.el.bulkButtons) {
      btn.addEventListener('click', () => {
        this.hud?.audio?.unlock?.();
        this.hud?.audio?.playClick?.();
        const mode = btn.dataset.buyMode;
        this.store.setBuyMode(mode);
      });
    }

    this.el.btnPrestige.addEventListener('click', () => {
      if (typeof this.callbacks.onOpenPrestige === 'function') {
        this.callbacks.onOpenPrestige();
      }
    });
  }

  updateBadgesAndFooter(state) {
    const fmt = state.settings.numberFormat;
    const cfg = this.store.config;

    // 剑圣或已解锁技能可升级 -> 剑圣红点
    const smCost = getSwordmasterUpgradeCost(state.swordmasterLevel, 'x1', state.gold, cfg);
    const anySkillAffordable = this.skills.some((s) => {
      const lv = state.skills?.[s.id]?.level ?? 0;
      if (lv <= 0) return false;
      return state.gold.gte(getSkillUpgradeCost(s, lv, state.stage));
    });
    const growth = cfg?.balance?.hero_cost_growth ?? 1.27;
    const anyHeroAffordable = this.heroes.some((h) => {
      const lv = state.heroes[h.id] ?? 0;
      if (getHeroUpgradeCost(h.base_cost, lv, 'x1', state.gold, growth).canAfford) return true;
      if (lv > 0) {
        const starInfo = getHeroStarUpgradeCost(h, state.heroStars?.[h.id] ?? 0, state.stage);
        if (!starInfo.isMaxed && state.gold.gte(starInfo.cost)) return true;
      }
      return false;
    });
    const ownedCount = Object.keys(state.artifacts ?? {}).length;
    const nextArtifactCost = getNextArtifactCost(ownedCount);
    const canDrawArtifact = state.relics.gte(nextArtifactCost) && ownedCount < this.artifacts.length;
    const canUpgradeArtifact = this.artifacts.some((a) => {
      const lv = state.artifacts?.[a.id] ?? 0;
      if (lv <= 0) return false;
      const info = getArtifactUpgradeCost(a, lv, 'x1', state.relics);
      return !info.isMaxed && info.canAfford;
    });
    const hasEquipDrop = Boolean(state.pendingEquipmentDrop);
    const anyEquipEnhanceAffordable = EQUIP_SLOTS.some((slot) => {
      const item = state.equipment?.[slot.key];
      if (!item) return false;
      const enh = getEquipmentEnhanceCost(item, state.stage);
      return !enh.isMaxed && state.gold.gte(enh.cost);
    });
    const hasTalentPts = state.talentPointsTotal > state.talentPointsSpent;

    this.setBadge('hero', smCost.canAfford || anySkillAffordable);
    this.setBadge('heroes', anyHeroAffordable);
    this.setBadge('artifacts', canDrawArtifact || canUpgradeArtifact);
    this.setBadge('equipment', hasEquipDrop || anyEquipEnhanceAffordable);
    this.setBadge('talents', hasTalentPts);

    // 同步转生按钮与收益预览
    const preview = computePrestigePreview(state, this.data, cfg);
    this.el.btnPrestige.classList.toggle('is-locked', !preview.canPrestige);
    if (preview.canPrestige) {
      const ratioNum = preview.damageGainMult.toNumber();
      const ratioStr = ratioNum >= 100 ? formatBigNumber(preview.damageGainMult, fmt) : ratioNum.toFixed(2);
      this.el.prestigeSub.textContent = `+${formatBigNumber(preview.pendingRelics, fmt)}圣物 · 伤害×${ratioStr}`;
    } else if (preview.unlocked) {
      this.el.prestigeSub.textContent = `推至第${preview.unlockStage}关可结算 · 点此预览`;
    } else {
      this.el.prestigeSub.textContent = `第${preview.unlockStage}关解锁 (${preview.highestStage}/${preview.unlockStage}) · 点此预览`;
    }
  }

  /**
   * 仅原地刷新按钮可买态、MAX 预览数量与页签红点，避免金币入账时重建 DOM 打断点击
   */
  syncAffordability(state) {
    this.updateBadgesAndFooter(state);
    for (const updater of this.affordUpdaters) {
      updater(state);
    }
  }

  render(state) {
    const activeTab = state.ui.activeTab;
    const buyMode = state.ui.buyMode;
    const fmt = state.settings.numberFormat;
    const prevScroll = this.el.list.scrollTop;

    for (const tab of TABS) {
      const btn = document.getElementById(`tab-btn-${tab.id}`);
      if (!btn) continue;
      const isActive = tab.id === activeTab;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }

    for (const btn of this.el.bulkButtons) {
      btn.classList.toggle('is-active', btn.dataset.buyMode === buyMode);
    }

    this.updateBadgesAndFooter(state);
    this.affordUpdaters = [];

    this.el.list.innerHTML = '';
    if (activeTab === 'hero') {
      this.renderHeroTab(state, fmt);
    } else if (activeTab === 'heroes') {
      this.renderCompanionsTab(state, fmt);
    } else if (activeTab === 'artifacts') {
      this.renderArtifactsTab(state, fmt);
    } else if (activeTab === 'equipment') {
      this.renderEquipmentTab(state);
    } else if (activeTab === 'talents') {
      this.renderTalentsTab(state);
    }

    this.el.list.scrollTop = prevScroll;
    this.hud?.renderTutorial?.(state);
  }

  setBadge(tabId, visible) {
    const el = document.getElementById(`tab-badge-${tabId}`);
    if (el) el.classList.toggle('hidden', !visible);
  }

  renderHeroTab(state, fmt) {
    const buyMode = state.ui.buyMode;
    const cfg = this.store.config;
    const mults = computeMultipliers(state, this.data, cfg);
    const smCost = getSwordmasterUpgradeCost(state.swordmasterLevel, buyMode, state.gold, cfg);
    const totalTap = computeTapDamage(state, this.data, cfg, { mults, forceCrit: false }).damage;
    const nextUnlockedSkill = this.skills.find((s) => state.swordmasterLevel < s.unlock_level);

    const card = this.createCard({
      iconKey: 'swordmaster',
      name: '浪人剑圣',
      level: `Lv.${state.swordmasterLevel}`,
      sub: `当前点击伤害：${formatBigNumber(totalTap, fmt)}`,
      detail: nextUnlockedSkill
        ? `升至 Lv.${nextUnlockedSkill.unlock_level} 解锁「${nextUnlockedSkill.name}」`
        : '全部 6 大主动技能已解锁',
      primary: true,
      btnTop: `升级 +${smCost.levels}`,
      btnCost: `${formatBigNumber(smCost.cost, fmt)} 金`,
      disabled: !smCost.canAfford,
      onClick: () => this.callbacks.onUpgradeSwordmaster?.(),
    });
    const smBtn = card.querySelector('.btn-upgrade');
    this.affordUpdaters.push((st) => {
      const next = getSwordmasterUpgradeCost(st.swordmasterLevel, st.ui.buyMode, st.gold, cfg);
      this.patchUpgradeButton(smBtn, `升级 +${next.levels}`, `${formatBigNumber(next.cost, st.settings.numberFormat)} 金`, !next.canAfford);
    });
    this.el.list.appendChild(card);

    for (const skill of this.skills) {
      const skState = state.skills?.[skill.id] ?? { level: 0 };
      const lv = skState.level ?? 0;
      const unlocked = state.swordmasterLevel >= skill.unlock_level || lv > 0;
      const effLv = Math.max(1, lv);
      const effPct = Math.round((getSkillEffectMult(effLv) - 1) * 100);
      const effMana = getSkillManaCost(skill, mults);
      const dur = getSkillDurationSeconds(skill, mults);
      const cd = getSkillCooldownSeconds(skill, mults);
      const cost = getSkillUpgradeCost(skill, effLv, state.stage);
      const canAfford = unlocked && state.gold.gte(cost);

      const modeText = dur > 0
        ? `持续 ${dur.toFixed(0)}s · 灵力驱动`
        : `瞬发 (间隔 ${cd.toFixed(1)}s)`;

      const skillCard = this.createCard({
        iconKey: skill.iconKey,
        name: skill.name,
        tag: `耗蓝 ${effMana} MP`,
        tagClass: 'tag-utility',
        level: unlocked ? `Lv.${effLv}` : `Lv.${skill.unlock_level}解锁`,
        sub: skill.desc,
        detail: unlocked
          ? `效果 +${effPct}% · ${modeText} · 费随关卡涨`
          : `${modeText} · 剑圣 Lv.${skill.unlock_level} 解锁`,
        extraClass: unlocked ? 'is-skill-unlocked' : '',
        btnTop: unlocked ? '升级 +1' : '未解锁',
        btnCost: unlocked ? `${formatBigNumber(cost, fmt)} 金` : `剑圣Lv.${skill.unlock_level}`,
        disabled: !canAfford,
        onClick: () => this.callbacks.onUpgradeSkill?.(skill.id),
      });
      if (unlocked) {
        const skBtn = skillCard.querySelector('.btn-upgrade');
        this.affordUpdaters.push((st) => {
          const curLv = Math.max(1, st.skills?.[skill.id]?.level ?? 1);
          const nextCost = getSkillUpgradeCost(skill, curLv, st.stage);
          this.patchUpgradeButton(skBtn, '升级 +1', `${formatBigNumber(nextCost, st.settings.numberFormat)} 金`, st.gold.lt(nextCost));
        });
      }
      this.el.list.appendChild(skillCard);
    }
  }

  renderCompanionsTab(state, fmt) {
    const buyMode = state.ui.buyMode;
    const cfg = this.store.config;
    const growth = cfg?.balance?.hero_cost_growth ?? 1.27;
    const mults = computeMultipliers(state, this.data, cfg);
    const hiredCount = this.heroes.filter((h) => (state.heroes?.[h.id] ?? 0) > 0).length;
    const breakdown = getCompanionDpsBreakdown(state, this.heroes, mults);
    const totalDps = breakdown.totalDps.mul(mults.skillHeroSpeedMult);
    const baseCrit = mults.baseCritChance ?? Math.max(0.1, mults.critChance - (state?.fever?.active ? 0.3 : 0));
    const expectedCritFactor = 1 + Math.min(0.95, Math.max(0, baseCrit)) * Math.max(0, mults.critDmgMult - 1);
    const tapDpsEst = computeTapDamage(state, this.data, cfg, { mults, forceCrit: false }).damage.mul(3.5 * expectedCritFactor);
    const combined = totalDps.add(tapDpsEst);
    const sharePct = combined.gt(0)
      ? Math.round(Math.min(100, Math.max(0, totalDps.div(combined).toNumber() * 100)))
      : 0;
    const capHint = breakdown.isCapped ? ' · 已达上限' : '';

    const banner = document.createElement('div');
    banner.className = 'panel-summary-banner';
    banner.innerHTML = `<span>集结 <strong>${hiredCount}/${this.heroes.length}</strong> · 伙伴DPS <strong>${formatBigNumber(totalDps, fmt)}</strong> (占总伤 <strong>${sharePct}%</strong>${capHint})</span><span>${this.formatBuyModeLabel(buyMode)}</span>`;
    this.el.list.appendChild(banner);

    if (state.pet?.unlocked) {
      const petNote = document.createElement('div');
      petNote.className = 'panel-summary-banner is-pet-banner';
      petNote.innerHTML = `<span>灵兽·毛毛已随行 · 每 20 击喷射青蓝灵焰</span><strong>${state.pet.tapCounter}/20</strong>`;
      this.el.list.appendChild(petNote);
    }

    for (const hero of this.heroes) {
      const lv = state.heroes[hero.id] ?? 0;
      const star = state.heroStars?.[hero.id] ?? 0;
      const dpsNow = lv > 0
        ? getHeroSingleEffectiveDps(hero, state, mults, this.heroes)
        : BigNumber.from(hero.base_dps).mul(0.85).mul(mults.heroBaseDpsMult ?? mults.heroDpsMult);
      const linkPct = lv > 0
        ? Math.round(getHeroTapLinkRatio(hero, lv, star) * 100)
        : Math.round(getHeroTapLinkRatio(hero, 1, 0) * 100);
      const upgrade = getHeroUpgradeCost(hero.base_cost, lv, buyMode, state.gold, growth);
      const roleLabel = ROLE_LABELS[hero.role] ?? hero.role;
      const milestones = getHeroMilestoneItems(hero.milestones);
      const nextMsLv = milestones.find((m) => lv < m.lv)?.lv ?? null;

      const extraWrap = document.createElement('div');
      if (hero.skill) {
        const skLine = document.createElement('div');
        skLine.className = 'hero-skill-line';
        skLine.textContent = `绝技·${hero.skill.name}：${hero.skill.desc}`;
        extraWrap.appendChild(skLine);
      }

      if (lv > 0) {
        const starBar = document.createElement('div');
        starBar.className = 'hero-star-bar';
        if (star > 0) {
          const starBadge = document.createElement('span');
          starBadge.className = 'hero-star-badge';
          starBadge.textContent = `★${star}`;
          starBar.appendChild(starBadge);
        }
        const starInfo = getHeroStarUpgradeCost(hero, star, state.stage);
        if (starInfo.isMaxed) {
          const maxSpan = document.createElement('span');
          maxSpan.className = 'hero-star-max';
          maxSpan.textContent = `已满星 ★${MAX_HERO_STAR}`;
          starBar.appendChild(maxSpan);
        } else {
          const starBtn = document.createElement('button');
          starBtn.type = 'button';
          const canStar = state.gold.gte(starInfo.cost);
          starBtn.className = canStar ? 'btn-star-up' : 'btn-star-up is-disabled';
          starBtn.disabled = !canStar;
          starBtn.textContent = `升星 ★${starInfo.nextStar} · ${formatBigNumber(starInfo.cost, fmt)}金`;
          starBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (starBtn.disabled) return;
            this.callbacks.onStarUpHero?.(hero.id);
          });
          starBar.appendChild(starBtn);
          this.affordUpdaters.push((st) => {
            const curStar = st.heroStars?.[hero.id] ?? 0;
            const nxt = getHeroStarUpgradeCost(hero, curStar, st.stage);
            if (nxt.isMaxed) {
              starBtn.disabled = true;
              starBtn.className = 'btn-star-up is-disabled';
              starBtn.textContent = `已满星 ★${MAX_HERO_STAR}`;
            } else {
              const afford = st.gold.gte(nxt.cost);
              starBtn.disabled = !afford;
              starBtn.className = afford ? 'btn-star-up' : 'btn-star-up is-disabled';
              starBtn.textContent = `升星 ★${nxt.nextStar} · ${formatBigNumber(nxt.cost, st.settings.numberFormat)}金`;
            }
          });
        }
        extraWrap.appendChild(starBar);
      }

      const msRow = document.createElement('div');
      msRow.className = 'milestone-row';
      for (const m of milestones) {
        const chip = document.createElement('span');
        const reached = lv >= m.lv;
        chip.className = `milestone-chip${reached ? ' is-reached' : (m.lv === nextMsLv ? ' is-next' : '')}`;
        chip.textContent = m.label;
        msRow.appendChild(chip);
      }
      extraWrap.appendChild(msRow);

      const card = this.createCard({
        iconKey: `hero_${hero.id}`,
        name: hero.name,
        tag: roleLabel,
        tagClass: 'tag-role',
        level: star > 0 ? `Lv.${lv} ★${star}` : `Lv.${lv}`,
        sub: lv > 0
          ? `DPS：${formatBigNumber(dpsNow, fmt)} · 联动点按 +${linkPct}%`
          : `雇佣即联动点按DPS +${linkPct}%`,
        extraNode: extraWrap,
        extraClass: lv > 0 ? 'is-owned-hero' : '',
        btnTop: lv === 0 ? `雇佣 +${upgrade.levels}` : `升级 +${upgrade.levels}`,
        btnCost: `${formatBigNumber(upgrade.cost, fmt)} 金`,
        disabled: !upgrade.canAfford,
        onClick: () => this.callbacks.onUpgradeHero?.(hero.id),
      });

      const hBtn = card.querySelector('.btn-upgrade');
      this.affordUpdaters.push((st) => {
        const curLv = st.heroes?.[hero.id] ?? 0;
        const next = getHeroUpgradeCost(hero.base_cost, curLv, st.ui.buyMode, st.gold, growth);
        this.patchUpgradeButton(
          hBtn,
          curLv === 0 ? `雇佣 +${next.levels}` : `升级 +${next.levels}`,
          `${formatBigNumber(next.cost, st.settings.numberFormat)} 金`,
          !next.canAfford
        );
      });
      this.el.list.appendChild(card);
    }
  }

  renderArtifactsTab(state, fmt) {
    const ownedCount = Object.keys(state.artifacts ?? {}).length;
    const allOwned = ownedCount >= this.artifacts.length;
    const nextCost = getNextArtifactCost(ownedCount);
    const buyMode = state.ui.buyMode;

    const banner = document.createElement('div');
    banner.className = 'panel-summary-banner';
    const text = document.createElement('span');
    text.innerHTML = allOwned
      ? `已集齐全部神器：<strong>${ownedCount} / ${this.artifacts.length}</strong>`
      : `已收录：<strong>${ownedCount} / ${this.artifacts.length}</strong> · 抽取 <strong>${formatBigNumber(nextCost, fmt)}</strong> 圣物`;
    const drawBtn = document.createElement('button');
    drawBtn.type = 'button';
    drawBtn.className = 'panel-action-btn';
    drawBtn.textContent = allOwned ? '已集齐' : '抽取神器';
    drawBtn.disabled = allOwned || state.relics.lt(nextCost);
    drawBtn.addEventListener('click', () => this.callbacks.onDrawArtifact?.());
    banner.append(text, drawBtn);
    this.el.list.appendChild(banner);

    const sorted = [...this.artifacts].sort((a, b) => {
      const aOwned = (state.artifacts?.[a.id] ?? 0) > 0 ? 0 : 1;
      const bOwned = (state.artifacts?.[b.id] ?? 0) > 0 ? 0 : 1;
      return aOwned - bOwned;
    });

    for (const artifact of sorted) {
      const lv = state.artifacts?.[artifact.id] ?? 0;
      const owned = lv > 0;
      const capText = artifact.max_level ? `上限 Lv.${artifact.max_level}` : '无上限';
      const iconKey =
        artifact.category === 'economy'
          ? 'artifact_economy'
          : artifact.category === 'damage'
            ? 'artifact_damage'
            : 'artifact_utility';

      if (owned) {
        const upg = getArtifactUpgradeCost(artifact, lv, buyMode, state.relics);
        const bonusText = formatArtifactBonus(artifact, lv);
        const card = this.createCard({
          iconKey,
          name: artifact.name,
          tag: artifact.categoryLabel,
          tagClass: `tag-${artifact.category}`,
          level: `Lv.${lv}`,
          sub: `当前效果：${bonusText}`,
          detail: `${artifact.desc} · ${capText}`,
          extraClass: 'is-skill-unlocked',
          btnTop: upg.isMaxed ? '已满级' : `升级 +${upg.levels}`,
          btnCost: upg.isMaxed ? `Lv.${artifact.max_level}` : `${formatBigNumber(upg.cost, fmt)} 圣物`,
          disabled: upg.isMaxed || !upg.canAfford,
          onClick: () => this.callbacks.onUpgradeArtifact?.(artifact.id),
        });
        this.el.list.appendChild(card);
      } else {
        const card = this.createCard({
          iconKey,
          name: artifact.name,
          tag: artifact.categoryLabel,
          tagClass: `tag-${artifact.category}`,
          level: '未获得',
          sub: artifact.desc,
          detail: `${capText} · 消耗圣物随机抽取（不重复）`,
          btnTop: '未收录',
          btnCost: '待抽取',
          disabled: true,
        });
        this.el.list.appendChild(card);
      }
    }
  }

  renderEquipmentTab(state) {
    const fmt = state.settings.numberFormat;
    const drop = state.pendingEquipmentDrop;
    const banner = document.createElement('div');
    banner.className = 'panel-summary-banner';
    const text = document.createElement('span');
    text.innerHTML = drop
      ? `地面掉落：<strong>[${drop.rarityLabel}] ${drop.name}</strong>`
      : '3 槽装备可消耗金币强化 · <strong>费用随关卡涨</strong>';
    banner.appendChild(text);

    if (drop) {
      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'panel-action-btn is-equip-pick';
      pickBtn.textContent = '拾取对比';
      pickBtn.addEventListener('click', () => this.callbacks.onOpenEquipDrop?.());
      banner.appendChild(pickBtn);
    }
    this.el.list.appendChild(banner);

    for (const slot of EQUIP_SLOTS) {
      const equipped = state.equipment?.[slot.key];
      const eff = equipped ? getEffectiveEquipmentStats(equipped) : null;
      const enhInfo = equipped ? getEquipmentEnhanceCost(equipped, state.stage) : null;
      const canEnhance = Boolean(equipped && !enhInfo.isMaxed && state.gold.gte(enhInfo.cost));

      const card = this.createCard({
        iconKey: slot.iconKey,
        name: equipped ? equipped.name : slot.name,
        tag: equipped ? equipped.rarityLabel : undefined,
        tagClass: equipped ? `tag-rarity-${equipped.rarity}` : '',
        level: equipped ? (eff.enhanceLevel > 0 ? `Lv.${equipped.stage} +${eff.enhanceLevel}` : `Lv.${equipped.stage}`) : '空槽',
        sub: equipped ? eff.summaryText : `主词条：${slot.statHint}`,
        detail: equipped
          ? `${slot.name} · 评分 ${eff.score} · 分解 ${equipped.salvageRelics} 圣物`
          : '逢 5 / 10 关大 Boss 首次必掉，后续 35% 概率掉落',
        extraClass: equipped ? `is-rarity-${equipped.rarity}` : '',
        btnTop: equipped ? (enhInfo.isMaxed ? '已满级' : `强化 +${enhInfo.nextLevel}`) : '待拾取',
        btnCost: equipped ? (enhInfo.isMaxed ? `MAX +${MAX_EQUIP_ENHANCE}` : `${formatBigNumber(enhInfo.cost, fmt)} 金`) : '普通→传说',
        disabled: !canEnhance,
        onClick: equipped ? () => this.callbacks.onEnhanceEquipment?.(slot.key) : null,
      });

      if (equipped && !enhInfo.isMaxed) {
        const eqBtn = card.querySelector('.btn-upgrade');
        this.affordUpdaters.push((st) => {
          const item = st.equipment?.[slot.key];
          if (!item) return;
          const next = getEquipmentEnhanceCost(item, st.stage);
          if (next.isMaxed) {
            this.patchUpgradeButton(eqBtn, '已满级', `MAX +${MAX_EQUIP_ENHANCE}`, true);
          } else {
            this.patchUpgradeButton(
              eqBtn,
              `强化 +${next.nextLevel}`,
              `${formatBigNumber(next.cost, st.settings.numberFormat)} 金`,
              st.gold.lt(next.cost)
            );
          }
        });
      }
      this.el.list.appendChild(card);
    }
  }

  renderTalentsTab(state) {
    const available = Math.max(0, state.talentPointsTotal - state.talentPointsSpent);
    const banner = document.createElement('div');
    banner.className = 'panel-summary-banner';
    const text = document.createElement('span');
    text.innerHTML = `可用天赋点：<strong>${available}</strong> · 每首通 10 关获 1 点`;
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'panel-action-btn';
    resetBtn.textContent = '免费洗点';
    resetBtn.disabled = state.talentPointsSpent === 0;
    resetBtn.addEventListener('click', () => this.callbacks.onRespecTalents?.());
    banner.append(text, resetBtn);
    this.el.list.appendChild(banner);

    const grid = document.createElement('div');
    grid.className = 'talent-grid';

    for (const path of this.talentPaths) {
      const col = document.createElement('div');
      col.className = 'talent-col';

      const title = document.createElement('div');
      title.className = `talent-col-title ${path.cssClass}`;
      title.textContent = path.name;
      col.appendChild(title);

      for (const node of path.nodes) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const lv = state.talents?.[node.id] ?? 0;
        const maxLv = node.maxLevel ?? 1;
        const isMaxed = lv >= maxLv;
        const prereqMet = !node.prereq || (state.talents?.[node.prereq] ?? 0) >= 1;
        const canBuy = canAllocateTalent(state, node);

        btn.className = 'talent-node';
        if (isMaxed) btn.classList.add('is-maxed', 'is-allocated');
        else if (lv > 0) btn.classList.add('is-allocated');
        if (canBuy) btn.classList.add('is-can-buy');
        else if (!prereqMet) btn.classList.add('is-locked-prereq');

        const tierEl = document.createElement('div');
        tierEl.className = 'talent-node-tier';
        tierEl.textContent = `T${node.tier} · Lv.${lv}/${maxLv}`;

        const nameEl = document.createElement('div');
        nameEl.className = 'talent-node-name';
        nameEl.textContent = node.name;

        const descEl = document.createElement('div');
        descEl.className = 'talent-node-desc';
        descEl.textContent = node.desc;

        btn.append(tierEl, nameEl, descEl);
        btn.addEventListener('click', () => {
          this.callbacks.onAllocateTalent?.(node.id);
        });
        col.appendChild(btn);
      }

      grid.appendChild(col);
    }

    this.el.list.appendChild(grid);
  }

  formatBuyModeLabel(buyMode) {
    if (buyMode === 'x10') return '×10';
    if (buyMode === 'max') return 'MAX';
    return '×1';
  }

  patchUpgradeButton(btn, topText, costText, disabled) {
    if (!btn) return;
    btn.disabled = disabled;
    btn.className = disabled ? 'btn-upgrade is-disabled' : 'btn-upgrade';
    const topSpan = btn.querySelector('.btn-upgrade-top');
    const costSpan = btn.querySelector('.btn-upgrade-cost');
    if (topSpan) topSpan.textContent = topText;
    if (costSpan) costSpan.textContent = costText;
  }

  createCard({ iconKey, name, tag, tagClass, level, sub, detail, extraNode = null, extraClass = '', primary = false, btnTop, btnCost, disabled = false, onClick = null }) {
    const card = document.createElement('article');
    card.className = `item-card${primary ? ' is-primary' : ''}${extraClass ? ` ${extraClass}` : ''}`;

    const iconBox = document.createElement('div');
    iconBox.className = 'item-icon-box';
    const img = document.createElement('img');
    img.className = 'pixel-icon';
    img.src = getPixelIcon(iconKey);
    img.alt = name;
    iconBox.appendChild(img);

    const info = document.createElement('div');
    info.className = 'item-info';

    const titleLine = document.createElement('div');
    titleLine.className = 'item-title-line';

    const nameEl = document.createElement('span');
    nameEl.className = 'item-name';
    nameEl.textContent = name;
    titleLine.appendChild(nameEl);

    if (tag) {
      const tagEl = document.createElement('span');
      tagEl.className = `item-tag ${tagClass ?? ''}`;
      tagEl.textContent = tag;
      titleLine.appendChild(tagEl);
    }

    if (level) {
      const lvEl = document.createElement('span');
      lvEl.className = 'item-level';
      lvEl.textContent = level;
      titleLine.appendChild(lvEl);
    }

    const subEl = document.createElement('div');
    subEl.className = 'item-sub';
    subEl.textContent = sub;

    info.append(titleLine, subEl);

    if (detail) {
      const detailEl = document.createElement('div');
      detailEl.className = 'item-sub-detail';
      detailEl.textContent = detail;
      info.appendChild(detailEl);
    }

    if (extraNode) {
      info.appendChild(extraNode);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = disabled ? 'btn-upgrade is-disabled' : 'btn-upgrade';
    btn.disabled = disabled;

    const topSpan = document.createElement('span');
    topSpan.className = 'btn-upgrade-top';
    topSpan.textContent = btnTop;

    const costSpan = document.createElement('span');
    costSpan.className = 'btn-upgrade-cost';
    costSpan.textContent = btnCost;

    btn.append(topSpan, costSpan);
    if (onClick) {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        onClick();
      });
    }

    card.append(iconBox, info, btn);
    return card;
  }
}
