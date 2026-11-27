// MBTI 测试（横屏）：说明 → 一屏一题（点一下自动翻到下一题，可回上一题，自动存草稿）→ 翻牌揭晓 → 结果（标签页）。
// ?view=result 直接看上次的结果（&tab=vs&t=INFJ 打开和朋友的对比）；?vs=INFJ 从朋友邀请进来，测完直接对比。
// 题库、计分、16 型档案都在共享模块 quiz.js（env.MBTI）。
const env = require("../../shared/index.js");
const store = require("../../core/store");
const game = require("../../core/game");
const SVG = require("../../core/svg");
const AU = require("../../core/au");
const lay = require("../../core/lay");

const M = env.MBTI;
// 7 个圆圈：两端大、中间小；左边绿（同意）右边紫（不同意）
const DOTS = [40, 33, 27, 21, 27, 33, 40].map((size, i) => ({ i, size, v: M.SCALE[i].v, label: M.SCALE[i].label }));
const PICK_MS = 260, FLIP_GAP = 560;

Page({
  data: { lay: {}, mode: "", intro: null, q: null, dots: DOTS, cheer: "", rv: null, res: null, tab: "dims", sex: "f", avatar: "", friends: [], vs: null },

  onLoad(q) {
    this.setData({ lay: lay() });
    this.vsT = q.vs && M.names[q.vs] ? q.vs : "";
    const mine = q.view === "result" && store.mbti();
    if (mine) this.showResult(mine, { tab: q.tab, vs: q.t });
    else this.showIntro();
  },
  onResize() { this.setData({ lay: lay() }); },
  onUnload() { clearTimeout(this.t); (this.rvT || []).forEach(clearTimeout); },

  // ---------- 说明 ----------
  showIntro() {
    const draft = store.quizDraft(), done = draft ? Object.keys(draft.answers || {}).length : 0;
    this.setData({
      mode: "intro",
      intro: {
        terms: game.dimTerms(),
        draft: draft && done && M.MODES[draft.mode] ? { text: `继续上次的测试`, sub: `已答 ${done} / ${M.MODES[draft.mode].n}`, pct: Math.round(done / M.MODES[draft.mode].n * 100) } : null,
        modes: [
          { k: "full", rec: true, t: "专业版", n: `${M.MODES.full.n} 题 · 约 ${M.MODES.full.minutes} 分钟`, d: "结果更稳，附偏好清晰度" },
          { k: "quick", rec: false, t: "快速版", n: `${M.MODES.quick.n} 题 · 约 ${M.MODES.quick.minutes} 分钟`, d: "先快速看一眼" }
        ],
        vs: this.vsT ? { t: this.vsT, name: M.names[this.vsT] } : null
      }
    });
  },
  startMode(e) { AU.unlock(); AU.sfx("ui_tap"); store.saveQuizDraft(null); this.begin(e.currentTarget.dataset.k); },
  resume() { AU.unlock(); AU.sfx("ui_tap"); const d = store.quizDraft(); if (d && M.MODES[d.mode]) this.begin(d.mode, d); },

  // ---------- 作答：一屏一题 ----------
  begin(mode, draft) {
    this.qmode = mode;
    this.items = M.items(mode);
    this.answers = Object.assign({}, (draft && draft.answers) || {});
    // 读草稿：回到第一道没答的题（兼容 v4 按页存的草稿）
    const first = this.items.findIndex(x => this.answers[x.id] == null);
    this.idx = first < 0 ? this.items.length - 1 : first;
    this.lock = false;
    this.renderQ("");
  },
  saveDraft() { store.saveQuizDraft({ mode: this.qmode, answers: this.answers, idx: this.idx }); },
  renderQ(dir) {
    const it = this.items[this.idx], n = this.items.length, answered = Object.keys(this.answers).length;
    const sel = this.answers[it.id];
    this.setData({
      mode: "quiz",
      q: {
        id: it.id, k: `${it.id}-${dir}`, no: this.idx + 1, n, text: it.text, sel: sel == null ? 99 : sel, dir,
        pct: (answered / n * 100).toFixed(1), answered, first: this.idx === 0, canFwd: sel != null && this.idx < n - 1,
        label: M.MODES[this.qmode].label
      }
    });
  },
  pick(e) {
    if (this.lock) return;
    AU.unlock(); AU.sfx("tick");
    wx.vibrateShort && wx.vibrateShort({ type: "light" });
    const v = +e.currentTarget.dataset.v, it = this.items[this.idx];
    const before = Object.keys(this.answers).length, was = this.answers[it.id];
    this.answers[it.id] = v;
    this.saveDraft();
    this.setData({ "q.sel": v });
    this.lock = true;
    clearTimeout(this.t);
    this.t = setTimeout(() => {
      this.lock = false;
      if (this.idx < this.items.length - 1) {
        this.idx++;
        this.saveDraft();
        this.renderQ("next");
        if (was == null) this.milestone(before + 1);
      } else if (Object.keys(this.answers).length >= this.items.length) this.finish();
      else { this.idx = this.items.findIndex(x => this.answers[x.id] == null); this.renderQ("next"); }
    }, PICK_MS);
  },
  milestone(done) {
    const n = this.items.length, q = [Math.round(n / 4), Math.round(n / 2), Math.round(n * 3 / 4)].indexOf(done);
    if (q < 0) return;
    const text = ["已完成 1/4 · 凭第一反应就好", "过半了 · 想想平时的你", "只剩最后 1/4"][q];
    this.setData({ cheer: text });
    setTimeout(() => this.data.cheer === text && this.setData({ cheer: "" }), 1800);
  },
  prev() { if (this.lock || this.idx <= 0) return; this.idx--; this.saveDraft(); this.renderQ("prev"); },
  fwd() { if (this.lock || !this.data.q.canFwd) return; this.idx++; this.saveDraft(); this.renderQ("next"); },
  pause() { if (this.data.mode === "quiz") this.saveDraft(); this.showIntro(); },

  finish() {
    const res = M.score(this.answers, this.qmode);
    store.saveQuizDraft(null);
    store.saveMbti(res);
    this.showReveal(res);
  },

  // ---------- 翻牌揭晓 ----------
  showReveal(res) {
    this.result = res;
    const g = M.groups[M.groupOf(res.type)];
    this.setData({
      mode: "reveal",
      rv: { k: 0, done: false, type: res.type, name: M.names[res.type], color: g.color, deep: g.deep, group: g.name,
        cards: M.dimRows(res).map(r => ({ letter: r.letter, name: r.letterName, dim: r.name, p: r.p })) }
    });
    (this.rvT || []).forEach(clearTimeout);
    this.rvT = [1, 2, 3, 4].map(k => setTimeout(() => { AU.sfx("flip_card"); this.setData({ "rv.k": k }); }, 500 + k * FLIP_GAP));
    this.rvT.push(setTimeout(() => { AU.sfx("good"); this.setData({ "rv.done": true }); }, 500 + 5 * FLIP_GAP));
  },
  toResult() { (this.rvT || []).forEach(clearTimeout); this.showResult(this.result, { vs: this.vsT }); },

  // ---------- 结果 ----------
  showResult(res, opt = {}) {
    res = M.normalize(res);
    this.result = res;
    const type = res.type, gk = M.groupOf(type), g = M.groups[gk], prof = M.profiles[type], tf = type[2];
    const main = M.complement[tf], route = tf === "T" ? env.ROUTES.t2f : env.ROUTES.f2t;
    const best = game.recommend(type), opp = M.opposite(type);
    const friends = store.friends();
    const tabs = [{ k: "dims", t: "四个维度" }, { k: "prof", t: "类型画像" }, { k: "unlock", t: "解锁另一面" }, { k: "vs", t: "和朋友比" }];
    const tab = tabs.some(t => t.k === opt.tab) ? opt.tab : "dims";
    this.setData({
      mode: "result", tab, tabs,
      res: {
        type, letters: type.split(""), name: M.names[type], no: M.no(type), gk, g: { name: g.name, desc: g.desc, color: g.color, deep: g.deep, soft: g.soft },
        tagline: prof.tagline, desc: prof.desc, strengths: prof.strengths, blind: prof.blind, growth: prof.growth, tags: M.tags[type], freq: M.freq[type],
        dims: M.dimRows(res).map(r => ({
          name: r.name, a: r.a, an: r.an, b: r.b, bn: r.bn, left: r.left, p: r.p, w: r.p - 50, letter: r.letter, letterName: r.letterName,
          short: game.dimShort(r.d, r.letter), clar: r.clarity.label, ck: r.clarity.k
        })),
        unlock: { tag: `${tf} 解锁 ${main.to}`, title: main.title, desc: main.desc.split(" → ")[1] || main.desc, color: route.color },
        opp: { t: opp, name: M.names[opp] },
        best: best ? {
          name: best.st.POV[best.p].name, tag: best.t, story: best.st.title, same: best.same, color: best.st.POV[best.p].color,
          av: SVG.head(best.st.POV[best.p].char, "smile"), url: `/pages/story/story?id=${best.st.id}&pov=${best.p}`
        } : null,
        route: { title: route.title, url: `/pages/route/route?id=${route.id}` },
        others: ["EI", "SN", "JP"].map(d => { const k = type[M.DIMS.indexOf(d)], c = M.complement[k]; return `${k}→${c.to} ${c.title}`; }),
        modeNote: res.mode === "quick" ? "快速版 24 题" : res.mode === "full" ? "专业版 60 题" : "旧版 22 题",
        freqNote: M.FREQ_NOTE
      },
      friends: friends.map(f => f.t),
      vs: this.vsData(type, opt.vs || (friends[0] && friends[0].t))
    });
    this.paintAvatar();
  },
  vsData(type, t) {
    if (!t || !M.names[t]) return null;
    const g = M.groups[M.groupOf(t)], c = game.compare(type, t);
    return { t, name: M.names[t], color: g.color, rows: c.rows, same: c.same, line: c.line };
  },
  paintAvatar() {
    const type = this.result.type, sex = store.avatarSex();
    this.setData({ sex, avatar: SVG.char(env.ART.typeChar(type, sex), type[0] === "E" ? "smile" : "normal", "idle") });
  },
  setSex(e) { AU.sfx("ui_tap"); store.saveAvatarSex(e.currentTarget.dataset.s); this.paintAvatar(); },
  setTab(e) { AU.sfx("ui_tap"); this.setData({ tab: e.currentTarget.dataset.k }); },
  pickVs(e) { this.setData({ vs: this.vsData(this.result.type, e.currentTarget.dataset.t) }); },
  shareCard() { AU.unlock(); AU.sfx("ui_tap"); wx.navigateTo({ url: "/packageShare/card/card" }); },
  gallery() { wx.navigateTo({ url: `/packageShare/gallery/gallery?t=${this.result.type}` }); },

  // 从结果页开始故事 / 练习：替换掉测试页，退出后直接回首页
  go(e) { AU.unlock(); AU.sfx("ui_tap"); wx.redirectTo({ url: e.currentTarget.dataset.url }); },
  retest() { store.saveQuizDraft(null); this.showIntro(); },
  back() {
    if (this.data.mode === "quiz") return this.pause();
    if (this.data.mode === "reveal") return this.toResult();
    wx.navigateBack({ fail: () => wx.reLaunch({ url: "/pages/index/index" }) });
  },
  noop() {},

  onShareAppMessage() {
    const r = this.data.res;
    return r && this.data.mode === "result"
      ? { title: `我是 ${r.type}（${r.name}），测测你和我哪里一样、哪里相反`, path: `/pages/index/index?t=${r.type}` }
      : { title: "MBTI 性格修炼手册：60 题专业测试，测出你的类型", path: "/pages/index/index" };
  },
  onShareTimeline() {
    const r = this.data.res;
    return { title: r ? `我是 ${r.type}，来测测你的 MBTI` : "MBTI 性格修炼手册：测出你的类型，再去体验另一面", query: r ? `t=${r.type}` : "" };
  }
});
