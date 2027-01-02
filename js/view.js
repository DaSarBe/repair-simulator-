// 駕駛視角：車內、引擎蓋、車後近、車後遠。小鎮開車與比賽共用
import * as THREE from 'three';
import { std, mesh, rbox, clamp, lerp } from './util.js';
import { wear, seedOf } from './people.js';

export const VIEWS = ['車內', '引擎蓋', '車後近', '車後遠'];
const KEY = 'fix-anything-view', FAR = [0, 0, [4.1, 2.25, 72], [8, 3.7, 68]], wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function makeDriver(helmet) { // 從車外看才需要有人坐在裡面
  const g = new THREE.Group(), blue = std(0x1556a6, .85), skin = std(0xe3ab82, .8), dark = std(0x1b1512, .9);
  mesh(rbox(.4, .5, .24, .09), blue, 0, -.42, .05, g); mesh(rbox(.25, .28, .25, .1), skin, 0, .02, 0, g); mesh(rbox(.28, .12, .28, .05), dark, 0, .14, .02, g);
  for (const s of [-1, 1]) { const a = mesh(rbox(.09, .09, .42, .04), blue, s * .19, -.33, -.2, g); a.rotation.x = .2; }
  if (helmet) { mesh(new THREE.SphereGeometry(.19, 16, 12), std(0xffd83a, .35), 0, .06, .01, g); mesh(rbox(.24, .08, .1, .03), dark, 0, .05, -.15, g); }
  g.traverse(o => { o.castShadow = false; }); return g;
}
const hp = new THREE.Vector3();
// 坐在車裡的人：老闆本人，或派出去的車手。head 是頭該在的位置（車身座標）；載不到就用方塊人
export function seatPerson(body, blocks, head, { name = null, look = null, seed = 0, helmet = 0 } = {}) {
  const g = new THREE.Group(); g.rotation.y = Math.PI; g.position.copy(head); body.add(g, blocks); blocks.visible = false; const man = wear({ g, tick() {} }, name, { look, seed }); let T = 0;
  const pose = { lean: -.12, thigh: -1.4, shin: -.55, spread: .22, drop: 0, arms: [[-1.02, .05, .3], [-1.02, -.05, .3]] };
  man.ready?.then(M => {
    blocks.visible = !M; if (!M || !g.parent) return; M.root.traverse(o => { if (o.isMesh) { o.castShadow = false; if (helmet && /^(cap|hair|perm)/.test(o.material.name)) o.visible = false; } });
    if (helmet) { const h = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(.165, 20, 14, 0, Math.PI * 2, 0, 2.0), std(helmet, .3)), v = new THREE.Mesh(new THREE.SphereGeometry(.169, 16, 6, .5, Math.PI - 1, 1.25, .5), std(0x15171b, .15)); h.add(s, v); h.position.set(0, .10, .01); M.bones.head.add(h); man.helmet = h; }
    man.tick(0, false, false); man.strike(pose); M.bones.head.getWorldPosition(hp); g.worldToLocal(hp); g.userData.off = hp.clone(); g.position.set(head.x + hp.x, head.y - hp.y - .06, head.z + hp.z);
  });
  return { g, man, tick(dt, steer = 0) { if (!man.model || !g.visible) return; T += dt; man.tick(T, false, false); pose.arms[0][0] = -1.02 + steer * .22; pose.arms[1][0] = -1.02 - steer * .22; pose.side = steer * .05; man.strike(pose); }, set visible(v) { g.visible = v && !!man.model; blocks.visible = v && !man.model; }, remove() { g.removeFromParent(); blocks.removeFromParent(); } };
}
// 線段 a→b 第一個撞到的牆：回傳 0~1
export function sight(ax, az, bx, bz, boxes = [], walls = [], pad = .3) {
  let t = 1; const dx = bx - ax, dz = bz - az;
  for (const c of boxes) {
    if (c.tag === 'pole' || c.tag === 'hide' || (c.x1 - c.x0 < 1 && c.z1 - c.z0 < 1)) continue; let lo = 0, hi = t, ok = true;
    for (const [o, d, p, q] of [[ax, dx, c.x0 - pad, c.x1 + pad], [az, dz, c.z0 - pad, c.z1 + pad]]) { if (Math.abs(d) < 1e-6) { if (o < p || o > q) { ok = false; break; } continue; } const u = (p - o) / d, v = (q - o) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); if (lo > hi) { ok = false; break; } }
    if (ok && lo > 0) t = Math.min(t, lo);
  }
  for (const w of walls) { const ex = w.x1 - w.x0, ez = w.z1 - w.z0, D = dx * ez - dz * ex; if (Math.abs(D) < 1e-9) continue; const u = ((w.x0 - ax) * ez - (w.z0 - az) * ex) / D, v = ((w.x0 - ax) * dz - (w.z0 - az) * dx) / D; if (u > 0 && u < t && v >= 0 && v <= 1) t = u; }
  return t;
}
export function makeView({ cam }) {
  let i = 0, yaw = null, dist = 0, rear = 0, man = null, who = null; try { i = clamp(+localStorage.getItem(KEY) || 0, 0, 3); } catch {}
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  const seat = (car, helmet) => { if (who === car) return; if (man) man.remove(); who = car; man = null; if (!car) return; const b = makeDriver(helmet); b.position.copy(car.eye); b.position.z += .22; man = seatPerson(car.body, b, b.position, { name: '老闆', helmet: helmet ? 0xffd83a : 0 }); };
  // 機車：老闆本人就坐在車上（bike.js），不用另外放人。第一人稱看得到手、把手和儀表
  function ride(dt, o, c, p, jit) {
    seat(null); const first = i === 0 && !c.falling && !this_.back, sp = Math.abs(o.v || 0); rear = lerp(rear, this_.back ? 1 : 0, 1 - Math.exp(-dt * 16)); c.root.updateMatrixWorld(); c.firstPerson(first);
    let fov;
    if (i < 2 && !c.falling && rear < .5) {
      cam.position.set(0, i ? 1.34 : 1.52, i ? -.18 : -.02); c.body.localToWorld(cam.position); cam.position.y += jit();
      cam.rotation.set((i ? -.46 : -.5) + (o.lookP || 0) + jit() * .3, o.yaw + (o.look || 0), c.body.rotation.z * .45, 'YXZ'); fov = i ? 74 : 72;
    } else {
      const [d0, h, f] = i === 3 ? [4.6, 2.4, 66] : [2.5, 1.75, 66], goal = o.yaw; if (yaw == null) { yaw = goal; dist = d0; } yaw += wrap(goal - yaw) * (1 - Math.exp(-dt * (sp > 1 ? 5.5 : 3)));
      const a = yaw + (o.look || 0) + Math.PI * rear, want = d0 + clamp(sp * .04, 0, .8), sx = Math.sin(a), sz = Math.cos(a), t = sight(p.x, p.z, p.x + sx * want, p.z + sz * want, o.boxes, o.walls), aim = Math.max(1.1, want * t - .2);
      dist = aim < dist ? aim : lerp(dist, aim, 1 - Math.exp(-dt * 3)); cam.position.set(p.x + sx * dist, h + jit() + (1 - clamp(dist / want, .3, 1)), p.z + sz * dist); v.set(p.x - sx * 1.2, .8 + (o.lookP || 0) * 3, p.z - sz * 1.2); cam.lookAt(v); fov = f + clamp(sp * .3, 0, 7);
    }
    if (innerHeight > innerWidth) fov += 5; if (Math.abs(cam.fov - fov) > .05) { cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-dt * 6)); cam.updateProjectionMatrix(); }
  }
  let this_ = null;
  return this_ = {
    bike: false,
    names: VIEWS, get i() { return i; }, get name() { return this.bike ? ['第一人稱', '龍頭', '車後近', '車後遠'][i] : VIEWS[i]; }, back: false,
    set(n) { i = ((n % 4) + 4) % 4; yaw = null; try { localStorage.setItem(KEY, i); } catch {} return VIEWS[i]; }, next() { return this.set(i + 1); },
    reset() { yaw = null; this.back = false; this.bike = false; seat(null); },
    // o：{ car, yaw, steer, v, look, lookP, shake, boxes, walls, tail（後面拖著東西時多退幾公尺）, helmet, slip }
    tick(dt, o) {
      const c = o.car, p = c.root.position, sh = o.shake || 0, jit = () => (Math.random() - .5) * sh; if (c.bike) return ride(dt, o, c, p, jit); seat(c, o.helmet); man.visible = i > 0; if (i > 0) man.tick(dt, clamp(o.steer || 0, -1, 1)); if (c.skin && c.hands) c.hands.visible = i === 0; rear = lerp(rear, this.back ? 1 : 0, 1 - Math.exp(-dt * 16)); const turn = Math.PI * rear, sp = Math.abs(o.v || 0);
      let fov = 72; c.root.updateMatrixWorld();
      if (i < 2) {
        if (i) q.set(0, Math.max(c.eye.y - .02, 1.18), c.zf + (c.eye.z - c.zf) * .42); else q.copy(c.eye);
        if (this.back && i) q.set(0, 1.5, c.L / 2 + .15); cam.position.copy(q); c.root.localToWorld(cam.position); cam.position.y += jit();
        cam.rotation.set(-.09 + (o.lookP || 0) + jit() * .3, o.yaw + (o.look || 0) + (o.steer || 0) * (i ? .12 : .28) + turn, 0); fov = i ? 74 : 72;
      } else {
        const [d0, h, f] = FAR[i], goal = o.yaw + (o.slip || 0) * .5; if (yaw == null) { yaw = goal; dist = d0; } yaw += wrap(goal - yaw) * (1 - Math.exp(-dt * (sp > 1 ? 5.5 : 3)));
        const a = yaw + (o.look || 0) + turn, want = c.L / 2 + d0 + (rear < .5 ? o.tail || 0 : 0) + clamp(sp * .035, 0, 1.2), sx = Math.sin(a), sz = Math.cos(a), t = sight(p.x, p.z, p.x + sx * want, p.z + sz * want, o.boxes, o.walls), aim = Math.max(1.2, want * t - .2);
        dist = aim < dist ? aim : lerp(dist, aim, 1 - Math.exp(-dt * 3)); const k = clamp(dist / want, .3, 1), y = 1.35 + (h - 1.35) * (.55 + .45 * k) + (1 - k) * 1.1;
        cam.position.set(p.x + sx * dist, y + jit() + (p.y || 0), p.z + sz * dist); v.set(p.x - sx * 2.4, 1.25 + (o.lookP || 0) * 3, p.z - sz * 2.4); cam.lookAt(v); fov = f + clamp(sp * .22, 0, 7);
      }
      if (innerHeight > innerWidth) fov += i > 1 ? 6 : 4; if (Math.abs(cam.fov - fov) > .05) { cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-dt * 6)); cam.updateProjectionMatrix(); }
    },
  };
}
