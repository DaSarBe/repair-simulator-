// 備份進度：把存檔變成一串存檔碼（或檔案），換手機、換瀏覽器時貼回來
const MAX = 3e6, framed = (() => { try { return window.top !== window; } catch { return true; } })(); // 嵌在別的網頁裡時不能下載檔案，只給複製
const nt = n => '$' + Math.round(n).toLocaleString('en-US'), about = d => `第 ${d.day} 天，${nt(d.money)}，修好 ${d.served || 0} 台`;
const ERR = { empty: '還沒有貼上存檔碼', code: '這不是修車行的存檔碼', cut: '存檔碼不完整，可能有一段沒複製到', old: '這份存檔打不開，內容不對' };
const fail = k => { throw new Error(ERR[k]); };

async function pipe(bytes, stream) {
  const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > MAX) { r.cancel(); fail('old'); } out.push(value); }
  return new Uint8Array(await new Blob(out).arrayBuffer());
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const un64 = s => { try { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); } catch { return fail('cut'); } };

export async function pack(text) {
  const raw = new TextEncoder().encode(text);
  return window.CompressionStream ? 'XCF1.' + b64(await pipe(raw, new CompressionStream('gzip'))) + '.' : 'XCF0.' + b64(raw) + '.';
}
// 存檔碼可能是別人傳來的：會影響網頁的符號換成全形，不認得的格式不收
const FULL = { '<': '＜', '>': '＞', '"': '＂', "'": '＇', '&': '＆', '`': '｀' };
function clean(o, deep = 0) {
  if (deep > 14) fail('old');
  if (typeof o === 'string') return o.replace(/[<>"'&`]/g, c => FULL[c]);
  if (Array.isArray(o)) return o.map(x => clean(x, deep + 1));
  if (o && typeof o === 'object') { const r = {}; for (const k in o) if (!['__proto__', 'constructor', 'prototype'].includes(k)) r[clean(k)] = clean(o[k], deep + 1); return r; }
  return o;
}
export async function unpack(code) {
  code = code.replace(/\s+/g, ''); if (!code) fail('empty'); if (code.length > MAX) fail('code');
  const i = code.search(/XCF[01]\./); if (i < 0) fail('code'); const m = code.slice(i).match(/^XCF([01])\.([A-Za-z0-9+/=]+)\./); if (!m) fail('cut');
  let u = un64(m[2]), d;
  if (m[1] === '1') { if (!window.DecompressionStream) throw new Error('這個瀏覽器太舊，讀不了這份存檔碼'); try { u = await pipe(u, new DecompressionStream('gzip')); } catch (e) { if (e.message === ERR.old) throw e; fail('cut'); } }
  try { d = clean(JSON.parse(new TextDecoder().decode(u))); } catch { fail('old'); }
  const list = ['log', 'stars', 'comeback', 'bookings', 'bag', 'victims', 'due', 'crew', 'applicants', 'swaps', 'racers', 'rapps', 'jobs'], num = ['money', 'day', 'time', 'served', 'starSum', 'n'];
  if (!d || d.v !== 2 || !d.inv || typeof d.inv !== 'object' || !d.market || typeof d.market !== 'object' || num.some(k => !Number.isFinite(d[k])) || list.some(k => d[k] !== undefined && !Array.isArray(d[k]))) fail('old');
  return d;
}

// read()：目前的存檔文字；write(文字)：換掉存檔，只有標題畫面給，遊戲進行中不能換
export function openBackup({ key, read, write }) {
  const now = read(), el = document.createElement('dialog'); el.id = 'backup';
  const cur = now && JSON.parse(now);
  el.innerHTML = `<h2>備份進度</h2><p id="bnow"></p>
    <section ${cur ? '' : 'hidden'}><textarea id="bout" readonly rows="3" aria-label="這台裝置的存檔碼"></textarea><div class="row"><button id="bcopy">複製存檔碼</button><button id="bfile" class="ghost" ${framed ? 'hidden' : ''}>存成檔案</button></div></section>
    ${write ? `<section><h3>把別台的進度搬過來</h3><textarea id="bin" rows="3" aria-label="貼上存檔碼" placeholder="在這裡貼上存檔碼" autocapitalize="off" spellcheck="false"></textarea><div class="row"><button id="bload">讀取存檔碼</button><label class="btn ghost">選擇檔案<input id="bpick" type="file" accept=".txt,text/plain"></label></div>
    <button id="bundo" class="ghost" hidden></button></section>` : '<p>要搬進別台的進度：重新整理，在標題畫面按「備份進度」。</p>'}
    <p id="bmsg" role="status"></p><button id="bclose" class="ghost">關閉</button>`;
  const $ = s => el.querySelector(s), say = (t, bad) => { $('#bmsg').textContent = t; $('#bmsg').classList.toggle('bad', !!bad); };
  $('#bnow').textContent = cur ? `這台目前：${about(cur)}。存檔碼可以傳給自己，換手機或清掉瀏覽器資料後再貼回來。` : '這台還沒有進度可以備份。';
  for (const t of ['keydown', 'keyup', 'pointerdown', 'touchstart']) el.addEventListener(t, e => e.stopPropagation()); // 打字時不要動到遊戲
  let code = ''; const ready = cur ? pack(now).then(c => { $('#bout').value = code = c; }) : null;
  $('#bcopy').onclick = async () => {
    await ready; try { await navigator.clipboard.writeText(code); say('複製好了，貼到記事本或傳給自己'); }
    catch { $('#bout').focus(); $('#bout').select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} say(ok ? '複製好了，貼到記事本或傳給自己' : '已經幫你選起來了，請長按再選「複製」'); }
  };
  $('#bfile').onclick = async () => { await ready; const a = document.createElement('a'), u = URL.createObjectURL(new Blob([code], { type: 'text/plain' })); a.href = u; a.download = `repair-save-day${cur.day}.txt`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5e3); say('檔案存到「下載」了'); };
  if (write) {
    let got = null; const load = $('#bload'), reset = () => { got = null; load.textContent = '讀取存檔碼'; load.classList.remove('hot'); };
    const done = (text, msg) => { try { if (now) localStorage.setItem(key + '-prev', now); write(text); } catch { say('存不進去，瀏覽器可能關掉了儲存功能', true); return; } el.close(); msg && msg(); };
    const check = async t => { reset(); try { const d = await unpack(t); got = d; load.textContent = cur ? '確定，換成這份進度' : '用這份進度'; load.classList.add('hot'); say(`讀到了：${about(d)}。${cur ? '會換掉這台目前的進度，之後還可以換回來。' : ''}`); } catch (e) { say(e.message, true); } };
    $('#bin').oninput = () => { reset(); say(''); }; load.onclick = () => got ? done(JSON.stringify(got)) : check($('#bin').value);
    $('#bpick').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > MAX) return say(ERR.code, true); $('#bin').value = await f.text(); check($('#bin').value); };
    let prev = null; try { prev = JSON.parse(localStorage.getItem(key + '-prev')); } catch {}
    if (prev && prev.v === 2) { const b = $('#bundo'); b.hidden = false; b.textContent = `換回上一份：第 ${prev.day} 天，${nt(prev.money)}`; b.onclick = () => done(JSON.stringify(prev)); }
  }
  $('#bclose').onclick = () => el.close(); el.addEventListener('close', () => el.remove()); document.body.append(el); el.showModal(); $('#bclose').focus({ preventScroll: true }); el.scrollTop = 0;
}
