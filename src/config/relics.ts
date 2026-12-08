import type { MerchantOffer, RelicConfig, RelicId } from '../types';

export const MERCHANT_REROLL_COST = 20;

export const RELICS: Record<RelicId, RelicConfig> = {
  phoenix_doll: {
    id: 'phoenix_doll',
    name: '替死草人',
    rarity: 'legendary',
    color: '#ffe066',
    desc: '承受致命伤时免死 1 次，震退敌阵并立即回复 45% 生命',
    costSouls: 65,
  },
  copy_gourd: {
    id: 'copy_gourd',
    name: '聚宝乾坤葫',
    rarity: 'epic',
    color: '#62f0d4',
    desc: '拾取飞剑时 28% 概率凭空复制 1 把同阶同名飞剑',
    costSouls: 50,
  },
  thorn_shell: {
    id: 'thorn_shell',
    name: '玄龟反甲壳',
    rarity: 'rare',
    color: '#7ef7a8',
    desc: '受到直接伤害时向攻击者反弹 45% 伤害并触发震波',
    costSouls: 42,
  },
  dash_thunder: {
    id: 'dash_thunder',
    name: '九霄引雷诏',
    rarity: 'epic',
    color: '#b894ff',
    desc: '每次使用位移闪现落地时，自动向近敌劈落 2 道天雷',
    costSouls: 48,
  },
  kill_giant: {
    id: 'kill_giant',
    name: '噬魂魔戒',
    rarity: 'legendary',
    color: '#ff5c78',
    desc: '每斩杀 1 名敌人永久 +6% 全剑攻击与 +12 最大生命（无上限）',
    costSouls: 60,
  },
  dual_element: {
    id: 'dual_element',
    name: '霜火同源印',
    rarity: 'epic',
    color: '#ff9654',
    desc: '冰刀命中额外引燃灼烧，火刀命中额外触发寒霜减速',
    costSouls: 46,
  },
  beast_bell: {
    id: 'beast_bell',
    name: '万兽御灵铃',
    rarity: 'epic',
    color: '#7be8ff',
    desc: '随行灵兽技能冷却 -35%、伤害 +40%，灵兽上限扩至 4 只',
    costSouls: 52,
  },
  greed_seal: {
    id: 'greed_seal',
    name: '贪婪聚财印',
    rarity: 'rare',
    color: '#ffd452',
    desc: '战功灵魄与局末灵石收益 +45%，斩杀额外掉 1 把高阶飞剑',
    costSouls: 44,
  },
};

export const RELIC_LIST: readonly RelicConfig[] = Object.values(RELICS);

export function rollMerchantOffers(ownedRelics: RelicId[], discountMult = 1): MerchantOffer[] {
  const pool = RELIC_LIST.filter((r) => !ownedRelics.includes(r.id));
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const offers: MerchantOffer[] = [];
  const price = (base: number) => Math.max(12, Math.round(base * discountMult));

  // Slot 1 & 2: Soul-coin Relic purchases (fallback to repeatable Temper ATK & Tier-4 Sword Pack!)
  for (let i = 0; i < 2; i++) {
    const r = shuffled[i];
    if (r) {
      offers.push({
        offerId: `buy_${r.id}`,
        kind: 'relic',
        relicId: r.id,
        title: r.name,
        desc: r.desc,
        color: r.color,
        costType: 'souls',
        costValue: price(r.costSouls),
      });
    } else if (i === 0) {
      offers.push({
        offerId: `temper_atk_${Math.floor(Math.random() * 9999)}`,
        kind: 'temper_atk',
        title: '玄火淬剑丹',
        desc: '本局永久提升 +12% 全剑攻击与 +24 最大气血（可无限叠加）',
        color: '#ff9654',
        costType: 'souls',
        costValue: price(36),
      });
    } else {
      offers.push({
        offerId: `sword_pack_${Math.floor(Math.random() * 9999)}`,
        kind: 'sword_pack',
        title: '天品神兵匣',
        desc: '立即获得 2 把天品(4阶)元素飞剑，直接冲刺流派觉醒',
        color: '#ffd859',
        costType: 'souls',
        costValue: price(45),
      });
    }
  }

  // Slot 3: Slay-the-Spire style Blood Pact! Sacrifice 30% HP for a free Relic or Divine Sword!
  const bloodRelic = shuffled[2];
  if (bloodRelic) {
    offers.push({
      offerId: `blood_${bloodRelic.id}`,
      kind: 'relic',
      relicId: bloodRelic.id,
      title: `血契 · ${bloodRelic.name}`,
      desc: bloodRelic.desc,
      color: '#ff5268',
      costType: 'hp_pct',
      costValue: 30,
    });
  } else {
    offers.push({
      offerId: `blood_divine_sword_${Math.floor(Math.random() * 9999)}`,
      kind: 'divine_sword',
      title: '血契 · 绝世神剑',
      desc: '献祭 30% 当前生命，当场铸成 1 把神品(6阶)元素神兵！',
      color: '#ff5268',
      costType: 'hp_pct',
      costValue: 30,
    });
  }

  return offers;
}
