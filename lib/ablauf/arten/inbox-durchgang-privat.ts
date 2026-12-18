// ─── Ablauf-Art „Inbox-Durchgang“ · Privat (18.12., Vision Control, Paket A5b) ──────────────────────────────────────────────────────────────
// Dieselben Schritte wie ./inbox-durchgang.ts, aber nur auf den Privat-Postfächern (`stromFuer` mit Sicht Privat). Eigene feste Kennung
// (`inbox-durchgang-privat`), eigener Bestand `ablaeufe--<haushalt>--privat` — nie gemischt.

import type { AblaufArt } from '../typen';
import { inboxDurchgangArt } from './inbox-durchgang';

export const INBOX_DURCHGANG_PRIVAT: AblaufArt = inboxDurchgangArt('privat');
