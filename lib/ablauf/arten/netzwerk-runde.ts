// ─── Ablauf-Art „Netzwerk-Runde“ (18.12., Vision Control, Paket A3 „Marketing, Netzwerken, Events“) — Bereich Business ─────────────────────
// „Lass uns Kontakte pflegen“: die Personen, die lange nicht kontaktiert sind (Kreis A/B und Multiplikatoren, Takt überschritten — DIESELBE Regel wie
// „Wer ist heute dran?“ › Pflege, `pflegeKandidaten` in lib/manni/marketing-lage.ts), gelesen NUR über `crmSicht` (Art. 18 fehlt ganz). Start friert je
// Person nur Kennung, Kreis, Tage und Takt ein; je Person ein Schritt mit `ziel { seite: 'kontakt', kennung }`, am Ende „Abschluss“ (nur Zahlen).
//   ergebnis     Kontakt festhalten: POST /api/crm/aktivitaet über `innen()` (wie der Knopf der Akte; nach gespraech/termin/rueckruf ist `naechster` Pflicht).
//                Ergebnis „sperre“ (Werbesperre) und alles nach fremdem Text → nur als Karte.
//   verschieben  „später melden“: Netzwerk-Erinnerung als Follow-up am Kontakt (POST /api/crm/followup `anlegen`, Quelle `kadenz`) am Tag `faellig`.
//   entwurf      Text zum Kopieren als Karte (crm_vorschlag `nachricht_entwurf`: Werbesperre/Kanal-Ampel geprüft) — nichts wird versendet; der Schritt läuft weiter.
//   ueberspringen · abschliessen (schreibt nichts — die Wirkungen stehen schon in der Markttraktion).
// Antworten an Manni tragen nur Kennungen, Zahlen und Zustände — kein Name, keine Notiz.

import { ERGEBNISSE, anzeigename, type Ergebnis } from '@/lib/make-one/crm';
import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const NETZWERK_RUNDE_ART = 'netzwerk-runde';
export const NR = { anzahl: 10, anzahlMin: 1, anzahlMax: 30, notizZeichen: 600, naechsterZeichen: 300, entwurfZeichen: 3000, betreffZeichen: 160, abschluss: 'abschluss' } as const;
export const NETZWERK_RUNDE_AKTIONEN = ['ergebnis', 'verschieben', 'entwurf', 'ueberspringen', 'abschliessen'] as const;
const MIT_NAECHSTEM: readonly Ergebnis[] = ['gespraech', 'termin', 'rueckruf'];
const TAG = /^\d{4}-\d{2}-\d{2}$/;

/** Eine eingefrorene Person: nur Kennung, Kreis, Tage, Takt — und im Lauf, was damit geschah. */
export interface NrEintrag { kontaktId: string; kreis: string; seit: number | null; takt: number; ergebnis?: string; erinnerung?: string; entwurf?: number }
export interface NrDaten { datum: string; eintraege: NrEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export function nrDaten(a: Pick<Ablauf, 'daten'>): NrDaten {
  const d = a.daten as Partial<NrDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as NrEintrag[]).filter(x => x && typeof x.kontaktId === 'string') : [] };
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Die Netzwerk-Runde gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';
const stillText = (e: Pick<NrEintrag, 'seit' | 'takt' | 'kreis'>) => `Kreis ${e.kreis} · ${e.seit === null ? 'noch kein Kontakt' : `${e.seit} Tage still`} (Takt ${e.takt})`;

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < NR.anzahlMin || Number(roh) > NR.anzahlMax)) return nein(400, `anzahl ist eine ganze Zahl von ${NR.anzahlMin} bis ${NR.anzahlMax}.`);
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const { pflegeKandidaten } = await import('@/lib/manni/marketing-lage');
  const liste = pflegeKandidaten(s.kontakte, s.crm.wertelisten, s.heute, start.person, typeof roh === 'number' ? roh : NR.anzahl);
  if (!liste.length) return nichtsZuTun('Alle Beziehungen sind im Takt — niemand ist lange nicht kontaktiert. Nichts gestartet.');
  const eintraege: NrEintrag[] = liste.map(p => ({ kontaktId: p.kontaktId, kreis: p.kreis, seit: p.seit, takt: p.takt }));
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => ({ id: `n${i + 1}`, titel: `Kontakt ${i + 1}`, zusatz: stillText(e), ziel: { seite: 'kontakt', kennung: e.kontaktId } })),
      { id: NR.abschluss, titel: 'Abschluss', zusatz: 'Netzwerk-Runde abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = nrDaten(a);
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    if (!e || x.id === NR.abschluss) return x;
    if (s.eingeschraenkt.has(e.kontaktId)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const kt = s.kontakt(e.kontaktId);
    return { ...x, titel: (kt ? anzeigename(kt) : x.titel).slice(0, 120), zusatz: [stillText(e), kt?.firma].filter(Boolean).join(' · ').slice(0, 200) };
  });
}

const mitEintrag = (d: NrDaten, i: number, x: Partial<NrEintrag>) => ({ ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, ...x } : y)) }) as unknown as Record<string, unknown>;

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = nrDaten(a);
  const i = a.stelle;
  const p = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);

  if (e.aktion === 'abschliessen') {
    const mit = d.eintraege.filter(y => y.ergebnis).length;
    const erinnert = d.eintraege.filter(y => y.erinnerung).length;
    const entwuerfe = d.eintraege.reduce((n, y) => n + (y.entwurf ?? 0), 0);
    return { ok: true, fertig: true, abschlussSchritt: NR.abschluss, meldung: `Netzwerk-Runde abgeschlossen: ${d.eintraege.length} Personen — ${mit} Kontakte festgehalten, ${erinnert} Erinnerungen angelegt, ${entwuerfe} Entwürfe als Karte, ${d.eintraege.length - mit - erinnert} offen geblieben.` };
  }
  if (!p) return nein(409, 'Alle Personen sind durch — jetzt nur noch „abschliessen“.');
  if (e.kontakt !== undefined && e.kontakt !== null && e.kontakt !== p.kontaktId) return nein(409, `Die aktuelle Person ist ${p.kontaktId} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Kontakt ${i + 1} übersprungen — noch ${rest} offen.` };

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const kt = s.kontakt(p.kontaktId);
  if (!kt) {
    const grund = s.eingeschraenkt.has(p.kontaktId) ? 'Verarbeitung eingeschränkt (Art. 18)' : 'Kontakt gibt es nicht mehr';
    return { ok: true, schritt: 'uebersprungen', zusatz: grund, meldung: `Kontakt ${i + 1} übersprungen: ${grund} — nichts geändert.` };
  }
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');

  if (e.aktion === 'entwurf') {
    const t = typeof e.text === 'string' ? e.text.trim() : '';
    if (!t) return nein(400, 'entwurf braucht „text“ (die Nachricht in den Worten, die die Person freigeben soll).');
    if (t.length > NR.entwurfZeichen) return nein(413, `Der Entwurf ist zu lang (höchstens ${NR.entwurfZeichen} Zeichen) — nichts vorbereitet.`);
    const betreff = text(e.betreff);
    if (betreff.length > NR.betreffZeichen) return nein(413, `Der Betreff ist zu lang (höchstens ${NR.betreffZeichen} Zeichen) — nichts vorbereitet.`);
    const { crmVorschlag } = await import('@/lib/manni/crm-vorschlag');
    const { istWerkzeugErgebnis } = await import('@/lib/werkzeuge/vertrag');
    const r = await crmVorschlag({ art: 'nachricht_entwurf', kontakt: p.kontaktId, kanal: e.kanal === 'linkedin' ? 'linkedin' : 'mail', text: t, ...(betreff ? { betreff } : {}) }, '', k.person, { sicht: 'business', zoe: { fremdGelesen: !!k.fremdGelesen } });
    const id = istWerkzeugErgebnis(r) ? r.vorschlagId : undefined;
    if (!id) return nein(409, `Kein Entwurf vorbereitet (Werbesperre, Kanal-Ampel rot oder Angabe fehlt — ${istWerkzeugErgebnis(r) ? r.klasse ?? 'eingabe' : 'eingabe'}). Die Gründe sieht die Person in der Akte.`);
    return { ok: true, zusatz: 'Entwurf liegt als Karte', daten: mitEintrag(d, i, { entwurf: (p.entwurf ?? 0) + 1 }), vorschlagId: id, meldung: `VORGESCHLAGEN, NICHT VERSENDET — Entwurf an ${p.kontaktId} liegt als Karte ${id} im Freigabe-Stapel (nur Text zum Kopieren). Der Schritt läuft weiter.` };
  }

  if (e.aktion === 'verschieben') {
    const auf = String(e.faellig ?? '');
    if (!TAG.test(auf)) return nein(400, 'verschieben braucht „faellig“ (JJJJ-MM-TT) — wann die Person sich melden will.');
    if (auf < k.heute) return nein(400, 'Nicht in die Vergangenheit.');
    const was = text(e.notiz) || 'Beziehung pflegen — melden';
    if (was.length > NR.naechsterZeichen) return nein(413, `Der Text ist zu lang (höchstens ${NR.naechsterZeichen} Zeichen) — nichts angelegt.`);
    if (brauchtKarte(k)) return zugAlsKarte(k, {
      ablaufId: a.id, titel: 'Netzwerk-Runde · Erinnerung anlegen', nachher: `Erinnerung an ${p.kontaktId} am ${auf}.`, eingabe: { aktion: 'verschieben', kontakt: p.kontaktId, faellig: auf, ...(text(e.notiz) ? { notiz: was } : {}) },
      zusatz: 'Erinnerung wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT ANGELEGT — Erinnerung an ${p.kontaktId} am ${auf} liegt als Karte ${v} im Freigabe-Stapel.`,
    });
    const schon = (s.crm.followups ?? []).find(f => f.status === 'offen' && f.kontaktId === p.kontaktId && f.faellig === auf);
    if (!schon) {
      const r = await innen('/api/crm/followup', 'POST', { aktion: 'anlegen', kontaktId: p.kontaktId, bezug: { art: 'kontakt', id: p.kontaktId }, text: was, faellig: auf, quelle: 'kadenz' }, k.person);
      if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht angelegt: ${innenFehler(r)}`);
    }
    return { ok: true, schritt: 'fertig', zusatz: `melden am ${auf}`, wirkt: true, daten: mitEintrag(d, i, { erinnerung: auf }), meldung: `${schon ? 'Erinnerung stand schon' : 'Erinnerung angelegt'} — ${p.kontaktId} am ${auf}. Noch ${rest} offen.` };
  }

  if (e.aktion !== 'ergebnis') return nein(400, 'Aktion unbekannt.');
  const ergebnis = e.ergebnis as Ergebnis;
  if (!ERGEBNISSE.includes(ergebnis)) return nein(400, `ergebnis ist eines von: ${ERGEBNISSE.join(' · ')}.`);
  const notiz = text(e.notiz);
  if (notiz.length > NR.notizZeichen) return nein(413, `Die Notiz ist zu lang (höchstens ${NR.notizZeichen} Zeichen) — nichts festgehalten.`);
  const nRoh = (e.naechster && typeof e.naechster === 'object' ? e.naechster : null) as { text?: unknown; datum?: unknown } | null;
  const naechster = nRoh ? { text: text(nRoh.text), datum: String(nRoh.datum ?? '') } : null;
  if (naechster && (!naechster.text || !TAG.test(naechster.datum))) return nein(400, 'naechster braucht text und datum (JJJJ-MM-TT).');
  if (naechster && naechster.text.length > NR.naechsterZeichen) return nein(413, `Der nächste Schritt ist zu lang (höchstens ${NR.naechsterZeichen} Zeichen) — nichts festgehalten.`);
  if (naechster && naechster.datum < k.heute) return nein(400, 'Der nächste Schritt liegt in der Vergangenheit.');
  if (MIT_NAECHSTEM.includes(ergebnis) && !naechster) return nein(400, 'Nach einem Gespräch, Termin oder Rückruf gehört der nächste Schritt dazu (naechster: text und datum) — frag die Person danach. Nichts festgehalten.');
  if (brauchtKarte(k, ergebnis === 'sperre')) return zugAlsKarte(k, {
    ablaufId: a.id, titel: `Netzwerk-Runde · ${ergebnis === 'sperre' ? 'Werbesperre setzen' : 'Kontakt festhalten'}`,
    nachher: ergebnis === 'sperre'
      ? `${p.kontaktId}: Ergebnis „Sperre“ — die Werbesperre wird gesetzt, offene werbliche Follow-ups werden abgesagt. Das lässt sich nur unter Datenschutz wieder aufheben.`
      : `${p.kontaktId}: Ergebnis „${ergebnis}“${naechster ? ` · nächster Schritt am ${naechster.datum}` : ''}${notiz ? ' · mit Notiz' : ''}.`,
    eingabe: { aktion: 'ergebnis', kontakt: p.kontaktId, ergebnis, ...(notiz ? { notiz } : {}), ...(naechster ? { naechster } : {}), ...(typeof e.art === 'string' ? { art: e.art } : {}) },
    zusatz: ergebnis === 'sperre' ? 'Werbesperre wartet auf dein Ja' : 'Ergebnis wartet auf dein Ja',
    // Werbesperre ist kaum umkehrbar: nur der Klick aus der eigenen Sitzung gibt sie frei (nie Kanal, nie Wort) — Gegenprüfung 18.12., Befund 1.
    ...(ergebnis === 'sperre' ? { rechte: 'loeschen' as const } : {}),
    meldung: v => `VORGESCHLAGEN, NICHT FESTGEHALTEN — ${p.kontaktId}: Ergebnis „${ergebnis}“ liegt als Karte ${v} im Freigabe-Stapel und wartet auf das Ja der Person.`,
  });
  const { aktivitaetArt } = await import('./power-hour');
  const art = aktivitaetArt(ergebnis, null, typeof e.art === 'string' ? e.art : undefined);
  const r = await innen('/api/crm/aktivitaet', 'POST', {
    id: p.kontaktId, art, ergebnis, ...(notiz ? { text: notiz } : {}), ...(naechster ? { naechster } : {}),
    anlass: `Netzwerk-Runde: Beziehung pflegen (Kreis ${p.kreis})`,
    ...(k.freigegebenVon && k.vorschlagId ? { vorschlagId: k.vorschlagId } : {}),
  }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht festgehalten: ${innenFehler(r)}`);
  return { ok: true, schritt: 'fertig', zusatz: ergebnis, wirkt: true, daten: mitEintrag(d, i, { ergebnis }), meldung: `Festgehalten — ${p.kontaktId}: ${ergebnis}${naechster ? `, nächster Schritt am ${naechster.datum}` : ''}. Noch ${rest} offen.` };
}

/** Lage für Manni — nur Kennungen, Kreis, Tage, Takt, Zähler; kein Name. */
async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = nrDaten(a);
  const stand = `Zähler: ${d.eintraege.filter(y => y.ergebnis).length} festgehalten · ${d.eintraege.filter(y => y.erinnerung).length} Erinnerungen · ${d.eintraege.length} in der Runde`;
  const p = d.eintraege[a.stelle];
  if (!p) return { ok: true, text: `Alle Personen sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  return { ok: true, text: [
    `Aktuell Kontakt ${a.stelle + 1} von ${d.eintraege.length} · kontakt=${p.kontaktId} · ${stillText(p)}`,
    stand,
    'Name, Akte und Kanal sieht die Person auf der Bühne. Aktionen: ergebnis (ergebnis, notiz, naechster — nach gespraech/termin/rueckruf Pflicht) · verschieben (faellig: wann melden) · entwurf (text, kanal, betreff — nur als Karte) · ueberspringen.',
  ].join('\n') };
}

export const NETZWERK_RUNDE: AblaufArt = {
  art: NETZWERK_RUNDE_ART, bereich: 'business', titel: 'Netzwerk-Runde',
  beschreibung: 'Die Personen, die lange nicht kontaktiert sind (Kreis A/B und Multiplikatoren, Takt überschritten), nacheinander: Kontakt festhalten (mit nächstem Schritt), eine Erinnerung für später anlegen oder einen Text als Karte vorbereiten.',
  aktionen: NETZWERK_RUNDE_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
