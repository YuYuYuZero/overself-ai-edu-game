// 小程序界面截图预览（不需要微信开发者工具）：在 Node 里跑页面逻辑（tools/lib/mp-harness.mjs），
// 把 WXML + 页面数据渲染成 HTML（tools/lib/wxml.mjs），再用无头 Chrome 按手机横屏尺寸截图。
//   node tools/mp-preview.mjs              # 全部场景 → tools/shots/mp-*.png
//   node tools/mp-preview.mjs home book    # 名字里含 home 或 book 的场景
// 只是近似：WXS 拖拽、canvas、真机字体不在这里体现，最终效果以开发者工具 / 真机为准。
import fs from "node:fs";
import path from "node:path";
import { root, makePage, fresh, storage, errors, runFor, drain, ev, setWindow, nav } from "./lib/mp-harness.mjs";
import { createRenderer, wxss } from "./lib/wxml.mjs";
import { launch } from "./lib/chrome.mjs";
import { rng, act } from "./lib/mp-player.mjs";
import { tick } from "./lib/mp-harness.mjs";

const out = path.join(root, "tools/shots");
fs.mkdirSync(out, { recursive: true });
const want = process.argv.slice(2);
const MP = path.join(root, "miniprogram");

function html(page, W) {
  const route = page.route.startsWith("package") ? page.route : "pages/" + page.route;
  const css = wxss([path.join(MP, "app.wxss"), path.join(MP, route + ".wxss")], W);
  const body = createRenderer(MP).render(route + ".wxml", page.data);
  return `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${body}</body>`;
}

// 预置存档：做过测试（ENFP），玩过校园篇第一章
const M = () => storage.get("overself.mbti.v1");
function seedTested(type = "ENFP") {
  const pct = { EI: type[0] === "E" ? 72 : 30, SN: type[1] === "S" ? 64 : 33, TF: type[2] === "T" ? 70 : 18, JP: type[3] === "J" ? 66 : 41 };
  storage.set("overself.mbti.v1", JSON.stringify({ v: 2, mode: "full", type, pct, at: Date.now() }));
}

const SCENES = [];
// css：截图前追加的样式（比如把翻页动画定格在中途）
const scene = (name, fn, win, css) => SCENES.push({ name, fn, win, css });

scene("home-new", async () => makePage("index/index.js", {}));
scene("home-tested", async () => { seedTested(); return makePage("index/index.js", {}); });
scene("home-daily", async () => { seedTested("ISTJ"); const p = makePage("index/index.js", {}); p.openDaily(); p.checkIn(); return p; });
scene("home-invite", async () => makePage("index/index.js", { t: "INFJ" }));
scene("book-first", async () => makePage("stories/stories.js", {}));
scene("book-tested", async () => {
  seedTested("ISTJ");
  storage.set("complement.campus.v1", JSON.stringify({ story: "campus", start: "A", ch: 1, v: {}, f: {}, picks: {}, firsts: {}, cards: [{ title: "x", pov: "A", ch: "c" }], history: [], snaps: {}, seen: { "A:0:live": 1 } }));
  storage.set("overself.endings.v1", JSON.stringify({ campus: ["best"] }));
  return makePage("stories/stories.js", {});
});
scene("book-flipping", async () => { const p = makePage("stories/stories.js", { id: "week" }); p.next(); return p; }, null,
  ".leaf-n.go{animation:none!important;transform:rotateY(-62deg)!important}.leaf.go .shade{animation:none!important;opacity:.25!important}");
scene("book-last", async () => { const p = makePage("stories/stories.js", {}); p.jump(ev({ i: 3 })); return p; });
scene("book-small", async () => makePage("stories/stories.js", {}), { win: { windowWidth: 667, windowHeight: 375, statusBarHeight: 0, safeArea: { left: 0, right: 667, top: 0, bottom: 375 } }, menu: { top: 8, height: 32, bottom: 40, left: 573, right: 660, width: 87 } });
scene("quiz-intro", async () => makePage("quiz/quiz.js", {}));
scene("quiz-intro-draft", async () => { storage.set("overself.quiz.draft.v2", JSON.stringify({ mode: "full", answers: { 1: 2, 2: 1, 3: -1 }, page: 0 })); return makePage("quiz/quiz.js", { vs: "INFJ" }); });
scene("quiz-ask", async () => { const p = makePage("quiz/quiz.js", {}); p.startMode(ev({ k: "full" })); for (let i = 0; i < 14; i++) { p.pick(ev({ v: (i % 7) - 3 })); await runFor(400); } p.pick(ev({ v: 2 })); await runFor(100); return p; });
scene("quiz-reveal-mid", async () => { const p = makePage("quiz/quiz.js", {}); p.startMode(ev({ k: "quick" })); for (let i = 0; i < 24; i++) { p.pick(ev({ v: i % 3 ? 2 : -1 })); await runFor(400); } await runFor(1800); return p; });
scene("quiz-reveal-done", async () => { const p = makePage("quiz/quiz.js", {}); p.startMode(ev({ k: "quick" })); for (let i = 0; i < 24; i++) { p.pick(ev({ v: i % 3 ? 2 : -1 })); await runFor(400); } await runFor(5000); return p; });
for (const tab of ["dims", "prof", "unlock"]) scene("result-" + tab, async () => { seedTested("ENFP"); return makePage("quiz/quiz.js", { view: "result", tab }); });
scene("result-vs", async () => { seedTested("ISTJ"); storage.set("overself.friends.v1", JSON.stringify([{ t: "ENFP", at: 1 }, { t: "INFJ", at: 0 }])); return makePage("quiz/quiz.js", { view: "result", tab: "vs" }); });
scene("result-vs-empty", async () => { seedTested("INTP"); return makePage("quiz/quiz.js", { view: "result", tab: "vs" }); });
function seedCollection() {
  seedTested("ENFP");
  storage.set("overself.friends.v1", JSON.stringify([{ t: "INTJ", at: 1 }]));
  storage.set("complement.campus.v1", JSON.stringify({ story: "campus", start: "A", ch: 1, v: {}, f: {}, picks: {}, firsts: {}, cards: [], history: [], snaps: {}, seen: { "A:0:live": 1 } }));
}
scene("gallery", async () => { seedCollection(); return makePage("packageShare/gallery/gallery.js", {}); });
scene("gallery-detail", async () => { seedCollection(); return makePage("packageShare/gallery/gallery.js", { t: "ISTJ" }); });
scene("gallery-lock", async () => { seedCollection(); return makePage("packageShare/gallery/gallery.js", { t: "ESFP" }); });
// 分享卡片：直接在 Chrome 的 canvas 上用共享绘制代码画（和真机同一份 share-card.js），人物用小程序分包里的 PNG
function canvasPage(kind, types, sex = "f") {
  const pr = t => `file://${root}/miniprogram/packageShare/portraits/${t}-${sex}.png`;
  const boxes = types.map((t, i) => `<canvas id="c${i}"></canvas>`).join("");
  return { html: `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#333;display:flex;gap:8px;padding:8px;align-items:flex-start">${boxes}
<script>window.localStorage=window.localStorage</script><script src="file://${root}/demo/quiz.js"></script><script src="file://${root}/demo/share-card.js"></script>
<script>
const load = s => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = s; });
(async () => {
  const SC = window.ShareCard, M = window.MBTI, types = ${JSON.stringify(types)};
  for (let i = 0; i < types.length; i++) {
    const t = types[i], pct = { EI: t[0]==="E"?72:30, SN: t[1]==="S"?64:33, TF: t[2]==="T"?70:18, JP: t[3]==="J"?66:41 };
    const d = SC.data({ v: 2, mode: "full", type: t, pct }, { footer: "微信搜索「MBTI 性格修炼手册」" });
    const [p, logo] = await Promise.all([load(${JSON.stringify(pr("X"))}.replace("X-", t + "-")), load("file://${root}/miniprogram/img/logo-icon.png")]);
    const cv = document.getElementById("c" + i), w = "${kind}" === "cover" ? SC.CW : SC.W, h = "${kind}" === "cover" ? SC.CH : SC.H;
    cv.width = w; cv.height = h; const disp = ${kind === "cover" ? 1 : 0} ? 1 : 370 / 1200; cv.style.width = w * disp + "px"; cv.style.height = h * disp + "px";
    SC["${kind}"](cv.getContext("2d"), d, { portrait: p, logo });
  }
  document.body.dataset.done = 1;
})();
</script>` };
}
scene("share-card", async () => canvasPage("card", ["ENFP", "ISTJ", "INTJ", "ESTP"]), { win: { windowWidth: 980, windowHeight: 390 }, menu: {} });
scene("share-poster", async () => canvasPage("poster", ["ENFP", "INFJ"]), { win: { windowWidth: 980, windowHeight: 390 }, menu: {} });
scene("share-cover", async () => canvasPage("cover", ["ENFP"]), { win: { windowWidth: 520, windowHeight: 420 }, menu: {} });
// 分享卡片页：先用 Chrome 把一张卡画成 PNG，当作页面里的预览图
async function cardPng(type, kind = "card") {
  const pg = canvasPage(kind, [type]), f = path.join(out, `tmp-${kind}.html`), png = path.join(out, `tmp-${kind}-${type}.png`);
  fs.writeFileSync(f, pg.html.replace("370 / 1200", "600 / 1200"));
  await b.size(375, 600);
  await b.open("file://" + f, 300);
  await b.eval("new Promise(r => { const t = setInterval(() => { if (document.body.dataset.done) { clearInterval(t); r(); } }, 50); })", 200);
  const r = await b.send("Page.captureScreenshot", { format: "png", clip: { x: 8, y: 8, width: 375, height: 600, scale: 2 } });
  fs.writeFileSync(png, Buffer.from(r.data, "base64"));
  await b.size(844, 390);
  return "file://" + png;
}
scene("share-page", async () => { seedTested("ENFP"); const img = await cardPng("ENFP"); const p = makePage("packageShare/card/card.js", {}); p.setData({ img, loading: false, failed: false }); return p; });
// 自动玩到某个画面（pred 为真）为止，再让逐字打完
async function driveUntil(page, pred, seed = 3, max = 60000) {
  const rand = rng(seed), log = [];
  for (let i = 0; i < max; i++) {
    await drain();
    if (pred(page.data)) { await runFor(2600); return page; }
    if (act(page, rand, log)) continue;
    if (!(await tick())) break;
  }
  console.log("  （没到目标画面）");
  return page;
}
const story = (q, pred, seed) => async () => driveUntil(makePage("story/story.js", q), pred, seed);
scene("story-intro", async () => makePage("story/story.js", { id: "campus", pov: "B" }));
scene("story-dialog", story({ id: "campus", pov: "B" }, d => d.mode === "stage" && d.vn.dialog.on && !d.panel && d.vn.sprites.length >= 2));
scene("story-choice", story({ id: "campus", pov: "A" }, d => d.panel && d.panel.blocks.some(b => b.k === "opts") && !d.panel.big));
scene("story-memo", story({ id: "work", pov: "B" }, d => !!(d.vn && d.vn.memo) && d.vn.dialog.on));
scene("story-mirror", async () => { const p = makePage("story/story.js", { id: "campus", pov: "B" }); await driveUntil(p, d => d.inter && d.inter.cls === "mirror-it"); return p; });
scene("story-review", story({ id: "campus", pov: "B" }, d => d.mode === "page" && d.view && d.view.type === "review"));
scene("story-ending", story({ id: "campus", pov: "A" }, d => d.mode === "page" && d.view && d.view.type === "ending", 7));
scene("story-toc", async () => { const p = await driveUntil(makePage("story/story.js", { id: "week", pov: "A" }), d => d.mode === "stage" && d.vn.dialog.on); p.onToc(); return p; });
scene("level-play", async () => driveUntil(makePage("level/level.js", { route: "t2f", i: 0 }), d => d.panel && d.panel.blocks.some(b => b.k === "opts")));
scene("level-result", async () => driveUntil(makePage("level/level.js", { route: "f2t", i: 1 }), d => d.mode === "result"));
scene("route", async () => { seedTested("ISTJ"); storage.set("complement.progress.v1", JSON.stringify({ stars: { "t2f-1": 3 }, cards: { "t2f-1": 1 } })); return makePage("route/route.js", {}); });
scene("cards", async () => { storage.set("complement.progress.v1", JSON.stringify({ stars: { "t2f-1": 3, "f2t-1": 2 }, cards: { "t2f-1": 1, "f2t-1": 1 } }));
  storage.set("complement.campus.v1", JSON.stringify({ story: "campus", start: "A", ch: 1, cards: [{ title: "先看见人，再排人", points: ["「找别人吧」之前，先看她的眼睛和手", "对方慌的时候，要的是同伴，不是方案", "一个玩笑好不好笑，要看被笑的那个人"], pov: "A", ch: "第一章 · 她说不跳了" }], seen: {} }));
  return makePage("cards/cards.js", {}); });
scene("cards-empty", async () => makePage("cards/cards.js", {}));
scene("home-portrait", async () => { seedTested(); return makePage("index/index.js", {}); }, "portrait");

const b = await launch({ width: 844, height: 390, scale: 2 });
for (const s of SCENES) {
  if (want.length && !want.some(w => s.name.includes(w))) continue;
  fresh(); storage.clear(); nav.splice(0);
  setWindow(s.win);
  const W = s.win === "portrait" ? 390 : s.win && s.win.win ? s.win.win.windowWidth : 844;
  const H = s.win === "portrait" ? 844 : s.win && s.win.win ? s.win.win.windowHeight : 390;
  await b.size(W, H);
  const page = await s.fn();
  await drain();
  const file = path.join(out, `mp-${s.name}.html`);
  fs.writeFileSync(file, page.html || (html(page, W) + (s.css ? `<style>${s.css}</style>` : "")));
  await b.open("file://" + file, 300);
  // 等图片都解码完、入场动画走完
  await b.eval("Promise.race([Promise.all([...document.images].map(i => i.complete && i.naturalWidth ? 0 : new Promise(r => { i.onload = i.onerror = r; }))), new Promise(r => setTimeout(r, 4000))])", 700);
  await b.shot(path.join(out, `mp-${s.name}.png`), false);
  console.log("✓", s.name);
  page.onUnload && page.onUnload();
}
if (b.errors.length) console.log("页面报错：", b.errors.slice(0, 5));
if (errors.length) console.log("逻辑层问题：", [...new Set(errors)].slice(0, 10));
b.close();
export { seedTested, M, ev, runFor };
