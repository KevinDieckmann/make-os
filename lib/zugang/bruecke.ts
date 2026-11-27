// ─── Brücke „Belegt“ — der eigene Schlüssel (27.11., Private App Etappe 4) ───────────────────────────────────────────────────────────
// Vorbild HOI (`MAKE_OS_KEY_HOI`) und Mac-Zulieferer: ein EINGESCHRÄNKTER Schlüssel, den die Middleware nur für genau eine Route annimmt
// (`GET /api/bruecke/belegt`) — er öffnet nie den Dienstweg, nie eine andere Route. Auf der PRIVATEN Instanz gesetzt (`MAKE_OS_BRUECKE_KEY`),
// derselbe Wert steht in der Business-Instanz (Leser lib/bruecke/leser.ts). Ohne Schlüssel (oder zu kurz) gibt es die Route nicht (404).
// Die Middleware prüft den Kopf `x-make-bruecke` zeitkonstant, löscht ihn und setzt `x-make-bruecke-ok: 1`; die Route fragt `istBruecke`.

import { gleich } from './sitzung';
import { EINGESCHRAENKT_MIN } from './intern';

/** Die einzige Route, die der Brücken-Schlüssel öffnet. */
export const BRUECKE_PFAD = /^\/api\/bruecke\/belegt$/;
/** Kopf, in dem der Schlüssel reist. */
export const BRUECKE_KOPF = 'x-make-bruecke';
/** Marke, die NUR die Middleware setzt (Client-Köpfe dieses Namens werden dort gelöscht). */
export const BRUECKE_MARKE = 'x-make-bruecke-ok';

/** Kopf an jeder echten Antwort der Route (auch „Person unbekannt“) — 404 ohne ihn heißt für den Leser: die Route gibt es dort nicht. */
export const BRUECKE_ANTWORT_MARKE = 'x-make-bruecke-antwort';

/** Der Brücken-Schlüssel der Umgebung — leer bzw. zu kurz → null (dann gibt es die Route nicht). */
export function brueckeSchluessel(): string | null {
  const s = process.env.MAKE_OS_BRUECKE_KEY?.trim();
  return s && s.length >= EINGESCHRAENKT_MIN ? s : null;
}

/** Hat die Middleware diese Anfrage mit dem Brücken-Schlüssel durchgelassen? (Schlüssel gesetzt UND Marke da.) */
export function istBruecke(req: Request): boolean {
  return !!brueckeSchluessel() && req.headers.get(BRUECKE_MARKE) === '1';
}

/** Stimmt der mitgeschickte Schlüssel (zeitkonstant)? Nur für die Middleware. */
export function brueckeKopfGueltig(kopf: string | null): boolean {
  const s = brueckeSchluessel();
  return !!s && !!kopf && gleich(kopf, s);
}
