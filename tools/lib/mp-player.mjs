// 小程序逻辑层的自动玩家：看当前页面数据，做一个合理的动作（选项、拖拽类小游戏、继续……）。
// tools/mp-e2e.mjs（自动通关）和 tools/mp-preview.mjs（把故事推进到某个画面再截图）共用。
export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const tap = (page, id) => page.onTap({ currentTarget: { dataset: { id } } });

// 根据当前页面数据做一个动作；做了返回 true
export function act(page, rand, log) {
  const d = page.data;
  if (d.inter || d.tcard) return false;
  if (d.toc) { const chips = d.toc.rows.flatMap(r => r.chips); const c = chips[Math.floor(rand() * chips.length)]; log.push("toc→" + c.text); tap(page, c.id); return true; }
  if (d.mode === "page" && d.view) {
    if (d.view.go) { tap(page, d.view.go.id); log.push(d.view.type); return true; }
    if (d.view.btns) { const b = d.view.btns.find(x => /首页/.test(x.text)); log.push("ending:" + d.view.title); tap(page, b.id); return true; }
  }
  if (d.mode === "result" && d.result) { const b = d.result.btns.find(x => /下一关|路线完成/.test(x.text)); log.push("result:" + d.result.head); tap(page, b.id); return true; }
  const vn = d.vn || {};
  // 偶尔点一下信号
  const sig = (vn.sigs || []).find(s => s.id && !/got|gone|fake/.test(s.c));
  if (sig && rand() < 0.5) { tap(page, sig.id); log.push("sig"); return true; }
  const P = d.panel;
  if (P && P.blocks) {
    const B = k => P.blocks.find(b => b.k === k);
    const live = items => (items || []).filter(x => x.id);
    if (B("muted") && /语音条/.test(B("muted").text)) { page.onVoice(); log.push("voice"); return true; }
    if (B("breathe")) { const b = B("breathe"); if (b.skip && b.skip.id && rand() < 0.5) { tap(page, b.skip.id); log.push("breathe-skip"); return true; } return false; }
    if (B("sort")) { for (const r of B("sort").rows) { const free = live(r.bins); if (free.length && !r.bins.some(x => x.on)) { tap(page, free[Math.floor(rand() * free.length)].id); return true; } } }
    if (B("rank")) { const free = live(B("rank").items); if (free.length) { tap(page, free[Math.floor(rand() * free.length)].id); return true; } }
    if (B("body")) {
      for (const p of B("body").parts) {
        if (p.words) { tap(page, p.words[Math.floor(rand() * p.words.length)].id); log.push("body"); return true; }
        if (p.id) { tap(page, p.id); return true; }
      }
    }
    if (B("compose")) { for (const s of B("compose").slots) if (!s.opts.some(o => o.on)) { tap(page, s.opts[Math.floor(rand() * s.opts.length)].id); return true; } }
    if (B("flips")) { const f = live(B("flips").items); if (f.length) { tap(page, f[0].id); return true; } }
    if (B("chips")) { const c = B("chips").items; if (c.every(x => x.id) && !c.some(x => /on/.test(x.c))) { tap(page, c[0].id); tap(page, c[1].id); return true; } }
    if (B("opts")) {
      const items = live(B("opts").items);
      if (B("timer") && rand() < 0.25) return false; // 冲动：偶尔不选，等超时
      if (items.length) { const o = items[Math.floor(rand() * items.length)]; log.push("opt:" + o.text.slice(0, 12)); tap(page, o.id); return true; }
    }
    if (B("btns")) { const b = live(B("btns").items).filter(x => !/重排/.test(x.text))[0]; if (b) { log.push("btn:" + b.text); tap(page, b.id); return true; } }
  }
  if (vn.adv) { page.onAdv(); return true; }
  return false;
}

