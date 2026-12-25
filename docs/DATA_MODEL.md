# Modello dati

Bozza del modello logico, da tradurre in migrazioni durante F1 e F2. I nomi di tabelle e colonne sono in inglese.

## Le tre idee centrali

1. **Opera, edizione, copia.** *Il nome della rosa* è un'opera; la tascabile Bompiani del 2012 è un'edizione; il volume sul tuo scaffale è una copia. Voti e consigli riguardano l'opera; ISBN e copertine l'edizione; proprietà e prestiti la copia.
2. **Possedere e leggere sono indipendenti.** `copies` e `readings` non si referenziano: un libro può stare in una, nell'altra o in entrambe.
3. **Ogni lettura è un evento.** Una riga per ogni lettura: una rilettura è una riga nuova, con le sue date e il suo voto.

## Convenzioni per poter crescere

- ID in UUID, generabili anche dal client: una futura app mobile potrà creare dati offline.
- `created_at` e `updated_at` sulle tabelle personali, utili alla sincronizzazione.
- Nessuna tabella "cerchia": le relazioni sono tra coppie di persone, quindi l'apertura al pubblico non cambia il modello.
- Lingua esplicita su edizioni e profili. L'interfaccia mostra, quando esiste, l'edizione nella lingua dell'utente.

```mermaid
erDiagram
  profiles ||--o{ copies : possiede
  profiles ||--o{ readings : legge
  profiles ||--o{ shelves : organizza
  profiles }o--o{ profiles : friendships
  works ||--o{ editions : ha
  works }o--o{ authors : work_authors
  editions }o--o{ contributors : edition_contributors
  editions ||--o{ external_ids : identificata_da
  editions ||--o{ copies : esemplare_di
  works ||--o{ readings : riguarda
  shelves ||--o{ shelf_items : contiene
  works ||--o{ shelf_items : inclusa_in
  copies ||--o{ loans : prestata_con
  profiles ||--o{ spores : invia
  works ||--o{ spores : consiglia
  works ||--o| work_embeddings : rappresentata_da
  profiles ||--o{ reco_candidates : riceve
  reco_candidates ||--o{ reco_events : genera
```

## Catalogo condiviso

| Tabella | Colonne principali | Note |
|---|---|---|
| `works` | `id`, `title`, `original_title`, `original_language`, `first_published_year`, `description`, `field_sources`, `popularity`, `merged_into`, `created_by` | `popularity` conta chi ha segnato o votato l'opera su Open Library quando è entrata con il catalogo di partenza (0 per quelle aggiunte dalle persone) e ordina la ricerca. `merged_into` permette di unire doppioni senza rompere riferimenti. `description` solo da fonti aperte o scritta dall'utente, mai da Google Books: un vincolo lo impedisce (ADR-0008) |
| `editions` | `id`, `work_id`, `title`, `isbn13`, `language`, `publisher`, `published_year`, `format`, `page_count`, `cover_source`, `cover_id`, `cover_path`, `metadata_status`, `field_sources`, `created_by` | `isbn13` unico quando presente, con cifra di controllo verificata anche dal database; molti libri vecchi non lo hanno. `cover_source` vale `openlibrary`, `googlebooks`, `inventaire`, `hardcover`, `upload` o `generated` (`NULL`: ancora nessuna copertina); `cover_id` è il numero di Open Library, l'ID del volume di Google Books, l'hash di Inventaire o il percorso di Hardcover, e l'immagine si carica sempre dal vivo. Con `upload`, `cover_path` è il percorso della foto nel bucket pubblico `covers` di Supabase Storage, nella forma `{id account}/{uuid}.jpg`, controllata anche da un vincolo. `format`: `hardcover`, `paperback`, `ebook`, `audiobook`, `other`. `metadata_status`: `incomplete` (da ritentare sulle fonti aperte) o `complete` |
| `authors` | `id`, `name`, `sort_name`, `alternate_names`, `merged_into`, `created_by` | `alternate_names` raccoglie traslitterazioni e grafie originali: Open Library scrive alcuni autori stranieri nel loro alfabeto. `sort_name` ("Eco, Umberto") è proposto da `authorSortName` in `packages/domain` e resta modificabile. Anche gli autori doppioni si uniscono con `merged_into` |
| `work_authors` | `work_id`, `author_id`, `position` | |
| `contributors` | `edition_id`, `name`, `role`, `position` | Traduttori e curatori: contano molto nell'editoria italiana. `role`: `translator`, `editor`, `illustrator`, `introduction`, `other` |
| `external_ids` | uno solo tra `work_id`, `edition_id`, `author_id`; `source`, `value`, `raw` | Provenienza e payload grezzo. `source`: `openlibrary`, `googlebooks`, `sbn`, `goodreads`. Lo stesso ID di una fonte non può puntare a due righe dello stesso tipo. Per `googlebooks` solo l'ID del volume di un'edizione, con `raw` vuoto: i termini vietano copie permanenti (ADR-0008) |

`field_sources` dice da quale fonte viene ogni campo, per esempio `{"title": "sbn", "page_count": "googlebooks"}`; i valori ammessi sono quelli di `metadata_source`, cioè le fonti più `user`. Serve al job che sostituirà i dati di Google Books con dati aperti. `created_by` registra chi ha aggiunto la riga e diventa `NULL` se l'account viene cancellato.

Il catalogo è leggibile solo dagli account attivi. Nessuno lo scrive direttamente: le aggiunte passano da `public.create_edition(entry)`, che controlla l'account, crea in una sola transazione opera (o usa una esistente), autori, edizione, contributori e ID esterni, e restituisce `work_id` ed `edition_id`. La forma di `entry` è validata prima da `validateCatalogEntry` in `packages/domain`, e il database ripete i controlli essenziali. Le correzioni passano da `public.update_work(id, changes)` e `public.update_edition(id, changes)`, validate prima da `validateWorkEdit` e `validateEditionEdit`: qualunque account attivo può correggere una scheda, come tra amici, e ogni campo cambiato diventa `user` in `field_sources`. Gli autori con lo stesso nome tengono il loro `id` (`authorsForEdit`); i traduttori si sostituiscono, gli altri contributori restano. La moderazione arriva con F5.4. La funzione di aggiunta non abbina autori per nome: chi la chiama passa l'`id` di un autore esistente o i dati di uno nuovo, perché un falso abbinamento è peggio di un doppione. La schermata di aggiunta passa l'`id` di un autore esistente solo quando condivide l'ID di autore di Open Library (`findAuthorsByOpenLibraryIds`).

`public.search_works(query, max_results)` cerca nei titoli delle opere, nei titoli delle edizioni e in tutti i nomi degli autori, senza badare a maiuscole e accenti (`pg_trgm` e `unaccent`). Trova le opere che contengono tutte le parole, anche divise tra titolo e autore; solo se non ce ne sono confronta per somiglianza, per gli errori di battitura. Mette prima il titolo esatto, poi le corrispondenze migliori e, a parità, le opere più conosciute; salta le opere unite. Il lavoro lo fa `private.search_works`, `security definer` con lo stesso controllo della policy (`private.is_active()`), perché con la RLS gli indici trigram non si userebbero.

`private.seed_catalog(entries)` aggiunge i libri del catalogo di partenza (F1.14) e non è raggiungibile dall'API. Salta le opere già presenti per ID di Open Library, per ISBN o per titolo e autore: quello che hanno aggiunto le persone vince sempre.

`private.add_italian_editions(entries)` aggiunge le edizioni italiane trovate in SBN alle opere del catalogo di partenza (F1.15), non raggiungibile dall'API: l'opera prende il titolo italiano, salvo che una persona l'abbia corretto o aggiunto. `private.italian_edition_checks` ricorda quando un'opera è stata cercata, e `private.works_without_italian_edition(n)` elenca le prossime. Con F1.16 si aggiungono `works_with_italian_title` (le stesse, con il titolo italiano di Wikidata), `missing_works` e `seed_italian_works` (libri di autori italiani che mancano) e `fill_open_library_covers`, che non sostituisce mai una copertina.

## Dati personali

| Tabella | Colonne principali | Note |
|---|---|---|
| `profiles` | `id` (da `auth.users`), `handle`, `display_name`, `avatar_creature`, `locale`, `status`, `default_visibility`, `helps_friend_recommendations` | `status`: `pending`, `active`, `suspended`. Creato da un trigger alla registrazione, `pending` o `active` secondo `signup_mode`. L'utente modifica solo `handle`, `display_name`, `avatar_creature`, `locale`, `default_visibility` e `helps_friend_recommendations`. Lo legge il proprietario e, se attivo, chi ha con lui un'amicizia o una richiesta in attesa; `search_profiles` cerca gli account attivi per @nome o nome |
| `friendships` | `user_low`, `user_high`, `status`, `requested_by`, `created_at` | Una sola riga per coppia, con vincolo `user_low < user_high`. `status`: `pending` (richiesta di `requested_by`) o `accepted`. La leggono le due persone; si scrive solo con `request_friendship` (se l'altro aveva già chiesto, diventano amici), `answer_friendship` ("Non ora" cancella la riga senza avvisi) e `remove_friendship`. Si cancella con uno dei due account |
| `invites` | `code`, `created_by`, `expires_at`, `used_by`, `used_at` | Codice casuale di 24 caratteri, durata di 7 giorni, al massimo 20 aperti per account. Lo legge e lo ritira (se non usato) solo chi l'ha creato; si crea con `create_invite`. `redeem_invite` attiva un account `pending` (mai uno `suspended`) e crea subito l'amicizia; `invite_preview` dice a chiunque abbia il codice chi invita e fino a quando |
| `app_settings` | `key`, `value` | Contiene `signup_mode`: `invite_only` oppure `open` |
| `copies` | `id`, `owner_id`, `edition_id`, `is_lendable`, `acquired_on`, `visibility`, `notes` | Più copie possibili, anche della stessa edizione. Il formato sta solo sull'edizione; condizioni e posizione non si registrano, per scelta (si possono aggiungere più avanti). Proprietario ed edizione non cambiano dopo la creazione. Cancellando l'account si cancellano le copie; un'edizione con copie non si cancella. Una copia `private` non è prestabile: un trigger spegne `is_lendable` e un vincolo lo garantisce (`copies_private_not_lendable`). La policy lascia leggere solo il proprietario; gli amici leggono le copie `friends` con `friend_copies()`, senza `notes` |
| `readings` | `id`, `user_id`, `work_id`, `edition_id?`, `status`, `started_on`, `finished_on`, `rating_quarter`, `review`, `visibility` | `status`: `want`, `reading`, `read`, `abandoned`. Al massimo una lettura aperta (`want` o `reading`) per persona e opera, con un indice unico parziale. In Dispensa niente date; data di fine e voto solo per `read` e `abandoned`; la fine non precede l'inizio; l'edizione, se c'è, è dell'opera. Date esatte e facoltative. Persona e opera non cambiano dopo la creazione; la policy lascia leggere solo il proprietario, gli amici leggono le letture `friends` con `friend_readings()` |
| `shelves` | `id`, `owner_id`, `name`, `visibility`, `position` | Scaffali scelti dalla persona ("Comodino"). Nome di 1-60 caratteri senza spazi ai bordi, unico per account senza badare alle maiuscole. Privati per impostazione; fino a F2.2 la policy lascia leggere solo il proprietario. Niente `kind`: Dispensa e desideri hanno già le loro tabelle |
| `shelf_items` | `shelf_id`, `work_id`, `position` | Uno scaffale contiene opere, non copie: ci sta anche un libro letto in biblioteca. Un'opera al massimo una volta per scaffale, ma su quanti scaffali si vuole. Le policy seguono il proprietario dello scaffale; si cancella con lo scaffale o con l'opera |
| `wishes` | `user_id`, `work_id`, `note`, `priority` (0, oppure 1 per "ci tiene molto"), `visibility` | Distinto da "da leggere": desidero possederlo. Uno per opera; del solo proprietario, gli amici leggono quelli `friends` con `friend_wishes()`; una copia dell'opera lo esaudisce e lo toglie |
| `import_jobs` | `id`, `user_id`, `source`, `status`, `google_day`, `google_calls` | Un import, elaborato a passi dal browser: `running` finché resta una riga da fare, poi `finished`. `google_calls` conta le chiamate a Google Books del giorno `google_day`, per il tetto giornaliero. Solo il proprietario |
| `import_rows` | `job_id`, `line`, `source_key`, `raw`, `status`, `work_id?`, `candidates`, `note` | Una riga dell'export (`raw` è la riga letta dal parser e non cambia), unica per `source_key` nell'import. `status`: `pending`, `imported`, `review` (libro senza ISBN da scegliere tra `candidates`), `skipped`, `failed`. Le policy seguono il proprietario dell'import |

La cache condivisa delle fonti aperte sta in `private.metadata_cache` (URL, risposta, scadenza), fuori dall'API: si legge e si scrive solo con `public.metadata_cache_get` e `public.metadata_cache_put`, per account attivi, e accetta solo Open Library e OPAC SBN, mai Google Books (ADR-0008).

`started_on` e `finished_on` sono facoltative: l'export Goodreads non contiene la data di inizio e a volte nemmeno quella di fine. Una data sconosciuta resta `NULL`, mai stimata.

`rating_quarter` va da 1 a 20: un quarto di funghetto per unità ([ADR-0009](adr/0009-voto-a-quarti-di-funghetto.md)). Si evitano così i decimali nel database. Vale `NULL` quando manca il voto: un libro senza voto è diverso da un voto basso.

## Sociale

| Tabella | Colonne principali | Note |
|---|---|---|
| `loans` | `id`, `copy_id`, `lender_id`, `borrower_id?`, `borrower_name?`, `note`, `status`, `requested_at`, `lent_on`, `due_on`, `returned_on`, `reminded_at` | `status`: `requested`, `accepted` (da consegnare), `lent`, `returned`, `declined`. Una sola riga `accepted` o `lent` per copia, una richiesta aperta per copia e persona. Esattamente uno tra `borrower_id` e `borrower_name`. Date facoltative; "Con calma" si calcola (dopo `due_on`, o tre mesi dopo `lent_on`). Leggono chi presta e chi riceve; si scrive solo con le funzioni dei prestiti. Cancellare l'account di chi riceve (`delete_own_account()`, F2.10) toglie le sue richieste aperte e lascia gli altri prestiti a chi presta, con `borrower_name` al posto di `borrower_id` |
| `spores` | `id`, `from_user`, `to_user`, `work_id`, `note`, `status` (`received`, `saved`, `read`, `thanked`, `dismissed`), `thanks_note`, `created_at` | Il segnale più forte per il recommender. La legge solo chi la riceve; si scrive con `send_spores` e `answer_spore`; `list_spores` mostra a chi la manda `dismissed` come `received` |
| `activity` | — | Non c'è: il feed del Bosco (F2.8) è `bosco_feed()`, calcolato dalle letture che gli amici mostrano adesso, senza quelle portate da un import e con al massimo otto righe per amico |
| `notifications` | `id`, `user_id`, `kind`, `actor_id`, `work_id`, `loan_id`, `spore_id`, `created_at`, `seen_at` | Le lucciole. Scritte solo da trigger e da `list_notifications()`; le legge solo chi le riceve; spariscono con il prestito o la spora |
| `blocks`, `reports` | Da progettare in F5 | Necessarie prima dell'apertura al pubblico |

## Recommender

| Tabella | Colonne principali | Note |
|---|---|---|
| `work_embeddings` | `work_id`, `model`, `embedding` | Il modello è esplicito: si possono ricalcolare senza confusione |
| `reco_candidates` | `id`, `user_id`, `work_id`, `score`, `reasons`, `sources`, `model_version`, `generated_at` | Riscritta ogni notte dal worker con `micelio.replace_candidates` (tutte le righe di un `model_version` in un colpo); `reasons` è un array JSON di 1-3 motivi strutturati, non testo libero. La legge solo il proprietario; nessuno la scrive dall'app. L'app la ricontrolla con i fatti di oggi (`freshCandidates`) e, se per qualcuno non c'è ancora, calcola M0 al momento |
| `reco_events` | `id`, `user_id`, `work_id`, `event`, `surface`, `model_version`, `created_at` | `shown`, `opened`, `saved`, `dismissed`, `started`, `finished`. Cresce soltanto: ognuno legge i propri, l'app scrive solo `shown` e `opened`, il resto lo scrivono i trigger su `readings` e `spores` |

I log `reco_events` sono partiti in F2.9, prima del modello: i dati persi non si recuperano.

## Regole di visibilità

`visibility` vale `private`, `friends` o `public`. Copie e letture nuove prendono `profiles.default_visibility` (all'inizio `friends`), che la persona sceglie nella pagina "Tu". `public` esiste già nello schema, ma un vincolo lo rifiuta fino all'apertura al pubblico. Gli amici sono amicizie `accepted` tra due account `active`: leggono le righe `friends` attraverso `friend_copies()` e `friend_readings()`, funzioni `security definer` che restituiscono solo quelle e mai le note della copia. `mutual_friend_counts()` dà, per ogni amico o richiesta, quanti amici avete in comune: solo il numero, mai chi sono. `profiles.helps_friend_recommendations` dice se il Micelio può usare quello che gli amici già vedono per i loro consigli.

| Dato | Proprietario | Amico | Altri utenti |
|---|---|---|---|
| Copia o lettura `friends` | Vede e modifica | Vede | Non vede |
| Copia o lettura `private` | Vede e modifica | Non vede | Non vede |
| Prestito | Vede e modifica | Il beneficiario vede il proprio | Non vede |
| Spora | Mittente e destinatario | Non vede | Non vede |
| Consigli personali | Vede | Non vede | Non vede |

Regole derivate:

- "Chi ce l'ha?" mostra solo copie `friends` di amici.
- Il recommender non deve rivelare nulla di privato: un dato `private` non compare mai nelle spiegazioni e non alimenta i consigli per altri.
- L'export personale comprende tutto ciò che è dell'utente, anche i dati `private`.

## Indici

- `editions(isbn13)` univoco parziale; `editions(work_id)`.
- `copies(owner_id)`, `copies(edition_id)`.
- `readings(user_id, status)`, `readings(work_id)`.
- Ricerca testuale su titoli di opere ed edizioni e nomi degli autori con indici GIN trigram su `private.search_text()` (minuscole, senza accenti).
- `work_embeddings` con indice HNSW quando il volume lo giustifica.
- Indici su tutte le colonne usate nelle policy RLS.
