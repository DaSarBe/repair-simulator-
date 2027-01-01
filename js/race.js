// 大碰灣比賽：起跑、玩家手感、對手 AI、互撞掉零件、進站、輪胎、轉播鏡頭、比賽 HUD
import * as THREE from 'three';
import { LEN, PATH, at, project } from './trackpath.js';
import { buildRace } from './racecar.js';
import { rivalById, rivalEntrant, say } from './rivals.js';
import { effective } from './racers.js';
import { clamp, lerp, rand } from './util.js';
import { seatPerson } from './view.js';
import { seedOf } from './people.js';

const mod = (v, n) => ((v % n) + n) % n, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), near = d => mod(d + LEN / 2, LEN) - LEN / 2;
const A0 = 10, B0 = 9, HZ = 1 / 45, WHEELBASE = 2.7;
const SCENIC = [250, 1040, 1575];

// ---- 走線（外內外）與每一點的建議速度 ----
let LINE = null;
function racingLine() {
  if (LINE) return LINE;
  const n = PATH.length, m = Math.floor(n / 4), P = [], o = new Float64Array(m);
  for (let i = 0; i < m; i++) { const p = PATH[Math.floor(i * n / m)]; P.push({ x: p.x, z: p.z, rx: Math.cos(p.yaw), rz: -Math.sin(p.yaw), lim: p.w / 2 - 1.7 }); }
  const q = i => { const k = mod(i, m), p = P[k]; return [p.x + p.rx * o[k], p.z + p.rz * o[k]]; };
  for (let it = 0; it < 900; it++) for (let i = 0; i < m; i++) { // 讓彎曲盡量平均
    const a = q(i - 2), b = q(i - 1), c = q(i + 1), d = q(i + 2), e = q(i), p = P[i];
    const dx = (-a[0] + 4 * b[0] + 4 * c[0] - d[0]) / 6 - e[0], dz = (-a[1] + 4 * b[1] + 4 * c[1] - d[1]) / 6 - e[1];
    o[i] = clamp(o[i] + (dx * p.rx + dz * p.rz) * .9, -p.lim, p.lim);
  }
  const off = new Float32Array(n), pts = [], k = new Float32Array(n), v = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = i / n * m, j = Math.floor(u), t = u - j, a = o[mod(j - 1, m)], b = o[j % m], c = o[(j + 1) % m], d = o[(j + 2) % m]; off[i] = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); const p = PATH[i]; pts.push([p.x + Math.cos(p.yaw) * off[i], p.z - Math.sin(p.yaw) * off[i]]); }
  const hd = i => { const a = pts[mod(i - 2, n)], b = pts[(i + 2) % n]; return Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); };
  const h = pts.map((_, i) => hd(i)), ds = LEN / n;
  for (let i = 0; i < n; i++) { k[i] = wrap(h[(i + 3) % n] - h[mod(i - 3, n)]) / (6 * ds); v[i] = Math.min(45, Math.sqrt(A0 / Math.max(1e-4, Math.abs(k[i])))); }
  for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % n] ** 2 + 2 * B0 * ds));
  const get = a => s => { const u = mod(s, LEN) / LEN * n, i = Math.floor(u) % n, t = u - Math.floor(u); return a[i] + (a[(i + 1) % n] - a[i]) * t; };
  return LINE = { off: get(off), k: get(k), v: get(v) };
}
const kAt = s => at(s).k;
const world = (s, off) => { const p = at(s); return { x: p.x + Math.cos(p.yaw) * off, z: p.z - Math.sin(p.yaw) * off, yaw: p.yaw, w: p.w, k: p.k }; };
const fmt = t => t == null || !isFinite(t) ? '--:--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 護欄分格，查附近的就好
function wallGrid(walls) {
  const G = new Map(), C = 16, key = (i, j) => i * 100003 + j;
  for (const w of walls || []) for (let i = Math.floor((Math.min(w.x0, w.x1) - 3) / C); i <= Math.floor((Math.max(w.x0, w.x1) + 3) / C); i++) for (let j = Math.floor((Math.min(w.z0, w.z1) - 3) / C); j <= Math.floor((Math.max(w.z0, w.z1) + 3) / C); j++) { const k = key(i, j); G.has(k) || G.set(k, []); G.get(k).push(w); }
  return (x, z) => G.get(key(Math.floor(x / C), Math.floor(z / C))) || [];
}

export function makeRace({ scene, track, sfx, touch = false }) {
  const S = (n, ...a) => { sfx && sfx[n] && sfx[n](...a); };
  let run = null, hud = null;
  const R = { assist: touch ? .8 : .35, handsOff: .65, camCar: null, view: null, state: { phase: 'done', t: 0, lap: 0, laps: 0, pos: 0, order: [], me: null, cars: [], best: null, last: null } };
  const nearWall = wallGrid(track.walls);

  // 維修道：折線＋里程
  const pit = (() => {
    const src = track.pit, pts = src.path, acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const len = acc[acc.length - 1];
    const pose = d => { d = clamp(d, 0, len - .01); let i = 1; while (i < acc.length - 1 && acc[i] < d) i++; const a = pts[i - 1], b = pts[i], t = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)) }; };
    const closest = (x, z) => { let bd = 1e9, bs = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z); if (d < bd) { bd = d; bs = acc[i - 1] + t * (acc[i] - acc[i - 1]); } } return { d: bd, s: bs }; };
    return { len, pose, closest, box: src.box, boxD: closest(src.box.x, src.box.z).s, stalls: src.stalls || [src.box], ours: src.ours || 0, inS: src.inS, outS: src.outS, span: mod(src.outS - src.inS, LEN) || 1, limit: src.limit || 12 };
  })();

  const emit = (type, data = {}) => { const r = run; if (!r) return; r.opts.onEvent && r.opts.onEvent({ type, ...data }); };
  const radio = (c, kind, extra = {}, gap = 6) => { if (!c || !(c.ours || c.player) || run.t - (run.radioT[kind] ?? -99) < gap) return; run.radioT[kind] = run.t; emit('radio', { kind, who: c, name: c.name, pos: c.pos, lap: c.lapNo + 1, laps: run.laps, tyre: c.tyre, ...extra }); };
  const talk = (c, kind, force) => {
    if (!c.rv || (!force && run.t - run.talkT < 3.5)) return; run.talkT = run.t;
    const text = kind === 'act' ? c.rv.act : say(c.rv.id, kind); if (!text) return;
    R.say(`${c.name}（${c.team}）`, text); emit('rival', { id: c.rv.id, kind, name: c.name, team: c.team, text, who: c });
  };

  // ---------- 開賽 ----------
  R.start = (opts = {}) => {
    R.stop();
    const LN = racingLine(), mode = opts.mode || 'race', laps = opts.laps || 3, strength = opts.strength ?? .5, level = opts.level ?? 1; // level：難度倍率，1 是原本
    let list = opts.entrants || [rivalEntrant('wang', strength)];
    if (mode === 'practice') list = [list.find(e => e.player) || list.find(e => e.ours) || list[0]];
    run = { opts, mode, laps, strength, level, LN, t: 0, pt: 0, phase: mode === 'practice' ? 'lights' : 'grid', lightN: 0, lightT: 0, goT: 0, hold: rand(.4, 1.3), radioT: {}, talkT: -9, hudT: 0, endT: null, watch: null, ev: { hits: 0, passes: 0, passed: 0, spins: 0, parts: 0, penalties: 0 }, cars: [], camI: -1, tv: new THREE.Vector3(), rec: [], recT: 0, ghost: null, best: opts.best?.time != null ? opts.best : null };
    const focusI = Math.max(0, list.findIndex(e => e.player) >= 0 ? list.findIndex(e => e.player) : list.findIndex(e => e.ours));
    const slots = track.grid.map((_, i) => i), fs = mode === 'practice' ? 0 : list[focusI].grid ?? Math.min(3, list.length - 1);
    slots.splice(fs, 1); let si = 0;
    run.cars = list.map((e, i) => {
      const rv = e.rival ? rivalById(e.rival) : null, g = track.grid[i === focusI ? fs : slots[si++]], d = e.driver;
      const cp = e.car || { power: .3 + .4 * strength, grip: .3 + .4 * strength, brake: .5, body: .5 };
      const sk = d?.skill ? effective(d) : null, expN = .35 + .5 * strength; // 車手能力含等級、怪癖、心情
      // pace：實力係數（1 左右），calm：被逼車時穩不穩
      let pace = .97, calm = .6;
      if (rv) { pace = .917 + .06 * strength + (rv.pace - .66) * .24; calm = rv.habit === 'late' ? .35 : .55; }
      else if (sk) { pace = .89 + .1 * sk.pace + .012 * sk.brake; calm = sk.calm; }
      if (rv) pace *= level;
      const mesh = buildRace({ base: e.base || 'sedan', color: e.color, no: e.no ?? i + 1, team: e.team || '自家車隊', accent: e.accent ?? (e.ours || e.player ? 0xffd83a : 0xffffff), driver: !e.player, lead: !!(e.player || e.ours) });
      if (d && d.look && mesh.driver) { const b = mesh.driver, h = mesh.eye.clone(); h.z += .2; const p = seatPerson(mesh.body, b, h, { look: d.look, seed: seedOf(d.crewId || d.id), helmet: 0xffd83a }); mesh.pilot = p; }
      scene.add(mesh.root);
      const pj = project(g.x, g.z), prog = pj.s > LEN / 2 ? pj.s - LEN : pj.s;
      const c = {
        i, e, rv, mesh, name: e.name || rv?.name || '車手', team: e.team || rv?.team || '', color: e.color ?? mesh.livery.color, no: e.no ?? i + 1, player: !!e.player, ours: !!e.ours, habit: rv?.habit || null,
        pace, calm, exp: expN, quirk: d?.quirk, mistake: sk?.mistake ?? null, vmax: 34 * (.9 + .1 * (cp.power ?? .5)), acc: 8 + 3.5 * (cp.power ?? .5), grip: .93 + .14 * (cp.grip ?? .5), brk: 13 + 6 * (cp.brake ?? .5), tough: cp.body ?? .5,
        x: g.x, z: g.z, yaw: g.yaw, v: 0, vx: 0, vz: 0, vo: 0, off: pj.off, prog, s: pj.s, hint: pj.s, lapNo: 0, lap: 1, lapStart: 0, best: null, last: null, pos: 0,
        mode: 'run', tyre: 1, damage: { body: 0, parts: {} }, tight: [1, 1, 1, 1], loose: null, lost: null, pitted: false, wantPit: false, order: 'normal', pen: 0, finished: false, time: null,
        pitLap: rv ? (Math.random() < .5 ? 1 : 2) : laps - 1, k: Math.floor((prog - pit.inS) / LEN), mist: null, look: 0, wave: false, hitCool: 0, steer: 0, slip: 0, shake: 0, yawRate: 0, dirt: 0, dirtV: 0, spinA: 0, stuck: 0, lost_t: 0, roll: 0, pitch: 0, brakeOn: false,
        jump: !!rv && rv.habit === 'jump' && Math.random() < .75, gone: false, chatted: false,
      };
      return c;
    });
    run.focus = run.cars[focusI];
    // 一車一格維修位：自己人停自家車庫前面
    const free = pit.stalls.filter((_, i) => i !== pit.ours);
    let bay = 0; for (const c of run.cars) { const b = c === run.focus ? pit.stalls[pit.ours] : free[bay++ % free.length] || pit.stalls[0], d = pit.closest(b.x, b.z).s, p = pit.pose(d); c.stall = b; c.stallD = d; c.ox = b.x - p.x; c.oz = b.z - p.z; }
    R.state = { phase: run.phase, t: 0, lap: 1, laps, pos: 1, order: [...run.cars], me: run.focus, cars: run.cars, best: run.best?.time ?? null, last: null };
    buildHud(); track.lights(0); track.crowd?.(mode === 'race' ? 1 : .15);
    order(); run.rel = run.cars.map(c => c.pos);
    S('intro'); visuals(0); emit('phase', { phase: run.phase });
  };

  R.stop = () => {
    if (!run) return;
    for (const c of run.cars) c.mesh.dispose();
    run.ghost?.dispose(); run = null;
    hud?.el.remove(); hud = null; document.body.classList.remove('racing');
    S('screech', 0); track.lights(0); track.crowd?.(0);
    R.camCar = R.view = null; R.state.phase = 'done'; R.state.cars = []; R.state.order = []; R.state.me = null;
  };

  // ---------- 站長／玩家指令 ----------
  R.order = cmd => {
    if (!run) return; const c = run.focus; if (c.finished) return;
    if (cmd === 'box') { if (pitGone(c)) { tooLate(c); banner(c.pitted ? '已經進過站了' : '來不及進站了', 2); paintHud(true); return; } c.wantPit = c.player ? !c.wantPit : true; if (c.wantPit) radio(c, 'boxnow', { ordered: true }, 2); }
    else if (['push', 'save', 'normal'].includes(cmd)) { c.order = cmd; if (cmd !== 'normal' && !c.player) radio(c, cmd, {}, 2); }
    emit('order', { cmd, who: c }); paintHud(true);
  };
  R.watch = i => { if (run) { run.watch = i; run.camI = -1; paintHud(true); } };
  R.say = (name, text, sec = 3.6) => { if (!hud) return; hud.say.querySelector('b').textContent = name; hud.say.querySelector('p').textContent = text; hud.say.classList.add('up'); run.sayT = run.pt + sec; };
  R.reset = () => { if (!run) return; const c = run.focus; if (c.mode !== 'run' || run.phase === 'grid' || run.phase === 'lights') return; const p = at(c.s); c.x = p.x; c.z = p.z; c.yaw = p.yaw; c.v = c.vx = c.vz = c.vo = c.off = c.yawRate = 0; c.mist = null; c.stuck = c.lost_t = 0; emit('reset', { who: c }); };
  R.pitDone = (o = {}) => {
    if (!run) return; const c = run.cars.find(c => c.mode === 'stop' && c.timer == null && (o.i == null || o.i === c.i)); if (!c) return false;
    c.pitRes = o; c.timer = Math.max(0, (o.time || 0) - (run.t - c.stopT)); return true;
  };

  // ---------- 主迴圈 ----------
  R.tick = (dt, input = {}) => {
    const r = run; if (!r) return;
    dt = Math.min(dt, .1); const n = Math.max(1, Math.ceil(dt / HZ - 1e-6)), h = dt / n;
    if (input.reset) R.reset();
    for (let i = 0; i < n && run === r; i++) step(h, input);
    if (run !== r) return;
    visuals(dt); paintHud(false, dt);
  };

  function step(h, input) {
    const r = run; r.pt += h;
    if (r.phase === 'grid') { // 賽前嗆聲
      const rivals = r.cars.filter(c => c.rv); if (rivals.length) for (const [at_, k] of [[.3, r.no0 ??= Math.floor(Math.random() * rivals.length)], [2.2, (r.no0 + 1 + Math.floor(Math.random() * Math.max(1, rivals.length - 1))) % rivals.length]]) if (r.pt >= at_ && r.pt - h < at_) talk(rivals[k], 'taunt', true);
      if (r.pt > 4) { r.phase = R.state.phase = 'lights'; emit('phase', { phase: 'lights' }); }
    } else if (r.phase === 'lights') {
      r.lightT += h;
      if (r.lightN < 5 && r.lightT > .8) { r.lightT = 0; r.lightN++; track.lights(r.lightN); S('beep', false); emit('lights', { n: r.lightN }); }
      else if (r.lightN === 5) {
        for (const c of r.cars) if (c.jump && !c.gone && r.hold - r.lightT < .55) { c.gone = true; c.pen += 3; c.why = ['偷跑']; r.ev.penalties++; emit('penalty', { who: c, sec: 3, why: '起跑偷跑' }); banner(`${c.name} 偷跑！加罰 3 秒`); talk(c, 'act', true); }
        if (r.lightT > r.hold) {
          r.phase = R.state.phase = 'run'; r.goT = r.pt; track.lights(6); S('beep', true); S('cheer'); banner('衝啊！', 1.2); emit('go'); radio(r.focus, 'start');
        }
      }
      for (const c of r.cars) if (c.gone) ai(c, h);
    } else {
      r.t += h; if (r.goT && r.pt - r.goT > 2.5) { track.lights(0); r.goT = 0; }
      for (const c of r.cars) {
        c.hitCool -= h;
        if (c.mode !== 'run') pitStep(c, h); else if (c.player && !c.finished) drive(c, h, input); else ai(c, h);
        if (c.mode === 'run') pitCheck(c);
        wheels(c);
      }
      collide();
      for (const c of r.cars) progress(c, h);
      order(); passes(); finishCheck(h); record(h);
    }
    R.state.t = r.t;
  }

  // ---------- 玩家手感 ----------
  function drive(c, h, inp) {
    const r = run, surf = track.surface(c.x, c.z), grass = surf === 'grass', sand = surf === 'sand';
    let gas = clamp(+inp.gas || 0, 0, 1), br = clamp(+inp.brake || 0, 0, 1), st = clamp(+inp.steer || 0, -1, 1), hand = !!inp.hand;
    let fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), vf = c.vx * fx + c.vz * fz, vl = c.vx * -fz + c.vz * fx;
    const G = c.grip * tyreG(c) * (c.damage.parts.wing ? .94 : 1) * (grass ? .6 : sand ? .5 : 1);
    let vmax = c.vmax * dmgF(c); if (grass) vmax = Math.min(vmax, 17); if (sand) vmax = Math.min(vmax, 11); if (surf === 'pit') vmax = Math.min(vmax, pit.limit); if (c.lost != null) vmax = Math.min(vmax, 16);
    const latMax = 18.5 * G, A = R.assist ?? 0, track_ = at(c.s), err = wrap(track_.yaw - c.yaw);
    // 輔助煞車：快要衝出彎才幫忙踩
    if (A > 0 && vf > 12 && Math.cos(err) > .5) { c.steered = Math.abs(st) > .3 ? 20 : Math.max(0, (c.steered || 0) - h); const tv = r.LN.v(c.s + vf * .3) * Math.sqrt(latMax / A0) * (c.steered ? 1.04 : R.handsOff); /* 完全不打方向：彎道煞得保守一點 */ if (vf > tv) { br = Math.max(br, clamp((vf - tv) / 4, 0, 1) * A); gas *= 1 - A * .8; } }
    if (gas && !br && vf < vmax) vf += c.acc * gas * (1 - clamp(vf / vmax, 0, 1) ** 2 * .7) * h * (vf < 0 ? 2.5 : 1);
    if (br) { if (vf > .6) vf = Math.max(0, vf - c.brk * br * h); else if (!gas) vf = Math.max(-7, vf - 6 * br * h); }
    if (!gas && !br) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 2.2 * h);
    if (vf > vmax) vf -= Math.min(vf - vmax, (grass || sand ? 14 : surf === 'pit' ? 18 : 6) * h);
    if (hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 5 * h);
    if (sand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 3 * h);
    // 轉向：低速靠前輪角度，高速受抓地力限制；催著油門打死會多甩一點
    const sp = Math.abs(vf), lim = Math.min(2.3 * clamp(sp / 7, 0, 1), latMax / Math.max(sp, 1)), flick = Math.abs(st) > .6 && sp > 17 && gas > .5;
    let wr = st * lim * (flick ? 1.12 : 1) * (hand && sp > 8 ? 1.55 : 1) * Math.sign(vf || 1);
    if (c.lost != null && sp > 1) wr += (c.lost % 2 ? -1 : 1) * .09;
    if (c.wob) wr += Math.sin(r.t * 19) * .09 * clamp(sp / 15, 0, 1);
    c.yawRate += (wr - c.yawRate) * Math.min(1, h * 10);
    c.yaw += c.yawRate * h;
    // 回正輔助：沒在打方向時順著路；手機另外在邊緣拉一把
    if (A > 0 && vf > 4 && Math.abs(err) < 1.1) {
      if (Math.abs(st) < .2) c.yaw += clamp(wrap(at(c.s + 6 + vf * .35).yaw - c.yaw + Math.atan(c.off * .09)), -.8, .8) * A * 1.9 * h;
      const edge = Math.abs(c.off) - (track_.w / 2 - 2); if (edge > 0) c.yaw += clamp(err + Math.sign(c.off) * Math.min(.45, edge * .14), -.6, .6) * A * 2.6 * h;
    }
    const wx = c.vx, wz = c.vz; fx = -Math.sin(c.yaw); fz = -Math.cos(c.yaw);
    // 把原本的速度投到新車頭：橫向的部分慢慢被輪胎吃掉（甩尾感）
    const ox = -Math.sin(c.yaw - c.yawRate * h), oz = -Math.cos(c.yaw - c.yawRate * h), kept = wx * -oz + wz * ox;
    let nvx = ox * vf - oz * kept, nvz = oz * vf + ox * kept;
    let f2 = nvx * fx + nvz * fz, l2 = nvx * -fz + nvz * fx;
    const hold = hand ? 2 : (flick ? 5 : 7.5) * clamp(G, .4, 1.1), l3 = l2 * Math.exp(-hold * h);
    f2 += Math.abs(l2 - l3) * .45 * Math.sign(f2);
    c.vx = fx * f2 - fz * l3; c.vz = fz * f2 + fx * l3;
    c.x += c.vx * h; c.z += c.vz * h; c.v = f2; c.slip = Math.abs(f2) > 3 ? -Math.atan2(l3, Math.abs(f2)) : 0; c.brakeOn = br > 0 && f2 > -.5;
    c.steer += (st * .55 / (1 + sp * .06) - c.steer) * Math.min(1, h * 9);
    walls(c, h, gas);
    if ((grass || sand) && sp > 5) { c.shake = Math.max(c.shake, .012); c.dirt = Math.min(1, c.dirt + h * .07); }
    // 卡住或跑丟就拖回賽道
    if (gas < .5 || c.kx === undefined || Math.hypot(c.x - c.kx, c.z - c.kz) > 4) { c.kx = c.x; c.kz = c.z; c.stuck = 0; } else if ((c.stuck += h) > 4) R.reset(); // 踩著油門 4 秒還在原地：拖回賽道
    const pj = project(c.x, c.z, c.s); c.lost_t = pj.d > 28 ? c.lost_t + h : 0; if (c.lost_t > 1.5) R.reset();
    const wrong = Math.cos(wrap(pj.yaw - c.yaw)) < -.35 && c.v > 3; c.wrongT = wrong ? (c.wrongT || 0) + h : 0;
  }

  function walls(c, h, gas) {
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); let worst = 0;
    for (const o of [1.25, -1.25]) {
      const px = c.x + fx * o, pz = c.z + fz * o;
      for (const w of nearWall(px, pz)) {
        const dx = w.x1 - w.x0, dz = w.z1 - w.z0, t = clamp(((px - w.x0) * dx + (pz - w.z0) * dz) / (dx * dx + dz * dz || 1), 0, 1), qx = w.x0 + dx * t, qz = w.z0 + dz * t;
        const x = c.x + fx * o, z = c.z + fz * o, d = Math.hypot(x - qx, z - qz); if (d >= 1 || d < 1e-4) continue;
        const nx = (x - qx) / d, nz = (z - qz) / d, vn = c.vx * nx + c.vz * nz; c.x += nx * (1 - d); c.z += nz * (1 - d);
        if (vn < 0) { c.vx -= nx * vn * 1.3; c.vz -= nz * vn * 1.3; worst = Math.max(worst, -vn); c.vx *= .985; c.vz *= .985; }
        // 貼著牆就把車頭轉到沿牆方向，才不會卡住
        const l = Math.hypot(dx, dz) || 1, s = (dx * fx + dz * fz) >= 0 ? 1 : -1, ty = Math.atan2(-dx * s / l, -dz * s / l);
        if (-(fx * nx + fz * nz) * Math.sign(c.v || 1) > .05) c.yaw += wrap(ty - c.yaw) * Math.min(1, h * (gas ? 2.2 : 1) + (vn < -4 ? .06 : 0));
      }
    }
    if (worst > 4) hurt(c, worst * .6, '牆');
  }

  // ---------- AI ----------
  function ai(c, h) {
    const r = run, s = mod(c.prog, LEN), p = at(s), k = p.k, half = p.w / 2, L = r.LN;
    const G = c.grip * tyreG(c) * (c.damage.parts.wing ? .94 : 1);
    let top = c.vmax * (.87 + .13 * c.pace) * dmgF(c), tv = L.v(s + c.v * .12) * Math.sqrt(G) * c.pace, want = L.off(s + 3 + c.v * .2);
    if (c.order === 'push') { tv *= 1.022; top *= 1.015; } else if (c.order === 'save') { tv *= .972; top *= .975; }
    if (c.habit === 'nap') { const f = c.lapNo === 0 ? .962 : c.lapNo >= r.laps - 1 ? 1.035 : 1; tv *= f; top *= f; }
    const F = r.focus; if (c.rv && c !== F && !F.finished) { const f = 1 + clamp((F.prog - c.prog) / 200, -1, 1) * (F.player ? .035 : .018); tv *= f; top *= f; } // 輕微橡皮筋
    // 閃車、超車、擋車
    let pressed = false;
    for (const o of r.cars) {
      if (o === c || o.mode !== 'run' || o.finished) continue;
      const d = near(o.prog - c.prog); if (d < -14 || d > 8 + c.v * .7) continue;
      const side = o.off - c.off;
      if (d > 3 && d < 12 && Math.abs(side) < 2.1 && c.v > o.v) tv = Math.min(tv, o.v + (d - 4.5) * 1.1); // 不要追撞
      if (d > 4.2) {
        if (Math.abs(o.off - want) < 2.4 && c.v > o.v - 1.5) {
          const cand = [o.off - 2.7, o.off + 2.7].filter(x => Math.abs(x) <= half - .9).sort((a, b) => Math.abs(a - c.off) - Math.abs(b - c.off))[0];
          if (cand != null) want = cand;
        }
      } else if (d > -4.2) { if (Math.abs(side) < 3) want = o.off - (Math.sign(side) || (c.i % 2 ? 1 : -1)) * 2.6; if (d > 2.5 && Math.abs(side) < 1.7) tv = Math.min(tv, o.v - .5); }
      else { if (d > -9) pressed = true; if (c.habit === 'block' && Math.abs(k) < .04) { want = lerp(want, o.off, .8); c.blocking = 1; if (d > -8 && Math.abs(side) < 2 && Math.random() < h * .15) talk(c, 'act'); } }
    }
    // 壞習慣
    if (c.habit === 'sight') { const q = Math.floor((c.prog - SCENIC[0]) / LEN) * 3 + SCENIC.filter(x => mod(c.prog - SCENIC[0], LEN) >= x - SCENIC[0]).length; if (c.seen != null && q > c.seen && Math.random() < .4) { c.look = 2.4; talk(c, 'act'); } c.seen = q; }
    if (c.look > 0) { c.look -= h; tv *= .74; want = (half - 1.2) * (c.i % 2 ? 1 : -1); }
    if (c.habit === 'wave' && !c.wave && r.mode === 'race' && c.lapNo === r.laps - 1 && c.pos === 1 && r.laps * LEN - c.prog < 320 && r.laps * LEN - c.prog > 60) { c.wave = true; if (Math.random() < .65) { c.mist = { kind: 'wave', t: 2.3 }; talk(c, 'act', true); banner(`${c.name} 開始跟觀眾揮手了…`, 2.2); } }
    // 失誤
    const corner = Math.abs(kAt(s + c.v)) > .022;
    if (!c.mist && !c.finished && c.v > 10) {
      const base = c.mistake != null ? c.mistake / 85 : .009 * (1.3 - c.exp) * (1.35 - c.calm);
      const rate = base * (c.order === 'push' ? 1.7 : c.order === 'save' ? .5 : 1) * (c.habit === 'late' ? 2.2 : 1) * (pressed ? 1.5 : 1) * (c.tyre < .35 ? 1.6 : 1) * (corner ? 2.2 : .25);
      if (Math.random() < rate * h) { const x = Math.random(); c.mist = x < .08 ? { kind: 'spin', t: 1.7 } : x < (c.habit === 'late' ? .75 : .4) ? { kind: 'late', t: .7 } : { kind: 'wide', t: 1.5 }; if (c.mist.kind === 'spin') { r.ev.spins++; emit('spin', { who: c }); radio(c, 'hit', { spin: true }); } if (c.habit === 'late') talk(c, 'act'); }
    }
    let lim = half - .9, latK = 1;
    const M = c.mist;
    if (M) {
      M.t -= h;
      if (M.kind === 'late') { tv *= 1.22; if (M.t <= 0) c.mist = { kind: 'wide', t: 1.1 }; }
      else if (M.kind === 'wide') { want = (Math.sign(k) || 1) * (half + 1.3); lim = half + 2.5; tv *= .84; }
      else if (M.kind === 'spin') { tv = 4; c.spinA += h * 3.7; latK = .2; }
      else if (M.kind === 'wave') { want = (c.i % 2 ? 1 : -1) * (half + 3); lim = half + 2; tv *= .8; if (Math.abs(c.off) > half + 1.6) { c.mist = { kind: 'slow', t: 1.6 }; c.v *= .35; c.vo = -Math.sign(c.off) * 4; hurt(c, 9, '牆'); } }
      else if (M.kind === 'slow') tv = Math.min(tv, 9);
      if (M.t <= 0 && c.mist === M) { c.mist = null; c.spinA = 0; }
    }
    if (Math.abs(c.off) > half) { tv = Math.min(tv, 17); if (c.v > 6) c.dirt = Math.min(1, c.dirt + h * .08); }
    if (c.finished) { tv = Math.min(tv, 17); }
    if (c.lost != null) top = Math.min(top, 16);
    // 要進站：先靠過去
    if (pitDue(c)) { const d = mod(pit.inS - s, LEN); if (d < 70) { const e = pit.pose(0), pj = project(e.x, e.z, pit.inS); want = clamp(pj.off, -lim, lim); tv = Math.min(tv, pit.limit + d * .35); } }
    tv = Math.min(tv, top);
    const before = c.v;
    if (c.v < tv) c.v = Math.min(tv, c.v + c.acc * (1 - (c.v / (top * 1.06)) ** 2 * .7) * h); else c.v -= Math.min(c.v - tv, c.brk * 1.2 * h);
    c.brakeOn = before - c.v > 3 * h;
    const maxLat = (1.6 + c.v * .13) * latK, goal = c.mist?.kind === 'wide' || c.mist?.kind === 'wave' ? want : clamp(want, -(half - .9), half - .9), rate = clamp((goal - c.off) * 2.2, -maxLat, maxLat);
    c.off += (rate + c.vo) * h; c.vo *= Math.exp(-h * 2.6);
    if (Math.abs(c.off) > lim + .01) { const sg = Math.sign(c.off); if (Math.abs(c.vo) > 4) { hurt(c, Math.abs(c.vo), '牆'); } c.off = sg * Math.max(lim, Math.abs(c.off) - h * 6); if (c.vo * sg > 0) c.vo *= -.3; }
    c.prog += c.v * h / clamp(1 + c.off * k, .7, 1.4);
    const q = world(c.prog, c.off);
    const yaw = q.yaw - Math.atan(rate / Math.max(c.v, 7)) + c.spinA;
    c.steer += (clamp(q.k * 2.7 - rate * .025, -.45, .45) - c.steer) * Math.min(1, h * 8);
    c.x = q.x; c.z = q.z; c.yaw = yaw; c.vx = -Math.sin(q.yaw) * c.v + Math.cos(q.yaw) * (rate + c.vo); c.vz = -Math.cos(q.yaw) * c.v - Math.sin(q.yaw) * (rate + c.vo);
    c.slip = clamp(q.k * c.v * -.12, -.09, .09);
  }

  const tyreG = c => c.tyre > .65 ? 1 : .8 + .2 * c.tyre / .65;
  const dmgF = c => (1 - Math.min(.09, c.damage.body * .001)) * (c.damage.parts.bumper ? .985 : 1);

  // ---------- 撞擊 ----------
  function hurt(c, imp, what) {
    const r = run; if (c.hitCool > 0 || imp < 2) return; c.hitCool = .8;
    c.damage.body = Math.min(100, c.damage.body + imp * 1.3 * (1.5 - c.tough)); c.shake = Math.max(c.shake, Math.min(.1, imp * .011));
    const f = r.focus, close = c === f || Math.hypot(c.x - f.x, c.z - f.z) < 30;
    if (close) S(imp > 6 ? 'crash' : 'clank');
    if (imp > 4 && Math.random() < (imp - 3) * .07 * (1.4 - c.tough)) {
      const have = ['mirror', 'bumper', 'wing'].filter(p => (c.damage.parts[p] || 0) < (p === 'mirror' ? 2 : 1));
      if (have.length) { const p = have[Math.floor(Math.random() * have.length)]; c.damage.parts[p] = (c.damage.parts[p] || 0) + 1; c.mesh.drop(p, { x: c.vx * .7 + rand(-3, 3), y: rand(2, 4), z: c.vz * .7 + rand(-3, 3) }); r.ev.parts++; emit('part', { who: c, part: p }); if (close) banner(`${c.name} 的${{ mirror: '後照鏡', bumper: '保險桿', wing: '尾翼' }[p]}飛了！`, 1.8); }
    }
    emit('hit', { who: c, imp, what });
    if (c === f) radio(c, 'hit', { what }, 5);
  }
  function collide() {
    const cs = run.cars;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j]; if (a.mode !== 'run' || b.mode !== 'run' || a.finished || b.finished || Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) continue;
      let best = null;
      for (const oa of [1.15, -1.15]) for (const ob of [1.15, -1.15]) { const dx = a.x - Math.sin(a.yaw) * oa - (b.x - Math.sin(b.yaw) * ob), dz = a.z - Math.cos(a.yaw) * oa - (b.z - Math.cos(b.yaw) * ob), d = Math.hypot(dx, dz); if (d < 1.85 && d > 1e-4 && (!best || d < best.d)) best = { d, nx: dx / d, nz: dz / d }; }
      if (!best) continue;
      const { d, nx, nz } = best, push = (1.85 - d) * .5, vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      move(a, nx * push, nz * push); move(b, -nx * push, -nz * push);
      if (vn < 0) { const J = -vn * .6; bump(a, nx * J, nz * J); bump(b, -nx * J, -nz * J); }
      if (vn < -2.2) { const first = a.hitCool <= 0 || b.hitCool <= 0; hurt(a, -vn, b.name); hurt(b, -vn, a.name); if (first) { run.ev.hits++; const f = run.focus; if (a === f || b === f) talk(a === f ? b : a, 'hit'); } }
    }
  }
  function move(c, dx, dz) {
    if (c.player) { c.x += dx; c.z += dz; return; }
    const p = at(c.prog), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), ds = dx * fx + dz * fz, dof = dx * -fz + dz * fx;
    c.prog += ds; c.off += dof; c.x += dx; c.z += dz;
  }
  function bump(c, jx, jz) {
    if (c.player) { c.vx += jx; c.vz += jz; return; }
    const p = at(c.prog), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    c.v = Math.max(0, c.v + (jx * fx + jz * fz) * .8); c.vo = clamp(c.vo + (jx * -fz + jz * fx) * .9, -9, 9);
  }

  // ---------- 進站 ----------
  const pitWindow = c => { const r = run; if (c.finished || pitGone(c)) return false; if (c.lost != null || c.wob) return c.prog > 0 && r.laps * LEN - c.prog > pit.span + 30; return r.mode === 'race' && c.prog > LEN * .6 && c.prog < (r.laps - 1) * LEN + LEN * .4; };
  // 最後一次進站入口：最後一圈的 40% 之前最後一個入口（三圈賽就是第 2 圈尾）
  const lastEntry = () => pit.inS + Math.floor(((run.laps - 1) * LEN + LEN * .4 - pit.inS) / LEN) * LEN;
  function pitGone(c) {
    if (run.mode !== 'race' || c.lost != null || c.wob || c.mode !== 'run' || c.prog <= lastEntry() + 14) return false;
    if (c.player && track.surface(c.x, c.z) === 'pit') { const q = pit.closest(c.x, c.z); if (q.d < 3.5 && q.s < c.stallD - 4) return false; } // 人已經開在維修道裡
    return true;
  }
  const pitDue = c => pitWindow(c) && (c.lost != null || c.wantPit || (!c.pitted && !c.player && Math.round((c.prog + mod(pit.inS - c.prog, LEN)) / LEN) >= c.pitLap));
  function enterPit(c, d) {
    c.mode = 'pitin'; c.pd = d; c.pin = d > 1 ? c.prog - pit.span * d / pit.len : c.prog - near(c.prog - pit.inS);
    const p = pit.pose(d); c.bx = c.x - p.x; c.bz = c.z - p.z; c.by = wrap(c.yaw - p.yaw); c.mist = null; c.spinA = 0; c.vo = c.off = 0; c.wrongT = 0;
    emit('pitin', { who: c }); if (c === run.focus) banner('進維修道，限速 ' + Math.round(pit.limit * 3.6), 2);
  }
  function tooLate(c) {
    c.wantPit = false; if (c.tooLate || c.pitted || c.finished) return; c.tooLate = true;
    if (c === run.focus) banner('來不及進站了', 2.4);
  }
  function pitCheck(c) {
    if (pitGone(c)) return tooLate(c);
    const r = run, k = Math.floor((c.prog - pit.inS) / LEN), crossed = k > c.k; if (crossed) c.k = k;
    if (c.finished || !pitWindow(c)) return;
    if (crossed && pitDue(c)) return enterPit(c, 0);
    if (!c.player) return;
    // 玩家：按了進站就在入口接手；自己開進維修道也算
    if ((c.wantPit || c.lost != null) && Math.abs(near(c.prog - pit.inS)) < 14 && pitDue(c)) return enterPit(c, 0);
    if (track.surface(c.x, c.z) === 'pit' && !(c.pitted && c.lost == null && !c.wob)) { const q = pit.closest(c.x, c.z); if (q.d < 3.5 && q.s > 3 && q.s < c.stallD - 4) enterPit(c, q.s); }
  }
  function pitStep(c, h) {
    const r = run;
    if (c.mode === 'stop') {
      const b = c.stall, k = Math.min(1, h * 6); c.x += (b.x - c.x) * k; c.z += (b.z - c.z) * k; c.yaw += wrap(b.yaw - c.yaw) * k; c.v = c.vx = c.vz = 0; c.brakeOn = true;
      if (c.timer != null && (c.timer -= h) <= 0) release(c);
      return;
    }
    const inb = c.mode === 'pitin', left = c.stallD - c.pd;
    let tv = pit.limit; if (inb && left < 16) tv = Math.max(1.6, left * .75);
    c.v += clamp(tv - c.v, -20 * h, 7 * h); c.pd += Math.max(0, c.v) * h; c.brakeOn = inb && left < 16;
    const p = pit.pose(c.pd), e = Math.exp(-h * 2.2); c.bx *= e; c.bz *= e; c.by *= e;
    const side = inb ? clamp(1 - left / 16, 0, 1) ** 2 : 0; c.x = p.x + c.bx * (1 - side) + c.ox * side; c.z = p.z + c.bz * (1 - side) + c.oz * side; c.yaw = p.yaw + c.by; c.vx = -Math.sin(c.yaw) * c.v; c.vz = -Math.cos(c.yaw) * c.v;
    c.prog = c.pin + pit.span * clamp(c.pd / pit.len, 0, 1); c.steer *= e; c.slip = 0; c.yawRate = 0;
    if (inb && c.pd >= c.stallD - .15) stopAtBox(c);
    else if (!inb && c.pd >= pit.len - .05) { const pj = project(c.x, c.z, pit.outS); c.mode = 'run'; c.prog += near(pj.s - c.prog); c.s = pj.s; c.off = pj.off; c.k = Math.floor((c.prog - pit.inS) / LEN); emit('pitout', { who: c }); }
  }
  function stopAtBox(c) {
    const r = run; c.mode = 'stop'; c.stopT = r.t; c.v = 0; c.pitRes = null;
    if (c.ours || c.player) { c.timer = null; emit('pit', { who: c }); if (c === r.focus) banner('停進維修區！', 2); }
    else {
      c.timer = rand(4, 9) * (1.15 - .2 * r.strength);
      if (c.habit === 'chat') { c.timer += rand(3, 6); talk(c, 'act'); }
      emit('rivalpit', { who: c, sec: c.timer });
    }
  }
  function release(c) {
    const r = run, o = c.pitRes, lostW = c.lost;
    c.mode = 'pitout'; c.bx = c.x - pit.pose(c.pd).x; c.bz = c.z - pit.pose(c.pd).z; c.by = wrap(c.yaw - pit.pose(c.pd).yaw);
    c.tyre = 1; c.pitted = true; c.wantPit = false; c.timer = null;
    const tight = o?.tight || (!o && Math.random() < .035 ? [1, 1, .35, 1] : [1, 1, 1, 1]);
    c.tight = [...tight]; c.lost = null; c.wob = false;
    const bad = tight.reduce((m, t, i) => t < tight[m] ? i : m, 0), t = tight[bad];
    c.loose = t < .6 ? { w: bad, at: c.prog + 120 + 800 * t, fly: c.prog + 380 + 1100 * t } : null;
    if (lostW != null) { c.mesh.fix('wheel' + lostW); delete c.damage.parts['wheel' + lostW]; }
    if (o?.fixed || !c.ours && !c.player) { c.mesh.fix(); c.damage.body *= .25; c.damage.parts = {}; c.dirt = 0; c.mesh.dirt(0); c.dirtV = 0; }
    if (c === r.focus) { S('airgun'); banner('好了，快走！', 1.4); }
    emit('release', { who: c, time: r.t - c.stopT });
  }
  function wheels(c) {
    const L = c.loose; if (!L || c.lost != null || c.mode !== 'run' || c.finished) return;
    if (!c.wob && c.prog > L.at) { c.wob = true; radio(c, 'loose', { wheel: L.w }, 2); emit('loose', { who: c, wheel: L.w }); }
    if (c.prog > L.fly) {
      c.lost = L.w; c.loose = null; c.wob = false; c.damage.parts['wheel' + L.w] = 1; const side = L.w % 2 ? 1 : -1;
      c.mesh.drop('wheel' + L.w, { x: c.vx * 1.08 + Math.cos(c.yaw) * side * 3, y: 2.5, z: c.vz * 1.08 - Math.sin(c.yaw) * side * 3 });
      run.ev.parts++; c.shake = .09; S('clank'); emit('part', { who: c, part: 'wheel' + L.w });
      if (c === run.focus) { S('crash'); radio(c, 'loose', { wheel: L.w, off: true }, 0); radio(c, 'boxnow', { why: 'wheel' }, 0); }
      banner(`${c.name} 的輪子自己先走了！`, 2.4);
    }
  }

  // ---------- 進度、名次、超車、完賽 ----------
  function progress(c, h) {
    const r = run;
    if (c.mode === 'run') {
      if (c.player && !c.finished) { const pj = project(c.x, c.z, c.s), d = near(pj.s - c.s); if (Math.abs(d) < 40) { c.prog += d; c.s = pj.s; c.off = pj.off; } }
      else c.s = mod(c.prog, LEN);
    } else c.s = mod(c.prog, LEN);
    c.tyre = Math.max(0, c.tyre - (c.mode === 'run' && !c.finished && r.mode === 'race' ? Math.abs(c.v) * h / (LEN * 2.6) : 0) * (c.order === 'push' ? 1.6 : c.order === 'save' ? .55 : 1));
    if (c.finished) return;
    const n = Math.floor(c.prog / LEN);
    if (n > c.lapNo) {
      const lt = r.t - c.lapStart; c.lapNo = n; c.lapStart = r.t; c.last = lt; const better = c.best == null || lt < c.best; if (better) c.best = lt;
      if (c === r.focus) lapDone(lt);
      emit('lap', { who: c, lap: n, time: lt, best: c.best });
      if (n >= r.laps) return finish(c);
      if (c === r.focus && n === r.laps - 1) { radio(c, 'last', {}, 0); banner('最後一圈！', 1.8); S('cheer'); }
    }
    c.lap = clamp(c.lapNo + 1, 1, r.laps);
    if (c === r.focus && !c.player && r.t > (r.idleT ??= 25)) { r.idleT = r.t + (c.quirk?.id === 'talk' ? 18 : 35) + Math.random() * 15; radio(c, 'idle'); }
    if (c === r.focus && c.tyre < .5 && !c.tyreSaid) { c.tyreSaid = true; radio(c, 'tyre', {}, 0); } if (c.tyre > .9) c.tyreSaid = false;
    if (c === r.focus && !c.pitted && !c.boxSaid && r.mode === 'race' && c.prog > (r.laps - 2) * LEN + LEN * .45 && c.prog < lastEntry()) { c.boxSaid = true; radio(c, 'boxnow', { why: 'window' }, 0); }
  }
  function finish(c) {
    const r = run; c.finished = true; c.time = r.t - (c.prog - r.laps * LEN) / Math.max(5, c.v);
    if (r.mode === 'race' && !c.pitted) { c.pen += 20; (c.why ||= []).push('沒進站'); r.ev.penalties++; emit('penalty', { who: c, sec: 20, why: '沒有進站' }); }
    c.mist = null; c.spinA = 0;
    order(); emit('finish', { who: c, pos: c.pos });
    if (c === r.focus) { S('cheer'); if (r.mode === 'race' && !c.pen) radio(c, c.pos === 1 ? 'win' : 'lose', {}, 0); }
    const first = r.cars.filter(o => o.finished).length === 1;
    if (first && c.rv && !c.pen) talk(c, 'win', true); else if (c === r.focus && r.mode === 'race' && !c.pen) { const o = r.cars.find(o => o.rv && !o.finished); if (o && c.pos <= 3) talk(o, 'lose', true); }
    if (c === r.focus) banner(r.mode !== 'race' ? '練習結束' : c.pen ? `衝線！${c.why.join('、')}，加 ${c.pen} 秒` : `衝線！第 ${c.pos} 名`, 3.5);
  }
  const total = c => c.finished ? c.time + c.pen : 1e6 - c.prog;
  function order() {
    const o = [...run.cars].sort((a, b) => a.finished !== b.finished ? (a.finished ? -1 : 1) : total(a) - total(b));
    o.forEach((c, i) => c.pos = i + 1); R.state.order = o; const f = run.focus; R.state.pos = f.pos; R.state.lap = f.lap;
  }
  function passes() {
    const r = run, f = r.focus; if (f.finished) return; r.ahead ??= {};
    for (const o of r.cars) {
      if (o === f) continue; const d = o.prog - f.prog; if (Math.abs(d) < 3.5) continue;
      const a = d > 0, was = r.ahead[o.i]; r.ahead[o.i] = a;
      if (was === undefined || was === a || o.finished || o.mode !== 'run' || f.mode !== 'run' || Math.abs(d) > 40 || r.t < 4) continue;
      if (a) { r.ev.passed++; radio(f, 'overtaken', { other: o.name }); talk(o, 'pass'); } else { r.ev.passes++; radio(f, 'pass', { other: o.name }); talk(o, 'passed'); }
    }
  }
  function lapDone(lt) {
    const r = run;
    R.state.last = lt;
    if (!r.best || lt < r.best.time) { if (r.mode === 'practice') banner(`最快圈 ${fmt(lt)}`, 2.2); r.best = { time: lt, data: r.rec }; }
    R.state.best = r.best.time; r.rec = []; r.recT = 0;
  }
  function record(h) {
    const r = run, f = r.focus; if (f.finished) return;
    r.recT += h; while (r.recT >= .1) { r.recT -= .1; r.rec.push(Math.round(f.x * 10) / 10, Math.round(f.z * 10) / 10, Math.round(f.yaw * 100) / 100); }
    const d = r.mode === 'practice' && r.best?.data; // 正式比賽只錄不播
    if (d?.length) {
      if (!r.ghost) { r.ghost = buildRace({ base: f.e.base || 'sedan', color: 0xbfe8ff, no: f.no, team: '最佳紀錄', driver: false, simple: true }); r.ghost.ghost(); scene.add(r.ghost.root); }
      const u = (r.t - f.lapStart) / .1, i = Math.floor(u) * 3, t = u % 1;
      r.ghost.root.visible = i + 5 < d.length;
      if (r.ghost.root.visible) { r.ghost.root.position.set(lerp(d[i], d[i + 3], t), 0, lerp(d[i + 1], d[i + 4], t)); r.ghost.root.rotation.y = d[i + 2] + wrap(d[i + 5] - d[i + 2]) * t; }
    }
  }
  function finishCheck(h) {
    const r = run; if (r.phase === 'done') return;
    const mine = r.cars.filter(c => c.ours || c.player), wait = mine.length ? mine : [r.focus];
    if (!r.cars.every(c => c.finished) && !wait.every(c => c.finished)) return;
    r.endT ??= 4; if ((r.endT -= h) > 0) return;
    r.phase = R.state.phase = 'done';
    const rows = r.cars.map(c => { // 還沒跑完的用平均速度推估
      const time = c.finished ? c.time : r.t + (r.laps * LEN - c.prog) / clamp(c.prog / r.t, 12, 30);
      const pen = c.pen + (!c.finished && r.mode === 'race' && !c.pitted && !c.rv ? 20 : 0);
      return { i: c.i, name: c.name, team: c.team, color: c.color, no: c.no, time, best: c.best, pen, ours: c.ours, player: c.player, total: time + pen, finished: c.finished };
    }).sort((a, b) => a.total - b.total);
    const f = r.focus, pos = rows.findIndex(x => x.i === f.i) + 1;
    const result = { mode: r.mode, level: r.level, order: rows, pos, best: f.best, ghost: r.best, damage: { body: Math.round(f.damage.body), parts: { ...f.damage.parts } }, events: { ...r.ev }, pitted: f.pitted };
    emit('phase', { phase: 'done' });
    r.opts.onFinish && r.opts.onFinish(result);
  }

  // ---------- 畫面 ----------
  function visuals(dt) {
    const r = run, f = r.focus, st = R.state;
    st.phase = r.phase === 'run' && (f.mode !== 'run') ? 'pit' : r.phase;
    for (const c of r.cars) {
      const m = c.mesh, lat = c.v * (c.player ? c.yawRate || 0 : kAt(c.s) * c.v);
      m.root.position.set(c.x, 0, c.z); m.root.rotation.y = c.yaw;
      c.roll = lerp(c.roll, clamp(-lat * .0032, -.05, .05) + (c.lost != null ? (c.lost % 2 ? -.075 : .075) : 0) + (c.wob ? Math.sin(r.t * 19) * .022 : 0), Math.min(1, dt * 7));
      c.pitch = lerp(c.pitch, c.brakeOn && c.v > 2 ? -.014 : c.v > 2 ? .006 : 0, Math.min(1, dt * 6));
      m.body.rotation.z = c.roll; m.body.rotation.x = c.pitch + (c.lost != null ? (c.lost < 2 ? -.035 : .035) : 0);
      m.wheels.forEach((w, i) => { w.spin.rotation.x -= c.v * dt / w.r; w.steer.rotation.y = w.front ? c.steer : 0; w.steer.rotation.z = c.wob && c.loose && c.loose.w === i ? Math.sin(r.t * 23) * .14 : 0; });
      m.wheelSpin.rotation.z = c.steer * 3.2; if (m.pilot) m.pilot.tick(1 / 60, clamp(c.steer || 0, -1, 1));
      m.brakeMat.emissiveIntensity = c.brakeOn ? 2.2 : .15;
      if (c.dirt - c.dirtV > .08) { c.dirtV = c.dirt; m.dirt(c.dirt); }
      m.tick(dt); c.shake *= Math.exp(-dt * 6);
    }
    R.camCar = { car: f.mesh, i: f.i, x: f.x, z: f.z, yaw: f.yaw, v: f.v, steer: f.steer, slip: f.slip, shake: f.shake + (f.wob ? .012 : 0), walls: track.walls, helmet: true };
    const skid = f.mode === 'run' && r.phase === 'run' && f.v > 9 ? clamp((Math.abs(f.slip) - .075) * 9 + (f.brakeOn && f.player && f.v > 22 ? .35 : 0) + (f.mist?.kind === 'spin' ? 1 : 0), 0, 1) : 0;
    S('screech', skid);
    broadcast(dt);
    if (hud && r.pt > r.sayT) hud.say.classList.remove('up');
  }
  function broadcast(dt) {
    const r = run, c = r.cars[r.watch] || r.focus, cams = track.cams || [];
    let px, py, pz, key;
    if (c.mode === 'stop' || (c.mode === 'pitin' && c.stallD - c.pd < 25)) { // 維修區特寫
      const b = c.stall, p = at(project(b.x, b.z, pit.inS + pit.span / 2).s), fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), dx = p.x - b.x, dz = p.z - b.z, n = Math.hypot(dx, dz) || 1;
      px = b.x + dx / n * 5 + fx * 5.5; py = 2.7; pz = b.z + dz / n * 5 + fz * 5.5; key = -2;
    } else {
      let i = cams.findIndex(q => mod(c.s - q.s0, LEN) < mod(q.s1 - q.s0, LEN));
      if (i < 0) { let bd = 1e9; cams.forEach((q, j) => { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < bd) { bd = d; i = j; } }); }
      if (i >= 0) { px = cams[i].x; py = cams[i].y; pz = cams[i].z; } else { const p = world(c.s - 18, 0); px = p.x; py = 7; pz = p.z; }
      key = i;
    }
    const tx = c.x + c.vx * .12, tz = c.z + c.vz * .12, cut = key !== r.camI || r.tv.distanceTo({ x: tx, y: .8, z: tz }) > 25; r.camI = key;
    if (cut) r.tv.set(tx, .8, tz); else { const k = 1 - Math.exp(-dt * 9); r.tv.x += (tx - r.tv.x) * k; r.tv.z += (tz - r.tv.z) * k; }
    const d = Math.hypot(px - r.tv.x, py - .8, pz - r.tv.z), tall = typeof innerWidth === 'number' && innerHeight > innerWidth;
    let fov = clamp(2 * Math.atan((key === -2 ? 3.4 : 6.2) / d) * 180 / Math.PI, 13, 58); if (tall) fov = Math.min(70, fov * 1.45);
    R.view = { x: px, y: py, z: pz, tx: r.tv.x, ty: r.tv.y, tz: r.tv.z, fov, cut, target: c.i };
  }

  // ---------- HUD ----------
  function buildHud() {
    const r = run, f = r.focus, el = document.createElement('div'); el.className = 'race';
    if (!document.querySelector('link[href$="race.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/race.css'; document.head.append(l); }
    const btn = f.player ? [['box', '進站'], ['reset', '回賽道']] : [['push', '全力衝'], ['normal', '照常跑'], ['save', '省輪胎'], ['box', '叫他進站']];
    el.classList.toggle('station', !f.player); el.classList.toggle('solo', r.mode === 'practice');
    el.innerHTML = `<div class="race-top"><div class="race-row"><b class="race-pos"></b><span class="race-lap"></span></div><div class="race-row"><span class="race-time"></span><span class="race-speed"></span></div><div class="race-tyre"><em>輪胎</em><i><b></b></i></div><div class="race-note"></div></div>
<ol class="race-list">${r.cars.map(() => '<li><i></i><span></span><small></small></li>').join('')}</ol>
<div class="race-side"><canvas class="race-map" width="240" height="240"></canvas><div class="race-gap"></div></div>
<div class="race-lights"><i></i><i></i><i></i><i></i><i></i></div>
<div class="race-banner"></div><div class="race-say"><b></b><p></p></div>
<div class="race-btns">${btn.map(([k, t]) => `<button data-k="${k}">${t}</button>`).join('')}</div>`;
    document.body.append(el); document.body.classList.add('racing');
    const q = s => el.querySelector(s);
    hud = { el, pos: q('.race-pos'), lap: q('.race-lap'), time: q('.race-time'), speed: q('.race-speed'), tyre: q('.race-tyre b'), note: q('.race-note'), list: [...el.querySelectorAll('.race-list li')], map: q('.race-map').getContext('2d'), gap: q('.race-gap'), lights: q('.race-lights'), banner: q('.race-banner'), say: q('.race-say'), btns: [...el.querySelectorAll('.race-btns button')] };
    for (const b of hud.btns) {
      // 手機的「回賽道」要按住一下才算，免得轉彎時拇指掃到
      const hold = touch && f.player && b.dataset.k === 'reset'; let timer = 0; const cancel = () => { clearTimeout(timer); b.classList.remove('holding'); };
      b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const k = b.dataset.k; if (hold) { cancel(); b.classList.add('holding'); timer = setTimeout(() => { cancel(); R.reset(); }, 600); } else if (k === 'reset') R.reset(); else R.order(k); };
      if (hold) { b.classList.add('hold'); b.onpointerup = b.onpointercancel = b.onpointerleave = cancel; b.oncontextmenu = e => e.preventDefault(); }
    }
    hud.list.forEach((li, i) => li.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const c = R.state.order[i]; if (c) R.watch(c === run.focus ? null : c.i); });
    paintHud(true);
  }
  function banner(text, sec = 2) { if (!hud) return; hud.banner.textContent = text; hud.banner.classList.add('up'); run.bannerT = run.pt + sec; }
  const set = (el, t) => { if (el._t !== t) el.textContent = el._t = t; };
  function paintHud(force, dt = 0) {
    const r = run; if (!r || !hud) return;
    if (r.bannerT && r.pt > r.bannerT) { hud.banner.classList.remove('up'); r.bannerT = 0; }
    const lights = r.phase === 'lights' ? r.lightN : r.goT ? 6 : 0;
    hud.lights.classList.toggle('up', r.phase === 'lights' || (!!r.goT && r.pt - r.goT < 1)); hud.lights.classList.toggle('go', lights === 6);
    [...hud.lights.children].forEach((e, i) => e.classList.toggle('on', i < lights));
    r.hudT -= dt; if (!force && r.hudT > 0) return; r.hudT = .1;
    const f = r.focus, solo = r.mode === 'practice';
    set(hud.pos, solo ? '練習' : `${f.pos}/${r.cars.length}`);
    set(hud.lap, `第 ${f.lap}/${r.laps} 圈`);
    set(hud.time, solo ? fmt(r.t - f.lapStart) : fmt(f.finished ? f.time : r.t));
    set(hud.speed, `${Math.round(Math.abs(f.v) * 3.6)} km/h`);
    hud.tyre.style.width = Math.round(f.tyre * 100) + '%'; hud.tyre.className = f.tyre < .3 ? 'bad' : f.tyre < .65 ? 'mid' : '';
    let note = '', warn = false;
    const gone = pitGone(f), lastChance = !f.pitted && !solo && f.prog > (r.laps - 2) * LEN + LEN * .45 && f.prog < lastEntry();
    if (f.mode === 'stop') note = '維修中…';
    else if (f.mode !== 'run') note = '維修道';
    else if (f.wrongT > .8) { note = '逆向！掉頭！'; warn = true; }
    else if (f.lost != null) { note = '掉輪了！慢慢開回維修站'; warn = true; }
    else if (f.wob) { note = '輪子在晃…'; warn = true; }
    else if (solo) note = r.best ? `最佳 ${fmt(r.best.time)}` : '最佳 --:--';
    else if (lastChance) { note = '這圈一定要進站！'; warn = true; }
    else if (gone && !f.pitted) { note = '來不及進站了'; warn = true; }
    else if (f.wantPit) note = '已準備進站';
    else if (f.pitted) note = '已進站';
    else note = f.lapNo ? '可以進站了' : '下一圈起可進站';
    set(hud.note, note); hud.note.classList.toggle('warn', warn);
    R.state.order.forEach((c, i) => {
      const li = hud.list[i]; if (!li) return; li.firstChild.style.background = '#' + c.color.toString(16).padStart(6, '0');
      set(li.children[1], c.name); set(li.children[2], c.mode !== 'run' ? '進站' : c.finished ? '完賽' : c.pitted && !solo ? '✓' : '');
      li.classList.toggle('me', c === f); li.classList.toggle('eye', r.watch === c.i);
    });
    const o = R.state.order, i = o.indexOf(f), gap = (a, b) => (Math.max(0, a.prog - b.prog) / Math.max(14, b.v)).toFixed(1);
    set(hud.gap, solo ? (R.state.last ? `上圈 ${fmt(R.state.last)}` : '') : f.finished ? '' : [i > 0 ? (o[i - 1].finished ? '前車已衝線' : `前車 +${gap(o[i - 1], f)}`) : '領先中', i < o.length - 1 ? `後車 -${gap(f, o[i + 1])}` : ''].join('\n'));
    for (const b of hud.btns) { const k = b.dataset.k; b.classList.toggle('on', k === 'box' ? f.wantPit : k === f.order); if (k === 'box') { b.disabled = solo || f.finished || f.mode !== 'run' || gone || (f.pitted && f.lost == null && !f.wob); if (f.player) set(b, gone && !f.pitted ? '來不及了' : f.wantPit ? '取消進站' : '進站'); } }
    const g = hud.map; g.clearRect(0, 0, 240, 240);
    track.drawMap(g, 240, 240, r.cars.map(c => ({ x: c.x, z: c.z, color: '#' + c.color.toString(16).padStart(6, '0'), me: c === f })));
  }

  return R;
}
