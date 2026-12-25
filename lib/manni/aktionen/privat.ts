// ─── Aktions-Katalog · Privat (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Gleiche Regeln: Route der Oberfläche, Felder, Wirkung, Vorschau — rein, client-sicher,
// keine Namen/Beträge. Hilfen (`t`, `mitWert`) bei Bedarf hier lokal definieren, nicht aus aktionen.ts importieren (Kreis).
//
// Paket P6 „Privat“ (MANNI_ABDECKUNG.md): Erholung, Körper-Profil, Alltag · Rezept, Einkauf abhaken · Routine je Person · Familie (Dates, Themen,
// Wünsche, Wertschätzung, Zielkarten, Familienrunde, Menschen) · Haushalt (Budget, Sparziele, Fixkosten). ALLE `bereich: 'privat'`:
//   · vorbereitet NUR im Modus Privat (lib/manni/aktion-werkzeug.ts lehnt sie in jeder anderen Sicht ab), die Karte liegt im Privat-Fach;
//   · ALLE `intern` — nichts davon geht an Dritte oder bewegt Geld (Budget, Sparziel und Fixkosten sind Planwerte der eigenen Buchführung);
//   · Gesundheit (Art. 9, `PRIVAT_GESUNDHEIT`): vorbereitet nur mit der eigenen Einwilligung „An die KI geben“, geschrieben nur über die Route
//     der Person selbst (Einwilligung (a) über `gesundheitSchreibSperre`, Dienstweg 403) — also nur auf ein Ja aus der eigenen Sitzung;
//   · Felder mit „setzt das System“ füllt NUR der Server beim Vorbereiten (lib/manni/privat-aufloesen.ts: Person der Sitzung, Kennung und Stand
//     aus dem Bestand, wie ihn ein Klick der Person liest) — was das Modell dort angibt, wird verworfen.
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { stufenAusText } from '@/lib/gesundheit/plan-lage';
import { REHA_ERINNERUNG_ARTEN, SCHUB_SEITEN, type RehaErinnerungArt } from '@/lib/gesundheit/erholung';
import { REHA_ERINNERUNG_WORT, REZEPT_AUFGABE_TITEL } from '@/lib/gesundheit/reha';
import { CHECK_FRAGEN, CHECK_MAX, istAbgeloest, abgeloestText } from '@/lib/gesundheit/tages-check';
import { GESUNDHEIT_MODULE, MODUL_INFO, type GesundheitModul } from '@/lib/gesundheit/module';
import { DISZIPLIN_LABEL, type Disziplin } from '@/lib/sport/modell';
import { vorschlagWoche } from '@/lib/sport/plan';
import { montagVon, parseZeit } from '@/lib/sport/pace';
import { UEBUNGEN } from '@/lib/sport/gym';

const t = (v: unknown, n = 80) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
const SYSTEM = 'Setzt das System — nicht angeben';
/** Aktionen der Prüfliste, die etwas schreiben (`behalten` nicht) — wie `Aktion` in lib/finanzen/haushalt/entflechtung.ts (Gleichlauf im Wächter). */
export const HAUSHALT_PRUEF_AKTIONEN = ['uebernehmen', 'dublette', 'entfernen', 'kdc', 'kdv', 'ug'] as const;
/** Marke eines Felds, das NUR der Server setzt (lib/manni/privat-aufloesen.ts entfernt genau diese aus der Eingabe des Modells). */
export const PRIVAT_SYSTEM_FELD = SYSTEM;
const UHR = /^([01]\d|2[0-3]):[0-5]\d$/;
/** 24.12.: Schmerz 0–10 und Schwierigkeit 1–5 je Übungseinheit — nur genannte ganze Zahlen (dieselben Grenzen wie der Schritt `einheit`). */
const ganzIn = (v: unknown, min: number, max: number) => v === undefined || (Number.isInteger(v) && Number(v) >= min && Number(v) <= max);
const einheitWertePruefen = (f: Readonly<Record<string, unknown>>): string | null =>
  !ganzIn(f.schmerz, 0, 10) ? 'schmerz: ganze Zahl von 0 bis 10 — nur, wenn die Person eine Zahl nennt.'
  : !ganzIn(f.schwierigkeit, 1, 5) ? 'schwierigkeit: ganze Zahl von 1 bis 5 — nur, wenn die Person eine Zahl nennt.' : null;
const EINHEIT_WERTE_FELDER = {
  schmerz: { typ: 'zahl', beschreibung: 'Schmerz während der Einheit 0–10 — NUR, wenn die Person eine Zahl nennt (optional)' },
  schwierigkeit: { typ: 'zahl', beschreibung: 'Wie schwer es fiel, 1 (leicht) bis 5 (sehr schwer) — nur genannte Zahl (optional)' },
  umfang: { typ: 'text', max: 120, beschreibung: 'Sätze/Wiederholungen in ihren Worten, z. B. „3 × 12“ (optional)' },
} as const;
const einheitWerteVorschau = (f: Readonly<Record<string, unknown>>) =>
  `${f.schmerz !== undefined ? ` · Schmerz ${f.schmerz}/10` : ''}${f.schwierigkeit !== undefined ? ` · Schwierigkeit ${f.schwierigkeit}/5` : ''}${f.umfang ? ` · ${t(f.umfang, 40)}` : ''}`;
const SEITE_WORT: Readonly<Record<string, string>> = { links: 'links', rechts: 'rechts', beidseits: 'beidseits' };
/** Reha-Tagebuch (24.12.): Programm-Kennungen aus einer Komma-Liste — ohne Doppel, nur gültige Kennungen (die Prüfung im Bestand macht privat-aufloesen). */
export const REHA_TAGEBUCH_PROGRAMME_MAX = 12;
export const programmeAus = (v: unknown): string[] => Array.from(new Set(String(v ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(x => /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,89}$/.test(x))));
const zeilen = (v: unknown) => String(v ?? '').split(/\n|;/).map(z => z.trim()).filter(Boolean);
const cent = (v: unknown) => Math.round(Number(v) * 100);
/** Höchstens so viele Stufen je Gesundheitsplan (wie `ERHOLUNG_GRENZEN.planStufen`, Wächter prüft den Gleichlauf). */
export const PLAN_STUFEN_MAX = 20;
const PLAN_ART_WORT: Readonly<Record<string, string>> = { reha: 'Reha', wiedereinstieg: 'Wiedereinstieg', ziel: 'Gesundheitsziel' };
const WT: Readonly<Record<string, number>> = { mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6, so: 7 };
/** „mo, mi, fr“ → [1, 3, 5]; „flexibel“/leer → []; Unbekanntes → null. */
export function wochentageAus(v: unknown): number[] | null {
  const roh = String(v ?? '').trim().toLowerCase();
  if (!roh || /^(flexibel|keine|frei)$/.test(roh)) return [];
  const teile = roh.split(/[\s,;/+]+|und/).map(x => x.trim().slice(0, 2)).filter(Boolean);
  if (teile.some(x => !(x in WT))) return null;
  return Array.from(new Set(teile.map(x => WT[x]))).sort();
}

/** Erholungs-Arten — dieselben Kennungen wie `ERHOLUNG_ARTEN` in lib/gesundheit/erholung.ts (Wächter prüft den Gleichlauf). */
export const ERHOLUNG_ARTEN_IDS = ['mobility', 'dehnen', 'kraeftigung', 'atem', 'waerme', 'kaelte', 'massage', 'physio', 'spaziergang', 'mittagsruhe', 'bildschirmpause', 'eigene'] as const;
/** Listen des Körper-Profils, die Manni vorbereiten darf (ohne `routinenHinweise` — die hängen an einer Routinen-Kennung der Oberfläche). */
export const KOERPER_LISTEN_IDS = ['beschwerden', 'hebel', 'stufen', 'zusammenhaenge'] as const;
export const REZEPT_GRENZEN = { zutaten: 40, zutat: 120, schritte: 20, schritt: 400 } as const;
export const MENSCH_NOTIZ_MAX = 4000;

/**
 * Aktionen mit Gesundheitsdaten (Art. 9): nur mit der eigenen Einwilligung „An die KI geben“ vorbereitet (lib/manni/privat-aufloesen.ts) —
 * und nie für eine andere Person (die Routen kennen kein „für“).
 */
export const PRIVAT_GESUNDHEIT: ReadonlySet<string> = new Set([
  'erholung_einheit', 'erholung_ziel', 'erholung_fokus', 'erholung_programm', 'koerper_eintrag', 'koerper_leitsatz', 'alltag_einstellen',
  // 24.12.: Programm anpassen, Behandlungen, Gesundheitspläne (Reha · Wiedereinstieg · Ziel).
  'erholung_programm_aendern', 'erholung_behandlung', 'erholung_behandlung_termin',
  'gesundheitsplan_anlegen', 'gesundheitsplan_stufe', 'gesundheitsplan_checkin', 'gesundheitsplan_status',
  // 24.12. (Reha mit Manni betreuen): Erinnerungen, Tagebuch per Sprache, Aufgabe „neues Rezept/Verordnung“ (aus dem Rezept-Rest der eigenen Lage).
  'reha_erinnerung', 'reha_tagebuch', 'reha_rezept_aufgabe',
  // 24.12. (Schmerz & Schübe): Schub-Protokoll (anlegen, ändern, beenden).
  'reha_schub',
  // Runde 2 · D (lib/manni/aktionen/dateien.ts): Trainings-Einheit als Block in den eigenen Kalender.
  'sport_block',
  // 25.12. (Karten zum Einrichten): Tages-Check-Fragen, Module, Erholungs-Einstellungen, eigenes Ernährungsprofil, Sport-Ziel und -Einstieg.
  'tages_check_fragen', 'koerper_modul', 'erholung_einstellungen', 'ernaehrung_profil', 'sport_ziel', 'sport_einstieg',
]);

const dokument = (stand: string | undefined, ops: unknown[]) => ({ ...(stand ? { stand } : {}), ops });

// ── Karten zum Einrichten (25.12.) — Hilfen ─────────────────────────────────────────────────────────────────────────────────────
/** Tages-Check: Kennungen aus einer Komma-/Zeilenliste, ohne Doppel, in der Reihenfolge der Person. */
export const checkFragenAus = (v: unknown): string[] => Array.from(new Set(String(v ?? '').split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean)));
/** Pausen im Arbeitstag: nur, wenn ein Pausen-Feld genannt ist; fehlende Werte füllt privat-aufloesen aus dem Bestand (hier nur die Vorgaben der Route). */
export function pausenAus(f: Readonly<Record<string, unknown>>): { an: boolean; alleMin: number; von: string; bis: string } | undefined {
  if (f.pausen === undefined && f.pausenAlleMin === undefined && f.pausenVon === undefined && f.pausenBis === undefined) return undefined;
  return { an: f.pausen === true, alleMin: f.pausenAlleMin !== undefined ? Number(f.pausenAlleMin) : 90, von: String(f.pausenVon ?? '09:00'), bis: String(f.pausenBis ?? '17:00') };
}
/** Ernährungsprofil: dieselben Grenzen wie die Route (lib/ernaehrung/modell.ts `liste`: 40 Einträge à 60 Zeichen) — darüber Fehlersatz, nie gekürzt. */
export const PROFIL_LISTE = { anzahl: 40, zeichen: 60 } as const;
const PROFIL_FELDER = ['bedarf', 'ziel', 'unvertraeglich', 'nie', 'gern'] as const;
const PROFIL_WORT: Readonly<Record<(typeof PROFIL_FELDER)[number], string>> = { bedarf: 'Bedarf', ziel: 'Ziel', unvertraeglich: 'Unverträgliches', nie: '„Nie“', gern: '„Gern“' };
/** „a, b\nc“ → ['a', 'b', 'c']; „keine“/„-“ → [] (leert die Liste). */
export const profilListeAus = (v: unknown): string[] => {
  const roh = String(v ?? '').trim();
  if (/^(keine|keins|nichts|-)$/i.test(roh)) return [];
  return Array.from(new Set(roh.split(/\n|,|;/).map(x => x.trim()).filter(Boolean)));
};
/** Sport: Disziplinen wie `Disziplin` in lib/sport/modell.ts (Gleichlauf im Wächter). */
export const SPORT_ARTEN = ['hyrox', 'lauf', 'kraft', 'grundlagen'] as const;
/** Zeit als „h:mm:ss“ oder „mm:ss“ (mit Doppelpunkt — eine bloße Zahl ist mehrdeutig) → Sekunden, sonst null. */
export const zeitSekAus = (v: unknown): number | null => (typeof v === 'string' && /^\d{1,2}(:[0-5]\d){1,2}$/.test(v.trim()) ? parseZeit(v.trim()) : null);
const sekOderLeer = (v: unknown) => (v === undefined ? undefined : zeitSekAus(v) ?? undefined);
/** Bestzeiten im Einstieg: dieselben Grenzen wie `saeubereAusgang` (lib/sport/modell.ts), in Sekunden. */
const AUSGANG_GRENZEN: Readonly<Record<string, readonly [number, number]>> = { lauf5k: [600, 3 * 3600], lauf10k: [1200, 5 * 3600], hyrox: [30 * 60, 5 * 3600] };

/** Bereiche des Wochen-Checks — dieselben Kennungen wie `BEREICHE` in lib/familie/wochen-check.ts; Gesundheit/Sport = Art. 9 (`WOCHENCHECK_GESUNDHEIT`). */
export const WOCHENCHECK_WERTE = ['gesundheit', 'sport', 'routinen', 'beziehung'] as const;
export const WOCHENCHECK_GESUNDHEIT = ['gesundheit', 'sport'] as const;
/** Fragen des Monats-Check-ups — dieselben Kennungen wie `FRAGEN` in lib/familie/monats-check.ts. */
export const MONATSCHECK_FRAGEN = ['gut', 'stress', 'danke', 'wunsch', 'thema'] as const;
/** Beschriftung der Fragen an der Karte (kurz, neutral). */
const MONATSCHECK_TITEL: Record<typeof MONATSCHECK_FRAGEN[number], string> = { gut: 'Lief gut', stress: 'Gestresst', danke: 'Danke', wunsch: 'Wunsch', thema: 'Reden über' };
/** Text WÖRTLICH für die Karte — nur Leerraum zusammengefasst, nie gekürzt (die Feld-Grenze prüft schon `aktionPruefen`). */
const wortlaut = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

export const AKTIONEN_PRIVAT: readonly AktionDef[] = [
  // ── Gesundheit › Erholung (PATCH /api/gesundheit/erholung, Stand des ganzen Bestands) ───────────────────────────────────────────
  {
    id: 'erholung_einheit', bereich: 'privat', titel: 'Erholung eintragen',
    beschreibung: 'Trägt EINE erledigte Erholungs-Einheit der Person ein (Gesundheit › Erholung): Tag, Minuten, Art — optional zu einem ihrer Programme (Kennung aus routinen_lage teil „erholung“; je Programm und Tag zählt eine — ist sie schon eingetragen, ergänzen Schmerz/Schwierigkeit/Umfang sie), optional Schmerz 0–10, Schwierigkeit 1–5, Umfang. Nur eigene Angaben der Person, kein Rat, keine Bewertung der Zahlen.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' },
    felder: {
      tag: { typ: 'datum', beschreibung: 'Tag JJJJ-MM-TT (heute, wenn die Person nichts sagt)' },
      minuten: { typ: 'zahl', beschreibung: 'Dauer in Minuten (1–600, optional)' },
      art: { typ: 'wahl', werte: ERHOLUNG_ARTEN_IDS, beschreibung: 'Art der Erholung (optional; mit Programm dessen Art)' },
      programm: { typ: 'text', max: 90, beschreibung: 'Kennung des Programms (optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Kurze Notiz in Worten der Person (optional)' },
      ...EINHEIT_WERTE_FELDER,
    },
    pflicht: ['tag'],
    pruefen: f => (f.minuten !== undefined && (!Number.isInteger(f.minuten) || Number(f.minuten) < 1 || Number(f.minuten) > 600) ? 'minuten: ganze Zahl von 1 bis 600.' : einheitWertePruefen(f)),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'einheit', einheit: mitWert({ tag: f.tag, programmId: f.programm, art: f.art, minuten: f.minuten, notiz: f.notiz, schmerz: f.schmerz, schwierigkeit: f.schwierigkeit, umfang: f.umfang }) }]),
    vorschau: f => `${f.tag}${f.minuten ? ` · ${f.minuten} Min.` : ''}${f.art ? ` · ${t(f.art, 20)}` : ''}${f.programm ? ' · zum Programm' : ''}${einheitWerteVorschau(f)}`,
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'erholung_ziel', bereich: 'privat', titel: 'Erholungs-Ziel anlegen',
    beschreibung: 'Legt ein Erholungs-Ziel der Person an (je Woche oder Monat: Zahl der Einheiten und/oder Minuten).',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' },
    felder: {
      titel: { typ: 'text', max: 120, beschreibung: 'Kurzer Titel' },
      zeitraum: { typ: 'wahl', werte: ['woche', 'monat'], beschreibung: 'Zeitraum' },
      einheiten: { typ: 'zahl', beschreibung: 'Einheiten im Zeitraum (1–100)' },
      minuten: { typ: 'zahl', beschreibung: 'Minuten im Zeitraum (1–10000)' },
    },
    pflicht: ['titel', 'zeitraum'],
    pruefen: f => (f.einheiten === undefined && f.minuten === undefined ? 'Ein Ziel braucht einheiten oder minuten — frag nach.' : null),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'ziel', ziel: mitWert({ titel: f.titel, zeitraum: f.zeitraum, einheiten: f.einheiten, minuten: f.minuten }) }]),
    vorschau: f => `„${t(f.titel)}“ · je ${f.zeitraum === 'monat' ? 'Monat' : 'Woche'}${f.einheiten ? ` · ${f.einheiten} Einheiten` : ''}${f.minuten ? ` · ${f.minuten} Min.` : ''}`,
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'erholung_fokus', bereich: 'privat', titel: 'Fokus-Satz der Erholung setzen',
    beschreibung: 'Setzt den Fokus-Satz der Person im Bereich Erholung (ein Satz in ihren Worten).',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' },
    felder: { text: { typ: 'text', max: 300, beschreibung: 'Der Satz' } },
    pflicht: ['text'],
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'fokus', text: f.text }]),
    vorschau: f => `„${t(f.text, 120)}“`,
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'erholung_programm', bereich: 'privat', titel: 'Erholungs-Programm anlegen',
    beschreibung: 'Legt ein Erholungs-Programm der Person an (Name, optional Ziel, Art, wie oft je Woche). Übungen trägt die Person in der Oberfläche ein. Kein Therapie- oder Trainingsrat.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' },
    felder: {
      name: { typ: 'text', max: 120, beschreibung: 'Name des Programms' },
      ziel: { typ: 'text', max: 300, beschreibung: 'Wofür (optional)' },
      art: { typ: 'wahl', werte: ERHOLUNG_ARTEN_IDS, beschreibung: 'Art (optional)' },
      proWoche: { typ: 'zahl', beschreibung: 'Wie oft je Woche (1–14, optional)' },
    },
    pflicht: ['name'],
    pruefen: f => (f.proWoche !== undefined && (!Number.isInteger(f.proWoche) || Number(f.proWoche) < 1 || Number(f.proWoche) > 14) ? 'proWoche: ganze Zahl von 1 bis 14.' : null),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'programm', programm: mitWert({ name: f.name, ziel: f.ziel, art: f.art, proWoche: f.proWoche }) }]),
    vorschau: f => `„${t(f.name)}“${f.proWoche ? ` · ${f.proWoche}× je Woche` : ''}`,
    zeigen: () => WEG.erholung(),
  },
  // ── Gesundheit › Erholung: Programm anpassen, Behandlungsserien (24.12.) ─────────────────────────────────────────────────────────
  {
    id: 'erholung_programm_aendern', bereich: 'privat', titel: 'Erholungs-Programm anpassen',
    beschreibung: 'Passt ein EIGENES Erholungs-Programm an: Stufe/Phase (Text der Person, z. B. „Phase 2“), Status (aktiv · pausiert · beendet), wie oft je Woche, feste Wochentage (z. B. „mo, mi, fr“; leer = flexibel). Kennung aus gesundheit_lage bzw. routinen_lage teil „erholung“. Nur was die Person bzw. ihre Therapie vorgibt — kein Rat; mit Ärztin/Arzt bzw. Therapie abstimmen.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      programm: { typ: 'text', max: 90, beschreibung: 'Kennung des Programms' },
      stufe: { typ: 'text', max: 60, beschreibung: 'Stufe/Phase (optional)' },
      status: { typ: 'wahl', werte: ['aktiv', 'pausiert', 'beendet'], beschreibung: 'Status (optional)' },
      proWoche: { typ: 'zahl', beschreibung: 'Wie oft je Woche (1–14, optional)' },
      tage: { typ: 'text', max: 40, beschreibung: 'Feste Wochentage, z. B. „mo, mi, fr“ (optional; „flexibel“ = keine festen Tage)' },
    },
    pflicht: ['programm'],
    pruefen: f => (f.proWoche !== undefined && (!Number.isInteger(f.proWoche) || Number(f.proWoche) < 1 || Number(f.proWoche) > 14) ? 'proWoche: ganze Zahl von 1 bis 14.'
      : f.tage !== undefined && wochentageAus(f.tage) === null ? 'tage: Wochentage wie „mo, mi, fr“ oder „flexibel“.'
      : ['stufe', 'status', 'proWoche', 'tage'].some(k => f[k] !== undefined) ? null : 'Nenne mindestens eine Änderung (Stufe, Status, je Woche, Tage).'),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'programm', id: f.programm, programm: { ...mitWert({ stufe: f.stufe, status: f.status, proWoche: f.proWoche }), ...(f.tage !== undefined ? { tage: wochentageAus(f.tage) ?? [] } : {}) } }]),
    vorschau: f => [f.stufe && `Stufe „${t(f.stufe, 60)}“`, f.status && t(f.status, 12), f.proWoche && `${f.proWoche}× je Woche`, f.tage !== undefined && ((wochentageAus(f.tage) ?? []).length ? `Tage ${t(f.tage, 40)}` : 'flexibel')].filter(Boolean).join(' · ') || '—',
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'erholung_behandlung', bereich: 'privat', titel: 'Behandlungsserie anlegen',
    beschreibung: 'Legt eine Behandlungsserie der Person an (Art in ihren Worten, z. B. „Physiotherapie“, optional wie viele Termine die Serie hat). Termine trägt erholung_behandlung_termin ein. Nur Angaben der Person — kein Rat.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      art: { typ: 'text', max: 80, beschreibung: 'Art der Behandlung' },
      geplant: { typ: 'zahl', beschreibung: 'Wie viele Termine die Serie hat (1–200, optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz in Worten der Person (optional)' },
    },
    pflicht: ['art'],
    pruefen: f => (f.geplant !== undefined && (!Number.isInteger(f.geplant) || Number(f.geplant) < 1 || Number(f.geplant) > 200) ? 'geplant: ganze Zahl von 1 bis 200.' : null),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'behandlung', behandlung: mitWert({ art: f.art, geplant: f.geplant, notiz: f.notiz }) }]),
    vorschau: f => `„${t(f.art)}“${f.geplant ? ` · ${f.geplant} Termine` : ''}`,
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'erholung_behandlung_termin', bereich: 'privat', titel: 'Behandlungstermin eintragen',
    beschreibung: 'Trägt einen Termin in eine EIGENE Behandlungsserie ein (Tag, optional Uhrzeit) oder hakt ihn als wahrgenommen ab (erledigt: true). Kennung der Serie aus gesundheit_lage. Kein Kalender-Eintrag — den legt die Person selbst an.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      behandlung: { typ: 'text', max: 90, beschreibung: 'Kennung der Behandlungsserie' },
      tag: { typ: 'datum', beschreibung: 'Tag JJJJ-MM-TT' },
      uhr: { typ: 'text', max: 5, beschreibung: 'Uhrzeit HH:MM (optional)' },
      erledigt: { typ: 'bool', beschreibung: 'true = schon wahrgenommen' },
      termin: { typ: 'text', max: 90, beschreibung: SYSTEM },
    },
    pflicht: ['behandlung', 'tag'],
    pruefen: f => (f.uhr !== undefined && !UHR.test(String(f.uhr)) ? 'uhr: HH:MM.' : null),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'behandlung-termin', id: f.behandlung, ...(f.termin ? { terminKennung: f.termin } : {}), termin: { tag: f.tag, ...mitWert({ uhr: f.uhr }), ...(typeof f.erledigt === 'boolean' ? { erledigt: f.erledigt } : {}) } }]),
    vorschau: f => `${f.tag}${f.uhr ? ` ${f.uhr}` : ''}${f.erledigt === true ? ' · wahrgenommen' : ''}${f.termin ? ' · Termin geändert' : ''}`,
    zeigen: () => WEG.erholung(),
  },
  // ── Gesundheit › Gesundheitspläne: Reha · Wiedereinstieg · Gesundheitsziel mit Stufen und Check-ins (24.12.) ─────────────────────
  {
    id: 'gesundheitsplan_anlegen', bereich: 'privat', titel: 'Gesundheitsplan anlegen',
    beschreibung: 'Legt einen EIGENEN Gesundheitsplan an: Art reha · wiedereinstieg · ziel, Titel, Start, wofür, Stufen als Meilensteine (je Zeile „Name | JJJJ-MM-TT | Kriterium“, Datum und Kriterium optional) und Check-ins alle n Tage. Übernimm Stufen und Fristen NUR so, wie die Person sie nennt (bzw. ihre Therapie/Ärztin sie vorgibt) — erfinde keine Behandlung, keine Dosis, keine Belastung. Sag dazu kurz: mit Ärztin/Arzt bzw. Therapie abstimmen.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      titel: { typ: 'text', max: 120, beschreibung: 'Titel des Plans' },
      art: { typ: 'wahl', werte: ['reha', 'wiedereinstieg', 'ziel'], beschreibung: 'reha · wiedereinstieg (zurück ins Training/in den Alltag) · ziel (Gesundheitsziel mit Meilensteinen)' },
      start: { typ: 'datum', beschreibung: 'Start JJJJ-MM-TT (heute, wenn die Person nichts sagt)' },
      ziel: { typ: 'text', max: 300, beschreibung: 'Wofür, in Worten der Person (optional)' },
      stufen: { typ: 'text', max: 4000, beschreibung: 'Stufen, je Zeile „Name | JJJJ-MM-TT | Kriterium“ (optional)' },
      checkinAlleTage: { typ: 'zahl', beschreibung: 'Check-in alle n Tage (3–60, optional)' },
      abgestimmt: { typ: 'bool', beschreibung: 'true = die Person sagt, der Plan ist mit Ärztin/Arzt bzw. Therapie abgestimmt' },
    },
    pflicht: ['titel', 'art', 'start'],
    pruefen: f => {
      const st = stufenAusText(String(f.stufen ?? ''));
      if (st.length > PLAN_STUFEN_MAX) return `Höchstens ${PLAN_STUFEN_MAX} Stufen je Plan.`;
      if (st.some(x => x.name.length > 120 || (x.kriterium?.length ?? 0) > 300)) return 'Stufe: Name höchstens 120, Kriterium höchstens 300 Zeichen.';
      return f.checkinAlleTage !== undefined && (!Number.isInteger(f.checkinAlleTage) || Number(f.checkinAlleTage) < 3 || Number(f.checkinAlleTage) > 60) ? 'checkinAlleTage: ganze Zahl von 3 bis 60.' : null;
    },
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'plan', plan: { ...mitWert({ titel: f.titel, art: f.art, start: f.start, ziel: f.ziel, checkinAlleTage: f.checkinAlleTage }), ...(f.abgestimmt === true ? { abgestimmt: true } : {}), stufen: stufenAusText(String(f.stufen ?? '')) } }]),
    vorschau: f => { const n = stufenAusText(String(f.stufen ?? '')).length; return `„${t(f.titel)}“ · ${PLAN_ART_WORT[String(f.art)] ?? 'Plan'} ab ${f.start}${n ? ` · ${n} Stufen` : ''}${f.checkinAlleTage ? ` · Check-in alle ${f.checkinAlleTage} Tage` : ''} · ${f.abgestimmt === true ? 'abgestimmt' : 'mit Ärztin/Arzt bzw. Therapie abstimmen'}`; },
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'gesundheitsplan_stufe', bereich: 'privat', titel: 'Stufe im Gesundheitsplan',
    beschreibung: 'Ändert eine Stufe eines EIGENEN Gesundheitsplans (abhaken mit erledigt: true, zurücknehmen mit false, Datum verschieben, Kriterium) oder legt eine neue Stufe an (ohne stufe-Kennung, mit name). Kennungen aus gesundheit_lage teil „plaene“. Eine Stufe weiter heißt nicht mehr Belastung — sag: mit Ärztin/Arzt bzw. Therapie abstimmen.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      plan: { typ: 'text', max: 90, beschreibung: 'Kennung des Plans' },
      stufe: { typ: 'text', max: 90, beschreibung: 'Kennung der Stufe (leer = neue Stufe)' },
      name: { typ: 'text', max: 120, beschreibung: 'Name (Pflicht bei neuer Stufe)' },
      bis: { typ: 'datum', beschreibung: 'Zieldatum JJJJ-MM-TT (optional)' },
      kriterium: { typ: 'text', max: 300, beschreibung: 'Woran die Stufe geschafft ist (optional)' },
      erledigt: { typ: 'bool', beschreibung: 'true = geschafft, false = wieder offen' },
      heute: { typ: 'datum', beschreibung: SYSTEM },
    },
    pflicht: ['plan'],
    pruefen: f => (f.stufe === undefined && !f.name ? 'Neue Stufe braucht einen name — oder nenne die Kennung der Stufe.'
      : ['name', 'bis', 'kriterium', 'erledigt'].some(k => f[k] !== undefined) ? null : 'Nenne mindestens eine Änderung (erledigt, bis, Kriterium, Name).'),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'plan-stufe', id: f.plan, ...(f.stufe ? { stufeKennung: f.stufe } : {}), stufe: { ...mitWert({ name: f.name, bis: f.bis, kriterium: f.kriterium }), ...(typeof f.erledigt === 'boolean' ? { erledigt: f.erledigt, ...(f.heute ? { tag: f.heute } : {}) } : {}) } }]),
    vorschau: f => [f.stufe ? 'Stufe' : `neue Stufe „${t(f.name)}“`, f.stufe && f.name && `heißt „${t(f.name)}“`, f.erledigt === true && 'geschafft', f.erledigt === false && 'wieder offen', f.bis && `bis ${f.bis}`, f.kriterium && `Kriterium „${t(f.kriterium, 80)}“`].filter(Boolean).join(' · '),
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'gesundheitsplan_checkin', bereich: 'privat', titel: 'Check-in eintragen',
    beschreibung: 'Trägt einen Check-in in einen EIGENEN Gesundheitsplan ein: Tag, Befinden 1–5, Belastbarkeit 1–5, kurze Notiz in den Worten der Person (je Tag einer — ein zweiter am selben Tag ersetzt ihn). Nur, was die Person selbst sagt; nichts deuten.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      plan: { typ: 'text', max: 90, beschreibung: 'Kennung des Plans' },
      tag: { typ: 'datum', beschreibung: 'Tag JJJJ-MM-TT (heute, wenn die Person nichts sagt)' },
      befinden: { typ: 'zahl', beschreibung: 'Befinden 1 (schlecht) bis 5 (sehr gut), optional' },
      belastbar: { typ: 'zahl', beschreibung: 'Belastbarkeit 1 bis 5, optional' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Kurze Notiz (optional)' },
    },
    pflicht: ['plan', 'tag'],
    pruefen: f => (['befinden', 'belastbar'].some(k => f[k] !== undefined && (!Number.isInteger(f[k]) || Number(f[k]) < 1 || Number(f[k]) > 5)) ? 'befinden/belastbar: ganze Zahl von 1 bis 5.'
      : f.befinden === undefined && f.belastbar === undefined && !f.notiz ? 'Ein Check-in braucht Befinden, Belastbarkeit oder eine Notiz — frag kurz nach.' : null),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'plan-checkin', id: f.plan, checkin: mitWert({ tag: f.tag, befinden: f.befinden, belastbar: f.belastbar, notiz: f.notiz }) }]),
    vorschau: f => `${f.tag}${f.befinden ? ` · Befinden ${f.befinden}/5` : ''}${f.belastbar ? ` · belastbar ${f.belastbar}/5` : ''}${f.notiz ? ' · mit Notiz' : ''}`,
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'gesundheitsplan_status', bereich: 'privat', titel: 'Gesundheitsplan pausieren oder abschließen',
    beschreibung: 'Setzt den Status eines EIGENEN Gesundheitsplans (aktiv · pausiert · abgeschlossen), den Check-in-Abstand oder den Haken „mit Ärztin/Arzt bzw. Therapie abgestimmt“. Kennung aus gesundheit_lage teil „plaene“.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      plan: { typ: 'text', max: 90, beschreibung: 'Kennung des Plans' },
      status: { typ: 'wahl', werte: ['aktiv', 'pausiert', 'abgeschlossen'], beschreibung: 'Status (optional)' },
      checkinAlleTage: { typ: 'zahl', beschreibung: 'Check-in alle n Tage (3–60, optional)' },
      abgestimmt: { typ: 'bool', beschreibung: 'abgestimmt ja/nein (optional)' },
    },
    pflicht: ['plan'],
    pruefen: f => (f.checkinAlleTage !== undefined && (!Number.isInteger(f.checkinAlleTage) || Number(f.checkinAlleTage) < 3 || Number(f.checkinAlleTage) > 60) ? 'checkinAlleTage: ganze Zahl von 3 bis 60.'
      : ['status', 'checkinAlleTage', 'abgestimmt'].some(k => f[k] !== undefined) ? null : 'Nenne den Status, den Abstand oder „abgestimmt“.'),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'plan', id: f.plan, plan: { ...mitWert({ status: f.status, checkinAlleTage: f.checkinAlleTage }), ...(typeof f.abgestimmt === 'boolean' ? { abgestimmt: f.abgestimmt } : {}) } }]),
    vorschau: f => [f.status && t(f.status, 14), f.checkinAlleTage && `Check-in alle ${f.checkinAlleTage} Tage`, f.abgestimmt === true && 'abgestimmt', f.abgestimmt === false && 'noch nicht abgestimmt'].filter(Boolean).join(' · ') || '—',
    zeigen: () => WEG.erholung(),
  },
  // ── Reha mit Manni betreuen (24.12.): Erinnerungen · Tagebuch per Sprache · Rezept/Verordnung als private Aufgabe ────────────────
  {
    id: 'reha_erinnerung', bereich: 'privat', titel: 'Reha-Erinnerung einstellen',
    beschreibung: 'Stellt EINE Reha-Erinnerung der Person ein, ändert sie oder schaltet sie aus (an: false): art uebungen (fällige Übungen, um HH:MM, optional nur an Wochentagen wie „mo, mi, fr“), checkin (am Tag eines fälligen Check-ins um HH:MM), termin (am Vortag eines Behandlungstermins um HH:MM). Gemeldet wird nur in die eigene Glocke mit festem Text ohne Werte — kein Push, kein Telegram.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      art: { typ: 'wahl', werte: REHA_ERINNERUNG_ARTEN, beschreibung: 'uebungen · checkin · termin' },
      an: { typ: 'bool', beschreibung: 'true = an, false = aus' },
      um: { typ: 'text', max: 5, beschreibung: 'Uhrzeit HH:MM (Pflicht beim ersten Einschalten)' },
      tage: { typ: 'text', max: 60, beschreibung: 'Nur bei uebungen: Wochentage wie „mo, mi, fr“ oder „täglich“ (optional)' },
    },
    pflicht: ['art', 'an'],
    pruefen: f => (f.um !== undefined && !UHR.test(String(f.um)) ? 'um: HH:MM.'
      : f.tage !== undefined && f.art !== 'uebungen' ? 'Wochentage gibt es nur bei der Erinnerung an die Übungen.'
      : f.tage !== undefined && !/^t(ä|ae)glich$/i.test(String(f.tage).trim()) && wochentageAus(f.tage) === null ? 'tage: Wochentage wie „mo, mi, fr“ oder „täglich“.' : null),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'einstellungen', einstellungen: { erinnerungen: { [String(f.art)]: {
      an: f.an === true, ...mitWert({ um: f.um }),
      ...(f.tage !== undefined ? { tage: /^t(ä|ae)glich$/i.test(String(f.tage).trim()) ? [] : wochentageAus(f.tage) ?? [] } : {}),
    } } } }]),
    vorschau: f => `${REHA_ERINNERUNG_WORT[f.art as RehaErinnerungArt] ?? 'Erinnerung'} · ${f.an === true ? 'an' : 'aus'}${f.um ? ` · ${f.um}` : ''}${f.tage !== undefined ? ` · ${t(f.tage, 40)}` : ''} · nur Glocke, ohne Werte`,
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'reha_tagebuch', bereich: 'privat', titel: 'Reha-Tagebuch eintragen',
    beschreibung: 'Trägt aus EINEM gesprochenen Satz der Person in einem Schritt ein: einen Check-in in ihren Gesundheitsplan (Befinden 1–5, Belastbarkeit 1–5, kurze Notiz in ihren Worten) UND die heute erledigten Übungen (Programm-Kennungen aus gesundheit_lage, mit Komma getrennt) — bei GENAU einem Programm optional mit Schmerz 0–10, Schwierigkeit 1–5 und Umfang dieser Einheit. Was die Person nicht klar sagt, bleibt leer — nie raten, nie eine Zahl aus einem Gefühl ableiten. Beides oder nichts.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      tag: { typ: 'datum', beschreibung: 'Tag JJJJ-MM-TT (heute, wenn die Person nichts sagt)' },
      plan: { typ: 'text', max: 90, beschreibung: 'Kennung des Gesundheitsplans (nur mit Check-in-Angaben)' },
      befinden: { typ: 'zahl', beschreibung: 'Befinden 1 (schlecht) bis 5 (sehr gut) — nur, wenn die Person eine Zahl nennt' },
      belastbar: { typ: 'zahl', beschreibung: 'Belastbarkeit 1 bis 5 — nur, wenn die Person eine Zahl nennt' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Kurze Notiz in den Worten der Person (optional)' },
      programme: { typ: 'text', max: 600, beschreibung: 'Kennungen der erledigten Programme, mit Komma getrennt (optional)' },
      ...EINHEIT_WERTE_FELDER,
    },
    pflicht: ['tag'],
    pruefen: f => {
      if (['befinden', 'belastbar'].some(k => f[k] !== undefined && (!Number.isInteger(f[k]) || Number(f[k]) < 1 || Number(f[k]) > 5))) return 'befinden/belastbar: ganze Zahl von 1 bis 5.';
      const werte = einheitWertePruefen(f); if (werte) return werte;
      // Schmerz/Schwierigkeit/Umfang gehören zu EINER Einheit — bei mehreren Programmen nicht raten, welche gemeint ist.
      if ((f.schmerz !== undefined || f.schwierigkeit !== undefined || f.umfang) && programmeAus(f.programme).length !== 1) return 'Schmerz, Schwierigkeit und Umfang gelten für EINE Übungseinheit — nenne genau ein Programm (bei mehreren einzeln mit erholung_einheit).';
      const checkin = f.befinden !== undefined || f.belastbar !== undefined || !!f.notiz;
      const roh = String(f.programme ?? '').split(/[\s,;]+/).filter(Boolean);
      if (roh.some(x => !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,89}$/.test(x))) return 'programme: nur Kennungen aus gesundheit_lage, mit Komma getrennt.';
      const programme = programmeAus(f.programme);
      if (programme.length > REHA_TAGEBUCH_PROGRAMME_MAX) return `Höchstens ${REHA_TAGEBUCH_PROGRAMME_MAX} Programme je Eintrag.`;
      if (checkin && !f.plan) return 'Für den Check-in fehlt die Kennung des Gesundheitsplans — sieh mit gesundheit_lage teil „reha“ nach.';
      if (!checkin && !programme.length) return 'Das Tagebuch braucht einen Check-in (Befinden, Belastbarkeit, Notiz) oder erledigte Übungen — frag kurz nach.';
      return null;
    },
    anfrage: (f, _k, stand) => {
      const checkin = f.befinden !== undefined || f.belastbar !== undefined || !!f.notiz;
      return dokument(stand, [
        ...(checkin && f.plan ? [{ op: 'plan-checkin', id: f.plan, checkin: mitWert({ tag: f.tag, befinden: f.befinden, belastbar: f.belastbar, notiz: f.notiz }) }] : []),
        ...programmeAus(f.programme).map(programmId => ({ op: 'einheit', einheit: { tag: f.tag, programmId, ...mitWert({ schmerz: f.schmerz, schwierigkeit: f.schwierigkeit, umfang: f.umfang }) } })),
      ]);
    },
    vorschau: f => {
      const n = programmeAus(f.programme).length;
      return [String(f.tag), f.befinden !== undefined && `Befinden ${f.befinden}/5`, f.belastbar !== undefined && `belastbar ${f.belastbar}/5`, f.notiz && 'mit Notiz', n && `${n} ${n === 1 ? 'Übung' : 'Übungen'} erledigt`,
        f.schmerz !== undefined && `Schmerz ${f.schmerz}/10`, f.schwierigkeit !== undefined && `Schwierigkeit ${f.schwierigkeit}/5`, f.umfang && t(f.umfang, 40)].filter(Boolean).join(' · ');
    },
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'reha_schub', bereich: 'privat', titel: 'Schub eintragen',
    beschreibung: 'Trägt EINEN Schub ins eigene Protokoll ein oder ändert ihn: neu mit beginn (Tag), bereich (in den Worten der Person, kurz), optional seite (links · rechts · beidseits), staerke 0–10 (nur genannte Zahl), ausloeser und notiz in ihren Worten; einen bestehenden ändern bzw. beenden mit schub = Kennung aus gesundheit_lage teil „reha“ und z. B. ende (Tag). Nur Eingetragenes — keine Ursache, keine Bewertung, kein Rat.',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      schub: { typ: 'text', max: 90, beschreibung: 'Kennung eines bestehenden Schubs (nur zum Ändern/Beenden)' },
      beginn: { typ: 'datum', beschreibung: 'Beginn JJJJ-MM-TT (bei neu: heute, wenn die Person nichts sagt)' },
      ende: { typ: 'datum', beschreibung: 'Ende JJJJ-MM-TT (optional; „vorbei“/„abgeklungen“ = heute)' },
      bereich: { typ: 'text', max: 80, beschreibung: 'Wo — in den Worten der Person, kurz (Pflicht bei neu)' },
      seite: { typ: 'wahl', werte: SCHUB_SEITEN, beschreibung: 'Seite (optional)' },
      staerke: { typ: 'zahl', beschreibung: 'Stärke 0–10 — nur, wenn die Person eine Zahl nennt (Pflicht bei neu)' },
      ausloeser: { typ: 'text', max: 300, beschreibung: 'Vermuteter Auslöser in den Worten der Person (optional, nie ergänzen)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Kurze Notiz in ihren Worten (optional)' },
    },
    pflicht: [],
    pruefen: f => {
      if (!ganzIn(f.staerke, 0, 10)) return 'staerke: ganze Zahl von 0 bis 10 — nur, wenn die Person eine Zahl nennt.';
      if (f.beginn && f.ende && String(f.ende) < String(f.beginn)) return 'ende liegt vor beginn.';
      if (f.schub === undefined) {
        const fehlt = ['beginn', 'bereich', 'staerke'].filter(k => f[k] === undefined);
        return fehlt.length ? `Für einen neuen Schub fehlt: ${fehlt.join(', ')} — frag kurz nach (Stärke nur als genannte Zahl).` : null;
      }
      return ['beginn', 'ende', 'bereich', 'seite', 'staerke', 'ausloeser', 'notiz'].some(k => f[k] !== undefined) ? null : 'Nenne, was sich am Schub ändert (z. B. ende).';
    },
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'schub', ...(f.schub ? { id: f.schub } : {}), schub: mitWert({ beginn: f.beginn, ende: f.ende, bereich: f.bereich, seite: f.seite, staerke: f.staerke, ausloeser: f.ausloeser, notiz: f.notiz }) }]),
    vorschau: f => [f.schub ? 'Schub ändern' : 'Neuer Schub', f.beginn && `ab ${f.beginn}`, f.ende && `bis ${f.ende}`, f.bereich && `${t(f.bereich, 40)}${f.seite ? ` (${SEITE_WORT[String(f.seite)] ?? ''})` : ''}`,
      f.staerke !== undefined && `Stärke ${f.staerke}/10`, f.ausloeser && 'mit Auslöser', f.notiz && 'mit Notiz'].filter(Boolean).join(' · '),
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'reha_rezept_aufgabe', bereich: 'privat', titel: 'Aufgabe: neues Rezept/Verordnung',
    beschreibung: `Legt eine PRIVATE Aufgabe „${REZEPT_AUFGABE_TITEL}“ an (Space Privat, „nur ich“, optional mit Fälligkeit) — wenn eine eigene Behandlungsserie fast aufgebraucht ist (gesundheit_lage teil „reha“ nennt den Rezept-Rest). Titel fest, ohne Behandlungsart und ohne Werte.`,
    route: '/api/tasks/create', methode: 'POST', wirkung: 'intern', liestAus: 'gesundheit_lage',
    felder: {
      faellig: { typ: 'datum', beschreibung: 'Fällig am JJJJ-MM-TT (optional)' },
    },
    pflicht: [],
    anfrage: f => ({ title: REZEPT_AUFGABE_TITEL, description: 'Vorschlag von Manni.', space: 'privat', sichtbarkeit: 'nur-ich', ...mitWert({ dueDate: f.faellig }) }),
    vorschau: f => `„${REZEPT_AUFGABE_TITEL}“ · Privat · nur ich${f.faellig ? ` · fällig ${f.faellig}` : ''}`,
    zeigen: () => WEG.aufgaben({ s: 'privat' }),
  },
  // ── Gesundheit › Körper-Profil (PATCH /api/gesundheit/koerper) ────────────────────────────────────────────────────────────────
  {
    id: 'koerper_eintrag', bereich: 'privat', titel: 'Eintrag im Körper-Profil',
    beschreibung: 'Legt im EIGENEN Körper-Profil der Person einen Eintrag an: liste „beschwerden“ (name, status, notiz, ton), „hebel“ (name, notiz), „stufen“ (name, phase, notiz, zustand) oder „zusammenhaenge“ (text). Nur in den Worten der Person; keine Diagnose, kein medizinischer Rat.',
    route: '/api/gesundheit/koerper', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' },
    felder: {
      liste: { typ: 'wahl', werte: KOERPER_LISTEN_IDS, beschreibung: 'Liste des Profils' },
      name: { typ: 'text', max: 120, beschreibung: 'Name (Pflicht außer bei zusammenhaenge)' },
      text: { typ: 'text', max: 400, beschreibung: 'Der Satz (nur zusammenhaenge)' },
      status: { typ: 'text', max: 60, beschreibung: 'Status (beschwerden, optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz bzw. Beschreibung (optional)' },
      ton: { typ: 'wahl', werte: ['gut', 'achtung', 'kritisch'], beschreibung: 'Einordnung der Person (beschwerden, optional)' },
      phase: { typ: 'text', max: 60, beschreibung: 'Phase (stufen, optional)' },
      zustand: { typ: 'wahl', werte: ['jetzt', 'danach', 'spaeter'], beschreibung: 'Wann (stufen, optional)' },
    },
    pflicht: ['liste'],
    pruefen: f => (f.liste === 'zusammenhaenge' ? (f.text ? null : 'text fehlt (der Satz des Zusammenhangs).') : (f.name ? null : 'name fehlt.')),
    anfrage: (f, _k, stand) => {
      const eintrag = f.liste === 'zusammenhaenge' ? { text: f.text }
        : f.liste === 'beschwerden' ? mitWert({ name: f.name, status: f.status, notiz: f.notiz, ton: f.ton })
        : f.liste === 'stufen' ? mitWert({ name: f.name, phase: f.phase, beschreibung: f.notiz, zustand: f.zustand })
        : mitWert({ name: f.name, notiz: f.notiz });
      return dokument(stand, [{ op: 'eintrag', liste: f.liste, eintrag }]);
    },
    // Art. 9: die Karte nennt nur die Liste — den Inhalt zeigt erst die Oberfläche der Person (Titel im Stapel ohne Gesundheitsangabe).
    vorschau: f => `Liste „${t(f.liste, 20)}“ · ein neuer Eintrag`,
    zeigen: () => WEG.gesundheit(),
  },
  {
    id: 'koerper_leitsatz', bereich: 'privat', titel: 'Leitsatz im Körper-Profil',
    beschreibung: 'Setzt Leitsatz und/oder Hinweistext im EIGENEN Körper-Profil der Person (in ihren Worten).',
    route: '/api/gesundheit/koerper', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' },
    felder: {
      leitsatz: { typ: 'text', max: 300, beschreibung: 'Leitsatz (optional)' },
      hinweis: { typ: 'text', max: 1000, beschreibung: 'Hinweistext (optional)' },
    },
    pflicht: [],
    pruefen: f => (f.leitsatz || f.hinweis ? null : 'leitsatz oder hinweis fehlt.'),
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'felder', felder: mitWert({ leitsatz: f.leitsatz, hinweis: f.hinweis }) }]),
    vorschau: f => [f.leitsatz && 'Leitsatz', f.hinweis && 'Hinweistext'].filter(Boolean).join(' und ') + ' neu gesetzt',
    zeigen: () => WEG.gesundheit(),
  },
  // ── Gesundheit › Alltag: Schlaf-Hilfe, Essens-Orientierung (PATCH /api/gesundheit/alltag) ─────────────────────────────────────
  {
    id: 'alltag_einstellen', bereich: 'privat', titel: 'Schlaf-Hilfe und Alltag einstellen',
    beschreibung: 'Stellt die Schlaf-Hilfe der Person ein (Aufstehzeit, Ziel-Aufstehzeit, Schlafziel in Stunden, Erinnerung, Handy-Hinweis) und/oder schaltet die Essens-Orientierung an/aus. Nur, was die Person gesagt hat; kein Schlaf- oder Ernährungsrat.',
    route: '/api/gesundheit/alltag', methode: 'PATCH', wirkung: 'intern',
    standDokument: { pfad: 'stand' },
    felder: {
      aufstehen: { typ: 'text', max: 5, beschreibung: 'Aufstehzeit heute HH:MM (optional)' },
      aufstehenZiel: { typ: 'text', max: 5, beschreibung: 'Ziel-Aufstehzeit HH:MM (optional)' },
      schlafziel: { typ: 'zahl', beschreibung: 'Schlafziel in Stunden, 4–12 (optional)' },
      erinnerung: { typ: 'bool', beschreibung: 'Abend-Erinnerung an/aus (optional)' },
      vorlaufMin: { typ: 'zahl', beschreibung: 'Vorlauf der Erinnerung in Minuten, 0–180 (optional)' },
      handy: { typ: 'bool', beschreibung: 'Handy-Hinweis an/aus (optional)' },
      essen: { typ: 'bool', beschreibung: 'Essens-Orientierung an/aus (optional)' },
    },
    pflicht: [],
    pruefen: f => {
      if (!Object.keys(f).length) return 'Nichts zu ändern — nenne mindestens eine Einstellung.';
      for (const k of ['aufstehen', 'aufstehenZiel']) if (f[k] !== undefined && !UHR.test(String(f[k]))) return `${k}: bitte als HH:MM.`;
      if (f.schlafziel !== undefined && (Number(f.schlafziel) < 4 || Number(f.schlafziel) > 12)) return 'schlafziel: 4 bis 12 Stunden.';
      if (f.vorlaufMin !== undefined && (!Number.isInteger(f.vorlaufMin) || Number(f.vorlaufMin) < 0 || Number(f.vorlaufMin) > 180)) return 'vorlaufMin: ganze Zahl von 0 bis 180.';
      return null;
    },
    anfrage: (f, _k, stand) => {
      const schlaf = mitWert({ aufstehen: f.aufstehen, aufstehenZiel: f.aufstehenZiel, schlafziel: f.schlafziel, erinnerung: f.erinnerung, vorlaufMin: f.vorlaufMin, handy: f.handy });
      return dokument(stand, [...(Object.keys(schlaf).length ? [{ op: 'schlaf', felder: schlaf }] : []), ...(typeof f.essen === 'boolean' ? [{ op: 'essen', orientierung: f.essen }] : [])]);
    },
    vorschau: f => [f.aufstehen && `Aufstehen ${f.aufstehen}`, f.aufstehenZiel && `Ziel ${f.aufstehenZiel}`, f.schlafziel !== undefined && `Schlafziel ${f.schlafziel} h`,
      typeof f.erinnerung === 'boolean' && `Erinnerung ${f.erinnerung ? 'an' : 'aus'}`, f.vorlaufMin !== undefined && `Vorlauf ${f.vorlaufMin} Min.`,
      typeof f.handy === 'boolean' && `Handy-Hinweis ${f.handy ? 'an' : 'aus'}`, typeof f.essen === 'boolean' && `Essens-Orientierung ${f.essen ? 'an' : 'aus'}`].filter(Boolean).join(' · '),
    zeigen: () => WEG.gesundheit(),
  },
  // ── Karten zum Einrichten (25.12.): Tages-Check, Module, Erholung, Ernährungsprofil, Sport — je EIN Schritt der Route der Oberfläche ──
  {
    id: 'tages_check_fragen', bereich: 'privat', titel: 'Fragen des Tages-Checks wählen',
    beschreibung: `Wählt die Fragen des EIGENEN Tages-Checks — immer die GANZE Liste (sie ersetzt die bisherige), höchstens ${CHECK_MAX}, nur Kennungen aus dem Katalog: ${CHECK_FRAGEN.map(f => `${f.id} (${f.kurz})`).join(', ')}. \`alleAus: true\` schaltet alle Fragen ab. Nur, was die Person gewählt hat.`,
    route: '/api/gesundheit/alltag', methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      fragen: { typ: 'text', max: 400, beschreibung: `Kennungen mit Komma, z. B. „${CHECK_FRAGEN.slice(0, 2).map(f => f.id).join(', ')}“ (die ganze neue Liste)` },
      alleAus: { typ: 'bool', beschreibung: 'true = alle Fragen aus (optional)' },
    },
    pflicht: [],
    pruefen: f => {
      if (f.alleAus === true) return f.fragen ? 'Entweder fragen oder alleAus — nicht beides.' : null;
      const ids = checkFragenAus(f.fragen);
      if (!ids.length) return 'fragen fehlt (oder alleAus: true).';
      const fremd = ids.find(id => !CHECK_FRAGEN.some(q => q.id === id));
      if (fremd) return istAbgeloest(fremd) ? abgeloestText(fremd) : `Unbekannte Frage „${fremd.slice(0, 40)}“ — nur: ${CHECK_FRAGEN.map(q => q.id).join(', ')}.`;
      if (ids.length > CHECK_MAX) return `Höchstens ${CHECK_MAX} Fragen gleichzeitig (${ids.length}) — damit der Check in 10 Sekunden geht.`;
      return null;
    },
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'check', fragen: f.alleAus === true ? [] : checkFragenAus(f.fragen) }]),
    vorschau: f => (f.alleAus === true ? 'Tages-Check: alle Fragen aus'
      : `Tages-Check fragt: ${CHECK_FRAGEN.filter(q => checkFragenAus(f.fragen).includes(q.id)).map(q => q.kurz).join(' · ')}`),
    zeigen: () => WEG.gesundheit(),
  },
  {
    id: 'koerper_modul', bereich: 'privat', titel: 'Gesundheits-Modul an- oder ausschalten',
    beschreibung: `Schaltet ein Modul im EIGENEN Körper-Profil an oder aus: ${GESUNDHEIT_MODULE.map(m => `${m} = ${MODUL_INFO[m].name}`).join(', ')}. Ausschalten löscht keine Einträge. Nur auf ausdrücklichen Wunsch der Person.`,
    route: '/api/gesundheit/koerper', methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      modul: { typ: 'wahl', werte: [...GESUNDHEIT_MODULE], beschreibung: 'Welches Modul' },
      an: { typ: 'bool', beschreibung: 'true = an, false = aus' },
    },
    pflicht: ['modul', 'an'],
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'modul', modul: f.modul, an: f.an === true }]),
    vorschau: f => `${MODUL_INFO[f.modul as GesundheitModul]?.name ?? t(f.modul, 20)} ${f.an === true ? 'an' : 'aus'}${f.an === true ? '' : ' (Einträge bleiben)'}`,
    zeigen: () => WEG.gesundheit(),
  },
  {
    id: 'erholung_einstellungen', bereich: 'privat', titel: 'Erholung einstellen',
    beschreibung: 'Stellt in der EIGENEN Erholung ein: Vorschlag aus den Körperwerten an/aus und die Pausen im Arbeitstag (an/aus, alle … Minuten, von–bis). Nicht genannte Pausen-Werte bleiben, wie sie sind. Nicht die Reha-Erinnerungen (dafür reha_erinnerung).',
    route: '/api/gesundheit/erholung', methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    standDokument: { pfad: 'stand' }, liestAus: 'gesundheit_lage',
    felder: {
      vorschlag: { typ: 'bool', beschreibung: 'Vorschlag aus den Körperwerten an/aus (optional)' },
      pausen: { typ: 'bool', beschreibung: 'Pausen-Erinnerung im Arbeitstag an/aus (optional)' },
      pausenAlleMin: { typ: 'zahl', beschreibung: 'Pause alle … Minuten, 30–240 (optional)' },
      pausenVon: { typ: 'text', max: 5, beschreibung: 'Arbeitstag von HH:MM (optional)' },
      pausenBis: { typ: 'text', max: 5, beschreibung: 'Arbeitstag bis HH:MM (optional)' },
    },
    pflicht: [],
    pruefen: f => {
      if (!Object.keys(f).length) return 'Nichts zu ändern — nenne vorschlag oder eine Pausen-Einstellung.';
      if (f.pausenAlleMin !== undefined && (!Number.isInteger(f.pausenAlleMin) || Number(f.pausenAlleMin) < 30 || Number(f.pausenAlleMin) > 240)) return 'pausenAlleMin: ganze Zahl von 30 bis 240.';
      for (const k of ['pausenVon', 'pausenBis']) if (f[k] !== undefined && !UHR.test(String(f[k]))) return `${k}: bitte als HH:MM.`;
      if (f.pausenVon !== undefined && f.pausenBis !== undefined && String(f.pausenVon) >= String(f.pausenBis)) return 'Arbeitstag: von muss vor bis liegen.';
      return null;
    },
    anfrage: (f, _k, stand) => dokument(stand, [{ op: 'einstellungen', einstellungen: mitWert({ vorschlag: f.vorschlag, pausen: pausenAus(f) }) }]),
    vorschau: f => {
      const p = pausenAus(f);
      return [typeof f.vorschlag === 'boolean' && `Vorschlag aus den Körperwerten ${f.vorschlag ? 'an' : 'aus'}`,
        p && `Pausen im Arbeitstag ${p.an ? `an (alle ${p.alleMin} Min., ${p.von}–${p.bis})` : 'aus'}`].filter(Boolean).join(' · ');
    },
    zeigen: () => WEG.erholung(),
  },
  {
    id: 'ernaehrung_profil', bereich: 'privat', titel: 'Eigenes Ernährungsprofil einstellen',
    beschreibung: `Setzt Felder im EIGENEN Ernährungsprofil (nie das einer anderen Person oder eines Gasts): Bedarf in eigenen Worten, Ziel, Unverträgliches, „nie“, „gern“ — Listen mit Komma oder je Zeile (höchstens ${PROFIL_LISTE.anzahl} Einträge à ${PROFIL_LISTE.zeichen} Zeichen; „keine“ leert eine Liste). Eine genannte Liste ersetzt die bisherige; nicht genannte Felder bleiben. Nur, was die Person gesagt hat — kein Ernährungsrat.`,
    route: '/api/state/ernaehrung', methode: 'PATCH', wirkung: 'intern', freigabe: 'sitzung',
    standDokument: { pfad: 'profile', fingerabdruck: true }, liestAus: 'einkauf_lage',
    felder: {
      bedarf: { typ: 'text', max: 1200, beschreibung: 'Bedarf in eigenen Worten (optional)' },
      ziel: { typ: 'text', max: 300, beschreibung: 'Ziel in eigenen Worten (optional)' },
      unvertraeglich: { typ: 'text', max: 2600, beschreibung: 'Unverträgliches, Liste (optional)' },
      nie: { typ: 'text', max: 2600, beschreibung: 'Isst die Person nie, Liste (optional)' },
      gern: { typ: 'text', max: 2600, beschreibung: 'Isst die Person gern, Liste (optional)' },
      name: { typ: 'text', max: 60, beschreibung: SYSTEM },
    },
    pflicht: [],
    pruefen: f => {
      if (!PROFIL_FELDER.some(k => f[k] !== undefined)) return 'Nichts zu ändern — nenne bedarf, ziel, unvertraeglich, nie oder gern.';
      for (const k of ['unvertraeglich', 'nie', 'gern'] as const) {
        if (f[k] === undefined) continue;
        const l = profilListeAus(f[k]);
        if (l.length > PROFIL_LISTE.anzahl) return `${k}: höchstens ${PROFIL_LISTE.anzahl} Einträge (${l.length}).`;
        if (l.some(x => x.length > PROFIL_LISTE.zeichen)) return `${k}: ein Eintrag hat mehr als ${PROFIL_LISTE.zeichen} Zeichen.`;
      }
      return null;
    },
    anfrage: f => ({ ops: [{ liste: 'profile', op: 'upsert', eintrag: mitWert({
      name: f.name, bedarf: f.bedarf, ziel: f.ziel,
      ...Object.fromEntries((['unvertraeglich', 'nie', 'gern'] as const).filter(k => f[k] !== undefined).map(k => [k, profilListeAus(f[k])])),
    }) }] }),
    // Art. 9: die Karte nennt nur, WELCHE Felder neu gesetzt werden — den Inhalt zeigt die Oberfläche der Person.
    vorschau: f => `Ernährungsprofil: ${PROFIL_FELDER.filter(k => f[k] !== undefined).map(k => PROFIL_WORT[k]).join(', ')} neu gesetzt`,
    zeigen: () => WEG.ernaehrung(),
  },
  {
    id: 'sport_ziel', bereich: 'privat', titel: 'Sport-Ziel anlegen',
    beschreibung: 'Legt ein EIGENES Sport-Ziel an: Art (hyrox · lauf · kraft · grundlagen), Titel, optional Datum, Zielzeit (h:mm:ss oder mm:ss, nur Hyrox/Laufen), Distanz in km (nur Laufen), Übung + Zielgewicht in kg (nur Kraft), Notiz. Nur, was die Person nennt — kein Trainingsrat.',
    route: '/api/sport', methode: 'PUT', wirkung: 'intern', freigabe: 'sitzung',
    standDokument: { pfad: 'stand.ziele', fingerabdruck: true }, liestAus: 'trainingsplan_lesen',
    felder: {
      art: { typ: 'wahl', werte: [...SPORT_ARTEN], beschreibung: 'Art des Ziels' },
      titel: { typ: 'text', max: 120, beschreibung: 'Titel in den Worten der Person' },
      datum: { typ: 'datum', beschreibung: 'Zieldatum (optional)' },
      zielzeit: { typ: 'text', max: 10, beschreibung: 'Zielzeit h:mm:ss oder mm:ss (optional, Hyrox/Laufen)' },
      distanzKm: { typ: 'zahl', beschreibung: 'Distanz in km, 0,1–500 (optional, Laufen)' },
      uebung: { typ: 'wahl', werte: UEBUNGEN.map(u => u.id), beschreibung: 'Übung (optional, Kraft)' },
      zielKg: { typ: 'zahl', beschreibung: 'Zielgewicht in kg, 0,5–1000 (optional, Kraft)' },
      notiz: { typ: 'text', max: 600, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['art', 'titel'],
    pruefen: f => {
      if (f.zielzeit !== undefined) {
        if (f.art !== 'hyrox' && f.art !== 'lauf') return 'zielzeit: nur für Hyrox und Laufen.';
        const s = zeitSekAus(f.zielzeit);
        if (s === null || s < 1 || s > 24 * 3600) return 'zielzeit: als h:mm:ss oder mm:ss, höchstens 24 Stunden.';
      }
      if (f.distanzKm !== undefined && (f.art !== 'lauf' || Number(f.distanzKm) < 0.1 || Number(f.distanzKm) > 500)) return 'distanzKm: nur für Laufen, 0,1 bis 500.';
      if ((f.uebung !== undefined || f.zielKg !== undefined) && f.art !== 'kraft') return 'uebung und zielKg: nur für Kraft.';
      if (f.zielKg !== undefined && (Number(f.zielKg) < 0.5 || Number(f.zielKg) > 1000)) return 'zielKg: 0,5 bis 1000.';
      return null;
    },
    anfrage: (f, kennung) => ({ ops: [{ op: 'ziel', eintrag: { id: kennung, art: f.art, titel: f.titel, ...mitWert({
      datum: f.datum, zielzeitSek: f.zielzeit !== undefined ? zeitSekAus(f.zielzeit) ?? undefined : undefined, distanzKm: f.distanzKm, uebung: f.uebung, zielKg: f.zielKg, notiz: f.notiz,
    }) } }] }),
    vorschau: f => `${DISZIPLIN_LABEL[f.art as Disziplin] ?? t(f.art, 20)}: „${t(f.titel, 60)}“${f.datum ? ` bis ${f.datum}` : ''}${f.zielzeit ? ` · Zielzeit ${t(f.zielzeit, 10)}` : ''}${f.distanzKm !== undefined ? ` · ${f.distanzKm} km` : ''}${f.zielKg !== undefined ? ` · ${f.zielKg} kg` : ''}`,
    zeigen: () => WEG.sport(),
  },
  {
    id: 'sport_einstieg', bereich: 'privat', titel: 'Sport-Einstieg festhalten',
    beschreibung: 'Schließt den EIGENEN Sport-Einstieg ab — nur, solange er noch offen ist: Plan-Art (hyrox · lauf · kraft · grundlagen) und Trainingstage je Woche (1–6) setzen die Vorschlagswoche ab diesem Montag; optional die heutigen Bestzeiten (5 km, 10 km, Hyrox als h:mm:ss oder mm:ss). Das Ziel selbst ist eine eigene Karte (sport_ziel).',
    route: '/api/sport', methode: 'PUT', wirkung: 'intern', freigabe: 'sitzung',
    standDokument: { pfad: 'stand.einstieg', fingerabdruck: true }, liestAus: 'trainingsplan_lesen',
    felder: {
      art: { typ: 'wahl', werte: [...SPORT_ARTEN], beschreibung: 'Plan-Art der Vorschlagswoche' },
      tageProWoche: { typ: 'zahl', beschreibung: 'Trainingstage je Woche, 1–6' },
      lauf5k: { typ: 'text', max: 10, beschreibung: 'Bestzeit 5 km (optional)' },
      lauf10k: { typ: 'text', max: 10, beschreibung: 'Bestzeit 10 km (optional)' },
      hyrox: { typ: 'text', max: 10, beschreibung: 'Bestzeit Hyrox (optional)' },
      heute: { typ: 'datum', beschreibung: SYSTEM },
    },
    pflicht: ['art', 'tageProWoche'],
    pruefen: f => {
      if (!Number.isInteger(f.tageProWoche) || Number(f.tageProWoche) < 1 || Number(f.tageProWoche) > 6) return 'tageProWoche: ganze Zahl von 1 bis 6.';
      for (const [k, [min, max]] of Object.entries(AUSGANG_GRENZEN)) {
        if (f[k] === undefined) continue;
        const s = zeitSekAus(f[k]);
        if (s === null || s < min || s > max) return `${k}: als h:mm:ss oder mm:ss, zwischen ${Math.round(min / 60)} und ${Math.round(max / 60)} Minuten.`;
      }
      return null;
    },
    anfrage: f => {
      const tag = typeof f.heute === 'string' && f.heute ? f.heute : '';
      const art = f.art as Disziplin, tage = Number(f.tageProWoche);
      return { ops: [
        { op: 'ausgang', werte: mitWert({ tageProWoche: tage, lauf5kSek: sekOderLeer(f.lauf5k), lauf10kSek: sekOderLeer(f.lauf10k), hyroxSek: sekOderLeer(f.hyrox) }) },
        { op: 'woche', tage: vorschlagWoche(art, tage), ...(tag ? { planStart: montagVon(tag) } : {}) },
        { op: 'einstieg', fertig: true },
      ] };
    },
    vorschau: f => `Start: ${DISZIPLIN_LABEL[f.art as Disziplin] ?? t(f.art, 20)}, ${f.tageProWoche} Tage je Woche — die Vorschlagswoche wird gesetzt${['lauf5k', 'lauf10k', 'hyrox'].some(k => f[k] !== undefined) ? ' · Bestzeiten festgehalten' : ''}`,
    zeigen: () => WEG.sport(),
  },
  // ── Ernährung & Einkauf (PATCH /api/state/ernaehrung) ────────────────────────────────────────────────────────────────────────
  {
    id: 'rezept_anlegen', bereich: 'privat', titel: 'Gericht in „Unsere Gerichte“ anlegen',
    beschreibung: 'Legt ein Gericht mit Rezept in „Unsere Gerichte“ an: Name, Zutaten (eine je Zeile, „Zutat – Menge“), Zubereitung (ein Schritt je Zeile), optional Dauer, Portionen, Notiz. Nur, was die Person gesagt oder eingefügt hat — du erfindest kein Rezept (dafür gibt es den Rezept-Vorschlag der Oberfläche).',
    route: '/api/state/ernaehrung', methode: 'PATCH', wirkung: 'intern',
    felder: {
      name: { typ: 'text', max: 120, beschreibung: 'Name des Gerichts' },
      zutaten: { typ: 'text', max: 4000, beschreibung: 'Zutaten, eine je Zeile („Zutat – Menge“)' },
      zubereitung: { typ: 'text', max: 8000, beschreibung: 'Schritte, einer je Zeile (optional)' },
      dauerMin: { typ: 'zahl', beschreibung: 'Dauer in Minuten (optional)' },
      portionen: { typ: 'zahl', beschreibung: 'Portionen 1–20 (optional, sonst 2)' },
      notiz: { typ: 'text', max: 400, beschreibung: 'Eigene Notiz (optional)' },
    },
    pflicht: ['name'],
    pruefen: f => {
      const z = zeilen(f.zutaten), s = String(f.zubereitung ?? '').split('\n').map(x => x.trim()).filter(Boolean);
      if (z.length > REZEPT_GRENZEN.zutaten) return `Höchstens ${REZEPT_GRENZEN.zutaten} Zutaten (${z.length}).`;
      if (z.some(x => x.length > REZEPT_GRENZEN.zutat)) return `Eine Zutat hat mehr als ${REZEPT_GRENZEN.zutat} Zeichen.`;
      if (s.length > REZEPT_GRENZEN.schritte) return `Höchstens ${REZEPT_GRENZEN.schritte} Schritte (${s.length}).`;
      if (s.some(x => x.length > REZEPT_GRENZEN.schritt)) return `Ein Schritt hat mehr als ${REZEPT_GRENZEN.schritt} Zeichen.`;
      if (f.dauerMin !== undefined && (Number(f.dauerMin) < 0 || Number(f.dauerMin) > 600)) return 'dauerMin: 0 bis 600.';
      if (f.portionen !== undefined && (!Number.isInteger(f.portionen) || Number(f.portionen) < 1 || Number(f.portionen) > 20)) return 'portionen: ganze Zahl von 1 bis 20.';
      return null;
    },
    anfrage: (f, kennung) => ({
      ops: [{ liste: 'gerichte', op: 'upsert', eintrag: {
        id: kennung, name: f.name, quelle: 'hand', favorit: false,
        zutaten: zeilen(f.zutaten).map(z => { const m = /^(.{1,80}?)\s*[–—:]\s*(.{1,40})$/.exec(z); return m ? { name: m[1].trim(), menge: m[2].trim() } : { name: z.slice(0, 80), menge: z.length > 80 ? z.slice(80, 120) : '' }; }),
        zubereitung: String(f.zubereitung ?? '').split('\n').map(x => x.replace(/^\s*(?:\d+[.)]|[-–•*])\s*/, '').trim()).filter(Boolean),
        ...mitWert({ dauerMin: f.dauerMin, portionen: f.portionen, notiz: f.notiz }),
      } }],
    }),
    vorschau: f => `„${t(f.name)}“ · ${zeilen(f.zutaten).length} Zutaten${f.dauerMin ? ` · ${f.dauerMin} Min.` : ''}`,
    zeigen: (_f, kennung) => WEG.gericht(kennung),
  },
  {
    id: 'einkauf_abhaken', bereich: 'privat', titel: 'Einkaufsposten abhaken',
    beschreibung: 'Hakt EINEN Posten der gemeinsamen Einkaufsliste ab (oder nimmt den Haken zurück). Kennung aus einkauf_lage. Draufsetzen macht einkauf_setzen.',
    route: '/api/state/ernaehrung', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 40, beschreibung: 'Kennung des Postens' },
      erledigt: { typ: 'bool', beschreibung: 'true = abgehakt (Vorgabe), false = wieder offen' },
      postenText: { typ: 'text', max: 200, beschreibung: SYSTEM },
    },
    pflicht: ['id'],
    anfrage: f => ({ ops: [{ liste: 'einkauf', op: 'upsert', eintrag: { id: f.id, erledigt: f.erledigt !== false } }] }),
    vorschau: f => `${f.postenText ? `„${t(f.postenText)}“` : `Posten ${t(f.id, 40)}`} · ${f.erledigt === false ? 'wieder offen' : 'abgehakt'}`,
    zeigen: () => WEG.ernaehrung(),
  },
  // ── Routine je Person (PATCH /api/state/routinen) ────────────────────────────────────────────────────────────────────────────
  {
    id: 'routine_privat_anlegen', bereich: 'privat', titel: 'Eigene Routine anlegen',
    beschreibung: 'Legt eine PRIVATE Routine NUR für die Person selbst an (die andere Person sieht sie höchstens als „Belegt“): Name, Tageszeit, Kategorie (gesundheit · erholung · leben), Dauer. Täglich; den Rhythmus verfeinert die Person in der Oberfläche. Eine gemeinsame Routine legt routine_anlegen an; abhaken macht hake_routine.',
    route: '/api/state/routinen', methode: 'PATCH', wirkung: 'intern',
    felder: {
      label: { typ: 'text', max: 120, beschreibung: 'Name der Routine' },
      wann: { typ: 'wahl', werte: ['morgen', 'tag', 'abend'], beschreibung: 'Tageszeit' },
      kategorie: { typ: 'wahl', werte: ['gesundheit', 'erholung', 'leben'], beschreibung: 'Kategorie (Vorgabe leben)' },
      dauerMin: { typ: 'zahl', beschreibung: 'Dauer in Minuten, 5–120 (Vorgabe 15)' },
      owner: { typ: 'text', max: 40, beschreibung: SYSTEM },
    },
    pflicht: ['label', 'wann'],
    pruefen: f => (f.dauerMin !== undefined && (!Number.isInteger(f.dauerMin) || Number(f.dauerMin) < 5 || Number(f.dauerMin) > 120) ? 'dauerMin: ganze Zahl von 5 bis 120.' : null),
    anfrage: (f, kennung) => ({ ops: [{ op: 'upsert', eintrag: { id: kennung, label: f.label, wann: f.wann, kategorie: f.kategorie ?? 'leben', dauerMin: f.dauerMin ?? 15, aktiv: true, space: 'privat', owner: f.owner } }] }),
    vorschau: f => `„${t(f.label)}“ · ${f.wann === 'morgen' ? 'morgens' : f.wann === 'abend' ? 'abends' : 'tagsüber'} · nur für dich`,
    zeigen: (_f, kennung) => WEG.routine(kennung),
  },
  // ── Familie & Partnerschaft (PATCH /api/familie) ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'familie_date', bereich: 'privat', titel: 'Date planen',
    beschreibung: 'Plant ein Date (Familie & Partnerschaft): Titel und Tag; optional aus einer Date-Idee (Kennung aus familie_lage teil „listen“). Den Kalender-Termin legt die Oberfläche bzw. termin_vorbereiten an.',
    route: '/api/familie', methode: 'PATCH', wirkung: 'intern',
    felder: {
      titel: { typ: 'text', max: 200, beschreibung: 'Was ihr vorhabt' },
      datum: { typ: 'datum', beschreibung: 'Tag JJJJ-MM-TT' },
      idee: { typ: 'text', max: 60, beschreibung: 'Kennung der Date-Idee (optional)' },
      neuesErlebnis: { typ: 'bool', beschreibung: 'Etwas, das ihr noch nie gemacht habt (optional)' },
      planer: { typ: 'text', max: 40, beschreibung: SYSTEM },
    },
    pflicht: ['titel', 'datum'],
    anfrage: (f, kennung) => ({ ops: [{ liste: 'dates', op: 'upsert', eintrag: { id: kennung, titel: f.titel, ideeId: f.idee ?? null, datum: f.datum, planer: f.planer, status: 'geplant', neuesErlebnis: f.neuesErlebnis === true, nachklang: [] } }] }),
    vorschau: f => `„${t(f.titel)}“ am ${f.datum}`,
    zeigen: () => WEG.familie(),
  },
  {
    id: 'familie_date_status', bereich: 'privat', titel: 'Date abschließen',
    beschreibung: 'Setzt ein geplantes Date auf „stattgefunden“ oder „abgesagt“ (Kennung aus familie_lage).',
    route: '/api/familie', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 60, beschreibung: 'Kennung des Dates' },
      status: { typ: 'wahl', werte: ['stattgefunden', 'abgesagt'], beschreibung: 'Neuer Status' },
    },
    pflicht: ['id', 'status'],
    stand: { liste: 'familie.dates', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _k, stand) => ({ ops: [{ liste: 'dates', op: 'teil', id: f.id, felder: { status: f.status }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `→ ${t(f.status, 20)}`,
    zeigen: () => WEG.familie(),
  },
  {
    id: 'familie_wertschaetzung', bereich: 'privat', titel: 'Wertschätzung festhalten',
    beschreibung: 'Hält eine Wertschätzung der Person an die andere Person des Haushalts fest (Text in ihren Worten, optional „warum es mir wichtig war“). Die andere Person sieht sie in Familie & Partnerschaft und bekommt einen Hinweis in der Glocke.',
    route: '/api/familie', methode: 'PATCH', wirkung: 'intern',
    felder: {
      text: { typ: 'text', max: 600, beschreibung: 'Wofür — in den Worten der Person' },
      warum: { typ: 'text', max: 600, beschreibung: 'Warum es wichtig war (optional)' },
      an: { typ: 'text', max: 40, beschreibung: SYSTEM },
      datum: { typ: 'datum', beschreibung: SYSTEM },
    },
    pflicht: ['text'],
    anfrage: (f, kennung) => ({ ops: [{ liste: 'wertschaetzungen', op: 'upsert', eintrag: { id: kennung, an: f.an, text: f.text, datum: f.datum, ...mitWert({ warum: f.warum }) } }] }),
    vorschau: f => `an die andere Person: „${t(f.text, 120)}“`,
    zeigen: () => WEG.familie(),
  },
  {
    id: 'familie_thema', bereich: 'privat', titel: 'Thema fürs Paar-Gespräch',
    beschreibung: 'Setzt ein Thema auf die Liste für das nächste Paar-Gespräch (Titel; Art: loesbar · dauerhaft · unklar). nurIch = nur für die Person sichtbar.',
    route: '/api/familie', methode: 'PATCH', wirkung: 'intern',
    felder: {
      titel: { typ: 'text', max: 200, beschreibung: 'Das Thema' },
      art: { typ: 'wahl', werte: ['loesbar', 'dauerhaft', 'unklar'], beschreibung: 'Art (Vorgabe unklar)' },
      nurIch: { typ: 'bool', beschreibung: 'Nur für die Person sichtbar (optional)' },
    },
    pflicht: ['titel'],
    anfrage: (f, kennung) => ({ ops: [{ liste: 'themen', op: 'upsert', eintrag: { id: kennung, titel: f.titel, art: f.art ?? 'unklar', status: 'offen', hut: 'privat', sichtbarkeit: f.nurIch === true ? 'nur-ich' : 'paar' } }] }),
    vorschau: f => `„${t(f.titel)}“${f.nurIch === true ? ' · nur für dich' : ''}`,
    zeigen: () => WEG.familie(),
  },
  {
    id: 'familie_wunsch', bereich: 'privat', titel: 'Wunsch festhalten',
    beschreibung: 'Hält einen Wunsch der Person fest (Familie & Partnerschaft › Wünsche): Text, Kategorie alltag · zeit · naehe · erlebnis · geschenk. nurIch = nur für die Person sichtbar.',
    route: '/api/familie', methode: 'PATCH', wirkung: 'intern',
    felder: {
      text: { typ: 'text', max: 300, beschreibung: 'Der Wunsch' },
      kategorie: { typ: 'wahl', werte: ['alltag', 'zeit', 'naehe', 'erlebnis', 'geschenk'], beschreibung: 'Kategorie (Vorgabe alltag)' },
      nurIch: { typ: 'bool', beschreibung: 'Nur für die Person sichtbar (optional)' },
    },
    pflicht: ['text'],
    anfrage: (f, kennung) => ({ ops: [{ liste: 'wuensche', op: 'upsert', eintrag: { id: kennung, text: f.text, kategorie: f.kategorie ?? 'alltag', status: 'offen', sichtbarkeit: f.nurIch === true ? 'nur-ich' : 'paar' } }] }),
    vorschau: f => `„${t(f.text, 120)}“${f.nurIch === true ? ' · nur für dich' : ''}`,
    zeigen: () => WEG.familie(),
  },
  // ── Wochen-Check und Monats-Check-up zu zweit (23.12.) — nur die EIGENEN Antworten, nie für die andere Person ───────────────────
  // Die Routen nehmen die Person aus der Sitzung (es gibt kein „für“) und ersetzen den eigenen Eintrag des Zeitraums. Gesundheit/Sport (Art. 9) nur mit
  // (a)+(b) — geprüft in lib/manni/privat-aufloesen.ts; die Karte nennt nie einen Gesundheitswert. Ja nur aus der eigenen Sitzung (`freigabe: 'sitzung'`).
  {
    id: 'familie_wochencheck_eintragen', bereich: 'privat', titel: 'Wochen-Check eintragen',
    beschreibung: 'Trägt den EIGENEN Wochen-Check der laufenden Woche ein (Familie & Partnerschaft): je Bereich 1–5 — beziehung, routinen, optional gesundheit und sport (nur mit Einwilligung) —, dazu optional „Das wünsche ich mir nächste Woche“ und einen Dank. Ersetzt den eigenen Eintrag dieser Woche. Nur, was die Person selbst gesagt hat; nie für die andere Person.',
    route: '/api/familie/wochen-check', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'familie_lage',
    felder: {
      beziehung: { typ: 'zahl', beschreibung: 'Beziehung 1–5 (optional)' },
      routinen: { typ: 'zahl', beschreibung: 'Routinen 1–5 (optional)' },
      gesundheit: { typ: 'zahl', beschreibung: 'Gesundheit 1–5 (optional, nur mit Einwilligung)' },
      sport: { typ: 'zahl', beschreibung: 'Sport 1–5 (optional, nur mit Einwilligung)' },
      wunsch: { typ: 'text', max: 300, beschreibung: 'Das wünsche ich mir nächste Woche (optional, in Worten der Person)' },
      dank: { typ: 'text', max: 300, beschreibung: 'Dank an die andere Person (optional, in Worten der Person)' },
    },
    pflicht: [],
    pruefen: f => {
      const da = WOCHENCHECK_WERTE.filter(b => f[b] !== undefined);
      if (!da.length) return 'Bitte mindestens einen Bereich mit 1–5 einschätzen.';
      const falsch = da.find(b => !Number.isInteger(f[b]) || Number(f[b]) < 1 || Number(f[b]) > 5);
      return falsch ? `${falsch}: ganze Zahl von 1 bis 5.` : null;
    },
    anfrage: f => ({ werte: mitWert({ beziehung: f.beziehung, routinen: f.routinen, gesundheit: f.gesundheit, sport: f.sport }), ...mitWert({ wunsch: f.wunsch, dank: f.dank }) }),
    // Nie ein Gesundheitswert an der Karte — nur, DASS Gesundheit/Sport mitkommen. Wunsch und Dank stehen WÖRTLICH (vollständig) an der Karte:
    // sie kommen vom Modell und gehen der anderen Person zu — die Karte zeigt genau, was beim Ja gespeichert wird (Sicherheitsprüfung 23.12.).
    vorschau: f => [
      typeof f.beziehung === 'number' ? `Beziehung ${f.beziehung}` : '', typeof f.routinen === 'number' ? `Routinen ${f.routinen}` : '',
      f.gesundheit !== undefined || f.sport !== undefined ? 'dazu Gesundheit/Sport (Werte nur in deiner Ansicht)' : '',
      f.wunsch ? `Wunsch: „${wortlaut(f.wunsch)}“` : '', f.dank ? `Dank: „${wortlaut(f.dank)}“` : '', 'ersetzt deinen Eintrag dieser Woche',
    ].filter(Boolean).join(' · '),
    zeigen: () => WEG.familie('wir'),
  },
  {
    id: 'familie_monatscheck_eintragen', bereich: 'privat', titel: 'Monats-Check-up eintragen',
    beschreibung: 'Trägt die EIGENEN Antworten im Monats-Check-up „Wie geht es uns?“ des laufenden Monats ein: gut (was lief gut), stress (was hat gestresst), danke (wofür danke ich dir), wunsch, thema — je optional, mindestens eine. Ersetzt die eigenen Antworten dieses Monats. Nur in Worten der Person; nie für die andere Person.',
    route: '/api/familie/monats-check', methode: 'POST', wirkung: 'intern', freigabe: 'sitzung', liestAus: 'familie_lage',
    felder: {
      gut: { typ: 'text', max: 600, beschreibung: 'Was lief diesen Monat gut bei uns? (optional)' },
      stress: { typ: 'text', max: 600, beschreibung: 'Was hat uns gestresst? (optional)' },
      danke: { typ: 'text', max: 600, beschreibung: 'Wofür danke ich dir? (optional)' },
      wunsch: { typ: 'text', max: 600, beschreibung: 'Was wünsche ich mir? (optional)' },
      thema: { typ: 'text', max: 600, beschreibung: 'Worüber sollten wir reden? (optional)' },
    },
    pflicht: [],
    pruefen: f => (MONATSCHECK_FRAGEN.some(k => typeof f[k] === 'string' && String(f[k]).trim()) ? null : 'Bitte mindestens eine Antwort in Worten der Person.'),
    anfrage: f => ({ antworten: mitWert({ gut: f.gut, stress: f.stress, danke: f.danke, wunsch: f.wunsch, thema: f.thema }) }),
    // Alle Antworten WÖRTLICH (vollständig) an der Karte — sie kommen vom Modell und sind für die andere Person sichtbar (Sicherheitsprüfung 23.12.).
    vorschau: f => {
      const da = MONATSCHECK_FRAGEN.filter(k => typeof f[k] === 'string' && String(f[k]).trim());
      return [`${da.length} ${da.length === 1 ? 'Antwort' : 'Antworten'}`, ...da.map(k => `${MONATSCHECK_TITEL[k]}: „${wortlaut(f[k])}“`), 'ersetzt deine Antworten dieses Monats'].join(' · ');
    },
    zeigen: () => WEG.familie('wir'),
  },
  // ── Menschen: Kontakte privat (Liste `menschen` der Familie — die Seite „Menschen“) ──────────────────────────────────────────
  {
    id: 'mensch_anlegen', bereich: 'privat', titel: 'Menschen anlegen (Kontakte privat)',
    beschreibung: 'Legt einen privaten Kontakt an (Familie › Menschen): Name, Rolle (kind · eltern · geschwister · freund · sonstig), optional Geburtstag (TT.MM. oder JJJJ-MM-TT), „melden alle n Tage“, Notiz. Nur, was die Person gesagt hat.',
    route: '/api/familie', methode: 'PATCH', wirkung: 'intern',
    felder: {
      name: { typ: 'text', max: 120, beschreibung: 'Name' },
      rolle: { typ: 'wahl', werte: ['kind', 'eltern', 'geschwister', 'freund', 'sonstig'], beschreibung: 'Rolle (Vorgabe freund)' },
      geburtstag: { typ: 'text', max: 10, beschreibung: 'Geburtstag TT.MM. oder JJJJ-MM-TT (optional)' },
      kontaktAlleTage: { typ: 'zahl', beschreibung: 'Melden alle n Tage, 1–730 (optional)' },
      notiz: { typ: 'text', max: 2000, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['name'],
    pruefen: f => {
      if (f.geburtstag !== undefined && !/^(\d{2}\.\d{2}\.|\d{4}-\d{2}-\d{2})$/.test(String(f.geburtstag))) return 'geburtstag: TT.MM. oder JJJJ-MM-TT.';
      if (f.kontaktAlleTage !== undefined && (!Number.isInteger(f.kontaktAlleTage) || Number(f.kontaktAlleTage) < 1 || Number(f.kontaktAlleTage) > 730)) return 'kontaktAlleTage: ganze Zahl von 1 bis 730.';
      return null;
    },
    anfrage: (f, kennung) => ({ ops: [{ liste: 'menschen', op: 'upsert', eintrag: { id: kennung, name: f.name, rolle: f.rolle ?? 'freund', geburtstag: f.geburtstag ?? null, kontaktAlleTage: f.kontaktAlleTage ?? null, letzterKontakt: null, notiz: f.notiz ?? '' } }] }),
    vorschau: f => `„${t(f.name)}“ · ${t(f.rolle ?? 'freund', 20)}`,
    zeigen: () => WEG.menschen(),
  },
  {
    id: 'mensch_notiz', bereich: 'privat', titel: 'Zu einem Menschen notieren',
    beschreibung: 'Hängt eine Notiz an einen privaten Kontakt (Kennung aus familie_lage teil „menschen“) und/oder vermerkt „heute Kontakt gehabt“. Die bisherige Notiz bleibt stehen — die neue Zeile kommt mit Datum dazu.',
    route: '/api/familie', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 60, beschreibung: 'Kennung des Menschen' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Was notiert werden soll (optional)' },
      kontaktHeute: { typ: 'bool', beschreibung: 'true = heute Kontakt gehabt (optional)' },
      notizGanz: { typ: 'text', max: MENSCH_NOTIZ_MAX, beschreibung: SYSTEM },
      heute: { typ: 'datum', beschreibung: SYSTEM },
    },
    pflicht: ['id'],
    pruefen: f => (f.notiz || f.kontaktHeute === true ? null : 'notiz oder kontaktHeute fehlt.'),
    stand: { liste: 'familie.menschen', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _k, stand) => ({ ops: [{ liste: 'menschen', op: 'teil', id: f.id, felder: { ...(f.notiz ? { notiz: f.notizGanz } : {}), ...(f.kontaktHeute === true ? { letzterKontakt: f.heute } : {}) }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => [f.notiz && `Notiz: „${t(f.notiz, 120)}“`, f.kontaktHeute === true && 'heute Kontakt gehabt'].filter(Boolean).join(' · '),
    zeigen: () => WEG.menschen(),
  },
  // ── Ziele & Zukunft, Familienrunde (PATCH /api/familie/zukunft · /api/familie/runde) ─────────────────────────────────────────
  {
    id: 'zielkarte_anlegen', bereich: 'privat', titel: 'Zielkarte anlegen',
    beschreibung: 'Legt eine Zielkarte an (Familie › Ziele & Zukunft): Titel, Art gemeinsam · meins (persönlich, nur für die Person) · familie · neues; optional das erwartete Hindernis. Die Grenzen (höchstens drei aktive gemeinsame, ein aktives persönliches) prüft der Server.',
    route: '/api/familie/zukunft', methode: 'PATCH', wirkung: 'intern',
    felder: {
      titel: { typ: 'text', max: 160, beschreibung: 'Das Ziel' },
      art: { typ: 'wahl', werte: ['gemeinsam', 'meins', 'familie', 'neues'], beschreibung: 'Art (Vorgabe gemeinsam)' },
      hindernis: { typ: 'text', max: 300, beschreibung: 'Was dazwischenkommen kann (optional)' },
    },
    pflicht: ['titel'],
    anfrage: (f, kennung) => ({ ops: [{ bereich: 'zielkarten', op: 'upsert', eintrag: { id: kennung, titel: f.titel, art: f.art ?? 'gemeinsam', ...mitWert({ hindernis: f.hindernis }) } }] }),
    vorschau: f => `„${t(f.titel)}“ · ${f.art === 'meins' ? 'persönlich' : t(f.art ?? 'gemeinsam', 12)}`,
    zeigen: () => WEG.familie(),
  },
  {
    id: 'zielkarte_fortschritt', bereich: 'privat', titel: 'Fortschritt einer Zielkarte',
    beschreibung: 'Setzt den Fortschritt (0–100, Selbstauskunft der Person) einer Zielkarte (Kennung aus familie_lage teil „zukunft“).',
    route: '/api/familie/zukunft', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung der Zielkarte' },
      fortschritt: { typ: 'zahl', beschreibung: '0 bis 100' },
    },
    pflicht: ['id', 'fortschritt'],
    pruefen: f => (Number(f.fortschritt) < 0 || Number(f.fortschritt) > 100 ? 'fortschritt: 0 bis 100.' : null),
    stand: { liste: 'zielkarten', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _k, stand) => ({ ops: [{ bereich: 'zielkarten', op: 'upsert', eintrag: { id: f.id, fortschritt: f.fortschritt }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => `→ ${Math.round(Number(f.fortschritt))} %`,
    zeigen: () => WEG.familie(),
  },
  {
    id: 'familienrunde_festhalten', bereich: 'privat', titel: 'Familienrunde festhalten',
    beschreibung: 'Hält eine Familienrunde fest: je Aufruf EIN Beitrag (wer am Tisch — so, wie die Person es sagt —, schönster Moment und/oder Wunsch für die nächste Woche) und/oder eine Notiz. Weitere Beiträge ergänzt die Person in der Oberfläche.',
    route: '/api/familie/runde', methode: 'PATCH', wirkung: 'intern',
    felder: {
      datum: { typ: 'datum', beschreibung: 'Tag der Runde (Vorgabe heute)' },
      wer: { typ: 'text', max: 40, beschreibung: 'Wer erzählt hat (optional)' },
      highlight: { typ: 'text', max: 300, beschreibung: 'Schönster Moment der Woche (optional)' },
      wunsch: { typ: 'text', max: 300, beschreibung: 'Wunsch für die nächste Woche (optional)' },
      notiz: { typ: 'text', max: 600, beschreibung: 'Notiz zur Runde (optional)' },
    },
    pflicht: [],
    pruefen: f => (f.highlight || f.wunsch || f.notiz ? null : 'Die Runde ist leer — ein Highlight, ein Wunsch oder eine Notiz genügt.'),
    anfrage: (f, kennung) => ({ op: 'upsert', eintrag: { id: kennung, ...mitWert({ datum: f.datum, notiz: f.notiz }), ...(f.highlight || f.wunsch ? { beitraege: [{ wer: f.wer ?? '', highlight: f.highlight ?? '', wunsch: f.wunsch ?? '' }] } : {}) } }),
    vorschau: f => [f.datum, f.highlight && 'ein schönster Moment', f.wunsch && 'ein Wunsch', f.notiz && 'eine Notiz'].filter(Boolean).join(' · '),
    zeigen: () => WEG.familie(),
  },
  // ── Haushalt: Budget, Sparziele, Fixkosten (private Finanzen — die Routen prüfen den Zugang der Person) ──────────────────────
  // 24.12. (Ausbau mt): Prüfliste der Entflechtung (Haushalt › Prüfliste) — EINE Entscheidung je Karte, Körper wie components/os/haushalt/Pruefliste.tsx
  // `{ entscheidungen: [{ quelle, id, aktion }] }`. Nur mit privatem Finanzzugang (privat-aufloesen), Posten und Aktion müssen so in der Liste stehen.
  // Wirkung `loeschen`: verschieben/entfernen nimmt den Posten aus dem Firmen-Speicher (die Route legt vorher ein Archiv an) — nur per Klick.
  {
    id: 'haushalt_pruefliste', bereich: 'privat', titel: 'Prüfliste: Posten aus den Firmen-Speichern entscheiden',
    beschreibung: 'Entscheidet EINEN Posten der Prüfliste (Privates in den Firmen-Speichern): uebernehmen (in den Haushalt), dublette/entfernen (aus dem Firmen-Speicher nehmen) oder einer Gesellschaft zuordnen (Kennung kdc · kdv · ug). Quelle und Kennung aus der Prüfliste (Haushalt › Prüfliste; mit falscher Kennung nennt die Antwort die offenen Posten als Quelle:Kennung). Gestellte Rechnungen werden nie gelöscht. Nur per Klick.',
    route: '/api/haushalt/pruefliste', methode: 'POST', wirkung: 'loeschen', liestAus: 'haushalt_stand',
    felder: {
      quelle: { typ: 'wahl', werte: ['firma', 'zahlung', 'merkposten', 'rechnung', 'buchung', 'planposten'], beschreibung: 'Quelle des Postens' },
      id: { typ: 'text', max: 120, beschreibung: 'Kennung des Postens' },
      aktion: { typ: 'wahl', werte: HAUSHALT_PRUEF_AKTIONEN, beschreibung: 'uebernehmen · dublette · entfernen · kdc · kdv · ug' },
      postenText: { typ: 'text', max: 80, beschreibung: SYSTEM },
    },
    pflicht: ['quelle', 'id', 'aktion'],
    anfrage: f => ({ entscheidungen: [{ quelle: f.quelle, id: f.id, aktion: f.aktion }] }),
    vorschau: f => `Prüfliste: „${t(f.postenText || f.id, 60)}“ → ${f.aktion === 'uebernehmen' ? 'in den Haushalt übernehmen' : f.aktion === 'dublette' ? 'als Doppel aus dem Firmen-Speicher nehmen' : f.aktion === 'entfernen' ? 'aus dem Firmen-Speicher entfernen' : `der Gesellschaft ${t(f.aktion, 8)} zuordnen`} (vorher Archiv)`,
    zeigen: () => WEG.privat('fixkosten'),
  },
  {
    id: 'haushalt_budget', bereich: 'privat', titel: 'Monatsbudget einer Kategorie',
    beschreibung: 'Setzt das Monatsbudget einer Haushalts-Kategorie (Name der Kategorie wie in haushalt_stand; Betrag in Euro, 0 = kein Budget). Ein Planwert der eigenen Buchführung — es wird nichts überwiesen.',
    route: '/api/haushalt', methode: 'PATCH', wirkung: 'intern',
    felder: {
      kategorie: { typ: 'text', max: 80, beschreibung: 'Name der Kategorie' },
      betrag: { typ: 'zahl', beschreibung: 'Budget je Monat in Euro (0 = keins)' },
      katId: { typ: 'text', max: 80, beschreibung: SYSTEM },
      katTyp: { typ: 'wahl', werte: ['ausgabe', 'einnahme', 'umbuchung'], beschreibung: SYSTEM },
      katSortierung: { typ: 'zahl', beschreibung: SYSTEM },
      zeilenStand: { typ: 'zahl', beschreibung: SYSTEM },
    },
    pflicht: ['kategorie', 'betrag'],
    pruefen: f => (Number(f.betrag) < 0 || Number(f.betrag) > 1_000_000 ? 'betrag: 0 bis 1.000.000 Euro.' : null),
    anfrage: f => ({ teil: 'kategorien', ops: [{ op: 'upsert', stand: f.zeilenStand, eintrag: { id: f.katId, name: f.kategorie, typ: f.katTyp, sortierung: f.katSortierung, monatsbudget: Number(f.betrag) > 0 ? cent(f.betrag) : null } }] }),
    vorschau: f => `„${t(f.kategorie)}“ · ${Number(f.betrag) > 0 ? `${Number(f.betrag).toLocaleString('de-DE')} € je Monat` : 'kein Budget'}`,
    zeigen: () => WEG.privat('fixkosten'),
  },
  {
    id: 'sparziel_anlegen', bereich: 'privat', titel: 'Sparziel anlegen',
    beschreibung: 'Legt ein Sparziel des Haushalts an: Titel, Zielbetrag in Euro, optional schon gespart, bis wann, Rate im Monat, Notiz. Ein Planwert — es wird nichts überwiesen.',
    route: '/api/haushalt/sparziele', methode: 'PATCH', wirkung: 'intern',
    felder: {
      titel: { typ: 'text', max: 120, beschreibung: 'Wofür gespart wird' },
      zielBetrag: { typ: 'zahl', beschreibung: 'Zielbetrag in Euro (> 0)' },
      bisher: { typ: 'zahl', beschreibung: 'Schon gespart in Euro (optional)' },
      bis: { typ: 'datum', beschreibung: 'Bis wann JJJJ-MM-TT (optional)' },
      monatlich: { typ: 'zahl', beschreibung: 'Geplante Rate im Monat in Euro (optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Notiz (optional)' },
    },
    pflicht: ['titel', 'zielBetrag'],
    pruefen: f => (Number(f.zielBetrag) <= 0 ? 'zielBetrag: mehr als 0 Euro.' : null),
    // Die Kennung der Karte (`mk-<uuid>`) wird zur Sparziel-Kennung `sz-<uuid>` — ein wiederholtes Ja legt keine zweite Zeile an.
    anfrage: (f, kennung) => ({ ops: [{ op: 'anlegen', id: `sz-${kennung.replace(/^[a-z]+-/, '')}`, titel: f.titel, zielBetrag: f.zielBetrag, ...mitWert({ bisher: f.bisher, bis: f.bis, monatlich: f.monatlich, notiz: f.notiz }) }] }),
    vorschau: f => `„${t(f.titel)}“ · Ziel ${Number(f.zielBetrag).toLocaleString('de-DE')} €${f.bis ? ` bis ${f.bis}` : ''}${f.monatlich ? ` · ${Number(f.monatlich).toLocaleString('de-DE')} € im Monat` : ''}`,
    zeigen: () => WEG.privat('fixkosten'),
  },
  {
    id: 'sparziel_einzahlen', bereich: 'privat', titel: 'Im Sparziel vermerken',
    beschreibung: 'Vermerkt an einem Sparziel einen gesparten Betrag in Euro (Sparziel mit Titel oder Kennung nennen — wird nachgeschlagen, mehrdeutig → nachfragen). Nur ein Vermerk der eigenen Buchführung — es wird nichts überwiesen.',
    route: '/api/haushalt/sparziele', methode: 'PATCH', wirkung: 'intern',
    felder: {
      ziel: { typ: 'text', max: 120, beschreibung: 'Sparziel: Titel oder Kennung' },
      betrag: { typ: 'zahl', beschreibung: 'Betrag in Euro (> 0)' },
      zielId: { typ: 'text', max: 60, beschreibung: SYSTEM },
      zielStand: { typ: 'text', max: 80, beschreibung: SYSTEM },
    },
    pflicht: ['ziel', 'betrag'],
    pruefen: f => (Number(f.betrag) <= 0 ? 'betrag: mehr als 0 Euro.' : null),
    anfrage: f => ({ ops: [{ op: 'einzahlen', id: f.zielId, stand: f.zielStand, betrag: f.betrag }] }),
    vorschau: f => `„${t(f.ziel)}“ · +${Number(f.betrag).toLocaleString('de-DE')} €`,
    zeigen: () => WEG.privat('fixkosten'),
  },
  {
    id: 'fixkosten_markieren', bereich: 'privat', titel: 'Fixkosten markieren',
    beschreibung: 'Markiert alle Buchungen eines Empfängers als Fixkosten (oder nimmt die Marke zurück) und setzt den Turnus: monatlich · quartal · halbjahr · jahr · unregelmaessig. Empfänger so, wie er in haushalt_buchungen steht.',
    route: '/api/haushalt/aktion', methode: 'POST', wirkung: 'intern',
    felder: {
      name: { typ: 'text', max: 120, beschreibung: 'Empfänger der Buchungen' },
      an: { typ: 'bool', beschreibung: 'true = Fixkosten (Vorgabe), false = keine Fixkosten mehr' },
      turnus: { typ: 'wahl', werte: ['monatlich', 'quartal', 'halbjahr', 'jahr', 'unregelmaessig'], beschreibung: 'Turnus (Vorgabe monatlich)' },
    },
    pflicht: ['name'],
    anfrage: f => ({ aktion: 'fixkosten', name: f.name, an: f.an !== false, turnus: f.turnus ?? 'monatlich' }),
    vorschau: f => `„${t(f.name)}“ · ${f.an === false ? 'keine Fixkosten mehr' : `Fixkosten, ${t(f.turnus ?? 'monatlich', 16)}`}`,
    zeigen: () => WEG.privat('fixkosten'),
  },
];
