// ─── Brevo — Automatik: Mails, die der Empfänger SELBST auslöst (13.11.2026 spät, Paket 2) ────────────────────────────────────────────────
// Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo ist nur noch Versand über die Schnittstelle.“ Vorerst geht alles per Klick (Akte, Werkstatt-
// Freigabe). Die EINZIGEN automatischen Mails sind die, die der Empfänger selbst angestoßen hat — eng wie die bestehenden Ausnahmen von Regel 3:
//   · Double-Opt-in-Bestätigung nach dem Newsletter-Formular (Vorlage „doi“, Vorgabe EINW-01) — lib/newsletter/versand.ts
//   · Termin-Bestätigung nach der Freigabe einer Buchung (Vorlage „termin“, Vorgabe TERMIN-01) — lib/kalender/buchung-ablauf.ts
// Alles andere aus Prozess-Läufen bleibt Vorschlag → Klick (Werkstatt-Baustein „Mail über Brevo-Vorlage“).
//
// Schalter (Server-.env): `BREVO_AUTOMATIK=1` UND `BREVO_SCHREIBEN=1` UND Schlüssel — Vorgabe aus; dann bleibt alles bit-gleich wie vorher
// (Double-Opt-in über das Inbox-Postfach, keine Termin-Mail). Kürzel je Zweck an EINER Stelle (`AUTOMATIK_VORGABE`), je Instanz über
// `BREVO_VORLAGE_DOI` / `BREVO_VORLAGE_TERMIN` umstellbar (Form wie TERMIN-01, sonst gilt die Vorgabe).
//
// Prüfungen (dieselben wie beim Senden per Klick, lib/brevo/senden-server.ts): Vorlage gemerkt, eindeutig, in Brevo aktiv, NICHT „Anwalt“ (die
// zweite Bestätigung kann eine Automatik nicht geben), Pflicht-Platzhalter vorhanden; Empfänger nicht eingeschränkt (Art. 18), keine Werbesperre;
// die Mail-Ampel nur, wenn der Zweck sie verlangt (Termin: ja; Double-Opt-in: nein — die Bestätigungsmail IST der Einwilligungsweg, ohne Werbung).
// Ergebnis `nicht` mit Grund → der Aufrufer nimmt seinen bisherigen Weg (bzw. sendet nichts). Nie der Mailtext in MAKE OS; die messageId
// steht an der Aktivität (`Aktivitaet.brevo`, gleiche Spur wie per Klick) bzw. an der Newsletter-Anmeldung (`mailBrevo`).

import { BrevoApiFehler, BrevoBudgetErschoepft, BrevoUeberlastet, brevoSchreiben, brevoSchreibenAn, kurzerFehler } from './api';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { ladeVorlagen } from './vorlagen-server';
import { brauchtAnwaltBestaetigung, KUERZEL_FORM, MESSAGE_ID_FORM, paramNamen, vorlageNachKuerzel, VORLAGEN_GRENZEN, type BrevoMailSpur, type BrevoVorlage } from './vorlagen';
import { kontakteFuerVerarbeitung } from '@/lib/crm/verarbeitung';
import { adressIndex } from '@/lib/gmail/zuordnung';
import { adresseNorm, alleAdressen } from '@/lib/crm/emails';
import { kanalStatus } from '@/lib/crm/recht';
import { ladeCrm } from '@/lib/crm/speicher';
import { aendereKontakte } from '@/lib/crm/kartei-schreiben';
import { wendeAktivitaetAn, type Kontakt } from '@/lib/make-one/crm';
import { localDay, tagePlus } from '@/lib/zeit';

export type AutomatikZweck = 'doi' | 'termin';

/** Die Vorgabe-Kürzel je Zweck — die EINE Stelle. */
export const AUTOMATIK_VORGABE: Readonly<Record<AutomatikZweck, string>> = { doi: 'EINW-01', termin: 'TERMIN-01' };
const UMGEBUNG: Readonly<Record<AutomatikZweck, string>> = { doi: 'BREVO_VORLAGE_DOI', termin: 'BREVO_VORLAGE_TERMIN' };
/** Platzhalter, ohne die eine Vorlage für den Zweck nicht taugt (Double-Opt-in ohne Link wäre eine Mail ohne Bestätigungsweg). */
const PFLICHT: Readonly<Record<AutomatikZweck, readonly string[]>> = { doi: ['link'], termin: [] };

/** Automatik an? Nur mit Schlüssel, `BREVO_SCHREIBEN=1` und `BREVO_AUTOMATIK=1`. */
export const automatikAn = (env: Umgebung = process.env): boolean => env.BREVO_AUTOMATIK === '1' && brevoSchreibenAn(env) && brevoKonfiguriert(env);

/** Das Kürzel für einen Zweck (Umgebung, sonst Vorgabe). */
export function automatikKuerzel(zweck: AutomatikZweck, env: Umgebung = process.env): string {
  const t = (env[UMGEBUNG[zweck]] ?? '').trim().toUpperCase();
  return KUERZEL_FORM.test(t) ? t : AUTOMATIK_VORGABE[zweck];
}

export type AutomatikGrund =
  | 'aus' | 'vorlage-fehlt' | 'vorlage-inaktiv' | 'vorlage-anwalt' | 'platzhalter-fehlt' | 'adresse' | 'eingeschraenkt' | 'werbesperre' | 'ampel-rot' | 'brevo-fehler';

/** Warum eine automatische Mail nicht raus ist — als Satz für Glocke und Ansicht (nie Adresse, nie Brevo-Fehlertext). */
export const AUTOMATIK_GRUND_TEXT: Record<AutomatikGrund, string> = {
  'aus': 'Brevo ist nicht eingerichtet bzw. die Automatik ist aus.',
  'vorlage-fehlt': 'Die Brevo-Vorlage für diesen Zweck fehlt.',
  'vorlage-inaktiv': 'Die Brevo-Vorlage ist nicht aktiv.',
  'vorlage-anwalt': 'Die Brevo-Vorlage wartet noch auf die anwaltliche Prüfung.',
  'platzhalter-fehlt': 'Für die Vorlage fehlen Angaben (Platzhalter).',
  'adresse': 'Die E-Mail-Adresse ist ungültig.',
  'eingeschraenkt': 'Die Verarbeitung der Person ist eingeschränkt (Art. 18).',
  'werbesperre': 'Für die Adresse gilt eine Werbesperre.',
  'ampel-rot': 'Die Mail-Ampel der Person steht auf Rot.',
  'brevo-fehler': 'Brevo hat die Mail abgelehnt.',
};

export type AutomatikErgebnis =
  | { ok: true; messageId: string; vorlage: Pick<BrevoVorlage, 'id' | 'kuerzel' | 'betreff'>; kontaktId?: string }
  | { ok: false; grund: AutomatikGrund; /** true = sicher nichts rausgegangen (nicht angefragt bzw. von Brevo abgelehnt); false = unklar (`sicherUngesendet`). */ ungesendet: boolean; fehler?: string };

/**
 * Prüfung 14.11.: kam bei Brevo SICHER nichts an? Ja nur, wenn die Anfrage Brevo nie erreichte (Schreib-/Lauf-Budget, nicht eingerichtet,
 * Pfad/Host) oder Brevo sie ausdrücklich ablehnte (4xx, 401, 429). 5xx, Zeitüberschreitung, Netzfehler und Unbekanntes sind UNKLAR — die Mail
 * kann trotzdem raus sein; dann springt kein zweiter Weg ein (sonst bekäme der Empfänger sie doppelt).
 */
export function sicherUngesendet(e: unknown): boolean {
  if (e instanceof BrevoUeberlastet || e instanceof BrevoBudgetErschoepft) return true;
  return e instanceof BrevoApiFehler && !e.vorlaeufig;
}

const ADRESSE = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[A-Za-z]{2,24}$/;
const nameSauber = (s: string | undefined): string => String(s ?? '').replace(/[\u0000-\u001f\u007f"<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

/** Rein: welche Vorlage für den Zweck taugt — oder warum nicht. */
export function automatikVorlage(vorlagen: readonly BrevoVorlage[], zweck: AutomatikZweck, env: Umgebung = process.env): { ok: true; vorlage: BrevoVorlage } | { ok: false; grund: AutomatikGrund } {
  const v = vorlageNachKuerzel(vorlagen, automatikKuerzel(zweck, env));
  if (!v) return { ok: false, grund: 'vorlage-fehlt' };
  if (!v.aktiv) return { ok: false, grund: 'vorlage-inaktiv' };
  if (brauchtAnwaltBestaetigung(v)) return { ok: false, grund: 'vorlage-anwalt' };
  const da = new Set(paramNamen(v));
  if (PFLICHT[zweck].some(p => !da.has(p))) return { ok: false, grund: 'platzhalter-fehlt' };
  return { ok: true, vorlage: v };
}

/** Rein: nur Werte für Platzhalter, die die Vorlage trägt — ohne Steuerzeichen, über der Grenze weg (nie gekürzt in die Mail). */
export function automatikParams(v: Pick<BrevoVorlage, 'platzhalter'>, werte: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const aus: Record<string, string> = {};
  for (const n of paramNamen(v)) {
    const w = String(werte[n] ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (w && w.length <= VORLAGEN_GRENZEN.paramWert) aus[n] = w;
  }
  return aus;
}

/**
 * EINE automatische Mail. `email` kommt immer aus dem gespeicherten Bestand des Aufrufers (Anmeldung, Buchung), nie aus einer Anfrage.
 * `ampel: true` prüft zusätzlich die Mail-Ampel des Kontakts (rot → nichts). Mit Kontakt zur Adresse: Aktivität `mail` mit Spur (`von` = `person`).
 */
export async function automatikSenden(o: {
  zweck: AutomatikZweck; email: string; name?: string; werte: Readonly<Record<string, string | undefined>>;
  ampel: boolean; person: string; env?: Umgebung; jetzt?: string;
}): Promise<AutomatikErgebnis> {
  const env = o.env ?? process.env;
  const nicht = (grund: AutomatikGrund, fehler?: string): AutomatikErgebnis => ({ ok: false, grund, ungesendet: true, ...(fehler ? { fehler } : {}) });
  if (!automatikAn(env)) return nicht('aus');
  const an = String(o.email ?? '').trim().toLowerCase();
  if (!ADRESSE.test(an)) return nicht('adresse');
  const wahl = automatikVorlage((await ladeVorlagen()).vorlagen, o.zweck, env);
  if (!wahl.ok) return nicht(wahl.grund);
  const v = wahl.vorlage;
  const params = automatikParams(v, o.werte);
  if (PFLICHT[o.zweck].some(p => !params[p])) return nicht('platzhalter-fehlt');
  // Art. 18 / Werbesperre / Ampel — auf dem frischen Stand der Kartei (auch eingeschränkte Personen, damit sie erkannt werden).
  const [kontakte, crm] = await Promise.all([kontakteFuerVerarbeitung({ mitEingeschraenkten: true }), ladeCrm()]);
  // Prüfung 14.11.: ALLE Akten, die diese Adresse tragen (Haupt- oder weitere Adresse, auch Sammeladressen) — eine Adresse kann an mehreren
  // Akten hängen; ist EINE davon eingeschränkt, gesperrt oder (wo verlangt) rot, geht nichts raus. Der Vermerk hängt weiter an der ersten Akte.
  const norm = adresseNorm(an);
  const alle = kontakte.filter(x => alleAdressen(x).includes(norm));
  const k: Kontakt | undefined = adressIndex(kontakte).get(an);
  if (alle.some(x => x.eingeschraenkt)) return nicht('eingeschraenkt');
  if (alle.some(x => x.werbesperre)) return nicht('werbesperre');
  if (o.ampel) for (const x of alle) {
    const s = kanalStatus(x, 'mail', {
      hatMandat: crm.mandate.some(m => m.status === 'aktiv' && m.kontaktIds.includes(x.id)),
      firma: crm.firmen.find(f => f.id === x.firmaId),
    });
    if (s.farbe === 'rot') return nicht('ampel-rot', s.grund);
  }
  const name = nameSauber(o.name) || (k ? nameSauber(`${k.vorname ?? ''} ${k.nachname ?? ''}`) : '');
  let messageId = '';
  try {
    const r = await brevoSchreiben<{ messageId?: unknown }>('/smtp/email', {
      templateId: v.id, to: [{ email: an, ...(name ? { name } : {}) }], ...(Object.keys(params).length ? { params } : {}),
    }, { env });
    if (!r) return nicht('aus');
    const mid = r.json?.messageId;
    messageId = typeof mid === 'string' && MESSAGE_ID_FORM.test(mid) ? mid : '';
  } catch (e) {
    return { ok: false, grund: 'brevo-fehler', ungesendet: sicherUngesendet(e), fehler: kurzerFehler(e) };
  }
  if (k) {
    const spur: BrevoMailSpur | undefined = messageId ? { messageId, vorlageId: v.id, ...(v.kuerzel ? { kuerzel: v.kuerzel } : {}) } : undefined;
    const text = `${v.kuerzel ? `${v.kuerzel} · ` : ''}${v.betreff || v.name}`.slice(0, 300);
    const jetzt = o.jetzt ?? new Date().toISOString();
    // Wirft nie bis zum Aufrufer: die Mail ist raus — die Aktivität ist nur der Vermerk.
    await aendereKontakte<{ kontakte: Kontakt[] }>(cur => {
      const f = cur ?? { kontakte: [] };
      const i = f.kontakte.findIndex(x => x.id === k.id);
      if (i < 0) return f;
      if (spur && (f.kontakte[i].aktivitaeten ?? []).some(a => a.brevo?.messageId === spur.messageId)) return f;
      // Nur ein Vermerk: eine automatische Bestätigung bewegt weder Stufe noch Wiedervorlage noch „letzter Kontakt“ (kein Gespräch von uns).
      const alt = f.kontakte[i];
      const neu = wendeAktivitaetAn(alt, { art: 'mail', text, von: o.person, ...(spur ? { brevo: spur } : {}) }, localDay(), jetzt, tagePlus);
      const { stufe: _s, wiedervorlage: _w, letzterKontakt: _l, ...rest } = neu;
      f.kontakte[i] = { ...rest, stufe: alt.stufe, ...(alt.wiedervorlage ? { wiedervorlage: alt.wiedervorlage } : {}), ...(alt.letzterKontakt ? { letzterKontakt: alt.letzterKontakt } : {}) };
      return f;
    }, { art: 'system' }).catch(e => {
      // Die Mail ist raus — nur der Vermerk fehlt. Nie verschlucken (Prüfung 14.11.): sichtbar im Log, ohne Adresse.
      console.error('[brevo-automatik] Vermerk an der Akte nicht geschrieben', { kontaktId: k.id, vorlageId: v.id, fehler: e instanceof Error ? e.name : 'unbekannt' });
    });
  }
  return { ok: true, messageId, vorlage: { id: v.id, kuerzel: v.kuerzel, betreff: v.betreff }, ...(k ? { kontaktId: k.id } : {}) };
}
