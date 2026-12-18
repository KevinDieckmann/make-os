// ─── Ablauf-Art „Freigaben-Durchgang“ · Privat (18.12., Gegenprüfung Punkt 3) ─────────────────────────────────────────────────────────────
// Dieselben Schritte wie ./freigaben-durchgang.ts, aber nur auf den Karten GENAU des Bereichs Privat (`genauImBereich`, Fach Privat des Stapels).
// Eigene feste Kennung (`freigaben-durchgang-privat`), eigener Bestand `ablaeufe--<haushalt>--privat` — nie gemischt. Schreibt nichts, legt keine Karte.

import type { AblaufArt } from '../typen';
import { freigabenDurchgangArt } from './freigaben-durchgang';

export const FREIGABEN_DURCHGANG_PRIVAT: AblaufArt = freigabenDurchgangArt('privat');
