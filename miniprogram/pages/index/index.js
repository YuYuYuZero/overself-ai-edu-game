// 首页 = 游戏标题画面（横屏）：左边标题与主按钮，中间两位主角，右边菜单（故事 / 练习 / 图鉴 / 技能卡），左下今日一练。
// 从朋友分享进来时带 ?t=ENFP：记下朋友的类型，弹出邀请。
const env = require("../../shared/index.js");
const AU = require("../../core/au");
const SVG = require("../../core/svg");
const store = require("../../core/store");
const game = require("../../core/game");
const lay = require("../../core/lay");

const M = env.MBTI;

Page({
  data: { lay: {}, muted: false, hero: {}, mine: null, cta: null, tiles: [], daily: null, dailyOpen: false, invite: null, sum: {} },

  onLoad(q) {
    wx.showShareMenu && wx.showShareMenu({ menus: ["shareAppMessage", "shareTimeline"] });
    this.setData({
      lay: lay(),
      hero: { bg: SVG.bg("classroom_evening"), chars: [SVG.char("chenyu", "normal", "idle"), SVG.char("xiaoman", "smile", "idle")] }
    });
    const t = q && q.t && store.addFriend(q.t);
    if (t) this.showInvite(t);
  },
  onResize() { this.setData({ lay: lay() }); },

  onShow() {
    AU.bgm("home"); AU.amb(null); AU.heart(0);
    const mine = store.mbti(), sum = game.summary();
    const g = mine && M.groups[M.groupOf(mine.type)];
    // 主按钮：没测过 → 开始测试；测过 → 继续上次的故事 / 开始推荐的故事
    const resume = store.list().map(st => ({ st, g: store.saved(st.id) })).find(x => x.g && (x.g.ch > 0 || Object.keys(x.g.seen || {}).length));
    const rec = mine && game.recommend(mine.type);
    let cta;
    if (!mine) cta = { main: { text: "开始 MBTI 测试", sub: "60 题 · 约 8 分钟", url: "/pages/quiz/quiz" }, alt: { text: "先看故事", url: "/pages/stories/stories" } };
    else if (resume) cta = { main: { text: `继续《${resume.st.title}》`, sub: (resume.st.chapters[resume.g.ch] || {}).title || "", url: `/pages/story/story?id=${resume.st.id}&act=resume` }, alt: { text: "我的报告", url: "/pages/quiz/quiz?view=result" } };
    else cta = { main: { text: rec ? `以 ${rec.st.POV[rec.p].name} 开始` : "开始故事", sub: rec ? `《${rec.st.title}》· 和你最像的角色` : "", url: rec ? `/pages/stories/stories?id=${rec.st.id}` : "/pages/stories/stories" }, alt: { text: "我的报告", url: "/pages/quiz/quiz?view=result" } };
    const playing = resume ? `在读《${resume.st.title}》` : `${sum.stories} 个故事 · ${sum.endings} 个已完结`;
    this.setData({
      muted: AU.isMuted(), sum, cta,
      mine: mine ? { type: mine.type, name: M.names[mine.type], color: g.color, deep: g.deep, av: SVG.head(env.ART.typeChar(mine.type, store.avatarSex()), "smile") } : null,
      tiles: [
        { k: "story", icon: "书", title: "剧情故事", sub: playing, url: "/pages/stories/stories", c: "#f07c5a" },
        { k: "practice", icon: "练", title: "日常练习", sub: `${sum.levelsDone} / ${sum.levels} 关 · ★ ${sum.stars}`, url: "/pages/route/route", c: "#3f86de" },
        { k: "gallery", icon: "鉴", title: "人格图鉴", sub: `已收集 ${sum.collected} / 16`, url: "/packageShare/gallery/gallery", c: "#2e9a74", dot: sum.collected < 16 && !!mine },
        { k: "cards", icon: "卡", title: "技能卡", sub: sum.cards ? `已获得 ${sum.cards} 张` : "完成一章就能收集", url: "/pages/cards/cards", c: "#e9b44c" }
      ],
      daily: game.dailyTask()
    });
  },

  unlock() { AU.unlock(); },
  go(e) {
    AU.unlock(); AU.sfx("ui_tap");
    const url = e.currentTarget.dataset.url;
    if (url) wx.navigateTo({ url });
  },
  onMute() { AU.unlock(); AU.setMuted(!AU.isMuted()); this.setData({ muted: AU.isMuted() }); },

  // ---------- 今日一练 ----------
  openDaily() { AU.unlock(); AU.sfx("flip_card"); this.setData({ dailyOpen: true }); },
  closeDaily() { this.setData({ dailyOpen: false }); },
  checkIn() {
    if (this.data.daily.done) return this.closeDaily();
    AU.sfx("stamp");
    wx.vibrateShort && wx.vibrateShort({ type: "light" });
    this.setData({ daily: game.checkIn() });
  },

  // ---------- 朋友邀请 ----------
  showInvite(t) {
    const g = M.groups[M.groupOf(t)], mine = store.mbti();
    this.setData({ invite: { t, name: M.names[t], tagline: M.profiles[t].tagline, color: g.color, deep: g.deep, tested: !!mine,
      av: SVG.head(env.ART.typeChar(t, "f"), "smile") } });
  },
  inviteGo() {
    const inv = this.data.invite;
    this.setData({ invite: null });
    AU.unlock();
    wx.navigateTo({ url: inv.tested ? `/pages/quiz/quiz?view=result&tab=vs&t=${inv.t}` : `/pages/quiz/quiz?vs=${inv.t}` });
  },
  inviteClose() { this.setData({ invite: null }); },
  noop() {},

  onShareAppMessage() {
    const mine = store.mbti();
    return mine ? { title: `我是 ${mine.type}（${M.names[mine.type]}），测测你和我哪里一样、哪里相反`, path: `/pages/index/index?t=${mine.type}` }
      : { title: "MBTI 性格修炼手册：测出你的类型，再去体验另一面", path: "/pages/index/index" };
  },
  onShareTimeline() {
    const mine = store.mbti();
    return { title: mine ? `我是 ${mine.type}，来测测你的 MBTI` : "MBTI 性格修炼手册：测出你的类型，再去体验另一面", query: mine ? `t=${mine.type}` : "" };
  }
});
