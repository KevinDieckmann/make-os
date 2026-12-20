// ─── Ablauf-Art „Qualifizierungsrunde“ (18.12., Vision Control, Paket A1 „Vertrieb komplett“) — Bereich Business ────────────────────────────
// „Qualifiziere die neuen Leads mit mir“: die Leads, die in der Runde dran sind — dieselbe Rechnung wie der Reiter „Leads & Qualifizierung“
// (`leads` + `zuQualifizieren` mit der Person und der Wiedervorlage-Stellschraube), gelesen NUR über `crmSicht` (Art.-18-Personen fehlen ganz).
// Start friert je Lead nur Kennung und Art ein; je Lead ein Schritt mit `ziel` (Firma f-… bzw. Kontakt c-…), am Ende „Abschluss“ mit Bilanz.
//   setze        Stufen je Frage der Sales-Einstellungen und/oder „geprüft“ → POST /api/crm/lead `setze` über `innen()` (der Server prüft Fragen/Stufen).
//   uebernehmen  Lead ohne Zuständige übernehmen → POST `uebernehmen` (an die Person).
//   parken · raus  laufen auf der Seite nie über den Dienstweg (`VON_HAND`) — hier daher IMMER als Karte; erst das Ja der Person (bzw. ihr Klick in der
//                eigenen Sitzung) führt `leadParkenOderRaus` aus, dieselbe Stelle wie der Knopf der Runde und `crm_vorschlag` „lead_parken“.
//   ueberspringen · abschliessen (schreibt nichts).
// Nach fremdem Text im Gespräch wird jede Wirkung Karte. Antworten an Manni: nur Kennungen, Zahlen, Stufen-Kennungen der EIGENEN Scoring-Einstellungen.

import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const QUALIFIZIERUNG_RUNDE_ART = 'qualifizierung-runde';
export const QR = { anzahl: 10, anzahlMin: 1, anzahlMax: 30, grundZeichen: 300, stufenMax: 40, abschluss: 'abschluss' } as const;
export const QUALIFIZIERUNG_RUNDE_AKTIONEN = ['setze', 'uebernehmen', 'parken', 'raus', 'ueberspringen', 'abschliessen'] as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const KENNUNG = /^[a-z0-9][a-z0-9_-]{0,79}$/i;

/** `qualifiziert` = fertig geprüft; `beantwortet` = Antworten festgehalten, noch nicht geprüft (additiv seit dem Durchspielen 18.12.). `sql` = danach SQL-bereit. */
export interface QrEintrag { id: string; art: 'firma' | 'person'; ergebnis?: 'qualifiziert' | 'beantwortet' | 'uebernommen' | 'geparkt' | 'raus'; sql?: boolean; /** Fiel weg (gelöscht, Art. 18) — steht nicht für morgen an. */ entfallen?: boolean }
export interface QrDaten { datum: string; eintraege: QrEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export function qrDaten(a: Pick<Ablauf, 'daten'>): QrDaten {
  const d = a.daten as Partial<QrDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as QrEintrag[]).filter(x => x && typeof x.id === 'string') : [] };
}
export const qrZiel = (e: Pick<QrEintrag, 'id' | 'art'>): AblaufSchritt['ziel'] => ({ seite: e.art === 'firma' ? 'firma' : 'kontakt', kennung: e.id });

/** Bilanz der Runde (rein; nur Zahlen und Lead-Kennungen) — und was morgen dran ist: SQL-bereite Leads brauchen einen Deal bzw. ein Erstgespräch. */
export interface QrBilanz { leads: number; qualifiziert: number; beantwortet: number; uebernommen: number; geparkt: number; raus: number; offen: number; morgen: { sql: string[]; offen: string[] } }
export function qrBilanz(d: Pick<QrDaten, 'eintraege'>): QrBilanz {
  const n = (y: string) => d.eintraege.filter(z => z.ergebnis === y).length;
  return {
    leads: d.eintraege.length, qualifiziert: n('qualifiziert'), beantwortet: n('beantwortet'), uebernommen: n('uebernommen'), geparkt: n('geparkt'), raus: n('raus'),
    offen: d.eintraege.filter(z => !z.entfallen && (!z.ergebnis || z.ergebnis === 'uebernommen')).length,
    morgen: { sql: d.eintraege.filter(z => z.sql && !z.entfallen).map(z => z.id), offen: d.eintraege.filter(z => !z.entfallen && (!z.ergebnis || z.ergebnis === 'uebernommen' || z.ergebnis === 'beantwortet')).map(z => z.id) },
  };
}
export function qrBilanzText(b: QrBilanz): string {
  const morgen = [
    b.morgen.sql.length && `${b.morgen.sql.length} SQL-bereit — Erstgespräch vereinbaren bzw. Deal anlegen (crm_vorschlag deal_anlegen, Karte) (${b.morgen.sql.join(', ')})`,
    b.morgen.offen.length && `${b.morgen.offen.length} noch nicht fertig geprüft (${b.morgen.offen.join(', ')})`,
  ].filter(Boolean);
  return `Bilanz: ${b.leads} Leads — ${b.qualifiziert} geprüft, ${b.beantwortet} mit Antworten (noch nicht geprüft), ${b.uebernommen} übernommen, ${b.geparkt} geparkt, ${b.raus} raus.${morgen.length ? ` Für morgen: ${morgen.join('; ')}.` : ' Für morgen: nichts offen aus dieser Runde.'}`;
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Die Qualifizierungsrunde gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';

/** Die Leads der Runde der Person — dieselbe Rechnung wie der Reiter (auf der Sicht von Manni). */
async function rundeFuer(s: NonNullable<Awaited<ReturnType<typeof sicht>>>, person: string) {
  const [{ leads, zuQualifizieren }, { qualiWiedervorlageTage }] = await Promise.all([import('@/lib/crm/leads'), import('@/lib/crm/stellschrauben')]);
  const zeilen = leads(s.kontakte, s.crm, s.heute);
  return { zeilen, runde: zuQualifizieren(zeilen, { wer: person, heute: s.heute, wiedervorlageTage: qualiWiedervorlageTage(s.crm.wertelisten) }) };
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < QR.anzahlMin || Number(roh) > QR.anzahlMax)) return nein(400, `anzahl ist eine ganze Zahl von ${QR.anzahlMin} bis ${QR.anzahlMax}.`);
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const { runde } = await rundeFuer(s, start.person);
  const eintraege: QrEintrag[] = runde.slice(0, typeof roh === 'number' ? roh : QR.anzahl).map(z => ({ id: z.id, art: z.art === 'firma' ? 'firma' : 'person' }));
  if (!eintraege.length) return nichtsZuTun('In der Qualifizierungsrunde ist gerade kein Lead dran — nichts gestartet.');
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => ({ id: `l${i + 1}`, titel: `Lead ${i + 1}`, zusatz: e.art === 'firma' ? 'Firma' : 'Person', ziel: qrZiel(e) })),
      { id: QR.abschluss, titel: 'Abschluss', zusatz: 'Qualifizierungsrunde abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const { leads } = await import('@/lib/crm/leads');
  const je = new Map(leads(s.kontakte, s.crm, s.heute).map(z => [z.id, z]));
  const d = qrDaten(a);
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    if (!e || x.id === QR.abschluss) return x;
    if (e.art === 'person' && s.eingeschraenkt.has(e.id)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const z = je.get(e.id);
    return z ? { ...x, titel: z.name.slice(0, 120), zusatz: `${z.status} · ${z.score.temperatur}`.slice(0, 200) } : x;
  });
}

/** Die Fragen der EIGENEN Sales-Einstellungen (Kennung → Stufen-Kennungen) — Konfiguration der Instanz, kein Text Dritter. */
async function fragen(s: NonNullable<Awaited<ReturnType<typeof sicht>>>): Promise<{ id: string; stufen: string[] }[]> {
  const { standardScoring } = await import('@/lib/crm/scoring');
  const einst = s.crm.scoring ?? standardScoring();
  return einst.sales.teile.flatMap(t => t.kriterien).filter(k => k.quelle === 'frage').map(k => ({ id: k.id, stufen: k.stufen.map(st => st.id) }));
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = qrDaten(a);
  const i = a.stelle;
  const x = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);
  const mit = (ergebnis: QrEintrag['ergebnis']) => ({ ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, ergebnis } : y)) }) as unknown as Record<string, unknown>;

  if (e.aktion === 'abschliessen') {
    const b = qrBilanz(d);
    return { ok: true, fertig: true, abschlussSchritt: QR.abschluss, daten: { ...a.daten, bilanz: b } as Record<string, unknown>, meldung: `Qualifizierungsrunde abgeschlossen. ${qrBilanzText(b)}` };
  }
  if (!x) return nein(409, 'Alle Leads sind durch — jetzt nur noch „abschliessen“.');
  if (e.lead !== undefined && e.lead !== null && e.lead !== x.id) return nein(409, `Der aktuelle Lead ist ${x.id} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Lead ${i + 1} übersprungen — noch ${rest} offen.` };

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const entfallen = { ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, entfallen: true } : y)) } as unknown as Record<string, unknown>;
  if (x.art === 'person' && s.eingeschraenkt.has(x.id)) return { ok: true, schritt: 'uebersprungen', zusatz: 'Verarbeitung eingeschränkt (Art. 18)', daten: entfallen, meldung: `Lead ${i + 1} übersprungen: Verarbeitung eingeschränkt (Art. 18) — nichts geändert.` };
  // Inzwischen gelöscht (Kontakt bzw. Firma): nichts tun, der Schritt fällt ohne Namen heraus — sonst hinge die Runde an einem 404.
  const da = x.art === 'person' ? !!s.kontakt(x.id) : s.crm.firmen.some(f => f.id === x.id);
  if (!da) return { ok: true, schritt: 'uebersprungen', zusatz: 'Lead gibt es nicht mehr', daten: entfallen, meldung: `Lead ${i + 1} übersprungen: den Lead gibt es nicht mehr — nichts geändert. Noch ${rest} offen.` };

  if (e.aktion === 'parken' || e.aktion === 'raus') {
    const parken = e.aktion === 'parken';
    const bis = e.wiedervorlage === undefined || e.wiedervorlage === null ? '' : String(e.wiedervorlage);
    if (parken && (!TAG.test(bis) || bis < k.heute)) return nein(400, 'Parken braucht „wiedervorlage“ (JJJJ-MM-TT, ab heute).');
    const grund = text(e.grund);
    if (grund.length > QR.grundZeichen) return nein(413, `Der Grund ist zu lang (höchstens ${QR.grundZeichen} Zeichen) — nichts geändert.`);
    const { istGrundParken, istGrundRaus, GRUND_RAUS } = await import('@/lib/crm/lead-grund');
    const grundArt = e.grund_art === undefined || e.grund_art === null ? undefined : String(e.grund_art);
    if (parken ? grundArt !== undefined && !istGrundParken(grundArt) : !istGrundRaus(grundArt)) return nein(400, parken ? 'grund_art passt nicht zu „Parken“.' : `„raus“ braucht grund_art aus der Liste: ${GRUND_RAUS.map(g => g.id).join(' · ')}.`);
    // Wie auf der Seite nie über den Dienstweg: ohne Ja (bzw. Klick der Person in ihrer Sitzung) nur als Karte.
    if (brauchtKarte(k, true)) return zugAlsKarte(k, {
      ablaufId: a.id, titel: `Qualifizierungsrunde · ${parken ? 'Lead parken' : 'Lead raus (Kein Fit)'}`,
      nachher: parken ? `Lead ${x.id}: ruht bis ${bis}${grundArt ? ` (${grundArt})` : ''} · danach zurück in der Runde.` : `Lead ${x.id}: raus (Kein Fit, ${grundArt}).`,
      eingabe: { aktion: e.aktion, lead: x.id, ...(parken ? { wiedervorlage: bis } : {}), ...(grundArt ? { grund_art: grundArt } : {}), ...(grund ? { grund } : {}) },
      zusatz: parken ? 'Parken wartet auf dein Ja' : 'Raus wartet auf dein Ja',
      meldung: v => `VORGESCHLAGEN, NICHT GEÄNDERT — Lead ${x.id} ${parken ? 'parken' : 'raus'} liegt als Karte ${v} im Freigabe-Stapel und wartet auf das Ja der Person.`,
    });
    const { leadParkenOderRaus } = await import('@/lib/crm/lead-parken-server');
    const r = await leadParkenOderRaus({ aktion: parken ? 'parken' : 'raus', id: x.id, ...(parken ? { bis } : {}), ...(grundArt ? { grundArt } : {}), ...(grund ? { grund } : {}) }, k.person, { art: 'zoe', person: k.person });
    if (!r.ok) return nein(r.status, `Nicht geändert: ${r.status === 404 ? 'Lead nicht gefunden.' : r.status === 409 ? 'Der Lead ist gesperrt (offener Deal, SQL oder eingeschränkt).' : 'Eingabe passt nicht.'}`);
    return { ok: true, schritt: 'fertig', wirkt: true, zusatz: parken ? `ruht bis ${bis}` : 'raus (Kein Fit)', daten: mit(parken ? 'geparkt' : 'raus'), meldung: `${parken ? `Geparkt bis ${bis}` : 'Raus (Kein Fit)'} — Lead ${x.id}. Noch ${rest} offen.` };
  }

  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  if (e.aktion === 'uebernehmen') {
    if (brauchtKarte(k)) return zugAlsKarte(k, {
      ablaufId: a.id, titel: 'Qualifizierungsrunde · Lead übernehmen', nachher: `Lead ${x.id}: Personen ohne Zuständige gehen an die Person.`, eingabe: { aktion: 'uebernehmen', lead: x.id },
      zusatz: 'Übernehmen wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT GEÄNDERT — Lead ${x.id} übernehmen liegt als Karte ${v} im Freigabe-Stapel.`,
    });
    const r = await innen('/api/crm/lead', 'POST', { aktion: 'uebernehmen', id: x.id, an: k.person }, k.person);
    if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht übernommen: ${innenFehler(r)}`);
    return { ok: true, zusatz: 'übernommen', daten: mit('uebernommen'), meldung: `Übernommen — ${Number(r.json.uebernommen) || 0} Personen von Lead ${x.id} sind jetzt bei der Person${Number(r.json.ausgelassen) ? ` (${Number(r.json.ausgelassen)} eingeschränkte ausgelassen)` : ''}. Der Schritt läuft weiter (qualifizieren oder überspringen).` };
  }

  if (e.aktion !== 'setze') return nein(400, 'Aktion unbekannt.');
  const stufenRoh = e.stufen && typeof e.stufen === 'object' && !Array.isArray(e.stufen) ? e.stufen as Record<string, unknown> : null;
  if (e.stufen !== undefined && !stufenRoh) return nein(400, 'stufen ist ein Objekt { <Frage>: <Stufe> }.');
  const stufen: Record<string, string | null> = {};
  if (stufenRoh) {
    if (Object.keys(stufenRoh).length > QR.stufenMax) return nein(413, `Höchstens ${QR.stufenMax} Antworten auf einmal — nichts geändert.`);
    const fr = new Map((await fragen(s)).map(f => [f.id, f.stufen]));
    for (const [frage, stufe] of Object.entries(stufenRoh)) {
      if (!KENNUNG.test(frage) || !fr.has(frage)) return nein(400, `Die Frage „${frage.slice(0, 40)}“ gibt es in den Scoring-Einstellungen nicht — möglich: ${Array.from(fr.keys()).join(' · ')}.`);
      if (stufe !== null && !(typeof stufe === 'string' && fr.get(frage)!.includes(stufe))) return nein(400, `Die Stufe passt nicht zur Frage „${frage}“ — möglich: ${fr.get(frage)!.join(' · ')}.`);
      stufen[frage] = stufe as string | null;
    }
  }
  const geprueft = e.geprueft === true;
  if (!Object.keys(stufen).length && !geprueft) return nein(400, 'setze braucht „stufen“ (Frage → Stufe) und/oder „geprueft: true“.');
  const felder = { ...(Object.keys(stufen).length ? { stufen } : {}), ...(geprueft ? { geprueft: true } : {}) };
  if (brauchtKarte(k)) return zugAlsKarte(k, {
    ablaufId: a.id, titel: 'Qualifizierungsrunde · Antworten festhalten', nachher: `Lead ${x.id}: ${Object.keys(stufen).length} Antworten${geprueft ? ' · geprüft' : ''}.`, eingabe: { aktion: 'setze', lead: x.id, ...felder },
    zusatz: 'Antworten warten auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT FESTGEHALTEN — Antworten zu Lead ${x.id} liegen als Karte ${v} im Freigabe-Stapel.`,
  });
  const r = await innen('/api/crm/lead', 'POST', { aktion: 'setze', id: x.id, felder }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht festgehalten: ${innenFehler(r)}`);
  // Neuer Stand des Leads (nur Zahlen/Kennungen der eigenen Einstellungen): Score, SQL-bereit, was fehlt.
  const { leads, fehltBisSqlZeile } = await import('@/lib/crm/leads');
  const neu = await sicht(k.person);
  const z = neu ? leads(neu.kontakte, neu.crm, neu.heute).find(y => y.id === x.id) : undefined;
  const fehlt = z ? fehltBisSqlZeile(z) : [];
  const sql = !!z && !fehlt.length;
  const daten = { ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, ergebnis: geprueft ? 'qualifiziert' as const : 'beantwortet' as const, ...(sql ? { sql: true } : {}) } : y)) } as unknown as Record<string, unknown>;
  return {
    ok: true, ...(geprueft ? { schritt: 'fertig' as const, wirkt: true as const } : {}), zusatz: geprueft ? (sql ? 'geprüft · SQL-bereit' : 'geprüft') : `${Object.keys(stufen).length} Antworten`, daten,
    meldung: `Festgehalten — Lead ${x.id}: ${Object.keys(stufen).length} Antworten${geprueft ? ', geprüft' : ''}.${z ? ` Score ${z.score.punkte} (${z.score.temperatur}) · ${fehlt.length ? `fehlt bis SQL: ${fehlt.length} Kriterien` : 'SQL-Kriterien erfüllt — nächster Schritt: Erstgespräch vereinbaren bzw. Deal anlegen (crm_vorschlag deal_anlegen, als Karte)'}.` : ''}${geprueft ? ` Noch ${rest} offen.` : ' Der Schritt läuft weiter (weitere Antworten, „geprueft: true“ oder überspringen).'}`,
  };
}

/** Lage für Manni — nur Kennung, Art, Status, Score, Temperatur, Anzahl Personen, offene Fragen der EIGENEN Einstellungen; kein Name, keine Antworttexte. */
async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const d = qrDaten(a);
  const n = (y: string) => d.eintraege.filter(z => z.ergebnis === y).length;
  const stand = `Zähler: ${n('qualifiziert')} geprüft · ${n('beantwortet')} mit Antworten · ${n('uebernommen')} übernommen · ${n('geparkt')} geparkt · ${n('raus')} raus · ${d.eintraege.length} in der Runde`;
  const x = d.eintraege[a.stelle];
  if (!x) return { ok: true, text: `Alle Leads sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  const { werkzeugSperreFuer } = await import('@/lib/datenschutz/ki-werkzeuge');
  const sperre = await werkzeugSperreFuer('crm', k.person);
  if (sperre) return nein(403, sperre);
  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const { leads, fehltBisSqlZeile } = await import('@/lib/crm/leads');
  const z = leads(s.kontakte, s.crm, s.heute).find(y => y.id === x.id);
  if (!z) return { ok: true, text: `Aktueller Lead ${a.stelle + 1} von ${d.eintraege.length}: steht nicht mehr in der Kartei (oder ist eingeschränkt) — mit „ueberspringen“ weiter. ${stand}` };
  const fr = await fragen(s);
  const beantwortet = new Set(Object.keys(z.stufen ?? {}));
  const offen = fr.filter(f => !beantwortet.has(f.id));
  return { ok: true, text: [
    `Aktueller Lead ${a.stelle + 1} von ${d.eintraege.length} · ${z.id} (${z.art}) · Status ${z.status} · Score ${z.score.punkte} (${z.score.temperatur}) · ${z.personen.length} Personen · Kanal ${z.kanal}${z.ohneBesitzer ? ' · ohne Zuständige (übernehmen möglich)' : ''}${z.deal ? ' · hat schon einen Deal' : ''} · fehlt bis SQL: ${fehltBisSqlZeile(z).length} Kriterien`,
    `Offene Fragen (Kennung: Stufen): ${offen.map(f => `${f.id}: ${f.stufen.join('/')}`).join(' · ') || 'keine'}`,
    stand,
    'Name, Herkunft und bisherige Antworten sieht die Person auf der Bühne. Aktionen: setze (stufen, geprueft) · uebernehmen · parken (wiedervorlage, grund_art, grund — als Karte) · raus (grund_art, grund — als Karte) · ueberspringen.',
  ].join('\n') };
}

/**
 * Die Antwortfelder für die Schritt-Leiste (19.12., Zug „antworten“): je Frage der EIGENEN Sales-Einstellungen eine Wahl (Name der Frage, Texte der
 * Stufen — Konfiguration der Instanz), vorbelegt mit dem, was am Lead schon festgehalten ist. Nur für den aktuellen Lead; eingeschränkt (Art. 18),
 * gelöscht oder nicht mehr in der Kartei → keine Felder (409). Geht nur an die Oberfläche der Person, nie an ein Modell.
 */
async function felder(a: Ablauf, zug: string, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ felder: import('../zuege').ZugFeld[] }>> {
  if (zug !== 'antworten') return nein(404, 'Zu diesem Zug gibt es keine Felder.');
  const x = qrDaten(a).eintraege[a.stelle];
  if (!x) return nein(409, 'Alle Leads sind durch — es gibt nichts mehr festzuhalten.');
  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  if (x.art === 'person' && s.eingeschraenkt.has(x.id)) return nein(409, 'Verarbeitung eingeschränkt (Art. 18) — hier wird nichts festgehalten.');
  const { leads } = await import('@/lib/crm/leads');
  const z = leads(s.kontakte, s.crm, s.heute).find(y => y.id === x.id);
  if (!z) return nein(409, 'Den Lead gibt es nicht mehr — mit „Überspringen“ weiter.');
  const { standardScoring } = await import('@/lib/crm/scoring');
  const einst = s.crm.scoring ?? standardScoring();
  const fragenListe = einst.sales.teile.flatMap(t => t.kriterien).filter(f => f.quelle === 'frage' && KENNUNG.test(f.id) && !f.id.includes('.'));
  if (fragenListe.length > QR.stufenMax) return nein(413, `Mehr als ${QR.stufenMax} Fragen — bitte auf der Seite „Leads & Qualifizierung“ festhalten.`);
  const bisher = (z.stufen ?? {}) as Record<string, string | null | undefined>;
  return {
    ok: true,
    felder: fragenListe.map(f => {
      const da = typeof bisher[f.id] === 'string' && f.stufen.some(st => st.id === bisher[f.id]) ? bisher[f.id] as string : undefined;
      return { pfad: `stufen.${f.id}`, wort: f.name, art: 'wahl' as const, optionen: f.stufen.map(st => ({ wert: st.id, wort: st.text })), ...(da ? { vorgabe: da } : {}) };
    }),
  };
}

export const QUALIFIZIERUNG_RUNDE: AblaufArt = {
  art: QUALIFIZIERUNG_RUNDE_ART, bereich: 'business', titel: 'Qualifizierungsrunde',
  beschreibung: 'Die Leads, die in der Qualifizierung dran sind: Antworten je Frage festhalten, als geprüft markieren, übernehmen — parken oder raus nur als Karte zum Ja.',
  aktionen: QUALIFIZIERUNG_RUNDE_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage, felder,
};
