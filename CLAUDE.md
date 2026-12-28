# Libresca

App per gestire la libreria personale, i libri degli amici, i prestiti e i consigli di lettura. Alternativa intima a Goodreads e Fable, con un'estetica whimsical: funghi, topini, creaturine. All'inizio è una web app per pochi amici, con iscrizione aperta (F5.10) e a costo zero; deve poter diventare pubblica, multilingua e app mobile senza riscritture.

**Stato:** login con Google o con email e password (F2.12), accesso per i soli account attivi e shell PWA online; nello schema ci sono profili, impostazioni, il catalogo condiviso (F1.1), le copie possedute (F1.5), le letture (F1.6) e gli scaffali (F1.7), dati personali leggibili dal proprietario e, se `friends`, dagli amici con `friend_copies()` e `friend_readings()` (F2.2); amicizie e inviti (F2.1). `/api/v1/books/isbn/{isbn}` propone la scheda di un libro dalle fonti e `/api/v1/books/search?q=` cerca per titolo e autore (F1.2). `/add` ("Cerca" nella barra, F4.7) cerca un libro o lo aggiunge al catalogo, anche a mano con la foto della copertina (bucket Storage `covers`), e `/books/{id}` ne mostra la scheda essenziale (F1.3); lo scanner legge l'ISBN dalla fotocamera o da una foto (F1.4). `/` è la Tana con ricerca, filtri e scaffali (`/shelves`), `/me` la pagina "Tu" (F1.7), con "Chi vede cosa" (F2.2). `/books/{id}/edit` corregge la scheda di un libro nel catalogo condiviso. `/import` porta dentro un export di Goodreads a passi, con revisione dei libri incerti (F1.8); il voto è in quarti di funghetto (`rating_quarter`, ADR-0009). `/me` cerca le copertine mancanti dei libri della Tana (`POST /api/v1/covers/fill`, F1.11), e quelle dei libri cercati o aperti si cercano da sole (`POST /api/v1/covers/works`, F1.17), e scarica tutti i dati dell'account in CSV o JSON (`GET /api/v1/export`, F1.9). `/friends` è il Bosco con amici, richieste e inviti, `/friends/{id}` la Tana di un amico in sola lettura (F2.3), "Nel tuo Bosco" sulla scheda libro e nella ricerca (F2.4), `/loans` i prestiti (F2.5), `/spores` le spore, aperte dal Micelio nella barra (F2.6), desideri con "Lo vorrei" e `/friends/{id}/gifts` le idee regalo (F2.7), `/notifications` le lucciole e "Cosa succede nel Bosco" (F2.8); `reco_events` registra le interazioni per il Micelio, con `?from=` sui link verso la scheda libro (F2.9); `/invite/{codice}` fa entrare chi è invitato e lo rende subito amico (F2.1); "Elimina l'account" in `/me` cancella davvero l'account con `delete_own_account()` (F2.10). `/micelio` mostra i consigli M0 dagli amici con i motivi, calcolati da `socialRecommendations` (F3.1) o, ogni notte, dal worker `ml/` in `reco_candidates` (F3.2). Controlla sempre `docs/ROADMAP.md`: è la fonte di verità su cosa è fatto e cosa viene dopo. Usa `/prossimo-passo` per riprendere il lavoro.

## Lingua

- Con l'utente, nei documenti e nei testi dell'app: italiano.
- Codice, nomi di tabelle, commit e branch: inglese.
- Commit in stile Conventional Commits: `feat(tana): add barcode scanner`.

## Dove trovare le cose

- `docs/PRODUCT.md`: visione, pilastri, cosa è fuori scopo
- `docs/ROADMAP.md`: fasi, task, decisioni aperte
- `docs/ARCHITECTURE.md`: stack, fonti metadati, limiti dei servizi
- `docs/DATA_MODEL.md`: schema logico e regole di visibilità
- `docs/RECOMMENDER.md`: progetto del Micelio
- `docs/design/DESIGN_BRIEF.md`: brief di partenza della traccia design
- `docs/design/DESIGN_SYSTEM.md`: regole del design system Radura (pixel art, ADR-0011), vocabolario, creature
- `packages/tokens/`: token del design system, CSS generato e tema Tailwind
- `docs/adr/`: decisioni motivate; una decisione importante nuova richiede un ADR

## Stack

Next.js PWA in TypeScript, Tailwind, next-intl, Supabase (Postgres, Auth, Storage, pgvector), worker Python batch per il recommender. In F5, Expo per l'app mobile. Vedi `docs/adr/0001-stack-applicativo.md` e `docs/adr/0005-portabilita-mobile-e-pubblico.md`.

## Comandi

Monorepo pnpm (versione fissata in `package.json`, si attiva con `corepack enable pnpm`), Node 24. Tutti i comandi partono dalla radice.

```sh
pnpm install                                   # dipendenze di tutto il workspace
pnpm dev                                       # app web su http://localhost:3000
pnpm build                                     # build di produzione dell'app web
pnpm typecheck                                 # tsc su ogni pacchetto e sull'app
pnpm lint                                      # ESLint e controllo Prettier
pnpm format                                    # applica Prettier
pnpm test                                      # test unitari Vitest di tutti i pacchetti
pnpm test packages/domain/src/isbn.test.ts     # un solo file di test
pnpm test:e2e                                  # Playwright su viewport mobile e desktop
pnpm tokens                                    # rigenera tokens.css e tailwind.css da tokens.json
pnpm db:start                                  # Supabase locale in Docker (Studio su http://localhost:54323)
pnpm db:stop                                   # ferma i container
pnpm db:reset                                  # ricrea il database locale da migrazioni e seed.sql
pnpm db:test                                   # test pgTAP in supabase/tests/
pnpm db:types                                  # rigenera packages/data/src/database.types.ts dal database locale
cd ml && uv run pytest                         # test del worker Python del Micelio
uv run --with pillow --with fonttools --with brotli python tools/pixel_art/build.py   # rigenera disegni, icone e font pixel
```

Il primo `pnpm test:e2e` richiede `pnpm --filter @libresca/web exec playwright install chromium webkit` (WebKit per il progetto iPhone). Gli e2e girano sempre contro lo stack locale (`pnpm db:start`): creano account finti con password, perché Google nei test non c'è. L'app legge un solo `.env.local` nella radice, che in sviluppo punta allo stack locale. I comandi `db:*` richiedono Docker Desktop avviato; `pnpm exec supabase status` mostra URL e chiavi locali. Dopo ogni migrazione: `db:reset`, `db:test`, `db:types`. La CI (`.github/workflows/ci.yml`) ripete su ogni PR typecheck, lint, test unitari, test pgTAP, e2e e controlla che `database.types.ts` sia aggiornato. La CLI agisce sul database locale salvo `--remote`: `pnpm exec supabase db push --remote` applica le migrazioni al progetto remoto e richiede la conferma esplicita dell'utente.

Struttura: `apps/web` (Next.js), `packages/domain`, `packages/data`, `packages/metadata` (fonti dei metadati, solo lato server; `@libresca/metadata/client` per tipi e funzioni pure usabili nel browser), `packages/i18n`, `packages/tokens`, `supabase/` (config, migrazioni, test pgTAP, seed). I pacchetti esportano sorgenti TypeScript e l'app li compila: non c'è un passo di build per i pacchetti.

## Regole del progetto

- `copies` e `readings` sono indipendenti: posseduto e letto non vanno mai fusi in un unico stato.
- Voti e consigli stanno sull'opera, ISBN e copertine sull'edizione, proprietà e prestiti sulla copia.
- Ogni tabella nuova ha RLS attiva e test delle policy nella stessa migrazione o PR.
- La logica pura (ISBN, parser degli import, validazione) vive in `packages/domain/` e ha test unitari.
- L'accesso ai dati vive in `packages/data/`. I pacchetti condivisi non dipendono da Next.js né da React DOM, così una futura app mobile può riusarli.
- Niente logica applicativa in componenti o Server Actions: al massimo richiamano i pacchetti.
- Ciò che richiede segreti o servizi esterni sta in `/api/v1`, autenticato con token Supabase Bearer.
- I testi stanno in `packages/i18n/messages/`, mai nei componenti. Date e numeri passano da `Intl`.
- L'accesso dipende da `profiles.status` e `app_settings`: mai regole fisse su una cerchia.
- La UI usa solo token semantici: niente colori o font scritti a mano nei componenti. Tailwind espone solo i token (`bg-surface`, `text-text-muted`, `p-4`, `rounded-card`); la tipografia passa dalle classi `.type-*`. ESLint blocca i colori esadecimali nell'app, le spaziature fuori dalla scala dei token (`pl-12`, `inset-0`: usa un passo 1-6 o 8, oppure un valore arbitrario come `inset-[0]`) e gli import di Next.js o React DOM nei pacchetti.
- Nessuna chiamata diretta dal client alle API dei metadati: passano da `/api/v1`, che gestisce limiti, cache e chiavi.
- Le parole fantasiose (Tana, Micelio…) stanno nella UI e nei documenti di prodotto. Nel codice usa i nomi di `docs/DATA_MODEL.md`.

## Attenzione

- Finché l'app è privata il costo deve restare zero: segnala prima qualunque servizio a pagamento. Limiti in `docs/ARCHITECTURE.md`.
- Il login è con Google o con email e password (ADR-0013). Le email integrate di Supabase non raggiungono gli amici: partono da Gmail via SMTP. La conferma dell'email non va mai spenta. I testi di `supabase/templates/` vanno ricopiati nel pannello di Supabase.
- Non usare l'ottimizzazione immagini di Vercel per le copertine.
- Licenze: nel prodotto solo dipendenze permissive (MIT, Apache-2.0, BSD, ISC). Segnala GPL, AGPL e LGPL prima di aggiungerle: compromettono l'App Store. Nome e illustrazioni non sono MIT (`ASSETS_LICENSE.md`).
- La repo è pubblica. Mai committare dati reali di amici, export personali, chiavi. I file personali vanno in `data/private/`.
- Open Library: massimo 3 richieste al secondo con `User-Agent` identificato, niente download massivi via API.
- Il dataset UCSD Book Graph è solo per uso accademico: non usarlo per il prodotto.
- Il design system è `docs/design/DESIGN_SYSTEM.md` con i token di `packages/tokens/`: non inventare colori, font o stili fuori da lì. Dopo aver cambiato `tokens.json` lancia `pnpm tokens` e `pnpm test packages/tokens`. I disegni in `apps/web/public/pixel/` li genera `tools/pixel_art/build.py`: non ritoccarli a mano.

## Come lavoriamo

- Procedi per fette verticali piccole, un task della roadmap alla volta (`/fetta-verticale`).
- Lavora su un branch, mai direttamente su `main`.
- Prima di dire che un task è finito, esegui i controlli e prova la funzione davvero, anche in viewport mobile quando c'è UI. Uno Stop hook (`.claude/hooks/typecheck-on-stop.mjs`) blocca la fine del turno se ci sono file TypeScript o JSON modificati e `pnpm typecheck` fallisce.
- A fine task aggiorna la roadmap. Se scopri che il piano è sbagliato, dillo e proponi la modifica.
