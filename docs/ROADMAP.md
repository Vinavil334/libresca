# Roadmap di Libresca

Questo file è la **fonte di verità sullo stato del progetto**. Va aggiornato alla fine di ogni task: spunta le caselle e, se un piano cambia, riscrivilo invece di aggiungere note a margine.

**Stato attuale:** fondamenta documentali pronte, decisioni iniziali prese, direzione visiva e design system scelti (D0, D1), fonti dei metadati misurate (F0.2, ADR-0008), monorepo pronto con una pagina che usa token, font e testi tradotti (F0.3), Supabase locale in Docker e progetto remoto a Francoforte con tipi generati (F0.4). CI su GitHub Actions con controlli, test RLS ed e2e (F0.5), deploy su `libresca.vercel.app` con preview per PR e Stop hook sul typecheck (F0.6). Login con Google, accesso riservato agli account attivi e shell PWA installabile (F0.7). Job giornaliero che tiene attivo Supabase (F0.8): **F0 è chiusa**. Catalogo condiviso con scrittura validata e ricerca senza accenti (F1.1). API che propone la scheda di un libro per ISBN dalle tre fonti (F1.2a) e ricerca per titolo e autore che segnala le opere già nel catalogo (F1.2b): **F1.2 è chiusa**. Prima schermata per aggiungere un libro: ricerca unica per titolo, autore o ISBN, scheda da confermare e correggere, scheda libro essenziale (F1.3a); inserimento a mano con lingua, traduttori e foto della copertina su Supabase Storage (F1.3b): **F1.3 è chiusa**. Scanner del codice a barre dalla fotocamera, con lettura da foto quando la fotocamera non va (F1.4). Copie possedute nella Tana, i primi dati personali, con "Ce l'ho" già all'aggiunta (F1.5). Letture con Dispensa, date, riletture e voto a funghetti (F1.6), poi allineate al disegno della D2 con foglio della lettura, "Finito!" e "L'hai letto?" (F1.6b). Disegnate le schermate della Tana (D2). La Tana vera e propria, con ricerca, filtri, scaffali e scheda libro completa (F1.7). Voto a quarti di funghetto (ADR-0009) e import da Goodreads a passi, con cache condivisa delle fonti aperte e revisione dei libri incerti (F1.8). Disegnate le schermate del Bosco (D3). Copertine dell'import corrette, con la ricerca delle copertine mancanti nella pagina "Tu" (F1.11). Export completo in CSV e JSON (F1.9) e copertine generate per i libri senza (F1.10). Inviti, richieste di amicizia e il Bosco (F2.1). Chi vede cosa: copie e letture per gli amici o solo per sé, con la scelta predefinita nella pagina "Tu" (F2.2). La Tana degli amici in sola lettura, con i libri in comune (F2.3). "Chi ce l'ha?" sulla scheda libro e nella ricerca (F2.4). Prestiti tra amici e verso chi non è nell'app (F2.5). Spore, i consigli diretti a un amico, con il Micelio nella barra (F2.6). Desideri con "Lo vorrei" e idee regalo senza doppioni (F2.7). Lucciole (notifiche in app) e "Cosa succede nel Bosco" (F2.8). Log delle interazioni per il Micelio (F2.9). Cancellazione effettiva dell'account (F2.10): i task di F2 sono tutti fatti, la fase si chiude con 5 amici attivi. Primi consigli del Micelio dagli amici, senza ML, con il perché (F3.1). Job notturno del Micelio in `ml/`, con ruolo database dedicato e `reco_candidates` (F3.2): si accende quando c'è il segreto `MICELIO_DATABASE_URL`. Catalogo di partenza con i libri più letti e ricerca che parte dal catalogo (F1.14). Prossimo task: **F3.3**, embedding multilingua e profili di gusto; aspetta i numeri dello spike **F1.13**; restano aperte **F1.12** (servono esempi di edizioni sbagliate) e **F1.13**; sulla traccia design, **D4**.

Dimensioni indicative dei task: **S** (una sessione), **M** (qualche sessione), **L** (da spezzare prima di iniziare).

## Schema generale

```mermaid
flowchart LR
  subgraph Design["Traccia design (chat dedicata)"]
    D0["D0 Direzione visiva"] --> D1["D1 Design system"] --> D2["D2 Schermate Tana"] --> D3["D3 Schermate Bosco"] --> D4["D4 Illustrazioni e animazioni"]
  end
  subgraph Sviluppo["Traccia sviluppo"]
    F0["F0 Fondamenta"] --> F1["F1 La Tana"] --> F2["F2 Il Bosco"] --> F3["F3 Il Micelio"] --> F4["F4 Incanto"] --> F5["F5 Apertura e mobile"]
  end
  D1 -. token e componenti .-> F1
  D2 -. schermate .-> F1
  D3 -. schermate .-> F2
  D4 -. creature .-> F4
```

| | F0 Fondamenta | F1 La Tana | F2 Il Bosco | F3 Il Micelio | F4 Incanto |
|---|---|---|---|---|---|
| **Obiettivo** | Si può costruire | Funziona per me | Funziona con gli amici | Mi consiglia bene | Fa innamorare |
| **UI** | Shell PWA | Libreria, scheda libro, scanner | Tane amici, prestiti, spore | Pagina consigli con "perché" | Creature, micro-animazioni |
| **Backend** | Repo, pacchetti condivisi, Supabase, CI, deploy | Catalogo, copie, letture, scaffali | Amicizie, permessi, feed | Tabelle consigli e feedback | Notifiche push, offline |
| **Dati** | Test fonti metadati | Import Goodreads, export | Inviti, seed amici | Embedding, dataset pubblici | Statistiche annuali |
| **Recommender** | | Raccolta segnali | Log impression, consigli sociali | Contenuto, collaborativo, ibrido | Tuning con feedback reali |

## Decisioni

| # | Tema | Decisione | Effetto sul progetto |
|---|---|---|---|
| 1 | Accesso | Su invito all'inizio, progettata per aprirsi al pubblico | L'accesso è un'impostazione, non una regola scritta nel codice |
| 2 | Piattaforma | Web app ora, app mobile in futuro | Logica in pacchetti condivisi e API riusabili fuori dal browser |
| 3 | Costi | 0 € finché resta privata, piccola spesa quando si apre | Login Google, job anti-pausa, nessun dominio né servizio email |
| 4 | Import | Goodreads | Voti e date di fine si importano; le date di inizio non sono nell'export (vedi F1.8) |
| 5 | Licenza | MIT per il codice, nome e illustrazioni riservati | Nessun conflitto con l'App Store, dipendenze permissive |
| 6 | Lingue | Italiano ora, altre lingue in futuro | Sistema di traduzione attivo da subito |
| 7 | Embedding | Modello open eseguito nel job notturno | Nessun costo per chiamata e nessun servizio esterno |
| 8 | Fonti metadati | Google Books, Open Library e SBN interrogati in parallelo, uniti campo per campo | Google Books trova i libri ma non entra nel catalogo come copia permanente; SBN dà pagine e traduttori italiani |

Dettagli in [ADR-0005](adr/0005-portabilita-mobile-e-pubblico.md), [ADR-0006](adr/0006-accesso-a-costo-zero.md), [ADR-0007](adr/0007-licenza.md) e [ADR-0008](adr/0008-cascata-fonti-metadati.md).

## F0 · Fondamenta

*Fatto quando:* una pagina con login è online in HTTPS, la CI è verde e la scelta delle fonti metadati si basa su numeri reali.

- [x] **F0.1** (S) Prendere le decisioni iniziali e aggiungere la licenza
- [x] **F0.2** (S) Spike metadati: misurata la copertura di 49 ISBN del tuo export Goodreads (35 italiani) su Open Library, Google Books e SBN; risultati e ordine delle fonti nell'ADR-0008
- [x] **F0.3** (M) Scaffold del monorepo: pnpm, Next.js, TypeScript strict, Tailwind con tema generato dai token, next-intl, ESLint e Prettier, Vitest, Playwright su mobile e desktop; pacchetti `domain` (con normalizzazione ISBN), `data`, `i18n`, `tokens`; comandi in `CLAUDE.md`
- [x] **F0.4** (S) Supabase locale e progetto remoto in regione UE (`eu-central-1`), generazione dei tipi in `packages/data`, client tipizzato, test pgTAP che blocca le tabelle senza RLS
- [x] **F0.5** (S) CI su GitHub Actions: typecheck, lint, test, test RLS; in più e2e su mobile e desktop e controllo che i tipi generati siano aggiornati
- [x] **F0.6** (S) Deploy con preview su Vercel (`libresca.vercel.app`, preview e produzione sullo stesso progetto Supabase); Stop hook di Claude Code che richiede il typecheck
- [x] **F0.7** (M) Login con Google, accesso riservato agli account attivi, shell PWA; diviso in due PR
  - [x] **F0.7a** Login con Google, `profiles` e `app_settings` con RLS, regola di accesso in `packages/domain`, `proxy.ts`, pagine di login e attesa, e2e con account finti sullo stack locale
  - [x] **F0.7b** Shell PWA: manifest dai token, icone provvisorie generate dalla topina segnaposto (`pnpm icons`), colore della barra per giorno e notte; nessun service worker, l'offline è F4.3
- [x] **F0.8** (S) Job giornaliero su GitHub Actions che tiene attivo Supabase con una vera lettura (`public.health_check()`) e, se il controllo fallisce, apre una issue

## F1 · La Tana

*Fatto quando:* la tua libreria reale è dentro, e per due settimane usi Libresca al posto di Goodreads.

- [x] **F1.1** (M) Catalogo: opere, edizioni, autori con nomi alternativi, contributori, ID esterni. Lettura per i soli account attivi; scrittura solo con `public.create_edition()`, validata prima da `validateCatalogEntry` in `packages/domain`; ricerca `public.search_works()` con `pg_trgm` e `unaccent`; letture e scrittura in `packages/data`
- [x] **F1.2** (M) API metadati in `/api/v1`: fonti in parallelo e unione per campo secondo l'ADR-0008; diviso in due PR
  - [x] **F1.2a** Ricerca per ISBN: `GET /api/v1/books/isbn/{isbn}` con cookie o Bearer, prima il catalogo e poi Open Library, Google Books e SBN in parallelo; proposta con la fonte di ogni campo, senza salvare; nuovo pacchetto `packages/metadata` con parser, unione, ritmo per fonte, cache in memoria e `proposalToCatalogEntry`; quota Google Books misurata (1.000 al giorno, 100 al minuto per utente)
  - [x] **F1.2b** Ricerca per titolo e autore: `GET /api/v1/books/search?q=` con testo libero; catalogo, Open Library e Google Books in parallelo (SBN no); risultati raggruppati per opera con le edizioni trovate; ogni candidato già nel catalogo lo segnala, certo per ID condiviso o probabile per titolo e autore, senza unire nulla da solo; testi delle fonti normalizzati in NFC
- [x] **F1.3** (M) Aggiunta libro: ricerca per titolo/autore, ISBN, inserimento manuale comodo anche con foto della copertina, perché le novità sono il punto debole delle fonti; diviso in due PR
  - [x] **F1.3a** Cercare, scegliere e confermare: `/add` con una sola casella che riconosce l'ISBN (`parseBookQuery`), risultati con le opere già nel catalogo e i candidati delle fonti, scelta dell'edizione, scheda con i campi correggibili (le correzioni hanno fonte `user`), aggancio all'opera esistente (certo per ID condiviso, con domanda per titolo e autore), autori riusati per ID Open Library, scheda libro essenziale `/books/{id}`; un ISBN sconosciuto apre la scheda vuota con il codice. Senza il disegno della D2: si usano token e componenti di D1
  - [x] **F1.3b** Inserimento da zero comodo e foto della copertina: bucket pubblico `covers` con policy e test (scrive solo un account attivo, nella propria cartella; una foto in uso non si cancella), percorso controllato anche dal catalogo; foto ridotta nel browser a JPEG di 800 px e caricata con una Server Action, `cover_source = 'upload'`; campi lingua (italiano proposto) e traduttori; la scheda libro mostra foto, lingua e traduttori. Le foto caricate e mai salvate restano orfane: le pulirà un job (F4.6)
- [x] **F1.4** (M) Scanner barcode da fotocamera, testato anche su iPhone: "Scansiona il codice a barre" in `/add`, lettore del browser dove c'è (Chrome su Android) e altrimenti il polyfill `barcode-detector` con il WASM servito da `/zxing/`; `isbnFromBarcode` distingue gli ISBN da prezzi, UPC e ISSN; "Fotografa il codice" quando la fotocamera non va; "Scansiona un altro" dopo il salvataggio; e2e con fotocamera finta su Chromium e progetto Playwright iPhone (WebKit) per aggiunta e scanner
- [x] **F1.5** (M) Copie possedute: tabella `copies` con RLS per il solo proprietario e test, prestabile sì/no, data di acquisto e note; "Ce l'ho" (già selezionato) e "Si può prestare" nella scheda di conferma; blocco "Ce l'hai" nella scheda libro con aggiunta, modifica e "Togli dalla Tana". Formato solo sull'edizione; condizioni e posizione lasciate fuori per scelta
- [x] **F1.6** (M) Letture: tabella `readings` con RLS per il solo proprietario e test, vincoli su stati, date e voto, una sola lettura aperta per libro, rilettura come riga nuova; blocco "Le tue letture" nella scheda libro con Dispensa, "Lo sto leggendo", "L'ho letto", "Lo rileggo", voto a funghetti accessibile e note; date esatte e facoltative, mai automatiche
- [x] **F1.6b** (S/M) Letture e aggiunta come nella D2 (`docs/design/SCHERMATE_TANA.md`): "Messo da parte" al posto di "abbandonato"; foglio della lettura che sale dal basso (`<dialog>` nativo, componente `Sheet`) con quattro scelte, date facoltative, funghetti da toccare (mezzo funghetto al secondo tocco, "Senza voto") ed eliminazione confermata; momento "Finito!" sul biglietto con la topina segnaposto quando una lettura aperta diventa letta; "L'hai letto?" nella scheda di conferma e nei blocchi vuoti della scheda libro ("Ce l'hai?", "L'hai letto?"); letture numerate ("Seconda lettura") e date in parole ("dal 2 al 18 marzo 2024", "inizio non segnato"). Dati e regole restano quelli di F1.6: funghetti solo su letture concluse, nessuna data automatica
- [x] **F1.7** (M) Tana e scheda libro come in `docs/design/SCHERMATE_TANA.md`; in tre fasi nella stessa PR
  - [x] **F1.7a** La Tana a `/`: chioma, "Stai leggendo", "Tutta la Tana", righe con `StatusPill` e voto, "non ce l'hai" e "Letto 2 volte"; ricerca senza accenti, chip combinabili (quelli di lettura si sommano, quelli delle copie restringono), ordine; Tana vuota e ricerca senza risultati con "Cercalo nel catalogo" (`/add?q=`); barra di navigazione (Tana, Scansiona, Tu; in alto su desktop con "Aggiungi un libro") e pagina "Tu" con "Esci". La Tana si carica tutta (`listOwnTana`, a pagine oltre il limite di PostgREST) e si filtra nel browser con `buildTana`, `matchesTana` e `sortTana` di `packages/domain`
  - [x] **F1.7b** Scheda libro: chioma bassa con "Tana", copertina sollevata con il badge del voto più recente, riquadri "Ce l'hai · 1 copia" e "Letto 2 volte · ultima a marzo 2024", pillole nelle letture, "Le tue note", "La tua copia" nelle edizioni
  - [x] **F1.7c** Scaffali: tabelle `shelves` e `shelf_items` con RLS per il solo proprietario e test; pagina "Scaffali" con "Nuovo scaffale", griglia di uno scaffale con "6 su 9 · solo Dispensa", rinomina ed eliminazione confermata; "Sui tuoi scaffali" nella scheda libro; vista Elenco/Griglia, griglia di partenza su desktop e negli scaffali
- [x] **F1.8** (L) Import Goodreads, in quattro fasi nella stessa PR
  - [x] Voto a quarti di funghetto: `readings.rating_quarter` (1-20) al posto di `rating_half`, voti esistenti raddoppiati, funghetti riempiti a quarti e un quarto in meno a ogni tocco ([ADR-0009](adr/0009-voto-a-quarti-di-funghetto.md))
  - [x] **F1.8a** Parser dell'export in `packages/domain`, per nome di colonna, verificato sull'intestazione di un export reale: ISBN ripuliti, voti × 4, `Date Read` come data di fine e mai `Date Added`, riletture senza date inventate, scaffali esclusivi "non finito" come "Messo da parte"
  - [x] **F1.8b** Import a passi guidati dal browser (`/import`, `POST /api/v1/imports` e `/step`): tabelle `import_jobs` e `import_rows` con RLS e test, cache condivisa di Open Library e SBN su Postgres (`private.metadata_cache`), Google Books solo per i buchi con un tetto di 300 chiamate al giorno per import, e i dati dell'export quando nessuna fonte conosce il libro. Ogni libro letto diventa una copia; letture, copie e scaffali non si duplicano rilanciando l'import
  - [x] **F1.8c** Revisione dei libri senza ISBN trovati solo in modo approssimativo: "È questo", "Nessuno: usa i dati di Goodreads", "Lascialo fuori". Le date di inizio si aggiungono dalla scheda del libro
- [x] **F1.9** (S) Export completo CSV/JSON: "I tuoi dati" nella pagina "Tu" scarica `GET /api/v1/export?format=csv|json`. Il JSON (`libresca-export`, versione 1) è la copia completa raggruppata per libro: opera, edizioni, copie, letture con voto in funghetti, scaffali, anche i dati `private`. Il CSV ha una riga per libro con le colonne dell'export Goodreads, per portarlo in altre app, più colonne `Libresca …` (voto in quarti, tutte le letture, titolo originale, traduttori); i campi che iniziano con `=`, `+`, `-` o `@` sono neutralizzati perché il catalogo è condiviso. Logica in `packages/domain/src/export.ts`, letture in `packages/data/src/export.ts`
- [x] **F1.11** (S) Copertine dell'import: Google Books si chiede anche quando le fonti aperte trovano il libro ma non la copertina (SBN non ne ha, Open Library ha poche edizioni italiane), non solo quando non trovano nulla; "Copertine mancanti" nella pagina "Tu" (`POST /api/v1/covers/fill`, a passi) cerca la copertina dei libri della Tana che non ce l'hanno e la salva con `fill_edition_cover`, che non sostituisce mai una copertina o una foto
- [ ] **F1.12** (M) Ricerca per titolo che raggruppa meglio: titoli normalizzati (senza "Ediz. …" e sottotitoli) per unire i risultati di Google Books; aggancio a Open Library anche per autore e titolo, non solo per ISBN; "Altre edizioni" caricate su richiesta. Prima, capire le edizioni sbagliate dagli esempi dell'utente
- [ ] **F1.13** (M) Spike "ponte verso l'opera originale" per le traduzioni: titolo originale, lingua, anno di prima uscita, trama e generi presi dall'opera originale (Open Library per autore e titolo, titolo originale da SBN, Wikidata, Inventaire, thingISBN se attivo). Solo dati aggregati dall'export, poi ADR
- [x] **F1.14** (M) Catalogo di partenza e ricerca che parte dal catalogo ([ADR-0010](adr/0010-catalogo-di-partenza.md))
  - [x] **F1.14a** Prima il catalogo: `/add` chiede `GET /api/v1/books/search?q=&scope=catalog`, mostra subito quello che c'è e interroga Open Library e Google Books solo se non basta (`catalogAnswers`) o con "Cerca altrove"; `search_works` trova titolo e autore insieme, usa gli indici anche con decine di migliaia di libri e a parità mette prima i più conosciuti; copertine nei risultati del catalogo; edizioni italiane per prime nella scheda libro
  - [x] **F1.14b** I libri più letti dai dump di Open Library, con una quota per quelli con un'edizione italiana (`tools/catalog_seed/`, workflow "Starter catalog"): circa 28.500 opere, di cui 10.600 con un'edizione italiana, dal dump del 30 novembre 2026. Il catalogo di partenza occupa circa 83 MB e il caricamento si ferma se l'intero database arriva a 250 MB
- [ ] **F1.15** (M) Le edizioni italiane prima di quelle straniere ([ADR-0010](adr/0010-catalogo-di-partenza.md))
  - [x] **F1.15a** Ricerca: a parità di pertinenza, prima le opere con un'edizione nella lingua del profilo; un libro del catalogo solo in un'altra lingua non basta a rispondere, quindi si chiede anche alle fonti; SBN nella ricerca per titolo, che trova le traduzioni; l'edizione italiana per prima tra quelle trovate
  - [ ] **F1.15b** Edizioni italiane mancanti dei libri più famosi del catalogo di partenza, da SBN (`tools/catalog_seed/italian.py`, workflow "Italian editions"): programma pronto, da eseguire online. Le novità che SBN non ha ancora catalogato passano dalle fonti della ricerca
- [x] **F1.10** (S) Copertina generata definitiva per i libri senza immagine, sul disegno della D2: tono stabile dal titolo, cappello di fungo al centro (color miele sul fondo rosso), terra in ombra, titolo in Fraunces in basso e autore in maiuscoletto da 80 px. Il testo scala con la copertina (container query, nuovi stili `type-cover` e `type-cover-author`); elenco a 48 px; se l'immagine di una fonte non si carica torna la copertina generata

## F2 · Il Bosco

*Fatto quando:* almeno 5 amici hanno una Tana attiva e tutte le tabelle hanno test RLS.

- [x] **F2.1** (M) Attivazione tramite invito, richieste di amicizia, profilo; l'invito dura 7 giorni e rende subito amici, come in `docs/design/SCHERMATE_BOSCO.md`. Tabelle `friendships` (una riga per coppia, `pending` o `accepted`) e `invites` con RLS e test; si scrivono solo con le funzioni `create_invite`, `redeem_invite`, `request_friendship`, `answer_friendship` e `remove_friendship`; `invite_preview` per la pagina dell'invito prima del login; `search_profiles` per "Cerca qualcuno" per nome o @nome, senza accenti. Amici e richieste in attesa leggono il profilo l'uno dell'altro (`private.are_friends`, `private.are_linked`). Pagine `/invite/{codice}` (aperta anche a chi non ha fatto l'accesso o aspetta; il codice resta in un cookie durante il giro con Google) e `/friends` ("Il Bosco": Chi bussa, inviti con "Copia il link", Cerca qualcuno, richieste in attesa, amici con "Togli dal Bosco"); Bosco nella barra; @nome nella pagina "Tu". Il feed, i prestiti e le Tane degli amici arrivano con F2.3-F2.8; "amici in comune" e il numero di libri accanto agli amici con F2.2
- [x] **F2.2** (M) Visibilità per copia e lettura, suite di test RLS sugli scenari tra amici. Sul profilo `default_visibility` (amici o solo tu, mai `public` prima dell'apertura) e `helps_friend_recommendations`; copie e letture nuove prendono la scelta del profilo. Una copia `private` non si presta (vincolo e dominio). Gli amici attivi leggono copie e letture `friends` con le funzioni `friend_copies()` (senza le note) e `friend_readings()`: le policy delle tabelle restano del solo proprietario, così le query della propria Tana non si mescolano a quelle degli amici. "Chi la vede?" nella copia e nel foglio della lettura, "Chi vede cosa" nella pagina "Tu", numero di libri accanto agli amici nel Bosco. "Amici in comune" passa a F2.3; l'interruttore dei consigli lo userà il Micelio (F3)
- [x] **F2.3** (S) Tana degli amici in sola lettura, con i libri in comune. `/friends/{id}`: "La Tana di …" con il numero di libri e da quando siete amici, "N libri li avete letti tutti e due", ricerca, chip (Si può prestare, Non ce l'hai, Letti, In lettura), "ce l'hai anche tu" accanto all'autore; chi non è amico trova una pagina inesistente. Dal Bosco il nome dell'amico apre la sua Tana; "N amici in comune" in "Chi bussa" con `mutual_friend_counts()`. "I suoi desideri" arriva con la tabella `wishes` in F2.7
- [x] **F2.4** (S) "Chi ce l'ha?" su scheda libro e ricerca: il blocco "Nel tuo Bosco" della D3. Sulla scheda libro, prima di "Ce l'hai?" se il libro non è nella tua Tana e dopo le letture se c'è: in evidenza il primo amico che può prestarlo, poi chi ce l'ha, chi lo legge o l'ha letto con il voto e la prima riga delle note; il nome apre la sua Tana. Nella ricerca di `/add`, "Nel tuo Bosco: …" sotto le opere del catalogo (`bosco` nella risposta di `/api/v1/books/search`). "Chiedilo a…" arriva con i prestiti (F2.5), "chi lo desidera" e "Lo vorrei" con F2.7
- [x] **F2.5** (M) Prestiti: richiesta, accettazione, consegna, promemoria, restituzione; anche verso chi non è nell'app. Tabella `loans` (`requested`, `accepted`, `lent`, `returned`, `declined`) leggibile da chi presta e da chi riceve, scritta solo con `request_loan`, `withdraw_loan_request`, `answer_loan`, `hand_over_loan`, `lend_copy`, `return_loan`, `remind_loan`; `list_loans` dà libro e nome dell'altro; `friend_copies()` dice se una copia è in viaggio, mai con chi. Una copia viaggia verso una persona alla volta. Pagina `/loans` ("Li hai prestati / Te li hanno prestati", "Bussano alla tana", "Da consegnare", biglietti "In viaggio", "Con calma" calcolato, "Tornati a casa"), "Chiedilo a…" nel blocco "Nel tuo Bosco", "Prestalo a qualcuno" e "È tornato" sulla copia, richieste e riepilogo nel Bosco. Finché non ci sono le lucciole (F2.8) richieste e "Ricordalo a…" si vedono in Prestiti; il promemoria automatico dei prestiti lunghi arriva con le lucciole
- [x] **F2.6** (M) Spore: consigli diretti con nota e stato (ricevuta, in Dispensa, letta, grazie), più "Non fa per me" che chi la manda non vede. Tabella `spores` leggibile solo da chi la riceve, scritta solo con `send_spores` (una riga per amico, mai a chi non è amico) e `answer_spore`; `list_spores` dà anche le mandate, con "Non fa per me" mostrato come ricevuta. Mettere il libro in Dispensa o finirlo fa avanzare la spora (trigger su `readings`). "Manda una spora" sulla scheda libro con "l'ha già letto", "lo sta leggendo", "ce l'ha"; il biglietto della spora ricevuta sulla scheda libro, con il voto di chi la manda e "Chiedilo a…"; pagina `/spores` (Ricevute: Nuove, In Dispensa, Lette, "Hai finito «…»" con "Di' grazie"; Mandate con i passi e il grazie). Il Micelio entra nella barra e per ora apre le spore; le spore in cima ai consigli arrivano con F3.7, "Era una spora di…" nel momento "Finito!" e le lucciole con F2.8
- [x] **F2.7** (S) Lista dei desideri e "idee regalo" per un amico. Tabella `wishes` (nota, `priority` 1 per "ci tiene molto", visibilità come copie e letture) del solo proprietario; gli amici leggono i desideri `friends` con `friend_wishes()`. Una copia del libro esaudisce il desiderio (trigger su `copies`). "Lo vorrei" accanto a "Ce l'ho" sulla scheda libro, chip "Desideri" nella Tana (anche su telefono), "Lo desidera · un'idea per un regalo" in "Nel tuo Bosco", "La sua Tana / I suoi desideri" e "Idee regalo" nella Tana dell'amico, pagina `/friends/{id}/gifts` "Un regalo per…" senza i libri che l'amico ha o ha letto tra quelli che mostra. "Potrebbe piacerle" arriva con il Micelio (F3.7); desideri, spore e prestiti non sono ancora nell'export (F1.9)
- [x] **F2.8** (M) Feed del Bosco e notifiche in app; quelle email richiedono un servizio SMTP e aspettano la F5. Tabella `notifications` (le lucciole) letta solo da chi la riceve e scritta solo da trigger su `friendships`, `loans` e `spores`: richiesta d'amicizia, sì, ingresso con invito, richiesta di prestito, sì, prestito segnato, "Ricordalo a…", spora, grazie; "Non ora" e "Non fa per me" non accendono nulla e una richiesta ritirata spegne la sua. `list_notifications()` accende una volta la lucciola "Con calma" per chi presta (`loans.calm_notified_at`), `mark_notifications_seen()`, `count_new_notifications()`. Pagina `/notifications` ("Lucciole": Nuove con "Rispondi"/"Apri", Prima, "Segna come viste"), lucciola sulla scheda Bosco della barra e nel Bosco. Il feed non è una tabella `activity`: `bosco_feed()` legge le letture che gli amici mostrano adesso (cominciato, finito con il voto, in Dispensa; mai "messo da parte"), così una lettura resa privata sparisce anche dal feed. Lucciola sull'avatar di chi ha novità e tema notte con la D4
- [x] **F2.9** (S) Log delle interazioni per il recommender: impression, salvataggi, scarti. Tabella `reco_events` (`shown`, `opened`, `saved`, `dismissed`, `started`, `finished`; superfici `micelio`, `spore`, `bosco_feed`, `bosco_book`, `friend_tana`, `gifts`, `search`) che cresce soltanto: ognuno legge i propri eventi e l'app scrive solo `shown` e `opened`. Dispensa, inizio e fine di una lettura li scrive un trigger su `readings`, "Mettilo in Dispensa" e "Non fa per me" uno su `spores`. I link dal feed, dalla Tana e dai desideri di un amico, dalle idee regalo, dalle spore e dalla ricerca portano `?from=` e la scheda libro registra l'apertura dopo la risposta (`after`); idee regalo e spore nuove registrano cosa è stato mostrato. Il log non è ancora nell'export (F1.9)
- [x] **F2.10** (S) Cancellazione effettiva dell'account e dei relativi dati. `delete_own_account()` cancella l'utente di Auth e a cascata profilo, Tana, letture, scaffali, desideri, import, amicizie, inviti, spore, lucciole e log; il catalogo resta con `created_by` vuoto, come le foto delle copertine usate da un'edizione. Un libro prestato a chi se ne va resta nei Prestiti di chi l'ha prestato, sotto il nome che aveva, come un prestito fuori dall'app; le richieste ancora aperte spariscono. Nella pagina "Tu", sezione "Account" con "Esci" ed "Elimina l'account", confermato su un biglietto che ricorda di scaricare prima i dati; poi la pagina d'accesso saluta. Tutti i task di F2 sono fatti: la fase si chiude quando almeno 5 amici hanno una Tana attiva

## F3 · Il Micelio

*Fatto quando:* il modello batte le baseline offline e gli amici salvano davvero i consigli. Dettagli in `docs/RECOMMENDER.md`.

- [x] **F3.1** (S) Livello M0: consigli sociali, senza ML, con spiegazioni. `socialRecommendations` in `packages/domain/src/micelio.ts` (`m0-social-1`): voti in residui con media e generosità di ciascuno ridotte verso il prior, affinità tra te e ogni amico dal coseno dei residui sui libri in comune ridotto quando sono pochi, punteggio come media pesata dei residui degli amici con shrinkage, piccola spinta per ciò che si può prestare o è già in Dispensa. Entra solo un libro che almeno un amico ha amato (da 3,5 funghetti e sopra la sua abitudine); fuori ciò che hai letto, stai leggendo o hai messo da parte, le spore ricevute e ciò che hai scartato. Motivi strutturati, al massimo tre: chi l'ha amato ("che ha gusti simili ai tuoi" da affinità 0,3), quanti altri, chi può prestarlo, "È già nella tua Dispensa". Solo dati che gli amici mostrano e solo da chi ha acceso "I miei libri aiutano i consigli agli amici". Per ora si calcola a ogni visita in `getMicelio` (nessuna tabella): `reco_candidates` e il job notturno arrivano con F3.2. Pagina `/micelio` con "Spore per te" in cima, "Dal Micelio" con "Perché te lo consigliamo" e il Micelio vuoto; la barra apre il Micelio; `shown` registrato con `model_version`. Modalità, "Non mi interessa" e Fungo raro con F3.7
- [x] **F3.2** (M) Ambiente `ml/`, job notturno, ruolo database dedicato, tabelle consigli. `ml/` con uv, pytest e `pg8000` (BSD); `micelio/m0.py` traduce M0 e passa gli stessi casi condivisi della versione TypeScript; `micelio/job.py` calcola la lista di ogni account attivo, usando i dati privati di una persona solo per la sua lista, e la scrive con `micelio.replace_candidates`; i log hanno solo conteggi. Tabella `reco_candidates` letta solo dal proprietario; ruolo `micelio_worker` senza accesso alle tabelle, solo alle funzioni dello schema `micelio`. Workflow `micelio.yml` ogni notte alle 2:41 UTC, spento finché non c'è il segreto `MICELIO_DATABASE_URL` (passi in `docs/ARCHITECTURE.md`); la CI fa girare i test di `ml/` e il job sullo schema locale. Il Micelio mostra la lista della notte ricontrollata con i fatti di oggi ("cresciuti stanotte"), altrimenti calcola M0 al momento
- [ ] **F3.3** (M) Livello M1: embedding multilingua e profili di gusto
- [ ] **F3.4** (M) Harness di valutazione offline con baseline
- [ ] **F3.5** (M) Livello M2: prior collaborativo da dataset pubblico, dopo verifica della licenza
- [ ] **F3.6** (M) Livello M3: ranking ibrido, diversificazione, esplorazione
- [ ] **F3.7** (M) Pagina consigli con "perché", "non mi interessa" e modalità regalo, come in `docs/design/SCHERMATE_BOSCO.md`

## F4 · Incanto

*Fatto quando:* gli amici fanno vedere l'app ad altri senza che glielo chieda.

- [ ] **F4.1** (L) Integrare creature, illustrazioni e animazioni della D4
- [ ] **F4.2** (M) Statistiche e riepilogo annuale
- [ ] **F4.3** (M) Modalità offline per consultare la Tana in libreria
- [ ] **F4.4** (S) Notifiche push
- [ ] **F4.5** (M) Audit di accessibilità e prestazioni su telefoni economici
- [ ] **F4.6** (S) Job di pulizia delle foto di copertina caricate e mai usate da un'edizione, più vecchie di un giorno

## F5 · Apertura e app mobile

Si valuta solo dopo un uso reale. Le due strade sono indipendenti. Qui i piccoli costi sono previsti.

### App mobile

- [ ] **F5.1** (L) `apps/mobile` in Expo, riusando `domain`, `data`, `i18n` e `tokens`
- [ ] **F5.2** (M) Scanner nativo, sessione sicura sul dispositivo, deep link
- [ ] **F5.3** (S) Requisiti App Store: alternativa di login equivalente a Google, cancellazione account dall'app, segnalazione e blocco degli utenti

### Apertura al pubblico

- [ ] **F5.4** (M) Blocco utenti, segnalazioni, moderazione di recensioni e modifiche al catalogo (oggi ogni account attivo corregge le schede con `update_work` e `update_edition`, senza revisione)
- [ ] **F5.5** (S) Termini d'uso e informativa privacy, con revisione legale
- [ ] **F5.6** (M) Dominio e SMTP: email transazionali, login via email, notifiche
- [ ] **F5.7** (M) Passaggio a Supabase Pro; Vercel Pro in caso di entrate o pubblicità
- [ ] **F5.8** (M) Allargare il catalogo di partenza (F1.14) con i dump di Open Library, per reggere il traffico
- [ ] **F5.9** (M) Test di carico su policy RLS e job del recommender
- [ ] **F5.10** (S) Impostare `signup_mode` su `open`

### Altre lingue

- [ ] **F5.11** (M) Selettore lingua, traduzione dei testi e adattamento del vocabolario del sottobosco

### Idee da rivalutare

- Club di lettura tra amici
- Tag di mood e ritmo arricchiti da LLM
- Federazione con ActivityPub

## Traccia design

Si lavora nella chat di design del progetto Claude, a partire da `docs/design/DESIGN_BRIEF.md`.

- [x] **D0** Direzione visiva: scelta la direzione D "Sottobosco" tra quattro proposte (Erbario, Lanterna, Linoleum, Sottobosco), con giorno e notte su cinque schermate. Logo e mascotte definitiva passano alla D4
- [x] **D1** Design system: token in `packages/tokens/tokens.json` con CSS generato e test, regole in `docs/design/DESIGN_SYSTEM.md`, icone e motivi in `docs/design/assets/`
- [x] **D2** Schermate Tana: elenco, griglia, scaffali e desktop della Tana; scheda libro con copie e letture, foglio della lettura e libro finito; aggiunta, conferma, inserimento a mano, scanner; stati vuoti ed errori; copertine generate definitive. Decisioni e struttura in `docs/design/SCHERMATE_TANA.md`
- [x] **D3** Schermate Bosco: pagina del Bosco, Tana di un amico, "Nel tuo Bosco" sulla scheda libro, amici, invito, lucciole, Bosco vuoto; prestiti (elenco, richiesta, chiedi, presta anche fuori dal Bosco, libro in viaggio); spore (manda, ricevuta, elenco, grazie); idee regalo; Micelio con il perché, "Non mi interessa" e Micelio vuoto; Tu e visibilità. Decisioni e struttura in `docs/design/SCHERMATE_BOSCO.md`
- [ ] **D4** Set di creature, illustrazioni e animazioni; mascotte definitiva (sostituisce la topina provvisoria) e logo

F0 non dipende dal design. Da F0.3 in poi la UI usa i token di `packages/tokens`; le schermate di F1 possono partire anche se D2 è ancora in corso.

## Registro dei cambi di piano

| Data | Cambiamento | Motivo |
|---|---|---|
| 2026-11-05 | Prima versione | Avvio del progetto |
| 2026-11-05 | Scelti import Goodreads e licenza MIT; F0.2 usa gli ISBN dell'export | Decisioni dell'utente in F0.1 |
| 2026-11-05 | Accesso su invito ma apribile, API riusabili da mobile, i18n da subito, login Google, nuova F5 | Decisioni dell'utente in F0.1 |
| 2026-11-05 | Chiuse D0 e D1: direzione "Sottobosco", token e design system in repo; logo e mascotte spostati in D4 | Scelta dell'utente nella chat di design |
| 2026-11-07 | Chiusa F0.3: TypeScript 6.0 ed ESLint 9 al posto delle ultime versioni, per compatibilità dei plugin | Vincoli di typescript-eslint e `eslint-config-next` |
| 2026-11-07 | Chiusa F0.2: fonti in parallelo invece della cascata, Google Books senza copie permanenti, SBN per gli ISBN italiani; F1.1, F1.2 e F1.3 aggiornate | Numeri dello spike (ADR-0008) e termini d'uso di Google |
| 2026-11-07 | Chiusa F0.4: CLI Supabase come devDependency, edge functions e analytics spente in locale, schema `private` per le funzioni delle policy | Lo stack non usa edge functions (ADR-0001); helper delle policy fuori dall'API |
| 2026-11-07 | Chiusa F0.6: preview Vercel sullo stesso progetto Supabase della produzione | Database ancora vuoto; il secondo progetto gratuito resta per uno staging |
| 2026-11-07 | F0.7 da S a M e divisa in F0.7a (login e accesso) e F0.7b (PWA); il primo account si attiva con `private.activate_profile(email)` dal SQL Editor | Il task conteneva auth, due tabelle e la PWA; gli inviti arrivano solo in F2 |
| 2026-11-08 | Chiusa F1.1: il catalogo si scrive solo con una funzione `security definer` (niente scritture dirette né chiave service role sui client); ricerca testuale anticipata da F1.3; `external_ids` anche sugli autori; in più `field_sources`, `created_by` e `merged_into` sugli autori | Decisioni dell'utente all'avvio di F1.1; la provenienza per campo serve all'ADR-0008 |
| 2026-11-08 | F1.2 divisa in F1.2a (ISBN) e F1.2b (titolo e autore); logica delle fonti in un nuovo pacchetto `packages/metadata`; la cache condivisa passa da F1.2 a F1.8, in F1.2 solo cache in memoria | Lo scanner (F1.4) ha bisogno solo dell'ISBN; una cache condivisa a costo zero vale la pena solo con i volumi dell'import |
| 2026-11-08 | Chiusa F1.2b: la ricerca per titolo non interroga SBN; risultati per opera, con Google Books agganciato a Open Library solo tramite ISBN | Decisioni dell'utente all'avvio di F1.2b; il ritmo di SBN serve alla ricerca per ISBN |
| 2026-11-08 | F1.3 divisa in F1.3a (ricerca, scelta e conferma) e F1.3b (inserimento da zero e foto, con Storage); le schermate partono senza la D2; finché non ci sono le copie (F1.5) aggiungere vuol dire mettere il libro nel catalogo comune | Decisioni dell'utente all'avvio di F1.3; la migrazione dello Storage resta in una PR a parte |
| 2026-11-08 | Chiusa F1.3b: bucket `covers` pubblico con percorsi non indovinabili, foto JPEG di 800 px, lingua e traduttori nell'inserimento a mano; F1.10 ridotta alla copertina generata definitiva; pulizia delle foto orfane da pianificare | Decisioni dell'utente all'avvio di F1.3b |
| 2026-11-08 | Chiusa F1.4: WASM del lettore servito da noi, un libro alla volta (niente modalità scaffale: i blocchi arrivano con l'import), WebKit in CI solo per aggiunta e scanner; ESLint blocca le spaziature fuori scala dei token | Decisioni dell'utente all'avvio di F1.4; due classi fuori scala (`pl-12`, `inset-0`) non generavano CSS |
| 2026-11-08 | Chiusa F1.5: niente `format` sulla copia (sta sull'edizione), niente condizioni e posizione per ora; `visibility` già nello schema ma lettura solo del proprietario fino a F2.2; "Ce l'ho" già selezionato all'aggiunta | Decisioni dell'utente all'avvio di F1.5 |
| 2026-11-08 | Chiusa F1.6: una sola lettura aperta per libro, voto solo sulle letture concluse, date esatte e facoltative (le parziali si valuteranno se servono, per esempio con l'import), nessuna data automatica | Decisioni dell'utente all'avvio di F1.6 |
| 2026-11-09 | Chiusa D2: `abandoned` diventa "Messo da parte"; la Tana mostra anche i libri letti e non posseduti; voto su ogni lettura; "L'hai letto?" anche all'aggiunta; fino a F2 la barra mostra solo Tana, Scansiona e Tu; F1.6, F1.7 e F1.10 rimandano a `SCHERMATE_TANA.md` | Decisioni dell'utente sulla tela di D2 |
| 2026-11-13 | Nuovo task F1.6b: le letture di F1.6 si allineano alla D2, arrivata in parallelo; la nuova struttura della scheda libro resta in F1.7 | Decisione dell'utente dopo il merge di F1.6 e D2 |
| 2026-11-13 | Chiusa F1.6b: funghetti nel foglio solo con "L'ho letto" e "Messo da parte"; "Finito!" senza "da oggi" e senza date automatiche, solo quando una lettura aperta diventa letta (non all'aggiunta né per una lettura passata); "Lo metto da parte" e "L'ho finito" con un tocco; pillole di stato e badge del voto passano a F1.7 | Decisioni dell'utente all'avvio di F1.6b |
| 2026-11-13 | Chiusa F1.7 in tre fasi nella stessa PR: la Tana si carica tutta e si filtra nel browser; uno scaffale contiene opere, non copie, e mettere un libro su uno scaffale lo porta nella Tana; scaffali privati per impostazione e senza `kind`; "Altre azioni" della scheda libro e lucciole della chioma rinviate a quando ci saranno azioni e creature (D4) | Decisioni prese durante F1.7, con la divisione chiesta dall'utente |
| 2026-11-13 | Chiusa F1.8, da M a L, in quattro fasi nella stessa PR: voto a quarti (ADR-0009); ogni libro letto si dà per posseduto; le date di inizio restano vuote e si aggiungono dalla scheda, senza elenco guidato; Google Books non rimanda al giorno dopo: oltre il tetto si usano i dati dell'export | Decisioni dell'utente all'avvio di F1.8 |
| 2026-11-13 | Correzioni dopo il primo import reale: i caratteri di non ordinamento di SBN (U+0098, U+009C) si tolgono dai testi e dal catalogo già salvato; `My Rating` si legge come decimale, e rilanciare l'import ripara i voti troncati | Segnalazione dell'utente dopo il primo import |
| 2026-11-13 | Correzione delle schede del catalogo (`/books/{id}/edit`): titolo, autori, anno, descrizione, dettagli dell'edizione, traduttori e foto. Qualunque account attivo può correggere; la moderazione resta in F5.4 | Richiesta dell'utente dopo il primo import |
| 2026-11-19 | Chiusa D3: richieste in cima al Bosco, niente like né contatori; le spore ricevute stanno nel Micelio, che entra nella barra con F2.6; prestiti con "Da consegnare" e "Con calma" calcolato, un solo promemoria; "Non fa per me" privato; note della copia sempre private; le idee regalo escludono solo i libri visibili; niente prenotazione dei regali; il Bosco su desktop riusa la struttura della Tana | Decisioni dell'utente sulla tela di D3 |
| 2026-11-19 | Nuova F1.11, chiusa: l'import chiedeva Google Books solo se le fonti aperte non trovavano nulla, e SBN (senza copertine) trovava il 60% delle edizioni italiane, così quasi nessun libro importato aveva la copertina. Nuove F1.12 (ricerca per titolo) e F1.13 (ponte verso l'opera originale) | Segnalazione dell'utente: copertine quasi sempre vuote, ricerca che raggruppa male le edizioni |
| 2026-12-14 | Chiusa F2.2: gli amici leggono copie e letture con due funzioni `security definer` invece di allargare le policy, perché le query della Tana contano sulla RLS per avere solo le righe proprie; le note della copia non escono mai; la nuova scelta predefinita vale da ora in poi, i libri già nella Tana restano come sono (all'inizio tutti `friends`); "amici in comune" rinviato a F2.3 | Decisioni prese durante F2.2 |
| 2026-12-15 | Chiusa F3.2: il worker non usa la chiave di servizio né legge tabelle, chiama solo funzioni dello schema `micelio`; M0 esiste in TypeScript e in Python con casi condivisi che le tengono uguali; driver `pg8000` (BSD) invece di psycopg (LGPL) | Decisioni prese durante F3.2 |
| 2026-12-15 | Chiusa F3.1: il livello M0 vive in TypeScript nel dominio e si calcola a ogni visita, finché F3.2 non porta il job notturno; gli amici che spengono "I miei libri aiutano i consigli agli amici" restano fuori anche dal calcolo delle affinità | Decisioni prese durante F3.1 |
| 2026-12-15 | Chiusa F2.10: cancellare l'account non toglie a chi ha prestato un libro il ricordo del prestito, che passa al nome della persona come un prestito fuori dall'app; il catalogo e le copertine restano senza il nome | Decisioni prese durante F2.10 |
| 2026-12-15 | Chiusa F2.8: niente tabella `activity`, il feed del Bosco si calcola dalle letture che gli amici mostrano adesso, così cambiare la visibilità vale anche all'indietro; le lucciole le scrivono solo i trigger, "Con calma" si accende quando chi presta apre le lucciole invece che con un job pianificato | Decisioni prese durante F2.8 |
| 2026-12-24 | Nuova F1.14, davanti alle statistiche: una versione ridotta di F5.8 si anticipa, con la ricerca che parte dal catalogo. Le migrazioni si possono applicare anche da GitHub (workflow "Database migrations"), senza PC | Richiesta dell'utente: trovare i libri famosi già pronti, senza riempire lo spazio gratuito |
| 2026-12-24 | Nuova F1.15: le edizioni italiane passano davanti, e quelle che mancano ai libri famosi si cercano in SBN | Richiesta dell'utente: Yesteryear e Divisione antimemetica uscivano nell'edizione inglese |
