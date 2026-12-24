# ADR-0011: Grafica in pixel art, condivisa con Funghesca

- **Stato:** Proposta
- **Data:** 2026-12-24

## Contesto

La direzione "Sottobosco" di D0 (schede arrotondate, contorni d'inchiostro, ombre piene spostate) funzionava ma assomigliava a tante app generate, e le creature erano segnaposto in attesa della D4. L'utente ha chiesto una grafica più "vera", nello stile dell'altro suo progetto, Funghesca: un gioco in pixel art che usa già la palette di Libresca.

## Decisione

L'app usa i disegni di Funghesca: un luogo del bosco in testa a ogni pagina, cartelli e bottoni di legno, biglietti di carta strappata, creature come avatar. I testi da leggere restano in un carattere da libro, Literata, su carta senza trama. Uno script (`tools/pixel_art/build.py`) genera tutte le immagini da una copia degli sprite.

## Alternative considerate

- **Ritoccare "Sottobosco":** il problema era la grammatica di schede e pillole, non i colori.
- **Interfaccia tutta in pixel, testi compresi:** bella in un gioco, faticosa in un'app piena di titoli e note.
- **Leggere gli sprite dalla repo di Funghesca durante la build:** legherebbe ogni deploy a un'altra repo. La copia si aggiorna quando serve.

## Conseguenze

- Le creature della D4 ci sono già, e le due app hanno la stessa identità.
- Un disegno nuovo richiede lo script Python; la CI non lo esegue, quindi i file generati vanno committati.
- Le cornici usano `border-image`: nell'app mobile (F5) serviranno immagini a nove parti al loro posto. I token restano gli stessi.
- Gli sprite e il font copiati da Funghesca sono MIT, a differenza delle altre illustrazioni di Libresca (`ASSETS_LICENSE.md`).
