// 人格图鉴（分包，直接用分包里的 16 型 × 男女形象 PNG）：16 张卡，按 NT / NF / SJ / SP 排两行。
// 收集来源：你自己的类型、玩过的故事角色、从分享进来的朋友（core/game.js › collection）。没收集的卡是灰的，也能点开看。
// ?t=ENFP 打开时直接弹出那一张。
const env = require("../../shared/index.js");
const store = require("../../core/store");
const game = require("../../core/game");
const lay = require("../../core/lay");
const AU = require("../../core/au");

const M = env.MBTI;
const SRC = { me: "你", char: "", friend: "朋友" };

Page({
  data: { lay: {}, sex: "f", cards: [], got: 0, open: null },

  onLoad(q) {
    this.setData({ lay: lay(), sex: store.avatarSex() });
    this.want = q && q.t;
  },
  onShow() { this.build(); if (this.want) { this.show(this.want); this.want = null; } },
  onResize() { this.setData({ lay: lay() }); },

  build() {
    const got = game.collection(), mine = store.mbti(), sex = this.data.sex;
    const opp = mine && M.opposite(mine.type);
    const cards = M.ORDER.map(t => {
      const g = M.groups[M.groupOf(t)], src = got[t] || [];
      const first = src.find(s => s.k === "me") || src[0];
      return {
        t, no: M.no(t), name: M.names[t], color: g.color, deep: g.deep, group: g.name, has: src.length > 0,
        img: `/packageShare/portraits/${t}-${first && first.k === "me" ? store.avatarSex() : sex}.png`,
        badge: first ? (first.k === "char" ? first.text : SRC[first.k]) : "", me: !!(mine && mine.type === t), opp: t === opp
      };
    });
    this.setData({ cards, got: cards.filter(c => c.has).length });
  },
  setSex(e) { AU.sfx("ui_tap"); this.setData({ sex: e.currentTarget.dataset.s }, () => this.build()); },

  // 卡片详情
  tap(e) { AU.unlock(); AU.sfx("flip_card"); this.show(e.currentTarget.dataset.t); },
  show(t) {
    if (!M.names[t]) return;
    const c = this.data.cards.find(x => x.t === t), prof = M.profiles[t], src = game.collection()[t] || [], mine = store.mbti();
    // 故事里同型的角色
    const chars = [];
    for (const st of store.list()) for (const p of ["A", "B"]) if (st.POV[p].tag === t) chars.push({ name: st.POV[p].name, story: st.title, url: `/pages/stories/stories?id=${st.id}` });
    const how = c.has
      ? src.map(s => (s.k === "me" ? "你的测试结果" : s.k === "friend" ? "朋友分享给你的" : `在《${s.story}》里当过${s.text}`)).join("；")
      : chars.length ? `在《${chars[0].story}》里，用${chars[0].name}的视角玩一章就能收集` : "邀请这个类型的朋友来测，就能收集";
    let rel = "";
    if (mine && mine.type === t) rel = "这是你";
    else if (mine && M.opposite(mine.type) === t) rel = "你的另一面：四个字母全部相反";
    else if (mine) { const same = t.split("").filter((x, i) => x === mine.type[i]).length; rel = `和你有 ${same} 个字母相同`; }
    this.setData({
      open: Object.assign({}, c, { tagline: prof.tagline, strengths: prof.strengths, blind: prof.blind, tags: M.tags[t], freq: M.freq[t], how, rel, chars, hasMine: !!mine })
    });
  },
  close() { this.setData({ open: null }); },
  goStory(e) { const url = e.currentTarget.dataset.url; this.setData({ open: null }); wx.navigateTo({ url }); },
  test() { this.setData({ open: null }); wx.navigateTo({ url: "/pages/quiz/quiz" }); },
  back() { wx.navigateBack({ fail: () => wx.reLaunch({ url: "/pages/index/index" }) }); },
  noop() {},

  onShareAppMessage() {
    const mine = store.mbti();
    return { title: `我的人格图鉴收集了 ${this.data.got} / 16，你是哪一型？`, path: mine ? `/pages/index/index?t=${mine.type}` : "/pages/index/index" };
  }
});
