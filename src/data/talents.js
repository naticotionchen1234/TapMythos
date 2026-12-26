export const DEFAULT_TALENT_PATHS = [
  {
    key: 'slash_path',
    cssClass: 'path-slash',
    name: '斩道系',
    subtitle: '手操爆发',
    iconKey: 'talent_slash',
    nodes: [
      { tier: 1, id: 'sharp_edge', name: '锋刃', desc: '点击伤害 +40%/级', maxLevel: 5, prereq: null },
      { tier: 2, id: 'wild_ink', name: '狂墨', desc: '狂热持续 +4s、倍率提升至 ×3', maxLevel: 1, prereq: 'sharp_edge' },
      { tier: 3, id: 'heaven_punish', name: '天诛', desc: '天降圣击支持跨 Boss 跳关', maxLevel: 1, prereq: 'wild_ink' },
    ],
  },
  {
    key: 'legion_path',
    cssClass: 'path-legion',
    name: '百鬼系',
    subtitle: '放置挂机',
    iconKey: 'talent_legion',
    nodes: [
      { tier: 1, id: 'comrades', name: '同袍', desc: '伙伴总 DPS +40%/级', maxLevel: 5, prereq: null },
      { tier: 2, id: 'fox_spirit', name: '灵狐附体', desc: '灵兽毛毛每秒自动点击 3 次', maxLevel: 1, prereq: 'comrades' },
      { tier: 3, id: 'dream_journey', name: '卧游', desc: '离线收益与离线推关效率 ×2', maxLevel: 1, prereq: 'fox_spirit' },
    ],
  },
  {
    key: 'fortune_path',
    cssClass: 'path-fortune',
    name: '天机系',
    subtitle: '经济速刷',
    iconKey: 'talent_fortune',
    nodes: [
      { tier: 1, id: 'wealth_gather', name: '聚财', desc: '全金币倍率 +40%/级', maxLevel: 5, prereq: null },
      { tier: 2, id: 'auspicious_qi', name: '瑞气', desc: '祥瑞精灵与宝箱妖刷新率 +50%', maxLevel: 1, prereq: 'wealth_gather' },
      { tier: 3, id: 'shrink_earth', name: '缩地', desc: '转生初始跳层（历史最高层的 30%～50%）', maxLevel: 3, prereq: 'auspicious_qi' },
    ],
  },
];

export function mergeTalentsConfig(configTalents) {
  if (!configTalents || typeof configTalents !== 'object') return DEFAULT_TALENT_PATHS;
  return DEFAULT_TALENT_PATHS.map((path) => {
    const defById = new Map(path.nodes.map((n) => [n.id, n]));
    const source = Array.isArray(configTalents[path.key]) ? configTalents[path.key] : path.nodes;
    return {
      ...path,
      nodes: source.map((node) => ({
        ...(defById.get(node.id) ?? { maxLevel: 1, prereq: null }),
        ...node,
      })),
    };
  });
}

function findTalentNode(nodeId, talentPaths = DEFAULT_TALENT_PATHS) {
  for (const path of talentPaths) {
    for (const node of path.nodes) {
      if (node.id === nodeId) return node;
    }
  }
  return null;
}

/**
 * 每首通 10 关发放 1 点天赋点（最高层 11/21/31... 即通关第 10/20/30... 关）
 */
export function syncTalentPoints(state) {
  const earned = Math.floor(Math.max(0, (state.highestStage ?? 1) - 1) / 10);
  const prev = state.talentPointsTotal ?? 0;
  if (earned > prev) {
    state.talentPointsTotal = earned;
    return earned - prev;
  }
  return 0;
}

export function canAllocateTalent(state, node) {
  if (!state || !node) return false;
  const available = (state.talentPointsTotal ?? 0) - (state.talentPointsSpent ?? 0);
  if (available <= 0) return false;
  const curLv = state.talents?.[node.id] ?? 0;
  const maxLv = node.maxLevel ?? 1;
  if (curLv >= maxLv) return false;
  if (node.prereq && (state.talents?.[node.prereq] ?? 0) < 1) return false;
  return true;
}

export function allocateTalent(state, nodeId, talentPaths = DEFAULT_TALENT_PATHS) {
  const node = findTalentNode(nodeId, talentPaths);
  if (!node) return { ok: false, reason: 'not_found' };
  const curLv = state.talents?.[node.id] ?? 0;
  const maxLv = node.maxLevel ?? 1;
  if (curLv >= maxLv) return { ok: false, reason: 'maxed' };
  if (node.prereq && (state.talents?.[node.prereq] ?? 0) < 1) {
    return { ok: false, reason: 'prereq' };
  }
  if ((state.talentPointsTotal ?? 0) - (state.talentPointsSpent ?? 0) <= 0) {
    return { ok: false, reason: 'no_points' };
  }
  if (!state.talents) state.talents = {};
  state.talents[node.id] = curLv + 1;
  state.talentPointsSpent = (state.talentPointsSpent ?? 0) + 1;
  return { ok: true, node, newLevel: curLv + 1 };
}

export function respecTalents(state) {
  const spent = state.talentPointsSpent ?? 0;
  if (spent <= 0) return { ok: false, refunded: 0 };
  for (const key of Object.keys(state.talents ?? {})) {
    state.talents[key] = 0;
  }
  state.talentPointsSpent = 0;
  return { ok: true, refunded: spent };
}

