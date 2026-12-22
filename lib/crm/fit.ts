// ─── CRM — Fit A/B/C eines Leads nach einem Gespräch und die Nachfass-Strecke je Fit (22.12., Kundengewinnung Paket 2.2) ─────────────────────────
// Wunsch des Inhabers: Sprachnachricht nach jedem Termin → „wegsortiert in Listen oder Segmente, die gehen dann automatisiert wieder in Follow-up-Sessions
// je nach Fit des Leads“. Diese Datei RECHNET nur (kein Bestand, kein Modell, keine Namen):
//   · `fitAus` — Fit A/B/C aus den Kernfragen der Qualifizierung (dieselben Kennungen wie `KRITERIEN` in lib/crm/leads.ts: schmerz = Bedarf, entscheider,
//     budget, zeitpunkt) plus „passt“ (das Feld `fit` des Leads), ICP-Stufe der Firma und Temperatur. Gespeichert wird das Ergebnis NUR als `Kontakt.prio`
//     (vorhandenes Feld) — und nur über die Karte „So sortiere ich ein“ (lib/manni/crm-vorschlag.ts Art `einsortieren`).
//   · `FIT_SEGMENTE` — Standard-Segmente „Fit A“, „Fit B“, „Fit C · Pflege“ (Kriterium `prio`), angelegt nur, wenn die Instanz kein Segment mit genau diesem
//     Kriterium bzw. Namen hat (`fitSegmentFehlt`).
//   · `nachfassPlan` — die Strecke je Fit als Daten; die Abstände sind Einstellungen der Instanz (lib/crm/stellschrauben.ts: fitAAnrufWerktage,
//     fitBMailWerktage, fitBAnrufTage, fitCMailTage). Gesendet wird nur über die vorhandene Follow-up-Regel (dokumentierte Ausnahme) bzw. als Follow-up am Kontakt.

export type FitStufe = 'A' | 'B' | 'C';
export type FitAntwort = 'ja' | 'nein' | 'unklar';
/** Kernfragen — Kennungen wie `Kriterien` der Leads (schmerz · entscheider · budget · zeitpunkt) und `Lead.fit` (passt). */
export type FitKriterium = 'schmerz' | 'entscheider' | 'budget' | 'zeitpunkt' | 'fit';
export type FitSignale = Partial<Record<FitKriterium, FitAntwort>> & { /** Bis wann soll es gelöst sein — in Monaten ab heute (nur wenn genannt). */ zeitpunktMonate?: number };

/** Die Kernfragen als Daten (Anzeige, Prompt, Begründung). */
export const FIT_KRITERIEN: readonly { id: FitKriterium; name: string; frage: string }[] = [
  { id: 'schmerz', name: 'Bedarf', frage: 'Gibt es einen konkreten Bedarf bzw. ein Problem, das gelöst werden soll?' },
  { id: 'entscheider', name: 'Entscheider/Zugang', frage: 'Spricht die Person selbst über die Entscheidung bzw. haben wir Zugang zur Entscheidung?' },
  { id: 'budget', name: 'Budget', frage: 'Gibt es einen Rahmen bzw. die Bereitschaft, einen zu schaffen?' },
  { id: 'zeitpunkt', name: 'Zeitpunkt', frage: 'Soll es zeitnah losgehen (bis wann)?' },
  { id: 'fit', name: 'Passung', frage: 'Passt das Gegenüber zu unserem Angebot (Größe, Branche, Thema)?' },
];

/** Die Regel als Daten — A braucht Bedarf + Entscheider/Zugang + Zeitpunkt innerhalb dieser Monate. */
export const FIT_REGEL = { aMonate: 3 } as const;

export interface FitErgebnis { stufe: FitStufe; grund: string; /** Mindestens eine Kernfrage war beantwortet (ja/nein). */ belastbar: boolean }

const ANTWORTEN: ReadonlySet<string> = new Set(['ja', 'nein', 'unklar']);
/** Signale säubern (rein): nur bekannte Kennungen und Antworten, Monate 0–60 ganzzahlig. */
export function fitSignaleSaeubern(roh: unknown): FitSignale {
  const r = (roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {}) as Record<string, unknown>;
  const s: FitSignale = {};
  for (const k of FIT_KRITERIEN) if (typeof r[k.id] === 'string' && ANTWORTEN.has(r[k.id] as string)) s[k.id] = r[k.id] as FitAntwort;
  const m = Number(r.zeitpunktMonate);
  if (r.zeitpunktMonate !== undefined && r.zeitpunktMonate !== null && Number.isFinite(m) && m >= 0 && m <= 60) s.zeitpunktMonate = Math.round(m);
  return s;
}

const name = (id: FitKriterium) => FIT_KRITERIEN.find(k => k.id === id)!.name;

/**
 * Fit aus den Kernfragen (rein). Vorgabe des Inhabers:
 *   C = kein Bedarf ODER passt nicht ODER ICP-Stufe der Firma C;
 *   A = Bedarf ja + Entscheider/Zugang ja + Zeitpunkt ja (genannt ≤ `FIT_REGEL.aMonate` Monate bzw. ohne Monatsangabe „zeitnah“);
 *   sonst B. Die ICP-Stufe A hebt einen B mit Bedarf + Entscheider (Zeitpunkt nicht „nein“) auf A; eine kalte Temperatur ohne ein einziges „ja“ → C.
 */
export function fitAus(s: FitSignale, o: { icpStufe?: string | null; temperatur?: string | null } = {}): FitErgebnis {
  const belastbar = FIT_KRITERIEN.some(k => s[k.id] === 'ja' || s[k.id] === 'nein');
  const ja = FIT_KRITERIEN.filter(k => s[k.id] === 'ja').map(k => k.name);
  const nein = FIT_KRITERIEN.filter(k => s[k.id] === 'nein').map(k => k.name);
  const offen = FIT_KRITERIEN.filter(k => !s[k.id] || s[k.id] === 'unklar').map(k => k.name);
  const teile = (extra: string) => [ja.length && `ja: ${ja.join(', ')}`, nein.length && `nein: ${nein.join(', ')}`, offen.length && `offen: ${offen.join(', ')}`, extra].filter(Boolean).join(' · ');
  if (s.schmerz === 'nein') return { stufe: 'C', grund: teile(`${name('schmerz')} fehlt`), belastbar };
  if (s.fit === 'nein') return { stufe: 'C', grund: teile('passt nicht zum Angebot'), belastbar };
  if (o.icpStufe === 'C') return { stufe: 'C', grund: teile('ICP-Stufe der Firma C'), belastbar };
  const zeitOk = s.zeitpunkt === 'ja' && (s.zeitpunktMonate === undefined || s.zeitpunktMonate <= FIT_REGEL.aMonate);
  if (s.schmerz === 'ja' && s.entscheider === 'ja' && zeitOk) return { stufe: 'A', grund: teile(`Start innerhalb von ${FIT_REGEL.aMonate} Monaten`), belastbar };
  if (o.icpStufe === 'A' && s.schmerz === 'ja' && s.entscheider === 'ja' && s.zeitpunkt !== 'nein') return { stufe: 'A', grund: teile('ICP-Stufe der Firma A'), belastbar };
  if (o.temperatur === 'kalt' && !ja.length) return { stufe: 'C', grund: teile('kalt und noch kein „ja“'), belastbar };
  const fehlt = [s.schmerz !== 'ja' && name('schmerz'), s.entscheider !== 'ja' && name('entscheider'), !zeitOk && `${name('zeitpunkt')} ≤ ${FIT_REGEL.aMonate} Monate`].filter(Boolean);
  return { stufe: 'B', grund: teile(fehlt.length ? `für A fehlt: ${fehlt.join(', ')}` : ''), belastbar };
}

// ── Standard-Segmente ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const FIT_SEGMENTE: Readonly<Record<FitStufe, { name: string; kriterien: { prio: string[] } }>> = {
  A: { name: 'Fit A', kriterien: { prio: ['A'] } },
  B: { name: 'Fit B', kriterien: { prio: ['B'] } },
  C: { name: 'Fit C · Pflege', kriterien: { prio: ['C'] } },
};

interface SegmentKurz { id: string; name: string; kriterien?: { prio?: readonly string[] } & Record<string, unknown>; archiviertAm?: string; geloeschtAm?: string }
const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Das Segment der Instanz für diesen Fit (rein): genau das Kriterium `prio = [stufe]` bzw. derselbe Name — nur aktive. */
export function fitSegment(segmente: readonly SegmentKurz[], stufe: FitStufe): SegmentKurz | undefined {
  const aktiv = segmente.filter(x => x && !x.archiviertAm && !x.geloeschtAm);
  return aktiv.find(x => { const p = x.kriterien?.prio; return Array.isArray(p) && p.length === 1 && p[0] === stufe; })
    ?? aktiv.find(x => norm(x.name) === norm(FIT_SEGMENTE[stufe].name));
}
export const fitSegmentFehlt = (segmente: readonly SegmentKurz[], stufe: FitStufe): boolean => !fitSegment(segmente, stufe);

// ── Nachfass-Strecke je Fit ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface FitStreckenWerte { fitAAnrufWerktage: number; fitBMailWerktage: number; fitBAnrufTage: number; fitCMailTage: number }
export interface NachfassSchritt { art: 'anruf' | 'mail'; tag: string; /** Wie der Abstand gemeint ist (für die Karte). */ wie: string }
export interface NachfassPlan { stufe: FitStufe; schritte: NachfassSchritt[]; /** C: in das Pflege-Segment. */ pflege: boolean }

/**
 * Die Strecke (rein): A = Anruf nach `fitAAnrufWerktage` Werktagen · B = Mail nach `fitBMailWerktage` Werktagen, dann Anruf `fitBAnrufTage` Tage nach der
 * Mail · C = Segment „Pflege“ + Mail nach `fitCMailTage` Tagen. `werktagePlus` und `tagePlus` kommen herein (kein Import — rein und testbar).
 */
export function nachfassPlan(stufe: FitStufe, heute: string, w: FitStreckenWerte, f: { werktagePlus: (t: string, n: number) => string; tagePlus: (t: string, n: number) => string }): NachfassPlan {
  if (stufe === 'A') return { stufe, pflege: false, schritte: [{ art: 'anruf', tag: f.werktagePlus(heute, w.fitAAnrufWerktage), wie: `Anruf in ${w.fitAAnrufWerktage} Werktagen` }] };
  if (stufe === 'B') {
    const mail = f.werktagePlus(heute, w.fitBMailWerktage);
    return { stufe, pflege: false, schritte: [{ art: 'mail', tag: mail, wie: `Mail nach ${w.fitBMailWerktage} Werktagen` }, { art: 'anruf', tag: f.tagePlus(mail, w.fitBAnrufTage), wie: `Anruf ${w.fitBAnrufTage} Tage nach der Mail` }] };
  }
  return { stufe, pflege: true, schritte: [{ art: 'mail', tag: f.tagePlus(heute, w.fitCMailTage), wie: `Mail nach ${w.fitCMailTage} Tagen` }] };
}

/** Tage zwischen zwei Tagen (YYYY-MM-DD, rein) — für die Stufen der Follow-up-Regel (sie rechnet in Tagen ab dem Anker). */
export function tageZwischen(von: string, bis: string): number {
  return Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 86_400_000);
}

/**
 * Text der Nachfass-Mail aus der Vorlage (rein, ohne Platzhalter, ohne Preise): nur Anrede, ein neutraler Satz je Fit, Gruß mit dem Vornamen der
 * auslösenden Person. Ein Mail-Entwurf aus dem Gespräch ersetzt ihn bei B (dann steht dort das Besprochene).
 */
export function nachfassVorlage(stufe: FitStufe, o: { anrede: 'Sie' | 'Du'; absender: string }): { betreff: string; text: string } {
  const du = o.anrede === 'Du';
  const gruss = `Viele Grüße${o.absender ? `\n${o.absender}` : ''}`;
  if (stufe === 'C') return {
    betreff: 'Kurz nachgefragt',
    text: `${du ? 'Hallo' : 'Guten Tag'},\n\n${du ? 'unser Gespräch ist jetzt eine Weile her — ich wollte mich kurz melden und fragen, ob sich bei dir etwas getan hat.' : 'unser Gespräch ist jetzt eine Weile her — ich wollte mich kurz melden und fragen, ob sich bei Ihnen etwas getan hat.'} ${du ? 'Wenn das Thema wieder aktuell ist, melde dich gern.' : 'Wenn das Thema wieder aktuell ist, melden Sie sich gern.'}\n\n${gruss}`,
  };
  return {
    betreff: 'Unser Gespräch — nächste Schritte',
    text: `${du ? 'Hallo' : 'Guten Tag'},\n\n${du ? 'danke noch einmal für das Gespräch. Ich wollte nachfassen, wie es bei dir weitergeht und ob du noch Fragen hast.' : 'danke noch einmal für das Gespräch. Ich wollte nachfassen, wie es bei Ihnen weitergeht und ob Sie noch Fragen haben.'} ${du ? 'Passt dir ein kurzer Austausch in den nächsten Tagen?' : 'Passt Ihnen ein kurzer Austausch in den nächsten Tagen?'}\n\n${gruss}`,
  };
}
