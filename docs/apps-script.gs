/**
 * ==========================================================
 * LEADERBOARD BACKEND — Google Apps Script + Google Sheets
 * ==========================================================
 *
 * COME INSTALLARLO (una tantum):
 *
 * 1. Crea un nuovo Google Sheet vuoto (sheets.new). Il nome dello sheet
 *    e delle colonne verranno creati automaticamente al primo utilizzo,
 *    non serve prepararli a mano.
 *
 * 2. Dentro il foglio: menu "Estensioni" → "Apps Script".
 *
 * 3. Cancella il contenuto di Code.gs e incolla TUTTO questo file.
 *
 * 4. In alto a destra: "Esegui" almeno una volta (scegli la funzione
 *    "doGet" dal menu a tendina) per autorizzare lo script sul tuo
 *    account Google (comparirà una schermata di conferma permessi:
 *    è normale, è lo script che stai leggendo tu stesso).
 *
 * 5. "Distribuisci" → "Nuova distribuzione" → tipo "App web".
 *      - Esegui come: "Me"
 *      - Chi ha accesso: "Chiunque"
 *    Clicca "Distribuisci" e copia l'URL che termina in "/exec".
 *
 * 6. Incolla quell'URL nella costante LEADERBOARD_API_URL dentro il
 *    file album.html (in cima allo <script>).
 *
 * 7. Ogni volta che modifichi QUESTO script, devi fare una nuova
 *    distribuzione — ma per NON cambiare l'URL "/exec" (e quindi non
 *    dover toccare album.html), usa "Gestisci distribuzioni" → icona
 *    matita ✏️ sulla distribuzione esistente → "Nuova versione" →
 *    Distribuisci. Solo scegliendo "Nuova distribuzione" da zero l'URL
 *    cambia — evitalo a meno che tu non voglia davvero un URL nuovo.
 *
 * 8. Weekly/Monthly Champion "veri": dopo aver incollato e distribuito
 *    questo file, vai su "Attivatori" (icona a forma di sveglia nella
 *    barra laterale sinistra) → "+ Aggiungi trigger" e configura:
 *      - Funzione da eseguire: checkPeriodWinners
 *      - Origine evento: "Basato sul tempo"
 *      - Tipo di trigger basato sul tempo: "Timer giornaliero"
 *      - Intervallo orario: un qualsiasi orario notturno, es. 1:00-2:00
 *    Un solo trigger giornaliero basta: la funzione gira ogni giorno ma
 *    registra i vincitori solo il lunedì (settimanale) e il giorno 1
 *    del mese (mensile). Il controllo del giorno usa il fuso orario
 *    del progetto (Session.getScriptTimeZone, vedi fix del 17/08/2026),
 *    non UTC — controlla che il fuso del progetto (File → Impostazioni
 *    progetto) sia quello giusto.
 *
 * 9. Avviso via email quando vengono registrati i vincitori: imposta la
 *    costante NOTIFICATION_EMAIL qui sotto con l'indirizzo a cui vuoi
 *    ricevere l'avviso. Se la lasci vuota, lo script continua a
 *    funzionare esattamente come prima, solo senza mandare email.
 *
 * 10-16: vedi il documento roadmap/backend per lo storico completo di
 *    growth/period winners/Curator Path Quiz/compleanno/classifica gioco.
 *
 * 17. FIX SICUREZZA (24/08/2026) — birthDate non più esposta da doGet:
 *     prima, sia il doGet senza type sia ?type=myProgress restituivano
 *     OGNI colonna del foglio, birthDate compresa — chiunque conoscesse
 *     l'URL /exec (non segreto, è nel codice del sito) poteva leggere la
 *     data di nascita di tutti i collezionisti. Ora una whitelist di
 *     campi da nascondere (PRIVATE_FIELDS) viene tolta da ogni riga
 *     prima di restituirla, tramite stripPrivateFields_(). Applicato a
 *     entrambi gli endpoint: myProgress non verifica la proprietà del
 *     wallet (chiunque può chiedere il progresso di un indirizzo che
 *     non è il suo), quindi andava corretto anche lì, non solo nella
 *     lista completa. birthDate resta scritta sul foglio e leggibile
 *     solo aprendo direttamente il Google Sheet.
 *
 * 18. FASE 6 "POINTS & REWARDS" (24/08/2026) — vedi la sezione dedicata
 *     più sotto nel codice per i dettagli, qui solo l'installazione:
 *       a) Attivatori → "+ Aggiungi trigger" e configura:
 *            - Funzione da eseguire: checkFase6Daily
 *            - Origine evento: "Basato sul tempo"
 *            - Tipo di trigger basato sul tempo: "Timer giornaliero"
 *            - Intervallo orario: un qualsiasi orario notturno, come per
 *              checkPeriodWinners al punto 8 — un trigger separato,
 *              indipendente da quello di checkPeriodWinners.
 *          Un solo trigger giornaliero basta: checkFase6Daily gira ogni
 *          giorno ma le sue due sotto-funzioni si auto-limitano ai giorni
 *          giusti (checkFase6Airdrops: giorno 1 di Dic/Mar/Giu/Set —
 *          checkFase6AnnualReset: giorno 1 di Settembre). Stesso fuso
 *          orario di progetto già usato da checkPeriodWinners.
 *       b) Riusa la stessa NOTIFICATION_EMAIL del punto 9 sopra — nessuna
 *          costante aggiuntiva da impostare.
 *       c) 🏆 NFT custom: fase6CustomAwardedAt NON ha nessun endpoint
 *          dedicato per essere impostato (l'assegnazione è manuale, fisica
 *          — stesso principio "Redemption: manuale" di tutta la Fase 6) —
 *          quando lo assegni, scrivi tu stesso la data/ora in quella
 *          colonna direttamente sul Google Sheet. Da quel momento in poi
 *          resta permanente: nessun reset annuale la tocca più.
 *
 * 19. FIX BUG COLONNE PeriodWinners (25/08/2026) — l'intestazione del
 *     foglio "PeriodWinners" era rimasta nell'ordine vecchio (da prima
 *     delle 5 categorie) mentre il codice scrive le righe nel nuovo
 *     ordine: risultato, ogni riga registrata da quando è partito il
 *     sistema a 5 categorie appariva sotto le etichette sbagliate
 *     (indirizzo sotto "username", punteggio sotto "recordedAt", ecc. —
 *     vedi il commento su ensurePeriodWinnersHeaderOrder_() più sotto per
 *     il dettaglio). Dopo aver incollato e ridistribuito questo file come
 *     nuova versione (punto 7 sopra), esegui UNA VOLTA SOLA la funzione
 *     migrateLegacyPeriodWinnersRows_ dal menu a tendina in alto (vicino a
 *     "Esegui") per sistemare anche le poche righe scritte prima delle 5
 *     categorie. L'intestazione si autocorregge da sola ad ogni richiesta,
 *     non serve toccarla a mano.
 *
 * 20. RIMOZIONE "lastSeen" (25/08/2026) — la colonna non viene più
 *     scritta: conteneva un numero grezzo (Date.now(), non una data) e non
 *     era comunque mai letta da nessuna pagina — "updatedAt" (già
 *     presente, sempre scritto come data leggibile ad ogni collegamento)
 *     è il campo giusto per sapere quando un utente si è collegato
 *     l'ultima volta / se sta ancora partecipando. La colonna resta sul
 *     foglio coi vecchi valori, innocua; cancellala a mano quando vuoi.
 *     (I campi "fase6..." NON sono stati rinominati, per non rischiare di
 *     rompere qualcosa sul foglio già live — vedi invece la guida di
 *     riferimento separata con il significato di ciascun campo.)
 *
 * 21. FASE 6 — CONDIVISIONI SOCIAL: LOG + RICALIBRAZIONE (01/09/2026) —
 *     vedi la sezione dedicata più sotto nel codice per i dettagli, qui
 *     solo l'installazione:
 *       a) Nuovo tab "SocialShares" nello stesso Google Sheet, creato
 *          automaticamente al primo utilizzo (stesso meccanismo già usato
 *          per "PeriodWinners"/"GrowthBaseline") — non serve prepararlo a
 *          mano. Ogni condivisione valida ora scrive lì una riga (wallet,
 *          username, data, punti assegnati, link, orario) così puoi
 *          aprirlo e controllare a campione i link inviati (prima non
 *          venivano salvati da nessuna parte, nonostante il piano
 *          originale lo prevedesse — bug/lacuna scoperta e corretta solo
 *          ora).
 *       b) Punti condivisione ricalibrati più volte lo stesso giorno
 *          (01/09/2026), valore FINALE 15 (FASE6_SHARE_POINTS): 25
 *          (originale) -> 10 ("50 al giorno sono davvero tanti,
 *          arriverebbe veloce al primo airdrop") -> 20 ("una lieve
 *          modifica a 20 invece che 25") -> 15 ("abbassiamo i punti che
 *          diamo per la condivisione, ma permettiamo 2 post a
 *          settimana"). Aggiunto anche un tetto SETTIMANALE di 30 punti
 *          (FASE6_SHARE_WEEKLY_CAP, verificato qui lato server, non solo
 *          lato client, invariato durante tutti i passaggi sopra) — prima
 *          con 25pt × 2/giorno si potevano guadagnare fino a 50pt/giorno
 *          solo condividendo, un ritmo giudicato troppo veloce verso le
 *          soglie airdrop.
 *          Con FASE6_SHARE_POINTS=15 il tetto di 30pt/settimana si
 *          riempie esattamente con 2 condivisioni valide (15+15=30), come
 *          richiesto esplicitamente — nessun margine sprecato, la terza
 *          condivisione della settimana verrebbe rifiutata per intero
 *          (15×3=45 > 30). Nessuna nuova costante da impostare, nessun
 *          nuovo trigger da aggiungere — tutto dentro la stessa
 *          handleFase6Action_ già installata al punto 18.
 *       c) Punti gioco per livello ridotti da 10 a 5 — SOLO lato client
 *          (collector-album.html, FASE6_POINTS_PER_LEVEL), i punti gioco
 *          restano un pass-through server-side come già erano: nessuna
 *          modifica necessaria qui in Code.gs per questa parte.
 *       d) NOTA sui dati già salvati: fase6ActivityPoints (che include i
 *          punti da condivisioni passate calcolati col vecchio valore da
 *          25pt) NON viene ricalcolato automaticamente all'indietro — è un
 *          contatore cumulativo che sale e basta, mai un valore ricalcolato
 *          da zero. Se un wallet aveva già condiviso con la vecchia regola,
 *          i punti già assegnati restano quelli; solo le condivisioni DA
 *          ORA IN POI useranno i nuovi valori (10pt, tetto 30pt/settimana).
 *          Stesso principio già visto per fase6GamePoints quando il valore
 *          per livello è stato abbassato da 40 a 10 (vedi
 *          fase6-punti-calibrazione-2026-08-24.md) — se serve azzerare un
 *          wallet di test, va fatto a mano sul Google Sheet.
 *
 * 22. FIX SICUREZZA — claim doppio con click rapidi/richieste concorrenti
 *     (01/09/2026) — segnalato dall'artista: "non c'è un blocco per il
 *     claim giornaliero, le persone possono continuare a cliccare e
 *     prenderlo". Il controllo "già reclamato oggi" c'era già ed è
 *     corretto in teoria, ma NON era protetto da richieste concorrenti
 *     (due chiamate quasi simultanee potevano leggere il foglio prima che
 *     l'altra scrivesse, superando entrambe il controllo) — stesso
 *     problema anche per i tetti di condivisione e l'anti-duplicato link.
 *     Corretto con LockService.getScriptLock() attorno a TUTTA
 *     handleFase6Action_ (claim + share): niente da installare/attivare,
 *     è un servizio Apps Script già disponibile di default, nessun
 *     permesso aggiuntivo da concedere.
 *
 * NOTE:
 * - Non serve nessuna chiave API lato client: l'app web gira sotto il
 *   tuo account Google, il sito su GitHub Pages chiama solo l'URL /exec.
 * - "Chiunque" può SCRIVERE una riga (un upsert per address): questo è
 *   voluto, altrimenti l'auto-registrazione al connect wallet non
 *   funzionerebbe da un sito statico. Nessuna verifica di proprietà del
 *   wallet: in teoria chiunque potrebbe inviare un birthDate o un
 *   gameBestScore falso per un indirizzo che non è il proprio — non
 *   condividere questo Sheet con nessuno oltre a te stesso.
 * - Se un giorno vuoi limitare le scritture, valuta di aggiungere un
 *   controllo captcha/rate-limit lato Apps Script, oppure sostituire
 *   questo backend con un vero servizio (es. Firebase).
 */

const SHEET_NAME = "Leaderboard";
const COLUMNS = [
  "address",
  "totalItems",
  "collectionsOwned",
  "collectionsCompleted",
  "albumPct",
  "totalBadges",
  // "lastSeen" RIMOSSO (25/08/2026) — scriveva Date.now() (numero grezzo di
  // millisecondi) invece di una data leggibile, e nessuna pagina lo
  // leggeva mai: era doppione buggato di "updatedAt" qui sotto, che viene
  // già aggiornato ad ogni sincronizzazione (submitLeaderboardStats, cioè
  // ogni volta che l'utente si collega e apre l'album) e scritto sempre
  // come data ISO leggibile dal backend stesso (vedi doPost). "updatedAt"
  // è quindi il campo giusto da guardare per sapere quando un utente si è
  // collegato l'ultima volta / se sta ancora partecipando. La colonna
  // "lastSeen" resta sul foglio già esistente coi vecchi valori numerici
  // (innocua, semplicemente non più scritta) — cancellala a mano quando
  // vuoi, non c'è nessuna funzione di migrazione automatica per questa.
  "username",
  "avatarEmoji",
  "avatarImageUrl",
  "restingByCollection",
  "restStateData",
  "visitDaysData",
  "midnightCollectorEarned",
  "creativityData",
  "shareCount",
  "curatorPathKey",
  "curatorPathLabel",
  "curatorQuizQ1",
  "curatorQuizQ2",
  "curatorQuizAnsweredAt",
  "birthDate",
  "gameBestScore",
  "gameBestLevel",
  "gameBestAt",
  // NUOVO (24/08/2026) — Fase 6 "Points & Rewards", vedi punto 18 nelle
  // istruzioni sopra e la sezione dedicata più sotto. fase6PossessionPoints
  // è l'unico pass-through "normale" di questo gruppo (aggiornato ad ogni
  // visita, come totalItems); tutti gli altri sono scritti SOLO da
  // handleFase6Action_/checkFase6AnnualReset/checkFase6Airdrops, mai da un
  // upsert generico (vedi FASE6_SERVER_ONLY_FIELDS).
  "fase6PossessionPoints",
  "fase6ActivityPoints",
  "fase6GamePoints",
  "fase6Streak",
  "fase6LastClaimDate",
  "fase6ShareDate",
  "fase6ShareCountToday",
  // NUOVO (01/09/2026) — Fase 6, tetto settimanale sulle condivisioni:
  // stessa idea di fase6ShareDate/fase6ShareCountToday sopra ma su una
  // finestra più larga (settimana ISO, non giorno) e contando PUNTI, non
  // condivisioni. Vedi handleFase6Action_ più sotto.
  "fase6ShareWeekKey",
  "fase6SharePointsThisWeek",
  "fase6NotifiedRungs",
  "fase6LastResetYear",
  "fase6CustomAwardedAt",
  "updatedAt",
];

// NUOVO (24/08/2026) — campi che non devono MAI uscire da doGet, in
// nessuna forma (lista completa o myProgress), anche se sono presenti
// sul foglio e vengono scritti normalmente da doPost. Vedi
// stripPrivateFields_() e punto 17 nelle istruzioni sopra.
const PRIVATE_FIELDS = ["birthDate"];

// NUOVO (24/08/2026) — campi Fase 6 che un upsert generico via doPost non
// può MAI scrivere direttamente, anche se il payload li contiene: solo
// handleFase6Action_ (claim/share) o i trigger a tempo
// (checkFase6AnnualReset/checkFase6Airdrops) possono cambiarli. Senza
// questo elenco, chiunque potrebbe assegnarsi punti attività a piacere con
// un semplice POST diretto, aggirando sia il limite "una volta al giorno"
// sia quello "2 condivisioni al giorno". fase6GamePoints NON è qui
// apposta: resta un pass-through come gameBestScore, protetto invece dalla
// stessa logica "solo se più alto" (vedi isNewFase6GamePoints_ sotto) —
// stesso modello di rischio già accettato per gameBestScore in questo file.
const FASE6_SERVER_ONLY_FIELDS = [
  "fase6ActivityPoints",
  "fase6Streak",
  "fase6LastClaimDate",
  "fase6ShareDate",
  "fase6ShareCountToday",
  "fase6ShareWeekKey", // NUOVO (01/09/2026)
  "fase6SharePointsThisWeek", // NUOVO (01/09/2026)
  "fase6NotifiedRungs",
  "fase6LastResetYear",
  "fase6CustomAwardedAt",
];

// Soglie totali cumulative (NON incrementali) — devono combaciare
// esattamente con FASE6_THRESHOLDS lato client (collector-album.html).
const FASE6_THRESHOLDS = [
  { rung: 1, points: 400, label: "1st Airdrop" },
  { rung: 2, points: 800, label: "2nd Airdrop" },
  { rung: 3, points: 1450, label: "3rd Airdrop" },
  { rung: 4, points: 2200, label: "4th Airdrop" },
  { rung: 5, points: 3000, label: "🏆 Custom NFT" },
];
const FASE6_POSSESSION_CAP = 30;
const FASE6_DAILY_CLAIM_POINTS = 5;
const FASE6_STREAK_LENGTH = 7;
const FASE6_STREAK_BONUS_POINTS = 15;
// 01/09/2026 - Percorso di ricalibrazione in più passaggi, stesso giorno:
// 25 (originale) -> 10 ("50 al giorno sono davvero tanti, arriverebbe
// veloce al primo airdrop") -> 20 ("una lieve modifica a 20 invece che
// 25") -> 15, valore FINALE ("abbassiamo i punti che diamo per la
// condivisione, ma permettiamo 2 post a settimana" - con 15pt/condivisione
// e tetto 30pt/settimana invariato, 2 condivisioni valide (15+15=30)
// entrano ESATTAMENTE nel tetto, senza margine sprecato e senza doverlo
// alzare). Deve combaciare esattamente con FASE6_SHARE_POINTS lato client
// (collector-album.html).
const FASE6_SHARE_POINTS = 15;
const FASE6_SHARE_MAX_PER_DAY = 2;
// NUOVO (01/09/2026) - tetto cumulativo di PUNTI da condivisione per
// settimana (non condivisioni contate - punti), verificato qui lato
// server (il controllo lato client è solo un aiuto per l'interfaccia, mai
// l'unica difesa - stesso principio già seguito per il tetto giornaliero).
// Il controllo in handleFase6Action_ è tutto-o-niente per condivisione,
// non parziale - ma con FASE6_SHARE_POINTS=15 questo non è più un
// problema: 2 condivisioni valide (15+15=30) riempiono il tetto
// esattamente, la terza verrebbe rifiutata per intero (15+15+15=45 > 30).
// Deve combaciare esattamente con FASE6_SHARE_WEEKLY_CAP lato client.
const FASE6_SHARE_WEEKLY_CAP = 30;
// Mesi (0-based, come restituito da localCalendarParts_) in cui cade un
// controllo trimestrale: Dic, Mar, Giu, Set — lancio 1° settembre 2026.
const FASE6_QUARTER_MONTHS = [11, 2, 5, 8];

// Wallet esclusi dal calcolo delle classifiche di periodo (es. wallet di
// test): non possono mai vincere nessuna categoria, anche se avessero il
// valore più alto. Tenere allineata con LEADERBOARD_EXCLUDED_ADDRESSES in
// collector-album.html.
// NOTA: NON applicata alla classifica del mini-gioco (doGet?type=gameLeaderboard).
const EXCLUDED_ADDRESSES = [
  "0xd7ac51b7647110064ff484b1e2961df4ad6c0d7b",
];

const NOTIFICATION_EMAIL = "metamusex@gmail.com";

const PERIOD_WINNERS_SHEET_NAME = "PeriodWinners";
const PERIOD_WINNERS_COLUMNS = ["periodType", "periodKey", "metric", "address", "username", "value", "totalItems", "recordedAt"];

const GROWTH_BASELINE_SHEET_NAME = "GrowthBaseline";
const GROWTH_BASELINE_COLUMNS = ["address", "totalItems", "updatedAt"];

// NUOVO (01/09/2026) — vedi sezione "FASE 6 — CONDIVISIONI SOCIAL: LOG"
// più sotto nel codice per il dettaglio completo. Un tab dedicato, stesso
// pattern già usato per PeriodWinners/GrowthBaseline: si apre e si
// controlla allo stesso modo, ogni condivisione valida vi scrive una riga.
const SOCIAL_SHARES_SHEET_NAME = "SocialShares";
const SOCIAL_SHARES_COLUMNS = ["address", "username", "date", "points", "url", "recordedAt"];

// NUOVO (27/09/2026) - Galleria 3D: gallerie pubblicate dai collezionisti
// per la pagina "Community Galleries" (galleries.html). Una riga per wallet,
// aggiornata ogni volta che il collezionista ripubblica la propria galleria.
const GALLERIES_SHEET_NAME = "Galleries";
const GALLERIES_COLUMNS = ["address", "curator", "url", "cover", "works", "rooms", "style", "published", "updatedAt"];

// NUOVO (28/09/2026) - Galleria 3D: la mostra d'artista (Event Room) si
// configura dalla pagina event-admin.html. La configurazione e' salvata nelle
// proprieta' dello script. Per salvarla serve la parola segreta qui sotto:
// SCRIVI TRA LE VIRGOLETTE UNA PAROLA SEGRETA SCELTA DA TE (e usa la stessa
// nella pagina event-admin.html). Finche' resta vuota, nessuno puo' salvare.
const EVENT_ADMIN_KEY = "Bubina.3";

const METRICS = [
  { key: "totalItems", label: "Total NFTs" },
  { key: "albumPct", label: "Most Complete Collector" },
  { key: "collectionsOwned", label: "Most Diverse Collector" },
  { key: "totalBadges", label: "Badge Hunter" },
];

// NUOVO (24/08/2026) — restituisce una COPIA dell'oggetto riga senza i
// campi in PRIVATE_FIELDS (oggi solo birthDate). Non modifica mai
// l'oggetto originale. Usata da doGet per la lista completa e per
// myProgress — le uniche due risposte che prima includevano birthDate.
function stripPrivateFields_(row) {
  if (!row) return row;
  const copy = {};
  Object.keys(row).forEach((k) => {
    if (PRIVATE_FIELDS.indexOf(k) !== -1) return;
    copy[k] = row[k];
  });
  return copy;
}

function doGet(e) {
  const type = e && e.parameter && e.parameter.type;
  if (type === "periodWinners") {
    return jsonOutput_(readSheetRows_(getPeriodWinnersSheet_()));
  }
  // NUOVO (27/09/2026) - Galleria 3D: elenco pubblico delle gallerie
  // pubblicate (solo quelle con published = true), le piu' recenti prima.
  // NUOVO (28/09/2026) - Galleria 3D: configurazione pubblica della mostra
  if (type === "galleryBook") {
      return jsonOutput_(galleryBookFor_(e.parameter.owner));
    }
  if (type === "eventLikes") {
      return jsonOutput_({ total: eventLikesTotal_() });
    }
  if (type === "event") {
    const raw = PropertiesService.getScriptProperties().getProperty("EVENT_CONFIG");
    return jsonOutput_(raw ? JSON.parse(raw) : null);
  }
  if (type === "galleries") {
    const rows = readSheetRows_(getGalleriesSheet_())
      .filter((r) => r.published === true || String(r.published).toLowerCase() === "true")
      .map((r) => ({
        address: String(r.address || "").toLowerCase(),
        curator: r.curator || "",
        url: r.url || "",
        cover: r.cover || "",
        works: Number(r.works) || 0,
        rooms: Number(r.rooms) || 0,
        style: r.style || "",
        updatedAt: r.updatedAt || "",
      }))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return jsonOutput_(rows);
  }
  // NUOVO (25/08/2026) — popup compleanno PUBBLICO (batch feedback 25/08,
  // punto 11): a differenza di myProgress qui sotto, questo endpoint è
  // pensato per essere chiamato da QUALSIASI visitatore, anche senza
  // wallet collegato — per questo restituisce SOLO username + avatarEmoji
  // di chi festeggia oggi (confronto solo giorno/mese, mai l'anno), MAI
  // birthDate né address: niente di più di quello che stripPrivateFields_
  // toglierebbe comunque, ma qui non basta togliere birthDate dalla riga —
  // va restituito SOLO questo sottoinsieme minimo, appositamente, riga per
  // riga, indipendentemente da PRIVATE_FIELDS. Wallet in EXCLUDED_ADDRESSES
  // (es. quello del creator) esclusi, stessa lista già usata per le
  // classifiche di periodo.
  if (type === "todaysBirthdays") {
    const today = localCalendarParts_(new Date());
    // FIX (25/08/2026, secondo giro) - "ho controllato il foglio, ci sono
    // solo due compleanni oggi, il resto è vuoto": il popup ne mostrava 9-10,
    // quindi righe con birthDate VUOTO stavano risultando "match". La
    // versione precedente faceva `String(r.birthDate || "").split("-")` e
    // scartava solo se non uscivano esattamente 3 pezzi - logicamente
    // corretto su carta (stringa vuota -> 1 pezzo -> scartata), ma qui uso
    // un controllo più esplicito e rigido (stessa regex già usata lato
    // client per validare l'input, vedi profileBirthDateSaveBtn in
    // collectoralbum-source.html) cosicché un birthDate vuoto, non-stringa o
    // scritto in un formato diverso da YYYY-MM-DD non possa MAI passare,
    // qualunque sia la causa reale del problema sul foglio.
    const BIRTHDATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
    const matches = readSheetRows_(getSheet_())
      .filter((r) => {
        const raw = String(r.birthDate == null ? "" : r.birthDate).trim();
        const m = BIRTHDATE_RE.exec(raw);
        if (!m) return false; // vuoto o malformato: MAI un match, mai un default a "true"
        const month = Number(m[2]), day = Number(m[3]);
        return month === today.month + 1 && day === today.day;
      })
      .filter((r) => EXCLUDED_ADDRESSES.indexOf(String(r.address || "").toLowerCase()) === -1)
      .map((r) => ({ username: r.username || "", avatarEmoji: r.avatarEmoji || "" }));
    return jsonOutput_(matches);
  }
  if (type === "myProgress") {
    const address = String((e.parameter && e.parameter.address) || "").trim().toLowerCase();
    if (!address) return jsonOutput_(null);
    const row = readSheetRows_(getSheet_()).find((r) => String(r.address || "").toLowerCase() === address);
    // FIX (24/08/2026): myProgress non verifica la proprietà del wallet
    // (chiunque può chiedere il progresso di un indirizzo che non è il
    // suo) — birthDate va quindi tolta anche qui, non solo dalla lista
    // completa, altrimenti bastava questo endpoint per aggirare il fix.
    if (!row) return jsonOutput_(null);
    // NUOVO (24/08/2026) — Fase 6: aggiunge due campi CALCOLATI (non
    // colonne del foglio) così il client non deve indovinare da solo il
    // fuso orario del progetto per sapere se può ancora reclamare/
    // condividere oggi — stessa idea già usata altrove nel file per tenere
    // la logica di data lato server (vedi localCalendarParts_).
    const enriched = Object.assign({}, row, {
      fase6CanClaimToday: fase6NormalizeDateKey_(row.fase6LastClaimDate) !== fase6TodayKey_(),
      fase6SharesRemainingToday: Math.max(0, FASE6_SHARE_MAX_PER_DAY - (fase6NormalizeDateKey_(row.fase6ShareDate) === fase6TodayKey_() ? (Number(row.fase6ShareCountToday) || 0) : 0)),
      // NUOVO (01/09/2026) — stesso principio di fase6SharesRemainingToday
      // sopra ma per il tetto SETTIMANALE: se la settimana ISO salvata non
      // è più quella corrente, i punti spesi questa settimana sono 0 (il
      // reset vero e proprio avviene comunque solo dentro
      // handleFase6Action_ al prossimo tentativo di condivisione - qui è
      // solo una lettura, non scrive nulla).
      fase6SharePointsRemainingThisWeek: Math.max(0, FASE6_SHARE_WEEKLY_CAP - (String(row.fase6ShareWeekKey || "") === fase6CurrentWeekKey_() ? (Number(row.fase6SharePointsThisWeek) || 0) : 0)),
    });
    return jsonOutput_(stripPrivateFields_(enriched));
  }
  if (type === "gameLeaderboard") {
    const rows = readSheetRows_(getSheet_())
      .filter((r) => (Number(r.gameBestScore) || 0) > 0)
      .map((r) => ({
        address: r.address,
        username: r.username || "",
        avatarEmoji: r.avatarEmoji || "",
        gameBestScore: Number(r.gameBestScore) || 0,
        gameBestLevel: r.gameBestLevel || "",
        gameBestAt: r.gameBestAt || "",
      }))
      .sort((a, b) => b.gameBestScore - a.gameBestScore)
      .slice(0, 10);
    return jsonOutput_(rows);
  }
  // Filtra i wallet a zero NFT prima di restituire i dati, e toglie i
  // campi privati (FIX 24/08/2026, vedi stripPrivateFields_) da ogni riga.
  const rows = readSheetRows_(getSheet_())
    .filter((r) => (Number(r.totalItems) || 0) > 0)
    .map(stripPrivateFields_);
  return jsonOutput_(rows);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOutput_({ ok: false, error: "missing body" });
    }
    const payload = JSON.parse(e.postData.contents);
    const address = String(payload.address || "").trim().toLowerCase();
    if (!address) {
      return jsonOutput_({ ok: false, error: "missing address" });
    }

    // NUOVO (24/08/2026) — Fase 6: claim giornaliero e condivisione social
    // NON passano dall'upsert generico qui sotto (quello è "ultimo che
    // scrive vince", inadatto a un'azione che deve poter succedere al
    // massimo una/due volte al giorno) — vedi handleFase6Action_.
    if (payload.fase6Action) {
      return handleFase6Action_(address, payload);
    }

    // NUOVO (27/09/2026) - Galleria 3D: pubblica / ritira la propria galleria
    // dalla pagina "Community Galleries". Non tocca il foglio Leaderboard.
    if (payload.galleryAction) {
      return handleGalleryAction_(address, payload);
    }
    if (payload.eventVisit) {
      return handleEventVisit_(payload);
    }
    if (payload.eventSign) {
      return handleEventSign_(payload);
    }
    if (payload.eventLike) {
      return handleEventLike_(payload);
    }
    if (payload.galleryBook) {
      return handleGalleryBook_(payload);
    }
    if (payload.galleryLike) {
      return handleGalleryLike_(payload);
    }
    // NUOVO (28/09/2026) - Galleria 3D: salvataggio della mostra (solo con la parola segreta)
    if (payload.eventAction) {
      return handleEventAction_(payload);
    }

    const sheet = getSheet_();
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const addressCol = headers.indexOf("address");

    let rowIndex = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][addressCol]).trim().toLowerCase() === address) {
        rowIndex = i + 1;
        break;
      }
    }

    let isNewGameBestScore_ = true;
    if (Object.prototype.hasOwnProperty.call(payload, "gameBestScore")) {
      const incomingScore = Number(payload.gameBestScore) || 0;
      const existingScoreCol = headers.indexOf("gameBestScore");
      const existingScore = (rowIndex !== -1 && existingScoreCol !== -1) ? (Number(data[rowIndex - 1][existingScoreCol]) || 0) : 0;
      isNewGameBestScore_ = incomingScore > existingScore;
    }

    // NUOVO (24/08/2026) — Fase 6: fase6GamePoints si comporta esattamente
    // come gameBestScore appena sopra (stessa idea, colonna diversa) — si
    // aggiorna solo se il valore ricevuto è più alto di quello già salvato,
    // così un invio con meno livelli sbloccati (es. localStorage svuotato
    // su un browser diverso) non fa mai scendere il totale.
    let isNewFase6GamePoints_ = true;
    if (Object.prototype.hasOwnProperty.call(payload, "fase6GamePoints")) {
      const incomingGamePoints = Number(payload.fase6GamePoints) || 0;
      const existingGamePointsCol = headers.indexOf("fase6GamePoints");
      const existingGamePoints = (rowIndex !== -1 && existingGamePointsCol !== -1) ? (Number(data[rowIndex - 1][existingGamePointsCol]) || 0) : 0;
      isNewFase6GamePoints_ = incomingGamePoints > existingGamePoints;
    }

    const rowValues = headers.map((h, colIdx) => {
      if (h === "address") return address;
      if (h === "updatedAt") return new Date().toISOString();
      if ((h === "gameBestScore" || h === "gameBestLevel" || h === "gameBestAt") && !isNewGameBestScore_) {
        return rowIndex !== -1 ? data[rowIndex - 1][colIdx] : "";
      }
      if (h === "fase6GamePoints" && !isNewFase6GamePoints_) {
        return rowIndex !== -1 ? data[rowIndex - 1][colIdx] : "";
      }
      // NUOVO (24/08/2026) — Fase 6: campi "solo server" (vedi
      // FASE6_SERVER_ONLY_FIELDS) ignorati qui anche se presenti nel
      // payload — si scrivono SOLO tramite handleFase6Action_ o i trigger
      // a tempo, mai da un upsert generico come questo.
      if (FASE6_SERVER_ONLY_FIELDS.indexOf(h) !== -1) {
        return rowIndex !== -1 ? data[rowIndex - 1][colIdx] : "";
      }
      if (Object.prototype.hasOwnProperty.call(payload, h)) return payload[h];
      if (rowIndex !== -1) return data[rowIndex - 1][colIdx];
      return "";
    });

    if (rowIndex === -1) {
      sheet.appendRow(rowValues);
    } else {
      sheet.getRange(rowIndex, 1, 1, rowValues.length).setValues([rowValues]);
    }

    return jsonOutput_({ ok: true });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  }
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(COLUMNS);
    return sheet;
  }
  ensureColumns_(sheet);
  return sheet;
}

function ensureColumns_(sheet) {
  const lastCol = sheet.getLastColumn();
  const existingHeaders = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  const missing = COLUMNS.filter((c) => existingHeaders.indexOf(c) === -1);
  if (missing.length > 0) {
    sheet.getRange(1, existingHeaders.length + 1, 1, missing.length).setValues([missing]);
  }
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function readSheetRows_(sheet) {
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const addressCol = headers.indexOf("address");
  return data.slice(1)
    .filter((row) => String(row[addressCol] || "").trim() !== "")
    .map((row) => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i]; });
      return obj;
    });
}

function ensureSheetColumns_(sheet, columns) {
  const lastCol = sheet.getLastColumn();
  const existingHeaders = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  const missing = columns.filter((c) => existingHeaders.indexOf(c) === -1);
  if (missing.length > 0) {
    sheet.getRange(1, existingHeaders.length + 1, 1, missing.length).setValues([missing]);
  }
}

// FIX (25/08/2026) — BUG REALE TROVATO SUL FOGLIO: quando sono state
// introdotte le 5 categorie (METRICS + growth), PERIOD_WINNERS_COLUMNS è
// stato riordinato per includere "metric" e "value" in mezzo (non più solo
// in coda). Ma ensureSheetColumns_ sopra AGGIUNGE SOLO le colonne mancanti
// alla fine dell'intestazione — non la riordina mai. Il foglio già
// esistente aveva quindi l'intestazione vecchia (periodType, periodKey,
// address, username, totalItems, recordedAt) con "metric" e "value"
// incollati in coda, mentre processPeriodClose_ più sotto scrive ogni riga
// nel NUOVO ordine (periodType, periodKey, metric, address, username,
// value, totalItems, recordedAt). Risultato concreto, visibile aprendo il
// foglio: da quando è partito il sistema a 5 categorie ogni riga finisce
// sotto le etichette sbagliate (es. l'indirizzo del wallet sotto
// "username", il punteggio sotto "recordedAt", l'orario sotto "value") —
// sbagliato sia nel foglio sia in ogni risposta che lo legge (endpoint
// ?type=periodWinners, badge Weekly/Monthly Champion sul sito, che infatti
// non si sono mai potuti sbloccare per nessuno).
// Fix: l'intestazione viene ora sempre riallineata all'ordine corretto
// (idempotente — non riscrive nulla se è già a posto). Le righe già
// scritte nel formato nuovo (una per metrica) sono già nella colonna
// fisica giusta: tornano leggibili da sole non appena l'etichetta sopra è
// quella giusta, senza bisogno di toccare i dati. Le righe più vecchie,
// da prima delle 5 categorie (una sola riga per periodo, senza
// metric/value), vanno invece migrate una tantum — vedi
// migrateLegacyPeriodWinnersRows_() poco più sotto: va eseguita A MANO,
// UNA VOLTA SOLA, dall'editor di Apps Script dopo aver incollato e
// ridistribuito questo file (istruzione 19 in cima al file).
function ensurePeriodWinnersHeaderOrder_(sheet) {
  const lastCol = sheet.getLastColumn();
  const existingHeaders = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  const alreadyCorrect = existingHeaders.length === PERIOD_WINNERS_COLUMNS.length &&
    PERIOD_WINNERS_COLUMNS.every((c, i) => existingHeaders[i] === c);
  if (alreadyCorrect) return;
  sheet.getRange(1, 1, 1, PERIOD_WINNERS_COLUMNS.length).setValues([PERIOD_WINNERS_COLUMNS]);
}

function getPeriodWinnersSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(PERIOD_WINNERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(PERIOD_WINNERS_SHEET_NAME);
    sheet.appendRow(PERIOD_WINNERS_COLUMNS);
    return sheet;
  }
  ensurePeriodWinnersHeaderOrder_(sheet);
  return sheet;
}

// FUNZIONE UNA TANTUM (25/08/2026) — da eseguire A MANO una sola volta
// dall'editor di Apps Script (menu a tendina in alto vicino a "Esegui" →
// scegli "migrateLegacyPeriodWinnersRows_" → Esegui) DOPO aver incollato e
// ridistribuito questo file come nuova versione. Sistema le righe scritte
// PRIMA dell'introduzione delle 5 categorie (un solo "vincitore per totale
// NFT" per periodo, senza metric/value), convertendole allo stesso formato
// a 8 colonne delle righe più recenti — altrimenti, una volta corretta
// l'intestazione qui sopra, sarebbero loro a finire etichettate male.
// Riconosce le righe vecchie dal fatto che la colonna C (ex "address")
// contiene un indirizzo "0x..." invece del nome di una metrica — le righe
// già nel formato nuovo non vengono toccate. Sicura da rieseguire più
// volte: la seconda volta non trova più righe vecchie e non fa nulla.
function migrateLegacyPeriodWinnersRows_() {
  const sheet = getPeriodWinnersSheet_(); // corregge anche l'intestazione, se non l'ha già fatto
  const data = sheet.getDataRange().getValues();
  let migrated = 0;
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const col3 = String(row[2] || ""); // colonna C, indice 0-based 2
    const looksLikeOldAddressColumn = col3.toLowerCase().indexOf("0x") === 0;
    if (!looksLikeOldAddressColumn) continue; // già nel formato nuovo, o riga vuota
    const periodType = row[0], periodKey = row[1], address = row[2];
    const username = row[3], totalItems = row[4], recordedAt = row[5];
    const newRow = [periodType, periodKey, "totalItems", address, username, totalItems, totalItems, recordedAt];
    sheet.getRange(i + 1, 1, 1, newRow.length).setValues([newRow]);
    migrated++;
  }
  Logger.log("migrateLegacyPeriodWinnersRows_: " + migrated + " riga/e migrata/e.");
}

function getGrowthBaselineSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(GROWTH_BASELINE_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(GROWTH_BASELINE_SHEET_NAME);
    sheet.appendRow(GROWTH_BASELINE_COLUMNS);
    return sheet;
  }
  ensureSheetColumns_(sheet, GROWTH_BASELINE_COLUMNS);
  return sheet;
}

// NUOVO (01/09/2026) — vedi sezione "FASE 6 — CONDIVISIONI SOCIAL: LOG"
// più sotto per il dettaglio. Stesso identico pattern di
// getPeriodWinnersSheet_/getGrowthBaselineSheet_ sopra: crea il tab se non
// esiste ancora, altrimenti si limita ad assicurarsi che le colonne ci
// siano tutte (mai un reset del contenuto esistente).
function getGalleriesSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(GALLERIES_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(GALLERIES_SHEET_NAME);
    sheet.appendRow(GALLERIES_COLUMNS);
    return sheet;
  }
  ensureSheetColumns_(sheet, GALLERIES_COLUMNS);
  return sheet;
}

// Salva (upsert per wallet) o ritira una galleria. Controlli minimi: il link
// deve essere un link alla galleria 3D di QUEL wallet, i testi vengono
// accorciati, la copertina deve essere un indirizzo https.
function handleGalleryAction_(address, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getGalleriesSheet_();
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const addrCol = headers.indexOf("address");
    let rowIndex = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][addrCol]).trim().toLowerCase() === address) { rowIndex = i + 1; break; }
    }
    const publish = payload.galleryAction === "publish";
    const url = String(payload.url || "");
    if (publish && (url.indexOf("gallery3d.html?") === -1 || url.toLowerCase().indexOf("w=" + address) === -1)) {
      return jsonOutput_({ ok: false, error: "invalid gallery link" });
    }
    const cover = String(payload.cover || "");
    const values = {
      address: address,
      curator: String(payload.curator || "").slice(0, 24),
      url: url.slice(0, 4000),
      cover: /^https:\/\//.test(cover) ? cover.slice(0, 500) : "",
      works: Math.max(0, Math.min(999, Number(payload.works) || 0)),
      rooms: Math.max(0, Math.min(99, Number(payload.rooms) || 0)),
      style: String(payload.style || "").slice(0, 20),
      published: publish,
      updatedAt: new Date().toISOString(),
    };
    const rowValues = headers.map((h, c) => {
      if (!publish && rowIndex !== -1 && h !== "published" && h !== "updatedAt") return data[rowIndex - 1][c]; // ritiro: tiene il resto
      return Object.prototype.hasOwnProperty.call(values, h) ? values[h] : (rowIndex !== -1 ? data[rowIndex - 1][c] : "");
    });
    if (rowIndex === -1) { if (publish) sheet.appendRow(rowValues); }
    else sheet.getRange(rowIndex, 1, 1, rowValues.length).setValues([rowValues]);
    return jsonOutput_({ ok: true, published: publish });
  } finally {
    lock.releaseLock();
  }
}

function handleEventAction_(payload) {
  if (!EVENT_ADMIN_KEY || String(payload.adminKey || "") !== EVENT_ADMIN_KEY) {
    return jsonOutput_({ ok: false, error: "wrong key" });
  }
  if (payload.eventAction === "check") return jsonOutput_({ ok: true });
 if (payload.eventAction === "stats") {
      const st = eventStats_(), g = guestbookEntries_(payload.address);
      st.signed = g.all.length; st.signedFirstDay = g.firstDay.length; st.likes = eventLikesTotal_();
      return jsonOutput_(st);
    }
    if (payload.eventAction === "comments") {
      const g = guestbookEntries_(payload.address);
      return jsonOutput_({ ok: true, comments: g.all.filter((e) => e.comment).reverse().slice(0, 200) });
    }
    if (payload.eventAction === "draw") return jsonOutput_(eventDraw_(payload));
  const c = payload.config || {};
  const clean = {
    active: !!c.active,
    title: String(c.title || "").slice(0, 80),
    subtitle: String(c.subtitle || "").slice(0, 3000),   // presentation text: descriptions, reviews…
    opensAt: String(c.opensAt || "").slice(0, 40),
    closesAt: String(c.closesAt || "").slice(0, 40),
    layout: ["single", "mix", "alternate"].indexOf(c.layout) !== -1 ? c.layout : "single",
    texts: (Array.isArray(c.texts) ? c.texts : []).map((t) => String(t).slice(0, 160)).filter((t) => t.trim()).slice(0, 10),
    music: (Array.isArray(c.music) ? c.music : []).map(String).filter((f) => /^[\w.-]+\.mp3$/i.test(f)).slice(0, 3),
    works: (Array.isArray(c.works) ? c.works : []).slice(0, 12).map((w) => {
      const o = w && w.opensea
        ? { opensea: String(w.opensea).slice(0, 300) }
        : { image: String((w && w.image) || "").slice(0, 300), name: String((w && w.name) || "").slice(0, 80) };
      // inquadratura scelta nella pagina admin (punto di interesse e "intera"/"riempi")
      if (w && isFinite(w.fx) && isFinite(w.fy)) { o.fx = Math.min(1, Math.max(0, Number(w.fx))); o.fy = Math.min(1, Math.max(0, Number(w.fy))); }
      if (w && (w.fit === "whole" || w.fit === "fill")) o.fit = w.fit;
      return o;
    }),
    updatedAt: new Date().toISOString(),
  };
  PropertiesService.getScriptProperties().setProperty("EVENT_CONFIG", JSON.stringify(clean));
  return jsonOutput_({ ok: true, config: clean });
}

function getSocialSharesSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SOCIAL_SHARES_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SOCIAL_SHARES_SHEET_NAME);
    sheet.appendRow(SOCIAL_SHARES_COLUMNS);
    return sheet;
  }
  ensureSheetColumns_(sheet, SOCIAL_SHARES_COLUMNS);
  return sheet;
}

// NUOVO (01/09/2026) - "attenzione che non deve poter mettere lo stesso
// link più volte": senza questo controllo un utente potrebbe incollare lo
// STESSO post ripetutamente (anche in settimane/giorni diversi, quando i
// tetti si azzerano) e guadagnare punti più volte per una sola vera
// condivisione. Controllo GLOBALE (non solo per wallet): lo stesso link
// non è riutilizzabile né dallo stesso wallet né da un altro - un post su
// X ha un solo autore reale, quindi due wallet diversi che inviano lo
// stesso URL sono comunque un tentativo di aggirare il sistema, non un
// caso legittimo. Confronto case-insensitive e ignora eventuali "/" finali
// (es. ".../status/123" e ".../status/123/" contano come lo stesso link) -
// non normalizza altro (query string, mobile "x.com" vs "twitter.com",
// ecc.) per restare un controllo semplice e prevedibile; casi limite più
// sottili restano comunque intercettabili nel controllo manuale a
// campione già previsto sul tab SocialShares.
function fase6IsDuplicateShareUrl_(shareUrl) {
  const sheet = getSocialSharesSheet_();
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return false;
  const headers = data[0];
  const urlCol = headers.indexOf("url");
  if (urlCol === -1) return false;
  const normalize = (u) => String(u || "").trim().toLowerCase().replace(/\/+$/, "");
  const target = normalize(shareUrl);
  if (!target) return false;
  for (let i = 1; i < data.length; i++) {
    if (normalize(data[i][urlCol]) === target) return true;
  }
  return false;
}

function updateGrowthBaselineForAll_() {
  const sheet = getGrowthBaselineSheet_();
  const rows = readSheetRows_(getSheet_());
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const addressCol = headers.indexOf("address");
  const existingRowIndex = {};
  for (let i = 1; i < data.length; i++) {
    const addr = String(data[i][addressCol] || "").trim().toLowerCase();
    if (addr) existingRowIndex[addr] = i + 1;
  }
  rows.forEach((r) => {
    const address = String(r.address || "").toLowerCase();
    if (!address) return;
    const rowValues = [address, Number(r.totalItems) || 0, new Date().toISOString()];
    if (existingRowIndex[address]) {
      sheet.getRange(existingRowIndex[address], 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }
  });
}

function getIsoWeekKey_(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return d.getUTCFullYear() + "-W" + ("0" + weekNo).slice(-2);
}

function getMonthKey_(date) {
  return date.getUTCFullYear() + "-" + ("0" + (date.getUTCMonth() + 1)).slice(-2);
}

function findMetricLeader_(metricKey) {
  const rows = readSheetRows_(getSheet_());
  let best = null;
  rows.forEach((r) => {
    const address = String(r.address || "").toLowerCase();
    if (EXCLUDED_ADDRESSES.indexOf(address) !== -1) return;
    const value = Number(r[metricKey]) || 0;
    if (value <= 0) return;
    if (!best || value > best.value) {
      best = { address: address, username: r.username || "", totalItems: Number(r.totalItems) || 0, value: value };
    }
  });
  return best;
}

function findGrowthLeader_() {
  const rows = readSheetRows_(getSheet_());
  const baselineRows = readSheetRows_(getGrowthBaselineSheet_());
  const baselineMap = {};
  baselineRows.forEach((r) => { baselineMap[String(r.address || "").toLowerCase()] = Number(r.totalItems) || 0; });

  let best = null;
  rows.forEach((r) => {
    const address = String(r.address || "").toLowerCase();
    if (EXCLUDED_ADDRESSES.indexOf(address) !== -1) return;
    if (!Object.prototype.hasOwnProperty.call(baselineMap, address)) return;
    const current = Number(r.totalItems) || 0;
    const baseline = baselineMap[address];
    const delta = current - baseline;
    if (delta <= 0) return;
    if (!best || delta > best.value) {
      best = { address: address, username: r.username || "", totalItems: current, value: delta };
    }
  });
  return best;
}

function processPeriodClose_(periodType, periodKey) {
  const sheet = getPeriodWinnersSheet_();
  const alreadyDone = readSheetRows_(sheet).some((r) => r.periodType === periodType && r.periodKey === periodKey);
  if (alreadyDone) return;

  const winners = [];

  METRICS.forEach((m) => {
    const leader = findMetricLeader_(m.key);
    if (leader) winners.push({ metric: m.key, label: m.label, leader: leader });
  });

  const growthLeader = findGrowthLeader_();
  if (growthLeader) winners.push({ metric: "growth", label: "Most Growth", leader: growthLeader });

  winners.forEach((w) => {
    sheet.appendRow([periodType, periodKey, w.metric, w.leader.address, w.leader.username, w.leader.value, w.leader.totalItems, new Date().toISOString()]);
  });

  updateGrowthBaselineForAll_();

  if (winners.length) sendPeriodSummaryEmail_(periodType, periodKey, winners);
}

function metricValueLabel_(metric, value) {
  switch (metric) {
    case "totalItems": return `${value} NFTs`;
    case "albumPct": return `${value}% complete`;
    case "collectionsOwned": return `${value} collections`;
    case "totalBadges": return `${value} badges`;
    case "growth": return `+${value} NFTs this period`;
    default: return String(value);
  }
}
function metricEmoji_(metric) {
  switch (metric) {
    case "totalItems": return "👑";
    case "albumPct": return "📚";
    case "collectionsOwned": return "🌈";
    case "totalBadges": return "🏅";
    case "growth": return "📈";
    default: return "🏆";
  }
}

function metricColor_(metric) {
  switch (metric) {
    case "totalItems": return "#FFD8E6";
    case "growth": return "#D6F5D6";
    case "albumPct": return "#D8E6FF";
    case "collectionsOwned": return "#FFF3C4";
    case "totalBadges": return "#E8D8FF";
    default: return "#F1ECE2";
  }
}

function buildWinnersHtmlTable_(winners) {
  const rows = winners.map((w) => {
    const displayName = w.leader.username ? `${escapeHtml_(w.leader.username)} <span style="color:#8b8b90;font-size:12px;">(${w.leader.address})</span>` : w.leader.address;
    return `
      <tr style="background:${metricColor_(w.metric)};">
        <td style="padding:10px 14px;border:2px solid #1B1B1F;font-weight:700;white-space:nowrap;">${metricEmoji_(w.metric)} ${escapeHtml_(w.label)}</td>
        <td style="padding:10px 14px;border:2px solid #1B1B1F;">${displayName}</td>
        <td style="padding:10px 14px;border:2px solid #1B1B1F;font-weight:700;white-space:nowrap;">${escapeHtml_(metricValueLabel_(w.metric, w.leader.value))}</td>
      </tr>`;
  }).join("");
  return `
    <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;width:100%;max-width:560px;">
      <thead>
        <tr style="background:#1B1B1F;color:#FFF8F0;">
          <th style="padding:10px 14px;text-align:left;">Category</th>
          <th style="padding:10px 14px;text-align:left;">Winner</th>
          <th style="padding:10px 14px;text-align:left;">Result</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function escapeHtml_(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sendPeriodSummaryEmail_(periodType, periodKey, winners) {
  if (!NOTIFICATION_EMAIL) return;
  const label = periodType === "weekly" ? "Weekly" : "Monthly";
  const subject = `🏆 ${label} Winners — MetaMuseX/Dolly Collector Album (${periodKey})`;

  const bodyLines = [`${label} winners for period ${periodKey}:`, ""];
  winners.forEach((w) => {
    const displayName = w.leader.username ? `${w.leader.username} (${w.leader.address})` : w.leader.address;
    bodyLines.push(`${metricEmoji_(w.metric)} ${w.label}: ${displayName} — ${metricValueLabel_(w.metric, w.leader.value)}`);
  });
  bodyLines.push("", `Open the sheet: ${SpreadsheetApp.getActiveSpreadsheet().getUrl()}`);

  const xLines = [`🏆 ${label} shoutouts!`, ""];
  winners.forEach((w) => {
    const mention = w.leader.username ? w.leader.username : "[handle X]";
    xLines.push(`${metricEmoji_(w.metric)} ${w.label}: ${mention} — ${metricValueLabel_(w.metric, w.leader.value)}`);
  });
  xLines.push("", "Connect your wallet and see where you rank 👉 https://metamusex.github.io/Metamusex-Dolly-website/", "", "#MetaMuseX #NFT");

  bodyLines.push("", "---- Ready-to-post on X (copy/paste) ----", "", xLines.join("\n"));

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;color:#1B1B1F;">
      <h2 style="font-family:Arial,sans-serif;">🏆 ${label} Winners — ${periodKey}</h2>
      ${buildWinnersHtmlTable_(winners)}
      <p style="margin-top:18px;"><a href="${SpreadsheetApp.getActiveSpreadsheet().getUrl()}">Open the sheet →</a></p>
      <p style="margin-top:24px;font-weight:700;">---- Ready-to-post on X (copy/paste) ----</p>
      <pre style="font-family:Arial,sans-serif;white-space:pre-wrap;background:#F1ECE2;border:2px solid #1B1B1F;border-radius:10px;padding:14px;">${escapeHtml_(xLines.join("\n"))}</pre>
    </div>`;

  try {
    MailApp.sendEmail(NOTIFICATION_EMAIL, subject, bodyLines.join("\n"), { htmlBody: htmlBody });
  } catch (err) {
    console.error(`Could not send ${label} summary email:`, err);
  }
}

function testNotificationEmail() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);

  if (!NOTIFICATION_EMAIL) {
    console.log("NOTIFICATION_EMAIL è vuota: imposta un indirizzo prima di testare.");
    return;
  }
  const fakeWinners = [
    { metric: "totalItems", label: "Total NFTs", leader: { address: "0xtest1", username: "Test Wallet 1", totalItems: 42, value: 42 } },
    { metric: "growth", label: "Most Growth", leader: { address: "0xtest2", username: "Test Wallet 2", totalItems: 10, value: 4 } },
    { metric: "albumPct", label: "Most Complete Collector", leader: { address: "0xtest3", username: "Test Wallet 3", totalItems: 8, value: 95 } },
    { metric: "collectionsOwned", label: "Most Diverse Collector", leader: { address: "0xtest4", username: "Test Wallet 4", totalItems: 15, value: 6 } },
    { metric: "totalBadges", label: "Badge Hunter", leader: { address: "0xtest5", username: "Test Wallet 5", totalItems: 20, value: 12 } },
  ];
  sendPeriodSummaryEmail_("weekly", "TEST-WEEK", fakeWinners);
  console.log(`Email di test inviata a ${NOTIFICATION_EMAIL}. Controlla la casella (anche lo spam).`);
}

function localCalendarParts_(date) {
  const tz = Session.getScriptTimeZone();
  return {
    year: Number(Utilities.formatDate(date, tz, "yyyy")),
    month: Number(Utilities.formatDate(date, tz, "MM")) - 1,
    day: Number(Utilities.formatDate(date, tz, "dd")),
    weekday: Number(Utilities.formatDate(date, tz, "u")),
  };
}

function asUtcMidnight_(parts) {
  return new Date(Date.UTC(parts.year, parts.month, parts.day));
}

function checkPeriodWinners() {
  checkWeeklyWinner();
  checkMonthlyWinner();
}

function checkWeeklyWinner() {
  const now = new Date();
  const today = localCalendarParts_(now);
  if (today.weekday !== 1) return;
  const yesterday = new Date(asUtcMidnight_(today).getTime() - 86400000);
  processPeriodClose_("weekly", getIsoWeekKey_(yesterday));
}

function checkMonthlyWinner() {
  const now = new Date();
  const today = localCalendarParts_(now);
  if (today.day !== 1) return;
  const yesterday = new Date(asUtcMidnight_(today).getTime() - 86400000);
  processPeriodClose_("monthly", getMonthKey_(yesterday));
}

/* ============================================================
 * FASE 6 — "POINTS & REWARDS" (24/08/2026)
 * ============================================================
 * Due traguardi: airdrop trimestrale (4 soglie crescenti, controllate
 * circa ogni 3 mesi dal lancio) + 🏆 NFT custom (traguardo finale, una
 * tantum). Formula totale punti (invariata ovunque venga usata):
 *
 *   min(FASE6_POSSESSION_CAP, fase6PossessionPoints) + fase6ActivityPoints
 *   + fase6GamePoints
 *
 * fase6PossessionPoints è un'istantanea "pigra": lo script non ha modo di
 * ricalcolare dal vivo quante NFT possiede ogni wallet (quel calcolo vive
 * lato client, con dati OpenSea) — il client invia la sua versione più
 * recente ad ogni visita, come qualunque altro campo pass-through
 * (totalItems, ecc.), e checkFase6Airdrops usa semplicemente l'ultima
 * ricevuta. Non è mai "in tempo reale" quanto la vista che l'utente vede
 * sul sito, ma è sufficiente per un controllo trimestrale.
 * ============================================================ */

function fase6TodayKey_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
}

// NUOVO (01/09/2026) - CAUSA REALE del bug "clicco, riclicco, prendo punti
// di nuovo" segnalato dall'artista dopo aver già ridistribuito il lock:
// il lock impediva le richieste concorrenti, ma il vero problema era un
// altro, presente anche cliccando UNA VOLTA PER VOLTA, in sequenza, con
// calma. fase6LastClaimDate/fase6ShareDate vengono scritte come stringa
// "yyyy-MM-dd" (es. "2026-09-01") - ma Google Sheets, quando non trova un
// formato esplicito sulla colonna (nessuna colonna di questo file lo
// imposta), interpreta AUTOMATICAMENTE una stringa con questo aspetto
// come una data vera e propria e la converte in un oggetto Date al
// momento della scrittura. Rileggendola con getValues() torna quindi un
// vero oggetto Date JavaScript, non la stringa originale - String(quel
// Date) produce qualcosa come "Tue Sep 01 2026 00:00:00 GMT+0000...", che
// non è MAI uguale alla stringa "2026-09-01" restituita da
// fase6TodayKey_(). Risultato: il controllo "hai già reclamato oggi"
// (lastClaim === today) risultava sempre falso, quindi ogni claim veniva
// sempre accettato come se fosse il primo della giornata - stesso
// identico problema per il tetto giornaliero delle condivisioni
// (fase6ShareDate) e per l'indicazione fase6CanClaimToday/
// fase6SharesRemainingToday mostrata dal sito (ecco perché il bottone
// "si riattivava" subito, non solo perché il claim veniva riaccettato).
// Fix: invece di confrontare il valore grezzo, lo si normalizza sempre
// prima al formato "yyyy-MM-dd" - se è già un Date (il caso reale appena
// descritto) lo si riformatta con lo stesso fuso del progetto; se è già
// una stringa (es. su un foglio nuovo dove il formato colonna è ancora
// "Automatico" ma non ha ancora convertito nulla) resta invariata. Così
// il confronto funziona in entrambi i casi, indipendentemente da come
// Sheets ha scelto di memorizzare il valore.
function fase6NormalizeDateKey_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(value || "").trim();
}

// NUOVO (01/09/2026) — stessa idea di fase6TodayKey_ sopra ma per il tetto
// SETTIMANALE sulle condivisioni: riusa getIsoWeekKey_ (già in uso per i
// Weekly Champion), quindi la "settimana" qui è la settimana ISO in UTC,
// non il fuso orario locale del progetto usato invece per il giorno. È
// una scelta di coerenza con l'unica altra nozione di "settimana" già
// presente nel codice, non un requisito stretto - un cambio di fuso non
// sposta comunque il confine di più di poche ore.
function fase6CurrentWeekKey_() {
  return getIsoWeekKey_(new Date());
}

function setCell_(sheet, rowIndex, colIndex, value) {
  if (colIndex === -1) return;
  sheet.getRange(rowIndex, colIndex + 1).setValue(value);
}

// Gestisce SOLO le due azioni Fase 6 che richiedono una verifica server
// (non un semplice "ultimo che scrive vince"): claim giornaliero e
// condivisione social. Chiamata da doPost quando payload.fase6Action è
// presente, prima di qualsiasi logica di upsert generico.
// NUOVO (01/09/2026) - "ho visto che non c'è un blocco per il claim
// giornaliero, le persone possono continuare a cliccare e prenderlo":
// segnalazione corretta. Il controllo "già reclamato oggi"
// (fase6LastClaimDate) dentro handleFase6Action_inner_ sotto è corretto
// in teoria (legge lo stato, verifica, poi scrive) ma NON è al sicuro da
// richieste CONCORRENTI - due chiamate quasi simultanee (doppio click
// molto rapido prima che il bottone si disabiliti, più tab/dispositivi
// aperti sullo stesso wallet, o qualcuno che chiama l'endpoint via script
// più volte di fila) possono entrambe leggere il foglio PRIMA che l'altra
// scriva, superare entrambe il controllo "non ancora reclamato oggi" e
// accreditare punti più di una volta nello stesso giorno. Lo stesso
// identico problema riguarda anche i tetti giornaliero/settimanale delle
// condivisioni social e il controllo anti-duplicato sui link (tutti
// leggi-poi-scrivi, nessuno dei quali era protetto da un lock finora).
// Il blocco lato client (bottone disabilitato dopo il click, vedi
// collector-album-source.html) aiuta solo contro il doppio click
// accidentale nella UI - non protegge affatto da qualcuno che chiama
// l'endpoint direttamente.
// Fix: un lock a livello di intero progetto Apps Script
// (LockService.getScriptLock) che serializza TUTTE le chiamate a
// handleFase6Action_ (claim E share, di qualsiasi wallet) - non solo per
// wallet, un piccolo collo di bottiglia accettabile per il volume atteso
// (community di poche decine/centinaia di wallet, non migliaia di
// richieste al secondo), decisamente preferibile a lasciare la porta
// aperta a punti duplicati. Se il lock non si libera entro 10 secondi
// (nel volume atteso non dovrebbe mai succedere) risponde con un errore
// esplicito invece di procedere senza protezione.
function handleFase6Action_(address, payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    return jsonOutput_({ ok: false, error: "server busy, try again in a moment" });
  }
  try {
    return handleFase6Action_inner_(address, payload);
  } finally {
    // Rafforzativo (01/09/2026): forza la scrittura sul foglio PRIMA di
    // rilasciare il lock, così la prossima richiesta in coda (se ce n'è
    // una) legge sempre lo stato già aggiornato, non una versione ancora
    // in sospeso. Non è la causa del bug segnalato (quella era il
    // confronto stringa/Date sopra), ma è comunque la pratica corretta da
    // usare insieme a un lock.
    try { SpreadsheetApp.flush(); } catch (e) { /* mai visto fallire, ma non deve bloccare il rilascio del lock sotto */ }
    lock.releaseLock();
  }
}

function handleFase6Action_inner_(address, payload) {
  const sheet = getSheet_();
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const addressCol = headers.indexOf("address");
  const col = (name) => headers.indexOf(name);

  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][addressCol]).trim().toLowerCase() === address) { rowIndex = i + 1; break; }
  }
  let row;
  if (rowIndex === -1) {
    // Nessuna riga ancora per questo wallet (caso raro: il sito upserta
    // sempre un profilo base al collegamento wallet, prima che l'utente
    // possa arrivare alla pagina Fase 6) — se ne crea una minima così il
    // claim/share non falliscono silenziosamente.
    const blankRow = headers.map((h) => (h === "address" ? address : (h === "updatedAt" ? new Date().toISOString() : "")));
    sheet.appendRow(blankRow);
    rowIndex = sheet.getLastRow();
    row = blankRow;
  } else {
    row = data[rowIndex - 1];
  }
  const val = (name) => row[col(name)];

  const today = fase6TodayKey_();
  const action = payload.fase6Action;

  if (action === "claim") {
    const lastClaim = fase6NormalizeDateKey_(val("fase6LastClaimDate"));
    if (lastClaim === today) {
      return jsonOutput_({ ok: false, error: "already claimed today" });
    }
    let activityPoints = Number(val("fase6ActivityPoints")) || 0;
    let streak = Number(val("fase6Streak")) || 0;
    const yesterdayKey = Utilities.formatDate(new Date(Date.now() - 86400000), Session.getScriptTimeZone(), "yyyy-MM-dd");
    // Streak consecutivo: continua solo se l'ultimo claim è stato IERI
    // (fuso del progetto) — qualunque altro caso (mai reclamato, o un
    // giorno saltato) riparte da 1 con questo claim.
    streak = (lastClaim === yesterdayKey) ? streak + 1 : 1;
    activityPoints += FASE6_DAILY_CLAIM_POINTS;
    let streakBonusAwarded = false;
    if (streak >= FASE6_STREAK_LENGTH) {
      activityPoints += FASE6_STREAK_BONUS_POINTS;
      streak = 0; // si riparte da zero: un nuovo streak di 7 può maturare di nuovo più avanti nell'anno
      streakBonusAwarded = true;
    }
    setCell_(sheet, rowIndex, col("fase6ActivityPoints"), activityPoints);
    setCell_(sheet, rowIndex, col("fase6Streak"), streak);
    setCell_(sheet, rowIndex, col("fase6LastClaimDate"), today);
    setCell_(sheet, rowIndex, col("updatedAt"), new Date().toISOString());
    return jsonOutput_({ ok: true, activityPoints: activityPoints, streak: streak, streakBonusAwarded: streakBonusAwarded });
  }

  if (action === "share") {
    const shareUrl = String(payload.shareUrl || "").trim();
    if (!/^https:\/\/(x\.com|twitter\.com)\//i.test(shareUrl)) {
      return jsonOutput_({ ok: false, error: "invalid share link" });
    }

    // NUOVO (01/09/2026) - blocca lo stesso link riusato più volte (anche
    // da wallet diversi, vedi fase6IsDuplicateShareUrl_ sopra). Controllato
    // PRIMA dei tetti giornaliero/settimanale sotto, così un tentativo di
    // riuso non consuma la quota del giorno/settimana dell'utente.
    if (fase6IsDuplicateShareUrl_(shareUrl)) {
      return jsonOutput_({ ok: false, error: "this link has already been used" });
    }

    // Tetto giornaliero (invariato, 2/giorno) - vedi FASE6_SHARE_MAX_PER_DAY.
    const lastShareDate = fase6NormalizeDateKey_(val("fase6ShareDate"));
    let sharesToday = (lastShareDate === today) ? (Number(val("fase6ShareCountToday")) || 0) : 0;
    if (sharesToday >= FASE6_SHARE_MAX_PER_DAY) {
      return jsonOutput_({ ok: false, error: "daily share limit reached" });
    }

    // NUOVO (01/09/2026) - tetto SETTIMANALE (in punti, non condivisioni) -
    // vedi FASE6_SHARE_WEEKLY_CAP. Stessa idea del tetto giornaliero sopra:
    // se la settimana ISO salvata non è più quella corrente, i punti
    // spesi questa settimana ripartono da 0 (nuova finestra).
    const currentWeekKey = fase6CurrentWeekKey_();
    const lastShareWeekKey = String(val("fase6ShareWeekKey") || "");
    let sharePointsThisWeek = (lastShareWeekKey === currentWeekKey) ? (Number(val("fase6SharePointsThisWeek")) || 0) : 0;
    if (sharePointsThisWeek + FASE6_SHARE_POINTS > FASE6_SHARE_WEEKLY_CAP) {
      return jsonOutput_({ ok: false, error: "weekly share limit reached" });
    }

    let activityPoints = Number(val("fase6ActivityPoints")) || 0;
    activityPoints += FASE6_SHARE_POINTS;
    sharesToday += 1;
    sharePointsThisWeek += FASE6_SHARE_POINTS;
    setCell_(sheet, rowIndex, col("fase6ActivityPoints"), activityPoints);
    setCell_(sheet, rowIndex, col("fase6ShareDate"), today);
    setCell_(sheet, rowIndex, col("fase6ShareCountToday"), sharesToday);
    setCell_(sheet, rowIndex, col("fase6ShareWeekKey"), currentWeekKey);
    setCell_(sheet, rowIndex, col("fase6SharePointsThisWeek"), sharePointsThisWeek);
    setCell_(sheet, rowIndex, col("updatedAt"), new Date().toISOString());

    // NUOVO (01/09/2026) - registra il link inviato nel tab dedicato
    // SocialShares, cosa che PRIMA non succedeva mai (il link veniva
    // controllato solo nel formato e poi scartato, nonostante il piano
    // originale prevedesse questo log per permettere un controllo a
    // campione) - vedi punto 21 nelle istruzioni in cima al file. Il
    // controllo vero (il post esiste davvero?) resta manuale, fatto
    // aprendo questo tab e guardando i link, a campione, come per
    // PeriodWinners.
    const socialSharesSheet = getSocialSharesSheet_();
    const username = String(val("username") || "");
    socialSharesSheet.appendRow([address, username, today, FASE6_SHARE_POINTS, shareUrl, new Date().toISOString()]);

    return jsonOutput_({ ok: true, activityPoints: activityPoints, sharesToday: sharesToday, sharePointsThisWeek: sharePointsThisWeek });
  }

  return jsonOutput_({ ok: false, error: "unknown fase6Action" });
}

// Entry point da collegare al trigger giornaliero (vedi punto 18 nelle
// istruzioni sopra) — stesso schema di checkPeriodWinners: gira ogni
// giorno, ma ciascuna sotto-funzione si auto-limita ai soli giorni giusti.
// L'ORDINE conta: il controllo trimestrale gira PRIMA del reset annuale,
// così il 1° settembre (che è insieme l'ultimo controllo dell'anno E il
// giorno del reset) i wallet vengono comunque valutati sui punti maturati
// fino a ieri, prima che vengano azzerati per il nuovo anno.
function checkFase6Daily() {
  checkFase6Airdrops();
  checkFase6AnnualReset();
}

// Controllo trimestrale — circa ogni 3 mesi dal lancio (1° settembre
// 2026): Dic 1, Mar 1, Giu 1, Set 1. Per ogni wallet non escluso, calcola
// il totale punti e segnala all'artista (via email, UNA sola per giro)
// ogni soglia appena raggiunta e non ancora notificata in questo ciclo
// annuale — segna quelle soglie come notificate, ma NON tocca i punti: un
// wallet continua a scalare verso la soglia successiva fino al prossimo
// reset annuale.
function checkFase6Airdrops() {
  const now = new Date();
  const today = localCalendarParts_(now);
  if (today.day !== 1 || FASE6_QUARTER_MONTHS.indexOf(today.month) === -1) return;

  const sheet = getSheet_();
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const col = (name) => headers.indexOf(name);
  const addressCol = col("address");

  const newlyEligible = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const address = String(row[addressCol] || "").trim().toLowerCase();
    if (!address) continue;
    if (EXCLUDED_ADDRESSES.indexOf(address) !== -1) continue;

    const possession = Math.min(FASE6_POSSESSION_CAP, Number(row[col("fase6PossessionPoints")]) || 0);
    const activity = Number(row[col("fase6ActivityPoints")]) || 0;
    const game = Number(row[col("fase6GamePoints")]) || 0;
    const total = possession + activity + game;

    const notifiedCsv = String(row[col("fase6NotifiedRungs")] || "");
    const notified = notifiedCsv ? notifiedCsv.split(",").map((s) => s.trim()).filter(Boolean) : [];

    const newRungs = FASE6_THRESHOLDS.filter((t) => total >= t.points && notified.indexOf(String(t.rung)) === -1);
    if (newRungs.length === 0) continue;

    const allNotified = notified.concat(newRungs.map((t) => String(t.rung)));
    setCell_(sheet, i + 1, col("fase6NotifiedRungs"), allNotified.join(","));
    newlyEligible.push({ address: address, username: row[col("username")] || "", total: total, rungs: newRungs });
  }

  if (newlyEligible.length > 0) sendFase6EligibilityEmail_(newlyEligible);
}

// Reset annuale — 1° settembre (fuso del progetto), stesso anniversario
// del lancio. Azzera SOLO i contatori cumulativi Fase 6 (attività, gioco,
// streak, ultima data di claim/condivisione, soglie già notificate) — non
// tocca gameBestScore/leaderboard/badge, e MAI fase6CustomAwardedAt (una
// volta assegnato il 🏆 NFT custom resta assegnato per sempre). Guardia di
// idempotenza per wallet (fase6LastResetYear) così girare più volte lo
// stesso 1° settembre (il trigger gira ogni giorno, non solo quel giorno)
// non azzera due volte lo stesso anno.
function checkFase6AnnualReset() {
  const now = new Date();
  const today = localCalendarParts_(now);
  if (today.month !== 8 || today.day !== 1) return; // Settembre = mese indice 8 (0-based)

  const sheet = getSheet_();
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const col = (name) => headers.indexOf(name);
  const addressCol = col("address");
  const resetYearCol = col("fase6LastResetYear");

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (!String(row[addressCol] || "").trim()) continue;
    if (Number(row[resetYearCol]) === today.year) continue; // già azzerato quest'anno

    const rowIndex = i + 1;
    setCell_(sheet, rowIndex, col("fase6ActivityPoints"), 0);
    setCell_(sheet, rowIndex, col("fase6GamePoints"), 0);
    setCell_(sheet, rowIndex, col("fase6Streak"), 0);
    setCell_(sheet, rowIndex, col("fase6LastClaimDate"), "");
    setCell_(sheet, rowIndex, col("fase6ShareDate"), "");
    setCell_(sheet, rowIndex, col("fase6ShareCountToday"), 0);
    setCell_(sheet, rowIndex, col("fase6ShareWeekKey"), ""); // NUOVO (01/09/2026)
    setCell_(sheet, rowIndex, col("fase6SharePointsThisWeek"), 0); // NUOVO (01/09/2026)
    setCell_(sheet, rowIndex, col("fase6NotifiedRungs"), "");
    setCell_(sheet, rowIndex, col("fase6LastResetYear"), today.year);
    // fase6CustomAwardedAt volutamente NON toccato qui — permanente per design.
  }
}

// Riusa lo stile/gli helper già esistenti per l'email dei vincitori di
// periodo (escapeHtml_, la stessa impaginazione a tabella) — qui però
// l'elenco non ha "un vincitore per categoria" ma "N wallet, ciascuno con
// una o più soglie appena raggiunte", quindi una tabella dedicata invece
// di riusare buildWinnersHtmlTable_ (che si aspetta un vincitore singolo
// per riga/metrica).
function sendFase6EligibilityEmail_(entries) {
  if (!NOTIFICATION_EMAIL) return;
  const subject = `💰 Fase 6 — new airdrop/custom NFT eligibility (${entries.length} wallet${entries.length === 1 ? "" : "s"})`;

  const rows = entries.map((e) => {
    const displayName = e.username ? `${escapeHtml_(e.username)} <span style="color:#8b8b90;font-size:12px;">(${e.address})</span>` : e.address;
    const rungLabels = e.rungs.map((t) => escapeHtml_(t.label)).join(", ");
    return `
      <tr style="background:#FFF3C4;">
        <td style="padding:10px 14px;border:2px solid #1B1B1F;">${displayName}</td>
        <td style="padding:10px 14px;border:2px solid #1B1B1F;font-weight:700;">${rungLabels}</td>
        <td style="padding:10px 14px;border:2px solid #1B1B1F;">${e.total} pt</td>
      </tr>`;
  }).join("");

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;color:#1B1B1F;">
      <h2 style="font-family:Arial,sans-serif;">💰 Fase 6 — Points & Rewards eligibility</h2>
      <p>The following wallets have newly crossed one or more reward thresholds this quarter. Redemption is manual — send the corresponding airdrop NFT (or the 🏆 custom NFT) to each address, then mark it done however you already track distribution.</p>
      <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;width:100%;max-width:640px;">
        <thead>
          <tr style="background:#1B1B1F;color:#FFF8F0;">
            <th style="padding:10px 14px;text-align:left;">Wallet</th>
            <th style="padding:10px 14px;text-align:left;">Newly eligible for</th>
            <th style="padding:10px 14px;text-align:left;">Total points</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="margin-top:18px;"><a href="${SpreadsheetApp.getActiveSpreadsheet().getUrl()}">Open the sheet →</a></p>
    </div>`;

  const textLines = entries.map((e) => `${e.username || e.address}: ${e.rungs.map((t) => t.label).join(", ")} (${e.total}pt)`);

  try {
    MailApp.sendEmail(NOTIFICATION_EMAIL, subject, textLines.join("\n"), { htmlBody: htmlBody });
  } catch (err) {
    console.error("Could not send Fase 6 eligibility email:", err);
  }
}

// =====================================================================
// NUOVO (07/10/2026) - Galleria 3D: contatore dei visitatori della mostra
// Ogni browser conta UNA volta per mostra: "view" = ha aperto la mostra,
// "play" = ha fatto partire lo spettacolo. Nessun dato personale: solo
// un codice casuale del browser. I numeri li vede solo l'artista (admin).
// =====================================================================
const EVENT_VISITS_SHEET_NAME = "EventVisits";
// Google Sheets may turn the saved time into a date: always read it back as text
function isoTime_(v) { return v instanceof Date ? v.toISOString() : String(v || ""); }
 
function getEventVisitsSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(EVENT_VISITS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(EVENT_VISITS_SHEET_NAME);
    sheet.appendRow(["time", "event", "visitor", "kind"]);
  }
  return sheet;
}
 
function handleEventVisit_(payload) {
  const v = payload.eventVisit || {};
  const visitor = String(v.visitor || "").replace(/[^\w-]/g, "").slice(0, 40);
  const kind = v.kind === "play" ? "play" : "view";
  const raw = PropertiesService.getScriptProperties().getProperty("EVENT_CONFIG");
  const cfg = raw ? JSON.parse(raw) : {};
  if (!visitor || !cfg || !cfg.title) return jsonOutput_({ ok: false });
  getEventVisitsSheet_().appendRow([new Date().toISOString(), String(cfg.title).slice(0, 80), visitor, kind]);
  return jsonOutput_({ ok: true });
}
 
function eventStats_() {
  const raw = PropertiesService.getScriptProperties().getProperty("EVENT_CONFIG");
  const cfg = raw ? JSON.parse(raw) : {};
  const title = String((cfg && cfg.title) || "");
  const rows = getEventVisitsSheet_().getDataRange().getValues().slice(1).filter((r) => String(r[1]) === title);
  const today = new Date().toISOString().slice(0, 10);
  const views = new Set(), plays = new Set(), todayViews = new Set(), byDay = {};
  rows.forEach((r) => {
    const t = isoTime_(r[0]), who = String(r[2]), day = t.slice(0, 10);
    if (String(r[3]) === "play") { plays.add(who); return; }
    views.add(who);
    if (day === today) todayViews.add(who);
    byDay[day] = (byDay[day] || 0) + 1;
  });
  return { ok: true, event: title, visitors: views.size, watched: plays.size, today: todayViews.size, byDay: byDay };
}
 
// =====================================================================
// NUOVO (08/10/2026) - Galleria 3D: libro delle firme della mostra + estrazione
// Chi ha visto la mostra lascia il wallet (e un nome X/Discord facoltativo).
// Una firma per wallet per mostra. L'estrazione (solo dall'admin, con la
// parola segreta) sceglie a caso tra chi ha firmato nelle prime 24 ore.
// =====================================================================
const EVENT_GUESTBOOK_SHEET_NAME = "EventGuestbook";
 
function getEventGuestbookSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(EVENT_GUESTBOOK_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(EVENT_GUESTBOOK_SHEET_NAME);
    sheet.appendRow(["time", "event", "wallet", "name", "comment"]);
  }
  return sheet;
}
 
function currentEventConfig_() {
  const raw = PropertiesService.getScriptProperties().getProperty("EVENT_CONFIG");
  return raw ? JSON.parse(raw) : {};
}
 
function handleEventSign_(payload) {
  const s = payload.eventSign || {};
  const wallet = String(s.wallet || "").trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) return jsonOutput_({ ok: false, error: "bad wallet" });
  const name = String(s.name || "").trim().slice(0, 40);
  const comment = String(s.comment || "").trim().slice(0, 280);
  const cfg = currentEventConfig_();
  const now = Date.now();
  const opens = Date.parse(cfg.opensAt || "") || 0, closes = Date.parse(cfg.closesAt || "") || Infinity;
  if (!cfg.active || !cfg.title || now < opens || now >= closes) return jsonOutput_({ ok: false, error: "closed" });
  const title = String(cfg.title).slice(0, 80);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getEventGuestbookSheet_();
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][1]) === title && String(rows[i][2]).toLowerCase() === wallet) {
        // already signed: keeps the first time (for the draw), updates name and comment
        if (name) sheet.getRange(i + 1, 4).setValue(name);
        if (comment) sheet.getRange(i + 1, 5).setValue(comment);
        return jsonOutput_({ ok: true, again: true });
      }
    }
    sheet.appendRow([new Date(now).toISOString(), title, wallet, name, comment]);
    return jsonOutput_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}
 
// firme della mostra attuale; firstDay = firmate nelle prime 24 ore dall'apertura
function guestbookEntries_(excludeWallet) {
  const cfg = currentEventConfig_();
  const title = String(cfg.title || "");
  const opens = Date.parse(cfg.opensAt || "") || 0;
  const ex = String(excludeWallet || "").toLowerCase();
  const all = getEventGuestbookSheet_().getDataRange().getValues().slice(1)
    .filter((r) => String(r[1]) === title && String(r[2]).toLowerCase() !== ex)
    .map((r) => ({ time: isoTime_(r[0]), wallet: String(r[2]), name: String(r[3] || ""), comment: String(r[4] || "") }));
  const firstDay = all.filter((e) => { const t = Date.parse(e.time); return t >= opens && t < opens + 24 * 3600 * 1000; });
  return { all: all, firstDay: firstDay, opensAt: cfg.opensAt || "" };
}
 
function eventDraw_(payload) {
  const g = guestbookEntries_(payload.address);
  if (!g.firstDay.length) return { ok: true, winner: null, entries: 0 };
  const w = g.firstDay[Math.floor(Math.random() * g.firstDay.length)];
  return { ok: true, winner: w, entries: g.firstDay.length };
}
 
// cuori (like) della mostra: un totale per mostra, salvato nelle proprietà dello script
function eventLikesKey_() {
  const cfg = currentEventConfig_();
  return "EVENT_LIKES_" + String(cfg.title || "").slice(0, 60) + "_" + String(cfg.opensAt || "");
}
function eventLikesTotal_() {
  return Number(PropertiesService.getScriptProperties().getProperty(eventLikesKey_())) || 0;
}
function handleEventLike_(payload) {
  const n = Math.max(1, Math.min(30, Math.floor(Number((payload.eventLike || {}).n) || 0)));
  const cfg = currentEventConfig_();
  const now = Date.now(), opens = Date.parse(cfg.opensAt || "") || 0, closes = Date.parse(cfg.closesAt || "") || Infinity;
  if (!cfg.active || now < opens || now >= closes) return jsonOutput_({ ok: false, error: "closed" });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties(), key = eventLikesKey_();
    const total = (Number(props.getProperty(key)) || 0) + n;
    props.setProperty(key, String(total));
    return jsonOutput_({ ok: true, total: total });
  } finally {
    lock.releaseLock();
  }
}

// =====================================================================
// NUOVO (19/10/2026) - Galleria 3D: libro degli ospiti di ogni galleria
// Un leggio nelle sale: i visitatori lasciano nome e messaggio e mandano
// cuori alla galleria. Il wallet (facoltativo) non viene mai mostrato.
// =====================================================================
const GALLERY_BOOK_SHEET_NAME = "GalleryGuestbook";
 
function getGalleryBookSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(GALLERY_BOOK_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(GALLERY_BOOK_SHEET_NAME);
    sheet.appendRow(["time", "owner", "name", "message", "wallet"]);
  }
  return sheet;
}
 
function cleanOwner_(v) {
  const o = String(v || "").trim().toLowerCase();
  return /^0x[0-9a-f]{40}$/.test(o) ? o : "";
}
 
function handleGalleryBook_(payload) {
  const b = payload.galleryBook || {};
  const owner = cleanOwner_(b.owner);
  const message = String(b.message || "").trim().slice(0, 240);
  if (!owner || !message) return jsonOutput_({ ok: false, error: "missing" });
  const name = String(b.name || "").trim().slice(0, 30) || "A visitor";
  const wallet = cleanOwner_(b.wallet);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    getGalleryBookSheet_().appendRow([new Date().toISOString(), owner, name, message, wallet]);
  } finally {
    lock.releaseLock();
  }
  return jsonOutput_({ ok: true });
}
 
function galleryLikesKey_(owner) { return "GALLERY_LIKES_" + owner; }
 
function handleGalleryLike_(payload) {
  const l = payload.galleryLike || {};
  const owner = cleanOwner_(l.owner);
  if (!owner) return jsonOutput_({ ok: false });
  const n = Math.max(1, Math.min(30, Math.floor(Number(l.n) || 0)));
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties();
    const total = (Number(props.getProperty(galleryLikesKey_(owner))) || 0) + n;
    props.setProperty(galleryLikesKey_(owner), String(total));
    return jsonOutput_({ ok: true, total: total });
  } finally {
    lock.releaseLock();
  }
}
 
// pubblico: gli ultimi messaggi (senza wallet) e i cuori di una galleria
function galleryBookFor_(owner) {
  owner = cleanOwner_(owner);
  if (!owner) return { likes: 0, entries: [] };
  const rows = getGalleryBookSheet_().getDataRange().getValues().slice(1)
    .filter((r) => String(r[1]).toLowerCase() === owner)
    .map((r) => ({ time: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), name: String(r[2] || ""), message: String(r[3] || "") }));
  const likes = Number(PropertiesService.getScriptProperties().getProperty(galleryLikesKey_(owner))) || 0;
  return { likes: likes, total: rows.length, entries: rows.reverse().slice(0, 40) };
}
 