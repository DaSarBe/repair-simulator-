// 遊戲主程式：流程、修車、開車、介面
import * as THREE from 'three';
import { clamp, lerp, pick, rand, tween, tickTweens, mesh, std, FONT, TAU } from './util.js';
import { CARS, AUTOS, KINDS, PEOPLE, PLACES, GOOD, LATE, SLOW, DENT, LOOSE, UPGRADES, SHOP, MODS, modOf, PART_PAY, THRIFTY } from './data.js';
import { RUSH_MIN, SLOW_MIN, instant, order, onWay, minLeft, arrived } from './orders.js';
import { makePour } from './pour.js';
import { buildCar, MAT } from './car.js';
import { buildBike, loadBike, isBikeReady, upgradeTraffic, tickRiders, LIFT } from './bike.js';
import { BIKE_RATE, NO_CAR, BIKES, BIKE_OWNERS, BIKE_ONLY, BIKE_PAINT, bikeKinds, bikeFault, BIKE_ZONES, FALL_SAY, FALL_BIKE, FALL_WHO, EV_FALL, RUSH_FAST, RUSH_OK, RUSH_EXTRA, RUSH_TAG, COURIER, EV_IN, EV_TEST_OK, EV_TEST_BOOT, EV_ARRIVE,
  NOCHARGE_RATE, NOCHARGE_FEE, NOCHARGE_SCAM, NOCHARGE_CAUGHT, NOCHARGE_BONUS, NOCHARGE_PENALTY, NOCHARGE_CREW, NOCHARGE_SAY, NOCHARGE_CLUE, NOCHARGE_HONEST, NOCHARGE_BELIEVE, NOCHARGE_UNPLUG, NOCHARGE_RECHECK, CREW_NOCHARGE } from './bikedata.js';
import { sweepPeople, loadPerson, wear, warmWith, seedOf } from './people.js';
import { openBackup } from './backup.js';
import { buildWorld, makePerson, makeCat, makeTraffic, tickTraffic, BAYS, DEST, NODES, LINKS, RX, RZ, RW } from './world.js';
import * as A from './audio.js';
import { TIERS, newInv, newMarket, rollMarket, tipWords } from './pc.js';
import { makePhone } from './phone.js';
import { ic } from './icons.js';
import { makeNight } from './night.js';
import { buildTowTruck, attach, tickTow, detach, hazard } from './tow.js';
import { applyMods, paintCar } from './mods.js';
import { loadCars, tickCars, personalize, rest as carsRest } from './newcar.js';
import { makeTrack } from './track.js';
import { makeRace } from './race.js';
import { makeScaler } from './quality.js';
import { titleKeeper } from './keeper.js';
import { buildRace } from './racecar.js';
import { pickRivals } from './rivals.js';
import { makePit } from './pit.js';
import { rollRacers, fromCrew, effective, gainRace, radio, raceDay, nextRace, fameGain, fameLevel, newRaceCar, carStats, sellPrice, RACECARS, TUNE, RACER_AD, MAX_RACERS, HOT_COST } from './racers.js';
import { makeView } from './view.js';
import { makePlayer, clearSight } from './player.js';
import { makeToast, makeNotes, makeGuide } from './guide.js';
import { makeShop } from './shop.js';
import { rollApplicants, plan, pay as payCrew, lines, makeWorker, scrapValue, overtime, hushFee, wageOf } from './crew.js';
import { makeDuel } from './duel.js';
import { rollBookings, lacking } from './book.js';
import { makeHeist } from './heist.js';
import { caughtFine, heatPace, tipUp, raidOdds, heatNote, GUARD, SCRAP, stolenTier, carValue, gearPay, boothPay, duelLevel } from './law.js';
import { addStars, seedStars, starLevel } from './rep.js';
import { newGoals, fixGoals, countCustomer } from './goals.js';
import { LEAGUE, leagueDay, topTier, recordRace } from './league.js';
import { makeGoalUI, SPOT } from './goalview.js';
import { VICTIM, SAME, COP, CAUGHT, RAID, RAIDOK, HIDE, PAPER, MODGOOD, MODBAD, RADIO3, CATCH, CATCH2, VIRTUE, HOTRACE, LAMPSAY } from './nighttalk.js';
import { NEWS_SAY, SMALLTALK, STREET, RADIO } from './news.js';
import { LAMP_AVATAR } from './avatar.js';
const { sfx } = A, $ = s => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z);
const body = document.body, view = $('#view');
const nt = n => '$' + Math.round(n).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ===== 畫面 =====
const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' });
let touch = matchMedia('(pointer:coarse)').matches, ratio = Math.min(devicePixelRatio, touch ? 1.5 : 2);
if (touch) body.classList.add('touch');
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = touch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xcfe0e0, 90, 330);
const cam = new THREE.PerspectiveCamera(70, 1, .04, 700); cam.rotation.order = 'YXZ'; scene.add(cam);
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const hemi = new THREE.HemisphereLight(0xdcefff, 0xc4b196, 2.1), garageLights = []; scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b4, 3), SUN = V(-26, 34, 40); sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 130 }); scene.add(sun, sun.target);
for (const x of [-3.3, 3.5]) { const l = new THREE.PointLight(0xfff4dc, 15, 14, 1.4); l.position.set(x, 3.9, -1.5); scene.add(l); garageLights.push(l); }
{ // 給車漆用的反射環境
  const e = new THREE.Scene(), g = new THREE.SphereGeometry(10, 16, 12), c = [], p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10, k = new THREE.Color(y < -.05 ? 0x6b655c : 0xffffff).lerp(new THREE.Color(0x5aa0d8), clamp(y * 1.2, 0, 1)); c.push(k.r, k.g, k.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); e.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const x of [-4, 0, 4]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, .1, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 4.6) })); m.position.set(x, 6, 0); e.add(m); }
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(e, .02).texture; scene.environmentIntensity = .55;
}

// ===== 狀態 =====
const G = { money: 3000, up: {}, served: 0, starSum: 0, jobs: [null, null, null, null, null, null], next: [2, 0, 3, 5, 7, 9], cat: false, n: 0, day: 1, time: 480, inv: newInv(), market: newMarket(1), log: [], comeback: [], greeted: {}, bookings: [], mods: {}, heat: 0, known: {}, bag: [], victims: [], due: [], hot: {}, own: null, tease: 0, heist: null, lv: 1, build: 0, crew: [], applicants: [], ad: false, scrap: {}, swaps: [], grudge: {}, fame: 0, racers: [], rapps: [], rad: false, racecar: null, best: 0, ghost: null, raced: 0, races: 0, wins: 0, tut: 0, seen: {}, tips: {}, debt: 0, stars: [], orders: [], towing: null, goals: newGoals(), guard: 0, caughtAt: {}, duelWins: 0, nochargeDay: 0, unplugged: [] };
let goalUI = null;
let paid = false, lampGuy = null, lampN = 0, H, mine = null, mark = null, hiding = null, noiseT = 0, W, night, tow, spots = [], folks = [], nav = 0, sel = null, turning = false, radioT = 8, saveT = 0, traffic = [], mode = 'title', back = 'walk', T = 0, focus = null, drive = null, chase = null, held = null, busy = false, radioOn = false, wrench = 'off';
const me = { x: 0, z: -1.6, yaw: Math.PI, pitch: 0, bob: 0 };
let phone = null, hero = null, guide = null, auto = null, nudge = null, turnedAt = -9, obj = {}; // 主角、提示、自動走路、鏡頭輕推、目前目標
const viewer = makeView({ cam }); let viewHold = false;
const keys = {}, stick = { x: 0, y: 0 }, ped = { gas: 0, brake: 0 };
const PHONE_OK = ['walk', 'chase', 'drive']; // 這些時候可以拿手機
function setMode(m) { mode = m; if (phone && phone.on && !PHONE_OK.includes(m)) phone.close(); body.className = (touch ? 'touch ' : '') + m + (busy ? ' fading' : '') + (m === 'gp' && racing && racing.driver ? ' boss' : '') + (m === 'gp' && pitGame && pitGame.active ? ' pitting' : '') + (hero && hero.third ? ' third' : '') + (phone && phone.on ? ' has-phone' : ''); if (m !== 'walk') auto = nudge = null; if (hero && m !== 'walk' && m !== 'dialog' && m !== 'chase') hero.show(false); $('#eye span').textContent = viewer.name; }
function lock() { if (!touch && !(phone && phone.on) && document.pointerLockElement !== view) try { const p = view.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch {} }
const unlock = () => document.pointerLockElement && document.exitPointerLock();
const toastQ = makeToast(); function toast(t, s = 2.4) { toastQ.push(t, s); }
// 有人傳訊息來：滑出一條通知，點了直接開到那一頁。手機已經拿在手上就只用小字提醒
const notes = makeNotes(to => { if (phone && PHONE_OK.includes(mode) && !busy) { const i = to.indexOf(':'); i < 0 ? phone.open(to) : phone.open(to.slice(0, i), to.slice(i + 1)); } });
const BUZZ = 'fix-anything-buzz'; let buzz = true; try { buzz = localStorage.getItem(BUZZ) !== '0'; } catch {}
function note(icon, who, text, to = '', warn = false) {
  warn ? sfx.alert() : sfx.msg(); if (buzz) try { navigator.vibrate && navigator.vibrate(warn ? [60, 60, 60] : 50); } catch {} if (phone && phone.on) return toast(`${who}：${text}`, 3.5);
  notes.push({ icon, who, text, to, warn }); const b = $('#phoneb'); b.classList.remove('buzz'); void b.offsetWidth; b.classList.add('buzz');
}
// 轉場：中途出錯或計時器被手機暫停，都一定會亮回來
let fades = [];
function fade(text, mid, end) {
  if (phone) phone.close(); busy = true; auto = null; $('#fade span').textContent = text; body.classList.add('fading'); const f = { at: performance.now(), n: 0 }; fades.push(f);
  const safe = g => { try { g && g(); } catch (e) { console.error(e); } };
  f.mid = () => { if (f.n) return; f.n = 1; safe(mid); if (!Number.isFinite(me.x + me.z)) { me.x = 0; me.z = 5; } if (hero) { hero.reset(); if (mode === 'walk') safe(() => walkTick(0)); } setTimeout(f.out, 850); };
  f.out = () => { if (!f.n) f.mid(); if (f.n > 1) return; f.n = 2; fades = fades.filter(x => x !== f); if (!fades.length) { busy = false; body.classList.remove('fading'); } safe(end); };
  setTimeout(f.mid, 520);
}
const fadeGuard = () => { for (const f of [...fades]) if (performance.now() - f.at > 4000) f.out(); };
const logMoney = (n, why) => { G.log.push({ day: G.day, text: `${why} ${n < 0 ? '−' : '+'}${nt(Math.abs(n))}` }); G.log.splice(0, G.log.length - 80); };
// 所有的錢都走這裡。付不出來的記成欠款（G.debt），之後每筆收入先還一半；不會破產
function cash(n, why) {
  n = Math.round(n); const short = Math.max(0, -n - G.money); G.money = Math.max(0, G.money + n); if (why) logMoney(n, why);
  if (short) { G.debt += short; toast(`錢不夠，${nt(short)} 先欠著，記在牆上`, 3.5); } else if (n > 0 && G.debt > 0) { const back = Math.min(G.debt, Math.ceil(n / 2)); G.money -= back; G.debt -= back; logMoney(-back, G.debt ? `還欠款（剩 ${nt(G.debt)}）` : '欠款還清'); }
  hud(); save();
}
// rate：一位客人的評價。badName：額外扣口碑（被抓、爽約），不算客人數
const repTier = () => starLevel(G.stars).text.slice(0, 4), repTold = was => { if (repTier() !== was) note('talk', '口碑', starLevel(G.stars).text, 'book'); }; // 跨過等級才通知一次
const rate = s => { const was = repTier(); G.served++; countCustomer(G.goals, s, G.day); G.starSum += s; G.stars = addStars(G.stars, s); repTold(was); }, badName = (n = 1, s = 1) => { const was = repTier(); for (let i = 0; i < n; i++) G.stars = addStars(G.stars, s); repTold(was); save(); };
const repLine = (a, b = starLevel(G.stars).avg) => `<p>口碑${b > a ? '上升' : b < a ? '下降' : '沒變'}（${a} → ${b}）</p>`; // 收據上的一行
const hm = t => { t = Math.round(t) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const clock = () => { const t = Math.floor(G.time / 10) * 10 % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const openHours = () => G.time < 1140, freeBay = () => [0, 1, 2, 3, 4, 5].find(i => !G.jobs[i] && bayOpen(i));

// ===== 存檔（存在這台裝置的瀏覽器） =====
const KEY = 'fix-anything-garage'; let dirty = false, live = false;
function save() { dirty = true; }
function writeSave() {
  if (!live) return; dirty = false;
  const { tut, seen, money, up, served, starSum, cat, n, day, time, inv, market, log, comeback, bookings, mods, heat, known, bag, victims, due, hot, own, tease, lv, build, crew, applicants, ad, scrap, swaps, grudge, fame, racers, rapps, rad, racecar, best, ghost, raced, races, wins, grime, tips, debt, stars, orders, towing, goals, guard, caughtAt, duelWins, nochargeDay, unplugged } = G;
  const jobs = G.jobs.map(j => j && (['repair', 'ask', 'drivein'].includes(j.state) || j.crew && j.state === 'leaving') && !j.gone ? { ask: !['repair', 'leaving'].includes(j.state), askP: j.askP, tested: j.tested, touched: j.touched, sour: j.sour, dry: j.dry, coach: j.coach, byCrew: j.byCrew, swap: Object.fromEntries(swapped(j).map(p => [p.id, p.swap])), who: j.p.name, car: j.car.spec.id, faults: j.faults, ks: j.ks, bad: Object.values(j.car.parts).filter(p => p.bad).map(p => p.id), tiers: Object.fromEntries(Object.values(j.car.parts).filter(p => p.tier).map(p => [p.id, p.tier])), loose: j.car.bolts.map((b, i) => b.state === 'out' ? [i, 0] : b.stripped ? [i, -1] : b.tight < .99 ? [i, b.tight] : 0).filter(Boolean), wait: j.wait, line: j.line, found: j.found, patience: j.patience, pmax: j.pmax, mult: j.mult, catIn: !!(j.cat && !j.cat.gone), mod: j.mod, victim: j.victim, color: j.car.spec.color, accent: j.car.spec.accent, t0: j.t0, nocharge: j.nocharge, scam: j.scam, charge: j.car.electric ? j.car.charge : undefined, carMods: j.car.mods, stolen: Object.values(j.car.parts).filter(p => p.stolen).map(p => p.id), damage: j.damage, ...(j.crew ? { crew: j.crew, plan: j.plan, prog: j.prog, ready: G.crew.find(m => m.id === j.crew)?.st === 'deliver' ? 5 : j.ready } : {}) } : null);
  for (const { bay, q } of benched) { const i = jobs[bay] ? jobs.findIndex(x => !x) : bay; if (i >= 0) jobs[i] = q; } /* 機車模型載不到時先收著，不能弄丟 */
  try { localStorage.setItem(KEY, JSON.stringify({ v: 2, tut, seen, money, up, served, starSum, cat, n, day, time, inv, market, log, comeback, bookings, mods, heat, known, bag, victims, due, hot, own, tease, lv, build, crew: crew.map(({ askLater, next, t, ...m }) => m), applicants, ad, scrap, swaps, grudge, fame, racers, rapps, rad, racecar, best, ghost, raced, races, wins, grime, tips, debt, stars, orders, towing, goals, guard, caughtAt, duelWins, nochargeDay, unplugged, heist: H.save(), jobs })); } catch {}
}
let benched = []; // 存檔裡的機車客人，模型還沒載到
const savedText = () => readSave() && localStorage.getItem(KEY);
function readSave() { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && d.v === 2 && d.inv && d.market ? d : null; } catch { return null; } }
function restore(d) {
  const { jobs, v, ...rest } = d; Object.assign(G, rest); if (!d.stars) G.stars = seedStars(G.starSum, G.served); G.goals = fixGoals(d.goals, G.wins); if (d.tut === undefined) { G.tut = d.served > 0 || d.day > 1 ? 1 : 0; G.seen = G.tut ? Object.fromEntries(INTRO.map(i => [i.id, 1])) : {}; } const base = newInv(); for (const k in base) G.inv[k] = { ...base[k], used: 0, std: 0, mod: 0, ...G.inv[k] }; if (G.market) G.market.rates = { ...newMarket(G.market.day).rates, ...G.market.rates }; /* 舊存檔沒有機車零件的行情 */
  hero.man.dirty?.(G.grime || 0); if (G.up.bay2) W.tape.visible = false; if (G.cat) { G.cat = false; adopt(); }
  if (G.own) makeMine(); if (G.racecar) makeRc(); for (const m of G.crew) { m.next = null; m.t = 0; addWorker(m); }
  benched = []; (jobs || []).forEach((q, bay) => restoreJob(q, bay));
}
function restoreJob(q, bay) {
    const p = q && PEOPLE.find(p => p.name === q.who), spec = q && CARS.find(c => c.id === q.car); if (!p || !spec) return;
    if (spec.bike && !isBikeReady(spec.id)) return benched.push({ bay, q });
    const j = makeJob(p, q.color === undefined ? spec : { ...spec, color: q.color, ...(q.accent === undefined ? {} : { accent: q.accent }) }, [], q.wait); Object.assign(j, { t0: q.t0 ?? stamp(), nocharge: q.nocharge, scam: q.scam }); if (q.charge !== undefined) j.car.setCharge?.(q.nocharge ? 0 : q.charge); Object.assign(j, { byCrew: q.byCrew, mod: q.mod, victim: q.victim, bay, faults: q.faults, ks: q.ks, line: q.line, found: q.found, patience: q.patience, pmax: q.pmax, mult: q.mult, state: q.ask ? 'ask' : 'repair', askP: q.askP, tested: !!q.tested, touched: q.touched ?? true, sour: q.sour, dry: q.dry, coach: q.coach }); G.jobs[bay] = j;
    for (const p of Object.values(j.car.parts)) { p.setBad(q.bad.includes(p.id)); if (q.tiers[p.id]) { p.tier = q.tiers[p.id]; p.isNew = true; } }
    for (const [i, t] of q.loose) { const b = j.car.bolts[i]; if (!t) { b.state = 'out'; b.mesh.visible = false; } else if (t < 0) { b.stripped = true; b.tight = .5; } else b.tight = t; } for (const id in q.swap || {}) j.car.parts[id].swap = q.swap[id]; if (q.carMods) dress(j.car, q.carMods); (q.stolen || []).forEach(id => gonePart(j.car, id)); j.car.bolts.forEach(b => look(b));
    if (q.catIn) putCat(j); j.damage = q.damage || 0; j.car.root.position.set(BAYS[bay].x, 0, BAYS[bay].z); if (q.crew) crewResume(j, q); if (q.ask) { j.man.g.visible = true; j.man.g.position.set(BAYS[bay].x - 2.35, .07, 2.6); j.man.g.rotation.y = .4; } else if (j.wait) { j.man.g.visible = true; j.man.g.position.set((SEATS[bay] || SEATS[0])[0], .07, (SEATS[bay] || SEATS[0])[1]); j.man.g.rotation.y = -2.2 + Math.PI; }
    if (j.car.bike) { j.car.parked = true; j.car.lift = needsLift(j) ? LIFT : 0; j.car.root.position.y = j.car.lift; }
}
function unbench() { // 模型晚到：把先收著的機車客人放回車位
  const l = benched; benched = []; for (const { bay, q } of l) { const i = !G.jobs[bay] && bayOpen(bay) ? bay : freeBay(); if (i === undefined) benched.push({ bay, q }); else restoreJob(q, i); }
}

// 讀檔時讓小弟接著原本的進度做
function crewResume(j, q) {
  const m = G.crew.find(m => m.id === q.crew); if (!m || !q.plan || j.state !== 'repair') return;
  Object.assign(j, { crew: m.id, plan: q.plan, prog: q.prog || 0, stop: -1 });
  if (q.ready > 0) { j.ready = q.ready; m.st = 'ready'; m.doing = '等你驗收'; const c = j.car.root.position; workers.get(m.id).g.position.set(c.x - 1.9, .07, c.z + j.car.L / 2 + .8); return; }
  m.st = 'work'; m.doing = `修${j.p.name}的車`; if (!j.car.bike && j.faults.some(id => j.car.parts[id].bad && /wheel|brake/.test(id))) { j.car.lift = .95; j.car.root.position.y = .95; W.arms[j.bay].position.y = 1.05; }
}

// ===== 對話與面板 =====
let sayT, sayDone;
// 連點跳過文字時，不會順手按到剛出現的選項
function say(name, text, choices) {
  if (mode !== 'dialog') back = mode; setMode('dialog'); unlock(); sfx.talk();
  const e = $('#say'); e.style.display = 'block'; e.classList.toggle('deal', choices.some(c => c.sub)); e.children[0].textContent = name; const p = e.children[1], d = e.children[2]; let i = 0; p.textContent = ''; d.innerHTML = '';
  const show = () => { clearInterval(sayT); sayDone = null; p.textContent = text; const at = performance.now(); choices.forEach((c, k) => { const b = document.createElement('button'), add = (tag, t, cls) => { const q = document.createElement(tag); q.textContent = t; if (cls) q.className = cls; b.append(q); }; if (c.sub) { const [n, $$] = c.t.split('：'); add('span', n, 'deal-name'); add('b', $$ || '', 'num'); add('small', c.sub); b.className = ['ok', 'warn'][k] || ''; } else { add('span', c.t); if (k) b.className = 'ghost'; } if (choices.length > 1) add('kbd', k + 1); b.onclick = q => { if (q.isTrusted && performance.now() - at < 250) return; sfx.click(); e.style.display = 'none'; setMode(back); if (back === 'walk') lock(); c.fn && c.fn(); }; d.append(b); }); };
  sayDone = show; clearInterval(sayT); sayT = setInterval(() => { i++; p.textContent = text.slice(0, i); if (i >= text.length) show(); }, 28);
}
$('#say').onclick = () => sayDone && sayDone();
function panel(html, wire) { if (mode !== 'dialog') back = mode; setMode('dialog'); unlock(); $('.sheet').innerHTML = html; $('#panel').classList.add('up'); wire && wire($('.sheet')); }
function closePanel(relock = true) { $('#panel').classList.remove('up'); setMode(back); if (relock && back === 'walk') lock(); }
// 第一單只講修車；其他系統等賺到錢再一個一個介紹。說明也只列已經介紹過的
const INTRO = [
  { id: 'shop', name: '進貨', when: () => G.served >= 1, text: '第一筆錢入袋！零件用完了，手機的「叫料」就能訂，約 30 分鐘送到。跟料件王殺價，嘴上會唸，手會打折。', help: '手機「叫料」可以買零件、殺價、賣庫存，約 30 分鐘到；修車時叫外送約 15 分鐘到。殺價成功只算 3 個。二手便宜，但只能收客人六成，還可能隔天又壞。' },
  { id: 'grow', name: '擴建', when: () => G.served >= 2, text: '手機「帳本」會幫你算下一個目標還差多少錢。先到「廠房」把第二個車位買下來，一次就能收兩台車。', help: '手機「廠房」買機械。買齊後付擴建費，睡一晚車廠就變大。' },
  { id: 'tow', name: '拖吊車', when: () => G.served >= 3 && spots.length > 0, text: '門口那台拖車是你的。路邊有人拋錨，開過去拖回來，拖吊費另外算。', help: '路邊有人拋錨時，開門口的拖車去拖回來。' },
  { id: 'crew', name: '小弟', when: () => G.served >= 5, text: '忙不過來的話，手機「人手」可以貼徵人啟事。小弟會自己接客、修車，交車前叫你驗收。來的人都有點怪，看緣分。', help: '手機「人手」可以貼徵人啟事。小弟會自己接客、修車、交車，交車前會叫你驗收。走到他旁邊驗收拿全額；放著讓他自己交，工錢打折又沒小費。日薪隨等級漲，欠薪他不會走，但會擺臭臉。' },
  { id: 'swap', name: '偷換零件', when: () => G.served >= 6, text: '有些師傅會把客人的好零件換成自己的舊貨……我只是說有些師傅。被發現就賠錢，或是以德服人。', help: '拆下客人的好零件可以偷換成自己的，被發現就賠錢，或以德服人。' },
  { id: 'book', name: '改車預約', when: () => G.served >= 4 && G.time >= 840, text: '有人傳訊息想晚上來改車。先看他要什麼零件，沒貨就先買好。', help: '手機「訊息」會有人約晚上來改車，先看好要什麼零件。' },
  { id: 'night', name: '晚上的街道', when: () => G.served >= 4 && G.time >= 1080, text: '天黑以後，路邊的車沒人顧。螺絲轉太久會吵醒人，有人醒了就躲進子母車。別說是我教的。', help: '晚上七點後，路邊的車可以下手。想知道哪台值錢，傳訊息問路燈哥，付完錢到電線桿下跟他拿。螺絲轉太久會吵醒人；被抓到會罰錢，贓物沒收。被追時逃回車廠，員警會在門口守一陣子。風聲太大，客人會變少、情報會漲價。' },
  { id: 'team', name: '車隊', when: () => G.served >= 8, text: '大碰灣週末有比賽。手機「人手」裡的車隊可以買賽車、簽車手，平日也能去練習跑計時。', help: '手機「人手」的車隊可以買賽車、簽車手，再到門口的賽車旁邊出發。週六、週日比賽，平日練習。' },
  { id: 'rush', name: '趕時間的客人', when: () => G.jobs.some(j => j && j.p.rush), text: '那個外送的阿迅很急，耐心只有別人一半。從他進門到交車越快，小費越多；拖太久他的餐冷掉，一毛小費都不給。', help: '外送員阿迅趕時間：快修小費兩倍，太慢沒小費。' },
  { id: 'ev', name: '電動車', when: () => G.jobs.some(j => j && j.car.electric), text: '電動車沒有引擎可以聽，要看儀表、掀坐墊抽電池看接點、拆右邊側蓋看控制器。還有，先確認它是不是只是沒電。', help: '電動車會壞電池接點、控制器、來令片和輪胎。接點要先掀坐墊抽出兩顆電池；控制器在右側蓋裡。有時候只是沒充電，要不要照實說看你。' },
  { id: 'collect', name: '收藏和聯賽', when: () => G.lv >= 3, text: '廠蓋這麼大，總要有點夢想。手機多了「收藏」：拍賣、穀倉、冠軍、老客人，稀有車到處都是。聯賽打得好，還能往上爬。', help: '手機「收藏」看稀有車、聯賽和獎牌。車廠蓋到大型維修廠後開放收藏，可以擺一台在門口展示。' },
];
let introT = 0;
function introTick(dt) { // 閒下來才介紹，一次一個
  if (!G.tut || mode !== 'walk' || phone.on || !indoor() || away || H.state !== 'calm' || auto || G.jobs.some(j => j && (j.state === 'ask' || j.state === 'drivein'))) return;
  if ((introT -= dt) > 0) return; const i = INTRO.find(i => !G.seen[i.id] && i.when()); if (!i) { introT = 3; return; }
  introT = 75; G.seen[i.id] = 1; save(); note('msg', '隔壁里長伯', `傳訊息跟你說「${i.name}」的事`, 'msg:chief');
}
function helpHtml() {
  const more = INTRO.filter(i => G.seen[i.id]).map(i => `<li><b>${i.name}</b>：${i.help}</li>`).join('');
  return `<h3>怎麼玩</h3><ul><li>跟客人講話，談好價錢。</li><li>到車門旁邊試發動，聽哪裡怪。</li><li>到輪子或車頭旁邊開始修，壞的換新，螺絲鎖到<b>綠色區放開</b>，指針進紅色就鎖花。</li><li>修好找客人交車收錢。</li>${more}</ul><p>${touch ? '左下搖桿走路，滑動畫面看四周。可以直接點客人或車子。點左上角那一行字，會帶你走過去。' : 'WASD 走路，滑鼠看四周，E／F 互動，也可以直接點客人或車子。T 帶你走到目標，Tab 拿手機，V 切換視角，Q 離開維修。開車時按 R 回到路上。'}</p>`;
}
function buyUpgrade(id) { const u = UPGRADES.find(u => u.id === id); if (!u || G.up[id] || G.money < u.cost) return; G.up[id] = 1; cash(-u.cost, '買' + u.name); sfx.coin(); if (id === 'bay2') { W.tape.visible = false; G.next[1] = 4; } applyShop(); toast('買了' + u.name); }
const pc = () => phone.open('parts'); // 車廠的電腦只剩捷徑，東西都在手機裡
const phoneCtx = () => ({ order: (k, t) => order(G, k, t, SLOW_MIN), onWay: (k, t) => { const l = onWay(G, k, '', t); return l.length ? { n: l.length, min: minLeft(G, l[0]) } : null; }, slowMin: SLOW_MIN, inv: G.inv, market: G.market, money: G.money, cash: n => cash(n), up: G.up, UPGRADES, buyUpgrade, day: G.day, clock: clock(), log: G.log, toast, sfx, onChange: save, lampAvatar: LAMP_AVATAR, bookings: G.bookings, mods: G.mods, hourNow: G.time, crew: crewCtx(), shop: { lv: G.lv, pending: !!G.build, expand }, scrap: G.scrap, sellScrap, team: teamCtx(), meetLamp: () => leadTo('lampguy', lampGuy.g.position),
  dark: { open: G.time >= 1140, heat: G.heat, targets: H.list.filter(e => !e.gone).map(tipCar), buy: (id, lv, cost) => { if (G.money < cost) return false; G.tips[id] = { lv, cost: cost + (G.tips[id]?.cost || 0) }; cash(-cost, '跟路燈哥買情報'); return true; } } });
// 路燈哥：手機付錢，到電線桿下當面拿
const tipCar = e => ({ id: e.id, car: e.spec.name, place: e.place, value: e.value, sleep: hm(e.sleepAt), up: tipUp(G.heat), known: G.known[e.id] || 0, paid: G.tips[e.id]?.lv || 0 });
const owed = () => Object.keys(G.tips).length;
function takeTips() {
  const q = Object.entries(G.tips).map(([id, t]) => { const e = H.list.find(e => String(e.id) === id); if (!e || e.gone) { cash(t.cost, '路燈哥退錢'); return '你問的那台剛剛不見了。錢還你，我是有職業道德的燈。'; } G.known[id] = t.lv; return tipWords(G.day, tipCar(e), t.lv); });
  G.tips = {}; save(); const next = () => { const t = q.shift(); if (t) say('路燈哥', t, [{ t: q.length ? '還有呢？' : '了解，我什麼都沒聽到', fn: next }]); }; next();
}
// ===== 手機要的資料 =====
function leadTo(id, p) { if (mode !== 'walk') return toast(mode === 'drive' ? '先下車再走過去' : '現在走不開'); phone.close(); const c = cands(400).find(c => c.id === id); goTo(c ? { ...standBy(c), id: c.id } : { x: p.x, z: p.z, r: 2, look: p }); }
function doGoal() { if (obj.open) { const [a, b] = obj.open.split(':'); return phone.open(a, b); } if (mode === 'walk') { phone.close(); followGoal(); } }
function jobCards() {
  const l = [], idleOne = G.crew.find(m => m.st === 'idle' && !m.out);
  for (const j of G.jobs) { if (!j || !['ask', 'repair'].includes(j.state)) continue;
    const c = j.car.root.position, k = { id: 'job' + j.bay, title: `${j.p.name}的${j.car.spec.name}`, tag: `車位 ${j.bay + 1}`, rows: [], acts: [] }, go = (id, p) => k.acts.push(['go-' + j.bay, '帶我過去', () => leadTo(id, p), 'hot']); l.push(k);
    if (j.p.rush) k.rows.push(['趕時間', `快修小費多（已過 ${waited(j)} 分）`, 'bad']);
    if (j.state === 'ask') { k.hot = true; k.rows.push(['客人', '在等你招呼', 'bad']); if (!j.mod && G.tut) k.meter = (j.askP ?? 1) * 100; go('man' + j.bay, j.man.g.position); continue; }
    if (j.mod) { for (const w of j.mod.wants) k.rows.push([modOf(w).name, wantDone(j, w) ? '裝好了' : has(j, w) ? '要裝' : '缺貨', wantDone(j, w) ? 'good' : has(j, w) ? '' : 'bad']); k.rows.push(['零件', j.mod.bring ? '客人自己帶' : '我們出'], ['講好', nt(j.mod.offer)]); go('car' + j.bay + '.door-1', c); if (j.mod.wants.some(w => !has(j, w) && !wantDone(j, w))) k.acts.push(['buy-' + j.bay, '打開叫料', () => phone.open('parts', 'mods'), '']); continue; }
    const f = [...new Set(j.found)].map(k => KINDS[k].name), m = crewOf(j); k.quote = j.line; k.rows.push(['哪裡壞', f.length ? f.join('、') : j.nocharge && j.tested ? '好像只是沒電' : '還不知道', f.length ? 'bad' : ''], ['講好', j.nocharge ? '檢查看看再說' : nt(quote(j, j.mult || 1))]);
    if (m) { k.rows.push([m.name, j.ready > 0 ? '等你驗收' : '在修']); if (j.ready > 0) k.hot = true; } else k.rows.push(...G.orders.filter(o => o.who === j.p.name).slice(0, 1).map(o => ['外送', `${KINDS[o.kind].name}還有 ${minLeft(G, o)} 分`]), j.wait ? ['客人', j.eye ? '正在看你' : '在滑手機'] : ['修好開去', PLACES[j.p.home]]);
    if (j.wait) k.meter = j.patience / j.pmax * 100; go(m && j.ready > 0 ? 'crew' + m.id : 'car' + j.bay + '.' + doorOf(j), c);
    if (m && !(j.ready > 0)) k.acts.push(['stop-' + j.bay, `叫${m.name}停手，我來`, () => takeOver(j), 'line']); else if (!m && idleOne && !j.steal && !(focus && focus.j === j)) k.acts.push(['send-' + j.bay, `叫${idleOne.name}去修`, () => crewTake(idleOne, j), 'line']);
  }
  if (G.seen.tow || G.served >= 3) for (const s of spots) l.push({ id: 'spot-' + s.p.name, title: `${s.p.name}的車拋錨了`, tag: '拖吊', quote: s.line, rows: [['拖吊費', '$900']], acts: mode === 'drive' && drive.car === tow ? [['nav-' + s.p.name, '導航到這裡', () => navTo(s.D), 'hot']] : [['tow-' + s.p.name, '帶我去開拖車', () => leadTo('', tow.root.position), '']] });
  return l;
}
// ===== 導航：玩家自己選目的地，只指路。走路和開車共用，上下車不會消失 =====
let dest = null, flag = null, walkR = { len: 0, pts: [] }, walkRt = 0; // dest：{ id, name, D, ok() }；flag：點在地圖路上的旗子
const same = (a, b) => a && b && (a === b || a.x === b.x && a.z === b.z), spotD = o => ({ x: o.x, z: o.z, stop: { x: o.x, z: o.z } });
function setDest(id, name, D, ok) { dest = { id, name, D, ok }; walkRt = 0; setNav(); phone.close(); toast(`導航：${name}，跟著黃色箭頭`); }
function endDest(say) { const d = dest; if (!d) return; dest = null; if (d.id === 'flag') flag = null; walkR = { len: 0, pts: [] }; hideRoute(); if (drive && drive.free) { nav = Math.max(0, targets().findIndex(t => t && same(t.D, d.D))); setNav(); } if (say) { sfx.arrived(); toast(say); } }
function hideRoute() { arrows.forEach(a => a.visible = false); ring.visible = false; }
function navTo(D) { const s = spots.find(s => s.D === D); if (s) setDest('spot' + s.p.name, s.p.name + '的故障車', D, () => spots.includes(s)); }
function paintRoute(P, left, size = 1) { // 地上的黃箭頭；P 是從腳下到目的地的折線
  let i = 0; for (const a of arrows) a.visible = false;
  for (let s = 0; s < P.length - 1 && i < arrows.length; s++) { const a = P[s], b = P[s + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < .1) continue; const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L; while (left < L && i < arrows.length) { const m = arrows[i++]; m.visible = true; m.scale.setScalar(size); m.position.set(a.x + ux * left - (s ? uz * 1.6 : 0), .07, a.z + uz * left + (s ? ux * 1.6 : 0)); m.rotation.y = Math.atan2(-ux, -uz); left += 7 * size; } left -= L; }
}
function navTick(dt) {
  if (!dest) return; if (dest.ok && !dest.ok()) return endDest(`${dest.name}已經不在那裡了，導航取消`);
  if (mode === 'drive') { if (drive.free && !drive.link && !drive.hot && same(drive.D, dest.D) && drive.near && Math.abs(drive.v) < 3) endDest(`${dest.name}到了`); return; }
  if (mode !== 'walk') return; const S = dest.D.stop, m = Math.hypot(S.x - me.x, S.z - me.z); if (m < 4.5) return endDest(`${dest.name}到了`);
  if ((walkRt -= dt) < 0) { walkRt = .3; const q = nearestRoad(me.x, me.z), r = route(me.x, me.z, dest.D); if (m < 16) r.pts = [S]; else { r.pts.push(S); while (r.pts.length > 1 && Math.hypot(r.pts[0].x - me.x, r.pts[0].z - me.z) < 5) r.pts.shift(); } // 走到路口就指下一段
    r.len = r.pts.reduce((n, k, i, a) => n + Math.hypot(k.x - (i ? a[i - 1].x : me.x), k.z - (i ? a[i - 1].z : me.z)), 0); walkR = r; }
  if (H.state !== 'calm') return hideRoute(); paintRoute([{ x: me.x, z: me.z }, ...walkR.pts], 3, .6); ring.visible = true; ring.position.set(S.x, .05, S.z);
}
function dropFlag(px, py) { const r = nearestRoad(px * 180 - 90, py * 180 - 12); flag = { x: r.x, z: r.z, D: spotD(r) }; return 'flag'; }
const TOWN = { breakfast: '蛋餅香到路口都聞得到。', temple: '廟埕很大，停車不用錢。', betel: '霓虹燈晚上很亮，很好認。', farm: '鳳梨田中間，路很直。', fish: '水車轉個不停，小心路邊的狗。', mansion: '大門比我們車廠還大。' };
const rideHome = () => fade('搭便車回車廠……', () => { hiding = null; me.x = 0; me.z = 7; me.yaw = 0; me.pitch = 0; });
function mapPins() {
  if (away) return []; const at = drive ? drive.car.root.position : me, can = (mode === 'walk' && !hiding || mode === 'drive' && drive.free && !drive.link && !drive.hot) && H.state === 'calm', out = [];
  const pin = (id, name, color, p, text, D = spotD(p), ok = null, more = []) => {
    const d = Math.round(Math.hypot(p.x - at.x, p.z - at.z)), on = dest && dest.id === id;
    out.push({ id, name, color, on, x: clamp((p.x + 90) / 180 * 100, 6, 94), y: clamp((p.z + 12) / 180 * 100, 6, 94), text, dist: `${d} 公尺`, acts: [on ? ['pin-stop', '取消導航', () => { endDest(); toast('導航取消了'); }, 'line'] : can && d > 5 ? ['pin-nav', '導航到這裡', () => setDest(id, name, D, ok), 'hot'] : null, ...more].filter(Boolean) });
  };
  for (const k in TOWN) pin('at-' + k, PLACES[k], 'place', DEST[k], TOWN[k], DEST[k]);
  pin('home', '車廠', 'blue', { x: 0, z: 7 }, '回家的感覺，還有機油味。', HOME, null, mode === 'walk' && !indoor() && Math.hypot(me.x, me.z) > 45 && !G.bag.length && H.state === 'calm' ? [['pin-ride', '搭便車回車廠', rideHome, '']] : []);
  if (G.tut) out.push({ id: 'track', name: '大碰灣國際賽道', color: 'red', x: 6, y: 94, text: mode === 'walk' ? '沿著海邊開，大約半小時。選了就直接出發。' : '先下車，才能出發。', dist: raceDay(G.day, G.wins).race && G.raced !== G.day ? '今天有比賽' : '可以練習', acts: mode === 'walk' && !hiding ? [['go-track', '直接出發', () => { phone.close(); goTrack(); }, 'hot']] : [] });
  for (const s of spots) pin('spot' + s.p.name, s.p.name + '的故障車', 'orange', s.D, '拋錨了，要用門口的拖車拖。拖吊費 $900。', s.D, () => spots.includes(s));
  if (G.time >= 1140) pin('lamp', '路燈哥', 'yel', lampGuy.g.position, owed() ? '你買的情報在路燈哥手上，過去拿。' : '站在電線桿下。要買消息就傳訊息給路燈哥。', undefined, () => G.time >= 1140);
  if (G.time >= 1080) for (const e of H.list) if (!e.gone && G.known[e.id]) pin('tip' + e.id, '情報：' + e.spec.name, 'yel', e, `${e.place}${G.known[e.id] >= 2 ? `，車主 ${hm(e.sleepAt)} 睡` : ''}`, undefined, () => H.list.includes(e) && !e.gone);
  if (mine && !(drive && drive.own)) pin('mine', '自己的車', 'white', mine.car.root.position, '停在這裡。', undefined, () => !!mine);
  if (flag) pin('flag', '地圖上的旗子', 'flag', flag, '你在地圖上點的位置。', flag.D); return out;
}
function logSum() { let inc = 0, out = 0; for (const e of G.log) if (e.day === G.day) { const m = /([+−])\$([\d,]+)$/.exec(e.text); if (m) { const n = +m[2].replace(/,/g, ''); m[1] === '+' ? inc += n : out += n; } } return { inc, out }; }
function startPhone() {
  phone = makePhone($('#phone'), $('#phoneb'), {
    sfx, ctx: phoneCtx, rookie: () => !G.tut, // 第一單還在學，先不用紅點催人
    goals: goalUI,
    jobs: jobCards, aim: nextAim, walkTo: leadTo, follow: doGoal, leaveTrack, pins: mapPins, flagAt: dropFlag, mapPin: () => dest && dest.id, drawMap: townMap, help: helpHtml, walking: () => fingers.size > 0,
    next: () => ({ t: obj.t, step: obj.step, of: obj.of, can: !!(obj.can && obj.p || obj.open), going: !!auto, dist: obj.p && mode !== 'drive' ? `${Math.max(1, Math.round(Math.hypot(obj.p.x - me.x, obj.p.z - me.z)))} 公尺` : obj.dist || '' }),
    crewMail: () => G.crew.filter(m => m.st === 'ready').map(m => { const j = G.jobs.find(j => j && j.crew === m.id); return j && { id: m.id, name: m.name, text: `老闆，${j.p.name}的車修好了，來驗收`, left: Math.max(1, Math.ceil(j.ready)) }; }).filter(Boolean),
    crewReply: (id, ok) => { const m = G.crew.find(m => m.id === id), j = G.jobs.find(j => j && j.crew === id); if (!m || !j || m.st !== 'ready') return; if (ok) return crewDeliver(m, j); m.mood = Math.max(.15, m.mood - .05); workers.get(id).bubble(lines(m, 'scold'), 3); j.ready = 0; crewWork(m, j); },
    tips: () => INTRO.filter(i => G.seen[i.id]),
    stats: () => ({ ...logSum(), wage: G.crew.reduce((n, m) => n + wageOf(m), 0), stars: G.served ? `${starLevel(G.stars).avg} 顆星，${G.served} 位客人` : '新開張', repute: starLevel(G.stars), recent: G.stars.slice(-5), debt: G.debt, heat: heatNote(G.heat) }),
    options: () => ({ touch, always: A.always(), toggleAlways: () => A.toggleAlways(), sound: !A.isMuted(), toggleSound: () => A.toggleMute(), vols: A.VOLS, vol: A.volume, setVol: (k, i) => { A.setVolume(k, i); if (k === 'fx') sfx.msg(); }, buzz, toggleBuzz: () => { buzz = !buzz; try { localStorage.setItem(BUZZ, buzz ? '1' : '0'); } catch {} }, walk: { names: hero.names, i: hero.i, set: i => { hero.set(i); setMode(mode); } }, car: { names: viewer.names, i: viewer.i, set: i => { viewer.set(i); setMode(mode); } } }),
    again: () => { G.tut = 0; phone.close(); toast('下一位客人來的時候，會一步一步帶你做', 3); }, backup: () => { writeSave(); openBackup({ key: KEY, read: savedText }); },
    onToggle: on => { body.classList.toggle('has-phone', on); if (on) { unlock(); ped.gas = ped.brake = 0; notes.clear(); } else if (PHONE_OK.includes(mode)) lock(); },
  });
  $('#phoneb').onclick = () => { if (PHONE_OK.includes(mode) && !busy) phone.toggle(); $('#phoneb').blur(); };
}
function hud() {
  $('#money').textContent = nt(G.money); $('#clock').textContent = `第 ${G.day} 天 ${clock()}` + (G.heat >= 20 || G.time >= 1080 ? `\n風聲 ${G.heat}` : '');
  if (W && !G.up.bay2) { const t = `存錢中 ${nt(Math.min(G.money, 6000))}／${nt(6000)}請勿停車`; if (t !== tapeText) W.setTape(tapeText = t); }
}
let tapeText = '';
let tagKey = '';
function jobTag() { // 修車時左上角：誰的車、修哪裡、找到什麼
  if (!focus) { tagKey = ''; return; } const j = focus.j, f = [...new Set(j.found)].map(k => KINDS[k].name), t = j.own ? '我們的車' : j.steal ? `別人的${j.car.spec.name}` : `${j.p.name}的${j.car.spec.name}`, z = zoneName(focus.zone), hurry = j.p?.rush && !j.own && !j.steal ? `趕時間 ${waited(j)} 分` : '', k = t + z + f + hurry; if (k === tagKey) return; tagKey = k;
  $('#jobtag h3').textContent = t; $('#jobtag p').innerHTML = `${z}${j.steal || j.own || j.mod || focus.zone === 'seat' ? '' : `<b>${f.length ? '找到：' + esc(f.join('、')) : '還沒找到壞的'}</b>`}${hurry ? `<b>${hurry}</b>` : ''}`;
}

// ===== 接單 =====
const SCRIPT = [
  { car: 'sedan', who: '小胖', faults: ['tire'], wait: true }, { car: 'hatch', who: '金花姨', faults: ['battery'], wait: true, cat: true }, { car: 'truck', who: '阿土伯', faults: ['brake'], wait: false },
];
const busyNames = () => [...G.jobs.filter(Boolean), ...spots].map(j => j.p.name);
function putCat(j) { j.cat = makeCat(); j.cat.position.set(0, j.car.spec.body === 'suv' ? .98 : .86, j.car.zc - .42); j.cat.rotation.y = Math.PI / 2; j.cat.visible = false; j.car.body.add(j.cat); }
const doorOf = j => j.car.bike ? 'seat' : 'door-1';
const bikeSpec = (id, color) => ({ ...BIKES.find(b => b.id === id), ...(color === undefined ? {} : Array.isArray(color) ? { color: color[0], accent: color[1] } : { color }) });
const drives = p => !BIKE_ONLY.includes(p.name); // 只騎車的人不會開車出現
const PULL = /^batt\d/; // 沒有螺絲、點一下往上抽的零件（電動車電池）
// 趕時間：從進門到交車過了幾個「遊戲分鐘」
const stamp = () => G.day * 1440 + G.time, waited = j => Math.max(0, Math.round(stamp() - (j.t0 ?? stamp())));
const rushSpeed = j => { const m = waited(j), e = RUSH_EXTRA * Math.max(0, j.ks.length - 1); return m <= RUSH_FAST + e ? 'fast' : m <= RUSH_OK + e ? 'ok' : 'slow'; };
const carFor = (p, auto) => {
  if (!auto) { const own = BIKE_OWNERS[p.name]; if (own) { if (isBikeReady(own)) return bikeSpec(own); } else if (NO_CAR.includes(p.name) && Math.random() < BIKE_RATE) { const l = BIKES.map(b => b.id).filter(b => isBikeReady(b)); if (l.length) { const b = pick(l); return bikeSpec(b, pick(BIKE_PAINT[b].slice(1))); } } }
  const id = p.name === '陳董' ? 'lux' : p.name === '阿土伯' ? 'truck' : p.name === '小胖' ? 'sedan' : p.name === '金花姨' ? 'hatch' : p.name === '衝浪教練' ? 'suv' : pick(['sedan', 'hatch', 'suv']); return CARS.find(c => c.id === id); };
function makeJob(p, spec, ks, wait) {
  const car = spec.bike ? buildBike(spec) : buildCar(spec), faults = ks.map(k => KINDS[k].bike ? pick(bikeFault(k, spec.id)) : k === 'tire' ? 'wheel' + Math.floor(Math.random() * 4) : k === 'brake' ? 'brake' + Math.floor(Math.random() * 2) : k === 'plug' ? 'plug' + Math.floor(Math.random() * 4) : k);
  if (car.bike) { car.owner(p.name); car.rider(p.name); car.off(); } else personalize(car, p.name); faults.forEach(id => car.parts[id].setBad(true)); const man = wear(makePerson(p), p.name), pmax = (240 + ks.length * 80) * (G.up.tea ? 1.5 : 1) * (p.rush ? .5 : 1); man.g.visible = false; if (car.electric) car.setCharge?.(rand(.35, .9)); scene.add(car.root, man.g);
  const said = ks.length ? [...KINDS[ks[0]].say.filter(t => !p.rush || !/假牙|那口子/.test(t)), ...(NEWS_SAY[ks[0]] || []), ...(NEWS_SAY[ks[0]] || [])] : [''];
  return { bay: -1, p, car, faults, ks, wait, man, state: 'drivein', line: pick(said), found: [], patience: pmax, pmax, mult: 1, damage: 0, birds: car.cargo.length, tested: false, touched: false };
}
const randKinds = (n, bike) => (bike ? bikeKinds(bike) : Object.keys(KINDS).filter(k => !KINDS[k].bike)).sort(() => Math.random() - .5).slice(0, Math.random() < Math.min(.6, .15 + n * .05) ? 2 : 1);
function spawn(bay, force) { /* force：測試指定客人和故障 */
  const s = force || SCRIPT[G.n], there = busyNames(), freeP = PEOPLE.filter(p => !there.includes(p.name) && (force || drives(p) || isBikeReady(BIKE_OWNERS[p.name]))); if (!freeP.length) { G.next[bay] = 10; return; }
  if (!s && G.due.length && Math.random() < .75) return spawnVictim(bay, pick(freeP.filter(drives)), G.due.shift());
  const p = s && freeP.find(p => p.name === s.who) || pick(freeP), n = G.n++;
  const spec = s ? { ...CARS.find(c => c.id === s.car), ...(s.color !== undefined ? { color: s.color } : {}) } : carFor(p);
  const dead = force ? !!force.nocharge : !s && !!G.tut && spec.id === 'ev' && G.nochargeDay !== G.day && Math.random() < NOCHARGE_RATE; // 只是沒電
  const j = G.jobs[bay] = makeJob(p, spec, dead ? [] : s ? s.faults : randKinds(n, spec.bike && spec.id), dead || (s ? s.wait : Math.random() < .45)), { car } = j; j.bay = bay;
  if (dead) { G.nochargeDay = G.day; j.nocharge = true; j.line = pick(NOCHARGE_SAY); car.setCharge?.(0); }
  if (s === SCRIPT[2]) j.coach = true; if (!car.bike && ((s && s.cat && !G.cat) || (!s && !G.cat && Math.random() < .3))) putCat(j); driveIn(j);
}
// ===== 機車：人坐在車上、停車位會升高 =====
const mount = (j, who, look, seed) => { const c = j.car; c.riding = true; c.rider(who, look, seed); c.pose(); };
const spinTo = (c, z) => c.wheels.forEach(w => w.spin.rotation.x = -z / w.r);
const needsLift = j => j.dry || Object.values(j.car.parts).some(p => p.bad || !p.installed) || j.car.bolts.some(b => b.state === 'out' || b.tight < .99);
function bikeStep(dt) {
  for (const j of G.jobs) if (j && j.car.bike && !(drive && drive.j === j)) {
    const c = j.car; c.parked = ['ask', 'repair', 'leaving'].includes(j.state); c.dry = j.dry;
    const to = (j.state === 'ask' || j.state === 'repair') && (needsLift(j) || focus && focus.j === j) ? LIFT : 0;
    if (Math.abs(c.lift - to) > .001) { if (!c.moving) { c.moving = true; if (Math.hypot(me.x - c.root.position.x, me.z - c.root.position.z) < 12) sfx.lift(); } c.lift += clamp(to - c.lift, -dt * .45, dt * .45); c.root.position.y = c.lift; } else c.moving = false;
    c.tick(dt, cam, focus && focus.car === c);
  }
  if (drive && drive.car.bike) drive.car.tick(dt, cam, true);
}
// 客人上車、往大門騎出去
function rideOut(j, done) {
  const c = j.car, g = j.man.g, b = c.root.position, go = () => { g.visible = false; c.lift = b.y = 0; mount(j, j.p.name); sfx.horn(); bikeSound(j, 'out'); const z = b.z; tween(2.8, k => { b.z = lerp(z, 15, k * k); spinTo(c, b.z); }, done); };
  if (!g.visible) return go();
  const side = [b.x - .6, b.z + .2]; walkTo(j, [...shop.path(g.position.x, g.position.z, side[0], side[1]).slice(1), side], go);
}
function arriveBike(j) {
  const { car, man } = j, b = BAYS[j.bay], push = j.nocharge, who = j.p.name; car.root.position.set(b.x, 0, 13); /* 沒電的車是用推的進來 */
  if (push) { car.off(); man.g.visible = true; man.g.rotation.y = Math.PI; j.walking = true; toast(`${who}推著電動車進來了，滿頭汗`, 2.2); }
  else { mount(j, who); man.g.visible = false; sfx.horn(); bikeSound(j, 'in'); toast(j.p.rush ? COURIER.in : car.electric ? pick(EV_IN).replace('{who}', who) : `叭叭！${who}騎機車來了`, 2.2); }
  tween(push ? 3.4 : 2.6, k => { car.root.position.z = lerp(13, b.z, k); spinTo(car, car.root.position.z); if (push) man.g.position.set(b.x - .55, .07, car.root.position.z + .25); }, () => {
    car.off(); sfx.clank(); j.walking = false; man.g.visible = true; man.g.position.set(b.x - .6, .07, b.z + .25); if (mode === 'walk' && indoor() && T - turnedAt > .6 && !auto) nudge = { g: man.g, t: 1.8 };
    walkTo(j, [[b.x - .95, b.z + 1.5], [b.x - 2.35, 2.6]], () => { man.g.rotation.y = .4; man.wave && man.wave(2.5); j.state = 'ask'; j.askP = 1; j.t0 = stamp(); sfx.good(); save(); });
  });
}
function driveIn(j) {
  if (j.car.bike) return arriveBike(j);
  const { car, man } = j, b = BAYS[j.bay]; car.root.position.set(b.x, 0, 13);
  man.g.position.set(b.x - 2.35, .07, 2.6); man.g.rotation.y = .4;
  sfx.horn(); sfx.carIn(); toast(`叭叭！${j.p.name}開車來了`, 2.2);
  tween(2.6, k => { const z = lerp(13, b.z, k); car.wheels.forEach(w => w.spin.rotation.x = -z / w.r); car.root.position.z = z; }, () => { man.g.visible = true; man.wave && man.wave(2.5); j.state = 'ask'; j.askP = 1; sfx.doorShut(); sfx.good(); save(); if (mode === 'walk' && indoor() && T - turnedAt > .6 && !auto) nudge = { g: man.g, t: 1.4 }; });
}
function talk(j) {
  { const p = j.man.g.position; if (j.state === 'ask') j.man.g.rotation.y = Math.atan2(me.x - p.x, me.z - p.z); talkTo = j.man.g; }
  if (j.state === 'ask' && j.mod) return say(j.p.name, `${j.line}${j.mod.bring ? '零件我都帶來了，在後車廂。' : '零件就麻煩你們出。'}要裝的是${j.mod.wants.map(k => modOf(k).name).join('跟')}。`, [{ t: '好，馬上開工', fn: () => { j.state = 'repair'; save(); seat(j); lock(); } }]);
  if (j.state === 'ask' && j.nocharge) return say(j.p.name, j.line, [{ t: '我檢查看看', fn: () => accept(j, 1) }]);
  if (j.state === 'ask') {
    const lead = j.p.rush ? pick(COURIER.say) : '師傅，';
    say(j.p.name, `${j.p.rush ? `【${RUSH_TAG}】` : ''}${Math.random() < .45 && G.n > 1 ? pick(j.p.rush ? COURIER.chat : SMALLTALK) + '對了，' : lead}${j.line}`, [
      { t: `市價接單：${nt(quote(j, 1))}`, sub: '成功率 100%', fn: () => accept(j, 1) },
      { t: `抬價試試：${nt(quote(j, 1.4))}`, sub: `成功率 ${RAISE * 100}%。不管成不成，客人都少給一顆星`, fn: () => Math.random() < RAISE ? accept(j, 1.4) : (j.sour = 1, say(j.p.name, `你當我盤子喔？隔壁村的也會修。算行情價 ${nt(quote(j, 1))} 啦！`, [{ t: '好啦好啦', fn: () => accept(j, 1) }])) },
      { t: `打折留客：${nt(quote(j, .8))}`, sub: '多一顆星、口碑算兩票、滿意小費多，下一位客人馬上到', fn: () => accept(j, .8) },
    ]);
  } else if (j.mod) {
    const m = missing(j.car), left = j.mod.wants.filter(k => !wantDone(j, k)); if (m) return say(j.p.name, `欸，我的${m}還在地上耶。`, [{ t: '差點忘記' }]);
    if (left.length) return say(j.p.name, `${modOf(left[0]).name}還沒裝耶，你是不是在偷懶？`, [{ t: '再等我一下' }, { t: '今天先這樣（少收錢）', fn: () => settleMod(j) }]);
    say(j.p.name, '好了喔？我手機已經準備好要拍照了。', [{ t: '改好了，交車', fn: () => settleMod(j) }, { t: '再等我一下' }]);
  } else if (j.nocharge) {
    if (!j.tested) return say(j.p.name, '所以它到底怎麼了？', [{ t: '先發動看看', fn: () => testStart(j) }, { t: '再等我一下' }]);
    askNocharge(j, NOCHARGE_RECHECK);
  } else if (j.wait) {
    const m = missing(j.car); if (!m && !Object.values(j.car.parts).some(p => p.isNew) && !j.touched) return say(j.p.name, pick(j.p.rush ? COURIER.wait : SMALLTALK), [{ t: '真的' }]); if (m) return say(j.p.name, `欸，我的${m}還在地上耶。`, [{ t: '差點忘記' }]); if (j.dry) return say(j.p.name, j.car.bike ? '欸，機油倒了沒？我不要騎一台口渴的車。' : '水溫針怎麼一直往上爬？你冷卻水加了沒？', [{ t: '馬上加' }]);
    say(j.p.name, j.p.rush ? pick(COURIER.wait) : '修好了喔？', [{ t: '修好了，交車', fn: () => handBack(j) }, { t: '再等我一下' }]);
  }
}
// 議價前就算得出客人會付多少（全新零件、準時交車）
const RAISE = .6, quote = (j, m) => Math.round(j.ks.reduce((s, k) => s + KINDS[k].pay * (G.up.align && /tire|brake/.test(k) ? 1.2 : 1), 0) * m) + j.ks.reduce((s, k) => s + KINDS[k].cost, 0);
let talkTo = null;
function accept(j, m) {
  j.crew = null; j.byCrew = 0; if (G.up.scan) j.found.push(...j.ks); j.mult = m; j.state = 'repair'; save(); setTimeout(() => sfx.coin(), 100);
  const g = j.man.g;
  if (j.wait) { say(j.p.name, j.nocharge ? '好，那你看一下，我在旁邊等。拜託不要是很貴的那種。' : j.p.rush ? COURIER.accept : '我在這邊喝茶等，你慢慢來，但是要快。', [{ t: '好，請坐' }]); seat(j); }
  else { say(j.p.name, `車先放你這，修好${j.car.bike ? '騎' : '開'}來${PLACES[j.p.home]}給我。${j.p.bye}`, [{ t: '沒問題' }]); walkTo(j, [[g.position.x, 7], [0, 12.5], [9, 12.6]], () => g.visible = false); }
}
function walkTo(j, pts, done) {
  const g = j.man.g, id = j.walkId = (j.walkId || 0) + 1, next = () => { if (j.walkId !== id) return; const p = pts.shift(); if (!p) { j.walking = false; return done && done(); } const x = g.position.x, z = g.position.z, d = Math.hypot(p[0] - x, p[1] - z); j.walking = true; g.rotation.y = Math.atan2(p[0] - x, p[1] - z); const t = { }; tween(Math.max(.2, d / 1.9), k => { if (j.walkId !== id) return; g.position.x = lerp(x, p[0], k); g.position.z = lerp(z, p[1], k); }, next); };
  next();
}

// ===== 車況判定 =====
const missing = car => { const m = Object.values(car.parts).find(p => !p.installed && !p.optional); return m && m.name; };
function check(car) {
  const all = Object.values(car.parts), l = p => p.optional && !p.installed ? 0 : p.bolts.reduce((s, b) => s + (b.state === 'out' ? 1 : b.tight < .99 ? .55 : 0), 0);
  return { bad: all.filter(p => p.bad), loose: all.reduce((s, p) => s + l(p), 0), out: car.bolts.filter(b => b.state === 'out' && !(b.part.optional && !b.part.installed)).length, of: l };
}
const kindBad = (car, k) => Object.values(car.parts).some(p => p.kind === k && p.bad);
// 機車哪裡壞，引擎聲就帶哪種味道；遠一點小聲一點
const bikeNoise = (ks, car) => ({ plug: ks.includes('bikePlug'), slip: ks.includes('belt') || ks.includes('roller'), oil: ks.includes('oil'), sport: car?.spec.id === 'sport', electric: !!car?.electric, jerk: ks.includes('bikeCtrl'), cut: ks.includes('bikeContact') });
const bikeSound = (j, kind) => { const p = j.car.root.position, d = Math.hypot(me.x - p.x, me.z - p.z); A.bikeBlip(bikeNoise(Object.values(j.car.parts).filter(q => q.bad).map(q => q.kind), j.car), kind, away ? 0 : clamp(1 - (d - 7) / 25, 0, 1)); };
function testStart(j) {
  const m = missing(j.car); if (m) return toast(`${m}還沒裝回去，先別發動`); if (j.dry) return toast(j.car.bike ? '機油還沒倒。到引擎底下那邊倒' : '冷卻水還沒加。打開引擎蓋倒一下');
  if (j.cat && !j.cat.gone) { sfx.meow(); return say('引擎室', '「喵——！」……引擎會喵？打開引擎蓋看看吧。', [{ t: '嚇我一跳' }]); }
  const c = check(j.car), ks = [...new Set(c.bad.map(p => p.kind))], ev = !!j.car.electric; j.tested = true; if (!ev) sfx.crank();
  if (j.nocharge) { sfx.click(); j.car.setCharge?.(0); return askNocharge(j, NOCHARGE_CLUE); }
  if (j.car.bike) setTimeout(() => A.bikeBlip(bikeNoise(ks, j.car), 'test'), ev ? 60 : 650);
  if (ks.includes('battery')) { sfx.click(); return say('試發動', KINDS.battery.test, [{ t: '嗯……我懂了' }]); }
  setTimeout(() => { if (ks.includes('plug') || ks.includes('bikePlug')) { sfx.bang(); puff(j.car, 0x222222, 'rear'); } if (ks.includes('radiator') || ks.includes('hose')) { sfx.hiss(); puff(j.car, 0xffffff, 'front'); } if (ks.includes('brake') || ks.includes('shoe')) sfx.squeal(); if (ks.includes('oil')) puff(j.car, 0x33302c, 'rear', 5); if (ks.includes('bikeTire')) sfx.hiss(); }, 700);
  const t = ks.map(k => KINDS[k].test); if (c.loose > .5) t.push('還有「叮鈴叮鈴」的聲音，有螺絲沒鎖好。');
  say('試發動', (t.length ? (ev ? EV_TEST_BOOT : '') + t.join('') : ev ? EV_TEST_OK : '轟——！順得像剛出廠，聽起來沒問題了。') + (j.p?.rush && j.wait ? COURIER.test : ''), [{ t: t.length ? '來找找看' : '漂亮' }]);
}
const puffs = []; const puffG = new THREE.IcosahedronGeometry(.16, 1);
function puff(car, color, where, n = 7) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(puffG, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: .55 })); m.position.set(rand(-.4, .4), where === 'front' ? .95 : .3, where === 'front' ? car.zf + .3 : car.L / 2); car.root.localToWorld(m.position); m.userData = { t: -i * .1, v: V(rand(-.2, .2), rand(.5, 1), rand(-.2, .2)) }; scene.add(m); puffs.push(m); } }

// ===== 維修視角 =====
function lift(j, up, done) {
  const c = j.car; if (c.bike) return done && done(); /* 機車的小平台自己升降 */ const a = c.lift, b = up && j.bay >= 0 ? .95 : 0; if (Math.abs(a - b) < .01) return done && done();
  busyLift = true; sfx.lift(); tween(1.2, k => { c.lift = lerp(a, b, k); c.root.position.y = c.lift; W.arms[j.bay].position.y = .1 + c.lift; }, () => { busyLift = false; sfx.clank(); done && done(); });
}
let busyLift = false;
function enter(j, zone) {
  if (j.crew && !(j.ready > 0)) return toast(`${crewOf(j)?.name || '小弟'}正在修，先叫他停手`);
  if (busyLift) return;
  lift(j, zone !== 'engine' && zone !== 'tail', () => {
    if (mode !== 'walk') return;
    if (j.car.bike && (zone === 'seat' || zone === 'batt')) { j.car.seatOpen = true; sfx.clank(); if (zone === 'seat') toast('看看裡面有什麼。只能看，不能拿', 3); }
    focus = { j, zone, car: j.car, k: 0, from: { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov }, card: null }; setMode('focus'); unlock(); tool('off'); j.touched = true; sel = null; if (zone === 'engine' && j.dry) tool('on'); if (touch) nextBolt();
    if (j.steal) { me.pitch = 0; toast(touch ? '按太久會吵醒人，放手等一下再轉' : '一直轉會吵醒人，放手等一下再轉', 4); }
    if (zone === 'engine') { sfx.hood(); if (j.steal) H.addNoise(.22); const c = j.car; if (j.cat) j.cat.visible = !j.cat.gone; tween(.5, k => c.hood.rotation.x = k * 1.15); if (j.cat && !j.cat.gone) { sfx.meow(); toast('引擎室有一隻貓！點牠，請牠出來'); } }
  });
}
function leaveFocus() {
  if (!focus || focus.anim) return; if (focus.card) stash();
  if (focus.j.own) { G.own.mods = { ...focus.car.mods }; save(); }
  if (focus.car.bike) { focus.car.seatOpen = false; $('#focus').style.visibility = ''; }
  if (focus.zone === 'engine') { const c = focus.car, a = c.hood.rotation.x; tween(.35, k => c.hood.rotation.x = a * (1 - k), sfx.hood); }
  Object.values(focus.car.parts).forEach(p => p.ghost.visible = false); focus.car.bolts.forEach(b => look(b)); 
  held = null; sel = null; turning = false; $('#sel').style.display = 'none'; $('#shelf').innerHTML = shelfKey = ''; $('#gauge').style.display = 'none'; focus = null; pour.show(false); save(); setMode('walk'); cam.fov = 70; cam.updateProjectionMatrix(); lock();
}
const pour = makePour({ sfx, toast, onSpill: () => focus && puff(focus.car, focus.car.bike ? 0x6b4a14 : 0x3fd0a8, focus.car.bike ? 'rear' : 'front', 12), onDone: () => { if (focus) focus.j.dry = false; turnKey = ''; save(); } });
// 換過水箱或水管、引擎室都裝好鎖緊了，才能倒水
const fillZone = () => focus.car.bike ? 'oil' : 'engine';
const canPour = () => !!(focus && focus.j.dry && focus.zone === fillZone() && !(focus.j.cat && !focus.j.cat.gone) && wrench === 'on' && !focus.card && !focus.anim && focus.k >= 1 && Object.values(focus.car.parts).every(p => p.zone !== fillZone() || p.optional || p.installed) && focus.car.bolts.every(b => b.part.zone !== fillZone() || !b.part.installed || b.state === 'in' && b.tight >= .99));
function tool(t) { wrench = t; $('#off').setAttribute('aria-pressed', t === 'off'); $('#on').setAttribute('aria-pressed', t === 'on'); if (touch && focus) nextBolt(); }
$('#off').innerHTML = ic('undo') + '<span>拆螺絲</span>'; $('#on').innerHTML = ic('redo') + '<span>鎖螺絲</span>'; $('#leave').innerHTML = ic('close') + '<span>離開</span><kbd>Q</kbd>';
$('#off').onclick = () => { sfx.click(); tool('off'); }; $('#on').onclick = () => { sfx.click(); tool('on'); }; $('#leave').onclick = leaveFocus;
// 觸控：先選螺絲，再按右下角大按鈕，手指不會擋到進度圈
const todo = b => b.part.installed && b.part.zone === focus.zone && open(b.part) && !b.fly && (wrench === 'off' ? b.state === 'in' : !b.stripped && (b.state === 'out' || b.tight < .99));
function nextBolt(part = sel && sel.part) { const l = focus.car.bolts.filter(todo); sel = l.find(b => b.part === part) || (part && wrench === 'off' && part.installed && open(part) && part.bolts.every(b => b.state === 'out') ? sel : l[0]) || null; }
const bare = () => wrench === 'off' && Object.values(focus.car.parts).find(p => p.zone === focus.zone && p.installed && !p.optional && !p.bolts.length && (p.kind || PULL.test(p.id)) && open(p) && !taken(p));
function turnLabel() { if (pour.on) return pour.label(); if (!sel && bare()) return (PULL.test(bare().id) ? '抽出' : '拆下') + bare().name; const f = fitNext(); if (f) return (f.optional ? '裝上' : '裝回') + f.name; if (!sel) return wrench === 'on' ? focus.car.bolts.some(b => b.stripped && b.part.zone === focus.zone) ? '先拆花掉的螺絲' : '都鎖好了' : '點螺絲'; if (wrench === 'off') return sel.part.installed && sel.part.bolts.every(b => b.state === 'out') ? '拆下' + sel.part.name : '按住拆'; return '按住鎖'; }
function turnDown() { if (pour.on) return pour.press(); if (!focus || focus.anim || focus.card || focus.k < 1) return; if (focus.zone === 'engine' && focus.j.cat && !focus.j.cat.gone) return toast('先點貓，請牠出來'); const f = fitNext(); if (f) return putBack(f); if (!sel) { const b = bare(); return b ? remove(b) : undefined; } turning = true; if (wrench === 'off' && sel.part.installed && sel.part.bolts.every(b => b.state === 'out')) { turning = false; return remove(sel.part); } if (todo(sel)) grab(sel, 0, 0); }
const open = p => p.needs.every(n => !focus.car.parts[n].installed);
function look(b) { // 螺絲外觀：沒鎖時顯示黃色提示
  const on = focus && focus.car.parts[b.part.id] === b.part && focus.zone === b.part.zone, ghost = b.state === 'out' && on && wrench === 'on' && b.part.installed && open(b.part), m = b.mesh.material;
  b.mesh.visible = b.state === 'in' || ghost; if (b.fly) return;
  m.transparent = ghost; m.opacity = ghost ? .45 + Math.sin(T * 6) * .2 : 1; m.emissive.setHex(ghost ? 0xffc400 : b.stripped ? 0xa01010 : b.tight < .99 && b.state === 'in' && on ? 0x8a3a00 : 0);
  b.mesh.position.copy(b.home).addScaledVector(b.axis, ghost ? .02 : (1 - b.tight) * .022);
}
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), tv = V(0, 0, 0);
function screenPick(x, y) {
  let best = null, bd = focus.car.bike ? touch ? 58 : 38 : touch ? 44 : 32;
  for (const b of focus.car.bolts) {
    if (b.part.zone !== focus.zone || !b.part.installed || !open(b.part) || (wrench === 'off' ? b.state === 'out' : b.state === 'in' && b.tight >= .99)) continue;
    b.parent.localToWorld(tv.copy(b.home)).project(cam); const d = Math.hypot((tv.x + 1) / 2 * innerWidth - x, (1 - tv.y) / 2 * innerHeight - y); if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function focusDown(x, y) {
  if (focus.anim || focus.k < 1) return; if (focus.card) return;
  ray.setFromCamera(v2.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam);
  if (focus.car.bike && focus.zone === 'seat') return peek(x, y);
  const cat = focus.j.cat;
  if (focus.zone === 'engine' && cat && !cat.gone) {
    if (!ray.intersectObject(cat, true).length) return toast('先請貓出來，牠看起來很滿意這裡');
    cat.gone = true; sfx.meow(); const p = cat.position.clone(); tween(.8, k => { cat.position.set(p.x - k * 2.5, p.y + Math.sin(k * 3) * .7, p.z); }, () => { cat.visible = false; adopt(); }); return toast('貓跳出來，決定住在你家紙箱');
  }
  const boltsIn = p => p.bolts.filter(b => b.state === 'in').length;
  // 拆下的外層零件（輪子、蓋子）點擊範圍會蓋住裡面的零件，所以要看完所有命中，挑現在真的能動的那個
  const ps = Object.values(focus.car.parts).filter(p => p.zone === focus.zone && (p.installed || open(p) && !taken(p))), hits = ray.intersectObjects(ps.map(p => p.pick)).map(h => h.object.userData.part);
  const free = wrench === 'off' && hits.find(p => p.installed && open(p) && !boltsIn(p)); if (free) return remove(free); // 螺絲都拆光的零件優先
  const b = screenPick(x, y); if (b) { if (touch) { sel = b; sfx.click(); return; } return grab(b, x, y); }
  if (!hits.length) return;
  let p = hits.find(p => !p.installed && !blocker(p)) || hits.find(p => p.installed && open(p)) || hits[0];
  if (p.installed && !open(p)) p = focus.car.parts[p.needs[0]];
  if (!p.installed) return putBack(p);
  if (wrench === 'on') return toast('按住螺絲鎖緊；想拆下來請切到「拆螺絲」'); toast(`${p.name}還有 ${boltsIn(p)} 顆螺絲`);
}
const taken = p => focus.j.steal && p.kind;
function peek(x, y) { // 置物箱裡的東西：點了講一句，不能拿
  const c = focus.car, it = c.item; if (!it || !it.visible) return; it.getWorldPosition(tv).project(cam); const near = Math.hypot((tv.x + 1) / 2 * innerWidth - x, (1 - tv.y) / 2 * innerHeight - y) < (touch ? 80 : 60);
  if (near || ray.intersectObject(it, true).length) { sfx.rustle(); say(`置物箱：${c.stuff.name}`, c.stuff.say, [{ t: '放回去，當作沒看到' }]); }
}
function putBack(p) { if (!focus || focus.anim || focus.card) return; if (p.slot && !p.kind && canMod(focus.j)) return p.optional && !stock(focus.j, p.slot).length && !focus.car.mods?.wing ? toast('手上沒有尾翼，先用手機叫一支') : showCard(p); const bl = blocker(p); if (bl && !p.bad) return toast(`先把${bl.name}裝回去`); p.kind ? showCard(p) : install(p); }
const offParts = () => Object.values(focus.car.parts).filter(p => !p.installed && p.zone === focus.zone && focus.card !== p && !taken(p) && open(p) && (!p.optional || canMod(focus.j) && stock(focus.j, p.slot).length));
const loose = () => Object.values(focus.car.parts).some(p => p.zone === focus.zone && p.installed && open(p) && p.bolts.every(b => b.state === 'out'));
const fitNext = () => (wrench === 'on' || (!sel && !loose())) && !focus.car.bolts.some(todo) && offParts().find(p => !blocker(p));
let shelfKey = '';
function shelf() { // 放旁邊的零件：點名字就能裝回去
  const l = focus.card || focus.anim ? [] : offParts(), k = l.map(p => p.id + (blocker(p) ? '-' : '')).join(); if (k === shelfKey) return; shelfKey = k; const e = $('#shelf'); e.innerHTML = '';
  for (const p of l) { const b = document.createElement('button'), bl = blocker(p); b.textContent = `${p.optional || p.stolen ? '裝上' : '裝回'}${p.name}`; b.dataset.id = p.id; if (bl) b.className = 'wait'; b.onclick = () => { sfx.click(); putBack(p); }; e.append(b); }
}
function grab(b, x, y) {
  if (wrench === 'on') { if (b.stripped) return toast('這顆鎖花了，切到「拆螺絲」拆下來重鎖', 2.2); if (b.state === 'in' && b.tight >= .99) return toast('這顆鎖好了', 1.2); if (b.state === 'out') { b.state = 'in'; b.tight = 0; } held = { b, x, y, g: b.tight * .9, tick: 0 }; }
  else held = { b, x, y, g: 0, tick: 0 };
}
const zone = () => G.up.torque ? [.5, .93] : [.62, .88];
const redAt = () => zone()[1] + .16, dialEnd = () => redAt() + .1; // 綠色之後是黃色警告帶，指針進紅色就鎖花
function holdTick(dt) {
  const h = held, b = h.b; h.tick -= dt; if (focus.j.steal) H.addNoise(dt * (G.up.gun ? 1.7 : .95));
  if (wrench === 'on' && h.g > zone()[1] && !h.warned) { h.warned = 1; sfx.alert(); }
  if (h.tick < 0) { G.up.gun ? sfx.gun() : sfx.ratchet(); if (wrench === 'on') sfx.pitch(h.g); h.tick = G.up.gun ? .05 : .11; }
  if (wrench === 'off') { h.g += dt / unscrew(b); b.mesh.rotateY(dt * 14); b.mesh.position.copy(b.home).addScaledVector(b.axis, h.g * .035); if (h.g >= 1) { held = null; const fix = b.stripped; popBolt(b); if (fix) { turning = false; tool('on'); sel = b; } else if (touch) { nextBolt(b.part); if (turning && sel && sel !== b && sel.part === b.part && todo(sel)) grab(sel, 0, 0); } } }
  else { h.g += dt * (h.g > zone()[1] ? .4 : .72); b.tight = Math.min(.95, h.g); b.mesh.rotateY(-dt * 12); if (h.g >= redAt()) { held = null; if (instant(G)) { b.tight = 1; toast('太緊了！下次指針進紅色之前就放開'); if (touch) nextBolt(b.part); } else { b.stripped = true; b.tight = .5; turning = false; cash(-30, '螺絲鎖花'); sfx.snap(); tool('off'); sel = b; toast('喀啦！螺絲鎖花了 −$30，拆下來重鎖', 3); } } }
  drawGauge();
}
function release() {
  const h = held; held = null; drawGauge(); if (!h || wrench === 'off') return;
  const [a, z] = zone(); if (h.g < a) { h.b.tight = Math.min(.8, h.g); toast('太早放了，還鬆鬆的'); } else { h.b.tight = 1; sfx.good(); if (h.g > z) toast('好險！差一點就鎖花了'); if (touch) nextBolt(h.b.part); }
}
function popBolt(b) { getDirty(.014); b.stripped = false; b.state = 'out'; b.tight = 1; b.fly = true; sfx.pop(); if (focus && focus.j.steal) H.addNoise(.08); const s = b.home.clone(); tween(.25, k => b.mesh.position.copy(s).addScaledVector(b.axis, .035 + k * .16), () => { b.fly = false; }); }
const boltXY = b => { b.parent.localToWorld(tv.copy(b.home)).project(cam); return [(tv.x + 1) / 2 * innerWidth, (1 - tv.y) / 2 * innerHeight]; };
const gc = $('#gauge').getContext('2d');
function drawGauge() {
  const e = $('#gauge'); if (!held) return e.style.display = 'none'; e.style.display = 'block'; if (touch) { const q = boltXY(held.b); held.x = q[0]; held.y = q[1]; } e.style.left = held.x + 'px'; e.style.top = held.y + 'px';
  const arc = (a, b, c, w) => { gc.beginPath(); gc.lineWidth = w; gc.strokeStyle = c; gc.arc(100, 100, 78, -Math.PI / 2 + a * TAU, -Math.PI / 2 + b * TAU); gc.stroke(); };
  gc.clearRect(0, 0, 200, 200); arc(0, 1, '#0c3568', 26);
  if (wrench === 'on') { const [a, z] = zone(), end = dialEnd(), hot = held.g > z, blink = hot && Math.floor(T * 10) % 2; arc(a / end, z / end, '#25c777', 26); arc(z / end, redAt() / end, blink ? '#ffffff' : '#ff9d1e', hot ? 34 : 26); arc(redAt() / end, 1, '#d2281f', 26); if (hot) { gc.fillStyle = '#ffd83a'; gc.font = '900 34px sans-serif'; gc.textAlign = 'center'; gc.fillText('放開！', 100, 112); } const t = -Math.PI / 2 + Math.min(1, held.g / end) * TAU; gc.lineWidth = 12; gc.strokeStyle = '#fff'; gc.beginPath(); gc.moveTo(100 + Math.cos(t) * 56, 100 + Math.sin(t) * 56); gc.lineTo(100 + Math.cos(t) * 97, 100 + Math.sin(t) * 97); gc.stroke(); }
  else arc(0, held.g, '#ffd83a', 18);
}
function remove(p) {
  if (focus.j.steal && p.kind && G.bag.length >= BAG) return toast(`背包滿了（${BAG} 件），先帶回車廠`);
  p.installed = false; sel = null; sfx.clank(); focus.anim = true; if (p.kind === 'oil') { focus.j.dry = true; sfx.pour(); toast('舊機油流出來了。鎖回去之後要倒新的', 3.5); } if (focus.j.steal) H.addNoise(.1);
  const g = p.group; scene.attach(g); const s = g.position.clone(), d = V(0, 0, 0);
  if (PULL.test(p.id)) { sfx.pop(); return tween(.45, k => g.position.set(s.x, s.y + k * .42, s.z), () => { g.visible = false; focus.anim = false; if (touch) nextBolt(); toast(`${p.name}抽出來，放旁邊`); }); } cam.getWorldDirection(d); const side = V(1, 0, 0).applyQuaternion(cam.quaternion), to = cam.position.clone().addScaledVector(d, p.kind === 'tire' ? 1.05 : p.big ? .95 : .62).addScaledVector(side, innerWidth > 800 ? -.16 : 0).add(V(0, .06, 0));
  if (focus.j.steal && p.kind) return tween(.35, k => g.position.lerpVectors(s, to, k), () => { g.visible = false; focus.anim = false; pocket(p); if (touch) nextBolt(); });
  if (!p.kind && p.slot && canMod(focus.j)) { tween(.35, k => g.position.lerpVectors(s, to, k), () => { focus.anim = false; showCard(p); }); return; }
  if (!p.kind) { tween(.35, k => g.position.lerpVectors(s, to, k), () => { g.visible = false; focus.anim = false; if (touch) nextBolt(); toast('蓋子先放旁邊'); }); return; }
  tween(.4, k => g.position.lerpVectors(s, to, k), () => { focus.anim = false; showCard(p); });
}
let cardAt = 0;
function showCard(p) {
  if (p.slot && !p.kind) return modCard(p);
  const K = KINDS[p.kind], g = p.group; focus.card = p; sel = null;
  if (!g.visible && !p.stolen) { g.visible = true; cam.getWorldDirection(tv); g.position.copy(cam.position).addScaledVector(tv, p.kind === 'tire' ? 1.05 : p.big ? .95 : .62); g.position.y += .06; }
  if (p.bad) focus.j.found.push(p.kind);
  const e = $('#card'); e.className = p.bad ? 'bad' : ''; e.style.display = 'block'; e.children[0].textContent = `${p.kind === 'oil' ? '機油' : p.name}：${p.swap ? '你換過的' : p.stolen ? '被偷走了' : p.isNew ? '新品' : p.bad ? '壞了' : '正常'}`; e.children[1].textContent = p.isNew ? { used: '看得出來經歷過很多事。', mod: '會發亮，還貼了三張贊助貼紙。' }[p.tier] || '亮晶晶，還有塑膠味。' : p.stolen ? '只剩下空氣，連螺絲都沒留。' : p.bad ? K.bad : K.good;
  const d = e.children[2]; d.innerHTML = ''; const btn = (t, f, c) => { const b = document.createElement('button'); b.textContent = t; b.className = c || ''; b.onclick = q => { if (!q.isTrusted || performance.now() - cardAt > 350) f(); }; d.append(b); return b; }; // 卡片剛跳出來時，還按著大按鈕的手指不算數
  const fit = t => { if (p.bad && !p.stolen && !focus.j.own) G.scrap[p.kind] = (G.scrap[p.kind] || 0) + 1; p.swap = null; p.setBad(false); p.isNew = true; p.tier = t; if (p.stolen) { p.stolen = false; p.bolts.forEach(b => { b.state = 'out'; b.tight = 1; }); } if (G.hot[p.kind] > 0 && t !== 'std') { G.hot[p.kind]--; if (focus.j.victim) focus.j.same = p.name; } if (/^(radiator|hose)$/.test(p.kind) && !focus.j.own && !focus.j.steal) { focus.j.dry = true; toast('換好要加冷卻水，先把螺絲鎖緊', 3.5); } if (p.kind === 'oil') { focus.j.dry = true; toast('新機油備好了。先把卸油螺絲鎖回去，再倒', 3.5); } sfx.coin(); install(p); save(); }, rush = Math.round(K.cost / 10) * 10, who = focus.j.p?.name, way = p.bad ? onWay(G, p.kind, who) : []; // 叫外送就是原價
  const mayFit = blocker(p), first = !G.tut && !focus.j.steal; // 第一單只給一個選項
  cardAt = performance.now();
  if (p.bad) {
    for (const t of ['std', 'used', 'mod']) { const n = G.inv[p.kind][t]; if (n) btn(`裝${t === 'std' ? '新品' : TIERS[t].name}（庫存 ${n}）`, () => { G.inv[p.kind][t]--; fit(t); }, t === 'std' ? '' : 'ghost'); }
    if (way.length) { const b = btn(`外送路上，還有 ${minLeft(G, way[0])} 分`, () => {}, 'ghost'); b.disabled = true; b.dataset.eta = 1; } else if (!first || !G.inv[p.kind].std) btn(`叫外送 ${nt(rush)}`, () => { cash(-rush, '外送' + K.name); if (instant(G)) return fit('std'); order(G, p.kind, 'std', RUSH_MIN, who); save(); toast(`外送出發了，大約 ${RUSH_MIN} 分鐘到。先放旁邊，修別的`, 3.5); showCard(p); }, G.inv[p.kind].std ? 'ghost' : ''); if (!first) btn('先放旁邊', stash, way.length && !Object.values(G.inv[p.kind]).some(n => n) ? '' : 'ghost');
    if (!first && who && !focus.j.own) e.children[1].textContent += THRIFTY.includes(who) ? `（${who}很省：改裝級只肯付一般價，還會碎念。）` : `（${who}捨得花：改裝級付得多、小費也多。）`; if (!p.stolen && !first) btn('壞的裝回去', () => install(p), 'ghost');
  } else { const under = (focus.j.faults || []).some(id => { const q = focus.car.parts[id]; return q.bad && q.installed && q.needs.includes(p.id); }); /* 壞的在它後面：主要按鈕是先放旁邊 */ if (under) btn('先放旁邊', stash); if (!mayFit) btn('裝回去', () => install(p), under ? 'ghost' : ''); if (!under && (!first || mayFit)) btn('先放旁邊', stash, mayFit ? '' : 'ghost');
    if (!first && !mayFit && canSwap(focus.j, p)) { const lux = focus.car.spec.id === 'lux'; if (lux && G.inv[p.kind].std) btn('偷換成一般的', () => swapPart(p, 'std'), 'sly'); if (G.inv[p.kind].used) btn('偷換成二手的', () => swapPart(p, 'used'), 'sly'); if (G.scrap[p.kind] > 0) btn('偷換成壞的', () => swapPart(p, 'bad'), 'sly'); } }
  if (p.slot === 'rim' && canMod(focus.j) && !p.bad && !mayFit) for (const k of stock(focus.j, 'rim')) btn(`換${modOf(k).name}`, () => { fitMod(focus.j, k); toast('其他三顆，貓在旁邊看著你一起換好了', 4); install(p); });
}
const blocker = p => Object.values(focus.car.parts).find(q => !q.installed && q.needs.includes(p.id));
function stash() { const p = focus.card; if (!p) return; p.group.visible = false; focus.card = null; $('#card').style.display = 'none'; sfx.click(); if (touch) nextBolt(); }
function install(p) {
  const bl = blocker(p); if (bl) { if (p.kind) stash(); return toast(`先把${bl.name}裝回去`); }
  $('#card').style.display = 'none'; focus.card = null; focus.anim = true; const g = p.group; g.visible = true;
  if (!p.kind) { scene.attach(g); g.position.copy(cam.position).add(V(0, -.3, 0)); }
  p.parent.attach(g); if (PULL.test(p.id)) { g.position.copy(p.home.p).y += .42; g.quaternion.copy(p.home.q); } const s = g.position.clone(), q = g.quaternion.clone();
  tween(.35, k => { g.position.lerpVectors(s, p.home.p, k); g.quaternion.slerpQuaternions(q, p.home.q, k); }, () => { p.installed = true; getDirty(.05); focus.anim = false; sfx.clank(); sel = p.bolts[0]; tool('on'); G.tut && !PULL.test(p.id) && toast(touch ? '按住右下角，綠色區放開' : '按住螺絲鎖緊，綠色區放開'); });
}
function adopt() { if (G.cat) return; G.cat = true; const c = makeCat(); c.position.set(-1.6, .1, -6.3); c.rotation.y = Math.PI + .4; scene.add(c); W.cat = c; }

// ===== 走路與互動 =====
const things = []; // 固定互動物
function thing(name, x, y, z, w, h, d) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.visible = false; m.position.set(x, y, z); m.userData.thing = name; m.updateMatrixWorld(); scene.add(m); m.updateMatrixWorld(); things.push(m); }
function push(p, r, list) { let hit = null; for (const c of list) { const cx = clamp(p.x, c.x0, c.x1), cz = clamp(p.z, c.z0, c.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d >= r) continue; if (d > 1e-4) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; hit = { nx: dx / d, nz: dz / d, c }; } else { const a = [[p.x - c.x0, -1, 0], [c.x1 - p.x, 1, 0], [p.z - c.z0, 0, -1], [c.z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; p.x += a[1] * (a[0] + r); p.z += a[2] * (a[0] + r); hit = { nx: a[1], nz: a[2], c }; } } return hit; }
const indoor = () => shop.indoor(me.x, me.z);
// 把點推出一台車（有方向的長方形）
function pushCar(p, r, c) {
  const o = c.root.position, y = c.root.rotation.y, C = Math.cos(y), Si = Math.sin(y), dx = p.x - o.x, dz = p.z - o.z, q = { x: dx * C - dz * Si, z: dx * Si + dz * C }, h = push(q, r, [{ x0: -c.W / 2, x1: c.W / 2, z0: -c.L / 2, z1: c.L / 2 }]);
  if (!h) return null; p.x = o.x + q.x * C + q.z * Si; p.z = o.z - q.x * Si + q.z * C; return { nx: h.nx * C + h.nz * Si, nz: -h.nx * Si + h.nz * C, c: { tag: 'car' } };
}
const parked = not => [...(tow && tow !== not ? [tow] : []), ...spots.map(s => s.car), ...(mine ? [mine.car] : []), ...(rc && rc.car.root.visible ? [rc.car] : []), ...(H ? H.cars() : [])].filter(c => c !== not && !(drive && drive.link && drive.link.j.car === c));
function walkTick(dt, free) {
  if (hiding) { auto = null; hero.show(false); hero.reset(); cam.position.set(hiding.x, .95, hiding.z); cam.rotation.set(me.pitch, me.yaw, 0); if (cam.fov !== 70) { cam.fov = 70; cam.updateProjectionMatrix(); } return; }
  const ox = me.x, oz = me.z;
  if (nudge) { const p = nudge.g.position; nudge.t -= dt; if (nudge.t < 0 || turnedAt > T - .1) nudge = null; else lookToward(p.x, p.z, dt, 3); }
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y, s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x; if (Math.hypot(f, s) > .15) auto = null; else if (auto && dt) [f, s] = steer(dt); const l = Math.max(1, Math.hypot(f, s)), sp = (keys.ShiftLeft || free || auto && !indoor() || (touch && !indoor() && Math.hypot(stick.x, stick.y) > .9) ? 6 : 3.6) * dt / l;
  me.x += (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s) * sp; me.z += (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * s) * sp;
  const men = people(); for (const g of men) { const dx = me.x - g.position.x, dz = me.z - g.position.z, n = Math.hypot(dx, dz); if (n < .55) { me.x += (n > .01 ? dx / n : 1) * (.55 - n); me.z += (n > .01 ? dz / n : 0) * (.55 - n); } }
  const list = solid().slice(); for (const j of G.jobs) if (j && j.car.root.visible) { const p = j.car.root.position; if (j !== (drive && drive.j)) list.push({ x0: p.x - j.car.W / 2, x1: p.x + j.car.W / 2, z0: p.z - j.car.L / 2, z1: p.z + j.car.L / 2 }); }
  push(me, .3, list); for (const c of parked()) if (Math.abs(c.root.position.x - me.x) + Math.abs(c.root.position.z - me.z) < 9) pushCar(me, .3, c); if (drive) pushCar(me, .3, drive.car); if (!indoor()) for (const t of traffic) { const q = t.g.position, dx = me.x - q.x, dz = me.z - q.z, n = Math.hypot(dx, dz), m = t.r + .3; if (n < m && n > 0) { me.x += dx / n * (m - n); me.z += dz / n * (m - n); } }
  if (away) { if (track.walkable(me.x, me.z)) { me.ox = me.x; me.oz = me.z; } else if (me.ox != null) { if (track.walkable(me.x, me.oz)) { me.z = me.oz; me.ox = me.x; } else if (track.walkable(me.ox, me.z)) { me.x = me.ox; me.oz = me.z; } else { me.x = me.ox; me.z = me.oz; } } } else { me.ox = null; me.x = clamp(me.x, -150, 150); me.z = clamp(me.z, -12, 212); }
  { const far = Math.hypot(me.x - ox, me.z - oz); footT += dt; if (far < dt * .8) footD = .49; else if ((footD += far) > .82 && footT > .19) { footD = Math.min(.3, footD - .82); footT = 0; sfx.step(away ? 'road' : indoor() ? 'floor' : nearestRoad(me.x, me.z).d > RW + 3.4 && me.z > 13 ? 'grass' : 'road', far > dt * 4.6 ? 1.25 : .85); } } // 一步 0.82 公尺，跟走路動作同一個步幅
  me.bob += (f || s ? dt * 9 : 0); look3(dt, me.x - ox, me.z - oz, men);
}
let footD = .49, footT = 0;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const lookToward = (x, z, dt, k) => { me.yaw += wrapA(Math.atan2(-(x - me.x), -(z - me.z)) - me.yaw) * (1 - Math.exp(-dt * k)); };
const people = () => [...G.jobs.filter(Boolean).map(j => j.man.g), ...spots.map(s => s.man.g), ...folks.map(f => f.man.g), ...[...workers.values()].filter(w => !w.member.out).map(w => w.g)].filter(g => g.visible && Math.abs(g.position.x - me.x) < 8 && Math.abs(g.position.z - me.z) < 8);
const camCars = () => [...G.jobs.filter(j => j && j.car.root.visible).map(j => j.car), ...parked(), ...(drive ? [drive.car] : [])].filter((c, i, a) => a.indexOf(c) === i && Math.abs(c.root.position.x - me.x) + Math.abs(c.root.position.z - me.z) < 14);
function look3(dt, dx = 0, dz = 0, men = people()) { hero.tick(dt, T, { me, dx, dz, boxes: solid(), walls: away ? track.walls : null, cars: camCars(), people: men, roof: indoor() ? 4.3 : 99, talk: mode === 'dialog' }); }

// ===== 帶路：自動走到目標旁邊，推搖桿或按方向鍵就取消 =====
const inYard = (x, z) => Math.abs(x) < (G.lv > 2 ? 19 : G.lv > 1 ? 14.5 : 9.8) && z < 14.3 && z > -7.4;
function plan2(x, z) {
  const here = inYard(me.x, me.z), there = inYard(x, z); if (away) return [[x, z]]; if (here && there) return shop.path(me.x, me.z, x, z);
  if (Math.hypot(x - me.x, z - me.z) < 30 && clearSight(me.x, me.z, x, z, W.col)) return [[x, z]];
  const out = here ? shop.path(me.x, me.z, 0, 13.6) : [], a = here ? { x: 0, z: 13.6 } : me, b = there ? { x: 0, z: 13.6 } : { x, z }; out.push(...route(a.x, a.z, b).pts.map(p => [p.x, p.z])); if (there) out.push([0, 13.6], ...shop.path(0, 13.6, x, z)); else out.push([x, z]); return out;
}
function goTo(t) { if (busy || mode !== 'walk') return; nudge = null; auto = { ...t, pts: plan2(t.x, t.z), ck: 0, px: me.x, pz: me.z, bad: 0 }; }
function arriveAt() { const a = auto; auto = null; if (a.look) { hero.face(Math.atan2(a.look.x - me.x, a.look.z - me.z)); me.yaw = Math.atan2(-(a.look.x - me.x), -(a.look.z - me.z)); } a.then && a.then(); }
function steer(dt) {
  const a = auto, d = Math.hypot(a.x - me.x, a.z - me.z); if (d < a.r && clearSight(me.x, me.z, a.x, a.z, solid())) { arriveAt(); return [0, 0]; }
  while (a.pts.length && Math.hypot(a.pts[0][0] - me.x, a.pts[0][1] - me.z) < (a.pts.length > 1 && !inYard(me.x, me.z) ? 1.5 : .22)) a.pts.shift(); const p = a.pts[0]; if (!p) { arriveAt(); return [0, 0]; }
  if ((a.ck += dt) > .9) { if (Math.hypot(me.x - a.px, me.z - a.pz) < .25) { if (++a.bad > 3) { auto = null; toast(d < 3 ? '走到旁邊了' : '這邊過不去，你自己走幾步'); return [0, 0]; } a.pts = a.bad % 2 ? [[me.x + rand(-1.4, 1.4), me.z + rand(-1.4, 1.4)], ...plan2(a.x, a.z)] : plan2(a.x, a.z); } a.ck = 0; a.px = me.x; a.pz = me.z; }
  const dx = p[0] - me.x, dz = p[1] - me.z, n = Math.hypot(dx, dz) || 1; if (T - turnedAt > .5) lookToward(p[0], p[1], dt, 3.2); const S = Math.sin(me.yaw), C = Math.cos(me.yaw), k = Math.min(1, n / .12); return [(-S * dx - C * dz) / n * k, (C * dx - S * dz) / n * k];
}
// 可以互動的東西：靠近就算，不用對準；隔著牆不算
let lastCand = '';
const wp = V(0, 0, 0), look2 = V(0, 0, 0);
function cands(far = 0) {
  const out = [], add = (id, o, p, r, acts, x = {}) => { if (Math.abs(p.x - me.x) < r + far && Math.abs(p.z - me.z) < r + far) out.push({ id, o, x: p.x, y: p.y, z: p.z, r, acts, ...x }); };
  for (const m of things) if (!away && (m.userData.thing !== 'cat' || G.cat) && (m.userData.thing !== 'showcar' || goalUI.showing())) add(m.userData.thing, m, m.position, 2.5, E => thingActs(E, m.userData.thing));
  const car = (j, tag, x) => { if (Math.abs(j.car.root.position.x - me.x) + Math.abs(j.car.root.position.z - me.z) > 9 + far) return; j.car.root.updateMatrixWorld(); for (const z of j.car.zones) { const k = z.userData.zone; if (k === 'body' || k === 'tail' && !(j.own || j.mod && canMod(j))) continue; z.getWorldPosition(wp); add(`${tag}.${k}${k === 'door' ? Math.sign(z.position.x) : ''}`, z, { x: wp.x, y: wp.y, z: wp.z }, k === 'hood' || k === 'tail' ? 2.3 : 1.9, E => zoneActs(E, j, k), { car: j.car, ...x }); } };
  G.jobs.forEach((j, i) => {
    if (!j) return; if (j.state === 'repair') car(j, 'car' + i);
    if (j.man.g.visible && (j.state === 'ask' || j.state === 'repair' && j.wait)) add('man' + i, j.man.g, j.man.g.position, 3.5, E => [E(j.state === 'ask' ? `跟${j.p.name}說話` : j.nocharge && j.tested ? `跟${j.p.name}說檢查結果` : j.mod || Object.values(j.car.parts).some(p => p.isNew) ? `交車給${j.p.name}` : `跟${j.p.name}聊兩句`, () => talk(j))], { who: 1 });
  });
  for (const w of workers.values()) if (w.g.visible) add('crew' + w.member.id, w.g, w.g.position, 2.6, E => workerActs(E, w), { who: 1 });
  if (mine) car(mine, 'mine'); if (mark) car(mark, 'mark', { steal: 1 });
  if (rc && rc.car.root.visible) { const c = rc.car.root.position; add('rc', rc.car.root, c, 3, (E, hit) => raceActs(E, hit || V(me.x, .7, me.z)), { solo: 1, car: rc.car }); }
  for (const s of spots) add('spot' + s.p.name, s.man.g, s.man.g.position, 3.5, E => [E(`跟${s.p.name}說話`, () => { talkTo = s.man.g; say(s.p.name, `我的車拋錨了啦！${s.line}你有拖車嗎？`, [{ t: '我去開拖車來' }]); })], { who: 1 });
  if (!away) for (const f of folks) if (f.man.g.visible) add('folk' + f.name, f.man.g, f.man.g.position, 3.2, E => [E('聊兩句', () => { talkTo = f.man.g; say(f.name, f.lines[f.i++ % f.lines.length], [{ t: '哈哈' }]); })], { who: 1 });
  if (lampGuy && lampGuy.g.visible) add('lampguy', lampGuy.g, lampGuy.g.position, 3.2, E => [E(owed() ? '跟路燈哥拿情報' : '跟路燈哥說話', () => { talkTo = lampGuy.g; if (owed()) return takeTips(); say('路燈哥', LAMPSAY[lampN++ % LAMPSAY.length], [{ t: '了解' }]); })], { who: 1 });
  return out;
}
const canReach = (c, slack = 0) => Math.hypot(c.x - me.x, c.z - me.z) < c.r + slack && clearSight(me.x, me.z, c.x, c.z, solid());
function inReach() {
  const l = cands().filter(c => canReach(c)); if (!l.length) return l;
  cam.updateMatrixWorld(); ray.setFromCamera(v2.set(-2 * shiftX / innerWidth, 0), cam); ray.far = 9; const h = ray.intersectObjects(l.map(c => c.o), true)[0]; ray.far = Infinity; let hitC = null; if (h) { let q = h.object; while (q && !(hitC = l.find(c => c.o === q))) q = q.parent; }
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  for (const c of l) { const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz); c.d = d; c.near = d < 1.75; c.hit = c === hitC ? h.point : null; c.score = d - (d > .1 ? (dx * fx + dz * fz) / d : 1) * .8 - (c === hitC ? 1.6 : 0) - (c.id === lastCand ? .3 : 0) - (c.id === obj.want ? 3 : 0); }
  return l.sort((a, b) => a.score - b.score);
}
// 越修越髒：拆一顆螺絲、換一個零件就髒一點；洗手台洗掉，睡一覺也會乾淨
function getDirty(n) { G.grime = Math.min(1, (G.grime || 0) + n); hero.man.dirty?.(G.grime); save(); }
function washUp() { const was = G.grime || 0; G.grime = 0; hero.man.dirty?.(0); sfx.splash?.(); save(); toast(was > .6 ? '水變成黑的。臉終於看得到了' : was > .04 ? '乾淨了，又是一條好漢' : '已經很乾淨了，再洗會脫皮'); }
const thingActs = (E, k) => ({ shop: () => [E('用電腦', () => { if (!G.seen.pc) { G.seen.pc = 1; toast('電腦裡的東西都搬到手機了，以後隨身帶著', 4); } pc(); })], bed: () => [E(G.time >= 1080 ? '睡到明天早上' : '躺一下', () => G.time >= 1080 ? sleep() : toast('才幾點，客人會以為你倒店'))], radio: () => [E(radioOn ? '關收音機' : '開收音機', () => { radioOn = A.radio(); radioT = 6; toast(radioOn ? '現在播放：夜市牛排之歌' : '安靜了，聽得到鄰居罵小孩'); })], cat: () => [E('摸貓', () => { sfx.meow(); toast(pick(['貓瞇起眼睛', '貓給你一個白眼', '貓決定再讓你摸三秒'])); })], sink: () => [E(G.grime > .04 ? '洗手洗臉' : '洗手', washUp)], tea: () => [E('喝茶', () => { sfx.good(); toast('回甘。精神好多了'); })], showcar: () => [E('看展示車', () => goalUI.look())] }[k]());
function zoneActs(E, j, z) {
  if (j.steal) return stealActs(E, z); if (j.own) return ownActs(E, z); if (j.crew && !(j.ready > 0)) return [E(`叫${crewOf(j)?.name || '小弟'}停手，我來`, () => takeOver(j))]; if (z === 'tail') return [E('改車尾', () => enter(j, 'tail'))];
  if (j.car.bike) return bikeActs(E, j, z);
  if (z === 'hood') return [E('打開引擎蓋', () => enter(j, 'engine'))]; if (z.startsWith('wheel')) return [E(`修${j.car.parts[z].name}`, () => enter(j, z))];
  if (j.mod) { const k = j.mod.wants.find(k => k.startsWith('paint.') && !wantDone(j, k)); return [k && has(j, k) ? sprayAct(E, j, k) : E('發動聽聲音', () => testMod(j))]; }
  const a = [E('試發動', () => testStart(j))]; if (!j.wait) a.push(E(`開去還${j.p.name}`, () => startDrive(j), 'F')); return a;
}
function bikeActs(E, j, z) {
  const test = key => E('試發動', () => testStart(j), key), back = key => E(`騎去還${j.p.name}`, () => startDrive(j), key);
  if (z !== 'seat') { // 每一邊都能試發動；換過零件以後也能直接騎去還
    const a = [E({ cvt: '打開傳動箱', plug: '看火星塞', oil: '看引擎底下', front: '修前輪', rear: '修後輪', batt: '打開電池艙', ctrl: '看控制器' }[z], () => enter(j, z)), test('F')]; if (!j.wait && Object.values(j.car.parts).some(p => p.isNew)) a.push(back('G')); return a;
  }
  if (j.car.electric) { const batt = key => E('打開電池艙', () => enter(j, 'batt'), key); return j.wait ? [test('E'), batt('F'), E('掀坐墊', () => enter(j, 'seat'), 'G')] : [test('E'), back('F'), batt('G')]; } /* 電動車的電池艙就在坐墊下，站在坐墊旁邊也要打得開 */
  const a = [test('E')]; if (!j.wait) a.push(back('F')); a.push(E('掀坐墊', () => enter(j, 'seat'), j.wait ? 'F' : 'G')); return a;
}
// 走到這個東西旁邊該站哪裡：人站前面，車子站在那個部位的外側
function standBy(c) {
  if (c.who || !c.car || c.id === 'rc') return { x: c.x, z: c.z, r: c.who ? 1.5 : Math.min(c.r, 1.8), look: { x: c.x, z: c.z } };
  const o = c.car.root.position, y = c.car.root.rotation.y, C = Math.cos(y), S = Math.sin(y), q = c.o.position, k = c.o.userData.zone, st = c.o.userData.stand; if (st) return { x: o.x + st[0] * C + st[1] * S, z: o.z - st[0] * S + st[1] * C, r: .3, look: { x: c.x, z: c.z } };
  const ax = k === 'hood' || k === 'tail' ? 0 : Math.sign(q.x) * .95, az = k === 'hood' ? -1.3 : k === 'tail' ? 1 : 0; return { x: c.x + ax * C + az * S, z: c.z - ax * S + az * C, r: .3, look: { x: c.x, z: c.z } };
}
// 直接點人或點車：伸手可及就互動，太遠就先走過去
function tapAt(px, py) {
  if (mode !== 'walk' || busy || busyLift || hiding) return; const l = cands(34); if (!l.length) return; for (const c of l) c.o.updateMatrixWorld(true);
  cam.updateMatrixWorld(); ray.setFromCamera(v2.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), cam); const h = ray.intersectObjects(l.map(c => c.o), true)[0]; let c = null; if (h) { let q = h.object; while (q && !(c = l.find(c => c.o === q))) q = q.parent; }
  if (!c || !c.who) { let bd = touch ? 46 : 26; for (const k of l) if (k.who) { wp.set(k.x, 1.15, k.z).project(cam); if (wp.z > 1) continue; const d = Math.hypot((wp.x + 1) / 2 * innerWidth - px, (1 - wp.y) / 2 * innerHeight - py); if (d < bd) { bd = d; c = k; } } }
  if (!c || !clearSight(cam.position.x, cam.position.z, c.x, c.z, solid()) && !canReach(c)) return; use(c);
}
function use(c) {
  const E = (label, fn, key = 'E', hold) => ({ key, label, fn, hold }), act = () => { const n = cands().find(k => k.id === c.id), a = n && n.acts(E, null)[0]; if (a && a.fn && !busy) { sfx.click(); a.fn(); } };
  if (canReach(c)) return act(); goTo({ ...standBy(c), id: c.id, then: act });
}
function followGoal() { // 「帶我走過去」
  if (auto) { auto = null; return; } if (!obj.p || mode !== 'walk') return; const c = obj.want && cands(400).find(c => c.id === obj.want); goTo(c ? { ...standBy(c), id: c.id } : { x: obj.p.x, z: obj.p.z, r: 2, look: obj.p });
}
function actions() {
  if (busy || busyLift) return []; const E = (label, fn, key = 'E', hold) => ({ key, label, fn, hold });
  if (mode === 'walk') {
    if (hiding) return [E('出來', () => { sfx.rustle(); hiding = null; })];
    if (H.state !== 'calm') { const h = outside2(E); if (h.length) return h; }
    let l = inReach(); if (!G.tut && obj.step && obj.want) l = l.filter(c => c.id === obj.want || !/^(car|man)/.test(c.id)); const top = l[0]; // 教學時，車子和客人只給這一步要按的按鈕
    if (!top) return outside(E); const a = top.acts(E, top.hit).slice(0, 3); lastCand = top.id;
    // 旁邊有人就一定看得到對話按鈕；同一台車伸手可及的其他地方也一起列出來
    if (!top.steal && !top.solo && a.length < 3 && !(obj.want && top.id === obj.want)) { const more = l.slice(1).filter(c => c.who || c.near).sort((x, y) => (y.who || 0) - (x.who || 0) || (x.id < y.id ? -1 : 1)); for (const c of more) { const b = c.acts(E, null)[0]; if (b && !b.hold && a.length < 3 && !a.some(q => q.label === b.label)) a.push({ ...b, key: ['E', 'F', 'G'].find(k => !a.some(q => q.key === k)) }); } }
    return a;
  }
  if (mode === 'drive' && drive && drive.free) return towActs(E);
  if (mode === 'drive' && drive) {
    const d = drive; if (d.car.falling) return []; if (d.off) return Math.abs(d.v) < .6 ? [E('下車追輪子', startChase)] : [];
    if (d.stall) return [E('按住重新發動', null, 'E', 1.5)]; if (d.near && Math.abs(d.v) < 1.2) return [E(`把車交給${d.j.p.name}`, arrive)]; if (d.near) return []; return [];
  }
  if (mode === 'chase') { const p = chase.wheel.position; if (!chase.got) return Math.hypot(p.x - me.x, p.z - me.z) < 2.5 && chase.v < 2 ? [E('撿起輪子', () => { chase.got = true; sfx.clank(); toast('抱回車子旁邊裝上去'); })] : []; const c = drive.car.root.position; return Math.hypot(c.x - me.x, c.z - me.z) < 3.4 ? [E('把輪子裝回去', refit)] : []; }
  return [];
}
function outside(E) {
  { const j = !indoor() && G.jobs.find(j => j && j.ready > 0); if (j && H.state === 'calm' && !G.bag.length) return [E(`打給${crewOf(j).name}：你看著辦`, () => crewDeliver(crewOf(j), j)), ...outside2(E)].slice(0, 2); }
  return outside2(E);
}
function outside2(E) {
  if (away) return trackActs(E);
  const near = (p, r) => Math.hypot(p.x - me.x, p.z - me.z) < r, a = [];
  { const h = H.hides.find(h => near(h, 1.9)); if (h && (G.time >= 1140 || H.state !== 'calm')) return [E(`躲進${h.name}`, () => { hiding = h; sfx.rustle(); toast(h.line || pick(HIDE)); })]; }
  if (tow && near(tow.root.position, 3.3)) return [E('開拖車', () => freeDrive())];
  if (!indoor() && Math.hypot(me.x, me.z) > 45 && !G.bag.length && H.state === 'calm') a.push(E('搭便車回車廠', rideHome, 'F')); return a;
}

// ===== 拖吊車 =====
const HOME = { x: 0, z: 18, stop: { x: 0, z: 14.5 } };
function targets() { const d = drive; if (d && (d.link || d.hot)) return [{ D: HOME, name: '車廠' }]; return [...(d && d.own ? [] : spots).map(s => ({ D: s.D, name: s.p.name + '的故障車' })), ...(G.time >= 1080 ? H.list.filter(e => !e.gone && G.known[e.id]).map(e => ({ D: { x: e.x, z: e.z, stop: { x: e.x, z: e.z } }, name: '情報：' + e.spec.name })) : []), { D: HOME, name: '車廠' }, null]; }
function setNav() { const l = targets(), t = dest && drive && !drive.link && !drive.hot ? dest : l[nav % l.length]; if (drive && drive.free) { drive.D = t && t.D; drive.dname = t ? t.name : '自由行駛'; ring.visible = !!t; if (t) ring.position.set(t.D.stop.x, .05, t.D.stop.z); drive.rt = 0; } }
function newDrive(car, over) { return { car, v: 0, yaw: car.root.rotation.y, steer: 0, look: 0, lookP: 0, t: 0, par: 1e9, dist: 0, heat: 0, stall: 0, worst: null, off: false, shake: 0, r: { len: 0, pts: [] }, rt: 0, wob: [0, 0, 0, 0], brake: 1, flat: [], plug: false, leak: false, air: false, batt: 0, pop: 2, ...over }; }
function freeDrive() {
  drive = newDrive(tow, { free: true, j: { damage: 0, birds: 0 }, link: null }); nav = 0; setNav(); sfx.doorShut(); sfx.start(); setMode('drive'); cam.fov = 72; cam.updateProjectionMatrix(); A.engine(true); night.headlights(tow.root, tow.zf); lock();
  toast(touch ? '左邊搖桿轉彎，右邊踩油門' : 'W 油門、S 煞車、A D 轉彎，N 換目的地', 4);
}
function exitDrive(x, z, yaw) { const c = drive.car.root; if (drive.own) { G.own.at = [c.position.x, c.position.z, drive.yaw]; drive.car.body.rotation.set(0, 0, 0); } A.exhaust(null); tv.set(-1.75, 0, -.6); c.localToWorld(tv); me.x = x ?? tv.x; me.z = z ?? tv.z; me.yaw = yaw ?? drive.yaw; me.pitch = 0; drive = null; ring.visible = false; arrows.forEach(a => a.visible = false); A.engine(false); night.headlights(null); tow.beacon(false, 0); setMode('walk'); cam.fov = 70; cam.updateProjectionMatrix(); sfx.doorOpen(); setTimeout(sfx.doorShut, 380); }
function towActs(E) {
  if (drive.car !== tow) return carActs(E);
  const d = drive, p = tow.root.position; if (Math.abs(d.v) > .8) return [];
  if (d.link) return Math.hypot(p.x, p.z - 13.5) < 9 ? [E('推進車位', towIn)] : [];
  const s = spots.find(s => Math.hypot(s.car.root.position.x - p.x, s.car.root.position.z - p.z) < 14.5); const a = []; if (s) a.push(E(`拖走${s.p.name}的車`, () => hook(s))); a.push(E('下車', () => exitDrive(), 'F')); return a;
}
function face(D) { // 掛好車後直接朝目的地方向停在右側車道，不用自己掉頭
  const p = tow.root.position, q = nearestRoad(p.x, p.z), r = route(p.x, p.z, D), n = r.pts.find(k => Math.hypot(k.x - q.x, k.z - q.z) > 3); if (!n) return;
  const l = Math.hypot(n.x - q.x, n.z - q.z), ux = (n.x - q.x) / l, uz = (n.z - q.z) / l; p.x = q.x - uz * 2; p.z = q.z + ux * 2; drive.yaw = tow.root.rotation.y = Math.atan2(-ux, -uz); drive.v = drive.steer = 0; tow.root.updateMatrixWorld(true);
}
function hook(s) {
  if (freeBay() === undefined) return toast('車廠沒有空車位，先把手上的車修完');
  const go = free => { sfx.click(); fade('掛鉤、上鎖、繫好……', () => { s.man.g.visible = false; spots.splice(spots.indexOf(s), 1); face(HOME); G.towing = { who: s.p.name, car: s.car.spec.id, ks: s.ks, line: s.line, x: s.car.root.position.x, z: s.car.root.position.z, yaw: s.car.root.rotation.y }; s.fee = free ? 0 : 900; save(); drive.link = attach(tow, s.car); drive.link.j = s; nav = 0; setNav(); }, () => { lock(); toast('慢慢開，後面還有一台'); }); };
  say(s.p.name, '太好了，終於有人來了！拖車要多少錢？', [{ t: '拖吊費 $900', sub: '拖回車廠才收錢', fn: () => go(false) }, { t: '順路啦，免費（賺評價）', fn: () => go(true) }]);
}
function towIn() {
  const j = drive.link.j, bay = freeBay(); if (bay === undefined) return toast('車位滿了');
  fade('倒車、倒車、好——', () => { detach(drive.link); drive.link = null; hazard(j.car, null); const b = BAYS[bay]; j.bay = bay; j.state = 'repair'; j.wait = false; G.jobs[bay] = j; G.towing = null; j.car.root.position.set(b.x, 0, b.z); j.car.root.rotation.set(0, 0, 0); parkTow(); exitDrive(1.2, 5, 0); if (j.fee) { cash(j.fee, '拖吊費'); sfx.coin(); } else { rate(5); hud(); } save(); }, () => { lock(); toast(`${j.fee ? `收到拖吊費 ${nt(j.fee)}。` : ''}修好之後開去還給${j.p.name}`, 3.5); });
}
function parkTow() { { const a = W.towAt || { x: 7.1, z: 10 }; tow.root.position.set(a.x, 0, a.z); } tow.root.rotation.set(0, Math.PI, 0); tow.body.rotation.set(0, 0, 0); }
function newSpots() {
  for (const s of spots) if (!s.keep) { s.car.dispose(); s.man.g.removeFromParent(); } spots = spots.filter(s => s.keep); for (const s of spots) s.keep = false;
  const want = G.served < 1 ? 0 : 2, t = !(drive && drive.link) && G.towing, ps = [...(t ? [t] : []), ...[...W.parkSpots].sort(() => Math.random() - .5)]; // 拖到一半重新整理：那台車還在原來的路邊
  for (const k of ps) {
    if (spots.length >= want) break; if (k !== t && spots.some(s => Math.hypot(s.D.x - k.x, s.D.z - k.z) < 40) || H.list.some(e => !e.gone && Math.hypot(e.x - k.x, e.z - k.z) < 13)) continue; const fp = PEOPLE.filter(p => !busyNames().includes(p.name) && drives(p)); if (fp.length < 3) break;
    const back = k === t && PEOPLE.find(p => p.name === t.who), p = back || pick(fp), s = makeJob(p, back ? CARS.find(c => c.id === t.car) : carFor(p, true), back ? t.ks : randKinds(G.n), false); if (back) s.line = t.line; s.car.root.position.set(k.x, 0, k.z); s.car.root.rotation.y = k.yaw; const f = { x: -Math.sin(k.yaw), z: -Math.cos(k.yaw) }, rt = { x: Math.cos(k.yaw), z: -Math.sin(k.yaw) };
    s.man.g.visible = true; s.man.g.position.set(k.x + rt.x * 2.1 + f.x, .08, k.z + rt.z * 2.1 + f.z); s.man.g.rotation.y = Math.atan2(-rt.x, -rt.z); s.yaw = k.yaw; s.D = { x: k.x, z: k.z, stop: { x: k.x + f.x * 7 - rt.x * .6, z: k.z + f.z * 7 - rt.z * .6 } }; spots.push(s);
  }
  if (drive && drive.free) { nav = 0; setNav(); }
}

// 拖到一半睡著：隔天車在車廠；車位滿了就還在原本的路邊
function dropTow() {
  const j = drive.link.j, bay = freeBay(); detach(drive.link); drive.link = null;
  if (bay === undefined) { j.car.root.position.set(j.D.x, 0, j.D.z); j.car.root.rotation.set(0, j.yaw, 0); j.man.g.visible = true; j.keep = true; spots.push(j); return; }
  hazard(j.car, null); const b = BAYS[bay]; j.bay = bay; j.state = 'repair'; j.wait = false; j.man.g.visible = false; G.jobs[bay] = j; j.car.root.position.set(b.x, 0, b.z); j.car.root.rotation.set(0, 0, 0);
}

// ===== 廠房與機械 =====
let shop, duel, dueling = false, workers = new Map();
const lvl = () => SHOP[(G.lv || 1) - 1], bayOpen = i => i === 0 || (i === 1 ? !!G.up.bay2 || G.lv > 1 : i < lvl().bays);
const needs = lv => UPGRADES.filter(u => u.lv === lv && u.need !== false);
function expand() {
  const n = SHOP[G.lv]; if (!n || G.build) return; if (needs(G.lv).some(u => !G.up[u.id])) return toast('機械還沒買齊'); if (G.money < n.cost) return toast('錢不夠付擴建費');
  G.build = 1; cash(-n.cost, '擴建成' + n.name); sfx.coin(); toast('工人說今晚施工，你睡你的', 4); save();
}
function applyShop() { shop.setLevel(G.lv); shop.setOwned(G.up); H.remap(); if (G.lv > 1) W.tape.visible = false; }
const unscrew = b => (G.up.gun ? .2 : .6) / ((G.up.comp ? 1.25 : 1) * (G.up.changer && b.part.kind === 'tire' ? 2 : 1) * (G.up.crane && b.part.zone === 'engine' ? 2 : 1));
const SEATS = [[-6.2, 3.2], [-5.4, 3.4], [-6.3, 4.4], [-5.5, 4.6], [-6.9, 5.3], [-6, 5.6]];
function seat(j) { const s = SEATS[j.bay] || SEATS[0], p = j.man.g.position; walkTo(j, [...shop.path(p.x, p.z, s[0], s[1]).slice(1), s], () => { j.man.g.rotation.y = -2.2 + Math.PI; }); }

// ===== 偷換零件 =====
const swapped = j => Object.values(j.car.parts).filter(p => p.swap);
const canSwap = (j, p) => j && !j.mod && !j.own && !j.steal && p.kind && !p.isNew && !p.swap && !p.stolen;
function swapPart(p, w) {
  const j = focus.j, gain = j.car.spec.id === 'lux' ? 'mod' : 'std'; if (w === 'bad') { G.scrap[p.kind]--; } else G.inv[p.kind][w]--;
  G.inv[p.kind][gain]++; p.swap = w; p.tier = w === 'bad' ? null : w; p.setBad(w === 'bad'); addHeat(2); sfx.coin(); const seen = j.wait && j.eye; install(p); toast(`${TIERS[gain].name}${KINDS[p.kind].name}進了你的口袋`);
  if (seen) { setTimeout(() => { kickFocus(); confront(j, () => {}, '欸欸欸！你剛剛是不是把我的零件收進口袋？'); }, 500); return; } witness();
}
const swapCost = j => Math.round(swapped(j).reduce((s, p) => s + KINDS[p.kind].cost * (j.car.spec.id === 'lux' ? 2.2 : 1), 300) / 10) * 10;
function undoSwap(j, keep) { const g = j.car.spec.id === 'lux' ? 'mod' : 'std'; for (const p of swapped(j)) { if (!keep && G.inv[p.kind][g] > 0) G.inv[p.kind][g]--; p.swap = null; p.setBad(false); p.tier = null; } }
function confront(j, next, line) { trouble(j.p, swapCost(j), line || pick(CATCH).replace('○○', swapped(j)[0]?.name || '零件'), r => { j.verdict = r; undoSwap(j, r === 'win'); save(); next(r); }, j); }
function trouble(p, cost, line, done, j) { // 賠錢，或以德服人
  const pay = k => { cash(-Math.round(cost * k), '賠' + p.name); sfx.sad(); };
  say(p.name, line, [{ t: `賠錢了事 ${nt(cost)}`, fn: () => { G.caughtAt[p.name] = G.day; pay(1); done('pay'); } }, { t: '以德服人', fn: () => virtue(p, j, r => { if (r === 'win') { addHeat(8); G.grudge[p.name] = 1; sfx.good(); toast(`${p.name}覺得你說得很有道理`, 4); } else { if (r === 'draw') addHeat(8); pay(r === 'lose' ? 2 : 1); toast(r === 'lose' ? '德行不夠，賠兩倍' : '員警勸架，照原價賠', 4); } done(r); }) }]);
}
function virtue(p, j, done) {
  for (const k in keys) keys[k] = false;
  const w = mode, at = [me.x, me.z, me.yaw, me.pitch], help = [...workers.values()].find(w => !w.member.out && w.member.st === 'idle');
  fade(away ? '到停車場，講道理' : '到門口，講道理', () => {
    const was = j && j.man.g.visible; if (j) j.man.g.visible = false; dueling = true; setMode('duel'); unlock();
    duel.start({ foe: p, at: away ? { x: track.spots.arrive.x, z: track.spots.arrive.z } : { x: 0, z: 9.5 }, umbrella: !!help && Math.random() < .3, helper: help ? { name: help.member.name, look: help.member.look, seed: seedOf(help.member.crewId || help.member.id) } : null, heat: G.heat, level: duelLevel(p.name, G), onEnd: r => { G.caughtAt[p.name] = G.day; if (r === 'win') G.duelWins++; save(); if (r === 'win') G.goals.duels++; fade(r === 'win' ? '道理講完了' : '改天再講', () => { duel.stop(); dueling = false; if (j) j.man.g.visible = was; [me.x, me.z, me.yaw, me.pitch] = at; setMode(w); cam.fov = w === 'drive' ? 72 : 70; cam.updateProjectionMatrix(); }, () => { lock(); done(r); }); } });
  });
}
function witness() { // 小弟看到了
  const w = [...workers.values()].find(w => !w.member.out && w.g.visible && Math.hypot(w.g.position.x - me.x, w.g.position.z - me.z) < 9); if (!w || Math.random() < .4) return; const m = w.member;
  if (m.nature === 'honest') { m.mood = Math.max(.15, m.mood - .15); w.bubble(lines(m, 'swapHonest'), 4); }
  else if (m.nature === 'naughty') { m.naughty = 1; w.bubble(lines(m, 'swapNaughty'), 4); }
  else setTimeout(() => { const ask = () => say(m.name, lines(m, 'swapGreedy'), [{ t: `封口費 ${nt(hushFee(m))}`, fn: () => { cash(-hushFee(m), '封口費'); if (!m.owed) m.mood = Math.min(1, m.mood + .2); } }, { t: '你什麼都沒看到', fn: () => { m.mood = Math.max(.15, m.mood - .3); addHeat(8); toast(`${m.name}去跟里長聊天了，風聲上升`); } }]); if (mode === 'focus' || mode === 'walk') { if (focus) { m.askLater = ask; } else ask(); } }, 900);
}
function sellScrap() { const v = scrapValue(G.scrap, G.up); if (!v) return; G.scrap = {}; cash(v, '賣廢鐵'); sfx.coin(); toast('廢料箱清空了'); }

// ===== 小弟 =====
const crewOf = j => j && j.crew && G.crew.find(m => m.id === j.crew), homeOf = m => { const [x, z] = shop.idle[Math.max(0, G.crew.indexOf(m)) % shop.idle.length]; return { x, z }; };
function addWorker(m) { const w = makeWorker({ scene, makePerson, member: m }), h = homeOf(m); w.g.position.set(h.x, .07, h.z); workers.set(m.id, w); m.st = 'idle'; m.out = false; m.doing = '待命'; }
function walkW(w, x, z, done) { const p = w.g.position; w.work(null); w.goTo(shop.path(p.x, p.z, x, z).map(([x, z]) => ({ x, z })), done); }
function crewCtx() {
  return { get list() { return G.crew; }, get applicants() { return G.applicants; }, get ad() { return G.ad; }, get max() { return lvl().crew; },
    post() { if (G.ad || G.money < 300) return; cash(-300, '徵人啟事'); G.ad = true; G.applicants = rollApplicants(G.day, { taken: G.crew.map(m => m.name), n: 1 }); save(); },
    hire(id) { const a = G.applicants.find(a => a.id === id); if (!a || G.crew.length >= lvl().crew) return; G.applicants = G.applicants.filter(b => b !== a); G.crew.push(a); addWorker(a); sfx.good(); toast(`${a.name}來上班了`); save(); },
    decline(id) { G.applicants = G.applicants.filter(a => a.id !== id); save(); },
    fire(id) { const m = G.crew.find(m => m.id === id); if (!m) return; for (const j of G.jobs) if (j && j.crew === id) { if (m.st === 'deliver') autoSettle(j, m, j.boss); else { j.crew = null; j.ready = 0; } } const w = workers.get(id); w && w.dispose(); workers.delete(id); G.crew = G.crew.filter(a => a !== m); save(); },
    assign(id, bay) { const m = G.crew.find(m => m.id === id); if (m) { m.bay = bay; save(); } } };
}
function crewTake(m, j) { // 走過去接待或接手
  const w = workers.get(m.id); j.crew = m.id; j.byCrew = 1; m.st = 'greet'; m.doing = '接待' + j.p.name;
  if (j.state !== 'ask') return crewWork(m, j); const p = j.man.g.position;
  walkW(w, p.x + .1, p.z + 1.1, () => { if (j.crew !== m.id || j.state !== 'ask') { if (j.crew === m.id && j.state !== 'repair') j.crew = null; if (j.state !== 'repair') return idle(m); } w.face(Math.PI); w.bubble(lines(m, 'greet', Math.random, j.car.electric), 3); j.mult = 1; j.state = 'repair'; if (G.up.scan) j.found.push(...j.ks); if (j.wait) seat(j); else walkTo(j, [[0, 7], [0, 12.5], [9, 12.6]], () => { j.man.g.visible = false; }); save(); m.t = 2.4; m.next = () => crewWork(m, j); });
}
function crewWork(m, j) {
  const w = workers.get(m.id); if (j.crew !== m.id) return idle(m); m.st = 'work'; m.doing = `修${j.p.name}的車`; const left = j.faults.filter(id => j.car.parts[id].bad);
  j.plan = plan(m, { faults: left, kinds: left.map(id => j.car.parts[id].kind), wait: j.wait }, G.up); j.prog = 0; j.stop = -1; j.touched = true; w.bubble(lines(m, 'start', Math.random, j.car.electric), 3); if (left.some(id => /wheel|brake/.test(id))) lift(j, true); 
}
function bikeSpot(j, id) { const q = j.car.zones.find(q => q.userData.zone === j.car.parts[id].zone), [x, z] = q.userData.stand, b = BAYS[j.bay]; return { x: b.x + x, z: b.z + z, yaw: Math.atan2(-x, q.position.z - z) }; }
function crewStep(m, j, dt) {
  const w = workers.get(m.id), pl = j.plan, n = Math.max(1, pl.stops || (pl.stops = j.faults.length)); j.prog += dt / pl.time; const s = Math.min(n - 1, Math.floor(j.prog * n));
  if (s !== j.stop) { j.stop = s; const id = j.faults[s] || (j.car.bike ? j.car.parts.contact ? 'contact' : 'rearwheel' : 'battery'), z = /wheel|brake/.test(id) ? 'wheel' + id.slice(-1) : 'engine', q = j.car.bike ? bikeSpot(j, id) : shop.spots(j.bay)[z]; walkW(w, q.x, q.z, () => { if (m.st !== 'work') return; w.face(q.yaw); w.work(z === 'engine' && !j.car.bike ? 'engine' : 'wrench'); if (z === 'engine' && !j.car.bike) j.car.hood.rotation.x = 1.1; }); }
  if (Math.random() < dt * .05) w.bubble(lines(m, 'work', Math.random, j.car.electric), 3); if (j.prog >= 1) crewDone(m, j);
}
function crewDone(m, j) {
  const w = workers.get(m.id), bad = (t, id) => j.plan.mistakes.some(q => q.type === t && (!q.part || q.part === id));
  for (const id of j.faults) { const p = j.car.parts[id]; if (!p.bad && !p.stolen || bad('wrong', id)) continue; const t = bad('used', id) && G.inv[p.kind].used > 0 ? 'used' : 'std'; if (G.inv[p.kind][t] > 0) G.inv[p.kind][t]--; else cash(-Math.round(KINDS[p.kind].cost * 1.1), `${m.name}叫${KINDS[p.kind].name}`); if (!p.stolen) G.scrap[p.kind] = (G.scrap[p.kind] || 0) + 1; p.stolen = false; p.setBad(false); p.installed = true; p.isNew = true; p.tier = t; p.group.visible = true; p.bolts.forEach(b => { b.state = 'in'; b.stripped = false; b.tight = bad('loose', id) ? .5 : 1; b.mesh.visible = true; look(b); }); }
  j.dry = false; for (const q of j.plan.mistakes) if (q.type === 'dent') { j.damage += q.amount || 8; sfx.clank(); } m.exp += j.plan.gain; j.car.hood.rotation.x = 0; lift(j, false); w.work(null); j.ready = 90; m.st = 'ready'; m.doing = '等你驗收';
  if (j.nocharge) { j.scam = Math.random() < (NOCHARGE_CREW[m.nature] || 0); j.tested = true; } // 老實的照實說，其他的可能亂收
  const c = j.car.root.position, how = j.nocharge && CREW_NOCHARGE[j.scam ? 'scam' : 'honest']; walkW(w, c.x - 1.9, c.z + j.car.L / 2 + .8, () => w.face(0)); w.bubble(how || lines(m, 'done', Math.random, j.car.electric), 5); sfx.good(); note('crew', m.name, how ? `${j.p.name}的車：${how}` : `${j.p.name}的車修好了，來驗收`, 'msg:crew:' + m.id); save();
}
function crewDeliver(m, j, boss) { // boss：老闆走到旁邊親自驗收
  const w = workers.get(m.id); j.ready = 0; m.st = 'deliver'; m.doing = `交車給${j.p.name}`; w.bubble(lines(m, 'auto'), 3); if (mark && mark === j) mark = null;
  const done = () => { autoSettle(j, m, boss); idle(m); }; j.boss = boss;
  if (j.wait) { const p = j.man.g.position; walkW(w, p.x + .8, p.z + .8, () => { w.bubble('車好了，請簽收', 2); m.t = 2; m.next = done; }); return; }
  const c = j.car.root.position; j.state = 'leaving'; w.g.visible = false; if (j.car.bike) { j.car.lift = c.y = 0; mount(j, null, m.look, seedOf(m.crewId || m.id)); bikeSound(j, 'out'); } else sfx.start(); const z = c.z; lift(j, false); tween(3, k => { c.z = lerp(z, 15, k * k); j.car.wheels.forEach(q => { q.spin.rotation.x = c.z / q.r; }); }, () => { j.car.root.visible = false; m.t = 22; m.next = () => { w.g.visible = true; w.g.position.set(0, .07, 9); done(); }; });
}
function autoSettle(j, m, boss) { // 沒親自驗收：工錢七折、沒小費
  if (j.nocharge) j.car.setCharge?.(1);
  const b = bill(j, false); if (!boss) b.total = Math.max(0, Math.round(b.labor * .7 + b.parts - b.fine)); if (m.naughty && Math.random() < .3) { cash(300, `${m.name}分你一半`); G.swaps.push({ who: j.p.name, cost: 900, q: .5, crew: m.name }); addHeat(3); }
  if (boss || b.s <= 3) { rate(b.s); if (j.mult < 1) badName(1, b.s); } else { G.served++; G.starSum += b.s; } cash(b.total, `${m.name}交${j.p.name}的車`); keepUsed(j, b); if (j.nocharge) afterNocharge(j); if (G.served === 1) newSpots(); toast(`${m.name}交車：${j.p.name}給 ${b.s} 顆星，收 ${nt(b.total)}。${b.why}`, 5); b.s > 2 ? sfx.coin() : sfx.sad();
  if (b.s <= 2) m.mood = Math.max(.15, m.mood - .05); const clear = () => { j.car.dispose(); j.car.cargo.forEach(q => q.removeFromParent()); j.man.g.removeFromParent(); G.jobs[j.bay] = null; G.next[j.bay] = 4; W.arms[j.bay].position.y = .1; writeSave(); }; if (focus && focus.j === j) { if (j.car.bike) leaveFocus(); focus = null; } if (j.car.bike && j.wait) { j.state = 'leaving'; j.gone = true; rideOut(j, clear); writeSave(); } else clear();
}
function idle(m) { m.st = 'idle'; m.doing = '待命'; m.next = null; m.t = 0; const w = workers.get(m.id), h = homeOf(m); w && walkW(w, h.x, h.z, () => { w.face(h.yaw ?? 0); if (m.st === 'idle') w.work(G.time > 1200 ? 'sleep' : pick(['phone', 'clean', null])); }); }
function takeOver(j) { const m = crewOf(j); delete j.scam; j.crew = null; j.byCrew = 0; j.ready = 0; j.plan = null; if (m) { const w = workers.get(m.id); w.bubble('好，老闆你來', 2.5); idle(m); } }
function workerActs(E, w) {
  const m = w.member, j = G.jobs.find(j => j && j.crew === m.id);
  if (m.st === 'ready') return [E('驗收過了，去交車', () => { if (!m.owed) m.mood = Math.min(1, m.mood + .05); w.bubble(lines(m, 'praise'), 3); crewDeliver(m, j, true); }), E('退回重修', () => { m.mood = Math.max(.15, m.mood - .05); w.bubble(lines(m, 'scold'), 3); j.ready = 0; crewWork(m, j); }, 'F')];
  if (m.st !== 'idle') return [E(`叫${m.name}停手，我來`, () => takeOver(j))].filter(() => j && m.st === 'work');
  const a = [E(`跟${m.name}說話`, () => { const mine = G.jobs.find(j => j && j.state === 'repair' && !j.crew && !j.mod); say(m.name, m.mood < .5 ? '……（擺臭臉）' : '老闆，有事嗎？', [...(mine ? [{ t: `去修${mine.p.name}的車`, fn: () => crewTake(m, mine) }] : []), { t: '沒事，辛苦了' }]); })];
  if (G.time >= 1080 && !out()) a.push(E(`帶去把風（加班費 ${nt(overtime(m))}）`, () => { if (G.money < overtime(m)) return toast('加班費都付不出來'); cash(-overtime(m), m.name + '加班費'); m.out = true; m.st = 'out'; m.doing = '把風'; w.work(null); w.bubble(lines(m, 'lookout'), 4); }, 'F')); return a;
}
const out = () => [...workers.values()].find(w => w.member.out);
let meowT = 0;
function crewTick(dt) {
  for (const w of workers.values()) {
    const m = w.member; w.g.visible = m.st === 'deliver' && G.jobs.some(j => j && j.crew === m.id && !j.wait) ? false : !(m.out && drive);
    if (mode === 'duel') { w.tick(dt, T); continue; }
    if (m.t > 0 && mode !== 'dialog') { m.t -= dt; if (m.t <= 0 && m.next) { const f = m.next; m.next = null; f(); } }
    if (m.st === 'idle' && mode !== 'dialog') { const j = G.jobs.find((j, i) => j && !j.crew && !j.mod && (m.bay == null || m.bay === i) && (j.state === 'ask' && (j.askT || 0) > 10 || j.state === 'repair' && j.byCrew)); if (j) crewTake(m, j); }
    if (m.st === 'work' && mode !== 'dialog') { const j = G.jobs.find(j => j && j.crew === m.id); j && j.plan ? crewStep(m, j, dt) : idle(m); }
    if (m.st === 'ready') { const j = G.jobs.find(j => j && j.crew === m.id); if (!j) idle(m); else if (mode !== 'dialog' && !(focus && focus.j === j) && !(drive && drive.j === j) && (j.ready -= dt) <= 0) crewDeliver(m, j); }
    if (m.out && !drive) { const p = w.g.position, x = me.x + Math.sin(me.yaw + .5) * 1.9, z = me.z + Math.cos(me.yaw + .5) * 1.9, d = Math.hypot(x - p.x, z - p.z); if (d > 14) p.set(x, .05, z); else if (d > .5) { const k = Math.min(1, dt * Math.max(3.6, d * 2) / d); p.x += (x - p.x) * k; p.z += (z - p.z) * k; w.face(Math.atan2(x - p.x, z - p.z)); } else { w.face(me.yaw + Math.PI); w.work('lookout'); }
      if (G.time >= 1140 && !indoor() && (meowT -= dt) < 0) { const c = H.cops.map(c => ({ c, d: Math.hypot(c.x - me.x, c.z - me.z) })).sort((a, b) => a.d - b.d)[0]; if (c && c.d < 34) { meowT = 7; const a = Math.atan2(-(c.c.x - me.x), -(c.c.z - me.z)) - me.yaw, s = Math.sin(a), q = Math.cos(a) > .7 ? '前面' : Math.cos(a) < -.7 ? '後面' : s > 0 ? '左邊' : '右邊'; sfx.meow(); w.bubble(lines(m, 'meow'), 3); toast(`${m.name}：「喵——」（員警在${q}，${Math.round(c.d)} 公尺）`, 3); } else meowT = 1; } }
    w.tick(dt, T);
  }
  for (const j of G.jobs) if (j) { if (j.state === 'ask' && mode !== 'dialog') j.askT = (j.askT || 0) + dt; if (j.wait && j.state === 'repair') { j.eyeT = (j.eyeT ?? 5) - dt; if (j.eyeT <= 0) { j.eye = !j.eye; j.eyeT = j.eye ? rand(3, 6) : rand(6, 11); } } }
  if (mode === 'walk') { const m = G.crew.find(m => m.askLater); if (m) { const f = m.askLater; m.askLater = null; f(); } }
}

// ===== 車隊與大碰灣 =====
var track, R, pitGame, rc = null, away = false, racing = null; // rc：我們的賽車（跟自己的車一樣能拆能修）；racing：正在跑的比賽
const solid = () => away ? track.col : W.col, rcHome = () => ({ x: G.lv > 1 ? 13.1 : 10.2, z: 10 });
const RCP = { wing: ['尾翼', 1500, '裝回'], bumper: ['保險桿', 800, '裝回'], mirror: ['後照鏡', 300, '裝回'], mirror2: ['後照鏡', 300, '裝回'], wheel0: ['左前輪'], wheel1: ['右前輪'], wheel2: ['左後輪'], wheel3: ['右後輪'] };
const lose = (id, off) => { const p = rc.car.parts[id]; if (p) { p.installed = !off; p.group.visible = !off; } };
function makeRc() {
  if (rc) { rc.car.dispose(); rc = null; } const o = G.racecar; if (!o) return; const car = buildRace({ base: o.base, color: o.color, no: o.no, team: '什麼都修車隊' });
  rc = { own: true, race: true, p: { name: '車隊' }, car, bay: -1, faults: [], ks: [], found: [], state: 'own', damage: 0, birds: 0 }; scene.add(car.root); o.bad = (o.bad || []).filter(id => car.parts[id]); for (const id of o.bad) lose(id, true); if (o.dmg > .05) car.dirt(o.dmg); parkRc();
}
function parkRc() { if (!rc) return; const h = away ? track.spots.garage : { ...rcHome(), yaw: Math.PI }; rc.car.root.visible = true; rc.car.root.position.set(h.x, 0, h.z); rc.car.root.rotation.set(0, h.yaw || 0, 0); rc.car.body.rotation.set(0, 0, 0); }
const fame = n => { const was = fameLevel(G.fame).lv; G.fame = Math.max(0, G.fame + n); const f = fameLevel(G.fame); if (f.lv > was) toast(`車隊人氣升級：${f.name}`, 5); };
function raceActs(E, hit) { // 對著車看：先修離準星最近的掉落零件，再敲鈑金
  const j = rc;
  const o = G.racecar, a = [], near = (o.bad || []).map(id => ({ id, d: hit ? rc.car.parts[id].group.getWorldPosition(tv).distanceTo(hit) : 0 })).sort((a, b) => a.d - b.d)[0];
  if (near) { const id = near.id, w = id.startsWith('wheel'), own = w && ['std', 'used', 'mod'].find(t => G.inv.tire[t] > 0), c = w ? own ? 0 : KINDS.tire.cost : RCP[id][1]; a.push({ ...E(`按住裝回${RCP[id][0]}${c ? ' ' + nt(c) : '（用庫存輪胎）'}`, null, 'E', G.up.gun ? 1 : 1.8), tick: () => { if ((noiseT -= .02) < 0) { noiseT = .5; G.up.gun ? sfx.gun() : sfx.ratchet(); } }, stop() {}, done: () => { if (own) G.inv.tire[own]--; else cash(-c, '賽車' + RCP[id][0]); o.bad = o.bad.filter(b => b !== id); lose(id, false); sfx.clank(); toast(`${RCP[id][0]}裝回去了${o.bad.length ? `，還差${o.bad.map(b => RCP[b][0]).join('、')}` : ''}`); save(); } }); }
  else if (o.dmg > .02) { const c = Math.round(o.dmg * 60) * 100; a.push({ ...E(`按住敲平鈑金 ${nt(c)}`, null, 'E', G.up.booth ? 1 : 2.5), tick: () => { if ((noiseT -= .02) < 0) { noiseT = .4; sfx.clank(); } }, stop() {}, done: () => { cash(-c, '賽車鈑金'); o.dmg = 0; rc.car.dirt(0); sfx.good(); toast('敲平了，遠看完全看不出來'); save(); } }); }
  a.push(away ? E('載賽車回車廠', leaveTrack, 'F') : E('載去大碰灣國際賽道', goTrack, 'F')); return a;
}
function goTrack() {
  if (G.guard) return toast('員警在門口，現在哪裡都別想去');
  if (busy || away || mode !== 'walk') return;
  if (G.bag.length || H.state !== 'calm') return toast('先把背包裡的東西處理掉，賽道門口有員警'); if (G.jobs.some(j => j && j.mod)) return toast('改車客還在等你'); if (G.time >= 1440) return toast('太晚了，賽道關門了');
  fade(rc ? '載著賽車，沿著海邊開……' : '開著拖車，沿著海邊去逛逛……', () => { dest = flag = null; walkR = { len: 0, pts: [] }; hideRoute(); auto = null; away = true; track.setActive(true); G.time = Math.min(1500, G.time + 30); const s = track.spots.arrive; me.x = s.x; me.z = s.z; me.ox = null; me.yaw = s.yaw || 0; me.pitch = 0; parkRc(); const n = raceDay(G.day, G.wins); track.crowd(n.race ? .35 + fameLevel(G.fame).crowd * .65 : .08); trackBoard(); hud(); }, () => { lock(); const n = raceDay(G.day, G.wins); toast(n.race && G.raced !== G.day ? `今天是「${n.name}」，去報名台報名` : '今天沒比賽，可以練習跑計時。要回去在大門口，或手機「地圖」', 5); });
}
function home() { away = false; track.setActive(false); parkRc(); me.x = rcHome().x - 2.2; me.z = 9; me.yaw = 0; me.pitch = 0; }
function leaveTrack() { if (!away || racing || busy) return; phone.close(); fade('把賽車綁上拖車，回家', () => { home(); G.time = Math.min(1500, G.time + 30); hud(); save(); }, () => lock()); }
function trackBoard(l) { const n = nextRace(G.day, G.wins); track.board(l || ['大碰灣國際賽道', `下一場：${n.inDays ? n.weekday : '今天'}`, n.name, `我們的最佳圈 ${G.best ? lapT(G.best) : '還沒跑過'}`, `出賽 ${G.races} 場，${G.wins} 勝`]); }
const lapT = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
function trackActs(E) {
  const n = (p, r) => p && Math.hypot(p.x - me.x, p.z - me.z) < r, s = track.spots, d = raceDay(G.day, G.wins);
  if (n(s.signup, 3)) { const a = [E('練習跑計時', () => ready(() => runRace(null, true)))]; if (d.race && G.raced !== G.day) a.unshift(E(`報名「${d.name}」`, signup)), a[1].key = 'F'; return a; }
  if (n(s.board, 3)) return [E('看成績', () => say('成績看板', `出賽 ${G.races} 場，${G.wins} 勝。最佳圈 ${G.best ? lapT(G.best) : '還沒跑過'}。人氣稱號「${fameLevel(G.fame).name}」。`, [{ t: '繼續加油' }]))];
  if (n(s.arrive, 7)) return [E(rc ? '載賽車回車廠' : '開拖車回車廠', leaveTrack, 'F')]; // 大門口就能走
  if (n(s.stand, 3)) return [E('坐一下看海', () => { sfx.good(); toast(pick(['海風很鹹，跟我們的成績一樣有味道', '看台阿伯說：最後一彎要晚一點煞車', '海鷗在看你的香腸']), 4); })];
  if (n(rc ? rc.car.root.position : s.garage, 4)) return [E('載賽車回車廠', leaveTrack, 'F')]; return [];
}
function ready(f) { if (!rc) return toast('還沒有賽車，用手機「人手」裡的車隊買一台', 4); const w = G.racecar.bad.find(id => id.startsWith('wheel')); if (w) return toast(`${RCP[w][0]}還沒裝回去，對著車按住裝`, 4); f(); }
function signup(tier) {
  const base = raceDay(G.day, G.wins), top = topTier(G.goals);
  if (tier === undefined && top) return ready(() => say('報名台', '要報哪一級？級數越高，對手越兇，獎金越肥。', [...LEAGUE.slice(0, top + 1).map((t, i) => ({ t: `${t.name}（報名費 ${nt(leagueDay(base, i).fee)}）`, fn: () => signup(i) })).reverse(), { t: '我再想想' }]));
  const d = leagueDay(base, tier), fee = d.fee;
  if (G.money < fee) return say('報名台', `「${d.name}」報名費 ${nt(fee)}，你現在有 ${nt(G.money)}，還差 ${nt(fee - G.money)}。先回去修幾台車；平日的練習跑計時不用錢。`, [{ t: '知道了' }]); if (tier && G.money < d.fee) return toast(`錢不夠報${d.name}，要 ${nt(d.fee)}`, 3);
  ready(() => say('報名台', `「${d.name}」，六台車跑三圈，一定要進站一次。報名費 ${nt(fee)}，第一名 ${nt(d.purse[0])}。誰要開？`, [{ t: '我自己開', fn: () => runRace(null, false, tier) }, ...G.racers.slice(0, 2).map(r => ({ t: `派${r.name}（${nt(r.wage)}）`, fn: () => runRace(r, false, tier) })), ...(G.racers.length > 2 ? [{ t: `派${G.racers[2].name}（${nt(G.racers[2].wage)}）`, fn: () => runRace(G.racers[2], false, tier) }] : []), { t: '我再想想' }].slice(0, 5)));
}
function runRace(driver, practice, tier) {
  const d = leagueDay(raceDay(G.day, G.wins), practice ? 0 : tier), st = carStats(G.racecar), o = G.racecar; if (!practice) { const need = d.fee + (driver ? driver.wage : 0); if (G.money < need) return toast(`錢不夠：要 ${nt(need)}（${driver ? '報名費加出賽費' : '報名費'}），還差 ${nt(need - G.money)}`, 4); }
  if (!practice) { cash(-d.fee, '報名費'); if (driver) cash(-driver.wage, `${driver.name}出賽費`); G.raced = G.day; G.races++; }
  for (const k in keys) keys[k] = false; const strength = practice ? .3 : d.strength * .82;
  fade(practice ? '戴上安全帽' : driver ? '戴上耳機，坐進指揮台' : '戴上安全帽，心跳一百八', () => {
    racing = { driver, practice, d, quit: 0, lines: 0 }; rc.car.root.visible = false; setMode('gp'); unlock(); viewer.reset(); if (!practice) track.crowd(.35 + fameLevel(G.fame).crowd * .65);
    R.start({ laps: 3, mode: practice ? 'practice' : 'race', best: practice ? G.ghost : null, strength, level: d.pace || 1, entrants: [{ name: driver ? driver.name : '你', team: '什麼都修車隊', color: o.color, no: o.no, base: o.base, player: !driver, ours: true, driver: driver ? { ...driver, ...effective(driver) } : null, car: st }, ...(practice ? [] : pickRivals(5, strength))], onEvent: raceEvent, onFinish: raceDone });
    A.engine(!driver); if (!driver) A.exhaust('cannon'); orders();
  }, () => { if (!driver) lock(); toast(practice ? (touch ? '搖桿轉彎，右邊油門；跑滿三圈或隨時結束' : 'WASD 開車，空白鍵手煞車，V 換視角，R 回賽道') : driver ? (touch ? '你是站長：用下面的按鈕指揮車手' : '你是站長：按 1 衝、2 省、3 進站') : touch ? '搖桿轉彎，右邊油門；記得進站一次' : 'WASD 開車，空白鍵手煞車，V 換視角，B 進站；記得進站一次', 5); });
}
function orders() { // 站長指令與退出
  const e = $('#orders'), r = racing; e.innerHTML = ''; const b = (t, f, c) => { const x = document.createElement('button'); x.textContent = t; if (c) x.className = c; x.onclick = () => { f(x); x.blur(); }; e.append(x); return x; };
  b(r.practice ? '結束練習' : '退出', x => { if (r.practice || r.quit) return endRace(null); r.quit = 1; x.textContent = '真的要退？'; setTimeout(() => { if (racing === r) { r.quit = 0; x.textContent = '退出'; } }, 2500); }, 'ghost');
}
function radioSay(kind) { const d = racing && racing.driver; if (!d) return; const t = radio(d, kind); if (t) R.say(d.name, t, 3.5); }
function raceEvent(e) {
  if (!racing) return; if (e.type === 'radio') return radioSay(e.kind); if (e.type === 'hit' && e.who && (e.who.player || e.who.ours)) racing.crashes = (racing.crashes || 0) + 1;
  if (e.type === 'pit') { racing.wait = { e, x: 1e9, z: 0, t: 0 }; return; }
}
function pitStart(e) { // 車子停穩了才蹲下去換胎
  { const own = !racing.driver, r = racing.driver; viewer.reset(); const car = e.who.mesh; for (let i = 0; i < 4; i++) car.parts['wheel' + i].bolts ||= []; if (car.driver) car.driver.visible = true; pitGame.start({ car, wheels: [0, 1, 2, 3], skillHelp: clamp((r ? effective(r).pit * .4 : .15) + (G.up.torque ? .25 : 0) + (G.up.comp ? .15 : 0), 0, 1), gun: !!G.up.gun, drive: own, onDone: q => { body.classList.remove('pitting'); if (!racing) return; R.pitDone({ ...q, fixed: false }); if (r) radioSay(q.time < 11 && q.tight.every(t => t >= .75) ? 'pitgood' : 'pitbad'); if (own) lock(); } }); body.classList.add('pitting'); if (own) unlock(); return; }
}
function raceTick(dt) {
  if (mode === 'dialog') return; const r = racing, own = !r.driver; const input = own ? { gas: Math.max(keys.KeyW || keys.ArrowUp ? 1 : 0, ped.gas), brake: Math.max(keys.KeyS || keys.ArrowDown ? 1 : 0, ped.brake), steer: clamp((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) - stick.x * 1.1, -1, 1), hand: !!keys.Space } : { gas: 0, brake: 0, steer: 0, hand: false };
  R.tick(dt, pitGame.active ? { gas: 0, brake: 1, steer: 0, hand: false } : input); if (!racing) return;
  if (r.wait) { const w = r.wait, p = w.e.who.mesh.root.position, still = Math.hypot(p.x - w.x, p.z - w.z) < .002; w.x = p.x; w.z = p.z; w.t += dt; if (still || w.t > 2) { r.wait = null; pitStart(w.e); } }
  if (pitGame.active) { const s = R.state; if (s && s.pos) pitGame.setInfo(`目前第 ${s.pos} 名`); pitGame.tick(dt); return; }
  if (own) { const c = R.camCar; if (c) { r.look = lerp(r.look || 0, r.lookT || 0, dt * 8); r.lookT = (r.lookT || 0) * Math.exp(-dt * 1.4); viewer.back = !!keys.KeyC || viewHold; viewer.tick(dt, { ...c, look: r.look, lookP: 0, walls: track.walls, boxes: [], helmet: true }); A.rev(clamp(Math.abs(c.v) / 34, 0, 1), input.gas, true); } }
  else { const v = R.view; if (v) { cam.position.set(v.x, v.y, v.z); cam.lookAt(v.tx, v.ty, v.tz); if (Math.abs(cam.fov - v.fov) > .05) { cam.fov = v.fov; cam.updateProjectionMatrix(); } } }
}
function endRace(res) { // 收場：回到賽道廣場
  const r = racing; if (!r) return; racing = null; A.engine(false); A.exhaust(null); const best = res && res.best || R.state && R.state.best || 0;
  fade(res ? '香檳其實是汽水' : '開回維修站', () => {
    pitGame.active && pitGame.stop(); R.stop(); viewer.reset(); body.classList.remove('boss', 'pitting'); $('#orders').innerHTML = ''; parkRc(); const s = track.spots.crew[0]; me.x = s.x; me.z = s.z; me.ox = null; me.yaw = s.yaw || 0; me.pitch = 0; setMode('walk'); cam.fov = 70; cam.updateProjectionMatrix(); track.lights(0);
    if (best && (!G.best || best < G.best)) { G.best = best; if (res && res.ghost && res.ghost.data) G.ghost = res.ghost; r.record = true; } G.time = Math.min(1500, G.time + (r.practice ? 20 : 60)); hud(); save();
  }, () => { lock(); if (res) results(r, res); else { trackBoard(); toast(r.practice ? best ? `練習結束，最佳圈 ${lapT(best)}${r.record ? '，新紀錄！' : ''}` : '練習結束' : '退賽了，報名費就當門票', 4); if (!r.practice) fame(-3); } });
}
function raceDone(res) { if (racing) endRace(res); }
function results(r, res) {
  const o = G.racecar, d = res.damage || {}, purse = r.practice ? 0 : r.d.purse[res.pos - 1] || 0; o.dmg = clamp((o.dmg || 0) + (d.body || 0) / 100 * .7, 0, 1); o.bad = [...new Set([...o.bad, ...Object.keys(d.parts || {}).filter(k => d.parts[k] && rc.car.parts[k]), ...((d.parts || {}).mirror > 1 ? ['mirror2'] : [])])]; for (const id of o.bad) lose(id, true); if (o.dmg > .05) rc.car.dirt(o.dmg);
  if (r.practice) { trackBoard(); return toast(`練習完成，最佳圈 ${lapT(res.best || G.best || 0)}`, 4); }
  if (res.pos === 1) G.wins++; recordRace(G.goals, r.d.tier || 0, res.pos); const gain = fameGain(res.pos, !r.driver); fame(gain); if (purse) cash(purse, `「${r.d.name}」第 ${res.pos} 名獎金`); res.pos <= 3 ? sfx.fanfare() : sfx.sad(); save();
  trackBoard([r.d.name, ...res.order.map((q, i) => `${i + 1}${q.name}${lapT(q.total ?? q.time)}${q.pen ? '（罰）' : ''}`)]);
  const grow = r.driver ? gainRace(r.driver, { pos: res.pos, crashes: r.crashes || 0, finished: true }) : '', fix = o.dmg > .02 || o.bad.length ? `<p>賽車受傷了：${o.bad.length ? '掉了' + o.bad.map(id => RCP[id][0]).join('、') + '。' : ''}鈑金 ${Math.round(o.dmg * 100)}%。回車廠慢慢修。</p>` : '';
  panel(`<h2>${esc(r.d.name)}：第 ${res.pos} 名</h2><ol class="rank">${res.order.map(q => `<li class="${q.ours ? 'me' : ''}"><b>${esc(q.name)}</b><span>${esc(q.team || '')}</span><i>${lapT(q.total ?? q.time)}${q.pen ? '（罰秒）' : ''}</i></li>`).join('')}</ol><dl><dt>獎金</dt><dd>${nt(purse)}</dd><dt>人氣</dt><dd>${gain >= 0 ? '+' : ''}${gain}（${esc(fameLevel(G.fame).name)}）</dd></dl>${grow ? `<p>${esc(grow)}</p>` : ''}${fix}<button id="ok" class="go">收工</button>`); // 關閉後看看原車主在不在
  $('#ok').onclick = () => { closePanel(); if (o.src === 'hot' && Math.random() < .22) recognised(o); };
}
function recognised(o) { const p = PEOPLE.find(p => p.name === o.owner) || pick(PEOPLE.filter(drives)); setTimeout(() => trouble(p, 6000, pick(HOTRACE), q => { if (q !== 'win') toast(`賠完了，車還是你的。${p.name}說至少跑得比以前快`, 5); else toast(`${p.name}決定幫你加油`, 4); o.src = 'buy'; save(); }), 300); }
function teamCtx() {
  const o = () => G.racecar;
  return { get car() { return o(); }, get racers() { return G.racers; }, get applicants() { return G.rapps; }, get ad() { return G.rad; }, get fame() { return G.fame; }, get money() { return G.money; }, day: G.day, get next() { return nextRace(G.day, G.wins); }, get hotCars() { return G.own && G.own.hot ? [{ id: 'own', name: CARS.find(c => c.id === G.own.car).name }] : []; }, get crew() { return G.crew; },
    buyCar(id) { const c = RACECARS.find(c => c.id === id); if (!c || o() || G.money < c.price) return; cash(-c.price, '買' + c.name); G.racecar = newRaceCar(id); makeRc(); sfx.good(); toast('賽車送到了，停在門口右邊', 4); save(); },
    convertHot() { if (o() || !G.own || G.money < HOT_COST) return; cash(-HOT_COST, '改成賽車'); G.racecar = newRaceCar(G.own.car, 'hot', { color: G.own.color, owner: G.own.owner }); mine.car.dispose(); mine = null; G.own = null; makeRc(); addHeat(-6); sfx.good(); toast('改好了，連原本的媽媽都認不出來。大概', 4); save(); },
    sellCar() { if (!o()) return; cash(sellPrice(o()), '賣賽車'); G.racecar = null; makeRc(); save(); }, tune(id) { const t = TUNE.find(t => t.id === id), l = o() && (o().tune[id] || 0); if (!t || !o() || l >= t.lv || G.money < t.cost[l]) return; cash(-t.cost[l], '升級' + t.name); o().tune[id] = l + 1; sfx.gun(); save(); },
    setNo(n) { if (o()) { o().no = clamp(n | 0, 0, 99); makeRc(); save(); } }, setColor(h) { if (o()) { o().color = typeof h === 'string' ? parseInt(h.replace('#', ''), 16) : h; makeRc(); save(); } },
    post() { if (G.rad || G.money < RACER_AD) return; cash(-RACER_AD, '徵車手'); G.rad = true; G.rapps = rollRacers(G.day, { taken: G.racers.map(r => r.name), n: 1 }); save(); },
    hire(id) { const a = G.rapps.find(a => a.id === id); if (!a || G.racers.length >= MAX_RACERS || G.money < a.sign) return; cash(-a.sign, a.name + '簽約金'); G.rapps = G.rapps.filter(b => b !== a); G.racers.push(a); sfx.good(); toast(`${a.name}簽約了`); save(); }, decline(id) { G.rapps = G.rapps.filter(a => a.id !== id); save(); }, fire(id) { G.racers = G.racers.filter(a => a.id !== id); save(); },
    convert(id) { const m = G.crew.find(m => m.id === id), r = m && G.racers.length < MAX_RACERS && fromCrew(m); if (!r) return; crewCtx().fire(id); G.racers.push(r); toast(`${r.name}脫下工作服，換上賽車服`, 4); save(); } };
}

// ===== 晚上：改車客 =====
const BAG = 4;
const canMod = j => !!(j && (j.mod || j.own));
const has = (j, k) => !!((j.mod && j.mod.kit[k]) || G.mods[k] > 0);
const stock = (j, slot) => [...new Set([...Object.keys((j.mod && j.mod.kit) || {}), ...Object.keys(G.mods)])].filter(k => k.startsWith(slot + '.') && has(j, k));
const wantDone = (j, k) => { const [s, i] = k.split('.'); return !!j.car.mods && j.car.mods[s] === i && (s !== 'wing' || j.car.parts.wing.installed); };
function dress(car, mods) { // 套外觀；有尾翼就直接鎖上
  applyMods(car, mods); const w = car.parts.wing; w.installed = !!mods.wing; w.group.visible = !!mods.wing; w.bolts.forEach(b => { b.state = mods.wing ? 'in' : 'out'; b.tight = 1; b.mesh.visible = !!mods.wing; });
}
function useMod(j, k) { // 用掉一份；自己的車換下來的舊品收回庫存
  const [s, i] = k.split('.'), old = j.car.mods && j.car.mods[s]; if (j.mod && j.mod.kit[k]) j.mod.kit[k]--; else G.mods[k]--; if (j.own && old) G.mods[s + '.' + old] = (G.mods[s + '.' + old] || 0) + 1; save(); return [s, i];
}
function fitMod(j, k) { const [s, i] = useMod(j, k); applyMods(j.car, { ...j.car.mods, [s]: i }); sfx.coin(); }
function modCard(p) {
  const j = focus.j, on = j.car.mods && j.car.mods[p.slot]; focus.card = p; sel = null;
  if (!p.optional || on) { p.group.visible = true; scene.attach(p.group); cam.getWorldDirection(tv); p.group.position.copy(cam.position).addScaledVector(tv, 1.15).add(V(0, .16, 0)); }
  const e = $('#card'), d = e.children[2]; e.className = ''; e.style.display = 'block'; e.children[0].textContent = on ? modOf(p.slot + '.' + on).name : p.optional ? '裝尾翼' : '原廠排氣管'; e.children[1].textContent = on ? modOf(p.slot + '.' + on).text : p.optional ? '選一支，裝上去就對了。' : '安安靜靜，里長最喜歡的那種。'; d.innerHTML = '';
  const btn = (t, f, c) => { const b = document.createElement('button'); b.textContent = t; b.className = c || ''; b.onclick = f; d.append(b); };
  for (const k of stock(j, p.slot)) btn('裝' + modOf(k).name, () => { fitMod(j, k); install(p); });
  if (!p.optional || on) btn('裝回去', () => install(p), 'ghost');
  if (on && j.own) btn(p.optional ? '拿掉不裝' : '換回原廠', () => { G.mods[p.slot + '.' + on] = (G.mods[p.slot + '.' + on] || 0) + 1; applyMods(j.car, { ...j.car.mods, [p.slot]: null }); save(); if (p.optional) stash(); else install(p); }, 'ghost');
  btn('先放旁邊', stash, 'ghost');
}
const nextBooking = () => G.bookings.filter(b => b.status === 'yes').sort((a, b) => a.hour - b.hour)[0];
function bookIn(b, bay) {
  const p = PEOPLE.find(p => p.name === b.who), spec = CARS.find(c => c.id === b.car); b.status = 'here'; const j = G.jobs[bay] = makeJob(p, { ...spec, cage: false }, [], true);
  Object.assign(j, { bay, line: b.line, patience: 420, pmax: 420, touched: true, mod: { id: b.id, wants: b.wants, bring: b.bring, offer: b.offer, kit: b.bring ? Object.fromEntries(b.wants.map(k => [k, 1])) : {} } }); driveIn(j);
}
function dropMod(j) { const b = G.bookings.find(b => b.id === j.mod.id); if (b) b.status = 'missed'; j.car.dispose(); j.man.g.removeFromParent(); G.jobs[j.bay] = null; W.arms[j.bay].position.y = .1; }
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
function sprayAct(E, j, k) {
  const m = modOf(k), from = j.car.mods && j.car.mods.paint ? MODS.paint.items[j.car.mods.paint].color : j.car.spec.color;
  return { ...E(`按住噴${m.name}`, null, 'E', G.up.booth ? 1 : 3), tick: (dt, q) => { paintCar(j.car, mix(from, m.color, q)); if ((noiseT -= dt) < 0) { noiseT = .16; sfx.spray(); } }, stop: () => paintCar(j.car, from), done: () => { fitMod(j, k); if (j.own) { G.own.mods = { ...j.car.mods }; mine.want = null; } sfx.good(); toast('噴好了，記得不要摸'); save(); } };
}
let demoT = 0;
function testMod(j) { sfx.start(); demoT = 2.2; A.exhaust(j.car.mods && j.car.mods.pipe || null); A.engine(true); toast(j.car.mods && j.car.mods.pipe ? '里長家的燈亮了' : '轟——很原廠的聲音'); }
function settleMod(j) {
  const c = check(j.car), done = j.mod.wants.filter(k => wantDone(j, k)).length, k = done / j.mod.wants.length, late = j.patience <= 0;
  const s = clamp(Math.round(5 - (1 - k) * 3.4 - Math.min(2, c.loose * .4) - (late ? 1 : 0)), 1, 5), base = Math.round(j.mod.offer * k * boothPay(G.up)), tip = s === 5 ? Math.round(j.mod.offer * (G.up.booth ? .3 : .15)) : 0, b = G.bookings.find(b => b.id === j.mod.id); if (b) b.status = 'done';
  const rep0 = starLevel(G.stars).avg; rate(s); cash(base + tip, j.p.name + '的改裝'); s > 2 ? sfx.coin() : sfx.sad(); paid = base + tip > 0; const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
  panel(`<h2>${esc(j.p.name)}的改裝收據</h2><div class="st" aria-label="${s} 顆星">${'★'.repeat(s)}${'☆'.repeat(5 - s)}</div><q>${esc(pick(s > 3 ? MODGOOD : MODBAD))}</q><dl>${j.mod.wants.map(k => row(modOf(k).name, wantDone(j, k) ? '裝好' : '沒裝')).join('')}${tip ? row('小費', nt(tip)) : ''}<dt class="sum">收到</dt><dd class="sum">${nt(base + tip)}</dd></dl>${repLine(rep0)}<button id="ok">慢慢開，不要炸街</button>`, el => el.querySelector('#ok').onclick = () => { closePanel(false); lock(); goHome(j, false); });
}

// ===== 晚上：順手牽車 =====
const addHeat = n => { G.heat = clamp(Math.round(G.heat + n), 0, 100); hud(); save(); };
function newNight() { { const back = Math.round(Object.values(G.tips).reduce((n, t) => n + t.cost, 0) / 2); G.tips = {}; if (back) { cash(back, '路燈哥退一半'); note('bulb', '路燈哥', '天亮了你還沒來。燈點了一整晚，錢退一半', 'book'); } } G.known = {}; G.bookings = rollBookings(G.day, { people: PEOPLE, cars: AUTOS, served: G.served }); H.newDay(G.day, { avoid: spots.map(s => ({ x: s.D.x, z: s.D.z })) }); }
function stealActs(E, z) {
  const j = mark, e = j.e; if (H.state === 'chase') return []; if (G.time < 1140) return [E('看一下這台車', () => toast(`${e.owner}的${e.spec.name}。${G.time < 1080 ? '大白天的' : '天還沒全黑'}，整條街都在看你`))];
  const F = E('開引擎蓋找零件', () => enter(j, 'engine'), 'F');
  if (z.startsWith('wheel')) return j.car.parts[z].installed || j.car.parts['brake' + z[5]].installed ? [E(j.car.parts[z].installed ? `拆${j.car.parts[z].name}` : `拆${j.car.parts['brake' + z[5]].name}`, () => enter(j, z))] : [];
  if (z === 'hood') return [E('開引擎蓋找零件', () => enter(j, 'engine'))];
  return [{ ...E('按住撬門開走（可分段）', null, 'E', e.value > 2 ? 5 : 3.6), tick: (dt, q) => { j.pry = true; H.addNoise(dt * .95); if ((noiseT -= dt) < 0) { noiseT = .5; sfx.creak(); } }, keep: j, stop: () => { j.pry = false; }, done: () => { j.pry = false; takeCar(j); } }, F];
}
function pocket(p) {
  const e = focus.j.e, tier = stolenTier(e.value); G.bag.push({ kind: p.kind, tier, id: p.id, e: e.id, car: e.spec.id, color: e.spec.color }); H.take(e, p.id); sfx.coin(); toast(`${TIERS[tier].name}${KINDS[p.kind].name}到手（${G.bag.length}／${BAG}）`); save();
}
function bank() {
  const n = G.bag.length, seen = {}; for (const b of G.bag) { G.inv[b.kind][b.tier]++; G.hot[b.kind] = (G.hot[b.kind] || 0) + 1; if (!seen[b.e]) { seen[b.e] = 1; G.victims.push(b); } }
  G.log.push({ day: G.day, text: `「撿到」${n} 件零件` }); { const o = out(); if (o && G.bag.some(b => b.tier === 'std')) cash(-300, o.member.name + '分紅'); } G.bag = []; addHeat(n * 5); sfx.coin(); toast(`${n} 件零件入庫。明天可能會有人來問`, 4);
}
function takeCar(j) {
  const e = j.e, at = { x: e.x, z: e.z, yaw: e.yaw }, gone = [...e.taken]; if (gone.some(i => i.startsWith('wheel'))) return toast('少了輪子，你自己拆的，忘了嗎？'); if (gone.includes('battery')) return toast('電瓶在你背包裡，它發不動');
  const car = buildCar({ ...e.spec, cage: false }); for (const id of gone) { const p = car.parts[id]; p.installed = false; p.group.visible = false; } H.remove(e); mark = null; scene.add(car.root); car.root.position.set(at.x, 0, at.z); car.root.rotation.y = at.yaw;
  drive = newDrive(car, { free: true, hot: { id: e.id, value: e.value, owner: e.owner }, j: { damage: 0, birds: 0 }, link: null }); rideOff(); toast('發動了！安靜地開，不要按喇叭', 4);
}
function rideOff() { sfx.doorShut(); sfx.start(); nav = 0; setNav(); setMode('drive'); cam.fov = 72; cam.updateProjectionMatrix(); A.engine(true); night.headlights(drive.car.root, drive.car.zf); lock(); }
function carActs(E) {
  const d = drive, p = d.car.root.position; if (Math.abs(d.v) > .8) return [];
  if (d.hot) return Math.hypot(p.x, p.z - 13.5) < 9 ? [E('開進車廠', () => H.state === 'chase' ? toast('後面還跟著一台小綿羊，先甩掉') : G.guard ? toast(`員警還在門口，再 ${Math.ceil(G.guard)} 秒`) : stashCar())] : [E('棄車', () => { const c = d.car; exitDrive(); puff(c, 0xffffff, 'front'); c.dispose(); toast('車留在路邊，明天會有人撿回去'); }, 'F')];
  return [E('下車', () => { exitDrive(); save(); }, 'F')];
}
function stashCar() {
  const d = drive, c = d.car, v = d.hot.value, scrap = SCRAP[v], tier = stolenTier(v), left = k => Object.values(c.parts).filter(p => p.kind === k && p.installed).length ? 1 : 0;
  const end = f => fade('鐵門拉下來……', () => { exitDrive(0, 5, 0); f(); G.tease = 1; save(); }, () => lock());
  say('車廠', `${d.hot.owner}的車到手了。要怎麼處理？`, [
    { t: `拆成零件（廢鐵 ${nt(scrap)}＋零件）`, fn: () => end(() => { c.dispose(); G.inv.tire[tier] += 1; for (const k of ['battery', 'radiator', 'air', 'brake']) G.inv[k][tier] += left(k); cash(scrap, '賣廢鐵'); addHeat(28); toast(`能用的輪胎只剩一顆，其他${TIERS[tier].name}零件入庫`, 4); }) },
    { t: G.own ? '留下來自己開（換掉現在那台）' : '留下來自己開', fn: () => end(() => { if (mine) { mine.car.dispose(); mine = null; cash(SCRAP[carValue(G.own)], '賣掉舊車'); } G.own = { value: v, car: c.spec.id, color: c.spec.color, plate: c.spec.plate, mods: {}, hot: true, owner: d.hot.owner }; c.dispose(); makeMine(); addHeat(28); toast('停在門口左邊。最好趕快換個顏色', 5); }) },
  ]);
}
function makeMine() { const o = G.own, car = buildCar({ ...CARS.find(c => c.id === o.car), color: o.color, plate: o.plate, cage: false }); mine = { own: true, p: { name: '你' }, car, bay: -1, faults: [], ks: [], found: [], state: 'own', damage: 0, birds: 0 }; dress(car, o.mods || {}); scene.add(car.root); if (o.at && !(G.time < 490)) { car.root.position.set(o.at[0], 0, o.at[1]); car.root.rotation.y = o.at[2]; } else parkMine(); }
function parkMine() { if (!mine) return; { const a = W.ownAt || { x: -7.1, z: 10 }; mine.car.root.position.set(a.x, 0, a.z); } mine.car.root.rotation.set(0, Math.PI, 0); mine.car.body.rotation.set(0, 0, 0); G.own.at = null; }
function ownActs(E, z) {
  const j = mine; if (z === 'tail') return [E('改車尾', () => enter(j, 'tail'))]; if (z.startsWith('wheel')) return [E(`拆${j.car.parts[z].name}`, () => enter(j, z))]; if (z === 'hood') return [E('打開引擎蓋', () => enter(j, 'engine'))];
  const a = [j.want && has(j, j.want) ? sprayAct(E, j, j.want) : E('開自己的車', () => { const m = missing(j.car); if (m) return toast(`${m}還在地上`); drive = newDrive(j.car, { free: true, own: true, j, link: null }); A.exhaust(j.car.mods && j.car.mods.pipe || null); rideOff(); A.exhaust(j.car.mods && j.car.mods.pipe || null); })], ps = stock(j, 'paint');
  if (j.want) a.push(E('不噴了', () => { j.want = null; }, 'F')); else if (ps.length) a.push(E('換顏色', () => say('噴漆', '要噴什麼顏色？', [...ps.slice(0, 5).map(k => ({ t: modOf(k).name, fn: () => { j.want = k; toast('對著車身按住噴'); } })), { t: '先不要' }]), 'F')); return a;
}
function kickFocus() { if (!focus) return; focus.anim = false; tickTweens(1); if (focus) { focus.anim = false; leaveFocus(); } }
function caught() {
  const hot = drive && drive.hot, n = G.bag.length, fine = caughtFine(G.money, n, !!hot); kickFocus(); hiding = null; busy = true; { const o = out(); if (o) { o.member.out = false; o.member.ran = 1; o.bubble(lines(o.member, 'runaway'), 3); idle(o.member); } } A.engine(false); sfx.sad();
  if (mode === 'dialog') { $('#say').style.display = 'none'; clearInterval(sayT); sayDone = null; setMode(back); }
  G.bag = []; G.guard = 0; cash(-fine, '罰款'); badName(hot ? 4 : 2, 1); addHeat(-5); G.time = Math.min(1540, G.time + 60); writeSave(); // 抓到當下就結清存檔，重新整理也躲不掉
  say('員警', pick(CAUGHT), [{ t: `認了（罰 ${nt(fine)}${n || hot ? '，贓物沒收' : ''}）`, fn: () => fade('寫完悔過書，走路回家', () => {
    if (drive) { const c = drive.car, own = drive.own; if (drive.link) { const s = drive.link.j; detach(drive.link); s.car.dispose(); s.man.g.removeFromParent(); } exitDrive(); if (hot) c.dispose(); else if (own) parkMine(); else parkTow(); }
    H.clearChase(); me.x = 0; me.z = 6; me.yaw = 0; me.pitch = 0; mark = null; save();
  }, () => { lock(); toast(n || hot ? '贓物全部沒收。員警還幫你叫了計程車' : '沒有贓物，念了你二十分鐘', 4); }) }]); busy = false;
}
let bankT = 0, actOn = null;
// 逃進車廠（或把贓車開到門口）：員警守在門口，守滿時間才算甩掉；中途走出去就接著追
const atDoor = () => !!(drive && drive.hot) && Math.hypot(me.x, me.z - 13.5) < 9;
function guardTick(dt, inn) {
  if (H.state === 'chase') { if (inn || atDoor()) { G.guard = GUARD; H.guard(0, 11); sfx.hood(); toast(`員警追到門口了。守 ${GUARD} 秒才會走，這段時間不能收贓物`, 4); writeSave(); } return; }
  if (!(G.guard > 0)) return;
  const still = drive ? !drive.hot || Math.hypot(me.x, me.z - 13.5) < 11 : shop.indoor(me.x, me.z - 1.2);
  if (!still) { H.resume({ x: me.x, z: me.z }, 0, 11); G.guard = GUARD; sfx.whistle(); toast('員警：「我就知道你會出來！」', 3); return; }
  if (mode === 'dialog') return;
  const was = Math.ceil(G.guard); G.guard = Math.max(0, G.guard - dt); if (Math.ceil(G.guard) !== was) save();
  if (!G.guard) { H.clearChase(); addHeat(8); sfx.good(); toast('員警走了。心臟還在跳', 4); writeSave(); }
}
function nightTick(dt) {
  if (demoT > 0) { demoT -= dt; A.rev(demoT > 1.4 ? .75 : demoT > .7 ? .25 : .9, 1, true); if (demoT <= 0) { A.engine(false); A.exhaust(null); } }
  // 按住型互動（噴漆、撬門）
  const a = mode === 'walk' && acts.find(a => a.done), on = !!(a && keys.KeyE);
  if (on) { if (actOn && actOn.label !== a.label) actOn = null; if (!actOn) { actOn = a; holdT = a.keep ? a.keep.prog || 0 : 0; } holdT += dt; const q = clamp(holdT / a.hold, 0, 1); actOn.tick(dt, q); prog(q); if (q >= 1) { const f = actOn; actOn = null; holdT = 0; keys.KeyE = false; actKey = ''; f.done(); } }
  else if (actOn) { if (actOn.keep) actOn.keep.prog = holdT; actOn.stop(); actOn = null; holdT = 0; prog(0); }
  // 預約的客人
  if (mode === 'walk' && !drive) for (const b of G.bookings) {
    const t = b.hour * 60; if (G.time < t || b.status === 'done' || b.status === 'here') continue; if (b.status === 'new') { b.status = 'no'; continue; } if (b.status !== 'yes') continue;
    const bay = freeBay(); if (bay !== undefined && Math.hypot(me.x, me.z) < 40 && !G.bag.length && !G.jobs.some(j => j && (j.state === 'ask' || j.state === 'drivein'))) { bookIn(b, bay); note('msg', b.who, '我到了，在車廠等你', 'jobs'); break; }
    if (!b.told) { b.told = 1; note('msg', b.who, bay === undefined ? '我到了，可是車位滿了耶' : '我到車廠門口了，等你一小時', 'msg', true); } if (G.time > t + 60) { b.status = 'missed'; badName(1, 2); toast(`${b.who}等不到人，回家看電視了`); }
  }
  // 路邊的車
  if (!drive && !focus) { const e = H.near(me, 5.5); if (!e || !e.car) mark = null; else if (!mark || mark.car !== e.car) mark = { steal: true, e, car: e.car, p: { name: e.owner }, bay: -1, faults: [], ks: [], found: [], state: 'mark' }; }
  const dark = clamp((G.time - 1080) / 60, 0, 1), steal = !!(focus && focus.j.steal) || !!(mark && mark.pry), inn = indoor() && !drive;
  if (steal) { if (mark) mark.e.car = mark.car; }
  const ev = H.tick(dt, { time: G.time, x: me.x, z: me.z, y: focus && focus.zone !== 'engine' ? 1.1 : 1.62, known: G.known, mode: hiding ? 'hide' : inn && H.state !== 'chase' || G.guard && H.state !== 'chase' && atDoor() ? 'safe' : drive ? 'drive' : steal ? 'steal' : 'walk', speed: drive ? Math.abs(drive.v) : 0, carrying: G.bag.length, hotCar: !!(drive && (drive.hot || drive.own && G.own.hot && !G.own.mods.paint)), heat: G.heat, target: mark && mark.e, dark, paused: mode === 'dialog' && !focus }) || [];
  for (const v of ev) {
    if (v.type === 'warn' && H.state === 'calm') { sfx.bark(); toast(v.text || '狗叫了！先停手'); }
    if (v.type === 'alarm') { sfx.alarm(); addHeat(5); toast(v.text || '有人醒了！快找地方躲', 4); }
    if (v.type === 'chase') { sfx.whistle(); sfx.siren(); sfx.siren(); kickFocus(); toast(v.text || '站住！', 3); }
    if (v.type === 'again') { sfx.bark(); toast(v.text, 3); }
    if (v.type === 'snore') toast(v.text, 3);
    if (v.type === 'chase') { G.guard = GUARD; writeSave(); }
    if (v.type === 'lost') { G.guard = 0; sfx.good(); addHeat(4); toast(v.text || '甩掉了，心臟還在跳', 4); }
    if (v.type === 'caught') return caught();
  }
  guardTick(dt, inn);
  if (inn && G.bag.length && H.state !== 'chase' && !G.guard) bank();
  if (body.classList.contains('hiding') !== !!hiding) body.classList.toggle('hiding', !!hiding);
  const show = steal || H.state !== 'calm' || H.detect > .02 || G.bag.length > 0 || !!(drive && drive.hot), e = $('#sneak'); if (e.classList.contains('up') !== show) e.classList.toggle('up', show);
  if (show) { const n = $('#nz'), d = $('#dt'), c = v => v > .75 ? 'hi' : v > .45 ? 'mid' : '', L = H.limit; n.style.width = clamp(H.noise, 0, 1) * 100 + '%'; n.className = L ? H.noise >= L ? 'hi' : H.noise >= L * .65 ? 'mid' : '' : c(H.noise); n.parentNode.classList.toggle('thr', !!L); n.parentNode.style.setProperty('--thr', L * 100 + '%'); d.style.width = clamp(H.detect, 0, 1) * 100 + '%'; d.className = c(H.detect); const t = G.guard && H.state !== 'chase' ? `員警在門口，還有 ${Math.ceil(G.guard)} 秒` : `背包 ${G.bag.length}／${BAG}風聲 ${G.heat}`; if ($('#bagtext').textContent !== t) $('#bagtext').textContent = t; }
}
// 被偷過的車隔天上門
function gonePart(car, id) { const p = car.parts[id]; p.setBad(true); p.installed = false; p.stolen = true; p.group.visible = false; p.bolts.forEach(b => { b.state = 'out'; b.mesh.visible = false; }); }
function spawnVictim(bay, p, v) {
  G.n++; const easy = ['tire', 'battery', 'hose', 'air'].includes(v.kind), j = G.jobs[bay] = makeJob(p, { ...CARS.find(c => c.id === v.car), color: v.color, cage: false }, easy ? [] : [v.kind], false);
  Object.assign(j, { bay, victim: true, ks: [v.kind], line: pick(VICTIM[easy ? v.kind : 'other']) }); if (easy) { j.faults = [v.id]; gonePart(j.car, v.id); j.found.push(v.kind); } driveIn(j);
}
// 早上的消息一則一則來
function morning() {
  sfx.shutter();
  const q = [], c = G.comeback.shift(), hotOwn = G.own && G.own.hot; if (c) q.push(n => { badName(1, 2); cash(-c.cost, '二手零件賠償'); say(c.who, `師傅！你昨天裝的${c.name}又壞了，還寫「二手」兩個字在上面！`, [{ t: `退你 ${nt(c.cost)}，歹勢`, fn: n }]); });
  if (G.tease) { G.tease = 0; q.push(n => say('收音機', pick(PAPER), [{ t: '關小聲一點', fn: n }])); }
  if (hotOwn && Math.random() < raidOdds(G.heat)) q.push(n => { if (G.own.mods.paint) { addHeat(-12); G.own.hot = false; return say('員警', pick(RAIDOK), [{ t: '早安，慢走', fn: n }]); } const fine = 3000; say('員警', RAID, [{ t: `好……（罰 ${nt(fine)}）`, fn: () => { mine.car.dispose(); mine = null; G.own = null; cash(-fine, '罰款'); addHeat(-20); n(); } }]); });
  else if (Math.random() < raidOdds(G.heat)) q.push(n => say('員警', pick(COP), [{ t: '沒有喔，我都很早睡', fn: n }]));
  if (G.grown) { G.grown = 0; q.unshift(n => { (sfx.fanfare || sfx.good)(); say('工頭', `老闆，完工了！現在是${lvl().name}，車位 ${lvl().bays} 個，還可以請到 ${lvl().crew} 個小弟。`, [{ t: '好大！', fn: n }]); }); }
  if (G.crew.length) { const r = payCrew(G.crew, G.money, G.debt); if (r.paid) cash(-r.paid, '發薪水'); for (const e of r.events.slice(0, 1)) q.push(n => say(G.crew.find(m => m.id === e.id)?.name || '小弟', e.text, [{ t: '拍謝拍謝', fn: n }])); if (r.paid && !r.unpaid.length) q.push(n => { toast(`發薪水 −${nt(r.paid)}`, 3); n(); }); }
  for (const m of G.crew) if (m.ran) { m.ran = 0; q.push(n => say(m.name, lines(m, 'sorry'), [{ t: '早餐留下，人去上班', fn: n }])); }
  for (const who of G.unplugged.splice(0)) q.push(n => { badName(NOCHARGE_PENALTY, 1); say(who, pick(NOCHARGE_UNPLUG), [{ t: '……歹勢，下次照實講', fn: n }]); });
  { const hit = G.swaps.filter(s => Math.random() < s.q); G.swaps = []; for (const c of hit) { const p = PEOPLE.find(p => p.name === c.who); if (p) q.push(n => trouble(p, c.cost, c.crew ? `你們家${c.crew}把我的零件換掉了！` : pick(CATCH2), r => { if (r !== 'win') badName(1, 2); save(); n(); })); } }
  const next = () => { const f = q.shift(); f ? f(next) : (toast(`第 ${G.day} 天，開門做生意`, 3), G.bookings.length && note('msg', G.bookings.length > 1 ? `${G.bookings.length} 則預約` : G.bookings[0].who, '想晚上來改車，可以嗎？', 'msg'), G.ad && G.applicants.length && note('crew', '有人來應徵', G.applicants.map(a => a.name).join('、') + '在等面試', 'crew:apply')); }; next();
}

// ===== 日夜 =====
function sleep(forced) {
  if (!forced && G.jobs.some(j => j && j.mod)) return toast('客人還在等你改車');
  fade(forced ? '撐不住了，直接睡在躺椅上' : '關燈，睡覺', () => {
    if (away) home(); hiding = null; H.clearChase(); G.guard = 0; G.bag = []; for (const j of G.jobs) if (j && j.mod) dropMod(j);
    if (drive && drive.free) { if (drive.hot) { const c = drive.car; exitDrive(); c.dispose(); } else if (drive.link) dropTow(); if (drive) exitDrive(-4.4, -4.6, Math.PI); } G.day++; G.time = 480; G.grime = 0; hero.man.dirty?.(0); G.market = rollMarket(G.market, G.day); G.heat = Math.max(0, G.heat - 10); G.due = [...G.due, ...G.victims].slice(-4); G.victims = []; if (G.build) { G.build = 0; G.lv++; applyShop(); G.grown = 1; for (let i = 0; i < 6; i++) G.next[i] = 3 + i * 3; } if (G.rad) G.rapps = [...G.rapps.slice(-1), ...rollRacers(G.day, { taken: [...G.racers, ...G.rapps].map(m => m.name), n: 1 })].slice(-3); parkRc(); if (G.ad) G.applicants = [...G.applicants.slice(-1), ...rollApplicants(G.day, { taken: [...G.crew, ...G.applicants].map(m => m.name) })].slice(-3); for (const m of G.crew) { if (m.out) { m.out = false; const h = homeOf(m), w = workers.get(m.id); w.g.position.set(h.x, .07, h.z); idle(m); } } parkTow(); parkMine(); newSpots(); newNight(); me.x = -4.4; me.z = -4.6; me.yaw = Math.PI; me.pitch = 0;
    for (const j of G.jobs) if (j && j.wait && j.state === 'repair' && !j.nocharge) { j.wait = false; j.man.g.visible = false; j.walkId = -1; j.walking = false; } for (const j of G.jobs) if (j && j.state === 'ask') { j.askP = 1; j.warned = 0; } G.next = G.next.map(t => Math.max(t, 4)); radioT = 5; hud(); save();
  }, () => { lock(); morning(); });
}
let actKey = '', acts = [], holdT = 0, turnKey = '';
const ICON = [[/路燈哥|說話|說|聊|請貓|打給/, 'talk'], [/發動|開拖車|開去還|開車|上車|載/, 'car'], [/躲/, 'hide'], [/出來|下車|棄車|撬門|離開/, 'door'], [/拖走|推進/, 'truck'], [/噴|裝|修|引擎|車尾|換|撿|拆|電池|控制器/, 'wrench'], [/報名|練習|比賽/, 'flag'], [/電腦/, 'phone'], [/交/, 'check'], [/收音機/, 'sound']];
const actIcon = t => (ICON.find(([r]) => r.test(t)) || [0, 'check'])[1];
function prog(q) { const b = $('#acts .hold'); if (b) b.style.setProperty('--p', q); }
function drawActs() { // 第一個是大按鈕，其他疊在上面；旁邊沒事做的時候，大按鈕變成「帶我過去」
  acts = actions(); const go = !acts.length && mode === 'walk' && !busy && !hiding && (obj.can && obj.p && Math.hypot(obj.p.x - me.x, obj.p.z - me.z) > (obj.want ? .5 : 2.6) || auto), l = go ? [{ key: 'T', label: auto ? '停下來' : '帶我過去', go }] : acts, k = l.map(a => a.key + a.label).join('|');
  if (k === actKey) return; actKey = k; const e = $('#acts'); e.innerHTML = ''; holdT = 0; if (touch) keys.KeyE = false;
  const box = document.createElement('div'); box.className = 'alts';
  l.forEach((a, i) => { const b = document.createElement('button'); b.className = i ? 'alt' : 'act' + (a.hold ? ' hold' : '') + (a.go ? ' go' : ''); b.innerHTML = (i ? '' : '<span class="act-ring"></span>') + ic(a.go ? 'walk' : actIcon(a.label)) + `<span class="${i ? '' : 'act-label'}">${esc(a.label)}</span><kbd>${a.key}</kbd>`; b.tabIndex = -1; b.onpointerdown = ev => { ev.preventDefault(); if (a.hold) keys.KeyE = true; else if (a.go) { sfx.click(); followGoal(); } else run(a.key); }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => { if (a.hold) keys.KeyE = false; }; (i ? box : e).append(b); });
  if (box.children.length) e.prepend(box);
}
function run(k) { const a = acts.find(a => a.key === k); if (a && a.fn && !busy && !(phone && phone.on)) { sfx.click(); a.fn(); } }

// ===== 開車還車 =====
function nearestRoad(x, z) { let b = null; for (let a = 0; a < 9; a++) for (const c of LINKS[a]) if (c > a) { const p = NODES[a], q = NODES[c], qx = clamp(x, p.x, q.x), qz = clamp(z, p.z, q.z), d = Math.hypot(x - qx, z - qz); if (!b || d < b.d) b = { d, x: qx, z: qz, a, b: c }; } return b; }
function route(x, z, D) {
  const s = nearestRoad(x, z), e = nearestRoad(D.x, D.z), dn = (n, p) => Math.hypot(NODES[n].x - p.x, NODES[n].z - p.z);
  if (s.a === e.a && s.b === e.b) return { len: Math.hypot(s.x - e.x, s.z - e.z), pts: [s, e] };
  const dist = Array(9).fill(1e9), prev = [], done = []; dist[s.a] = dn(s.a, s); dist[s.b] = dn(s.b, s);
  for (;;) { let u = -1; for (let i = 0; i < 9; i++) if (!done[i] && dist[i] < 1e9 && (u < 0 || dist[i] < dist[u])) u = i; if (u < 0) break; done[u] = 1; for (const v of LINKS[u]) { const d = dist[u] + dn(v, NODES[u]); if (d < dist[v]) { dist[v] = d; prev[v] = u; } } }
  let n = dist[e.a] + dn(e.a, e) < dist[e.b] + dn(e.b, e) ? e.a : e.b; const len = dist[n] + dn(n, e), pts = [e]; while (n !== undefined) { pts.unshift(NODES[n]); n = prev[n]; } pts.unshift(s); return { len, pts };
}
const arrows = []; let ring;
function startDrive(j) {
  if (j.nocharge) return testStart(j);
  const m = missing(j.car); if (m) return say('等一下', `${m}還在地上，你要用意念開車嗎？`, [{ t: '我裝回去' }]);
  if (j.dry) return say('等一下', '冷卻水還沒加，開出去就要煮麵了。', [{ t: '我去倒' }]);
  if (j.cat && !j.cat.gone) return testStart(j);
  if (kindBad(j.car, 'battery')) { sfx.crank(); return say('試發動', KINDS.battery.test + '發不動，沒辦法開去還。', [{ t: '再檢查一下' }]); }
  unlock(); A.radio && radioOn && (radioOn = A.radio());
  fade(`開去${PLACES[j.p.home]}`, () => {
    const c = j.car; c.lift = 0; W.arms[j.bay].position.y = .1; c.hood.rotation.x = 0; c.root.position.set(0, 0, 10.6); c.root.rotation.y = Math.PI; viewer.bike = !!c.bike; if (c.bike) return startRide(j);
    const D = DEST[j.p.home], ck = check(c), r = route(0, 14, D); j.man.g.visible = true; j.man.g.position.set(D.man.x, .08, D.man.z); j.man.g.rotation.y = D.face; j.walking = false; j.walkId = -1;
    let worst = null; for (let i = 0; i < 4; i++) { const l = ck.of(c.parts['wheel' + i]); if (l >= 1.6 && (!worst || l > worst.l)) worst = { i, l }; }
    drive = newDrive(c, { j, D, yaw: Math.PI, par: r.len / 5.5 + 20, worst, r, wob: [0, 1, 2, 3].map(i => ck.of(c.parts['wheel' + i])),
      brake: [0, 1, 2, 3].some(i => c.parts['brake' + i].bad || ck.of(c.parts['brake' + i]) >= 1) ? .3 : 1, flat: [0, 1, 2, 3].filter(i => c.parts['wheel' + i].bad), plug: kindBad(c, 'plug') || ck.of(c.parts.coil) >= 1, leak: kindBad(c, 'radiator') || kindBad(c, 'hose') || ck.of(c.parts.hose) >= 1 || ck.of(c.parts.radiator) >= 1, air: kindBad(c, 'air'), batt: ck.of(c.parts.battery) >= .5 ? 60 : 0 }); night.headlights(c.root, c.zf); parkTow(); j.gone = true; sfx.doorShut();
    ring.visible = true; ring.position.set(D.stop.x, .05, D.stop.z); setMode('drive'); cam.fov = 72; cam.updateProjectionMatrix(); A.engine(true);
  }, () => { lock(); toast(touch ? '左邊搖桿轉彎，右邊踩油門' : 'W 油門、S 煞車、A D 轉彎，跟著黃色箭頭', 4); });
}
// 騎機車去交車
function startRide(j) {
  const c = j.car, D = DEST[j.p.home], ck = check(c), r = route(0, 14, D), P = c.parts, off = id => !!P[id] && (P[id].bad || ck.of(P[id]) >= 1);
  j.man.g.visible = true; j.man.g.position.set(D.man.x, .08, D.man.z); j.man.g.rotation.y = D.face; j.walking = false; j.walkId = -1; c.parked = false; c.seatOpen = false; c.seatA = 0; c.steerA = 0;
  drive = newDrive(c, { j, D, yaw: Math.PI, par: r.len / 4.8 + 20, r, wob: [ck.of(P.frontwheel), ck.of(P.rearwheel), P.cover ? ck.of(P.cover) : 0, 0], brake: off('shoes') || ck.of(P.frontwheel) >= 1 ? .35 : 1, flat: ['frontwheel', 'rearwheel'].flatMap((id, i) => P[id].bad ? [i] : []), plug: off('plug') || off('drain'), slip: off('belt') || off('rollers'), jerk: off('ctrl'), cut: off('contact') });
  mount(j, '老闆'); night.headlights(c.root, c.zf); parkTow(); j.gone = true; sfx.doorShut();
  ring.visible = true; ring.position.set(D.stop.x, .05, D.stop.z); setMode('drive'); cam.fov = 72; cam.updateProjectionMatrix(); A.engine(true, { plug: off('plug'), slip: !!drive.slip, oil: off('drain'), sport: c.spec.id === 'sport', electric: !!c.electric, jerk: !!drive.jerk, cut: !!drive.cut });
}
function fallLine(j, c) { const mine = FALL_WHO[j.p.name]; return mine && Math.random() < .55 ? pick(mine) : pick([...(c.electric ? EV_FALL : FALL_SAY), ...(FALL_BIKE[c.spec.id] || [])]); }
const HOOT = ['你會不會開車啦！', '駕照是雞腿換的喔！', '我的豆花啊——！', '看路啦師傅！'];
function hurt(imp, what) {
  const d = drive; if (imp < 1.4 || d.cool > 0) return; d.cool = .7; const j = d.j; j.damage = Math.min(100, j.damage + imp * (d.car.bike ? 1.05 : 2.1)); sfx.crash(); d.shake = Math.min(.09, imp * .012);
  if (d.car.bike && imp > 2.5 && d.car.fall(Math.random() < .5 ? -1 : 1)) { d.cool = 3.2; d.v = 0; return toastQ.now(fallLine(j, d.car), 2.6); }
  if (imp > 3 && d.car.cargo.length && j.birds > 0) { j.birds--; const b = d.car.cargo[j.birds]; scene.attach(b); const p = b.position.clone(), a = rand(0, TAU); sfx.chicken(); tween(1.2, k => { b.position.set(p.x + Math.cos(a) * k * 5, p.y * (1 - k) + Math.sin(k * 3.1) * 2.2, p.z + Math.sin(a) * k * 5); b.rotation.y = k * 12; }); toast('有一隻雞下車了！'); } else toast(what || pick(d.hot ? ['反正不是我的……不對，等等要賣', '偷來的車也會痛'] : d.own ? ['自己的車，自己心痛', '叩！又要自己修'] : d.free ? ['還好撞的是自己的拖車', '拖車：我沒事，你呢？'] : ['這個要賠了……', '叩！烤漆在哭', '假裝沒事，繼續開']));
  if (d.car.hurt) d.car.hurt(j.damage); if (j.damage > 35) d.car.front.rotation.z = .035; if (j.damage > 60) d.car.front.rotation.z = -.07;
}
function driveTick(dt) {
  const d = drive, c = d.car, p = c.root.position, down = !!c.bike && c.fallTick(dt), on = mode === 'drive' && !busy && !down; if (down) d.v = 0;
  let gas = on ? Math.max(keys.KeyW || keys.ArrowUp ? 1 : 0, ped.gas) : 0, br = on ? Math.max(keys.KeyS || keys.ArrowDown ? 1 : 0, ped.brake, keys.Space ? 1 : 0) : 1;
  const st = on ? clamp((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) - stick.x * 1.1, -1, 1) : 0;
  d.t += on ? dt : 0; d.cool = Math.max(0, (d.cool || 0) - dt); d.shake *= Math.exp(-dt * 6);
  const id = c.spec.id; let max = { truck: 14.5, lux: 20, suv: 17, sedan: 17, hatch: 16, scooter: 13, sport: 14.5, ev: 12, tow: d.link ? 11.5 : 16.5 }[id], acc = { truck: 4, lux: 6.6, scooter: 6.8, sport: 7.4, ev: 6.2, tow: d.link ? 3.2 : 4.6 }[id] || 5.2;
  if (d.slip) { acc *= .4; max *= .6; }
  if (d.jerk) { max *= .75; if (Math.sin(d.t * 7) < 0) acc *= .08; } /* 控制器壞：一頓一頓 */ if (d.cut && Math.sin(d.t * 2.3) + Math.sin(d.t * 5.1) > 1.1) { gas = 0; d.shake = Math.max(d.shake, .006); } /* 接點壞：斷續沒電 */
  if (d.flat.length) max = 8; if (d.air) { acc *= .45; max *= .6; } if (d.plug) { max *= .65; acc *= Math.sin(d.t * 13) > -.2 ? 1 : .05; d.pop -= dt * (gas ? 1 : .3); if (d.pop < 0) { d.pop = rand(2, 5); sfx.bang(); puff(c, 0x222222, 'rear', 4); d.shake = .02; } }
  const road = nearestRoad(p.x, p.z), rough = road.d > RW + .8 && !(Math.abs(p.x) < 5 && p.z < 14); if (rough) { max = Math.min(max, 7); if (Math.abs(d.v) > 2) d.shake = Math.max(d.shake, .012); }
  if (d.leak && !d.stall) { d.heat += dt * (gas ? 1 : .5); if (d.heat > 8 && Math.random() < dt * 5) puff(c, 0xffffff, 'front', 1); if (d.heat > 17) { d.stall = 1.5; d.heat = 5; sfx.hiss(); toast('水溫爆表！等一下再發動'); } }
  if (d.batt && d.dist > d.batt && !d.stall) { d.stall = 1.5; d.batt = d.dist + 90; toast('電瓶樁頭鬆了，熄火'); sfx.sad(); }
  if (d.stall) { gas = 0; if (keys.KeyE) { holdT += dt; if (Math.random() < dt * 5) sfx.crank(); if (holdT > d.stall) { d.stall = 0; holdT = 0; sfx.good(); toast('發動了！'); } } else holdT = 0; prog(clamp(holdT / 1.5, 0, 1)); }
  if (d.off) { gas = 0; br = Math.max(br, .5); }
  if (gas && d.v < max) d.v += acc * gas * dt * (1 - Math.max(0, d.v) / max * .6); if (d.v > max) d.v -= (d.v - max) * dt * 2;
  if (br) { if (d.v > .15) { d.v = Math.max(0, d.v - 13 * d.brake * br * dt); if (d.brake < 1 && d.v > 4 && Math.random() < dt * 1.6) sfx.squeal(); } else if (on && !d.stall && !d.off) d.v = Math.max(-4, d.v - 3.5 * dt); }
  if (!gas && !br) d.v -= Math.sign(d.v) * Math.min(Math.abs(d.v), (rough ? 3 : .9) * dt); if (d.v < 0 && gas) d.v += 8 * dt;
  c.brakeMat.emissiveIntensity = br ? 2.2 : .15;
  const lim = (c.bike ? .62 : .58) / (1 + Math.abs(d.v) * (c.bike ? .13 : .085)); d.steer += (st * lim - d.steer) * Math.min(1, dt * 5); let sa = d.steer; if (d.flat.length && d.v > 1) sa += (d.flat[0] % 2 ? -1 : 1) * .025; const wob = Math.max(...d.wob); if (wob > .5 && d.v > 3) { sa += Math.sin(d.t * 17) * .012 * Math.min(2.5, wob); d.shake = Math.max(d.shake, .004 * Math.min(3, wob)); }
  d.yaw += d.v * Math.tan(sa) / c.wheelbase * dt; const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw); p.x += fx * d.v * dt; p.z += fz * d.v * dt; d.dist += Math.abs(d.v) * dt;
  // 碰撞
  const half = c.bike ? .5 : c.L / 2 - .92, wide = c.bike ? .42 : .93;
  for (const s of [1, -1]) { const o = s * half, q = { x: p.x + fx * o, z: p.z + fz * o }, x = q.x, z = q.z, h = push(q, wide, W.col); if (h) { p.x += q.x - x; p.z += q.z - z; const into = -(fx * h.nx + fz * h.nz) * d.v; if (into > .1) { hurt(into, h.c.tag === 'pole' ? '電線桿：我站在這裡三十年了' : ''); d.v *= into > 3 ? -.22 : .5; } } }
  const near = parked(c); for (const s of [1, -1]) for (const k of near) { const o = s * half, q = { x: p.x + fx * o, z: p.z + fz * o }, x = q.x, z = q.z; if (Math.abs(k.root.position.x - x) + Math.abs(k.root.position.z - z) > 9) continue; const h = pushCar(q, wide, k); if (h) { p.x += q.x - x; p.z += q.z - z; const into = -(fx * h.nx + fz * h.nz) * d.v; if (into > .1) { hurt(into); d.v *= .2; } } }
  for (const t of traffic) { const q = t.g.position, dx = p.x - q.x, dz = p.z - q.z, n = Math.hypot(dx, dz), min = (c.bike ? .6 : 1.35) + t.r; if (n < min) { const rel = Math.abs(d.v) + t.v * .5; p.x += dx / n * (min - n); p.z += dz / n * (min - n); if (t.hit <= 0) { t.hit = 2; sfx.horn(); hurt(Math.max(1.5, rel * .7), pick(HOOT)); d.v *= .3; t.v = 0; } } }
  p.x = clamp(p.x, -150, 150); p.z = clamp(p.z, -14, 215);
  // 車身
  c.root.rotation.y = d.yaw; if (c.bike) { c.steerA = d.steer * 1.25; if (!down) c.body.rotation.z = lerp(c.body.rotation.z, clamp(Math.atan(d.v * Math.abs(d.v) * Math.tan(d.steer) / c.wheelbase / 9.8), -.55, .55), Math.min(1, dt * 6)); } else c.body.rotation.z = lerp(c.body.rotation.z, clamp(d.steer * d.v * .012, -.05, .05) + (d.off ? (d.worst.i % 2 ? -.06 : .06) : 0), dt * 6); if (!c.bike) c.body.rotation.x = lerp(c.body.rotation.x, (br && d.v > 1 ? -.016 : gas ? .01 : 0), dt * 5);
  c.wheels.forEach((w, i) => { w.spin.rotation.x -= d.v * dt / w.r; w.steer.rotation.y = w.front ? d.steer : 0; w.steer.rotation.z = d.wob[i] > .5 ? Math.sin(d.t * 15) * .03 * Math.min(3, d.wob[i]) * Math.min(1, d.v / 3) : 0; });
  c.wheelSpin.rotation.z = d.steer * 3.2; c.charm.rotation.z = lerp(c.charm.rotation.z, -d.steer * d.v * .09, dt * 3) ; c.charm.rotation.x = Math.sin(T * 3) * .05 * Math.min(1, d.v);
  A.rev(clamp(Math.abs(d.v) / 18 + gas * .12, 0, 1), gas, !d.stall);
  if (d.worst && !d.off && d.dist > 75 && d.v > 5) loseWheel();
  // 導航
  d.rt -= dt; if (d.rt < 0) { d.rt = .3; d.r = d.D ? route(p.x, p.z, d.D) : { len: 0, pts: [] }; }
  if (d.link) tickTow(d.link, dt); if (d.car === tow) tow.beacon(!!d.link || spots.some(s => Math.hypot(s.car.root.position.x - p.x, s.car.root.position.z - p.z) < 25), T);
  const gap = d.D ? Math.hypot(p.x - d.D.stop.x, p.z - d.D.stop.z) : 1e9; d.near = gap < 6.5; d.say = d.free ? d.D ? d.dname : '自由行駛' : d.near ? '停好，準備交車' : `${d.car.bike ? '騎去' : '開去'}${PLACES[d.j.p.home]}`; d.far = d.D && !d.near ? `${Math.round(d.r.len)} 公尺` : '';
  paintRoute([{ x: p.x, z: p.z }, ...d.r.pts.slice(1)], 5);
  $('#kmh').textContent = Math.round(Math.abs(d.v) * 3.6); $('#cond').textContent = d.hot ? '別人的車' : d.own ? '自己的車' : d.free ? (d.link ? '拖吊中' : '拖吊車') : `車況 ${Math.round(100 - d.j.damage)}%` + (d.car.cargo.length ? `雞 ${d.j.birds} 隻` : ''); drawMap();
  if (mode === 'drive') { d.look = lerp(d.look, d.lookT || 0, dt * 8); if (document.pointerLockElement || touch) { d.lookT = (d.lookT || 0) * Math.exp(-dt * (Math.abs(d.v) > 3 ? 1.1 : .15)); d.lookP *= Math.exp(-dt * .5); } viewer.back = !!keys.KeyC || viewHold; viewer.tick(dt, { car: c, yaw: d.yaw, steer: d.steer, v: d.v, look: d.look, lookP: d.lookP, shake: d.shake, boxes: W.col, tail: d.link ? 5.5 : 0 }); }
}
const mc = $('#map').getContext('2d');
function drawMap() {
  const d = drive || { yaw: me.yaw, r: walkR, D: dest && dest.D }, p = drive ? d.car.root.position : me, k = 1.75; mc.save(); mc.clearRect(0, 0, 300, 300); mc.translate(150, 175); mc.rotate(d.yaw); mc.scale(k, k); mc.translate(-p.x, -p.z);
  mapInk(mc, d, p); mc.restore();
  mc.fillStyle = '#d2281f'; mc.strokeStyle = '#fff'; mc.lineWidth = 4; mc.beginPath(); mc.moveTo(150, 155); mc.lineTo(165, 190); mc.lineTo(150, 182); mc.lineTo(135, 190); mc.closePath(); mc.stroke(); mc.fill();
}
function townMap(c) { // 手機裡的大地圖：整個小鎮，車廠在上面
  const g = c.getContext('2d'), W = c.width, k = W / 180, p = drive ? drive.car.root.position : me, yaw = drive ? drive.yaw : me.yaw; if (away) { g.clearRect(0, 0, W, W); return track.drawMap(g, W, W, [{ x: me.x, z: me.z, color: '#d2281f', me: true }]); }
  g.save(); g.clearRect(0, 0, W, W); g.scale(k, k); g.translate(90, 12); mapInk(g, drive || { r: walkR, D: dest && dest.D }, p, true); g.translate(p.x, p.z); g.rotate(-yaw); g.fillStyle = '#fff'; g.strokeStyle = '#d2281f'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
}
function mapInk(mc, d, p, big) {
  mc.fillStyle = '#26394c'; mc.fillRect(-90, -12, 180, 188); mc.strokeStyle = '#8595a6'; mc.lineWidth = 10; mc.lineCap = 'square'; for (const z of RZ) { mc.beginPath(); mc.moveTo(-80, z); mc.lineTo(80, z); mc.stroke(); } for (const x of RX) { mc.beginPath(); mc.moveTo(x, 18); mc.lineTo(x, 158); mc.stroke(); }
  mc.strokeStyle = '#ffd83a'; mc.lineWidth = 5; mc.lineJoin = 'round'; mc.beginPath(); d.r.pts.forEach((q, i) => i ? mc.lineTo(q.x, q.z) : mc.moveTo(p.x, p.z)); mc.stroke();
  mc.fillStyle = '#1556a6'; mc.fillRect(-9, -7, 18, 13); if (!big) for (const s of spots) { mc.fillStyle = '#e8720c'; mc.beginPath(); mc.arc(s.D.x, s.D.z, 5, 0, TAU); mc.fill(); } if (!big && G.time >= 1080) for (const e of H.list) if (!e.gone && G.known[e.id]) { mc.fillStyle = '#ffd83a'; mc.strokeStyle = '#3b1a00'; mc.lineWidth = 2; mc.fillRect(e.x - 5, e.z - 5, 10, 10); mc.strokeRect(e.x - 5, e.z - 5, 10, 10); } if (H.state !== 'calm' || G.time >= 1140) for (const c of H.cops) { if (H.state === 'calm' && Math.hypot(c.x - p.x, c.z - p.z) > 45) continue; mc.fillStyle = Math.sin(T * 9) > 0 ? '#d2281f' : '#2f7bff'; mc.beginPath(); mc.arc(c.x, c.z, 6, 0, TAU); mc.fill(); } if (!big && mine && !d.own) { mc.fillStyle = '#25c777'; mc.fillRect(mine.car.root.position.x - 4, mine.car.root.position.z - 4, 8, 8); } if (d.D) { mc.fillStyle = '#d2281f'; mc.beginPath(); mc.arc(d.D.stop.x, d.D.stop.z, 6, 0, TAU); mc.fill(); }
}
function c0(d) { const j = d.link.j; d.car.root.rotation.y = d.yaw; detach(d.link); d.link = attach(d.car, j.car); d.link.j = j; }
function unstick() { const d = drive; if (!d || mode !== 'drive' || busy) return; const p = d.car.root.position, r = nearestRoad(p.x, p.z), n = d.r.pts[1] || { x: r.x, z: r.z + 1 }; if (d.link) { d.v = 0; p.x = r.x; p.z = r.z; d.yaw = Math.atan2(-(n.x - r.x), -(n.z - r.z)); c0(d); return; } p.x = r.x; p.z = r.z; d.yaw = Math.atan2(-(n.x - r.x), -(n.z - r.z)); d.v = 0; toast('拖回路中間'); }

// ---- 輪子跑掉 ----
function loseWheel() {
  const d = drive, w = d.car.wheels[d.worst.i], part = d.car.parts['wheel' + d.worst.i]; d.off = true; d.j.lost = true; d.wob[d.worst.i] = 0; part.bolts.forEach(b => b.mesh.visible = false);
  scene.attach(part.group); chase = { wheel: part.group, part, v: Math.max(7, d.v * 1.15), yaw: d.yaw, r: w.r, spin: 0, got: false, t: 0 }; sfx.clank(); sfx.crash(); d.shake = .07; toast('輪子自己先走了！', 3);
}
function wheelTick(dt) {
  const w = chase; if (w.got && hero.third) { const a = hero.man.g.rotation.y; w.wheel.position.set(me.x + Math.sin(a) * .5, 1.02, me.z + Math.cos(a) * .5); w.wheel.rotation.set(0, a + Math.PI / 2, 0, 'YXZ'); return; }
  if (w.got) { const f = V(0, -.32, -.75).applyQuaternion(cam.quaternion); w.wheel.position.copy(cam.position).add(f); w.wheel.quaternion.copy(cam.quaternion); return; }
  w.t += dt; w.v = Math.max(0, w.v - dt * 2.1); const p = w.wheel.position; p.x -= Math.sin(w.yaw) * w.v * dt; p.z -= Math.cos(w.yaw) * w.v * dt; const h = push(p, .35, W.col); if (h) { const dx = -Math.sin(w.yaw), dz = -Math.cos(w.yaw), n = dx * h.nx + dz * h.nz; w.yaw = Math.atan2(-(dx - 2 * n * h.nx), -(dz - 2 * n * h.nz)); w.v *= .6; }
  w.spin -= w.v * dt / w.r; p.y = w.r + Math.abs(Math.sin(w.t * 7)) * .12 * Math.min(1, w.v / 4); w.wheel.rotation.set(w.spin, w.yaw, w.v < 1 ? (1 - w.v) * 1.45 : 0, 'YXZ'); if (w.v < 1) p.y = lerp(w.r, .11, 1 - w.v);
}
function startChase() { const c = drive.car.root; tv.set(-1.7, 0, -.4); c.localToWorld(tv); me.x = tv.x; me.z = tv.z; me.yaw = drive.yaw; me.pitch = 0; A.engine(false); setMode('chase'); cam.fov = 70; cam.updateProjectionMatrix(); sfx.hood(); }
function refit() {
  const d = drive, p = chase.part; p.parent.attach(p.group); p.group.position.copy(p.home.p); p.group.quaternion.copy(p.home.q); p.bolts.forEach(b => { b.state = 'in'; b.tight = 1; b.mesh.visible = true; b.mesh.position.copy(b.home); }); chase = null; d.off = false; d.worst = null;
  A.engine(true); setMode('drive'); cam.fov = 72; cam.updateProjectionMatrix(); sfx.clank(); toast('這次用腳踩緊了，上路');
}
function arrive() { const d = drive; d.v = 0; A.engine(false); say(d.j.p.name, pick(d.j.p.rush ? COURIER.ride : d.car.electric ? EV_ARRIVE : ['喔！有送到府喔！', '車回來了！我看看我看看。', d.car.bike ? '欸你騎車比我孫子還快。' : '欸你開車比我孫子還快。']), [{ t: '請驗收', fn: () => settle(d.j, true) }]); }

// ===== 結帳 =====
function handBack(j) { settle(j, false); }
// ===== 只是沒電 =====
function askNocharge(j, text) {
  const m = missing(j.car); if (m) return say(j.p.name, `欸，我的${m}還在地上耶。`, [{ t: '差點忘記' }]);
  say(j.p.name, text, [
    { t: `老實說：只是沒充電（檢查費 ${nt(NOCHARGE_FEE)}）`, fn: () => endNocharge(j, false) },
    { t: `嚴肅地說：主機板要換（${nt(NOCHARGE_SCAM)}）`, fn: () => endNocharge(j, true) },
    { t: '我再看一下' }]);
}
function endNocharge(j, scam) { // 插上充電線，看儀表跑滿，客人講一句，結帳
  if (G.jobs[j.bay] !== j || j.gone || j.charging) return; if (j.crew) takeOver(j); j.scam = scam; j.charging = true; save(); const c = j.car; busy = true; c.plugIn?.(true); sfx.plug(); toast(scam ? '你一臉嚴肅地「換主機板」，手偷偷把充電線插上……' : '插上充電線，嘟——', 2.2);
  tween(2, k => c.setCharge?.(k), () => { busy = false; j.charging = false; if (G.jobs[j.bay] !== j || j.gone) return; sfx.good(); say(j.p.name, pick(scam ? NOCHARGE_BELIEVE : NOCHARGE_HONEST), [{ t: scam ? '謝謝惠顧' : '下次記得插', fn: () => settle(j, false) }]); });
}
function afterNocharge(j) { if (!j.scam) badName(NOCHARGE_BONUS, 5); else if (Math.random() < NOCHARGE_CAUGHT) { G.unplugged.push(j.p.name); save(); } } // 老實：口碑多幾票；亂收：可能明天早上被找上門
function bill(j, driven) {
  const c = check(j.car), un = j.faults.filter(id => j.car.parts[id].bad), ok = j.faults.filter(id => !j.car.parts[id].bad), K = id => KINDS[j.car.parts[id].kind];
  const labor = ok.reduce((s, id) => s + K(id).pay * gearPay(G.up, id), 0) * j.mult * starLevel(G.stars).pay, tier = id => j.car.parts[id].tier, thrifty = THRIFTY.includes(j.p.name), fancy = ok.filter(id => tier(id) === 'mod').length, mods = thrifty ? 0 : fancy, parts = Math.round(ok.reduce((s, id) => s + K(id).cost * (tier(id) === 'mod' && thrifty ? 1 : PART_PAY[tier(id)] || 1), 0)), late = !driven ? j.patience <= 0 : drive.t > drive.par * 1.6, birds = j.car.cargo.length && driven ? j.car.cargo.length - j.birds : 0, fine = Math.round(j.damage) * 20 + birds * 200;
  if (j.nocharge) { const fee = j.scam ? NOCHARGE_SCAM : NOCHARGE_FEE, s = clamp(Math.round((j.scam ? 4 : 5) - Math.min(2, c.loose * .4) - (late ? 1 : 0) - ({ pay: 2, draw: 2, lose: 3 }[j.verdict] || 0)), 1, 5); return { c, un: [], ok: [], labor: fee, parts: 0, tip: 0, fine: 0, birds: 0, total: fee, s, why: j.scam ? '師傅說換了就會好，果然專業！' : '老實的車行，我要介紹給全校。', K, tier, thrifty: false }; }
  let s = 5 - un.length * 2.4 - Math.min(2, c.loose * .4) - (j.lost ? 1 : 0) - j.damage / 24 - (late ? 1 : 0) - birds * .4 + (j.mult < 1 ? 1 : 0) + (mods ? .6 : 0) - (thrifty && fancy ? 1 : 0); if (j.mult > 1 || j.sour) s -= 1; s = clamp(Math.round(s - ({ pay: 2, draw: 2, lose: 3 }[j.verdict] || 0)), 1, 5); if (j.verdict === 'win') s = 3;
  const speed = j.p.rush ? rushSpeed(j) : '', tip = (s === 5 ? Math.round(labor * (mods ? .5 : j.mult < 1 ? .4 : .25) * fameLevel(G.fame).tip) : s === 4 ? Math.round(labor * .08) : 0) * (speed === 'fast' ? 2 : speed === 'slow' ? 0 : 1), total = Math.max(0, Math.round(labor + parts + tip - fine));
  const why = j.verdict === 'win' ? pick(VIRTUE) : j.verdict ? '修車就修車，不要變魔術。' : un.length ? K(un[0]).fail : j.same ? pick(SAME).replace('○○', j.same) : j.lost ? '聽說我的輪子自己先到了？' : birds ? `我的雞怎麼少了 ${birds} 隻？` : thrifty && fancy ? '裝這麼高級幹嘛？我只出一般的錢，剩下你自己欣賞。' : j.damage > 14 ? pick(DENT) : c.loose >= 1 ? pick(LOOSE) : late ? pick(driven ? SLOW : LATE) : pick(GOOD);
  let word = why; if (speed && !j.verdict) { if (un.length) word = pick(COURIER.gripe); else if (speed === 'slow') word = COURIER.slow; else if (!j.same && !j.lost && j.damage <= 14 && c.loose < 1) word = speed === 'fast' && tip ? pick(COURIER.pay) : pick(COURIER.ok); }
  return { c, un, ok, labor, parts, tip, fine, birds, total, s, why: word, K, tier, thrifty, speed, mins: speed ? waited(j) : 0 };
}
function keepUsed(j, { ok, tier, K }) { ok.forEach(id => { if (tier(id) === 'used' && Math.random() < .4) G.comeback.push({ who: j.p.name, name: K(id).name, cost: Math.round(K(id).cost * .025) * 10 }); }); }
function settle(j, driven) {
  const sw = swapped(j); if (sw.length && !j.verdict) { const bad = sw.some(p => p.swap === 'bad'), odds = (bad ? .7 : sw.some(p => p.swap === 'used') ? .22 : .1) + (G.grudge[j.p.name] ? .25 : 0) + (j.car.spec.id === 'lux' ? .15 : 0); if (Math.random() < odds) return confront(j, () => settle(j, driven)); G.swaps.push({ who: j.p.name, cost: swapCost(j), q: bad ? .95 : .35 }); addHeat(4); }
  if (j.charging) return; /* 插電那兩秒不能結帳 */
  if (j.nocharge && j.scam === undefined) return askNocharge(j, NOCHARGE_RECHECK);
  const scam = j.scam; if (j.crew) takeOver(j); if (j.nocharge) j.scam = scam; const b = bill(j, driven), { c, labor, parts, tip, fine, birds, total, s, why, thrifty, speed, mins } = b; keepUsed(j, b); const t = b.ok.map(b.tier), note2 = [t.includes('used') ? '二手只收六成' : '', t.includes('mod') ? thrifty ? '改裝級照一般價' : '改裝級收 2.2 倍' : ''].filter(Boolean).join('、');
  const rep0 = starLevel(G.stars).avg; j.gone = true; rate(s); if (j.mult < 1) badName(1, s); if (j.nocharge) afterNocharge(j); if (!G.tut) { G.tut = 1; introT = 2.5; } cash(total, j.p.name + '的車'); if (G.served === 1) newSpots(); if (j.same) addHeat(8); s > 2 ? sfx.coin() : sfx.sad(); paid = total > 0;
  const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
  panel(`<h2>${esc(j.p.name)}的收據</h2><div class="st" aria-label="${s} 顆星">${'★'.repeat(s)}${'☆'.repeat(5 - s)}</div><q>${esc(why)}</q><dl>${j.nocharge ? row(j.scam ? '主機板（並沒有換）' : '檢查費', nt(labor)) : row('工錢', nt(labor)) + row(note2 ? `零件（${note2}）` : '零件（客人付）', nt(parts))}${tip ? row('小費', nt(tip)) : ''}${speed ? row(`趕時間（花了 ${mins} 分）`, { fast: '超快，小費兩倍', ok: '普通', slow: '太慢，沒小費' }[speed]) : ''}${fine ? row(birds ? '賠修車和雞' : '賠刮傷', '−' + nt(fine)) : ''}<dt class="sum">收到</dt><dd class="sum">${nt(total)}</dd></dl>${repLine(rep0)}${c.out ? `<p>地上還有 ${c.out} 顆不知道是誰的螺絲。</p>` : ''}<button id="ok">${driven ? '回車行' : '謝謝，慢走'}</button>`, el => el.querySelector('#ok').onclick = () => { closePanel(false); lock(); goHome(j, driven); });
}
function leaveBike(j) { // 修好在現場等的客人：走過去、上車、騎走
  j.state = 'leaving'; j.gone = true; const p = paid; paid = false;
  rideOut(j, () => { removeJob(j); writeSave(); if (G.served === 1) toast('第一單完成！', 3); if (p && hero.third && mode === 'walk') { hero.man.wave(1.8); hero.man.grin?.(5); sfx.good(); } });
}
function removeJob(j) { j.car.dispose(); j.man.g.removeFromParent(); G.jobs[j.bay] = null; G.next[j.bay] = j.mult < 1 || G.served < 3 ? 3 : 20; }
function goHome(j, driven) {
  if (j.car.bike && !driven) return leaveBike(j);
  fade(driven ? '搭便車回車行……' : '客人把車開走了', () => {
    j.car.dispose(); j.car.cargo.forEach(b => b.removeFromParent()); j.man.g.removeFromParent(); G.jobs[j.bay] = null; G.next[j.bay] = j.mult < 1 || G.served < 3 ? 3 : 20; writeSave(); W.arms[j.bay].position.y = .1;
    if (driven) { drive = null; night.headlights(null); ring.visible = false; arrows.forEach(a => a.visible = false); me.x = 0; me.z = 5; me.yaw = 0; me.pitch = 0; } focus = null; setMode('walk'); cam.fov = 70; cam.updateProjectionMatrix();
  }, () => { if (G.served === 1) toast('第一單完成！', 3); if (paid && hero.third) { hero.face(me.yaw); hero.man.wave(1.8); hero.man.grin?.(5); sfx.good(); } paid = false; }); // 收到錢才笑：轉過來對鏡頭揮手
}

// ===== 輸入 =====
addEventListener('keydown', e => {
  const inPhone = phone && phone.on && $('#phone').contains(e.target); if (inPhone && e.target.tagName === 'INPUT') return;
  if (e.code === 'Tab' && phone && PHONE_OK.includes(mode) && !busy) { e.preventDefault(); if (!e.repeat) phone.toggle(); return; }
  if (e.repeat) return; if (phone && phone.on && /^(Escape|KeyQ)$/.test(e.code)) return phone.close(); if (phone && phone.on && /^Key[EFGTV]$/.test(e.code)) return; // 看手機時只有走路鍵有用
  keys[e.code] = true; if (/^(Arrow|Space)/.test(e.code) && mode !== 'title' && !inPhone) e.preventDefault();
  if (mode === 'dialog') { if (sayDone && /Space|Enter|KeyE/.test(e.code)) { e.preventDefault(); return sayDone(); } const m = /^(Digit|Numpad)([1-4])$/.exec(e.code), b = $('#say').style.display === 'block' ? $('#say').querySelectorAll('button') : []; if (m && b[m[2] - 1]) b[m[2] - 1].click(); else if (/KeyE/.test(e.code)) { if (b[0]) b[0].click(); else if ($('#panel').classList.contains('up')) $('#ok')?.click(); } return; }
  if (e.code === 'KeyE') run('E'); if (e.code === 'KeyF') run('F'); if (e.code === 'KeyG') run('G'); if (e.code === 'KeyT' && mode === 'walk') doGoal(); if (mode === 'walk' && e.code === 'KeyV') nextView(); if (mode === 'focus') { if (e.code === 'KeyQ' || e.code === 'Escape') leaveFocus(); if (e.code === 'Tab' || e.code === 'KeyR') { e.preventDefault(); if (!held) tool(wrench === 'on' ? 'off' : 'on'); } } if (mode === 'drive' && e.code === 'KeyR') unstick(); if ((mode === 'drive' || mode === 'gp' && !racing.driver) && e.code === 'KeyV') nextView(); if (mode === 'gp' && racing && racing.driver) { const n = { Digit1: 'push', Digit2: 'save', Digit3: 'box' }[e.code]; if (n) R.order(n); } if (mode === 'gp' && racing && !racing.driver) { if (e.code === 'KeyR') R.reset(); if (e.code === 'KeyB') R.order('box'); } if (mode === 'drive' && e.code === 'KeyN' && drive.free) { dest = null; flag = null; nav++; setNav(); sfx.click(); }
});
addEventListener('keyup', e => { keys[e.code] = false; }); 
// 切走 App、跳通知、鎖螢幕時，手機可能不會送「手指離開」，全部當作放開
function clearInput() { pour.release(); turning = viewHold = false; for (const k in keys) keys[k] = false; ped.gas = ped.brake = 0; if (held) release(); lp = null; fingers.clear(); setStick(null); }
addEventListener('blur', clearInput); addEventListener('pagehide', clearInput); document.addEventListener('visibilitychange', clearInput);
const LOOK = .003, touchLook = () => 2 / Math.min(innerWidth, innerHeight); // 滑鼠一律同一個比例；手指滑過螢幕短邊，固定轉約 115 度
function turn(dx, dy, s) { turnedAt = T; if (mode === 'walk' || mode === 'chase') { me.yaw -= dx * s; me.pitch = clamp(me.pitch - dy * s, -1.35, 1.35); } else if (racing && !racing.driver) { racing.lookT = clamp((racing.lookT || 0) - dx * s, -2.6, 2.6); } else if (mode === 'drive' && drive) { drive.lookT = clamp((drive.lookT || 0) - dx * s, -2.2, 2.2); drive.lookP = clamp(drive.lookP - dy * s, -.6, .5); } }
document.addEventListener('mousemove', e => { if (document.pointerLockElement === view) turn(e.movementX, e.movementY, LOOK); });
let lp = null, click = null; const pad = $('#stick'), knob = $('#stick i'), fingers = new Map(), veil = $('#fade');
let padHome = null;
function padAt(x, y) { const b = pad.getBoundingClientRect(); if (!b.width) return false; if (!pad.style.transform) padHome = { x: b.left + b.width / 2, y: b.top + b.height / 2 }; return !!padHome && Math.hypot(x - padHome.x, y - padHome.y) < 112; } // 只有圓圈附近算搖桿，其他地方一律轉視角
function setStick(f) { pad.style.transform = f && padHome ? `translate(${f.ox - padHome.x}px,${f.oy - padHome.y}px)` : ''; stick.x = f ? clamp((f.x - f.ox) / 46, -1, 1) : 0; stick.y = f ? clamp((f.y - f.oy) / 46, -1, 1) : 0; knob.style.transform = f ? `translate(${stick.x * 34}px,${stick.y * 34}px)` : ''; }
// 每次都以螢幕上「現在真的有」的手指為準，不靠離開訊號；左下是搖桿、其他地方轉視角，都聽最新那一指
function touches(e) {
  if (e.type === 'touchstart' && e.cancelable) e.preventDefault();
  const live = new Set(); let look = null, dx = 0, dy = 0;
  for (const t of e.touches) { if (t.target !== view && !veil.contains(t.target)) continue; const x = t.clientX, y = t.clientY, id = t.identifier; live.add(id); let f = fingers.get(id); if (!f) fingers.set(id, f = { ox: x, oy: y, x, y, t: performance.now(), far: 0, left: padAt(x, y) }); f.dx = x - f.x; f.dy = y - f.y; f.x = x; f.y = y; f.far = Math.max(f.far, Math.hypot(x - f.ox, y - f.oy)); }
  let st = null; for (const [id, f] of fingers) { if (!live.has(id)) { fingers.delete(id); if (e.type === 'touchend' && f.far < 12 && performance.now() - f.t < 400) tapAt(f.ox, f.oy); } else if (f.left) st = f; else look = f; }
  if (look) { dx = look.dx; dy = look.dy; } setStick(st); if (dx || dy) turn(dx, dy, touchLook());
}
for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) for (const el of [view, veil]) el.addEventListener(n, touches, { passive: false }); // 黑幕時先按著，亮起來就能接著走
document.addEventListener('gesturestart', e => e.preventDefault()); // iPhone 兩指縮放會把觸控搶走
view.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && !touch) { touch = true; body.classList.add('touch'); }
  if (busy) return; if (mode === 'focus') return focusDown(e.clientX, e.clientY);
  if (e.pointerType === 'touch') return; if (mode === 'walk') click = { x: e.clientX, y: e.clientY, t: performance.now(), far: 0, was: document.pointerLockElement === view };
  if ((['walk', 'chase', 'drive'].includes(mode) || racing && !racing.driver && !pitGame.active) && document.pointerLockElement !== view) { lp = { id: e.pointerId, x: e.clientX, y: e.clientY }; lock(); } // 手機開著時不鎖滑鼠，按住拖曳看四周
});
addEventListener('pointermove', e => {
  if (held) { return; }
  if (lp && e.pointerId === lp.id && document.pointerLockElement !== view) { turn(e.clientX - lp.x, e.clientY - lp.y, LOOK); lp.x = e.clientX; lp.y = e.clientY; }
  if (mode === 'focus') view.style.cursor = screenPick(e.clientX, e.clientY) ? 'pointer' : '';
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (click && n === 'pointerup' && e.pointerType !== 'touch') { const c = click; click = null; if (performance.now() - c.t < 400 && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 8) c.was ? run('E') : tapAt(c.x, c.y); } turning = false; if (held) release(); if (lp && e.pointerId === lp.id) lp = null; });
$('#gas').innerHTML = ic('gas') + '<span>油門</span>'; $('#brake').innerHTML = ic('brake') + '<span>煞車</span>'; $('#eye').innerHTML = ic('eye') + '<span></span><kbd>V</kbd>';
for (const [id, k] of [['gas', 'gas'], ['brake', 'brake']]) { const b = $('#' + id); b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); ped[k] = 1; }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => ped[k] = 0; }
{ const b = $('#turn'); b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); turnDown(); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => { turning = false; pour.release(); }; }
function nextView() { if (mode === 'walk') { toast('視角：' + hero.next(), 1.2); sfx.click(); setMode('walk'); return; } viewer.next(); toast('視角：' + viewer.name, 1.2); sfx.click(); $('#eye span').textContent = viewer.name; }
{ const b = $('#eye'); let t = 0; $('#eye span').textContent = viewer.name; b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); t = setTimeout(() => { t = 0; viewHold = true; }, 280); }; b.onpointerup = b.onpointercancel = e => { if (t) { clearTimeout(t); t = 0; if (e.type === 'pointerup') nextView(); } viewHold = false; b.blur(); }; b.onlostpointercapture = () => { clearTimeout(t); t = 0; viewHold = false; }; }
$('#nav').onclick = () => { if (phone && PHONE_OK.includes(mode) && !busy) phone.open('map'); $('#nav').blur(); };
view.addEventListener('contextmenu', e => e.preventDefault());

// ===== 目標提示 =====
let marker;
const zoneName = z => BIKE_ZONES[z] ? BIKE_ZONES[z] : z === 'engine' ? '車頭' : ({ wheel0: '左前輪', wheel1: '右前輪', wheel2: '左後輪', wheel3: '右後輪' })[z] || '車尾';
function lesson(j) { // 第一單：一次只講一件事
  const c = j.car, i = j.bay, n = j.p.name, S = (step, t, p, name, want) => ({ step, of: 8, t, p, name, want, can: !!p });
  if (mode === 'dialog') return j.state === 'ask' && $('#say').style.display === 'block' ? S(3, '選一個價錢') : {};
  const at = (z, y) => { const q = c.zones.find(q => q.userData.zone === z); c.root.updateMatrixWorld(); return q.getWorldPosition(V(0, 0, 0)).setY(y + c.lift); }, head = j.man.g.position.clone().setY(2.15);
  if (j.state === 'ask') return Math.hypot(head.x - me.x, head.z - me.z) > 3.2 ? S(1, `走到${n}旁邊`, head, n, 'man' + i) : S(2, `點${n}開始講話`, head, n, 'man' + i);
  const bad = j.faults.map(id => c.parts[id]).find(p => p.bad || !p.installed), gone = missing(c), zone = bad ? bad.zone : null;
  if (focus) {
    if (focus.anim || focus.k < 1) return S(7, '看仔細，準備動手'); if (focus.card) { const first = $('#card button')?.textContent; return S(7, focus.card.bad ? $('#card [data-eta]') ? '零件在路上，先按「先放旁邊」等它到' : `這個壞了，按「${first || '叫外送'}」` : first === '先放旁邊' ? '這個沒壞。壞的在裡面，按「先放旁邊」' : `這個沒壞，按「${first || '裝回去'}」`); }
    if (zone && focus.zone !== zone) return S(7, `壞的不是這裡，按「離開」，去看${zoneName(zone)}`);
    const act = touch ? '按住右下角紅色大按鈕' : '對著螺絲按住滑鼠', off = Object.values(c.parts).filter(p => p.zone === focus.zone && !p.installed && !p.optional), slack = c.bolts.filter(b => b.part.zone === focus.zone && b.part.installed && open(b.part) && (b.state === 'out' || b.tight < .99));
    if (bad && bad.bad) { const p = bad.installed ? bad.needs.map(k => c.parts[k]).find(q => q.installed) || bad : bad, k = p.bolts.filter(b => b.state === 'in').length; if (wrench !== 'off') return S(7, '先切到「拆螺絲」'); return S(7, k ? `${act}，拆掉${p.name}的螺絲，還有 ${k} 顆` : touch ? `再按一下大按鈕，把${p.name}拆下來` : `點一下${p.name}，把它拆下來`); }
    if (off.length && !slack.length) return S(7, touch ? `按大按鈕，把${off[0].name}裝回去` : `點${off[0].name}的位置，把它裝回去`);
    if (slack.length) return S(7, wrench === 'on' ? `${act}，指針到綠色區就放開，還有 ${slack.length} 顆` : '切到「鎖螺絲」'); return S(7, '修好了！按「離開」');
  }
  if (!bad && !gone && !check(c).loose) return j.wait ? S(8, `修好了，把車交給${n}收錢`, head, n, 'man' + i) : S(8, `坐進車裡，開去還${n}`, at('door', 1.9), '車門', `car${i}.door-1`);
  if (!j.tested) { const p = at('door', 1.9), door = c.zones.filter(q => q.userData.zone === 'door').map(q => q.getWorldPosition(V(0, 0, 0))).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; p.x = door.x; p.z = door.z; return acts.some(a => a.label === '試發動') ? S(5, '按「試發動」，聽聽哪裡怪', p, '車門', doorId(i, door, c)) : S(4, '走到車門旁邊', p, '車門', doorId(i, door, c)); }
  const z = zone || Object.values(c.parts).find(p => !p.installed && !p.optional || p.bolts.some(b => b.state === 'out' || b.tight < .99))?.zone || 'engine', q = z === 'engine' ? 'hood' : z, lb = z === 'engine' ? '打開引擎蓋' : `修${zoneName(z)}`;
  return acts.some(a => a.label === lb) ? S(6, `按「${lb}」`, at(q, 1.5), zoneName(z), `car${i}.${q}`) : S(6, `走到${zoneName(z)}旁邊`, at(q, 1.5), zoneName(z), `car${i}.${q}`);
}
const doorId = (i, p, c) => `car${i}.door${c.root.worldToLocal(tv.copy(p)).x < 0 ? -1 : 1}`;
function nextAim() { // 下一個賺錢目標
  if (!G.tut || !G.served) return null; const A = (n, cost) => G.money >= cost ? { text: `錢夠了！到手機「廠房」${n}`, ready: n } : { text: `下一個目標：${n} ${nt(G.money)}／${nt(cost)}`, have: G.money, need: cost };
  if (G.build) return { text: '今晚施工，睡一覺車廠就變大' }; if (G.lv === 1 && !G.up.bay2) return A('買第二個車位', 6000);
  const u = needs(G.lv).filter(u => !G.up[u.id]).sort((a, b) => a.cost - b.cost)[0]; if (u && SHOP[G.lv]) return A('買' + u.name, u.cost); const n = SHOP[G.lv]; return n ? A('擴建成' + n.name, n.cost) : goalUI.aim();
}
function goal() {
  let t = '', p = null, name = '', want = '', open2 = '', far = ''; const js = G.jobs.filter(Boolean), les = !away && !drive && H.state === 'calm' && js.find(j => (!G.tut || j.coach) && !j.car.bike && !j.mod && !j.crew && (j.state === 'ask' || j.state === 'repair'));
  if (les && !dest) { const o = lesson(les); return showGoal(o); } if (!G.tut && !dest && !away && !drive && mode === 'walk' && !js.some(j => j.crew || j.mod)) return showGoal({ t: indoor() ? js.length ? `${js[0].p.name}${js[0].car.bike ? '騎' : '開'}進來了` : '客人快到了，看著門口' : '回車廠等客人', p: indoor() ? null : V(0, 2.4, 6), name: '車廠', can: !indoor() });
  if (G.guard > 0 && H.state !== 'chase') return showGoal({ t: `員警在門口，還有 ${Math.ceil(G.guard)} 秒` });
  if (dest && mode === 'walk' && !away && H.state === 'calm') { const S = dest.D.stop; return showGoal({ t: `導航：${dest.name}`, p: V(S.x, 2.4, S.z), name: dest.name, open: 'map' }); } // 自己選的目的地優先，到了或取消才回到任務
  if (mode === 'walk') {
    const ask = js.find(j => j.state === 'ask'), rep = js.filter(j => j.state === 'repair' && !(j.crew && !(j.ready > 0))).sort((a, b) => (b.wait - a.wait))[0];
    const im = js.find(j => j.mod && j.state === 'repair');
    if (ask) { t = `${ask.p.name}在等，過去打招呼`; p = ask.man.g.position.clone().setY(2.15); name = ask.p.name; want = 'man' + ask.bay; }
    else if (im) { const k = im.mod.wants.find(k => !wantDone(im, k)), c = im.car.root.position, m = missing(im.car); if (m) t = m + '還沒裝回去'; else if (!k) { t = `改好了，去找${im.p.name}交車`; p = im.man.g.position.clone().setY(2.15); name = im.p.name; want = 'man' + im.bay; } else if (!has(im, k)) { t = `缺${modOf(k).name}，用手機叫料`; open2 = 'parts:mods'; } else { const sl = modOf(k).slot, r = sl === 'rim' ? [c.x - 1.1, 1.3 + im.car.lift, c.z + im.car.wheels[0].z] : sl === 'paint' ? [c.x - 1.2, 1.9, c.z] : [c.x, 1.7, c.z + im.car.L / 2 + .2]; t = { rim: '拆一顆輪子，換上', paint: '對著車身按住噴', wing: '到車尾裝', pipe: '到車尾換' }[sl] + modOf(k).name; p = V(...r); name = sl === 'rim' ? '輪子' : sl === 'paint' ? '車身' : '車尾'; want = `car${im.bay}.${sl === 'rim' ? 'wheel0' : sl === 'paint' ? 'door-1' : 'tail'}`; } }
    else if (rep && rep.ready > 0) { const w = workers.get(rep.crew); t = `${w.member.name}等你驗收`; p = w.g.position.clone().setY(2.3); name = w.member.name; want = 'crew' + rep.crew; }
    else if (rep && rep.car.bike) { const c = rep.car.root.position, gone = missing(rep.car), fixed = rep.faults.some(id => rep.car.parts[id].isNew); p = V(c.x, 1.75 + rep.car.lift, c.z); name = '機車'; want = `car${rep.bay}.seat`;
      if (rep.nocharge) { if (gone) { t = gone + '還沒裝回去'; want = ''; } else if (rep.tested) { t = `跟${rep.p.name}說檢查結果`; p = rep.man.g.position.clone().setY(2.15); name = rep.p.name; want = 'man' + rep.bay; } else t = '到坐墊旁邊按發動，看看儀表'; } else if (rep.dry && !gone) { t = '機油還沒倒，到引擎底下那邊倒'; want = `car${rep.bay}.oil`; } else if (gone) { t = gone + '還沒裝回去'; want = ''; } else if (fixed) { t = rep.wait ? `修好了就去找${rep.p.name}交車` : '試發動確認一下，沒問題就騎去還'; if (rep.wait) { p = rep.man.g.position.clone().setY(2.15); name = rep.p.name; want = 'man' + rep.bay; } } else if (!rep.tested && !rep.touched) t = '到機車坐墊旁邊試發動，聽聽哪裡怪'; else { t = rep.car.electric ? '到電池艙、控制器或輪子旁邊，找出壞掉的零件' : '到傳動箱、引擎或輪子旁邊，找出壞掉的零件'; want = ''; } }
    else if (rep) { const c = rep.car.root.position, fixed = rep.faults.some(id => rep.car.parts[id].isNew), z = c.z + rep.car.zc + .6;
      if (rep.dry && !missing(rep.car)) { t = '冷卻水還沒加，打開引擎蓋倒一下'; p = V(c.x, 2.1, c.z + rep.car.zf); name = '引擎蓋'; want = `car${rep.bay}.hood`; }
      else if (fixed) { t = missing(rep.car) ? missing(rep.car) + '還沒裝回去' : rep.wait ? `修好了就去找${rep.p.name}交車` : '試發動確認一下，沒問題就開去還'; p = rep.wait && !missing(rep.car) ? rep.man.g.position.clone().setY(2.15) : V(c.x - 1.2, 1.9 + rep.car.lift, z); name = rep.wait && !missing(rep.car) ? rep.p.name : '車門'; want = rep.wait && !missing(rep.car) ? 'man' + rep.bay : missing(rep.car) ? '' : `car${rep.bay}.door-1`; if (missing(rep.car)) name = '車子'; }
      else if (!rep.tested && !rep.touched) { t = '到車門旁邊試發動，聽聽哪裡怪'; p = V(c.x - 1.2, 1.9, z); name = '車門'; want = `car${rep.bay}.door-1`; } else { t = '到輪子或車頭旁邊，找出壞掉的零件'; p = V(c.x, 2.1, c.z); name = rep.car.spec.name; } }
    else if (owed() && G.time >= 1140 && !away) { t = '去電線桿下，跟路燈哥拿情報'; p = lampGuy.g.position.clone().setY(2.2); name = '路燈哥'; want = 'lampguy'; }
    else if (!openHours()) { const b = nextBooking(); t = indoor() ? b ? `${b.hour}:00 ${b.who}要來改車` : '打烊了，出去晃晃，或到躺椅睡到天亮' : ''; } else if (indoor()) { t = G.jobs.some(j => j && j.crew) ? '小弟在忙，你先喝杯茶' : spots.length && G.seen.tow ? '等客人，或開門口的拖車去撿故障車' : '等客人上門，先喝杯茶'; if (spots.length && G.seen.tow) { p = tow.root.position.clone().setY(2.5); name = '拖吊車'; } }
    if (!indoor() && me.z > 14 && !away) { // 在外面也要知道接下來該做什麼
      const s = spots.find(s => Math.hypot(s.man.g.position.x - me.x, s.man.g.position.z - me.z) < 30), e = !s && G.time >= 1080 && H.list.find(e => !e.gone && G.known[e.id] && Math.hypot(e.x - me.x, e.z - me.z) < 40);
      if (G.bag.length) { t = '把東西帶回車廠'; p = null; } else if (p && (ask || rep || im)) t = `回車廠：${t}`; else if (p && want === 'lampguy') ; else if (s) { t = `${s.p.name}的車拋錨了，去看看`; p = s.man.g.position.clone().setY(2.2); name = s.p.name; want = 'spot' + s.p.name; } else if (e) { t = '路燈哥說的車就在附近'; p = V(e.x, 2.3, e.z); name = e.spec.name; } else p = null;
      if (!p) { t ||= openHours() ? '回車廠等客人' : '回車廠'; p = V(0, 2.4, 6); name = '車廠'; want = ''; }
    }
    if (away) { t = raceDay(G.day, G.wins).race && G.raced !== G.day ? '今天有比賽，到報名台報名' : '到報名台可以練習跑計時'; let q = track.spots.signup; name = '報名台'; want = ''; if (G.raced === G.day) { t = '比完了，到大門口開拖車回車廠'; q = track.spots.arrive; name = '大門口'; } p = V(q.x, 2.3, q.z); }
    if (H.state === 'alert') t = hiding ? '別動……' : `有人醒了！快躲起來 ${Math.max(0, Math.ceil(H.hideIn))}`; else if (H.state === 'chase') t = hiding ? '憋氣……' : '快跑！甩掉員警，或躲起來';
  } else if (mode === 'chase') { t = chase.got ? '把輪子抱回車子旁邊' : '追那顆輪子！'; p = (chase.got ? drive.car.root.position : chase.wheel.position).clone(); p.y = chase.got ? 2.1 : 1.3; name = chase.got ? '車子' : '輪子'; }
  else if (mode === 'drive' && drive.free) { if (drive.hot) t = H.state === 'chase' ? '先甩掉後面的小綿羊' : '開回車廠門口'; else if (drive.own) t = H.state === 'chase' ? '先甩掉後面的小綿羊' : ''; else if (!drive.link) { const s = spots.find(s => s.D === drive.D); if (s) p = s.car.root.position.clone().setY(2.6); } if (drive.car === tow) t = drive.link ? '拖回車廠門口停好' : drive.near && drive.D !== HOME && spots.some(s => s.D === drive.D) ? (Math.abs(drive.v) < .8 ? '' : '停在故障車前面') : ''; }
  else if (mode === 'drive' && drive.near) t = Math.abs(drive.v) < 1.2 ? '' : '在紅圈裡停下來';
  if (mode === 'drive' && !t) { t = drive.say || ''; far = drive.far || ''; if (drive.j.coach && !drive.near) t = `跟著黃色箭頭，開去${PLACES[drive.j.p.home]}`; else if (drive.j.coach) t = '停進紅圈，下車交車收錢'; }
  showGoal({ t, p, name, want, open: open2, dist: far, can: !!p && mode === 'walk' && H.state === 'calm' && !hiding });
}

let aimTold = '';
function showGoal(o) {
  obj = o; const p = o.p; marker.visible = !!p; if (p) { marker.position.copy(p); marker.position.y += Math.sin(T * 4) * .07; marker.rotation.y = T * 2; }
  const on = ['walk', 'chase', 'focus', 'drive'].includes(mode) || mode === 'dialog' && !!o.step; guide.tick({ ...o, p: mode === 'walk' || mode === 'chase' ? p : null, going: !!auto }, me, on && !busy); if (mode === 'walk' && !busy) { const a = nextAim(); if (a && a.ready && aimTold !== a.ready) { aimTold = a.ready; note('tool', '錢存夠了', `可以${a.ready}了`, 'shop'); } }
}

// ===== 主迴圈 =====
// 沒人招呼的客人會失去耐心：先警告，再走人，而且一定講清楚
const ASK = 170;
function askTick(dt) {
  if (!G.tut || away || drive || !['walk', 'focus'].includes(mode) || Math.hypot(me.x, me.z) > 60) return;
  for (const j of G.jobs) if (j && j.state === 'ask' && !j.mod && !j.crew) {
    j.askP = (j.askP ?? 1) - dt / (ASK * (j.p.rush ? .5 : 1)); if (!j.warned && j.askP < .35) { j.warned = 1; sfx.horn(); note('talk', `${j.p.name}等很久了`, j.p.rush ? pick(COURIER.impatient) : '再不招呼就要走了', 'jobs', true); }
    if (j.askP <= 0) { j.state = 'leaving'; j.man.g.visible = false; sfx.sad(); toast(j.p.rush ? `${COURIER.leave}這單沒賺到` : `${j.p.name}走了：等太久沒人招呼，這單沒賺到`, 5); if (j.car.bike) { j.car.lift = j.car.root.position.y = 0; if (!j.nocharge) { mount(j, j.p.name); bikeSound(j, 'out'); } } const c = j.car.root.position, z = c.z; tween(2.8, k => { c.z = lerp(z, 15, k * k); j.car.wheels.forEach(w => { w.spin.rotation.x = c.z / w.r; }); }, () => { j.warned = 0; j.car.dispose(); j.man.g.removeFromParent(); if (G.jobs[j.bay] === j) { G.jobs[j.bay] = null; G.next[j.bay] = 6; } save(); }); }
  }
}
function deliver() { const got = arrived(G); if (!got.length) return; const names = [...new Set(got.map(o => (o.tier === 'std' ? '' : TIERS[o.tier].name) + KINDS[o.kind].name))].join('、'); note('box', '外送到了', `${names}放進庫存了`, 'parts'); save(); if (focus?.card && got.some(o => o.kind === focus.card.kind)) showCard(focus.card); }
const tq = new THREE.Quaternion(), tm = new THREE.Matrix4(); const scaler = makeScaler(ratio, touch ? 1 : .85);
function step(dt) {
  T += dt; tickTweens(dt); W.blades.rotation.z = T * 9;
  if (mode === 'title') { const a = Math.sin(T * .16) * .9; innerWidth < innerHeight ? (cam.position.set(1.5 + a, 2.2, 18), cam.lookAt(.6, 1.2, 0)) : (cam.position.set(6.4 + a, 2.3, 12.6), cam.lookAt(-.6 + a * .2, 1.35, 0)); cam.fov = innerWidth < innerHeight ? 68 : 58; cam.updateProjectionMatrix(); }
  else if (!busy || drive) {
    if (!drive) G.next.forEach((t, i) => { if (!G.jobs[i] && bayOpen(i) && openHours() && (G.tut || !G.jobs.some(Boolean)) && Math.hypot(me.x, me.z) < 40 && !G.jobs.some(j => j && (j.state === 'ask' || j.state === 'drivein')) && mode !== 'dialog' && mode !== 'duel') { G.next[i] -= dt * fameLevel(G.fame).custom * starLevel(G.stars).pace * heatPace(G.heat); if (G.next[i] <= 0) spawn(i); } });
    if (!drive && mode !== 'dialog' && mode !== 'duel' && !racing) for (const j of G.jobs) if (j && j.state === 'repair' && j.wait && !j.crew && j.patience > 0) { if (!G.tut) continue; j.patience -= dt; if (!j.warned && j.patience < j.pmax * .3) { j.warned = 1; sfx.sad(); note('talk', `${j.p.name}開始看手錶了`, j.p.rush ? pick(COURIER.impatient) : `快一點，${j.p.name}快坐不住了`, 'jobs', true); } if (j.patience <= 0) note('talk', j.p.name, j.p.rush ? '師傅，我的單一張一張被搶走了啦！' : '師傅，我茶都泡到沒顏色了，還要多久？', 'jobs', true); }
  }
  if (live) {
    if (mode !== 'dialog' && mode !== 'duel' && mode !== 'title' && !racing && !busy) { const a = Math.floor(G.time / 10), was = G.time; G.time += dt * (!G.tut && !G.served ? 0 : G.time >= 1080 ? .8 : .6); if (Math.floor(G.time / 10) !== a) hud(); if (was < 1080 && G.time >= 1080) { const n = G.bookings.filter(b => b.status === 'yes').length; toast(n ? `天黑了，今晚有 ${n} 位改車客要來` : '天黑了，街上很安靜', 4); } if (was < 1140 && G.time >= 1140 && G.tut && H.list.some(e => !e.gone)) note('bulb', '路燈哥', '燈亮了。要消息嗎？', 'msg:lamp'); deliver(); if (G.time >= 1560 && (mode === 'walk' || (mode === 'drive' && drive.free)) && Math.abs(drive ? drive.v : 0) < 99) sleep(true);
      if (radioOn && indoor() && (radioT -= dt) < 0) { radioT = 22; toast('收音機：' + pick(G.time >= 1080 || Math.random() < .4 ? RADIO3 : RADIO), 5); } }
    if ((saveT += dt) > 15 || dirty && saveT > 1) { saveT = 0; writeSave(); }
  }
  if (drive && mode !== 'chase' && !(mode === 'dialog' && back === 'chase')) { me.x = drive.car.root.position.x; me.z = drive.car.root.position.z; }
  if (live) { crewTick(dt); goalUI.tick(dt); if (!busy) { askTick(dt); introTick(dt); } }
  if (live && mode === 'dialog' && back === 'walk' && !busy && !hiding && !dueling) { if (talkTo) lookToward(talkTo.position.x, talkTo.position.z, dt, 4); look3(dt); } else if (mode === 'walk') talkTo = null;
  if (racing && !busy) raceTick(dt); if (away) track.tick(dt, T); if (live && !busy) navTick(dt); ambientTick(dt);
  if (live && !busy && !dueling && !away) nightTick(dt);
  if (live) bikeStep(dt); if (mode === 'walk' && !busy) walkTick(dt); if (mode === 'chase') walkTick(dt, true); if (drive && !dueling) driveTick(dt); for (const s of spots) hazard(s.car, T); if (chase) wheelTick(dt);
  if (focus) {
    const f = focus, w = f.car.view(f.zone); f.k = Math.min(1, f.k + dt / .5); const k = f.k * f.k * (3 - 2 * f.k); f.car.root.updateMatrixWorld(); const p = f.car.root.localToWorld(w.p), t = f.car.root.localToWorld(w.t); tm.lookAt(p, t, V(0, 1, 0)); tq.setFromRotationMatrix(tm);
    cam.position.lerpVectors(f.from.p, p, k); cam.quaternion.slerpQuaternions(f.from.q, tq, k); cam.fov = lerp(f.from.fov, Math.max(w.fov, 114.6 * Math.atan(Math.tan((f.zone === 'engine' ? 32 : 21) / 57.3) / cam.aspect)), k); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (held) holdTick(dt); for (const b of f.car.bolts) if (!held || held.b !== b) look(b);
    for (const q of Object.values(f.car.parts)) q.ghost.visible = !q.installed && !taken(q) && !(q.optional && !canMod(f.j)) && q.zone === f.zone && open(q) && f.card !== q && Math.sin(T * 6) > -.5; if (f.card) { f.card.group.rotateY(dt * .9); const e = $('#card [data-eta]'), o = e && onWay(G, f.card.kind, f.j.p?.name)[0]; if (o) { const t = `外送路上，還有 ${minLeft(G, o)} 分`; if (e.textContent !== t) e.textContent = t; } }
    if (f.car.bike) $('#focus').style.visibility = f.zone === 'seat' ? 'hidden' : '';
    if (touch) { const on = sel && !f.card && !f.anim && f.k >= 1, e = $('#sel'); e.style.display = on && !held ? 'block' : 'none'; if (on) { const q = boltXY(sel); e.style.left = q[0] + 'px'; e.style.top = q[1] + 'px'; } const l = turnLabel(), on2 = wrench === 'on' || !!fitNext(); if (l + on2 !== turnKey) { turnKey = l + on2; $('#turn').innerHTML = ic(fitNext() ? 'wrench' : wrench === 'on' ? 'redo' : 'undo') + `<span>${esc(l)}</span>`; $('#turn').classList.toggle('green', on2); } $('#turn').hidden = !!f.card || f.zone === 'seat'; } if (body.classList.contains('turning') !== !!held) body.classList.toggle('turning', !!held);
    pour.rename(f.car.bike ? '機油' : '冷卻水'); pour.show(canPour(), focus.j); pour.tick(dt); if (pour.on) { const l = pour.label(), e = $('#turn'); if (turnKey !== 'pour' + l) { turnKey = 'pour' + l; e.innerHTML = ic(pour.mess ? 'undo' : 'wrench') + `<span>${l}</span>`; e.classList.toggle('green', !pour.mess); } e.hidden = false; $('#sel').style.display = 'none'; }
    shelf(); const zb = f.car.bolts.filter(b => b.state === 'out' && !(b.part.optional && !b.part.installed)).length; $('#tray').textContent = f.j.steal ? `背包 ${G.bag.length}／${BAG}` : zb ? `托盤 ${zb} 顆螺絲` : '螺絲都在';
  }
  if (!focus) pour.show(false);
  if (live && !drive && !racing && mode !== 'title') { const o = mode === 'walk' && !indoor(); if ($('#nav').classList.contains('out') !== o) $('#nav').classList.toggle('out', o); body.classList.toggle('out', o); if (o) { if (away) track.drawMap(mc, 300, 300, [{ x: me.x, z: me.z, color: '#d2281f', me: true }]); else drawMap(); } }
  for (const j of G.jobs) if (j) { j.man.mad = j.state === 'ask' && (j.askP ?? 1) < .35; j.man.tick(T, j.walking, mode === 'dialog' && $('#say').children[0].textContent === j.p.name); }
  for (const j of spots) { j.man.g.visible = Math.hypot(j.man.g.position.x - cam.position.x, j.man.g.position.z - cam.position.z) < 80; j.man.tick(T, false, $('#say').style.display === 'block' && $('#say').children[0].textContent === j.p.name); }
  if (lampGuy) { const on = G.time >= 1140 && !away && live, v = on && Math.hypot(lampGuy.g.position.x - cam.position.x, lampGuy.g.position.z - cam.position.z) < 70; lampGuy.g.visible = v; if (v) { const d = Math.hypot(me.x - lampGuy.g.position.x, me.z - lampGuy.g.position.z); if (d < 7) lampGuy.g.rotation.y = Math.atan2(me.x - lampGuy.g.position.x, me.z - lampGuy.g.position.z); lampGuy.tick(T, false, mode === 'dialog' && $('#say').children[0].textContent === '路燈哥'); } }
  for (const f of folks) { const v = Math.hypot(f.man.g.position.x - cam.position.x, f.man.g.position.z - cam.position.z) < 55; f.man.g.visible = v; if (v) f.man.tick(T, false, mode === 'dialog' && $('#say').children[0].textContent === f.name); }
  if (W.cat) W.cat.userData.tail.rotation.z = Math.sin(T * 2) * .5;
  for (let i = puffs.length; i--;) { const m = puffs[i], u = m.userData; u.t += dt; m.visible = u.t > 0; if (u.t > 0) { m.position.addScaledVector(u.v, dt); m.scale.setScalar(1 + u.t * 1.8); m.material.opacity = .55 * (1 - u.t / 1.6); } if (u.t > 1.6) { scene.remove(m); m.material.dispose(); puffs.splice(i, 1); } }
  tickTraffic(traffic, dt, drive ? drive.car.root.position : live && !indoor() ? me : null); tickRiders(cam, touch ? 2 : 9);
  if (ring.visible) ring.scale.setScalar(1 + Math.sin(T * 4) * .05);
  if (mode !== 'title') { cam.updateMatrixWorld(); drawActs(); goal(); jobTag(); shiftCam(dt); } notes.tick(PHONE_OK.includes(mode) && !busy || mode === 'focus'); if (phone && live) phone.tick(performance.now());
  sweepPeople(cam, scene, dt); const c = cam.position; sun.target.position.set(Math.round(c.x / 2) * 2, 0, Math.round(c.z / 2) * 2); night.set(live ? G.time / 60 % 24 : 10, c, away); sun.position.copy(sun.target.position).addScaledVector(night.sunDir, 58); W.sky.position.set(c.x, 0, c.z);
}
// 拿著手機時，畫面往旁邊讓，主角不會被手機擋住
let shiftX = 0;
function shiftCam(dt) {
  const to = phone && phone.on ? $('#phone').offsetWidth / 2 * (mode === 'walk' && hero.third ? .36 : 1) : 0; // 第三人稱的主角本來就站在偏左
  shiftX = Math.abs(to - shiftX) < 1 ? to : lerp(shiftX, to, Math.min(1, dt * 9));
  if (shiftX > .5 && PHONE_OK.includes(mode)) cam.setViewOffset(innerWidth, innerHeight, Math.round(shiftX), 0, innerWidth, innerHeight); else if (cam.view && cam.view.enabled) { shiftX = 0; cam.clearViewOffset(); }
}
// 環境音每 0.2 秒看一次玩家在哪裡、幾點
let ambT = 0;
function ambientTick(dt) {
  if ((ambT += dt) < .2) return; const d = ambT; ambT = 0; const near = (p, a, b) => clamp(1 - (Math.hypot(me.x - p.x, me.z - p.z) - a) / (b - a), 0, 1);
  let car = 0, sc = false; if (!away && !drive) for (const t of traffic) { const c = clamp(1 - Math.hypot(t.g.position.x - me.x, t.g.position.z - me.z) / 24, 0, 1) * Math.min(1, t.v / 5) * (t.sc ? .7 : 1); if (c > car) { car = c; sc = !!t.sc; } }
  A.ambient({ on: live && !busy, indoor: !away && !drive && indoor(), night: clamp((G.time - 1080) / 60, 0, 1), sea: away ? racing ? .25 : .9 : 0, farm: away ? 0 : near(DEST.fish, 8, 45), temple: away ? 0 : near(DEST.temple, 10, 42), hour: G.time / 60, sc, car: car * car, quiet: !!drive || !!racing, dt: d });
}
let last = 0; function frame(t) {
  if (mode === 'walk' || mode === 'chase') viewer.reset();
  requestAnimationFrame(frame); if (fades.length) fadeGuard(); const raw = (t - last) / 1000; last = t; const dt = Math.min(.05, raw || .016); step(dt); if (dueling) duel.tick(dt); draw();
  if (scaler.frame(raw)) { ratio = scaler.ratio; resize(); draw(); }
}
async function boot() {
  try { await Promise.race([Promise.all([document.fonts.load('40px "WDXL Lubrifont TC"', '什麼都修車行有輪子來平安順天西藥房')]), new Promise(r => setTimeout(r, 2500))]); } catch {}
  W = buildWorld(scene); traffic = makeTraffic(scene, touch ? 7 : 11);
  warmWith(renderer, scene);
  await Promise.race([loadCars({ touch }), new Promise(r => setTimeout(r, 8000))]).catch(e => console.warn('車子模型載不到，先用簡單版', e)); // 太慢就先用方塊車開門
  upgradeTraffic(traffic); /* 叫一次就好，車子模型到了 bike.js 自己重新混搭 */
  const gotBike = ok => { if (ok && live && benched.length) unbench(); };
  const bikes = (async () => { for (const b of BIKES) gotBike(await loadBike(b.id)); })(); /* 機車在背景一台一台載，老速克達先；存檔裡有機車客人才等 */
  if (/"car":"(scooter|sport|ev)"/.test(savedText() || '')) await Promise.race([bikes, new Promise(r => setTimeout(r, 10000))]);
  const late = () => carsRest?.then(() => { if (rc && !rc.car.skin && !racing) makeRc(); }); late(); // 我們的賽車也等新車身載到再換
  H = makeHeist({ scene, W, CARS: AUTOS, PEOPLE, buildCar, makePerson, touch }); night = makeNight({ scene, renderer, sun, hemi, W, garageLights, touch, cam }); tow = buildTowTruck(); parkTow(); scene.add(tow.root); W.col.push({ x0: -5.5, x1: -3.3, z0: -6.8, z1: -5.7 });
  { const g = new THREE.Group(), cloth = std(0x2f8f6b, .9), k = MAT.steel; g.position.set(-4.4, .07, -6.25); scene.add(g); mesh(new THREE.BoxGeometry(1.5, .05, .7), cloth, .2, .42, 0, g); const b = mesh(new THREE.BoxGeometry(.75, .05, .7), cloth, -.82, .58, 0, g); b.rotation.z = -.5; for (const x of [-.45, .85]) for (const z of [-.33, .33]) mesh(new THREE.BoxGeometry(.04, .42, .04), k, x, .2, z, g); mesh(new THREE.BoxGeometry(.3, .1, .5), MAT.white, -.85, .68, 0, g).rotation.z = -.5; }
  { const shirts = [0xd9483b, 0x3b78c4, 0xf6c927, 0x37b3a5, 0xe9418b, 0xf1f1ec, 0x6b57a8, 0xf0642c], names = ['豆花攤老闆', '等公車的同學', '遛狗的大姐', '外送員', '買菜的阿姨', '滑手機的大哥', '里長伯', '拍照的遊客']; W.walkers.slice(0, touch ? 6 : 8).forEach((w, i) => { const look = { shirt: shirts[i], pants: [0x3b4a63, 0x33363c, 0x5b3f75][i % 3], hair: [0x1b1512, 0x4a2a22, 0xcccccc][i === 6 ? 2 : i % 2], perm: i === 4 || i === 2, long: [1, 2, 4, 7].includes(i), hat: i === 3 ? 0xe9418b : 0 }, man = wear(makePerson(look), null, { look, seed: seedOf(names[i]) }); man.g.position.set(w.x, .08, w.z); man.g.rotation.y = w.yaw; scene.add(man.g); folks.push({ man, name: names[i], i: 0, lines: STREET.filter((_, k) => k % 8 === i || k % 8 === (i + 3) % 8) }); }); }
  thing('bed', -4.4, .7, -6.25, 2.2, 1, .8); thing('shop', -7.4, 1.2, -6.2, 1.9, 1.4, .9); thing('radio', 5.2, 1.2, -6.4, .8, .7, .7); thing('cat', -1.6, .4, -6.3, .9, .9, .7); thing('sink', -2.7, .9, -6.55, .8, 1.2, .7); thing('tea', -7.4, .7, 3.6, 1.4, .7, .9); thing('showcar', SPOT.sign.x, 1, SPOT.sign.z, 1.5, 1.2, .5);
  lampGuy = wear(makePerson({ shirt: 0x26313f, pants: 0x20262f, hair: 0x1c6a63, hat: 0x1c6a63 }), '路燈哥'); lampGuy.g.position.set(10.1, .08, 22.9); lampGuy.g.visible = false; scene.add(lampGuy.g);
  track = makeTrack({ scene, touch }); track.setActive(false); R = makeRace({ scene, track, sfx, touch }); pitGame = makePit({ scene, cam, sfx, touch }); shop = makeShop({ scene, W, touch }); duel = makeDuel({ scene, cam, W, makePerson, sfx, touch }); hero = makePlayer({ scene, cam }); hero.man.dirty?.(G.grime || 0); hero.man.ready.then(() => { if (!G.n) loadPerson(SCRIPT[0].who).catch(() => {}); }); /* 第一位客人先準備好 */ guide = makeGuide({ cam, touch: () => touch, onGo: doGoal, toast: toastQ }); goalUI = makeGoalUI({ G, scene, W, cash, note, toast, sfx, save, writeSave, say, avg: () => starLevel(G.stars).avg, calm: () => live && !busy && !dueling && !racing && (mode === 'walk' || mode === 'drive') }); startPhone();
  const am = new THREE.MeshBasicMaterial({ color: 0xffd83a, transparent: true, opacity: .85, depthWrite: false }), as = new THREE.Shape([[0, 1], [.95, -.1], [.95, -.75], [0, .3], [-.95, -.75], [-.95, -.1]].map(p => new THREE.Vector2(...p))), ag = new THREE.ShapeGeometry(as); ag.rotateX(-Math.PI / 2);
  for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(ag, am); m.visible = false; m.renderOrder = 2; scene.add(m); arrows.push(m); }
  ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.1, 40), new THREE.MeshBasicMaterial({ color: 0xe0281c, transparent: true, opacity: .85, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
  marker = new THREE.Mesh(new THREE.ConeGeometry(.11, .24, 4), new THREE.MeshBasicMaterial({ color: 0xffd83a })); marker.geometry.rotateX(Math.PI); marker.visible = false; scene.add(marker);
  const demo = buildCar(CARS[0]); demo.root.position.set(BAYS[0].x, .95, BAYS[0].z); demo.root.rotation.y = Math.PI; W.arms[0].position.y = 1.05; scene.add(demo.root); hud();
  const b = $('#start'), f = $('#fresh'), keeper = titleKeeper(KEY, touch); let had; const look = () => { had = readSave(); A.preload(); b.textContent = had ? `繼續第 ${had.day} 天` : '開始營業'; f.hidden = !had; delete f.dataset.sure; f.textContent = '重新開始'; keeper.show(had); }; keeper.onRescue = look; look(); b.disabled = false;
  $('#backupb').hidden = false; $('#backupb').onclick = () => keeper.reminded(had) || openBackup({ key: KEY, read: savedText, write: t => { localStorage.setItem(KEY, t); look(); } });
  const go = d => { A.init(); d ? sfx.coin() : sfx.shutter(); lock(); fade(d ? `第 ${d.day} 天，回到車廠` : '早上八點，鐵門拉開', () => { demo.dispose(); W.arms[0].position.y = .1; if (d) { restore(d); while (G.jobs.length < 6) G.jobs.push(null); } applyShop(); live = true; if (d && d.heist && H.load(d.heist, G.day)) newSpots(); else { newSpots(); newNight(); } if (G.guard > 0) H.guard(0, 11); hud(); setMode('walk'); cam.fov = 70; cam.updateProjectionMatrix(); }); };
  b.onclick = () => { keeper.persist(); go(had); }; f.onclick = () => { if (f.dataset.sure) { keeper.persist(); keeper.stash(had); return go(null); } f.dataset.sure = 1; f.textContent = '確定重新開始？舊的會留一份'; };
  addEventListener('pagehide', writeSave); document.addEventListener('visibilitychange', () => document.hidden && writeSave());
  requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); $('#start').textContent = '載入失敗，請重新整理'; window.bootFail?.('run', e); });
// 測試用
// 省畫面：看不到的引擎零件、輪內零件、遠處螺絲與太遠的人不畫；畫完馬上還原，不影響遊戲狀態
const lodOff = [], hide = o => { if (o.visible) { o.visible = false; lodOff.push(o); } };
function draw() {
  if (mode !== 'focus' && !drive) for (const c of [...G.jobs.map(j => j && j.car), mine && mine.car, rc && !racing && rc.car]) if (c && c.root.visible && !c.bike) {
    const d = Math.hypot(c.root.position.x - me.x, c.root.position.z - me.z), shut = c.hood && Math.abs(c.hood.rotation.x) < .05;
    if (d > 7) { if (!c.tiny) { c.tiny = []; c.root.traverse(m => { if (!m.isMesh) return; m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); const r = m.geometry.boundingSphere.radius * m.getWorldScale(new THREE.Vector3()).x; if (r < .17) c.tiny.push([m, r]); }); } for (const [m, r] of c.tiny) if (r < d * .011) hide(m); }
    for (const p of Object.values(c.parts)) { if (p.zone === 'engine' ? shut || d > 14 : /^(brake|pad|disc|caliper)/.test(p.id) && d > 9) hide(p.group); else if (d > 6 && p.bolts) for (const b of p.bolts) hide(b.mesh); }
  }
  if (drive && viewer.i > 1) for (const t of traffic) if (Math.hypot(t.g.position.x - cam.position.x, t.g.position.z - cam.position.z) < 3.8) hide(t.g);
  tickCars(cam, drive && drive.car, T);
  if ((mode === 'walk' || mode === 'dialog') && !hiding) for (const g of hero.hidden) hide(g);
  renderer.render(scene, cam); for (const o of lodOff) o.visible = true; lodOff.length = 0;
}
window.garage = { traffic: () => traffic, riders: () => tickRiders(cam, touch ? 2 : 9), save, writeSave, crewCtx, crewDeliver, buildBike, loadBike, get benched() { return benched; }, restoreJob, get goals() { return goalUI; }, signup, results, solid, hero: () => hero, get obj() { return obj; }, get auto() { return auto; }, followGoal, tapAt, cands, quote, toastQ, notes, note, guide: () => guide, get phone() { return phone; }, takeTips, leadTo, sound: A, setDest, endDest, mapPins, get dest() { return dest; }, get walkR() { return walkR; }, arrows, get shiftX() { return shiftX; }, fade, pads: () => ({ gas: ped.gas, back: viewHold, stick: [stick.x, stick.y] }), goTrack, leaveTrack, runRace, teamCtx, makeRc, endRace, results, recognised, trackActs, get racing() { return racing; }, get R() { return R; }, get track() { return track; }, get pit() { return pitGame; }, get rc() { return rc; }, get away() { return away; }, viewer, draw, pc, get calls() { return renderer.info.render.calls; }, get tris() { return renderer.info.render.triangles; }, G, me, keys, step, get mode() { return mode; }, get drive() { return drive; }, get focus() { return focus; }, get chase() { return chase; }, get acts() { return acts; }, run, spawn, enter, tool, startDrive, cam, scene, V, W: () => W, get spots() { return spots; }, get tow() { return tow; }, get sel() { return sel; }, get folks() { return folks; }, sleep, writeSave, newSpots, freeDrive, night: () => night, get H() { return H; }, get lampGuy() { return lampGuy; }, get mine() { return mine; }, get mark() { return mark; }, get hiding() { return hiding; }, set hiding(v) { hiding = v; }, newNight, bookIn, caught, morning, dress, settleMod, get shop() { return shop; }, get duel() { return duel; }, workers, applyShop, addWorker, crewCtx, virtue, trouble, confront, settle, swapPart, expand };
