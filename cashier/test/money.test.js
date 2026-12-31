import test from "node:test";
import assert from "node:assert/strict";
import { decimal, minor, shareFor } from "../src/money.js";

test("a three-way split allocates odd paise once", () => {
  const balance = minor("100.00");
  const first = shareFor(balance, 3);
  const second = shareFor(balance - first, 2);
  assert.deepEqual([first, second, balance - first - second].map(decimal), ["33.34", "33.33", "33.33"]);
  assert.equal(shareFor(balance, 0), 0);
  assert.equal(shareFor(balance, 1.5), 0);
});
test("tender values keep two decimal places", () => {
  assert.equal(decimal(minor("0.1") + minor("0.20")), "0.30");
  assert.equal(decimal(-5), "-0.05");
});
