import { banks, decodeCSV, parseStatement, newTransactions, parseDate } from "./import.js";
import { openDatabase, read, write, put } from "./db.js";
import { applyRules, isValidRule, matchingFields, matchingOperators } from "./rules.js";

const $ = id => document.getElementById(id);
const money = cents => (cents < 0 ? "−" : "") + new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Math.abs(cents) / 100);
const monthNow = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
};
const defaultCategories = ["Groceries", "Dining", "Transport", "Housing", "Utilities", "Shopping", "Health", "Entertainment", "Other"];
let db, transactions = [], budgets = [], categories = [], rules = [], bank = "rbc", month = monthNow(), account = "", pending = [], pendingRecords = [];
let editingRule = null;
let noticeTimer;
const themes = ["light", "dark", "system"];
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
let theme = "system";

function applyTheme() {
  const resolved = theme === "system" ? (systemTheme.matches ? "dark" : "light") : theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  $("theme").value = theme;
}
systemTheme.addEventListener("change", () => { if (theme === "system") applyTheme(); });
applyTheme();

function el(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function option(value, label) {
  const node = el("option", label);
  node.value = value;
  return node;
}
function button(value, className, callback, label) {
  const node = el("button", value, className);
  node.type = "button";
  if (label) node.setAttribute("aria-label", label);
  node.addEventListener("click", callback);
  return node;
}
function notify(message) {
  $("notice").textContent = message;
  $("notice").classList.add("visible");
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $("notice").classList.remove("visible"), 4500);
}
async function reload() {
  const [savedTransactions, savedBudgets, savedCategories, savedRules] = await Promise.all([
    read(db, "transactions"), read(db, "budgets"), read(db, "settings", "categories"), read(db, "settings", "rules")
  ]);
  transactions = savedTransactions;
  budgets = savedBudgets;
  // Before category settings existed, custom categories came from budget limits.
  categories = savedCategories ?? [...new Set([...defaultCategories, ...budgets.map(b => b.category), ...transactions.map(t => t.category).filter(Boolean)])];
  rules = savedRules ?? [];
  render();
  renderSettings();
  renderRules();
}
function filteredMonth() {
  return transactions.filter(t => t.date.startsWith(month + "-") && (!account || t.account === account));
}
function allCategories() {
  return [...categories].sort((a, b) => a.localeCompare(b));
}
function render() {
  $("month").value = month;
  const accountNames = [...new Set(transactions.map(t => t.account))].sort();
  if (account && !accountNames.includes(account)) account = "";
  $("account").replaceChildren(option("", "All accounts"), ...accountNames.map(name => option(name, name)));
  $("account").value = account;
  $("account-nav").replaceChildren(...["", ...accountNames].map(name => {
    const control = button(name || "All accounts", "account-link", () => {
      account = name;
      location.hash = "#ledger";
      render();
    });
    control.setAttribute("aria-pressed", String(account === name));
    const mark = el("span", undefined, "account-icon");
    mark.setAttribute("aria-hidden", "true");
    control.prepend(mark);
    return control;
  }));
  const current = filteredMonth();
  const income = current.filter(t => t.cents > 0).reduce((sum, t) => sum + t.cents, 0);
  const spending = current.filter(t => t.cents < 0).reduce((sum, t) => sum - t.cents, 0);
  $("income").textContent = money(income);
  $("spending").textContent = money(spending);
  $("net").textContent = money(income - spending);
  $("net").classList.toggle("negative", income < spending);
  renderTransactions();
}

function showPage(animate = false) {
  const [page, requestedTab] = location.hash.slice(1).split("/");
  const settings = page === "settings";
  const wasSettings = !$("settings-page").hidden;
  const behavior = animate && settings && wasSettings && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant";
  const tabs = [...document.querySelectorAll("[data-settings-tab]")];
  const activeTab = tabs.some(link => link.dataset.settingsTab === requestedTab) ? requestedTab : tabs[0].dataset.settingsTab;
  $("ledger-page").hidden = settings;
  $("settings-page").hidden = !settings;
  $("sidebar-accounts").hidden = settings;
  $("settings-nav").hidden = !settings;
  for (const link of tabs) {
    if (link.dataset.settingsTab === activeTab) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  $("ledger-nav").toggleAttribute("aria-current", !settings);
  $("settings").toggleAttribute("aria-current", settings);
  if (settings) $("settings").setAttribute("aria-current", "page");
  else $("ledger-nav").setAttribute("aria-current", "page");
  document.title = settings ? "Pennivaro — Settings" : "Pennivaro — Budget ledger";
  if (settings && requestedTab) {
    document.querySelector(`[data-settings-panel="${activeTab}"]`).scrollIntoView({ block: "start", behavior });
  } else {
    window.scrollTo({ top: 0, behavior });
  }
}

function renderSettings() {
  $("bank").value = bank;
  $("category-count").textContent = categories.length + " categories";
  $("category-list").replaceChildren(...allCategories().map(category => {
    const row = el("form", undefined, "category-row");
    const input = el("input");
    input.value = category;
    input.required = true;
    input.maxLength = 50;
    input.setAttribute("aria-label", "Category " + category);
    const usage = transactions.filter(t => t.category === category).length;
    const count = el("span", usage + (usage === 1 ? " transaction" : " transactions"), "category-usage");
    const save = el("button", "Save", "outline");
    save.type = "submit";
    save.disabled = true;
    input.addEventListener("input", () => { save.disabled = input.value.trim() === category; });
    const remove = button("Remove", "category-remove", () => removeCategory(category, usage), "Remove " + category);
    row.append(input, count, save, remove);
    row.addEventListener("submit", async e => {
      e.preventDefault();
      const next = input.value.trim();
      if (!validCategory(next, category)) return;
      try {
        await changeCategories(categories.map(name => name === category ? next : name), category, next);
        notify("Category updated.");
      } catch (error) { notify(error.message); }
    });
    return row;
  }));
}

function validCategory(name, current) {
  if (!name || name.length > 50) { notify("Enter a category name of up to 50 characters."); return false; }
  if (categories.some(category => category !== current && category.toLowerCase() === name.toLowerCase())) {
    notify("This category already exists.");
    return false;
  }
  return true;
}

async function changeCategories(next, previous, replacement = "") {
  await write(db, ["settings", "transactions"], tx => {
    tx.objectStore("settings").put(next, "categories");
    if (previous !== undefined) {
      const ruleUpdate = rules.map(rule => rule.category === previous ? { ...rule, category: replacement } : rule)
        .filter(rule => rule.name || rule.account || rule.category);
      tx.objectStore("settings").put(ruleUpdate, "rules");
      const store = tx.objectStore("transactions");
      const cursorRequest = store.openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        if (cursor.value.category === previous) cursor.update({ ...cursor.value, category: replacement });
        cursor.continue();
      };
    }
  });
  await reload();
}

async function removeCategory(category, usage) {
  const usedByRules = rules.some(rule => rule.category === category);
  if ((usage || usedByRules) && !confirm("Remove " + category + "? Its transactions will become uncategorized and its rule actions will be removed.")) return;
  try {
    await changeCategories(categories.filter(name => name !== category), category);
    notify("Category removed.");
  } catch (error) { notify(error.message); }
}

function resetRuleForm() {
  editingRule = null;
  $("rule-form").reset();
  $("rule-form-heading").textContent = "Create a rule";
  $("save-rule").textContent = "Create rule";
  $("cancel-rule").hidden = true;
}

function renderRules() {
  const select = $("rule-category");
  const selected = select.value;
  select.replaceChildren(option("", "Keep category"), ...allCategories().map(name => option(name, name)));
  if (categories.includes(selected)) select.value = selected;
  $("apply-rules").disabled = $("apply-rules-settings").disabled = !rules.some(rule => rule.enabled) || !transactions.length;
  $("rules-list").replaceChildren(...(rules.length ? rules.map((rule, index) => {
    const row = el("div", undefined, "rule-row");
    const description = el("div", undefined, "rule-description");
    const condition = el("strong", matchingFields[rule.field] + " " + matchingOperators[rule.operator] + ' "' + rule.value + '"');
    const actions = [rule.name && "Name → " + rule.name, rule.account && "Account → " + rule.account, rule.category && "Category → " + rule.category].filter(Boolean);
    description.append(condition, el("span", actions.join(" · "), "note"));
    const toggle = el("label", undefined, "rule-toggle");
    const checkbox = el("input");
    checkbox.type = "checkbox";
    checkbox.checked = rule.enabled;
    checkbox.setAttribute("aria-label", "Enable rule " + (index + 1));
    checkbox.addEventListener("change", () => saveRules(rules.map(item => item.id === rule.id ? { ...item, enabled: checkbox.checked } : item)));
    toggle.append(checkbox, document.createTextNode("Enabled"));
    const controls = el("div", undefined, "rule-controls");
    const up = button("↑", "outline rule-move", () => moveRule(index, -1), "Move rule up");
    const down = button("↓", "outline rule-move", () => moveRule(index, 1), "Move rule down");
    up.disabled = index === 0;
    down.disabled = index === rules.length - 1;
    controls.append(up, down, button("Edit", "outline", () => editRule(rule), "Edit rule " + (index + 1)),
      button("Remove", "category-remove", async () => {
        if (editingRule === rule.id) resetRuleForm();
        await saveRules(rules.filter(item => item.id !== rule.id));
      }, "Remove rule " + (index + 1)));
    row.append(el("span", String(index + 1).padStart(2, "0"), "rule-order"), description, toggle, controls);
    return row;
  }) : [el("p", "No rules yet. Create one to automate your next import.", "note rules-empty")]));
}

function editRule(rule) {
  editingRule = rule.id;
  $("rule-field").value = rule.field;
  $("rule-operator").value = rule.operator;
  $("rule-value").value = rule.value;
  $("rule-name").value = rule.name;
  $("rule-account").value = rule.account;
  $("rule-category").value = rule.category;
  $("rule-form-heading").textContent = "Edit rule";
  $("save-rule").textContent = "Save rule";
  $("cancel-rule").hidden = false;
  $("rule-value").focus();
}

async function saveRules(next) {
  try {
    await put(db, "settings", next, "rules");
    rules = next;
    renderRules();
    return true;
  } catch (error) { notify("Could not save rules: " + error.message); return false; }
}

function moveRule(index, delta) {
  const next = [...rules];
  [next[index], next[index + delta]] = [next[index + delta], next[index]];
  return saveRules(next);
}

async function applySavedRules() {
  let changed = 0;
  $("apply-rules").disabled = $("apply-rules-settings").disabled = true;
  try {
    await write(db, ["transactions", "settings"], tx => {
      const request = tx.objectStore("settings").get("rules");
      request.onsuccess = () => {
        const saved = request.result ?? [];
        const cursorRequest = tx.objectStore("transactions").openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const updated = applyRules(cursor.value, saved);
          if (updated !== cursor.value && (updated.name !== cursor.value.name || updated.account !== cursor.value.account || updated.category !== cursor.value.category)) {
            cursor.update(updated);
            changed++;
          }
          cursor.continue();
        };
      };
    });
    await reload();
    notify(changed + (changed === 1 ? " transaction updated." : " transactions updated."));
  } catch (error) { notify("Could not apply rules: " + error.message); renderRules(); }
}
function renderTransactions() {
  const current = filteredMonth();
  const search = $("search").value.trim().toLowerCase();
  const type = $("type").value;
  const visible = current.filter(t => (!search || [t.name, t.account, t.category, t.date, t.sourceName, t.sourceAccount].join(" ").toLowerCase().includes(search)) &&
    (!type || (type === "out" ? t.cents < 0 : t.cents > 0))).sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  $("count").textContent = visible.length;
  const names = allCategories();
  $("transactions").replaceChildren(...visible.map(t => {
    const row = el("tr");
    const select = el("select");
    select.setAttribute("aria-label", "Category for " + t.name);
    select.append(option("", "Uncategorized"), ...names.map(name => option(name, name)));
    select.value = t.category;
    select.addEventListener("change", async () => {
      try {
        await put(db, "transactions", { ...t, category: select.value });
        await reload();
      } catch (error) { notify("Could not save category: " + error.message); select.value = t.category; }
    });
    const categoryCell = el("td");
    categoryCell.append(select);
    const action = el("td", undefined, "action-cell");
    action.append(button("×", "delete", async () => {
      if (!confirm("Delete this transaction from your local database?")) return;
      try { await write(db, ["transactions"], tx => tx.objectStore("transactions").delete(t.id)); await reload(); }
      catch (error) { notify(error.message); }
    }, "Delete " + t.name));
    const nameCell = el("td", t.name, "name-cell");
    if (t.sourceName && t.sourceName !== t.name) nameCell.title = "Original: " + t.sourceName;
    row.append(el("td", t.date, "date-cell"), nameCell, el("td", t.account), categoryCell,
      el("td", money(t.cents), "amount " + (t.cents > 0 ? "positive" : "")), action);
    return row;
  }));
  $("empty").hidden = visible.length > 0;
  $("empty").querySelector("h3").textContent = current.length ? "No matching transactions." : "Your ledger is ready.";
  $("empty").querySelector("p").textContent = current.length ? "Try a different search or filter." : "Import a CSV statement from your bank to start tracking transactions.";
  $("empty-import").hidden = current.length > 0;
}
function navigateMonth(delta) {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(year, m - 1 + delta, 1);
  month = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  render();
}
function openImport() {
  pending = []; pendingRecords = [];
  $("csv").value = "";
  $("import-bank").textContent = banks[bank].name;
  $("preview").hidden = true;
  $("confirm").disabled = true;
  $("confirm").textContent = "Import transactions";
  $("import-message").textContent = "Required columns: Type de compte, Date de l’opération, Description 1 and CAD.";
  $("import-dialog").showModal();
}
function download(filename, content, mime) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = el("a");
  link.download = filename;
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvField(value) {
  // Prefix formula-like text to keep spreadsheet programs from evaluating it.
  const text = String(value);
  return '"' + (/^[\t\r\n=+@-]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
}
function validateBackup(data) {
  if (data?.version !== 1 || !banks[data.bank] || !Array.isArray(data.transactions) || !Array.isArray(data.budgets)) throw new Error("Invalid Pennivaro backup.");
  if (data.categories !== undefined && (!Array.isArray(data.categories) ||
      data.categories.some(name => typeof name !== "string" || !name.trim() || name.length > 50) ||
      new Set(data.categories).size !== data.categories.length)) throw new Error("Invalid categories in backup.");
  const transactionIds = new Set(), budgetIds = new Set();
  for (const t of data.transactions) {
    if (!t || typeof t.id !== "string" || transactionIds.has(t.id) || !banks[t.bank] || typeof t.account !== "string" ||
        typeof t.name !== "string" || typeof t.date !== "string" || !parseDate(t.date, "mdy") ||
        !Number.isSafeInteger(t.cents) || typeof t.category !== "string" ||
        (t.sourceName !== undefined && typeof t.sourceName !== "string") ||
        (t.sourceAccount !== undefined && typeof t.sourceAccount !== "string")) throw new Error("Invalid transaction in backup.");
    transactionIds.add(t.id);
  }
  for (const b of data.budgets) {
    if (!b || typeof b.id !== "string" || budgetIds.has(b.id) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month) ||
        typeof b.category !== "string" || !b.category.trim() || !Number.isSafeInteger(b.cents) || b.cents < 0) throw new Error("Invalid budget in backup.");
    budgetIds.add(b.id);
  }
  // Older backups lack a separate category list.
  data.categories = [...new Set([...(data.categories ?? [...defaultCategories, ...data.budgets.map(b => b.category)]),
    ...data.transactions.map(t => t.category).filter(Boolean)])];
  data.rules ??= [];
  if (!Array.isArray(data.rules) || data.rules.some(rule => !isValidRule(rule, data.categories)) ||
      new Set(data.rules.map(rule => rule.id)).size !== data.rules.length) throw new Error("Invalid rules in backup.");
  if (data.theme !== undefined && !themes.includes(data.theme)) throw new Error("Invalid theme in backup.");
  return data;
}

document.querySelectorAll("[data-close]").forEach(node => node.addEventListener("click", () => node.closest("dialog").close()));
$("month").addEventListener("change", e => { if (e.target.value) { month = e.target.value; render(); } });
$("prev").addEventListener("click", () => navigateMonth(-1));
$("next").addEventListener("click", () => navigateMonth(1));
$("today").addEventListener("click", () => { month = monthNow(); render(); });
$("account").addEventListener("change", e => { account = e.target.value; render(); });
$("search").addEventListener("input", renderTransactions);
$("type").addEventListener("change", renderTransactions);
$("import").addEventListener("click", openImport);
$("empty-import").addEventListener("click", openImport);
window.addEventListener("hashchange", () => showPage(true));
document.querySelectorAll("#settings-nav a, #settings").forEach(link => {
  link.addEventListener("click", () => {
    if (link.hash === location.hash) showPage(true);
  });
});
showPage();
$("apply-rules").addEventListener("click", applySavedRules);
$("apply-rules-settings").addEventListener("click", applySavedRules);
$("cancel-rule").addEventListener("click", resetRuleForm);
$("rule-form").addEventListener("submit", async e => {
  e.preventDefault();
  const previous = rules.find(rule => rule.id === editingRule);
  const rule = {
    id: previous?.id ?? crypto.randomUUID(),
    enabled: previous?.enabled ?? true,
    field: $("rule-field").value, operator: $("rule-operator").value,
    value: $("rule-value").value.trim(),
    name: $("rule-name").value.trim(), account: $("rule-account").value.trim(),
    category: $("rule-category").value
  };
  if (!isValidRule(rule, categories)) return notify("Enter a match and at least one action.");
  const next = previous ? rules.map(item => item.id === previous.id ? rule : item) : [...rules, rule];
  if (await saveRules(next)) {
    resetRuleForm();
    notify(previous ? "Rule updated." : "Rule created.");
  }
});
$("bank").addEventListener("change", async e => {
  try { await put(db, "settings", e.target.value, "bank"); bank = e.target.value; }
  catch (error) { notify(error.message); e.target.value = bank; }
});
$("theme").addEventListener("change", async e => {
  const previous = theme;
  theme = e.target.value;
  applyTheme();
  try { await put(db, "settings", theme, "theme"); }
  catch (error) { theme = previous; applyTheme(); notify("Could not save theme: " + error.message); }
});
$("csv").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  $("confirm").disabled = true;
  $("preview").hidden = true;
  pendingRecords = [];
  try {
    const result = parseStatement(decodeCSV(await file.arrayBuffer()), bank);
    pendingRecords = result.records;
    const newRecords = newTransactions(result.records, transactions);
    pending = newRecords.map(t => applyRules(t, rules));
    const transformed = pending.filter((t, i) => t !== newRecords[i]).length;
    $("import-message").textContent = pending.length + " new transactions · " + (result.records.length - pending.length) + " already imported. " +
      (result.errors.length ? result.errors.length + " invalid rows skipped (rows " + result.errors.slice(0, 8).join(", ") + ")." : "All rows valid.");
    if (transformed) $("import-message").textContent += " Rules update " + transformed + " transactions.";
    $("preview-rows").replaceChildren(...pending.slice(0, 100).map(t => {
      const tr = el("tr");
      tr.append(el("td", t.date), el("td", t.name), el("td", t.account), el("td", t.category || "Uncategorized"), el("td", money(t.cents), "amount"));
      return tr;
    }));
    if (pending.length > 100) $("import-message").textContent += " Showing first 100.";
    $("preview").hidden = !pending.length;
    $("confirm").disabled = !pending.length;
    $("confirm").textContent = "Import " + pending.length + " transactions";
  } catch (error) {
    $("import-message").textContent = error.message;
  }
});
$("confirm").addEventListener("click", async () => {
  $("confirm").disabled = true;
  let inserted = [];
  try {
    await write(db, ["transactions", "settings"], tx => {
      const store = tx.objectStore("transactions");
      const ruleRequest = tx.objectStore("settings").get("rules");
      ruleRequest.onsuccess = () => {
        const request = store.getAll();
        request.onsuccess = () => {
          inserted = newTransactions(pendingRecords, request.result).map(t => applyRules(t, ruleRequest.result ?? []));
          inserted.forEach(t => store.add(t));
        };
      };
    });
    if (inserted.length) {
      month = inserted.map(t => t.date).sort().at(-1).slice(0, 7);
      account = "";
    }
    $("import-dialog").close();
    await reload();
    notify(inserted.length + " transactions imported.");
  } catch (error) { notify("Import failed: " + error.message); $("confirm").disabled = false; }
});
$("category-form").addEventListener("submit", async e => {
  e.preventDefault();
  const input = $("category-name");
  const category = input.value.trim();
  if (!validCategory(category)) return;
  try {
    await changeCategories([...categories, category]);
    input.value = "";
    notify("Category added.");
  } catch (error) { notify(error.message); }
});
$("export").addEventListener("click", () => {
  const header = ["Date", "Transaction", "Account", "Category", "CAD"];
  const lines = filteredMonth().map(t => [t.date, t.name, t.account, t.category, (t.cents / 100).toFixed(2)]);
  download("pennivaro-" + month + ".csv", [header, ...lines].map(row => row.map(csvField).join(",")).join("\r\n"), "text/csv;charset=utf-8");
});
$("backup").addEventListener("click", () => download("pennivaro-backup.json", JSON.stringify({ version: 1, bank, transactions, budgets, categories, rules, theme }, null, 2), "application/json"));
$("restore").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = validateBackup(JSON.parse(await file.text()));
    if (!confirm("Replace your local database with this backup?")) return;
    await write(db, ["transactions", "budgets", "settings"], tx => {
      for (const key of ["transactions", "budgets"]) {
        const store = tx.objectStore(key);
        store.clear();
        data[key].forEach(item => store.put(item));
      }
      tx.objectStore("settings").put(data.bank, "bank");
      tx.objectStore("settings").put(data.categories, "categories");
      tx.objectStore("settings").put(data.rules, "rules");
      if (data.theme !== undefined) tx.objectStore("settings").put(data.theme, "theme");
    });
    bank = data.bank;
    if (data.theme !== undefined) theme = data.theme;
    applyTheme();
    $("bank").value = bank;
    resetRuleForm();
    await reload();
    notify("Database restored.");
  } catch (error) { notify("Cannot restore backup: " + error.message); }
  finally { e.target.value = ""; }
});

try {
  db = await openDatabase();
  bank = await read(db, "settings", "bank") || "rbc";
  const savedTheme = await read(db, "settings", "theme");
  if (themes.includes(savedTheme)) theme = savedTheme;
  applyTheme();
  if (!banks[bank]) bank = "rbc";
  $("db-status").textContent = "● Local database";
  await reload();
  // A deep link must scroll after the saved categories and rules have rendered.
  if (location.hash.startsWith("#settings/")) showPage();
} catch (error) {
  $("db-status").textContent = "Database unavailable";
  notify("Could not open local database: " + error.message);
  document.querySelectorAll("main button, #settings").forEach(node => node.disabled = true);
}
