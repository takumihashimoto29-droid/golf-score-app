/* dc.js — Design アーティファクトの画面形式（{{名前}}・<sc-for>・<sc-if>・renderVals）を
   ブラウザ単体で動かすための小さな実行環境。外部ライブラリは使わない。
   使い方：ページに <template id="dc-tpl">…</template> を置き、class Component extends DCLogic {...} を定義して DC.mount(Component)。 */
(function () {
  'use strict';
  const BOOL_ATTRS = new Set(['disabled', 'checked', 'hidden', 'readonly', 'required', 'selected', 'multiple', 'autofocus', 'open']);
  const EVT = { onclick: 'click', onchange: 'input', oninput: 'input', onkeydown: 'keydown', onkeyup: 'keyup', onpointerdown: 'pointerdown', onpointerup: 'pointerup', onpointermove: 'pointermove', onsubmit: 'submit', onblur: 'blur', onfocus: 'focus' };
  const ONLY = /^\{\{\s*([^{}]+?)\s*\}\}$/;
  const ANY = /\{\{\s*([^{}]+?)\s*\}\}/g;

  function lookup(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^'.*'$|^".*"$/.test(expr)) return expr.slice(1, -1);
    let v = scope;
    for (const k of expr.split('.')) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  const str = (v) => (v == null || v === false) ? '' : String(v);
  const interp = (s, scope) => s.replace(ANY, (_, e) => str(lookup(e, scope)));

  // テンプレートの節点 → 新しい DOM 節点の配列
  function render(node, scope, out) {
    if (node.nodeType === 3) { out.push(document.createTextNode(node.nodeValue.indexOf('{{') < 0 ? node.nodeValue : interp(node.nodeValue, scope))); return; }
    if (node.nodeType !== 1) return;
    const tag = node.localName.toLowerCase();
    if (tag === 'sc-for') {
      const m = ONLY.exec(node.getAttribute('list') || '');
      const list = m ? lookup(m[1], scope) : null;
      const as = node.getAttribute('as') || 'item';
      if (Array.isArray(list)) list.forEach((item, i) => { const s = Object.create(scope); s[as] = item; s.$index = i; renderKids(node, s, out); });
      return;
    }
    if (tag === 'sc-if') {
      const m = ONLY.exec(node.getAttribute('value') || '');
      const v = m ? lookup(m[1], scope) : node.getAttribute('value');
      if (v && v !== 'false') renderKids(node, scope, out);
      return;
    }
    const el = node.namespaceURI && node.namespaceURI !== 'http://www.w3.org/1999/xhtml' ? document.createElementNS(node.namespaceURI, node.localName) : document.createElement(node.localName);
    for (const a of Array.from(node.attributes)) {
      const name = a.name, low = name.toLowerCase();
      if (low.startsWith('hint-')) continue;
      if (EVT[low]) {
        const m = ONLY.exec(a.value);
        const fn = m ? lookup(m[1], scope) : null;
        if (typeof fn === 'function') { (el.__dc || (el.__dc = {}))[EVT[low]] = fn; }
        continue;
      }
      let val;
      const m = ONLY.exec(a.value);
      if (m) {
        val = lookup(m[1], scope);
        if (BOOL_ATTRS.has(low) && (!val || val === 'false')) continue;
        if (val == null || val === false) { if (!low.startsWith('aria-')) continue; val = 'false'; }
        val = BOOL_ATTRS.has(low) ? '' : String(val);
      } else val = a.value.indexOf('{{') < 0 ? a.value : interp(a.value, scope);
      if (low === 'href' && /\.dc\.html(#|\?|$)/.test(val)) val = val.replace('.dc.html', '.html');
      if (low === 'value' && (tag === 'input' || tag === 'textarea' || tag === 'select')) el.__dcValue = val;
      try { el.setAttribute(name, val); } catch (e) { /* 不正な属性名は捨てる */ }
    }
    if (tag === 'textarea') { el.__dcValue = el.__dcValue ?? interp(node.textContent, scope); }
    else { const kids = []; renderKids(node, scope, kids); kids.forEach((k) => el.appendChild(k)); }
    out.push(el);
  }
  function renderKids(node, scope, out) {
    const src = node.content || node;
    for (let c = src.firstChild; c; c = c.nextSibling) render(c, scope, out);
  }

  // 既存の DOM を新しい DOM に合わせる（入力中の文字・スクロール位置を保つため、置き換えずに書き換える）
  function sameKind(a, b) { return a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || a.namespaceURI === b.namespaceURI) && (a.nodeName !== 'INPUT' || a.type === b.type); }
  function patchEl(o, n) {
    const oa = o.attributes, na = n.attributes;
    for (let i = oa.length - 1; i >= 0; i--) { const nm = oa[i].name; if (!n.hasAttribute(nm)) o.removeAttribute(nm); }
    for (let i = 0; i < na.length; i++) { const { name, value } = na[i]; if (o.getAttribute(name) !== value) o.setAttribute(name, value); }
    o.__dc = n.__dc;
    if (n.__dcValue !== undefined || 'value' in o && (o.nodeName === 'INPUT' || o.nodeName === 'TEXTAREA')) {
      const v = n.__dcValue ?? '';
      if (o.value !== v && !(document.activeElement === o && o.__dcTyping === v)) o.value = v;
      if (o.nodeName === 'INPUT' && (o.type === 'checkbox' || o.type === 'radio')) o.checked = n.hasAttribute('checked');
    }
    if (o.nodeName !== 'TEXTAREA') patchKids(o, Array.from(n.childNodes));
  }
  function patchKids(parent, nk) {
    let i = 0;
    for (; i < nk.length; i++) {
      const o = parent.childNodes[i], n = nk[i];
      if (!o) { parent.appendChild(n); continue; }
      if (!sameKind(o, n)) { parent.replaceChild(n, o); continue; }
      if (o.nodeType === 3) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; continue; }
      patchEl(o, n);
    }
    while (parent.childNodes.length > nk.length) parent.removeChild(parent.lastChild);
  }
  function init(root) { // 最初の描画で value を設定
    const walk = (el) => { if (el.__dcValue !== undefined) el.value = el.__dcValue; for (const c of el.childNodes) if (c.nodeType === 1) walk(c); };
    for (const c of root.childNodes) if (c.nodeType === 1) walk(c);
  }

  class DCLogic {
    constructor() { this.state = undefined; this.props = {}; }
    setState(p) { const prev = this.state || {}; this.state = Object.assign({}, prev, typeof p === 'function' ? p(prev) : p); DC.schedule(); }
  }

  const DC = {
    inst: null, tpl: null, root: null, pending: false, first: true,
    schedule() { if (DC.pending) return; DC.pending = true; Promise.resolve().then(() => { DC.pending = false; DC.draw(); }); },
    draw() {
      let vals;
      try { vals = DC.inst.renderVals() || {}; }
      catch (e) { console.error(e); DC.root.innerHTML = '<pre style="white-space:pre-wrap;padding:16px;color:#B4541A">画面の計算でエラーが出ました\n' + String(e && e.stack || e).replace(/</g, '&lt;') + '</pre>'; return; }
      const out = []; renderKids(DC.tpl, vals, out);
      if (DC.first) { out.forEach((n) => DC.root.appendChild(n)); init(DC.root); DC.first = false; }
      else patchKids(DC.root, out);
      if (typeof DC.inst.didRender === 'function') DC.inst.didRender();
    },
    mount(Cls, opts) {
      opts = opts || {};
      DC.tpl = document.getElementById(opts.tpl || 'dc-tpl');
      DC.root = document.getElementById(opts.root || 'dc-root');
      DC.inst = new Cls();
      ['click', 'input', 'keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'submit'].forEach((t) => {
        DC.root.addEventListener(t, (e) => {
          if (t === 'input' && e.target && e.target.type === 'file') return; // ファイルは change で拾う
          if (t === 'input' && e.target) e.target.__dcTyping = e.target.value;
          let el = e.target;
          while (el && el !== DC.root) {
            const h = el.__dc && el.__dc[t];
            if (h) {
              if (t === 'click' && el.tagName === 'A') e.preventDefault();
              h.call(DC.inst, e); return;
            }
            el = el.parentNode;
          }
        }, t === 'pointerdown' || t === 'pointerup' || t === 'pointermove' ? { passive: true } : false);
      });
      // ファイル選択（カメラ・写真）は change で届く端末があるため、onChange の手続きをここで呼ぶ
      DC.root.addEventListener('change', (e) => { const el = e.target; if (el && el.type === 'file' && el.__dc && el.__dc.input) el.__dc.input.call(DC.inst, e); });
      if (typeof DC.inst.didMount === 'function') DC.inst.didMount();
      DC.draw();
    }
  };
  window.DCLogic = DCLogic;
  window.DC = DC;
})();
