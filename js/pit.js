// 進站換胎小遊戲：第一人稱蹲在輪邊，一顆中央螺帽，按住拆 → 自動換胎 → 按住鎖、綠區放開
import * as THREE from 'three';
import { mesh, std, rbox, TAU } from './util.js';

const NAMES = ['左前', '右前', '左後', '右後'];
const ORDER = [0, 1, 3, 2]; // 繞著車走一圈
const SWAP = .6, MOVE = .25, HOP = .6, END = .9, STUCK = .7;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = k => k * k * (3 - 2 * k);
export const fmtTime = t => t.toFixed(2);
// 綠區與快慢：skillHelp 0~1 讓綠區變寬、拆得快一點
export function pitTuning(skillHelp = 0, gun = true) {
  const h = cl(skillHelp);
  return { loosen: (gun ? .4 : .95) * (1 - .25 * h), rate: gun ? 1.2 : .9, a: .6 - .1 * h, z: .9 + .07 * h };
}

export function makePit({ scene, cam, sfx = {}, touch = false }) {
  let S = null, info = '';
  const snd = (k, ...a) => sfx[k]?.(...a);
  const el = (cls, parent, text) => { const e = document.createElement('div'); e.className = cls; if (text) e.textContent = text; parent?.append(e); return e; };

  function buildDom() {
    const root = el('pit'), top = el('pit-top', root), time = el('pit-time', top, '0.00'), infoEl = el('pit-info', top, info);
    const pips = el('pit-pips', top), pip = {};
    for (const i of S.list) pip[i] = el('pit-pip', pips, NAMES[i]);
    const gauge = document.createElement('canvas'); gauge.width = gauge.height = 200; gauge.className = 'pit-gauge'; root.append(gauge);
    const msg = el('pit-msg', root), tip = el('pit-tip', root);
    let button = null;
    if (touch) {
      button = document.createElement('button'); button.type = 'button'; button.className = 'pit-btn'; root.append(button);
      button.onpointerdown = e => { e.preventDefault(); try { button.setPointerCapture(e.pointerId); } catch {} input(true); };
      button.onpointerup = button.onpointercancel = button.onlostpointercapture = () => input(false);
      button.oncontextmenu = e => e.preventDefault();
    }
    document.body.append(root); document.body.dataset.pit = '1';
    return { root, time, infoEl, pip, gauge, g: gauge.getContext('2d'), msg, tip, button };
  }

  function listen() {
    const offs = [], on = (type, fn) => { addEventListener(type, fn, true); offs.push(() => removeEventListener(type, fn, true)); };
    const key = e => e.code === 'KeyE' || e.code === 'Space';
    on('keydown', e => { if (!key(e) || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) input(true); });
    on('keyup', e => { if (key(e)) input(false); });
    if (!touch) { // 觸控裝置點一下也會送 mousedown，只認大按鈕
      on('mousedown', e => { if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); input(true); });
      on('mouseup', e => { if (e.button === 0) input(false); });
    }
    on('blur', () => input(false));
    return () => offs.forEach(f => f());
  }

  // 氣動扳手（或十字扳手）和兩隻戴手套的手。本體朝 +z 伸向玩家
  function buildTool(gun) {
    const g = new THREE.Group(), own = [], M = (c, r = .6, m = 0) => { const x = std(c, r, m); own.push(x); return x; };
    const red = M(0xd2281f, .4, .2), steel = M(0xc7ced4, .3, .8), dark = M(0x20242b, .6), glove = M(0xf1ead8, .9), shirt = M(0x1556a6, .9), yel = M(0xffd83a, .6);
    const cyl = (r1, r2, h, mat, x, y, z) => { const m = mesh(new THREE.CylinderGeometry(r1, r2, h, 14), mat, x, y, z, g); m.rotation.x = Math.PI / 2; return m; };
    cyl(.036, .036, .05, steel, 0, 0, .025);
    if (gun) {
      cyl(.02, .02, .05, steel, 0, 0, .07); cyl(.052, .06, .15, red, 0, 0, .17); cyl(.062, .062, .025, dark, 0, 0, .255); cyl(.063, .063, .02, yel, 0, 0, .13);
      mesh(rbox(.045, .13, .055, .012), dark, 0, -.09, .2, g); cyl(.012, .012, .2, dark, 0, -.17, .28);
    } else {
      cyl(.016, .016, .2, steel, 0, 0, .14);
      mesh(rbox(.42, .03, .03, .012), steel, 0, 0, .23, g);
      for (const s of [-1, 1]) mesh(rbox(.07, .04, .04, .014), red, s * .2, 0, .23, g);
    }
    for (const [x, y, z] of gun ? [[.005, -.095, .215], [-.06, -.02, .2]] : [[.17, 0, .24], [-.17, 0, .24]]) {
      mesh(rbox(.085, .075, .085, .028), glove, x, y, z, g);
      const d = V(x < 0 ? -.3 : .32, -.55, .77).normalize(), arm = mesh(new THREE.CylinderGeometry(.04, .055, .5, 10), shirt, x + d.x * .29, y + d.y * .29, z + d.z * .29, g);
      arm.quaternion.setFromUnitVectors(V(0, 1, 0), d);
      mesh(new THREE.CylinderGeometry(.043, .043, .04, 10), red, x + d.x * .06, y + d.y * .06, z + d.z * .06, g).quaternion.copy(arm.quaternion);
    }
    return { g, own };
  }

  function wheelInfo(i) {
    const car = S.car, w = car.wheels[i], hub = w.steer.getWorldPosition(V()), q = car.root.getWorldQuaternion(new THREE.Quaternion());
    const out = V(w.side, 0, 0).applyQuaternion(q), along = V(0, 0, w.z < 0 ? 1 : -1).applyQuaternion(q);
    const far = cam.aspect < 1 ? 1.6 : 1.12;
    const pos = hub.clone().addScaledVector(out, far).addScaledVector(along, far * .2); pos.y += far * .4;
    const look = hub.clone(); look.y += cam.aspect < 1 ? -.03 : .07;
    return { w, hub, out, along, pos, look, face: hub.clone().addScaledVector(out, .125) };
  }

  function prepare() {
    S.car.root.updateMatrixWorld(true);
    S.wheel = {};
    for (const i of S.list) {
      const w = S.car.wheels[i], part = S.car.parts?.['wheel' + i];
      const missing = !!part && part.installed === false; if (missing) S.car.fix?.('wheel' + i); // 掉掉的輪子先放回輪轂上，動畫才會在車上
      const rec = S.wheel[i] = { missing, w, part, spin: w.spin.rotation.x, steer: w.steer.rotation.y, bolts: part ? part.bolts.map(b => [b.mesh, b.mesh.visible]) : [] };
      w.spin.rotation.x = 0; w.steer.rotation.y = 0;
      for (const [m] of rec.bolts) m.visible = false;
      if (part) { rec.p = part.group.position.clone(); rec.r = part.group.rotation.x; rec.vis = part.group.visible; if (rec.missing) part.group.visible = false; }
    }
    S.car.root.updateMatrixWorld(true);
  }

  function makeNut(i) {
    const n = new THREE.Group();
    const hex = mesh(new THREE.CylinderGeometry(.05, .05, .045, 6), S.mats.nut, 0, 0, 0, n); hex.rotation.x = Math.PI / 2;
    const pin = mesh(new THREE.CylinderGeometry(.02, .02, .065, 10), S.mats.pin, 0, 0, 0, n); pin.rotation.x = Math.PI / 2;
    mesh(rbox(.012, .03, .006, .002), S.mats.pin, 0, .033, .023, n);
    const k = wheelInfo(i); n.position.copy(k.face).addScaledVector(k.out, -.012); n.lookAt(k.face.clone().add(k.out));
    scene.add(n); return n;
  }

  function start({ car, wheels = [0, 1, 2, 3], skillHelp = 0, gun = true, drive = false, onDone } = {}) {
    stop();
    const list = ORDER.filter(i => wheels.includes(i) && car.wheels[i]);
    S = {
      car, list, n: 0, gun, drive, onDone, T: pitTuning(skillHelp, gun), time: 0, g: 0, t: 0, down: false, tight: [1, 1, 1, 1], msgT: 0, clickT: 0,
      saved: { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, order: cam.rotation.order },
      mats: { nut: std(0xffd83a, .4, .2, { emissive: 0x6a4a00 }), pin: std(0xd2281f, .5), ring: std(0xffd83a, .6) }, nuts: {}, rings: [],
    };
    S.tool = buildTool(gun); scene.add(S.tool.g);
    prepare();
    for (const i of list) S.nuts[i] = makeNut(i);
    S.dom = buildDom(); S.off = listen();
    cam.fov = 60; cam.updateProjectionMatrix();
    if (!list.length) return finish();
    const first = wheelInfo(list[0]);
    if (drive) { // 從駕駛座跳下車
      const eye = car.body.localToWorld(car.eye.clone()), fwd = V(0, -.05, -1).applyQuaternion(car.root.getWorldQuaternion(new THREE.Quaternion())).add(eye);
      S.cockpit = { pos: eye, look: fwd };
      move(S.cockpit, first, HOP, 'hop'); say('跳下車，自己換！');
    } else { S.phase = 'loosen'; S.at = first; place(first.pos, first.look); }
    tick(0);
  }

  function move(from, to, dur, phase) { S.from = from; S.to = to; S.dur = dur; S.t = 0; S.phase = phase; }
  const lv = V();
  function place(pos, look) { cam.position.copy(pos); cam.lookAt(look); cam.updateMatrixWorld(); }
  function say(text, bad = false) { S.dom.msg.textContent = text; S.dom.msg.classList.toggle('bad', bad); S.dom.msg.classList.add('on'); S.msgT = 1.1; }

  function input(down) {
    if (!S) return;
    down = !!down;
    if (down === S.down) return;
    S.down = down;
    if (down) { if (S.phase === 'tighten') { S.phase = 'turning'; S.g = 0; } return; }
    if (S.phase === 'turning') release();
  }

  function release() {
    const { a, z } = S.T, g = S.g;
    if (g < .15) { S.phase = 'tighten'; S.g = 0; return; }
    if (g > z) return over();
    const i = S.list[S.n], loose = g < a;
    S.tight[i] = loose ? Math.round((.4 + .34 * g / a) * 100) / 100 : 1;
    snd(loose ? 'sad' : 'good'); say(loose ? '鬆鬆的！先走再說？' : '漂亮！', loose);
    S.dom.pip[i].classList.add(loose ? 'loose' : 'ok');
    S.g = 0;
    if (++S.n < S.list.length) { const to = wheelInfo(S.list[S.n]); move(S.at, to, MOVE, 'move'); return; }
    S.phase = 'done'; S.t = 0; S.dom.root.classList.add('over');
    say(`完成 ${fmtTime(S.time)} 秒`);
    if (S.drive) { S.from = S.at; S.to = S.cockpit; }
  }
  function over() { S.phase = 'stuck'; S.t = 0; snd('snap'); say('鎖過頭了！退一圈重來', true); }

  function finish() {
    const cb = S.onDone, res = { time: Math.round(S.time * 100) / 100, tight: [...S.tight] };
    stop(); cb?.(res);
  }

  function stop() {
    if (!S) return;
    S.off(); S.dom.root.remove(); delete document.body.dataset.pit;
    for (const i of S.list) {
      const r = S.wheel[i];
      r.w.spin.rotation.x = r.spin; r.w.steer.rotation.y = r.steer;
      for (const [m, v] of r.bolts) m.visible = v;
      if (r.part) { r.part.group.position.copy(r.p); r.part.group.rotation.x = r.r; r.part.group.visible = r.vis; }
    }
    for (const o of [S.tool.g, ...Object.values(S.nuts), ...S.rings]) { o.removeFromParent(); o.traverse(m => m.geometry?.dispose()); }
    [...S.tool.own, ...Object.values(S.mats)].forEach(m => m.dispose());
    const s = S.saved;
    cam.rotation.order = s.order; cam.position.copy(s.p); cam.quaternion.copy(s.q); cam.fov = s.fov; cam.updateProjectionMatrix();
    S = null;
  }

  // 舊胎往外拉、往旁邊丟，新胎從旁邊滾進來
  function swapAnim(k) {
    const r = S.wheel[S.list[S.n]], g = r.part?.group;
    if (!g) return;
    const old = k < .5, u = ease(old ? k * 2 : (1 - k) * 2), side = r.w.side;
    if (r.missing) g.visible = !old;
    g.position.set(r.p.x + side * .34 * Math.min(1, u * 1.8), r.p.y, r.p.z + (old ? 1 : -1) * .8 * cl((u - .45) / .55) * (r.w.z < 0 ? 1 : -1));
    g.rotation.x = r.r + (old ? 1 : -1) * u * u * 4;
    if (!old && !r.fresh) {
      r.fresh = true; snd('clank');
      const ring = mesh(new THREE.TorusGeometry(r.w.r * .83, .011, 6, 32), S.mats.ring, side * .098, 0, 0, g); ring.rotation.y = Math.PI / 2; S.rings.push(ring);
    }
  }

  function tick(dt) {
    if (!S) return;
    dt = Math.min(dt, .1);
    const { T, dom } = S;
    S.t += dt;
    if (S.phase !== 'done' && S.phase !== 'hop') S.time += dt;
    if (S.msgT > 0 && (S.msgT -= dt) <= 0 && S.phase !== 'done') dom.msg.classList.remove('on');

    if (S.phase === 'hop' || S.phase === 'move') {
      const k = cl(S.t / S.dur), u = ease(k);
      lv.lerpVectors(S.from.pos, S.to.pos, u); lv.y += Math.sin(u * Math.PI) * (S.phase === 'move' ? 1.5 : .5);
      place(lv, S.from.look.clone().lerp(S.to.look, u));
      if (k >= 1) { S.at = S.to; S.phase = 'loosen'; S.g = 0; }
    } else if (S.phase === 'loosen') {
      place(S.at.pos, S.at.look);
      if (S.down) {
        S.g += dt / T.loosen; spin(-dt * 30);
        if (S.g >= 1) { S.phase = 'swap'; S.t = 0; S.g = 0; S.wheel[S.list[S.n]].fresh = false; snd('pop'); }
      } else S.g = Math.max(0, S.g - dt * .5);
    } else if (S.phase === 'swap') {
      const i = S.list[S.n], nut = S.nuts[i], k = cl(S.t / SWAP);
      nut.visible = k > .9; nut.position.copy(S.at.face).addScaledVector(S.at.out, -.012);
      swapAnim(k);
      if (k >= 1) { swapAnim(1); S.phase = S.down ? 'turning' : 'tighten'; S.g = 0; } // 一路按著就直接開始鎖
    } else if (S.phase === 'turning') {
      S.g += dt * T.rate; spin(dt * 22 * Math.max(.15, 1 - S.g));
      if (S.g >= 1.08) over();
    } else if (S.phase === 'stuck') {
      spin(-dt * 9);
      if (S.t >= STUCK) { S.phase = 'tighten'; S.g = 0; }
    } else if (S.phase === 'done') {
      if (S.drive) {
        const k = ease(cl((S.t - .3) / (END - .3)));
        lv.lerpVectors(S.from.pos, S.to.pos, k); lv.y += Math.sin(k * Math.PI) * .5; place(lv, S.from.look.clone().lerp(S.to.look, k));
      }
      if (S.t >= END) return finish();
    }
    // 工具聲
    const working = S.down && (S.phase === 'loosen' || S.phase === 'turning');
    if (working && (S.clickT -= dt) <= 0) {
      snd(S.gun ? 'gun' : 'ratchet'); if (S.phase === 'turning') snd('pitch', Math.min(1, S.g));
      S.clickT = S.gun ? .06 : .13;
    }
    drawTool(working);
    draw();
  }

  function spin(a) { S.nuts[S.list[S.n]].rotateZ(a); }

  function drawTool(working) {
    const g = S.tool.g, show = ['loosen', 'tighten', 'turning', 'stuck'].includes(S.phase);
    g.visible = show;
    if (!show) return;
    const k = S.at, engaged = working || S.phase === 'stuck';
    // 沒按的時候退到右下，讓螺帽看得到
    const right = V().setFromMatrixColumn(cam.matrixWorld, 0), up = V().setFromMatrixColumn(cam.matrixWorld, 1);
    g.position.copy(k.face).addScaledVector(k.out, engaged ? .012 : .09);
    if (!engaged) g.position.addScaledVector(right, .13).addScaledVector(up, -.11);
    else if (working && S.gun) g.position.addScaledVector(up, Math.sin(S.time * 90) * .004);
    g.lookAt(g.position.clone().addScaledVector(k.out, 1).addScaledVector(right, .35).addScaledVector(up, -.12));
  }

  function draw() {
    const d = S.dom, ph = S.phase;
    d.time.textContent = fmtTime(S.time);
    const i = S.list[Math.min(S.n, S.list.length - 1)];
    for (const j of S.list) d.pip[j].classList.toggle('now', j === i && ph !== 'done');
    const label = ph === 'loosen' ? (S.down ? '拆！' : '按住拆') : ph === 'tighten' ? '按住鎖' : ph === 'turning' ? '綠區放開' : ph === 'swap' ? '換胎中' : ph === 'stuck' ? '退一下' : ph === 'done' ? '完工' : '過去中';
    const key = touch ? '' : '（E 或左鍵）';
    const tip = ph === 'done' || ph === 'hop' ? '' : ph === 'loosen' ? `按住拆中央螺帽${key}` : ph === 'tighten' || ph === 'turning' ? `按住鎖緊，指針到綠區放開${key}` : '';
    if (d.tip.textContent !== tip) d.tip.textContent = tip;
    if (d.button) {
      if (d.button.textContent !== label) d.button.textContent = label;
      d.button.classList.toggle('held', S.down);
    }
    const on = ph === 'loosen' || ph === 'tighten' || ph === 'turning' || ph === 'stuck';
    d.gauge.style.display = on ? 'block' : 'none';
    if (!on) return;
    const p = S.at.face.clone().project(cam);
    d.gauge.style.left = (p.x + 1) / 2 * innerWidth + 'px'; d.gauge.style.top = (1 - p.y) / 2 * innerHeight + 'px';
    const g = d.g, arc = (a, b, c, w) => { g.beginPath(); g.lineWidth = w; g.strokeStyle = c; g.arc(100, 100, 78, -Math.PI / 2 + a * TAU, -Math.PI / 2 + b * TAU); g.stroke(); };
    g.clearRect(0, 0, 200, 200); arc(0, 1, '#0c3568', 26);
    if (ph === 'loosen') return void (S.g > 0 && arc(0, Math.min(1, S.g), '#ffd83a', 18));
    const { a, z } = S.T, m = .9; // 指針 0~1.11 對到一整圈
    arc(a * m, z * m, '#25c777', 26); arc(z * m, 1, '#d2281f', 26);
    const t = -Math.PI / 2 + Math.min(1, (ph === 'stuck' ? 1.05 : S.g) * m) * TAU;
    g.lineWidth = 12; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(100 + Math.cos(t) * 56, 100 + Math.sin(t) * 56); g.lineTo(100 + Math.cos(t) * 97, 100 + Math.sin(t) * 97); g.stroke();
  }

  return {
    start, stop, tick, input,
    setInfo(text) { info = text || ''; if (S) S.dom.infoEl.textContent = info; },
    get active() { return !!S; },
    // 給測試與整合看的狀態
    get state() { return S && { phase: S.phase, g: S.g, time: S.time, wheel: S.list[S.n] ?? null, a: S.T.a, z: S.T.z }; },
  };
}
