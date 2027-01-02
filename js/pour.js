// 加液體的小步驟：按住倒水、指到綠線放開；倒過頭噴出來，按住擦乾淨再倒。名稱可換，以後機車加機油也用這個
const SPEED = .3, LOW = .68, HIGH = .88, WIPE = 1.1; // 每秒倒多少、綠色區、擦乾淨要幾秒
export function makePour({ sfx, toast, onDone, onSpill, name = '冷卻水' }) { // 名稱用 rename 換（機車加的是機油）
  const el = document.createElement('div'); el.id = 'pour'; el.hidden = true;
  el.innerHTML = `<div class="jug" role="meter" aria-label="${name}" aria-valuemin="0" aria-valuemax="100"><i class="over"></i><i class="ok"></i><b></b></div><span>${name}</span>`;
  const splat = document.createElement('div'); splat.id = 'splat'; splat.hidden = true; splat.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
  document.body.append(splat, el);
  const jug = el.firstChild, water = jug.querySelector('b');
  jug.querySelector('.ok').style.cssText = `bottom:${LOW * 100}%;height:${(HIGH - LOW) * 100}%`; jug.querySelector('.over').style.height = (1 - HIGH) * 100 + '%';
  let level = 0, mess = 0, hold = false, on = false, tick = 0, key = null;
  const draw = () => { water.style.height = level * 100 + '%'; jug.setAttribute('aria-valuenow', Math.round(level * 100)); splat.hidden = !(on && mess > 0); splat.style.opacity = mess; };
  const api = {
    rename(n) { if (n !== name) { name = n; el.lastChild.textContent = n; jug.setAttribute('aria-label', n); } },
    get on() { return on; }, get level() { return level; }, get mess() { return mess; },
    label: () => mess > 0 ? '按住擦乾淨' : `按住倒${name}`,
    // k：現在是哪一台車。換車就從空的開始
    show(v, k) { if (v && k !== key) { key = k; level = mess = 0; } if (v !== on) { on = v; hold = false; el.hidden = !v; document.body.classList.toggle('pouring', v); draw(); } },
    press() { if (on) hold = true; },
    release() {
      if (!hold) return; hold = false; if (!on || mess > 0) return;
      if (level >= LOW) { sfx.good(); toast(level > HIGH - .06 ? `${name}加好了，剛剛好滿到你手心冒汗` : `${name}加好了`); level = 0; key = null; api.show(false); onDone(); } else if (level > .02) toast('還不到綠線，再倒一點', 1.6);
    },
    tick(dt) {
      if (!on || !hold) return;
      if (mess > 0) { mess = Math.max(0, mess - dt / WIPE); if ((tick -= dt) < 0) { tick = .18; sfx.rustle(); } if (!mess) { hold = false; toast('擦乾淨了，這次手穩一點'); } return draw(); }
      level = Math.min(1, level + dt * SPEED); if ((tick -= dt) < 0) { tick = .22; sfx.pour(); }
      if (level > HIGH) { mess = 1; hold = false; level = .25; sfx.splash(); onSpill(); toast(`噗啾——！${name}噴得你滿臉都是。先擦乾淨`, 3.5); }
      draw();
    },
  };
  return api;
}
