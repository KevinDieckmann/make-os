// ─── Ablauf-Art „Termine nachbereiten“ (22.12., Vertrieb geschärft) — Bereich Business ─────────────────────────────────────────────────────
// „Wie lief's?“ als Runde: die vergangenen eigenen Business-Termine der letzten Tage ohne Nachbereitung — dieselbe Rechnung wie „Steht an“ auf Heute
// (`nachbereitung` in lib/crm/erfassen.ts, Termin-Zeiten der Person), gelesen NUR über `crmSicht` (Art. 18 fehlt ganz). Start friert je Termin nur
// Kontakt-Kennung, Tag und die Termin-Kennung (`bezug`) ein; je Termin ein Schritt mit `ziel` Kontakt, am Ende „Abschluss“ mit Bilanz (nur Zahlen).
//   ergebnis     POST /api/crm/aktivitaet über `innen()` (Art „termin“, mit `bezug` = der Termin → er gilt danach als nachbereitet; nach gespraech · termin ·
//                rueckruf ist `naechster` Pflicht, daraus entsteht wie auf der Seite der nächste Schritt). Werbesperre und alles nach fremdem Text nur als Karte.
//   ueberspringen · abschliessen (schreibt nichts).
// Auswerten eines Protokolls (`gespraech_auswerten`, Deal-Karte) und Deal/Angebot gehen über Manni (Knöpfe der Leiste füllen nur das Eingabefeld).

import { ERGEBNISSE, anzeigename, type Ergebnis } from '@/lib/make-one/crm';
import { MIT_NAECHSTEM } from './power-hour';
import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const TERMINE_NACHBEREITEN_ART = 'termine-nachbereiten';
export const TN = { anzahl: 10, anzahlMin: 1, anzahlMax: 30, notizZeichen: 600, naechsterZeichen: 300, abschluss: 'abschluss' } as const;
export const TERMINE_NACHBEREITEN_AKTIONEN = ['ergebnis', 'ueberspringen', 'abschliessen'] as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const BEZUG = /^[a-z0-9][a-z0-9-]{1,63}$/;

export interface TnEintrag { kontaktId: string; tag: string; bezug?: string; ergebnis?: string; entfallen?: boolean }
export interface TnDaten { datum: string; eintraege: TnEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export function tnDaten(a: Pick<Ablauf, 'daten'>): TnDaten {
  const d = a.daten as Partial<TnDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as TnEintrag[]).filter(x => x && typeof x.kontaktId === 'string') : [] };
}

/** Welche Termine in die Runde gehören (rein): nie ein eingeschränkter Kontakt, je Person einer, ältester zuerst (der läuft am ehesten kalt). */
export function tnRunde(liste: readonly { kontaktId: string; tag: string; am: string; bezug?: string }[], eingeschraenkt: ReadonlySet<string>, n: number): TnEintrag[] {
  return [...liste]
    .filter(x => !eingeschraenkt.has(x.kontaktId))
    .sort((a, b) => a.am.localeCompare(b.am) || a.kontaktId.localeCompare(b.kontaktId))
    .filter((x, _, alle) => alle.find(y => y.kontaktId === x.kontaktId) === x)
    .slice(0, n)
    .map(x => ({ kontaktId: x.kontaktId, tag: x.tag, ...(x.bezug && BEZUG.test(x.bezug) ? { bezug: x.bezug } : {}) }));
}

export function tnBilanz(d: Pick<TnDaten, 'eintraege'>): { termine: number; nachbereitet: number; offen: number; mitNaechstem: number } {
  const fertig = d.eintraege.filter(x => x.ergebnis);
  return { termine: d.eintraege.length, nachbereitet: fertig.length, offen: d.eintraege.filter(x => !x.ergebnis && !x.entfallen).length, mitNaechstem: fertig.filter(x => (MIT_NAECHSTEM as readonly string[]).includes(x.ergebnis!)).length };
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Termine nachbereiten gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';

/** Die offenen Nachbereitungen der Person (dieselbe Rechnung wie Heute › Steht an). */
export async function nachbereitungenFuer(s: NonNullable<Awaited<ReturnType<typeof sicht>>>, person: string, jetzt: string) {
  const [{ nachbereitung }, { terminZeitenLesen }, { wandzeit }] = await Promise.all([import('@/lib/crm/erfassen'), import('@/lib/crm/termin-zeiten-server'), import('@/lib/kalender/zeit')]);
  const zeiten = await terminZeitenLesen(person, s.heute).catch(() => undefined);
  const d = new Date(jetzt);
  return nachbereitung(s.kontakte, s.heute, person, zeiten, Number.isNaN(d.getTime()) ? undefined : wandzeit(d), s.crm.followups);
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < TN.anzahlMin || Number(roh) > TN.anzahlMax)) return nein(400, `anzahl ist eine ganze Zahl von ${TN.anzahlMin} bis ${TN.anzahlMax}.`);
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const eintraege = tnRunde(await nachbereitungenFuer(s, start.person, start.jetzt), s.eingeschraenkt, typeof roh === 'number' ? roh : TN.anzahl);
  if (!eintraege.length) return nichtsZuTun('Kein vergangener Termin wartet auf eine Nachbereitung — nichts gestartet.');
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => ({ id: `t${i + 1}`, titel: `Termin ${i + 1}`, zusatz: `am ${e.tag}`, ziel: { seite: 'kontakt' as const, kennung: e.kontaktId } })),
      { id: TN.abschluss, titel: 'Abschluss', zusatz: 'Nachbereitung abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = tnDaten(a);
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    if (!e || x.id === TN.abschluss) return x;
    if (s.eingeschraenkt.has(e.kontaktId)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const kt = s.kontakt(e.kontaktId);
    return kt ? { ...x, titel: anzeigename(kt).slice(0, 120), zusatz: [`Termin am ${e.tag}`, kt.firma].filter(Boolean).join(' · ').slice(0, 200) } : x;
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = tnDaten(a);
  const i = a.stelle;
  const t = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);

  if (e.aktion === 'abschliessen') {
    const b = tnBilanz(d);
    return { ok: true, fertig: true, abschlussSchritt: TN.abschluss, daten: { ...a.daten, bilanz: b } as Record<string, unknown>,
      meldung: `Nachbereitung abgeschlossen. Bilanz: ${b.termine} Termine — ${b.nachbereitet} nachbereitet (${b.mitNaechstem} mit nächstem Schritt), ${b.offen} offen geblieben.${b.offen ? ' Für morgen: die offenen zuerst.' : ''}` };
  }
  if (!t) return nein(409, 'Alle Termine sind durch — jetzt nur noch „abschliessen“.');
  if (e.kontakt !== undefined && e.kontakt !== null && e.kontakt !== t.kontaktId) return nein(409, `Der aktuelle Termin gehört zu Kontakt ${t.kontaktId} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Termin ${i + 1} übersprungen — noch ${rest} offen.` };
  if (e.aktion !== 'ergebnis') return nein(400, 'Aktion unbekannt.');

  const ergebnis = (e.ergebnis === undefined || e.ergebnis === null ? 'gespraech' : e.ergebnis) as Ergebnis;
  if (!ERGEBNISSE.includes(ergebnis)) return nein(400, `ergebnis ist eines von: ${ERGEBNISSE.join(' · ')}.`);
  const notiz = text(e.notiz);
  if (notiz.length > TN.notizZeichen) return nein(413, `Die Notiz ist zu lang (höchstens ${TN.notizZeichen} Zeichen) — nichts festgehalten.`);
  const nRoh = (e.naechster && typeof e.naechster === 'object' ? e.naechster : null) as { text?: unknown; datum?: unknown } | null;
  const naechster = nRoh ? { text: text(nRoh.text), datum: String(nRoh.datum ?? '') } : null;
  if (naechster && (!naechster.text || !TAG.test(naechster.datum))) return nein(400, 'naechster braucht text und datum (JJJJ-MM-TT).');
  if (naechster && naechster.text.length > TN.naechsterZeichen) return nein(413, `Der nächste Schritt ist zu lang (höchstens ${TN.naechsterZeichen} Zeichen) — nichts festgehalten.`);
  if (naechster && naechster.datum < k.heute) return nein(400, 'Der nächste Schritt liegt in der Vergangenheit.');
  if (MIT_NAECHSTEM.includes(ergebnis) && !naechster) return nein(400, 'Nach einem Gespräch, Folgetermin oder Rückruf gehört der nächste Schritt dazu (naechster: text und datum) — frag die Person danach. Nichts festgehalten.');

  if (brauchtKarte(k, ergebnis === 'sperre')) return zugAlsKarte(k, {
    ablaufId: a.id, titel: `Termin nachbereiten · ${ergebnis === 'sperre' ? 'Werbesperre setzen' : 'Ergebnis festhalten'}`,
    nachher: ergebnis === 'sperre'
      ? `Kontakt ${t.kontaktId}: Ergebnis „Sperre“ — die Werbesperre wird gesetzt. Das lässt sich nur unter Datenschutz wieder aufheben.`
      : `Termin am ${t.tag} mit Kontakt ${t.kontaktId}: Ergebnis „${ergebnis}“${naechster ? ` · nächster Schritt am ${naechster.datum}` : ''}${notiz ? ' · mit Notiz' : ''}.`,
    eingabe: { aktion: 'ergebnis', kontakt: t.kontaktId, ergebnis, ...(notiz ? { notiz } : {}), ...(naechster ? { naechster } : {}) },
    zusatz: ergebnis === 'sperre' ? 'Werbesperre wartet auf dein Ja' : 'Ergebnis wartet auf dein Ja',
    ...(ergebnis === 'sperre' ? { rechte: 'loeschen' as const } : {}),
    meldung: v => `VORGESCHLAGEN, NICHT FESTGEHALTEN — das Ergebnis zu Termin ${i + 1} liegt als Karte ${v} im Freigabe-Stapel und wartet auf das Ja der Person.`,
  });

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const entfallen = (grund: string) => ({ ok: true as const, schritt: 'uebersprungen' as const, zusatz: grund,
    daten: { ...d, eintraege: d.eintraege.map((x, j) => (j === i ? { ...x, entfallen: true } : x)) } as unknown as Record<string, unknown>,
    meldung: `Termin ${i + 1} übersprungen: ${grund} — nichts festgehalten. Noch ${rest} offen.` });
  if (s.eingeschraenkt.has(t.kontaktId)) return entfallen('Verarbeitung eingeschränkt (Art. 18)');
  if (!s.kontakt(t.kontaktId)) return entfallen('Kontakt gibt es nicht mehr');

  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const r = await innen('/api/crm/aktivitaet', 'POST', {
    id: t.kontaktId, art: 'termin', ergebnis,
    ...(t.bezug ? { bezug: t.bezug } : {}),
    ...(notiz ? { text: notiz } : {}),
    ...(naechster ? { naechster } : {}),
  }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht festgehalten: ${innenFehler(r)}`);
  const daten = { ...d, eintraege: d.eintraege.map((x, j) => (j === i ? { ...x, ergebnis } : x)) };
  return { ok: true, schritt: 'fertig', zusatz: ergebnis, wirkt: true, daten: daten as unknown as Record<string, unknown>,
    meldung: `Festgehalten — Termin ${i + 1}: ${ergebnis}${naechster ? `, nächster Schritt am ${naechster.datum}` : ''}. Noch ${rest} offen.` };
}

/** Lage für Manni — nur Kennungen, Tage und Zähler; kein Termintitel, kein Name. */
async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = tnDaten(a);
  const b = tnBilanz(d);
  const stand = `Zähler: ${b.nachbereitet} nachbereitet · ${d.eintraege.length} in der Runde`;
  const t = d.eintraege[a.stelle];
  if (!t) return { ok: true, text: `Alle Termine sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  return { ok: true, text: [
    `Aktuell Termin ${a.stelle + 1} von ${d.eintraege.length} · Kontakt ${t.kontaktId} · am ${t.tag}${t.bezug ? ` · ${t.bezug}` : ''}`,
    stand,
    'Titel und Namen sieht die Person auf der Bühne. Aktionen: ergebnis (ergebnis, notiz, naechster — nach gespraech · termin · rueckruf Pflicht) · ueberspringen. Liegt ein Protokoll vor: gespraech_auswerten (Deal-Karte); Deal oder Angebot über crm_vorschlag.',
  ].join('\n') };
}

export const TERMINE_NACHBEREITEN: AblaufArt = {
  art: TERMINE_NACHBEREITEN_ART, bereich: 'business', titel: 'Termine nachbereiten',
  beschreibung: 'Die vergangenen eigenen Business-Termine ohne Nachbereitung nacheinander: Ergebnis mit nächstem Schritt festhalten, bei Bedarf ein Protokoll auswerten oder einen Deal vorschlagen.',
  aktionen: TERMINE_NACHBEREITEN_AKTIONEN, kategorien: ['crm', 'kalender'],
  schritteFuer, weiter, anzeige, lage,
};
