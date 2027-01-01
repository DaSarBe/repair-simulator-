// 存檔保命：重新開始前先留一份、可以救回來；手機每隔 7 遊戲天提醒一次備份
const q = s => document.querySelector(s), get = k => { try { return localStorage.getItem(k); } catch { return null; } }, set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const parse = t => { try { const d = JSON.parse(t); return d && d.v === 2 && d.inv && d.market ? d : null; } catch { return null; } };
export function titleKeeper(key, touch) {
  const OLD = key + '-old', REMIND = key + '-remind';
  let hinted = null;
  const api = {
    onRescue: null,
    // 請瀏覽器不要自己清掉（不一定會答應）
    persist() { try { navigator.storage?.persist?.().catch(() => {}); } catch {} },
    // 剛開張、什麼都還沒做的進度不要蓋掉舊的備份
    stash(had) { const t = get(key); if (t && had && (had.day > 1 || had.served > 0 || !get(OLD))) set(OLD, t); },
    reminded(had) { if (had) set(REMIND, had.day); q('#bhint').hidden = true; },
    show(had) {
      const old = parse(get(OLD)), r = q('#rescue'); r.hidden = !old; delete r.dataset.sure;
      if (old) r.textContent = `救回上次進度（第 ${old.day} 天）`;
      r.onclick = () => {
        if (had && !r.dataset.sure) { r.dataset.sure = 1; r.textContent = '確定換回去？現在的也會留著'; return; }
        const cur = get(key), back = get(OLD); if (!parse(back)) return; set(key, back); if (parse(cur)) set(OLD, cur); else try { localStorage.removeItem(OLD); } catch {} api.onRescue?.();
      };
      const h = q('#bhint'), last = +get(REMIND) || 0;
      // 這次開網頁已經在提醒了就一直留著
      const due = !!had && touch && (hinted === had.day || had.day - last >= 7 || had.day < last);
      h.hidden = !due; if (!due) return; hinted = had.day; set(REMIND, had.day);
      const home = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
      h.textContent = home ? '該備份了：按「備份進度」把存檔碼留一份，比較安心。' : '該備份了：手機瀏覽器太久沒開可能清掉進度。先按「備份進度」，再加到主畫面、貼上存檔碼，比較不會不見。';
    },
  };
  return api;
}
