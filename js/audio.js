// 全部音效都用程式合成，不需要素材檔
let ac, master, eng, musicOn = false, timer, muted = false;
export function init() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
}
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : .5; return muted; }
function tone(f, d, type = 'square', v = .15, f2 = f, at = 0) {
  if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(master); o.start(t); o.stop(t + d);
}
let nb;
function noise(d, v = .2, freq = 1500, q = 1, at = 0) {
  if (!ac) return;
  if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + d);
}
export const sfx = {
  click: () => tone(700, .04, 'square', .06),
  ratchet: () => { noise(.03, .25, 3200, 3); tone(1800, .02, 'square', .04); },
  pitch: g => tone(240 * 2 ** (g * 1.6), .07, 'triangle', .12),
  gun: () => { noise(.05, .22, 900, 2); tone(140, .05, 'sawtooth', .12); },
  pop: () => { tone(1300, .08, 'triangle', .2, 2400); noise(.03, .1, 4000); },
  good: () => { tone(880, .1, 'triangle', .22); tone(1320, .16, 'triangle', .22, 1320, .08); },
  snap: () => { noise(.12, .5, 2200, 1); tone(300, .2, 'sawtooth', .15, 60); },
  clank: () => { tone(420, .25, 'triangle', .25, 380); tone(1130, .18, 'sine', .15); noise(.05, .3, 2500); },
  hood: () => { noise(.25, .3, 400, 1); tone(120, .2, 'sine', .3, 70); },
  lift: () => { noise(1.4, .1, 300, 2); tone(70, 1.4, 'sawtooth', .07, 95); },
  crash: () => { noise(.5, .8, 700, .6); tone(90, .3, 'square', .2, 40); },
  horn: () => { tone(420, .35, 'sawtooth', .1); tone(530, .35, 'sawtooth', .1); },
  splash: () => { for (let i = 0; i < 5; i++) noise(.22, .16, 1100 + i % 3 * 500, .8, i * .16); tone(620, .1, 'sine', .08, 380, .5); },
  coin: () => { [988, 1319, 1568].forEach((f, i) => tone(f, .18, 'square', .08, f, i * .07)); },
  sad: () => { [330, 294, 247].forEach((f, i) => tone(f, .25, 'triangle', .2, f * .96, i * .2)); },
  meow: () => { tone(520, .2, 'sawtooth', .09, 880); tone(880, .3, 'sawtooth', .08, 440, .2); },
  chicken: () => { for (let i = 0; i < 4; i++) tone(700 + i * 90, .07, 'sawtooth', .09, 1100, i * .09); },
  bang: () => { noise(.18, .8, 260, .8); tone(80, .15, 'square', .2, 40); },
  hiss: () => noise(1.1, .2, 5000, .7),
  squeal: () => { tone(2100, .5, 'sawtooth', .05, 1700); tone(2140, .5, 'square', .03, 1750); },
  crank: () => { for (let i = 0; i < 5; i++) tone(75, .1, 'sawtooth', .2, 55, i * .15); },
  talk: () => { for (let i = 0; i < 5; i++) tone(170 + Math.random() * 170, .05, 'triangle', .1, 200, i * .06); },
  spray: () => { noise(.2, .14, 6000, .8); noise(.16, .06, 2600, 1.5); },
  bark: () => { for (const at of [0, .2]) { tone(520, .11, 'sawtooth', .2, 190, at); noise(.08, .25, 900, 2, at); } },
  whistle: () => { for (const [at, d] of [[0, .14], [.2, .5]]) for (let t = 0; t < d; t += .04) tone(t / .04 % 2 < 1 ? 2900 : 2650, .05, 'triangle', .09, 2800, at + t); },
  siren: () => { tone(600, .4, 'sawtooth', .08, 1350); tone(1350, .5, 'sawtooth', .08, 550, .4); },
  alarm: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 960 : 1280, .14, 'square', .08, i % 2 ? 940 : 1260, i * .15); },
  creak: () => { tone(95, .45, 'sawtooth', .09, 210); tone(101, .45, 'square', .04, 230); noise(.3, .08, 1600, 8, .1); },
  rustle: () => { for (let i = 0; i < 7; i++) noise(.07, .1 + Math.random() * .12, 1800 + Math.random() * 3500, 1.2, i * .06 + Math.random() * .03); },
  // 以德服人對決
  clang: () => { tone(1046, .55, 'triangle', .24); tone(1568, .45, 'sine', .14); tone(2637, .25, 'sine', .07); noise(.03, .18, 5000, 2); },
  whoosh: () => { noise(.16, .16, 900, 1.2); noise(.12, .12, 1900, 1.4, .05); },
  parry: () => { tone(1760, .3, 'triangle', .2); tone(2350, .35, 'sine', .14, 2350, .04); noise(.04, .25, 6000, 1); },
  boing: () => { tone(180, .18, 'sine', .25, 620); tone(620, .25, 'sine', .18, 240, .16); },
  slap: () => { noise(.07, .7, 1700, .8); tone(240, .08, 'square', .14, 90); },
  ding: () => { tone(1319, .25, 'triangle', .2); tone(2637, .15, 'sine', .06); },
  // 比賽
  beep: go => go ? tone(1240, .6, 'square', .13, 1240) : tone(620, .22, 'square', .11, 620),
  airgun: () => { for (let i = 0; i < 3; i++) { const at = i * .2; noise(.14, .3, 2600, 1.5, at); tone(190, .13, 'sawtooth', .13, 330, at); } },
  cheer: () => { for (let i = 0; i < 14; i++) { const at = i * .09 + Math.random() * .06; noise(.55, .09 + Math.random() * .07, 700 + Math.random() * 900, .9, at); } for (let i = 0; i < 5; i++) tone(600 + Math.random() * 500, .3, 'triangle', .035, 900 + Math.random() * 600, Math.random() * 1.1); },
  intro: () => { [[392, 0, .14], [523, .15, .14], [659, .3, .14], [784, .45, .3], [659, .8, .12], [784, .95, .55]].forEach(([f, at, d]) => { tone(f, d, 'sawtooth', .07, f, at); tone(f / 2, d, 'square', .05, f / 2, at); }); noise(.5, .12, 6000, .6, .95); },
  screech: k => screech(k),
  fanfare: () => { [[523, 0], [659, .1], [784, .2], [1047, .32]].forEach(([f, at], i) => tone(f, i === 3 ? .45 : .12, 'square', .09, f, at)); tone(784, .45, 'triangle', .14, 784, .32); },
};
// 輪胎尖叫：持續音，k 0~1
let sk = null;
export function screech(k) {
  if (!ac) return; const t = ac.currentTime;
  if (!sk) {
    if (!(k > 0)) return;
    const g = ac.createGain(), f = ac.createBiquadFilter(), w = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    g.gain.value = .0001; g.connect(master); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 3; f.connect(g); w.gain.value = .35; w.connect(f);
    const a = osc('sawtooth', w), b = osc('square', w); a.frequency.value = 870; b.frequency.value = 912; lfo.frequency.value = 17; depth.gain.value = 38; lfo.connect(depth); depth.connect(a.frequency); depth.connect(b.frequency); lfo.start();
    sk = { g, all: [a, b, lfo] };
  }
  sk.g.gain.setTargetAtTime(k > 0 ? Math.min(1, k) * .16 : .0001, t, .05);
  if (!(k > 0)) { const s = sk; sk = null; s.all.forEach(o => o.stop(t + .25)); setTimeout(() => s.g.disconnect(), 400); }
}
// 改裝排氣管的聲音：null | 'cannon' | 'twin' | 'whistle'
let exType = null, lastLoad = 0, popAt = 0;
export function exhaust(type) {
  type = type || null; if (type === exType) return; exType = type;
  if (eng) { engine(false); engine(true); }
}
function osc(type, to) { const o = ac.createOscillator(); o.type = type; o.connect(to); o.start(); return o; }
export function engine(on) {
  if (!ac) return;
  if (on && !eng) {
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = .0001; f.connect(g).connect(master);
    eng = { a: osc('sawtooth', f), b: osc('square', f), f, g, more: [], all: [] };
    // more：[振盪器, 相對引擎頻率的倍數]
    if (exType === 'cannon') eng.more = [[osc('sawtooth', f), .253], [osc('square', f), .502]];
    if (exType === 'twin') eng.more = [[osc('sawtooth', f), 1.018], [osc('square', f), .49]];
    if (exType === 'whistle') {
      const w = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain(); w.gain.value = .0001; w.connect(master);
      const o = osc('sine', w); lfo.frequency.value = 6.5; depth.gain.value = 45; lfo.connect(depth).connect(o.frequency); lfo.start();
      eng.w = { o, g: w }; eng.all.push(o, lfo);
    }
    eng.all.push(eng.a, eng.b, ...eng.more.map(m => m[0])); lastLoad = 0;
  } else if (!on && eng) { eng.all.forEach(o => o.stop()); eng.g.disconnect(); eng.w && eng.w.g.disconnect(); eng = null; }
}
export function rev(k, load, alive) {
  if (!eng) return; const f = 38 + k * 95, t = ac.currentTime, big = exType === 'cannon';
  eng.a.frequency.setTargetAtTime(f, t, .06); eng.b.frequency.setTargetAtTime(f / 2, t, .06);
  for (const [o, r] of eng.more) o.frequency.setTargetAtTime(f * r, t, .06);
  eng.f.frequency.setTargetAtTime((220 + k * 700 + load * 260) * (big ? .7 : exType === 'twin' ? 1.25 : 1), t, .08);
  eng.g.gain.setTargetAtTime(alive ? (.13 + load * .08) * (big ? 1.35 : exType === 'twin' ? .9 : 1) : .0001, t, .1);
  if (eng.w) { eng.w.o.frequency.setTargetAtTime(750 + k * 1500, t, .09); eng.w.g.gain.setTargetAtTime(alive ? .004 + k * k * .06 : .0001, t, .08); }
  // 大砲管：放開油門放炮，催下去偶爾也來一聲
  if (big && alive && t > popAt && k > .15 && (lastLoad > .5 && load < .1 || load > .5 && Math.random() < .012)) {
    popAt = t + .5; for (let i = 0; i < 3; i++) { const at = i * .09 + Math.random() * .04; noise(.08, .55 - i * .12, 220, .9, at); tone(95, .08, 'square', .14, 45, at); }
  }
  lastLoad = load;
}
// 收音機：簡單的五聲音階小曲
const TUNE = [0, 2, 4, 7, 4, 2, 0, -3, 0, 4, 7, 9, 7, 4, 2, 2, 9, 7, 4, 7, 9, 12, 9, 7, 4, 2, 4, 7, 2, -1, 0, 0];
export function radio() {
  musicOn = !musicOn; clearInterval(timer); let i = 0;
  if (musicOn) timer = setInterval(() => {
    if (document.hidden) return;
    const n = TUNE[i % TUNE.length];
    if (i % 16 !== 15) tone(392 * 2 ** (n / 12), .3, 'triangle', .07);
    if (i % 2 === 0) tone([98, 131, 147, 98][(i >> 3) % 4], .2, 'triangle', .11); else noise(.03, .04, 7000);
    i++;
  }, 230);
  return musicOn;
}
