// ⚠ 自动生成，请勿手改。源文件在 demo/ 下，改完运行 node tools/build-miniprogram.mjs
// 源文件：demo/share-card.js
var window = require("../core/env.js"), localStorage = window.localStorage;
// 分享卡片：只用 Canvas 2D 的基础接口绘制，网页版（<canvas>）与小程序（canvas type="2d"）共用 → window.ShareCard。
// 调用方负责建画布、按像素比缩放、加载图片（网页 new Image() / 小程序 canvas.createImage()），这里只管画。
//   ShareCard.card(ctx, data, imgs)    收藏卡牌 750×1200（默认：金边卡框 + 大号人物 + 关键词 + 稀有度）
//   ShareCard.poster(ctx, data, imgs)  测试报告 750×1200（四个维度、成长建议）
//   ShareCard.cover(ctx, data, imgs)   5:4 封面 500×400（微信转发卡片的 imageUrl）
//   ShareCard.data(res, opt)           把测试结果整理成绘制用的数据
// imgs: { portrait 人物半身像, logo, qr 小程序码 / 二维码 }，都可以缺省。
window.ShareCard = (function () {
  const FONT = '-apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  const PAPER = "#f6f1e7", INK = "#24223a", MUTED = "#8b8698", LINE = "#e5ddcd", SEAL = "#c8372d";
  const font = (px, w) => `${w || "normal"} ${px}px ${FONT}`;
  const rgba = (hex, a) => { const n = parseInt(String(hex).replace("#", ""), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(ctx, s, x, y, px, color, w, align) {
    ctx.font = font(px, w); ctx.fillStyle = color; ctx.textAlign = align || "left"; ctx.textBaseline = "alphabetic";
    ctx.fillText(s, x, y);
  }
  // 中文按字折行（英文单词不拆），最多 lines 行，超出加省略号
  function wrap(ctx, s, x, y, maxW, px, lh, color, lines, w) {
    ctx.font = font(px, w); ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const tokens = s.match(/[A-Za-z0-9%.\-]+|./g) || [];
    const out = []; let cur = "";
    for (const t of tokens) {
      if (ctx.measureText(cur + t).width > maxW && cur) { out.push(cur); cur = t.trim() ? t : ""; }
      else cur += t;
    }
    if (cur) out.push(cur);
    const shown = out.slice(0, lines || out.length);
    if (lines && out.length > lines) {
      let last = shown[lines - 1];
      while (last && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
      shown[lines - 1] = last + "…";
    }
    shown.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
    return shown.length;
  }
  // 逐字排开的大字母（Canvas 没有可靠的 letterSpacing）；align: left / center
  function spaced(ctx, s, x, y, px, color, gap, align) {
    ctx.font = font(px, "bold"); ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const ws = [...s].map(ch => ctx.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1);
    if (align === "center") x -= total / 2;
    [...s].forEach((ch, i) => { ctx.fillText(ch, x, y); x += ws[i] + gap; });
    return x - gap;
  }
  function band(ctx, x, y, w, h, g, r) {
    const lg = ctx.createLinearGradient(x, y, x + w, y + h);
    lg.addColorStop(0, g.color); lg.addColorStop(1, g.deep);
    ctx.save(); rr(ctx, x, y, w, h, r); ctx.fillStyle = lg; ctx.fill(); ctx.clip();
    // 背景里两道浅色圆弧 + 斜线纹，压出层次
    ctx.globalAlpha = 0.12; ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(x + w * 0.86, y + h * 0.18, h * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.08;
    ctx.beginPath(); ctx.arc(x + w * 0.08, y + h * 1.05, h * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.07; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    for (let i = -h; i < w; i += 26) { ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); ctx.stroke(); }
    ctx.restore();
  }
  // 镭射光：一道斜着的彩虹反光
  function holo(ctx, x, y, w, h, a) {
    const lg = ctx.createLinearGradient(x, y, x + w, y + h);
    lg.addColorStop(0, "rgba(255,255,255,0)"); lg.addColorStop(0.32, "rgba(255,255,255,0)");
    lg.addColorStop(0.42, `rgba(255,140,210,${a})`); lg.addColorStop(0.5, `rgba(140,225,255,${a})`); lg.addColorStop(0.58, `rgba(255,236,150,${a})`);
    lg.addColorStop(0.68, "rgba(255,255,255,0)"); lg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = lg; ctx.fillRect(x, y, w, h);
  }
  // 金箔描边
  function foil(ctx, x, y, w, h) {
    const lg = ctx.createLinearGradient(x, y, x + w, y + h);
    lg.addColorStop(0, "#fff3c4"); lg.addColorStop(0.25, "#d6a645"); lg.addColorStop(0.5, "#fff6d8"); lg.addColorStop(0.75, "#c08a2c"); lg.addColorStop(1, "#ffe9a8");
    return lg;
  }
  // 印章：红底白字的方章
  function seal(ctx, x, y, s, label) {
    ctx.save();
    ctx.translate(x + s / 2, y + s / 2); ctx.rotate(-0.1);
    rr(ctx, -s / 2, -s / 2, s, s, s * 0.14); ctx.fillStyle = SEAL; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,.75)"; rr(ctx, -s / 2 + 5, -s / 2 + 5, s - 10, s - 10, s * 0.1); ctx.stroke();
    ctx.font = font(s * 0.3, "bold"); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(label[0], 0, -s * 0.17); ctx.fillText(label[1], 0, s * 0.19);
    ctx.restore();
  }
  // 圆角标签：返回宽度
  function chip(ctx, s, x, y, px, fg, bg, padX, h) {
    ctx.font = font(px, "bold");
    const w = ctx.measureText(s).width + padX * 2;
    rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = bg; ctx.fill();
    ctx.fillStyle = fg; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(s, x + padX, y + h / 2 + 1);
    ctx.textBaseline = "alphabetic";
    return w;
  }
  // 固定种子的星点
  function stars(ctx, W, H, n, a) {
    let s = 7;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H, z = r() < 0.15 ? 3 : 2; ctx.fillRect(x, y, z, z); }
  }

  // 四个维度的双向条：左右两端是两个字母，填充从中线向偏向的一侧长出去
  function dimBar(ctx, r, x, y, w, g) {
    text(ctx, `${r.an} ${r.a}`, x, y, 22, r.left ? INK : MUTED, r.left ? "bold" : "normal");
    text(ctx, `${r.b} ${r.bn}`, x + w, y, 22, r.left ? MUTED : INK, r.left ? "normal" : "bold", "right");
    const by = y + 16, bh = 14, mid = x + w / 2;
    rr(ctx, x, by, w, bh, bh / 2); ctx.fillStyle = "#ebe4d6"; ctx.fill();
    const len = (r.p - 50) / 50 * (w / 2);
    if (len > 0.5) {
      ctx.save(); rr(ctx, x, by, w, bh, bh / 2); ctx.clip();
      ctx.fillStyle = g.color; ctx.fillRect(r.left ? mid - len : mid, by, len, bh);
      ctx.restore();
    }
    ctx.fillStyle = "#fff"; ctx.fillRect(mid - 1.5, by - 3, 3, bh + 6);
    const label = `${r.p}% ${r.letterName} · ${r.clarity.label}`;
    text(ctx, label, mid, by + bh + 28, 19, g.deep, "bold", "center");
  }

  // 人物从头顶往下画，高度按图片自身比例：网页版用整张立绘 SVG，小程序用裁到胸口的 PNG（tools/render-portraits.mjs）
  function portrait(ctx, img, x, y, w) {
    if (!img || !img.width) return;
    try { ctx.drawImage(img, x, y, w, w * img.height / img.width); } catch (e) {}
  }
  function logoAt(ctx, img, x, y, s) {
    if (!img) return;
    ctx.save(); rr(ctx, x, y, s, s, s * 0.24); ctx.clip(); try { ctx.drawImage(img, x, y, s, s); } catch (e) {} ctx.restore();
  }

  const W = 750, H = 1200;

  // ---------- 收藏卡牌 ----------
  function card(ctx, d, imgs) {
    imgs = imgs || {};
    const g = d.group;
    // 夜色底 + 气质色光晕 + 星点
    let lg = ctx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, "#241d4a"); lg.addColorStop(1, "#0e0b20");
    ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
    const rg = ctx.createRadialGradient(W / 2, 470, 30, W / 2, 470, 560);
    rg.addColorStop(0, rgba(g.color, 0.55)); rg.addColorStop(1, rgba(g.color, 0));
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    stars(ctx, W, H, 90, 0.22);

    // 卡框：投影 + 金边 + 气质色卡面
    const CX = 48, CY = 52, CW = W - 96, CH = 972, R = 36;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
    rr(ctx, CX, CY, CW, CH, R); ctx.fillStyle = foil(ctx, CX, CY, CW, CH); ctx.fill();
    ctx.restore();
    const IX = CX + 10, IY = CY + 10, IW = CW - 20, IH = CH - 20;
    lg = ctx.createLinearGradient(IX, IY, IX + IW, IY + IH);
    lg.addColorStop(0, g.color); lg.addColorStop(1, g.deep);
    ctx.save(); rr(ctx, IX, IY, IW, IH, R - 8); ctx.fillStyle = lg; ctx.fill(); ctx.clip();
    // 斜线纹 + 大圆
    ctx.globalAlpha = 0.06; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    for (let i = -IH; i < IW; i += 28) { ctx.beginPath(); ctx.moveTo(IX + i, IY + IH); ctx.lineTo(IX + i + IH, IY); ctx.stroke(); }
    ctx.globalAlpha = 0.12; ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(IX + IW * 0.5, IY + 360, 300, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // 人物背后的超大字母
    spaced(ctx, d.type, W / 2, IY + 330, 210, "rgba(255,255,255,.16)", 6, "center");
    portrait(ctx, imgs.portrait, W / 2 - 255, IY + 96, 510);
    holo(ctx, IX, IY, IW, IH, 0.16);
    ctx.restore();

    // 顶部：编号、气质组
    text(ctx, `No.${d.no}`, IX + 32, IY + 58, 28, "#fff", "bold");
    ctx.font = font(22, "bold");
    const gl = `${g.name} · ${d.groupKey}`, gw = ctx.measureText(gl).width + 36;
    chip(ctx, gl, IX + IW - 32 - gw, IY + 28, 22, "#fff", "rgba(255,255,255,.2)", 18, 42);

    // 信息面板（纸）
    const PX = IX + 24, PY = IY + 612, PW = IW - 48, PH = IH - 612 - 24;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    rr(ctx, PX, PY, PW, PH, 26); ctx.fillStyle = "#fbf7ee"; ctx.fill();
    ctx.restore();
    ctx.save(); rr(ctx, PX, PY, PW, PH, 26); ctx.clip();
    ctx.fillStyle = "rgba(36,34,58,.06)";
    for (let yy = PY + 10; yy < PY + PH; yy += 20) for (let xx = PX + 10; xx < PX + PW; xx += 20) ctx.fillRect(xx, yy, 2, 2);
    ctx.restore();
    spaced(ctx, d.type, PX + 30, PY + 92, 82, g.deep, 4);
    text(ctx, d.name, PX + 34, PY + 142, 32, INK, "bold");
    if (d.freq) {
      text(ctx, `${d.freq}%`, PX + PW - 30, PY + 74, 40, SEAL, "bold", "right");
      text(ctx, "的人和你同型", PX + PW - 30, PY + 106, 20, MUTED, "normal", "right");
    }
    let tx = PX + 30;
    (d.tags || []).forEach(t => { tx += chip(ctx, `#${t}`, tx, PY + 168, 22, g.deep, g.soft, 16, 42) + 12; });
    // 四个维度：字母 + 百分比 + 细条
    const cw = (PW - 60) / 4;
    d.dims.forEach((r, i) => {
      const x = PX + 30 + i * cw, y = PY + 256;
      text(ctx, r.letter, x, y, 30, g.deep, "bold");
      ctx.font = font(30, "bold");
      text(ctx, `${r.p}%`, x + ctx.measureText(r.letter).width + 8, y, 20, MUTED, "bold");
      rr(ctx, x, y + 14, cw - 22, 8, 4); ctx.fillStyle = "#ebe4d6"; ctx.fill();
      rr(ctx, x, y + 14, Math.max(8, (cw - 22) * (r.p - 50) / 50), 8, 4); ctx.fillStyle = g.color; ctx.fill();
      text(ctx, r.letterName, x, y + 48, 17, MUTED);
    });
    seal(ctx, PX + PW - 92, PY - 52, 74, "修炼");

    // 卡外页脚：logo、名字、引导语、小程序码
    const fy = CY + CH + 36;
    logoAt(ctx, imgs.logo, 56, fy, 64);
    const lx = imgs.logo ? 136 : 56;
    text(ctx, "MBTI 性格修炼手册", lx, fy + 28, 28, "#fff", "bold");
    text(ctx, d.cta || "测出你的类型，再去体验另一面", lx, fy + 64, 21, "rgba(255,255,255,.72)");
    if (d.footer) text(ctx, d.footer, lx, fy + 96, 17, "rgba(255,255,255,.45)");
    if (imgs.qr) {
      rr(ctx, W - 56 - 116, fy - 6, 116, 116, 16); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.drawImage(imgs.qr, W - 56 - 108, fy + 2, 100, 100);
    } else if (d.opp) {
      text(ctx, "我的另一面", W - 56, fy + 28, 18, "rgba(255,255,255,.55)", "normal", "right");
      text(ctx, d.opp, W - 56, fy + 66, 34, "#ffd776", "bold", "right");
    }
  }

  // ---------- 测试报告 ----------
  function poster(ctx, d, imgs) {
    imgs = imgs || {};
    const g = d.group;
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    // 点阵纸
    ctx.fillStyle = "rgba(36,34,58,.06)";
    for (let yy = 12; yy < H; yy += 24) for (let xx = 12; xx < W; xx += 24) ctx.fillRect(xx, yy, 2, 2);

    // 顶部色块：类型、名称、气质组、一句话 + 人物
    const BX = 28, BY = 28, BW = W - 56, BH = 560;
    band(ctx, BX, BY, BW, BH, g, 36);
    ctx.save(); rr(ctx, BX, BY, BW, BH, 36); ctx.clip();
    portrait(ctx, imgs.portrait, BX + BW - 352, BY + 92, 340);
    holo(ctx, BX, BY, BW, BH, 0.1);
    ctx.restore();

    logoAt(ctx, imgs.logo, 60, 60, 48);
    text(ctx, "MBTI 性格修炼手册", imgs.logo ? 120 : 60, 92, 24, "#fff", "bold");
    text(ctx, d.no ? `No.${d.no} · 我的人格类型` : "我的人格类型", 60, 172, 24, "rgba(255,255,255,.82)");
    spaced(ctx, d.type, 56, 300, 124, "#fff", 4);
    text(ctx, d.name, 60, 362, 40, "#fff", "bold");
    ctx.font = font(22, "bold");
    const chipT = `${g.name} · ${d.groupKey}`, cw = ctx.measureText(chipT).width + 32;
    rr(ctx, 60, 388, cw, 40, 20); ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.fill();
    text(ctx, chipT, 76, 416, 22, "#fff", "bold");
    wrap(ctx, `「${d.tagline}」`, 60, 480, 360, 24, 38, "rgba(255,255,255,.92)", 3);
    seal(ctx, BX + BW - 100, BY + 30, 68, "修炼");

    // 四个维度
    let y = BY + BH + 52;
    text(ctx, "四个维度", 60, y, 26, INK, "bold");
    if (d.modeLabel) text(ctx, d.modeLabel, W - 60, y, 18, MUTED, "normal", "right");
    y += 44;
    const colW = (W - 120 - 40) / 2;
    d.dims.forEach((r, i) => dimBar(ctx, r, 60 + (i % 2) * (colW + 40), y + Math.floor(i / 2) * 100, colW, g));
    y += 2 * 100;

    // 另一面
    rr(ctx, 44, y, W - 88, 142, 22); ctx.fillStyle = g.soft; ctx.fill();
    text(ctx, d.unlockTitle, 72, y + 48, 26, g.deep, "bold");
    wrap(ctx, d.growth, 72, y + 88, W - 160, 21, 32, "#4e4b63", 2);

    // 底部：二维码 + 引导语
    const fy = H - 122;
    ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.setLineDash && ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(44, fy - 22); ctx.lineTo(W - 44, fy - 22); ctx.stroke();
    ctx.setLineDash && ctx.setLineDash([]);
    const qx = W - 44 - 112;
    if (imgs.qr) {
      rr(ctx, qx - 6, fy - 6, 124, 124, 14); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.drawImage(imgs.qr, qx, fy, 112, 112);
    }
    text(ctx, d.cta || "测出你的类型，再去体验另一面", 60, fy + 34, 26, INK, "bold");
    text(ctx, d.footer || "", 60, fy + 72, 20, "#4e4b63");
    text(ctx, "MBTI 是理解自己的一种语言，不是心理诊断", 60, fy + 104, 17, MUTED);
  }

  // ---------- 转发封面 5:4 ----------
  const CW = 500, CH = 400;
  function cover(ctx, d, imgs) {
    imgs = imgs || {};
    const g = d.group;
    band(ctx, 0, 0, CW, CH, g, 0);
    spaced(ctx, d.type, CW - 20, 300, 150, "rgba(255,255,255,.12)", 2, "center");
    portrait(ctx, imgs.portrait, CW - 250, 40, 250);
    holo(ctx, 0, 0, CW, CH, 0.12);
    text(ctx, d.no ? `No.${d.no} · ${g.name}` : g.name, 34, 56, 20, "rgba(255,255,255,.8)", "bold");
    text(ctx, "我是", 36, 112, 26, "#fff", "bold");
    spaced(ctx, d.type, 32, 206, 92, "#fff", 2);
    text(ctx, d.name, 36, 254, 28, "#fff", "bold");
    let tx = 36;
    (d.tags || []).slice(0, 3).forEach(t => { tx += chip(ctx, `#${t}`, tx, 276, 18, "#fff", "rgba(255,255,255,.22)", 12, 32) + 8; });
    ctx.fillStyle = "rgba(0,0,0,.26)"; ctx.fillRect(0, CH - 62, CW, 62);
    text(ctx, "测测你和我哪里一样、哪里相反 →", 34, CH - 22, 22, "#fff", "bold");
  }

  // 测试结果 → 绘制数据。opt: { footer, cta }
  function data(res, opt) {
    const M = window.MBTI, t = res.type, gk = M.groupOf(t), prof = M.profiles[t], tf = t[2], c = M.complement[tf];
    const opp = M.opposite ? M.opposite(t) : "";
    return {
      type: t, name: M.names[t], groupKey: gk, group: M.groups[gk], tagline: prof.tagline,
      dims: M.dimRows(res), growth: prof.growth, unlockTitle: `我的另一面：${tf} 解锁 ${c.to} · ${c.title}`,
      modeLabel: res.mode === "quick" ? "快速版 24 题" : res.mode === "full" ? "专业版 60 题" : "",
      no: M.no ? M.no(t) : "", tags: (M.tags && M.tags[t]) || [], freq: M.freq ? M.freq[t] : 0, opp,
      footer: (opt && opt.footer) || "", cta: opt && opt.cta
    };
  }

  // 立绘 SVG → 能当 <img> / canvas 图片用的 data URI：去掉重复属性（XML 解析会报错）、补上宽高、关掉张嘴 / 闭眼图层
  function svgUri(svg) {
    if (!svg || svg.indexOf("<svg") !== 0) return "";
    svg = svg.replace(/<([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"]*")+)\s*(\/?)>/g, (m, tag, attrs, close) => {
      const seen = {};
      const kept = attrs.match(/\s+[\w:-]+="[^"]*"/g).filter(a => { const k = a.trim().split("=")[0]; return seen[k] ? false : (seen[k] = true); });
      return `<${tag}${kept.join("")}${close ? "/" : ""}>`;
    }).replace(/^<svg([^>]*)>/, (m, a) => {
      a = a.replace(/\s(style|class)="[^"]*"/g, "");
      const vb = /viewBox="([^"]+)"/.exec(a);
      if (vb) { const p = vb[1].trim().split(/[\s,]+/).map(Number); a += ` width="${p[2]}" height="${p[3]}"`; }
      return `<svg${a}><style>.mo,.ec{opacity:0}</style>`;
    });
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  return { W, H, CW, CH, card, poster, cover, data, svgUri };
})();
