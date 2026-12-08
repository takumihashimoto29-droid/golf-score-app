/* 分析の計算本体。コーチのスプレッドシート（分析シート）の式を JS に移したもの。fix=true で修正後の計算、false でシートの式どおり。 */
window.engine = function (RAW, sel, fix) {
  const ZS = ['0-15yd','15-30yd','30-50yd','50-70yd','70-90yd','90-110yd','110-130yd','130-150yd','150-170yd','170-190yd','190-210yd','210-230yd','230yd以上'];
  const zS = (d) => { if (d == null) return null; const L = [15,30,50,70,90,110,130,150,170,190,210,230]; for (let i = 0; i < L.length; i++) if (d <= L[i]) return ZS[i]; return ZS[12]; };
  const PE = [0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,9.5,10,11,12,13,14,15,17,19,21];
  const PZ = PE.map((e, i) => i === 0 ? '0.5m以内' : PE[i - 1] + '-' + e + 'm').concat(['21m以上']);
  const zP = (d) => { if (d == null) return null; for (let i = 0; i < PE.length; i++) if (d <= PE[i]) return PZ[i]; return PZ[PZ.length - 1]; };
  const HZ = []; for (let lim = 100; lim <= 650; lim += 50) HZ.push((lim === 100 ? 0 : lim - 50) + '-' + lim + 'yd');
  const zH = (d) => { if (d == null) return null; for (let lim = 100, i = 0; lim <= 650; lim += 50, i++) if (d <= lim) return HZ[i]; return null; };
  const symOf = (d) => d <= -2 ? '◎' : d === -1 ? '〇' : d === 0 ? 'ー' : d === 1 ? '△' : d === 2 ? '▲' : d === 3 ? '▢' : (fix ? '▢' : null);
  const R = RAW.map((r) => ({ c: r.c, d: r.d, h: r.h.map((x) => {
    const h = { ...x, s2: x.s2 || {}, s3: x.s3 || {}, s4: x.s4 || {}, s5: x.s5 || {}, pt1: x.pt1 || {} };
    h.on = (h.score - h.putts) <= h.par - 2; h.M = h.s2.result === 'Go'; h.N = h.s3.result === 'Go';
    h.R = zS(h.s2.dist); h.X = zS(h.s3.dist); h.AA = zS(h.s4.dist); h.AE = zS(h.s5.dist); h.O4 = h.s4.result === 'Go'; h.O5 = h.s5.result === 'Go'; h.AD = h.s4.result || null; h.AI = h.pt1.dist == null ? null : h.pt1.dist;
    h.AJ = h.AI == null ? (fix ? null : '0.5m以内') : zP(h.AI); h.AO = zP(h.pt2); h.AQ = zP(h.pt3);
    h.AV = zH(h.yd); h.AW = h.score - h.par; h.E = symOf(h.AW);
    h.AR = h.teeResult || null; h.AS = h.s2.result || null; h.AT = h.s3.result || null;
    return h; }) }));
  const RS = sel === 'all' ? R : [R[sel]];
  const H = RS.flatMap((r) => r.h);
  const nR = RS.length;
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const cnt = (a, f) => a.filter(f).length;
  const div = (a, b) => b ? a / b : null;
  const avgOf = (a, f) => a.length ? sum(a, f) / a.length : null;
  const W = (f) => H.filter(f);
  const allAvg = avgOf(H, (h) => h.score);
  const B = {};
  // パッティングデータ
  const nonOn = W((h) => !h.on), onH = W((h) => h.on);
  B.putting = { rows: ['パット数（1R平均）','1H当たりのPT数','1パット率','3パット率（3以上）','パーオン時＝平均PT数','非パーオン時＝平均PT数','寄せワン率'], cols: ['値'],
    fmt: ['f1','f2','p','p','f2','f2','p'],
    v: [[div(sum(H, (h) => h.putts), nR)], [avgOf(RS, (r) => avgOf(r.h, (h) => h.putts))], [div(cnt(H, (h) => h.putts === 1), H.length)], [div(cnt(H, (h) => h.putts >= 3), H.length)],
      [div(sum(onH, (h) => h.putts), onH.length)], [div(sum(nonOn, (h) => h.putts), nonOn.length)], [div(cnt(nonOn, (h) => h.score <= h.par && h.putts <= 1), nonOn.length)]] };
  // 平均ストローク
  const pAvg = (p) => { const P = W((h) => h.par === p); return avgOf(P, (h) => h.score); };
  const p3 = pAvg(3), p4 = pAvg(4), p5 = pAvg(5);
  const c3 = p3 == null ? null : (p3 - 3) * 4, c4 = p4 == null ? null : (p4 - 4) * 10, c5 = p5 == null ? null : (p5 - 5) * 4;
  B.stroke = { rows: ['全体平均（1R）','PAR3平均','PAR4平均','PAR5平均','18ホール換算 PAR3（×4H）','18ホール換算 PAR4（×10H）','18ホール換算 PAR5（×4H）','18ホール換算 全体'], cols: ['値'],
    fmt: ['f2','f3','f3','f3','d3','d3','d3','d3'],
    v: [[avgOf(RS, (r) => sum(r.h, (h) => h.score))], [p3], [p4], [p5], [c3], [c4], [c5], [(c3 == null || c4 == null || c5 == null) ? null : c3 + c4 + c5]] };
  // 各スコア獲得率（列=PAR3/4/5）
  const rateP = (p, f) => { const P = W((h) => h.par === p); return div(cnt(P, f), P.length); };
  B.scoreRates = { rows: ['バーディー率','パー率','ボギー率','ダボ以上率'], cols: ['PAR3','PAR4','PAR5'], fmt: ['p','p','p','p'],
    v: [[3,4,5].map((p) => rateP(p, (h) => h.score === p - 1)), [3,4,5].map((p) => rateP(p, (h) => h.score === p)), [3,4,5].map((p) => rateP(p, (h) => h.score === p + 1)),
      [3,4,5].map((p) => rateP(p, (h) => h.score >= (p === 3 && !fix ? 4 : p + 2)))] };
  // Fwキープ率
  const F = W((h) => h.fw);
  B.fw = { rows: ['Fwキープ','左方向(L)','右方向(R)','OB or PN'], cols: ['割合'], fmt: ['p','p','p','p'], v: ['C','L','R','OBorPN'].map((k) => [div(cnt(F, (h) => h.fw === k), F.length)]) };
  // パーオン率＆外す方向
  const MO = W((h) => h.missV);
  const DIR = [['右手前','short','right'],['真ん中手前','short','center'],['左手前','short','left'],['センター右','just','right'],['センター左','just','left'],['右奥','over','right'],['真ん中奥','over','center'],['左奥','over','left']];
  B.gir = { rows: ['パーオン率'].concat(DIR.map((d) => d[0])), cols: ['割合'], fmt: Array(9).fill('p'),
    v: [[div(onH.length, H.length)]].concat(DIR.map(([, v, z]) => [div(cnt(MO, (h) => h.missV === v && h.missH === z), MO.length)])) };
  B.girGrid = { n: MO.length, grid: [['over','奥'],['just','センター'],['short','手前']].map(([v, l]) => ({ l, c: ['left','center','right'].map((z) => (v === 'just' && z === 'center') ? null : div(cnt(MO, (h) => h.missV === v && h.missH === z), MO.length)) })) };
  // 使用頻度
  const UC = [['DR','DR'],['4W','4W'],['4U','4U'],['4i','4i'],['5i','5i'],['6i','6i'],['7i','7i'],['8i','8i'],['9i','9i'],['PW','PW'],['AW','AW'],['SW','SW'],['LW','LW'],['Putter','PT']];
  B.clubUse = { rows: UC.map((c) => c[0]), cols: ['１打目','２打目','３打目'], fmt: Array(14).fill('n'),
    v: UC.map(([l, c]) => [l === 'Putter' ? undefined : cnt(H, (h) => h.teeClub === c), l === 'DR' ? undefined : cnt(H, (h) => h.s2.club === c), l === 'DR' ? undefined : cnt(H, (h) => h.s3.club === c)]) };
  // 距離別×ホール結果
  const SY = fix ? [['〇',(h) => h.AW <= -1],['ー',(h) => h.E === 'ー'],['△',(h) => h.E === '△'],['▲',(h) => h.E === '▲'],['▢',(h) => h.AW >= 3]] : [['〇',(h) => h.E === '〇'],['ー',(h) => h.E === 'ー'],['△',(h) => h.E === '△'],['▲',(h) => h.E === '▲'],['▢',(h) => h.E === '▢']];
  B.holeResult = { rows: HZ, cols: ['-1以下','0','＋1','＋2','＋3(以上)'], fmt: Array(12).fill('n'), v: HZ.map((z) => SY.map(([, f]) => cnt(H, (h) => h.AV === z && f(h)))) };
  // 機会×グリーンオン数(率)
  B.zoneOn = { rows: ZS, cols: ['機会','2打目ON数','2打目ON率','機会','3打目ON数','3打目ON率'], colfmt: ['n','n','p','n','n','p'],
    v: ZS.map((z) => { const a = cnt(H, (h) => h.R === z), b = cnt(H, (h) => h.R === z && h.M), c = cnt(H, (h) => h.X === z), d = cnt(H, (h) => h.X === z && h.N); return [a, b, div(b, a), c, d, div(d, c)]; }) };
  // 距離別×平均打数
  B.zoneStrokes = { rows: ZS, cols: ['2打目','3打目'], colfmt: ['f3','f3'],
    v: ZS.map((z) => { const A = W((h) => h.R === z), X3 = fix ? W((h) => h.X === z) : A; return [A.length ? avgOf(A, (h) => h.score) - 1 : null, X3.length ? avgOf(X3, (h) => h.score) - 2 : null]; }) };
  // 距離別×1stパット距離
  const avgAI = (f) => { const A = W((h) => f(h)); const s = sum(A, (h) => h.AI || 0); return A.length ? s / A.length : null; };
  B.zonePutt = { rows: ZS, cols: ['2打目','3打目'], colfmt: ['m','m'], v: ZS.map((z) => [avgAI((h) => h.R === z && h.M), avgAI((h) => h.X === z && h.N)]) };
  // 距離別×平均スコア
  B.holeZoneScore = { rows: HZ, cols: ['スコア','平均対PAR'], colfmt: ['f3','d3'], v: HZ.map((z) => { const A = W((h) => h.AV === z); return [avgOf(A, (h) => h.score), avgOf(A, (h) => h.AW)]; }) };
  // 番手別×ショット成功率(2打目)
  const CL = ['4W','4U','4i','5i','6i','7i','8i','9i','PW','AW','SW','LW'];
  const sr = (c, t, ok) => { const A = W((h) => h.s2.club === c && h.s2.type === t); return div(cnt(A, (h) => h.s2.typeResult === ok), A.length); };
  B.clubSuccess = { rows: CL, cols: ['Full shot','Ctrl shot','Trbl shot','Total'], colfmt: ['p','p','p','p'],
    v: CL.map((c) => { const A = W((h) => h.s2.club === c); return [sr(c, 'full shot', 'full成功_On'), sr(c, 'ctrl shot', 'ctrl成功orGto30yd以内'), sr(c, 'trbl shot', 'trbl成功_脱出'), div(cnt(A, (h) => (h.s2.typeResult || '').includes('成功')), A.length)]; }) };
  B.clubPutt = { rows: CL, cols: ['2打目','3打目'], colfmt: ['m','m'], v: CL.map((c) => [avgAI((h) => h.s2.club === c && h.M), avgAI((h) => h.s3.club === c && h.N)]) };
  // ライ状況
  const LI = ['Fw','Rh','Bk'];
  B.lieOn = { rows: ['機会(2打)','2打目ON率','機会(3打)','3打目ON率'], cols: ['Fw','ラフ','バンカー'], fmt: ['n','p','n','p'],
    v: [LI.map((k) => cnt(H, (h) => h.AR === k)), LI.map((k) => div(cnt(H, (h) => h.AR === k && h.M), cnt(H, (h) => h.AR === k))), LI.map((k) => cnt(H, (h) => h.AS === k)), LI.map((k) => div(cnt(H, (h) => h.AS === k && h.N), cnt(H, (h) => h.AS === k)))] };
  const m2 = LI.map((k) => { const A = W((h) => h.AR === k && !h.M); return A.length ? avgOf(A, (h) => h.score) - 1 : null; });
  const m3 = LI.map((k) => { const A = W((h) => h.AS === k && !h.N); return A.length ? avgOf(A, (h) => h.score) - 2 : null; });
  const df = (x) => x == null || allAvg == null ? null : x - allAvg;
  B.lieMiss = { rows: ['2打目ミス','平均比','3打目ミス','平均比'], cols: ['Fw','ラフ','バンカー'], fmt: ['f3','d3','f3','d3'], v: [m2, m2.map(df), m3, m3.map((x) => x == null ? null : (fix ? df(x) : df(x + 1)))] };
  const a2 = LI.map((k) => avgOf(W((h) => h.AR === k), (h) => h.score)), a3 = LI.map((k) => avgOf(W((h) => h.AS === k), (h) => h.score));
  B.lieContrib = { rows: ['2打目平均','全体平均','貢献度','3打目平均','全体平均','貢献度'], cols: ['Fw','ラフ','バンカー'], fmt: ['f3','f3','d3','f3','f3','d3'],
    v: [a2, LI.map(() => allAvg), a2.map(df), a3, LI.map(() => allAvg), a3.map(df)] };
  B.liePutt = { rows: ['機会(2打)','2打目(m)','機会(3打)','3打目(m)'], cols: ['Fw','ラフ','バンカー'], fmt: ['n','m','n','m'],
    v: [LI.map((k) => cnt(H, (h) => h.AR === k && h.M)), LI.map((k) => avgAI((h) => h.AR === k && h.M)), LI.map((k) => cnt(H, (h) => h.AS === k && h.N)), LI.map((k) => avgAI((h) => h.AS === k && h.N))] };
  // アプローチ
  const Z5 = ZS.slice(0, 5);
  const ap = (zk, ok, bugDen) => {
    const base = (z) => W((h) => h[zk] === z && !h.on && h[ok]);
    return [Z5.map((z) => avgAI((h) => h[zk] === z && !h.on && h[ok])),
      Z5.map((z) => div(cnt(base(z), (h) => h.AI != null && h.AI <= 2.5), base(z).length)),
      Z5.map((z, i) => div(cnt(base(z), (h) => h.AI != null && h.AI > 5), (bugDen && !fix && i >= 2) ? base(Z5[0]).length : base(z).length)),
      Z5.map((z) => div(cnt(base(z), (h) => h.putts === 1), base(z).length))];
  };
  B.approach2 = { rows: ['平均距離','2.5m以内','5m以上','寄せワン'], cols: Z5, fmt: ['m','p','p','p'], v: ap('R', 'M', false) };
  B.approach3 = { rows: ['平均距離','2.5m以内','5m以上','寄せワン'], cols: Z5, fmt: ['m','p','p','p'], v: ap('X', 'N', true) };
  const BIN = PZ.slice(0, 20);
  const bins = (zk, ok) => BIN.map((b, i) => Z5.map((z) => cnt(H, (h) => h[zk] === z && !h.on && h[ok] && h.AI != null && h.AI > (i === 0 ? -Infinity : PE[i - 1]) && h.AI <= PE[i])));
  B.apBins2 = { rows: BIN, cols: Z5, fmt: Array(20).fill('n'), v: bins('R', 'M') };
  B.apBins3 = { rows: BIN, cols: Z5, fmt: Array(20).fill('n'), v: bins('X', 'N') };
  // 4・5打目（追加：シート未定義。2・3打目と同じ計算式を適用）
  B.zoneOn45 = { rows: ZS, cols: ['機会','4打目ON数','4打目ON率','機会','5打目ON数','5打目ON率'], colfmt: ['n','n','p','n','n','p'],
    v: ZS.map((z) => { const a = cnt(H, (h) => h.AA === z), b = cnt(H, (h) => h.AA === z && h.O4), c = cnt(H, (h) => h.AE === z), d = cnt(H, (h) => h.AE === z && h.O5); return [a, b, div(b, a), c, d, div(d, c)]; }) };
  B.zoneStrokes45 = { rows: ZS, cols: ['4打目','5打目'], colfmt: ['f3','f3'],
    v: ZS.map((z) => { const A = W((h) => h.AA === z), C5 = W((h) => h.AE === z); return [A.length ? avgOf(A, (h) => h.score) - 3 : null, C5.length ? avgOf(C5, (h) => h.score) - 4 : null]; }) };
  B.zonePutt45 = { rows: ZS, cols: ['4打目','5打目'], colfmt: ['m','m'], v: ZS.map((z) => [avgAI((h) => h.AA === z && h.O4), avgAI((h) => h.AE === z && h.O5)]) };
  B.approach4 = { rows: ['平均距離','2.5m以内','5m以上','寄せワン'], cols: Z5, fmt: ['m','p','p','p'], v: ap('AA', 'O4', false) };
  B.approach5 = { rows: ['平均距離','2.5m以内','5m以上','寄せワン'], cols: Z5, fmt: ['m','p','p','p'], v: ap('AE', 'O5', false) };
  B.lieOn45 = { rows: ['機会(4打)','4打目ON率','機会(5打)','5打目ON率'], cols: ['Fw','ラフ','バンカー'], fmt: ['n','p','n','p'],
    v: [LI.map((k) => cnt(H, (h) => h.AT === k)), LI.map((k) => div(cnt(H, (h) => h.AT === k && h.O4), cnt(H, (h) => h.AT === k))), LI.map((k) => cnt(H, (h) => h.AD === k)), LI.map((k) => div(cnt(H, (h) => h.AD === k && h.O5), cnt(H, (h) => h.AD === k)))] };
  B.shotCount45 = { n4: cnt(H, (h) => h.s4.dist != null || h.s4.club || h.s4.result), n5: cnt(H, (h) => h.s5.dist != null || h.s5.club || h.s5.result) };
  // バンカーからの平均打数
  const bkBase = [3,4,5].map((p) => avgOf(W((h) => h.par === p && h.AR !== 'Bk' && h.AS !== 'Bk' && h.AT !== 'Bk'), (h) => h.score));
  const bk = (key, p) => avgOf(W((h) => h[key] === 'Bk' && h.par === p), (h) => h.score);
  const b1 = [3,4,5].map((p) => bk('AR', p)), b2 = [3,4,5].map((p) => p === 3 ? undefined : bk('AS', p)), b3 = [3,4,5].map((p) => p === 3 ? undefined : bk('AT', p));
  const dd = (a) => a.map((x, i) => x == null ? x : (bkBase[i] == null ? null : x - bkBase[i]));
  B.bunker = { rows: ['全体平均（バンカーなし）','1打目がバンカー','2打目がバンカー','3打目がバンカー','差(1打目)','差(2打目)','差(3打目)'], cols: ['PAR3','PAR4','PAR5'], fmt: ['f3','f3','f3','f3','d3','d3','d3'],
    v: [bkBase, b1, b2, b3, dd(b1), dd(b2), dd(b3)] };
  // パッティング
  const ajDen = fix ? cnt(H, (h) => h.AJ != null) : H.length;
  B.puttChance = { rows: PZ, cols: ['1st PT','1st PT(％)','2nd PT','3rd PT'], colfmt: ['n','p','n','n'],
    v: PZ.map((z) => { const a = cnt(H, (h) => h.AJ === z); return [a, div(a, ajDen), cnt(H, (h) => h.AO === z), cnt(H, (h) => h.AQ === z)]; }) };
  B.puttRate = { rows: PZ, cols: ['1st PT率','2nd PT率','3rd PT率','平均PT数'], colfmt: ['p','p','p','f2'],
    v: PZ.map((z) => { const A = W((h) => h.AJ === z); return [div(cnt(A, (h) => h.putts === 1), A.length), div(cnt(A, (h) => h.putts === 2), A.length), div(cnt(A, (h) => h.putts === 3), A.length), avgOf(A, (h) => h.putts)]; }) };
  const COMB = []; ['平ら','上り','下り'].forEach((s) => ['真っすぐ','スライス','フック'].forEach((b) => COMB.push([s, b])));
  B.line9 = { rows: COMB.map(([s, b]) => s + '×' + b), cols: ['ショート','オーバー','ジャスト'], colfmt: ['p','p','p'],
    v: COMB.map(([s, b]) => { const A = W((h) => h.pt1.slope === s && h.pt1.break === b); return ['short','over','just'].map((r) => div(cnt(A, (h) => h.pt1.result === r), A.length)); }) };
  B.linePutts = { rows: COMB.map(([s, b]) => s + '×' + b), cols: ['１パット','２パット','３パット'], colfmt: ['p','p','p'],
    v: COMB.map(([s, b]) => { const A = W((h) => h.pt1.slope === s && h.pt1.break === b); const A3 = (!fix && s === '上り' && b === 'スライス') ? W((h) => h.pt1.slope === '上り' && h.pt1.break === '真っすぐ') : A; return [div(cnt(A, (h) => h.putts === 1), A.length), div(cnt(A, (h) => h.putts === 2), A.length), div(cnt(A3, (h) => h.putts >= 3), A3.length)]; }) };
  const LD = [['上り','slope'],['下り','slope'],['平ら','slope'],['スライス','break'],['フック','break'],['真っすぐ','break']];
  B.lineData = { rows: LD.map((x) => x[0]), cols: ['1パット率','ショート率','オーバー率','ジャスト率'], colfmt: ['p','p','p','p'],
    v: LD.map(([v, k]) => { const A = W((h) => h.pt1[k] === v); return [div(cnt(A, (h) => h.putts === 1), A.length)].concat(['short','over','just'].map((r) => div(cnt(A, (h) => h.pt1.result === r), A.length))); }) };
  // Fwキープとスコア
  const fa = (p, fw, on) => avgOf(W((h) => h.par === p && (fw == null || ((h.fw === 'C') === fw)) && h.on === on), (h) => h.score);
  const sub = (a, b) => (a == null || b == null) ? null : a - b;
  const P45 = (f) => [undefined, f(4), f(5)];
  const fwOn = (p) => fa(p, true, true), fwOff = (p) => fa(p, true, false), nfOn = (p) => fa(p, false, true), nfOff = (p) => fa(p, false, false);
  B.fwScore = { rows: ['パーオン＝平均スコア','非パーオン＝平均スコア','Fw×パーオン＝平均スコア','Fw×非パーオン＝平均スコア','(Fw)非パーオン − パーオン時の差','非Fw×パーオン＝平均スコア','非Fw×非パーオン＝平均スコア','(非FW)非パーオン − パーオン時の差','パーオン×Fw＝平均スコア','パーオン×非Fw＝平均スコア','(パーオン)Fw − 非Fw＝スコア差','非パーオン×Fw＝平均スコア','非パーオン×非Fw＝平均スコア','(非パーオン)Fw − 非Fw＝スコア差'],
    cols: ['PAR3','PAR4','PAR5'], fmt: ['f3','f3','f3','f3','d3','f3','f3','d3','f3','f3','d3','f3','f3','d3'],
    v: [[fa(3, null, true), undefined, undefined], [fa(3, null, false), undefined, undefined], P45(fwOn), P45(fwOff), P45((p) => sub(fwOff(p), fwOn(p))), P45(nfOn), P45(nfOff), P45((p) => sub(nfOff(p), nfOn(p))),
      P45(fwOn), P45(nfOn), P45((p) => fix ? sub(fwOn(p), nfOn(p)) : sub(nfOn(p), fwOn(p))), P45(fwOff), P45(nfOff), P45((p) => fix ? sub(fwOff(p), nfOff(p)) : sub(nfOff(p), fwOff(p)))] };
  // ラウンドシート 結果まとめ（22〜25行）
  const OUT = H.slice(0, 9), IN = H.slice(9, 18);
  B.roundSum = { rows: ['距離','PAR','スコア','PT数'], cols: ['OUT','IN','TOTAL'], fmt: ['n','n','n','n'],
    v: [(h) => h.yd, (h) => h.par, (h) => h.score, (h) => h.putts].map((f) => [sum(OUT, f), sum(IN, f), sum(H, f)]) };
  const oN = cnt(H, (h) => h.missV), pN = cnt(H, (h) => h.missH), amN = cnt(H, (h) => h.pt1.result);
  B.roundRates = { rows: ['Fwキープ（C／L／R／OB・PN）','パーオン ON／非ON','2nd ON／3rd ON','外した縦 手前／奥／センター','外した横 左／右／中央','1stパット ショート／オーバー／ジャスト','対PAR ／ 1Hあたりパット'],
    cols: ['①','②','③','④'], fmt: ['p','p','p','p','p','p','x'],
    v: [['C','L','R','OBorPN'].map((k) => div(cnt(F, (h) => h.fw === k), F.length)),
      [div(onH.length, H.length), div(nonOn.length, H.length), undefined, undefined],
      [div(cnt(H, (h) => h.M), H.length), div(cnt(H, (h) => h.N), H.length), undefined, undefined],
      ['short','over','just'].map((k) => div(cnt(H, (h) => h.missV === k), oN)).concat([undefined]),
      ['left','right','center'].map((k) => div(cnt(H, (h) => h.missH === k), pN)).concat([undefined]),
      ['short','over','just'].map((k) => div(cnt(H, (h) => h.pt1.result === k), amN)).concat([undefined]),
      [sum(H, (h) => h.AW), div(sum(H, (h) => h.putts), H.length), undefined, undefined]] };
  return { R, H, nR, B };
};
