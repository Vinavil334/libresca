# ADR-0013: Iscrizione con email e password

- **Stato:** Accettata
- **Data:** 2026-12-28

## Contesto

Con l'[ADR-0006](0006-accesso-a-costo-zero.md) si entrava solo con Google, e chi non ha un account Google restava fuori. Una password richiede di spedire email, per confermare l'indirizzo e per sostituire una password dimenticata, e le email integrate di Supabase arrivano solo ai membri del team del progetto. Un dominio proprio resta fuori finché l'app è privata.

## Decisione

Accanto a Google si può entrare con email e password. Le email partono da una casella Gmail, collegata a Supabase come SMTP personalizzato con una password per le app: non costa nulla e non serve un dominio.

- **La conferma dell'email è obbligatoria.** Supabase unisce da solo gli account con la stessa email. Senza conferma, chi registra per primo l'indirizzo di un altro terrebbe una password valida sull'account che il proprietario apre poi con Google.
- **Il link dell'email apre una pagina con un pulsante** (`/auth/confirm`), e solo il pulsante lo usa: vale una volta, e i filtri antispam aprono i link da soli. Usa `token_hash`, quindi funziona anche su un dispositivo diverso da quello dell'iscrizione.
- **L'invito viaggia con l'account**, nei metadati scritti all'iscrizione: chi conferma da un altro dispositivo lo ritrova. Serve a diventare subito amici; l'iscrizione è aperta (F5.10), e con `invite_only` servirebbe anche a entrare.
- **Chi esiste non si scopre:** iscrizione e recupero rispondono allo stesso modo per un indirizzo già registrato o sconosciuto.
- **Password:** da 8 caratteri a 72 byte (il limite di bcrypt). Cambiarla chiude le sessioni sugli altri dispositivi.

## Alternative considerate

- **Password senza conferma né recupero:** nessuna email, ma espone gli account Google come descritto sopra, e chi dimentica la password perde la Tana.
- **Servizio email dedicato (Resend, Brevo e simili):** consegna migliore, ma dà il meglio con un dominio proprio. Si riprende in F5.6; cambia solo la configurazione SMTP.
- **Magic link o codice via email, senza password:** ogni accesso dipenderebbe dalla posta, e la richiesta era una password.

## Conseguenze

- Una configurazione nel pannello di Supabase, descritta in `docs/ARCHITECTURE.md`. Senza, l'iscrizione via email fallisce con un messaggio; Google continua a funzionare.
- Le email arrivano dall'indirizzo Gmail scelto, e possono finire nello spam.
- I limiti di Supabase per indirizzo IP valgono per tutta l'app, perché le richieste partono dal server web: bastano per pochi amici, da rivedere all'apertura (F5).
- I testi delle email stanno in `supabase/templates/` e vanno ricopiati a mano nel pannello quando cambiano.
