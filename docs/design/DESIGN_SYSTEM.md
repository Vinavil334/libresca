# Design system: Radura

La grafica di Libresca è pixel art, nello stile di [Funghesca](https://github.com/Vinavil334/funghesca), il gioco dello stesso autore: le due app raccontano lo stesso bosco. In testa a ogni pagina c'è un luogo disegnato, con il titolo su un cartello di legno; sotto c'è un foglio di carta, dove i libri si leggono bene. Sostituisce la direzione "Sottobosco" di D0 e D1; il perché è in [ADR-0011](../adr/0011-grafica-pixel-art.md).

Questo file contiene le regole. I valori stanno in [`packages/tokens/tokens.json`](../../packages/tokens/tokens.json), i disegni li genera [`tools/pixel_art/build.py`](../../tools/pixel_art/build.py), le classi che li usano sono in `apps/web/src/app/pixel.css`. Le cartelle in [`assets/`](assets/) sono della direzione precedente e restano come archivio.

## Regola d'oro

**La fantasia sta nella cornice, le informazioni restano chiare.** Titoli di libri, autori, date, voti e stati si leggono al primo sguardo, in Literata e sulla carta. Il disegno sta in testa alla pagina, nella barra, nei bottoni e nei momenti speciali.

Per non sembrare un modello già visto:

- niente schede arrotondate una dietro l'altra: le parti di una pagina si separano con un titolo e una riga a puntini (`ruled`);
- la carta strappata è solo per un biglietto vero (prestito, spora, richiesta, conferma);
- niente sfumature, vetri, aloni, ombre morbide o emoji;
- un pixel del disegno vale sempre 2px (`--px`): non si mescolano grandezze diverse e non si ruota nulla.

## Token

Usa solo token semantici: niente colori, font o ombre scritti a mano.

| Ruolo | Token |
|---|---|
| Fondo della pagina, incavi | `--color-surface`, `--color-surface-raised` |
| Testo | `--color-text`, `--color-text-muted`, `--color-link` |
| Contorno delle copertine e delle caselle | `--color-border` con `--border-ink`; righe a puntini `--color-rule` |
| Accento | `--color-accent` con `--color-on-accent` |
| Legno: cartelli, barra, bottoni secondari | `--color-wood` con `--color-on-wood` e `--color-on-wood-muted` |
| Scelto, chiede una risposta | `--color-honey` con `--color-on-honey` (mai come testo) |
| Carta dei biglietti | `--color-ticket` |
| Perché di un consiglio | `--color-why` |
| Stati | `--color-success`, `--color-warning`, `--color-danger`, sempre con una parola |
| Focus | outline 3px `--color-focus`, offset 2px |
| Spazi | `--space-1` … `--space-8` (4–32px) |
| Movimento | `--motion-gentle` 220ms; le curve vanno a scatti, come gli sprite |

Temi: `giorno` (carta panna, prato al sole) e `notte` (prugna, lucciole e finestre accese). Seguono il sistema; `data-theme` sulla radice li forza per i colori. I biglietti restano di carta chiara anche di notte: la classe `on-paper` ci tiene dentro i colori del giorno. Ogni coppia testo/fondo è AA: lo verificano i test di `packages/tokens`.

## Tipografia

- **Sottobosco**, il carattere pixel di Funghesca con gli accenti che mancavano: cartelli (`display-xl`), titoli di sezione (`heading`), bottoni (`button`), barra (`nav`). Solo a 16, 24 o 32px, e solo per parole dell'app: mai per testi lunghi.
- **Literata**, fatto per leggere libri: titoli dei libri, persone, etichette, date, note e testi.
- Sottobosco è MIT, Literata è OFL. Due famiglie in tutto.
- I titoli lunghi vanno a capo, non si troncano. I layout reggono testi più lunghi del 30%.

## Disegni

| Classe | Uso |
|---|---|
| `scene`, `scene-soil` | Il luogo in testa alla pagina: prato, oppure terra per il Micelio |
| `frame-sign` | Cartello di legno con titolo e sottotitolo |
| `frame-button-primary`, `frame-button-wood` | Bottone rosso (l'azione principale) e di legno |
| `frame-chip`, `frame-chip-on` | Filtri e scelte; miele quando sono attivi |
| `frame-field` | Campi di testo |
| `frame-note`, `frame-note-honey` | Biglietto di carta strappata; miele se aspetta una risposta |
| `frame-panel` | Cornice di corteccia: i fogli e, su schermo largo, la pagina intera |
| `hedge` | La siepe intorno alla pagina su schermo largo |
| `plank` | Ripiano sotto una fila di copertine nella griglia |
| `ruled`, `cut-corners` | Riga a puntini, angoli a gradino |

Target tattili di almeno 44×44px; testo dei campi 16px. Con `prefers-reduced-motion` niente movimento.

I luoghi: Tana (la casa fungo), Bosco (il falò), Micelio e spore (sottoterra), prestiti, lucciole, Tu, scaffali, aggiunta, regali e una striscia di prato per la scheda libro. Ognuno ha un giorno e una notte, tranne quello sottoterra.

### Cambiare un disegno

```sh
uv run --with pillow --with fonttools --with brotli python tools/pixel_art/build.py
```

Lo script parte dagli sprite in `tools/pixel_art/sprites/`, copiati da Funghesca, e scrive scene, cornici, creature, icone dell'app e font. I file generati non si ritoccano a mano. Le cornici sono ingrandite di 6 volte perché nessun browser le sfochi; tutto il resto ha un pixel per pixel del disegno.

## Componenti

| Componente | Uso |
|---|---|
| `SceneHeader`, `SceneStrip` | Testa della pagina con il luogo e il cartello; striscia per la scheda libro |
| `AppShell`, `BarePage`, `PageFrame` | Pagina con la barra, senza barra, e la cornice su schermo largo |
| `Button` | `primary` (uno per blocco), `secondary` di legno, `quiet` come link; etichetta col verbo: "Aggiungi alla Tana" |
| `StatusPill` | Stato con icona e parola: `read`, `reading`, `loan`, `pantry`, `late`, `paused` ("Messo da parte") |
| `MushroomRating` | Voto da un quarto a cinque funghetti, con testo per i lettori di schermo |
| `BookCover`, `BookRow` | Copertina 2:3; riga della Tana con un solo stato |
| `Avatar` | La creatura di una persona, scelta dal nome e sempre la stessa |
| `Creature` | Una creatura del bosco, ferma o viva (due fotogrammi) |
| `NavBar` | Tana, Bosco, Cerca al centro (lo scanner è dentro la ricerca), Micelio, Tu: asse in basso sul telefono, in alto su schermo largo |
| `BackLink`, `GoBack` | Link alla pagina sopra ("Bosco" nei prestiti); "Indietro" della scheda libro, che torna da dove si era arrivati |

Posseduto e letto restano sempre due blocchi separati (es. "Ce l'hai" e "Letto 2 volte" nella scheda libro). La struttura delle schermate è in [`SCHERMATE_TANA.md`](SCHERMATE_TANA.md) e [`SCHERMATE_BOSCO.md`](SCHERMATE_BOSCO.md).

## Voce

- Italiano semplice, gentile, ironico quanto basta. Dai del tu. Niente emoji.
- Mai colpevolizzare: "questo libro ti aspetta", "Sara, con calma". Niente streak né classifiche.
- La prima volta affianca la parola comune: "La tua Tana · la tua libreria".

## Vocabolario

| Parola | Significato | Prima volta | Nel codice |
|---|---|---|---|
| Tana | La tua libreria | "La tua Tana · la tua libreria" | `copies` e `readings` dell'utente |
| Bosco | Gli amici e le loro attività | "Il Bosco · i tuoi amici" | `friendships`, feed |
| Dispensa | Libri da leggere | "Dispensa · da leggere" | `readings.status = 'want'` |
| spora | Consiglio diretto da un amico, con una nota | "una spora · un consiglio da un amico" | `spores` |
| Micelio | Consigli automatici, sempre con il perché | "Micelio · consigli per te" | `reco_candidates` (`reasons`) |
| Messo da parte | Lettura interrotta, senza giudizio: mai "abbandonato" | "Messo da parte" | `readings.status = 'abandoned'` |
| funghetti | Il voto, da un quarto a cinque | "4,25 funghetti" | `readings.rating_quarter` (1–20) |
| Fungo raro | Consiglio inaspettato | "Fungo raro · inaspettato" | candidato di esplorazione |
| In viaggio | Un tuo libro prestato | "In viaggio da Luca" | `loans` aperto |
| Con calma | Prestito lungo, senza rimprovero | "Sara, con calma" | `loans` aperto oltre la soglia |
| lucciola | Notifica | "2 lucciole nuove" | `notifications` |

Frasi della casa: "Ce l'ho già? Cerca…", "Non è ancora nella tua Tana", "Ce l'ha Marta: potresti chiederlo a lei", "Un amico bussa alla tana", "È tornato", "Il Bosco è ancora silenzioso", "Il Micelio sta ancora crescendo", "Perché te lo consigliamo", "Il tarlo ha mangiato questa pagina". In altre lingue le parole si adattano, non si traducono alla lettera.

## Creature

I nomi e l'ordine stanno in `packages/domain/src/creatures.ts` e devono coincidere con quelli di `build.py`.

| Creatura | Ruolo |
|---|---|
| I funghetti (14) | Gli amici: uno per persona, sempre lo stesso |
| Funghetto che legge | Mascotte: stati vuoti |
| Lumaca | Prestiti, senza rimprovero |
| Lucciola | Notifiche |
| Tarlo | Errori e 404 |
| Talpa, scoiattolo, cincia, rana | Abitanti dei luoghi e degli stati vuoti |

Mai sopra titoli, dati o bottoni; mai sopra copertine vere.

## Icone

Icone pixel in `components/icons.tsx`, in `currentColor`. Ogni icona di stato va con la sua parola; le icone senza testo hanno un `aria-label`.

## Copertine

Le copertine vere si mostrano intere, con un contorno e senza filtri. Senza immagine, o quando non si carica, il libro è rilegato in tela: colore (`coverTone`) e oggetto stampato (`coverEmblem`) dipendono dal titolo e non cambiano mai. Da 80px di larghezza c'è un'etichetta di carta con titolo e autore, che scalano con la copertina.
