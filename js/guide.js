// 畫面提示：任務條、目標標記（在畫面外就貼在邊緣指方向）、排隊顯示的訊息
import * as THREE from 'three';
import { clamp } from './util.js';
import { ic } from './icons.js';
const $ = s => document.querySelector(s);

// ===== 訊息排隊：一次只顯示一則，後面有人排隊就縮短 =====
export function makeToast() {
  const e = $('#toast'), q = []; let cur = null, timer = 0, since = 0;
  const show = () => { cur = q.shift() || null; if (!cur) { e.classList.remove('up'); return; } since = performance.now(); e.textContent = cur.t; e.classList.add('up'); place(); arm(); };
  // 排在上方那些小東西的下面，不互相蓋住
  const place = () => {
    const c = document.body.classList; if (!['walk', 'focus', 'chase', 'drive'].some(k => c.contains(k))) return void (e.style.top = '');
    const me = e.getBoundingClientRect(), y = Math.max(0, ...['#goal', '#jobtag', '#sneak', '#cash', '#nav', '#leave', '#notes .note'].map(id => { const n = $(id), r = n && n.getBoundingClientRect(); return r && r.width && r.left < me.right && r.right > me.left ? r.bottom : 0; }));
    e.style.top = y ? Math.min(y + 10, innerHeight * .5) + 'px' : '';
  };
  const arm = () => { clearTimeout(timer); const full = cur.s * 1000, min = Math.min(full, 900 + cur.t.length * 70), left = (q.length ? min : full) - (performance.now() - since); timer = setTimeout(show, Math.max(60, left)); };
  return { push(t, s = 2.4) { if (cur && cur.t === t) { cur.s = Math.max(cur.s, (performance.now() - since) / 1000 + s); return arm(); } if (q.some(x => x.t === t)) return; if (document.body.classList.contains('gp')) q.length = 0; // 比賽中只留最新的一則，免得講的是上一圈的事
    q.push({ t, s }); if (q.length > 5) q.shift(); cur ? arm() : show(); }, now(t, s = 2.4) { q.length = 0; q.push({ t, s }); clearTimeout(timer); show(); }, /* 摔車字幕：不排隊，馬上換 */ clear() { q.length = 0; }, get waiting() { return q.length; }, get up() { return !!cur; }, place, get text() { return cur ? cur.t : ''; } };
}

// ===== 訊息通知：滑出一小條，一次一則，點了就開手機那一頁 =====
export function makeNotes(onOpen) {
  const box = $('#notes'), q = []; let cur = null, t0 = 0;
  const hide = () => { cur = null; box.replaceChildren(); };
  return {
    push(n) { if (cur && cur.who === n.who && cur.text === n.text || q.some(x => x.who === n.who && x.text === n.text)) return; n.warn ? q.unshift(n) : q.push(n); if (q.length > 4) q.pop(); },
    tick(ok) {
      const now = performance.now(); if (cur && (!ok || now - t0 > (q.length ? 3000 : 5000))) { if (!ok && now - t0 < 1500) q.unshift(cur); hide(); } if (cur || !ok || !q.length) return;
      cur = q.shift(); t0 = now; const b = document.createElement('button'), s = document.createElement('span'), w = document.createElement('b'); b.type = 'button'; b.className = 'note' + (cur.warn ? ' warn' : ''); b.innerHTML = ic(cur.icon); w.textContent = cur.who; s.append(w, cur.text); b.append(s);
      const to = cur.to; b.onpointerdown = e => { e.preventDefault(); hide(); if (to) onOpen(to); }; b.onclick = () => { if (cur) { hide(); if (to) onOpen(to); } }; box.replaceChildren(b);
    },
    clear: hide, get cur() { return cur; }, get waiting() { return q.length; },
  };
}

// ===== 任務條與目標標記 =====
export function makeGuide({ cam, touch, onGo, toast }) {
  const box = $('#goal'), txt = $('#goaltext'), arr = $('#goalarrow'), dist = $('#goaldist'), mark = $('#mark'), v = new THREE.Vector3(), last = {};
  const set = (k, el, t) => { if (last[k] !== t) { last[k] = t; el.textContent = t; } };
  box.onclick = e => { e.preventDefault(); onGo(); box.blur(); };
  return {
    // g：{ t 文字, p 位置, dist 沒有位置時的距離文字, step 第幾步, of 共幾步, going 正在自動走, can 可以帶路, open 點了開手機哪一頁 }
    tick(g, me, on) {
      if (toast.up) toast.place();
      const show = !!(on && g.t); if (box.hidden === show) box.hidden = !show; set('t', txt, g.t || ''); if (box.classList.contains('going') !== !!g.going) box.classList.toggle('going', !!g.going);
      const p = g.p, m = p ? Math.hypot(p.x - me.x, p.z - me.z) : 0, far = p ? `${Math.max(1, Math.round(m))} 公尺` : ''; set('d', dist, far || g.dist || (g.step ? `${g.step}／${g.of}` : '')); if (arr.hidden !== !p) arr.hidden = !p;
      if (p) { const a = Math.atan2(p.x - me.x, -(p.z - me.z)) + me.yaw; arr.style.transform = `rotate(${a}rad)`; }
      const vis = !!(on && p && m > 1.2); if (mark.hidden === vis) mark.hidden = !vis; if (!vis) return;
      cam.updateMatrixWorld(); v.copy(p).applyMatrix4(cam.matrixWorldInverse); const behind = v.z > -.1, side = v.x; v.applyMatrix4(cam.projectionMatrix);
      const W = innerWidth, H = innerHeight, L = 40, R = W - 40, top = box.hidden ? 0 : box.getBoundingClientRect().bottom, T = clamp(top + 62, 90, H * .5), Bt = H - (touch() ? Math.min(260, H * .56) : 130);
      let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, rot = 180, edge = false;
      if (behind) { edge = true; x = side < 0 ? L : R; y = clamp(H * .46, T, Bt); rot = side < 0 ? -90 : 90; }
      else if (x < L - 20 || x > R + 20 || y < T - 50 || y > Bt + 40) { edge = true; const cx = clamp(x, L, R), cy = clamp(y, T, Bt); rot = Math.abs(x - cx) > 2 || Math.abs(y - cy) > 2 ? Math.atan2(x - cx, -(y - cy)) * 180 / Math.PI : 180; x = cx; y = cy; }
      else { x = clamp(x, L, R); y = clamp(y, T, Bt); }
      mark.classList.toggle('edge', edge); mark.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; mark.style.setProperty('--rot', rot.toFixed(0) + 'deg'); set('m', mark.children[1], far); this.edge = edge;
    },
  };
}
