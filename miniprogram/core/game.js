// 小程序 v5 的"游戏层"：首页、书架、结果页、图鉴共用的推导数据（都从本机存档算出来，不另外存）。
//   recommend(type)  在故事角色里找和你最像的那一位（同一侧 T / F，字母重合最多）
//   collection()     图鉴：16 型里哪些已收集、从哪儿来（你自己 / 故事角色 / 朋友）
//   summary()        修炼进度：技能卡、星星、结局、图鉴
//   dailyTask()      今日一练：从故事的「本周小任务」和练习关的技能卡里按日期轮换
//   compare(a, b)    两个类型逐维对比（结果页「和朋友比一比」）
const env = require("../shared/index.js");
const store = require("./store");
const M = env.MBTI;

function recommend(type) {
  if (!type) return null;
  const tf = type[2], cands = [];
  for (const st of store.list()) for (const p of ["A", "B"]) {
    const t = st.POV[p].tag;
    if (t && t[2] === tf) cands.push({ st, p, t, same: t.split("").filter((c, k) => c === type[k]).length });
  }
  cands.sort((x, y) => y.same - x.same || x.st.order - y.st.order);
  return cands[0] || null;
}

// 玩过（进过任意一章任意阶段）的视角
function playedPovs(st) {
  const g = store.raw(st.id);
  if (!g) return [];
  const seen = Object.keys(g.seen || {});
  return ["A", "B"].filter(p => seen.some(k => k.indexOf(p + ":") === 0) || (g.start === p && (g.ch > 0 || g.ended)));
}

function collection() {
  const got = {};
  const add = (t, src) => { if (!M.names[t]) return; (got[t] = got[t] || []).push(src); };
  const mine = store.mbti();
  if (mine) add(mine.type, { k: "me", text: "你" });
  for (const st of store.list()) for (const p of playedPovs(st)) add(st.POV[p].tag, { k: "char", text: st.POV[p].name, story: st.title });
  for (const f of store.friends()) add(f.t, { k: "friend", text: "朋友" });
  return got;
}

function summary() {
  const p = store.progress();
  const stars = Object.values(p.stars || {}).reduce((a, b) => a + (b || 0), 0);
  const levels = Object.values(env.ROUTES).reduce((n, r) => n + r.levels.length, 0);
  const E = store.endings();
  const endings = store.list().filter(st => (E[st.id] || []).length).length;
  return {
    cards: Object.keys(p.cards || {}).length + store.storyCards().length,
    stars, starsMax: levels * 3, levelsDone: Object.keys(p.cards || {}).length, levels,
    endings, stories: store.list().length,
    collected: Object.keys(collection()).length
  };
}

// ---------- 今日一练 ----------
function dayKey(t) {
  const d = new Date(t == null ? Date.now() : t);
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
let POOL = null;
function pool() {
  if (POOL) return POOL;
  POOL = [];
  for (const st of store.list()) for (const ch of st.chapters) if (ch.tasks) {
    for (const p of ["A", "B"]) if (ch.tasks[p]) POOL.push({ text: ch.tasks[p], from: `《${st.title}》· ${ch.title.split(" · ")[0]}`, side: st.POV[p].tag[2] });
  }
  for (const r of Object.values(env.ROUTES)) for (const l of r.levels) if (l.takeaway) {
    POOL.push({ text: l.takeaway.points[l.takeaway.points.length - 1], from: `日常练习 · ${l.title}`, title: l.takeaway.title, side: r.from });
  }
  return POOL;
}
function dailyTask() {
  const today = dayKey(), list = pool();
  const d0 = new Date(Date.now()), n = Math.floor(Date.UTC(d0.getFullYear(), d0.getMonth(), d0.getDate()) / 86400000);
  const mine = store.mbti(), side = mine && mine.type[2];
  // 优先轮换"你的另一面"需要练的那一侧
  const prefer = side ? list.filter(x => x.side === side) : list;
  const pick = (prefer.length ? prefer : list)[((n % 9973) + 9973) % (prefer.length || list.length)];
  const d = store.daily(), done = d.last === today;
  const yesterday = dayKey(Date.now() - 86400000);
  const streak = done || d.last === yesterday ? d.streak : 0;
  return Object.assign({ today, done, streak, total: d.total || 0 }, pick);
}
function checkIn() {
  const t = dailyTask();
  if (t.done) return t;
  const d = store.daily(), yesterday = dayKey(Date.now() - 86400000);
  store.saveDaily({ last: t.today, streak: d.last === yesterday ? (d.streak || 0) + 1 : 1, total: (d.total || 0) + 1 });
  return dailyTask();
}

// ---------- 两个类型对比 ----------
const DIFF = {
  EI: ["一个靠热闹充电，一个靠独处充电", "约你出门之前，先问问 TA 今天还有没有电"],
  SN: ["一个看眼前的事实，一个看以后的可能", "聊计划时，一个说「具体怎么做」，一个说「还能怎样」——两句都需要"],
  TF: ["一个先讲道理，一个先顾感受", "这正是这本手册在练的那一面：先接住情绪，再一起解题"],
  JP: ["一个想早点定下来，一个想再看看", "约好一个「最晚决定时间」，两个人都会轻松很多"]
};
function compare(a, b) {
  const rows = M.DIMS.map((d, i) => {
    const D = M.dims[d], same = a[i] === b[i];
    return { d, name: D.name, a: a[i], an: D[a[i]], b: b[i], bn: D[b[i]], same, tip: same ? "" : DIFF[d][0], how: same ? "" : DIFF[d][1] };
  });
  const same = rows.filter(r => r.same).length;
  const line = same === 4 ? "同一型：你们大概很懂彼此，也可能一起卡在同一个地方。" :
    same === 0 ? "完全相反：TA 就是你的「另一面」。和 TA 相处，就是最好的修炼。" :
    same >= 3 ? "大体相似，只差一个字母——那一处，往往就是你们最常起摩擦的地方。" :
    "一半相同，一半相反：既有默契，也有需要翻译的地方。";
  return { rows, same, line };
}

// 四个维度的名词解释（只留必要的：字母、名称、一句话）
const DIM_SHORT = {
  EI: { E: "和人在一起充电", I: "一个人待着充电" },
  SN: { S: "看事实和细节", N: "看规律和可能" },
  TF: { T: "先讲逻辑和道理", F: "先顾感受和关系" },
  JP: { J: "喜欢早做安排", P: "喜欢随机应变" }
};
function dimTerms() {
  return M.DIMS.map(d => { const D = M.dims[d]; return { d, name: D.name, a: d[0], an: D[d[0]], ad: DIM_SHORT[d][d[0]], b: d[1], bn: D[d[1]], bd: DIM_SHORT[d][d[1]] }; });
}
const dimShort = (d, letter) => DIM_SHORT[d][letter];

module.exports = { dimTerms, dimShort, recommend, playedPovs, collection, summary, dayKey, dailyTask, checkIn, compare };
