// ─── Kampagnen-Reihe vorab freigeben · Kalt-Mail auf eigenes Risiko (19.12.) ──────────────────────────────────────────────────────────
// Entscheidungen des Inhabers 19.12. (Klickrunden): „Ganze Reihe, Texte vorab“ — EIN Klick gibt die ganze Mail-Reihe einer Kampagne frei; der Takt
// setzt einen später entstandenen Entwurf genau dann ohne Klick auf „freigegeben“, wenn Vorlage + Empfänger + Postfach zum Fingerabdruck passen.
// „Kalt-Mail auf mein Risiko“ — die erste Mail darf auch ohne Einwilligung an geschäftliche Adressen gehen, über den VORHANDENEN Schalter „eigenes
// Risiko“ (lib/funde/einrichten.ts), mit Tagesgrenzen 30 je Kampagne / 100 je Instanz und bis zu drei Nachfass-Mails.
// Rein (kein Speicher, kein Netz): Freemail-Liste, Fingerabdrücke, Entscheid, Grenzen, Texte. Gespeichert und entschieden wird im Kampagnen-Motor
// (lib/crm/kampagnen-motor.ts › `reiheVorabFreigeben`, `sequenzenFortschreiben`, `versenden`). Keine Rechtsberatung — einmal anwaltlich gegenlesen.
import { createHash } from 'node:crypto';
import { HERKUNFT, type Herkunft } from '@/lib/make-one/crm';
import { KALT_HINWEIS, KALT_TAGESGRENZEN } from './kampagnen-post';

/** Steht sichtbar an der Kampagne, an der Karte und an jeder Kalt-Mail im Stapel. */
export const KALT_RISIKO_TEXT = KALT_HINWEIS;

/**
 * Freemail-Anbieter — an diese Domains geht NIE eine Kalt-Mail (Privatpersonen bzw. nicht erkennbar geschäftlich). Daten, nicht Regeln: neue Domain =
 * eine Zeile hier + Fall in tests/kampagnen-reihe.test.ts. Verglichen wird die ganze Domain und jede Ober-Domain (z. B. „mail.gmx.net“ → „gmx.net“).
 */
export const FREEMAIL_DOMAINS: readonly string[] = [
  'gmail.com', 'googlemail.com',
  'gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch', 'gmx.com',
  'web.de',
  't-online.de',
  'yahoo.com', 'yahoo.de', 'ymail.com', 'rocketmail.com',
  'outlook.com', 'outlook.de', 'hotmail.com', 'hotmail.de', 'live.com', 'live.de', 'msn.com',
  'icloud.com', 'me.com', 'mac.com',
  'freenet.de',
  'aol.com', 'aol.de',
  'posteo.de', 'posteo.net',
  'mail.de',
  'arcor.de', 'online.de', '1und1.de', 'vodafone.de', 'email.de', 'proton.me', 'protonmail.com', 'mailbox.org', 'gmx.info',
];

const ADRESSE = /^[^\s@<>"',;]+@([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)$/;

/** Domain einer schlichten Adresse (klein) — sonst null. */
export function domainVon(email: string | undefined | null): string | null {
  const m = (email ?? '').trim().toLowerCase().match(ADRESSE);
  return m ? m[1] : null;
}
/** Freemail-Adresse (auch Unterdomains eines Anbieters)? Eine unlesbare Adresse zählt wie Freemail (fail-closed). */
export function istFreemail(email: string | undefined | null): boolean {
  const d = domainVon(email);
  if (!d) return true;
  const teile = d.split('.');
  for (let i = 0; i < teile.length - 1; i++) if (FREEMAIL_DOMAINS.includes(teile.slice(i).join('.'))) return true;
  return false;
}
/** Geschäftliche Adresse = gültige Adresse, die keine Freemail ist. Nur an sie geht eine Kalt-Mail. */
export const istGeschaeftlich = (email: string | undefined | null): boolean => !!domainVon(email) && !istFreemail(email);

/** Tagesgrenzen der Kalt-Mail (Einstellung des Motors; Vorgaben des Inhabers 19.12.). Die Grenze je Postfach gilt zusätzlich. */
export const KALT_GRENZEN = { jeKampagneVorgabe: KALT_TAGESGRENZEN.jeKampagne, gesamtVorgabe: KALT_TAGESGRENZEN.gesamt, max: KALT_TAGESGRENZEN.max } as const;
/** Kalt-Reihe: erste Mail + höchstens drei Nachfass-Mails ohne Reaktion (Tag 0, 3, +5, +7 = Tag 0 · 3 · 8 · 15). Eine Antwort stoppt die Reihe. */
export const KALT_MAILS_MAX = 4;
export const KALT_TAGE: readonly number[] = [0, 3, 8, 15];
/** Höchstens so viele Ziele je Vorab-Freigabe (Fingerabdrücke liegen je Ziel; darüber 413). */
export const REIHE_ZIELE_MAX = 500;

/** Zähler-Schlüssel der Kalt-Grenzen im Bestand (`tage`, beginnt mit dem Tag — die Wochen-Säuberung nimmt sie mit). */
export const kaltSchluessel = (tag: string, kampagneId: string): string => `${tag}|kalt|${kampagneId}`;
export const kaltGesamtSchluessel = (tag: string): string => `${tag}|kalt|*`;

/** Fingerabdruck der VORLAGE eines Schritts (Wortlaut der Karte). */
export function vorlageAbdruck(v: { kampagneId: string; schrittId: string; betreff: string; text: string }): string {
  return createHash('sha256').update(JSON.stringify(['kampagnen-reihe-vorlage-1', v.kampagneId, v.schrittId, v.betreff, v.text])).digest('base64url');
}
/** Fingerabdruck eines Empfängers der Reihe: Ziel + Adresse + Postfach (nie Klartext gespeichert). */
export function zielAbdruck(v: { kampagneId: string; ziel: { art: string; id: string }; email: string; postfach: string }): string {
  return createHash('sha256').update(JSON.stringify(['kampagnen-reihe-ziel-1', v.kampagneId, v.ziel.art, v.ziel.id, v.email.trim().toLowerCase(), v.postfach])).digest('base64url');
}

/**
 * Fingerabdruck der eingesetzten WERTE eines Ziels (Platzhalter wie Anrede, Vorname, Betrieb, Befund, Absender + ob der Art.-14-Hinweis angehängt wird) —
 * Sicherheitsprüfung 20.12.: die Werte kommen beim Versand frisch aus der Kartei; ändern sie sich nach dem Klick, ist der Wortlaut nicht mehr der freigegebene.
 * `heute` zählt nicht (Datum, keine Kartei-Angabe). Nie Klartext gespeichert.
 */
export function werteAbdruck(v: { kampagneId: string; ziel: { art: string; id: string }; werte: Record<string, string | undefined>; fremddaten: boolean }): string {
  const w = Object.entries(v.werte).filter(([k, x]) => k !== 'heute' && x !== undefined).sort(([a], [b]) => a.localeCompare(b));
  return createHash('sha256').update(JSON.stringify(['kampagnen-reihe-werte-1', v.kampagneId, v.ziel.art, v.ziel.id, w, v.fremddaten])).digest('base64url');
}
/** Fingerabdruck der Pflicht-Fußzeile (Absender-/Impressumszeile) und des Art.-14-Texts, wie sie beim Klick galten. */
export function fussAbdruck(v: { kampagneId: string; fusszeile: string | null; art14: string }): string {
  return createHash('sha256').update(JSON.stringify(['kampagnen-reihe-fuss-1', v.kampagneId, (v.fusszeile ?? '').trim(), v.art14.trim()])).digest('base64url');
}
export const WERTE_GEAENDERT = 'Werte geändert';

/** Die vorab freigegebene Reihe einer Kampagne (im Bestand `kampagnen-post--<h>` › `reihen[kampagneId]`). Nur Kennungen und Fingerabdrücke. */
export interface ReiheFreigabe {
  /** Wer per Klick aus der eigenen Sitzung freigab (Speichername). */
  von: string;
  am: string;
  postfach: string;
  /** Schalter „Automatische Kampagnen-Reihen“ war beim Klick an — nur dann setzt der Takt später Entwürfe ohne Klick frei. */
  automatik: boolean;
  /** Kalt-Mail auf eigenes Risiko (Stand des Schalters beim Klick). */
  kalt?: { seit: string; von: string };
  /** Vorlage je Mail-Schritt (Schritt-Kennung → Fingerabdruck). */
  stufen: Record<string, string>;
  /** Empfänger (`art:id` → Fingerabdruck aus Ziel + Adresse + Postfach). */
  ziele: Record<string, string>;
  /** 20.12.: eingesetzte Werte je Ziel (`art:id` → `werteAbdruck`). Fehlt das Feld (Altbestand), greift die Vorab-Freigabe nicht — Einzelklick. */
  werte?: Record<string, string>;
  /** 20.12.: Fußzeile + Art.-14-Text beim Klick (`fussAbdruck`). Fehlt das Feld (Altbestand), greift die Vorab-Freigabe nicht — Einzelklick. */
  fuss?: string;
  /** Herkunft der Empfänger, gezählt (Etikett → Anzahl) — sichtbar an der Kampagne. */
  herkunft?: Record<string, number>;
  /** Zurückgenommen (bleibt als Nachweis stehen). */
  zurueck?: { am: string; von: string };
}

export const zielKey = (z: { art: string; id: string }): string => `${z.art}:${z.id}`;

/** Säubern beim Lesen (Unbekanntes fällt weg, Form bleibt). */
export function reihenSaeubern(v: unknown): Record<string, ReiheFreigabe> {
  if (!v || typeof v !== 'object') return {};
  const raus: Record<string, ReiheFreigabe> = {};
  const txt = (x: unknown) => (typeof x === 'string' ? x.slice(0, 120) : '');
  const karte = (x: unknown): Record<string, string> => (x && typeof x === 'object' ? Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([k, w]) => k.length <= 200 && typeof w === 'string').map(([k, w]) => [k, (w as string).slice(0, 100)])) : {});
  for (const [id, roh] of Object.entries(v as Record<string, unknown>)) {
    const o = roh && typeof roh === 'object' ? roh as Record<string, unknown> : null;
    if (!o || !txt(o.von) || !txt(o.am) || !txt(o.postfach)) continue;
    const kalt = o.kalt && typeof o.kalt === 'object' ? o.kalt as Record<string, unknown> : null;
    const zur = o.zurueck && typeof o.zurueck === 'object' ? o.zurueck as Record<string, unknown> : null;
    const her = o.herkunft && typeof o.herkunft === 'object' ? Object.fromEntries(Object.entries(o.herkunft as Record<string, unknown>).filter(([, n]) => Number.isInteger(n)).map(([k, n]) => [k.slice(0, 60), n as number])) : null;
    raus[id] = {
      von: txt(o.von), am: txt(o.am), postfach: txt(o.postfach), automatik: o.automatik === true, stufen: karte(o.stufen), ziele: karte(o.ziele),
      ...(o.werte && typeof o.werte === 'object' ? { werte: karte(o.werte) } : {}),
      ...(txt(o.fuss) ? { fuss: txt(o.fuss) } : {}),
      ...(kalt && txt(kalt.seit) && txt(kalt.von) ? { kalt: { seit: txt(kalt.seit), von: txt(kalt.von) } } : {}),
      ...(her && Object.keys(her).length ? { herkunft: her } : {}),
      ...(zur && txt(zur.am) && txt(zur.von) ? { zurueck: { am: txt(zur.am), von: txt(zur.von) } } : {}),
    };
  }
  return raus;
}

/** Etikett der Herkunft (vorhandene Liste `HERKUNFT`); ohne Angabe ein fester Satz — nie leer, nie geraten. */
export const HERKUNFT_FEHLT = 'Herkunft nicht vermerkt';
export function herkunftEtikett(h: Herkunft | string | undefined): string {
  return HERKUNFT.find(x => x.id === h)?.label ?? HERKUNFT_FEHLT;
}

/** Darf eine Mail an dieses Ziel als Kalt-Mail laufen (rote bzw. gelbe Ampel)? Rein; `null` = ja, sonst der Grund. */
export function kaltGrund(e: { kalt: boolean; risikoAn: boolean; email?: string; sperre?: string; widerspruch?: boolean }): string | null {
  if (!e.kalt) return 'keine Kalt-Reihe';
  if (!e.risikoAn) return '„eigenes Risiko“ ist aus';
  if (e.sperre) return e.sperre;
  if (e.widerspruch) return 'Einwilligung widerrufen (Widerspruch)';
  if (!e.email) return 'keine Mail-Adresse';
  if (!istGeschaeftlich(e.email)) return 'keine geschäftliche Adresse (Freemail)';
  return null;
}

/** Läge der Entwurf so, wie er vorab freigegeben wurde? EIN Entscheid für den Takt. Rein; `null` = ohne Klick freigeben, sonst der Grund (Einzelklick). */
export function reiheEntscheid(e: {
  reihe: ReiheFreigabe | undefined; schalterAn: boolean; angehalten: boolean; darf: boolean; postfachOk: boolean;
  vorlage: { kampagneId: string; schrittId: string; betreff: string; text: string };
  ziel: { art: string; id: string }; email?: string; bearbeitet?: boolean; fehler?: boolean;
  /** 20.12.: Abdrücke von heute (`werteAbdruck` des Ziels, `fussAbdruck`) — weicht einer vom Klick ab oder fehlt er, gilt „Werte geändert“ (Einzelklick). */
  werte?: string; fuss?: string;
  ampel: 'gruen' | 'gelb' | 'rot'; kaltOk: boolean;
}): string | null {
  const r = e.reihe;
  if (!r || r.zurueck) return 'keine Vorab-Freigabe';
  if (!r.automatik) return 'ohne Automatik freigegeben';
  if (!e.schalterAn) return 'Schalter „Automatische Kampagnen-Reihen“ aus';
  if (e.angehalten) return 'Not-Aus';
  if (!e.darf) return 'die freigebende Person darf nicht mehr steuern';
  if (!e.postfachOk) return 'Postfach nicht mehr nutzbar';
  if (e.fehler) return 'Entwurf mit Fehler';
  if (e.bearbeitet) return 'Entwurf von Hand geändert';
  const s = r.stufen[e.vorlage.schrittId];
  if (!s || s !== vorlageAbdruck(e.vorlage)) return 'Vorlage weicht vom freigegebenen Wortlaut ab';
  const z = r.ziele[zielKey(e.ziel)];
  if (!z || !e.email || z !== zielAbdruck({ kampagneId: e.vorlage.kampagneId, ziel: e.ziel, email: e.email, postfach: r.postfach })) return 'Empfänger bzw. Adresse weicht ab';
  if (!reiheWerteGleich(r, e.ziel, e.werte, e.fuss)) return WERTE_GEAENDERT;
  if (e.ampel !== 'gruen' && !e.kaltOk) return e.ampel === 'rot' ? 'Kanal-Ampel rot' : 'Kanal-Ampel gelb';
  return null;
}

/** Stimmen eingesetzte Werte und Fußzeile mit dem Klick überein? Fehlt ein Abdruck (Altbestand bzw. nicht gerechnet) → nein (fail-closed). Rein. */
export function reiheWerteGleich(r: ReiheFreigabe, ziel: { art: string; id: string }, werte: string | undefined, fuss: string | undefined): boolean {
  const w = r.werte?.[zielKey(ziel)];
  return !!w && !!werte && w === werte && !!r.fuss && !!fuss && r.fuss === fuss;
}

/** Eine Kalt-Reihe prüfen (vor der Vorab-Freigabe): höchstens vier Mails. Rein. */
export function kaltReihePruefen(mailSchritte: number): string | null {
  return mailSchritte > KALT_MAILS_MAX ? `Eine Kalt-Reihe hat höchstens ${KALT_MAILS_MAX} Mails (erste Mail + drei Nachfass-Mails, z. B. Tag ${KALT_TAGE.join(' · ')}).` : null;
}
