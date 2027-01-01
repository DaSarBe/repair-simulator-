// 汽車：外型、引擎室、可拆零件。車頭朝 -z，地面 y = 0
import * as THREE from 'three';
import { rbox, mesh, beam, quad, std, canvasTex, fitText, TAU, FONT } from './util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const BODY = {
  sedan: { hood: 1.15, hoodF: .74, hoodY: .9, belt: .93, roof: 1.44, r: .31, rf: .6, rr: 1.2, br: .6, tail: .93, rad: .235 }, // rad：水箱離車頭多遠，太前面會被車頭擋住鎖不到
  lux:   { hood: 1.3, hoodF: .78, hoodY: .94, belt: .96, roof: 1.46, r: .34, rf: .62, rr: 1.3, br: .65, tail: .95, rad: .245 },
  hatch: { hood: .98, hoodF: .76, hoodY: .92, belt: .95, roof: 1.5, r: .29, rf: .5, rr: .4, br: .1, tail: .93 },
  suv:   { hood: 1.12, hoodF: .92, hoodY: 1.04, belt: 1.07, roof: 1.68, r: .37, rf: .48, rr: .32, br: .08, tail: 1.05 },
  truck: { hood: .98, hoodF: .84, hoodY: 1.02, belt: 1.04, roof: 1.7, r: .31, rf: .36, cab: 1.3, tail: 1.0 },
};
const M = {
  black: std(0x16181a, .7), rubber: std(0x1d1e20, .95), steel: std(0xb9c0c6, .32, .85), dark: std(0x2a2d31, .8), trim: std(0x33373c, .75),
  alu: std(0x9aa1a7, .5, .6), seat: std(0x4a4f58, .95), chrome: std(0xe8edf0, .15, .95), rust: std(0x8a4b2a, .95), red: std(0xb52a22, .5),
  white: std(0xf1f1ec, .4), cream: std(0xe6e0d0, .6), green: std(0x58c26a, .5), wood: std(0xb98b52, .9),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fc4cf, transparent: true, opacity: .2, roughness: .05, metalness: .2, side: THREE.DoubleSide, depthWrite: false }),
  head: new THREE.MeshStandardMaterial({ color: 0xfffbe8, emissive: 0xfff2c8, emissiveIntensity: .35, roughness: .1 }),
  amber: std(0xf08a24, .3),
};
export const MAT = M;

function tireGeo(r, w) {
  const h = w / 2, p = [[r * .66, -h * .8], [r * .74, -h], [r * .93, -h * .96], [r, -h * .66], [r, h * .66], [r * .93, h * .96], [r * .74, h], [r * .66, h * .8]].map(a => new THREE.Vector2(...a));
  const g = new THREE.LatheGeometry(p, 28); g.rotateZ(-Math.PI / 2); return g;
}

let dress = null; // 半寫實外觀（newcar.js）載好之後才有
export const onCar = f => { dress = f; };

export function buildCar(spec) {
  const B = BODY[spec.body], { L, W } = spec, zf = -L / 2, zr = L / 2, zc = zf + B.hood, hw = W / 2, yb = .24;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = std(spec.color, .25, .15), paint2 = paint.clone(); paint2.side = THREE.DoubleSide;
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0xc22018, emissive: 0xff2010, emissiveIntensity: .15, roughness: .25 });
  const truck = spec.body === 'truck', cabR = truck ? zc + B.cab : zr - B.br, roofF = zc + B.rf, roofR = truck ? cabR - .06 : zr - B.rr;
  const axF = zf + .8, axR = zr - (truck ? .95 : .82), R = B.r, arch = R + .055;
  const add = (g, m, x, y, z, p = body) => mesh(g, m, x, y, z, p);

  // 側板（含輪拱）
  const s = new THREE.Shape();
  s.moveTo(zf + .1, yb); s.lineTo(zf + .03, B.hoodF - .03); s.lineTo(zc, B.hoodY); s.lineTo(zc + .1, B.belt);
  s.lineTo(cabR, B.belt); s.lineTo(zr - .04, B.tail); s.lineTo(zr, yb + .16); s.lineTo(zr - .08, yb);
  for (const z of [axR, axF]) { s.lineTo(z + arch, yb); s.absarc(z, R, arch, -Math.asin(Math.min(1, (R - yb) / arch)), Math.PI + Math.asin(Math.min(1, (R - yb) / arch)), false); }
  s.closePath();
  const sg = new THREE.ExtrudeGeometry(s, { depth: .06, bevelEnabled: true, bevelSize: .015, bevelThickness: .02, bevelSegments: 2, curveSegments: 14 });
  sg.rotateY(-Math.PI / 2);
  add(sg, paint2, hw - .02, 0, 0); add(sg, paint2, -hw + .08, 0, 0);

  for (const k of [-1, 1]) {
    const x = k * (hw + .004);
    for (const z of truck ? [zc + .12, cabR - .06] : [zc + .16, (zc + cabR) / 2 + .1, Math.min(cabR - .1, axR + .1)])
      add(new THREE.BoxGeometry(.01, B.belt - (z > axR - arch && z < axR + arch ? .75 : .38), .012), M.black, x, (B.belt + (z > axR - arch && z < axR + arch ? .75 : .38)) / 2, z);
    for (const z of truck ? [cabR - .22] : [(zc + cabR) / 2 - .06, Math.min(cabR - .25, axR - .02)]) add(rbox(.03, .03, .15, .01), M.chrome, x + k * .008, B.belt - .12, z);
    add(rbox(.02, .06, axR - axF - 2 * arch, .008), M.trim, x, .5, (axF + axR) / 2);
    add(rbox(.07, .1, axR - axF - 2 * arch, .02), M.black, k * (hw - .02), yb, (axF + axR) / 2);
    const mir = add(rbox(.17, .12, .09, .03), paint, k * (hw + .11), B.belt + .1, zc + .36);
    add(new THREE.PlaneGeometry(.13, .09), M.chrome, 0, 0, .047, mir);
    for (const z of [axF, axR]) { const h = R + arch - .15; add(new THREE.BoxGeometry(.03, h, 2 * arch), M.black, k * (hw - .29), .17 + h / 2, z); }
    add(new THREE.BoxGeometry(.24, .02, 2 * arch), M.black, k * (hw - .17), R + arch + .005, axF);
  }
  // 底盤
  add(new THREE.BoxGeometry(W - .12, .05, L - .2), M.dark, 0, yb + .02, 0);
  add(new THREE.BoxGeometry(W - .1, B.hoodY - yb, .04), M.dark, 0, (B.hoodY + yb) / 2 - .02, zc + .02);
  // 車頭
  const front = new THREE.Group(); body.add(front);
  add(rbox(W + .02, .24, .16, .05), spec.body === 'suv' || truck ? M.trim : paint, 0, .36, zf + .02, front);
  add(new THREE.BoxGeometry(W - .06, B.hoodF - .44, .05), paint, 0, (B.hoodF + .42) / 2, zf + .06, front);
  const gy = (B.hoodF + .5) / 2;
  if (spec.body === 'lux') { add(rbox(.62, .27, .05, .03), M.chrome, 0, gy, zf + .03, front); for (let i = -5; i < 6; i++) add(new THREE.BoxGeometry(.018, .22, .06), M.black, i * .05, gy, zf + .025, front); }
  else { add(rbox(.78, .13, .05, .03), M.black, 0, gy, zf + .035, front); add(rbox(.7, .018, .06, .008), M.chrome, 0, gy, zf + .025, front); }
  for (const k of [-1, 1]) {
    if (spec.body === 'hatch' || truck) { const h = add(new THREE.CylinderGeometry(.1, .1, .06, 20), M.head, k * (hw - .19), gy + .02, zf + .03, front); h.rotation.x = Math.PI / 2; }
    else add(rbox(.32, .13, .08, .04), M.head, k * (hw - .2), gy + .02, zf + .04, front);
    add(rbox(.1, .05, .05, .015), M.amber, k * (hw - .13), .47, zf - .035, front);
  }
  const plate = canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = '#f8f8f4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#222'; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 54px "Arial Narrow",Arial,sans-serif'; g.fillText(spec.plate, w / 2, h / 2 + 4);
  }), pm = new THREE.MeshStandardMaterial({ map: plate, roughness: .5 });
  const p1 = add(new THREE.PlaneGeometry(.36, .135), pm, 0, .36, zf - .066, front); p1.rotation.y = Math.PI;
  // 車尾
  const rear = new THREE.Group(); body.add(rear);
  add(rbox(W + .02, .24, .16, .05), spec.body === 'suv' || truck ? M.trim : paint, 0, .38, zr - .02, rear);
  add(new THREE.BoxGeometry(W - .06, B.tail - .45, .05), paint, 0, (B.tail + .45) / 2, zr - .06, rear);
  for (const k of [-1, 1]) add(rbox(.3, .14, .05, .03), brakeMat, k * (hw - .2), B.tail - .16, zr - .025, rear);
  add(new THREE.PlaneGeometry(.36, .135), pm, 0, B.tail - .3, zr - .03, rear);

  // 車廂：柱子、玻璃、車頂
  const wb = hw - .05, wr = hw - .19, y0 = B.belt, y1 = B.roof - .04, zw = zc + .02, bRear = truck ? cabR : cabR;
  const roofLen = roofR - roofF;
  add(rbox(wr * 2 + .08, .07, roofLen + .1, .03), paint, 0, B.roof - .02, (roofF + roofR) / 2);
  add(new THREE.BoxGeometry(wr * 2, .01, roofLen), M.cream, 0, B.roof - .062, (roofF + roofR) / 2);
  const mid = (zc + cabR) / 2 + .1;
  for (const k of [-1, 1]) {
    const a0 = V(k * wb, y0 - .02, zw), a1 = V(k * wr, y1, roofF), c0 = V(k * wb, y0 - .02, bRear), c1 = V(k * wr, y1, roofR);
    beam(a0, a1, .055, paint, body); beam(c0, c1, truck ? .06 : .09, paint, body);
    beam(a1, c1, .05, paint, body); beam(V(k * wb, y0, zw), V(k * wb, y0, bRear), .05, M.black, body);
    if (!truck) beam(V(k * wb, y0, mid), V(k * wr, y1, mid), .05, M.black, body, .08);
    quad(a0, c0, c1, a1, M.glass, body);
  }
  beam(V(-wr, y1, roofF), V(wr, y1, roofF), .05, paint, body);
  quad(V(-wb, y0, zw), V(wb, y0, zw), V(wr, y1, roofF), V(-wr, y1, roofF), M.glass, body);
  quad(V(wb, y0, bRear), V(-wb, y0, bRear), V(-wr, y1, roofR), V(wr, y1, roofR), M.glass, body);
  add(new THREE.BoxGeometry(W - .1, .03, .12), M.black, 0, y0 - .02, zc + .03);
  if (truck) {
    add(new THREE.BoxGeometry(W - .08, B.belt - .3, .05), paint, 0, (B.belt + .3) / 2, cabR);
    add(new THREE.BoxGeometry(W - .1, .05, zr - cabR - .05), M.trim, 0, .7, (cabR + zr) / 2);
  } else if (B.br > .3) {
    add(rbox(W - .1, .05, B.br, .02), paint, 0, B.tail - .01, zr - B.br / 2 - .02);
    add(new THREE.BoxGeometry(W - .1, .03, .3), M.black, 0, y0 - .04, bRear - .15);
  }
  // 內裝
  const eye = V(-.37, B.roof - .25, roofF + .3), dashZ = zc + .17;
  add(rbox(W - .16, .2, .3, .06), M.trim, 0, y0 - .13, dashZ);
  add(rbox(.42, .1, .14, .04), M.black, eye.x, y0 - .01, dashZ + .06);
  add(rbox(.3, .3, .12, .03), M.dark, 0, y0 - .28, dashZ + .18);
  add(rbox(.2, .1, .02, .01), new THREE.MeshStandardMaterial({ color: 0x0f2a35, emissive: 0x2fb6c8, emissiveIntensity: .35 }), 0, y0 - .2, dashZ + .245);
  const seat = x => {
    add(rbox(.5, .16, .5, .06), M.seat, x, .5, eye.z + .02); const b = add(rbox(.5, .62, .14, .06), M.seat, x, .86, eye.z + .32); b.rotation.x = .14;
    add(rbox(.26, .16, .1, .04), M.seat, x, y0 + .27, eye.z + .39);
  }; seat(eye.x); seat(-eye.x);
  if (!truck) { add(rbox(W - .4, .16, .45, .06), M.seat, 0, .5, cabR - .55); add(rbox(W - .4, .5, .14, .06), M.seat, 0, .8, cabR - .3); }
  const steering = new THREE.Group(); steering.position.set(eye.x, eye.y - .3, eye.z - .43); steering.rotation.x = -.42; body.add(steering);
  const wheelSpin = new THREE.Group(); steering.add(wheelSpin);
  add(new THREE.TorusGeometry(.175, .017, 8, 28), M.black, 0, 0, 0, wheelSpin); add(rbox(.11, .09, .04, .02), M.dark, 0, 0, -.01, wheelSpin);
  for (const a of [0, Math.PI, -Math.PI / 2]) { const b = add(new THREE.BoxGeometry(.15, .028, .015), M.dark, Math.cos(a) * .1, Math.sin(a) * .1, -.005, wheelSpin); b.rotation.z = a; }
  for (const k of [-1, 1]) { // 駕駛戴著工作手套的手
    const h = add(rbox(.075, .1, .07, .025), M.cream, k * .168, .05, .012, wheelSpin); h.rotation.z = k * -.3;
    add(rbox(.03, .06, .04, .012), M.cream, k * .135, .075, .03, wheelSpin); add(rbox(.08, .05, .08, .02), M.red, k * .185, -.01, .035, wheelSpin);
  }
  const col = add(new THREE.CylinderGeometry(.03, .03, .3, 8), M.black, 0, 0, -.16, steering); col.rotation.x = Math.PI / 2;
  add(rbox(.24, .07, .03, .02), M.black, 0, y1 - .07, roofF + .02);
  add(new THREE.PlaneGeometry(.21, .05), M.chrome, 0, y1 - .07, roofF + .037);
  // 平安符
  const charm = new THREE.Group(); charm.position.set(0, y1 - .1, roofF + .04); body.add(charm);
  add(new THREE.BoxGeometry(.003, .09, .003), M.red, 0, -.045, 0, charm);
  const ct = canvasTex(64, 96, (g, w, h) => { g.fillStyle = '#c9211e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd34d'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#ffd34d'; g.textAlign = 'center'; g.font = `30px ${FONT}`; g.fillText('平', w / 2, 40); g.fillText('安', w / 2, 74); });
  add(new THREE.BoxGeometry(.05, .075, .008), new THREE.MeshStandardMaterial({ map: ct, roughness: .8 }), 0, -.125, 0, charm);

  // 引擎蓋（鉸鏈在擋風玻璃側）
  const hood = new THREE.Group(); hood.position.set(0, B.hoodY + .005, zc - .01); body.add(hood);
  const hl = B.hood - .04, drop = B.hoodY - B.hoodF, ha = Math.atan2(drop, hl), hp = add(rbox(W - .1, .035, Math.hypot(hl, drop), .012), paint, 0, -drop / 2, -hl / 2, hood); hp.rotation.x = -ha;
  hp.rotation.x = -ha;
  const liner = add(new THREE.BoxGeometry(W - .3, .01, hl - .15), M.dark, 0, -drop / 2 - .022, -hl / 2, hood); liner.rotation.x = -ha;

  // ===== 可拆零件 =====
  const parts = {}, bolts = [], bits = { wheel: [], plugs: [] };
  const bolt = (part, parent, p, axis, size = .017) => {
    const m = mesh(new THREE.CylinderGeometry(size, size, .022, 6), std(0xd3d9dd, .3, .8)); m.castShadow = false;
    add(new THREE.CylinderGeometry(size * 1.35, size * 1.35, .006, 14), M.steel, 0, -.01, 0, m).castShadow = false;
    m.quaternion.setFromUnitVectors(V(0, 1, 0), axis); m.position.copy(p); parent.add(m);
    const b = { mesh: m, home: p.clone(), axis, part, parent, state: 'in', tight: 1 }; part.bolts.push(b); bolts.push(b); return b;
  };
  const part = (id, kind, name, group, parent, zone, needs, setBad = () => {}) => {
    parent.add(group);
    const box = new THREE.Box3().setFromObject(group), inv = new THREE.Matrix4().copy(group.matrixWorld).invert(); box.applyMatrix4(inv);
    const sz = box.getSize(V()), cen = box.getCenter(V());
    const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sz.x, sz.y, sz.z)), new THREE.LineBasicMaterial({ color: 0xffd400 }));
    ghost.position.copy(group.position).add(cen); ghost.visible = false; parent.add(ghost);
    const pickM = new THREE.Mesh(new THREE.BoxGeometry(sz.x, sz.y, sz.z)); pickM.visible = false; pickM.position.copy(ghost.position); parent.add(pickM);
    const p = parts[id] = { id, kind, name, group, parent, ghost, pick: pickM, zone, needs, bolts: [], bad: false, installed: true, seen: false, isNew: false,
      home: { p: group.position.clone(), q: group.quaternion.clone() }, setBad(b) { p.bad = b; setBad(b); } };
    pickM.userData.part = p; setBad(false); return p;
  };
  const G = (...m) => { const g = new THREE.Group(); m.forEach(x => g.add(x)); return g; };
  const UP = V(0, 1, 0);

  // 輪子與煞車
  const wheels = [], rims = [];
  [[-1, axF], [1, axF], [-1, axR], [1, axR]].forEach(([k, z], i) => {
    const steer = new THREE.Group(); steer.position.set(k * (hw - .105), R, z); root.add(steer);
    const spin = new THREE.Group(); steer.add(spin);
    const rotor = mesh(new THREE.CylinderGeometry(R * .55, R * .55, .022, 28), M.steel, -k * .02, 0, 0, spin); rotor.rotation.z = Math.PI / 2;
    const hub = mesh(new THREE.CylinderGeometry(.1, .1, .06, 20), M.alu, k * .01, 0, 0, spin); hub.rotation.z = Math.PI / 2;
    const label = ['左前', '右前', '左後', '右後'][i];
    const tire = mesh(tireGeo(R, .19), M.rubber), rim = new THREE.Group();
    const ring = mesh(new THREE.TorusGeometry(R * .65, .018, 8, 28), M.alu, k * .075, 0, 0, rim); ring.rotation.y = Math.PI / 2;
    const barrel = mesh(new THREE.CylinderGeometry(R * .66, R * .66, .16, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x7d858c, roughness: .5, metalness: .5, side: THREE.DoubleSide }), 0, 0, 0, rim); barrel.rotation.z = Math.PI / 2;
    const rest = []; for (let a = 0; a < 5; a++) { const t = a / 5 * TAU + TAU / 10, b = mesh(rbox(.03, R * .62, spec.body === 'lux' ? .035 : .055, .01), M.alu, k * .062, Math.cos(t) * R * .34, Math.sin(t) * R * .34, rim); b.rotation.x = t; rest.push(b); }
    const disc = mesh(new THREE.CylinderGeometry(.108, .108, .03, 24), M.alu, k * .06, 0, 0, rim); disc.rotation.z = Math.PI / 2;
    const cap = mesh(new THREE.CylinderGeometry(.03, .034, .03, 16), M.dark, k * .08, 0, 0, rim); cap.rotation.z = -k * Math.PI / 2;
    const nail = mesh(new THREE.CylinderGeometry(.012, .012, .05, 6), M.chrome, k * .04, 0, R, rim); nail.rotation.x = Math.PI / 2;
    const w = part('wheel' + i, 'tire', label + '輪', G(tire, rim), spin, 'wheel' + i, [], b => { nail.visible = b; tire.scale.set(b ? 1.18 : 1, b ? .9 : 1, b ? .9 : 1); });
    w.slot = 'rim'; rims.push({ group: rim, stock: rim.children.filter(m => m !== barrel && m !== nail), side: k, r: R }); // 改裝時只換輪輻
    for (let a = 0; a < 5; a++) { const t = a / 5 * TAU; bolt(w, spin, V(k * .083, Math.cos(t) * .072, Math.sin(t) * .072), V(k, 0, 0), .0135); }
    // 煞車卡鉗
    const c1 = mesh(rbox(.09, .1, .2, .02), std(0x9b2f26, .6), 0, 0, 0), pad = mesh(new THREE.BoxGeometry(.035, .05, .14), M.dark, 0, -.055, 0), ear = mesh(rbox(.03, .045, .28, .01), M.alu, k * .03, .01, 0);
    const cg = G(c1, pad, ear); cg.position.set(-k * .02, R * .47, 0);
    const cb = c1.material, br = part('brake' + i, 'brake', label + '煞車', cg, steer, 'wheel' + i, ['wheel' + i], b => { cb.color.set(b ? 0x7b4426 : 0xb52a22); cb.roughness = b ? 1 : .5; pad.scale.y = b ? .25 : 1; });
    bits.wheel.push({ tire, ring, barrel, rest: [...rest, disc, cap], rotor, hub, cal: c1, pad, ear });
    for (const q of [-1, 1]) bolt(br, steer, cg.position.clone().add(V(k * .05, .01, q * .118)), V(k, 0, 0), .014);
    wheels.push({ steer, spin, side: k, r: R, z, front: i < 2 });
  });

  // 引擎本體
  const ez = zc - .4, ey = B.hoodF - .16;
  add(rbox(.52, .34, .4, .03), M.alu, 0, ey - .14, ez); add(rbox(.46, .07, .28, .02), M.dark, 0, ey + .06, ez);
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(.025, .025, .015, 12), M.black, -.165 + i * .11, ey + .1, ez);
  const fan = add(new THREE.CylinderGeometry(.09, .09, .02, 14), M.black, .3, ey - .1, ez); fan.rotation.z = Math.PI / 2;
  const jug = add(rbox(.15, .2, .14, .03), new THREE.MeshStandardMaterial({ color: 0xdfeef2, transparent: true, opacity: .75, roughness: .4 }), -hw + .42, ey - .06, zf + .32); add(new THREE.CylinderGeometry(.03, .03, .03, 12), std(0x2f6fd0), 0, .11, 0, jug);
  // 水箱
  const core = mesh(rbox(.72, .34, .05, .01), M.dark, 0, -.2, 0), tank = mesh(rbox(.78, .07, .1, .02), M.black), rc = mesh(new THREE.CylinderGeometry(.033, .033, .03, 14), M.steel, -.18, .05, 0), leak = mesh(rbox(.2, .012, .11, .004), M.green, .05, .034, 0);
  const rg = G(core, tank, rc, leak); const rz = zf + (B.rad || .17); rg.position.set(0, B.hoodF - .12, rz);
  const rad = part('radiator', 'radiator', '水箱', rg, body, 'engine', ['hose'], b => { leak.visible = b; });
  Object.assign(bits, { core, tank, cap: rc });
  for (const q of [-1, 1]) bolt(rad, body, rg.position.clone().add(V(q * .34, .045, 0)), UP);
  // 水管
  const h0 = V(.16, B.hoodF - .1, rz + .05), h1 = V(.16, ey + .06, ez - .2), hv = h1.clone().sub(h0);
  const hoseMat = std(0x26282b, .8), tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(.05, .05, hv.z * .35), V(.05, .05, hv.z * .7), hv]), 16, .028, 10), hoseMat);
  const tape = mesh(new THREE.CylinderGeometry(.036, .036, .07, 10), std(0xf3c81e, .6), .052, .052, hv.z * .5); tape.rotation.x = Math.PI / 2;
  const hg = G(tube, tape); hg.position.copy(h0);
  const hose = part('hose', 'hose', '水管', hg, body, 'engine', [], b => { tape.visible = b; });
  Object.assign(bits, { tube, hoseZ: hv.z });
  bolt(hose, body, h0.clone().add(V(0, .035, .01)), UP, .014); bolt(hose, body, h1.clone().add(V(0, .035, -.01)), UP, .014);
  // 點火線圈蓋＋火星塞
  const cg = G(mesh(rbox(.44, .045, .11, .015), std(0xc9372c, .45))); cg.position.set(0, ey + .185, ez);
  const coil = part('coil', null, '點火線圈蓋', cg, body, 'engine', []);
  bits.coil = cg.children[0];
  for (const q of [-1, 1]) bolt(coil, body, cg.position.clone().add(V(q * .19, .033, 0)), UP);
  for (let i = 0; i < 4; i++) {
    const tipM = std(0xc9ccd0, .4, .6), g = G(mesh(new THREE.CylinderGeometry(.016, .016, .06, 12), M.white, 0, .02, 0), mesh(new THREE.CylinderGeometry(.022, .022, .025, 6), M.steel, 0, -.015, 0), mesh(new THREE.CylinderGeometry(.012, .012, .06, 10), tipM, 0, -.055, 0));
    g.position.set(-.165 + i * .11, ey + .105, ez); bits.plugs.push([...g.children]);
    const pl = part('plug' + i, 'plug', '火星塞 ' + (i + 1), g, body, 'engine', ['coil'], b => { tipM.color.set(b ? 0x0c0b0a : 0xc9ccd0); tipM.metalness = b ? 0 : .6; });
    bolt(pl, body, g.position.clone().add(V(0, .056, 0)), UP, .015);
  }
  // 電瓶
  const bc = mesh(rbox(.2, .19, .27, .02), std(0x23262b, .6)), bl = mesh(rbox(.205, .07, .2, .01), std(0xf2c521, .5), 0, 0, 0), rot = mesh(rbox(.05, .03, .06, .01), M.green, .05, .1, -.08);
  const bg = G(bc, bl, rot); bg.position.set(hw - .44, ey, zc - .22);
  const bat = part('battery', 'battery', '電瓶', bg, body, 'engine', [], b => { bc.scale.set(b ? 1.16 : 1, 1, b ? 1.1 : 1); bl.scale.x = b ? 1.16 : 1; rot.visible = b; });
  bits.bat = bc;
  for (const q of [-1, 1]) bolt(bat, body, bg.position.clone().add(V(.04, .11, q * .09)), UP);
  // 空濾
  const leaf = G(...[0, 1, 2].map(i => { const m = mesh(new THREE.ConeGeometry(.02, .06, 4), M.green, -.04 + i * .04, .05, -.05 + i * .04); m.rotation.z = i; return m; }));
  const ag = G(mesh(rbox(.22, .1, .3, .03), std(0x3a3f45, .8)), mesh(rbox(.16, .02, .22, .008), M.wood, 0, .05, 0), leaf); ag.position.set(-hw + .45, ey + .04, zc - .24);
  const air = part('air', 'air', '空氣濾芯', ag, body, 'engine', [], b => { leaf.visible = b; });
  [bits.box, bits.wood, bits.leaf] = ag.children;
  for (const q of [-1, 1]) bolt(air, body, ag.position.clone().add(V(q * .09, .062, q * .125)), UP);

  // 發財車載雞
  const cargo = [];
  if (truck && spec.cage !== false) {
    const cz = (cabR + zr) / 2, cw = W - .35, cl = zr - cabR - .4;
    for (const y of [.74, 1.22]) for (const q of [-1, 1]) { add(new THREE.BoxGeometry(cw, .03, .03), M.wood, 0, y, cz + q * cl / 2); add(new THREE.BoxGeometry(.03, .03, cl), M.wood, q * cw / 2, y, cz); }
    for (const a of [-1, 1]) for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(.02, .48, .02), M.wood, a * cw / 2, .98, cz - cl / 2 + i * cl / 5);
    for (let i = 0; i < 6; i++) { const c = makeChicken(); c.position.set((i % 2 - .5) * .6, .73, cz + (Math.floor(i / 2) - 1) * cl * .3); c.rotation.y = i * 2.1; body.add(c); cargo.push(c); }
  }
  // ===== 第三版：車尾改裝件（一律排在最後，存檔用螺絲順序）=====
  // 排氣管：吊架片鎖在後保桿上，改裝只換管子
  const px = hw - .4, tipM = mesh(new THREE.CylinderGeometry(.032, .032, .004, 14), M.black, 0, -.005, .163); tipM.rotation.x = Math.PI / 2;
  const tube0 = mesh(new THREE.CylinderGeometry(.042, .042, .26, 14), M.alu, 0, -.005, .03); tube0.rotation.x = Math.PI / 2;
  const flange = mesh(rbox(.25, .066, .012, .006), M.dark, 0, .1, .067), strap = mesh(new THREE.BoxGeometry(.04, .09, .012), M.dark, 0, .04, .063);
  flange.userData.base = strap.userData.base = true;
  const eg = G(flange, strap, tube0, tipM); eg.position.set(px, .22, zr);
  const exh = part('pipe', null, '排氣管', eg, body, 'tail', []); exh.slot = 'pipe'; bits.pipe = tube0; bits.pipeTip = tipM;
  for (const q of [-1, 1]) bolt(exh, body, V(px + q * .09, .32, zr + .082), V(0, 0, 1));
  // 尾翼（選配，原廠沒裝）：房車在後車廂蓋、掀背休旅在車頂後緣、發財車在後擋板。螺絲在最後面，任何款式都蓋不到
  const trunk = !truck && B.br > .3, deckY = truck ? B.tail : trunk ? B.tail + .015 : B.roof + .012, wingZ = truck ? zr - .1 : trunk ? zr - .17 : roofR - .1;
  if (truck) add(rbox(W - .06, .04, .22, .012), M.trim, 0, B.tail - .02, zr - .11, rear);
  const wg = new THREE.Group(); wg.position.set(0, deckY, wingZ);
  for (const k of [-1, 1]) mesh(rbox(.31, .016, .12, .006), M.dark, k * .41, .008, .1, wg).userData.base = true;
  const lip = mesh(rbox(W - .5, .035, .11, .015), paint, 0, .065, -.01, wg); lip.rotation.x = .12;
  for (const k of [-1, 1]) mesh(rbox(.06, .06, .08, .012), paint, k * .41, .035, -.01, wg);
  const wing = part('wing', null, '尾翼', wg, body, 'tail', []); wing.slot = 'wing'; wing.optional = true; wing.installed = false; wg.visible = false;
  for (const x of [-.52, -.3, .3, .52]) { const b = bolt(wing, body, V(x, deckY + .028, wingZ + .125), UP); b.state = 'out'; b.mesh.visible = false; }
  // 瞄準用的隱形區塊
  const zones = [];
  const zone = (name, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.visible = false; m.position.set(x, y, z); m.userData.zone = name; root.add(m); zones.push(m); };
  zone('body', W, B.belt - .3, L, 0, B.belt / 2 + .15, 0); zone('body', W - .2, B.roof - B.belt, (truck ? cabR : zr) - zc - .3, 0, (B.roof + B.belt) / 2, (zc + (truck ? cabR : zr)) / 2);
  zone('tail', W + .08, B.tail + .03, .4, 0, (B.tail + .15) / 2 + .06, zr - .05);
  if (!truck && !trunk) zone('tail', W - .3, .24, .4, 0, B.roof + .08, roofR - .05);
  wheels.forEach((w, i) => zone('wheel' + i, .3, R * 2.3, R * 2.4, w.side * (hw + .02), R, w.z));
  zone('hood', W + .1, .7, B.hood * .62, 0, .7, zf + B.hood * .25);
  for (const k of [-1, 1]) zone('door', .2, B.roof - .4, .9, k * (hw + .04), B.roof / 2 + .2, zc + .62);

  const car = {
    spec, bits, root, body, hood, front, rear, wheelSpin, charm, parts, bolts, wheels, eye, cargo, zones, brakeMat, L, W, R, wheelbase: axR - axF, zf, zc,
    hoodOpen: 0, lift: 0, paint: [paint, paint2], rims,
    view(z) {
      if (z === 'engine') return { p: V(0, B.hoodY + .78 + Math.max(0, B.hood - 1) * .3, zf - (B.rad ? .16 : .3)), t: V(0, B.hoodF - .2, zc - .5 - Math.max(0, B.hood - 1) * .75), fov: 50 };
      if (z === 'tail') return { p: V(.15, Math.max(deckY + .85, 1.8), zr + 2.3), t: V(0, (deckY + .5) / 2, zr - .35), fov: 46 };
      const w = wheels[+z.slice(5)]; return { p: V(w.side * (hw + .98), R + .16, w.z + .12), t: V(w.side * hw, R + .02, w.z), fov: 46 };
    },
    dispose() { root.removeFromParent(); root.traverse(o => o.geometry && o.geometry.dispose()); },
  };
  if (dress && !spec.plain) dress(car);
  return car;
}

export function makeChicken() {
  const g = new THREE.Group(), w = pickC[Math.floor(Math.random() * 3)];
  const b = mesh(new THREE.IcosahedronGeometry(.11, 1), w, 0, .15, 0, g); b.scale.set(.85, .9, 1.2);
  mesh(new THREE.IcosahedronGeometry(.055, 1), w, 0, .29, -.1, g); const k = mesh(new THREE.ConeGeometry(.02, .05, 5), M.amber, 0, .285, -.17, g); k.rotation.x = -Math.PI / 2;
  mesh(new THREE.BoxGeometry(.015, .045, .06), M.red, 0, .345, -.1, g); const t = mesh(new THREE.ConeGeometry(.06, .15, 5), w, 0, .23, .14, g); t.rotation.x = .8;
  for (const q of [-1, 1]) mesh(new THREE.BoxGeometry(.012, .09, .012), M.amber, q * .04, .045, 0, g);
  return g;
}
const pickC = [std(0xf4efe2, .9), std(0xb5602a, .9), std(0x4a3428, .9)];
