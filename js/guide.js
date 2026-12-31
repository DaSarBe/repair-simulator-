// 畫面提示：任務條、目標標記（在畫面外就貼在邊緣指方向）、排隊顯示的訊息
import * as THREE from 'three';
import { clamp } from './util.js';
const $ = s => document.querySelector(s);

// ===== 訊息排隊：一次只顯示一則，後面有人排隊就縮短 =====
export function makeToast() {
  const e = $('#toast'), q = []; let cur = null, timer = 0, since = 0;
  const show = () => { cur = q.shift() || null; if (!cur) { e.classList.remove('up'); return; } since = performance.now(); e.textContent = cur.t; e.classList.add('up'); place(); arm(); };
  // 走路和修車時排在左上資訊欄下面，不蓋住任務條
  const place = () => { const c = document.body.classList, on = ['walk', 'focus', 'dialog', 'chase'].some(k => c.contains(k)); e.style.top = on ? Math.min($('#hud').getBoundingClientRect().bottom + 12, innerHeight * .5) + 'px' : ''; };
  const arm = () => { clearTimeout(timer); const full = cur.s * 1000, min = Math.min(full, 900 + cur.t.length * 70), left = (q.length ? min : full) - (performance.now() - since); timer = setTimeout(show, Math.max(60, left)); };
  return { push(t, s = 2.4) { if (cur && cur.t === t) { cur.s = Math.max(cur.s, (performance.now() - since) / 1000 + s); return arm(); } if (q.some(x => x.t === t)) return; if (document.body.classList.contains('gp')) q.length = 0; // 比賽中只留最新的一則，免得講的是上一圈的事
    q.push({ t, s }); if (q.length > 5) q.shift(); cur ? arm() : show(); }, clear() { q.length = 0; }, get waiting() { return q.length; }, get up() { return !!cur; }, place, get text() { return cur ? cur.t : ''; } };
}

// ===== 任務條與目標標記 =====
export function makeGuide({ cam, touch, onGo, toast }) {
  const box = $('#goal'), txt = $('#goaltext'), num = $('#goalstep'), arr = $('#goalarrow'), dist = $('#goaldist'), go = $('#go'), aim = $('#aim'), mark = $('#mark'), v = new THREE.Vector3(), last = {};
  const set = (k, el, t) => { if (last[k] !== t) { last[k] = t; el.textContent = t; } };
  go.onclick = e => { e.preventDefault(); onGo(); go.blur(); };
  return {
    // g：{ t 文字, p 位置, name 目標名, step 第幾步, of 共幾步, going 正在自動走, can 可以帶路 }
    tick(g, me, on) {
      if (toast.up) toast.place();
      const show = !!(on && g.t); if (box.hidden === show) box.hidden = !show;
      const step = g.step ? `第 ${g.step} 步，共 ${g.of} 步` : ''; if (num.hidden === !!step) num.hidden = !step; set('n', num, step); set('t', txt, g.t || '');
      const p = g.p, m = p ? Math.hypot(p.x - me.x, p.z - me.z) : 0, far = p ? `${Math.max(1, Math.round(m))} 公尺` : ''; set('d', dist, far); arr.hidden = dist.hidden = !p;
      if (p) { const a = Math.atan2(p.x - me.x, -(p.z - me.z)) + me.yaw; arr.style.transform = `rotate(${a}rad)`; }
      const can = !!(p && g.can); if (go.hidden === can) go.hidden = !can; set('g', go, g.going ? '停下來' : '帶我走過去');
      const vis = !!(on && p); if (mark.hidden === vis) mark.hidden = !vis; if (!vis) return;
      cam.updateMatrixWorld(); v.copy(p).applyMatrix4(cam.matrixWorldInverse); const behind = v.z > -.1, side = v.x; v.applyMatrix4(cam.projectionMatrix);
      const W = innerWidth, H = innerHeight, L = 58, R = W - 58, hud = $('#hud').getBoundingClientRect().bottom, T = clamp(hud + (toast.up ? 74 : 26) + 40, 100, H * .55), Bt = H - (touch() ? Math.min(250, H * .42) : 150);
      let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, rot = 180, edge = false;
      if (behind) { edge = true; x = side < 0 ? L : R; y = clamp(H * .46, T, Bt); rot = side < 0 ? -90 : 90; }
      else if (x < L - 30 || x > R + 30 || y < T - 60 || y > Bt + 40) { edge = true; const cx = clamp(x, L, R), cy = clamp(y, T, Bt); rot = Math.abs(x - cx) > 2 || Math.abs(y - cy) > 2 ? Math.atan2(x - cx, -(y - cy)) * 180 / Math.PI : 180; x = cx; y = cy; }
      else { x = clamp(x, L, R); y = clamp(y, T, Bt); }
      mark.classList.toggle('edge', edge); mark.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; mark.style.setProperty('--rot', rot.toFixed(0) + 'deg'); set('m', mark.children[1], `${g.name || '目標'} ${far}`); this.edge = edge;
    },
    aim(a) { // { text, have, need }
      const on = !!a; if (aim.hidden === on) aim.hidden = !on; if (!a) return; set('a', aim.children[0], a.text); aim.children[1].hidden = !a.need; if (a.need) aim.children[1].firstElementChild.style.width = clamp(a.have / a.need * 100, 0, 100) + '%';
    },
  };
}
