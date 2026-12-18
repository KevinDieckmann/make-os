// ─── Ablauf-Art „Ziele-Review · Privat“ (18.12., Vision Control, Paket A5a) — Bereich Privat; Mechanik in ./ziele-review.ts ──────────────────
import type { AblaufArt } from '../typen';
import { zieleReviewFuer } from './ziele-review';

export const ZIELE_REVIEW_PRIVAT_ART = 'ziele-review-privat';
export const ZIELE_REVIEW_PRIVAT: AblaufArt = zieleReviewFuer('privat', ZIELE_REVIEW_PRIVAT_ART, 'Ziele-Review · Privat',
  'Die privaten Ziele des Monats oder Quartals nacheinander: Stand, Meilensteine, nächster Schritt; neuer Fortschritt nur auf ein Ja.');
