/* notes.js — モック2の付箋（元のキャンバスの付箋。決まったこと・まだ決まっていないこと・将来の案）
   ・人名、実在の店・ゴルフ場、実データの数字は抜くか言い換えてある
   ・ユーザー側の画面にはユーザー側の付箋、コーチ側の画面にはコーチ側の付箋
   ・広い画面：画面の右に付箋の列（たためる）。スマホ幅：右端の「付箋」タブを押すと開く（操作の邪魔をしない） */
(function () {
  'use strict';
  const C = { orange: '#FBE3C8', gray: '#E9E7E1', teal: '#D4ECE7', purple: '#E8DFF4', green: '#DCEFD8', blue: '#DCE8F6' };
  const U = [
    ['orange', '【入力項目】\n決定：4・5打目も入力・分析の対象／6打目以上は不要\n検討中：ドライバーの弾道、ウェッジ（番手かロフトか）、2・3パット目の記録項目 → ホール入力上部の「検討中の入力項目」で表示を切替できる\n課題：カートや移動中でも入力しやすいこと（将来は音声入力・スマートウォッチも）'],
    ['orange', '【データ連携】\n決定：個人利用は連携なし／スクール利用は連携必須（コーチは全項目を閲覧）\nモック：ホームとチャットの「モック表示」で両方を切替\n未定：生徒とスクールのつなぎ方'],
    ['orange', '【ユーザーに見せる分析】要検討\nコーチの意見：詳細なデータを見せる必要はなく、傾向を文章で出して改善策を示す方がよいかも\n論点：プレミアムの「精密分析」との関係／文章と改善策を誰が作るか（コーチのルールかAIか）／良い・悪いの基準'],
    ['gray', '【料金プラン】今後の展望として共有済み（個人はなるべく無料、スクール向けSaaS＋生徒管理機能）※モックには未反映\n【将来】多言語対応、課金でのAIコーチ'],
    ['teal', '【チャット】スクールからの連絡と公式からの配信をアプリ内で完結させる\nモック：スクールのグループ連絡と公式お知らせ（配信専用）の2種類で仮置き\n下メニュー（ホーム／記録／分析／チャット）は全画面で常に表示'],
    ['purple', '【データ活用の構想】\nコース連携がない後発のため、ユーザーのデータを集積していく\n・このコースのこのホールは、こういう戦略で攻めている人が多い\n・自分と似た人との比較'],
    ['green', '【文字サイズ】決定：スマホの文字サイズ設定（OS）に合わせてUIも大きさを変える。ホール入力は本文17px相当で作り直し\n【入力画面】決定：入力するだけの画面と、ホールの記録を見る画面を分ける → 緑のカード下端を引き出すと記録が見える'],
    ['blue', '【モック2で試した8つの変更】\n1. ホーム：大きなボタン1つが主役（ラウンド中＝次のホールを入力／ラウンド外＝ラウンドを始める）。ホームの「モック表示」で切替\n2. ホール入力：スコアとパットだけで記録できる。1打ごとの詳細は任意・あとから追加\n3. ホール入力：クラブ・距離に初期値（コースの距離と、それまでのラウンドの記録から）\n4. ホーム：ラウンド翌日の通知の見本（ロック画面の通知→押すと吹き出し）\n5. ラウンド結果：今日の発見を1つだけ。「別の見方」でパット・Fwキープ・外す方向・寄せワンに切替\n6. ラウンド結果→次の練習テーマ→コーチに聞く（チャット）／次のラウンドの目標\n7. マイ分析：記録がたまると増える分析の進捗と、自分のクセ一覧\n8. キャラクター「ポケットのレッスンプロ」が話す形（絵は仮の図形）\n橙の点線の「案」＝決まっていない所の案\nデータ：架空の8ラウンド。今日と比べる値は「これまで（そのラウンドより前）」\n点線の「モック注記」＝説明用。アプリには出さない\n\n【作り変え（2回目）】\n・ホーム：主役は状態ごとに1つ（ラウンド後＝今日の発見／ラウンドの間＝次の練習のお題／ラウンド中＝次のホールを入力）＋大きな「スコアカードを撮る」だけ\n・ホームにあった数字・グラフ・ラウンド一覧は、マイ分析の「推移」タブへ移動\n・U6 スコアカードで記録（案）：撮る→読み取り結果を確認・直す→保存→今日の発見。写真だけ＝スコア・パットの答え合わせまで／1打ごとを足す＝コーチ並みの分析\n・ラウンド結果に「記録のしかた（写真だけ／1打ごと）」のモック切替。写真だけで出せる発見は寄せワンのみ\n・Apple Watch は画面を作らず付箋1枚（将来の案）'],
    ['gray', '将来の案：Apple Watch でスイングの数値。Apple Watch にスイング速度を直接測る標準機能は無く、手首の加速度・ジャイロからの推定になる。何が取れるかは要調査']
  ];
  const K = [
    ['orange', '【利用端末】コーチ側はPC・タブレット・スマホのどれで使うか\n※モックはPC幅で仮置き'],
    ['orange', '【見たい数値】シートの分析以外に、指導で見たい数値・切り口はあるか'],
    ['orange', '【シートの定義確認】\n・結果コード Cl / Df / Tp / An の意味\n・「full成功_On」「ctrl成功orGto30yd以内」の判定基準\n・アプローチ表にPAR5の4打目以降が入らない点\n・ライ別のスコアがPAR混在の平均でよいか'],
    ['gray', '【シートの不具合】画面右上で「修正後／シートの式どおり」を切替可能\n分析シート\n・距離別×平均打数の3打目が2打目の距離で分類\n・3打目ミスの平均比が−1で計算\n・アプローチ3打目「5m以上」の分母が0-15yd\n・パット0のホールが「0.5m以内」に入る\n・上り×スライスの3パットが上り×真っすぐを参照\n・PAR3ダボ以上率がボギーを含む\n・（パーオン）（非パーオン）Fw−非Fw の符号が逆\nラウンドシート\n・1パット率の式 → シートの最新版で直った\n・「真ん中手前」の条件'],
    ['teal', '【グラフ表示】右上の「グラフ／表」で切替（どの表をどの形のグラフにするかは仮置き）\n【4・5打目】青い注記の表は、2・3打目と同じ計算式を当てはめた追加分（シートに無いためコーチに要確認）\n【未着手】良い・悪いの基準づくり、分析対象の絞り込み']
  ];
  const coach = /Coach/.test(location.pathname);
  const list = coach ? K : U;
  const LS = 'gsa.notes.open.' + (coach ? 'coach' : 'user');
  const wide = () => window.innerWidth >= (coach ? 1500 : 1200);
  let open; try { const v = localStorage.getItem(LS); open = v == null ? wide() : v === '1'; } catch (e) { open = wide(); }

  const css = document.createElement('style');
  css.textContent = [
    '.gsa-nt-tab{position:fixed;right:0;top:42%;z-index:50;writing-mode:vertical-rl;min-width:32px;padding:12px 6px;border:1px solid #C9A27E;border-right:0;border-radius:10px 0 0 10px;background:#FBE3C8;color:#6B3410;font:700 12px "Zen Kaku Gothic New",sans-serif;letter-spacing:.1em;cursor:pointer;box-shadow:-2px 2px 8px rgba(0,0,0,.12)}',
    '.gsa-nt{position:fixed;top:0;right:0;bottom:0;z-index:60;width:min(360px,88vw);display:flex;flex-direction:column;background:#F4F3EE;border-left:1px solid #E2E0D8;box-shadow:-4px 0 16px rgba(0,0,0,.14);font-family:"Zen Kaku Gothic New",sans-serif;color:#17211B}',
    '.gsa-nt[hidden]{display:none}',
    '.gsa-nt-h{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid #E2E0D8}',
    '.gsa-nt-h b{font-size:14px}.gsa-nt-h small{display:block;font-size:11px;font-weight:400;color:#5A635D}',
    '.gsa-nt-x{flex-shrink:0;white-space:nowrap;padding:0 10px;min-width:44px;min-height:40px;border:1px solid #1D5A3A;border-radius:10px;background:#fff;color:#1D5A3A;font:700 13px "Zen Kaku Gothic New",sans-serif;cursor:pointer}',
    '.gsa-nt-l{flex:1;min-height:0;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:12px}',
    '.gsa-nt-n{margin:0;padding:12px 14px;border-radius:4px;font-size:13px;line-height:1.65;white-space:pre-wrap;box-shadow:0 1px 3px rgba(0,0,0,.12)}'
  ].join('');
  document.head.appendChild(css);

  const tab = document.createElement('button');
  tab.type = 'button'; tab.className = 'gsa-nt-tab'; tab.textContent = '付箋 ' + list.length; tab.setAttribute('aria-label', 'モックの付箋を開く（' + list.length + '枚）');
  const panel = document.createElement('aside');
  panel.className = 'gsa-nt'; panel.setAttribute('aria-label', 'モックの付箋');
  panel.innerHTML = '<div class="gsa-nt-h"><div><b>付箋（' + (coach ? 'コーチ側' : 'ユーザー側') + '）</b><small>決まったこと・まだ決まっていないこと・将来の案。アプリには出さない</small></div><button type="button" class="gsa-nt-x">閉じる</button></div><div class="gsa-nt-l"></div>';
  const L = panel.querySelector('.gsa-nt-l');
  list.forEach(([c, t]) => { const p = document.createElement('p'); p.className = 'gsa-nt-n'; p.style.background = C[c] || C.gray; p.textContent = t; L.appendChild(p); });
  const set = (v) => { open = v; panel.hidden = !v; tab.hidden = v; try { localStorage.setItem(LS, v ? '1' : '0'); } catch (e) { /* */ } };
  tab.addEventListener('click', () => set(true));
  panel.querySelector('.gsa-nt-x').addEventListener('click', () => set(false));
  const add = () => { document.body.appendChild(tab); document.body.appendChild(panel); panel.hidden = !open; tab.hidden = open; };
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
