// 剧情故事 = 一本可以翻的书（横屏）：每个故事是一个对页——左页是插画（场景 + 两位主角），右页是简介和两个视角。
// 翻页：手指拖动书页（stories.wxs 在视图层跟手转动，松手后回调 dragEnd），或点两侧箭头（CSS 动画）。
// ?id=campus 直接翻到那一册。最后一个对页是「下一册」预告（E/I、S/N、J/P）。
const env = require("../../shared/index.js");
const AU = require("../../core/au");
const SVG = require("../../core/svg");
const store = require("../../core/store");
const game = require("../../core/game");
const lay = require("../../core/lay");

const M = env.MBTI;
const NO = ["壹", "贰", "叁", "肆", "伍", "陆"];
const FLIP_MS = 720, SETTLE_MS = 380;

const firstBg = st => {
  const c = st.chapters[0], n = (c.seq || c[st.defaultStart || "A"] || []).find(x => x.bg);
  return st.cover || (n && n.bg);
};
// 书的尺寸：高度让开顶部导航和底部页码点，单页宽不超过高度
function size(L) {
  if (!L.land) { const pw = Math.round((L.W - L.sl - L.sr - 12) / 2); return { pw, bh: Math.round(Math.min(pw * 1.7, L.H - L.capB - 60)), bw: pw * 2 }; }
  const bh = Math.round(L.H - L.capB - 6 - 34 - 10);
  const pw = Math.round(Math.max(200, Math.min((L.W - L.sl - L.sr - 96) / 2, bh * 1.04)));
  return { pw, bh, bw: pw * 2 };
}

Page({
  data: { lay: {}, book: {}, spreads: [], i: 0, n: 0, k: 0, turn: "", hint: false },

  onLoad(q) {
    const L = lay();
    this.want = q && q.id;
    this.setData({ lay: L, book: size(L) });
    this.build();
    try { if (!wx.getStorageSync("overself.bookHint.v1")) { this.setData({ hint: true }); wx.setStorageSync("overself.bookHint.v1", 1); } } catch (e) {}
  },
  onShow() { AU.bgm("home"); AU.amb(null); AU.heart(0); if (this.built) this.build(); this.built = true; },
  onResize() { const L = lay(); this.setData({ lay: L, book: size(L), k: this.data.k + 1 }); },
  onUnload() { clearTimeout(this.flipT); },

  build() {
    const mine = store.mbti(), rec = mine && game.recommend(mine.type), ends = store.endings();
    const sts = store.list();
    const spreads = sts.map((st, idx) => {
      const P = st.POV, g = store.saved(st.id), started = g && (g.ch > 0 || Object.keys(g.seen || {}).length);
      const cards = ((store.raw(st.id) || {}).cards || []).length, done = (ends[st.id] || []).length;
      return {
        kind: "story", id: st.id, no: NO[idx], title: st.title, blurb: st.blurb,
        tag: `${st.tag.split(" · ")[0]} · 约 ${st.minutes} 分钟 · ${st.chapters.length} 章`,
        cover: SVG.bg(firstBg(st)), chars: ["A", "B"].map(p => SVG.char(P[p].char, "normal")),
        badge: rec && rec.st.id === st.id ? "为你推荐" : st.order === 1 ? "推荐首玩" : "",
        povs: ["A", "B"].map(p => ({
          p, name: P[p].name, tag: P[p].tag, role: M.names[P[p].tag] || "", color: P[p].color, av: SVG.head(P[p].char, "smile"),
          rec: !!(rec && rec.st.id === st.id && rec.p === p), url: `/pages/story/story?id=${st.id}&pov=${p}`
        })),
        resume: started ? { text: `继续 · ${(st.chapters[g.ch] || {}).title.split(" · ")[0]}`, url: `/pages/story/story?id=${st.id}&act=resume` } : null,
        toc: `/pages/story/story?id=${st.id}&act=toc`,
        stats: [cards ? `技能卡 ${cards}` : "", done ? `结局 ${done}` : ""].filter(Boolean).join(" · "),
        pageL: idx * 2 + 1, pageR: idx * 2 + 2
      };
    });
    const k = sts.length;
    spreads.push({
      kind: "soon", no: NO[k], pageL: k * 2 + 1, pageR: k * 2 + 2,
      items: ["E", "I", "S", "N", "J", "P"].map(x => { const c = M.complement[x]; return { from: x, to: c.to, title: c.title, desc: c.desc.split(" → ")[1] || c.desc }; })
    });
    let i = this.data.i;
    if (this.want) { const j = spreads.findIndex(s => s.id === this.want); if (j >= 0) i = j; this.want = null; }
    this.setData({ spreads, n: spreads.length, i: Math.min(i, spreads.length - 1) });
  },

  go(e) {
    const url = e.currentTarget.dataset.url;
    if (!url || this.data.turn) return;
    AU.unlock(); AU.sfx("ui_tap");
    wx.navigateTo({ url });
  },
  back() { wx.navigateBack({ fail: () => wx.reLaunch({ url: "/pages/index/index" }) }); },

  // ---------- 翻页 ----------
  // 点箭头：叶片走 CSS 动画，结束后换页（k + 1 让书页节点重建，清掉拖动时 WXS 写上的样式）
  turnTo(dir) {
    const { i, n, turn } = this.data;
    if (turn || (dir === "next" ? i >= n - 1 : i <= 0)) return;
    AU.unlock(); AU.sfx("page_turn");
    this.setData({ turn: dir, hint: false });
    clearTimeout(this.flipT);
    this.flipT = setTimeout(() => this.setData({ i: i + (dir === "next" ? 1 : -1), turn: "", k: this.data.k + 1 }), FLIP_MS);
  },
  next() { this.turnTo("next"); },
  prev() { this.turnTo("prev"); },
  jump(e) {
    const j = +e.currentTarget.dataset.i, { i } = this.data;
    if (j === i || this.data.turn) return;
    if (Math.abs(j - i) === 1) return this.turnTo(j > i ? "next" : "prev");
    AU.sfx("page_turn");
    this.setData({ i: j, k: this.data.k + 1 });
  },
  // WXS 回调：开始拖动 / 松手（commit = 翻过去了）
  dragStart() { AU.unlock(); AU.sfx("page_turn"); if (this.data.hint) this.setData({ hint: false }); },
  dragEnd(o) {
    clearTimeout(this.flipT);
    this.flipT = setTimeout(() => {
      const { i, n, k } = this.data;
      const d = o && o.commit ? (o.dir === "next" ? 1 : -1) : 0;
      this.setData({ i: Math.max(0, Math.min(n - 1, i + d)), k: k + 1 });
    }, SETTLE_MS);
  },

  onShareAppMessage() {
    const s = this.data.spreads[this.data.i];
    return { title: s && s.title ? `《${s.title}》：同一件事，先当说的人，再当听的人` : "MBTI 性格修炼手册 · 剧情故事", path: s && s.id ? `/pages/stories/stories?id=${s.id}` : "/pages/stories/stories" };
  }
});
