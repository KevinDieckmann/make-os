// ─── Manni schreibt ins Brain: Aufträge für Claude und Lernsätze (19.12.) ────────────────────────────────────────────────────────────
// Inhaber 19.12.: „… auch z. B. Aufgaben für Claude hier lokal als Notiz ins Obsidian packen können, damit wir von der Seite zuarbeiten können“ und
// „er soll sauber sein eigenes Brain aufbauen, sich selber verbessern“.
//   claude_auftrag   VORSCHLAG. Ein Wunsch, den nur Programmieren löst → EINE Karte im Freigabe-Stapel (Regel „Vorlage zuerst“: fertig ausgefüllt,
//                    nicht vorher fragen). Erst das Ja (`fuehreAus` mit `erzwingen` setzt `kontext.freigegebenVon` — nie die Eingabe des Modells) hängt
//                    einen datierten Block an die Notiz `Claude_Auftraege` (lib/manni/vault.ts `haengeAnListe`, derselbe Anhänge-Weg wie notiz_ergaenzen).
//   lernsatz_merken  VORSCHLAG. Ein Satz „Künftig: …“ → Karte; nach dem Ja an `Manni_Lernen`. Die jüngsten Lernsätze des Bereichs liest kimmi in den
//                    FLÜCHTIGEN Teil des Auftrags (`lernsaetze`, gekapselt als Daten). Von selbst schlägt Manni einen Lernsatz vor, wenn eine seiner
//                    Antworten einen Daumen runter MIT Grund bekommt (`lernsatzVorschlagen`, aufgerufen aus /api/agenten/faden `bewerten`) — per
//                    Regel aus dem Grund, ohne Modell.
// Der Bereich steht NIE in der Eingabe (das Schema kennt kein solches Feld): an der Karte setzt ihn `lege` aus dem Gespräch, beim Ja kommt er über
// `kontext.bereich` (= Bereich der Karte, von `fuehreAus`).
// Beide Notizen sind `scope: intern` (der Haushalt und die Entwicklung lesen sie). Deshalb gilt für BEIDE Bereiche: keine persönlichen Daten —
// keine Gesundheitsangaben, keine Adressen, keine IBAN (`privatFund`, beim Vorschlagen UND beim Ja). Der Bereich (Privat/Business) steht am Block;
// ein Lernsatz aus Privat erscheint nie in einem Business-Gespräch und umgekehrt (`lernsaetzeAus`). Wächter: tests/manni-brain-auftraege.test.ts.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, erfolg, fehlschlag } from '@/lib/werkzeuge/vertrag';

export const CLAUDE_WERKZEUG = 'claude_auftrag';
export const LERNEN_WERKZEUG = 'lernsatz_merken';
/** 22.12. (MANNI_5X_PLAN A6): kurze Notiz für Claude → Vorschlag in `_inbox/` mit `fuer: claude` · Wochen-Rückblick lesen. */
export const CLAUDE_NOTIZ_WERKZEUG = 'claude_notiz';
export const WOCHE_WERKZEUG = 'manni_woche';
/** 23.12.: „Wie war mein Tag?“ — Tagesbilanz des Bereichs (lib/manni/tagesbericht-server.ts), auch vor 17 Uhr, nur Zahlen und Titel eigener Einträge. */
export const TAGESBILANZ_WERKZEUG = 'tagesbilanz_lesen';
/** 23.12.: die eigenen aktiven Buchungsseiten mit Link — damit Manni in einen Mail-Entwurf „Termin buchen“ setzen kann (nur lesen, nie Buchungen). */
export const BUCHUNGSLINKS_WERKZEUG = 'buchungslinks_lesen';
export const CLAUDE_NOTIZ_GRENZEN = { titel: 100, text: 1500 } as const;
const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';

export const AUFTRAG_GRENZEN = { titel: 120, was: 2000, warum: 1000, wo: 300, fertig: 600 } as const;
export const LERNSATZ_GRENZEN = { min: 10, max: 300 } as const;
export const PRIORITAETEN = ['hoch', 'mittel', 'niedrig'] as const;
export type Prioritaet = typeof PRIORITAETEN[number];
type Bereich = 'privat' | 'business';

// ── Regeln (rein) ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Persönliche Daten, die in einer gemeinsamen Notiz (scope intern) nichts verloren haben: Gesundheit (Art. 9), E-Mail-Adressen, IBAN, Telefonnummern.
 * Leere Liste = sauber. Grob mit Absicht: ein Auftrag beschreibt Software, ein Lernsatz das Verhalten von Manni — beides braucht keine dieser Angaben.
 */
export function privatFund(text: string): string[] {
  const f: string[] = [];
  if (/diagnos|krankheit|erkrank|therapie|medikament|befund|blutwert|psych|schwanger|arztbrief|krankenhaus|bandsch[e]ib|depress|psor[i]asis|schub\b|ruhepuls|\bhrv\b/i.test(text)) f.push('Gesundheitsangaben');
  if (/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i.test(text)) f.push('E-Mail-Adresse');
  if (/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,}/.test(text)) f.push('IBAN');
  if (/(?:\+|\b00)\d[\d\s/-]{7,}\d|\b0\d{2,4}[\s/-]?\d{4,}/.test(text)) f.push('Telefonnummer');
  return f;
}

const zeile = (v: unknown) => String(v ?? '').replace(/\r/g, '').trim();
/** Keine Überschriften im Wert — sonst bräche ein Block den nächsten an (der Leser trennt an „## “). */
const ohneUeberschrift = (s: string) => s.replace(/^\s*#+\s*/gm, '');

export interface ClaudeAuftrag { titel: string; was: string; warum: string; wo: string; fertig: string; prioritaet: Prioritaet }

/** Eingabe prüfen — nie still kürzen: über der Grenze ein Satz. */
export function auftragPruefen(i: Record<string, unknown>): { ok: true; a: ClaudeAuftrag } | { ok: false; fehler: string } {
  const a: ClaudeAuftrag = {
    titel: zeile(i.titel).replace(/\s+/g, ' '), was: zeile(i.was), warum: zeile(i.warum), wo: zeile(i.wo), fertig: zeile(i.fertig),
    prioritaet: (PRIORITAETEN as readonly string[]).includes(String(i.prioritaet)) ? i.prioritaet as Prioritaet : 'mittel',
  };
  if (!a.titel || !a.was || !a.fertig) return { ok: false, fehler: 'Titel, Was und Fertig-Kriterium sind Pflicht.' };
  for (const k of Object.keys(AUFTRAG_GRENZEN) as (keyof typeof AUFTRAG_GRENZEN)[]) {
    if (a[k].length > AUFTRAG_GRENZEN[k]) return { ok: false, fehler: `„${k}“ ist zu lang (${a[k].length} Zeichen, höchstens ${AUFTRAG_GRENZEN[k]}) — bitte kürzer fassen.` };
  }
  const funde = privatFund([a.titel, a.was, a.warum, a.wo, a.fertig].join('\n'));
  if (funde.length) return { ok: false, fehler: `Ein Auftrag für die Entwicklung beschreibt Software, nie persönliche Daten — gefunden: ${funde.join(', ')}. Bitte ohne diese Angaben formulieren.` };
  return { ok: true, a };
}

/** Der Block in der Notiz (Markdown). Status beginnt immer „offen“. */
export function auftragText(a: ClaudeAuftrag, bereich: Bereich | null): string {
  return [
    `**Bereich:** ${bereich === 'privat' ? 'Privat' : bereich === 'business' ? 'Business' : 'offen'} · **Priorität:** ${a.prioritaet} · **Status:** offen`,
    `**Was:** ${ohneUeberschrift(a.was)}`,
    a.warum ? `**Warum:** ${ohneUeberschrift(a.warum)}` : '',
    a.wo ? `**Wo im System:** ${ohneUeberschrift(a.wo)}` : '',
    `**Fertig, wenn:** ${ohneUeberschrift(a.fertig)}`,
  ].filter(Boolean).join('\n');
}

/** Ein Lernsatz in fester Form: „Künftig: …“, eine Zeile. */
export function lernsatzPruefen(roh: unknown): { ok: true; satz: string } | { ok: false; fehler: string } {
  let s = zeile(roh).replace(/\s+/g, ' ').replace(/[<>]/g, ' ').trim();
  if (s && !/^künftig\b/i.test(s)) s = `Künftig: ${s}`;
  if (s.length < LERNSATZ_GRENZEN.min) return { ok: false, fehler: 'Der Lernsatz ist leer oder zu kurz.' };
  if (s.length > LERNSATZ_GRENZEN.max) return { ok: false, fehler: `Der Lernsatz ist zu lang (${s.length} Zeichen, höchstens ${LERNSATZ_GRENZEN.max}) — ein Satz genügt.` };
  const funde = privatFund(s);
  if (funde.length) return { ok: false, fehler: `Ein Lernsatz beschreibt dein Verhalten, nie persönliche Daten — gefunden: ${funde.join(', ')}.` };
  return { ok: true, satz: s };
}

/** Lernsatz je Grund des Daumens (lib/manni/antwort-gruende.ts) — feste Sätze, kein Modell. Kennungen wie dort. */
export const LERNSATZ_JE_GRUND: Readonly<Record<string, string>> = {
  'a-falsch': 'vor einer Aussage im Bestand oder im Brain nachsehen und die Quelle nennen — nicht aus dem Gedächtnis antworten.',
  'a-beleg': 'jede Zahl mit ihrer Quelle nennen (Werkzeug oder Notiz); ohne Beleg keine Zahl.',
  'a-unvollstaendig': 'vor dem Antworten prüfen, ob jeder Teil der Frage beantwortet ist, und Fehlendes offen nennen.',
  'a-thema': 'zuerst genau die gestellte Frage beantworten; Zusätzliches nur kurz danach.',
  'a-nicht-getan': 'nur „erledigt“ sagen, wenn ein Werkzeug es bestätigt hat — sonst sagen, was als Karte wartet oder was fehlt.',
  'a-lang': 'kürzer antworten — Antwort zuerst, höchstens drei Sätze, Einzelheiten auf Nachfrage.',
};

/**
 * Rein: der Lernsatz zu einem Daumen runter. Im Business darf das Thema der Frage (die eigenen Worte der Person, ≤ 60 Zeichen) davorstehen — nur,
 * wenn es keine persönlichen Daten trägt; in Privat nie (dort bleibt der Satz allgemein). Ohne bekannten Grund: null.
 */
export function lernsatzAusGrund(grund: string, frage: string | null | undefined, bereich: Bereich): string | null {
  const kern = LERNSATZ_JE_GRUND[grund];
  if (!kern) return null;
  let thema = bereich === 'business' ? zeile(frage).replace(/\s+/g, ' ').replace(/[<>„“"]/g, '') : '';
  if (thema.length > 60) { const s = thema.slice(0, 60); const i = s.lastIndexOf(' '); thema = `${(i > 30 ? s.slice(0, i) : s).trimEnd()} …`; }
  if (thema && privatFund(thema).length) thema = '';
  return thema ? `Künftig bei Fragen wie „${thema}“: ${kern}` : `Künftig: ${kern}`;
}

const bereichVon = (k?: WerkzeugKontext): Bereich | null => k?.sicht ?? k?.bereich ?? null;

// ── claude_auftrag ──────────────────────────────────────────────────────────────────────────────────────────────────────

async function claudeAuftrag(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const p = auftragPruefen(input);
  if (!p.ok) return fehlschlag('eingabe', `Nicht ausgeführt: ${p.fehler}`);
  const bereich = bereichVon(kontext);
  if (!kontext?.freigegebenVon) {
    const { lege } = await import('./stapel');
    const fremd = kontext?.zoe?.fremdGelesen === true;
    const v = await lege({
      werkzeug: CLAUDE_WERKZEUG, gruppe: 'wissen', titel: `${fremd ? 'Prüfen · ' : ''}Auftrag für Claude notieren`,
      nachher: `„${p.a.titel}“ (Priorität ${p.a.prioritaet}) — wird an die Notiz ${'Claude_Auftraege'} im Brain angehängt. Fertig, wenn: ${p.a.fertig}`,
      eingabe: { titel: p.a.titel, was: p.a.was, ...(p.a.warum ? { warum: p.a.warum } : {}), ...(p.a.wo ? { wo: p.a.wo } : {}), fertig: p.a.fertig, prioritaet: p.a.prioritaet },
      person, quelle: 'gespraech', rechte: 'intern', ...(fremd ? { fremdGelesen: true as const } : {}),
    }, { gespraech: bereich });
    return brauchtFreigabe(`VORGESCHLAGEN, NOCH NICHT NOTIERT — Auftrag für Claude „${p.a.titel}“. Karte ${v.id} wartet im Freigabe-Stapel; nach dem Ja steht er in der Notiz Claude_Auftraege im Brain, und die Entwicklung arbeitet ihn von dort ab. Sag das knapp — behaupte NICHT, er sei schon notiert oder gebaut.`, v.id);
  }
  const { haengeAnListe, CLAUDE_AUFTRAEGE } = await import('./vault');
  const r = await haengeAnListe(CLAUDE_AUFTRAEGE, auftragText(p.a, bereich), { titel: p.a.titel, person });
  return r.ok ? erfolg(`Auftrag für Claude notiert: ${r.pfad} — Status „offen“.`) : fehlschlag('intern', `Nicht notiert: ${r.fehler}`);
}

// ── lernsatz_merken ─────────────────────────────────────────────────────────────────────────────────────────────────────

async function lernsatzMerken(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const p = lernsatzPruefen(input.satz);
  if (!p.ok) return fehlschlag('eingabe', `Nicht ausgeführt: ${p.fehler}`);
  const bereich = bereichVon(kontext);
  if (!kontext?.freigegebenVon) {
    const { lege } = await import('./stapel');
    const v = await lege({
      werkzeug: LERNEN_WERKZEUG, gruppe: 'wissen', titel: 'Lernsatz merken', nachher: p.satz,
      eingabe: { satz: p.satz }, person, quelle: 'gespraech', rechte: 'intern',
      ...(kontext?.zoe?.fremdGelesen ? { fremdGelesen: true as const } : {}),
    }, { gespraech: bereich });
    return brauchtFreigabe(`VORGESCHLAGEN — Lernsatz „${p.satz}“. Karte ${v.id} wartet im Freigabe-Stapel; nach dem Ja gilt er in künftigen Gesprächen dieses Bereichs.`, v.id);
  }
  if (!bereich) return fehlschlag('eingabe', 'Nicht ausgeführt: Ein Lernsatz braucht seinen Bereich (Privat oder Business).');
  const { haengeAnListe, MANNI_LERNEN, lernTitel } = await import('./vault');
  const r = await haengeAnListe(MANNI_LERNEN, p.satz, { titel: lernTitel(bereich), person });
  return r.ok ? erfolg(`Lernsatz gemerkt (${bereich === 'business' ? 'Business' : 'Privat'}): ${p.satz}`) : fehlschlag('intern', `Nicht gemerkt: ${r.fehler}`);
}

/**
 * Nach einem Daumen runter MIT Grund an einer Antwort von Manni: EINE Karte „Lernsatz merken“ (feste Kennung je Nachricht — ein zweiter Daumen legt
 * nichts doppelt). Wirft nie; ohne bekannten Grund nichts. `frage` = die eigene Frage der Person vor der Antwort (nur im Business als Thema).
 */
export async function lernsatzVorschlagen(o: { person: string; grund: string; bereich: Bereich; frage?: string | null; fadenId: string; nachrichtId: string }): Promise<string | null> {
  try {
    const satz = lernsatzAusGrund(o.grund, o.frage, o.bereich);
    if (!satz) return null;
    const { lege } = await import('./stapel');
    const v = await lege({
      werkzeug: LERNEN_WERKZEUG, gruppe: 'wissen', titel: 'Lernsatz merken', nachher: satz, anlass: 'Aus deiner Bewertung einer Antwort.',
      eingabe: { satz }, person: o.person, quelle: 'lauf', rechte: 'intern', einmalig: `lernen:${o.fadenId}:${o.nachrichtId}`,
    }, { gespraech: o.bereich });
    return v.id;
  } catch { return null; }
}

// ── claude_notiz · manni_woche (22.12., MANNI_5X_PLAN A6 „Eigenes Gedächtnis“) ─────────────────────────────────────────────────
// „Schreib Claude auf, dass …“ → EIN Vorschlag in `_inbox/` (lib/brain/inbox.ts `vorschlagAblegen`, Kopf `fuer: claude`, Vertraulichkeit gemeinsam) —
// kein Wissen und kein Auftrag, bis ein Mensch ihn in Brain › Vorschläge annimmt; Code wird NIE ausgeführt. Rechteklasse `intern`: nach fremdem Text
// im Gespräch legt die Hülle ihn erst als Karte ab (Ja → dann der Vorschlag, mit Vermerk). Persönliche Daten (`privatFund`) → Absage.
// Der strukturierte Weg mit Fertig-Kriterium bleibt `claude_auftrag` (Karte → Claude_Auftraege).

/** Eingabe der Notiz für Claude prüfen (rein) — nie still kürzen. */
export function claudeNotizPruefen(i: Record<string, unknown>): { ok: true; titel: string; text: string } | { ok: false; fehler: string } {
  const text = zeile(i.text);
  let titel = zeile(i.titel).replace(/\s+/g, ' ');
  if (text.length < 5) return { ok: false, fehler: 'Die Notiz ist leer oder zu kurz.' };
  if (text.length > CLAUDE_NOTIZ_GRENZEN.text) return { ok: false, fehler: `Die Notiz ist zu lang (${text.length} Zeichen, höchstens ${CLAUDE_NOTIZ_GRENZEN.text}) — bitte kürzer fassen oder claude_auftrag nehmen.` };
  if (titel.length > CLAUDE_NOTIZ_GRENZEN.titel) return { ok: false, fehler: `Der Titel ist zu lang (höchstens ${CLAUDE_NOTIZ_GRENZEN.titel} Zeichen).` };
  if (!titel) { const s = text.replace(/\s+/g, ' '); titel = s.length > 60 ? `${s.slice(0, 60).replace(/\s+\S*$/, '')} …` : s; }
  const funde = privatFund(`${titel}\n${text}`);
  if (funde.length) return { ok: false, fehler: `Eine Notiz für Claude beschreibt Software, nie persönliche Daten — gefunden: ${funde.join(', ')}. Bitte ohne diese Angaben formulieren.` };
  return { ok: true, titel: `Für Claude: ${ohneUeberschrift(titel)}`.slice(0, 120), text: ohneUeberschrift(text) };
}

async function claudeNotiz(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const p = claudeNotizPruefen(input);
  if (!p.ok) return fehlschlag('eingabe', `Nicht ausgeführt: ${p.fehler}`);
  const bereich = bereichVon(kontext);
  const fremd = kontext?.vorschlagFremd === true || kontext?.zoe?.fremdGelesen === true;
  const text = [
    p.text, '',
    `**Bereich:** ${bereich === 'privat' ? 'Privat' : bereich === 'business' ? 'Business' : 'offen'} · **Von:** ${person} über Manni`,
    ...(fremd ? ['**Achtung:** entstanden nach fremdem Text im Gespräch — vor dem Umsetzen prüfen.'] : []),
    '_Notiz für die Zusammenarbeit an der Software. Nichts davon wird automatisch ausgeführt._',
  ].join('\n');
  const { vorschlagAblegen } = await import('@/lib/brain/inbox');
  const r = await vorschlagAblegen({
    titel: p.titel, text, ziel: 'neu', zielOrdner: '10. Lage/Claude', fuer: 'claude', vertraulichkeit: 'gemeinsam', erstelltVon: 'zoe',
    begruendung: 'Notiz aus dem Gespräch mit Manni — für die Entwicklung (Claude).', quelle: 'Manni-Gespräch',
  });
  if (!r.ok) return fehlschlag('intern', `Nicht abgelegt: ${r.fehler ?? 'unbekannt'}`);
  return erfolg(r.schonDa
    ? `Diese Notiz für Claude liegt heute schon in Brain › Vorschläge (${r.id}) — nicht doppelt abgelegt.`
    : `Notiz für Claude als VORSCHLAG abgelegt (${r.id}) — sie steht in Brain › Vorschläge und gilt erst, wenn ihr sie annehmt. Ausgeführt wird nichts.`);
}

async function manniWoche(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichVon(kontext);
  if (!bereich) return fehlschlag('eingabe', 'Nicht ausgeführt: Der Rückblick gilt je Bereich — erst Privat oder Business wählen.');
  const teil = input.teil === 'rueckblick' || input.teil === 'gelernt' ? input.teil : 'beides';
  const { manniWocheText } = await import('./lernen-woche-server');
  const t = await manniWocheText(person, bereich, teil);
  return t ? erfolg(t) : fehlschlag('rechte', 'Nicht ausgeführt: Dieser Bereich ist für dein Konto nicht freigegeben.');
}

/** Die Tagesbilanz als Text fürs Gespräch (rein): Satz, je Block die Zeilen mit Zahl und Weg. Nie still als vollständig — „mindestens“ bleibt stehen. */
export function tagesbilanzText(b: { satz: string; bloecke: readonly { art: string; zeilen: readonly { anzahl: number; wort: string; href: string; zeit?: string; mindestens?: boolean; zahlen?: readonly { wort: string; anzahl: number }[] }[]; weitere?: number }[] }): string {
  const NAME: Record<string, string> = { erledigt: 'Heute erledigt', offen: 'Noch offen', morgen: 'Morgen' };
  const z: string[] = [b.satz];
  for (const bl of b.bloecke) {
    if (!bl.zeilen.length) continue;
    z.push('', `${NAME[bl.art] ?? bl.art}:`);
    for (const r of bl.zeilen) {
      const zahl = bl.art === 'morgen' ? (r.zeit ? `${r.zeit} ` : '') : `${r.mindestens ? 'mindestens ' : ''}${r.anzahl} `;
      const extra = r.zahlen?.length ? ` (${r.zahlen.map(x => `${x.anzahl} ${x.wort}`).join(', ')})` : '';
      z.push(`- ${zahl}${r.wort}${extra} → ${r.href}`);
    }
    if (bl.weitere) z.push(`- und ${bl.weitere} weitere`);
  }
  return z.join('\n');
}

async function tagesbilanzWerkzeug(_input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichVon(kontext);
  if (!bereich) return fehlschlag('eingabe', 'Nicht ausgeführt: Die Tagesbilanz gilt je Bereich — erst Privat oder Business wählen.');
  const { tagesbilanzLesen } = await import('./tagesbericht-server');
  const b = await tagesbilanzLesen(person, bereich, new Date(), { immer: true });
  return erfolg(tagesbilanzText(b));
}

/**
 * Die eigenen aktiven Seiten einer Person als Zeilen (rein). Nur Titel, Dauer und Link — nie Buchungen, Gäste oder Ort.
 * 23.12. (Prüfung): nur Seiten des Bereichs (`bereichVon` = Bereich des Zielkalenders); ohne öffentliche Adresse KEIN Link (ein relativer Pfad wäre in
 * einer Mail an Dritte tot) — dann `null`, der Aufrufer sagt es.
 */
export function buchungslinkZeilen(
  seiten: readonly { slug: string; titel: string; dauerMin: number; person: string; aktiv: boolean; zielKalender?: string }[],
  person: string, adresse: string | null, bereich?: 'privat' | 'business', bereichVon?: (kalender: string) => 'privat' | 'business',
): string[] | null {
  if (!adresse) return null;
  return seiten
    .filter(x => x.aktiv && x.person === person && (!bereich || !bereichVon || bereichVon(x.zielKalender ?? '') === bereich))
    .map(x => `- ${x.titel} (${x.dauerMin} Min.): ${adresse}/buchen/${x.slug}`);
}

async function buchungslinksWerkzeug(_input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const bereich = bereichVon(kontext) ?? undefined;
  const [{ ladeBuchungBestand }, { aussenAdresse }, { spaceVonKalender }, einst] = await Promise.all([
    import('@/lib/kalender/buchung-speicher'), import('@/lib/innen'), import('@/lib/kalender/space'),
    import('@/lib/kalender/einstellungen').then(m => m.ladeEinstellungen()).catch(() => null),
  ]);
  const z = buchungslinkZeilen((await ladeBuchungBestand()).seiten, person, aussenAdresse(), bereich ?? undefined, k => spaceVonKalender(einst, k));
  if (z === null) return erfolg('Die öffentliche Adresse dieser Instanz ist nicht eingerichtet — ein Buchungslink würde beim Empfänger nicht funktionieren. Setz keinen Link in den Entwurf und sag das der Person.');
  if (!z.length) return erfolg('Du hast in diesem Bereich keine aktive Buchungsseite. Anlegen im Kalender unter „Automationen & Head“ › Buchungsseiten.');
  return erfolg(['Deine aktiven Buchungsseiten (Link kann in einen Mail-Entwurf):', ...z].join('\n'));
}

// ── Verdrahtung (Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────────────────────────────────

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

export const BRAIN_AUFTRAG_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  // Gruppe „wissen“ (Bereich beide): der Bereich kommt aus der Sicht bzw. dem Gespräch und steht an Karte und Block.
  [CLAUDE_WERKZEUG]: { gruppe: 'wissen', lauf: claudeAuftrag },
  [LERNEN_WERKZEUG]: { gruppe: 'wissen', lauf: lernsatzMerken },
  // 22.12. (A6): Notiz für Claude (Vorschlag in _inbox/) · Wochen-Rückblick (nur lesen, nur Zahlen).
  [CLAUDE_NOTIZ_WERKZEUG]: { gruppe: 'wissen', lauf: claudeNotiz },
  [WOCHE_WERKZEUG]: { gruppe: 'wissen', lauf: manniWoche },
  // 23.12.: Tagesbilanz (nur lesen) — Gruppe „aufgaben“, weil sie aus Aufgaben, Abläufen und (Business) Kartei-Aktivitäten zählt.
  [TAGESBILANZ_WERKZEUG]: { gruppe: 'aufgaben', lauf: tagesbilanzWerkzeug },
  [BUCHUNGSLINKS_WERKZEUG]: { gruppe: 'kalender', lauf: buchungslinksWerkzeug },
};

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const BRAIN_AUFTRAG_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  // Frei, weil es im Gespräch NUR eine Karte in den Stapel legt (wie regel_anlegen) — geschrieben wird erst auf das Ja.
  [CLAUDE_WERKZEUG]: { gruppe: 'wissen', risiko: 'frei', vorschau: async i => ({ titel: 'Auftrag für Claude notieren', nachher: `„${kurz(i.titel, 100)}“ — ${kurz(i.was, 160)}` }) },
  [LERNEN_WERKZEUG]: { gruppe: 'wissen', risiko: 'frei', vorschau: async i => ({ titel: 'Lernsatz merken', nachher: kurz(i.satz, 200) }) },
  // 22.12. (A6): frei — legt nur einen VORSCHLAG in _inbox/ (wirkt erst nach dem Annehmen im Brain); nach fremdem Text macht die Hülle eine Karte daraus.
  [CLAUDE_NOTIZ_WERKZEUG]: { gruppe: 'wissen', risiko: 'frei', vorschau: async i => ({ titel: 'Notiz für Claude vorschlagen', nachher: kurz(i.text, 200) }) },
  [WOCHE_WERKZEUG]: { gruppe: 'wissen', risiko: 'frei', vorschau: async i => ({ titel: 'Wochen-Rückblick lesen', nachher: i.teil === 'gelernt' ? 'Was ich gelernt habe' : 'Was ich gemacht habe' }) },
  [TAGESBILANZ_WERKZEUG]: { gruppe: 'aufgaben', risiko: 'frei', vorschau: async () => ({ titel: 'Tagesbilanz lesen', nachher: 'Erledigt · offen · morgen' }) },
  [BUCHUNGSLINKS_WERKZEUG]: { gruppe: 'kalender', risiko: 'frei', vorschau: async () => ({ titel: 'Buchungslinks lesen', nachher: 'Eigene aktive Buchungsseiten' }) },
};

export const BRAIN_AUFTRAG_WERKZEUG_DEFS = [
  {
    name: CLAUDE_WERKZEUG,
    description: 'Notiert einen AUFTRAG FÜR DIE ENTWICKLUNG (Claude) im Brain, wenn ein Wunsch der Person nur durch Programmieren lösbar ist — eine Funktion fehlt, ein Fehler in der Software, etwas, das du (noch) nicht kannst. Bereite ihn gleich fertig vor (Vorlage zuerst), statt nur zu sagen „das kann ich nicht“: Titel, Was, Warum, Wo im System, Fertig-Kriterium, Priorität. Es legt nur eine Karte zum Ja; nach dem Ja steht der Auftrag mit Status „offen“ in der Notiz Claude_Auftraege. Beschreibe Software, nie persönliche Daten (keine Gesundheit, keine Adressen, keine Namen Dritter).',
    input_schema: {
      type: 'object',
      properties: {
        titel: { type: 'string', minLength: 3, maxLength: AUFTRAG_GRENZEN.titel, description: 'Kurzer Titel des Auftrags' },
        was: { type: 'string', minLength: 3, maxLength: AUFTRAG_GRENZEN.was, description: 'Was gebaut oder geändert werden soll, konkret' },
        warum: { type: 'string', maxLength: AUFTRAG_GRENZEN.warum, description: 'Warum — der Nutzen für die Person' },
        wo: { type: 'string', maxLength: AUFTRAG_GRENZEN.wo, description: 'Wo im System (Bereich, Seite, Ablauf), soweit bekannt' },
        fertig: { type: 'string', minLength: 3, maxLength: AUFTRAG_GRENZEN.fertig, description: 'Fertig-Kriterium: woran man erkennt, dass es geht' },
        prioritaet: { type: 'string', enum: [...PRIORITAETEN], description: 'hoch · mittel · niedrig (Vorgabe mittel)' },
      },
      required: ['titel', 'was', 'fertig'],
      additionalProperties: false,
    },
  },
  {
    name: LERNEN_WERKZEUG,
    description: 'Schlägt EINEN Lernsatz für dein eigenes Verhalten vor („Künftig: …“), wenn die Person dich korrigiert („mach das nie wieder so“, „antworte kürzer“, „frag nicht erst“). Es legt nur eine Karte; nach dem Ja gilt der Satz in künftigen Gesprächen dieses Bereichs. Ein Satz über dein Verhalten — keine Fakten über Personen oder Firmen (dafür fakt_merken bzw. crm_vorschlag), nie persönliche Daten.',
    input_schema: {
      type: 'object',
      properties: { satz: { type: 'string', minLength: LERNSATZ_GRENZEN.min, maxLength: LERNSATZ_GRENZEN.max, description: 'Ein Satz, beginnend mit „Künftig:“' } },
      required: ['satz'],
      additionalProperties: false,
    },
  },
  {
    name: CLAUDE_NOTIZ_WERKZEUG,
    description: 'Legt eine kurze NOTIZ FÜR CLAUDE (die Entwicklung der Software) als Vorschlag ins Brain (Brain › Vorschläge, gekennzeichnet „für Claude“) — für „Schreib Claude auf, dass …“, „Notiz für Claude: …“. Ein bis drei Sätze in den Worten der Person; nichts wird ausgeführt, die Notiz gilt erst, wenn ein Mensch sie annimmt. Für einen ausgearbeiteten Auftrag mit Fertig-Kriterium nimm claude_auftrag. Nie persönliche Daten (keine Gesundheit, Adressen, Telefonnummern, IBAN).',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', minLength: 5, maxLength: CLAUDE_NOTIZ_GRENZEN.text, description: 'Die Notiz, so wie die Person sie gesagt hat' },
        titel: { type: 'string', maxLength: CLAUDE_NOTIZ_GRENZEN.titel, description: 'Kurzer Titel (optional — sonst der Anfang der Notiz)' },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: WOCHE_WERKZEUG,
    description: 'Liest den WOCHEN-RÜCKBLICK von Manni im aktuellen Bereich (letzte 7 Tage): Hintergrund-Läufe, entschiedene Karten (freigegeben · abgelehnt · fehlgeschlagen), Daumen, „Warum?“-Klicks, neue Merksätze — und was Manni daraus lernt (häufigste Ablehngründe, Hinweise). Nur Zahlen. Für „Was hast du diese Woche gemacht?“ (teil rueckblick), „Was hast du gelernt?“ (teil gelernt). Nur lesen.',
    input_schema: {
      type: 'object',
      properties: { teil: { type: 'string', enum: ['rueckblick', 'gelernt', 'beides'], description: 'Was zeigen (Vorgabe beides)' } },
      required: [],
      additionalProperties: false,
    },
  },  {
    name: TAGESBILANZ_WERKZEUG,
    description: 'Liest die TAGESBILANZ im aktuellen Bereich: heute erledigt (Aufgaben, Abläufe, im Business auch Kontakte/Anrufe/Mails), noch offen (überfällig, Freigaben, Nachbereitung) und morgen (Fälligkeiten). Für „Wie war mein Tag?“, „Was habe ich heute geschafft?“, „Was ist heute noch offen?“, „Tagesabschluss“. Nur lesen, auch vor 17 Uhr.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  {
    name: BUCHUNGSLINKS_WERKZEUG,
    description: 'Liest DEINE aktiven Buchungsseiten mit Link (Titel, Dauer, Adresse /buchen/…). Nimm es, wenn eine Mail oder Nachricht einen Link zum Termin-Buchen tragen soll („schick ihm meinen Buchungslink“, „mit Link zum Termin“) — setz den Link dann in den Entwurf. Nur lesen.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
];
