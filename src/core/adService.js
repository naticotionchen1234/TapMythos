/**
 * 可插拔激励广告服务（当前默认 mock 模拟视频；上线微信小游戏只需调用 setProvider 注入 wx.createRewardedVideoAd 适配器）
 */

export const AD_PLACEMENTS = {
  BOSS_REVIVE: 'bossRevive',
  REWARD_DOUBLE: 'rewardDouble',
  MANA_REFILL: 'manaRefill',
};

export const DEFAULT_AD_SETTINGS = {
  enabled: true,
  bossRevive: true,
  rewardDouble: true,
  manaRefill: true,
};

export const AD_PLACEMENT_META = {
  [AD_PLACEMENTS.BOSS_REVIVE]: {
    label: '失败复活 · 续时 +20s',
    rewardDesc: '保留头目当前残血并立即续加 20 秒继续斩杀',
    durationSec: 3,
    cooldownSec: 0,
    wechatAdUnitId: 'adunit-REPLACE_BOSS_REVIVE',
  },
  [AD_PLACEMENTS.REWARD_DOUBLE]: {
    label: '奖励翻倍 · 2× 收益',
    rewardDesc: '本次离线挂机或祥瑞赐福金币直接翻倍领取',
    durationSec: 3,
    cooldownSec: 0,
    wechatAdUnitId: 'adunit-REPLACE_REWARD_DOUBLE',
  },
  [AD_PLACEMENTS.MANA_REFILL]: {
    label: '灵力补满 · 100% MP',
    rewardDesc: '立即回满全部灵力值（冷却 45 秒）',
    durationSec: 3,
    cooldownSec: 45,
    wechatAdUnitId: 'adunit-REPLACE_MANA_REFILL',
  },
};

/**
 * 微信小游戏适配模板（上线微信时取消注释并传入真实 adUnitId 表）：
 *
 * export function createWeChatAdProvider(wxApi, unitIdMap = {}) {
 *   const cache = new Map();
 *   return {
 *     name: 'wechat',
 *     show({ placement }) {
 *       return new Promise((resolve) => {
 *         const adUnitId = unitIdMap[placement] || AD_PLACEMENT_META[placement]?.wechatAdUnitId;
 *         if (!wxApi?.createRewardedVideoAd || !adUnitId) {
 *           resolve({ completed: false, reason: 'wx_unavailable' });
 *           return;
 *         }
 *         let ad = cache.get(placement);
 *         if (!ad) {
 *           ad = wxApi.createRewardedVideoAd({ adUnitId });
 *           cache.set(placement, ad);
 *         }
 *         const onClose = (res) => {
 *           ad.offClose(onClose);
 *           const ok = !res || Boolean(res.isEnded);
 *           resolve({ completed: ok, reason: ok ? 'completed' : 'cancelled' });
 *         };
 *         ad.onClose(onClose);
 *         ad.show().catch(() => ad.load().then(() => ad.show()).catch(() => {
 *           ad.offClose(onClose);
 *           resolve({ completed: false, reason: 'load_error' });
 *         }));
 *       });
 *     },
 *   };
 * }
 */

export class AdService {
  constructor(getSettingsFn = () => DEFAULT_AD_SETTINGS, mockPlayerFn = null) {
    this._getSettings = getSettingsFn;
    this._mockPlayer = mockPlayerFn;
    this._provider = null;
    this._cooldownUntil = new Map();
    this._busy = false;
  }

  setMockPlayer(mockPlayerFn) {
    this._mockPlayer = mockPlayerFn;
  }

  setProvider(provider) {
    this._provider = provider;
  }

  getProviderName() {
    return this._provider?.name || 'mock';
  }

  getSettings() {
    const raw = this._getSettings?.() ?? DEFAULT_AD_SETTINGS;
    return {
      enabled: raw.enabled !== false,
      bossRevive: raw.bossRevive !== false,
      rewardDouble: raw.rewardDouble !== false,
      manaRefill: raw.manaRefill !== false,
    };
  }

  isPlacementEnabled(placement) {
    const s = this.getSettings();
    if (!s.enabled) return false;
    return Boolean(s[placement]);
  }

  getCooldownRemaining(placement, nowMs = Date.now()) {
    const until = this._cooldownUntil.get(placement) ?? 0;
    return Math.max(0, (until - nowMs) / 1000);
  }

  startCooldown(placement, nowMs = Date.now()) {
    const cdSec = AD_PLACEMENT_META[placement]?.cooldownSec ?? 0;
    if (cdSec > 0) {
      this._cooldownUntil.set(placement, nowMs + cdSec * 1000);
    }
  }

  resetCooldowns() {
    this._cooldownUntil.clear();
  }

  async showRewardedAd(placement, meta = {}) {
    if (!this.isPlacementEnabled(placement)) {
      return { completed: false, reason: 'disabled', placement };
    }
    const cdRem = this.getCooldownRemaining(placement);
    if (cdRem > 0.05) {
      return { completed: false, reason: 'cooldown', cooldownRemaining: cdRem, placement };
    }
    if (this._busy) {
      return { completed: false, reason: 'busy', placement };
    }

    const baseMeta = AD_PLACEMENT_META[placement] ?? {
      label: '激励视频奖励',
      rewardDesc: '完整观看即可获得奖励',
      durationSec: 3,
      cooldownSec: 0,
    };
    const payload = {
      placement,
      label: meta.label || baseMeta.label,
      rewardDesc: meta.rewardDesc || baseMeta.rewardDesc,
      durationSec: meta.durationSec ?? baseMeta.durationSec,
    };

    this._busy = true;
    try {
      let result;
      if (this._provider && typeof this._provider.show === 'function') {
        result = await this._provider.show(payload);
      } else if (typeof this._mockPlayer === 'function') {
        result = await this._mockPlayer(payload);
      } else {
        result = { completed: true, reason: 'mock_headless' };
      }
      const completed = Boolean(result?.completed);
      if (completed) {
        this.startCooldown(placement);
      }
      return {
        completed,
        reason: result?.reason || (completed ? 'completed' : 'cancelled'),
        placement,
      };
    } finally {
      this._busy = false;
    }
  }
}
