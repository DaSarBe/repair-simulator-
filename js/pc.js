// 手機裡各個 App 的內容：零件、改裝品、預約、小弟、車隊、廠房、路燈哥。外殼在 phone.js；價錢邏輯是純函式，不碰 DOM
import { KINDS, CARS, MODS, modOf, SHOP } from './data.js';
import { AD_COST, levelOf, wageOf, hintOf, scrapPrice, scrapValue } from './crew.js';
import { modPrice, lacking, lampLine, tipPrice, tipText, seeded } from './book.js';
import { RACER_AD, MAX_RACERS, HOT_COST, RACECARS, TUNE, carStats, sellPrice, racerLevel, effective, canConvert, fameLevel } from './racers.js';

export const TIERS = { used: { name: '二手', rate: .45 }, std: { name: '一般', rate: 1 }, mod: { name: '改裝級', rate: 2.2 } };
const SELL = .55, TRIES = 3, ANGER = 3, DEAL = 3;
const PCTS = [5, 12, 25];
const CHANCE = { 5: .8, 12: .5, 25: .2 };          // 成功率
const HEAT = { 5: 0, 12: 1, 25: 2 };               // 失敗時累積的火氣
const MOODS = { good: { name: '不錯', bonus: .1 }, meh: { name: '普通', bonus: 0 }, bad: { name: '很差', bonus: -.1 } };

export function newInv() {
  const inv = {};
  for (const k of Object.keys(KINDS)) inv[k] = { used: 0, std: ['tire', 'brake', 'battery'].includes(k) ? 1 : 0, mod: 0 };
  return inv;
}

// 由 (day, i) 決定的 0~1 亂數
function noise(day, i) {
  let t = (Math.imul(day | 0, 0x9E3779B1) + Math.imul(i + 1, 0x85EBCA6B)) | 0;
  t = Math.imul(t ^ (t >>> 16), 0x21F0AAAD);
  t = Math.imul(t ^ (t >>> 15), 0x735A2D97);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
}
const rateOf = (day, i) => Math.round(80 + noise(day, i) * 45) / 100;

export function newMarket(day) {
  const rates = {};
  Object.keys(KINDS).forEach((k, i) => { rates[k] = rateOf(day, i); });
  // items['tire.std'] = { left, buy, sell, heat, angry }，有殺過價才會出現
  return { day, rates, mood: ['good', 'meh', 'bad'][Math.floor(noise(day, 99) * 3)], items: {} };
}
// 同一天不重置（殺價次數不能靠重開刷新）
export function rollMarket(m, day) { return m && m.day === day ? m : newMarket(day); }

const fresh = () => ({ left: TRIES, buy: 0, sell: 0, heat: 0, angry: false });
const itemOf = (m, kind, tier) => m.items[kind + '.' + tier] || fresh();

export function price(m, kind, tier, side) {
  const it = itemOf(m, kind, tier), base = KINDS[kind].cost * TIERS[tier].rate * (m.rates[kind] ?? 1);
  return side === 'sell'
    ? Math.round(base * SELL * (100 + it.sell) / 100)
    : Math.round(base * (100 - it.buy) / 100 * (it.angry ? 1.1 : 1));
}

const LINES = {
  buyOk: ['好啦好啦，算你便宜，不要跟隔壁講。', '你這張嘴，不去選里長可惜了。', '成交。我晚餐少一顆滷蛋就是了。', '看在你上次沒賒帳的份上。'],
  sellOk: ['行，多給你一點，拿去喝手搖。', '這貨色還可以，我吃下來。', '好啦，當作贊助你換一雙新手套。'],
  buyNo: ['這價錢？我進貨的貨車都會哭。', '你去問夜市有沒有在賣這個。', '不行啦，我家的狗也要吃飯。', '我耳朵不好，你剛剛是不是在講笑話？'],
  sellNo: ['這東西我阿嬤看了都搖頭。', '收這個價？我不如收廢鐵。', '你當我是提款機喔。'],
  angry: ['你再砍！再砍我拿扳手出來泡茶！今天這個漲一成。', '氣死我，血壓比水溫還高。這個今天貴一成，不談了。'],
  cold: ['剛剛講過了，今天這個不談。', '嘴巴休息一下啦，明天請早。'],
  have: ['我剛剛給你的更好，你還要倒退嚕？'],
};
const say = (key, rnd) => LINES[key][Math.floor(rnd() * LINES[key].length) % LINES[key].length];

export function haggle(m, kind, tier, side, pct, rnd = Math.random) {
  const it = { ...itemOf(m, kind, tier) };
  const out = (ok, text) => ({ ok, angry: it.angry, text, left: it.left });
  if (!PCTS.includes(pct) || (side !== 'buy' && side !== 'sell')) return out(false, '你在講哪一國話？');
  if (it.angry || it.left <= 0) return out(false, say('cold', rnd));
  if (it[side] >= pct) return out(false, say('have', rnd));
  it.left--;
  const ok = rnd() < CHANCE[pct] + MOODS[m.mood].bonus;
  let text;
  if (ok) { it[side] = pct; it[side + 'N'] = DEAL; it.heat = 0; text = say(side + 'Ok', rnd); }
  else {
    it.heat += HEAT[pct];
    if (it.heat >= ANGER) { it.angry = true; it.buy = 0; it.left = 0; text = say('angry', rnd); }
    else text = say(side + 'No', rnd);
  }
  m.items[kind + '.' + tier] = it;
  return out(ok, text);
}

// 殺價成功只算 DEAL 個，用完恢復原價。同一天賣價一定低於買價（最高 .55×1.25，低於最低買價 .75），不能原地套利
export function useDeal(m, kind, tier, side) {
  const it = m.items[kind + '.' + tier]; if (!it || !it[side]) return;
  it[side + 'N'] = (it[side + 'N'] ?? DEAL) - 1; if (it[side + 'N'] <= 0) it[side] = 0;
}

// ---------- 畫面 ----------
export function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.filter(Boolean));
  return n;
}
export const money = n => '$' + Math.round(n).toLocaleString('en-US');
export const HEATS = ['平靜', '有人在講', '里長在問', '整條街都知道'];
const DONE = { here: '客人已經到了，在車廠等你', no: '已婉拒。', done: '完工收錢，下次再來。', missed: '沒做成，客人摸摸鼻子回家了。' };
const hhmm = h => h + ':00';
const hex = n => '#' + (n >>> 0).toString(16).padStart(6, '0');
const PAINTS = [['辣椒紅', 0xd2281f], ['藍白拖藍', 0x1556a6], ['芒果黃', 0xffd83a], ['檳榔綠', 0x2f9a4a], ['豆漿白', 0xf2f0e6], ['醬油黑', 0x17191d], ['火龍果粉', 0xe2417f], ['橘子', 0xf0642c]];
const CAR_STATS = [['power', '動力'], ['grip', '抓地'], ['brake', '煞車'], ['body', '車體']];
const DRIVER_STATS = [['pace', '速度'], ['brake', '煞車'], ['calm', '冷靜'], ['pit', '進站']];

// getCtx：每次畫面重畫都重新拿一次遊戲資料（手機開著的時候時間照走）；redraw：請外殼重畫
export function makeViews(getCtx, redraw) {
  let ctx = getCtx();
  let open = null, side = 'buy', line = '要什麼零件自己看，價錢好商量，太好商量不行。';
  let chat = null, chatNew = false; // 路燈哥的對話
  let firing = null, fireAt = 0;    // 開除、賣車要按兩次
  const tierOf = {};                // 每種零件目前看哪一級
  let veh = 'car';                  // 叫料分兩組：汽車、機車
  const btn = (f, text, onclick, extra = {}) => el('button', { type: 'button', 'data-f': f, text, onclick, ...extra });
  const render = () => redraw();

  function changed() { ctx.onChange(); render(); }

  function trade(kind, tier, way) {
    const p = price(ctx.market, kind, tier, way), name = TIERS[tier].name + KINDS[kind].name, buy = way === 'buy';
    if (buy ? ctx.money < p : ctx.inv[kind][tier] < 1) return;
    ctx.cash(buy ? -p : p);
    let wait = false; if (buy) wait = ctx.order(kind, tier); else ctx.inv[kind][tier]--;
    useDeal(ctx.market, kind, tier, way);
    ctx.log.push({ day: ctx.day, text: `${buy ? '買進' : '賣出'}${name} ${buy ? '−' : '+'}${money(p)}` });
    ctx.sfx.coin();
    ctx.toast(wait ? `叫了${name}，大約 ${ctx.slowMin} 分鐘到` : `${buy ? '買了' : '賣掉'}${name}`);
    changed();
  }

  function deal(kind, tier, pct) {
    const r = haggle(ctx.market, kind, tier, side, pct);
    line = r.text;
    r.ok ? ctx.sfx.good() : ctx.sfx.sad();
    changed();
  }

  function trend(kind) {
    const i = Object.keys(KINDS).indexOf(kind), now = ctx.market.rates[kind], d = Math.round((now / rateOf(ctx.market.day - 1, i) - 1) * 100);
    return el('span', { class: 'pc-trend' + (d > 0 ? ' pc-up' : d < 0 ? ' pc-down' : ''), text: `行情 ${Math.round(now * 100)}%　${d > 0 ? '▲ 漲 ' + d + '%' : d < 0 ? '▼ 跌 ' + -d + '%' : '持平'}` });
  }

  function tierRow(kind, tier) {
    const m = ctx.market, key = kind + '.' + tier, it = itemOf(m, kind, tier), name = TIERS[tier].name + KINDS[kind].name;
    const buy = price(m, kind, tier, 'buy'), sell = price(m, kind, tier, 'sell'), have = ctx.inv[kind][tier], way = ctx.onWay(kind, tier);
    const tags = [way ? `路上 ${way.n} 個，還有 ${way.min} 分` : '', it.angry ? '老闆火大，貴一成' : it.buy ? `買價省 ${it.buy}%（剩 ${it.buyN ?? DEAL} 個）` : '', it.sell ? `賣價加 ${it.sell}%（剩 ${it.sellN ?? DEAL} 個）` : ''].filter(Boolean).join('、');
    const row = el('div', { class: 'pc-tier', 'data-item': key },
      el('div', { class: 'pc-tname' }, el('span', { text: `庫存 ${have}` }), tags && el('em', { text: tags })),
      el('div', { class: 'pc-btns' },
        btn('buy-' + key, `買 ${money(buy)}`, () => trade(kind, tier, 'buy'), { disabled: ctx.money < buy, 'aria-label': `買一個${name}，${money(buy)}` }),
        btn('sell-' + key, `賣 ${money(sell)}`, () => trade(kind, tier, 'sell'), { class: 'pc-sell', disabled: have < 1, 'aria-label': `賣一個${name}，${money(sell)}` }),
        btn('haggle-' + key, '殺價', () => { ctx.sfx.click(); open = open === key ? null : key; side = 'buy'; render(); }, { class: 'pc-plain', 'aria-expanded': String(open === key), 'aria-label': `跟老闆談${name}的價錢` })));
    if (open === key) row.append(el('div', { class: 'pc-haggle' },
      el('div', { class: 'pc-sides', role: 'group', 'aria-label': '談哪個價' },
        ...[['buy', '砍買價'], ['sell', '抬賣價']].map(([s, t]) => btn(`side-${s}-${key}`, t, () => { ctx.sfx.click(); side = s; render(); }, { class: 'pc-plain', 'aria-pressed': String(side === s) }))),
      el('div', { class: 'pc-pcts' },
        ...PCTS.map(p => btn(`pct-${p}-${key}`, `${side === 'buy' ? '少' : '多'} ${p}%`, () => deal(kind, tier, p), { disabled: it.angry || it.left < 1 || it[side] >= p }))),
      el('p', { text: it.angry ? '老闆今天不想再談這個。' : it.left < 1 ? '今天的殺價次數用完了。' : `今天這項還能談 ${it.left} 次，談成只算 ${DEAL} 個。要越多越難成功，太貪會惹毛老闆。` })));
    return row;
  }

  // ---------- 改裝品 ----------
  const modName = k => modOf(k)?.name || k;
  const slotName = k => MODS[k.split('.')[0]]?.name || '';

  // 已接的預約照時間先後分庫存：回傳 { need: 預約 id → 缺的, left: 剩下可用的, used: 各品項被訂走幾份 }
  function reserve() {
    const left = { ...ctx.mods }, need = {}, used = {};
    for (const b of [...ctx.bookings || []].filter(b => b.status === 'yes').sort((a, b) => a.hour - b.hour)) {
      need[b.id] = lacking(b, left);
      if (b.bring) continue;
      for (const k of b.wants) { used[k] = (used[k] || 0) + 1; if (left[k] >= 1) left[k]--; }
    }
    return { need, left, used };
  }

  function modTrade(key, way) {
    const p = modPrice(key, ctx.day, way), buy = way === 'buy', name = modName(key);
    if (!ctx.mods || (buy ? ctx.money < p : !(ctx.mods[key] >= 1))) return false;
    ctx.mods[key] = (ctx.mods[key] || 0) + (buy ? 1 : -1);
    ctx.cash(buy ? -p : p);
    ctx.log.push({ day: ctx.day, text: `${buy ? '買進' : '賣出'}${name} ${buy ? '−' : '+'}${money(p)}` });
    return true;
  }

  function modRow(slot, id, used) {
    const key = slot + '.' + id, m = modOf(key), have = ctx.mods[key] || 0;
    const buy = modPrice(key, ctx.day, 'buy'), sell = modPrice(key, ctx.day, 'sell');
    const dot = m.color != null && el('i', { class: 'pc-dot', 'aria-hidden': 'true' });
    if (dot) dot.style.background = '#' + m.color.toString(16).padStart(6, '0');
    return el('div', { class: 'pc-tier', 'data-item': key },
      el('div', { class: 'pc-tname' }, dot, el('b', { text: m.name }), el('span', { text: `庫存 ${have}` }), used[key] && el('em', { text: `預約要用 ${used[key]}` })),
      m.text && el('p', { class: 'pc-note', text: m.text }),
      el('div', { class: 'pc-btns pc-two' },
        btn('mbuy-' + key, `買 ${money(buy)}`, () => { if (modTrade(key, 'buy')) { ctx.sfx.coin(); ctx.toast(`買了${m.name}`); changed(); } }, { disabled: ctx.money < buy, 'aria-label': `買${m.name}，${money(buy)}` }),
        btn('msell-' + key, `賣 ${money(sell)}`, () => { if (modTrade(key, 'sell')) { ctx.sfx.coin(); ctx.toast(`賣掉${m.name}`); changed(); } }, { class: 'pc-sell', disabled: have < 1, 'aria-label': `賣${m.name}，${money(sell)}` })));
  }

  // ---------- 預約 ----------
  function answer(b, status) {
    if (b.status !== 'new') return;
    b.status = status;
    status === 'yes' ? ctx.sfx.good() : ctx.sfx.click();
    ctx.toast(status === 'yes' ? `接了${b.who}的單` : `婉拒了${b.who}`);
    changed();
  }

  function fill(keys) {
    if (!keys.length || ctx.money < total(keys)) return;
    for (const k of keys) modTrade(k, 'buy');
    ctx.sfx.coin();
    ctx.toast('零件買齊了');
    changed();
  }
  const total = keys => keys.reduce((n, k) => n + modPrice(k, ctx.day, 'buy'), 0);

  function jobCard(b, plan) {
    const late = b.status === 'new' && ctx.hourNow >= b.hour * 60;
    const need = b.status === 'yes' ? plan.need[b.id] : b.status === 'new' && ctx.mods ? lacking(b, plan.left) : [];
    const card = el('section', { class: 'pc-card pc-job pc-' + b.status, 'data-item': b.id },
      el('header', {}, el('h3', { text: b.who }), el('b', { class: 'pc-when', text: `今晚 ${hhmm(b.hour)}` })),
      el('p', { class: 'pc-car', text: CARS.find(c => c.id === b.car)?.name || b.car }),
      el('p', { class: 'pc-msg', text: b.line }),
      el('ul', { class: 'pc-wants' }, ...b.wants.map(k => el('li', {}, el('span', { text: slotName(k) }), el('b', { text: modName(k) })))),
      el('div', { class: 'pc-offer' }, el('span', { text: b.bring ? '客人自帶零件' : '零件我們出' }), el('strong', { text: money(b.offer) })));
    const lack = need.length && el('p', { class: 'pc-lack', text: '缺：' + need.map(modName).join('、') });
    if (b.status === 'new') {
      card.append(...[lack, late && el('p', { class: 'pc-state', text: '約的時間已經過了。' }),
        el('div', { class: 'pc-answer' },
          btn('yes-' + b.id, '接', () => answer(b, 'yes'), { disabled: late, 'aria-label': `接${b.who}的預約` }),
          btn('no-' + b.id, '婉拒', () => answer(b, 'no'), { class: 'pc-plain', 'aria-label': `婉拒${b.who}的預約` }))].filter(Boolean));
    } else if (b.status === 'yes') {
      card.append(el('p', { class: 'pc-state', text: `已接，${hhmm(b.hour)} 車廠見。` }));
      if (need.length && ctx.mods) {
        const sum = total(need);
        card.append(lack, btn('fill-' + b.id, ctx.money < sum ? `錢不夠買齊（要 ${money(sum)}）` : `一鍵買齊 ${money(sum)}`, () => fill(need), { class: 'pc-sell', disabled: ctx.money < sum }));
      } else if (!b.bring && ctx.mods) card.append(el('p', { class: 'pc-ready', text: '零件齊了。' }));
    } else card.append(el('p', { class: 'pc-state', text: DONE[b.status] || b.status }));
    return card;
  }

  // ---------- 暗網 ----------
  const say2 = (from, text) => { chat.push({ from, text }); if (chat.length > 10) chat.shift(); chatNew = true; };
  const has = t => Math.max(t.known || 0, t.paid || 0); // 知道的或已經付錢的
  const tipOf = t => tipWords(ctx.day, t, t.known);

  function greet(d) {
    const ts = d.targets || [];
    const kind = !d.open ? 'day' : d.heat >= 75 ? 'hot' : !ts.length ? 'none' : ts.every(t => has(t) >= 2) ? 'sold'
      : ts.every(t => has(t) >= 2 || ctx.money < tipPrice({ ...t, known: has(t) }, has(t) + 1)) ? 'broke' : 'hello';
    say2('lamp', lampLine(kind));
    if (d.open && kind === 'hot' && !ts.length) say2('lamp', lampLine('none'));
  }

  function buyTip(id, level, label) {
    const d = ctx.dark, t = d?.targets?.find(t => t.id === id);
    if (!t || !d.open || has(t) >= level) return;
    const cost = tipPrice({ ...t, known: has(t) }, level);
    if (ctx.money < cost || d.buy?.(id, level, cost) === false) return;
    ctx.sfx.coin();
    ctx.onChange();
    say2('me', label);
    say2('lamp', lampLine(level >= 2 ? 'rich' : 'cheap'));
    say2('lamp', '細節我不打字。到車廠對面的電線桿下，當面拿。');
    render();
  }

  const GRADE = ['小條的', '有賺頭的', '大條的'];
  function darkView() {
    const d = ctx.dark;
    const face = el('div', { class: 'pc-avatar', 'aria-hidden': 'true' });
    face.innerHTML = ctx.lampAvatar || ''; // 遊戲自己提供的 SVG，不含玩家輸入
    if (!d) return [el('div', { class: 'pc-dark pc-off' }, face, el('h3', { text: '路燈哥' }), el('p', { text: '燈還沒亮，晚點再來。' }))];
    if (!chat || chat.open !== d.open) { chat = []; chat.open = d.open; greet(d); }
    const ts = d.targets || [], heat = Math.max(0, Math.min(100, Math.round(d.heat || 0))), lv = Math.min(3, Math.floor(heat / 25));
    const bar = el('i');
    bar.style.width = heat + '%';
    const picks = d.open ? ts.map((t, i) => {
      const known = has(t);
      if (known >= 2) return null;
      const who = t.known ? t.car : `${i + 1} 號貨（${GRADE[(t.value || 1) - 1] || GRADE[0]}）`;
      const opt = (level, text) => {
        const cost = tipPrice({ ...t, known }, level);
        return btn(`tip${level}-${t.id}`, `${text} ${money(cost)}`, () => buyTip(t.id, level, `${who}，${text}。`), { class: level === 1 ? 'pc-plain' : 'pc-sell', disabled: ctx.money < cost, 'aria-label': `${who}，${text}，${money(cost)}` });
      };
      return el('div', { class: 'pc-pick', 'data-item': 'tip-' + t.id },
        el('b', { text: who }),
        el('div', { class: 'pc-answer' + (known ? ' pc-one' : '') }, ...(known ? [opt(2, '補差價問幾點睡')] : [opt(1, '便宜的'), opt(2, '貴的')])));
    }).filter(Boolean) : [];
    const bought = ts.filter(t => t.known >= 1), owed = ts.filter(t => (t.paid || 0) > (t.known || 0));
    return [
      el('div', { class: 'pc-phone' },
        el('div', { class: 'pc-contact' }, face, el('div', {}, el('h3', { text: '路燈哥' }), el('span', { class: d.open ? 'pc-online' : '', text: d.open ? '燈亮中' : '晚上 7 點後上線' }))),
        el('div', { class: 'pc-heat pc-heat' + lv },
          el('div', {}, el('span', { text: '風聲' }), el('b', { text: HEATS[lv] })),
          el('div', { class: 'pc-bar', role: 'meter', 'aria-label': '風聲', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(heat), 'aria-valuetext': HEATS[lv] }, bar),
          el('p', { text: '睡一晚會降一些。偷來的車換個烤漆，比較不會被認出來。' })),
        el('div', { class: 'pc-chat', role: 'log', 'aria-live': 'polite' }, ...chat.map(m => el('p', { class: 'pc-say pc-' + m.from, text: m.text }))),
        d.open && el('div', { class: 'pc-picks' }, ...(picks.length ? picks : [el('p', { class: 'pc-hint', text: ts.length ? '今晚的情報都買完了。' : '今晚沒有貨。' })]))),
      owed.length && el('section', { class: 'pc-card', 'data-item': 'owed' }, el('header', {}, el('h3', { text: '付了錢，還沒拿' })), el('p', { text: `${owed.length} 份情報，路燈哥在車廠對面的電線桿下等你。` }),
        btn('meet', '帶我去拿', () => ctx.meetLamp(), { class: 'pc-go' })),
      bought.length && el('section', { class: 'pc-card pc-intel' }, el('h3', { text: '買到的情報' }),
        el('ul', {}, ...bought.map(t => el('li', {},
          el('b', { text: t.car }), el('span', { text: `${t.place}${t.known >= 2 ? `　車主 ${t.sleep} 睡` : '　幾點睡：還不知道'}` }),
          el('p', { text: tipOf(t) }))))),
    ].filter(Boolean);
  }

  // ---------- 小弟 ----------
  const shopLv = () => SHOP[(ctx.shop?.lv || 1) - 1] || SHOP[0];
  const moodName = m => m >= 1.1 ? '很嗨' : m >= .85 ? '不錯' : m >= .65 ? '普通' : m >= .4 ? '臭臉，動作變慢' : '快翻桌了：很慢又常出包';
  const maxCrew = () => ctx.crew.max ?? shopLv().crew;
  const bayCount = () => shopLv().lv > 1 ? shopLv().bays : ctx.up.bay2 ? 2 : 1;
  const act = (fn, sound = 'click', note) => { ctx.sfx[sound](); fn(); if (note) ctx.toast(note); changed(); };

  const about = m => [
    el('p', { class: 'pc-quirk' }, el('b', { text: m.quirk?.name || '' }), el('span', { text: m.quirk?.text || '' })),
    el('p', { class: 'pc-note', text: '觀察：' + hintOf(m) }),
  ];

  function staffCard(m) {
    const lv = levelOf(m.exp), pct = lv.next ? Math.round(((m.exp || 0) - lv.from) / (lv.next - lv.from) * 100) : 100, mood = m.mood ?? 1;
    const bar = el('i'); bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    const sure = firing === m.id, bays = [null, ...Array.from({ length: bayCount() }, (_, i) => i)];
    return el('section', { class: 'pc-card pc-man', 'data-item': m.id },
      el('header', {}, el('h3', { text: m.name }), el('b', { class: 'pc-lv', text: `Lv${lv.lv} ${lv.name}` })),
      el('div', { class: 'pc-exp', role: 'meter', 'aria-label': '經驗', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, bar),
      el('p', { class: 'pc-note', text: lv.next ? `經驗 ${Math.floor(m.exp || 0)} / ${lv.next}` : '經驗全滿' }),
      ...about(m),
      el('div', { class: 'pc-facts' },
        el('span', { text: '日薪' }), el('b', { text: money(wageOf(m)) }),
        el('span', { text: '心情' }), el('b', { class: mood < .65 ? 'pc-bad' : '', text: moodName(mood) }),
        el('span', { text: '現在' }), el('b', { text: m.doing || '發呆中' })),
      el('div', { class: 'pc-bays', role: 'group', 'aria-label': m.name + '負責的車位' },
        ...bays.map(b => btn(`bay-${b ?? 'any'}-${m.id}`, b === null ? '自由' : `只顧車位 ${b + 1}`, () => act(() => ctx.crew.assign(m.id, b)), { class: 'pc-plain', 'aria-pressed': String((m.bay ?? null) === b) }))),
      el('div', { class: 'pc-answer' + (sure ? '' : ' pc-one') },
        btn('fire-' + m.id, sure ? '確定開除' : '開除', () => {
          if (firing !== m.id) { firing = m.id; fireAt = Date.now(); ctx.sfx.click(); render(); return; }
          if (Date.now() - fireAt < 400) return; // 連點兩下不算
          firing = null; act(() => ctx.crew.fire(m.id), 'sad', `${m.name}收拾扳手走了`);
        }, { class: sure ? 'pc-danger' : 'pc-plain', 'aria-label': (sure ? '確定開除' : '開除') + m.name }),
        sure && btn('keep-' + m.id, '再留一下', () => { firing = null; ctx.sfx.click(); render(); }, { class: 'pc-plain' })));
  }

  function applicantCard(a, full) {
    return el('section', { class: 'pc-card pc-man', 'data-item': a.id },
      el('header', {}, el('h3', { text: a.name }), el('b', { class: 'pc-when', text: `日薪 ${money(a.wage)}` })),
      el('p', { class: 'pc-msg', text: a.hello || '' }),
      ...about(a),
      el('div', { class: 'pc-answer' },
        btn('hire-' + a.id, '錄取', () => { if (ctx.crew.list.length < maxCrew()) act(() => ctx.crew.hire(a.id), 'good', `${a.name}來上班了`); }, { disabled: full, 'aria-label': '錄取' + a.name }),
        btn('pass-' + a.id, '謝絕', () => act(() => ctx.crew.decline(a.id)), { class: 'pc-plain', 'aria-label': '謝絕' + a.name })));
  }

  function crewView(part) {
    const c = ctx.crew;
    if (!c?.list) return [el('p', { class: 'pc-empty', text: '徵人啟事還沒印好，目前全廠就你一個。' })];
    const max = maxCrew(), full = c.list.length >= max, apps = c.applicants || [];
    if (part === 'staff') return [
      el('div', { class: 'pc-card pc-sum' }, el('span', { text: `員工 ${c.list.length} / ${max} 人` }), el('span', { text: `每天早上發薪 ${money(c.list.reduce((s, m) => s + wageOf(m), 0))}` })),
      c.list.length
        ? el('div', { class: 'pc-grid' }, ...c.list.map(staffCard))
        : el('p', { class: 'pc-empty', text: '還沒請人。扳手、掃把、櫃台，全都是你。' }),
    ];
    return [
      el('section', { class: 'pc-card pc-ad', 'data-item': 'ad' },
        el('header', {}, el('h3', { text: '徵人啟事' })),
        c.ad
          ? el('p', { class: 'pc-ready', text: '啟事貼在門口了，每天會有一兩個人來面試。' })
          : el('p', { text: `貼一次就好，之後每天有人上門。紅紙加漿糊 ${money(AD_COST)}。` }),
        !c.ad && btn('ad', ctx.money < AD_COST ? `錢不夠（要 ${money(AD_COST)}）` : `貼徵人啟事 ${money(AD_COST)}`, () => { if (ctx.money >= AD_COST) act(() => c.post(), 'coin', '徵人啟事貼好了'); }, { class: 'pc-sell', disabled: ctx.money < AD_COST })),
      apps.length > 0 && full && el('p', { class: 'pc-lack', text: `人手滿了（${max} 人）。${shopLv().lv < SHOP.length ? '要再請人，得先到「廠房」擴建。' : '已經是最大的廠了，要請新人得先開除一位。'}` }),
      apps.length
        ? el('div', { class: 'pc-grid' }, ...apps.map(a => applicantCard(a, full)))
        : c.ad && el('p', { class: 'pc-empty', text: '現在沒有人在等面試，明天早上再看看。' }),
    ].filter(Boolean);
  }

  // ---------- 車隊 ----------
  const meter = (label, v, max = 1) => {
    const k = Math.round(Math.max(0, Math.min(1, v / max)) * 100), bar = el('i');
    bar.style.width = k + '%';
    return el('div', { class: 'pc-stat' }, el('span', { text: label }), el('div', { class: 'pc-exp', role: 'meter', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(k) }, bar), el('b', { text: String(k) }));
  };
  // 兩段式確認：第一下變「確定」，連點兩下不算
  function twice(f, key, text, sureText, fn, label) {
    const sure = firing === key;
    return [btn(f, sure ? sureText : text, () => {
      if (firing !== key) { firing = key; fireAt = Date.now(); ctx.sfx.click(); render(); return; }
      if (Date.now() - fireAt < 400) return;
      firing = null; fn();
    }, { class: sure ? 'pc-danger' : 'pc-plain', 'aria-label': (sure ? sureText : text) + label }),
    sure && btn('keep-' + key, '再想想', () => { firing = null; ctx.sfx.click(); render(); }, { class: 'pc-plain' })].filter(Boolean);
  }

  function fameCard(t) {
    const f = fameLevel(t.fame || 0), bar = el('i');
    bar.style.width = (f.next ? Math.round(((t.fame || 0) - f.from) / (f.next - f.from) * 100) : 100) + '%';
    return el('section', { class: 'pc-card pc-man pc-fame', 'data-item': 'fame' },
      el('header', {}, el('h3', { text: f.name }), el('b', { class: 'pc-lv', text: `車隊人氣 ${Math.floor(t.fame || 0)}` })),
      el('div', { class: 'pc-exp', role: 'meter', 'aria-label': '人氣', 'aria-valuemin': '0', 'aria-valuemax': String(f.next ?? (t.fame || 0)), 'aria-valuenow': String(Math.floor(t.fame || 0)) }, bar),
      el('p', { class: 'pc-note', text: `${f.next ? `再 ${Math.ceil(f.next - (t.fame || 0))} 人氣升級。` : '人氣頂天了。'}修車客流 ×${f.custom.toFixed(2)}，小費 ×${f.tip.toFixed(2)}` }));
  }

  function raceCard(t) {
    const n = t.next;
    if (!n) return el('section', { class: 'pc-card pc-man', 'data-item': 'race' }, el('header', {}, el('h3', { text: '下一場比賽' })), el('p', { class: 'pc-note', text: '賽程還沒公布。' }));
    const wait = n.inDays ?? (n.day - (t.day ?? ctx.day));
    return el('section', { class: 'pc-card pc-man pc-race', 'data-item': 'race' },
      el('header', {}, el('h3', { text: n.name }), el('b', { class: 'pc-when', text: `${n.weekday || ''}（${wait <= 0 ? '就是今天' : wait === 1 ? '明天' : wait + ' 天後'}）` })),
      el('div', { class: 'pc-facts' }, el('span', { text: '報名費' }), el('b', { text: money(n.fee) })),
      el('ol', { class: 'pc-purse' }, ...(n.purse || []).map((p, i) => el('li', {}, el('span', { text: `第 ${i + 1} 名` }), el('b', { text: money(p) })))),
      el('p', { class: 'pc-how', text: '走到車廠門口右邊的賽車旁，選「載去大碰灣」。' }));
  }

  function carCard(t) {
    const c = t.car;
    if (!c) return null;
    const name = RACECARS.find(r => r.id === c.base)?.name || (CARS.find(x => x.id === c.base)?.name || '') + ' 賽車版';
    const st = carStats(c), dmg = c.dmg || 0, color = el('i', { class: 'pc-dot', 'aria-hidden': 'true' });
    color.style.background = hex(c.color ?? 0xd2281f);
    const num = el('input', { type: 'number', min: '1', max: '99', inputMode: 'numeric', value: String(c.no ?? 7), 'data-f': 'no', 'aria-label': '車號，1 到 99' });
    num.onchange = () => { const n = Math.round(+num.value); if (n >= 1 && n <= 99) act(() => t.setNo(n), 'click', `車號改成 ${n} 號`); else render(); };
    return el('section', { class: 'pc-card pc-man pc-racecar', 'data-item': 'car' },
      el('header', {}, el('h3', {}, color, ' ' + name), el('b', { class: 'pc-lv', text: c.src === 'hot' ? '來路不問' : '正規購入' })),
      dmg > 0 && el('p', { class: 'pc-lack', text: `車身損傷 ${Math.round(dmg * 100)}%，性能打折。回車廠修。` }),
      ...CAR_STATS.map(([k, label]) => meter(label, st[k])),
      el('div', { class: 'pc-tunes' }, ...TUNE.map(u => {
        const lv = c.tune?.[u.id] || 0, cost = u.cost[lv], full = lv >= u.lv;
        return el('div', { class: 'pc-tune', 'data-item': 'tune-' + u.id },
          el('div', { class: 'pc-tname' }, el('b', { text: u.name }), el('span', { text: `${lv} / ${u.lv} 級` })),
          el('p', { class: 'pc-note', text: u.text }),
          btn('tune-' + u.id, full ? '升到頂了' : `升級 ${money(cost)}`, () => { if (!full && ctx.money >= cost) act(() => t.tune(u.id), 'coin', `${u.name}升級了`); }, { disabled: full || ctx.money < cost, 'aria-label': full ? u.name + '已滿級' : `升級${u.name}，${money(cost)}` }));
      })),
      el('div', { class: 'pc-numrow' }, el('label', {}, '車號 ', num),
        el('div', { class: 'pc-paints', role: 'group', 'aria-label': '車色' }, ...PAINTS.map(([n, v]) => {
          const b = btn('paint-' + v, '', () => act(() => t.setColor(v), 'spray', `烤成${n}`), { class: 'pc-paint', 'aria-label': n, 'aria-pressed': String((c.color ?? 0) === v) });
          b.style.background = hex(v); return b;
        }))),
      el('div', { class: 'pc-answer pc-one' }, ...twice('sellcar', 'car', `賣掉賽車 ${money(sellPrice(c))}`, `確定賣掉 ${money(sellPrice(c))}`, () => act(() => t.sellCar(), 'coin', '賽車賣掉了'), '')));
  }

  function dealerView(t) {
    const buy = RACECARS.map(c => el('section', { class: 'pc-card pc-man', 'data-item': 'buy-' + c.id },
      el('header', {}, el('h3', { text: c.name }), el('b', { class: 'pc-when', text: money(c.price) })),
      el('p', { class: 'pc-note', text: c.text }),
      ...CAR_STATS.map(([k, label]) => meter(label, carStats({ base: c.id })[k])),
      btn('buycar-' + c.id, ctx.money < c.price ? `錢不夠（要 ${money(c.price)}）` : `買下 ${money(c.price)}`, () => { if (ctx.money >= c.price) act(() => t.buyCar(c.id), 'coin', `${c.name}入手`); }, { class: 'pc-sell', disabled: ctx.money < c.price })));
    const hot = (t.hotCars || []).map(c => el('section', { class: 'pc-card pc-man', 'data-item': 'hot-' + c.id },
      el('header', {}, el('h3', { text: c.name }), el('b', { class: 'pc-lv', text: '手邊現成的' })),
      el('p', { class: 'pc-note', text: '拆掉冷氣、焊上防滾架，車主認不出來（大概）。' }),
      btn('hot-' + c.id, ctx.money < HOT_COST ? `改裝費不夠（要 ${money(HOT_COST)}）` : `改成賽車 ${money(HOT_COST)}`, () => { if (ctx.money >= HOT_COST) act(() => t.convertHot(c.id), 'good', '改成賽車了'); }, { class: 'pc-sell', disabled: ctx.money < HOT_COST })));
    return [
      el('p', { class: 'pc-empty', text: '還沒有賽車。買一台，或把手邊「撿到」的車改一改。' }),
      el('div', { class: 'pc-grid' }, ...hot, ...buy),
    ];
  }

  const driverHead = (r, right) => el('header', {}, el('h3', { text: r.name }), right);
  const driverAbout = r => {
    const e = effective(r);
    return [
      el('p', { class: 'pc-quirk' }, el('b', { text: r.quirk?.name || '' }), el('span', { text: r.quirk?.text || '' })),
      ...DRIVER_STATS.map(([k, label]) => meter(label, e[k])),
    ];
  };
  function driverCard(t, r) {
    const lv = racerLevel(r.exp);
    return el('section', { class: 'pc-card pc-man', 'data-item': r.id },
      driverHead(r, el('b', { class: 'pc-lv', text: `Lv${lv.lv} ${lv.name}` })),
      ...driverAbout(r),
      el('div', { class: 'pc-facts' },
        el('span', { text: '出賽費' }), el('b', { text: `每場 ${money(r.wage)}` }),
        el('span', { text: '心情' }), el('b', { class: (r.mood ?? 1) < .65 ? 'pc-bad' : '', text: (r.mood ?? 1) >= 1.1 ? '很嗨' : (r.mood ?? 1) >= .85 ? '不錯' : (r.mood ?? 1) >= .65 ? '普通' : '悶，開得比較差' }),
        el('span', { text: '戰績' }), el('b', { text: `出賽 ${r.races || 0} 場，冠軍 ${r.wins || 0} 次` }),
        el('span', { text: '出身' }), el('b', { text: r.from === 'crew' ? '自家小弟轉行' : '外面應徵' })),
      el('div', { class: 'pc-answer pc-one' }, ...twice('release-' + r.id, r.id, '解約', '確定解約', () => act(() => t.fire(r.id), 'sad', `${r.name}把安全帽帶走了`), r.name)));
  }

  function teamView() {
    const t = ctx.team;
    if (!t) return [el('p', { class: 'pc-empty', text: '車隊還沒成立。招牌在刻了，再等等。' })];
    const racers = t.racers || [], apps = t.applicants || [], full = racers.length >= MAX_RACERS, convert = (t.crew || []).filter(canConvert);
    const group = text => el('h4', { class: 'pc-group', text });
    return [
      el('div', { class: 'pc-grid' }, fameCard(t), raceCard(t)),
      group('我們的賽車'),
      ...(t.car ? [carCard(t)] : dealerView(t)),
      group(`車手 ${racers.length} / ${MAX_RACERS}`),
      racers.length ? el('div', { class: 'pc-grid' }, ...racers.map(r => driverCard(t, r))) : el('p', { class: 'pc-empty', text: '沒有車手也可以比賽：你自己開。' }),
      convert.length > 0 && el('section', { class: 'pc-card pc-man', 'data-item': 'convert' },
        el('header', {}, el('h3', { text: '小弟轉車手' })),
        el('p', { class: 'pc-note', text: '師傅級以上可以轉行。進站很快，開車要慢慢練。轉行後就不修車了。' }),
        ...convert.map(m => btn('convert-' + m.id, full ? `${m.name}（車手滿了）` : `讓${m.name}當車手`, () => { if (!full) act(() => t.convert(m.id), 'good', `${m.name}戴上安全帽`); }, { class: 'pc-plain', disabled: full }))),
      el('section', { class: 'pc-card pc-ad', 'data-item': 'racead' },
        el('header', {}, el('h3', { text: '徵車手' })),
        t.ad
          ? el('p', { class: 'pc-ready', text: '海報貼在看台旁邊了，每天可能有人來應徵。' })
          : el('p', { text: `貼一次就好。印海報 ${money(RACER_AD)}。` }),
        !t.ad && btn('racead', ctx.money < RACER_AD ? `錢不夠（要 ${money(RACER_AD)}）` : `貼徵車手海報 ${money(RACER_AD)}`, () => { if (ctx.money >= RACER_AD) act(() => t.post(), 'coin', '海報貼好了'); }, { class: 'pc-sell', disabled: ctx.money < RACER_AD })),
      apps.length > 0 && full && el('p', { class: 'pc-lack', text: `車手滿了（${MAX_RACERS} 位）。要換人得先解約一位。` }),
      apps.length
        ? el('div', { class: 'pc-grid' }, ...apps.map(r => {
          const short = ctx.money < (r.sign || 0);
          return el('section', { class: 'pc-card pc-man', 'data-item': r.id },
            driverHead(r, el('b', { class: 'pc-when', text: `簽約金 ${money(r.sign || 0)}` })),
            el('p', { class: 'pc-msg', text: r.hello || '' }),
            ...driverAbout(r),
            el('div', { class: 'pc-facts' }, el('span', { text: '出賽費' }), el('b', { text: `每場 ${money(r.wage)}` }), el('span', { text: '等級' }), el('b', { text: racerLevel(r.exp).name })),
            el('div', { class: 'pc-answer' },
              btn('sign-' + r.id, short ? '錢不夠' : '簽下來', () => { if (!full && !short) act(() => t.hire(r.id), 'good', `${r.name}加入車隊`); }, { disabled: full || short, 'aria-label': '簽下' + r.name }),
              btn('nope-' + r.id, '謝絕', () => act(() => t.decline(r.id)), { class: 'pc-plain', 'aria-label': '謝絕' + r.name })));
        }))
        : t.ad && el('p', { class: 'pc-empty', text: '現在沒有人應徵，明天再看看。' }),
    ].filter(Boolean);
  }

  // ---------- 廠房：機械和擴建 ----------
  function toolCard(u, lv) {
    const own = !!ctx.up[u.id], locked = !own && (u.lv || 1) > lv;
    return el('section', { class: 'pc-card pc-tool' + (own ? ' pc-own' : locked ? ' pc-locked' : ''), 'data-item': u.id }, el('h3', { text: u.name }), el('p', { text: u.text }),
      btn('up-' + u.id, own ? '已擁有' : locked ? `尚未解鎖　${money(u.cost)}` : `${money(u.cost)} 下單`, () => {
        if (ctx.up[u.id] || locked || ctx.money < u.cost) return;
        ctx.buyUpgrade(u.id); changed();
      }, { disabled: own || locked || ctx.money < u.cost }));
  }

  function shopCard() {
    const now = shopLv(), next = SHOP[now.lv];
    const card = el('section', { class: 'pc-card pc-shop', 'data-item': 'shop' },
      el('header', {}, el('h3', { text: now.name }), el('b', { class: 'pc-lv', text: `${now.bays} 車位、最多 ${now.crew} 位小弟` })));
    if (!next) { card.append(el('p', { class: 'pc-ready', text: '廠房已經蓋到最大，再蓋就要蓋到馬路上了。' })); return card; }
    const need = ctx.UPGRADES.filter(u => u.need !== false && (u.lv || 1) <= now.lv), miss = need.filter(u => !ctx.up[u.id]), got = need.length - miss.length;
    const bar = el('i'); bar.style.width = (need.length ? got / need.length * 100 : 100) + '%';
    card.append(
      el('p', { text: `下一步：${next.name}（${next.bays} 車位、最多 ${next.crew} 位小弟）` }),
      el('div', { class: 'pc-exp', role: 'meter', 'aria-label': '擴建必備機械', 'aria-valuemin': '0', 'aria-valuemax': String(need.length), 'aria-valuenow': String(got) }, bar),
      el('p', { class: 'pc-note', text: `必備機械 ${got} / ${need.length}${miss.length ? '，還缺：' + miss.map(u => u.name).join('、') : ''}` }));
    if (ctx.shop?.pending) card.append(el('p', { class: 'pc-ready', text: '已下訂，今晚施工，明天早上完工。' }));
    else if (miss.length) card.append(el('p', { class: 'pc-state', text: `機械買齊了才能擴建（擴建費 ${money(next.cost)}）。` }));
    else if (!ctx.shop?.expand) card.append(el('p', { class: 'pc-state', text: '工班還沒排到，晚點再來。' }));
    else card.append(btn('expand', ctx.money < next.cost ? `錢不夠擴建（要 ${money(next.cost)}）` : `擴建成${next.name} ${money(next.cost)}`, () => {
      if (!ctx.shop.pending && ctx.money >= next.cost) act(() => ctx.shop.expand(), 'coin');
    }, { class: 'pc-sell', disabled: ctx.money < next.cost }));
    return card;
  }

  function toolsView() {
    const lv = shopLv().lv;
    return [shopCard(), ...SHOP.flatMap(s => {
      const list = ctx.UPGRADES.filter(u => (u.lv || 1) === s.lv);
      return list.length ? [
        el('h4', { class: 'pc-group', text: s.lv > lv ? `${s.name}的機械（擴建成${s.name}後解鎖）` : `${s.name}的機械` }),
        el('div', { class: 'pc-grid' }, ...list.map(u => toolCard(u, lv))),
      ] : [];
    })];
  }

  // ---------- 廢料箱 ----------
  function scrapCard() {
    const list = Object.entries(ctx.scrap || {}).filter(([k, n]) => KINDS[k] && n > 0), total = scrapValue(Object.fromEntries(list), ctx.up);
    return el('section', { class: 'pc-card pc-scrap', 'data-item': 'scrap' },
      el('header', {}, el('h3', { text: '廢料箱' }), list.length > 0 && el('span', { class: 'pc-trend', text: `${list.reduce((s, [, n]) => s + n, 0)} 件壞零件` })),
      !list.length && el('p', { class: 'pc-note', text: '空空的。換下來的壞零件會丟進來，可以當廢鐵賣。' }),
      list.length > 0 && el('ul', {}, ...list.map(([k, n]) => el('li', {}, el('span', { text: `${KINDS[k].name} × ${n}` }), el('b', { text: money(scrapPrice(k, ctx.up) * n) })))),
      list.length > 0 && btn('scrap', `整箱當廢鐵賣 ${money(total)}`, () => { if (ctx.sellScrap) { ctx.sellScrap(); changed(); } }, { class: 'pc-sell', disabled: !ctx.sellScrap }));
  }

  const views = {
    staff: () => crewView('staff'),
    apply: () => crewView('apply'),
    team: teamView,
    booking: id => {
      if (!ctx.bookings) return [el('p', { class: 'pc-empty', text: '預約系統還沒開張。' })];
      if (!ctx.bookings.length) return [el('p', { class: 'pc-empty', text: '今天沒有人留言。大家的車暫時都很滿意自己。' })];
      const plan = reserve();
      const b = ctx.bookings.find(b => b.id === id);
      return b ? [jobCard(b, plan), el('p', { class: 'pc-hint', text: '接了就要在時間到之前回車廠。' })] : [el('p', { class: 'pc-empty', text: '這則留言已經過期了。' })];
    },
    mods: () => {
      if (!ctx.mods) return [el('p', { class: 'pc-empty', text: '改裝品的貨架還在釘，晚點再來。' })];
      const { used } = reserve();
      return [el('p', { class: 'pc-hint', text: '價錢每天小幅波動。輪框一份就是一組四個，烤漆一份噴一台。' }),
        el('div', { class: 'pc-grid' }, ...Object.entries(MODS).map(([slot, s]) =>
          el('section', { class: 'pc-card' }, el('header', {}, el('h3', { text: s.name })), ...Object.keys(s.items).map(id => modRow(slot, id, used)))))];
    },
    parts: () => [
      el('div', { class: 'pc-boss' },
        el('div', { class: 'pc-who' }, el('b', { text: '料件王' }), el('span', { text: '心情' + MOODS[ctx.market.mood].name })),
        el('p', { class: 'pc-bubble', 'aria-live': 'polite', text: line })),
      el('div', { class: 'seg pc-veh', role: 'group', 'aria-label': '汽車或機車零件' }, ...[['car', '汽車零件'], ['bike', '機車零件']].map(([v, t]) => btn('veh-' + v, t, () => { ctx.sfx.click(); veh = v; open = null; render(); }, { 'aria-selected': String(veh === v) }))),
      el('div', { class: 'pc-grid' }, ...Object.keys(KINDS).filter(k => !!KINDS[k].bike === (veh === 'bike')).map(k =>
        el('section', { class: 'pc-card' }, el('header', {}, el('h3', { text: KINDS[k].name }), trend(k)),
          el('div', { class: 'seg', role: 'group', 'aria-label': KINDS[k].name + '等級' }, ...Object.keys(TIERS).map(t => btn(`tier-${k}-${t}`, TIERS[t].name + (ctx.inv[k][t] ? `（${ctx.inv[k][t]}）` : ''), () => { ctx.sfx.click(); tierOf[k] = t; open = null; render(); }, { 'aria-selected': String((tierOf[k] || 'std') === t) }))),
          tierRow(k, tierOf[k] || 'std')))),
    ],
    tools: toolsView,
    scrap: () => [scrapCard()],
    dark: darkView,
  };
  return {
    views, sync() { ctx = getCtx(); return ctx; }, reset() { open = null; firing = null; },
    takeChat() { const n = chatNew; chatNew = false; return n; },
  };
}
// 同一天重看同一份情報，要是同一段話
export const tipWords = (day, t, level) => tipText({ ...t, known: level }, level, seeded(`${day}/${t.id}/${level}`));
