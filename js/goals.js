// 蓋滿車廠之後的長期目標：稀有車收藏、獎牌。純邏輯，不碰 DOM 和 three
import { KINDS } from './data.js';
import { LEAGUE, unlocked } from './league.js';

export const OPEN_LV = 3, SHOW_FEE = 300, REP_STARS = 4.7, REP_SERVED = 150, AUC_MAX = 150000, AUC_STEPS = [1.08, 1.2, 1.4], AUC_ROUNDS = 3;
const money = n => '$' + Math.round(n).toLocaleString('en-US'), r1000 = n => Math.round(n / 1000) * 1000;

// base 車身；mods 改裝；prop 小物（goalview.js 畫）
export const RARE = [
  { id: 'yolk', name: '蛋黃酥號', from: 'auction', value: 45000, base: 'hatch', color: 0xe8a32c, mods: { rim: 'fan' }, prop: 'yolk', text: '前車主開了二十年蛋黃酥外送，車裡到現在還是鹹甜鹹甜的。' },
  { id: 'wax', name: '黑珍珠蓮霧號', from: 'auction', value: 75000, base: 'sedan', color: 0x7a1432, mods: { rim: 'mesh', wing: 'duck' }, prop: 'wax', text: '蓮霧大王的座車。打蠟打到蚊子停上去會滑倒。' },
  { id: 'gold', name: '金光閃閃瑞氣號', from: 'auction', value: 110000, base: 'lux', color: 0xd7a21c, mods: { rim: 'star', pipe: 'twin' }, prop: 'ingot', text: '陳董想要很久了。你停在門口，他每天經過嘆三口氣。' },
  { id: 'pine', name: '鳳梨阿公發財號', from: 'barn', value: 40000, base: 'truck', color: 0x6d8f3a, mods: { pipe: 'cannon' }, prop: 'pine', text: '在穀倉睡了十二年，挖出來的時候有母雞在駕駛座孵蛋。' },
  { id: 'fish', name: '虱目魚王號', from: 'barn', value: 60000, base: 'suv', color: 0x8fb6c9, mods: { rim: 'mesh' }, prop: 'fish', text: '魚塭王當年的巡塭車。整理完還是有一點魚味，行家說這叫原漆原味。' },
  { id: 'bento', name: '排骨便當冠軍號', from: 'champ', tier: 1, value: 90000, base: 'sedan', color: 0xc8201c, mods: { wing: 'double', rim: 'star', pipe: 'twin' }, prop: 'cup', text: '南部挑戰賽的冠軍獎品，贊助商是便當店，所以每個月附一張兌換券。' },
  { id: 'ocean', name: '南霸天藍白拖號', from: 'champ', tier: 2, value: 140000, base: 'lux', color: 0x1c63c4, mods: { wing: 'gt', rim: 'fan', pipe: 'cannon' }, prop: 'slipper', text: '全國大賽冠軍才有。車頂那隻藍白拖是純手工放大版。' },
  { id: 'dowry', name: '金花姨的嫁妝車', from: 'rep', value: 80000, base: 'hatch', color: 0xe2417f, mods: { wing: 'duck', pipe: 'whistle' }, prop: 'bow', text: '金花姨當年的嫁妝。她說交給你比交給她兒子放心。' },
];
export const rareById = id => RARE.find(c => c.id === id);
export const FROM = { auction: '拍賣', barn: '穀倉尋寶', champ: '聯賽冠軍', rep: '口碑贈車' };

// ---------- 穀倉 ----------
export const BARN = {
  pine: { price: 15000, place: '旺來農場', who: '阿土伯', rumor: '我堂哥穀倉裡有台爛車，雞住在裡面。他說一萬五拖走，雞不算。', stages: [
    { name: '清雞窩、換四條胎和電瓶', parts: { tire: 4, battery: 1 } }, { name: '整理引擎室', parts: { radiator: 1, hose: 1, plug: 4, air: 1 } }, { name: '煞車和烤漆', parts: { brake: 2 }, extra: 3000 }] },
  fish: { price: 24000, place: '石斑哥魚塭', who: '石斑哥', rumor: '魚塭邊那台蓋帆布的，我阿爸的。兩萬四給你，帆布送你，味道也送你。', stages: [
    { name: '刮藤壺、換四條胎', parts: { tire: 4, hose: 1 } }, { name: '整套引擎', parts: { radiator: 1, plug: 4, air: 1, battery: 1 } }, { name: '煞車、除鏽和烤漆', parts: { brake: 2 }, extra: 6000 }] },
};

// ---------- 存檔欄位（G.goals） ----------
export const newGoals = () => ({ car: {}, show: null, wins: [0, 0, 0, 0], top3: [0, 0, 0, 0], told: {}, auc: null, aucN: 0, aucWon: 0, barn: {}, medal: {}, streak: 0, best: 0, today: { day: 0, n: 0 }, most: 0, owed: 0, paidOff: 0, duels: 0, openDay: 0, base: 0, feeDay: 0 });
// 舊存檔沒有 goals（或少欄位）也能讀；以前贏過的比賽算在里民盃
export function fixGoals(d, oldWins = 0) {
  const g = { ...newGoals(), ...d };
  if (!d && oldWins > 0) { g.wins = [oldWins, 0, 0, 0]; g.top3 = [oldWins, 0, 0, 0]; g.told.south = 1; }
  return g;
}

// ---------- 每位客人 ----------
export function countCustomer(g, s, day) {
  g.streak = s === 5 ? g.streak + 1 : 0; g.best = Math.max(g.best, g.streak);
  if (g.today.day !== day) g.today = { day, n: 0 };
  g.most = Math.max(g.most, ++g.today.n);
}

export const count = g => Object.keys(g.car).length;
export function collect(g, id, day) { if (!g.car[id]) g.car[id] = { day }; }

// ---------- 拍賣：每週二、五。第 1 天是星期四 ----------
const dow = day => (4 + day - 1) % 7;
export const isAuctionDay = day => dow(day) === 2 || dow(day) === 5;
export const daysToAuction = day => { let n = 0; while (!isAuctionDay(day + n)) n++; return n; };
function noise(a, b) {
  let t = (Math.imul(a | 0, 0x9E3779B1) + Math.imul(b + 1, 0x85EBCA6B)) | 0;
  t = Math.imul(t ^ (t >>> 16), 0x21F0AAAD); t = Math.imul(t ^ (t >>> 15), 0x735A2D97);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
}
// 會場其他人最多出到哪（看日期和車決定，重新整理也一樣）
export const aucLimit = (day, id) => Math.min(AUC_MAX, r1000(rareById(id).value * (.85 + .45 * noise(day, RARE.findIndex(c => c.id === id)))));
const RIVAL = ['陳董', '夜市大哥', '石斑哥', '退休船長'];
export function openAuction(g, day) {
  if (!g.openDay || day <= g.openDay || !isAuctionDay(day)) return null;
  if (g.auc?.day === day) return g.auc;
  const left = RARE.filter(c => c.from === 'auction' && !g.car[c.id]); if (!left.length) return null;
  const c = left[g.aucN++ % left.length];
  return g.auc = { day, id: c.id, price: Math.max(30000, r1000(c.value * .6)), round: 0, done: '', who: '陳董', paid: 0 };
}
export const bidPrice = (a, step) => Math.min(AUC_MAX, Math.max(a.price + 1000, r1000(a.price * AUC_STEPS[step])));
// 回傳 'poor' 錢不夠｜'win'｜'up' 有人加價｜'lost'
export function bid(g, day, step, cashNow) {
  const a = g.auc; if (!a || a.day !== day || a.done) return '';
  const mine = bidPrice(a, step); if (cashNow < mine) return 'poor';
  const top = aucLimit(day, a.id);
  if (mine >= top) { a.done = 'win'; a.price = a.paid = mine; g.aucWon++; collect(g, a.id, day); return 'win'; }
  a.round++; a.price = Math.min(top, Math.max(mine + 1000, r1000(mine * 1.05))); a.who = RIVAL[Math.floor(noise(day + a.round, 7) * RIVAL.length)];
  if (a.round >= AUC_ROUNDS) { a.done = 'lost'; return 'lost'; }
  return 'up';
}
export function quitAuction(g, day) { if (g.auc && g.auc.day === day && !g.auc.done) g.auc.done = 'quit'; }

// ---------- 穀倉：一台一台傳出消息；買下後分三天整理 ----------
export function barnHeard(g, id, day) {
  if (g.barn[id]) return true;
  if (!g.openDay) return false;
  return id === 'pine' ? day >= g.openDay + 2 : !!g.car.pine && day >= g.car.pine.day + 4;
}
export function buyBarn(g, id, day, cashNow) {
  const b = BARN[id]; if (!barnHeard(g, id, day) || g.barn[id] || cashNow < b.price) return 0;
  g.barn[id] = { stage: 0, day: 0 }; return b.price;
}
// 這一步要花多少：庫存的一般品先用，不夠的照原價
export function stageCost(id, stage, inv) {
  const s = BARN[id].stages[stage]; let cost = s.extra || 0; const use = {};
  for (const [k, n] of Object.entries(s.parts)) { use[k] = Math.min(n, inv[k]?.std || 0); cost += (n - use[k]) * KINDS[k].cost; }
  return { cost, use };
}
// 一天只能做一步
export function workBarn(g, id, day, inv, cashNow) {
  const b = g.barn[id]; if (!b || g.car[id] || b.day === day) return null;
  const { cost, use } = stageCost(id, b.stage, inv); if (cashNow < cost) return null;
  for (const k in use) if (use[k]) inv[k].std -= use[k];
  b.stage++; b.day = day; if (b.stage >= BARN[id].stages.length) collect(g, id, day);
  return { cost };
}

// ---------- 冠軍獎品、口碑贈車 ----------
export function gifts(g, { day, served, avg }) {
  const got = []; if (!g.openDay) return got;
  for (const c of RARE) {
    if (g.car[c.id]) continue;
    if (c.from === 'champ' && g.wins[c.tier] > 0 || c.from === 'rep' && served - g.base >= REP_SERVED && avg >= REP_STARS) { collect(g, c.id, day); got.push(c); }
  }
  return got;
}

// ---------- 獎牌 ----------
export const MEDALS = [
  { id: 'streak', name: '十全十美', text: '連續十位客人給五顆星', reward: 3000, need: 10, have: g => g.best },
  { id: 'six', name: '八爪章魚', text: '一天內做完六台車', reward: 2000, need: 6, have: g => g.most },
  { id: 'first', name: '第一座獎盃', text: '拿到任何一級聯賽冠軍', reward: 5000, need: 1, have: g => g.wins.reduce((a, b) => a + b, 0) },
  { id: 'grand', name: '大滿貫阿師', text: '四級聯賽都拿過冠軍', reward: 30000, need: 4, have: g => g.wins.filter(n => n > 0).length },
  { id: 'car1', name: '開始收了', text: '收藏第一台稀有車', reward: 3000, need: 1, have: g => count(g) },
  { id: 'car8', name: '車庫博物館', text: '八台稀有車收滿', reward: 50000, need: RARE.length, have: g => count(g) },
  { id: 'debt', name: '無債一身輕', text: '欠過錢，然後全部還清', reward: 1000, need: 1, have: g => g.paidOff },
  { id: 'duel', name: '鐵撬宗師', text: '對決贏十次', reward: 8000, need: 10, have: g => g.duels },
  { id: 'served', name: '鄉親的老朋友', text: '累積服務三百位客人', reward: 10000, need: 300, have: (g, G) => G.served },
  { id: 'auction', name: '舉牌舉到手痠', text: '在拍賣會得標一次', reward: 2000, need: 1, have: g => g.aucWon },
];
export function newMedals(g, G) {
  if (G.debt > 0) g.owed = 1; else if (g.owed) { g.owed = 0; g.paidOff++; }
  return MEDALS.filter(m => !g.medal[m.id] && m.have(g, G) >= m.need).map(m => { g.medal[m.id] = G.day; return m; });
}

// ---------- 下一個最接近完成的目標 ----------
export function aim(g, G) {
  const list = [], add = (k, text, have, need) => list.push({ k, text: `下一個目標：${text}`, have: Math.max(0, Math.min(have, need)), need });
  for (let i = 1; i < LEAGUE.length; i++) if (!unlocked(g, i)) { add(g.top3[i - 1] / 2 + .01, `${LEAGUE[i - 1].name}再拿前三名，解鎖${LEAGUE[i].name}（${g.top3[i - 1]}／2）`, g.top3[i - 1], 2); break; }
  if (G.lv >= OPEN_LV) for (const c of RARE) {
    if (g.car[c.id]) continue;
    if (c.from === 'champ') { if (unlocked(g, c.tier)) add(.3, `拿下${LEAGUE[c.tier].name}冠軍，抱走「${c.name}」`, g.wins[c.tier], 1); }
    else if (c.from === 'rep') { const n = Math.max(0, Math.min(REP_SERVED, G.served - g.base)); add(n / REP_SERVED * .95, `保持 ${REP_STARS} 顆星，再服務客人收「${c.name}」（${n}／${REP_SERVED}）`, n, REP_SERVED); }
    else if (c.from === 'auction') { const p = Math.min(G.money, c.value); add(p / c.value * .8, p < c.value ? `存錢到拍賣會標「${c.name}」（${money(p)}／${money(c.value)}）` : `錢夠了，週二、五到手機「收藏」標「${c.name}」`, p, c.value); }
    else if (g.barn[c.id]) { const s = g.barn[c.id].stage; add(.5 + s / 6, `把「${c.name}」整理好（${s}／3 步，手機「收藏」）`, s, 3); }
    else if (barnHeard(g, c.id, G.day)) { const p = BARN[c.id].price; add(Math.min(G.money, p) / p * .6, `買下${BARN[c.id].place}的爛車（${money(Math.min(G.money, p))}／${money(p)}）`, G.money, p); }
  }
  for (const m of MEDALS) if (!g.medal[m.id] && !(m.id === 'debt' && !g.owed)) { const h = Math.min(m.need, m.have(g, G)); add(h / m.need * .7, `獎牌「${m.name}」：${m.text}（${h}／${m.need}）`, h, m.need); }
  list.sort((a, b) => b.k - a.k);
  if (!list.length) return { text: '獎牌、收藏、聯賽全部到手。剩下的目標是準時吃午餐。' };
  const { k, ...a } = list[0]; return a;
}
