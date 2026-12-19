// ─── Aktions-Katalog · Kalender, Aufgaben, Planung (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Gleiche Regeln: Route der Oberfläche, Felder, Wirkung, Vorschau — rein, client-sicher,
// keine Namen/Beträge. Hilfen (`t`, `mitWert`) bei Bedarf hier lokal definieren, nicht aus aktionen.ts importieren (Kreis).
//
// Abdeckung P4 (MANNI_ABDECKUNG.md): alles hier gilt in Business UND Privat — der Bereich kommt NUR aus dem Modus des Gesprächs (Feld `space`,
// das der Server setzt; lib/manni/aktion-werkzeug.ts). Darum tragen alle Aktionen `bereich: 'planung'` (die im Modus Privat zugelassene Klasse) und
// lesen ihren Stand mit `space={space}`: ein Ziel, eine Routine, ein Zeit-Block des ANDEREN Bereichs wird gar nicht gefunden.
//   Ziele      ziel_aendern · ziel_abschliessen · ziel_archivieren   PATCH /api/state/ziele   (`teil` mit Stand → 409, Kaskade läuft in der Route)
//   Routinen   routine_anlegen · routine_aendern                     PATCH /api/state/routinen (Säuberer der Route; fremde Routinen → 403)
//   Kapazität  kapazitaet_grundwert · kapazitaet_ausnahme            PATCH /api/kapazitaet     (eigene bzw. als Inhaber die des Teams)
//   Fokus      fokus_soll                                            PUT   /api/fokus/steuerung (eigene Soll-Zeit je Thema des Bereichs)
//   Zeit       zeit_umbuchen · zeit_zuordnen                         POST  /api/state/zeit     (nur eigene Blöcke)
// Nicht hier (eigene Werkzeuge, ein Weg statt zwei): Termin ändern = `termin_vorbereiten` (aendern), Aufgabe/Projekt = `aufgabe_aendern` bzw.
// `projekt_ablegen`, Fokus starten/beenden = `fokus_schalten`, Inbox = `inbox_aktion`. Die Einwilligung „Erholung zählt in der Kapazität“ (Art. 9)
// gibt es bewusst NICHT als Aktion — sie erklärt nur die Person selbst in der Oberfläche.
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { localDay } from '@/lib/zeit';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
const SPACE = { typ: 'wahl', werte: ['business', 'privat'], beschreibung: 'Setzt das System aus dem Modus — nicht angeben' } as const;
const HORIZONTE = ['jahr', 'quartal', 'monat', 'woche', 'tag'] as const;
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9_.:~-]{0,79}$/;
const ISO_ZEIT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const kennungFehler = (v: unknown, was: string) => (typeof v === 'string' && KENNUNG.test(v) ? null : `${was}: das ist keine Kennung — lies sie mit planung_lage bzw. kapazitaet_lage.`);
const wohin = (f: Readonly<Record<string, unknown>>) => WEG.ziel(String(f.id));
const zielStand = { liste: '{horizont}', feld: 'stand', idFeld: 'id', abfrage: 'space={space}&fuer={fuer}' } as const;
const zielKopf = {
  horizont: { typ: 'wahl', werte: HORIZONTE, beschreibung: 'Ebene des Ziels (steht in planung_lage hinter der Kennung)' },
  id: { typ: 'text', max: 80, beschreibung: 'Kennung des Ziels (ziel=… aus planung_lage)' },
  fuer: { typ: 'wahl', werte: ['wir', 'ich'], beschreibung: 'wir = gemeinsame Ziele (Vorgabe), ich = die eigenen Ziele der Person' },
  space: SPACE,
} as const;
const zielRumpf = (f: Readonly<Record<string, unknown>>, felder: Record<string, unknown>, stand?: string) =>
  ({ horizont: f.horizont, ...(f.fuer === 'ich' ? { fuer: 'ich' } : {}), ops: [{ op: 'teil', id: f.id, felder, ...(stand ? { stand } : {}) }] });

/** Routinen: dieselben Werte wie der Säuberer der Route (lib/planung/routinen.ts `sauberRoutine`, `RHYTHMEN` — Wächter prüft den Gleichlauf). */
export const ROUTINE_WANN = ['morgen', 'tag', 'abend'] as const;
export const ROUTINE_KATEGORIEN = ['gesundheit', 'erholung', 'leben', 'business'] as const;
export const ROUTINE_RHYTHMEN = ['taeglich', '3x-woche', 'woechentlich', 'monatlich', 'quartal', 'halbjahr', 'jaehrlich'] as const;
export const ROUTINE_NUR_PRIVAT = 'Gesundheits- und Erholungs-Routinen gehören zum Privat-Bereich — im Modus Business lege ich sie nicht an. Wechsle oben auf Privat.';
const routineFelder = {
  label: { typ: 'text', max: 120, beschreibung: 'Name der Routine' },
  wann: { typ: 'wahl', werte: ROUTINE_WANN, beschreibung: 'Tageszeit' },
  dauerMin: { typ: 'zahl', beschreibung: 'Dauer in Minuten (5–120)' },
  rhythmus: { typ: 'wahl', werte: ROUTINE_RHYTHMEN, beschreibung: 'Wie oft' },
} as const;
const routinePruefen = (f: Readonly<Record<string, unknown>>): string | null => {
  if (f.dauerMin !== undefined && (!Number.isInteger(f.dauerMin) || Number(f.dauerMin) < 5 || Number(f.dauerMin) > 120)) return 'dauerMin: ganze Minuten von 5 bis 120.';
  if (f.space === 'business' && (f.kategorie === 'gesundheit' || f.kategorie === 'erholung')) return ROUTINE_NUR_PRIVAT;
  if (f.space === 'privat' && f.kategorie === 'business') return 'Eine Business-Routine lege ich nur im Modus Business an.';
  return null;
};

export const AKTIONEN_PLANUNG: readonly AktionDef[] = [
  // ── Ziele ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'ziel_aendern', bereich: 'planung', titel: 'Ziel ändern',
    beschreibung: 'Ändert ein bestehendes Ziel im Bereich des Modus: Titel, Termin, Zielwert, Fortschritt (0–100), Messlatte, Notiz — nur die genannten Felder. Kennung und Ebene aus planung_lage. Abschließen und archivieren sind eigene Aktionen.',
    route: '/api/state/ziele', methode: 'PATCH', wirkung: 'intern',
    felder: {
      ...zielKopf,
      titel: { typ: 'text', max: 200, beschreibung: 'Neuer Titel (optional)' },
      termin: { typ: 'datum', beschreibung: 'Neuer Termin JJJJ-MM-TT (optional)' },
      zielwert: { typ: 'zahl', beschreibung: 'Neues Zahlenziel, größer als 0 (optional)' },
      fortschritt: { typ: 'zahl', beschreibung: 'Fortschritt 0–100 (optional)' },
      messlatte: { typ: 'text', max: 300, beschreibung: 'Woran „erreicht“ gemessen wird (optional)' },
      notiz: { typ: 'text', max: 400, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['horizont', 'id'],
    stand: zielStand,
    pruefen: f => kennungFehler(f.id, 'id')
      ?? (['titel', 'termin', 'zielwert', 'fortschritt', 'messlatte', 'notiz'].some(k => f[k] !== undefined) ? null : 'Nenne mindestens ein Feld, das sich ändern soll.')
      ?? (f.fortschritt !== undefined && (!Number.isInteger(f.fortschritt) || Number(f.fortschritt) < 0 || Number(f.fortschritt) > 100) ? 'fortschritt: ganze Zahl von 0 bis 100.' : null)
      ?? (f.zielwert !== undefined && !(Number(f.zielwert) > 0) ? 'zielwert: größer als 0.' : null),
    anfrage: (f, _k, stand) => zielRumpf(f, mitWert({ titel: f.titel, termin: f.termin, zielwert: typeof f.zielwert === 'number' ? Math.round(f.zielwert * 10) / 10 : undefined, fortschritt: f.fortschritt, messlatte: f.messlatte, notiz: f.notiz }), stand),
    vorschau: f => [f.titel && `Titel „${t(f.titel)}“`, f.termin && `Termin ${t(f.termin, 10)}`, typeof f.zielwert === 'number' && `Zielwert ${f.zielwert}`, typeof f.fortschritt === 'number' && `Fortschritt ${f.fortschritt} %`, f.messlatte && `Messlatte „${t(f.messlatte)}“`, f.notiz && 'Notiz'].filter(Boolean).join(' · ') || '—',
    zeigen: wohin,
  },
  {
    id: 'ziel_abschliessen', bereich: 'planung', titel: 'Ziel abschließen',
    beschreibung: 'Hakt ein Ziel als erreicht ab (Fortschritt 100) — oder öffnet es wieder (wieder_oeffnen: true). Kennung und Ebene aus planung_lage.',
    route: '/api/state/ziele', methode: 'PATCH', wirkung: 'intern',
    felder: { ...zielKopf, wieder_oeffnen: { typ: 'bool', beschreibung: 'true: das Ziel wieder öffnen statt abschließen' } },
    pflicht: ['horizont', 'id'],
    stand: zielStand,
    pruefen: f => kennungFehler(f.id, 'id'),
    anfrage: (f, _k, stand) => zielRumpf(f, f.wieder_oeffnen === true ? { erledigt: false } : { erledigt: true, erledigtAm: localDay(), fortschritt: 100 }, stand),
    vorschau: f => (f.wieder_oeffnen === true ? 'wieder offen' : 'erreicht — abgehakt (lässt sich wieder öffnen)'),
    zeigen: wohin,
  },
  {
    id: 'ziel_archivieren', bereich: 'planung', titel: 'Ziel archivieren',
    beschreibung: 'Legt EIN Ziel ins Archiv der Planung: es verschwindet aus den Listen, bleibt gespeichert und lässt sich in der Planung aus dem Archiv zurückholen. Gelöscht wird nichts. Kennung und Ebene aus planung_lage.',
    route: '/api/state/ziele', methode: 'PATCH', wirkung: 'intern',
    felder: { ...zielKopf },
    pflicht: ['horizont', 'id'],
    stand: zielStand,
    pruefen: f => kennungFehler(f.id, 'id'),
    anfrage: (f, _k, stand) => zielRumpf(f, { archiviertAm: new Date().toISOString() }, stand),
    vorschau: () => '1 Ziel ins Archiv — nichts wird gelöscht, in der Planung zurückholbar',
    zeigen: wohin,
  },
  // ── Routinen (gemeinsame bzw. eigene; fremde lehnt die Route ab) ───────────────────────────────────────────────────────────────────────
  {
    id: 'routine_anlegen', bereich: 'planung', titel: 'Routine anlegen',
    beschreibung: 'Legt eine GEMEINSAME Routine im Bereich des Modus an (Name, Tageszeit, Dauer, Rhythmus, Kategorie). Gesundheit und Erholung nur im Modus Privat, „business“ nur im Modus Business.',
    route: '/api/state/routinen', methode: 'PATCH', wirkung: 'intern',
    felder: { ...routineFelder, kategorie: { typ: 'wahl', werte: ROUTINE_KATEGORIEN, beschreibung: 'Wozu sie zählt' }, space: SPACE },
    pflicht: ['label', 'wann', 'kategorie'],
    pruefen: routinePruefen,
    anfrage: (f, kennung) => ({ ops: [{ op: 'upsert', eintrag: { id: kennung, label: f.label, wann: f.wann, kategorie: f.kategorie, dauerMin: f.dauerMin ?? 15, aktiv: true, space: f.space === 'privat' ? 'privat' : 'business', ...mitWert({ rhythmus: f.rhythmus }) } }] }),
    vorschau: f => `„${t(f.label, 120)}“ · ${t(f.wann, 10)} · ${f.dauerMin ?? 15} Min.${f.rhythmus ? ` · ${t(f.rhythmus, 20)}` : ' · täglich'} · ${t(f.kategorie, 20)}`,
    zeigen: () => WEG.routinen(),
  },
  {
    id: 'routine_aendern', bereich: 'planung', titel: 'Routine ändern',
    beschreibung: 'Ändert eine eigene oder gemeinsame Routine im Bereich des Modus: Name, Tageszeit, Dauer, Rhythmus, pausieren (aktiv: false) oder wieder aktivieren. Routinen einer anderen Person lehnt der Server ab. Kennung aus routinen_lage bzw. der Routinen-Seite.',
    route: '/api/state/routinen', methode: 'PATCH', wirkung: 'intern',
    felder: { id: { typ: 'text', max: 60, beschreibung: 'Kennung der Routine' }, ...routineFelder, aktiv: { typ: 'bool', beschreibung: 'false = pausieren, true = wieder aktiv' }, space: SPACE },
    pflicht: ['id'],
    stand: { liste: 'routinen', feld: 'stand', idFeld: 'id', abfrage: 'space={space}&sicht=ich' },
    pruefen: f => kennungFehler(f.id, 'id') ?? routinePruefen(f)
      ?? (['label', 'wann', 'dauerMin', 'rhythmus', 'aktiv'].some(k => f[k] !== undefined) ? null : 'Nenne mindestens ein Feld, das sich ändern soll.'),
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'teil', id: f.id, felder: { ...mitWert({ label: f.label, wann: f.wann, dauerMin: f.dauerMin, rhythmus: f.rhythmus }), ...(typeof f.aktiv === 'boolean' ? { aktiv: f.aktiv } : {}) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => [f.label && `Name „${t(f.label, 120)}“`, f.wann && t(f.wann, 10), f.dauerMin !== undefined && `${f.dauerMin} Min.`, f.rhythmus && t(f.rhythmus, 20), f.aktiv === false && 'pausiert', f.aktiv === true && 'wieder aktiv'].filter(Boolean).join(' · ') || '—',
    zeigen: () => WEG.routinen(),
  },
  // ── Kapazität ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'kapazitaet_grundwert', bereich: 'planung', titel: 'Kapazität: Stunden je Woche',
    beschreibung: 'Setzt die belastbaren Stunden je Woche einer Person (person=… aus kapazitaet_lage) — die eigene, oder als Inhaber die des Teams. Ohne stunden: zurück auf die Vorgabe.',
    route: '/api/kapazitaet', methode: 'PATCH', wirkung: 'intern',
    felder: {
      person: { typ: 'text', max: 48, beschreibung: 'Kennung der Person aus kapazitaet_lage (person=…)' },
      stunden: { typ: 'zahl', beschreibung: 'Belastbare Stunden je Woche (weglassen = Vorgabe)' },
    },
    pflicht: ['person'],
    pruefen: f => kennungFehler(f.person, 'person') ?? (f.stunden !== undefined && (Number(f.stunden) < 0 || Number(f.stunden) > 168) ? 'stunden: 0 bis 168 je Woche.' : null),
    anfrage: f => ({ ops: [{ op: 'grundwert', person: f.person, stundenWoche: typeof f.stunden === 'number' ? f.stunden : null }] }),
    vorschau: f => (typeof f.stunden === 'number' ? `${f.stunden} Stunden je Woche` : 'zurück auf die Vorgabe'),
    zeigen: () => WEG.kapazitaet(),
  },
  {
    id: 'kapazitaet_ausnahme', bereich: 'planung', titel: 'Kapazität: Urlaub oder fester Block',
    beschreibung: 'Trägt in der Kapazität eine Ausnahme ein: „urlaub“ (von–bis, zählt als nicht verfügbar) oder „block“ (feste Stunden je Woche ab von, optional bis). person=… aus kapazitaet_lage. Kein Kalendertermin — den legt termin_vorbereiten an.',
    route: '/api/kapazitaet', methode: 'PATCH', wirkung: 'intern',
    felder: {
      person: { typ: 'text', max: 48, beschreibung: 'Kennung der Person aus kapazitaet_lage (person=…)' },
      art: { typ: 'wahl', werte: ['urlaub', 'block'], beschreibung: 'urlaub oder block' },
      von: { typ: 'datum', beschreibung: 'Ab Tag JJJJ-MM-TT' },
      bis: { typ: 'datum', beschreibung: 'Bis Tag JJJJ-MM-TT (Pflicht bei urlaub)' },
      stunden: { typ: 'zahl', beschreibung: 'Nur block: Stunden je Woche' },
      titel: { typ: 'text', max: 80, beschreibung: 'Kurzer Titel (optional; sieht nur die Person selbst)' },
    },
    pflicht: ['person', 'art', 'von'],
    pruefen: f => kennungFehler(f.person, 'person')
      ?? (f.art === 'urlaub' && !f.bis ? 'Urlaub braucht von und bis.' : null)
      ?? (typeof f.bis === 'string' && typeof f.von === 'string' && f.bis < f.von ? 'bis liegt vor von.' : null)
      ?? (f.art === 'block' && !(Number(f.stunden) > 0) ? 'Ein Block braucht stunden je Woche (größer als 0).' : null),
    anfrage: (f, kennung) => ({ ops: [{ op: 'ausnahme', person: f.person, ausnahme: { id: kennung, art: f.art, von: f.von, ...mitWert({ bis: f.bis, titel: f.titel }), ...(f.art === 'block' ? { stundenWoche: f.stunden } : {}) } }] }),
    vorschau: f => `${f.art === 'urlaub' ? 'Urlaub' : `Block ${f.stunden} h je Woche`} · ${t(f.von, 10)}${f.bis ? ` bis ${t(f.bis, 10)}` : ''}${f.titel ? ` · „${t(f.titel)}“` : ''}`,
    zeigen: () => WEG.kapazitaet(),
  },
  // ── Fokus-Soll (eigene Soll-Zeit je Thema, je Bereich getrennt) ───────────────────────────────────────────────────────────────────────
  {
    id: 'fokus_soll', bereich: 'planung', titel: 'Fokus-Soll setzen',
    beschreibung: 'Setzt die EIGENE Soll-Zeit (Stunden je Woche) für ein Fokus-Thema des Bereichs — thema=… aus kapazitaet_lage (Abschnitt Zeit & Fokus). Ohne stunden: das Soll entfernen. Die Themen selbst und ihre Gewichte ändert die Person auf der Fokus-Seite.',
    route: '/api/fokus/steuerung', methode: 'PUT', wirkung: 'intern',
    felder: {
      thema: { typ: 'text', max: 60, beschreibung: 'Kennung des Themas (thema=…)' },
      stunden: { typ: 'zahl', beschreibung: 'Soll in Stunden je Woche (weglassen = entfernen)' },
      space: SPACE,
    },
    pflicht: ['thema'],
    pruefen: f => kennungFehler(f.thema, 'thema') ?? (f.stunden !== undefined && (Number(f.stunden) < 0 || Number(f.stunden) > 168) ? 'stunden: 0 bis 168 je Woche.' : null),
    anfrage: f => ({ bereich: f.space === 'privat' ? 'privat' : 'business', aktion: 'soll', soll: { [String(f.thema)]: typeof f.stunden === 'number' && f.stunden > 0 ? f.stunden : null } }),
    vorschau: f => (typeof f.stunden === 'number' && f.stunden > 0 ? `Soll ${f.stunden} h je Woche` : 'Soll entfernt'),
    zeigen: () => WEG.fokus('zeit'),
  },
  // ── Zeit (nur eigene Blöcke; `von` = Kennung des Blocks aus kapazitaet_lage) ───────────────────────────────────────────────────────────
  {
    id: 'zeit_umbuchen', bereich: 'planung', titel: 'Zeit umbuchen',
    beschreibung: 'Bucht einen eigenen Zeit-Block in den ANDEREN Bereich um (im Modus Business nach Privat und umgekehrt; nach Privat fallen Aufgabe und Einheit weg). block = der Beginn des Blocks (block=… aus kapazitaet_lage, Abschnitt Zeit & Fokus).',
    route: '/api/state/zeit', methode: 'POST', wirkung: 'intern',
    felder: { block: { typ: 'text', max: 30, beschreibung: 'Kennung des Blocks (block=… — sein Beginn)' }, space: SPACE },
    pflicht: ['block'],
    pruefen: f => (typeof f.block === 'string' && ISO_ZEIT.test(f.block) ? null : 'block: die Kennung aus kapazitaet_lage (block=…).'),
    anfrage: f => ({ aktion: 'umbuchen', von: f.block, space: f.space === 'privat' ? 'business' : 'privat' }),
    vorschau: f => `Block vom ${t(f.block, 16).replace('T', ' ')} → ${f.space === 'privat' ? 'Business' : 'Privat'}`,
    zeigen: () => WEG.fokus('zeit'),
  },
  {
    id: 'zeit_zuordnen', bereich: 'planung', titel: 'Zeit einer Aufgabe zuordnen',
    beschreibung: 'Ordnet einen eigenen Zeit-Block nachträglich einer Aufgabe zu (aufgabe = Kennung aus aufgaben_lage) — oder nimmt die Zuordnung weg (ohne aufgabe). block=… aus kapazitaet_lage.',
    route: '/api/state/zeit', methode: 'POST', wirkung: 'intern',
    felder: {
      block: { typ: 'text', max: 30, beschreibung: 'Kennung des Blocks (block=… — sein Beginn)' },
      aufgabe: { typ: 'text', max: 80, beschreibung: 'Kennung der Aufgabe (weglassen = Zuordnung entfernen)' },
    },
    pflicht: ['block'],
    pruefen: f => (typeof f.block === 'string' && ISO_ZEIT.test(f.block) ? null : 'block: die Kennung aus kapazitaet_lage (block=…).') ?? (f.aufgabe !== undefined ? kennungFehler(f.aufgabe, 'aufgabe') : null),
    anfrage: f => ({ aktion: 'zuordnen', von: f.block, ...mitWert({ aufgabeId: f.aufgabe }) }),
    vorschau: f => `Block vom ${t(f.block, 16).replace('T', ' ')} ${f.aufgabe ? `→ Aufgabe ${t(f.aufgabe, 60)}` : '→ ohne Zuordnung'}`,
    zeigen: () => WEG.fokus('zeit'),
  },
];
