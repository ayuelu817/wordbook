const test = require("node:test");
const assert = require("node:assert");
const Csv = require("../csv.js");

test("跳脫逗號、引號、換行與公式開頭", () => {
  assert.strictEqual(Csv.build([['a,b', 'c"d', "1\n2", "=SUM(A1)", undefined]]), '\uFEFF"a,b","c""d","1\n2",\'=SUM(A1),\r\n');
});
