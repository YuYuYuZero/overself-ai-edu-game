// 小程序版逻辑层自动通关测试：在 Node 里模拟 wx / Page / setData，用虚拟时钟把三个故事（两个视角）、
// 目录跳章、读档、全部练习关、MBTI 测试和首页各跑一遍。不需要开发者工具，也不装任何 npm 包。
//   node tools/mp-e2e.mjs            # 全部
//   node tools/mp-e2e.mjs story      # 只跑故事（story / level / quiz / land / home / toc / book / gallery）
// 检查：流程能走到结局 / 结算；setData 里不能有函数、单次不能超过 1MB；没有未捕获的异常。
// 画面（WXML/WXSS）要在微信开发者工具或真机上看，这里只验证逻辑层。
import path from "node:path";
import { root, require, drain, tick, clock, runFor, ev, storage, errors, nav, stats, makePage, fresh, setWindow } from "./lib/mp-harness.mjs";

const only = process.argv[2];

import { rng, tap, act } from "./lib/mp-player.mjs";

async function play(page, rand, label, maxSteps = 400000) {
  const log = [];
  let steps = 0;
  const t0 = clock();
  while (steps++ < maxSteps) {
    await drain();
    if (nav.length) return { log, nav: nav.splice(0), steps, mins: ((clock() - t0) / 60000).toFixed(1) };
    if (act(page, rand, log)) continue;
    if (!(await tick())) { errors.push(`${label}：卡住了（没有可点的东西，也没有计时器） mode=${page.data.mode} panel=${JSON.stringify(page.data.panel).slice(0, 200)}`); break; }
  }
  if (steps >= maxSteps) errors.push(`${label}：超过 ${maxSteps} 步还没结束`);
  return { log, nav: nav.splice(0), steps, mins: ((clock() - t0) / 60000).toFixed(1) };
}

process.on("unhandledRejection", e => errors.push("未处理的异常：" + (e && e.stack || e)));
const env = require("./shared/index.js");
const results = [];

if (!only || only === "story") {
  for (const id of Object.keys(env.STORIES)) for (const pov of ["A", "B"]) for (const seed of [1, 2]) {
    fresh(); storage.clear();
    const page = makePage("story/story.js", { id, pov });
    const r = await play(page, rng(seed * 97 + pov.charCodeAt(0)), `${id}/${pov}/${seed}`);
    // 与网页版一致：看完结局点「回到首页」后，存档回到尾声开始时（exit 会还原 _chStart），所以这里看是否到过结局页
    const G = JSON.parse(storage.get(env.STORIES[id].key) || "null");
    const end = r.log.filter(x => x.startsWith("ending:")).pop();
    const ok = !!end && r.nav.some(n => n[0] === "navigateBack");
    results.push([`故事 ${id} 从 ${pov} 开始（seed ${seed}）`, ok, `${end ? "结局" + end.slice(7) : "没到结局"}，关系 ${G && G.v.rel}，技能卡 ${G && G.cards.length}，${r.steps} 步，约 ${r.mins} 分钟`]);
    page.onUnload();
  }
}
if (!only || only === "story" || only === "auto") {
  // 自动播放：玩家只做选择、从不点"继续"，靠自动播放把《汇演前三天》走到结局；顺带检查逐字和关系提示
  fresh(); storage.clear();
  storage.set("overself.auto.v1", 1);
  const page = makePage("story/story.js", { id: "campus", pov: "B" });
  const rand = rng(21), log = [];
  let typed = 0, memos = 0, steps = 0, lastK = 0;
  while (steps++ < 200000) {
    await drain();
    if (nav.length) break;
    const d = page.data, vn = d.vn || {};
    if (vn.dialog && vn.dialog.on && vn.dialog.k !== lastK) { lastK = vn.dialog.k; if (vn.dialog.s.some(c => c.d > 0)) typed++; }
    if (vn.memo) memos++;
    const waitAuto = d.mode === "stage" && vn.adv && !d.panel && !d.inter && !d.tcard && !d.toc;
    if (!waitAuto && act(page, rand, log)) continue;
    if (!(await tick())) { errors.push("自动播放：卡住了"); break; }
  }
  const end = log.filter(x => x.startsWith("ending:")).pop();
  results.push(["自动播放", !!end && page.data.vn.auto !== false && typed > 20 && memos > 0, `不点继续也走到了结局${end ? end.slice(7) : "（没到）"}；逐字台词 ${typed} 句，出现过关系提示`]);
  nav.splice(0); page.onUnload();
}
if (!only || only === "toc") {
  // 目录：从首页打开 → 随机跳一章 → 中途存档退出 → 读档继续到结局
  for (const id of Object.keys(env.STORIES)) {
    fresh(); storage.clear();
    let page = makePage("story/story.js", { id, act: "toc" });
    await drain();
    const okToc = !!page.data.toc;
    const chips = page.data.toc.rows[1].chips;
    tap(page, chips[chips.length - 1].id);
    for (let i = 0; i < 60; i++) { await drain(); if (!act(page, rng(5), [])) await tick(); }
    page.onExit(); await drain();
    const saved = JSON.parse(storage.get(env.STORIES[id].key));
    nav.splice(0); page.onUnload(); fresh();
    page = makePage("story/story.js", { id, act: "resume" });
    // 舞台上打开目录、切视角、跳到另一章的镜面
    for (let i = 0; i < 40; i++) { await drain(); if (!act(page, rng(9), [])) await tick(); }
    page.onToc(); await drain();
    const pov = page.data.toc.povs.find(p => !p.c);
    tap(page, pov.id); await drain();
    const ch3 = page.data.toc.rows[2].chips;
    tap(page, ch3[Math.min(1, ch3.length - 1)].id);
    const r = await play(page, rng(11), `toc ${id}`);
    const end = r.log.filter(x => x.startsWith("ending:")).pop();
    results.push([`目录 / 读档 ${id}`, okToc && saved && saved.ch >= 1 && !!end, `从首页目录跳进第 2 章，中途退出存在第 ${saved && saved.ch + 1} 章；读档后切视角跳第 3 章，打到结局${end ? end.slice(7) : "（没到）"}`]);
    page.onUnload();
  }
}
if (!only || only === "level") {
  for (const rid of Object.keys(env.ROUTES)) {
    fresh(); storage.clear();
    const page = makePage("level/level.js", { route: rid, i: 0 });
    const r = await play(page, rng(3), `level ${rid}`);
    const p = JSON.parse(storage.get("complement.progress.v1"));
    const n = env.ROUTES[rid].levels.length;
    results.push([`练习路线 ${rid}`, Object.keys(p.cards).length === n, `${n} 关全部完成，星级 ${env.ROUTES[rid].levels.map(l => p.stars[l.id]).join("/")}`]);
    page.onUnload();
  }
}
if (!only || only === "quiz") {
  // 一屏一题：每道题按 pickV(题号) 作答，点完自动翻到下一题；最后一题之后进入翻牌揭晓 → 结果
  const answerAll = async (page, pickV) => {
    for (let guard = 0; guard < 200 && page.data.mode === "quiz"; guard++) { page.pick(ev({ v: pickV(page.data.q.id) })); await runFor(400); }
  };
  const M = env.MBTI;
  const lean = { E: 2, N: 1, F: 3, P: 1, I: -1, S: -1, T: -2, J: 0 }; // 偏 E N F P
  const byKey = id => lean[M.ITEMS.find(x => x.id === id).key];
  for (const mode of ["full", "quick"]) {
    fresh(); storage.clear();
    const page = makePage("quiz/quiz.js", {});
    const introOk = page.data.mode === "intro" && page.data.intro.modes.length === 2 && page.data.intro.terms.length === 4;
    page.startMode(ev({ k: mode }));
    const firstQ = page.data.q.no;
    await answerAll(page, byKey);
    const revealed = page.data.mode === "reveal" && page.data.rv.cards.length === 4;
    await runFor(4000);
    const flipped = page.data.rv.k === 4 && page.data.rv.done;
    page.toResult();
    const res = page.data.res, saved = JSON.parse(storage.get("overself.mbti.v1"));
    const ok = introOk && firstQ === 1 && revealed && flipped && page.data.mode === "result" && res.type === "ENFP" && res.dims.length === 4 && saved.v === 2 && saved.mode === mode && !!res.best && !!page.data.avatar && res.tags.length === 3 && res.freq > 0;
    results.push([`MBTI 测试（${M.MODES[mode].label}）`, ok, `${M.items(mode).length} 题一屏一题 → 翻牌 ${page.data.rv.cards.map(c => c.letter).join("")} → ${res.type} ${res.name}（${res.g.name}，No.${res.no}）；${res.dims.map(d => d.p + "%" + d.letterName).join(" ")}；推荐：${res.best && res.best.name}`]);
  }
  // 中途暂停 → 草稿 → 继续（回到第一道没答的题）；上一题能改答案；全选「说不准」按官方规则得 INFP
  fresh(); storage.clear();
  {
    const page = makePage("quiz/quiz.js", {});
    page.startMode(ev({ k: "full" }));
    for (let i = 0; i < 6; i++) { page.pick(ev({ v: 0 })); await runFor(400); }
    page.prev(); const back = page.data.q.no; const keepSel = page.data.q.sel;
    page.pause();
    const draft = JSON.parse(storage.get("overself.quiz.draft.v2"));
    fresh();
    const p2 = makePage("quiz/quiz.js", {});
    const hasResume = !!p2.data.intro.draft;
    p2.resume();
    const resumedAt = p2.data.q.no;
    await answerAll(p2, () => 0);
    await runFor(4000); p2.toResult();
    results.push(["测试草稿与平分规则", Object.keys(draft.answers).length === 6 && back === 6 && keepSel === 0 && hasResume && resumedAt === 7 && p2.data.res.type === "INFP" && !storage.has("overself.quiz.draft.v2"),
      `暂停时已答 ${Object.keys(draft.answers).length} 题，从第 ${resumedAt} 题继续；全中立 → ${p2.data.res.type}`]);
  }
  // 旧版存档（22 题二选一）能直接打开结果页；四个标签页都有内容
  fresh(); storage.clear();
  storage.set("overself.mbti.v1", JSON.stringify({ type: "ISTJ", score: { E: 1, I: 4, S: 4, N: 1, T: 5, F: 2, J: 4, P: 1 } }));
  {
    const page = makePage("quiz/quiz.js", { view: "result" });
    const tabs = page.data.tabs.map(t => t.k);
    for (const k of tabs) page.setTab(ev({ k }));
    results.push(["读取 v1 存档", page.data.mode === "result" && page.data.res.type === "ISTJ" && page.data.res.dims[0].p === 80 && tabs.length === 4 && page.data.tab === "vs" && page.data.vs === null,
      `ISTJ：${page.data.res.dims.map(d => d.p + "%").join(" / ")}；${page.data.res.modeNote}；另一面 ${page.data.res.opp.t}`]);
    page.setSex(ev({ s: "m" }));
  }
  // 分享卡片：用记录调用的假画布把卡牌、报告、封面各画一遍（真机绘制要在开发者工具 / 手机上看）
  {
    const calls = [];
    const grad = () => ({ addColorStop() {} });
    const ctx = new Proxy({}, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === "measureText") return s => ({ width: String(s).length * 20 });
        if (k === "createLinearGradient" || k === "createRadialGradient") return grad;
        return (...a) => { calls.push(k); };
      },
      set(t, k, v) { t[k] = v; return true; }
    });
    const SC = env.ShareCard, img = { width: 680, height: 1060 };
    const d = SC.data(M.normalize(JSON.parse(storage.get("overself.mbti.v1"))), { footer: "微信搜索" });
    SC.card(ctx, d, { portrait: img, logo: img, qr: null });
    SC.poster(ctx, d, { portrait: img, logo: img, qr: img });
    SC.cover(ctx, d, { portrait: img });
    const fs = await import("node:fs");
    const missing = [];
    for (const t of Object.keys(M.names)) for (const sx of ["f", "m"]) if (!fs.existsSync(path.join(root, `miniprogram/packageShare/portraits/${t}-${sx}.png`))) missing.push(`${t}-${sx}`);
    results.push(["分享卡片绘制", calls.includes("fillText") && calls.includes("drawImage") && !missing.length && d.no === "09" && d.tags.length === 3 && d.opp === "ENFP",
      `卡牌 + 报告 + 封面共 ${calls.length} 次绘制调用；No.${d.no} ${d.tags.join("/")}，另一面 ${d.opp}；形象图 ${missing.length ? "缺 " + missing.join(",") : "32 张齐全"}`]);
    fresh();
    const card = makePage("packageShare/card/card.js", {});
    await drain();
    card.setKind(ev({ k: "poster" })); card.setSex(ev({ s: "f" }));
    const sh = card.onShareAppMessage();
    results.push(["分享卡片页", card.data.type === "ISTJ" && card.data.kind === "poster" && /t=ISTJ/.test(sh.path), `${sh.title}（${sh.path}）`]);
  }
}
if (!only || only === "land") {
  // 窗口从竖着变成横着（电脑端、分屏）：onResize 后 lay 切到 land，立绘按舞台高度重新算；横着把一关练习打完
  fresh(); storage.clear();
  setWindow("portrait");
  const page = makePage("level/level.js", { route: "f2t", i: "0" });
  const portrait = page.data.lay;
  setWindow("land");
  page.onResize();
  const land = page.data.lay;
  const r = await play(page, rng(5), "level f2t landscape");
  results.push(["横屏", !portrait.land && land.land && land.sw > 0 && land.sw !== portrait.sw && /--sl:/.test(land.vars) && page.data.mode === "result",
    `竖屏立绘宽 ${portrait.sw}px → 横屏 ${land.sw}px；横屏打完一关：${page.data.result && page.data.result.head}`]);
  page.onUnload();
}
if (!only || only === "home") {
  // 首页：没测过 / 测过；朋友邀请（?t=）→ 记下朋友 → 测完能对比；今日一练打卡
  fresh(); storage.clear();
  let page = makePage("index/index.js", {});
  const d0 = page.data;
  const okNew = d0.tiles.length === 4 && d0.hero.bg.startsWith("data:image/svg+xml;base64,") && /quiz/.test(d0.cta.main.url) && !d0.mine && !!d0.daily.text;
  page.checkIn();
  const streak = page.data.daily.streak, done = page.data.daily.done;
  fresh();
  page = makePage("index/index.js", { t: "infj" });
  const inv = page.data.invite;
  page.inviteGo();
  const go = nav.splice(0).pop();
  storage.set("overself.mbti.v1", JSON.stringify({ v: 2, mode: "full", type: "ENTP", pct: { EI: 70, SN: 30, TF: 70, JP: 40 }, at: 1 }));
  fresh();
  const q = makePage("quiz/quiz.js", { view: "result", tab: "vs", t: "INFJ" });
  const vs = q.data.vs;
  fresh();
  page = makePage("index/index.js", {});
  const d1 = page.data, share = page.onShareAppMessage();
  results.push(["首页", okNew && streak === 1 && done && inv && inv.t === "INFJ" && go[1] === "/pages/quiz/quiz?vs=INFJ" && vs && vs.t === "INFJ" && vs.rows.length === 4 && d1.mine.type === "ENTP" && /t=ENTP/.test(share.path),
    `菜单 ${d1.tiles.map(t => t.title).join("/")}；今日一练打卡 ${streak} 天；朋友 INFJ 邀请 → ${go[1]}；ENTP × INFJ ${vs && vs.same}/4 相同；主按钮「${d1.cta.main.text}」`]);
}
if (!only || only === "book") {
  // 书架：每个故事一个对页 + 最后的「下一册」；点箭头翻页（动画后换页）、拖动翻页（WXS 回调 dragEnd）、页码点跳转
  fresh(); storage.clear();
  const page = makePage("stories/stories.js", { id: "week" });
  const n = page.data.n, i0 = page.data.i;
  page.next(); const turning = page.data.turn; await runFor(800);
  const i1 = page.data.i;
  page.dragStart({ dir: "prev" }); page.dragEnd({ dir: "prev", commit: true }); await runFor(500);
  const i2 = page.data.i;
  page.dragEnd({ dir: "next", commit: false }); await runFor(500);
  const i3 = page.data.i;
  page.jump(ev({ i: n - 1 }));
  const last = page.data.spreads[page.data.i];
  page.go(ev({ url: page.data.spreads[0].povs[0].url }));
  const go = nav.splice(0).pop();
  results.push(["书架翻页", n === Object.keys(env.STORIES).length + 1 && i0 === 1 && turning === "next" && i1 === 2 && i2 === 1 && i3 === 1 && last.kind === "soon" && /story\?id=campus&pov=A/.test(go[1]),
    `${n} 个对页；从《那一周》打开，点 › 到第 ${i1 + 1} 页，拖回第 ${i2 + 1} 页，没拖过去停在第 ${i3 + 1} 页；最后一页是「下一册」`]);
}
if (!only || only === "gallery") {
  // 图鉴：你自己的类型 + 玩过的故事角色 + 朋友
  fresh(); storage.clear();
  storage.set("overself.mbti.v1", JSON.stringify({ v: 2, mode: "full", type: "ENFP", pct: { EI: 70, SN: 30, TF: 30, JP: 40 }, at: 1 }));
  storage.set("overself.friends.v1", JSON.stringify([{ t: "INTJ", at: 1 }]));
  storage.set("complement.campus.v1", JSON.stringify({ story: "campus", start: "A", ch: 1, seen: { "A:0:live": 1 }, cards: [] }));
  const page = makePage("packageShare/gallery/gallery.js", { t: "ESFP" });
  const open = page.data.open;
  page.close(); page.tap(ev({ t: "ISTJ" }));
  const istj = page.data.open;
  results.push(["人格图鉴", page.data.got === 3 && page.data.cards.length === 16 && open && open.t === "ESFP" && !open.has && istj.has && /陈屿/.test(istj.how) && /另一面/.test(istj.rel),
    `已收集 ${page.data.got}/16：${page.data.cards.filter(c => c.has).map(c => `${c.t}(${c.badge})`).join("、")}；ISTJ：${istj.rel}`]);
}
console.log("\n小程序逻辑层测试");
for (const [name, ok, note] of results) console.log(`${ok ? "✅" : "❌"} ${name}  ${note}`);
console.log(`单次 setData 最大 ${(stats.maxPayload / 1024).toFixed(0)} KB`);
if (errors.length) { console.log("\n问题："); [...new Set(errors)].slice(0, 30).forEach(e => console.log(" - " + e)); }
process.exit(errors.length || results.some(r => !r[1]) ? 1 : 0);
