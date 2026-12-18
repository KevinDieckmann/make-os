// ─── Manni: höchstens 20 Werkzeuge je Zug (09.10., Paket 4a; Entscheidung, Fragerunde Teil 1 Nr. 13: „Manni ≤ 20 Werkzeuge, Rest zu den Heads“) ──
// Vorher gingen rund 66 Werkzeuge in JEDEN Prompt — ab 30–40 wählt ein Modell schlechter (AGENTEN_KONZEPT.md B3). Jetzt bekommt Manni je Zug:
//   (1) den festen KERN — lesen (Arbeitssuche über Brain und App, Notiz), Aufgaben-Lage, freie Zeit, Aufgabe anlegen und die
//       Heads (`an_head`, `head_fragen`); das Gedächtnis (`fakt_merken`, `frag_gedaechtnis`) seit 18.12. im Bereich „wissen“ (sonst passten
//       Kern + Vertrieb nicht unter 20);
//   (2) die Werkzeuge des BEREICHS, auf den der Zug zielt — per Regelwerk aus Frage, letzten Fragen des Gesprächs und dem Bezug („Manni
//       fragen“ aus der Markttraktion), NIE per Modell; mehrere Bereiche teilen sich die Plätze reihum.
// Alles andere erreicht Manni über den zuständigen Head (Katalog lib/agenten/katalog.ts) — Fach-Werkzeuge laufen über die Heads.
// Rein und getestet (tests/agenten-p4a-werkzeuge.test.ts: kein Zug > 20; jedes bisherige Werkzeug über Kern, Bereich oder einen Head).
// Doku der Zuordnung: AGENTEN_KONZEPT.md › „Paket 4 — so verdrahtet“.

export const MANNI_GRENZE = 20;

/** Immer dabei (sofern die Person sie haben darf — KI-Schalter, Haushalt). Reihenfolge = Vorrang. */
export const MANNI_KERN = ['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit'] as const;

/**
 * Werkzeuge der OBERFLÄCHE, nicht des Fachs (13.12., Vision Control, Paket A1): sie kommen zusätzlich zu den 20 Fachwerkzeugen — sonst
 * verdrängt das Öffnen einer Ansicht die Lese-Werkzeuge eines Bereichs (Angebote, Firmenakte, Mandate fielen aus dem Vertrieb).
 * `ansicht_zeigen` ist nur verfügbar, wenn die Oberfläche eine Bühne hat — sonst fällt es still heraus. `aktion_vorbereiten` (13.12., F1: Manni
 * handelt über den Aktions-Katalog, lib/manni/aktionen.ts) ist immer dabei, wenn die Person es haben darf — es legt nur eine Karte zum Ja ab.
 */
export const MANNI_BUEHNE = ['ansicht_zeigen', 'aktion_vorbereiten'] as const;

export interface ManniBereich {
  id: string;
  /** Woran das Regelwerk den Bereich erkennt (Frage, letzte Fragen, Bezug). */
  muster: RegExp;
  /** Werkzeuge des Bereichs — Reihenfolge = Vorrang, wenn die Plätze knapp sind. */
  werkzeuge: readonly string[];
}

/**
 * Wortanfang (Buchstaben inkl. Umlaute — `\b` kennt nur ASCII, „übergeben“ fiele sonst durch). Endungen bleiben offen
 * („Rechnung“ trifft „Rechnungen“); kurze, mehrdeutige Wörter schließen mit `E` ab („Post“ ≠ „Postfach“, „Event“ ≠ „eventuell“).
 */
const W = (...alt: string[]) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alt.join('|')})`, 'iu');
const E = '(?![\\p{L}\\p{N}])';

export const MANNI_BEREICHE: readonly ManniBereich[] = [
  // Vision Control (13.12.): das Lagebild der Firma — je Bereich das wichtigste Lese-Werkzeug, damit Manni alles in EINER Runde parallel holt.
  { id: 'lagebild', muster: W('lagebild', 'lage der firma', 'was ist los', 'wie stehen wir', 'wie steht die firma', 'überblick', 'ueberblick', 'gesamtbild', 'was ist dran', 'was brennt', 'was hängt', 'was haengt', 'liegen geblieben'),
    werkzeuge: ['was_haengt', 'business_index', 'aufgaben_lage', 'rechnungen_lage', 'angebote_lage', 'mandate_lage', 'sales_lage', 'vertrieb_woche', 'pipeline', 'heads_lage', 'prozesse_lage'] },
  { id: 'vertrieb', muster: W(`leads?${E}`, `deals?${E}`, 'pipeline', 'angebot', 'power ?hour', 'kund', 'kontakt', 'firm', 'anruf', 'telefon', `crm${E}`, 'markttraktion', 'vertrieb', `sales${E}`, 'akquise', 'qualifizier', 'nachfass', 'follow[- ]?up', 'mandat', 'ansprache', 'übergeb', 'chance', `sql${E}`, `mql${E}`, 'win ?rate', 'brevo'),
    // Die ersten 13 passen neben den Kern — darunter alle, die es NUR bei Manni gibt (notieren, Deal, übergeben, Kontakt suchen, Wochenbericht);
    // was danach kommt, haben auch die Heads (Sales, Kundenerfolg) und rückt nur nach, wenn Platz ist (genannte Gegenstände: VERTRIEB_VORNE).
    werkzeuge: ['crm_lage', 'crm_suche', 'kontakt_akte', 'pipeline', 'notiere_kontakt', 'sales_lage', 'crm_vorschlag', 'chance_anlegen', 'uebergeben', 'suche_kontakt', 'firma_akte', 'entwurf_ansprache', 'vertrieb_woche', 'angebote_lage', 'mandate_lage', 'fulfillment_lage', 'setze_kunde', 'qualifizierung_lage', 'brevo_lage'] },
  // 18.12.: `brevo_lage` (Zustand der Brevo-Anbindung, nur Zahlen) — Wörter brevo, mailing, formular dazu.
  { id: 'marketing', muster: W('kampagne', 'newsletter', 'beitr(ag|äge)', 'linkedin', `posts?${E}`, 'posting', 'marketing', 'segment', 'content', 'sichtbarkeit', `social${E}`, 'brevo', 'mailing', 'formular'),
    werkzeuge: ['marketing_lage', 'kampagnen_lage', 'brevo_lage', 'kennzahlen', 'crm_vorschlag', 'qualifizierung_lage', 'entwurf_ansprache'] },
  { id: 'event', muster: W(`events?${E}`, 'veranstaltung', 'gäste', 'gaeste', 'einladung', 'netzwerken', 'make\\.one'),
    werkzeuge: ['events_lage', 'besuche_lage', 'crm_vorschlag', 'kennzahlen'] },
  { id: 'crm-pflege', muster: W('dublette', 'datenqualit', 'stammdaten', 'import', 'verbindungsprüf', 'ablage', `pdf${E}`),
    werkzeuge: ['datenqualitaet', 'stammdaten_lage', 'crm_datei_lesen', 'crm_vorschlag'] },
  { id: 'finanzen', muster: W('rechnung', 'zahlung', 'kontostand', `konto${E}`, 'liquidit', 'umsatz', 'kosten', 'planposten', `abos?${E}`, 'miete', 'gehalt', 'monatsabschluss', `bwa${E}`, `cash${E}`, 'runway', 'finanz', 'business-index', `dso${E}`, 'gewinn', 'jahresziel', 'controlling',
      'mahn', 'bezahlt', 'offene[nr]? posten', 'forderung', 'überweis', 'ueberweis', 'liquiplan', 'zahlungseingang'),
    // 18.12.: rechnungen_lage zuerst (Kennungen für stellen/mahnen/bezahlt), mandate_lage für den Rechnungsentwurf aus einem Mandat.
    werkzeuge: ['rechnungen_lage', 'business_index', 'mandate_lage', 'setze_kontostand', 'erfasse_rechnung', 'erfasse_zahlung', 'erfasse_planposten', 'monatsabschluss_erfassen', 'setze_ziele', 'gesellschaften_lesen'] },
  { id: 'haushalt', muster: W('haushalt', 'privat', 'buchung', 'ausgaben', 'sparquote', 'lebensmittel', 'lieferdienst', 'einkommen', 'fixkosten', 'budget'),
    werkzeuge: ['haushalt_stand', 'haushalt_buchungen', 'haushalt_zuordnen', 'haushalt_rechnung_bezahlt', 'haushalt_rechnung_erfassen'] },
  { id: 'gesundheit', muster: W('gesundheit', 'schlaf', 'geschlafen', 'recovery', `hrv${E}`, 'ruhepuls', `puls${E}`, 'training', `sport${E}`, 'routine', 'journal', `haut${E}`, 'juck', `schub${E}`, 'streak', 'sauber', 'rückfall', 'verlangen', 'vital', 'tagesform', 'dankbar', 'stimmung', 'energie', 'müde', 'trainingsplan', 'wettkampf', 'marathon', 'hyrox', 'taper', 'laufen gehen', 'war laufen', 'gehe laufen', 'lauftraining', 'joggen', 'gym'),
    werkzeuge: ['gesundheits_index', 'trainingsplan_lesen', 'trainingsplan_vorschlagen', 'setze_vitalwerte', 'hake_routine', 'journal_eintrag', 'haut_eintrag', 'streak_eintrag'] },
  { id: 'ernaehrung', muster: W('einkauf', `essen${E}`, 'ernährung', 'rezept', 'kochen', 'auf die liste', 'wir brauchen'),
    werkzeuge: ['einkauf_setzen'] },
  { id: 'kalender', muster: W('termin', 'kalender', `block${E}`, 'blöcke', 'einplan', `plane?n?${E}`, 'fokuszeit', 'zeitfenster', `uhr${E}`, 'übermorgen', 'nachmittag', 'vormittag', 'absag', 'einlad', 'meeting', 'treffen'),
    // 18.12.: Termine lesen und als Karte vorbereiten (anlegen · verschieben · absagen); Wörter absag, einlad, meeting, treffen dazu.
    werkzeuge: ['termin_vorbereiten', 'termine_lesen', 'plan_block'] },
  { id: 'aufgaben', muster: W('aufgabe', 'todo', 'to-do', 'erledig', 'projekt', 'unterlage', 'datei', 'dokument', 'überfällig', 'ueberfaellig', 'verschieb', 'priorit', 'zuweis', 'zuständig', 'was steht an', 'abhak', `hak${E}`),
    werkzeuge: ['aufgaben_lage', 'aufgabe_aendern', 'was_haengt', 'aufgabe_an_zoe', 'projekt_unterlagen', 'datei_lesen'] },
  { id: 'planung', muster: W('ziel', 'meilenstein', `fokus${E}`, `okr${E}`, 'quartal'),
    werkzeuge: ['setze_meilenstein', 'setze_fokus', 'setze_ziele'] },
  // 18.12.: das Gedächtnis (fakt_merken, frag_gedaechtnis) wohnt hier statt im Kern.
  { id: 'wissen', muster: W('notiz', `brain${E}`, 'vault', 'obsidian', 'protokoll', 'wissen', 'offene frage', 'merk', 'gedächtnis', 'gedaechtnis', 'erinner'),
    werkzeuge: ['suche_wissen', 'fakt_merken', 'frag_gedaechtnis', 'notiz_anlegen', 'notiz_ergaenzen'] },
  { id: 'inbox', muster: W('e-?mails?', `mails?${E}`, 'postfach', 'inbox', 'posteingang', 'nachricht', 'geschrieben', 'antwort', 'zurückschreib', 'zurueckschreib'),
    // 18.12.: Antwort als Entwurf per Satz (Karte im Stapel); Wörter antwort, zurückschreib dazu.
    werkzeuge: ['lies_postfach', 'mail_antwort_vorbereiten'] },
  // 10.10. (Fulfillment C3): Lieferung je Mandat — Fall, Onboarding, Wert-Konto, Dossier der Analyse.
  { id: 'fulfillment', muster: W('fulfillment', 'dossier', 'onboarding', 'wert-?konto', 'quick ?wins?', 'kick-?off', 'diagnose', 'lieferung', 'kund', 'mandat'),
    werkzeuge: ['fulfillment_lage', 'mandate_lage'] },
  // Unternehmen (13.12. Nacht, V3): Fristen, Pflichten, Verträge, Beschlüsse — Manni liest das Register selbst und fragt für das Schild den Head of Recht (`head_fragen`, immer dabei).
  { id: 'prozesse', muster: W('prozess', 'werkstatt', 'automation', 'ablauf', 'abläufe', 'workflow', `läufe?${E}`), werkzeuge: ['prozesse_lage', 'heads_lage'] },
  { id: 'business', muster: W('gesellschaft', 'holding', 'gründung', 'wem gehört', 'beteiligung', 'business', 'unternehmen', 'pflicht', 'fristen?', 'vertr(ag|äge)', 'beschluss', 'beschlüsse', 'satzung', 'compliance', 'handelsregister'),
    werkzeuge: ['business_index', 'gesellschaften_lesen'] },
  { id: 'bauplan', muster: W('bauplan', 'software', 'feature', 'funktion', 'fehler', `bug${E}`, 'kaputt', `idee${E}`, 'verbesser', 'nervt'),
    werkzeuge: ['bauplan_notieren'] },
  { id: 'agenten', muster: W('agent', `lauf${E}`, 'läufe', 'starte', 'recherch', `board${E}`, 'wochenlage', 'parallel', 'hintergrund', 'lage über alles', 'transkript', 'zielliste', 'prospect', 'outreach', 'öffne'),
    werkzeuge: ['run_agent', 'starte_auftraege', 'open_agent', 'heads_lage'] },
  // 18.12.: Vorgangs-Gedächtnis (ein früheres eigenes Gespräch nachlesen) und eigene Regeln in Worten (Karte zum Ja, lib/manni/vorgang-werkzeuge.ts).
  { id: 'vorgaenge', muster: W('frühere[snr]? gespräch', 'fruehere[snr]? gespraech', 'letztes mal', 'neulich', 'wie besprochen', 'schon besprochen', `regeln?${E}`, 'immer wenn', 'jedes ?mal,? wenn', 'sobald ein', 'wenn ein(e|er)? .{2,60} (ist|sind|liegt|bleibt|wird),? (dann )?(bereite|erinner|leg|schlag|mach|schreib)'),
    werkzeuge: ['fruehere_gespraeche', 'regel_anlegen'] },
];

export interface WahlEingabe {
  /** Die Nachricht dieses Zugs. */
  text: string;
  /** Die letzten Fragen des Gesprächs (Folgefragen wie „und für Juli?“ zielen auf denselben Bereich). */
  frueher?: readonly string[];
  /** Bezug aus „Manni fragen“ (Markttraktion) — der Vertrieb kommt dann zuerst, das passende Lese-Werkzeug vorneweg. */
  bezug?: { art: string } | null;
  /** Werkzeuge, die die Person überhaupt haben darf (KI-Schalter, Einwilligung, Haushalt) — nur daraus wird gewählt. */
  verfuegbar: ReadonlySet<string>;
  grenze?: number;
  /**
   * Die Frage nennt eine Firma oder Person aus der Markttraktion (Namen aus dem Bestand, vom Server erkannt — lib/manni/bereich-server.ts
   * `textNenntCrm`, 09.10. spät): der Vertrieb kommt dazu, damit Manni einen Fakt dort vorschlagen kann (crm_vorschlag) statt nur zu merken.
   */
  crmGenannt?: boolean;
  /** Die Nachricht trägt eine Datei aus der Aufgaben-Ablage (18.12., Dateien im Chat): `datei_lesen` kommt sicher mit — direkt nach dem Kern. */
  anhang?: boolean;
}

/** Bezug → das Werkzeug, mit dem Manni zuerst nachsieht (wie crmBezugHinweis). */
const BEZUG_WERKZEUG: Readonly<Record<string, string>> = {
  kontakt: 'kontakt_akte', firma: 'firma_akte', deal: 'pipeline', angebot: 'angebote_lage', mandat: 'mandate_lage', event: 'events_lage',
  markttraktion: 'kennzahlen', sales: 'sales_lage', marketing: 'marketing_lage', 'event-welt': 'events_lage', qualifizierung: 'qualifizierung_lage', stammdaten: 'stammdaten_lage',
};

/**
 * Nennt die Frage einen bestimmten Gegenstand des Vertriebs, rückt sein Lese-Werkzeug nach vorn (wie beim Bezug) — so ist „Wie stehen
 * die Angebote?“ nie ohne `angebote_lage`, auch wenn die Plätze knapp sind (13.12., Paket A1).
 */
const VERTRIEB_VORNE: readonly { muster: RegExp; werkzeug: string }[] = [
  { muster: W('angebot'), werkzeug: 'angebote_lage' },
  // 18.12. („Mach ein Angebot für … über …“): der Weg zum Entwurf als Karte steht dann sicher mit im Zug (Produkte löst crm_vorschlag selbst auf).
  { muster: W('angebot'), werkzeug: 'crm_vorschlag' },
  { muster: W('firm'), werkzeug: 'firma_akte' },
  { muster: W('mandat'), werkzeug: 'mandate_lage' },
  { muster: W('qualifizier', `sql${E}`, `mql${E}`), werkzeug: 'qualifizierung_lage' },
  { muster: W('power ?hour', 'anruf', 'telefon', 'wen soll'), werkzeug: 'sales_lage' },
];

/** Welche Bereiche ein Zug trifft — in der Reihenfolge, in der sie im Text vorkommen (die aktuelle Frage vor den früheren). */
export function bereicheFuer(text: string, frueher: readonly string[] = [], bezug?: { art: string } | null): string[] {
  const raus: string[] = [];
  if (bezug) raus.push(bezug.art === 'marketing' ? 'marketing' : bezug.art === 'event' || bezug.art === 'event-welt' ? 'event' : bezug.art === 'stammdaten' ? 'crm-pflege' : 'vertrieb');
  for (const t of [text, ...frueher.slice(-2).reverse()]) {
    const treffer = MANNI_BEREICHE.map(b => ({ id: b.id, i: t.search(b.muster) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i);
    for (const x of treffer) if (!raus.includes(x.id)) raus.push(x.id);
  }
  return raus;
}

/** Die Werkzeuge dieses Zugs: Kern, dann die Bereiche reihum — höchstens `grenze` (20) Fachwerkzeuge, dazu die der Bühne; nur Verfügbares, ohne Doppelte. */
export function manniWerkzeugWahl(e: WahlEingabe): { namen: string[]; bereiche: string[] } {
  const grenze = Math.min(e.grenze ?? MANNI_GRENZE, MANNI_GRENZE);
  const namen: string[] = [];
  const nimm = (n: string) => { if (namen.length < grenze && e.verfuegbar.has(n) && !namen.includes(n)) namen.push(n); };
  for (const k of MANNI_KERN) nimm(k);
  if (e.anhang) nimm('datei_lesen');
  const getroffen = bereicheFuer(e.text, e.frueher ?? [], e.bezug);
  const bereiche = e.crmGenannt && !getroffen.includes('vertrieb') ? [...getroffen, 'vertrieb'] : getroffen;
  const listen = bereiche.map(id => {
    const b = MANNI_BEREICHE.find(x => x.id === id)!;
    // Vorne: das Lese-Werkzeug des Bezugs; nennt die Frage einen Eintrag der Markttraktion, danach crm_vorschlag (der Weg „dort festhalten“).
    const genannt = id === 'vertrieb' ? VERTRIEB_VORNE.filter(v => [e.text, ...(e.frueher ?? []).slice(-1)].some(t => v.muster.test(t))).map(v => v.werkzeug) : [];
    const vorne = id === 'vertrieb' ? [...(e.bezug ? [BEZUG_WERKZEUG[e.bezug.art]] : []), ...(e.crmGenannt ? ['crm_vorschlag'] : []), ...genannt].filter(Boolean) : [];
    return Array.from(new Set([...vorne, ...b.werkzeuge])).filter(n => e.verfuegbar.has(n) && !namen.includes(n));
  });
  // Reihum: jeder getroffene Bereich bekommt erst sein wichtigstes Werkzeug, dann das zweite … (so verdrängt kein Bereich die anderen).
  for (let i = 0; namen.length < grenze && listen.some(l => l.length > i); i++) for (const l of listen) if (l[i]) nimm(l[i]);
  for (const b of MANNI_BUEHNE) if (e.verfuegbar.has(b) && !namen.includes(b)) namen.push(b);
  return { namen, bereiche };
}

/** Alle Werkzeuge, die Manni überhaupt direkt bekommen kann (Kern + alle Bereiche) — für den Wächter „über einen Head erreichbar“. */
export const MANNI_DIREKT: ReadonlySet<string> = new Set([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
