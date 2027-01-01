// 評價：看最近 15 位客人給的星星。星星高客人來得快、工錢給得多，掉星就反過來
const KEEP = 15, lerp = (a, b, k) => a + (b - a) * k, r2 = n => Math.round(n * 100) / 100;
// [平均星星, 客人多快來, 工錢倍率]，中間照比例算
const CURVE = [[1, .45, .8], [2, .6, .86], [3, .78, .93], [4, 1, 1], [5, 1.3, 1.15]];
export const addStars = (list, s) => [...(list || []), s].slice(-KEEP);
// 舊存檔沒有逐筆紀錄：用總平均補幾筆
export const seedStars = (sum, served) => served ? Array(Math.min(5, served)).fill(Math.max(1, Math.min(5, Math.round(sum / served)))) : [];
export function starLevel(list = []) {
  const avg = (list.reduce((a, b) => a + b, 0) + 4 * 3) / (list.length + 3); let i = 0; while (i < CURVE.length - 2 && avg > CURVE[i + 1][0]) i++; // 剛開張先當 4 顆星，免得第一單搞砸就沒客人
  const [a, b] = [CURVE[i], CURVE[i + 1]], k = (avg - a[0]) / (b[0] - a[0]), pay = r2(lerp(a[2], b[2], k)), pct = Math.round((pay - 1) * 100);
  return { avg: Math.round(avg * 10) / 10, pace: r2(lerp(a[1], b[1], k)), pay, text: avg >= 4.3 ? `口碑很好，客人變多，工錢多 ${pct}%` : avg >= 3.7 ? '口碑普通，做好一點客人會更多' : `口碑變差，客人變少，工錢少 ${-pct}%` };
}
