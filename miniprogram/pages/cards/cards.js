// 技能卡收藏（横屏，横向滑动的一排卡）：故事里的技能卡在前，练习关的在后。
const env = require("../../shared/index.js");
const store = require("../../core/store");
const lay = require("../../core/lay");

Page({
  data: { lay: {}, items: [] },
  onLoad() { this.setData({ lay: lay() }); },
  onResize() { this.setData({ lay: lay() }); },
  onShow() {
    const progress = store.progress(), items = [];
    for (const c of store.storyCards()) items.push({ color: c.P.color, src: `《${c.story}》`, sub: `${c.ch.split(" · ")[0]} · ${c.P.name}`, title: c.title, points: c.points });
    for (const r of Object.values(env.ROUTES)) for (const l of r.levels) {
      if (progress.cards[l.id]) items.push({ color: r.color, src: "日常练习", sub: `${r.dir} · ${l.title}`, title: l.takeaway.title, points: l.takeaway.points });
    }
    this.setData({ items });
  },
  go(e) { wx.redirectTo({ url: e.currentTarget.dataset.url }); },
  back() { wx.navigateBack({ fail: () => wx.reLaunch({ url: "/pages/index/index" }) }); }
});
