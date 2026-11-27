// 屏幕与胶囊按钮位置。整个小程序默认横屏（app.json › window.pageOrientation: landscape），全部页面自定义导航栏：
// 左上角放返回 / 标题，右上角让开微信胶囊，左右让开刘海（safeArea）。旋转或窗口变化时在 onResize 里重新调用。
// vars 是页面根节点的 style：--sl / --sr 左右安全边距、--cap-top / --cap-h 胶囊位置、--cap-w 胶囊占掉的宽度、--sb 底部安全区。
module.exports = function lay() {
  const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  const W = win.windowWidth, H = win.windowHeight, sb = win.statusBarHeight || 0;
  const land = W > H;
  let m = null;
  try { m = wx.getMenuButtonBoundingClientRect(); } catch (e) {}
  // 部分机型横屏时拿到的还是竖屏的胶囊坐标（left 超出屏幕宽度），这时按经验值估一个
  if (!m || !m.height || m.left > W || m.left < W * 0.4) m = { top: land ? 8 : sb + 6, height: 32, bottom: land ? 40 : sb + 38, left: W - 94 };
  const sa = win.safeArea || { left: 0, right: W, top: sb, bottom: H };
  const safeL = Math.max(0, Math.min(60, sa.left || 0)), safeR = Math.max(0, Math.min(60, W - (sa.right || W)));
  const safeB = Math.max(0, Math.min(40, H - (sa.bottom || H)));
  const capW = W - m.left + 6;
  // 舞台立绘框按 SVG 的 400×760 等比：横屏站满舞台（高 92%），竖屏与网页版手机竖屏一致（高 56%）
  const charsH = land ? H * 0.92 : H * 0.56;
  const sl = Math.max(14, safeL + 6), sr = Math.max(14, safeR + 6);
  return {
    W, H, sb, safeB, land, safeL, safeR, sl, sr,
    capTop: m.top, capH: m.height, capB: m.bottom, capW,
    sw: Math.round(charsH * 0.95 * 400 / 760), swc: Math.round(charsH * (land ? 0.88 : 0.836) * 400 / 760),
    vars: `--sl:${sl}px;--sr:${sr}px;--cap-top:${m.top}px;--cap-h:${m.height}px;--cap-b:${m.bottom}px;--cap-w:${capW}px;--sb:${safeB}px;--vh:${H}px;--vw:${W}px;`
  };
};
