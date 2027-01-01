// 賽車：拿街車 buildCar 來改裝（寬體、大尾翼、防滾籠、號碼貼紙），靜態細節合併省 draw call，零件可以撞掉
import * as THREE from 'three';
import { buildCar } from './car.js';
import { Batch, rbox, canvasTex, fitText, FONT, clamp } from './util.js';
import { CARS } from './data.js';
import { raceSkin } from './newcar.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SPONSORS = ['阿嬤滷味', '旺來農場', '福氣宮', '吃飽早餐', '菁仔讚', '石斑魚塭', '什麼都修', '里長推薦'];
const DIRT = new THREE.Color(0x8a6a48), WHITE = new THREE.Color(0xffffff);

// 把 list 裡的模型（含子物件）合併成一個，座標以 rel 為準
function bake(list, rel, mat) {
  const b = new Batch(), inv = rel.matrixWorld.clone().invert();
  for (const o of list) o.traverse(m => { if (m.isMesh && shown(m)) b.add(m.geometry, m.material.color, inv.clone().multiply(m.matrixWorld)); });
  return b.p.length ? b.build(mat) : null;
}
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const dump = o => { o.removeFromParent(); o.traverse(m => m.geometry && m.geometry.dispose()); };
const center = m => { m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(V()); m.geometry.translate(-c.x, -c.y, -c.z); m.position.copy(c); return m; };

export function buildRace({ base = 'sedan', color, no = 1, team = '什麼都車隊', accent = 0xffd83a, driver = true, simple = false, lead = true } = {}) {
  const def = CARS.find(c => c.id === base) || CARS[0];
  const car = buildCar({ ...def, color: color ?? def.color, plate: 'R-' + no, cage: false, plain: true });
  const skin = raceSkin(car, simple, lead); // 新車身；還沒載到就用方塊車身
  const { root, body, W, L, zf, zc } = car, hw = W / 2, zr = L / 2, truck = def.body === 'truck';
  root.updateMatrixWorld(true);
  const paintC = car.paint[0].color.clone(), bright = paintC.getHSL({}).l > .6;
  const trim = new THREE.Color(accent), dark = new THREE.Color(0x17191d), cageC = new THREE.Color(0xc9ced3);

  // 不需要的東西：引擎室零件、螺絲、點擊框、車牌、平安符
  for (const [id, p] of Object.entries(car.parts)) {
    p.pick.removeFromParent(); p.pick.geometry.dispose(); p.ghost.removeFromParent(); p.ghost.geometry.dispose();
    if (!id.startsWith('wheel')) dump(p.group);
  }
  for (const b of car.bolts) if (b.part.kind !== 'tire') dump(b.mesh);
  car.zones.forEach(dump); car.charm.clear();
  const trash = []; root.traverse(o => { if (o.isMesh && o.material.map) trash.push(o); }); trash.forEach(dump);

  // 尺寸
  const box = new THREE.Box3().setFromObject(car.front), fy = box.min.y;
  const axF = car.wheels[0].z, axR = car.wheels[2].z, R = car.R;
  const belt = { sedan: .93, lux: .96, hatch: .95, suv: 1.07, truck: 1.04 }[def.body];
  const roof = { sedan: 1.44, lux: 1.46, hatch: 1.5, suv: 1.68, truck: 1.7 }[def.body];
  const roofF = zc + { sedan: .6, lux: .62, hatch: .5, suv: .48, truck: .36 }[def.body];
  const roofR = truck ? zc + 1.24 : zr - { sedan: 1.2, lux: 1.3, hatch: .4, suv: .32 }[def.body];
  const trunk = def.body === 'sedan' || def.body === 'lux';
  const deckY = truck ? 1.0 : trunk ? { sedan: .94, lux: .96 }[def.body] : roof - .02, deckZ = truck ? zr - .14 : trunk ? zr - .2 : roofR - .02;

  // 加料：寬體輪拱、側裙、定風翼、拉花、防滾籠
  const kit = new THREE.Group(); body.add(kit);
  const mats = [], M = c => mats.find(m => m.color.equals(c)) || mats[mats.push(new THREE.MeshBasicMaterial({ color: c })) - 1];
  const add = (w, h, d, c, x, y, z, p = kit, r = 0) => { const m = new THREE.Mesh(r ? rbox(w, h, d, r) : new THREE.BoxGeometry(w, h, d), M(c)); m.position.set(x, y, z); p.add(m); return m; };
  const tube = (a, b, c = cageC, r = .022) => { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), M(c)); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); kit.add(m); };
  for (const k of [-1, 1]) {
    for (const z of [axF, axR]) { // 外擴葉子板
      const arc = new THREE.Mesh(new THREE.TorusGeometry(R + .1, .06, 6, 14, Math.PI), M(paintC)); arc.rotation.y = Math.PI / 2; arc.scale.set(1, 1, 1.5); arc.position.set(k * (hw + .03), R, z); kit.add(arc);
    }
    add(.14, .1, axR - axF - 2 * R - .2, dark, k * (hw + .02), .27, (axF + axR) / 2);
    add(.02, .045, axR - axF - 2 * R - .24, trim, k * (hw + .092), .31, (axF + axR) / 2);
    if (!skin) { add(.012, .07, L * .84, trim, k * (hw + .018), belt - .14, 0); add(.012, .03, L * .84, WHITE, k * (hw + .019), belt - .22, 0); }
  }
  // 車頂通風口與拉花
  const top = z => { const d = skin && skin.trace && skin.trace(V(0, 2.4, z), V(0, -1, 0), 2); return d ? 2.4 - d : roof; }; // 車頂實際多高
  if (!skin) add(.34, .012, roofR - roofF, trim, 0, roof + .018, (roofF + roofR) / 2);
  add(.3, .07, .3, dark, 0, top(roofF + .22) + .03, roofF + .22, kit, .03);
  // 防滾籠
  const cz = roofR - .12, cx = hw - .22;
  for (const k of [-1, 1]) { tube(V(k * cx, .35, cz), V(k * (cx - .08), roof - .1, cz)); tube(V(k * (cx - .08), roof - .1, cz), V(k * (cx - .08), roof - .1, roofF + .1)); tube(V(k * (cx - .08), roof - .1, roofF + .1), V(k * (hw - .1), belt - .1, zc + .1), dark, .016); }
  tube(V(-cx + .08, roof - .1, cz), V(cx - .08, roof - .1, cz)); tube(V(-cx, .45, cz), V(cx - .08, roof - .12, cz)); tube(V(cx, .45, cz), V(-cx + .08, roof - .12, cz));
  // 紅色拖車鉤
  if (!skin) add(.05, .09, .05, new THREE.Color(0xd2281f), hw - .35, .36, zf - .1);
  // 安全帽駕駛（玩家那台不放，視角系統自己會加）
  const drvG = new THREE.Group(); body.add(drvG);
  if (driver && !simple) {
    const e = car.eye, head = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 10), M(trim)); head.position.set(e.x, e.y + .02, e.z + .16); drvG.add(head);
    add(.24, .07, .1, dark, e.x, e.y + .02, e.z + .02, drvG);
    add(.46, .44, .26, paintC, e.x, e.y - .38, e.z + .2, drvG, .09);
  }

  // 大尾翼（可撞掉）
  const wingG = new THREE.Group(); body.add(wingG);
  const ww = W + .14, wy = truck ? deckY + .62 : trunk ? deckY + .42 : deckY + .26, wz = deckZ + .06;
  for (const k of [-1, 1]) {
    add(.05, wy - deckY, .12, dark, k * .46, (wy + deckY) / 2, wz - .04, wingG).rotation.x = .18;
    add(.035, .2, .4, dark, k * ww / 2, wy + .02, wz + .02, wingG);
    add(.04, .05, .36, trim, k * ww / 2, wy + .1, wz + .02, wingG);
  }
  add(ww, .035, .3, paintC, 0, wy, wz, wingG, .014).rotation.x = -.12;
  add(ww - .05, .02, .09, trim, 0, wy + .06, wz + .17, wingG).rotation.x = -.3;
  // 前保桿＋定風翼（可撞掉）
  const bumpG = new THREE.Group(); body.add(bumpG);
  const old = car.front.children[0]; if (!skin) bumpG.attach(old);
  // 新車身的保桿有弧度：定風翼分三段往後收，才貼得住
  if (skin) { const nose = z => { const d = skin.trace && skin.trace(V(z, .36, zf - 1), V(0, 0, 1), 2); return d ? zf - 1 + d : zf + .1; }, c = nose(0), e = nose(hw - .2); add(W * .62, .035, .3, dark, 0, .2, c + .1, bumpG); for (const k of [-1, 1]) { const q = add(.42, .035, .3, dark, k * (hw - .25), .2, (c + e) / 2 + .13, bumpG); q.rotation.y = -k * Math.atan2(e - c, hw * .6); add(.03, .12, .3, trim, k * (hw - .035), .25, e + .2, bumpG); } }
  else add(W + .18, .045, .34, dark, 0, fy + .01, zf + .06, bumpG);
  if (!skin) for (const k of [-1, 1]) { add(.09, .05, .26, trim, k * (hw + .06), fy + .05, zf + .1, bumpG); add(.36, .1, .03, dark, k * (hw - .28), .34, zf - .07, bumpG); }
  // 後下擾流
  const zb = skin && skin.trace ? zr + 1 - (skin.trace(V(0, .34, zr + 1), V(0, 0, -1), 2) ?? 1) - .07 : zr; // 後保桿實際在哪
  add(W - .34, .1, .2, dark, 0, skin ? .24 : .28, zb + .02); for (const k of [-.4, -.13, .13, .4]) add(.02, .14, .22, trim, k, skin ? .22 : .26, zb + .04);
  for (const k of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .2, 10), M(cageC)); p.rotation.x = Math.PI / 2; p.position.set(k * .45, skin ? .27 : .34, zb + (skin ? .06 : .1)); kit.add(p); }

  // 合併
  car.wheels.forEach(w => { w.steer.position.x = w.side * (hw - .03); });
  root.updateMatrixWorld(true);
  const std = extra => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .18, ...extra });
  const bodyMat = std(), wheelMat = std({ side: THREE.DoubleSide, roughness: .5 }), brakeMat = car.brakeMat;
  const solids = [], glass = [], lamps = [], mirrors = [], spinSet = new Set();
  car.wheelSpin.traverse(o => spinSet.add(o));
  const skip = new Set([wingG, bumpG, drvG]);
  body.traverse(o => { if (o.isMesh && o.children.length && o.position.y > belt && Math.abs(o.position.x) > hw) mirrors.push(o); });
  mirrors.forEach(m => skip.add(m));
  const walk = o => { if (skip.has(o) || spinSet.has(o) || !o.visible) return; if (o.isMesh) (o.material === brakeMat ? lamps : o.material.transparent ? glass : solids).push(o); o.children.forEach(walk); };
  walk(skin ? kit : body);
  const flat = list => list.map(m => { const p = new THREE.Mesh(m.geometry, m.material); p.matrixAutoUpdate = false; p.matrix.copy(m.matrixWorld); p.matrixWorld.copy(m.matrixWorld); return p; });
  const shell = bake(flat(solids), body, bodyMat);
  const parts = {};
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fc4cf, transparent: true, opacity: .24, roughness: .05, metalness: .3, side: THREE.DoubleSide, depthWrite: false });
  const geoOnly = (list, mat) => { const m = bake(flat(list), body, mat); if (m) { m.geometry.deleteAttribute('color'); m.castShadow = false; } return m; };
  const gl = geoOnly(glass, glassMat), lm = geoOnly(lamps, brakeMat);
  const mirM = mirrors.map(m => center(bake([m], body, bodyMat)));
  const wingM = center(bake([wingG], body, bodyMat)), bumpM = center(bake([bumpG], body, bodyMat)), drvM = bake([drvG], body, bodyMat);
  const wheelMesh = simple || skin ? null : bake([car.wheelSpin], car.wheelSpin, bodyMat);
  [...body.children].forEach(c => { if (c !== car.wheelSpin.parent) dump(c); });
  const column = car.wheelSpin.parent; [...column.children].forEach(c => { if (c !== car.wheelSpin) dump(c); });
  car.wheelSpin.children.slice().forEach(dump);
  if (wheelMesh) { wheelMesh.castShadow = false; car.wheelSpin.add(wheelMesh); }
  if (skin) { body.add(skin.body); if (!simple) { const s = skin.steer(); car.wheelSpin.add(s); } for (const m of mirM) m.visible = false; }
  for (const m of [shell, gl, lm, ...mirM, wingM, bumpM, drvM]) if (m) body.add(m);
  if (drvM) { drvM.castShadow = false; car.driver = drvM; } // 車內視角時可以藏起來
  mirM.forEach(m => m.castShadow = false); bumpM.castShadow = false;
  car.front = new THREE.Group(); car.rear = new THREE.Group(); car.hood = new THREE.Group(); body.add(car.front, car.rear, car.hood);

  // 輪子：一顆一個模型
  car.wheels.forEach((w, i) => {
    root.updateMatrixWorld(true);
    const m = skin ? skin.wheel(w) : bake([w.spin], w.spin, wheelMat), g = new THREE.Group();
    [...w.spin.children].forEach(dump); g.add(m); w.spin.add(g);
    [...w.steer.children].forEach(c => { if (c !== w.spin) dump(c); });
    m.scale.x = skin ? 1.12 : 1.22; parts['wheel' + i] = { id: 'wheel' + i, group: g, installed: true };
  });
  parts.wing = { id: 'wing', group: wingM, installed: true };
  parts.bumper = { id: 'bumper', group: bumpM, installed: true };
  if (mirM[0]) parts.mirror = { id: 'mirror', group: mirM[0], installed: true, tucked: !!skin };
  if (mirM[1]) parts.mirror2 = { id: 'mirror2', group: mirM[1], installed: true, tucked: !!skin };

  // 貼紙：號碼圓牌＋車隊字樣，全部畫在一張圖上
  const hex = '#' + paintC.getHexString(), tex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = '#d2281f'; g.stroke();
    g.fillStyle = '#10151c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${String(no).length > 1 ? 130 : 170}px Arial,${FONT}`; g.fillText(no, 128, 138);
    g.fillStyle = bright ? '#0c3568' : '#fff'; g.fillRect(262, 6, 244, 116); g.fillStyle = bright ? '#fff' : '#0c3568'; fitText(g, team, 384, 66, 228, 62);
    g.fillStyle = '#ffd83a'; g.fillRect(262, 134, 244, 116); g.fillStyle = '#8d130d'; fitText(g, SPONSORS[no % SPONSORS.length], 384, 194, 224, 66);
    g.fillStyle = '#' + trim.getHexString(); g.fillRect(0, 0, 14, 14); g.fillStyle = '#fff'; g.fillRect(0, h - 14, 14, 14); // 拉花用的色塊
  });
  const pos = [], uv = [], nor = [], U = { no: [0, 0, .5, 1], team: [.512, .523, .988, .977], ad: [.512, .023, .988, .477], trim: [.008, .97, .016, .985], white: [.008, .015, .016, .03] };
  const decal = (cell, w, h, x, y, z, rx, ry) => {
    if (skin && skin.trace) return wrap(cell, w, h, x, y, z, rx, ry);
    const [u0, v0, u1, v1] = U[cell], m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), V(1, 1, 1)), n = V(0, 0, 1).transformDirection(m);
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = V((a - .5) * w, (b - .5) * h, 0).applyMatrix4(m); pos.push(p.x, p.y, p.z); uv.push(a ? u1 : u0, b ? v1 : v0); nor.push(n.x, n.y, n.z); }
  };
  // 順著鈑金貼：每個格點往車身打一條線，離中間值太遠的拉回來
  const wrap = (cell, w, h, x, y, z, rx, ry) => {
    const [u0, v0, u1, v1] = U[cell], m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), V(1, 1, 1)), n = V(0, 0, 1).transformDirection(m), dir = n.clone().negate(), nx = Math.max(2, Math.ceil(w / .09)), ny = Math.max(1, Math.ceil(h / .09)), G = [], D = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const p = V((i / nx - .5) * w, (j / ny - .5) * h, 0).applyMatrix4(m).addScaledVector(n, .35), d = skin.trace(p, dir); G.push(p); D.push(d); }
    const band = cell === 'trim' || cell === 'white', R0 = D.slice(); // 號碼和字要浮在飾條上面：取附近最凸的
    if (!band) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = i + a < 0 || i + a > nx || j + b < 0 || j + b > ny ? null : R0[(j + b) * (nx + 1) + i + a], o = j * (nx + 1) + i; if (q !== null && D[o] !== null && D[o] - q < .05) D[o] = Math.min(D[o], q); }
    const s = D.filter(d => d !== null).sort((a, b) => a - b), mid = s.length ? s[s.length >> 1] : .35, long = w > 2 ? .3 : .09;
    G.forEach((p, i) => p.addScaledVector(dir, (D[i] === null || Math.abs(D[i] - mid) > long ? mid : D[i]) - (band ? .004 : .011)));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (a, b) => (j + b) * (nx + 1) + i + a; if (w > 2 && [k(0, 0), k(1, 0), k(0, 1), k(1, 1)].some(q => D[q] === null || Math.abs(D[q] - mid) > long)) continue; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = G[k(a, b)]; pos.push(p.x, p.y, p.z); uv.push(u0 + (u1 - u0) * (i + a) / nx, v0 + (v1 - v0) * (j + b) / ny); nor.push(n.x, n.y, n.z); } }
  };
  const mz = (axF + axR) / 2;
  if (skin && skin.trace) { for (const k of [-1, 1]) { decal('trim', axR - axF + .3, .07, k * (hw + .03), belt - .14, mz + .3, 0, k * Math.PI / 2); decal('white', axR - axF + .3, .026, k * (hw + .03), belt - .21, mz + .3, 0, k * Math.PI / 2); } decal('trim', .34, roofR - roofF - .1, 0, roof + .1, (roofF + roofR) / 2, -Math.PI / 2, 0); }
  for (const k of [-1, 1]) {
    decal('no', .5, .5, k * (hw + .036), .66, mz - .36, 0, k * Math.PI / 2);
    decal('team', .82, .2, k * (hw + .036), .7, mz + .34, 0, k * Math.PI / 2);
    decal('ad', .46, .15, k * (hw + .036), .5, mz + .34, 0, k * Math.PI / 2);
  }
  decal('no', .62, .62, 0, roof + .032, (roofF + roofR) / 2 + .12, -Math.PI / 2, 0);
  decal('team', .84, .2, 0, deckY === roof - .02 ? .74 : .72, zr + .088, 0, 0);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const decalMat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 });
  body.add(new THREE.Mesh(dg, decalMat));
  mats.forEach(m => m.dispose());

  body.position.y = -.05; car.eye.y -= .05;
  car.skin = !!skin; if (simple) root.traverse(o => { if (o.isMesh) o.castShadow = o === shell; });

  const debris = [], all = [bodyMat, wheelMat, glassMat, decalMat, brakeMat, ...(skin ? skin.mats : [])];
  car.parts = parts; car.bolts = []; car.zones = []; car.paint = [bodyMat]; car.rims = [];
  car.livery = { no, team, color: paintC.getHex(), tex };
  // 撞掉零件：vel = { x, y, z }（世界座標速度）
  car.drop = (name, vel = {}) => {
    const p = parts[name === 'mirror' && !parts.mirror?.installed ? 'mirror2' : name];
    if (!p || !p.installed || !root.parent) return false;
    p.installed = false; p.group.visible = true; const g = p.group, wheel = name.startsWith('wheel');
    const home = { parent: g.parent, p: g.position.clone(), q: g.quaternion.clone(), s: g.scale.clone() };
    root.updateMatrixWorld(true); root.parent.attach(g);
    debris.push({ p, g, home, wheel, t: 0, floor: wheel ? R : .08, v: V(vel.x || 0, vel.y ?? 2.5, vel.z || 0), spin: V((Math.random() - .5) * 9, (Math.random() - .5) * 6, (Math.random() - .5) * 9) });
    return true;
  };
  car.tick = dt => {
    for (const d of debris) {
      if (!d.g.visible) continue; d.t += dt; if (d.t > 9) { d.g.visible = false; continue; }
      d.v.y -= 11 * dt; d.g.position.addScaledVector(d.v, dt); const sp = Math.hypot(d.v.x, d.v.z);
      if (d.g.position.y < d.floor) { d.g.position.y = d.floor; d.v.y = Math.abs(d.v.y) > 1.2 ? -d.v.y * .45 : 0; const k = Math.exp(-dt * (d.wheel ? .5 : 4)); d.v.x *= k; d.v.z *= k; d.spin.multiplyScalar(Math.exp(-dt * 5)); }
      if (d.wheel) { // 輪子直直地滾，越滾越歪
        d.g.rotation.set(0, Math.atan2(-d.v.x, -d.v.z), Math.sin(d.t * 5) * Math.min(.5, d.t * .08), 'YXZ'); d.roll = (d.roll || 0) - sp / R * dt; d.g.rotateX(d.roll); if (sp < .8) d.g.rotateZ(Math.PI / 2 * clamp(1 - sp, 0, 1));
      } else { d.g.rotation.x += d.spin.x * dt; d.g.rotation.y += d.spin.y * dt; d.g.rotation.z += d.spin.z * dt; }
    }
  };
  // 裝回去：不給名字就全部
  car.fix = name => {
    for (let i = debris.length - 1; i >= 0; i--) { const d = debris[i]; if (name && d.p.id !== name) continue; d.home.parent.add(d.g); d.g.position.copy(d.home.p); d.g.quaternion.copy(d.home.q); d.g.scale.copy(d.home.s); d.g.visible = !d.p.tucked; d.p.installed = true; debris.splice(i, 1); }
  };
  car.dirt = k => { bodyMat.color.copy(WHITE).lerp(DIRT, clamp(k, 0, 1) * .65); decalMat.color.copy(bodyMat.color); wheelMat.color.copy(bodyMat.color); if (skin) skin.paint.color.copy(paintC).lerp(DIRT, clamp(k, 0, 1) * .55); };
  // 練習模式的幽靈車
  car.ghost = () => { for (const m of all) { m.transparent = true; m.opacity = .28; m.depthWrite = false; } root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = false; }); };
  car.dispose = () => {
    car.fix(); root.removeFromParent(); root.traverse(o => o.geometry && o.geometry.dispose());
    all.forEach(m => m.dispose()); tex.dispose();
  };
  return car;
}
