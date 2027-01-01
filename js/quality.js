// 畫面解析度自動調整：真的卡（不到 25 幀）才降，穩定 30 幀不算卡；順了一陣子再升回來
const SLOW = .040, FINE = .036, WAIT = 8, MAXWAIT = 600;
export function makeScaler(max, min) {
  min = Math.min(min, max);
  let ratio = max, avg = 0, n = 0, good = 0, wait = WAIT, since = 1e9;
  return {
    get ratio() { return ratio; },
    // raw：上一格花幾秒。回傳 true 表示解析度變了
    frame(raw) {
      if (!(raw > 0 && raw < .5)) return false; // 切到背景回來的那一格不算
      avg += (raw - avg) * .03; since += raw; if (++n <= 120) return false;
      good = avg < FINE ? good + raw : 0;
      let to = ratio;
      if (avg > SLOW && ratio > min) { to = Math.max(min, ratio * .8); if (since < 20) wait = Math.min(MAXWAIT, wait * 2); good = 0; since = 1e9; } // 剛升上去又卡：下次等久一點
      else if (good > wait && ratio < max) { to = Math.min(max, ratio / .8); good = 0; since = 0; }
      if (to === ratio) return false;
      ratio = to; n = 0; return true;
    },
  };
}
