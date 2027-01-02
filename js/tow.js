// 拖吊車「什麼都拖」：外型、掛車、拖行運動學、故障車雙黃燈
// 座標同 car.js：車頭朝 -z，root.rotation.y = yaw，前進向量 (-sin yaw, -cos yaw)
import * as THREE from 'three';
import { buildCar, MAT } from './car.js';
import { rbox, mesh, std, canvasTex, fitText, clamp, lerp, TAU } from './util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const HOOK_Y = .82;                 // 掛鉤高度＝被拖車抬起後的前保險桿高度
const HOOK_BACK = .4;               // 直線時掛鉤在車尾後方的距離
const LIFT = .35;                   // 被拖車前輪離地
const MAX_ANGLE = 75 * Math.PI / 180;
const NOSE_OUT = .066;              // 車頭最前緣超出 spec.L/2 的量
const NOSE_Y = .36;                 // 前保險桿中心高度

export function buildTowTruck() {
  const car = buildCar({ id: 'tow', name: '什麼都拖', body: 'truck', L: 4.9, W: 1.8, color: 0xf2b01e, plate: 'TOW-1688', cage: false });
  const plain = []; // 方塊版的零件；新模型載到就拿掉
  const { body, root, L, W } = car, zr = L / 2, hw = W / 2;
  const red = std(0xc4261d, .45, .2), steel = MAT.steel, black = MAT.black;
  const add = (g, m, x, y, z, p = body) => { const o = mesh(g, m, x, y, z, p); plain.push(o); return o; };

  // ── 吊臂 ──
  const top = V(0, 1.68, .32);
  add(rbox(.62, .08, .62, .02), black, 0, .76, top.z);
  add(rbox(.2, .96, .2, .03), red, 0, 1.23, top.z);
  const drum = add(new THREE.CylinderGeometry(.11, .11, .34, 14), steel, 0, 1.08, top.z + .18); drum.rotation.z = Math.PI / 2;
  for (const k of [-1, 1]) { const d = add(new THREE.CylinderGeometry(.15, .15, .03, 14), red, k * .18, 1.08, top.z + .18); d.rotation.z = Math.PI / 2; }
  const unit = (w, h, m, p = body) => add(new THREE.BoxGeometry(w, h, 1), m, 0, 0, 0, p);
  const span = (m, a, b) => { const v = b.clone().sub(a), len = v.length(); m.position.copy(a).addScaledVector(v, .5); m.scale.z = len; if (len > 1e-6) m.quaternion.setFromUnitVectors(V(0, 0, 1), v.divideScalar(len)); };
  const arm1 = unit(.15, .17, red), arm2 = unit(.1, .11, red), strut = unit(.06, .06, steel);
  const knuckle = add(new THREE.CylinderGeometry(.11, .11, .22, 12), black, 0, 0, 0); knuckle.rotation.z = Math.PI / 2;
  const pulley = new THREE.Group(); body.add(pulley);
  const wheel = add(new THREE.TorusGeometry(.085, .025, 8, 18), steel, 0, 0, 0, pulley); wheel.rotation.y = Math.PI / 2;
  const axle = add(new THREE.CylinderGeometry(.025, .025, .17, 8), black, 0, 0, 0, pulley); axle.rotation.z = Math.PI / 2;
  for (const k of [-1, 1]) add(rbox(.02, .15, .12, .005), red, k * .07, .02, 0, pulley);

  // 鋼索、吊鉤、伸縮拖桿（掛在 root 上，跟車身側傾無關）
  const cable = unit(.018, .018, black, root), cable0 = unit(.018, .018, black);
  const hook = new THREE.Group(); root.add(hook);
  add(rbox(.09, .12, .09, .02), red, 0, .15, 0, hook);
  const j = add(new THREE.TorusGeometry(.065, .018, 8, 18, Math.PI * 1.5), steel, 0, .035, 0, hook); j.rotation.set(0, Math.PI / 2, Math.PI);
  const barOut = unit(.11, .09, black, root), barIn = unit(.075, .065, steel, root);
  barOut.visible = barIn.visible = false;

  const hitch = V(0, HOOK_Y, zr + HOOK_BACK);
  let k = 0, held = null, rig = null;
  // 新模型的吊臂：基座插銷 → 外管（跟著仰角轉）、內管（伸縮）、油壓桿
  const PIN = V(0, 1.30, .42), RAM = V(0, .885, .80), Z = V(0, 0, 1), dir = V(0, 0, 0), q = V(0, 0, 0);
  const drawRig = () => {
    const tip = V(0, lerp(1.98, 2.1, k), lerp(1.85, hitch.z, k)); dir.copy(tip).sub(PIN).normalize();
    for (const [o, at] of [[rig.boom1, PIN], [rig.boom2, tip]]) { o.position.copy(at); o.quaternion.setFromUnitVectors(Z, dir); }
    const m = PIN.clone().addScaledVector(dir, .62); q.set(0, -.13, 0).applyQuaternion(rig.boom1.quaternion); m.add(q); dir.copy(m).sub(RAM).normalize();
    rig.ram1.position.copy(RAM); rig.ram2.position.copy(m); for (const o of [rig.ram1, rig.ram2]) o.quaternion.setFromUnitVectors(Z, dir);
    const out = tip.clone().add(V(0, 0, .115)); span(cable0, V(0, 1.085, .50), tip.clone().add(V(0, .07, -.12)));
    const at = held || V(0, lerp(1.45, HOOK_Y, k), lerp(1.965, hitch.z, k)); hook.position.copy(at); body.updateMatrix();
    span(cable, out.applyMatrix4(body.matrix), at.clone().add(V(0, .2, 0)));
  };
  const draw = () => {
    if (rig) drawRig(); else {
    const tip = V(0, lerp(1.9, 2.05, k), lerp(1.85, hitch.z, k)), elbow = V(0, lerp(1.98, 2.08, k), lerp(1.4, 1.75, k));
    span(arm1, top, elbow); span(arm2, elbow, tip); span(strut, V(0, .8, .75), top.clone().lerp(elbow, .55));
    knuckle.position.copy(elbow); pulley.position.copy(tip); span(cable0, V(0, 1.15, top.z + .2), tip.clone().add(V(0, .09, 0)));
    const at = held || V(0, lerp(1.3, HOOK_Y, k), lerp(1.85, hitch.z, k));
    hook.position.copy(at);
    body.updateMatrix();
    span(cable, tip.clone().add(V(0, -.05, .06)).applyMatrix4(body.matrix), at.clone().add(V(0, .2, 0))); }
    const at = hook.position;
    barOut.visible = barIn.visible = !!held;
    if (held) { const a = V(0, HOOK_Y - .03, zr - .04), b = at.clone().add(V(0, -.03, 0)), m = a.clone().lerp(b, .6); span(barOut, a, m); span(barIn, a.clone().lerp(b, .35), b); }
  };
  car.hitch = hitch;
  car.boom = v => { k = clamp(v, 0, 1); draw(); };
  car.holdHook = p => { held = p ? p.clone() : null; draw(); }; // tow.js 內部用：掛著車時鉤子的實際位置
  draw();

  // ── 車頂旋轉警示燈 ──
  const roofY = 1.7, lz = -.72, bar = new THREE.Group(); body.add(bar);
  mesh(rbox(1.02, .045, .2, .015), black, 0, roofY + .045, lz, bar); mesh(rbox(.2, .085, .17, .02), steel, 0, roofY + .1, lz, bar); for (const s of [-1, 1]) mesh(rbox(.05, .05, .1, .01), black, s * .4, roofY + .005, lz, bar);
  const lamps = [-1, 1].map(s => {
    const dome = new THREE.MeshStandardMaterial({ color: 0xd97a12, emissive: 0xff8a00, emissiveIntensity: .1, transparent: true, opacity: .8, roughness: .2 });
    const core = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc040, emissiveIntensity: .1 });
    const cap = new THREE.CapsuleGeometry(.5, 1.25, 6, 18); cap.rotateZ(Math.PI / 2); cap.scale(.17, .125, .17); const shade = mesh(cap, dome, s * .3, roofY + .115, lz, bar); shade.castShadow = false;
    const rot = new THREE.Group(); rot.position.set(s * .3, roofY + .115, lz); body.add(rot);
    mesh(new THREE.BoxGeometry(.12, .06, .03), core, 0, 0, 0, rot);
    return { dome, core, rot };
  });
  car.beacon = (on, t = 0) => lamps.forEach((l, i) => {
    l.rot.rotation.y = on ? t * 9 + i * Math.PI / 2 : 0;
    const p = on ? Math.max(0, Math.sin(t * 9 + i * Math.PI)) : 0;
    l.dome.emissiveIntensity = on ? .25 + p * 1.5 : .1; l.core.emissiveIntensity = on ? 1 + p * 2 : .1;
  });

  // ── 車門貼字 ──
  const sign = new THREE.MeshStandardMaterial({ roughness: .5, map: canvasTex(512, 168, (g, w, h) => {
    g.fillStyle = '#1552b0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, '什麼都修車行', w / 2, h * .38, w - 50, 84);
    fitText(g, '拖吊救援 24H', w / 2, h * .79, w - 80, 34);
  }) });
  for (const s of [-1, 1]) add(new THREE.PlaneGeometry(.98, .32), sign, s * (hw + .014), .68, -.74).rotation.y = s * Math.PI / 2;

  // ── 工具箱 ──
  for (const [x, z, sx] of [[-.55, .12, .46], [.57, 1.6, .4]]) {
    add(rbox(sx, .28, .62, .03), std(0x2f4f86, .5, .3), x, .87, z);
    add(rbox(sx + .02, .05, .64, .015), MAT.alu, x, 1.03, z);
    add(rbox(.04, .03, .2, .008), black, x, 1.07, z);
  }
  // ── 後方黃黑警示條 ──
  const hz = new THREE.MeshStandardMaterial({ roughness: .55, map: canvasTex(512, 48, (g, w, h) => {
    g.fillStyle = '#ffd21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#151515';
    for (let x = -h; x < w; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h + 32, 0); g.lineTo(x + 32, h); g.fill(); }
  }) });
  add(new THREE.PlaneGeometry(W - .08, .16), hz, 0, .38, zr + .064);
  // 新模型載到：拿掉方塊版的吊臂、工具箱、貼條，換上模型裡的
  car.useRig = (part, door) => {
    for (const o of plain.splice(0)) if (o !== cable && o !== cable0 && o !== barOut && o !== barIn) { o.removeFromParent(); o.geometry.dispose(); }
    rig = {}; for (const n of ['boom1', 'boom2', 'ram1', 'ram2']) body.add(rig[n] = part(n)); hook.add(part('hook')); pulley.visible = false;
    for (const g of door || []) if (g) { const m = new THREE.Mesh(g, sign); m.receiveShadow = true; body.add(m); }
    const word = new THREE.MeshStandardMaterial({ roughness: .5, transparent: true, map: canvasTex(768, 128, (g, w, h) => { g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, '有拖有保佑', w / 2, h * .54, w - 30, 104); }) });
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.66, .11), word); m.position.set(s * .0885, 0, .66); m.rotation.y = s * Math.PI / 2; rig.boom1.add(m); }
    draw();
  };
  if (car.rigLate) car.rigLate();
  return car;
}

const fwd = yaw => V(-Math.sin(yaw), 0, -Math.cos(yaw));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// 依後軸位置與 yaw 擺好被拖車（以後軸中心為支點仰起，後輪維持著地）
function place(link) {
  const { car, axle, tow } = link;
  car.root.rotation.set(link.pitch, link.yaw, 0, 'YXZ');
  car.root.position.copy(V(0, car.R, link.axR).applyQuaternion(car.root.quaternion)).negate()
    .add(V(axle.x, tow.root.position.y + car.R, axle.z));
}
// 掛鉤的世界座標；stretch 是拖桿往車尾方向伸出的長度
function hookWorld(tow, stretch) {
  const h = tow.hitch, yaw = tow.root.rotation.y;
  return V(h.x, 0, h.z + stretch).applyAxisAngle(V(0, 1, 0), yaw).add(tow.root.position).setY(tow.root.position.y + h.y);
}
function straighten(link) {
  link.stretch = 0; link.yaw = link.tow.root.rotation.y;
  link.axle = hookWorld(link.tow, 0).addScaledVector(fwd(link.yaw), -link.len);
  place(link);
}

export function attach(tow, car) {
  const rear = car.wheels[2], wb = car.wheelbase, pitch = Math.asin(LIFT / wb), axR = rear.z, run = axR - (car.zf - NOSE_OUT);
  const link = {
    tow, car, pitch, axR, stretch: 0, angle: 0,
    len: run * Math.cos(pitch) - (NOSE_Y - car.R) * Math.sin(pitch), // 掛鉤到後軸的水平距離
    nose: V(0, NOSE_Y, car.zf - NOSE_OUT),                           // 被拖車本地座標的掛點
    maxStretch: .6,                                                  // 轉彎時拖桿最多伸長量（避免車角插進拖車）
    order: car.root.rotation.order, hook: V(0, 0, 0),
  };
  car.body.rotation.set(0, 0, 0);
  car.wheels.forEach(w => w.steer.rotation.set(0, 0, 0));
  tow.boom(1); straighten(link); sync(link);
  return link;
}
function sync(link) {
  const { tow } = link;
  link.hook.copy(hookWorld(tow, link.stretch));
  tow.holdHook(V(tow.hitch.x, tow.hitch.y, tow.hitch.z + link.stretch));
}

export function tickTow(link, dt) {
  const { tow, car } = link, yaw0 = tow.root.rotation.y, prev = link.axle;
  // 瞬間移動（例如「拖回路中間」）：直接擺正，不硬拉
  if (Math.abs(hookWorld(tow, link.stretch).sub(prev).setY(0).length() - link.len) > 3) { straighten(link); sync(link); return; }
  let s = link.stretch, yaw, rel, axle;
  const halfW = car.W / 2 + .02;
  for (let i = 0; i < 6; i++) {
    const h = hookWorld(tow, s);
    // 單軸拖車：新車身方向＝舊後軸指向掛鉤，後輪因此不側滑
    rel = clamp(wrap(Math.atan2(prev.x - h.x, prev.z - h.z) - yaw0), -MAX_ANGLE, MAX_ANGLE);
    yaw = yaw0 + rel; axle = h.addScaledVector(fwd(yaw), -link.len);
    // 夾角越大，車頭外角越靠近拖車尾，拖桿跟著伸長
    s = clamp(halfW * Math.abs(Math.sin(rel)) - HOOK_BACK + .06, 0, link.maxStretch);
  }
  axle = hookWorld(tow, s).addScaledVector(fwd(yaw), -link.len);
  const moved = axle.clone().sub(prev).dot(fwd(yaw));
  link.stretch = s; link.angle = rel; link.yaw = yaw; link.axle = axle;
  car.wheels.forEach(w => { if (!w.front) w.spin.rotation.x -= moved / w.r; });
  place(link); sync(link);
}

export function detach(link) {
  const { tow, car, axle, yaw } = link;
  car.root.rotation.set(0, yaw, 0, link.order);
  car.root.position.set(axle.x + Math.sin(yaw) * link.axR * -1, tow.root.position.y, axle.z - Math.cos(yaw) * link.axR);
  tow.holdHook(null); tow.boom(0);
}

// 雙黃燈：每幀呼叫 hazard(car, t)；t 給 null 就熄滅
export function hazard(car, t) {
  let lamp = car.hazardMat;
  if (!lamp) {
    lamp = car.hazardMat = MAT.amber.clone(); lamp.emissive.set(0xff7a00);
    for (const m of car.front.children) if (m.material === MAT.amber) m.material = lamp;
    const tail = car.rear.children.find(m => m.material === car.brakeMat), x = Math.abs(tail.position.x);
    for (const k of [-1, 1]) mesh(rbox(.16, .055, .05, .015), lamp, k * (x + .06), tail.position.y - .11, tail.position.z, car.rear);
  }
  lamp.emissiveIntensity = t != null && Math.floor(t * 3) % 2 === 0 ? 2.2 : 0;
}
