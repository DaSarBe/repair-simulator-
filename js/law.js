// 晚上那一套的數字：罰款、風聲的後果、偷車收入、員警守門、二級機械的加成。純邏輯，不碰 DOM
const cl = (v, a, b) => Math.max(a, Math.min(b, v));

// 被抓：基本 2500＋每件贓物 600＋贓車 6000，或現金的兩成，取大的；上限 25000（不夠的由 cash() 記欠款）
export const caughtFine = (money, n, hot) => Math.min(25000, Math.max(2500 + n * 600 + (hot ? 6000 : 0), Math.round(money * .2)));

// 風聲 30 以上開始有後果，100 最嚴重
const over = h => cl((h - 30) / 70, 0, 1);
export const heatPace = h => 1 - .5 * over(h);          // 白天客人上門的速度
export const tipUp = h => 1 + .5 * over(h);             // 路燈哥情報的價錢
export const raidOdds = h => h < 30 ? 0 : .45 + .5 * over(h); // 隔天早上臨檢的機率
export const heatNote = h => h < 30 ? `風聲 ${h}：還沒人在傳你的事` : `風聲 ${h}：白天客人慢 ${Math.round((1 - heatPace(h)) * 100)}%、情報貴 ${Math.round((tipUp(h) - 1) * 100)}%、明早臨檢機率 ${Math.round(raidOdds(h) * 100)}%`;

export const GUARD = 30; // 逃進車廠後，員警在門口守幾秒（真實時間）

// 偷來的車整台拆：廢鐵價（依車的等級 1~3）。零件一律掉一級，趕著拆的嘛
export const SCRAP = [0, 650, 2750, 4900];
export const stolenTier = value => value > 2 ? 'std' : 'used';
// 舊存檔的自己開的車沒有記等級，看車型猜
export const carValue = own => own.value || (own.car === 'lux' ? 3 : own.car === 'suv' ? 2 : 1);

// 二級機械讓工錢變多的倍率
const WHEEL = /wheel|brake/;
export const gearPay = (up, id) => (up.align && WHEEL.test(id) ? 1.2 : 1) * (up.crane && !WHEEL.test(id) ? 1.18 : 1) * (up.scan ? 1.1 : 1);
export const boothPay = up => up.booth ? 1.1 : 1;

// ---------- 以德服人 ----------
// 每個人的底子（0~1）：阿土伯、老船長手慢，夜市大哥、金花姨不好惹
const FOE = { '阿土伯': .15, '退休船長': .2, '補習班老師': .2, '阿迅': .4, '鳳梨妹': .25, '小胖': .3, '陳董': .35, '石斑哥': .35, '阿香': .45, '里長嬸': .45, '金花姨': .5, '衝浪教練': .5, '夜市大哥': .55 };
// 底子＋你贏過幾場＋一點天數；同一位客人三天內又被抓到，他是有備而來
export const duelLevel = (name, { day = 1, duelWins = 0, caughtAt = {} }) => cl((FOE[name] ?? .35) + Math.min(.25, duelWins * .04) + Math.min(.15, (day - 1) * .008) + (caughtAt[name] && day - caughtAt[name] <= 3 ? .2 : 0), .1, .9);
