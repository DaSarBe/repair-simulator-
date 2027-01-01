// 聯賽四級：純邏輯。里民盃就是原本的週末賽事（racers.js 的 raceDay），往上幾級在它上面加倍
// mult 報名費和獎金倍率；pace 對手配速倍率；add、floor 對手實力（raceDay 的 strength，game.js 開賽前還會乘 .82）
export const LEAGUE = [
  { id: 'town', name: '里民盃', mult: 1, pace: 1, add: 0, floor: 0, text: '里長親自鳴槍，槍是鞭炮。', cheer: '' },
  { id: 'south', name: '南部挑戰賽', mult: 1.8, pace: 1.02, add: .14, floor: .5, text: '南部的好手都來了，有人開了三小時的車只為了跟你比。', cheer: '里長說：「出了這個里，撞到人不要說認識我。」' },
  { id: 'nation', name: '全國大賽', mult: 3, pace: 1.04, add: .27, floor: .7, text: '有轉播。雖然是地方台，而且在半夜重播。', cheer: '你媽已經打給所有親戚，叫大家半夜三點起來看重播。' },
  { id: 'ocean', name: '太平洋邀請賽', mult: 5, pace: 1.06, add: .4, floor: .88, text: '邀請函是用漂流瓶寄來的，很有誠意。', cheer: '邀請函上寫：「久仰大名」。名字寫錯了，但很久仰。' },
];
const r100 = n => Math.round(n / 100) * 100;
export const unlocked = (g, i) => i === 0 || g.top3[i - 1] >= 2 || g.wins[i - 1] >= 1;
export const topTier = g => { let i = 0; while (i < LEAGUE.length - 1 && unlocked(g, i + 1)) i++; return i; };
// d 是 raceDay() 的結果
export function leagueDay(d, i = 0) {
  const t = LEAGUE[i] || LEAGUE[0];
  if (!d.race || !i) return { ...d, tier: 0 };
  return { ...d, tier: i, pace: t.pace, name: t.name, strength: Math.min(1.2, Math.max(t.floor, d.strength + t.add)), purse: d.purse.map(v => r100(v * t.mult)), fee: r100(d.fee * t.mult) };
}
export function recordRace(g, i, pos) {
  if (pos <= 3) g.top3[i]++;
  if (pos === 1) g.wins[i]++;
}
