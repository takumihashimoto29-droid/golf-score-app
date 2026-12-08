/* ocr.js — スコアカードの写真から PAR・スコア・パットを読み取る（端末の中だけで処理。写真はどこにも送らない）
   手順：白黒にする → 傾きを直す → 表の罫線を見つけてマス目に分ける → マスごとに数字を読む（Tesseract.js）
         → 行の並びから「PAR」「スコア」「パット」の行を決める → 合計（OUT・IN）で答え合わせ
   読めなかったマスは null で返し、確認画面で直してもらう。 */
(function () {
  'use strict';
  const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  let tessLoading = null, workerP = null;
  const loadTess = () => tessLoading || (tessLoading = new Promise((res, rej) => {
    if (window.Tesseract) return res(window.Tesseract);
    const s = document.createElement('script'); s.src = TESS_URL; s.async = true;
    s.onload = () => res(window.Tesseract); s.onerror = () => { tessLoading = null; rej(new Error('読み取りの部品を読み込めません（通信を確認してください）')); };
    document.head.appendChild(s);
  }));
  const getWorker = async () => {
    if (!workerP) workerP = (async () => {
      const T = await loadTess();
      const w = await T.createWorker('eng');
      await w.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: '7', classify_bln_numeric_mode: '1' });
      return w;
    })().catch((e) => { workerP = null; throw e; });
    return workerP;
  };

  // ---- 画像処理 ----
  const toGray = (cv) => {
    const { width: w, height: h } = cv; const d = cv.getContext('2d').getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
    return { g, w, h };
  };
  // Sauvola 法で白黒（局所的な明るさの違い・影に強い）。1＝黒
  const binarize = ({ g, w, h }, win, k) => {
    const W1 = w + 1, S = new Float64Array(W1 * (h + 1)), Q = new Float64Array(W1 * (h + 1));
    for (let y = 0; y < h; y++) { let rs = 0, rq = 0; for (let x = 0; x < w; x++) { const v = g[y * w + x]; rs += v; rq += v * v; S[(y + 1) * W1 + x + 1] = S[y * W1 + x + 1] + rs; Q[(y + 1) * W1 + x + 1] = Q[y * W1 + x + 1] + rq; } }
    const b = new Uint8Array(w * h), r = win >> 1;
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), n = (y1 - y0) * (x1 - x0);
        const s = S[y1 * W1 + x1] - S[y0 * W1 + x1] - S[y1 * W1 + x0] + S[y0 * W1 + x0];
        const q = Q[y1 * W1 + x1] - Q[y0 * W1 + x1] - Q[y1 * W1 + x0] + Q[y0 * W1 + x0];
        const m = s / n, sd = Math.sqrt(Math.max(0, q / n - m * m));
        b[y * w + x] = g[y * w + x] < m * (1 + k * (sd / 128 - 1)) ? 1 : 0;
      }
    }
    return b;
  };
  // 傾き：黒い点を回したときに、横方向の投影がいちばん尖る角度
  const skewAngle = (b, w, h) => {
    const pts = [];
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (b[y * w + x]) pts.push(x, y);
    let best = 0, bestV = -1;
    const score = (deg) => { const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), H = new Float64Array(h * 2 + 10);
      for (let i = 0; i < pts.length; i += 2) { const yy = Math.round(-pts[i] * s + pts[i + 1] * c) + h / 2 | 0; if (yy >= 0 && yy < H.length) H[yy]++; }
      let v = 0; for (let i = 0; i < H.length; i++) v += H[i] * H[i]; return v; };
    for (let a = -10; a <= 10; a += 0.5) { const v = score(a); if (v > bestV) { bestV = v; best = a; } }
    for (let a = best - 0.5; a <= best + 0.5; a += 0.1) { const v = score(a); if (v > bestV) { bestV = v; best = a; } }
    return best;
  };
  const rotateCanvas = (src, deg) => {
    const t = -deg * Math.PI / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
    const w = Math.round(src.width * c + src.height * s), h = Math.round(src.width * s + src.height * c);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.translate(w / 2, h / 2); x.rotate(t); x.drawImage(src, -src.width / 2, -src.height / 2);
    return cv;
  };
  // 罫線：帯（±band）の中で黒い点がある割合が thr を超える位置をまとめる
  const lines = (prof, thr, minGap) => {
    const out = []; let s = -1, acc = 0, wsum = 0;
    for (let i = 0; i <= prof.length; i++) {
      const on = i < prof.length && prof[i] >= thr;
      if (on) { if (s < 0) { s = i; acc = 0; wsum = 0; } acc += i * prof[i]; wsum += prof[i]; }
      else if (s >= 0) { out.push(acc / wsum); s = -1; }
    }
    const m = []; out.forEach((p) => { if (m.length && p - m[m.length - 1] < minGap) m[m.length - 1] = (m[m.length - 1] + p) / 2; else m.push(p); });
    return m;
  };
  const hProfile = (b, w, h, x0, x1, band) => {
    const p = new Float32Array(h);
    for (let y = 0; y < h; y++) { let n = 0; for (let x = x0; x < x1; x++) { let on = 0; for (let dy = -band; dy <= band && !on; dy++) { const yy = y + dy; if (yy >= 0 && yy < h && b[yy * w + x]) on = 1; } n += on; } p[y] = n / (x1 - x0); }
    return p;
  };
  const vProfile = (b, w, h, y0, y1, band) => {
    const p = new Float32Array(w);
    for (let x = 0; x < w; x++) { let n = 0; for (let y = y0; y < y1; y++) { let on = 0; for (let dx = -band; dx <= band && !on; dx++) { const xx = x + dx; if (xx >= 0 && xx < w && b[y * w + xx]) on = 1; } n += on; } p[x] = n / (y1 - y0); }
    return p;
  };
  // 罫線の間隔がそろっている所ごとに「表」に分ける（OUT の表と IN の表など）
  const blocksOf = (hl) => {
    if (hl.length < 4) return [];
    const gaps = hl.slice(1).map((v, i) => v - hl[i]); const med = gaps.slice().sort((a, b) => a - b)[gaps.length >> 1];
    const B = []; let cur = [hl[0]];
    for (let i = 1; i < hl.length; i++) { const g = hl[i] - hl[i - 1]; if (g > med * 1.6 || g < med * 0.45) { if (cur.length >= 4) B.push(cur); cur = [hl[i]]; } else cur.push(hl[i]); }
    if (cur.length >= 4) B.push(cur);
    return B;
  };

  // マスを切り出して読む
  const cellCanvas = (src, x0, y0, x1, y1, thr) => {
    thr = thr || 150;
    const ix = (x1 - x0) * 0.1, iy = (y1 - y0) * 0.12;
    const sx = x0 + ix, sy = y0 + iy, sw = x1 - x0 - 2 * ix, sh = y1 - y0 - 2 * iy;
    const H = 72, k = H / sh, W = Math.round(sw * k);
    const cv = document.createElement('canvas'); cv.width = W + 40; cv.height = H + 40; const c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(src, sx, sy, sw, sh, 20, 20, W, H);
    // 白黒にして罫線の残りを薄く（周りの細い黒を消す）
    const im = c.getImageData(0, 0, cv.width, cv.height), d = im.data; let ink = 0;
    for (let i = 0; i < d.length; i += 4) { const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; const o = v < thr ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = o; if (!o) ink++; }
    c.putImageData(im, 0, 0);
    return { cv, ink: ink / (cv.width * cv.height) };
  };
  const digits = (t) => (t || '').replace(/\D/g, '');
  const readCell = async (worker, cell) => {
    if (cell.ink < 0.004) return { v: null, conf: 0, empty: true };
    const r = await worker.recognize(cell.cv);
    const t = digits(r.data.text);
    return { v: t === '' ? null : Number(t), conf: r.data.confidence || 0, raw: r.data.text };
  };
  // 注：読めなかったマスを条件を変えて読み直す方法も試したが、別の数字に読み違える方が多かった（見本で3回中2回）ため入れていない。
  //     読み違いは空欄より見落としやすいので、読めないマスは空けて確認画面で直してもらう。

  // ---- 行の決め方 ----
  // PAR 行：9マスがほぼ 3〜5、合計 33〜39。スコア行：PAR 行より下で 1〜15 が多い最初の行。パット行：その次の行で 0〜6 が多い行
  const pickRows = (rows) => {
    const okN = (r, f) => r.cells.filter((c) => c.v != null && f(c.v)).length;
    let par = -1;
    rows.forEach((r, i) => { if (par < 0 && okN(r, (v) => v >= 3 && v <= 5) >= 7) par = i; });
    let sc = -1, pt = -1;
    for (let i = par + 1; i < rows.length; i++) { if (okN(rows[i], (v) => v >= 1 && v <= 15) >= 5 && okN(rows[i], (v) => v >= 100) === 0) { sc = i; break; } }
    for (let i = sc + 1; sc >= 0 && i < rows.length; i++) { if (okN(rows[i], (v) => v >= 0 && v <= 6) >= 5) { pt = i; break; } }
    return { par, sc, pt };
  };

  async function readCard(img, progress) {
    const say = (t) => { if (progress) progress(t); };
    say('読み取りの準備をしています（初回は少し時間がかかります）…');
    const workerReady = getWorker();
    // 1) 縮小して白黒、傾きを直す
    let src = img.canvas;
    const k0 = Math.min(1, 1400 / Math.max(src.width, src.height));
    const sm = document.createElement('canvas'); sm.width = Math.round(src.width * k0); sm.height = Math.round(src.height * k0); sm.getContext('2d').drawImage(src, 0, 0, sm.width, sm.height);
    say('写真の傾きを直しています…');
    let G = toGray(sm), b = binarize(G, 31, 0.2);
    const ang = skewAngle(b, G.w, G.h);
    const rot = rotateCanvas(sm, ang);
    G = toGray(rot); b = binarize(G, 31, 0.2);
    const { w, h } = G;
    // 2) 罫線
    say('表のマス目を探しています…');
    const hp = hProfile(b, w, h, 0, w, 2);
    const hmax = Math.max(...hp);
    const hl = lines(hp, Math.max(0.25, hmax * 0.45), 8);
    const blocks = blocksOf(hl);
    if (!blocks.length) throw new Error('表の罫線が見つかりません。カード全体がまっすぐ写るように撮ってください');
    const holeCols = [];
    const tables = blocks.map((ys) => {
      const vp = vProfile(b, w, h, Math.round(ys[0]), Math.round(ys[ys.length - 1]), 2);
      const vl = lines(vp, 0.55, 8);
      return { ys, xs: vl };
    }).filter((t) => t.xs.length >= 11);
    if (!tables.length) throw new Error('ホールの列が見つかりません。カード全体が写るように撮ってください');
    // 3) 各表のホール列（左端の見出し列の次から9列。1行に18ホール並ぶ表なら OUT 列をはさんで次の9列も）
    const groups = [];
    tables.forEach((t) => {
      const cols = t.xs.slice(1).map((x, i) => [t.xs[i], x]);
      const widths = cols.map((c) => c[1] - c[0]); const med = widths.slice().sort((a, z) => a - z)[widths.length >> 1];
      let first = cols.findIndex((c, i) => i > 0 && Math.abs(widths[i] - med) < med * 0.35);
      if (first < 0) first = 1;
      groups.push({ t, cols: cols.slice(first, first + 9), tot: cols[first + 9] || null });
      if (cols.length >= first + 20) groups.push({ t, cols: cols.slice(first + 10, first + 19), tot: cols[first + 19] || null });
    });
    const worker = await workerReady;
    // 4) マスを読む
    const total = groups.reduce((a, g) => a + (g.t.ys.length - 1) * (g.cols.length + 1), 0); let done = 0;
    const res = [];
    for (const g of groups.slice(0, 2)) {
      const rows = [];
      for (let r = 0; r < g.t.ys.length - 1; r++) {
        const y0 = g.t.ys[r], y1 = g.t.ys[r + 1]; const cells = [];
        for (const [x0, x1] of g.cols) { cells.push(await readCell(worker, cellCanvas(rot, x0, y0, x1, y1))); done++; say('数字を読んでいます… ' + Math.round(done / total * 100) + '%'); }
        const tot = g.tot ? await readCell(worker, cellCanvas(rot, g.tot[0], y0, g.tot[1], y1)) : { v: null }; done++;
        rows.push({ cells, tot });
      }
      const pick = pickRows(rows);
      res.push({ rows, pick });
    }
    // 5) 18ホールにまとめる。合計（OUT・IN）の欄と合えば「合っている」と書く
    const holes = []; const notes = [];
    res.forEach((g, gi) => {
      const { par, sc, pt } = g.pick;
      for (let k = 0; k < 9; k++) {
        const P = par >= 0 ? g.rows[par].cells[k].v : null, S = sc >= 0 ? g.rows[sc].cells[k].v : null, T = pt >= 0 ? g.rows[pt].cells[k].v : null;
        holes.push({ par: P != null && P >= 3 && P <= 6 ? P : null, sc: S != null && S >= 1 && S <= 15 ? S : null, pt: T != null && T >= 0 && T <= 6 && (S == null || T <= S) ? T : null });
      }
      // 合計欄が読めていて、空きが1マスだけなら、合計から逆算する（推定。確認画面では色をつけたまま）
      const base = gi * 9;
      [['sc', sc, 1, 15], ['pt', pt, 0, 6], ['par', par, 3, 6]].forEach(([f, ri, lo, hi]) => {
        if (ri < 0) return; const tv = g.rows[ri].tot.v; if (tv == null) return;
        const hs = holes.slice(base, base + 9), miss = hs.filter((x) => x[f] == null);
        if (miss.length !== 1) return;
        const v = tv - hs.reduce((a, x) => a + (x[f] ?? 0), 0);
        if (v >= lo && v <= hi && (f !== 'pt' || miss[0].sc == null || v <= miss[0].sc)) { miss[0][f] = v; miss[0][f + 'Guess'] = true; }
      });
      const half = gi === 0 ? 'OUT' : 'IN';
      const sum = (f) => holes.slice(gi * 9, gi * 9 + 9).reduce((a, x) => a + (x[f] ?? NaN), 0);
      if (sc >= 0) { const tv = g.rows[sc].tot.v; notes.push(half + 'のスコア' + (tv == null ? '（合計欄は読めず）' : isNaN(sum('sc')) ? '：読めないマスあり（合計欄は' + tv + '）' : holes.slice(base, base + 9).some((x) => x.scGuess) ? '：1マスを合計' + tv + 'から逆算' : sum('sc') === tv ? '：合計' + tv + 'と一致' : '：合計欄は' + tv + 'で、読んだ値の合計' + sum('sc') + 'と合いません')); }
      else notes.push(half + 'のスコアの行が見つかりませんでした');
    });
    while (holes.length < 18) holes.push({ par: null, sc: null, pt: null });
    const nRead = holes.filter((x) => x.sc != null).length + holes.filter((x) => x.pt != null).length;
    say('読み取りました');
    return { holes, angle: ang, note: '写真から読み取りました（スコア・パット 36マス中' + nRead + 'マス）。' + notes.join('、') + '。色のついたマスは、読めなかった所と合計から逆算した所です。必ず写真と見比べて直してください。', debug: res };
  }
  window.App = window.App || {};
  window.App.readCard = readCard;
})();
