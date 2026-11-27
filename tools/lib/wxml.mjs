// 极简 WXML / WXSS → HTML 渲染器：只为截图预览（tools/mp-preview.mjs），不追求完整。
// 支持：view / text / image / scroll-view / button / canvas、block、wx:if / elif / else、wx:for（-item / -index）、
// include、import + template（name / is / data）、{{ }} 表达式（属性和文本）、hidden。事件、wxs、hover-class 一律忽略。
// 组件用自定义元素 wx-view / wx-text … 渲染（和小程序 WebView 的做法一样），WXSS 里的标签选择器同步换名。
import fs from "node:fs";
import path from "node:path";

// ---------- 解析 ----------
function parse(src) {
  const root = { tag: "#root", attrs: {}, kids: [] }, stack = [root];
  let i = 0;
  const top = () => stack[stack.length - 1];
  while (i < src.length) {
    if (src.startsWith("<!--", i)) { const j = src.indexOf("-->", i); i = j < 0 ? src.length : j + 3; continue; }
    if (src[i] === "<" && src[i + 1] === "/") {
      const j = src.indexOf(">", i), tag = src.slice(i + 2, j).trim();
      while (stack.length > 1 && top().tag !== tag) stack.pop();
      if (stack.length > 1) stack.pop();
      i = j + 1; continue;
    }
    if (src[i] === "<" && /[a-zA-Z]/.test(src[i + 1] || "")) {
      let j = i + 1;
      while (/[\w-]/.test(src[j])) j++;
      const tag = src.slice(i + 1, j), attrs = {};
      for (;;) {
        while (/\s/.test(src[j])) j++;
        if (src[j] === "/" && src[j + 1] === ">") { j += 2; top().kids.push({ tag, attrs, kids: [] }); break; }
        if (src[j] === ">") {
          j++;
          const node = { tag, attrs, kids: [] };
          top().kids.push(node);
          if (tag === "wxs") { const e = src.indexOf("</wxs>", j); j = e < 0 ? src.length : e + 6; break; }
          stack.push(node);
          break;
        }
        let k = j;
        while (src[k] && !/[\s=>\/]/.test(src[k])) k++;
        const name = src.slice(j, k);
        j = k;
        while (/\s/.test(src[j])) j++;
        if (src[j] === "=") {
          j++;
          while (/\s/.test(src[j])) j++;
          const q = src[j];
          if (q === '"' || q === "'") { const e = src.indexOf(q, j + 1); attrs[name] = src.slice(j + 1, e); j = e + 1; }
          else { let e = j; while (src[e] && !/[\s>]/.test(src[e])) e++; attrs[name] = src.slice(j, e); j = e; }
        } else if (name) attrs[name] = "";
        else j++;
      }
      i = j; continue;
    }
    // 文本：遇到 {{ 时整段跳过（表达式里可能有 < >）
    let j = i;
    while (j < src.length) {
      if (src.startsWith("{{", j)) { const e = src.indexOf("}}", j); j = e < 0 ? src.length : e + 2; continue; }
      if (src[j] === "<") break;
      j++;
    }
    const t = src.slice(i, j);
    if (t.trim()) top().kids.push({ tag: "#text", text: t });
    i = j;
  }
  return root;
}

// ---------- 表达式 ----------
const fnCache = new Map();
function evalExpr(expr, scope) {
  let f = fnCache.get(expr);
  if (!f) {
    try { f = new Function("__s", `with(__s){ return (${expr}); }`); } catch (e) { f = () => `【表达式错误 ${expr}】`; }
    fnCache.set(expr, f);
  }
  const proxy = new Proxy(scope, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : t[k]) });
  try { return f(proxy); } catch (e) { return undefined; }
}
const show = v => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
// "a {{b}} c" → 字符串；整个值只有一个 {{x}} 时返回原值（数组、布尔）
function interp(s, scope) {
  if (s == null) return s;
  const m = /^\s*\{\{([\s\S]+?)\}\}\s*$/.exec(s);
  if (m && s.indexOf("{{", 2) < 0) return evalExpr(m[1], scope);
  return s.replace(/\{\{([\s\S]+?)\}\}/g, (_, e) => show(evalExpr(e, scope)));
}

// ---------- 渲染 ----------
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = s => esc(s).replace(/"/g, "&quot;");
const TAG = { view: "wx-view", text: "wx-text", "scroll-view": "wx-scroll-view", button: "wx-button", canvas: "canvas", block: null, swiper: "wx-swiper", "swiper-item": "wx-swiper-item", label: "wx-view", navigator: "wx-view", "cover-view": "wx-view" };
const FIT = { aspectFill: "cover", aspectFit: "contain", scaleToFill: "fill", widthFix: "fill", heightFix: "fill" };

export function createRenderer(baseDir) {
  const files = new Map(), templates = {};
  const load = f => { if (!files.has(f)) files.set(f, parse(fs.readFileSync(f, "utf8"))); return files.get(f); };
  function collect(node, file) {
    for (const k of node.kids || []) {
      if (k.tag === "template" && k.attrs.name) templates[k.attrs.name] = { node: k, file };
      else if (k.tag === "import" && k.attrs.src) { const f = path.resolve(path.dirname(file), k.attrs.src); collect(load(f), f); }
      else collect(k, file);
    }
  }
  function kids(list, scope, file) {
    let out = "", chain = null; // wx:if 链：null = 没有在链里；true = 前面已经命中
    for (const n of list) {
      if (n.tag === "#text") { out += esc(interp(n.text, scope)); chain = null; continue; }
      const a = n.attrs;
      if ("wx:if" in a) { const ok = !!interp(a["wx:if"], scope); chain = ok; if (!ok) continue; }
      else if ("wx:elif" in a) { if (chain !== false) continue; const ok = !!interp(a["wx:elif"], scope); chain = ok; if (!ok) continue; }
      else if ("wx:else" in a) { if (chain !== false) { chain = null; continue; } chain = null; }
      else chain = null;
      if ("wx:for" in a) {
        let arr = interp(a["wx:for"], scope);
        if (typeof arr === "number") arr = Array.from({ length: arr }, (_, i) => i);
        if (typeof arr === "string") arr = arr.split("");
        if (arr && !Array.isArray(arr) && typeof arr === "object") arr = Object.values(arr);
        const item = a["wx:for-item"] || "item", index = a["wx:for-index"] || "index";
        (arr || []).forEach((v, i) => { out += one(n, Object.assign(Object.create(scope), { [item]: v, [index]: i }), file); });
        continue;
      }
      out += one(n, scope, file);
    }
    return out;
  }
  function one(n, scope, file) {
    const a = n.attrs;
    if (n.tag === "include") { const f = path.resolve(path.dirname(file), a.src); const r = load(f); collect(r, f); return kids(r.kids, scope, f); }
    if (n.tag === "import" || n.tag === "wxs") return "";
    if (n.tag === "template") {
      if (a.name) return "";
      const t = templates[interp(a.is, scope)];
      if (!t) return `<!-- 缺模板 ${a.is} -->`;
      const d = a.data ? evalExpr(`({${a.data.replace(/^\s*\{\{|\}\}\s*$/g, "")}})`, scope) : {};
      return kids(t.node.kids, Object.assign(Object.create(null), d || {}), t.file);
    }
    if (n.tag === "block") return kids(n.kids, scope, file);
    let html = "";
    const cls = interp(a.class, scope), style = [interp(a.style, scope) || ""], id = interp(a.id, scope);
    if ("hidden" in a && (a.hidden === "" || interp(a.hidden, scope))) style.push("display:none!important");
    if (n.tag === "image") {
      const mode = interp(a.mode, scope) || "scaleToFill";
      const extra = mode === "widthFix" ? "height:auto;" : mode === "heightFix" ? "width:auto;" : "";
      let src = interp(a.src, scope) || "";
      if (/^\/[^\/]/.test(src)) src = "file://" + path.join(baseDir, src); // 小程序里的绝对路径 = 项目根目录
      return `<img${cls ? ` class="${escA(cls)}"` : ""}${id ? ` id="${escA(id)}"` : ""} src="${escA(src)}" style="object-fit:${FIT[mode] || "fill"};${extra}${escA(style.join(";"))}">`;
    }
    if (n.tag === "scroll-view") style.unshift(`overflow-x:${"scroll-x" in a && interp(a["scroll-x"], scope) !== false ? "auto" : "hidden"};overflow-y:${"scroll-y" in a && interp(a["scroll-y"], scope) !== false ? "auto" : "hidden"}`);
    const tag = TAG[n.tag] || `wx-${n.tag}`;
    html += `<${tag}${cls ? ` class="${escA(cls)}"` : ""}${id ? ` id="${escA(id)}"` : ""}${style.join("") ? ` style="${escA(style.join(";"))}"` : ""}>`;
    html += kids(n.kids, scope, file);
    return html + `</${tag}>`;
  }
  return {
    render(file, data) { const f = path.resolve(baseDir, file); const r = load(f); collect(r, f); return kids(r.kids, Object.assign(Object.create(null), data), f); }
  };
}

// WXSS：解析 @import，page → body，标签选择器换成自定义元素名，rpx → px
export function wxss(files, width = 844) {
  const seen = new Set();
  function read(f) {
    if (seen.has(f) || !fs.existsSync(f)) return "";
    seen.add(f);
    return fs.readFileSync(f, "utf8").replace(/@import\s+["']([^"']+)["'];?/g, (_, p) => read(path.resolve(path.dirname(f), p)));
  }
  let css = files.map(read).join("\n");
  css = css.replace(/(-?\d*\.?\d+)rpx/g, (_, n) => `${(+n * width / 750).toFixed(2)}px`);
  // 只替换选择器里的标签名（花括号外）
  css = css.replace(/(^|})([^{}]+)\{/g, (m, b, sel) => {
    if (/^\s*@/.test(sel) || /^\s*(from|to|\d+%)/.test(sel)) return m;
    const s2 = sel.replace(/(^|[\s,>+~(])(page|view|text|image|scroll-view|button|swiper-item|swiper)(?=$|[\s,.:#\[>+~)])/g, (mm, p, t) =>
      p + ({ page: "body", image: "img", view: "wx-view", text: "wx-text", "scroll-view": "wx-scroll-view", button: "wx-button", swiper: "wx-swiper", "swiper-item": "wx-swiper-item" }[t]));
    return b + s2 + "{";
  });
  const reset = `html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden}
wx-view,wx-scroll-view,wx-swiper,wx-swiper-item{display:block}
wx-text{display:inline;white-space:pre-line}
img{display:inline-block;width:320px;height:240px;overflow:hidden}
wx-button{display:block;position:relative;box-sizing:border-box;text-align:center;font-size:18px;line-height:2.55;border-radius:5px;background:#f8f8f8;color:#000}
wx-scroll-view::-webkit-scrollbar{display:none}`;
  return reset + "\n" + css;
}
