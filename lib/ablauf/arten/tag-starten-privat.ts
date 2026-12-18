// ─── Ablauf-Art „Tag starten“ · Privat (18.12., Vision Control, Paket A5b) ─────────────────────────────────────────────────────────────────
// Dieselben Schritte wie ./tag-starten.ts (Briefing · Top 3 · Inbox-Blick · Abschluss), aber auf dem Privat-Bestand: Top 3 Privat, Briefing Privat,
// die Privat-Postfächer. Eigene feste Kennung (`tag-starten-privat`), eigener Bestand `ablaeufe--<haushalt>--privat` — nie gemischt.

import type { AblaufArt } from '../typen';
import { tagStartenArt } from './tag-starten';

export const TAG_STARTEN_PRIVAT: AblaufArt = tagStartenArt('privat');
