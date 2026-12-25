/* Anki 經典排程（SM-2 變體），參數採 Anki 預設值。瀏覽器與 Node 共用。 */
(function (root) {
  "use strict";
  const MIN = 60000, DAY = 86400000;
  const CFG = {
    learnSteps: [1, 10], relearnSteps: [10], // 分鐘
    graduateIvl: 1, easyIvl: 4,              // 天
    startEase: 2.5, minEase: 1.3, hardFactor: 1.2, easyBonus: 1.3,
    maxIvl: 36500, newPerDay: 20, reviewsPerDay: 200,
    rolloverHour: 4,                         // 每天凌晨 4 點換日
    learnAhead: 20 * MIN,
  };

  /** 本地時間的「學習日」編號 */
  function dayNumber(ms) {
    const d = new Date(ms - CFG.rolloverHour * 3600000);
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  }
  function startOfDayAfter(now, days) {
    const d = new Date(now - CFG.rolloverHour * 3600000);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, CFG.rolloverHour).getTime();
  }

  /** 卡片的排程狀態；舊版（box 制）資料在這裡轉換。 */
  function stateOf(card) {
    if (card.srs) return card.srs;
    if (card.box > 0) return { type: "review", ivl: [0, 1, 3, 7, 14, 30, 90][card.box] || 1, ease: CFG.startEase, due: card.due || 0, step: 0, lapses: 0 };
    return { type: "new", ivl: 0, ease: CFG.startEase, due: 0, step: 0, lapses: 0 };
  }

  const clamp = (days) => Math.min(Math.max(1, Math.round(days)), CFG.maxIvl);

  /** grade: 1 重來、2 困難、3 良好、4 簡單。回傳新的狀態，不修改原資料。 */
  function answer(state, grade, now) {
    const s = { ...state };
    const inSteps = (type, steps, step, minutes) => Object.assign(s, { type, step, due: now + (minutes ?? steps[step]) * MIN });
    const toReview = (ivl) => Object.assign(s, { type: "review", step: 0, ivl: clamp(ivl), due: startOfDayAfter(now, clamp(ivl)) });

    if (s.type === "review") {
      const late = Math.max(0, dayNumber(now) - dayNumber(s.due));
      if (grade === 1) {
        s.lapses += 1;
        s.ease = Math.max(CFG.minEase, s.ease - 0.2);
        s.ivl = 1; // Anki 預設：遺忘後新間隔 0%，最少 1 天
        return inSteps("relearning", CFG.relearnSteps, 0);
      }
      const hard = clamp(Math.max(s.ivl + 1, s.ivl * CFG.hardFactor));
      const good = clamp(Math.max(hard + 1, (s.ivl + late / 2) * s.ease));
      const easy = clamp(Math.max(good + 1, (s.ivl + late) * s.ease * CFG.easyBonus));
      if (grade === 2) s.ease = Math.max(CFG.minEase, s.ease - 0.15);
      if (grade === 4) s.ease += 0.15;
      return toReview(grade === 2 ? hard : grade === 3 ? good : easy);
    }

    const re = s.type === "relearning";
    const type = re ? "relearning" : "learning";
    const steps = re ? CFG.relearnSteps : CFG.learnSteps;
    const step = s.type === "new" ? 0 : s.step;
    if (grade === 1) return inSteps(type, steps, 0);
    if (grade === 2) {
      // 第一步的「困難」取前兩步平均；只有一步時為 1.5 倍
      const minutes = step > 0 ? steps[step] : steps.length > 1 ? (steps[0] + steps[1]) / 2 : steps[0] * 1.5;
      return inSteps(type, steps, step, minutes);
    }
    if (grade === 3 && step + 1 < steps.length) return inSteps(type, steps, step + 1);
    if (re) return toReview(grade === 4 ? s.ivl + 1 : s.ivl);
    return toReview(grade === 4 ? CFG.easyIvl : CFG.graduateIvl);
  }

  /** 按鈕上顯示的下次間隔 */
  function label(state, grade, now) {
    const next = answer(state, grade, now);
    if (next.type !== "review") {
      const minutes = (next.due - now) / MIN;
      return minutes < 60 ? `${Math.round(minutes * 10) / 10} 分` : `${Math.round(minutes / 60)} 小時`;
    }
    return next.ivl < 30 ? `${next.ivl} 天` : next.ivl < 365 ? `${(next.ivl / 30).toFixed(1)} 個月` : `${(next.ivl / 365).toFixed(1)} 年`;
  }

  /**
   * 挑下一張：到時間的學習卡 → 複習卡與新卡 → 20 分鐘內到期的學習卡。
   * used = 今天已做的 {new, review} 數量。
   */
  function pick(cards, now, used, random = Math.random) {
    const items = cards.map((card) => ({ card, s: stateOf(card) }));
    const learning = items.filter((x) => x.s.type === "learning" || x.s.type === "relearning").sort((a, b) => a.s.due - b.s.due);
    const review = used.review < CFG.reviewsPerDay
      ? items.filter((x) => x.s.type === "review" && dayNumber(x.s.due) <= dayNumber(now)) : [];
    const fresh = used.new < CFG.newPerDay
      ? items.filter((x) => x.s.type === "new").sort((a, b) => a.card.createdAt - b.card.createdAt) : [];
    const counts = {
      new: Math.min(fresh.length, CFG.newPerDay - used.new),
      learning: learning.filter((x) => dayNumber(x.s.due) <= dayNumber(now)).length,
      review: Math.min(review.length, CFG.reviewsPerDay - used.review),
    };
    let next = learning.find((x) => x.s.due <= now);
    if (!next && (review.length || fresh.length)) {
      // 新卡依比例穿插在複習卡之間
      const useNew = fresh.length && random() < counts.new / (counts.new + counts.review);
      next = useNew || !review.length ? fresh[0] : review[Math.floor(random() * review.length)];
    }
    if (!next) next = learning.find((x) => x.s.due <= now + CFG.learnAhead);
    return { card: next ? next.card : null, counts };
  }

  const api = { CFG, dayNumber, stateOf, answer, label, pick };
  if (typeof module !== "undefined") module.exports = api;
  else root.SRS = api;
})(this);
