const test = require("node:test");
const assert = require("node:assert");
const S = require("../scheduler.js");

const now = new Date(2027, 0, 10, 12).getTime();
const MIN = 60000;
const fresh = () => S.stateOf({});
const review = (ivl, lateDays = 0) => ({ type: "review", ivl, ease: 2.5, step: 0, lapses: 0, due: now - lateDays * 86400000 });

test("新卡：1 分 → 10 分 → 1 天畢業", () => {
  const s = fresh();
  assert.deepStrictEqual([1, 2, 3, 4].map((g) => S.label(s, g, now)), ["1 分", "5.5 分", "10 分", "4 天"]);
  const a = S.answer(s, 3, now);
  assert.strictEqual(a.due, now + 10 * MIN);
  const b = S.answer(a, 3, a.due);
  assert.strictEqual(b.type, "review");
  assert.strictEqual(b.ivl, 1);
});

test("複習卡四個按鈕與 ease", () => {
  const s = review(10);
  assert.strictEqual(S.answer(s, 2, now).ivl, 12);
  assert.strictEqual(S.answer(s, 3, now).ivl, 25);
  assert.strictEqual(S.answer(s, 4, now).ivl, 33);
  assert.strictEqual(S.answer(s, 2, now).ease, 2.35);
  assert.strictEqual(S.answer(s, 4, now).ease, 2.65);
  assert.strictEqual(S.answer(review(10, 4), 3, now).ivl, 30);
});

test("遺忘：重學 10 分鐘後回到 1 天", () => {
  const a = S.answer(review(30), 1, now);
  assert.strictEqual(a.type, "relearning");
  assert.strictEqual(a.lapses, 1);
  assert.strictEqual(a.due, now + 10 * MIN);
  assert.strictEqual(S.answer(a, 3, a.due).ivl, 1);
});

test("每日上限與挑卡順序", () => {
  const cards = Array.from({ length: 30 }, (_, i) => ({ id: String(i), createdAt: i }));
  assert.strictEqual(S.pick(cards, now, { new: 0, review: 0 }).counts.new, 20);
  assert.strictEqual(S.pick(cards, now, { new: 20, review: 0 }).card, null);
  const learning = { id: "L", createdAt: 0, srs: { type: "learning", step: 0, due: now - 1 } };
  assert.strictEqual(S.pick([...cards, learning], now, { new: 0, review: 0 }).card.id, "L");
});

test("舊版資料轉換", () => {
  assert.strictEqual(S.stateOf({ box: 3, due: 5 }).ivl, 7);
  assert.strictEqual(S.stateOf({ box: 0 }).type, "new");
});
