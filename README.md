# 日英單字本

記錄日文與英文單字的單頁網頁，不需要安裝或建置。

## 功能
- 查詢單字：自動判定詞性；日文動詞分自／他動詞、五段、上一段、下一段、サ變、カ變，並列出活用變化
- 英文動詞列出三單、現在分詞、過去式、過去分詞
- 字卡複習（間隔重複：1、3、7、14、30、90 天）、發音
- 中／日／英翻譯
- 匯出、匯入 JSON；可同步到自己的 GitHub 儲存庫

## 使用方式
開啟 GitHub Pages 網址，或下載後直接雙擊 `index.html`。

## 資料與隱私
- 單字存在瀏覽器的 localStorage。
- 同步單字建議使用**另一個私人儲存庫**與只授權該儲存庫的 fine-grained token。
- 查詢與翻譯時，輸入的文字會送到 Wiktionary、Google 翻譯（非官方端點，可能失效）或 MyMemory。

## 限制
- 日文辭典只收 JMdict 常用詞（約 22,000 筆）；查不到的詞依語尾推測詞性，需自行確認。
- 自／他動詞依辭典標記，不同義項可能不同。
- 英文自／他動詞依 Wiktionary 標記；活用變化依規則與不規則動詞表產生。

## 開發
```
node --test tests/conjugate.test.js
python -I scripts/build_dict.py <jmdict-eng-common.json.zip> data/jmdict-common.js
```

## 授權
日文辭典資料 `data/jmdict-common.js` 來自 [JMdict/EDICT](https://www.edrdg.org/jmdict/j_jmdict.html)（© EDRDG，CC BY-SA 4.0），經 [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) 轉換。
