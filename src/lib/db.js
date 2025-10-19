export const STORE_TEAMS = "teams";
export const STORE_MATCHES = "matches";
export const STORE_PARTICIPANTS = "participants";
export const DB_VERSION = 2;

const ACTIVE_DB_KEY = "belot_active_db";
const REGISTRY_KEY = "belot_db_registry";

export function getActiveDatabaseName() {
    return localStorage.getItem(ACTIVE_DB_KEY) || "turnir";
}
export function setActiveDatabaseName(name) {
    localStorage.setItem(ACTIVE_DB_KEY, name);
    const reg = new Set(getRegisteredDbNames());
    reg.add(name);
    localStorage.setItem(REGISTRY_KEY, JSON.stringify(Array.from(reg)));
}

function getRegisteredDbNames() {
    try {
        return JSON.parse(localStorage.getItem(REGISTRY_KEY) || "[]");
    } catch {
        return [];
    }
}
function addToRegistry(name) {
    const reg = new Set(getRegisteredDbNames());
    reg.add(name);
    localStorage.setItem(REGISTRY_KEY, JSON.stringify(Array.from(reg)));
}
function removeFromRegistry(name) {
    const reg = new Set(getRegisteredDbNames());
    reg.delete(name);
    localStorage.setItem(REGISTRY_KEY, JSON.stringify(Array.from(reg)));
}

export async function listDatabases() {
    if (indexedDB.databases) {
        try {
            const arr = await indexedDB.databases();
            const names = (arr || []).map(d => d.name).filter(Boolean);
            const merged = new Set([...names, ...getRegisteredDbNames()]);
            return Array.from(merged);
        } catch {
            return getRegisteredDbNames();
        }
    }
    return getRegisteredDbNames();
}

export function ensureDatabase(dbName) {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(dbName, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_TEAMS)) {
                const s = db.createObjectStore(STORE_TEAMS, { keyPath: "id", autoIncrement: true });
                if (!s.indexNames.contains("by_name_lc")) s.createIndex("by_name_lc", "name_lc", { unique: true });
            }
            if (!db.objectStoreNames.contains(STORE_MATCHES)) {
                const s = db.createObjectStore(STORE_MATCHES, { keyPath: "id", autoIncrement: true });
                s.createIndex("by_round", "round", { unique: false });
                s.createIndex("by_team1", "team1Id", { unique: false });
                s.createIndex("by_team2", "team2Id", { unique: false });
            }
            if (!db.objectStoreNames.contains(STORE_PARTICIPANTS)) {
                const p = db.createObjectStore(STORE_PARTICIPANTS, { keyPath: "id", autoIncrement: true });
                p.createIndex("by_round", "round", { unique: false });
                p.createIndex("by_team", "teamId", { unique: false });
            }
        };
        req.onsuccess = () => {
            addToRegistry(dbName);
            resolve();
        };
        req.onerror = () => reject(req.error);
    });
}

export function deleteEntireDatabase(dbName = getActiveDatabaseName()) {
    return new Promise((resolve, reject) => {
        const req = indexedDB.deleteDatabase(dbName);
        req.onsuccess = () => { removeFromRegistry(dbName); resolve(); };
        req.onerror = () => reject(req.error);
        req.onblocked = () => {
            console.warn("deleteDatabase blocked – zatvori ostale tabove aplikacije.");
        };
    });
}

export function openDB() {
    const DB_NAME = getActiveDatabaseName();
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_TEAMS)) {
                const s = db.createObjectStore(STORE_TEAMS, { keyPath: "id", autoIncrement: true });
                if (!s.indexNames.contains("by_name_lc")) s.createIndex("by_name_lc", "name_lc", { unique: true });
            }
            if (!db.objectStoreNames.contains(STORE_MATCHES)) {
                const s = db.createObjectStore(STORE_MATCHES, { keyPath: "id", autoIncrement: true });
                s.createIndex("by_round", "round", { unique: false });
                s.createIndex("by_team1", "team1Id", { unique: false });
                s.createIndex("by_team2", "team2Id", { unique: false });
            }
            if (!db.objectStoreNames.contains(STORE_PARTICIPANTS)) {
                const p = db.createObjectStore(STORE_PARTICIPANTS, { keyPath: "id", autoIncrement: true });
                p.createIndex("by_round", "round", { unique: false });
                p.createIndex("by_team", "teamId", { unique: false });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function withStore(store, mode, fn) {
    return openDB().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const s = tx.objectStore(store);
        const out = fn(s);
        tx.oncomplete = () => resolve(out);
        tx.onerror = () => reject(tx.error);
    }));
}

export const db = {
    getAll: (store) => openDB().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readonly");
        const s = tx.objectStore(store);
        const req = s.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    })),
    add: (store, value) => openDB().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        const s = tx.objectStore(store);
        const toAdd = { ...value };
        if (toAdd && Object.prototype.hasOwnProperty.call(toAdd, "id") && toAdd.id == null) delete toAdd.id; // avoid DataError
        const req = s.add(toAdd);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    })),
    put: (store, value) => openDB().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        const s = tx.objectStore(store);
        const req = s.put(value);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    })),
    delete: (store, key) => openDB().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        const s = tx.objectStore(store);
        const req = s.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    })),
    indexAll: (store, indexName, value) => openDB().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readonly");
        const s = tx.objectStore(store);
        const idx = s.index(indexName);
        const req = idx.getAll(value);
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    })),
    clear: (store) => withStore(store, "readwrite", s => s.clear()),
    bulkAdd: (store, values) => openDB().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        const s = tx.objectStore(store);
        for (const v of values) s.add(v);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    })),
    indexGet: (store, indexName, value) => openDB().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readonly");
        const s = tx.objectStore(store);
        const idx = s.index(indexName);
        const req = idx.get(value);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
    })),
};
