// 遊戲裡的手機：外殼、桌面和自己的 App；零件、人手、廠房、路燈哥的內容在 pc.js。
// 手機不是對話框：開著的時候時間照走、搖桿照用。遊戲資料全部從 api 拿，這裡不直接改遊戲。
import { el, money, makeViews } from './pc.js';
import { ic } from './icons.js';

const APPS = [['jobs', '工作', 'jobs'], ['parts', '叫料', 'box'], ['msg', '訊息', 'msg'], ['crew', '人手', 'crew'], ['map', '地圖', 'map'], ['book', '帳本', 'book'], ['shop', '廠房', 'tool'], ['goal', '收藏', 'star'], ['set', '設定', 'set']];
const TITLE = Object.fromEntries(APPS);
const icon = (n, cls) => { const i = el('i', { class: cls }); i.innerHTML = ic(n); return i; };

export function makePhone(root, button, api) {
  let on = false, app = 'home', sub = '', last = '', pin = '', downAt = 0, down = false, pending = false;
  const read = new Set(); // 看過的訊息
  const { sfx } = api, kit = makeViews(api.ctx, () => draw(true)), V = kit.views;
  const btn = (f, text, fn, cls = '', extra = {}) => el('button', { type: 'button', 'data-f': f, class: 'btn ' + cls, text, onclick: () => { sfx.click(); fn(); }, ...extra });
  const row = (a, b, cls = '') => el('div', { class: 'row' }, el('span', { text: a }), el('b', { class: cls, text: b }));
  const meter = (p, label, low) => { const b = el('b'); b.style.width = Math.max(0, Math.min(100, p)) + '%'; return el('div', { class: 'meter' + (low ? ' low' : ''), role: 'meter', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(p)) }, b); };
  const card = (title, tag, ...kids) => el('article', { class: 'card' }, title && el('header', {}, el('h3', { text: title }), tag && el('span', { class: 'tag', text: tag })), ...kids);
  const seg = (items, cur, pick, f) => el('div', { class: 'seg', role: 'tablist' }, ...items.map(([k, t, n]) => el('button', { type: 'button', role: 'tab', 'data-f': `${f}-${k}`, 'aria-selected': String(k === cur), onclick: () => { sfx.click(); pick(k); } }, t, n ? el('em', { text: String(n) }) : null)));
  const go = (a, s = '') => { app = a; sub = s; kit.reset(); draw(true, true); };

  // ---------- 訊息 ----------
  // { id, who, text, tag, face, hot 要回覆的 }
  function threads() {
    const ctx = kit.sync(), out = [];
    for (const t of api.crewMail()) out.push({ id: 'crew:' + t.id, who: t.name, text: t.text, tag: '小弟', face: 'crew', hot: true });
    const at = { new: 0, yes: 1, here: 1 };
    for (const b of [...ctx.bookings || []].sort((a, b) => (at[a.status] ?? 2) - (at[b.status] ?? 2) || a.hour - b.hour)) out.push({ id: 'book:' + b.id, key: 'book:' + ctx.day + b.id, who: b.who, text: { new: `今晚 ${b.hour}:00 想來改車，可以嗎？`, yes: `說好了，今晚 ${b.hour}:00 見`, here: '我到了，在車廠等你' }[b.status] || { no: '沒關係，下次再約', done: '改得很帥，謝啦', missed: '等不到你，我先回家了' }[b.status] || '', tag: '預約', face: 'book', hot: b.status === 'new' });
    out.push({ id: 'lamp', key: 'lamp:' + ctx.day + ctx.dark.open, who: '路燈哥', text: ctx.dark.targets.some(t => t.paid > t.known) ? '東西在我這裡，到電線桿下拿' : ctx.dark.open ? '燈亮了。要消息嗎？' : '晚上七點後上線', tag: '情報', face: 'lamp', hot: ctx.dark.open && ctx.dark.targets.length > 0 });
    const tips = api.tips(); if (tips.length) out.push({ id: 'chief', key: 'chief:' + tips.length, who: '隔壁里長伯', text: tips.at(-1).name, tag: '提醒', face: 'chief', hot: true });
    return out;
  }
  const unread = () => api.rookie() ? 0 : threads().filter(t => t.hot && !read.has(t.key || t.id)).length;
  function msgView() {
    const list = threads(), t = list.find(t => t.id === sub);
    if (!t) { sub = ''; return list.map(t => el('button', { type: 'button', class: 'thread', 'data-f': 'th-' + t.id, onclick: () => { sfx.click(); go('msg', t.id); } },
      t.face === 'lamp' ? icon('bulb', 'face f-lamp') : el('i', { class: 'face f-' + t.face, text: t.who.slice(-1) }), el('span', {}, el('b', { text: t.who }), el('small', { text: t.text })), t.hot && !read.has(t.key || t.id) && el('i', { class: 'dot', 'aria-label': '未讀' }))); }
    read.add(t.key || t.id);
    const head = el('h3', { class: 'chat-title', text: t.who });
    if (t.face === 'book') return [head, ...V.booking(t.id.slice(5))];
    if (t.face === 'lamp') return V.dark();
    if (t.face === 'chief') return [head, ...api.tips().map(i => el('p', { class: 'say them' }, el('b', { text: i.name }), i.text))];
    const m = api.crewMail().find(m => 'crew:' + m.id === t.id);
    return [head, el('p', { class: 'say them', text: `${m.text}。${m.left} 秒沒回我就自己交車。` }), btn('crew-ok', '你看著辦，交車（工錢打折）', () => { api.crewReply(m.id, true); go('msg'); }, 'hot'), btn('crew-go', '我過去看，帶我去', () => api.walkTo('crew' + m.id)), btn('crew-no', '退回重修', () => { api.crewReply(m.id, false); go('msg'); }, 'line')];
  }

  // ---------- 桌面和自己的 App ----------
  const starRow = s => s.recent.length ? s.recent.join('、') + ' 星' : '還沒有人打分數';
  function homeView() {
    const n = api.next(), c = kit.sync(), badge = { goal: api.goals.badge(), msg: unread(), jobs: api.jobs().filter(j => j.hot).length, crew: (c.crew.applicants?.length || 0) + (c.team?.applicants?.length || 0) };
    const s = api.stats();
    return [
      el('button', { type: 'button', class: 'next', 'data-f': 'next', disabled: !n.can, onclick: () => { sfx.click(); api.follow(); } }, el('small', { text: n.step ? `現在要做的（第 ${n.step} 步，共 ${n.of} 步）` : '現在要做的' }), el('b', { text: n.t || '沒有急事，到處晃晃' }), n.dist && el('span', { text: `${n.dist}${n.can ? n.going ? '停下來' : '帶我過去' : ''}` })),
      el('button', { type: 'button', class: 'rep', 'data-f': 'rep', onclick: () => { sfx.click(); go('book'); } }, el('small', { text: `口碑 ${s.repute.avg}，最近 ${starRow(s)}` }), el('small', { text: s.repute.text }), s.debt > 0 && el('small', { class: 'bad', text: `欠款 ${money(s.debt)}` })),
      el('div', { class: 'grid' }, ...APPS.map(([k, t, i]) => el('button', { type: 'button', class: 'app app-' + k, 'data-f': 'app-' + k, onclick: () => { sfx.click(); go(k); } }, icon(i), el('span', { text: t }), badge[k] ? el('em', { text: String(badge[k]), 'aria-label': `${badge[k]} 則` }) : null))),
    ];
  }
  function aimCard() { const a = api.aim(); return a && card('下一個目標', '', el('p', { text: a.text }), a.need && meter(a.have / a.need * 100, '存錢進度')); }
  function jobsView() {
    const l = api.jobs();
    return [
      ...l.map(j => { const c = card(j.title, j.tag, j.quote && el('p', { class: 'quote', text: `「${j.quote}」` }), ...j.rows.map(r => row(...r)), j.meter != null && meter(j.meter, '客人的耐心', j.meter < 35), ...j.acts.map(([f, t, fn, cls]) => btn(f, t, fn, cls))); c.dataset.item = j.id; return c; }),
      !l.length && el('p', { class: 'pc-empty', text: '現在沒有車。客人上門會出現在這裡。' }), aimCard(),
    ];
  }
  function mapView() {
    const pins = api.pins(); if (!pins.length) { const c = el('canvas', { class: 'bigmap', width: '360', height: '360' }); api.drawMap(c); return [el('div', { class: 'map' }, c), card('大碰灣國際賽道', '', el('p', { text: '比完或不想比了，隨時可以回車廠。' }), btn('leave-track', '開拖車回車廠', api.leaveTrack, 'hot'))]; }
    const p = pins.find(p => p.id === (pin || api.mapPin())) || pins.find(p => p.id === 'home'), pick = id => { sfx.click(); pin = id; draw(true); }; let at = [0, 0]; const c = el('canvas', { class: 'bigmap', width: '360', height: '360' }); api.drawMap(c);
    return [
      el('div', { class: 'map' }, c, el('button', { type: 'button', class: 'map-tap', 'data-f': 'map-tap', tabindex: '-1', 'aria-label': '點馬路插旗子', onpointerdown: e => { const r = e.currentTarget.getBoundingClientRect(); at = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }, onclick: () => pick(api.flagAt(...at)) }), ...pins.map(q => { const b = el('button', { type: 'button', class: `pin ${q.color}${q === p ? ' on' : ''}${q.on ? ' going' : ''}`, 'data-f': 'pin-' + q.id, 'aria-label': q.name, 'aria-pressed': String(q === p), onclick: () => pick(q.id) }, el('i')); b.style.left = q.x + '%'; b.style.top = q.y + '%'; return b; })),
      (() => { const k = card(p.name, p.dist, el('p', { text: p.text }), ...p.acts.map(([f, t, fn, cls]) => btn(f, t, fn, cls))); k.classList.add('map-card'); return k; })(),
      el('div', { class: 'chips', role: 'group', 'aria-label': '目的地' }, ...pins.map(q => el('button', { type: 'button', class: 'chip ' + q.color, 'data-f': 'chip-' + q.id, 'aria-pressed': String(q === p), onclick: () => pick(q.id) }, el('i'), el('span', { text: q.name })))), el('p', { class: 'hint', text: '也可以直接點地圖上的馬路，插旗子當目的地。' }),
    ];
  }
  function bookView() {
    const s = api.stats(), ctx = kit.sync();
    return [
      el('div', { class: 'big-money' }, el('small', { text: '手上現金' }), el('b', { class: 'num', text: money(ctx.money) })),
      card('', '', row('今天收入', '+' + money(s.inc), 'good'), row('今天支出', '−' + money(s.out), s.out ? 'bad' : ''), s.wage > 0 && row('明早發薪水', money(s.wage)), s.debt > 0 && row('欠款（收入先還一半）', money(s.debt), 'bad'), row('評價', s.stars), s.heat && el('p', { class: 'pc-note', text: s.heat })),
      card('口碑', '', row('最近五位給的', starRow(s)), el('p', { text: s.repute.text })),
      aimCard(),
      ctx.log.length ? el('ol', { class: 'log' }, ...ctx.log.slice(-80).reverse().map(e => { const m = /^(.*?)\s*([+−])(\$[\d,]+)$/.exec(e.text); return el('li', {}, el('span', { text: `第 ${e.day} 天` }), el('b', { text: m ? m[1] : e.text }), m && el('em', { class: m[2] === '+' ? 'good' : 'bad', text: m[2] + m[3] })); })) : el('p', { class: 'pc-empty', text: '帳本還是白的，連咖啡漬都沒有。' }),
    ];
  }
  function setView() {
    if (sub === 'help') { const d = el('div', { class: 'card help' }); d.innerHTML = api.help(); return [d]; } // 遊戲自己寫的文字，沒有玩家輸入
    const o = api.options(), sw = (f, t, v, fn) => el('button', { type: 'button', class: 'switch', role: 'switch', 'data-f': f, 'aria-checked': String(v), onclick: () => { fn(); sfx.click(); draw(true); } }, el('span', { text: t }), el('i'));
    return [
      card('', '', sw('mute', '聲音', o.sound, o.toggleSound), ...[['fx', '音效'], ['env', '環境音']].flatMap(([k, t]) => [el('p', { class: 'vol', text: t }), seg(o.vols.map((n, i) => [i, n]), o.vol(k), i => { o.setVol(k, i); draw(true); }, 'vol-' + k)]), sw('buzz', '訊息來時手機震動', o.buzz, o.toggleBuzz), o.always != null && sw('always', '靜音時也要有聲音（看手機支不支援）', o.always, o.toggleAlways), o.touch && el('p', { class: 'hint', text: '聽不到聲音時，先看手機側邊的靜音鍵' }), el('p', { class: 'hint', text: '部分音效取自 CASPER 音效庫' })),
      card('走路視角', '', seg(o.walk.names.map((n, i) => [i, n]), o.walk.i, i => { o.walk.set(i); draw(true); }, 'wv')),
      card('開車視角', '', seg(o.car.names.map((n, i) => [i, n]), o.car.i, i => { o.car.set(i); draw(true); }, 'cv')),
      card('', '', btn('help', '怎麼玩', () => go('set', 'help')), btn('again', '重看第一單教學', api.again, 'line'), btn('backup', '備份進度', api.backup, 'line'), o.touch && el('p', { class: 'hint', text: '進度只存在這台裝置的瀏覽器。先備份，再加到主畫面、貼上存檔碼，進度比較不會不見。' })),
    ];
  }
  const VIEWS = {
    home: homeView, jobs: jobsView, msg: msgView, map: mapView, book: bookView, set: setView,
    parts: () => { const t = sub || 'parts', c = kit.sync(), n = Object.values(c.scrap || {}).reduce((s, n) => s + n, 0); return [seg([['parts', '零件'], ['mods', '改裝品'], ['scrap', '廢料箱', n]], t, k => go('parts', k), 'tab'), ...V[t]()]; },
    crew: () => { const t = sub || 'staff', c = kit.sync(); return [seg([['staff', '小弟'], ['apply', '應徵', c.crew.applicants?.length], ['team', '車隊', c.team?.applicants?.length]], t, k => go('crew', k), 'tab'), ...V[t]()]; },
    shop: () => V.tools(),
    goal: () => api.goals.view(sub || 'cars', k => go('goal', k), seg, () => draw(true)),
  };

  // ---------- 外殼 ----------
  const name = el('b', { class: 'p-name' }), time = el('time'), day = el('span', { class: 'p-day' }), cash = el('b', { class: 'num' }), h2 = el('h2'), title = el('div', { class: 'p-title' }, h2), body = el('div', { class: 'p-body' });
  const nav = (f, label, i, fn, text) => { const b = el('button', { type: 'button', 'data-f': f, 'aria-label': label, onclick: () => { sfx.click(); fn(); } }); b.innerHTML = ic(i) + (text ? `<span>${text}</span>` : ''); return b; };
  const back = nav('back', '返回', 'back', () => sub ? go(app) : go('home'));
  root.replaceChildren(el('div', { class: 'p-case' }, el('span', { class: 'p-ant' }), el('span', { class: 'p-side' }), el('div', { class: 'p-screen' }, el('div', { class: 'p-status' }, name, time, day, cash), title, body, el('div', { class: 'p-nav' }, back, nav('home', '手機桌面', 'home', () => go('home')), nav('close', '收起手機', 'close', () => close(), '收起')))));
  root.setAttribute('role', 'region'); root.setAttribute('aria-label', '手機');
  button.innerHTML = `${ic('phone')}<span>手機</span><em hidden></em><kbd>Tab</kbd>`;
  const em = button.querySelector('em'); let shown = -1;

  function status() { const c = kit.sync(); for (const [e, t] of [[time, c.clock], [day, `第 ${c.day} 天`], [cash, money(c.money)]]) if (e.textContent !== t) e.textContent = t; }
  function badge() { const n = unread(); if (n !== shown) { shown = n; em.hidden = !n; em.textContent = n; } }
  // force：玩家按了東西，一定重畫。平常每秒檢查一次，內容沒變就不動，手指還按著也不動，免得按不到
  function draw(force, top) {
    if (!on) return; status(); badge();
    if (!force && (down || performance.now() - downAt < 450 || body.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) return;
    const t = app === 'home' ? '' : TITLE[app], box = document.createElement('div'); box.append(...VIEWS[app]().filter(Boolean));
    const html = app + '|' + sub + box.innerHTML; if (html === last) { const c = app === 'map' && body.querySelector('canvas'); if (c) api.drawMap(c); return; } last = html;
    const act = body.contains(document.activeElement) ? document.activeElement : null, had = act?.dataset.f, item = act?.closest('[data-item]')?.dataset.item, was = body.scrollTop;
    name.textContent = h2.textContent = t; title.hidden = !t; back.disabled = app === 'home'; root.dataset.app = app;
    body.replaceChildren(...box.childNodes); body.scrollTop = top ? 0 : was;
    if (had) { let n = [...body.querySelectorAll('[data-f]')].find(b => b.dataset.f === had); if (!n || n.disabled) n = (n?.closest('[data-item]') || item && [...body.querySelectorAll('[data-item]')].find(b => b.dataset.item === item))?.querySelector('button:not(:disabled)'); n?.focus({ preventScroll: true }); }
    if (app === 'msg' && sub === 'lamp' && kit.takeChat() && !top) { const s = body.querySelector('.pc-say:last-child'), p = body.querySelector('.pc-picks'); if (s && p) { const b = body.getBoundingClientRect(); body.scrollTop += Math.min(s.getBoundingClientRect().top - b.top - 8, Math.max(0, p.getBoundingClientRect().bottom - b.bottom + 8)); } }
  }
  function open(a = 'home', s = '') { const was = on; on = true; pin = ''; app = a; sub = s; last = ''; kit.reset(); root.hidden = false; if (!was) { sfx.click(); api.onToggle(true); } draw(true, true); }
  function close() { if (!on) return; on = false; down = false; root.hidden = true; last = ''; body.replaceChildren(); api.onToggle(false); badge(); }

  // 一指推搖桿、另一指按手機：iPhone 這時不會送 click，也不一定會捲動，所以自己判斷
  let tap = null, ate = 0;
  root.addEventListener('pointerdown', e => { down = true; downAt = performance.now(); if (e.pointerType === 'touch') tap = { id: e.pointerId, b: e.target.closest('button'), x: e.clientX, y: e.clientY, ly: e.clientY, t: e.timeStamp, far: 0, both: api.walking() }; });
  root.addEventListener('pointermove', e => { if (!tap || e.pointerId !== tap.id) return; tap.far = Math.max(tap.far, Math.hypot(e.clientX - tap.x, e.clientY - tap.y)); if (tap.both && tap.far > 8) body.scrollTop -= e.clientY - tap.ly; tap.ly = e.clientY; });
  const up = e => { down = false; downAt = performance.now(); const t = tap; if (!t || e.pointerId !== t.id) return; tap = null; if (e.type === 'pointerup' && t.both && t.b && !t.b.disabled && t.far < 10 && e.timeStamp - t.t < 900) { t.b.click(); ate = performance.now(); } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  root.addEventListener('click', e => { if (e.isTrusted && performance.now() - ate < 600) { e.stopPropagation(); e.preventDefault(); } }, true);

  let t0 = 0;
  return { open, close, toggle() { on ? close() : open(); }, get on() { return on; }, get app() { return app; }, get sub() { return sub; }, unread, threads,
    tick(now) { if (now - t0 < 1000) return; t0 = now; on ? draw(false) : badge(); }, refresh: () => on && draw(true) };
}
