// 以德服人：車廠門口的卡通對決（沒有血、沒有受傷，只有噹噹噹跟小鳥）
import * as THREE from 'three';
import { TAU, clamp, lerp, pick, rand, std, rbox, mesh } from './util.js';
import { wear, loadPerson } from './people.js';
import { ic } from './icons.js';

// wind：預告秒數；dmg：打中扣多少面子；idle：兩招之間的空檔
const FOES = {
  '金花姨': { w: '藍白拖', make: slipper, wind: .68, dmg: 28, idle: [.7, 1.4], sp: 'throw', moves: ['拖鞋連環拍', '阿母之手'], throwLine: '接好！飛拖來了！',
    open: ['來啦，阿姨跟你講道理。', '這雙拖鞋很講理的，打過的人都說有道理。'],
    ouch: ['唉唷！你那支也太有道理了。', '等一下，阿姨頭上怎麼有鳥？', '好啦好啦，聽到了啦。'],
    hit: ['啪！這叫德行。', '阿姨的道理，穿在腳上的。', '有聽懂嗎？沒有再講一次。'],
    lose: ['算了算了，你說得有道理。', '好啦，阿姨服了，拖鞋也服了。'],
    win: ['做生意要老實，拖鞋都知道。', '下次換零件要先講，知道嗎？'] },
  '阿土伯': { w: '鋤頭', make: hoe, wind: 1.02, dmg: 51, idle: [1.4, 2.3], moves: ['深耕講理', '鬆土勸世'],
    open: ['少年仔，阿伯用種田的道理跟你講。', '鋤頭拿起來，是為了把話講深一點。'],
    ouch: ['喔！這個道理很硬。', '阿伯看到星星，今晚天氣不錯。', '你力氣不小，改天來幫忙翻土。'],
    hit: ['噹！一分耕耘一分道理。', '德行要慢慢種，急不得。', '這下有沒有入土三分？'],
    lose: ['好啦，你講的有理，阿伯收工。', '算了算了，稻子還等我回去澆水。'],
    win: ['做人像插秧，要一步一步，不能偷。', '阿伯贏在有耐心，你要學。'] },
  '陳董': { w: '高爾夫球桿', make: club, wind: .8, dmg: 48, idle: [1.1, 1.9], sp: 'phone', moves: ['一桿進理', '董事會表決'],
    open: ['我時間很貴，道理講快一點。', '這支球桿比你的扳手講道理。'],
    ouch: ['欸欸，這套西裝很貴！', '這個提案……很有衝擊力。', '我需要開個會消化一下。'],
    hit: ['好球！道理直接上果嶺。', '這叫企業的德行。', '本席認為你理虧。'],
    lose: ['算了算了，你說得有道理。', '好，這案子我撤回。'],
    win: ['信用很重要，貸款的人最懂。', '下次誠實報價，我考慮投資你。'],
    phone: ['喂？我在開會……很激烈的會。', '喂？股票？現在先不要跌，我在忙。'] },
  '小胖': { w: '巨大雞排', make: cutlet, wind: .78, dmg: 46, idle: [1, 1.8], sp: 'eat', moves: ['雞排拍理', '椒鹽風暴'],
    open: ['我邊吃邊跟你講道理。', '這塊剛炸好，道理也是熱的。'],
    ouch: ['啊！差點掉地上！', '你打到我沒關係，不要打到雞排。', '這個道理有點燙。'],
    hit: ['啪！外酥內有理。', '吃我一記重口味的德行。', '要不要加辣？不加也得收。'],
    lose: ['好啦你有道理，雞排分你一半。', '算了算了，冷掉就不好吃了。'],
    win: ['做人要實在，像我的雞排一樣厚。', '贏了！我要再去買一塊慶祝。'],
    eat: ['等一下，趁熱咬一口。', '講道理很耗熱量。'] },
  '石斑哥': { w: '一條大魚', make: fish, wind: .76, dmg: 40, idle: [1, 1.8], sp: 'slip', moves: ['左鰭右鰭', '活跳跳勸說'],
    open: ['我的魚很新鮮，道理也是。', '今天用現撈的跟你講。'],
    ouch: ['喔唷！魚都嚇到翻白眼。', '你這下很有深度，比我魚塭還深。', '暈魚了暈魚了。'],
    hit: ['啪！年年有理。', '這叫如魚得水，你沒有。', '腥不腥？做事不老實才腥。'],
    lose: ['算了算了，你說得有道理。', '好啦，我回去跟魚檢討。'],
    win: ['偷換零件，就像掛羊頭賣吳郭魚。', '做生意要清，水清魚才肥。'],
    slip: ['啊！滑掉了！不要跑！', '牠今天特別不配合！'] },
  '阿香': { w: '超長夾子', make: tongs, wind: .74, dmg: 38, idle: [.9, 1.7], sp: 'clamp', moves: ['夾道歡迎', '精準夾理'],
    open: ['我夾東西很準，夾道理也是。', '來，阿香幫你把良心夾出來。'],
    ouch: ['哎呀！夾子都彎了。', '頭好暈，攤子幫我顧一下。', '好亮的道理喔。'],
    hit: ['喀！夾到你的理虧了。', '這一下叫夾帶德行。', '不要躲，道理要夾穩。'],
    lose: ['算了算了，你說得有道理。', '好啦，夾子收起來，下次算我便宜。'],
    win: ['斤兩要老實，零件也一樣。', '做人不能偷，夾子都看得到。'],
    clamp: ['夾住了！想跑？', '聖劍借我看一下！'] },
};
const OTHER = { w: '捲尺', make: tape, wind: .76, dmg: 33, idle: [1, 1.8], moves: ['丈量良心'],
  open: ['我來量一下你的德行有多長。', '講道理要有分寸，我有帶尺。'], ouch: ['唉唷，超出量測範圍了。', '這下少說三公分的道理。'], hit: ['咻！差很大吧。', '德行短少，當場量給你看。'], lose: ['算了算了，你說得有道理。', '好啦，這次算你夠分寸。'], win: ['做事要有尺度，懂嗎？', '量過了，是你理虧。'] };
const MAX_T = 45;

const M = (c, r = .6, m = 0) => std(c, r, m), cyl = (r, h, mat, x, y, z, p, r2 = r) => mesh(new THREE.CylinderGeometry(r2, r, h, 10), mat, x, y, z, p), ball = (r, mat, x, y, z, p, sx = 1, sy = 1, sz = 1) => { const m = mesh(new THREE.IcosahedronGeometry(r, 1), mat, x, y, z, p); m.scale.set(sx, sy, sz); return m; };
// 武器模型：握把在原點，往 +y 伸
function slipper() { const g = new THREE.Group(); mesh(rbox(.17, .38, .045, .02), M(0xf4f4ee), 0, .17, 0, g); mesh(rbox(.18, .39, .018, .008), M(0x1f62c9), 0, .17, -.03, g); for (const s of [-1, 1]) mesh(rbox(.028, .17, .03, .01), M(0x1f62c9), s * .037, .22, .04, g).rotation.z = s * .5; return g; }
function hoe() { const g = new THREE.Group(), iron = M(0x6f7780, .4, .6); cyl(.022, 1.05, M(0x9a6a37, .8), 0, .4, 0, g); mesh(rbox(.1, .08, .08, .02), iron, 0, .92, 0, g); mesh(rbox(.24, .045, .22, .012), iron, 0, .92, .12, g).rotation.x = .25; return g; }
function club() { const g = new THREE.Group(), s = M(0xd9dee4, .25, .8); cyl(.024, .22, M(0x20242a), 0, .02, 0, g); cyl(.012, .82, s, 0, .5, 0, g); ball(.07, s, .045, .93, 0, g, 1.25, .75, .8); return g; }
function cutlet() {
  const g = new THREE.Group(), a = M(0xd98b2b, .95), b = M(0xb96a1c, .95), c = M(0xeeb04a, .95);
  mesh(rbox(.16, .17, .08, .02), M(0xf3ead2), 0, .03, 0, g); mesh(rbox(.165, .05, .085, .01), M(0xd2281f), 0, .03, 0, g); ball(.25, a, 0, .34, 0, g, 1, 1.15, .22);
  for (let i = 0; i < 26; i++) { const q = i * 2.4, r = .05 + .2 * Math.sqrt(i / 26); ball(.028 + (i % 3) * .008, i % 2 ? b : c, Math.cos(q) * r, .34 + Math.sin(q) * r * 1.15, i % 4 < 2 ? .048 : -.048, g, 1, 1, .6); }
  return g;
}
function fish() {
  const g = new THREE.Group(), a = M(0x5d8fa8, .35, .3), b = M(0xd7e3e6, .4, .2), f = M(0xe0813a);
  ball(.15, a, 0, .36, 0, g, .72, 2.1, .5); ball(.13, b, 0, .38, .022, g, .66, 1.9, .5);
  for (const s of [-1, 1]) { mesh(new THREE.ConeGeometry(.07, .17, 4), f, s * .055, .03, 0, g).rotation.z = Math.PI + s * .5; ball(.035, M(0xffffff), s * .055, .56, .07, g); ball(.018, M(0x111111), s * .055, .565, .1, g); mesh(rbox(.1, .035, .02, .008), f, s * .13, .38, 0, g).rotation.z = -s * .5; }
  mesh(rbox(.07, .018, .02, .006), M(0x7a2f2a), 0, .655, .05, g); return g;
}
function tongs() { const g = new THREE.Group(), s = M(0xc9d0d8, .25, .85); mesh(rbox(.07, .2, .05, .015), M(0xd2281f), 0, .02, 0, g); for (const q of [-1, 1]) { const a = mesh(rbox(.026, .9, .026, .006), s, q * .055, .52, 0, g); a.rotation.z = -q * .07; mesh(rbox(.08, .09, .03, .01), s, q * .07, 1, 0, g).rotation.z = q * .45; } return g; }
function tape() { const g = new THREE.Group(), y = M(0xffd83a, .5); mesh(rbox(.17, .17, .08, .03), y, 0, .03, 0, g); cyl(.045, .09, M(0x20242a), 0, .03, 0, g).rotation.x = Math.PI / 2; mesh(rbox(.07, .72, .006, .002), y, 0, .46, 0, g); for (let i = 0; i < 8; i++) mesh(rbox(.035, .008, .009, .002), M(0x222222), -.015, .16 + i * .085, 0, g); mesh(rbox(.09, .02, .03, .005), M(0x8a929c, .3, .8), 0, .83, 0, g); return g; }
// 玩家手上的傢伙
function crowbar() {
  const g = new THREE.Group(), red = M(0xc4231c, .35, .45), tip = M(0x9aa2ab, .3, .8);
  cyl(.022, .56, red, 0, .22, 0, g);
  const hook = mesh(new THREE.TorusGeometry(.065, .022, 8, 16, Math.PI * 1.15), red, -.065, .5, 0, g); hook.rotation.z = -.1;
  mesh(rbox(.03, .055, .018, .004), tip, -.128, .462, 0, g).rotation.z = .35; mesh(rbox(.05, .09, .016, .004), tip, .006, -.1, 0, g).rotation.z = -.15;
  return g;
}
function umbrella() {
  const g = new THREE.Group(), c = M(0x2f9fd0, .6), w = M(0xffd83a, .6), rod = M(0xaab2bb, .3, .8);
  cyl(.012, .72, rod, 0, .24, 0, g); const h = mesh(new THREE.TorusGeometry(.045, .017, 8, 14, Math.PI), M(0x7a4a22), .045, -.12, 0, g); h.rotation.z = Math.PI;
  const shut = new THREE.Group(); g.add(shut); cyl(.052, .42, c, 0, .36, 0, shut, .008); cyl(.056, .03, w, 0, .25, 0, shut);
  const open = new THREE.Group(); open.position.y = .45; open.visible = false; g.add(open);
  for (let i = 0; i < 8; i++) { const s = mesh(new THREE.ConeGeometry(.3, .13, 3, 1, true, i * TAU / 8, TAU / 8), (i % 2 ? w : c).clone(), 0, .06, 0, open); s.material.side = THREE.DoubleSide; }
  g.userData = { shut, open }; return g;
}
function starShape() { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? .022 : .055; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: .015, bevelEnabled: false }); }
// 頭上轉圈圈的星星和小鳥
function makeDizzy() {
  const g = new THREE.Group(), geo = starShape(), yel = new THREE.MeshBasicMaterial({ color: 0xffd83a }), blue = M(0x3fb7e8), or = M(0xf08a1c), blk = M(0x111111), list = [];
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(geo, yel); g.add(s); list.push(s); }
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group(); ball(.048, i === 1 ? M(0xffd83a) : blue, 0, 0, 0, b); ball(.03, i === 1 ? M(0xffd83a) : blue, .045, .032, 0, b); mesh(new THREE.ConeGeometry(.012, .03, 5), or, .082, .03, 0, b).rotation.z = -Math.PI / 2;
    for (const q of [-1, 1]) ball(.007, blk, .06, .045, q * .022, b);
    b.userData.wings = [-1, 1].map(q => { const w = new THREE.Group(); w.position.z = q * .035; mesh(rbox(.045, .008, .06, .003), M(0xffffff), 0, 0, q * .03, w); b.add(w); return w; });
    g.add(b); list.push(b);
  }
  g.visible = false;
  return { g, tick(t) { list.forEach((o, i) => { const bird = i > 2, a = t * 4.2 + (i % 3) * TAU / 3 + (bird ? TAU / 6 : 0); o.position.set(Math.cos(a) * .27, Math.sin(a * 2) * .025 + (bird ? .03 : -.02), Math.sin(a) * .2); if (bird) { o.rotation.y = -a - Math.PI / 2; const f = Math.sin(t * 26 + i) * .7; o.userData.wings[0].rotation.x = -f; o.userData.wings[1].rotation.x = f; } else o.rotation.z = t * 3 + i; }); } };
}

export function makeDuel({ scene, cam, W, makePerson, sfx, touch }) {
  let S = null;
  const v = new THREE.Vector3();
  const isTouch = () => typeof touch === 'function' ? touch() : touch;
  const play = n => sfx && sfx[n] && sfx[n]();

  function person(data, x, z, yaw) {
    const p = makePerson(data), kids = [...p.g.children];
    p.legs = kids.filter(o => Math.abs(o.position.y - .78) < .01); p.arms = kids.filter(o => Math.abs(o.position.y - 1.28) < .01);
    // 材質各自複製，發亮時才不會連累別人
    const seen = new Map(); p.g.traverse(o => { if (o.isMesh) { if (!seen.has(o.material)) seen.set(o.material, o.material.clone()); o.material = seen.get(o.material); } });
    p.mats = [...seen.values()]; if (data.name || data.look) wear(p, data.name, { own: true, puppet: true, look: data.look, seed: data.seed }); p.g.position.set(x, 0, z); p.g.rotation.y = yaw; S.root.add(p.g); return p;
  }
  function el(cls, parent, html = '', tag = 'div') { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; parent.append(e); return e; }
  function say(who, text, sec = 2.2) { S.bubble.textContent = ''; el('duel-who', S.bubble, '', 'b').textContent = who; S.bubble.append(text); S.bubble.classList.add('on'); S.sayT = sec; }
  const foeSay = (k, sec) => say(S.foe.name, pick(S.k[k]), sec);
  function big(text, kind = '') { const e = S.big; e.textContent = text; e.className = 'duel-big ' + kind; void e.offsetWidth; e.classList.add('pop'); S.bigT = .8; }
  function burst(n, cls, x, y) { for (let i = 0; i < n; i++) { const s = el('duel-spark ' + cls, S.ui), a = Math.random() * TAU, d = rand(50, 130); s.style.cssText = `left:${x}%;top:${y}%;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`; S.sparks.push({ e: s, t: .6 }); } }

  function start(o) {
    if (o.heat >= 60) loadPerson('員警').catch(() => 0); // 等一下會來勸架，先載好
    stop();
    const foe = o.foe, k = FOES[foe.name] || OTHER, at = o.at || { x: 0, z: 9.5 }, level = clamp(o.level || 0, 0, 1);
    S = {
      o, foe, k, at, level, copAt: rand(14, 40), t: 0, ft: 0, phase: 'teach', pt: 0, grit: 100, face: 100, umb: !!o.umbrella, heat: o.heat || 0,
      st: 'idle', s: 0, dur: 1.2, atk: null, n: 0, hits: 0, calls: 0,
      down: {}, block: false, press: -9, good: false, guard: 1, tired: 0, stag: 0, sw: -1, cd: 0, clampN: 0,
      shake: 0, lean: 0, flinch: 0, sayT: 0, bigT: 0, sparks: [], result: null,
      saved: { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, order: cam.rotation.order },
      calm: matchMedia('(prefers-reduced-motion: reduce)').matches ? .15 : 1,
    };
    S.root = new THREE.Group(); scene.add(S.root);
    S.man = person(foe, at.x, at.z - .75, 0);
    S.hand = new THREE.Group(); S.hand.position.set(0, -.55, .02); S.hand.rotation.x = Math.PI / 2; S.man.arms[0].add(S.hand);
    S.weapon = k.make(); S.hand.add(S.weapon); S.weapon.traverse(q => q.isMesh && S.man.mats.push(q.material));
    { const me = S; me.man.ready && me.man.ready.then(M => { if (!M || S !== me) return; // 武器移到新模型的手掌
      M.root.traverse(q => q.isMesh && me.man.mats.push(q.material)); const p = n => me.man.g.worldToLocal(M.bones[n].getWorldPosition(new THREE.Vector3())); me.man.g.updateMatrixWorld(true);
      const a = p('upperarm_r'), b = p('lowerarm_r'), c = p('hand_r'), d = p('middle_01_r'); me.man.arms[0].position.copy(a); me.hand.position.set(-(a.distanceTo(b) + b.distanceTo(c)) * .1, -(a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(d) * .8), .02); }); }
    S.dizzy = makeDizzy(); S.root.add(S.dizzy.g);
    if (o.helper) { S.mate = person(o.helper.look ? { ...o.helper.look, look: o.helper.look, seed: o.helper.seed } : { shirt: 0x6b57a8, pants: 0x33363c, hair: 0x1b1512 }, at.x + 1.25, at.z - 1, -.5); }
    // 第一人稱的手與傢伙
    S.fp = new THREE.Group(); cam.add(S.fp);
    S.tool = S.umb ? umbrella() : crowbar(); S.fp.add(S.tool);
    const skin = M(0xe3ab82, .8); mesh(rbox(.085, .095, .085, .03), skin, 0, .015, 0, S.tool); for (let i = 0; i < 3; i++) mesh(rbox(.03, .027, .1, .012), skin, -.03, -.012 + i * .03, .008, S.tool);
    mesh(rbox(.075, .075, .34, .03), M(0x1556a6, .9), .05, -.08, .2, S.tool).rotation.set(.45, .3, 0);
    S.tool.traverse(q => { if (q.isMesh) { q.castShadow = q.receiveShadow = false; } });

    const ui = S.ui = el('duel' + (isTouch() ? ' duel-touch' : ''), document.body);
    const side = (cls, name, label, weapon) => { const d = el('duel-side ' + cls, S.top); const h = el('duel-name', d); el('', h, '', 'b').textContent = name; el('', h, label, 'span'); const bar = el('duel-bar', d, '<i></i>').firstChild; el('duel-weapon', d).textContent = weapon; return bar; };
    S.top = el('duel-top', ui);
    S.faceBar = side('me', '你', '面子', S.umb ? '雨傘（拿錯了）' : '物理學聖劍');
    S.gritBar = side('them', foe.name, '堅持', k.w);
    S.bubble = el('duel-bubble', ui); S.big = el('duel-big', ui); S.cue = el('duel-cue', ui); S.flash = el('duel-flash', ui);
    S.tip = el('duel-tip', ui);
    S.tip.textContent = isTouch() ? '看到「擋！」再按格擋就是完美格擋（兩次按要隔半秒），暈了就「揮擊」！' : '看到「擋！」再按右鍵／空白鍵是完美格擋（兩次按要隔半秒），暈了按左鍵／E 敲下去！';
    const g = el('duel-guard', ui, '<span>手勁</span><i><b></b></i>'); S.guardBox = g; S.guardBar = g.querySelector('b');
    if (isTouch()) for (const [name, label] of [['block', '格擋'], ['swing', '揮擊']]) {
      const b = el('duel-btn duel-' + name, ui, ic(name === 'block' ? 'shield' : 'swing') + label, 'button'); b.type = 'button'; S['b_' + name] = b;
      b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch {} input(name, true); };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = e => { e.stopPropagation(); input(name, false); };
    }
    else el('duel-keys', ui, '<span><kbd>左鍵</kbd><kbd>E</kbd>揮擊</span><span><kbd>右鍵</kbd><kbd>空白鍵</kbd>格擋</span>');
    document.body.dataset.duel = '1';

    // 鍵盤滑鼠：用捕捉階段攔下來，遊戲本體收不到
    const L = S.listen = [], on = (type, fn) => { addEventListener(type, fn, true); L.push([type, fn]); };
    const keyOf = e => e.code === 'KeyE' ? 'swing' : e.code === 'Space' ? 'block' : null;
    on('keydown', e => { if (e.code === 'Escape' || /^F\d/.test(e.code) || e.ctrlKey || e.metaKey) return; e.stopPropagation(); const a = keyOf(e); if (a) { e.preventDefault(); if (!e.repeat) input(a, true); } });
    on('keyup', e => { const a = keyOf(e); if (a) { e.preventDefault(); input(a, false); } });
    const btn = e => e.button === 0 ? 'swing' : e.button === 2 ? 'block' : null, mine = e => e.target.closest && e.target.closest('.duel-btn');
    on('pointerdown', e => { if (!mine(e)) e.stopPropagation(); });
    on('mousedown', e => { if (mine(e)) return; e.stopPropagation(); e.preventDefault(); const a = btn(e); if (a) input(a, true); });
    on('mouseup', e => { const a = btn(e); if (a && !mine(e)) input(a, false); });
    on('contextmenu', e => { e.preventDefault(); e.stopPropagation(); });
    on('blur', () => { input('block', false); input('swing', false); });

    const who = o.helper ? o.helper.name : '';
    if (S.umb) say(who || '旁邊的人', '老闆！聖劍來了！……欸，這是雨傘。', 2.8); else foeSay('open', 2.8);
    camera(0); pose(0);
  }

  function stop() {
    if (!S) return;
    for (const [type, fn] of S.listen || []) removeEventListener(type, fn, true);
    S.ui.remove(); delete document.body.dataset.duel;
    const geo = new Set(), mat = new Set();
    for (const r of [S.root, S.fp]) { r.traverse(q => { if (q.isMesh) { geo.add(q.geometry); mat.add(q.material); } }); r.removeFromParent(); }
    geo.forEach(g => g.dispose()); mat.forEach(m => m.dispose());
    cam.rotation.order = S.saved.order; cam.position.copy(S.saved.p); cam.quaternion.copy(S.saved.q); cam.fov = S.saved.fov; cam.updateProjectionMatrix();
    S = null;
  }

  // ---- 玩家操作 ----
  function input(name, down) {
    if (!S) return;
    const was = !!S.down[name]; S.down[name] = down;
    const b = S['b_' + name]; if (b) b.classList.toggle('held', down);
    if (name === 'block') {
      if (down && !was && S.tired <= 0 && S.stag <= 0 && S.st !== 'clamp') {
        // 連點格擋的不算「完美」：兩次之間要隔一下
        S.good = S.t - S.press > .55; S.press = S.t; S.sw = -1; play('click');
      }
      return;
    }
    if (!down || was || S.phase !== 'fight') return;
    if (S.st === 'clamp') { S.clampN++; S.shake = .5; play('clank'); return; }
    if (S.cd > 0 || S.stag > 0) return;
    S.sw = 0; S.cd = S.umb ? .42 : .36; play('whoosh');
  }

  function hurtFoe(d) { S.grit = Math.max(0, S.grit - d); S.flinch = 1; if (S.grit <= 0) finish('win'); }
  function hurtMe(d) { S.face = Math.max(0, S.face - d); if (S.face <= 0) finish('lose'); }
  const opening = () => S.st === 'stun' || S.st === 'phone' || S.st === 'slip' || S.st === 'eat';
  function to(st, dur) { S.st = st; S.s = 0; S.dur = dur; if (st !== 'wind') S.atk = null; if (st === 'stun' || st === 'slip' || st === 'phone' || st === 'eat') S.hits = 0; }
  const idle = (k = 1) => to('idle', rand(...S.k.idle) * lerp(1, .75, S.level) * k);
  const stunTime = () => rand(1.3, 1.75) * lerp(1, .85, S.level);

  function swingHit() {
    if (opening()) {
      S.hits++; const d = S.umb ? 4.5 : 6;
      if (S.st === 'eat') { to('stun', .9); S.hits = 1; }
      play('clang'); big('噹！', 'yellow'); burst(6, 'star', 50, 38); S.shake = .45; hurtFoe(d);
      if (S.st !== 'end') { if (S.hits === 1 || Math.random() < .3) foeSay('ouch', 1.6); if (S.hits >= 4) idle(.8); }
    } else if (S.st === 'strike') { big('揮空', 'gray'); S.stag = .3; }
    else if (S.st === 'recover' && Math.random() < .35) { play('clang'); big('敲到一點', 'yellow'); hurtFoe(4); }
    else if (Math.random() < .12) { play('clang'); big('噹', 'yellow'); hurtFoe(3); }
    else {
      play('clank'); big('被擋開', 'gray'); S.stag = .6; S.shake = .35;
      if (S.k.sp === 'clamp' && S.st !== 'wind' && Math.random() < .4) grabBar();
    }
  }
  function grabBar() { to('clamp', 2.4); S.clampN = 0; S.sw = -1; S.stag = 0; S.block = false; play('snap'); say(S.foe.name, pick(S.k.clamp), 2); }

  function attack() {
    const k = S.k, r = Math.random(), feint = S.n > 1 && r < Math.max(0, S.level - .35) * .4;
    S.n++;
    const a = { feint, thrown: !feint && k.sp === 'throw' && S.n > 1 && Math.random() < .28, clamp: !feint && k.sp === 'clamp' && S.n > 1 && Math.random() < .3,
      call: k.sp === 'phone' && S.n > 1 && S.calls < 2 && Math.random() < (S.calls ? .2 : .4), side: Math.random() < .5 ? -1 : 1, move: pick(k.moves) };
    to('wind', k.wind * lerp(1, .8, S.level)); S.atk = a; play('creak');
    if (a.thrown) say(S.foe.name, k.throwLine, 1.2); else if (Math.random() < .3) say(S.foe.name, a.move + '！', 1);
  }

  function resolve() {
    const a = S.atk, k = S.k, lead = S.dur - lerp(.14, .22, S.level) + (S.umb ? .2 : 0);
    const impact = S.t - (S.s - S.dur), perfect = S.good && S.press >= impact - lead && S.tired <= 0 && S.stag <= 0;
    S.good = false;
    if (a.thrown) { S.fly = { t: 0, back: perfect }; S.weapon.visible = false; }
    if (perfect) {
      play('parry'); big('擋得漂亮', 'blue'); burst(8, 'star', 50, 44); S.shake = .3;
      if (k.sp === 'slip' && Math.random() < .4) { to('slip', 2.2); play('boing'); foeSay('slip', 1.8); }
      else { to('stun', stunTime() + (a.thrown ? .25 : 0)); play('boing'); }
      return;
    }
    const held = S.block && S.tired <= 0;
    if (held) { play('clank'); big('擋住了', 'gray'); S.shake = .4; S.guard = Math.max(0, S.guard - .25); to('recover', .55); hurtMe(k.dmg * .38); return; }
    if (a.clamp) { grabBar(); hurtMe(k.dmg * .5); return; }
    play(k.make === slipper ? 'slap' : 'bang'); play('boing'); big(k.make === slipper ? '啪！' : '咚！', 'red'); burst(10, 'star', 50, 52); S.shake = 1; S.lean = a.side; S.flash.classList.remove('on'); void S.flash.offsetWidth; S.flash.classList.add('on');
    foeSay('hit', 1.6); to('recover', .7); hurtMe(Math.min(45, k.dmg * (.95 + S.level * .25)));
    if (k.sp === 'slip' && S.st !== 'end' && Math.random() < .15) { to('slip', 1.6); foeSay('slip', 1.6); }
  }

  function finish(result) {
    if (!S || S.phase === 'end') return;
    S.result = result; S.phase = 'end'; S.pt = 0; S.st = 'end'; S.fly = null; S.sw = -1; S.weapon.visible = true; S.block = false; S.cue.className = 'duel-cue'; S.tip.textContent = '';
    if (result === 'win') { play('fanfare'); big('以德服人', 'yellow'); foeSay('lose', 3); burst(16, 'star', 50, 35); }
    else if (result === 'lose') { play('sad'); big('理虧了', 'red'); foeSay('win', 3); }
    else { play('good'); big('平手', 'blue'); if (S.cop) say('員警', '兩位，講道理可以，不要用工具講。', 3); else say(S.foe.name, '今天先講到這，大家都有道理。', 3); }
    S.ui.classList.add('over');
  }

  // ---- 每幀 ----
  function tick(dt) {
    if (!S) return;
    S.t += dt; S.pt += dt; S.cd = Math.max(0, S.cd - dt); S.stag = Math.max(0, S.stag - dt);
    if (S.sayT > 0 && (S.sayT -= dt) <= 0) S.bubble.classList.remove('on');
    if (S.bigT > 0 && (S.bigT -= dt) <= 0 && S.phase !== 'end') S.big.className = 'duel-big';
    for (let i = S.sparks.length - 1; i >= 0; i--) if ((S.sparks[i].t -= dt) <= 0) { S.sparks[i].e.remove(); S.sparks.splice(i, 1); }
    // 手勁
    S.block = !!S.down.block && S.tired <= 0 && S.stag <= 0 && S.st !== 'clamp' && !(S.sw >= 0 && S.sw < .22) && S.phase !== 'end';
    if (S.tired > 0) { S.tired -= dt; if (S.tired <= 0) S.guard = .7; }
    else if (S.block && S.phase === 'fight') { S.guard -= dt * .42; if (S.guard <= 0) { S.guard = 0; S.tired = 1.5; big('手痠了', 'gray'); play('sad'); } }
    else S.guard = Math.min(1, S.guard + dt * .5);

    if (S.phase === 'teach') { if (S.pt >= 3) { S.phase = 'count'; S.pt = 0; S.count = 0; } }
    else if (S.phase === 'count') {
      const n = Math.floor(S.pt / .55) + 1;
      if (n !== S.count && n <= 4) { S.count = n; big(['三', '二', '一', '講道理！'][n - 1], n < 4 ? 'yellow' : 'red'); play(n < 4 ? 'ding' : 'whistle'); }
      if (S.pt >= 1.75) { S.phase = 'fight'; S.pt = 0; to('idle', .7); }
    } else if (S.phase === 'fight') fight(dt);
    else if (S.phase === 'police') { if (S.pt > 1.6) finish('draw'); }
    else if (S.phase === 'end' && S.pt > 3) { const r = S.result, cb = S.o.onEnd; stop(); cb && cb(r); return; }
    if (S.sw >= 0) { const b = S.sw; S.sw += dt; if (b < .12 && S.sw >= .12 && S.phase === 'fight') swingHit(); if (S.sw > .34) S.sw = -1; }
    pose(dt); camera(dt); hud();
  }

  function fight(dt) {
    S.ft += dt; S.s += dt;
    const k = S.k;
    if (S.ft > 6 && S.tip.textContent) S.tip.textContent = '';
    if (S.heat >= 60 && S.ft > S.copAt) {
      S.phase = 'police'; S.pt = 0; S.st = 'end'; S.cue.className = 'duel-cue'; S.fly = null; S.weapon.visible = true;
      S.cop = person({ name: '員警', shirt: 0x2b3f78, pants: 0x1a2138, hair: 0x15151a, hat: 0x1d2c5c, tie: 0xffd83a }, S.at.x + 2.4, S.at.z - .3, -Math.PI / 2);
      play('whistle'); say('員警', '嗶——！停停停！', 1.6); return;
    }
    if (S.ft >= MAX_T) { const a = S.face / 100, b = S.grit / 100; return finish(Math.abs(a - b) < .05 ? 'draw' : a > b ? 'win' : 'lose'); }
    if (S.st === 'idle') {
      if (S.s >= S.dur) {
        if (k.sp === 'eat' && S.grit < 85 && S.n > 1 && !S.ate && Math.random() < .45) { S.ate = 1; to('eat', 1.4); foeSay('eat', 1.4); play('rustle'); }
        else { S.ate = 0; attack(); }
      }
    } else if (S.st === 'wind') {
      const a = S.atk;
      if (a.feint && S.s >= S.dur * .55) { say(S.foe.name, pick(['騙你的～', '緊張喔？']), 1); idle(.45); }
      else if (a.call && S.s >= S.dur * .5) { S.calls++; to('phone', 2.1); foeSay('phone', 2); play('alarm'); big('有破綻！', 'yellow'); }
      else if (S.s >= S.dur + .07) resolve();
    } else if (S.st === 'recover') { if (S.s >= S.dur) idle(); }
    else if (opening()) {
      if (S.s >= S.dur) { if (S.st === 'eat') { S.grit = Math.min(100, S.grit + 9); big('回復堅持', 'gray'); play('good'); } idle(.7); }
    } else if (S.st === 'clamp') {
      if (S.clampN >= 5) { play('boing'); big('掙脫！', 'blue'); idle(.6); }
      else if (S.s >= S.dur) { play('slap'); big('被甩開', 'red'); S.shake = .8; foeSay('hit', 1.6); to('recover', .7); hurtMe(k.dmg * .6); }
    }
  }

  // ---- 動作 ----
  function pose(dt) {
    const m = S.man, a = S.atk, t = S.t, arm = m.arms[0], other = m.arms[1], home = S.at.z - .75;
    let ax = -.45, az = -.25, ox = 0, lean = 0, z = home, x = S.at.x, y = 0, spin = 0, ry = 0, glow = 0, hot = false, dizzy = false;
    const sway = Math.sin(t * 3) * .03;
    if (S.st === 'idle') { x += sway * 2; ax += Math.sin(t * 4) * .08; }
    else if (S.st === 'wind') {
      const k = clamp(S.s / (S.dur * .55), 0, 1), e = k * (2 - k);
      ax = lerp(-.45, -2.75, e); az = lerp(-.25, -.45, e); lean = -.17 * e; ox = -.5 * e;
      if (S.k.make === fish) { az += Math.sin(S.s * 17) * .55; x += Math.sin(S.s * 13) * .06; }
      x += Math.sin(t * 45) * .008;
      hot = S.s > lerp(.14, .22, S.level); glow = .1 + .08 * Math.sin(t * 30) + (S.s > S.dur - .2 ? .16 : 0);
    } else if (S.st === 'recover') { const e = clamp(1 - S.s / .5, 0, 1); ax = lerp(-.45, -.75, e); lean = .3 * e; z = home + .55 * e; if (a) az += a.side * .5; }
    else if (S.st === 'stun') { dizzy = true; ax = -.1 + Math.sin(t * 7) * .15; az = -.35; other.rotation.z = .5 + Math.sin(t * 6) * .2; lean = Math.sin(t * 4.5) * .09; x += Math.sin(t * 3.2) * .09; ry = Math.sin(t * 2.6) * .25; }
    else if (S.st === 'phone') { ox = -2.2; ry = .45; ax = -.15; }
    else if (S.st === 'eat') { ax = -1.95 + Math.sin(t * 14) * .08; az = .55; lean = .05; }
    else if (S.st === 'slip') { dizzy = true; const e = Math.sin(clamp(S.s / S.dur, 0, 1) * Math.PI); lean = .75 * e; ax = -.9; ox = -.9 * e; y = -.1 * e; }
    else if (S.st === 'clamp') { ax = -1.5 + Math.sin(t * 24) * .08 + (S.clampN % 2) * .12; az = .12; z = home + .25; lean = -.08; }
    if (S.phase === 'end') {
      const k = clamp(S.pt / .5, 0, 1);
      if (S.result === 'win') { y = -.62 * k; dizzy = true; ax = lerp(-.45, .35, k); az = -.5; other.rotation.z = .6; spin = k; ry = Math.sin(S.pt * 3.5) * .5; lean = -.1 * k + Math.sin(t * 5) * .08; z = home - .05; }
      else if (S.result === 'lose') { // 探頭過來說教
        z = lerp(home, S.at.z - .02, k); x = S.at.x + .08; lean = .52 * k; ax = -.6; ox = -1.3 + Math.sin(t * 6) * .25; y = -.12 * k; }
      else { ax = -.2; az = -.3; }
    }
    S.flinch = Math.max(0, S.flinch - dt * 4);
    lean -= S.flinch * .22;
    arm.rotation.set(ax, 0, az); other.rotation.x = ox; if (S.st !== 'stun' && !(S.phase === 'end' && S.result === 'win')) other.rotation.z = .1;
    m.g.position.set(x, y, z); m.g.rotation.set(lean, ry, Math.sin(t * 3.7) * (dizzy ? .07 : 0));
    m.legs.forEach((l, i) => l.rotation.set(-1.5 * spin, 0, (i ? 1 : -1) * .25 * spin));
    m.head.rotation.set(0, 0, dizzy ? Math.sin(t * 8) * .22 : Math.sin(t * 1.5) * .04);
    m.mouth.scale.y = S.sayT > 0 ? 1 + Math.abs(Math.sin(t * 16)) * 2.6 : dizzy ? 2.2 : 1;
    for (const q of m.mats) { q.emissive.setHex(glow ? (hot ? 0xff7a10 : 0xffc400) : 0); q.emissiveIntensity = glow; }
    m.g.updateMatrixWorld(true); m.puppet && m.puppet(t);
    S.dizzy.g.visible = dizzy || S.flinch > .3;
    m.head.getWorldPosition(v); S.dizzy.g.position.set(v.x, v.y + .3, v.z); S.dizzy.tick(t);
    // 飛出去的拖鞋
    if (S.fly) {
      const f = S.fly; f.t += dt;
      if (!f.mesh) { f.mesh = slipper(); f.mesh.scale.setScalar(1.3); S.root.add(f.mesh); }
      const out = clamp(f.t / .22, 0, 1), back = f.back ? clamp((f.t - .22) / .28, 0, 1) : 0, p = out - back;
      f.mesh.position.set(S.at.x - .3 * (1 - out), lerp(1.55, 1.5, p) + Math.sin(out * Math.PI) * .12, lerp(home + .2, S.at.z + .5, p)); f.mesh.rotation.set(t * 17, t * 9, 0);
      if (f.t > (f.back ? .5 : .24)) { S.root.remove(f.mesh); f.mesh.traverse(q => { if (q.isMesh) { q.geometry.dispose(); q.material.dispose(); } }); S.fly = null; if (f.back) { play('slap'); S.flinch = 1; } }
    } else S.weapon.visible = S.st !== 'slip' || S.s > S.dur * .8;
    // 石斑哥的魚掉地上
    if (S.st === 'slip' && !S.weapon.visible) { if (!S.drop) { S.drop = fish(); S.root.add(S.drop); } S.drop.visible = true; S.drop.position.set(S.at.x - .45, .1 + Math.abs(Math.sin(t * 9)) * .22, S.at.z - .15); S.drop.rotation.set(0, 0, Math.PI / 2 + Math.sin(t * 9) * .4); }
    else if (S.drop) S.drop.visible = false;
    if (S.mate) { const h = S.mate, win = S.result === 'win'; h.arms.forEach((q, i) => q.rotation.x = win ? -2.8 + Math.sin(t * 9 + i) * .3 : i ? -.9 + Math.sin(t * 5) * .35 : 0); h.g.position.y = win ? Math.abs(Math.sin(t * 7)) * .12 : 0; }
    if (S.cop) { const k = clamp(S.pt / 1.3, 0, 1), c = S.cop; c.g.position.x = lerp(S.at.x + 2.4, S.at.x + .8, S.phase === 'end' ? 1 : k); c.g.rotation.y = lerp(-Math.PI / 2, -.25, clamp((k - .7) / .3, 0, 1)); c.legs.forEach((l, i) => l.rotation.x = k < 1 && S.phase !== 'end' ? Math.sin(t * 11) * .6 * (i ? -1 : 1) : 0); c.arms[1].rotation.x = -2.3; }

    // 手上的傢伙
    const fp = S.fp, tool = S.tool, tan = Math.tan(cam.fov / 114.6), hw = .62 * tan * cam.aspect;
    let px = Math.min(.38, hw * (cam.aspect < 1 ? .92 : .74)), py = -.62 * tan * (isTouch() ? .6 : .78), pz = -.62, rx = -.25, ryy = 0, rz = .24;
    py += Math.sin(t * 2.4) * .006;
    if (S.sw >= 0) { const k = S.sw < .12 ? S.sw / .12 : 1 - (S.sw - .12) / .22, e = clamp(k, 0, 1); px = lerp(px, -.02, e); py = lerp(py, py + .06, e); pz = lerp(pz, -.78, e); rx = lerp(rx, -1.25, e); rz = lerp(rz, 1.05, e); }
    else if (S.block) { px = Math.min(.2, hw * .5); py += .05; rz = 1.35; rx = -.1; pz = -.6; }
    else if (S.stag > 0) { px += .08; py -= .08; rz = -.3; rx = .35; }
    if (S.tired > 0) { py -= .12; rz = -.5; }
    if (S.st === 'clamp') { px = .05 + Math.sin(t * 30) * .025 + (S.clampN % 2) * .03; py += .08; pz = -.8; rx = -.9; rz = .8; }
    if (S.phase === 'end') { if (S.result === 'win') { px = Math.min(.24, hw * .5); py += .12; rz = .05; rx = -.2; ryy = Math.sin(t * 6) * .3; } }
    tool.visible = !(S.phase === 'end' && S.result === 'lose');
    tool.position.set(px, py, pz); tool.rotation.set(rx, ryy, rz); tool.scale.setScalar(cam.aspect < 1 ? .52 : .66);
    if (S.umb) { const op = S.block; tool.userData.open.visible = op; tool.userData.shut.visible = !op; if (op) { tool.rotation.set(-1.15, 0, .2); tool.position.set(px, py - .02, -.74); } }
    fp.updateMatrixWorld(true);
  }

  function camera(dt) {
    const portrait = cam.aspect < 1, fov = portrait ? 74 : 64;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    S.shake = Math.max(0, S.shake - dt * 2.6); S.lean *= Math.max(0, 1 - dt * 5);
    const sh = S.shake * S.shake * .07 * S.calm, t = S.t;
    let x = S.at.x + Math.sin(t * 61) * sh, y = 1.6 + Math.sin(t * 47) * sh + Math.sin(t * 2.1) * .006 * S.calm, z = S.at.z + 1.45, pitch = -.09, yaw = 0, roll = S.lean * .09 * S.calm + Math.sin(t * 53) * sh * .5;
    if (S.phase === 'end' && S.result === 'lose') { // 一屁股坐下，仰頭看天
      const k = clamp(S.pt / .8, 0, 1), e = k * k * (3 - 2 * k);
      y = lerp(y, .55, e); z = lerp(z, S.at.z + 1.55, e); pitch = lerp(pitch, portrait ? .55 : .62, e); roll = e * .28 * S.calm + Math.sin(t * 2.5) * .06 * e * S.calm;
    }
    cam.position.set(x, y, z); cam.rotation.order = 'YXZ'; cam.rotation.set(pitch, yaw, roll); cam.updateMatrixWorld();
  }

  let lastHud = '';
  function hud() {
    const face = Math.ceil(S.face), grit = Math.ceil(S.grit);
    S.faceBar.style.width = face + '%'; S.gritBar.style.width = grit + '%';
    S.guardBar.style.width = Math.round(S.guard * 100) + '%'; S.guardBox.classList.toggle('show', S.phase === 'fight' && (S.guard < .98 || S.tired > 0)); S.guardBox.classList.toggle('tired', S.tired > 0);
    // 頭上的提示
    let cue = '', text = '';
    if (S.phase === 'fight') {
      if (S.st === 'wind') { const hot = S.s > lerp(.14, .22, S.level); cue = hot ? 'go' : 'warn'; text = hot ? '擋！' : '！'; }
      else if (opening()) { cue = 'hit'; text = '敲！'; }
      else if (S.st === 'clamp') { cue = 'go mash'; text = `連按揮擊！ ${Math.min(5, S.clampN)}／5`; }
    }
    if (cue + text !== lastHud || !S.cue.textContent !== !text) { lastHud = cue + text; S.cue.className = 'duel-cue ' + cue; S.cue.textContent = text; }
    if (!text) return;
    S.man.head.getWorldPosition(v); v.y += .5; v.project(cam); S.topPad = S.top.offsetHeight + (innerHeight < 500 ? 40 : 112);
    S.cue.style.left = (S.st === 'clamp' ? 50 : clamp((v.x + 1) / 2 * 100, 22, 78)) + '%'; S.cue.style.top = Math.max(S.topPad, (1 - v.y) / 2 * innerHeight) + 'px';
  }

  return {
    start, stop, tick, input,
    get active() { return !!S; },
    // 給測試看的狀態
    get state() { return S && { phase: S.phase, st: S.st, s: S.s, dur: S.dur, ft: S.ft, t: S.t, face: S.face, grit: S.grit, n: S.n, result: S.result, stag: S.stag, hits: S.hits, clampN: S.clampN, tired: S.tired, copAt: S.copAt }; },
  };
}
