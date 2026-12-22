// ─── Ablauf-Art „Morgen mit Manni“ · Privat (22.12., MANNI_5X_PLAN.md › A4) ───────────────────────────────────────────────────────────────
// Dieselbe Fabrik wie ./morgen.ts, aber ohne Vertrieb: Welt · Dein Tag · Routinen · Familie · Freigaben. Eigene feste Kennung (`morgen-privat`),
// eigener Bestand `ablaeufe--<haushalt>--privat` — nie gemischt.

import type { AblaufArt } from '../typen';
import { morgenArt } from './morgen';

export const MORGEN_PRIVAT: AblaufArt = morgenArt('privat');
