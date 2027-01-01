// 長期目標的畫面：展示車（3D，一次只建一台）、手機「收藏」App、通知。邏輯在 goals.js、league.js
import * as THREE from 'three';
import { CARS } from './data.js';
import { buildCar } from './car.js';
import { applyMods } from './mods.js';
import { canvasTex, fitText, std, FONT } from './util.js';
import { el, money } from './pc.js';
import { raceDay, nextRace } from './racers.js';
import { LEAGUE, leagueDay, unlocked } from './league.js';
import * as Q from './goals.js';

// 車廠蓋滿後的前庭左角：拖車（x 7.1）、自己的車（-7.1）、賽車（13.1）都碰不到
export const SPOT = { x: -16.6, z: 10.2, sign: { x: -15.1, z: 12.9 } };
const hex = c => '#' + c.toString(16).padStart(6, '0');
const ROOF = { sedan: 1.44, lux: 1.46, hatch: 1.5, suv: 1.68, truck: 1.7 };

// ---------- 小物：放在車頂 ----------
function props(kind) {
  const g = new THREE.Group(), add = (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, std(color, .45, .1)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
  const ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1) => add(new THREE.SphereGeometry(r, 16, 12), c, x, y, z).scale.set(sx, sy, sz);
  const box = (w, h, d, c, x, y, z, rx, ry, rz) => add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  const cyl = (a, b, h, c, x, y, z, rx, ry, rz) => add(new THREE.CylinderGeometry(a, b, h, 14), c, x, y, z, rx, ry, rz);
  if (kind === 'yolk') { ball(.34, 0xc98a34, 0, .14, 0, 1, .62, 1); ball(.13, 0xf08a1c, 0, .34, 0, 1, .7, 1); for (let i = 0; i < 7; i++) ball(.018, 0x1b1512, Math.cos(i * 2.4) * .17, .33 - i % 2 * .02, Math.sin(i * 2.4) * .17); }
  if (kind === 'wax') { cyl(.17, .3, .34, 0x8f1838, 0, .19, 0); ball(.17, 0x8f1838, 0, .35, 0, 1, .6, 1); cyl(.02, .02, .14, 0x4a6b2a, 0, .5, 0, 0, 0, .3); box(.18, .015, .1, 0x3f8a32, .1, .52, 0, 0, 0, .2); }
  if (kind === 'ingot') for (const [x, z, s] of [[0, 0, 1], [-.36, .1, .65], [.36, -.08, .65]]) { cyl(.2 * s, .12 * s, .14 * s, 0xf2c230, x, .08 * s, z); ball(.1 * s, 0xffda5a, x, .17 * s, z); for (const k of [-1, 1]) ball(.08 * s, 0xf2c230, x + k * .2 * s, .17 * s, z, .7, .9, 1); }
  if (kind === 'pine') for (const [x, z] of [[-.3, 1.2], [.1, 1.45], [.35, 1.05]]) { ball(.17, 0xd9a21c, x, -.55, z, 1, 1.4, 1); for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(.035, .24, 5), 0x3f8a32, x + Math.cos(i * 1.26) * .05, -.24, z + Math.sin(i * 1.26) * .05, Math.sin(i * 1.26) * .5, 0, -Math.cos(i * 1.26) * .5); }
  if (kind === 'fish') { ball(.22, 0xc4d2da, 0, .27, 0, .55, .75, 2.1); add(new THREE.ConeGeometry(.2, .28, 4), 0x8fa7b8, 0, .27, .58, -Math.PI / 2).scale.set(.3, 1, 1); for (const k of [-1, 1]) ball(.035, 0x17191c, k * .11, .31, -.3); box(.04, .14, .22, 0x8fa7b8, 0, .47, 0); cyl(.03, .03, .14, 0x8d99a3, 0, .06, 0); }
  if (kind === 'cup') { cyl(.15, .15, .04, 0x6b4a2a, 0, .02, 0); cyl(.03, .05, .18, 0xf2c230, 0, .13, 0); cyl(.17, .07, .24, 0xf2c230, 0, .34, 0); for (const k of [-1, 1]) add(new THREE.TorusGeometry(.08, .018, 8, 16), 0xf2c230, k * .17, .36, 0); }
  if (kind === 'slipper') { box(.42, .09, .95, 0xf4f4f0, 0, .1, 0); box(.44, .04, .97, 0x1c63c4, 0, .04, 0); for (const k of [-1, 1]) cyl(.028, .028, .42, 0x1c63c4, k * .11, .21, -.13, 0, -k * .55, Math.PI / 2 - k * .3); cyl(.03, .03, .12, 0x1c63c4, 0, .2, -.3); }
  if (kind === 'bow') { for (const k of [-1, 1]) { add(new THREE.TorusGeometry(.16, .055, 10, 20), 0xc8201c, k * .19, .17, 0, 0, 0, k * .5).scale.set(1.2, .8, 1); box(.09, .02, .6, 0xc8201c, k * .12, .02, .3, 0, k * .35); } ball(.09, 0xf2c230, 0, .15, 0); }
  return g;
}
export function buildRare(c) {
  const car = buildCar({ ...CARS.find(k => k.id === c.base), color: c.color, plate: 'VIP-' + String(1000 + Q.RARE.indexOf(c) * 111).slice(-4), cage: false });
  applyMods(car, c.mods);
  const p = props(c.prop); p.scale.setScalar(c.prop === 'pine' ? 1 : 1.35); p.position.set(0, ROOF[c.base], c.base === 'truck' ? (c.prop === 'pine' ? 0 : -.55) : .2); car.body.add(p);
  return car;
}
function freeCar(car) {
  car.root.traverse(o => { for (const m of [o.material].flat()) if (m?.map) m.map.dispose(); });
  car.dispose();
}
function board(lines, w, h) {
  const t = canvasTex(512, 256, g => {
    g.fillStyle = '#0c3568'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#ffd83a'; g.lineWidth = 12; g.strokeRect(12, 12, 488, 232); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd83a'; fitText(g, lines[0], 256, 92, 450, 92, 900, FONT); g.fillStyle = '#fff'; fitText(g, lines[1], 256, 188, 440, 48, 700, FONT);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}

// host：{ G, scene, W, cash, note, toast, sfx, save, writeSave, say, avg(), calm() 可以跳通知, now() 現在的遊戲狀態 }
export function makeGoalUI(host) {
  const { G, scene, W, sfx } = host, g = () => G.goals;
  let floor = null, shown = null, shownId = null, sign = null, col = null, t = 0;

  function frame() { // 地上的黃框
    const f = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0xf2c230 });
    for (const [w, d, x, z] of [[2.7, .12, 0, -2.6], [2.7, .12, 0, 2.6], [.12, 5.32, -1.35, 0], [.12, 5.32, 1.35, 0]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, .02, d), m); b.position.set(SPOT.x + x, .09, SPOT.z + z); f.add(b); }
    return f;
  }
  function standSign(c) {
    const s = new THREE.Group(), post = new THREE.Mesh(new THREE.BoxGeometry(.1, 1, .1), std(0x8d99a3, .5, .4)); post.position.y = .5; s.add(post);
    const text = c ? [c.name, '走近看介紹'] : ['展示位', '用手機「收藏」選車'];
    for (const r of [0, Math.PI]) { const p = board(text, 1.5, .75); p.position.set(0, 1.25, r ? -.01 : .01); p.rotation.y = r; s.add(p); }
    s.position.set(SPOT.sign.x, 0, SPOT.sign.z); return s;
  }
  const drop = o => { if (!o) return; o.removeFromParent(); o.traverse(m => { m.geometry?.dispose(); m.material?.map?.dispose(); }); };
  function sync() {
    const open = G.lv >= Q.OPEN_LV, id = open && g().car[g().show] ? g().show : '';
    if (!open) { if (floor) { floor.visible = false; drop(sign); sign = null; shownId = null; } if (shown) { freeCar(shown); shown = null; } setCol(false); return; }
    if (!floor) { floor = frame(); scene.add(floor); }
    floor.visible = true;
    if (id === shownId) return;
    shownId = id;
    if (shown) { freeCar(shown); shown = null; }
    drop(sign); const c = Q.rareById(id); sign = standSign(c); scene.add(sign);
    if (c) { shown = buildRare(c); shown.root.position.set(SPOT.x, 0, SPOT.z); shown.root.rotation.y = Math.PI; scene.add(shown.root); }
    setCol(!!c);
  }
  function setCol(on) {
    if (on && !col) { col = { x0: SPOT.x - .95, x1: SPOT.x + .95, z0: SPOT.z - 2.35, z1: SPOT.z + 2.35 }; W.col.push(col); }
    else if (!on && col) { const i = W.col.indexOf(col); if (i >= 0) W.col.splice(i, 1); col = null; }
  }

  // ---------- 通知、獎勵。狀態都記在 G.goals，重新整理不會再領一次 ----------
  function news() {
    const s = g(); let changed = false;
    const done = () => { changed = true; };
    if (G.lv >= Q.OPEN_LV && !s.openDay) { s.openDay = s.feeDay = G.day; s.base = G.served; done(); }
    if (s.openDay && s.feeDay < G.day) {
      s.feeDay = G.day; const n = Q.count(s); done();
      if (n) { host.cash(n * Q.SHOW_FEE, `收藏參觀費（${n} 台）`); host.toast(`收藏參觀費進帳 ${money(n * Q.SHOW_FEE)}`, 3); }
    }
    for (let i = 1; i < LEAGUE.length; i++) if (unlocked(s, i) && !s.told[LEAGUE[i].id]) { s.told[LEAGUE[i].id] = 1; done(); sfx.fanfare?.(); host.note('flag', '聯賽解鎖', `${LEAGUE[i].name}！${LEAGUE[i].cheer}`, 'goal:league'); }
    for (const c of Q.gifts(s, { day: G.day, served: G.served, avg: host.avg() })) { done(); s.show ||= c.id; sfx.fanfare?.(); host.note('star', c.from === 'rep' ? '金花姨' : '大會', c.from === 'rep' ? `這台給你啦，好好照顧。收藏到「${c.name}」` : `冠軍獎品送到了：「${c.name}」`, 'goal:cars'); }
    const a = Q.openAuction(s, G.day);
    if (a && s.told.auc !== G.day && G.time < 1080) { s.told.auc = G.day; done(); host.note('star', '拍賣場', `今天拍「${Q.rareById(a.id).name}」，要不要舉牌？`, 'goal:cars'); }
    for (const id in Q.BARN) if (!s.barn[id] && !s.told[id] && Q.barnHeard(s, id, G.day)) { s.told[id] = 1; done(); host.note('msg', Q.BARN[id].who, Q.BARN[id].rumor, 'goal:cars'); }
    for (const m of Q.newMedals(s, G)) { done(); sfx.fanfare?.(); host.cash(m.reward, `獎牌「${m.name}」獎勵`); host.note('star', '拿到獎牌', `${m.name}：獎金 ${money(m.reward)}`, 'goal:medal'); }
    if (changed) host.save();
  }

  // ---------- 手機 ----------
  const act = (f, text, fn, cls = 'hot', extra = {}) => el('button', { type: 'button', 'data-f': f, class: 'btn ' + cls, text, onclick: () => { sfx.click(); fn(); }, ...extra });
  const card = (id, title, tag, ...kids) => el('article', { class: 'card gz-card', 'data-item': id }, el('header', {}, el('h3', { text: title }), tag && el('span', { class: 'tag', text: tag })), ...kids.filter(Boolean));
  const row = (a, b, cls = '') => el('div', { class: 'row' }, el('span', { text: a }), el('b', { class: cls, text: b }));
  const bar = (have, need) => { const b = el('b'); b.style.width = Math.max(0, Math.min(100, have / need * 100)) + '%'; return el('div', { class: 'meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': String(need), 'aria-valuenow': String(Math.min(have, need)), 'aria-label': '進度' }, b); };
  const SHAPE = { sedan: 'M3 27v-7l4-3 16-2 12-9h24l12 9 14 3 4 4v5z', lux: 'M2 27v-8l5-3 18-2 12-9h26l11 9 17 2 4 5v6z', hatch: 'M8 27v-8l5-4 12-2 10-8h34l10 11 3 4v7z', suv: 'M6 27v-11l5-3 13-1 8-9h42l8 9 3 5v10z', truck: 'M4 27v-10l6-4 7-9h24v14h46v9z' };
  function pic(c, own) {
    const i = el('i', { class: 'gz-pic' + (own ? '' : ' gz-locked'), 'aria-hidden': 'true' });
    i.innerHTML = `<svg viewBox="0 0 96 36"><path d="${SHAPE[c.base]}" fill="${own ? hex(c.color) : '#39485b'}" stroke="${own ? '#fff' : '#6d7d90'}" stroke-width="1.5"/><circle cx="23" cy="27" r="7" fill="#15181c" stroke="#8d99a3"/><circle cx="73" cy="27" r="7" fill="#15181c" stroke="#8d99a3"/></svg>`;
    return i;
  }
  const commit = redraw => { news(); sync(); host.writeSave(); redraw(); };

  function auctionCard(redraw) {
    const s = g(), a = s.auc && s.auc.day === G.day ? s.auc : null;
    if (!Q.RARE.some(c => c.from === 'auction' && !s.car[c.id]) && !a) return null;
    if (!a) { const n = Q.daysToAuction(G.day + 1) + 1; return card('auc', '拍賣會', '每週二、五', el('p', { text: `下一場在 ${n === 1 ? '明天' : n + ' 天後'}。陳董已經在練舉牌。` })); }
    const c = Q.rareById(a.id), head = [row('行情大約', money(c.value))];
    if (a.done) return card('auc', `拍賣會：${c.name}`, '今天', el('p', { text: a.done === 'win' ? `${money(a.paid)} 得標。${a.paid > c.value * 1.12 ? '陳董拍拍你的肩：「恭喜，你買到全台最貴的一台。」' : '陳董假裝在看手機。'}` : a.done === 'lost' ? `被${a.who}以 ${money(a.price)} 標走了。下次還有機會。` : '你把牌子收進口袋，假裝只是來吹冷氣。' }));
    return card('auc', `拍賣會：${c.name}`, `第 ${a.round + 1}／${Q.AUC_ROUNDS} 輪`, pic(c, true), ...head,
      row(a.round ? `${a.who}喊到` : '起標價', money(a.price), 'good'),
      el('p', { class: 'hint', text: '三輪內喊過全場的底就得標。喊太高一樣要付，放棄不用錢。' }),
      ...['小加一點', '大方加價', '直接喊爆'].map((name, i) => { const p = Q.bidPrice(a, i); return act('bid-' + i, `${name} ${money(p)}`, () => {
        const r = Q.bid(s, G.day, i, G.money); if (r === 'poor') return host.toast('錢不夠，手不要舉');
        if (r === 'win') { host.cash(-a.paid, `拍賣標到${c.name}`); s.show ||= c.id; sfx.coin(); host.toast(a.paid > c.value * 1.12 ? `得標了……好像喊太高了` : `得標！「${c.name}」是你的了`, 4); }
        else if (r === 'lost') { sfx.sad?.(); host.toast(`被${a.who}標走了`, 3); } else host.toast(`${a.who}跟到 ${money(a.price)}`, 2.5);
        commit(redraw);
      }, i === 2 ? 'yel' : 'line', { disabled: G.money < p }); }),
      act('bid-quit', '放棄', () => { Q.quitAuction(s, G.day); commit(redraw); }, 'line'));
  }

  function carCard(c, redraw) {
    const s = g(), own = !!s.car[c.id], open = G.lv >= Q.OPEN_LV, showing = s.show === c.id, kids = [pic(c, own)];
    if (own) {
      kids.push(el('p', { text: c.text }), row('取得', `第 ${s.car[c.id].day} 天　${Q.FROM[c.from]}`), row('每天參觀費', money(Q.SHOW_FEE), 'good'),
        act('show-' + c.id, showing ? '展示中（按一下收起來）' : '擺到展示位', () => { s.show = showing ? null : c.id; commit(redraw); }, showing ? 'line' : 'hot'));
    } else if (c.from === 'auction') kids.push(el('p', { text: `每週二、五的拍賣會有機會遇到。行情大約 ${money(c.value)}。` }));
    else if (c.from === 'champ') kids.push(el('p', { text: `拿到「${LEAGUE[c.tier].name}」冠軍就送你。` }));
    else if (c.from === 'rep') { const n = s.openDay ? Math.min(Q.REP_SERVED, G.served - s.base) : 0, v = host.avg(); kids.push(el('p', { text: `最近評價 ${Q.REP_STARS} 顆星以上，再服務 ${Q.REP_SERVED} 位客人，老客人會把愛車送你。` }), row('現在評價', `${v} 顆星`, v >= Q.REP_STARS ? 'good' : 'bad'), row('客人', `${n}／${Q.REP_SERVED}`), bar(n, Q.REP_SERVED)); }
    else {
      const b = Q.BARN[c.id], st = s.barn[c.id];
      if (!open || !Q.barnHeard(s, c.id, G.day)) kids.push(el('p', { text: c.id === 'pine' ? '聽說鄉下穀倉藏著好東西，消息還沒傳到你這。' : '先把第一台穀倉車整理好，過幾天會有下一個消息。' }));
      else if (!st) kids.push(el('p', { class: 'quote', text: `${b.who}：「${b.rumor}」` }), act('barn-' + c.id, G.money < b.price ? `錢不夠（要 ${money(b.price)}）` : `買下爛車 ${money(b.price)}`, () => { const p = Q.buyBarn(s, c.id, G.day, G.money); if (!p) return; host.cash(-p, `${b.place}買爛車`); sfx.coin(); host.toast('拖回來了。先把雞請出去', 3); commit(redraw); }, 'hot', { disabled: G.money < b.price }));
      else {
        const step = b.stages[st.stage], { cost } = Q.stageCost(c.id, st.stage, G.inv), wait = st.day === G.day;
        kids.push(row('整理進度', `${st.stage}／${b.stages.length} 步`), bar(st.stage, b.stages.length), el('p', { text: `下一步：${step.name}（庫存的一般品會先拿來用）` }),
          act('work-' + c.id, wait ? '今天做夠了，明天繼續' : G.money < cost ? `零件錢不夠（要 ${money(cost)}）` : `動手整理 ${money(cost)}`, () => { const r = Q.workBarn(s, c.id, G.day, G.inv, G.money); if (!r) return; if (r.cost) host.cash(-r.cost, `整理${c.name}`); sfx.ratchet?.(); if (s.car[c.id]) { s.show ||= c.id; sfx.fanfare?.(); host.toast(`整理好了！「${c.name}」重出江湖`, 4); } commit(redraw); }, 'hot', { disabled: wait || G.money < cost }));
      }
    }
    return card(c.id, own ? c.name : '？？？', Q.FROM[c.from], ...kids);
  }

  function carsView(redraw) {
    if (G.lv < Q.OPEN_LV) return [el('p', { class: 'pc-empty', text: '車廠蓋滿後開放（大型維修廠）。現在連停自己的拖車都要喬一下。' }), el('div', { class: 'gz-grid' }, ...Q.RARE.map(c => card(c.id, '？？？', Q.FROM[c.from], pic(c, false))))];
    const s = g(), order = [...Q.RARE].sort((a, b) => !!s.car[b.id] - !!s.car[a.id]);
    return [card('sum', `已收藏 ${Q.count(s)}／${Q.RARE.length} 台`, '', bar(Q.count(s), Q.RARE.length), el('p', { class: 'hint', text: '展示位在車廠前面左邊。收到的每台車，每天早上都有參觀費。' })), auctionCard(redraw), ...order.map(c => carCard(c, redraw))].filter(Boolean);
  }
  function leagueView() {
    const s = g(), today = raceDay(G.day, G.wins), d = today.race && G.raced !== G.day ? today : nextRace(G.day + (G.raced === G.day ? 1 : 0), G.wins);
    return [el('p', { class: 'hint', text: '週末比賽日到賽道報名台，可以選已經解鎖的級別。平日練習不變。' }), ...LEAGUE.map((t, i) => {
      const open = unlocked(s, i), n = leagueDay(d, i), prev = LEAGUE[i - 1];
      const c = card(t.id, t.name, open ? (s.wins[i] ? `冠軍 ${s.wins[i]} 次` : '已解鎖') : '未解鎖', el('p', { text: t.text }), row('報名費', money(n.fee)), row('第一名獎金', money(n.purse[0]), 'good'),
        open ? row('前三名', `${s.top3[i]} 次`) : el('p', { class: 'lack', text: `條件：${prev.name}拿 2 次前三名，或 1 次冠軍（前三名 ${s.top3[i - 1]}／2）` }), !open && bar(s.top3[i - 1], 2));
      if (!open) c.classList.add('gz-off'); return c;
    })];
  }
  function medalView() {
    const s = g(), n = Object.keys(s.medal).length;
    return [card('sum', `獎牌 ${n}／${Q.MEDALS.length}`, '', bar(n, Q.MEDALS.length)), ...Q.MEDALS.map(m => {
      const got = s.medal[m.id], have = Math.min(m.need, m.have(s, G));
      const c = card(m.id, m.name, got ? `第 ${got} 天` : `${have}／${m.need}`, el('p', { text: m.text }), row('獎勵', money(m.reward), got ? '' : 'good'), !got && bar(have, m.need));
      c.classList.add(got ? 'gz-got' : 'gz-off'); return c;
    })];
  }

  return {
    // 每格呼叫；一秒看一次就好
    tick(dt) { sync(); if ((t -= dt) > 0) return; t = 1; if (host.calm()) news(); },
    news, sync,
    view(tab, go, seg, redraw) { return [seg([['cars', '收藏圖鑑'], ['league', '聯賽'], ['medal', '獎牌']], tab, go, 'gz'), ...(tab === 'league' ? leagueView() : tab === 'medal' ? medalView() : carsView(redraw))]; },
    badge() { const s = g(), a = s.auc; return a && a.day === G.day && !a.done ? 1 : 0; },
    aim: () => Q.aim(g(), G),
    showing: () => G.lv >= Q.OPEN_LV,
    look() { const c = shown && Q.rareById(shownId); if (!c) return host.say('展示位', '空空的。打開手機「收藏」，挑一台擺出來讓鄉親流口水。', [{ t: '好' }]); host.say(c.name, `${c.text}（${Q.FROM[c.from]}取得，第 ${g().car[c.id].day} 天）`, [{ t: '摸一下（偷偷的）' }]); },
    get car() { return shown; },
  };
}
