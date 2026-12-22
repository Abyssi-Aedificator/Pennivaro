import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeCSV, parseStatement, newTransactions } from "../src/import.js";

const header = '"Type de compte","Numéro du compte","Date de l\'opération","Numéro du chèque","Description 1","Description 2","CAD","USD"';
const row = '"Visa","1234","12/21/2026","","Coffee, shop","","-4.25","",';

test("RBC mapping handles French headers, escaped text and a trailing column", () => {
  const result = parseStatement(header + "\r\n" + row, "rbc");
  assert.deepEqual(result.records, [{ bank: "rbc", account: "Visa", date: "2026-12-21", name: "Coffee, shop", cents: -425 }]);
  assert.deepEqual(result.errors, []);
});

test("Windows-1252 statements preserve French headers", () => {
  const bytes = Buffer.from(header + "\n" + row, "latin1");
  assert.equal(parseStatement(decodeCSV(bytes), "rbc").records.length, 1);
});

test("invalid dates and CAD amounts are skipped and identified", () => {
  const result = parseStatement(header + "\n" + row.replace("12/21/2026", "2/30/2026") + "\n" + row.replace("-4.25", ""), "rbc");
  assert.equal(result.records.length, 0);
  assert.deepEqual(result.errors, [2, 3]);
});

test("repeat imports preserve legitimate identical transactions", () => {
  const { records } = parseStatement(header + "\n" + row + "\n" + row, "rbc");
  const first = newTransactions(records, []);
  assert.equal(first.length, 2);
  assert.notEqual(first[0].id, first[1].id);
  assert.equal(newTransactions(records, first).length, 0);
  assert.equal(newTransactions(records, first.slice(0, 1)).length, 1);
  const restored = newTransactions(records, first.slice(1));
  assert.equal(restored.length, 1);
  assert.notEqual(restored[0].id, first[1].id);
});
