(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const KEY = "wordbook.v1";
  const GH_KEY = "wordbook.github";
  const DAY = 86400000;
  const STATS_KEY = "wordbook.stats";

  const POS = {
    v1: "動詞・一段", "v1-s": "動詞・一段（くれる型）",
    v5u: "動詞・五段（う）", v5k: "動詞・五段（く）", v5g: "動詞・五段（ぐ）", v5s: "動詞・五段（す）",
    v5t: "動詞・五段（つ）", v5n: "動詞・五段（ぬ）", v5b: "動詞・五段（ぶ）", v5m: "動詞・五段（む）",
    v5r: "動詞・五段（る）", "v5k-s": "動詞・五段（行く型）", "v5r-i": "動詞・五段（ある型）",
    "v5u-s": "動詞・五段（問う型）", v5aru: "動詞・五段（くださる型）",
    vk: "動詞・カ變（来る）", "vs-i": "動詞・サ變（する）", "vs-s": "動詞・サ變（特殊）", vz: "動詞・ずる",
    vs: "名詞／する動詞",
    "adj-i": "い形容詞", "adj-ix": "い形容詞（いい型）", "adj-na": "な形容詞", "adj-no": "の形容詞",
    "adj-pn": "連體詞", "adj-t": "たる形容詞", "adj-f": "名詞修飾語",
    n: "名詞", pn: "代名詞", adv: "副詞", "adv-to": "副詞（と）", prt: "助詞", conj: "接續詞",
    int: "感嘆詞", exp: "慣用表現", ctr: "助數詞", pref: "接頭詞", suf: "接尾詞",
    "n-suf": "接尾名詞", "n-pref": "接頭名詞", num: "數詞", aux: "助動詞", "aux-v": "補助動詞", "aux-adj": "補助形容詞", cop: "判斷詞",
  };
  const EN_POS = {
    noun: "名詞", "proper noun": "專有名詞", verb: "動詞", adjective: "形容詞", adverb: "副詞", pronoun: "代名詞",
    preposition: "介系詞", conjunction: "連接詞", interjection: "感嘆詞", determiner: "限定詞", numeral: "數詞",
    article: "冠詞", phrase: "片語",
  };

  // ---------- 儲存 ----------
  const load = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  let words = load(KEY, []); // 刪除的項目保留 deleted 標記，同步時才不會復活
  const persist = () => localStorage.setItem(KEY, JSON.stringify(words));
  // 自訂分類和單字放在同一個陣列（kind: "deck"），匯出與同步就會一起帶走
  const alive = () => words.filter((w) => !w.deleted && w.kind !== "deck");
  const decks = () => words.filter((w) => !w.deleted && w.kind === "deck");
  const BUILTIN = { ja: { name: "日文", code: "ja-JP" }, en: { name: "英文", code: "en-US" } };
  const deckOf = (id) => BUILTIN[id] || words.map((w) => (w.id === id && w.kind === "deck" ? { name: w.word, code: w.code } : null)).find(Boolean) || { name: "其他", code: "" };
  const isBuiltin = (id) => id === "ja" || id === "en";
  const translateCode = (code) => (code === "zh-CN" ? "zh-CN" : code.split("-")[0]);

  function merge(a, b) {
    const map = new Map();
    for (const w of [...a, ...b]) {
      if (!w || typeof w.id !== "string" || typeof w.word !== "string") continue;
      const old = map.get(w.id);
      if (!old || (w.updatedAt || 0) > (old.updatedAt || 0)) map.set(w.id, w);
    }
    return [...map.values()];
  }

  // ---------- 小工具 ----------
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== false) node.setAttribute(k, v === true ? "" : v);
    }
    node.append(...children.filter((c) => c !== null && c !== undefined && c !== ""));
    return node;
  }
  let toastTimer;
  function toast(msg) {
    $("toast").textContent = msg;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").hidden = true), 3000);
  }
  function speak(text, lang) {
    if (!window.speechSynthesis) return toast("這個瀏覽器不支援發音");
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = deckOf(lang).code || "zh-TW";
    speechSynthesis.speak(u);
  }
  const speakBtn = (w) => el("button", { type: "button", "aria-label": "發音", onclick: (e) => { e.stopPropagation(); speak(w.reading && w.lang === "ja" ? w.reading : w.word, w.lang); } }, "🔊");

  function conjugationOf(w) {
    if (w.lang === "ja") return Conj.conjugate(w.word, w.reading, w.pos);
    return w.lang === "en" && w.pos === "verb" ? Conj.englishVerb(w.word) : null;
  }
  function conjTable(w) {
    const c = conjugationOf(w);
    if (!c) return null;
    return el("div", {}, el("p", { class: "hint" }, c.group + "・活用變化"),
      el("table", { class: "conj" }, el("tbody", {}, ...c.forms.map((f) => el("tr", {}, el("th", {}, f.label), el("td", {}, f.value))))));
  }
  const posName = (w) => (w.lang === "ja" ? POS[w.pos] : w.lang === "en" ? EN_POS[w.pos] : null) || w.pos || (isBuiltin(w.lang) ? "未分類" : deckOf(w.lang).name);

  // ---------- 活用變化填空 ----------
  const clean = (s) => s.normalize("NFKC").trim().toLowerCase();
  function quizTable(w) {
    const c = conjugationOf(w);
    if (!c) return null;
    // 漢字寫法和假名寫法都算對
    const byReading = w.lang === "ja" && w.reading ? Conj.conjugate(w.reading, w.reading, w.pos) : null;
    const rows = c.forms.filter((f) => !["辞書形", "原形", "連體形"].includes(f.label)).map((f) => {
      const alt = byReading?.forms.find((x) => x.label === f.label)?.value;
      const accepted = [f.value, alt].filter(Boolean).flatMap((v) => [v, ...v.split(/[／\/]/)]).map(clean);
      const input = el("input", { type: "text", "aria-label": f.label, autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
      const result = el("span", { class: "result", "aria-live": "polite" });
      const show = (cls, text) => { result.className = "result " + cls; result.textContent = text; };
      const check = () => {
        if (!input.value.trim()) return show("", "");
        accepted.includes(clean(input.value)) ? show("ok", "✓ 正確") : show("ng", "✗ 再想想");
      };
      const reveal = () => show("answer", f.value + (alt && alt !== f.value ? `（${alt}）` : ""));
      input.addEventListener("input", () => show("", ""));
      input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        check();
      });
      return { check, reveal, input, show,
        tr: el("tr", {}, el("th", {}, f.label), el("td", {}, input), el("td", {}, result),
          el("td", {}, el("button", { type: "button", onclick: reveal }, "看答案"))) };
    });
    return el("div", { class: "quiz", onclick: (e) => e.stopPropagation() },
      el("p", { class: "hint" }, c.group + "・填填看（按 Enter 檢查）"),
      el("table", { class: "conj" }, el("tbody", {}, ...rows.map((r) => r.tr))),
      el("div", { class: "row center" },
        el("button", { type: "button", onclick: () => rows.forEach((r) => r.check()) }, "對答案"),
        el("button", { type: "button", onclick: () => rows.forEach((r) => r.reveal()) }, "全部看答案"),
        el("button", { type: "button", onclick: () => rows.forEach((r) => { r.input.value = ""; r.show("", ""); }) }, "清除重寫")));
  }

  // ---------- 翻譯 ----------
  async function getJSON(url, options) {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000), ...options });
    if (!res.ok) throw Object.assign(new Error("HTTP " + res.status), { status: res.status });
    return res.json();
  }
  async function translate(text, from, to) {
    const q = encodeURIComponent(text);
    try {
      const d = await getJSON(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=${q}`);
      return d[0].map((part) => part[0]).join("");
    } catch {
      const d = await getJSON(`https://api.mymemory.translated.net/get?q=${q}&langpair=${from}|${to}`);
      if (Number(d.responseStatus) !== 200) throw new Error(d.responseDetails || "翻譯失敗");
      return d.responseData.translatedText;
    }
  }

  // ---------- 辭典 ----------
  const index = new Map();
  (window.JMDICT || []).forEach((entry) => {
    for (const key of new Set([...entry[0], ...entry[1]])) {
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(entry);
    }
  });

  function lookupJa(q) {
    let entries = index.get(q) || [];
    let suru = false;
    if (!entries.length && q.endsWith("する")) {          // 勉強する → 勉強（vs）
      entries = (index.get(q.slice(0, -2)) || []).filter((e) => e[2].some((s) => s[0].includes("vs")));
      suru = entries.length > 0;
    }
    const isKana = /^[ぁ-ヿ]+$/.test(q);
    const found = entries.map(([kanji, kana, senses]) => {
      const usuallyKana = senses[0][2] === 1;
      const word = suru ? q : kanji.includes(q) || kana.includes(q) ? q : kanji[0] || kana[0];
      const base = suru ? q.slice(0, -2) : q;
      const reading = kana.includes(base) ? base + (suru ? "する" : "") : kana[0] + (suru ? "する" : "");
      // 詞性取第一個義項；動詞標籤優先
      let tags = senses[0][0];
      const pos = suru ? "vs" : tags.find(Conj.isVerbTag) || tags.find((t) => POS[t]) || tags[0];
      const allTags = senses.flatMap((s) => s[0]);
      return {
        word: isKana && !usuallyKana && kanji.length ? kanji[0] : word,
        reading, pos,
        trans: Conj.transitivity(allTags),
        gloss: senses.map((s, i) => `${i + 1}. ${s[1]}`).join("\n"),
        first: senses[0][1],
        options: [...new Set(allTags.concat(allTags.includes("vs") ? ["vs"] : []))],
        rank: (usuallyKana ? 0 : 1) + (kana[0] === base ? 0 : 2),
      };
    });
    return isKana ? found.sort((a, b) => a.rank - b.rank) : found;
  }

  async function lookupEn(q) {
    const word = q.toLowerCase();
    const title = encodeURIComponent(word.replace(/ /g, "_"));
    const [data, source] = await Promise.all([
      getJSON("https://en.wiktionary.org/api/rest_v1/page/definition/" + title),
      getJSON(`https://en.wiktionary.org/w/api.php?action=parse&page=${title}&prop=wikitext&formatversion=2&format=json&origin=*`)
        .catch(() => null), // 拿不到標記時只是不判定自他，其他照常
    ]);
    const trans = Conj.englishTransitivity(source?.parse?.wikitext || "");
    const plain = (html) => new DOMParser().parseFromString(html, "text/html").body.textContent.replace(/\s+/g, " ").trim();
    return (data.en || []).map((block) => {
      const pos = block.partOfSpeech.toLowerCase();
      const defs = block.definitions.map((d) => plain(d.definition)).filter(Boolean).slice(0, 4);
      return {
        word, reading: "", pos,
        trans: pos === "verb" ? trans : "",
        gloss: defs.map((d, i) => `${i + 1}. ${d}`).join("\n"),
        first: defs[0] || "",
        options: [pos],
      };
    }).filter((c) => c.first);
  }

  // ---------- 新增／編輯 ----------
  let editingId = null;
  let lookupSeq = 0;
  let editorLang = "ja";

  const draft = () => ({
    lang: editorLang,
    word: $("fWord").value.trim(),
    reading: editorLang === "ja" ? $("fReading").value.trim() : "",
    pos: isBuiltin(editorLang) ? $("fPos").value : $("fPosText").value.trim(),
    trans: $("transWrap").hidden ? "" : $("fTrans").value,
    meaning: $("fMeaning").value.trim(),
    gloss: $("fGloss").value.trim(),
    note: $("fNote").value.trim(),
  });

  function refreshEditor() {
    const w = draft();
    const isVerb = w.lang === "ja" ? Conj.isVerbTag(w.pos) : w.lang === "en" && w.pos === "verb";
    $("transWrap").hidden = !isVerb;
    const table = w.word ? conjTable(w) : null;
    $("conjPreview").replaceChildren(...(table ? [table] : []));
  }

  function fillEditor(c, lang, options) {
    editorLang = lang;
    const table = lang === "ja" ? POS : lang === "en" ? EN_POS : {};
    const custom = !isBuiltin(lang);
    $("fPos").parentElement.hidden = custom;
    $("fPosText").parentElement.hidden = !custom;
    $("fPosText").value = custom ? c.pos || "" : "";
    $("glossWrap").hidden = custom;
    $("wordLabel").textContent = custom ? "正面（要背的內容）" : "單字";
    $("meaningLabel").textContent = custom ? "背面（意思／答案）" : "中文意思";
    const keys = [...new Set([...(options || []), c.pos, ...Object.keys(table)])].filter(Boolean);
    $("fPos").replaceChildren(el("option", { value: "" }, "未分類"), ...keys.map((k) => el("option", { value: k }, table[k] || k)));
    $("fWord").value = c.word || "";
    $("fReading").value = c.reading || "";
    $("fReading").parentElement.hidden = lang === "en";
    $("readingLabel").textContent = lang === "ja" ? "讀音（假名）" : "讀音／提示（可空白）";
    $("fPos").value = c.pos || "";
    $("fTrans").value = c.trans || "";
    $("fMeaning").value = c.meaning || "";
    $("fGloss").value = c.gloss || "";
    $("fNote").value = c.note || "";
    $("editor").hidden = false;
    $("saveBtn").textContent = editingId ? "儲存修改" : "加入單字本";
    refreshEditor();
  }

  async function chooseCandidate(c, lang) {
    const seq = ++lookupSeq;
    fillEditor(c, lang, c.options);
    $("guessNote").textContent = c.guessed ? "辭典沒有收錄這個詞，詞性是依語尾推測的，請確認。" : "";
    try {
      // 日文直接翻單字；英文釋義當備援
      const code = deckOf(lang).code;
      if (!code) { $("fMeaning").placeholder = ""; return; } // 一般知識分類不翻譯
      const zh = await translate(c.word, translateCode(code), "zh-TW");
      if (seq === lookupSeq && !$("fMeaning").value) { $("fMeaning").value = zh; }
    } catch {
      if (seq === lookupSeq) $("fMeaning").placeholder = "自動翻譯失敗，請自行輸入";
    }
  }

  $("lookupForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = $("query").value.trim();
    if (!q) return;
    let lang = $("lang").value;
    if (lang === "en" && /[ぁ-ヿ一-鿿]/.test(q)) lang = "ja";
    $("lang").value = lang;
    editingId = null;
    $("editor").hidden = true; // 避免查詢中誤存上一個單字
    $("editor").reset();
    $("fMeaning").placeholder = "自動翻譯中…可自行修改";
    if (!isBuiltin(lang)) { // 自訂分類：沒有辭典，直接填卡片
      $("candidates").replaceChildren();
      chooseCandidate({ word: q, reading: "", pos: "", trans: "", gloss: "" }, lang);
      return;
    }
    $("candidates").replaceChildren(el("span", { class: "hint" }, "查詢中…"));
    const seq = ++lookupSeq;
    let list = [], failed = false;
    try { list = lang === "ja" ? lookupJa(q) : await lookupEn(q); } catch (err) { failed = err.status !== 404; }
    if (seq !== lookupSeq) return;
    if (!list.length) {
      const tag = lang === "ja" ? Conj.guessVerbTag(q) : null;
      list = [{ word: q, reading: lang === "ja" && /^[ぁ-ヿ]+$/.test(q) ? q : "", pos: tag || "", trans: "", gloss: "", guessed: Boolean(tag), options: [] }];
      if (failed) toast("無法連上英文辭典，請手動選擇詞性");
    }
    const chips = list.slice(0, 8).map((c, i) => el("button", {
      type: "button", class: i === 0 ? "active" : undefined,
      onclick: (ev) => {
        chips.forEach((b) => b.classList.remove("active"));
        ev.currentTarget.classList.add("active");
        chooseCandidate(c, lang);
      },
    }, `${c.word}${c.reading && c.reading !== c.word ? "（" + c.reading + "）" : ""}　${(lang === "ja" ? POS : EN_POS)[c.pos] || c.pos || ""}${c.first ? "　" + c.first.slice(0, 40) : ""}`));
    $("candidates").replaceChildren(...(chips.length > 1 ? chips : []));
    chooseCandidate(list[0], lang);
  });

  ["fWord", "fReading", "fPos"].forEach((id) => $(id).addEventListener("input", refreshEditor));

  function resetEditor() {
    editingId = null;
    lookupSeq++;
    $("editor").hidden = true;
    $("editor").reset();
    $("candidates").replaceChildren();
    $("query").value = "";
    $("query").focus();
  }
  $("cancelEdit").addEventListener("click", resetEditor);

  $("editor").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = draft();
    if (!data.word) return;
    const now = Date.now();
    const dup = alive().find((w) => w.id !== editingId && w.lang === data.lang && w.word === data.word && w.reading === data.reading);
    if (dup && !confirm("單字本已經有「" + data.word + "」，仍要再加一筆嗎？")) return;
    const old = words.find((w) => w.id === editingId);
    if (old) Object.assign(old, data, { updatedAt: now });
    else words.push({ id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now });
    persist();
    toast((old ? "已更新：" : "已加入：") + data.word);
    resetEditor();
  });

  // ---------- 自訂分類 ----------
  function renderDecks() {
    const all = [...Object.entries(BUILTIN).map(([id, d]) => [id, d.name]), ...decks().map((d) => [d.id, d.word])];
    for (const [id, withAll] of [["lang", false], ["filterLang", true], ["rLang", true]]) {
      const select = $(id), current = select.value;
      select.replaceChildren(...(withAll ? [el("option", { value: "" }, "全部分類")] : []), ...all.map(([v, name]) => el("option", { value: v }, name)));
      if ([...select.options].some((o) => o.value === current)) select.value = current;
    }
    $("deckList").replaceChildren(...decks().map((d) => el("div", { class: "word-head" },
      el("span", {}, `${d.word}（${alive().filter((w) => w.lang === d.id).length} 筆）`),
      el("button", { type: "button", class: "bad", onclick: () => {
        if (alive().some((w) => w.lang === d.id)) return toast("這個分類還有內容，請先刪除裡面的卡片");
        Object.assign(d, { deleted: true, updatedAt: Date.now() });
        persist();
        renderDecks();
      } }, "刪除"))));
  }
  $("deckForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("deckName").value.trim();
    if (!name) return;
    if (["日文", "英文", ...decks().map((d) => d.word)].includes(name)) return toast("已經有同名的分類");
    const id = "deck-" + crypto.randomUUID();
    words.push({ id, kind: "deck", word: name, code: $("deckCode").value, updatedAt: Date.now() });
    persist();
    renderDecks();
    $("deckForm").reset();
    $("lang").value = id;
    resetEditor();
    toast("已新增分類：" + name);
  });

  // ---------- 單字庫 ----------
  function renderList() {
    const q = $("search").value.trim().toLowerCase();
    const lang = $("filterLang").value;
    const list = alive()
      .filter((w) => (!lang || w.lang === lang) && (!q || [w.word, w.reading, w.meaning, w.gloss].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => b.createdAt - a.createdAt);
    $("count").textContent = `共 ${list.length} 個單字`;
    $("wordList").replaceChildren(...list.map((w) => el("article", { class: "card" },
      el("div", { class: "word-head" },
        el("div", {},
          el("div", { class: "word" }, w.word, w.reading && w.reading !== w.word ? el("span", { class: "reading" }, w.reading) : null),
          isBuiltin(w.lang) ? null : el("span", { class: "badge" }, deckOf(w.lang).name),
          el("span", { class: "badge" }, posName(w)),
          w.trans ? el("span", { class: "badge" }, w.trans) : null),
        speakBtn(w)),
      el("div", {}, w.meaning || ""),
      el("details", {}, el("summary", {}, "詳細內容與變化"),
        el("div", { class: "output" }, [w.gloss, w.note].filter(Boolean).join("\n\n")), quizTable(w)),
      el("div", { class: "row end" },
        el("button", { type: "button", onclick: () => {
          editingId = w.id;
          $("candidates").replaceChildren();
          $("guessNote").textContent = "";
          showTab("add");
          fillEditor(w, w.lang);
        } }, "編輯"),
        el("button", { type: "button", class: "bad", onclick: () => {
          if (!confirm("確定刪除「" + w.word + "」？")) return;
          Object.assign(w, { deleted: true, updatedAt: Date.now() });
          persist();
          renderList();
        } }, "刪除")))));
  }
  $("search").addEventListener("input", renderList);
  $("filterLang").addEventListener("change", renderList);

  // ---------- 字卡複習（Anki 排程） ----------
  let session = null, current = null, flipped = false, waitTimer;

  // 今天已經學了幾張新卡、複習了幾張（每台裝置各自計算）
  function todayStats() {
    const day = SRS.dayNumber(Date.now()), s = load(STATS_KEY, {});
    return s.day === day ? s : { day, new: 0, review: 0 };
  }
  const reviewPool = () => alive().filter((w) => !session.lang || w.lang === session.lang);

  function startReview() {
    session = { lang: $("rLang").value, cram: $("rScope").value === "all", done: 0 };
    if (session.cram) session.queue = reviewPool().sort(() => Math.random() - 0.5).map((w) => w.id);
    nextCard();
    if (current) $("flashcard").focus();
  }

  function nextCard() {
    clearTimeout(waitTimer);
    flipped = false;
    let counts = null;
    if (session.cram) {
      session.queue = session.queue.filter((id) => alive().some((w) => w.id === id));
      current = words.find((w) => w.id === session.queue[0]) || null;
    } else {
      const picked = SRS.pick(reviewPool(), Date.now(), todayStats());
      current = picked.card;
      counts = picked.counts;
    }
    $("flashcard").hidden = $("reviewBtns").hidden = !current;
    if (!current) {
      $("reviewStatus").textContent = session.done ? `完成！這次作答 ${session.done} 次。` : "今天沒有到期的卡片了。想多練可以改選「加強練習」。";
      return;
    }
    $("reviewStatus").textContent = counts
      ? `新卡 ${counts.new}・學習中 ${counts.learning}・複習 ${counts.review}`
      : `加強練習（不影響排程）：剩下 ${session.queue.length} 張`;
    renderCard();
  }

  function renderCard() {
    const w = current, now = Date.now();
    $("btnFlip").hidden = flipped;
    ["g1", "g2", "g3", "g4"].forEach((id, i) => {
      const button = $(id);
      button.hidden = !flipped || (session.cram && (i === 1 || i === 3));
      button.querySelector("small").textContent = session.cram ? "" : SRS.label(SRS.stateOf(w), i + 1, now);
    });
    const front = $("rDir").value === "front";
    const head = el("div", { class: "word" }, w.word);
    const prompt = front ? head : el("div", { class: "word" }, w.meaning || w.gloss || "（沒有意思）");
    const answer = !flipped ? [el("p", { class: "hint" }, "點一下顯示答案")] : [
      front ? null : head,
      w.reading && w.reading !== w.word ? el("div", { class: "reading" }, w.reading) : null,
      el("div", {}, el("span", { class: "badge" }, posName(w)), w.trans ? el("span", { class: "badge" }, w.trans) : null),
      front ? el("div", {}, w.meaning || "") : null,
      el("div", { class: "output" }, [w.gloss, w.note].filter(Boolean).join("\n\n")),
      speakBtn(w),
      quizTable(w),
    ];
    $("flashcard").replaceChildren(...[prompt, ...answer].filter(Boolean));
  }

  function flip() {
    if (!current || flipped) return;
    flipped = true;
    renderCard();
  }
  function grade(g) {
    if (!flipped || !current) return;
    if (session.cram) {
      const id = session.queue.shift();
      if (g === 1) session.queue.push(id);
    } else {
      const state = SRS.stateOf(current), now = Date.now(), stats = todayStats();
      if (state.type === "new") stats.new++;
      if (state.type === "review") stats.review++;
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
      current.srs = SRS.answer(state, g, now);
      current.updatedAt = now;
      persist();
    }
    session.done++;
    nextCard();
    if (current) $("flashcard").focus();
  }
  $("startReview").addEventListener("click", startReview);
  $("flashcard").addEventListener("click", flip);
  $("btnFlip").addEventListener("click", flip);
  [1, 2, 3, 4].forEach((g) => $("g" + g).addEventListener("click", () => grade(g)));
  document.addEventListener("keydown", (e) => {
    if ($("tab-review").hidden || !current || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA|BUTTON|SUMMARY)$/.test(e.target.tagName)) return;
    if (e.code === "Space" || e.key === "Enter") { e.preventDefault(); flipped ? grade(3) : flip(); }
    if (/^[1-4]$/.test(e.key) && !(session.cram && (e.key === "2" || e.key === "4"))) grade(Number(e.key));
  });

  // ---------- 翻譯頁 ----------
  $("swap").addEventListener("click", () => {
    [$("tFrom").value, $("tTo").value] = [$("tTo").value, $("tFrom").value];
  });
  $("doTranslate").addEventListener("click", async () => {
    const text = $("tInput").value.trim();
    if (!text) return;
    $("tOutput").textContent = "翻譯中…";
    try { $("tOutput").textContent = await translate(text, $("tFrom").value, $("tTo").value); }
    catch { $("tOutput").textContent = "翻譯失敗，請檢查網路後再試。"; }
  });

  // ---------- 匯出／匯入 ----------
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    el("a", { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const today = () => new Date().toLocaleDateString("sv"); // YYYY-MM-DD（本地時間）
  $("csvBtn").addEventListener("click", () => {
    const list = alive();
    if (!list.length) return toast("還沒有單字可以匯出");
    const rows = list.map((w) => [w.word, w.reading, w.meaning, posName(w), w.trans, w.gloss, w.note, deckOf(w.lang).name]);
    download(`wordbook-${today()}.csv`, Csv.build([["單字", "讀音", "意思", "詞性", "自他動詞", "英文釋義", "筆記", "分類"], ...rows]), "text/csv;charset=utf-8");
  });
  $("exportBtn").addEventListener("click", () => download(`wordbook-backup-${today()}.json`, JSON.stringify(words, null, 2), "application/json"));
  $("importFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data)) throw new Error("格式不符");
      words = merge(words, data);
      persist();
      renderDecks();
      toast(`匯入完成，目前共 ${alive().length} 個單字`);
    } catch { toast("匯入失敗：不是單字本的 JSON 檔"); }
    e.target.value = "";
  });

  // ---------- GitHub 同步 ----------
  const gh = load(GH_KEY, {});
  $("ghRepo").value = gh.repo || "";
  $("ghPath").value = gh.path || "words.json";
  $("ghToken").value = gh.token || "";
  const b64encode = (s) => { let bin = ""; new TextEncoder().encode(s).forEach((b) => (bin += String.fromCharCode(b))); return btoa(bin); };
  const b64decode = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

  async function sync() {
    const repo = $("ghRepo").value.trim(), path = $("ghPath").value.trim() || "words.json", token = $("ghToken").value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) throw new Error("請填寫「帳號/儲存庫」與 Token");
    localStorage.setItem(GH_KEY, JSON.stringify({ repo, path, token }));
    const api = `https://api.github.com/repos/${repo}`;
    const url = `${api}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
    const headers = { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" };
    await getJSON(api, { headers }); // 先確認儲存庫讀得到，避免把 404 誤判成「檔案還不存在」
    let sha, remote = [];
    try {
      const file = await getJSON(url, { headers, cache: "no-store" });
      sha = file.sha;
      // 超過 1 MB 的檔案 content 是空的，改用 blob API
      const content = file.content || (await getJSON(`${api}/git/blobs/${sha}`, { headers })).content;
      remote = JSON.parse(b64decode(content));
      if (!Array.isArray(remote)) throw new Error("遠端檔案格式不符");
    } catch (err) { if (err.status !== 404) throw err; }
    words = merge(words, remote);
    persist();
    renderDecks();
    await getJSON(url, { method: "PUT", headers, body: JSON.stringify({ message: "sync words", content: b64encode(JSON.stringify(words, null, 1)), sha }) });
  }
  $("syncForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("syncStatus").textContent = "同步中…";
    try {
      await sync();
      $("syncStatus").textContent = `同步完成（${new Date().toLocaleString()}），共 ${alive().length} 個單字。`;
    } catch (err) {
      const why = { 401: "Token 無效或過期", 403: "Token 沒有寫入權限", 404: "找不到儲存庫", 409: "遠端剛被更新，請再同步一次" }[err.status];
      $("syncStatus").textContent = "同步失敗：" + (why || err.message);
    }
  });
  $("forgetToken").addEventListener("click", () => {
    localStorage.removeItem(GH_KEY);
    $("ghToken").value = "";
    toast("已移除這個瀏覽器儲存的 Token");
  });

  // ---------- 分頁 ----------
  function showTab(name) {
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll("main > section").forEach((s) => (s.hidden = s.id !== "tab-" + name));
    if (name === "list") renderList();
    if (name === "settings") renderDecks(); // 更新各分類筆數
  }
  $("tabs").addEventListener("click", (e) => { if (e.target.dataset.tab) showTab(e.target.dataset.tab); });
  renderDecks();
})();
