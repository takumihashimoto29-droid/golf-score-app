/* app.js - 端末内（localStorage）の保存・読み出しと、保存したラウンドから各画面の数値を作る計算。
   計算の本体は engine.js（分析シートの式）。ここは engine の結果を画面用にまとめるだけ。
   保存の形式：ラウンド＝{ id, c: コース名, d: 'YYYY-MM-DD', src: 'hole'|'photo', h: [18ホール] }
   ホール＝{ no, yd, par, score, putts, teeClub, fw, teeResult, missV, missH, s2..s5, pt1, pt2, pt3, p3TeeDist } */
(function () {
  'use strict';
  const NS = (location.pathname.match(/\/(mock1|mock2)\//) || [, 'app'])[1];
  const K = (k) => 'gsa.' + NS + '.' + k;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(K(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(K(k), JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(K(k)); } catch (e) { /* */ } }
  };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const r1 = (x) => Math.round(x * 10) / 10;
  const r3 = (x) => x == null || Number.isNaN(x) ? null : Math.round(x * 1000) / 1000;
  const sum = (A, f) => A.reduce((a, x) => a + f(x), 0);
  const cnt = (A, f) => A.filter(f).length;

  const App = {
    NS,
    // ---- 保存と読み出し ----
    // モック1：最初に架空の8ラウンドを端末内に入れる。モック2：ユーザー側は本番と同じく空から始める（見本は押したときだけ）
    EMPTY_START: NS === 'mock2',
    rounds() {
      let R = ls.get('rounds', null);
      if (!Array.isArray(R)) { R = App.EMPTY_START ? [] : App.seedRounds(); if (!App.EMPTY_START) ls.set('rounds', R); }
      return R.slice().sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    },
    // 架空の8ラウンド（seed.js）。保存はしない
    seedRounds() { return clone(window.SEED_ROUNDS || []).map((r, i) => ({ id: 'seed' + i, src: 'hole', ...r })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)); },
    // コーチ側の画面（モック2）が使う架空の生徒のラウンド。端末内の保存（ユーザー側）とは別で、読むだけ・書かない
    coachRounds() { return App.seedRounds(); },
    saveRound(r) {
      const R = App.rounds();
      if (!r.id) r.id = 'r' + Date.now();
      const i = R.findIndex((x) => x.id === r.id);
      if (i >= 0) R[i] = r; else R.push(r);
      ls.set('rounds', R);
      ls.set('lastSaved', r.id);
      return r.id;
    },
    deleteRound(id) { ls.set('rounds', App.rounds().filter((r) => r.id !== id)); },
    current() { return ls.get('current', null); },
    setCurrent(c) { if (c) ls.set('current', c); else ls.del('current'); },
    get(k, d) { return ls.get(k, d); },
    set(k, v) { return ls.set(k, v); },
    resetAll() { ['rounds', 'current', 'lastSaved', 'chat', 'goal', 'ui'].forEach(ls.del); },
    // 表示するラウンド：URL の ?r=<id> か、最後に保存したもの、無ければ日付が一番新しいもの
    focusIndex(R) {
      R = R || App.rounds();
      const q = new URLSearchParams(location.search).get('r') || ls.get('lastSaved', null);
      const i = R.findIndex((r) => r.id === q);
      return i >= 0 ? i : R.length - 1;
    },
    // ---- 画面用の計算 ----
    eng(RAW, sel, fix) { return window.engine(RAW, sel, fix === undefined ? true : fix); },
    // ラウンド一覧（管理シート：スコア＝ラウンドシート D24、PT＝F24）
    roundList(RAW) {
      return RAW.map((r, i) => { const { H } = App.eng(RAW, i);
        return { id: r.id, c: r.c, d: r.d, src: r.src, s: sum(H, (h) => h.score), p: sum(H, (h) => h.putts), par: sum(H, (h) => h.par), g: cnt(H, (h) => h.on), f: cnt(H, (h) => h.fw === 'C'), fn: cnt(H, (h) => h.fw) }; });
    },
    // 「今日の発見」：対象ラウンド（idx）と、それより前のラウンド（「これまで」）を engine で計算
    finds(RAW, idx) {
      const R = App.eng(RAW, idx), prev = RAW.filter((_, i) => i !== idx && RAW[i].d <= RAW[idx].d);
      const A = prev.length ? App.eng(prev, 'all') : null;
      const H = R.H, AH = A ? A.H : [];
      const rate = (X, f, g) => { const d = cnt(X, g); return d ? r3(cnt(X, f) / d) : null; };
      const out = [];
      // 1) 1stパットのタッチ（ラウンドシート AM22 ショート・AM23 オーバー）
      const pN = cnt(H, (h) => h.pt1.result);
      if (pN) {
        const putt = { key: 'putt', n: pN, over: cnt(H, (h) => h.pt1.result === 'over'), short: cnt(H, (h) => h.pt1.result === 'short'), just: cnt(H, (h) => h.pt1.result === 'just'),
          threeN: cnt(H, (h) => h.putts >= 3), overAll: rate(AH, (h) => h.pt1.result === 'over', (h) => h.pt1.result), shortAll: rate(AH, (h) => h.pt1.result === 'short', (h) => h.pt1.result),
          ref: 'ラウンドシート AM22 ショート・AM23 オーバー', refAll: 'AM22・AM23 の式を、これまでのラウンドに当てはめた値' };
        const OV = H.filter((h) => h.pt1.result === 'over' && h.pt1.dist != null);
        if (OV.length) {
          putt.overMin = Math.min(...OV.map((h) => h.pt1.dist)); putt.overMax = Math.max(...OV.map((h) => h.pt1.dist));
          const m = {}; OV.forEach((h) => { m[h.AJ] = (m[h.AJ] || 0) + 1; }); const t = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; putt.topZone = t[0]; putt.topZoneN = t[1];
        }
        putt.goalN = putt.overAll == null ? Math.max(0, putt.over - 1) : Math.round(putt.overAll * 18);
        out.push(putt);
      }
      // 2) Fwキープ（ラウンドシート H22〜H25／分析 E14）
      const F = H.filter((h) => h.fw);
      if (F.length) {
        const fw = { key: 'fw', n: F.length, c: cnt(F, (h) => h.fw === 'C'), l: cnt(F, (h) => h.fw === 'L'), r: cnt(F, (h) => h.fw === 'R'),
          lAll: A ? r3(A.B.fw.v[1][0]) : null, rAll: A ? r3(A.B.fw.v[2][0]) : null, cAll: A ? r3(A.B.fw.v[0][0]) : null,
          ref: 'ラウンドシート H22 Fwキープ・H23 左・H24 右', refAll: '分析 F15 Fwキープ・F16 左・F17 右の式（これまでのラウンド）' };
        fw.goalN = fw.cAll == null ? Math.min(fw.n, fw.c + 1) : Math.max(1, Math.ceil(fw.cAll * fw.n));
        out.push(fw);
      }
      // 3) 外す方向（ラウンドシート O22〜O24／分析 E23〜E30）
      const M = H.filter((h) => h.missV);
      if (M.length) out.push({ key: 'miss', n: M.length, short: cnt(M, (h) => h.missV === 'short'), over: cnt(M, (h) => h.missV === 'over'), just: cnt(M, (h) => h.missV === 'just'),
        shortAll: A && A.B.girGrid.n ? r3((A.B.gir.v[1][0] || 0) + (A.B.gir.v[2][0] || 0) + (A.B.gir.v[3][0] || 0)) : null,
        ref: 'ラウンドシート O22 手前', refAll: '分析 F23 右手前＋F24 真ん中手前＋F25 左手前（これまでのラウンド）' });
      // 4) 寄せワン（分析 C9 寄せワン率の式をこのラウンドだけに当てはめ）
      const off = H.filter((h) => !h.on);
      if (off.length) out.push({ key: 'ud', n: off.length, ok: cnt(off, (h) => h.score <= h.par && h.putts <= 1), rate: r3(R.B.putting.v[6][0]) || 0, rateAll: A ? r3(A.B.putting.v[6][0]) : null,
        ref: '分析 C9（寄せワン率）の式をこのラウンドに当てはめ', refAll: '分析 C9 寄せワン率の式（これまでのラウンド）' });
      // 5) ほかに出せる発見がないとき（スコアとパットだけで、パーオンを外したホールもない）：パット数と1パット率（分析 C3・C5 の式をこのラウンドに当てはめ）
      if (!out.length && H.length) {
        const one = (X) => cnt(X, (h) => h.putts === 1), three = (X) => cnt(X, (h) => h.putts >= 3);
        out.push({ key: 'pt', n: H.length, putts: sum(H, (h) => h.putts), one: one(H), three: three(H), rate: r3(one(H) / H.length), rateAll: AH.length ? r3(one(AH) / AH.length) : null,
          avgAll: AH.length ? Math.round(sum(AH, (h) => h.putts) / AH.length * 18 * 10) / 10 : null,
          ref: '分析 C5（1パット率）の式をこのラウンドに当てはめ', refAll: '分析 C5 1パット率の式（これまでのラウンド）' });
      }
      return { list: out, nPrev: prev.length };
    },
    // U3 スコアカード用（ラウンドシート 4〜21 行）
    roundH(r) { return r.h.map((x) => ({ no: x.no, yd: x.yd, par: x.par, sc: x.score, pt: x.putts, fw: x.fw || null, mv: x.missV || null, mh: x.missH || null })); },
    // U4 マイ分析の D（engine fix=true から。各値の元ブロック＝分析シートの位置はコメント）
    analysisD(RAW) {
      const { B, H } = App.eng(RAW, 'all');
      const avg = (A, f) => A.length ? sum(A, f) / A.length : null;
      const c = (f) => cnt(H, f);
      const D = {};
      // 分析 A2（putting）・E2（stroke）・E14（fw）・E20（gir）
      D.kpi = { avgScore: r3(B.stroke.v[0][0]), avgPutts: r3(B.putting.v[0][0]), ptPerHole: r3(B.putting.v[1][0]), onePutt: r3(B.putting.v[2][0]), threePutt: r3(B.putting.v[3][0]),
        girPutts: r3(B.putting.v[4][0]), nonGirPutts: r3(B.putting.v[5][0]), gir: r3(B.gir.v[0][0]), fwKeep: r3(B.fw.v[0][0]) };
      D.fwSplit = Object.fromEntries(['C', 'L', 'R', 'OBorPN'].map((k, i) => [k, r3(B.fw.v[i][0])]));
      // 分析 E2（PAR別平均）・A11（各スコア獲得率）
      D.par = Object.fromEntries([3, 4, 5].map((p, j) => [p, { n: c((h) => h.par === p), avg: r3(B.stroke.v[1 + j][0]),
        birdie: r3(B.scoreRates.v[0][j]), par: r3(B.scoreRates.v[1][j]), bogey: r3(B.scoreRates.v[2][j]), dbl: r3(B.scoreRates.v[3][j]) }]));
      // 分析 E23〜E30（外す方向）
      const grid = {}; B.girGrid.grid.forEach((row, i) => { const v = ['over', 'just', 'short'][i]; row.c.forEach((x, j) => { grid[v + '_' + ['left', 'center', 'right'][j]] = x == null ? 0 : r3(x); }); });
      D.miss = { n: B.girGrid.n, grid };
      // 分析 AT1（Fwキープとスコア）
      // Fw 未入力のホールは「FW外し」に数えない（Fwキープ＝C、FW外し＝L・R・OBorPN）
      const fa = (p, fw, on) => { const A = H.filter((h) => h.par === p && (fw == null || (fw ? h.fw === 'C' : !!h.fw && h.fw !== 'C')) && h.on === on); return { avg: r3(avg(A, (h) => h.score)), n: A.length }; };
      D.fwGir = {};
      [4, 5].forEach((p) => { D.fwGir[p + '_C_ON'] = fa(p, true, true); D.fwGir[p + '_C_X'] = fa(p, true, false); D.fwGir[p + '_X_ON'] = fa(p, false, true); D.fwGir[p + '_X_X'] = fa(p, false, false); });
      D.fwGir['3_ON'] = fa(3, null, true); D.fwGir['3_X'] = fa(3, null, false);
      // 分析 I2（距離別×ホール結果）・H49（距離別×平均スコア）
      D.holeZone = B.holeResult.rows.map((zone, i) => { const v = B.holeResult.v[i]; const n = v.reduce((a, b) => a + (b || 0), 0);
        return { zone, n, c: { '-1': v[0], '0': v[1], '1': v[2], '2': v[3], '3': v[4] }, avg: r3(B.holeZoneScore.v[i][0]), toPar: r3(B.holeZoneScore.v[i][1]) }; }).filter((z) => z.n > 0);
      // 分析 V2（lieOn）・V9（lieMiss）・V16（lieContrib）・W25（liePutt）
      D.lie = Object.fromEntries(['Fw', 'Rh', 'Bk'].map((k, j) => [k, { n2: B.lieOn.v[0][j], on2: r3(B.lieOn.v[1][j]), n3: B.lieOn.v[2][j], on3: r3(B.lieOn.v[3][j]),
        miss2: B.lieMiss.v[0][j] == null ? null : r3(B.lieMiss.v[0][j] + 1), contrib2: r3(B.lieContrib.v[2][j]), contrib3: r3(B.lieContrib.v[5][j]), pt2: r3(B.liePutt.v[1][j]) }]));
      // 分析 Q2（番手別×ショット成功率 2打目）。PT はシートの表に無い行（同じ式を当てはめ）
      const sr = (cl, t, ok) => { const A = H.filter((h) => h.s2.club === cl && h.s2.type === t); return A.length ? r3(A.filter((h) => h.s2.typeResult === ok).length / A.length) : null; };
      D.club2 = B.clubSuccess.rows.concat(['PT']).map((club) => { const A = H.filter((h) => h.s2.club === club);
        return { club, n: A.length, full: sr(club, 'full shot', 'full成功_On'), ctrl: sr(club, 'ctrl shot', 'ctrl成功orGto30yd以内'), trbl: sr(club, 'trbl shot', 'trbl成功_脱出'), total: A.length ? r3(A.filter((h) => (h.s2.typeResult || '').includes('成功')).length / A.length) : null }; }).filter((x) => x.n > 0);
      // 分析 H17（機会×グリーンオン）・I33（距離別×平均打数）
      D.shotZone = B.zoneOn.rows.map((zone, i) => ({ zone, n2: B.zoneOn.v[i][0], on2: r3(B.zoneOn.v[i][2]), strokes2: r3(B.zoneStrokes.v[i][0]) })).filter((z) => z.n2 > 0);
      // 分析 AA2・AA8（パーオン外し×100yd以内）
      const ap = (b, zk, ok) => b.cols.map((zone, j) => ({ zone, n: c((h) => h[zk] === zone && !h.on && h[ok]), avgPt: r3(b.v[0][j]), in25: r3(b.v[1][j]), over5: r3(b.v[2][j]), updown: r3(b.v[3][j]) }));
      D.approach = { s2: ap(B.approach2, 'R', 'M'), s3: ap(B.approach3, 'X', 'N') };
      // 分析 AH2（距離別×パット機会）・AH34（距離別×パット率）
      D.puttZone = B.puttChance.rows.map((zone, i) => ({ zone, n: B.puttChance.v[i][0], p1: r3(B.puttRate.v[i][0]), avg: r3(B.puttRate.v[i][3]) })).filter((z) => z.n > 0);
      // 分析 AN26（ライン別×パッティングデータ）
      const line = (i, k) => { const v = B.lineData.rows[i]; return { v, n: c((h) => h.pt1[k] === v), p1: r3(B.lineData.v[i][0]), short: r3(B.lineData.v[i][1]), over: r3(B.lineData.v[i][2]), just: r3(B.lineData.v[i][3]) }; };
      D.lineSlope = [line(0, 'slope'), line(1, 'slope'), line(2, 'slope')];
      D.lineBreak = [line(3, 'break'), line(4, 'break'), line(5, 'break')];
      return D;
    },
    // U4「自分のクセ」
    habitsX(RAW) {
      const A = App.eng(RAW, 'all'); const B = A.B;
      const habits = [
        { key: 'miss', v: r3((B.gir.v[1][0] || 0) + (B.gir.v[2][0] || 0) + (B.gir.v[3][0] || 0)), n: B.girGrid.n, ref: '分析 F23〜F25（外す方向・手前の合計）' },
        { key: 'fwR', v: r3(B.fw.v[2][0]), v2: r3(B.fw.v[1][0]), ref: '分析 F17 右方向(R)・F16 左方向(L)' },
        { key: 'upShort', v: r3(B.lineData.v[0][1]), v2: r3(B.lineData.v[1][1]), ref: '分析 AN26 ライン別（上り・下りのショート率）' }
      ];
      const C9 = []; ['平ら', '上り', '下り'].forEach((sl) => ['真っすぐ', 'スライス', 'フック'].forEach((br) => C9.push({ name: sl + '×' + br, n: A.H.filter((h) => h.pt1.slope === sl && h.pt1.break === br).length })));
      const lineMin = C9.slice().sort((x, y) => x.n - y.n)[0];
      return { habits, nRounds: RAW.length, nHoles: A.H.length, first: RAW.length ? RAW[0].d : null, last: RAW.length ? RAW[RAW.length - 1].d : null, lineMin };
    },
    // U2 ホール入力の初期値の元（これまでのラウンドの傾向）
    hist(RAW) {
      const P = RAW.length ? App.eng(RAW, 'all').H.filter((h) => h.yd != null) : [];
      const top = (A, f) => { const m = {}; A.forEach((h) => { const k = f(h); if (k) m[k] = (m[k] || 0) + 1; }); const e = Object.entries(m).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]; return e ? [e[0], e[1]] : null; };
      const HZ = (d) => { for (let lim = 100; lim <= 650; lim += 50) if (d <= lim) return (lim === 100 ? 0 : lim - 50) + '-' + lim + 'yd'; return null; };
      const ZS = (d) => { const L = [15,30,50,70,90,110,130,150,170,190,210,230], N = ['0-15yd','15-30yd','30-50yd','50-70yd','70-90yd','90-110yd','110-130yd','130-150yd','150-170yd','170-190yd','190-210yd','210-230yd']; for (let i = 0; i < L.length; i++) if (d <= L[i]) return N[i]; return '230yd以上'; };
      const tee = {}, carry = {}, s2 = {}, p3 = {};
      [3, 4, 5].forEach((par) => { const zs = [...new Set(P.filter((h) => h.par === par).map((h) => HZ(h.yd)))]; zs.forEach((z) => { tee[par + '_' + z] = top(P.filter((h) => h.par === par && HZ(h.yd) === z), (h) => h.teeClub); }); });
      const C = P.filter((h) => h.par > 3 && h.s2.dist != null && ['Fw', 'Rh', 'Bk'].includes(h.teeResult));
      [...new Set(C.map((h) => h.teeClub))].forEach((club) => { const A = C.filter((h) => h.teeClub === club).map((h) => h.yd - h.s2.dist); carry[club] = [r1(sum(A, (x) => x) / A.length), A.length]; });
      [...new Set(P.filter((h) => h.s2.dist != null).map((h) => ZS(h.s2.dist)))].forEach((z) => { s2[z] = top(P.filter((h) => h.s2.dist != null && ZS(h.s2.dist) === z), (h) => h.s2.club); });
      [...new Set(P.filter((h) => h.par === 3 && h.p3TeeDist != null).map((h) => h.teeClub))].forEach((club) => { const A = P.filter((h) => h.par === 3 && h.p3TeeDist != null && h.teeClub === club).map((h) => h.p3TeeDist); p3[club] = [r1(sum(A, (x) => x) / A.length), A.length]; });
      return { n: RAW.length, tee, carry, s2, p3 };
    },
    // 新しいラウンドの18ホール（PAR と距離は入力画面で直せる）
    blankHoles(pars) {
      const P = pars || [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5];
      const YD = { 3: 170, 4: 390, 5: 520 };
      return P.map((par, i) => ({ no: i + 1, yd: YD[par], par }));
    },
    // 「今日の発見」の文面（案）。数字はすべて finds() から。比べる相手は「これまで」（対象より前のラウンド）
    disc(f, nPrev) {
      const p = (x) => x == null ? '-' : Math.round(x * 100) + '%';
      const bar = (l, v, c) => ({ l, t: p(v), w: v == null ? '0%' : (v * 100).toFixed(1) + '%', c });
      const BAD = '#006CFF', GOOD = '#006CFF', BASE = '#333333'; // 今日は青・これまでは濃い色
      const B7 = 'これまで', prevL = nPrev ? 'これまでの' + nPrev + 'ラウンド' : '';
      const cmp = (a, b, hi, lo, eq) => b == null ? '' : a > b + 0.05 ? hi : a < b - 0.05 ? lo : eq;
      if (f.key === 'putt') {
        const shortSide = f.short > f.over;
        const k = shortSide ? f.short : f.over, kAll = shortSide ? f.shortAll : f.overAll, wd = shortSide ? 'ショート' : 'オーバー', od = shortSide ? 'オーバー' : 'ショート';
        const r = k / f.n;
        const rng = f.overMin == null ? '' : f.overMin === f.overMax ? f.overMin + 'm' : f.overMin + '〜' + f.overMax + 'm';
        const overTxt = f.overMin == null ? '' : f.over === 1 ? 'オーバーした1回は' + rng + '。' : 'オーバーした' + f.over + '回は、どれも' + rng + '。一番多いのは' + f.topZone + '（' + f.topZoneN + '回）でした。';
        const goalN = shortSide ? (f.shortAll == null ? Math.max(0, f.short - 1) : Math.round(f.shortAll * 18)) : f.goalN;
        return { topic: 'パット', say: '1stパットが' + f.n + 'ホール中' + k + '回' + wd + '。' + od + 'は' + (shortSide ? f.over : f.short) + '回でした。', metric: '1stパットの' + wd + '率（これまで＝このラウンドより前）',
          bars: [bar('今日', r, kAll != null && r <= kAll ? GOOD : BAD), bar(B7, kAll, BASE)],
          more: (shortSide ? '' : overTxt) + (f.overAll != null ? prevL + 'は、ショート' + p(f.shortAll) + '・オーバー' + p(f.overAll) + 'です。' : ''),
          short: (shortSide ? '' : overTxt) + (kAll != null ? prevL + 'の' + wd + 'は' + p(kAll) + 'なので、' + cmp(r, kAll, shortSide ? '届かないパットが続いた日でした。' : '強めのタッチが続いた日でした。', 'いつもより' + wd + 'が少ない日でした。', 'いつもと同じくらいでした。') : ''),
          theme: shortSide ? '1stパットをカップまで届かせるタッチ' : (rng ? rng + 'のパットのタッチ' : '1stパットの距離感'), goal: '1stパットの' + wd + 'を' + goalN + '回以内（18ホール）' };
      }
      if (f.key === 'fw') {
        const left = f.l >= f.r, k = left ? f.l : f.r, kAll = left ? f.lAll : f.rAll, side = left ? '左' : '右', other = left ? '右' : '左', oAll = left ? f.rAll : f.lAll;
        const say = (oAll != null && kAll != null && oAll > kAll && k > (left ? f.r : f.l)) ? 'いつもは' + other + 'へのミスが多いのに、今日は' + side + 'に' + k + '回（' + f.n + 'ホール中）。FWキープは' + f.c + '回でした。'
          : 'ティーショットは' + f.n + 'ホール中、FWキープ' + f.c + '回・左' + f.l + '回・右' + f.r + '回でした。';
        return { topic: 'Fwキープ', say, metric: 'ティーショットが' + side + 'に行った割合（これまで＝このラウンドより前）',
          bars: [bar('今日', k / f.n, kAll != null && k / f.n <= kAll ? GOOD : BAD), bar(B7, kAll, BASE)],
          more: '今日の' + other + 'は' + (left ? f.r : f.l) + '回。' + (f.cAll != null ? prevL + 'は右' + p(f.rAll) + '・左' + p(f.lAll) + '、FWキープ' + p(f.cAll) + 'です。' : ''),
          theme: 'ティーショットの' + side + 'へのミス', goal: 'FWキープ ' + f.goalN + '/' + f.n + 'ホール' };
      }
      if (f.key === 'miss') {
        return { topic: '外す方向', say: 'パーオンを外した' + f.n + 'ホールのうち、' + f.short + 'ホールが手前でした。', metric: '外したときに手前だった割合（これまで＝このラウンドより前）',
          bars: [bar('今日', f.short / f.n, BAD), bar(B7, f.shortAll, BASE)], more: '奥は' + f.over + 'ホール、横（センターの左右）は' + f.just + 'ホールでした。',
          theme: f.short >= f.over ? 'グリーンを狙うショットの番手選び（手前に外さない）' : 'グリーンを狙うショットの番手選び（奥に外さない）', goal: (f.short >= f.over ? '手前' : '奥') + 'に外すのを' + Math.floor(f.n / 2) + 'ホール以内' };
      }
      if (f.key === 'pt') {
        const better = f.rateAll == null || f.rate >= f.rateAll;
        return { topic: 'パット', say: 'パットは' + f.putts + '回で、1パットが' + f.one + 'ホール' + (f.three ? '、3パット以上が' + f.three + 'ホール' : '') + 'でした。', metric: '1パット率（これまで＝このラウンドより前）',
          bars: [bar('今日', f.rate, better ? GOOD : BAD), bar(B7, f.rateAll, BASE)],
          more: f.avgAll == null ? '比べるラウンドがまだありません。' : 'これまでは18ホールで平均' + f.avgAll + 'パットでした。',
          theme: f.three ? 'ロングパットの距離感（3パットを減らす）' : 'ショートパットを決めきる', goal: f.three ? '3パット' + Math.max(0, f.three - 1) + '回以内' : '1パット' + (f.one + 1) + 'ホール以上' };
      }
      // 寄せワン0回のときや、比べるラウンドが無いときは「いまの良さを続ける」と言わない（数字と文言を合わせる）
      const zero = f.ok === 0, hasAll = f.rateAll != null;
      const better = !zero && hasAll && f.rate > f.rateAll, same = !zero && hasAll && f.rate === f.rateAll;
      return { topic: '寄せワン', say: 'パーオンを外した' + f.n + 'ホールで、' + (zero ? '寄せワンはありませんでした。' : '寄せワンが' + f.ok + '回ありました。'), metric: '寄せワン率（これまで＝このラウンドより前）',
        bars: [bar('今日', f.rate, better ? GOOD : BAD), bar(B7, f.rateAll, BASE)],
        more: !hasAll ? (zero ? '比べる記録はまだありません。外したホールで、寄せとパットのどちらで落としたかを見直してみましょう。' : '比べるラウンドがまだありません。')
          : better ? 'これまでより多く拾えていました。このまま続けたいところです。' : same ? 'これまでと同じくらいでした。' : 'これまでより少なめでした。寄せとパットのどちらで落としたかを見直してみましょう。',
        theme: better ? 'グリーン周りの寄せ（いまの良さを続ける）' : zero ? 'グリーン周りの寄せ（寄せワンを1回取る）' : 'グリーン周りの寄せ', goal: '寄せワン率' + Math.max(10, Math.floor(Math.max(f.rate, f.rateAll || 0) * 10) * 10) + '%以上' };
    },
    // 対象ラウンドの発見（最初の1つ）をまとめて返す
    focus(RAW) {
      RAW = RAW || App.rounds();
      if (!RAW.length) return null;
      const i = App.focusIndex(RAW), r = RAW[i];
      const F = App.finds(RAW, i), L = App.roundList([r])[0];
      return { i, r, F, L, d0: F.list.length ? App.disc(F.list[0], F.nPrev) : null };
    },
    // 写真（File）→ 縮小した画像（長い辺 maxPx）。{ url: 表示用 dataURL, canvas }
    loadImage(file, maxPx) {
      maxPx = maxPx || 2000;
      return new Promise((res, rej) => {
        const u = URL.createObjectURL(file); const im = new Image();
        im.onload = () => { const k = Math.min(1, maxPx / Math.max(im.naturalWidth, im.naturalHeight)); const cv = document.createElement('canvas');
          cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(u); res({ url: cv.toDataURL('image/jpeg', 0.85), canvas: cv }); };
        im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('画像を開けません')); };
        im.src = u;
      });
    },
    // ---- 表示の小物 ----
    md(d) { if (!d) return ''; const p = d.split('-'); return Number(p[1]) + '/' + Number(p[2]); },
    ymdJ(d) { if (!d) return ''; const p = d.split('-'); return Number(p[0]) + '年' + Number(p[1]) + '月' + Number(p[2]) + '日'; },
    ymdS(d) { return d ? d.replace(/-/g, '/') : ''; },
    today() { const t = new Date(); const z = (n) => String(n).padStart(2, '0'); return t.getFullYear() + '-' + z(t.getMonth() + 1) + '-' + z(t.getDate()); },
    clone, r1, r3, sum, cnt
  };
  window.App = App;
})();
// 広い画面（PC）では、左下にモック一覧（トップページ）へのリンクを出す
(function () {
  const add = () => {
    const a = document.createElement('a'); a.href = '../index.html'; a.textContent = '‹ モック一覧'; a.className = 'gsa-top';
    document.body.appendChild(a);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();
