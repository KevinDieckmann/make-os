// ─── Ablauf-Art „Power Hour“ (18.12., Vision Control, Paket F1) — Bereich Business ──────────────────────────────────────────────────────────
// Die Power Hour der Markttraktion als geführter Ablauf — auf dem VORHANDENEN Bestand, ohne zweiten Schreibweg:
//   starten       friert die Karten des Tages ein (dieselbe Rechnung wie GET /api/crm/heute: `werIstDran`) — in `daten` stehen NUR Kennungen
//                 und die Kategorie je Karte; Ziel 4 Gespräche / 1 Termin; 60 Minuten. Je Karte ein Schritt mit `ziel { seite: 'kontakt', kennung }`,
//                 am Ende der Schritt „Abschluss“.
//   ergebnis      hält das Ergebnis der aktuellen Karte fest — über die Aktivitäts-Route (`innen()` → POST /api/crm/aktivitaet, im Namen der
//                 Person; dieselben Prüfungen wie ein Klick: Art. 18, Anlass-Pflicht, Follow-up, Aufgabe). Ein interner Handgriff im eigenen
//                 Gespräch wirkt direkt — AUSSER: Ergebnis „sperre“ (Werbesperre) und alles nach fremdem Text im Gespräch → nur eine Karte im
//                 Freigabe-Stapel (der Schritt steht auf `wartet_ja`); der Klick der Person in ihrer eigenen Sitzung (Route) wirkt wie der Knopf
//                 der Seite. Erst das Ja führt aus (dann mit `vorschlagId` — die Aktivitäts-Route legt nichts doppelt an).
//   ueberspringen die Karte bleibt ohne Ergebnis.
//   abschliessen  schreibt die `PowerHourSitzung` (mit Ergebnis und eigener Notiz je Karte) über PATCH /api/crm/bestand, Liste `sitzungen`.
// Gelesen wird NUR über `crmSicht` (lib/manni/crm-sicht.ts): Art.-18-Kontakte fehlen ganz, private Notizen nur die eigenen, IBAN maskiert;
// Text Dritter steht in `fremd()` (`crmAntwort`). Namen stehen nie im Bestand der Abläufe — die Anzeige entsteht bei jedem Lesen neu.
// Team-Konten haben keine `crmSicht` (nicht im Haushalt der Inhaber) → kein Ablauf; die Rolle „nur Business“ arbeitet wie auf der Seite.

import { ERGEBNISSE, anzeigename, type Ergebnis, type Kontakt } from '@/lib/make-one/crm';
import { KATEGORIEN, werIstDran, type Karte } from '@/lib/crm/heute';
import { ampel } from '@/lib/crm/recht';
import type { Angebot, Chance, PowerHourSitzung } from '@/lib/crm/typen';
import { STUFEN, gesamtwert } from '@/lib/crm/pipeline';
import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';

export const POWER_HOUR_ART = 'power-hour';
export const PH = {
  minuten: 60,
  ziel: { gespraeche: 4, termine: 1 },
  /** Karten je Power Hour: Vorgabe wie die Seite (12), höchstens 30. */
  karten: 12, kartenMin: 3, kartenMax: 30,
  /** Eigene Notiz je Karte — so viel trägt die Sitzung je Karte (lib/crm/speicher.ts `sitzung`); darüber wird abgelehnt, nie gekürzt. */
  notizZeichen: 600,
  naechsterZeichen: 300,
  anlassZeichen: 300,
  gelerntZeichen: 600,
  abschluss: 'abschluss',
} as const;
/** Ergebnisse, die ein Gespräch waren — sie brauchen einen nächsten Schritt (wie die Notizvorlage der Seite). */
export const MIT_NAECHSTEM: readonly Ergebnis[] = ['gespraech', 'termin', 'rueckruf'];
/** 23.12. (B4): nach diesen Ergebnissen bietet die Runde optional „Diktat auswerten“ an (Zug `diktat` → `gespraech_auswerten` mit text, Kontakt des Schritts). */
export const PH_DIKTAT: readonly Ergebnis[] = ['gespraech', 'termin'];
export const PH_DIKTAT_SATZ = 'Optional: Erzählt die Person mehr zum Gespräch (Diktat), werte es mit gespraech_auswerten (text, kontakt dieser Karte) aus — daraus werden Karten (Fit, Segment, Follow-up, Deal), nichts direkt.';
const KONTAKT_ARTEN = ['anruf', 'gespraech', 'termin'] as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
/** Uhrzeit HH:MM (24 Stunden) — dieselbe Form, die `/api/crm/followup` annimmt. */
export const UHRZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;
const KENNUNG = /^[a-z0-9][a-z0-9-]{1,79}$/;

/** Eine eingefrorene Karte: nur Kennungen + Kategorie; Ergebnis und eigene Notiz kommen im Lauf dazu. */
export interface PhKarte { kontaktId: string; kategorie: string; bezug?: string; followupId?: string; aufgabeId?: string; ergebnis?: string; notiz?: string; /** Fiel weg (gelöscht, Art. 18) — steht nicht für morgen an. */ entfallen?: boolean }
export interface PhDaten { datum: string; start: string; minuten: number; ziel: { gespraeche: number; termine: number }; karten: PhKarte[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const KAT_LABEL: Readonly<Record<string, string>> = Object.fromEntries(KATEGORIEN.map(k => [k.id, k.label]));
/** Ausstiegskriterium der Deal-Stufe (eigene Konfiguration der Pipeline, kein Text Dritter). */
const stufeWeiterWenn = (stufe: string): string => STUFEN.find(x => x.id === stufe)?.weiterWenn ?? '';
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** `daten` eines Ablaufs als Power-Hour-Daten lesen (tolerant: unbekannte Felder bleiben außen vor). */
export function phDaten(a: Pick<Ablauf, 'daten'>): PhDaten {
  const d = a.daten as Partial<PhDaten>;
  const z = (d.ziel ?? {}) as Partial<PhDaten['ziel']>;
  return {
    datum: typeof d.datum === 'string' ? d.datum : '', start: typeof d.start === 'string' ? d.start : '', minuten: Number(d.minuten) || PH.minuten,
    ziel: { gespraeche: Number(z.gespraeche) || 0, termine: Number(z.termine) || 0 },
    karten: Array.isArray(d.karten) ? (d.karten as PhKarte[]).filter(k => k && typeof k.kontaktId === 'string') : [],
  };
}

/** Kennung der Sitzung zum Ablauf — fest, damit ein wiederholtes Abschließen nichts doppelt anlegt. */
export const sitzungId = (ablaufId: string): string => `ph-${ablaufId}`.slice(0, 64);

/** Die Sitzung, wie sie beim Abschluss in den CRM-Bestand geht (rein). */
export function sitzungAus(a: Pick<Ablauf, 'id' | 'person' | 'daten'>, jetzt: string, gelernt?: string): PowerHourSitzung {
  const d = phDaten(a);
  return {
    id: sitzungId(a.id), person: a.person, datum: d.datum, start: d.start, ende: jetzt, ziel: d.ziel,
    karten: d.karten.map(k => ({ kontaktId: k.kontaktId, kategorie: k.kategorie, ...(k.ergebnis ? { ergebnis: k.ergebnis } : {}), ...(k.notiz ? { notiz: k.notiz } : {}) })),
    ...(gelernt ? { gelernt } : {}),
  };
}

/** Welche Aktivitäts-Art zu Ergebnis und Kanal gehört — dieselbe Regel wie die Seite (components/os/crm/Heute.tsx `erfassen`). */
export function aktivitaetArt(ergebnis: Ergebnis, kanal: string | null | undefined, wunsch?: string): 'anruf' | 'gespraech' | 'termin' {
  if (ergebnis === 'termin') return 'termin';
  if (wunsch && (KONTAKT_ARTEN as readonly string[]).includes(wunsch) && wunsch !== 'termin') return wunsch as 'anruf' | 'gespraech';
  return ergebnis === 'gespraech' ? (kanal === 'telefon' || !kanal ? 'anruf' : 'gespraech') : 'anruf';
}

// ── Lesen über die EINE Sicht ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Eine Nebenquelle darf die Power Hour nie umwerfen (wie die Route). */
async function sicher<T>(f: () => Promise<T>, ersatz: T): Promise<T> { try { return await f(); } catch { return ersatz; } }

/** Die Karten der Person — dieselbe Rechnung wie GET /api/crm/heute, aber auf der Sicht von Manni (Art. 18, private Notizen, IBAN). */
async function kartenFuer(person: string, heute: string, n: number): Promise<{ ok: true; karten: Karte[]; sicht: import('@/lib/manni/crm-sicht').CrmSicht } | { ok: false; status: number; fehler: string }> {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  const sicht = await crmSicht(person);
  if (!sicht) return nein(403, 'Die Power Hour gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.');
  const aufgaben = await sicher(async () => {
    const [{ ladeAufgabenSicht }, { aufgabenFuerPowerHour }] = await Promise.all([import('@/lib/aufgaben/sicht'), import('@/lib/crm/followup-aufgabe')]);
    return aufgabenFuerPowerHour((await ladeAufgabenSicht(person)).tasks, heute);
  }, []);
  const geradeGeschrieben = await sicher(async () => (await import('@/lib/ereignisse/server')).geradeGeschrieben(person), new Set<string>());
  const firmaGesperrt = await sicher(async () => (await import('@/lib/crm/betrieb-sperre')).betriebSperrPrueferLaden(sicht.crm.firmen), undefined);
  const a = werIstDran(sicht.kontakte, sicht.crm, heute, person, n, aufgaben, { geradeGeschrieben, ...(firmaGesperrt ? { firmaGesperrt } : {}) });
  return { ok: true, karten: a.karten, sicht };
}

// ── Art ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < PH.kartenMin || Number(roh) > PH.kartenMax)) {
    return nein(400, `anzahl ist eine ganze Zahl von ${PH.kartenMin} bis ${PH.kartenMax}.`);
  }
  const n = typeof roh === 'number' ? roh : PH.karten;
  const r = await kartenFuer(start.person, start.heute, n);
  if (!r.ok) return r;
  if (!r.karten.length) return nichtsZuTun('Heute steht niemand in der Power Hour — nichts gestartet.');
  const karten: PhKarte[] = r.karten.map(c => ({
    kontaktId: c.kontakt.id, kategorie: c.kategorie,
    ...(c.chance?.id ?? c.bezug ? { bezug: c.chance?.id ?? c.bezug } : {}),
    ...(c.followupId ? { followupId: c.followupId } : {}), ...(c.aufgabe ? { aufgabeId: c.aufgabe.id } : {}),
  }));
  const daten: PhDaten = { datum: start.heute, start: start.jetzt, minuten: PH.minuten, ziel: { ...PH.ziel }, karten };
  return {
    ok: true,
    // Gespeichert wird neutral (keine Namen) — die Anzeige mit Namen entsteht beim Lesen (`anzeige`).
    schritte: [
      ...karten.map((k, i) => ({ id: `k${i + 1}`, titel: `Karte ${i + 1}`, zusatz: KAT_LABEL[k.kategorie] ?? k.kategorie, ziel: { seite: 'kontakt', kennung: k.kontaktId } })),
      { id: PH.abschluss, titel: 'Abschluss', zusatz: 'Power Hour abschließen' },
    ],
    daten: daten as unknown as Record<string, unknown>,
  };
}

/** Anzeige: Name der Person je Karte aus der Sicht — „eingeschränkter Kontakt“ bzw. die neutrale Karte, wenn es sie nicht mehr gibt. */
async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  const sicht = await crmSicht(k.person);
  if (!sicht) return a.schritte;
  const d = phDaten(a);
  return a.schritte.map((s, i) => {
    const karte = d.karten[i];
    if (!karte || s.id === PH.abschluss) return s;
    const kontakt = sicht.kontakt(karte.kontaktId);
    const kat = KAT_LABEL[karte.kategorie] ?? karte.kategorie;
    if (!kontakt) return { ...s, titel: sicht.eingeschraenkt.has(karte.kontaktId) ? 'Eingeschränkter Kontakt' : s.titel, zusatz: kat };
    return { ...s, titel: anzeigename(kontakt).slice(0, 120), zusatz: [kat, kontakt.firma].filter(Boolean).join(' · ').slice(0, 200), auftrag: phAuftrag(karte.kategorie, sicht.crm.chancen.find(c => c.id === karte.bezug)?.stufe) };
  });
}

/** Die frische Karte zu einer Kennung (Gründe, Kanal) — aus derselben Rechnung; steht die Person heute nicht mehr an, nur der Kontakt. */
async function frischeKarte(person: string, heute: string, kontaktId: string): Promise<{ ok: true; sicht: import('@/lib/manni/crm-sicht').CrmSicht; kontakt: Kontakt | null; karte: Karte | null } | { ok: false; status: number; fehler: string }> {
  const r = await kartenFuer(person, heute, PH.kartenMax);
  if (!r.ok) return r;
  return { ok: true, sicht: r.sicht, kontakt: r.sicht.kontakt(kontaktId) ?? null, karte: r.karten.find(c => c.kontakt.id === kontaktId) ?? null };
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = phDaten(a);
  const i = a.stelle;
  const karte = d.karten[i];
  const rest = Math.max(0, d.karten.length - i - 1);

  if (e.aktion === 'abschliessen') {
    const gelernt = text(e.gelernt);
    if (gelernt.length > PH.gelerntZeichen) return nein(413, `„gelernt“ ist zu lang (höchstens ${PH.gelerntZeichen} Zeichen) — nichts gespeichert.`);
    const sitzung = sitzungAus(a, k.jetzt, gelernt || undefined);
    const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
    const { ladeCrm } = await import('@/lib/crm/speicher');
    // Wiederholtes Abschließen (Abbruch zwischen Sitzung und Ablauf): steht die Sitzung schon, wird sie nicht noch einmal geschrieben.
    const schon = (await ladeCrm()).sitzungen.some(s => s.id === sitzung.id);
    if (!schon) {
      const r = await innen('/api/crm/bestand', 'PATCH', { ops: [{ liste: 'sitzungen', op: 'upsert', eintrag: sitzung }] }, k.person);
      if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Sitzung nicht gespeichert: ${innenFehler(r)}`);
    }
    const b = phBilanz(d);
    return {
      ok: true, fertig: true, abschlussSchritt: PH.abschluss,
      // Die Bilanz (nur Zahlen und Kennungen) bleibt am Ablauf — die Oberfläche zeigt sie unter „beendet“, ohne noch einmal zu rechnen.
      daten: { ...a.daten, bilanz: b } as Record<string, unknown>,
      meldung: `Power Hour abgeschlossen. Die Sitzung steht in der Markttraktion. ${phBilanzText(b)}`,
    };
  }

  if (!karte) return nein(409, 'Alle Karten sind durch — jetzt nur noch „abschliessen“.');
  if (e.kontakt !== undefined && e.kontakt !== null && e.kontakt !== karte.kontaktId) return nein(409, `Die aktuelle Karte ist ${karte.kontaktId} (Schritt ${i + 1}) — das Ergebnis gehört zu einer anderen Person. Nichts festgehalten.`);

  if (e.aktion === 'ueberspringen') {
    return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Karte ${i + 1} übersprungen — noch ${rest} offen.` };
  }

  if (e.aktion !== 'ergebnis') return nein(400, 'Aktion unbekannt.');
  const ergebnis = e.ergebnis as Ergebnis;
  if (!ERGEBNISSE.includes(ergebnis)) return nein(400, `ergebnis ist eines von: ${ERGEBNISSE.join(' · ')}.`);
  const notiz = text(e.notiz);
  if (notiz.length > PH.notizZeichen) return nein(413, `Die Notiz ist zu lang (${notiz.length} Zeichen, höchstens ${PH.notizZeichen}) — nichts festgehalten. Kürzer fassen oder die ausführliche Notiz in der Akte schreiben.`);
  const nRoh = (e.naechster && typeof e.naechster === 'object' ? e.naechster : null) as { text?: unknown; datum?: unknown; uhrzeit?: unknown } | null;
  // 19.12. (Paket „Kette“): der nächste Schritt optional mit Uhrzeit („Rückruf am Dienstag um 14 Uhr“) — ungültig → abgelehnt, nie still weggelassen.
  const uhrRoh = nRoh?.uhrzeit;
  const uhrzeit = typeof uhrRoh === 'string' && uhrRoh.trim() ? uhrRoh.trim() : '';
  if (uhrRoh !== undefined && uhrRoh !== null && uhrRoh !== '' && !UHRZEIT.test(uhrzeit)) return nein(400, 'naechster.uhrzeit ist HH:MM im 24-Stunden-Format (z. B. 14:00) — oder fehlt ganz. Nichts festgehalten.');
  const naechster = nRoh ? { text: text(nRoh.text), datum: String(nRoh.datum ?? ''), ...(uhrzeit ? { uhrzeit } : {}) } : null;
  if (naechster && (!naechster.text || !TAG.test(naechster.datum))) return nein(400, 'naechster braucht text und datum (JJJJ-MM-TT).');
  if (naechster && naechster.text.length > PH.naechsterZeichen) return nein(413, `Der nächste Schritt ist zu lang (höchstens ${PH.naechsterZeichen} Zeichen) — nichts festgehalten.`);
  if (MIT_NAECHSTEM.includes(ergebnis) && !naechster) return nein(400, 'Nach einem Gespräch, Termin oder Rückruf gehört der nächste Schritt dazu (naechster: text und datum) — frag die Person danach. Nichts festgehalten.');
  const anlassEigen = text(e.anlass);
  if (anlassEigen.length > PH.anlassZeichen) return nein(413, `Der Anlass ist zu lang (höchstens ${PH.anlassZeichen} Zeichen) — nichts festgehalten.`);

  const f = await frischeKarte(k.person, k.heute, karte.kontaktId);
  if (!f.ok) return f;
  if (!f.kontakt) {
    // Art. 18 (inzwischen eingeschränkt) bzw. gelöscht: nichts festhalten, die Karte fällt heraus — ohne Namen.
    const grund = f.sicht.eingeschraenkt.has(karte.kontaktId) ? 'Verarbeitung eingeschränkt (Art. 18)' : 'Kontakt gibt es nicht mehr';
    const daten = { ...d, karten: d.karten.map((x, j) => (j === i ? { ...x, entfallen: true } : x)) } as unknown as Record<string, unknown>;
    return { ok: true, schritt: 'uebersprungen', zusatz: grund, daten, meldung: `Karte ${i + 1} übersprungen: ${grund} — nichts festgehalten.` };
  }
  const kanal = f.karte?.kanal?.kanal ?? null;
  const art = aktivitaetArt(ergebnis, kanal, typeof e.art === 'string' ? e.art : undefined);
  const anlass = anlassEigen || `Power Hour: ${KAT_LABEL[karte.kategorie] ?? karte.kategorie}`;
  const nachher = (): Record<string, unknown> => ({ ...d, karten: d.karten.map((x, j) => (j === i ? { ...x, ergebnis, ...(notiz ? { notiz } : {}) } : x)) });

  // Nur als Karte: Werbesperre immer; nach fremdem Text im Gespräch jedes Ergebnis. Ausnahmen: die Freigabe aus dem Stapel (ein Ja) und der
  // Klick der Person in ihrer eigenen Sitzung (wie der Knopf der Seite, dort mit Rückfrage der Oberfläche).
  const direkt = !!k.freigegebenVon || !!k.sitzung || (ergebnis !== 'sperre' && !k.fremdGelesen);
  if (!direkt) {
    const { lege } = await import('@/lib/manni/stapel');
    const name = anzeigename(f.kontakt);
    const sperre = ergebnis === 'sperre';
    const v = await lege({
      werkzeug: 'ablauf_weiter', gruppe: 'markttraktion',
      titel: `${k.fremdGelesen ? 'Prüfen · ' : ''}Power Hour · ${sperre ? 'Werbesperre setzen' : 'Ergebnis festhalten'}`,
      nachher: sperre
        ? `${name}: Ergebnis „Sperre“ — die Werbesperre wird gesetzt, offene werbliche Follow-ups werden abgesagt, die Person verlässt Kampagnen. Das lässt sich nur unter Datenschutz wieder aufheben.`
        : `${name}: Ergebnis „${ergebnis}“${naechster ? ` · nächster Schritt am ${naechster.datum}${naechster.uhrzeit ? ` um ${naechster.uhrzeit} Uhr` : ''}` : ''}${notiz ? ' · mit Notiz' : ''}.`,
      eingabe: { ablauf: a.id, ...(k.schritt ? { schritt: k.schritt } : {}), aktion: 'ergebnis', kontakt: karte.kontaktId, ergebnis, ...(notiz ? { notiz } : {}), ...(naechster ? { naechster } : {}), ...(anlassEigen ? { anlass: anlassEigen } : {}), ...(typeof e.art === 'string' ? { art: e.art } : {}) },
      // Werbesperre ist kaum umkehrbar: Rechteklasse `loeschen` — nur der Klick aus der eigenen Sitzung mit Stand gibt sie frei (Gegenprüfung 18.12., Befund 1).
      person: k.person, quelle: 'gespraech', rechte: sperre ? 'loeschen' : 'intern',
      ...(k.fremdGelesen ? { fremdGelesen: true as const } : {}),
    }, { gespraech: 'business' });
    return {
      ok: true, schritt: 'wartet_ja', vorschlagId: v.id, zusatz: sperre ? 'Werbesperre wartet auf dein Ja' : 'Ergebnis wartet auf dein Ja',
      meldung: `VORGESCHLAGEN, NICHT FESTGEHALTEN — Karte ${i + 1} (${karte.kontaktId}): Ergebnis „${ergebnis}“ liegt als Karte ${v.id} im Freigabe-Stapel und wartet auf das Ja der Person${sperre ? ' (eine Werbesperre setzt nur ein Klick)' : ''}. Sag das knapp — behaupte NICHT, es sei festgehalten.`,
    };
  }

  // Gegenprüfung 18.12., Befund 4: steht dieses Ergebnis seit dem Start der Power Hour schon am Kontakt (Wiederholung nach einem Abbruch zwischen
  // Wirkung und Festschreiben), wird nichts doppelt angelegt. Der Weg über das Ja trägt die Karte (`vorschlagId`) — die Route prüft dort selbst.
  const schonDa = !k.freigegebenVon && d.start !== '' && (f.kontakt.aktivitaeten ?? []).some(x => x.von === k.person && x.ergebnis === ergebnis && typeof x.am === 'string' && x.am >= d.start);
  // 19.12. (Paket „Kette“): mit Uhrzeit bekommt der nächste Schritt ein Follow-up MIT Uhrzeit am Kontakt (der Schritt am Kontakt trägt nur den Tag) —
  // über die Follow-up-Route wie der Knopf der Seite; feste Kennung je Ablauf und Karte, eine Wiederholung legt nichts doppelt an.
  const mitUhrzeit = async (): Promise<string> => {
    if (!naechster?.uhrzeit) return '';
    if (naechster.datum < k.heute) return ' Die Uhrzeit wurde nicht vermerkt (der Tag liegt in der Vergangenheit).';
    try {
      const { innen: hop, innenFehler: grund, innenNein: abgelehnt } = await import('@/lib/manni/innen');
      const fu = await hop('/api/crm/followup', 'POST', {
        aktion: 'anlegen', id: `fu-v-${a.id.replace(/[^a-z0-9]/g, '').slice(-32)}k${i + 1}`, bezug: { art: 'kontakt', id: karte.kontaktId }, kontaktId: karte.kontaktId,
        art: ergebnis === 'termin' ? 'termin' : ergebnis === 'rueckruf' ? 'anruf' : 'sonstig', text: naechster.text, faellig: naechster.datum, uhrzeit: naechster.uhrzeit, quelle: 'zoe',
      }, k.person);
      return abgelehnt(fu) ? ` Die Uhrzeit wurde nicht vermerkt: ${grund(fu)}` : ` Follow-up am ${naechster.datum} um ${naechster.uhrzeit} Uhr steht am Kontakt.`;
    } catch { return ' Die Uhrzeit wurde nicht vermerkt — bitte das Follow-up von Hand anlegen.'; }
  };
  if (schonDa) return { ok: true, schritt: 'fertig', zusatz: ergebnis, daten: nachher(), meldung: `Karte ${i + 1} (${karte.kontaktId}): Ergebnis „${ergebnis}“ stand schon am Kontakt — nichts doppelt festgehalten.${await mitUhrzeit()} Noch ${rest} Karten offen.` };

  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const r = await innen('/api/crm/aktivitaet', 'POST', {
    id: karte.kontaktId, art, ergebnis,
    ...(karte.bezug && KENNUNG.test(karte.bezug) ? { bezug: karte.bezug } : {}),
    ...(notiz ? { text: notiz } : {}),
    ...(naechster ? { naechster: { text: naechster.text, datum: naechster.datum } } : {}),
    anlass,
    ...(karte.followupId ? { followupId: karte.followupId } : {}), ...(karte.aufgabeId ? { aufgabeId: karte.aufgabeId } : {}),
    // Aus dem Stapel freigegeben: die Aktivität trägt die Karte (nichts doppelt, Herkunft „über Manni, freigegeben von“).
    ...(k.freigegebenVon && k.vorschlagId ? { vorschlagId: k.vorschlagId } : {}),
  }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht festgehalten: ${innenFehler(r)}`);
  const hinweis = typeof r.json.hinweis === 'string' ? ` ${r.json.hinweis}` : '';
  return {
    ok: true, schritt: 'fertig', zusatz: ergebnis, daten: nachher(), wirkt: true,
    meldung: `Festgehalten — Karte ${i + 1} (${karte.kontaktId}): Ergebnis „${ergebnis}“ als ${art}.${hinweis}${await mitUhrzeit()}${PH_DIKTAT.includes(ergebnis) ? ` ${PH_DIKTAT_SATZ}` : ''} Noch ${rest} Karten offen.`,
  };
}

/** Restzeit der Power Hour in Minuten (rein; nie negativ). */
export function phRestMinuten(d: Pick<PhDaten, 'start' | 'minuten'>, jetzt: string): number {
  const ab = Date.parse(d.start);
  if (!Number.isFinite(ab)) return d.minuten;
  return Math.max(0, Math.round(d.minuten - (Date.parse(jetzt) - ab) / 60_000));
}
/**
 * Zähler der Runde (rein) — dieselbe Zählung wie die Seite (components/os/crm/Heute.tsx): ein Termin ist auch ein Gespräch
 * (Gespräche = gespraech + termin), Versuche = Karten mit Ergebnis.
 */
export function phZaehler(d: Pick<PhDaten, 'karten'>): { mitErgebnis: number; gespraeche: number; termine: number; rueckrufe: number } {
  const n = (...e: string[]) => d.karten.filter(x => !!x.ergebnis && e.includes(x.ergebnis)).length;
  return { mitErgebnis: d.karten.filter(x => x.ergebnis).length, gespraeche: n('gespraech', 'termin'), termine: n('termin'), rueckrufe: n('rueckruf') };
}

/** Die Bilanz einer Power Hour (rein; nur Zahlen und Kontakt-Kennungen) — ehrlich gegen das Ziel, mit Vorschlägen für morgen. */
export interface PhBilanz {
  karten: number; versuche: number; gespraeche: number; termine: number; rueckrufe: number; absagen: number; ohneErgebnis: number;
  ziel: { gespraeche: number; termine: number }; gespraecheErreicht: boolean; termineErreicht: boolean;
  /** Für morgen: nicht erreicht/Mailbox → noch einmal versuchen; ohne Ergebnis/übersprungen → zuerst dran; Rückrufe → zum vereinbarten Tag. */
  morgen: { nochmal: string[]; offen: string[]; rueckrufe: string[] };
}
export function phBilanz(d: Pick<PhDaten, 'karten' | 'ziel'>): PhBilanz {
  const z = phZaehler(d);
  const je = (...e: string[]) => d.karten.filter(x => !!x.ergebnis && e.includes(x.ergebnis)).map(x => x.kontaktId);
  return {
    karten: d.karten.length, versuche: z.mitErgebnis, gespraeche: z.gespraeche, termine: z.termine, rueckrufe: z.rueckrufe,
    absagen: je('kein_bedarf', 'sperre').length, ohneErgebnis: d.karten.filter(x => !x.ergebnis && !x.entfallen).length,
    ziel: { ...d.ziel }, gespraecheErreicht: z.gespraeche >= d.ziel.gespraeche, termineErreicht: z.termine >= d.ziel.termine,
    morgen: { nochmal: je('nicht_erreicht', 'mailbox'), offen: d.karten.filter(x => !x.ergebnis && !x.entfallen).map(x => x.kontaktId), rueckrufe: je('rueckruf') },
  };
}
/** Die Bilanz als Satz für Manni (nur Zahlen und Kennungen). */
export function phBilanzText(b: PhBilanz): string {
  const ziel = b.gespraecheErreicht && b.termineErreicht ? 'Ziel erreicht' : `Ziel nicht erreicht (${[!b.gespraecheErreicht && `es fehlen ${b.ziel.gespraeche - b.gespraeche} Gespräche`, !b.termineErreicht && `${b.ziel.termine - b.termine} Termine`].filter(Boolean).join(', ')})`;
  const morgen = [
    b.morgen.offen.length && `${b.morgen.offen.length} ohne Ergebnis zuerst (${b.morgen.offen.join(', ')})`,
    b.morgen.nochmal.length && `${b.morgen.nochmal.length} nicht erreicht noch einmal versuchen, zu anderer Uhrzeit (${b.morgen.nochmal.join(', ')})`,
    b.morgen.rueckrufe.length && `${b.morgen.rueckrufe.length} Rückrufe zum vereinbarten Tag (${b.morgen.rueckrufe.join(', ')})`,
  ].filter(Boolean);
  return `Bilanz: ${b.versuche} von ${b.karten} Karten mit Ergebnis · ${b.gespraeche} Gespräche (Ziel ${b.ziel.gespraeche}) · ${b.termine} Termine (Ziel ${b.ziel.termine}) · ${b.rueckrufe} Rückrufe · ${b.absagen} Absagen — ${ziel}.${morgen.length ? ` Für morgen: ${morgen.join('; ')}.` : ' Für morgen: nichts offen aus dieser Runde.'}`;
}

/** Das Ziel einer Karte in einem Satz (eigene Worte): Gesprächsziel der Kategorie, bei einem Deal dazu, wann er in die nächste Stufe darf. */
export function phAuftrag(kategorie: string, dealStufe?: string): string {
  const ziel = GESPRAECHSZIEL[kategorie] ?? 'nächsten Schritt mit Datum vereinbaren';
  const weiter = dealStufe ? stufeWeiterWenn(dealStufe) : '';
  return `${ziel.charAt(0).toUpperCase()}${ziel.slice(1)}${weiter ? ` — Deal weiter, wenn: ${weiter}` : ''}`;
}

/** Gesprächsziel je Kategorie (eigene Worte, keine Angaben Dritter) — damit jeder Schritt sagt, was zu erreichen ist. */
export const GESPRAECHSZIEL: Readonly<Record<string, string>> = {
  versprechen: 'Zusage einlösen und den nächsten Schritt mit Datum vereinbaren',
  signale: 'auf das Signal eingehen, Bedarf klären, Termin anbieten',
  chancen: 'den Deal bewegen: nächsten Schritt mit dem Entscheider fest vereinbaren',
  kunden: 'Zufriedenheit prüfen, Ausbau oder Empfehlung ansprechen',
  pflege: 'Beziehung halten: kurz melden, Anlass nennen, nach dem Stand fragen',
  neu: 'Erstkontakt: Bedarf klären und einen Termin vereinbaren',
};

// ── Anlass ohne Text Dritter (22.12., Sales führen) ─────────────────────────────────────────────────────────────────────────────────
// Bisher gab `lage` keinen Anlass — Manni las dafür `sales_lage`, das Gespräch galt als „fremd gelesen“ und jedes Ergebnis wurde zur Karte. Jetzt
// rechnet die Art den Anlass selbst: Kategorie-Grund in EIGENEN Worten, letzte Aktivität NUR als Art + Tag, Deal-Stufe + Wert, Zahl offener Angebote,
// Tage seit dem Angebot, nächster Schritt fällig am. Nie Name, Notiz, Mailtext, Aufhänger, Leitfaden, Text eines nächsten Schritts oder sonst ein
// freies Feld — nur Kennungen, Zahlen, Tage und feste Wörter dieser Datei bzw. der eigenen Konfiguration (Stufen, Arten).

/** Ganze Tage von `von` bis `bis` (nur die Tagesteile, Mittag UTC — keine Sommerzeit-Sprünge). */
const tageZwischen = (von: string, bis: string): number => Math.round((Date.parse(`${bis.slice(0, 10)}T12:00:00Z`) - Date.parse(`${von.slice(0, 10)}T12:00:00Z`)) / 864e5);
const TAG_FORM = /^\d{4}-\d{2}-\d{2}/;
const tagText = (n: number): string => (n === 1 ? '1 Tag' : `${n} Tagen`);
/** Aktivitäts-Arten, die als Reaktion der Person gelten (nach einem Angebot: „hat geantwortet“). */
const REAKTION = new Set(['antwort', 'gespraech', 'termin']);
/** Feste Wörter je Aktivitäts-Art (Typ der eigenen Datenhaltung, kein Text Dritter). */
const ART_WORT: Readonly<Record<string, string>> = {
  mail: 'Mail', linkedin: 'LinkedIn', anruf: 'Anruf', antwort: 'Antwort', termin: 'Termin', notiz: 'Notiz', stufe: 'Stufenwechsel', gespraech: 'Gespräch',
  event: 'Event', system: 'System', uebergabe: 'Übergabe', whatsapp: 'WhatsApp',
};
const ERGEBNIS_WORT: Readonly<Record<string, string>> = {
  nicht_erreicht: 'nicht erreicht', mailbox: 'Mailbox', gespraech: 'Gespräch', termin: 'Termin', rueckruf: 'Rückruf', kein_bedarf: 'kein Bedarf', sperre: 'Sperre',
};
const euro = (n: number): string => `${Math.round(n).toLocaleString('de-DE')} €`;

export interface PhAnlass {
  /** Der Grund in eigenen Worten (z. B. „Angebot ohne Antwort seit 6 Tagen“). */
  grund: string;
  letzteAktivitaet?: { art: string; ergebnis?: string; tag: string; vorTagen: number };
  deal?: { id: string; stufe: string; wert: number; stufeSeitTagen?: number; naechsterFaellig?: string };
  offeneAngebote: number;
  tageSeitAngebot?: number;
  naechsterFaellig?: string;
}

/**
 * Der Anlass einer Karte (rein; nur Zahlen, Tage, Kennungen, feste Wörter). `angebote` und `deal` kommen aus der Sicht (`crmSicht`), der Kontakt
 * ebenso — Art.-18-Kontakte erreichen diese Funktion nie.
 */
export function phAnlass(
  kontakt: Pick<Kontakt, 'id' | 'aktivitaeten' | 'naechsterSchritt' | 'letzterKontakt'>,
  kategorie: string,
  heute: string,
  mehr: { angebote?: readonly Pick<Angebot, 'kontaktId' | 'dealId' | 'status' | 'gestelltAm' | 'geloeschtAm' | 'archiviertAm'>[]; deal?: Pick<Chance, 'id' | 'stufe' | 'wert' | 'historie' | 'naechsterSchritt'> | null; followup?: boolean } = {},
): PhAnlass {
  const akt = (kontakt.aktivitaeten ?? []).filter(a => a && typeof a.am === 'string' && TAG_FORM.test(a.am) && a.art !== 'system')
    .slice().sort((a, b) => (a.am < b.am ? 1 : a.am > b.am ? -1 : 0));
  const letzte = akt[0];
  const letzteAktivitaet = letzte ? { art: ART_WORT[letzte.art] ?? 'Aktivität', ...(letzte.ergebnis && ERGEBNIS_WORT[letzte.ergebnis] ? { ergebnis: ERGEBNIS_WORT[letzte.ergebnis] } : {}), tag: letzte.am.slice(0, 10), vorTagen: Math.max(0, tageZwischen(letzte.am, heute)) } : undefined;

  const offen = (mehr.angebote ?? []).filter(a => a.kontaktId === kontakt.id && a.status === 'gestellt' && !a.geloeschtAm && !a.archiviertAm);
  const juengstes = offen.map(a => a.gestelltAm).filter((t): t is string => typeof t === 'string' && TAG_FORM.test(t)).sort().pop();
  const tageSeitAngebot = juengstes ? Math.max(0, tageZwischen(juengstes, heute)) : undefined;
  const reagiert = juengstes ? akt.some(a => a.am.slice(0, 10) >= juengstes.slice(0, 10) && (REAKTION.has(a.art) || a.ergebnis === 'gespraech' || a.ergebnis === 'termin')) : false;

  const d = mehr.deal ?? null;
  const stufeSeit = d?.historie?.length ? d.historie.map(h => h.am).filter(t => typeof t === 'string' && TAG_FORM.test(t)).sort().pop() : undefined;
  const deal = d ? {
    id: d.id, stufe: d.stufe, wert: Math.round(gesamtwert(d) * 100) / 100,
    ...(stufeSeit ? { stufeSeitTagen: Math.max(0, tageZwischen(stufeSeit, heute)) } : {}),
    ...(d.naechsterSchritt?.datum && TAG_FORM.test(d.naechsterSchritt.datum) ? { naechsterFaellig: d.naechsterSchritt.datum.slice(0, 10) } : {}),
  } : undefined;
  const nsTag = kontakt.naechsterSchritt?.datum && TAG_FORM.test(kontakt.naechsterSchritt.datum) ? kontakt.naechsterSchritt.datum.slice(0, 10) : undefined;
  const naechsterFaellig = nsTag ?? deal?.naechsterFaellig;

  const grund = ((): string => {
    if (tageSeitAngebot !== undefined && !reagiert) return `Angebot ohne Antwort seit ${tagText(tageSeitAngebot)}`;
    if (naechsterFaellig && naechsterFaellig < heute) return `Zugesagter nächster Schritt seit ${tagText(tageZwischen(naechsterFaellig, heute))} überfällig`;
    if (naechsterFaellig === heute) return 'Zugesagter nächster Schritt ist heute fällig';
    if (mehr.followup) return 'Follow-up ist fällig';
    switch (kategorie) {
      case 'versprechen': return 'Zusage steht offen';
      case 'signale': return letzte && letzte.art === 'antwort' ? `Hat sich gemeldet (Antwort vor ${tagText(letzteAktivitaet!.vorTagen)}), noch nicht nachgefasst` : 'Signal ohne Reaktion von uns';
      case 'chancen': return deal ? `Deal in Stufe ${deal.stufe}${deal.stufeSeitTagen !== undefined ? ` seit ${tagText(deal.stufeSeitTagen)}` : ''} — Bewegung halten` : 'Deal ohne Bewegung';
      case 'kunden': return 'Kunde — Bestand sichern';
      case 'pflege': return letzteAktivitaet ? `Letzter Kontakt vor ${tagText(letzteAktivitaet.vorTagen)}` : kontakt.letzterKontakt && TAG_FORM.test(kontakt.letzterKontakt) ? `Letzter Kontakt vor ${tagText(Math.max(0, tageZwischen(kontakt.letzterKontakt, heute)))}` : 'Lange kein Kontakt';
      case 'neu': return letzteAktivitaet ? 'Neu in der Pipeline — noch kein Gespräch' : 'Neu in der Pipeline — noch keine Aktivität';
      default: return KAT_LABEL[kategorie] ?? 'steht heute an';
    }
  })();
  return { grund, ...(letzteAktivitaet ? { letzteAktivitaet } : {}), ...(deal ? { deal } : {}), offeneAngebote: offen.length, ...(tageSeitAngebot !== undefined ? { tageSeitAngebot } : {}), ...(naechsterFaellig ? { naechsterFaellig } : {}) };
}

/** Der Anlass als eine Zeile für Manni (nur Zahlen, Tage, Kennungen, feste Wörter). */
export function phAnlassText(a: PhAnlass): string {
  return [
    `Anlass: ${a.grund}`,
    a.letzteAktivitaet && `letzte Aktivität ${a.letzteAktivitaet.art}${a.letzteAktivitaet.ergebnis ? ` (${a.letzteAktivitaet.ergebnis})` : ''} am ${a.letzteAktivitaet.tag} (vor ${a.letzteAktivitaet.vorTagen} T.)`,
    a.deal && `Deal ${a.deal.id} · Stufe ${a.deal.stufe} · Wert ${a.deal.wert > 0 ? euro(a.deal.wert) : 'ohne Wert'}`,
    `offene Angebote ${a.offeneAngebote}${a.tageSeitAngebot !== undefined ? ` · seit dem Angebot ${a.tageSeitAngebot} T.` : ''}`,
    a.naechsterFaellig && `nächster Schritt fällig am ${a.naechsterFaellig}`,
  ].filter(Boolean).join(' · ');
}

/**
 * Die aktuelle Karte für Manni — NUR selbst gerechnete Angaben (A1, VISION_CONTROL_BAU.md › 4): Kennungen, Kategorie, Punkte, Kanal + Farbe, die Ampel
 * je Kanal (nur Farben), Deal-Stufe, Fälligkeit, „Karte n von m“, Zähler, Restzeit, seit 22.12. der selbst gerechnete Anlass (`phAnlass`). KEIN Text Dritter (kein Name, keine Notiz, kein Aufhänger, kein
 * Leitfaden, keine Telefonnummer) — das Gespräch gilt danach nicht als „fremd gelesen“, Ergebnisse wirken direkt. Namen und Inhalte sieht die Person
 * auf der Bühne; will Manni sie lesen, nimmt er `sales_lage` mit `kontakt` (dann werden Ergebnisse zu Karten — gewollt).
 */
async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const d = phDaten(a);
  const z = phZaehler(d);
  const stand = `Zähler: ${z.mitErgebnis} von ${d.karten.length} Karten mit Ergebnis · ${z.gespraeche} Gespräche (Ziel ${d.ziel.gespraeche}, Termine zählen mit) · ${z.termine} Termine (Ziel ${d.ziel.termine}) · Restzeit ${phRestMinuten(d, new Date().toISOString())} Minuten`;
  const karte = d.karten[a.stelle];
  if (!karte) return { ok: true, text: `Alle Karten sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  // KI-Schalter (Einstellungen › Datenschutz): ist die Markttraktion für Manni ausgeschaltet, geht nichts davon an das Modell.
  const { werkzeugSperreFuer } = await import('@/lib/datenschutz/ki-werkzeuge');
  const sperre = await werkzeugSperreFuer('crm', k.person);
  if (sperre) return nein(403, sperre);
  const f = await frischeKarte(k.person, k.heute, karte.kontaktId);
  if (!f.ok) return f;
  const nr = a.stelle + 1;
  if (!f.kontakt) {
    return { ok: true, text: `Aktuelle Karte ${nr} von ${d.karten.length}: ${f.sicht.eingeschraenkt.has(karte.kontaktId) ? 'eingeschränkter Kontakt (Art. 18) — keine Angaben, nichts festhalten' : 'den Kontakt gibt es nicht mehr'}; mit aktion „ueberspringen“ weiter. ${stand}` };
  }
  const kontakt = f.kontakt, c = f.karte;
  const mandatJe = f.sicht.crm.mandate.some(m => m.status === 'aktiv' && m.kontaktIds.includes(kontakt.id));
  const ampelListe = ampel(kontakt, { hatMandat: mandatJe, hatChance: !!c?.chance });
  const zeilen = [
    `Aktuelle Karte ${nr} von ${d.karten.length} · Kontakt ${kontakt.id} · Kategorie ${karte.kategorie} (${KAT_LABEL[karte.kategorie] ?? karte.kategorie})${c ? ` · ${c.punkte} Punkte` : ' · steht heute nicht mehr in der Liste'} · Stufe ${kontakt.stufe}${kontakt.kreis ? ` · Kreis ${kontakt.kreis}` : ''}`,
    `Gesprächsziel: ${GESPRAECHSZIEL[karte.kategorie] ?? 'nächsten Schritt mit Datum vereinbaren'}${c?.chance ? ` · Deal-Stufe ${c.chance.stufe} — weiter, wenn: ${stufeWeiterWenn(c.chance.stufe) || 'nächster Schritt steht'}` : ''}`,
    `Bester Kanal: ${c?.kanal ? `${c.kanal.kanal} (${c.kanal.farbe})` : 'keiner zulässig'}${ampelListe.length ? ` · Ampel: ${ampelListe.map(s => `${s.kanal} ${s.farbe}`).join(' · ')}` : ''}`,
    [karte.followupId && `Follow-up ${karte.followupId}`, karte.aufgabeId && `Aufgabe ${karte.aufgabeId}`, karte.bezug && `Bezug ${karte.bezug}`, c?.chance && `Deal ${c.chance.id} · Stufe ${c.chance.stufe}`,
      kontakt.naechsterSchritt?.datum && `fällig ${kontakt.naechsterSchritt.datum}`, kontakt.letzterKontakt && `letzter Kontakt ${kontakt.letzterKontakt}`, c?.leitfaden && 'mit Leitfaden'].filter(Boolean).join(' · '),
    // 22.12.: der Anlass, selbst gerechnet — damit Manni für das Gespräch NICHT sales_lage lesen muss (das machte jedes Ergebnis zur Karte).
    phAnlassText(phAnlass(kontakt, karte.kategorie, k.heute, {
      angebote: f.sicht.crm.angebote ?? [],
      deal: c?.chance ?? (karte.bezug ? f.sicht.crm.chancen.find(x => x.id === karte.bezug) ?? null : null),
      followup: !!karte.followupId,
    })),
    stand,
    'Der Anlass oben reicht für das Gespräch — sales_lage nur, wenn die Person ausdrücklich Inhalte (Notizen, Mailverlauf, Leitfaden) braucht. Name, Gründe im Wortlaut, Leitfaden, Telefon und Mail sieht die Person auf der Bühne. Liest du sie selbst (sales_lage mit kontakt), wird danach jedes Ergebnis nur als Karte vorgeschlagen.',
    // 19.12.: Hilfe bei Einwänden — nur der Hinweis auf das Werkzeug, nichts aus dem Gespräch steht in `daten`.
    PH_EINWAND_HINWEIS,
  ].filter(Boolean).join('\n');
  return { ok: true, text: zeilen };
}

/** Hinweis in der Lage (19.12.): Einwand gehört → `einwand_antwort` (erkannte Art + bis zu drei Antwortvorschläge, nur Vorschlag). */
export const PH_EINWAND_HINWEIS = 'Einwand gehört (zu teuer, kein Budget, schon ein Anbieter …)? einwand_antwort mit dem Satz — erkannte Art und bis zu drei Antwortvorschläge, nur Vorschlag. Eine Abmeldung ist kein Einwand: Ergebnis „sperre“ (Karte).';
export const POWER_HOUR_AKTIONEN = ['ergebnis', 'ueberspringen', 'abschliessen'] as const;

export const POWER_HOUR: AblaufArt = {
  art: POWER_HOUR_ART,
  bereich: 'business',
  titel: 'Power Hour',
  beschreibung: 'Die Karten von heute nacheinander: je Person anrufen oder schreiben, Ergebnis und nächsten Schritt festhalten, am Ende die Sitzung abschließen.',
  aktionen: POWER_HOUR_AKTIONEN,
  kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
