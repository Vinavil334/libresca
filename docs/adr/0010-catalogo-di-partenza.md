# ADR-0010: Catalogo di partenza dai dump di Open Library

- **Stato:** Accettata
- **Data:** 2026-12-24
- **Completa:** [ADR-0008](0008-cascata-fonti-metadati.md)

## Contesto

Ogni ricerca per titolo interrogava le fonti esterne, anche per i libri più famosi, perché il catalogo conteneva solo ciò che qualcuno aveva aggiunto. L'utente vuole trovarli già pronti, senza riempire i 500 MB del piano gratuito di Supabase. I dati di Google Books non si possono conservare (ADR-0008); quelli di Open Library sì, e i dump mensili sono il modo previsto per usarne tanti.

## Decisione

Carichiamo una volta nel catalogo condiviso i libri più letti di Open Library, e la ricerca parte da lì. Le fonti esterne si chiamano solo quando il catalogo non risponde o quando la persona sceglie "Cerca altrove".

- **Quali libri:** le 20.000 opere più segnate e votate su Open Library, più fino a 15.000 tra quelle con un'edizione italiana e almeno due lettori; in parte sono le stesse. Senza la quota italiana i lettori di Open Library, in gran parte di lingua inglese, sceglierebbero per noi.
- **Quali edizioni:** al massimo tre italiane e una in un'altra lingua, solo con ISBN. Il titolo dell'opera è quello dell'edizione italiana, come quando la aggiunge una persona; il titolo straniero resta cercabile dall'altra edizione.
- **Cosa non si salva:** i payload grezzi, le descrizioni copiate da Wikipedia, e le descrizioni oltre 1.500 caratteri si accorciano. Delle copertine si salva solo l'ID.
- **Chi vince:** sempre ciò che hanno aggiunto le persone. `private.seed_catalog()` salta un'opera già presente per ID, per ISBN o per titolo e autore.
- **Spazio:** il caricamento va dal libro più letto al meno letto e si ferma quando l'intero database raggiunge 250 MB. Con il dump del 30 novembre 2026 sono circa 28.500 opere e 47.700 edizioni, in circa 83 MB.

### Le edizioni italiane (F1.15)

Open Library conosce poche edizioni italiane: circa 18.000 delle 28.500 opere sono entrate senza. Per le più lette le cerchiamo in SBN (CC0, ADR-0008), con titolo e autore: SBN cerca anche nel titolo originale delle traduzioni, così "Gone Girl" trova "L'amore bugiardo".

- **Ritmo:** una richiesta al secondo, 5.000 opere per volta, mai tutto il catalogo. Un'opera già cercata non si richiede per tre mesi.
- **Quando ci fidiamo:** stesso autore e stesso titolo, oppure un traduttore indicato e un titolo originale di almeno due parole significative. La lingua italiana la conferma la scheda completa di SBN. Meglio un'edizione mancante che una sbagliata.
- **Cosa cambia:** al massimo due edizioni italiane per opera; l'opera prende il titolo italiano, e quello originale resta cercabile dall'altra edizione. Un titolo corretto da una persona non si tocca.
- **Limiti:** SBN non ha copertine e cataloga le novità con ritardo.

### Wikidata e gli autori italiani (F1.16)

Con il solo titolo originale SBN trova un'edizione italiana per 1.219 delle 5.000 opere più lette. Wikidata (CC0) colma due buchi, con due interrogazioni per esecuzione e niente copiato nel database:

- **Il titolo italiano** di circa 12.000 opere legate a Open Library: "The Catcher in the Rye" diventa "Il giovane Holden", e SBN si interroga con quello.
- **I libri di autori italiani** con una pagina sulla Wikipedia italiana, circa 4.100. Quelli che mancano nel catalogo entrano solo se SBN ne ha un'edizione, con titolo ed editore di SBN; quante Wikipedia ne parlano fa da popolarità.

Dai dump di Open Library entrano anche le opere con un'edizione italiana e un solo lettore (prima due), e le copertine per ISBN delle edizioni italiane che non ne hanno. Il limite resta 250 MB per l'intero database.

Scartate per ora: Inventaire (CC0, ma è costruita su Wikidata e da valutare a parte), ISBNdb (a pagamento), i siti degli editori e delle librerie (scraping). Le novità non ancora catalogate restano a Google Books, nella ricerca dal vivo.

## Alternative considerate

- **Tutto Open Library:** decine di milioni di edizioni, fuori scala per il piano gratuito.
- **Una tabella a parte, da cui copiare un libro quando qualcuno lo sceglie:** più compatta, ma con due ricerche, due modelli dei dati e un passaggio in più per chi aggiunge il libro.
- **Scaricare i libri famosi dalle API:** Open Library vieta i download massivi via API, e per Google Books lo vietano i termini.

## Conseguenze

- Cercare un libro famoso è immediato, non consuma la quota di Google Books e funziona anche se le fonti sono ferme.
- L'edizione che si ha in mano può mancare: si aggiunge con "Cerca altrove" o con lo scanner, e finisce sotto la stessa opera quando condivide l'ID di Open Library.
- Le novità uscite dopo il dump passano ancora dalle fonti esterne. Il workflow "Starter catalog" si può rilanciare con un dump più recente: aggiunge solo ciò che manca.
- Open Library contiene errori e doppioni. Le schede si correggono come le altre.
- Se lo spazio servisse, si possono togliere le opere con `created_by` vuoto che nessuna copia, lettura, scaffale, prestito, spora o desiderio usa.
