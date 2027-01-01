// 走路時的老闆本人和鏡頭：第三人稱（預設）、第一人稱；鏡頭碰到牆、車會自己拉近
import * as THREE from 'three';
import { std, mesh, rbox, clamp, lerp } from './util.js';
import { makePerson } from './world.js';
import { wear } from './people.js';

const KEY = 'fix-anything-walk', NAMES = ['看得到自己', '第一人稱'], PAD = .15;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// 線段 a→b（含高度）第一個碰到的方塊，回傳 0~1。c.h 是高度，沒寫就當成頂到天花板；c.y0 是離地高度
function hitBox(a, b, c, pad = PAD) {
  let lo = 0, hi = 1; const y0 = c.y0 || 0, y1 = c.h ?? 99;
  for (const [o, d, p, q] of [[a.x, b.x - a.x, c.x0 - pad, c.x1 + pad], [a.z, b.z - a.z, c.z0 - pad, c.z1 + pad], [a.y, b.y - a.y, y0 - pad, y1 + pad]]) {
    if (Math.abs(d) < 1e-6) { if (o < p || o > q) return 1; continue; }
    const u = (p - o) / d, v = (q - o) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); if (lo > hi) return 1;
  }
  return lo > 0 ? lo : 1;
}
const inside = (p, c, pad) => p.x > c.x0 - pad && p.x < c.x1 + pad && p.z > c.z0 - pad && p.z < c.z1 + pad && p.y < (c.h ?? 99) + pad && p.y > (c.y0 || 0) - pad;
const A = new THREE.Vector3(), B = new THREE.Vector3(), box3 = new THREE.Box3();
function hitCar(a, b, car) { // 車子有方向，先轉到車子自己的座標
  car.camH ||= car.body ? box3.setFromObject(car.body).max.y - car.root.position.y : 1.5; // 路邊的車沒有拆成零件，用固定高度
  const o = car.root.position, y = car.root.rotation.y, C = Math.cos(y), S = Math.sin(y), L = (p, v) => v.set((p.x - o.x) * C - (p.z - o.z) * S, p.y, (p.x - o.x) * S + (p.z - o.z) * C);
  return hitBox(L(a, A), L(b, B), { x0: -car.W / 2, x1: car.W / 2, z0: -car.L / 2, z1: car.L / 2, y0: o.y > .3 ? o.y + .1 : 0, h: o.y + car.camH });
}
function hitWall(a, b, w) { const dx = b.x - a.x, dz = b.z - a.z, ex = w.x1 - w.x0, ez = w.z1 - w.z0, D = dx * ez - dz * ex; if (Math.abs(D) < 1e-9) return 1; const u = ((w.x0 - a.x) * ez - (w.z0 - a.z) * ex) / D, v = ((w.x0 - a.x) * dz - (w.z0 - a.z) * dx) / D; return u > 0 && u < 1 && v >= 0 && v <= 1 && a.y + (b.y - a.y) * u < (w.h ?? 1.2) ? u : 1; }

// 隔著牆就算不看見：矮家具不算牆，目標自己站的那格也不算
export function clearSight(ax, az, bx, bz, boxes) {
  const a = { x: ax, y: 1.4, z: az }, b = { x: bx, y: 1.4, z: bz };
  for (const c of boxes) { if ((c.x1 - c.x0 < 1 && c.z1 - c.z0 < 1) || c.tag === 'pole' || c.tag === 'hide' || inside(b, c, .3)) continue; if (hitBox(a, b, c, 0) < 1) return false; }
  return true;
}

export function makePlayer({ scene, cam }) {
  let i = 0; try { i = +localStorage.getItem(KEY) ? 1 : 0; } catch {}
  const man = makePerson({ shirt: 0x1556a6, pants: 0x24405f, hair: 0x1b1512, hat: 0xd2281f }), g = man.g; g.visible = false; scene.add(g);
  { // 掛脖子的毛巾和胸前口袋的扳手
    const w = std(0xf4f1e6, .95), steel = std(0xc8d0d5, .3, .7); mesh(rbox(.34, .07, .27, .03), w, 0, 1.36, 0, g); for (const s of [-1, 1]) mesh(rbox(.08, .3, .03, .012), w, s * .1, 1.22, .14, g);
    mesh(rbox(.03, .16, .02, .006), steel, .13, 1.08, .14, g); mesh(rbox(.1, .28, .03, .01), std(0xd2281f, .8), -.12, .72, -.12, g);
  }
  wear(man, '老闆', { dirt: true });
  let dist = 3, face = 0, snap = true, shoulder = .58; const piv = new THREE.Vector3(), to = new THREE.Vector3(), side = new THREE.Vector3(), hidden = [];
  return {
    man, hidden, names: NAMES, get i() { return i; }, get name() { return NAMES[i]; }, get third() { return i === 0; }, get dist() { return dist; },
    next() { return this.set(i ? 0 : 1); }, set(n) { i = n ? 1 : 0; snap = true; try { localStorage.setItem(KEY, i); } catch {} return NAMES[i]; },
    reset() { snap = true; }, face(a) { face = a; },
    show(on) { g.visible = !!on && i === 0 && dist > .95; },
    // o：{ me, dx, dz（這一格走了多少）, boxes, walls, cars, people, roof（室內天花板高度）, ground }
    tick(dt, t, o) {
      const me = o.me, tall = innerHeight > innerWidth, moving = Math.hypot(o.dx, o.dz) > dt * .4; hidden.length = 0;
      if (moving) face = Math.atan2(o.dx, o.dz); const y0 = g.rotation.y; g.rotation.y = snap ? face : y0 + wrap(face - y0) * (1 - Math.exp(-dt * 12));
      g.position.set(me.x, .07, me.z); man.tick(t, moving, false);
      let fov;
      if (i) { cam.position.set(me.x, 1.62 + Math.sin(me.bob) * .018, me.z); cam.rotation.set(me.pitch, me.yaw, 0); fov = tall ? 80 : 70; dist = 0; }
      else {
        const pitch = clamp(me.pitch - .14, -1.2, .5), want = tall ? 3.5 : 3.1, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), cp = Math.cos(pitch); fov = tall ? 76 : 66;
        piv.set(me.x, 1.62, me.z); shoulder = lerp(shoulder, o.talk ? .95 : .58, snap ? 1 : 1 - Math.exp(-dt * 5)); side.set(me.x + cy * shoulder, 1.62, me.z - sy * shoulder);
        const near = (a, b) => { let k = 1; for (const c of o.boxes) { const thin = c.x1 - c.x0 < 1 && c.z1 - c.z0 < 1; k = Math.min(k, hitBox(a, b, c, thin ? .32 : PAD)); } for (const w of o.walls || []) k = Math.min(k, hitWall(a, b, w)); for (const c of o.cars) k = Math.min(k, hitCar(a, b, c)); return k; };
        const s = near(piv, side); piv.lerp(side, s < 1 ? Math.max(0, s - .1) : 1);
        to.set(piv.x + sy * cp * want, clamp(piv.y - Math.sin(pitch) * want, .35, o.roof || 99), piv.z + cy * cp * want);
        const k = near(piv, to), aim = Math.max(.05, (k < 1 ? k * want - .08 : want)); dist = snap || aim < dist ? aim : lerp(dist, aim, 1 - Math.exp(-dt * 4));
        cam.position.lerpVectors(piv, to, dist / want); cam.rotation.set(pitch, me.yaw, 0);
      }
      // 擋在鏡頭前的人暫時不畫，免得整片都是衣服的顏色
      for (const p of o.people) { const q = p.position, ex = cam.position.x - me.x, ez = cam.position.z - me.z, l = ex * ex + ez * ez, u = l > .01 ? clamp(((q.x - me.x) * ex + (q.z - me.z) * ez) / l, 0, 1) : 0, d = Math.hypot(q.x - me.x - ex * u, q.z - me.z - ez * u); if (Math.hypot(q.x - cam.position.x, q.z - cam.position.z) < .55 || i === 0 && u > .35 && d < .38) hidden.push(p); }
      if (Math.abs(cam.fov - fov) > .05) { cam.fov = snap ? fov : lerp(cam.fov, fov, 1 - Math.exp(-dt * 8)); cam.updateProjectionMatrix(); }
      snap = false; this.show(true);
    },
  };
}
