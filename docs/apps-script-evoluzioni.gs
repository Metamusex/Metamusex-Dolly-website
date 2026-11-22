/**
 * EVOLUZIONI METAMUSEX MEN – foglio delle richieste ("reclama") dell'Evolution Lab
 * ---------------------------------------------------------------------------
 * Progetto Apps Script SEPARATO da quello della classifica: non tocca niente
 * di quello che esiste già.
 *
 * COME INSTALLARLO (una volta sola, circa 10 minuti):
 *  1. Vai su https://script.google.com → "Nuovo progetto". Chiamalo "Evoluzioni Metamusex".
 *  2. Cancella il contenuto di Code.gs e incolla TUTTO questo file. Salva.
 *  3. Impostazioni progetto (rotellina) → "Proprietà script" → Aggiungi:
 *       ADMIN_KEY = una parola segreta a tua scelta (serve per segnare "fatto" dall'album)
 *  4. In alto scegli la funzione "setup" e premi ▶ Esegui. Accetta i permessi
 *     (foglio Google + invio email a te stessa). Crea il foglio "Evoluzioni Metamusex"
 *     nel tuo Drive.
 *  5. Distribuisci → Nuova distribuzione → tipo "App web":
 *       Esegui come: Me · Chi ha accesso: Chiunque → Distribuisci.
 *     Copia l'URL che finisce con /exec e mandalo a Claude (va in EVOLUTION.apiUrl nell'album).
 *  6. Le date dell'evento NON si scrivono qui: si impostano dall'album, nella scheda
 *     "🛠️ Claims (artist)" → "⚙️ Event settings" (inizio, fine, apertura al pubblico).
 *     Salvando, l'email con il foglio di lavoro viene programmata da sola per la data di fine.
 *
 * Ogni modifica a CONFIG va salvata e poi: Distribuisci → Gestisci distribuzioni →
 * modifica (matita) → Versione: "Nuova versione" → Distribuisci (l'URL resta lo stesso).
 */

const CONFIG = {
  // Valori di partenza: le date vere si impostano dall'album (⚙️ Event settings) e sono salvate qui nelle Proprietà script.
  START: "2026-11-15T00:00:00Z",
  END: "",
  CONTRACT: "0xa8268c5bb2907fb4f4e47ca46fa569bbd9c625fa",
  SLUG: "metamusex-men-official",
  PROXY: "https://metamusex-proxy.metamusex.workers.dev",
  BURN_ADDRESSES: ["0x000000000000000000000000000000000000dead", "0x0000000000000000000000000000000000000000"],
  // Wallet di prova/miei: compaiono nella classifica con la nota "test", ma non contano.
  EXCLUDED: ["0xd7ac51b7647110064ff484b1e2961df4ad6c0d7b"],
  // Deve combaciare con EVOLUTION.levels nell'album (costo in punti e scorte)
  LEVELS: {
    awakened:     { label: "Trending",       cost: 3,  stock: 15 },
    transcendent: { label: "Viral",        cost: 6,  stock: 16, optionStock: { "teddy-boy": 8, "rainbow": 8 } },
    // 21/11/2026: le Cover Star non si prenotano: vanno ai 3 che bruciano di più (minimo MIN_BURNS), a caso tra i vincitori
    ascended:     { label: "Cover Star",     cost: 20, stock: 3, byRanking: true, minBurns: 20, pieces: ["#47 Hero", "#885 Endangered (Panda)", "#5 System error"] },
  },
  // Men che non si possono evolvere (le copertine): nessuna prenotazione su questi numeri
  LOCKED_TOKENS: ["5", "47", "885", "5279"],
  SHEET_NAME: "Richieste",
  NOTIFY_EACH_CLAIM: true,  // true = un'email a ogni prenotazione; false = solo l'email finale a fine evento
};

// Colonne del foglio (20/11/2026): prima quelle utili da leggere, in fondo quelle tecniche (nascoste, servono al sistema).
const TRAIT_COLUMNS = ["Background", "Body", "Eyes", "Mouth", "Hair and hat", "Clothes", "Glasses", "Accessory", "Pet", "Evolution", "Trend", "Theme"];
const VISIBLE = ["ts", "openseaName", "address", "tokenId", "levelName", "choiceLabel", "status", "cost", "image"];
const TECH = ["note", "id", "level", "option", "variants", "dna", "traits", "piece", "doneAt"];
const HEADERS = VISIBLE.concat(TRAIT_COLUMNS, TECH);
// Titoli mostrati nel foglio (le chiavi interne restano quelle in inglese)
const LABELS = { ts: "Data", openseaName: "Nome OpenSea", address: "Wallet", tokenId: "Men #", levelName: "Livello", choiceLabel: "Scelta", status: "Stato", cost: "Punti", image: "Immagine",
  note: "Note", id: "id", level: "level", option: "option", variants: "variants", dna: "dna", traits: "traits (json)", piece: "piece", doneAt: "fatto il" };
const labelOf_ = (k) => LABELS[k] || k;
function keyOf_(h) { h = String(h); const k = Object.keys(LABELS).find((x) => LABELS[x] === h); return k || h; }

// ---------- impostazioni dell'evento (modificabili dall'album) ----------
function settings_() {
  const p = PropertiesService.getScriptProperties();
  return { start: p.getProperty("EVENT_START") || CONFIG.START, end: p.getProperty("EVENT_END") || CONFIG.END || "", publicFrom: p.getProperty("EVENT_PUBLIC_FROM") || "", previewFrom: p.getProperty("EVENT_PREVIEW_FROM") || "", testMode: p.getProperty("EVENT_TEST_MODE") === "1" };
}
function saveSettings_(b) {
  const key = PropertiesService.getScriptProperties().getProperty("ADMIN_KEY");
  if (!key || b.key !== key) return { ok: false, error: "Wrong artist key." };
  const valid = (v) => v === "" || !isNaN(new Date(v).getTime());
  if (!valid(b.start || "") || !valid(b.end || "") || !valid(b.publicFrom || "") || !valid(b.previewFrom || "")) return { ok: false, error: "Invalid date." };
  if (!b.start) return { ok: false, error: "The start date is required." };
  if (b.end && new Date(b.end) <= new Date(b.start)) return { ok: false, error: "The end must be after the start." };
  const p = PropertiesService.getScriptProperties();
  p.setProperty("EVENT_START", new Date(b.start).toISOString());
  if (b.end) p.setProperty("EVENT_END", new Date(b.end).toISOString()); else p.deleteProperty("EVENT_END");
  if (b.publicFrom) p.setProperty("EVENT_PUBLIC_FROM", new Date(b.publicFrom).toISOString()); else p.deleteProperty("EVENT_PUBLIC_FROM");
  if (b.previewFrom) p.setProperty("EVENT_PREVIEW_FROM", new Date(b.previewFrom).toISOString()); else p.deleteProperty("EVENT_PREVIEW_FROM");
  if (b.testMode) p.setProperty("EVENT_TEST_MODE", "1"); else p.deleteProperty("EVENT_TEST_MODE"); // modalità prova: ogni livello costa 1 punto
  let scheduled = "";
  try { scheduled = scheduleReport_(); } catch (e) { scheduled = "report not scheduled: " + e.message; }
  return { ok: true, settings: settings_(), scheduled };
}

// ---------- installazione ----------
function setup() {
  const ss = getSpreadsheet_();
  const sh = getSheet_();
  sh.setFrozenRows(1);
  Logger.log("Foglio pronto: " + ss.getUrl());
}
function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty("SHEET_ID");
  if (id) return SpreadsheetApp.openById(id);
  const ss = SpreadsheetApp.create("Evoluzioni Metamusex");
  props.setProperty("SHEET_ID", ss.getId());
  return ss;
}
function getSheet_() {
  const ss = getSpreadsheet_();
  let sh = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sh) { sh = ss.getSheets()[0]; sh.setName(CONFIG.SHEET_NAME); }
  const want = HEADERS.map(labelOf_);
  if (sh.getLastRow() === 0) { sh.appendRow(want); formatSheet_(sh); return sh; }
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  if (head.join("|") !== want.join("|")) {
    // riorganizza le righe già scritte nel nuovo ordine di colonne (le legge per nome, non si perde niente)
    const values = sh.getDataRange().getValues(); values.shift();
    const keys = head.map(keyOf_);
    const rows = values.filter((r) => r.some((v) => v !== "")).map((r) => {
      const o = {}; keys.forEach((k, j) => { o[k] = r[j]; });
      if (!o.levelName && o.level) o.levelName = CONFIG.LEVELS[o.level] ? CONFIG.LEVELS[o.level].label : o.level;
      return HEADERS.map((k) => (o[k] === undefined ? "" : o[k]));
    });
    sh.clear();
    sh.getRange(1, 1, 1, want.length).setValues([want]);
    if (rows.length) sh.getRange(2, 1, rows.length, want.length).setValues(rows);
    formatSheet_(sh);
  }
  return sh;
}
function formatSheet_(sh) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  try { sh.showColumns(1, HEADERS.length); sh.hideColumns(VISIBLE.length + TRAIT_COLUMNS.length + 1, TECH.length); } catch (e) {}
}
function readClaims_() {
  const sh = getSheet_();
  const values = sh.getDataRange().getValues();
  const head = (values.shift() || HEADERS).map(keyOf_);
  return values.filter((r) => r[0] !== "").map((r, i) => {
    const o = { _row: i + 2 };
    head.forEach((h, j) => { o[h] = r[j] instanceof Date ? r[j].toISOString() : r[j]; });
    return o;
  });
}
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// ---------- lettura (album) ----------
function doGet(e) {
  const type = (e && e.parameter && e.parameter.type) || "claims";
  if (type === "settings") return json_(settings_());
  if (type === "claims") {
    return json_(readClaims_().map((c) => { const o = Object.assign({}, c); delete o._row; return o; }));
  }
  return json_({ ok: true });
}

// ---------- scrittura (album) ----------
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents || "{}"); } catch (err) { return json_({ ok: false, error: "Bad request" }); }
  if (body.action === "claim") return json_(claim_(body));
  if (body.action === "setStatus") return json_(setStatus_(body));
  if (body.action === "saveSettings") return json_(saveSettings_(body));
  return json_({ ok: false, error: "Unknown action" });
}

function claim_(b) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: "Busy, please try again in a moment." };
  try {
    const now = new Date();
    const st = settings_();
    if (st.end && now > new Date(st.end)) return { ok: false, error: "The event is closed." };
    if (now < new Date(st.start)) return { ok: false, error: "The event has not started yet." };
    const baseLevel = CONFIG.LEVELS[b.level];
    if (!baseLevel) return { ok: false, error: "Unknown level." };
    if (baseLevel.byRanking) return { ok: false, error: "Cover Stars can't be reserved: they go to the top 3 burners when the event ends." };
    const level = Object.assign({}, baseLevel, { cost: st.testMode ? 1 : baseLevel.cost });
    const address = String(b.address || "").toLowerCase();
    const tokenId = String(b.tokenId || "");
    if (!/^0x[0-9a-f]{40}$/.test(address) || !/^\d+$/.test(tokenId)) return { ok: false, error: "Invalid wallet or token." };
    if (b.level !== "ascended" && CONFIG.LOCKED_TOKENS.indexOf(tokenId) >= 0) return { ok: false, error: "This Men is already a Cover Star and can't evolve." };

    const active = readClaims_().filter((c) => c.status !== "cancelled");
    // scorte
    const used = active.filter((c) => c.level === b.level).length;
    if (used >= level.stock) return { ok: false, error: `No ${level.label} left.` };
    if (level.optionStock && b.option && level.optionStock[b.option] !== undefined && active.filter((c) => c.level === b.level && c.option === b.option).length >= level.optionStock[b.option]) return { ok: false, error: "No more of this theme left." };
    // un'evoluzione per Men (non vale per l'Ascended, che è un pezzo dell'artista)
    if (b.level !== "ascended" && active.some((c) => String(c.tokenId) === tokenId && c.level !== "ascended")) return { ok: false, error: "This Men already has a claimed evolution." };
    // nessun doppione
    if (b.level !== "ascended" && b.dna && active.some((c) => c.dna === b.dna)) return { ok: false, error: "Another collector already claimed an identical result. Pick another of your Men (or another option)." };

    const notes = [];
    // proprietà del Men
    if (b.level !== "ascended") {
      const owner = fetchOwner_(tokenId);
      if (owner === null) notes.push("owner not verified");
      else if (owner !== address) return { ok: false, error: "This Men is not in your wallet." };
    }
    // punti: burn dalla stagione meno punti già usati
    let burned = countBurns_(address);
    // modalità prova: il wallet dell'artista (EXCLUDED) ha 100 punti finti, così si prova senza bruciare
    if (st.testMode && CONFIG.EXCLUDED.indexOf(address) >= 0) burned = Math.max(burned || 0, 100);
    if (burned === null) notes.push("burns not verified");
    else {
      const spent = active.filter((c) => String(c.address).toLowerCase() === address).reduce((s, c) => s + (Number(c.cost) || 0), 0);
      if (burned - spent < level.cost) return { ok: false, error: `Not enough points: you have ${Math.max(0, burned - spent)}, you need ${level.cost}.` };
    }
    // Cover Star: una a caso tra quelle ancora libere
    let piece = "";
    if (b.level === "ascended") {
      const taken = active.filter((c) => c.level === "ascended").map((c) => String(c.piece));
      const free = level.pieces.filter((p) => taken.indexOf(p) < 0);
      if (!free.length) return { ok: false, error: "No Cover Star left." };
      piece = free[Math.floor(Math.random() * free.length)];
    }
    const id = Utilities.getUuid().slice(0, 8);
    let blob = null, imageUrl = "";
    if (b.image && /^data:image\/png;base64,/.test(b.image)) {
      try {
        blob = Utilities.newBlob(Utilities.base64Decode(b.image.split(",")[1]), "image/png", `${tokenId}-${b.level}.png`);
        imageUrl = imagesFolder_().createFile(blob).getUrl();
      } catch (e) { notes.push("image not saved"); }
    }
    const osName = openseaName_(address);
    let traitList = []; try { traitList = JSON.parse(b.traits || "[]"); } catch (e) {}
    // Cover Star: nel foglio "Men #" è il numero della copertina da trasferire, senza tratti (i Men del collezionista non cambiano)
    const isCover = b.level === "ascended";
    const row = { ts: now, openseaName: osName, address, tokenId: isCover ? (String(piece).match(/\d+/) || [""])[0] : tokenId,
      levelName: level.label, choiceLabel: isCover ? "Cover Star " + piece + " (da trasferire)" : (b.choiceLabel || ""), status: "pending", cost: level.cost, image: imageUrl,
      note: notes.join(", "), id, level: b.level, option: b.option || "", variants: b.variants || "", dna: isCover ? "" : (b.dna || ""), traits: isCover ? "" : (b.traits || ""), piece, doneAt: "" };
    TRAIT_COLUMNS.forEach((col) => { const t = isCover ? null : traitList.find((x) => String(x.trait_type).toLowerCase() === col.toLowerCase()); row[col] = t ? t.value : ""; });
    getSheet_().appendRow(HEADERS.map((k) => row[k]));
    notifyNewClaim_(address + (osName ? " (" + osName + " su OpenSea)" : ""), tokenId, level.label, b.choiceLabel, piece, notes, b.changed || b.traits, blob, imageUrl);
    return { ok: true, id, piece };
  } finally { lock.releaseLock(); }
}

function setStatus_(b) {
  const key = PropertiesService.getScriptProperties().getProperty("ADMIN_KEY");
  if (!key || b.key !== key) return { ok: false, error: "Wrong artist key." };
  if (["pending", "done", "cancelled"].indexOf(b.status) < 0) return { ok: false, error: "Bad status." };
  const c = readClaims_().find((x) => String(x.id) === String(b.id));
  if (!c) return { ok: false, error: "Claim not found." };
  const sh = getSheet_();
  sh.getRange(c._row, HEADERS.indexOf("status") + 1).setValue(b.status);
  sh.getRange(c._row, HEADERS.indexOf("doneAt") + 1).setValue(b.status === "done" ? new Date() : "");
  return { ok: true };
}

// ---------- controlli on-chain tramite il proxy OpenSea ----------
function fetchOwner_(tokenId) {
  try {
    const r = UrlFetchApp.fetch(`${CONFIG.PROXY}/api/v2/chain/ethereum/contract/${CONFIG.CONTRACT}/nfts/${tokenId}`, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return null;
    const j = JSON.parse(r.getContentText()); const n = j.nft || j;
    const owners = n.owners || [];
    return owners.length ? String(owners[0].address).toLowerCase() : null;
  } catch (e) { return null; }
}
// Tutti i burn della stagione: { address: { burned, firstTs, lastTs } } (null se OpenSea non risponde)
function burnTotals_() {
  try {
    const st = settings_();
    const after = Math.floor(new Date(st.start).getTime() / 1000);
    const before = st.end ? Math.floor(new Date(st.end).getTime() / 1000) : null;
    let next = null, pages = 0; const tot = {};
    do {
      const url = `${CONFIG.PROXY}/api/v2/events/collection/${CONFIG.SLUG}?event_type=transfer&after=${after}${before ? "&before=" + before : ""}&limit=50${next ? "&next=" + encodeURIComponent(next) : ""}`;
      const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) return null;
      const j = JSON.parse(r.getContentText());
      (j.asset_events || []).forEach((ev) => {
        const from = String(ev.from_address || "").toLowerCase();
        if (CONFIG.BURN_ADDRESSES.indexOf(String(ev.to_address || "").toLowerCase()) < 0 || !from || CONFIG.BURN_ADDRESSES.indexOf(from) >= 0) return;
        const t = tot[from] || (tot[from] = { burned: 0, firstTs: Infinity, lastTs: 0, tokens: [] });
        t.burned += Number(ev.quantity) || 1;
        const ts = Number(ev.event_timestamp) || 0; t.firstTs = Math.min(t.firstTs, ts); t.lastTs = Math.max(t.lastTs, ts);
        if (ev.nft && ev.nft.identifier) t.tokens.push("#" + ev.nft.identifier);
      });
      next = j.next || null; pages++;
    } while (next && pages < 100);
    return tot;
  } catch (e) { return null; }
}
function openseaName_(address) {
  try {
    const r = UrlFetchApp.fetch(`${CONFIG.PROXY}/api/v2/accounts/${address}`, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return "";
    const j = JSON.parse(r.getContentText());
    return j.username || j.display_name || "";
  } catch (e) { return ""; }
}
function countBurns_(address) {
  try {
    const after = Math.floor(new Date(settings_().start).getTime() / 1000);
    let next = null, pages = 0, count = 0;
    do {
      const url = `${CONFIG.PROXY}/api/v2/events/collection/${CONFIG.SLUG}?event_type=transfer&after=${after}&limit=50${next ? "&next=" + encodeURIComponent(next) : ""}`;
      const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) return null;
      const j = JSON.parse(r.getContentText());
      (j.asset_events || []).forEach((ev) => {
        if (String(ev.from_address || "").toLowerCase() === address && CONFIG.BURN_ADDRESSES.indexOf(String(ev.to_address || "").toLowerCase()) >= 0) count += Number(ev.quantity) || 1;
      });
      next = j.next || null; pages++;
    } while (next && pages < 100);
    return count;
  } catch (e) { return null; }
}

// ---------- email all'artista ----------
function myEmail_() { return Session.getEffectiveUser().getEmail(); }
function imagesFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty("IMAGES_FOLDER_ID");
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder("Evoluzioni Metamusex – immagini");
  props.setProperty("IMAGES_FOLDER_ID", f.getId());
  return f;
}
function traitsText_(traitsJson) {
  let t = []; try { t = JSON.parse(traitsJson || "[]"); } catch (e) {}
  return t.map((x) => `   ${x.trait_type}: ${x.value}`).join("\n");
}
function notifyNewClaim_(address, tokenId, levelLabel, choice, piece, notes, traitsJson, blob, imageUrl) {
  if (!CONFIG.NOTIFY_EACH_CLAIM) return;
  try {
    const what = piece ? `Trasferire la copertina ${piece} al wallet qui sotto.` : `In OpenSea Studio, Men #${tokenId}: sostituire l'immagine (allegata) e cambiare/aggiungere questi tratti (gli altri restano uguali):\n${traitsText_(traitsJson)}`;
    const coverNo = piece ? (String(piece).match(/\d+/) || [""])[0] : "";
    const body = `🔮 Nuova prenotazione\n\n${piece ? "Cover Star da trasferire: " + piece : "Men da modificare: #" + tokenId}\nLivello: ${levelLabel}\nScelta: ${choice || "-"}\nWallet: ${address}\n\nCOSA FARE (a fine evento):\n${what}${imageUrl ? "\n\nImmagine nel Drive: " + imageUrl : ""}${notes.length ? "\n\n⚠️ Attenzione: " + notes.join(", ") : ""}\n\nOpenSea: https://opensea.io/item/ethereum/${CONFIG.CONTRACT}/${coverNo || tokenId}\nFoglio: ${getSpreadsheet_().getUrl()}`;
    const opts = blob ? { attachments: [blob] } : {};
    MailApp.sendEmail(myEmail_(), piece ? `🔮 Nuova prenotazione: Cover Star ${piece}` : `🔮 Nuova prenotazione: Men #${tokenId} → ${levelLabel}`, body, opts);
  } catch (e) {}
}

// Report di fine evento: elenco di cosa creare/sostituire, NFT per NFT.
function sendEventReport() {
  const claims = readClaims_().filter((c) => c.status !== "cancelled");
  const ss = getSpreadsheet_();
  // foglio "Da fare" ordinato e leggibile
  let todo = ss.getSheetByName("Da fare");
  if (todo) todo.clear(); else todo = ss.insertSheet("Da fare");
  todo.appendRow(["Men", "Cosa fare", "Livello", "Scelta", "Tratti da impostare in Studio", "Wallet", "Stato", "Immagine", "Nome OpenSea"]);
  const rows = claims.sort((a, b) => Number(a.tokenId) - Number(b.tokenId)).map((c) => {
    let traits = []; try { traits = JSON.parse(c.traits || "[]"); } catch (e) {}
    const what = c.level === "ascended" ? `Trasferire la copertina ${c.piece} al wallet` : "Sostituire immagine e tratti in Studio";
    return ["#" + c.tokenId, what, CONFIG.LEVELS[c.level] ? CONFIG.LEVELS[c.level].label : c.level, c.choiceLabel, traits.map((t) => `${t.trait_type}: ${t.value}`).join(" | "), c.address, c.status === "done" ? "fatto" : "da fare", c.image || "", c.openseaName || ""];
  });
  if (rows.length) todo.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  todo.setFrozenRows(1); todo.autoResizeColumns(1, 9);
  // ---- scheda "Classifica": chi ha bruciato, quanti, cosa ha reclamato ----
  const totals = burnTotals_() || {};
  claims.forEach((c) => { const a = String(c.address).toLowerCase(); if (!totals[a]) totals[a] = { burned: 0, firstTs: Infinity, lastTs: 0, tokens: [] }; });
  const ranking = Object.keys(totals).map((a) => {
    const mine = claims.filter((c) => String(c.address).toLowerCase() === a);
    const spent = mine.reduce((s, c) => s + (Number(c.cost) || 0), 0);
    return { address: a, name: openseaName_(a), burned: totals[a].burned, lastTs: totals[a].lastTs, tokens: totals[a].tokens, spent, claims: mine, test: CONFIG.EXCLUDED.indexOf(a) >= 0 };
  }).sort((x, y) => (x.test - y.test) || (y.burned - x.burned) || (x.lastTs - y.lastTs));
  let rk = ss.getSheetByName("Classifica");
  if (rk) rk.clear(); else rk = ss.insertSheet("Classifica");
  // Cover Star: i primi 3 (non di prova) con almeno minBurns burn; copertine assegnate a caso tra loro
  const cs = CONFIG.LEVELS.ascended;
  const winners = ranking.filter((r) => !r.test && r.burned >= cs.minBurns).slice(0, cs.stock);
  const covers = cs.pieces.slice().sort(() => Math.random() - 0.5);
  winners.forEach((w, i) => { w.cover = covers[i]; });
  rk.appendRow(["Posizione", "Nome OpenSea", "Indirizzo", "Men bruciati", "Men bruciati (numeri)", "Punti usati", "Punti rimasti", "Cosa ha reclamato", "👑 Cover Star vinta"]);
  let pos = 0;
  const rkRows = ranking.map((r) => [r.test ? "test" : ++pos, r.name, r.address, r.burned, r.tokens.join(" "), r.spent, Math.max(0, r.burned - r.spent),
    r.claims.map((c) => `#${c.tokenId} → ${CONFIG.LEVELS[c.level] ? CONFIG.LEVELS[c.level].label : c.level}${c.choiceLabel ? " (" + c.choiceLabel + ")" : ""}${c.piece ? " [" + c.piece + "]" : ""}`).join(" | ") || "—", r.cover || ""]);
  if (rkRows.length) rk.getRange(2, 1, rkRows.length, rkRows[0].length).setValues(rkRows);
  rk.setFrozenRows(1); rk.autoResizeColumns(1, 9);
  // le Cover Star vinte vanno anche nella scheda "Da fare"
  winners.forEach((w) => todo.appendRow([w.cover, "Trasferire la copertina " + w.cover + " al wallet (Cover Star vinta in classifica)", "Cover Star", w.burned + " Men bruciati", "", w.address, "da fare", "", w.name]));
  const coverText = winners.length ? winners.map((w, i) => `${i + 1}. ${w.name || "(senza nome)"} ${w.address} – ${w.burned} bruciati → ${w.cover}`).join("\n") : "Nessuno ha raggiunto " + cs.minBurns + " burn: le Cover Star restano per il prossimo evento.";
  const rankingText = rkRows.map((r) => `${r[0]}. ${r[1] || "(senza nome)"} ${r[2]} – ${r[3]} bruciati – ${r[7]}`).join("\n");

  const byLevel = Object.keys(CONFIG.LEVELS).filter((k) => !CONFIG.LEVELS[k].byRanking).map((k) => `${CONFIG.LEVELS[k].label}: ${claims.filter((c) => c.level === k).length}/${CONFIG.LEVELS[k].stock}`).join(" · ");
  const lines = rows.map((r) => `• ${r[0]} – ${r[2]} – ${r[3] || ""} – ${r[1]} (${r[6]})${r[4] ? "\n   Tratti: " + r[4] : ""}${r[7] ? "\n   Immagine: " + r[7] : ""}`).join("\n");
  MailApp.sendEmail(myEmail_(), `📋 Evento Metamusex chiuso: ${claims.length} evoluzioni da fare`,
    `L'evento è chiuso. Riepilogo: ${byLevel}\n\n👑 COVER STAR VINTE (da trasferire):\n${coverText}\n\nCLASSIFICA (nome OpenSea, indirizzo, Men bruciati, cosa ha reclamato):\n${rankingText || "Nessun burn."}\n\nDA FARE:\n${lines || "Nessuna richiesta."}\n\nFoglio di lavoro (schede "Classifica" e "Da fare"): ${ss.getUrl()}\n\nPer ogni Men: nell'Evolution Lab (scheda Claims) scarica l'immagine, in OpenSea Studio sostituisci immagine e tratti, poi premi "Mark done". Salva Studio una volta sola alla fine.`);
}
// Programma l'invio del report alla data di fine evento (lo fa da solo quando salvi le date dall'album).
function scheduleReport_() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "sendEventReport").forEach((t) => ScriptApp.deleteTrigger(t));
  const end = settings_().end;
  if (!end) return "no end date: report not scheduled";
  const when = new Date(new Date(end).getTime() + 5 * 60 * 1000); // 5 minuti dopo la chiusura
  if (when <= new Date()) return "end date already passed: report not scheduled";
  ScriptApp.newTrigger("sendEventReport").timeBased().at(when).create();
  return "report scheduled for " + when.toISOString();
}
function scheduleReport() { Logger.log(scheduleReport_()); }