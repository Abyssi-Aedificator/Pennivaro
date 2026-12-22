import { test } from "node:test";
import assert from "node:assert/strict";
import { applyRules, isValidRule } from "../src/rules.js";
import { newTransactions } from "../src/import.js";

const transaction = { bank: "rbc", account: "Visa", date: "2026-12-21", name: "EXAMPLE SHOP 123", cents: -425, category: "" };
const rule = { id: "1", enabled: true, field: "name", operator: "contains", value: "example shop", name: "Example Shop", account: "", category: "Shopping" };

test("enabled rules match case-insensitively and preserve source details", () => {
  const result = applyRules(transaction, [rule]);
  assert.equal(result.name, "Example Shop");
  assert.equal(result.category, "Shopping");
  assert.equal(result.sourceName, transaction.name);
  assert.equal(result.date, transaction.date);
  assert.equal(result.cents, transaction.cents);
  assert.equal(applyRules(result, [rule]), result);
});

test("first enabled match wins and reads the source fields", () => {
  const original = applyRules(transaction, [{ ...rule, account: "Credit" }]);
  const next = applyRules(original, [
    { ...rule, enabled: false, category: "Other" },
    { ...rule, field: "account", operator: "equals", value: "visa", account: "", category: "Utilities" },
    rule
  ]);
  assert.equal(next.category, "Utilities");
  assert.equal(next.account, "Credit");
  assert.equal(next.sourceAccount, "Visa");
});

test("renamed and reassigned transactions still count as imported", () => {
  const first = newTransactions([transaction, transaction], []).map(t => applyRules(t, [{ ...rule, account: "Credit" }]));
  assert.equal(newTransactions([transaction, transaction], first).length, 0);
});

test("rules require a match, a supported operator and an action", () => {
  assert.equal(isValidRule(rule, ["Shopping"]), true);
  assert.equal(isValidRule({ ...rule, value: " " }, ["Shopping"]), false);
  assert.equal(isValidRule({ ...rule, name: "", category: "" }, ["Shopping"]), false);
  assert.equal(isValidRule(rule, []), false);
  assert.equal(isValidRule({ ...rule, operator: "unknown" }, ["Shopping"]), false);
});
