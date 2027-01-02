// 第三版：晚上改車預約、改裝品行情、路燈哥的情報。純邏輯，不碰 DOM 和 three
import { CARS, PEOPLE, MODS, modOf } from './data.js';
import { BIKE_ONLY } from './bikedata.js';

const pick = (a, rnd) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
const draw = (a, rnd) => a.splice(Math.min(a.length - 1, Math.floor(rnd() * a.length)), 1)[0]; // 抽掉不放回
const tens = n => Math.round(n / 10) * 10;

// ---------- 預約 ----------
const FIXED_CAR = { 陳董: 'lux', 阿土伯: 'truck' }, NORMAL = ['sedan', 'hatch', 'suv'];
const LABOUR = { rim: 1200, wing: 800, pipe: 700, paint: 1100 };
const MARKUP = 1.25;                  // 零件我們出：成本加兩成五（行情最高一成二，不會賠）
const EASY = ['wing.duck', 'pipe.whistle', 'paint.red', 'paint.yellow', 'paint.blue'];

const ASK = [
  '白天不方便，晚上來。白天是怕人看到，不是怕熱。',
  '我想讓車子看起來跑很快，實際上不用。',
  '最近同學會，車要比我有精神。',
  '不要問我為什麼晚上改，問就是靈感都晚上來。',
  '弄帥一點，我阿母說醜的話不准停門口。',
  '隔壁那台上禮拜改了，我輸人不輸陣。',
  '師傅，拜託低調一點，但要大家都看得到。',
  '我昨天夢到我的車長這樣，不改睡不著。',
];
const BRING = [
  '零件我自己帶，網拍標到的，箱子還沒敢開。',
  '貨我有了，放在床底下三個月，今晚出貨。',
  '材料自備，你出手藝就好，我出嘴。',
];

export function rollBookings(day, { rnd = Math.random, people = PEOPLE, cars = CARS } = {}) {
  const names = people.map(p => p.name ?? p).filter(n => !BIKE_ONLY.includes(n)), /* 只騎車的不會約改汽車 */ ids = cars.map(c => c.id ?? c);
  const want = Math.min(names.length, day <= 1 ? 1 : rnd() < .25 ? 3 : 2);
  const asks = [...ASK], brings = [...BRING]; // 同一天的留言不重複
  const hours = [19, 20, 21, 22], out = [];
  for (let i = 0; i < want; i++) {
    const who = draw(names, rnd), normal = NORMAL.filter(id => ids.includes(id));
    const car = ids.includes(FIXED_CAR[who]) ? FIXED_CAR[who] : pick(normal.length ? normal : ids, rnd);
    let wants;
    if (day <= 1) wants = [pick(car === 'truck' ? EASY.filter(k => !k.startsWith('wing.')) : EASY, rnd)];
    else {
      const slots = Object.keys(MODS).filter(s => !(car === 'truck' && s === 'wing')); // 發財車後面是貨斗，不裝尾翼
      wants = Array.from({ length: rnd() < .45 ? 2 : 1 }, () => { const s = draw(slots, rnd); return s + '.' + pick(Object.keys(MODS[s].items), rnd); });
    }
    const bring = day > 1 && rnd() < .4;
    const work = wants.reduce((n, k) => n + LABOUR[modOf(k).slot], 0) * (.9 + rnd() * .3);
    const parts = bring ? 0 : wants.reduce((n, k) => n + modOf(k).cost * MARKUP, 0);
    out.push({ id: `b${day}-${i}`, who, car, hour: draw(hours, rnd), wants, bring, offer: tens(work + parts), line: draw(bring ? brings : asks, rnd), status: 'new' });
  }
  return out.sort((a, b) => a.hour - b.hour);
}

// ---------- 改裝品 ----------
const SELL = .55;
function hash(s) { // 字串 → 0~1，固定不變
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x21F0AAAD); h = Math.imul(h ^ (h >>> 15), 0x735A2D97);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
export const seeded = key => { let i = 0; return () => hash(key + '#' + i++); };

// 買價在定價的 90%~112% 之間，每天換
export function modPrice(key, day, side = 'buy') {
  const m = modOf(key);
  if (!m) return 0;
  const p = m.cost * (.9 + hash(key + '@' + day) * .22);
  return tens(side === 'sell' ? p * SELL : p);
}

// 還缺哪些改裝品（客人自帶就不缺）
export const lacking = (booking, mods) => booking.bring ? [] : booking.wants.filter(k => !((mods && mods[k]) >= 1));

// ---------- 路燈哥 ----------
const LAMP = {
  hello: [
    '燈亮了，我在。……對不起，我只是剛好開燈。',
    '噓。站在光下面的人，什麼都看得到。站久了蚊子很多。',
    '今晚的燈很誠實。我不一定，但燈很誠實。',
    '你來了。我就知道，因為已讀的燈亮了。',
  ],
  day: [
    '（自動回覆）白天不開燈，省電。晚上七點後再來。',
    '（自動回覆）太陽那麼大，我站在路燈下很像傻瓜。晚上見。',
    '（自動回覆）燈未亮，人未到。其實是在睡午覺。',
  ],
  cheap: [
    '便宜的燈，照得到路，照不到細節。夠你用了。',
    '小燈泡價，小燈泡亮度。不要嫌，省電。',
    '給你一點光。剩下的自己摸黑，我也是這樣長大的。',
  ],
  rich: [
    '大燈打開！連人家幾點關燈睡覺都照給你看。',
    '豪氣。這筆夠我換一顆 LED 了，感恩。',
    '這是探照燈等級的消息。看完記得眨眼。',
  ],
  broke: [
    '你的口袋比停電的巷子還暗。',
    '沒錢喔。燈要電，電要錢，我要吃宵夜。',
    '先去賺，燈我幫你留著。開小盞的。',
  ],
  sold: [
    '能照的都照給你了。再照就反光了。',
    '你買過了啦。同一盞燈不收兩次電費，我很有原則……大部分時候。',
    '今晚的貨你全包了。我的燈現在只能照我自己。',
  ],
  none: [
    '今晚沒貨。整條街的燈都好好的，很無聊。',
    '沒東西。我站了三小時，只看到一隻壁虎。',
    '今天大家車都停得很裡面。燈照不到，我也沒辦法。',
  ],
  hot: [
    '風聲很緊，燈都在閃。你走路小力一點。',
    '里長剛剛拿手電筒照我。我假裝自己是電線桿。',
    '最近太多眼睛在看。我建議你睡一覺，我建議我關燈。',
  ],
};
export const lampLine = (kind, rnd = Math.random) => pick(LAMP[kind] || LAMP.hello, rnd);

const TIP_PRICE = { 1: [300, 400, 600], 2: [1100, 1500, 2200] };
// 買到 level 要付多少；已經知道一部分就補差價
export function tipPrice(target, level) {
  const i = Math.max(1, Math.min(3, target.value || 1)) - 1, known = target.known || 0;
  return level <= known ? 0 : tens((TIP_PRICE[level][i] - (known ? TIP_PRICE[known][i] : 0)) * (target.up || 1)); // up：風聲緊，漲價
}

const TIP = [
  t => `${t.place}，有一台${t.car}。就這樣，燈只照到這裡。`,
  t => `看好：${t.car}，停在${t.place}。我抬頭看燈的時候順便看到的。`,
  t => `去${t.place}晃一下，${t.car}在那邊吹風。不要說是燈告訴你的。`,
];
const TIP2 = [
  t => `車主 ${t.sleep} 關燈睡覺，打呼聲我在巷口聽得到。`,
  t => `${t.sleep} 以後他家燈全暗。之前去，你就是在跟他打招呼。`,
  t => `他 ${t.sleep} 準時睡，比我媽還準。`,
];
export function tipText(target, level, rnd = Math.random) {
  return pick(TIP, rnd)(target) + (level >= 2 ? pick(TIP2, rnd)(target) : '');
}
