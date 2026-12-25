/* CSV 產生。開頭加 BOM，Excel 才能正確顯示中日文。 */
(function (root) {
  "use strict";
  function cell(value) {
    let s = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // 避免試算表把內容當公式執行
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  const build = (rows) => "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  if (typeof module !== "undefined") module.exports = { build };
  else root.Csv = { build };
})(this);
