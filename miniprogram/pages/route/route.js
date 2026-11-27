// 日常练习（横屏选关）：两条路线做成标签（T 解锁 F / F 解锁 T），每条 3 关横排。?id=t2f 指定路线；不指定时按你的类型推荐。
const env = require("../../shared/index.js");
const store = require("../../core/store");
const lay = require("../../core/lay");
const AU = require("../../core/au");
const { mix } = require("../../core/color");

Page({
  data: { lay: {}, tabs: [], id: "", r: null, levels: [] },
  onLoad(q) {
    const mine = store.mbti();
    this.id = env.ROUTES[q.id] ? q.id : mine && mine.type[2] === "F" ? "f2t" : "t2f";
    this.setData({ lay: lay() });
  },
  onShow() { AU.bgm("home"); this.render(); },
  onResize() { this.setData({ lay: lay() }); },
  render() {
    const p = store.progress(), r = env.ROUTES[this.id];
    this.setData({
      id: this.id,
      tabs: Object.values(env.ROUTES).map(x => ({ id: x.id, dir: x.dir, title: x.title, color: x.color, done: x.levels.filter(l => p.stars[l.id]).length, n: x.levels.length })),
      r: { dir: r.dir, title: r.title, subtitle: r.subtitle.split("：").pop(), color: r.color, tint: mix(r.color, 0.14) },
      levels: r.levels.map((l, i) => {
        const s = p.stars[l.id] || 0;
        return { i, n: i + 1, title: l.title, skill: l.skill, done: !!s, stars: [0, 1, 2].map(k => (k < s ? "" : "off")), card: p.cards[l.id] ? l.takeaway.title : "" };
      })
    });
  },
  setTab(e) { AU.sfx("ui_tap"); this.id = e.currentTarget.dataset.id; this.render(); },
  play(e) { AU.unlock(); AU.sfx("ui_tap"); wx.navigateTo({ url: `/pages/level/level?route=${this.id}&i=${e.currentTarget.dataset.i}` }); },
  back() { wx.navigateBack({ fail: () => wx.reLaunch({ url: "/pages/index/index" }) }); }
});
