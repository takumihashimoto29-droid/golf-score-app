/* ocr-claude.js - スコアカードの写真を Claude（Anthropic の API）で読む（読み取り方法 B）
   ・API キーは使う人が画面に入れ、その端末のブラウザ（localStorage）にだけ保存する。リポジトリやページにキーは入っていない
   ・写真とキーを送る先は https://api.anthropic.com だけ
   ・返す形は ocr.js（方法 A）と同じ { holes:[{par,sc,pt}×18], note }。読めないマスは null */
(function () {
  'use strict';
  const API = 'https://api.anthropic.com/v1/messages';
  // モデル名は Claude API の資料（モデル一覧）で確かめたもの（2026-12-08）。料金は 100万トークンあたりの米ドル（入力 / 出力）
  const MODELS = [
    { id: 'claude-haiku-5-5', label: 'Haiku 5.5（安い・速い）', inUsd: 0.10, outUsd: 0.50 },
    { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5（標準）', inUsd: 2, outUsd: 10 },
    { id: 'claude-opus-5-5', label: 'Opus 5.5（いちばん丁寧）', inUsd: 4, outUsd: 20 }
  ];
  const DEFAULT_MODEL = 'claude-sonnet-5-5';
  const YEN = 150; // 1ドル＝150円で換算（目安）
  // 1枚あたりの目安：写真 約2,500トークン＋指示 約500トークン、返事と考える分で 約1,500トークン
  const EST_IN = 3000, EST_OUT = 1500;
  const yen = (m, inT, outT) => (inT * m.inUsd + outT * m.outUsd) / 1e6 * YEN;
  const fmtYen = (v) => (v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : Math.round(v)) + '円';
  const model = (id) => MODELS.find((m) => m.id === id) || MODELS.find((m) => m.id === DEFAULT_MODEL);
  const costLine = (id) => { const m = model(id); return '費用の目安：1枚あたり 約' + fmtYen(yen(m, EST_IN, EST_OUT)) + '（' + m.label.replace(/（.*/, '') + '、1ドル150円。使う人の Anthropic のアカウントに請求）'; };

  const PROMPT = [
    'これはゴルフのスコアカードの写真です。表から、ホール1〜18の PAR・この人のスコア（打数）・パット数を読み取ってください。',
    '・「スコア」の行と「パット」の行を使い、同伴者の行は使わないでください。',
    '・はっきり読めない数字は推測せず null にしてください。',
    '・OUT（1〜9）と IN（10〜18）の合計欄があれば、その数字もそのまま書いてください。',
    '答えは次の形の JSON だけを返してください（説明の文は不要）：',
    '{"holes":[{"no":1,"par":4,"score":5,"putts":2}, …18ホール分],"out":{"par":36,"score":42,"putts":16},"in":{"par":36,"score":37,"putts":15}}'
  ].join('\n');

  // 写真を長い辺 1568px 以下の JPEG にして base64 にする（送る量と費用をおさえる）
  const toJpeg = (canvas) => {
    const k = Math.min(1, 1568 / Math.max(canvas.width, canvas.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(canvas.width * k); cv.height = Math.round(canvas.height * k);
    cv.getContext('2d').drawImage(canvas, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', 0.88).split(',')[1];
  };
  const errText = (status, body) => {
    const m = body && body.error && body.error.message ? body.error.message : '';
    if (status === 401) return 'API キーが正しくないようです';
    if (status === 403) return 'このキーではこのモデルを使えないようです';
    if (status === 404) return 'モデルが見つかりません（' + m + '）';
    if (status === 429) return '利用の上限に達しました。少し待つか、残高を確かめてください';
    if (status === 529 || status >= 500) return 'Anthropic 側が混み合っています。少し待ってください';
    return 'エラー ' + status + (m ? '：' + m : '');
  };

  async function readCardClaude(img, opts, progress) {
    const say = (t) => { if (progress) progress(t); };
    const key = (opts && opts.key || '').trim();
    if (!key) throw new Error('API キーが入っていません');
    const m = model(opts && opts.model);
    say('写真を Claude（' + m.label.replace(/（.*/, '') + '）に送って読んでいます…');
    let res;
    try {
      res = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({
          model: m.id, max_tokens: 8000,
          messages: [{ role: 'user', content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: toJpeg(img.canvas) } },
            { type: 'text', text: PROMPT }
          ] }]
        })
      });
    } catch (e) { throw new Error('Anthropic に接続できません（通信を確認してください）'); }
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(errText(res.status, body));
    if (body.stop_reason === 'refusal') throw new Error('Claude が読み取りを断りました');
    const text = (body.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    const j = text.indexOf('{'), k = text.lastIndexOf('}');
    let data; try { data = JSON.parse(text.slice(j, k + 1)); } catch (e) { throw new Error('読み取り結果の形が正しくありませんでした'); }
    const num = (v, lo, hi) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
    const byNo = {}; (data.holes || []).forEach((h) => { if (h && h.no >= 1 && h.no <= 18) byNo[h.no] = h; });
    const holes = Array.from({ length: 18 }, (_, i) => {
      const h = byNo[i + 1] || {}; const sc = num(h.score, 1, 15); let pt = num(h.putts, 0, 6); if (sc != null && pt != null && pt > sc) pt = null;
      return { par: num(h.par, 3, 6), sc, pt };
    });
    const notes = [];
    [['OUT', data.out, 0], ['IN', data.in, 9]].forEach(([half, t, b]) => {
      const tv = t && num(t.score, 9, 150); const hs = holes.slice(b, b + 9);
      if (tv == null) return;
      if (hs.some((x) => x.sc == null)) notes.push(half + 'のスコア：読めないマスあり（合計欄は' + tv + '）');
      else { const s = hs.reduce((a, x) => a + x.sc, 0); notes.push(half + 'のスコア' + (s === tv ? '：合計' + tv + 'と一致' : '：合計欄は' + tv + 'で、読んだ値の合計' + s + 'と合いません')); }
    });
    const u = body.usage || {}; const cost = yen(m, u.input_tokens || 0, u.output_tokens || 0);
    const nRead = holes.filter((x) => x.sc != null).length + holes.filter((x) => x.pt != null).length;
    say('読み取りました');
    return { holes, usage: u, costYen: cost, model: m.id,
      note: 'Claude（' + m.label.replace(/（.*/, '') + '）で読み取りました（スコア・パット 36マス中' + nRead + 'マス、今回の費用 約' + fmtYen(cost) + '）。' + (notes.length ? notes.join('、') + '。' : '') + '空欄（-）は読めなかった所です。必ず写真と見比べて直してください。' };
  }

  window.App = window.App || {};
  Object.assign(window.App, { readCardClaude, CLAUDE_MODELS: MODELS, CLAUDE_DEFAULT_MODEL: DEFAULT_MODEL, claudeCostLine: costLine });
})();
