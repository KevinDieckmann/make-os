// ─── Kanal-Schlüssel für Telegram und WhatsApp (18.12., Bank-Audit) ─────────────────────────────────────────────────────────────────
// Bis 18.12. riefen Telegram (app/api/telegram/eingang) und die Manni-Nummer auf WhatsApp (lib/manni-whatsapp/eingang.ts) Manni mit dem
// Dienstschlüssel MAKE_OS_KEY an: wer den Telegram-/WhatsApp-Zugang einer Person hatte, sprach über den vollen Dienstweg. Seitdem reisen
// diese Aufrufe mit einem EINGESCHRÄNKTEN Schlüssel (Vorbild Zulieferer/Brücke): `MAKE_OS_KANAL_KEY` im Kopf `x-make-kanal`, dazu
// `x-make-kanal-art` (telegram | whatsapp) und `x-make-person`. Die Middleware nimmt ihn NUR von innen (Loopback/Docker-Netz), NUR für
// `POST /api/kimmi`, NUR mit gültiger Person und Art an — sie löscht den Schlüssel, lässt die Person durch und setzt die Marke
// `x-make-kanal-ok: <art>` (Client-Marken werden überall gelöscht). Nie der Dienstweg (`istDienst` bleibt falsch), nie eine andere Route.
// Übergang: ohne Kanal-Schlüssel rufen die Kanäle wie bisher mit MAKE_OS_KEY (HOI gelb, lib/hoi/lage.ts `zugangBefunde`).
// Rein und ohne Node-Module (Middleware = Edge-Laufzeit).

import { gleich } from './sitzung';
import { EINGESCHRAENKT_MIN } from './intern';

export type KanalArt = 'telegram' | 'whatsapp';
export const KANAL_ARTEN: readonly KanalArt[] = ['telegram', 'whatsapp'];

/** Kopf, in dem der Schlüssel reist (die Middleware löscht ihn immer). */
export const KANAL_KOPF = 'x-make-kanal';
/** Kopf mit der Art des Kanals (telegram | whatsapp). */
export const KANAL_ART_KOPF = 'x-make-kanal-art';
/** Marke, die NUR die Middleware setzt — Wert = Art des Kanals. */
export const KANAL_MARKE = 'x-make-kanal-ok';

/** Die einzigen Wege, die der Kanal-Schlüssel öffnet: das Manni-Gespräch. */
export const KANAL_WEGE: readonly { methode: string; pfad: RegExp }[] = [{ methode: 'POST', pfad: /^\/api\/kimmi$/ }];

export const kanalWegErlaubt = (methode: string, pfad: string): boolean => KANAL_WEGE.some(w => w.methode === methode && w.pfad.test(pfad));

/** Gültige Art oder null (rein). */
export const kanalArtAus = (x: unknown): KanalArt | null => (x === 'telegram' || x === 'whatsapp' ? x : null);

const PERSON = /^[a-z0-9-]{1,40}$/;
export const kanalPersonGueltig = (p: string | null | undefined): p is string => !!p && PERSON.test(p);

type Env = Record<string, string | undefined>;

/** Der Kanal-Schlüssel der Umgebung — leer bzw. kürzer als 24 Zeichen → null (dann gilt der Übergang mit MAKE_OS_KEY). */
export function kanalSchluessel(env: Env = process.env): string | null {
  const s = env.MAKE_OS_KANAL_KEY?.trim();
  return s && s.length >= EINGESCHRAENKT_MIN ? s : null;
}

/** Stimmt der mitgeschickte Schlüssel (zeitkonstant)? Nur für die Middleware. */
export function kanalKopfGueltig(kopf: string | null): boolean {
  const s = kanalSchluessel();
  return !!s && !!kopf && gleich(kopf, s);
}

/** Hat die Middleware diese Anfrage als Kanal durchgelassen? Art oder null (Schlüssel gesetzt UND Marke da). */
export function kanalDerAnfrage(req: { headers: { get(n: string): string | null } }): KanalArt | null {
  if (!kanalSchluessel()) return null;
  return kanalArtAus(req.headers.get(KANAL_MARKE));
}

/**
 * Köpfe für den Aufruf eines Kanals an Manni (`POST /api/kimmi`): mit Kanal-Schlüssel nur der eingeschränkte Weg, sonst (Übergang)
 * der Dienstschlüssel wie bis 18.12. Die Person reist immer mit (Regel 7).
 */
export function kanalKoepfe(person: string, art: KanalArt, env: Env = process.env): Record<string, string> {
  const s = kanalSchluessel(env);
  const basis = { 'Content-Type': 'application/json', 'x-make-person': person };
  return s ? { ...basis, [KANAL_KOPF]: s, [KANAL_ART_KOPF]: art } : { ...basis, 'x-make-key': env.MAKE_OS_KEY ?? '' };
}
