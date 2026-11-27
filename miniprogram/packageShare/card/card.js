// 分享卡片（分包 packageShare：16 型 × 男女的形象图都放在这里，不占主包体积）。横屏：左边是卡片预览，右边选样式、保存、转发。
// 绘制逻辑与网页版共用 shared/share-card.js：card = 收藏卡牌（默认），poster = 测试报告；另画一张 5:4 封面给转发卡片用。
// 人物用 tools/render-portraits.mjs 预先渲染的 PNG（真机 Canvas 画不了 SVG）。
const env = require("../../shared/index.js");
const store = require("../../core/store");
const lay = require("../../core/lay");
const AU = require("../../core/au");

// 小程序码：在小程序后台「工具 → 生成小程序码」下载后放到 miniprogram/img/qrcode.png，再把这里改成 "/img/qrcode.png"
const QR = "";
const FOOTER = "微信搜索「MBTI 性格修炼手册」";
const KINDS = [{ k: "card", t: "收藏卡牌" }, { k: "poster", t: "测试报告" }];

Page({
  data: { lay: {}, kinds: KINDS, kind: "card", sex: "f", img: "", cover: "", loading: true, type: "", name: "", failed: false },

  onLoad() {
    const res = store.mbti();
    this.setData({ lay: lay() });
    if (!res) { wx.showToast({ title: "先做一次测试吧", icon: "none" }); return setTimeout(() => wx.redirectTo({ url: "/pages/quiz/quiz" }), 800); }
    this.res = res;
    this.cache = {};
    this.setData({ type: res.type, name: env.MBTI.names[res.type], sex: store.avatarSex() });
  },
  onReady() { if (this.res) this.draw(); },
  onResize() { this.setData({ lay: lay() }); },

  node(id) {
    return new Promise(ok => wx.createSelectorQuery().in(this).select(id).fields({ node: true, size: true }).exec(r => ok(r && r[0] && r[0].node)));
  },
  load(canvas, src) {
    return new Promise(ok => {
      if (!src) return ok(null);
      const img = canvas.createImage();
      img.onload = () => ok(img); img.onerror = () => ok(null);
      img.src = src;
    });
  },
  async paint(id, w, h, fn) {
    const canvas = await this.node(id);
    if (!canvas) throw new Error("canvas 未就绪");
    const dpr = 2;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const [portrait, logo, qr] = await Promise.all([
      this.load(canvas, `/packageShare/portraits/${this.res.type}-${this.data.sex}.png`), this.load(canvas, "/img/logo-icon.png"), this.load(canvas, QR)
    ]);
    fn(ctx, { portrait, logo, qr });
    return new Promise((ok, no) => wx.canvasToTempFilePath({ canvas, fileType: "png", success: r => ok(r.tempFilePath), fail: no }));
  },
  // 画当前样式（画过的直接用缓存），第一次顺带画转发封面
  async draw() {
    const SC = env.ShareCard, key = `${this.data.kind}-${this.data.sex}`;
    if (this.cache[key]) return this.setData({ img: this.cache[key], loading: false, failed: false });
    this.setData({ loading: true, failed: false });
    const d = SC.data(this.res, { footer: FOOTER, cta: QR ? "长按识别，测出你的类型" : "测出你的类型，再去体验另一面" });
    try {
      const kind = this.data.kind;
      const img = await this.paint("#poster", SC.W, SC.H, (ctx, imgs) => SC[kind](ctx, d, imgs));
      this.cache[key] = img;
      if (`${this.data.kind}-${this.data.sex}` === key) this.setData({ img, loading: false });
      if (!this.cache["cover-" + this.data.sex]) {
        const cover = await this.paint("#cover", SC.CW, SC.CH, (ctx, imgs) => SC.cover(ctx, d, imgs));
        this.cache["cover-" + this.data.sex] = cover;
        this.setData({ cover });
      }
    } catch (e) {
      console.error("分享卡片生成失败", e);
      this.setData({ loading: false, failed: true });
    }
  },
  setKind(e) { const k = e.currentTarget.dataset.k; if (k === this.data.kind) return; AU.sfx("flip_card"); this.setData({ kind: k }, () => this.draw()); },
  setSex(e) {
    const s = e.currentTarget.dataset.s;
    if (s === this.data.sex) return;
    AU.sfx("ui_tap"); store.saveAvatarSex(s);
    this.setData({ sex: s, cover: this.cache["cover-" + s] || "" }, () => this.draw());
  },

  preview() { if (this.data.img) wx.previewImage({ urls: [this.data.img] }); },
  save() {
    if (!this.data.img) return;
    AU.sfx("stamp");
    // 基础库 2.14.3+：系统的图片分享菜单（发给朋友 / 保存 / 朋友圈），否则退回保存到相册
    if (wx.showShareImageMenu) return wx.showShareImageMenu({ path: this.data.img, fail: () => this.saveAlbum() });
    this.saveAlbum();
  },
  saveAlbum() {
    wx.saveImageToPhotosAlbum({
      filePath: this.data.img,
      success: () => wx.showToast({ title: "已保存到相册" }),
      fail: e => {
        if (/auth|deny/.test(e.errMsg || "")) {
          wx.showModal({ title: "需要相册权限", content: "允许保存到相册后，才能把卡片存下来", confirmText: "去设置", success: r => r.confirm && wx.openSetting() });
        }
      }
    });
  },
  back() { wx.navigateBack({ fail: () => wx.reLaunch({ url: "/pages/index/index" }) }); },

  onShareAppMessage() {
    const M = env.MBTI, t = this.res && this.res.type;
    return { title: t ? `我是 ${t}（${M.names[t]}），测测你和我哪里一样、哪里相反` : "MBTI 性格修炼手册", path: t ? `/pages/index/index?t=${t}` : "/pages/index/index", imageUrl: this.data.cover || undefined };
  },
  onShareTimeline() {
    const t = this.res && this.res.type;
    return { title: t ? `我是 ${t}，来测测你的 MBTI` : "MBTI 性格修炼手册", query: t ? `t=${t}` : "", imageUrl: this.data.cover || undefined };
  }
});
