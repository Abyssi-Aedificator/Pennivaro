const DB_NAME = "pennivaro";

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("transactions", { keyPath: "id" });
      db.createObjectStore("settings");
      db.createObjectStore("budgets", { keyPath: "id" });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export function read(db, store, key) {
  return new Promise((resolve, reject) => {
    const objectStore = db.transaction(store, "readonly").objectStore(store);
    const request = key === undefined ? objectStore.getAll() : objectStore.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function write(db, stores, operation) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, "readwrite");
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Database operation aborted."));
    try { operation(transaction); } catch (error) { transaction.abort(); reject(error); }
  });
}

export function put(db, store, value, key) {
  return write(db, [store], tx => {
    const objectStore = tx.objectStore(store);
    if (key === undefined) objectStore.put(value);
    else objectStore.put(value, key);
  });
}
