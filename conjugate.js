/* 日文／英文詞性判定與活用變化。瀏覽器與 Node 共用。 */
(function (root) {
  "use strict";

  const I_ROW = "いきぎしじちぢにひびぴみりゐ";
  const E_ROW = "えけげせぜてでねへべぺめれゑ";

  // 五段：語尾 → [あ段, い段, う段, え段, お段, て形, た形]
  const GODAN = {
    "う": ["わ", "い", "う", "え", "お", "って", "った"],
    "く": ["か", "き", "く", "け", "こ", "いて", "いた"],
    "ぐ": ["が", "ぎ", "ぐ", "げ", "ご", "いで", "いだ"],
    "す": ["さ", "し", "す", "せ", "そ", "して", "した"],
    "つ": ["た", "ち", "つ", "て", "と", "って", "った"],
    "ぬ": ["な", "に", "ぬ", "ね", "の", "んで", "んだ"],
    "ぶ": ["ば", "び", "ぶ", "べ", "ぼ", "んで", "んだ"],
    "む": ["ま", "み", "む", "め", "も", "んで", "んだ"],
    "る": ["ら", "り", "る", "れ", "ろ", "って", "った"],
  };

  const LABELS = ["辞書形", "ます形", "ない形", "た形（過去）", "て形", "可能形", "受身形",
    "使役形", "使役受身形", "命令形", "禁止形", "意向形", "ば形（假定）", "たら形"];

  function godanForms(stem, end, type) {
    const [a, i, u, e, o, te0, ta0] = GODAN[end];
    let te = te0, ta = ta0;
    if (type === "v5k-s") { te = "って"; ta = "った"; }      // 行く
    if (type === "v5u-s") { te = "うて"; ta = "うた"; }      // 問う
    const aru = type === "v5aru";                            // くださる、いらっしゃる
    const f = [
      stem + u,
      stem + (aru ? "い" : i) + "ます",
      stem + a + "ない",
      stem + ta,
      stem + te,
      stem + e + "る",
      stem + a + "れる",
      stem + a + "せる",
      stem + (end === "す" ? a + "せられる" : a + "される"),
      stem + (aru ? "い" : e),
      stem + u + "な",
      stem + o + "う",
      stem + e + "ば",
      stem + ta + "ら",
    ];
    if (type === "v5r-i") {                                  // ある
      f[2] = stem.slice(0, -1) + "ない";
      f[5] = stem + "り得る";
      f[6] = f[7] = f[8] = null;
    }
    return f;
  }

  function ichidanForms(stem, type) {
    return [
      stem + "る", stem + "ます", stem + "ない", stem + "た", stem + "て",
      stem + "られる", stem + "られる", stem + "させる", stem + "させられる",
      type === "v1-s" ? stem : stem + "ろ",                  // くれる → くれ
      stem + "るな", stem + "よう", stem + "れば", stem + "たら",
    ];
  }

  function suruForms(p) {
    return [p + "する", p + "します", p + "しない", p + "した", p + "して",
      p + "できる", p + "される", p + "させる", p + "させられる",
      p + "しろ／" + p + "せよ", p + "するな", p + "しよう", p + "すれば", p + "したら"];
  }

  // 来る：漢字寫法時讀音會變，kanji=true 代表用「来」
  function kuruForms(p, kanji) {
    const k = (r, rest) => p + (kanji ? "来" : r) + rest;
    return [k("く", "る"), k("き", "ます"), k("こ", "ない"), k("き", "た"), k("き", "て"),
      k("こ", "られる"), k("こ", "られる"), k("こ", "させる"), k("こ", "させられる"),
      k("こ", "い"), k("く", "るな"), k("こ", "よう"), k("く", "れば"), k("き", "たら")];
  }

  const isVerbTag = (t) => /^(v1|v5|vk|vs-i|vs-s|vz)/.test(t);

  /** 回傳 {type, group, forms:[{label, value}]}；不是可變化的詞則回傳 null。 */
  function conjugate(word, reading, tag) {
    reading = reading || word;
    let forms, group;
    if (tag === "v1" || tag === "v1-s") {
      if (!word.endsWith("る")) return null;
      const prev = reading.slice(-2, -1);
      group = I_ROW.includes(prev) ? "上一段動詞" : E_ROW.includes(prev) ? "下一段動詞" : "一段動詞";
      forms = ichidanForms(word.slice(0, -1), tag);
    } else if (/^v5/.test(tag)) {
      const end = word.slice(-1);
      if (!GODAN[end]) return null;
      group = "五段動詞（" + end + "）";
      forms = godanForms(word.slice(0, -1), end, tag);
    } else if (tag === "vk") {
      const kanji = word.endsWith("来る");
      group = "カ變動詞（来る）";
      forms = kuruForms(word.slice(0, -2), kanji);
    } else if (tag === "vs-i" || tag === "vs-s") {
      group = "サ變動詞（する）";
      forms = suruForms(word.replace(/(する|為る)$/, ""));
    } else if (tag === "vs") {
      group = "名詞＋する（サ變）";
      forms = suruForms(word.replace(/する$/, ""));
    } else if (tag === "adj-i" || tag === "adj-ix") {
      let s = word.slice(0, -1);
      if (tag === "adj-ix") s = word.replace(/(いい|良い)$/, (m) => (m === "いい" ? "よ" : "良"));
      group = "い形容詞";
      return { group, forms: pack(["原形", "否定", "過去", "過去否定", "て形", "副詞形", "假定形"],
        [word, s + "くない", s + "かった", s + "くなかった", s + "くて", s + "く", s + "ければ"]) };
    } else if (tag === "adj-na") {
      group = "な形容詞";
      return { group, forms: pack(["連體形", "丁寧形", "否定", "過去", "て形", "副詞形", "假定形"],
        [word + "な", word + "です", word + "ではない", word + "だった", word + "で", word + "に", word + "なら"]) };
    } else return null;
    return { group, forms: pack(LABELS, forms) };
  }

  function pack(labels, values) {
    return labels.map((label, i) => ({ label, value: values[i] })).filter((x) => x.value);
  }

  /** 辭典查不到時，依語尾猜動詞類型。 */
  function guessVerbTag(word, reading) {
    reading = reading || word;
    if (/(来る|くる)$/.test(word) && /くる$/.test(reading) && /^(来る|くる)$/.test(word)) return "vk";
    if (/する$/.test(word)) return "vs-i";
    const end = word.slice(-1);
    if (!GODAN[end]) return null;
    // 看起來像一段、其實是五段的常見例外
    const exception = /(走る|入る|帰る|切る|知る|要る|限る|握る|喋る|滑る|蹴る|焦る|減る|照る|練る|散る)$/.test(word);
    if (end === "る" && !exception) {
      const prev = reading.slice(-2, -1);
      if (I_ROW.includes(prev) || E_ROW.includes(prev)) return "v1";
    }
    return "v5" + { "う": "u", "く": "k", "ぐ": "g", "す": "s", "つ": "t", "ぬ": "n", "ぶ": "b", "む": "m", "る": "r" }[end];
  }

  function transitivity(tags) {
    const t = tags.includes("vt"), i = tags.includes("vi");
    return t && i ? "自他動詞兩用" : t ? "他動詞" : i ? "自動詞" : "";
  }

  // ---------- 英文 ----------
  const IRREGULAR = {};
  ("arise arose arisen,awake awoke awoken,be was/were been,bear bore borne,beat beat beaten,become became become," +
   "begin began begun,bend bent bent,bet bet bet,bind bound bound,bite bit bitten,bleed bled bled,blow blew blown," +
   "break broke broken,breed bred bred,bring brought brought,build built built,burst burst burst,buy bought bought," +
   "cast cast cast,catch caught caught,choose chose chosen,cling clung clung,come came come,cost cost cost," +
   "creep crept crept,cut cut cut,deal dealt dealt,dig dug dug,do did done,draw drew drawn,drink drank drunk," +
   "drive drove driven,eat ate eaten,fall fell fallen,feed fed fed,feel felt felt,fight fought fought,find found found," +
   "flee fled fled,fling flung flung,fly flew flown,forbid forbade forbidden,forget forgot forgotten," +
   "forgive forgave forgiven,freeze froze frozen,get got got/gotten,give gave given,go went gone,grind ground ground," +
   "grow grew grown,hang hung hung,have had had,hear heard heard,hide hid hidden,hit hit hit,hold held held," +
   "hurt hurt hurt,keep kept kept,kneel knelt knelt,know knew known,lay laid laid,lead led led,leave left left," +
   "lend lent lent,let let let,lie lay lain,light lit lit,lose lost lost,make made made,mean meant meant," +
   "meet met met,mistake mistook mistaken,overcome overcame overcome,pay paid paid,put put put,quit quit quit," +
   "read read read,ride rode ridden,ring rang rung,rise rose risen,run ran run,say said said,see saw seen," +
   "seek sought sought,sell sold sold,send sent sent,set set set,shake shook shaken,shed shed shed,shine shone shone," +
   "shoot shot shot,show showed shown,shrink shrank shrunk,shut shut shut,sing sang sung,sink sank sunk,sit sat sat," +
   "sleep slept slept,slide slid slid,sling slung slung,speak spoke spoken,speed sped sped,spend spent spent," +
   "spin spun spun,spit spat spat,split split split,spread spread spread,spring sprang sprung,stand stood stood," +
   "steal stole stolen,stick stuck stuck,sting stung stung,stink stank stunk,strike struck struck," +
   "strive strove striven,swear swore sworn,sweep swept swept,swim swam swum,swing swung swung,take took taken," +
   "teach taught taught,tear tore torn,tell told told,think thought thought,throw threw thrown," +
   "thrust thrust thrust,tread trod trodden,understand understood understood,undertake undertook undertaken," +
   "upset upset upset,wake woke woken,wear wore worn,weave wove woven,weep wept wept,win won won,wind wound wound," +
   "withdraw withdrew withdrawn,write wrote written")
    .split(",").forEach((row) => { const [b, p, pp] = row.split(" "); IRREGULAR[b] = [p, pp]; });

  // 重音在後、需要重複字尾子音的多音節動詞
  const DOUBLE = new Set(["admit", "begin", "commit", "compel", "control", "defer", "deter", "emit", "expel",
    "forbid", "forget", "incur", "occur", "omit", "permit", "prefer", "propel", "rebel", "refer", "regret",
    "submit", "transfer", "transmit", "upset", "equip", "quit", "acquit", "patrol", "excel"]);

  function englishVerb(base) {
    const w = base.toLowerCase().trim();
    if (!/^[a-z]+$/.test(w)) return null;
    const cvc = (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w)) || DOUBLE.has(w);
    const dbl = cvc ? w + w.slice(-1) : w;
    let third = /(s|x|z|ch|sh|o)$/.test(w) ? w + "es" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : w + "s";
    if (w === "be") third = "is";
    if (w === "have") third = "has";
    let ing;
    if (/ie$/.test(w)) ing = w.slice(0, -2) + "ying";
    else if (/[^eoy]e$/.test(w) && w.length > 2) ing = w.slice(0, -1) + "ing";
    else ing = dbl + "ing";
    let past, pp;
    if (IRREGULAR[w]) [past, pp] = IRREGULAR[w];
    else {
      past = /e$/.test(w) ? w + "d" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ied" : dbl + "ed";
      pp = past;
    }
    return { group: IRREGULAR[w] ? "不規則動詞" : "規則動詞",
      forms: pack(["原形", "第三人稱單數", "現在分詞", "過去式", "過去分詞"], [w, third, ing, past, pp]) };
  }

  /** 從 Wiktionary 原始碼的 English → Verb 段落讀出自／他動詞標籤。 */
  function englishTransitivity(wikitext) {
    const english = (wikitext.split(/^==English==\s*$/m)[1] || "").split(/^==[^=].*==\s*$/m)[0];
    let inVerb = false, vt = false, vi = false;
    for (const line of english.split("\n")) {
      const heading = line.match(/^===+\s*(.*?)\s*===+\s*$/);
      if (heading) { inVerb = heading[1] === "Verb"; continue; }
      if (!inVerb || !/^#+(?![:*])/.test(line)) continue;
      for (const [, labels] of line.matchAll(/\{\{(?:lb|lbl|tlb|label)\|en\|([^{}]*)\}\}/g)) {
        const parts = labels.split("|");
        // 古語、罕用義不算
        if (parts.some((x) => /^(obsolete|archaic|rare|dated)$/.test(x))) continue;
        if (parts.includes("ambitransitive")) vt = vi = true;
        if (parts.includes("transitive")) vt = true;
        if (parts.includes("intransitive")) vi = true;
      }
    }
    return transitivity([vt && "vt", vi && "vi"].filter(Boolean));
  }

  const api = { conjugate, guessVerbTag, transitivity, englishVerb, englishTransitivity, isVerbTag };
  if (typeof module !== "undefined") module.exports = api;
  else root.Conj = api;
})(this);
