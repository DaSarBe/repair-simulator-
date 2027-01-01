// 叫的零件要等外送：訂單放在 G.orders（跟著存檔），時間到了進庫存。時間用「第幾天幾點」換成遊戲分鐘
export const RUSH_MIN = 15, SLOW_MIN = 30;
export const minutes = G => (G.day - 1) * 1440 + G.time;
export const instant = G => !G.tut || G.served < 2; // 教學期間和前兩單：立刻到
// 下單。回傳 true 表示要等，false 表示已經在庫存裡了
export function order(G, kind, tier, min, who) {
  if (instant(G)) { G.inv[kind][tier]++; return false; }
  G.orders.push({ kind, tier, at: minutes(G) + min, who }); return true;
}
// 還在路上的（最快到的排前面）。給 who 就只看這位客人訂的和手機訂的
export const onWay = (G, kind, who, tier) => G.orders.filter(o => o.kind === kind && (!tier || o.tier === tier) && (!who || !o.who || o.who === who)).sort((a, b) => a.at - b.at);
export const minLeft = (G, o) => Math.max(1, Math.ceil(o.at - minutes(G)));
export function arrived(G) {
  const now = minutes(G), got = G.orders.filter(o => o.at <= now);
  if (got.length) { G.orders = G.orders.filter(o => o.at > now); for (const o of got) G.inv[o.kind][o.tier]++; }
  return got;
}
