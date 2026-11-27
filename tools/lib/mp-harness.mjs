// 小程序逻辑层的 Node 替身：虚拟时钟 + wx / Page / setData。tools/mp-e2e.mjs（自动通关）和 tools/mp-preview.mjs（截图预览）共用。
// import 之后 setTimeout / setInterval / Date.now 全部走假时间；用 tick() / runFor() 推进。
// 默认窗口是手机横屏（844×390，小程序全局 pageOrientation: landscape），setWindow() 可以换尺寸。
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const require = createRequire(path.join(root, "miniprogram/app.js"));

// ---------- 虚拟时钟 ----------
// 真时钟留给需要真等待的工具（tools/lib/chrome.mjs 的 sleep）
globalThis.__realSetTimeout = globalThis.__realSetTimeout || setTimeout;
const realImmediate = setImmediate;
let now = 0, seq = 0;
const queue = [], intervals = new Set(), base = Date.now();
// Node 自己的模块（fetch / WebSocket，截图工具连 Chrome 时用到）照常用真计时器
const realST = globalThis.__realSetTimeout, realCT = clearTimeout;
const internal = () => /node:internal|undici/.test((new Error().stack || "").split("\n")[3] || "");
globalThis.setTimeout = (fn, ms = 0, ...args) => {
  if (internal()) return realST(fn, ms, ...args);
  const id = ++seq; queue.push({ id, t: now + Math.max(0, +ms || 0), fn, args }); return id;
};
globalThis.clearTimeout = id => {
  if (id && typeof id === "object") return realCT(id);
  const i = queue.findIndex(x => x.id === id); if (i >= 0) queue.splice(i, 1);
};
globalThis.setInterval = (fn, ms) => {
  const id = ++seq; intervals.add(id);
  const tick = () => { fn(); if (intervals.has(id)) queue.push({ id, t: now + ms, fn: tick, args: [] }); };
  queue.push({ id, t: now + ms, fn: tick, args: [] });
  return id;
};
globalThis.clearInterval = id => { intervals.delete(id); globalThis.clearTimeout(id); };
Date.now = () => base + now;
export const clock = () => now;
export const drain = async () => { for (let i = 0; i < 4; i++) await new Promise(r => realImmediate(r)); };
export async function tick() {
  await drain();
  if (!queue.length) return false;
  queue.sort((a, b) => a.t - b.t || a.id - b.id);
  const next = queue.shift();
  now = Math.max(now, next.t);
  next.fn(...next.args);
  return true;
}
// 把假时间往前推 ms 毫秒，期间到点的计时器都执行
export async function runFor(ms) {
  const end = now + ms;
  for (;;) {
    await drain();
    queue.sort((a, b) => a.t - b.t || a.id - b.id);
    if (!queue.length || queue[0].t > end) break;
    const next = queue.shift();
    now = Math.max(now, next.t);
    next.fn(...next.args);
  }
  now = end;
  await drain();
}

// ---------- wx / Page 替身 ----------
export const storage = new Map(), errors = [], nav = [], toasts = [];
export const stats = { maxPayload: 0 };
const LAND = { win: { windowWidth: 844, windowHeight: 390, statusBarHeight: 0, safeArea: { left: 47, right: 797, top: 0, bottom: 369 } }, menu: { top: 8, height: 32, bottom: 40, left: 750, right: 837, width: 87 } };
const PORT = { win: { windowWidth: 390, windowHeight: 844, statusBarHeight: 47, safeArea: { left: 0, right: 390, top: 47, bottom: 810 } }, menu: { top: 51, height: 32, bottom: 83, left: 296, right: 383, width: 87 } };
let screen = LAND;
export function setWindow(kind) { screen = kind === "portrait" ? PORT : kind && kind.win ? kind : LAND; }

const wxBase = {
  getStorageSync: k => (storage.has(k) ? storage.get(k) : ""),
  setStorageSync: (k, v) => storage.set(k, v),
  removeStorageSync: k => storage.delete(k),
  getWindowInfo: () => JSON.parse(JSON.stringify(screen.win)),
  getMenuButtonBoundingClientRect: () => Object.assign({}, screen.menu),
  createSelectorQuery: () => {
    const q = { in: () => q, select: () => q, selectAll: () => q, fields: () => q, boundingClientRect: cb => { q.cb = cb; return q; },
      exec: cb => { const r = [{ bottom: 84, height: 80, width: 300, node: null }]; if (q.cb) q.cb(r[0]); if (cb) cb(r); } };
    return q;
  },
  navigateTo: o => nav.push(["navigateTo", o.url]), redirectTo: o => nav.push(["redirectTo", o.url]),
  navigateBack: () => nav.push(["navigateBack"]), reLaunch: o => nav.push(["reLaunch", o.url]),
  showToast: o => toasts.push(o.title), showModal: o => { toasts.push(o.title); o.success && o.success({ confirm: false, cancel: true }); },
  canvasToTempFilePath: o => o.fail && o.fail({})
};
// 没写到的 wx 动作接口一律当成空函数（setNavigationBarTitle、vibrateShort、showShareMenu……）；
// create* / get* 这类要返回对象的接口保持"不存在"（例如没有 createWebAudioContext → 静音运行）
globalThis.wx = new Proxy(wxBase, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^(create|get|on|off)/.test(k) ? undefined : () => {}) });
let lastPageConfig = null;
globalThis.Page = cfg => { lastPageConfig = cfg; };
globalThis.App = () => {};
globalThis.getApp = () => ({ globalData: {} });
globalThis.getCurrentPages = () => [{}, {}];

function findFn(x, at = "") {
  if (typeof x === "function") return at;
  if (x && typeof x === "object") for (const k of Object.keys(x)) { const r = findFn(x[k], at + "." + k); if (r) return r; }
  return null;
}
function setPath(o, key, v) {
  const parts = key.replace(/\[(\d+)\]/g, ".$1").split(".");
  for (let i = 0; i < parts.length - 1; i++) { if (o[parts[i]] == null || typeof o[parts[i]] !== "object") o[parts[i]] = {}; o = o[parts[i]]; }
  o[parts[parts.length - 1]] = v;
}
// file：相对 pages/ 的路径（如 "story/story.js"），分包写全（"packageShare/card/card.js"）
export function makePage(file, query, { show = true } = {}) {
  lastPageConfig = null;
  require(path.join(root, "miniprogram", file.startsWith("package") ? "" : "pages", file));
  const cfg = lastPageConfig;
  const page = Object.create(cfg);
  page.route = file.replace(/\.js$/, "");
  page.data = JSON.parse(JSON.stringify(cfg.data || {}));
  page.setData = (obj, cb) => {
    const fnAt = findFn(obj);
    if (fnAt) errors.push(`setData 里有函数：${fnAt}`);
    const json = JSON.stringify(obj);
    stats.maxPayload = Math.max(stats.maxPayload, json.length);
    if (json.length > 1024 * 1024) errors.push(`setData 超过 1MB：${json.length}`);
    const o = JSON.parse(json);
    for (const k of Object.keys(o)) setPath(page.data, k, o[k]);
    if (cb) setTimeout(cb, 0);
  };
  page.onLoad && page.onLoad(query || {});
  if (show) { page.onShow && page.onShow(); page.onReady && page.onReady(); }
  return page;
}
// 每个测试独立：清空页面模块缓存（共享数据模块保留）
export function fresh() { for (const k of Object.keys(require.cache)) if (k.includes("/pages/") || k.includes("/packageShare/")) delete require.cache[k]; }
// 模拟点击：bindtap / catchtap 的 dataset
export const ev = dataset => ({ currentTarget: { dataset: dataset || {} }, target: { dataset: dataset || {} }, detail: {} });
