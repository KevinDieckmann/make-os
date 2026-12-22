// ─── Brain: Wissens-Loops — Katalog und Regeln (22.12., rein, ohne Abhängigkeiten zum Server) ──────────────────────────────────────
// Auftrag des Inhabers: „Das Brain soll sich selbst ständig verbessern — mindestens 22 Loops, die Obsidian mit wichtigen Infos befüllen,
// die Architektur anpassen, wenn etwas besser geht … und der Brain-Chat nimmt das immer wieder mit.“
//
// So gebaut:
//   · Jeder Loop ist eine Zeile in `WISSENS_LOOPS` (Kennung fest, NIE ändern — der Laufstand hängt daran). Auftrag ohne Personendaten.
//   · Ergebnis NIE direkt in Notizen: ein Vorschlag in `_inbox/` (lib/brain/inbox.ts `vorschlagAblegen`, `einmalig` je Loop und Zeitraum),
//     mit Fundstellen (URLs). Annehmen tut ein Mensch.
//   · Läufer (lib/brain/wissens-loops-server.ts) im Takt: höchstens EIN Loop je Takt-Slot, Tagesbudget (Läufe + Zeichen), Pause nach Fehlern,
//     fail-closed. Modell-Loops nur mit Hintergrund-KI, Web-Loops zusätzlich nur mit Web-Suche der Instanz.
//   · Einstellung je Haushalt (Inhaber, Stand/409): an/aus, Takt, Budget. Vorgabe: alles aus außer „Vault-Pflege“ (ohne Modell).
//   · Sicht: Business zeigt nie Privat-Loops und umgekehrt (`loopInSicht`), serverseitig.

export type LoopBereich = 'business' | 'privat' | 'beide';
export type LoopTakt = 'taeglich' | 'woechentlich' | 'monatlich';
export type LoopArt = 'recherche' | 'koepfe' | 'leitsaetze' | 'pflege';
/** KI-Kategorien, die im Prompt eines Loops stehen (Teilmenge von KiKategorie in lib/datenschutz/ki-einstellungen.ts). */
export type LoopKategorie = 'web' | 'brain' | 'allgemein';

export interface WissensLoop {
  /** Feste Kennung — nie ändern. */
  id: string;
  titel: string;
  bereich: LoopBereich;
  /** Vorgabe-Takt (die Einstellung darf ihn ändern). */
  takt: LoopTakt;
  /** Such- und Schreibauftrag an das Modell — ohne Personendaten, ohne Namen der Instanz. */
  auftrag: string;
  /** Vorschlag für den Zielordner im Vault (relativ zum Brain). */
  zielOrdner: string;
  mitWeb: boolean;
  kategorien: readonly LoopKategorie[];
  art: LoopArt;
  /** Modellstufe: so günstig wie möglich — „ausgewogen“ nur, wo Verdichten Qualität braucht. */
  stufe: 'schnell' | 'ausgewogen';
  /** Höchstens so viele Notiz-Vorschläge je Lauf. */
  maxNotizen: number;
  /** Braucht der Loop eine Angabe der Instanz (z. B. den Standort)? Ohne sie läuft er nicht. */
  braucht?: 'standort';
}

const WEB: readonly LoopKategorie[] = ['web', 'brain'];
const OHNE_WEB: readonly LoopKategorie[] = ['brain'];
const R = (id: string, titel: string, bereich: LoopBereich, takt: LoopTakt, zielOrdner: string, auftrag: string, extra: Partial<WissensLoop> = {}): WissensLoop => ({
  id, titel, bereich, takt, zielOrdner, auftrag, mitWeb: true, kategorien: WEB, art: 'recherche', stufe: 'schnell', maxNotizen: 1, ...extra,
});

/** Leitplanken, die je Thema in den Prompt gehen (rein, als Daten — Wächter prüft sie). */
export const LEITPLANKE = {
  boerse: 'NIE eine Anlageempfehlung, keine Kauf-/Verkaufssignale, keine Kursziele, keine persönliche Finanzberatung — nur Lage, Zahlen und Ereignisse mit Quelle.',
  gesundheit: 'Keine Heilsversprechen, keine Diagnosen, keine Dosierungen, keine persönliche medizinische Beratung — nur Studienlage allgemein, mit Evidenzgrad und Quelle; im Zweifel ärztlich klären.',
  recht: 'Keine Rechtsberatung, keine Bewertung eines Einzelfalls — nur Änderungen, Fristen und Fundstellen; Hinweis „keine Rechtsberatung — anwaltlich prüfen“.',
} as const;

export const WISSENS_LOOPS: readonly WissensLoop[] = [
  R('ki-entwicklung', 'KI-Entwicklung', 'business', 'taeglich', '60. Wissen/Radar/KI',
    'Die wichtigsten Neuerungen der letzten Tage in der Künstlichen Intelligenz: neue Modelle, Fähigkeiten, Preise, Agenten, Werkzeuge, Studien. Je Punkt: was ist neu, warum es zählt, was ein kleines Beratungs- und Softwareunternehmen daraus machen kann.'),
  R('ki-anwendung', 'KI im Unternehmen', 'business', 'woechentlich', '60. Wissen/Radar/KI',
    'Belegte Praxisbeispiele, wie kleine und mittlere Unternehmen KI in Vertrieb, Marketing, Service und Verwaltung einsetzen — mit Ergebnis, Aufwand und Stolpersteinen. Keine Werbetexte von Anbietern ohne Zahlen.'),
  R('robotik', 'Robotik', 'beide', 'woechentlich', '60. Wissen/Radar/Robotik',
    'Neuerungen in Robotik und Automatisierung: humanoide Roboter, Industrie, Logistik, Haushalt, Durchbrüche in Forschung und Markt. Je Punkt Reifegrad (Labor, Pilot, Markt).'),
  R('tech-software', 'Tech & Software', 'business', 'woechentlich', '60. Wissen/Radar/Tech',
    'Wichtige Entwicklungen in Software, Cloud, Sicherheit, Web und Entwicklerwerkzeugen der letzten Woche — was davon für eine eigene Software-Plattform relevant ist (Sicherheitslücken, Standards, neue Möglichkeiten).'),
  R('innovation-weltweit', 'Innovation weltweit', 'business', 'woechentlich', '60. Wissen/Radar/Innovation',
    'Bemerkenswerte Innovationen weltweit (Produkte, Geschäftsmodelle, Verfahren) der letzten Woche, auch außerhalb der USA. Je Punkt: Idee in einem Satz, Beleg, übertragbare Lehre.'),
  R('unternehmertum', 'Unternehmertum & Gründung', 'business', 'woechentlich', '60. Wissen/Radar/Unternehmertum',
    'Belegte Erkenntnisse zu Gründung und Unternehmensaufbau: Studien, Erfahrungsberichte mit Zahlen, Fehler und Lehren, Preisgestaltung, erste Kunden. Keine Motivationssprüche ohne Beleg.'),
  R('startups-vc', 'Start-ups & Risikokapital', 'business', 'woechentlich', '60. Wissen/Radar/Kapital',
    'Lage am Markt für Start-up-Finanzierung (Deutschland und Europa zuerst): große Runden, Trends je Branche, Bewertungen, neue Fonds und Programme. Nur öffentlich gemeldete Zahlen mit Quelle.'),
  R('marketing-trends', 'Marketing-Trends', 'business', 'woechentlich', '60. Wissen/Radar/Marketing',
    'Neue Entwicklungen im B2B-Marketing: Kanäle, Suchmaschinen und KI-Suche, LinkedIn, Inhalte, Messbarkeit, Datenschutz-Folgen. Je Punkt: was sich ändert und was man konkret anders macht.'),
  R('vertrieb-methoden', 'Vertriebsmethoden', 'business', 'woechentlich', '60. Wissen/Radar/Vertrieb',
    'Belegte Methoden und Studien zum B2B-Vertrieb: Erstkontakt, Qualifizierung, Gesprächsführung, Nachfassen, Angebote, Abschluss, Einwände. Mit Zahlen und Quelle; keine Manipulationstechniken.'),
  R('management-fuehrung', 'Management & Führung', 'business', 'monatlich', '60. Wissen/Radar/Führung',
    'Neue belegte Erkenntnisse zu Führung, Teamaufbau, Entscheidungen, Arbeitsorganisation und Unternehmenskultur in kleinen Teams. Je Punkt eine Prüffrage für die eigene Firma.'),
  R('weltlage', 'Weltlage & Geopolitik', 'beide', 'taeglich', '60. Wissen/Radar/Welt',
    'Die wichtigsten Ereignisse der Weltlage der letzten 24 Stunden (Politik, Konflikte, Handel, Gesellschaft) — nüchtern, mehrere Quellen, ohne Wertung. Je Punkt: was ist passiert, mögliche Folgen für Wirtschaft in Europa.'),
  R('wirtschaft-de', 'Wirtschaft Deutschland', 'business', 'woechentlich', '60. Wissen/Radar/Wirtschaft',
    'Wirtschaftslage in Deutschland der letzten Woche: Konjunktur, Zinsen, Inflation, Arbeitsmarkt, Insolvenzen, Mittelstand, wichtige Gesetzesvorhaben für Unternehmen. Nur Zahlen amtlicher oder anerkannter Quellen.'),
  R('boerse-maerkte', 'Börse & Märkte', 'beide', 'taeglich', '60. Wissen/Radar/Märkte',
    `Lage an den Märkten des letzten Handelstags: große Indizes, Zinsen, Währungen, Rohstoffe, Krypto als Marktgröße — Stände und Veränderungen mit Quelle und Uhrzeit, wichtige Ereignisse. ${LEITPLANKE.boerse}`),
  R('energie-klima', 'Energie & Klima', 'beide', 'woechentlich', '60. Wissen/Radar/Energie',
    'Entwicklungen bei Energie (Preise, Netze, Speicher, Erneuerbare, Kernkraft) und Klima (Messwerte, Politik, Technik) der letzten Woche. Je Punkt: Zahl, Quelle, Bedeutung für Unternehmen und Haushalte.'),
  R('raumfahrt', 'Raumfahrt', 'beide', 'monatlich', '60. Wissen/Radar/Raumfahrt',
    'Wichtige Ereignisse der Raumfahrt im letzten Monat: Missionen, Starts, Firmen, Satelliten, Forschung. Je Punkt: was gelang oder scheiterte, warum es zählt.'),
  R('wissenschaft', 'Wissenschaft', 'beide', 'woechentlich', '60. Wissen/Radar/Wissenschaft',
    'Die bemerkenswertesten wissenschaftlichen Ergebnisse der letzten Woche (begutachtete Veröffentlichungen bevorzugt) aus Physik, Biologie, Materialien, Informatik. Je Punkt: Ergebnis, Aussagekraft, Quelle.'),
  R('gesundheitsforschung', 'Gesundheitsforschung', 'privat', 'woechentlich', '60. Wissen/Radar/Gesundheit',
    `Neue allgemeine Erkenntnisse der Gesundheitsforschung der letzten Woche (Prävention, Schlaf, Bewegung, Ernährung, Stress, Langlebigkeit) — keine Bezüge auf einzelne Personen. Je Punkt: Studienart, Größe, Evidenzgrad, Quelle. ${LEITPLANKE.gesundheit}`),
  R('ernaehrung-schlaf', 'Ernährung & Schlaf', 'privat', 'monatlich', '60. Wissen/Radar/Gesundheit',
    `Stand der Forschung zu Ernährung, Regeneration und Schlaf im letzten Monat — allgemeine Erkenntnisse mit Studienart und Quelle, Mythen, die widerlegt wurden. ${LEITPLANKE.gesundheit}`),
  R('sport-leistung', 'Sport & Leistung', 'privat', 'woechentlich', '60. Wissen/Radar/Sport',
    `Neue Erkenntnisse aus Sportwissenschaft und Trainingslehre (Ausdauer, Kraft, Funktionstraining, Wettkampfvorbereitung, Erholung) — allgemein, mit Quelle und Evidenzgrad. ${LEITPLANKE.gesundheit}`),
  R('standort', 'Region & Standort', 'business', 'woechentlich', '60. Wissen/Radar/Standort',
    'Neues aus der Region {{standort}} für Unternehmen: Wirtschaft, Gründungsszene, Veranstaltungen, Förderungen, Ansiedlungen, Verwaltung. Nur öffentliche Quellen, keine Privatpersonen.', { braucht: 'standort' }),
  R('recht-regulierung', 'Recht & Regulierung', 'business', 'woechentlich', '60. Wissen/Radar/Recht',
    `Änderungen in Recht und Regulierung, die kleine Unternehmen und Software-Anbieter betreffen: EU-KI-Verordnung, DSGVO und Aufsicht, Wettbewerbsrecht (UWG), E-Rechnung, Steuern, Arbeitsrecht. Je Punkt: was gilt ab wann, Fundstelle. ${LEITPLANKE.recht}`),
  R('foerderprogramme', 'Förderprogramme', 'business', 'monatlich', '60. Wissen/Radar/Förderung',
    'Neue oder geänderte Förderprogramme für kleine Unternehmen, Gründungen, Digitalisierung, KI und Innovation in Deutschland und der EU: wer, wie viel, Frist, Fundstelle. Nur offizielle Quellen der Fördergeber.'),
  R('buecher-ideen', 'Bücher & Ideen', 'beide', 'monatlich', '60. Wissen/Radar/Bücher',
    'Neue und lesenswerte Sachbücher, Essays und Ideen zu Unternehmertum, Technik, Gesellschaft und Denken: je Buch Kernthese in drei Sätzen, eine übertragbare Lehre, Fundstelle. Keine Zusammenfassung ganzer Werke, keine langen Zitate.'),
  R('koepfe', 'Köpfe', 'beide', 'woechentlich', '60. Wissen/Köpfe',
    'Setze die Sammlung „Köpfe“ fort: wähle neue Persönlichkeiten (Unternehmertum, Wissenschaft, Technik, KI, Robotik, Führung, Pioniere jeder Disziplin), die in VORHANDEN noch nicht stehen — je Kopf eine eigene Notiz im Format des BEISPIELS (Wer, Leitsätze, Fundstelle, Für uns, Passt nicht). Nur belegte Aussagen mit Fundstelle; ethisch fragwürdige Seiten offen benennen; keine Privatpersonen.',
    { art: 'koepfe', stufe: 'ausgewogen', maxNotizen: 3 }),
  R('leitsaetze-synthese', 'Leitsätze-Synthese', 'beide', 'woechentlich', '60. Wissen/Radar/Leitsätze',
    'Verdichte die Funde der Wissens-Loops der letzten zwei Wochen (FUNDE) zu höchstens zwölf Prüffragen für Entscheidungen im Unternehmen — je Prüffrage die Quelle (Titel des Fundes) in eckigen Klammern. Nichts erfinden, was nicht in FUNDE steht.',
    { art: 'leitsaetze', stufe: 'ausgewogen', mitWeb: false, kategorien: OHNE_WEB }),
  R('vault-pflege', 'Vault-Pflege & Architektur', 'beide', 'woechentlich', '60. Wissen/Radar/Vault-Pflege',
    'Ohne Modell: liest die Zahlen des Vaults (kaputte Links, Waisen, Notizen ohne Kopf, große Notizen, Ordner ohne Index, veraltete Wissensnotizen) und schlägt Korrekturen und Umbauten vor.',
    { art: 'pflege', mitWeb: false, kategorien: OHNE_WEB }),
];

export const LOOP_IDS: readonly string[] = WISSENS_LOOPS.map(l => l.id);
export const loopVon = (id: string): WissensLoop | null => WISSENS_LOOPS.find(l => l.id === id) ?? null;
/** Ohne Modell (läuft auch mit ausgeschalteter Hintergrund-KI, kostet nichts). */
export const ohneModell = (l: WissensLoop): boolean => l.art === 'pflege';
export const TAKTE: readonly LoopTakt[] = ['taeglich', 'woechentlich', 'monatlich'];
export const TAKT_NAME: Record<LoopTakt, string> = { taeglich: 'täglich', woechentlich: 'wöchentlich', monatlich: 'monatlich' };
export const BEREICH_NAME: Record<LoopBereich, string> = { business: 'Business', privat: 'Privat', beide: 'Beide' };

// ── Einstellung ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface LoopSchalter { an: boolean; takt?: LoopTakt }
export interface LoopBudget { laeufeJeTag: number; zeichenJeTag: number }
export const BUDGET_VORGABE: LoopBudget = { laeufeJeTag: 6, zeichenJeTag: 60_000 };
export const BUDGET_GRENZEN = { laeufeMax: 30, zeichenMax: 400_000 } as const;
/** Mindestabstand zwischen zwei Loop-Läufen im Takt (Minuten) — „höchstens ein Loop je Takt-Slot“. */
export const ABSTAND_MIN = 20;
/** Fehlversuche je Loop und Tag, danach ruht er bis morgen. */
export const FEHLER_MAX_TAG = 3;

export interface LoopEinstellung {
  loops: Record<string, LoopSchalter>;
  budget: LoopBudget;
  /** Region für den Loop „Region & Standort“ (z. B. eine Stadt) — leer = der Loop läuft nicht. */
  standort?: string;
}

export interface LoopLaufStand {
  /** Zeitraum, für den der Loop erledigt ist (`zeitraumVon`). */
  zeitraum?: string;
  zuletzt?: string;
  status?: 'ok' | 'leer' | 'fehler' | 'gesperrt' | 'uebersprungen';
  ergebnis?: string;
  /** Kennungen der abgelegten Vorschläge des letzten Laufs. */
  vorschlaege?: string[];
  fehler?: { tag: string; anzahl: number; zuletzt: string };
}

export interface LoopBestand {
  /** Fassung der Einstellung (Stand/409) — Läufe ändern sie nicht. */
  fassung: number;
  einstellung: LoopEinstellung;
  geaendertVon?: string;
  geaendertAm?: string;
  laeufe: Record<string, LoopLaufStand>;
  heute?: { tag: string; laeufe: number; zeichen: number };
  /** Letzter Takt-Lauf (Abstand). */
  letzterTakt?: string;
}

/** Vorgabe: alles aus außer der Vault-Pflege (ohne Modell) — eine neue Instanz startet still. */
export function vorgabeEinstellung(): LoopEinstellung {
  return { loops: Object.fromEntries(WISSENS_LOOPS.map(l => [l.id, { an: l.id === 'vault-pflege' }])), budget: { ...BUDGET_VORGABE } };
}
export function leererBestand(): LoopBestand { return { fassung: 0, einstellung: vorgabeEinstellung(), laeufe: {} }; }

/** Bestand lesen, unbekannte Loops/Felder fallen weg, neue Loops bekommen ihre Vorgabe (rein). */
export function bestandSaeubern(roh: unknown): LoopBestand {
  const b = (roh && typeof roh === 'object' ? roh : {}) as Partial<LoopBestand>;
  const vorgabe = vorgabeEinstellung();
  const e = (b.einstellung ?? {}) as Partial<LoopEinstellung>;
  const loops: Record<string, LoopSchalter> = {};
  for (const l of WISSENS_LOOPS) {
    const s = e.loops?.[l.id];
    loops[l.id] = s && typeof s.an === 'boolean' ? { an: s.an, ...(s.takt && TAKTE.includes(s.takt) ? { takt: s.takt } : {}) } : vorgabe.loops[l.id];
  }
  const budget = budgetSaeubern(e.budget) ?? vorgabe.budget;
  const standort = typeof e.standort === 'string' && e.standort.trim() ? e.standort.trim().slice(0, 80) : undefined;
  const laeufe: Record<string, LoopLaufStand> = {};
  for (const [id, s] of Object.entries(b.laeufe ?? {})) if (loopVon(id) && s && typeof s === 'object') laeufe[id] = s;
  return {
    fassung: Number.isInteger(b.fassung) && (b.fassung as number) >= 0 ? (b.fassung as number) : 0,
    einstellung: { loops, budget, ...(standort ? { standort } : {}) },
    ...(b.geaendertVon ? { geaendertVon: b.geaendertVon } : {}), ...(b.geaendertAm ? { geaendertAm: b.geaendertAm } : {}),
    laeufe, ...(b.heute ? { heute: b.heute } : {}), ...(b.letzterTakt ? { letzterTakt: b.letzterTakt } : {}),
  };
}

function budgetSaeubern(roh: unknown): LoopBudget | null {
  const b = roh as Partial<LoopBudget> | undefined;
  if (!b) return null;
  const l = Number(b.laeufeJeTag), z = Number(b.zeichenJeTag);
  if (!Number.isInteger(l) || l < 0 || l > BUDGET_GRENZEN.laeufeMax || !Number.isInteger(z) || z < 0 || z > BUDGET_GRENZEN.zeichenMax) return null;
  return { laeufeJeTag: l, zeichenJeTag: z };
}

export interface EinstellungAenderung { fassung?: unknown; loops?: unknown; budget?: unknown; standort?: unknown }
export type AenderungErgebnis = { ok: true; bestand: LoopBestand } | { ok: false; status: 400 | 409 | 413; fehler: string };

/**
 * Eine Änderung der Einstellung anwenden (rein): `fassung` muss die aktuelle sein (sonst 409), unbekannte Loops/Takte/Budgets → 400 bzw.
 * über der Grenze 413 — nie still geklemmt. Läufe/Zähler bleiben unberührt.
 */
export function einstellungAnwenden(b: LoopBestand, a: EinstellungAenderung, von: string, jetzt: string): AenderungErgebnis {
  if (a.fassung !== b.fassung) return { ok: false, status: 409, fehler: 'Die Einstellung wurde inzwischen geändert — bitte neu laden.' };
  const loops = { ...b.einstellung.loops };
  if (a.loops !== undefined) {
    if (!a.loops || typeof a.loops !== 'object') return { ok: false, status: 400, fehler: 'loops muss ein Objekt sein.' };
    for (const [id, s] of Object.entries(a.loops as Record<string, unknown>)) {
      if (!loopVon(id)) return { ok: false, status: 400, fehler: `Unbekannter Loop „${id.slice(0, 40)}“.` };
      const x = s as Partial<LoopSchalter> | null;
      if (!x || typeof x !== 'object') return { ok: false, status: 400, fehler: `Ungültige Einstellung für „${id}“.` };
      if (x.an !== undefined && typeof x.an !== 'boolean') return { ok: false, status: 400, fehler: `an muss wahr oder falsch sein („${id}“).` };
      if (x.takt !== undefined && x.takt !== null && !TAKTE.includes(x.takt)) return { ok: false, status: 400, fehler: `Unbekannter Takt für „${id}“.` };
      const alt = loops[id];
      const takt = x.takt === null ? undefined : x.takt ?? alt.takt;
      loops[id] = { an: x.an ?? alt.an, ...(takt ? { takt } : {}) };
    }
  }
  let budget = b.einstellung.budget;
  if (a.budget !== undefined) {
    const raw = a.budget as Partial<LoopBudget>;
    const l = Number(raw?.laeufeJeTag), z = Number(raw?.zeichenJeTag);
    if (!Number.isInteger(l) || !Number.isInteger(z) || l < 0 || z < 0) return { ok: false, status: 400, fehler: 'Budget: ganze Zahlen ab 0.' };
    if (l > BUDGET_GRENZEN.laeufeMax || z > BUDGET_GRENZEN.zeichenMax) return { ok: false, status: 413, fehler: `Budget zu hoch (höchstens ${BUDGET_GRENZEN.laeufeMax} Läufe und ${BUDGET_GRENZEN.zeichenMax} Zeichen am Tag).` };
    budget = { laeufeJeTag: l, zeichenJeTag: z };
  }
  let standort = b.einstellung.standort;
  if (a.standort !== undefined) {
    if (a.standort !== null && typeof a.standort !== 'string') return { ok: false, status: 400, fehler: 'Standort muss Text sein.' };
    const s = String(a.standort ?? '').trim();
    if (s.length > 80) return { ok: false, status: 413, fehler: 'Standort zu lang (höchstens 80 Zeichen).' };
    if (/[<>{}\n]/.test(s)) return { ok: false, status: 400, fehler: 'Standort ohne Sonderzeichen.' };
    standort = s || undefined;
  }
  return { ok: true, bestand: { ...b, fassung: b.fassung + 1, einstellung: { loops, budget, ...(standort ? { standort } : {}) }, geaendertVon: von, geaendertAm: jetzt } };
}

// ── Zeiträume und Fälligkeit ──────────────────────────────────────────────────────────────────────────────────────────────────

const zwei = (n: number) => String(n).padStart(2, '0');
/** Zeitraum eines Tages (JJJJ-MM-TT) im Takt: Tag · Montag der Woche · Erster des Monats — als Kalendertag (rein). */
export function zeitraumVon(takt: LoopTakt, tag: string): string {
  if (takt === 'taeglich') return tag;
  if (takt === 'monatlich') return `${tag.slice(0, 8)}01`;
  const d = new Date(`${tag}T12:00:00Z`);
  const wt = (d.getUTCDay() + 6) % 7; // Montag = 0
  d.setUTCDate(d.getUTCDate() - wt);
  return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`;
}
/** Lesbarer Name des Zeitraums: „22.12.2026“, „KW 52/2026“, „Dezember 2026“ (rein). */
export function zeitraumName(takt: LoopTakt, start: string): string {
  const [j, m, t] = start.split('-');
  if (takt === 'taeglich') return `${t}.${m}.${j}`;
  if (takt === 'monatlich') return `${['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][Number(m) - 1]} ${j}`;
  const d = new Date(`${start}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 3); // Donnerstag der Woche bestimmt das ISO-Jahr
  const jahr = d.getUTCFullYear();
  const erster = new Date(Date.UTC(jahr, 0, 4));
  const kw = 1 + Math.round(((d.getTime() - erster.getTime()) / 864e5 - 3 + ((erster.getUTCDay() + 6) % 7)) / 7);
  return `KW ${kw}/${jahr}`;
}
export const taktVon = (l: WissensLoop, e: LoopEinstellung): LoopTakt => e.loops[l.id]?.takt ?? l.takt;

/** Passt der Loop zur Sicht? Business sieht nie Privat-Loops, Privat nie Business-Loops; ohne Sicht alle (rein). */
export function loopInSicht(l: Pick<WissensLoop, 'bereich'>, sicht: 'privat' | 'business' | null | undefined): boolean {
  if (!sicht) return true;
  return l.bereich === 'beide' || l.bereich === sicht;
}
/** Passt der Loop zur Instanz-Art (private App: keine Business-Loops, Business-Instanz: keine Privat-Loops)? Rein. */
export function loopInArt(l: Pick<WissensLoop, 'bereich'>, art: 'voll' | 'business' | 'privat'): boolean {
  return art === 'voll' ? true : loopInSicht(l, art);
}

export interface LaufLage {
  heute: string; jetzt: Date;
  hintergrundKi: boolean; websuche: boolean;
  art: 'voll' | 'business' | 'privat';
  /** Ist das KI-Budget der Instanz/der Schlüssel da? (false = nur Loops ohne Modell). */
  modellDa: boolean;
}

/** Warum ein Loop jetzt NICHT laufen darf — oder null (rein). `erzwingen` = „Jetzt laufen“ von Hand (übergeht an/aus, Zeitraum und Hintergrund-Schalter). */
export function sperreFuer(l: WissensLoop, b: LoopBestand, lage: LaufLage, erzwingen = false): string | null {
  if (!loopInArt(l, lage.art)) return 'gehört nicht zu dieser Instanz';
  if (!erzwingen && !b.einstellung.loops[l.id]?.an) return 'ausgeschaltet';
  if (l.braucht === 'standort' && !b.einstellung.standort) return 'Standort fehlt (Einstellung)';
  if (!ohneModell(l)) {
    if (!lage.modellDa) return 'kein Modell erreichbar';
    if (!erzwingen && !lage.hintergrundKi) return 'Hintergrund-KI ist aus';
    if (l.mitWeb && !lage.websuche) return 'Web-Suche ist aus';
    const h = b.heute?.tag === lage.heute ? b.heute : { laeufe: 0, zeichen: 0 };
    if (h.laeufe >= b.einstellung.budget.laeufeJeTag) return 'Tagesbudget (Läufe) erreicht';
    if (h.zeichen >= b.einstellung.budget.zeichenJeTag) return 'Tagesbudget (Zeichen) erreicht';
  }
  const s = b.laeufe[l.id];
  if (!erzwingen && s?.zeitraum === zeitraumVon(taktVon(l, b.einstellung), lage.heute)) return 'in diesem Zeitraum schon gelaufen';
  const f = s?.fehler;
  if (f && f.tag === lage.heute) {
    if (f.anzahl >= FEHLER_MAX_TAG) return 'heute zu oft gescheitert';
    const pause = Math.min(5 * 3 ** (f.anzahl - 1), 180);
    if ((lage.jetzt.getTime() - Date.parse(f.zuletzt)) / 60_000 < pause) return `Pause nach Fehler (${pause} Min.)`;
  }
  return null;
}

const TAKT_RANG: Record<LoopTakt, number> = { taeglich: 0, woechentlich: 1, monatlich: 2 };
/**
 * Der EINE Loop für diesen Takt-Slot — oder null (rein): nur eingeschaltete ohne Sperre; täglich vor wöchentlich vor monatlich, dann wer am
 * längsten nicht lief, dann die Reihenfolge des Katalogs. Der Abstand zum letzten Takt-Lauf gilt für alle (`ABSTAND_MIN`).
 */
export function naechsterLoop(b: LoopBestand, lage: LaufLage): WissensLoop | null {
  if (b.letzterTakt && (lage.jetzt.getTime() - Date.parse(b.letzterTakt)) / 60_000 < ABSTAND_MIN) return null;
  const kandidaten = WISSENS_LOOPS.filter(l => sperreFuer(l, b, lage) === null);
  if (!kandidaten.length) return null;
  return [...kandidaten].sort((x, y) =>
    TAKT_RANG[taktVon(x, b.einstellung)] - TAKT_RANG[taktVon(y, b.einstellung)]
    || (b.laeufe[x.id]?.zuletzt ?? '').localeCompare(b.laeufe[y.id]?.zuletzt ?? '')
    || WISSENS_LOOPS.indexOf(x) - WISSENS_LOOPS.indexOf(y))[0];
}

// ── Prompt und Ergebnis ───────────────────────────────────────────────────────────────────────────────────────────────────────

export const LOOP_ERSTELLER = 'wissens-loop';
/** Feste Kopfzeile jedes Loop-Vorschlags — so erkennt der Brain-Chat die Herkunft. */
export const quelleVon = (l: WissensLoop, fundstellen: number) => `${LOOP_ERSTELLER}:${l.id} · ${fundstellen} Fundstelle${fundstellen === 1 ? '' : 'n'}`;
/** Loop-Kennung aus dem Feld `quelle` eines Vorschlags (rein). */
export function loopAusQuelle(quelle: string): string | null {
  const m = /^wissens-loop:([a-z0-9-]{1,40})\b/.exec(quelle ?? '');
  return m && loopVon(m[1]) ? m[1] : null;
}

export const LOOP_GRENZEN = { textZeichen: 7000, quellenMax: 15, titelZeichen: 110, vorhandenMax: 300, beispielZeichen: 2500, fundeZeichen: 24_000 } as const;

/** Der System-Text (rein, ohne Personendaten). */
export function systemText(l: WissensLoop, heute: string, fremdRegel: string): string {
  const notizen = l.maxNotizen > 1 ? `höchstens ${l.maxNotizen} Notizen (je Thema/Kopf eine)` : 'genau eine Notiz';
  return [
    `Du bist der Wissens-Loop „${l.titel}“ des Wissens-Brains einer Unternehmens-Software. Heute ist ${heute}. Du schreibst ${notizen} als VORSCHLAG fürs Brain — ein Mensch prüft und nimmt an.`,
    l.mitWeb ? 'Recherchiere mit der Web-Suche. JEDE Aussage braucht eine Fundstelle (vollständige https-Adresse) — ohne Beleg weglassen. Bevorzuge Primärquellen, amtliche Stellen, Fachpresse; nenne Datum.' : 'Arbeite NUR mit dem mitgegebenen Material. Nichts erfinden.',
    'Keine Daten über Privatpersonen, keine Vermutungen über Personen, keine Werbung. Deutsch, sachlich, knapp, Markdown (Überschriften ##, Listen). Was strittig oder unsicher ist, als solches kennzeichnen.',
    'Steht ein Thema schon in VORHANDEN, schreibe es nicht noch einmal — nur, wenn es wirklich Neues gibt, und dann als Neues.',
    `Grenzen: Text höchstens ${LOOP_GRENZEN.textZeichen} Zeichen je Notiz, höchstens ${LOOP_GRENZEN.quellenMax} Fundstellen.`,
    'Antworte NUR als JSON: {"notizen":[{"titel":"…","text":"… (Markdown)","quellen":["https://…"]}]} — findest du nichts Belastbares, {"notizen":[]}.',
    fremdRegel,
  ].join('\n');
}

/** Der Auftrag des Laufs (rein) — `standort` nur, wenn der Loop ihn braucht. */
export function auftragText(l: WissensLoop, zeitraum: string, standort?: string): string {
  return `${l.auftrag.replace('{{standort}}', standort ?? '')}\n\nZeitraum: ${zeitraum}.`;
}

export interface LoopNotiz { titel: string; text: string; quellen: string[] }

const URL_RE = /https?:\/\/[^\s<>()"'\]\[]+/g;
/** Saubere Fundstellen: nur http(s), ohne Satzzeichen am Ende, ohne Doppelte, höchstens `quellenMax` (rein). */
export function quellenSaeubern(liste: readonly unknown[], text = ''): string[] {
  const roh = [...liste.map(x => String(x ?? '')), ...(text.match(URL_RE) ?? [])];
  const raus: string[] = [];
  for (const r of roh) {
    const u = r.trim().replace(/[.,;:!?)]+$/, '');
    try { const p = new URL(u); if ((p.protocol === 'https:' || p.protocol === 'http:') && !raus.includes(p.toString())) raus.push(p.toString()); } catch { /* keine Adresse */ }
  }
  return raus;
}

/** Antwort des Modells prüfen (rein): Form, Grenzen (darüber verworfen, nie still gekürzt), Web-Loops nur mit Fundstelle, keine Doppelten zu VORHANDEN. */
export function notizenAusAntwort(l: WissensLoop, d: unknown, vorhanden: readonly string[]): { notizen: LoopNotiz[]; verworfen: number } {
  const liste = Array.isArray((d as { notizen?: unknown[] } | null)?.notizen) ? (d as { notizen: unknown[] }).notizen : [];
  const schon = new Set(vorhanden.map(t => t.toLowerCase().trim()));
  const raus: LoopNotiz[] = [];
  let verworfen = 0;
  for (const x of liste) {
    const n = x as { titel?: unknown; text?: unknown; quellen?: unknown };
    const titel = String(n?.titel ?? '').replace(/[\n\r#[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
    const text = String(n?.text ?? '').trim();
    const quellen = quellenSaeubern(Array.isArray(n?.quellen) ? n.quellen : [], text);
    const zuGross = text.length > LOOP_GRENZEN.textZeichen || titel.length > LOOP_GRENZEN.titelZeichen || quellen.length > LOOP_GRENZEN.quellenMax;
    if (!titel || !text || zuGross || (l.mitWeb && !quellen.length) || schon.has(titel.toLowerCase()) || raus.length >= l.maxNotizen) { verworfen++; continue; }
    raus.push({ titel, text, quellen });
  }
  return { notizen: raus, verworfen };
}

/** Titel des Vorschlags: Köpfe tragen den Namen des Kopfs, alle anderen „<Loop> · <Zeitraum>“ (rein). */
export function vorschlagTitel(l: WissensLoop, n: LoopNotiz, zeitraum: string): string {
  return l.art === 'koepfe' ? n.titel : `${l.titel} · ${zeitraum}`;
}

/** Text des Vorschlags: Herkunft, Inhalt, Fundstellen (rein). */
export function vorschlagText(l: WissensLoop, n: LoopNotiz, zeitraum: string): string {
  const kopf = l.mitWeb
    ? `> Recherchiert vom Wissens-Loop „${l.titel}“ (${zeitraum}). Inhalt aus dem Web — vor dem Annehmen prüfen.`
    : `> Verdichtet vom Wissens-Loop „${l.titel}“ (${zeitraum}).`;
  const fund = n.quellen.length ? `\n\n## Fundstellen\n${n.quellen.map(q => `- ${q}`).join('\n')}` : '';
  return `${kopf}\n\n# ${n.titel}\n\n${n.text}${fund}`;
}

// ── Vault-Pflege (ohne Modell) ────────────────────────────────────────────────────────────────────────────────────────────────

export interface PflegeNotiz { id: string; titel: string; ordner: string; typ?: string; stand?: string; groesse: number; verweise: string[] }
export interface PflegeBefunde {
  notizen: number;
  kaputteLinks: { von: string; link: string }[]; kaputteLinksZahl: number;
  waisen: string[]; waisenZahl: number;
  ohneKopf: string[]; ohneKopfZahl: number;
  gross: string[]; grossZahl: number;
  ohneIndex: string[];
  veraltet: string[]; veraltetZahl: number;
}
export const PFLEGE = { gross: 100_000, indexAb: 8, veraltetTage: 180, liste: 12 } as const;
const ANHANG = /\.(png|jpe?g|gif|svg|webp|pdf|canvas|base|mp3|mp4|mov|xlsx?|docx?|csv|zip)$/i;

/** Befunde über die sichtbaren Notizen (rein). `aufloesen` = Link → Notiz-Kennung oder null (notizZiele aus lib/brain/kugel-server.ts). */
export function vaultPflegeBefunde(notizen: readonly PflegeNotiz[], aufloesen: (link: string, quelle: string) => string | null, heute: string): PflegeBefunde {
  const eingehend = new Map<string, number>();
  const kaputt: { von: string; link: string }[] = [];
  const ausgehend = new Map<string, number>();
  for (const n of notizen) {
    for (const v of n.verweise) {
      const link = v.split('#')[0].split('|')[0].trim();
      if (!link || ANHANG.test(link)) continue;
      const ziel = aufloesen(link, n.id);
      if (ziel) { eingehend.set(ziel, (eingehend.get(ziel) ?? 0) + 1); ausgehend.set(n.id, (ausgehend.get(n.id) ?? 0) + 1); }
      else kaputt.push({ von: n.titel, link });
    }
  }
  const istProtokoll = (n: PflegeNotiz) => n.typ === 'protokoll' || /(^|\/)90\. Protokolle(\/|$)|(^|\/)_inbox(\/|$)|(^|\/)99\. Archiv(\/|$)/.test(n.ordner);
  const waisen = notizen.filter(n => !istProtokoll(n) && !eingehend.get(n.id) && !ausgehend.get(n.id)).map(n => n.titel);
  const ohneKopf = notizen.filter(n => !n.typ && !istProtokoll(n)).map(n => n.titel);
  const gross = notizen.filter(n => n.groesse > PFLEGE.gross).map(n => `${n.titel} (${Math.round(n.groesse / 1000)} KB)`);
  const jeOrdner = new Map<string, PflegeNotiz[]>();
  for (const n of notizen) jeOrdner.set(n.ordner, [...(jeOrdner.get(n.ordner) ?? []), n]);
  const ohneIndex = Array.from(jeOrdner.entries())
    .filter(([o, l]) => o && l.length >= PFLEGE.indexAb && !l.some(n => /^00[_ ]|index/i.test(n.titel)) && !/Protokolle|_inbox|Archiv/.test(o))
    .map(([o, l]) => `${o} (${l.length} Notizen)`);
  const grenze = Date.parse(`${heute}T12:00:00Z`) - PFLEGE.veraltetTage * 864e5;
  const veraltet = notizen.filter(n => n.typ === 'wissen' && n.stand && /^\d{4}-\d{2}-\d{2}/.test(n.stand) && Date.parse(`${n.stand.slice(0, 10)}T12:00:00Z`) < grenze).map(n => `${n.titel} (stand ${n.stand!.slice(0, 10)})`);
  const k = PFLEGE.liste;
  return {
    notizen: notizen.length,
    kaputteLinks: kaputt.slice(0, k), kaputteLinksZahl: kaputt.length,
    waisen: waisen.slice(0, k), waisenZahl: waisen.length,
    ohneKopf: ohneKopf.slice(0, k), ohneKopfZahl: ohneKopf.length,
    gross: gross.slice(0, k), grossZahl: gross.length,
    ohneIndex: ohneIndex.slice(0, k),
    veraltet: veraltet.slice(0, k), veraltetZahl: veraltet.length,
  };
}

const md = (t: string) => t.replace(/[[\]|<>`]/g, ' ').replace(/\s+/g, ' ').trim();
/** Der Pflege-Vorschlag als Text — oder null, wenn alles sauber ist (rein). Listen zeigen die ersten Einträge und sagen, wie viele es insgesamt sind. */
export function pflegeText(b: PflegeBefunde): string | null {
  const teile: string[] = [];
  const liste = (zahl: number, eintraege: string[]) => `${eintraege.map(e => `- ${md(e)}`).join('\n')}${zahl > eintraege.length ? `\n- … und ${zahl - eintraege.length} weitere` : ''}`;
  if (b.kaputteLinksZahl) teile.push(`## Kaputte Links (${b.kaputteLinksZahl})\nVorschlag: Ziel-Notiz anlegen oder Link korrigieren.\n${liste(b.kaputteLinksZahl, b.kaputteLinks.map(x => `${x.von} → „${x.link}“`))}`);
  if (b.waisenZahl) teile.push(`## Waisen ohne Verknüpfung (${b.waisenZahl})\nVorschlag: in einen Index oder Hub verlinken — sonst findet sie niemand.\n${liste(b.waisenZahl, b.waisen)}`);
  if (b.ohneKopfZahl) teile.push(`## Notizen ohne Kopf (${b.ohneKopfZahl})\nVorschlag: YAML-Kopf mit type, scope, stand ergänzen (Vorlage im Vault).\n${liste(b.ohneKopfZahl, b.ohneKopf)}`);
  if (b.grossZahl) teile.push(`## Große Notizen (${b.grossZahl})\nVorschlag: in Teilnotizen mit eigenem Index aufteilen — große Notizen bremsen Suche und Graph.\n${liste(b.grossZahl, b.gross)}`);
  if (b.ohneIndex.length) teile.push(`## Ordner ohne Index (${b.ohneIndex.length})\nVorschlag (Architektur): je Ordner eine Notiz „00_<Ordner>“ als Einstieg.\n${liste(b.ohneIndex.length, b.ohneIndex)}`);
  if (b.veraltetZahl) teile.push(`## Wissensnotizen älter als ${PFLEGE.veraltetTage} Tage (${b.veraltetZahl})\nVorschlag: prüfen und mit einem neuen 🔴-UPDATE-Block auffrischen oder archivieren.\n${liste(b.veraltetZahl, b.veraltet)}`);
  if (!teile.length) return null;
  return `Gelesen: ${b.notizen} Notizen (ohne private). Ohne Modell gerechnet, nichts geändert — jede Korrektur macht ein Mensch.\n\n${teile.join('\n\n')}`;
}

// ── Brain-Chat ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Fragt jemand nach neuen Funden des Brains bzw. der Loops? (rein) */
export function istLoopFrage(frage: string): boolean {
  const f = frage.toLowerCase();
  return /\bloops?\b/.test(f) || /(was|gibt'?s|gibt es) (ist )?(neu(es)?|neues)\b.*\b(brain|wissen|loop|radar)/.test(f) || /\bneu(e|es)? im brain\b/.test(f) || /\bradar\b/.test(f);
}
