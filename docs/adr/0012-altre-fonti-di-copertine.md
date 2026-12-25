# ADR-0012: Altre fonti di copertine

- **Stato:** Accettata
- **Data:** 2026-12-25
- **Completa:** [ADR-0008](0008-cascata-fonti-metadati.md)

## Contesto

Le edizioni italiane arrivano quasi tutte da SBN, che non ha copertine, e i dump di Open Library ne hanno aggiunte solo 131. Google Books ne ha molte, ma i suoi termini vietano di costruire banche dati: si può chiedere solo un libro alla volta, quando qualcuno lo guarda (F1.17). L'utente vuole più copertine possibile, anche per i libri già nelle Tane.

## Decisione

Aggiungiamo due fonti, che si possono interrogare anche per tutto il catalogo con il workflow "Catalog covers" (`tools/catalog_seed/covers.py`), dai libri che le persone hanno ai meno noti:

- **Inventaire:** archivio aperto di libri, con i dati in CC0. In una prova del 25 dicembre 2026 aveva la copertina di 18 edizioni italiane su 83, di autori noti. Si chiede anche dal vivo, dopo Open Library e prima di Google Books.
- **Hardcover:** le [regole della sua API](https://hardcover.app/pages/policies) lasciano a un progetto personale l'uso dei dati e il collegamento diretto alle immagini, con un link a Hardcover. Serve un token gratuito (5.000 richieste al giorno), che resta nei segreti di GitHub. Nel caricamento del 25 dicembre 2026 ha dato 3.142 copertine su 22.394 libri, contro circa 1.340 di Inventaire.

Come per le altre fonti si salva solo il riferimento all'immagine, che si carica dal suo sito. La scheda libro dice da dove viene la copertina e ne mette il link.

## Alternative considerate

- **Google Books per tutto il catalogo:** vietato dai termini (ADR-0008).
- **LibraryThing:** la pagina per gli sviluppatori dice che non offre dati bibliografici come le copertine; i termini del vecchio servizio escludevano i concorrenti.
- **Copiare le immagini nel nostro Storage:** 1 GB gratuito basterebbe a stento, e non serve finché le fonti permettono il collegamento.
- **Siti di editori e librerie:** scraping, escluso.

## Conseguenze

- Le copertine dipendono da siti in più: se un'immagine non si carica, resta la copertina generata.
- Inventaire non scrive regole sulle immagini di copertina: i dati sono CC0, le copertine restano degli editori, come per le altre fonti. Da rivedere in F5.5.
- Se Libresca diventa un progetto a pagamento, con pubblicità o di una società, le immagini di Hardcover vanno scaricate e servite da noi: è scritto nelle sue regole.
