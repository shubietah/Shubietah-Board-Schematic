/* PCB Workbench M4: projects saved in THIS browser (IndexedDB) and portable project files.
 * Nothing is sent anywhere. Saving, deleting and clearing happen only when the user presses the button.
 * Project file: {format:"shubietah-pcb-project", manifest:{schemaVersion, exported, sha256, tool}, project}
 * The manifest hash covers JSON.stringify(project), so a damaged or edited file is reported on import.
 * Browser: window.PWStore. The file functions also run in Node (tests). */
(function (G) {
  "use strict";
  const PS = (typeof module === "object" && module.exports) ? require("./pw-schema.js") : G.PWSchema;
  const DB = "shubietah-pcb-workbench", STORE = "projects", FORMAT = "shubietah-pcb-project";
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (typeof indexedDB === "undefined") return rej(new Error("This browser cannot save projects (no IndexedDB)."));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: "projectId" }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error || new Error("Could not open the project store."));
      r.onblocked = () => rej(new Error("The project store is in use in another tab."));
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then((d) => new Promise((res, rej) => {
      const t = d.transaction(STORE, mode), st = t.objectStore(STORE); let out;
      Promise.resolve(fn(st, (v) => { out = v; })).catch(rej);
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("Saving was stopped (storage full?)."));
    }));
  }
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  function save(P) {
    const v = PS.validate(P); if (!v.ok) return Promise.reject(new Error("Project not saved: " + v.errors.slice(0, 3).join("; ")));
    P.updated = new Date().toISOString();
    const copy = JSON.parse(JSON.stringify(P));
    return tx("readwrite", (st) => req(st.put(copy))).then(() => P);
  }
  const load = (id) => tx("readonly", (st, set) => req(st.get(id)).then(set)).then((P) => (P ? PS.migrate(P) : null));
  const list = () => tx("readonly", (st, set) => req(st.getAll()).then((all) => set(all.map((P) => ({
    projectId: P.projectId, name: P.name || "", updated: P.updated || P.created, boardFile: (P.sources.find((s) => s.kind === "board") || {}).fileName || "",
    boardSha: (P.sources.find((s) => s.kind === "board") || {}).sha256 || null, readings: (P.measurements || []).length,
  })).sort((a, b) => String(b.updated).localeCompare(String(a.updated))))));
  const remove = (id) => tx("readwrite", (st) => req(st.delete(id)));
  const clear = () => tx("readwrite", (st) => req(st.clear()));
  async function findByBoard(sha) { if (!sha) return null; const l = await list(); const hit = l.find((x) => x.boardSha === sha); return hit ? load(hit.projectId) : null; }
  async function estimate() {
    try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); return { usage: e.usage || 0, quota: e.quota || 0, high: e.quota ? e.usage / e.quota > 0.8 : false }; } } catch (e) { /* ignore */ }
    return { usage: 0, quota: 0, high: false };
  }

  async function exportText(P, tool) {
    const body = JSON.stringify(P);
    const sha = await PS.sha256(new TextEncoder().encode(body));
    return JSON.stringify({ format: FORMAT, manifest: { schemaVersion: P.schemaVersion, exported: new Date().toISOString(), sha256: sha, tool: tool || "Shubietah PCB Workbench", note: "Holds what you saved: board identity and hash, readings and notes. It does not contain the board or schematic file itself." }, project: P }, null, 1);
  }
  async function importText(text) {
    if (typeof text !== "string" || text.length > 50e6) throw new Error("The project file is too big or not text.");
    let o; try { o = JSON.parse(text); } catch (e) { throw new Error("The project file is not valid JSON."); }
    if (!o || o.format !== FORMAT || !o.project) return PS.fromJSON(text); // a bare project or an older export
    const body = JSON.stringify(o.project);
    const sha = await PS.sha256(new TextEncoder().encode(body));
    if (!o.manifest || o.manifest.sha256 !== sha) { const e = new Error("The project file was changed or damaged (its checksum does not match)."); e.badHash = true; throw e; }
    return PS.fromJSON(body);
  }

  const api = { save, load, list, remove, clear, findByBoard, estimate, exportText, importText, FORMAT };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWStore = api;
})(typeof window !== "undefined" ? window : globalThis);
