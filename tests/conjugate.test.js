const test = require("node:test");
const assert = require("node:assert");
const C = require("../conjugate.js");

const get = (r, label) => r.forms.find((f) => f.label === label)?.value;
const check = (args, expected) => {
  const r = C.conjugate(...args);
  for (const [k, v] of Object.entries(expected)) assert.strictEqual(get(r, k), v, args[0] + " " + k);
  return r;
};

test("一段：上一段與下一段", () => {
  assert.strictEqual(check(["食べる", "たべる", "v1"], { "ます形": "食べます", "て形": "食べて", "命令形": "食べろ" }).group, "下一段動詞");
  assert.strictEqual(check(["起きる", "おきる", "v1"], { "可能形": "起きられる", "意向形": "起きよう" }).group, "上一段動詞");
  assert.strictEqual(C.conjugate("見る", "みる", "v1").group, "上一段動詞");
});

test("五段各行與例外", () => {
  check(["書く", "かく", "v5k"], { "て形": "書いて", "ない形": "書かない", "可能形": "書ける", "使役受身形": "書かされる" });
  check(["泳ぐ", "およぐ", "v5g"], { "た形（過去）": "泳いだ" });
  check(["話す", "はなす", "v5s"], { "て形": "話して", "使役受身形": "話させられる" });
  check(["買う", "かう", "v5u"], { "ない形": "買わない", "て形": "買って" });
  check(["読む", "よむ", "v5m"], { "て形": "読んで", "意向形": "読もう" });
  check(["行く", "いく", "v5k-s"], { "て形": "行って" });
  check(["ある", "ある", "v5r-i"], { "ない形": "ない", "受身形": undefined });
  check(["くださる", "くださる", "v5aru"], { "ます形": "くださいます", "命令形": "ください" });
  check(["問う", "とう", "v5u-s"], { "て形": "問うて" });
});

test("不規則與形容詞", () => {
  check(["来る", "くる", "vk"], { "ない形": "来ない", "ます形": "来ます" });
  check(["くる", "くる", "vk"], { "ない形": "こない", "ます形": "きます", "ば形（假定）": "くれば" });
  check(["勉強", "べんきょう", "vs"], { "可能形": "勉強できる", "て形": "勉強して" });
  check(["高い", "たかい", "adj-i"], { "過去否定": "高くなかった" });
  check(["かっこいい", "かっこいい", "adj-ix"], { "否定": "かっこよくない" });
  check(["静か", "しずか", "adj-na"], { "連體形": "静かな" });
});

test("猜測與自他", () => {
  assert.strictEqual(C.guessVerbTag("走る", "はしる"), "v5r");
  assert.strictEqual(C.guessVerbTag("寝る", "ねる"), "v1");
  assert.strictEqual(C.transitivity(["v5k", "vt", "vi"]), "自他動詞兩用");
});

test("英文動詞", () => {
  const f = (w) => C.englishVerb(w).forms.map((x) => x.value).join(" ");
  assert.strictEqual(f("go"), "go goes going went gone");
  assert.strictEqual(f("study"), "study studies studying studied studied");
  assert.strictEqual(f("stop"), "stop stops stopping stopped stopped");
  assert.strictEqual(f("make"), "make makes making made made");
  assert.strictEqual(f("visit"), "visit visits visiting visited visited");
  assert.strictEqual(f("die"), "die dies dying died died");
  assert.strictEqual(f("see"), "see sees seeing saw seen");
});

test("英文自他動詞標籤", () => {
  const wt = "==English==\n===Verb===\n# {{lb|en|transitive}} a\n## {{lb|en|intransitive}} b\n#: {{lb|en|x}}\n==French==\n===Verb===\n# c";
  assert.strictEqual(C.englishTransitivity(wt), "自他動詞兩用");
  assert.strictEqual(C.englishTransitivity("==English==\n===Noun===\n# {{lb|en|transitive}}"), "");
});
