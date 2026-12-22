export const matchingFields = { name: "Transaction name", account: "Account" };
export const matchingOperators = { contains: "contains", equals: "equals", startsWith: "starts with", endsWith: "ends with" };

export function isValidRule(rule, categories) {
  return !!rule && typeof rule.id === "string" && rule.id.length > 0 &&
    typeof rule.enabled === "boolean" &&
    Object.hasOwn(matchingFields, rule.field) && Object.hasOwn(matchingOperators, rule.operator) &&
    typeof rule.value === "string" && !!rule.value.trim() && rule.value.length <= 200 &&
    typeof rule.name === "string" && rule.name.length <= 200 &&
    typeof rule.account === "string" && rule.account.length <= 100 &&
    typeof rule.category === "string" && (!rule.category || categories.includes(rule.category)) &&
    Boolean(rule.name.trim() || rule.account.trim() || rule.category);
}

function matches(transaction, rule) {
  const source = rule.field === "name" ? transaction.sourceName ?? transaction.name :
    transaction.sourceAccount ?? transaction.account;
  const actual = source.toLowerCase();
  const expected = rule.value.toLowerCase();
  switch (rule.operator) {
    case "equals": return actual === expected;
    case "startsWith": return actual.startsWith(expected);
    case "endsWith": return actual.endsWith(expected);
    default: return actual.includes(expected);
  }
}

// Evaluate rules against the original statement values, keeping repeat runs
// predictable and avoiding a renamed transaction matching a different rule.
export function applyRules(transaction, rules) {
  const rule = rules.find(rule => rule.enabled && matches(transaction, rule));
  if (!rule) return transaction;
  const name = rule.name || transaction.name;
  const account = rule.account || transaction.account;
  const category = rule.category || transaction.category;
  if (name === transaction.name && account === transaction.account && category === transaction.category) return transaction;
  return {
    ...transaction,
    sourceName: transaction.sourceName ?? transaction.name,
    sourceAccount: transaction.sourceAccount ?? transaction.account,
    name, account, category
  };
}
