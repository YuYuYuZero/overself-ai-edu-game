// 存档：与网页版用同一套 key 和 JSON 格式（localStorage → wx 本地缓存）。所有数据只存在本机。
const env = require("../shared/index.js");
const STORIES = env.STORIES;
const ls = env.localStorage;

function get(k) { try { return JSON.parse(ls.getItem(k)); } catch (e) { return null; } }
function set(k, v) { try { ls.setItem(k, JSON.stringify(v)); } catch (e) {} }

// 与网页版 Story.list / saved / cards 一致，供首页、书架、测试结果页、技能卡页使用
const list = () => Object.values(STORIES).sort((a, b) => (a.order || 99) - (b.order || 99));
const raw = id => get(STORIES[id].key);
const saved = id => { const s = raw(id); return s && !s.ended ? s : null; };
const storyCards = () => list().reduce((all, st) =>
  all.concat(((raw(st.id) || {}).cards || []).map(c => Object.assign({}, c, { story: st.title, P: st.POV[c.pov] }))), []);

// 练习关进度（网页版 game.js 的 complement.progress.v1）、MBTI 测试结果与作答草稿、结果页的形象性别（网页版 quiz-ui.js）
const PROGRESS = "complement.progress.v1", TYPE = "overself.mbti.v1", DRAFT = "overself.quiz.draft.v2", SEX = "overself.avatar.v1";
const progress = () => get(PROGRESS) || { stars: {}, cards: {} };
const saveProgress = p => set(PROGRESS, p);
const mbti = () => env.MBTI.normalize(get(TYPE)); // 兼容 v1 存档（22 题二选一）
const saveMbti = r => set(TYPE, r);
const quizDraft = () => get(DRAFT);
const saveQuizDraft = d => (d ? set(DRAFT, d) : ls.removeItem(DRAFT));
const avatarSex = () => (get(SEX) === "m" ? "m" : "f");
const saveAvatarSex = s => set(SEX, s === "m" ? "m" : "f");

// ---------- 小程序 v5 新增 ----------
// 朋友：从朋友分享的卡片 / 链接进来时记下 TA 的类型（?t=ENFP），用于结果页「对比」和图鉴。最多留 8 个，同型只留最新
const FRIENDS = "overself.friends.v1";
const friends = () => (get(FRIENDS) || []).filter(f => f && env.MBTI.names[f.t]);
function addFriend(t) {
  t = String(t || "").toUpperCase();
  if (!env.MBTI.names[t]) return null;
  const list = friends().filter(f => f.t !== t);
  list.unshift({ t, at: Date.now() });
  set(FRIENDS, list.slice(0, 8));
  return t;
}
// 每日一练：{ last: "2026-11-27", streak: 连续天数, total: 累计天数 }
const DAILY = "overself.daily.v1";
const daily = () => get(DAILY) || { last: "", streak: 0, total: 0 };
const saveDaily = d => set(DAILY, d);
// 达成过的结局：{ campus: ["best", "mid"] }。故事存档在退出时会回到章首，所以结局单独记
const ENDINGS = "overself.endings.v1";
const endings = () => get(ENDINGS) || {};
function addEnding(story, id) {
  const all = endings(), list = all[story] || [];
  if (list.indexOf(id) < 0) list.push(id);
  all[story] = list;
  set(ENDINGS, all);
}

module.exports = {
  get, set, list, raw, saved, storyCards, progress, saveProgress, mbti, saveMbti, quizDraft, saveQuizDraft, avatarSex, saveAvatarSex,
  friends, addFriend, daily, saveDaily, endings, addEnding
};
