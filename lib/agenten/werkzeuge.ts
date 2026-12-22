// ─── Agenten-Bereich: Werkzeuge der Heads und Mitarbeiter (09.10., Paket 1 „Kern“; AGENTEN_KONZEPT.md C3/C5, ARCHITEKTUR.md R1–R5) ─
// Welche Werkzeuge ein Agent angeboten bekommt — die SCHNITTMENGE aus
//   (1) der Liste im Katalog (Head; Mitarbeiter: seine ∩ die des Heads, für den er arbeitet — auch bei Aushilfe über `auchFuer`),
//   (2) den KI-Schaltern der Person (ausgeschaltete Bereiche gar nicht anbieten — lib/datenschutz/ki-werkzeuge.ts),
//   (3) der Einwilligung (Gesundheit nur mit (a)+(b)) und den aktiven Kategorien des Heads,
// dazu die Agenten-Werkzeuge (`HEAD_WERKZEUGE` bzw. `MITARBEITER_WERKZEUGE` + Brett/Rat für Mitarbeiter). Die Stufe (frei/Freigabe)
// kommt IMMER aus dem Manni-Register; im Agenten-Bereich wirkt jedes schreibende Werkzeug nur als Vorschlag (Antwort 10: „Aufgaben/
// Termine/Entwürfe nur als Vorschlag“) — ausgeführt wird über `fuehreAus` (lib/manni/ausfuehren.ts), die EINE Stelle zur Wirkung.
//
// Die Beschreibungen der Register-Werkzeuge stehen seit Paket 4a (09.10.) an EINER Stelle: lib/manni/werkzeug-defs.ts — dieselbe, die das
// Manni-Gespräch liest (keine Kopie mehr). Hier wird daraus nur die Fassung für den Agenten-Bereich abgeleitet (`agentenDef`): Felder, die
// der Bereich des Heads festlegt, fallen weg (space, wer, einheit, person), Gesellschaften nur aus dem Business, und schreibende Werkzeuge
// sagen, dass sie hier nur Vorschläge sind. Werkzeuge ohne eigenen Bereich (Postfach, Arbeitssuche) sind auf den Bereich des Heads
// beschränkt (`eingabeImBereich`, `BEREICHS_LESER`).

import { TEAM } from '@/lib/crm/team-liste';
import { gruppeVon } from '@/lib/manni/register';
import { BEREICH_IN_EINGABE } from '@/lib/manni/bereich';
import { WERKZEUGE, FINANZPLAN_ALTWEG_WERKZEUGE } from '@/lib/manni/werkzeuge';
import { werkzeugDefs, type WerkzeugDef } from '@/lib/manni/werkzeug-defs';
import { LESEND } from '@/lib/manni/gespraech-schutz';
import { kategorieVonWerkzeug, werkzeugSperre } from '@/lib/datenschutz/ki-werkzeuge';
import { istBereich, type KiSchalter } from '@/lib/datenschutz/ki-einstellungen';
import { BUSINESS_GESELLSCHAFTEN, finanzOrtName } from '@/lib/einheiten';
import { HEAD_WERKZEUGE, MITARBEITER_WERKZEUGE, GRENZEN, type HeadDef, type KiKategorie, type Mitarbeiter } from './typen';
import { fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

export type { WerkzeugDef };

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required });
const S = (description: string) => ({ type: 'string', description });
const VORSCHLAG = 'Im Agenten-Bereich wirkt das nur als VORSCHLAG im Freigabe-Stapel — ein Mensch übernimmt per Klick.';
const firmen = () => BUSINESS_GESELLSCHAFTEN.map(g => `${g} = ${finanzOrtName(g)}`).join(', ');

/** Felder, die im Agenten-Bereich der Head festlegt (`eingabeImBereich`) — sie stehen dort gar nicht erst im Schema. */
const FEST_IM_BEREICH: Readonly<Record<string, readonly string[]>> = { create_task: ['wer', 'space', 'einheit'], setze_fokus: ['space'], gesundheits_index: ['person'], meine_aufgaben: ['space'], projekt_unterlagen: ['space'], datei_lesen: ['space'] };
/** Werkzeuge mit einer Gesellschaft — im Agenten-Bereich nur die Business-Gesellschaften (die Selbstständigkeit gehört zu Privat). */
// 09.10. (Funde Abdeckung #3): auch `erfasse_zahlung` — und die Ausführung prüft es serverseitig (`businessFirmaAus`), das Schema allein reicht nie.
const MIT_FIRMA = new Set(['erfasse_planposten', 'setze_kontostand', 'erfasse_rechnung', 'erfasse_zahlung']);
const ZUSATZ: Readonly<Record<string, string>> = {
  lies_postfach: 'Im Agenten-Bereich: nur die Postfächer im Bereich dieses Heads.',
  suche_arbeit: 'Im Agenten-Bereich: nur Bestände im Bereich dieses Heads.',
  meine_aufgaben: 'Im Agenten-Bereich: nur Aufgaben im Bereich dieses Heads.',
  projekt_unterlagen: 'Im Agenten-Bereich: nur Projekte und Aufgaben im Bereich dieses Heads.',
  datei_lesen: 'Im Agenten-Bereich: nur Dateien im Bereich dieses Heads.',
  gesundheits_index: 'Im Agenten-Bereich: nur die eigenen Werte der Person — Wellness, keine Diagnose.',
};

/** Die Fassung einer Beschreibung für Heads und Mitarbeiter — abgeleitet aus der einen Quelle, nie abgeschrieben. */
export function agentenDef(d: WerkzeugDef): WerkzeugDef {
  const schema = JSON.parse(JSON.stringify(d.input_schema)) as { properties?: Record<string, unknown>; required?: string[] };
  const props = { ...(schema.properties ?? {}) };
  for (const f of FEST_IM_BEREICH[d.name] ?? []) delete props[f];
  if (MIT_FIRMA.has(d.name)) props.firma = { type: 'string', enum: [...BUSINESS_GESELLSCHAFTEN], description: `Business-Gesellschaft: ${firmen()}` };
  const required = (schema.required ?? []).filter(r => r in props);
  const text = [d.description, ZUSATZ[d.name] ?? '', LESEND.has(d.name) ? '' : VORSCHLAG].filter(Boolean).join(' ');
  return { name: d.name, description: text, input_schema: { ...schema, properties: props, required } };
}

/**
 * Alle Beschreibungen der Register-Werkzeuge, die ein Agent bekommen kann — abgeleitet aus lib/manni/werkzeug-defs.ts. Eine FUNKTION (14.10.):
 * die Enums der Zuständigen hängen am Team der Instanz (zur Laufzeit aus den Konten gesetzt) — neu gerechnet, sobald sich das Team ändert.
 */
let registerZwischen: { schluessel: string; defs: ReadonlyMap<string, WerkzeugDef> } | null = null;
export function registerDefs(): ReadonlyMap<string, WerkzeugDef> {
  const schluessel = TEAM.map(t => t.id).join(',');
  if (registerZwischen?.schluessel === schluessel) return registerZwischen.defs;
  const defs: ReadonlyMap<string, WerkzeugDef> = new Map(Array.from(werkzeugDefs().values()).map(d => [d.name, agentenDef(d)]));
  registerZwischen = { schluessel, defs };
  return defs;
}

// ── Agenten-Werkzeuge (nur im Agenten-Bereich, nie im Manni-Register) ─────────────────────────────────────────────────────

/** Werkzeuge der Mitarbeiter über `MITARBEITER_WERKZEUGE` hinaus: Brett, Hilfe über den Head, Rat beim starken Modell, Fach-Agent. */
export const MITARBEITER_ZUSATZ = ['brett_eintragen', 'hilfe_anfragen', 'rat_holen', 'fach_agent'] as const;
/** Head: Antworten auf offene Fragen im Brett (vermitteln). */
export const HEAD_ZUSATZ = ['brett_antworten'] as const;
export const AGENTEN_WERKZEUG_NAMEN: ReadonlySet<string> = new Set([...HEAD_WERKZEUGE, ...MITARBEITER_WERKZEUGE, ...MITARBEITER_ZUSATZ, ...HEAD_ZUSATZ]);

// Grenzen im Schema (V3, Werkzeug-Verträge): dieselben, die der Handler prüft (`GRENZEN.auftragZeichen`) — die Hülle lehnt darüber mit Satz ab.
const L = (description: string, maxLength: number) => ({ type: 'string', minLength: 1, maxLength, description });
const AUFTRAG_SCHEMA = obj({
  ziel: L('Ein Satz: was am Ende da sein soll', GRENZEN.auftragZeichen),
  format: L('Wie das Ergebnis aussieht (z. B. „drei Entwürfe mit Anlass“)', GRENZEN.auftragZeichen),
  grenzen: L('Was NICHT getan wird (z. B. „nichts senden, nur Vorschläge, keine privaten Daten“)', GRENZEN.auftragZeichen),
  quellen: L('Welche Daten/Werkzeuge der Mitarbeiter nutzen soll', GRENZEN.auftragZeichen),
}, ['ziel', 'format', 'grenzen', 'quellen']);

export function agentenDefs(o: { mitarbeiter: readonly Pick<Mitarbeiter, 'id' | 'name' | 'rolle'>[]; headWerkzeuge: readonly string[] }): Record<string, WerkzeugDef> {
  return {
    an_mitarbeiter: { name: 'an_mitarbeiter', description: `Gibt einen Auftrag an einen deiner Mitarbeiter: ein neuer Thread entsteht, der Mitarbeiter arbeitet im Hintergrund und berichtet hierher zurück („Bericht aus Thread …“). Nur, wenn es sich lohnt: eine Frage beantwortest du selbst, Recherche/Entwurf = 1 Mitarbeiter, eine Kampagne höchstens 3. Mehr als ${2} Mitarbeiter in einem Zug brauchen eine Plan-Freigabe per Klick. Für eine offene Hilfe-Frage im Arbeitsstand: hilfe_fuer = Kennung der Frage.`,
      input_schema: obj({ mitarbeiter: { type: 'string', enum: o.mitarbeiter.map(m => m.id), description: o.mitarbeiter.map(m => `${m.id} = ${m.name}: ${m.rolle}`).join(' · ') }, auftrag: AUFTRAG_SCHEMA, hilfe_fuer: S('Optional: Kennung einer offenen Frage im Arbeitsstand (der Mitarbeiter liefert nur Funde)') }, ['mitarbeiter', 'auftrag']) },
    skill_laden: { name: 'skill_laden', description: 'Lädt die Anleitung eines Skills (Name aus der Liste SKILLS) — erst dann kennst du die Schritte.', input_schema: obj({ skill: S('Kennung des Skills') }, ['skill']) },
    merksatz_vorschlagen: { name: 'merksatz_vorschlagen', description: 'Ein kurzer Merksatz („so machen wir das“). ebene „persoenlich“: nur für diese Person, du legst ihn selbst ab (sichtbar und löschbar) — nur ohne fremden Text im Thread. ebene „haushalt“: gilt für alle, geht als Vorschlag in den Stapel (Klick). Nie Namen, Adressen oder Daten Dritter.',
      input_schema: obj({ text: L(`Höchstens ${GRENZEN.merksatzZeichen} Zeichen`, GRENZEN.merksatzZeichen), ebene: { type: 'string', enum: ['persoenlich', 'haushalt'] } }, ['text', 'ebene']) },
    skill_vorschlagen: { name: 'skill_vorschlagen', description: 'Schlägt einen neuen Skill (wiederverwendbare Anleitung) vor — er geht in den Stapel und wird erst nach Klick und Testlauf aktiv.',
      // Weitere Felder eines Skills (Auslöser, Eingabe-Felder, Beispiele, Stufe …) nimmt die Werkstatt an und prüft den GANZEN Entwurf selbst (`skillPruefen`,
      // jede Abweichung mit Satz) — deshalb hier offen (`additionalProperties`), die Pflichtfelder und Typen prüft trotzdem schon die Hülle (V3).
      input_schema: { ...obj({ name: S('kebab-case, höchstens 64 Zeichen'), beschreibung: S('Was und wann, dritte Person'), anleitung: S('Schritte'), werkzeuge: { type: 'array', items: { type: 'string', enum: [...o.headWerkzeuge] } }, tests: { type: 'array', items: obj({ eingabe: S(''), erwartet: { type: 'array', items: { type: 'string' } } }, ['eingabe', 'erwartet']) } }, ['name', 'beschreibung', 'anleitung']), additionalProperties: true } },
    mitarbeiter_vorschlagen: { name: 'mitarbeiter_vorschlagen', description: 'Schlägt einen neuen Mitarbeiter vor — er geht in den Stapel und ist erst nach Klick da.',
      // Wie beim Skill: den ganzen Entwurf prüft die Werkstatt (`mitarbeiterPruefen`) — weitere Felder (Stufe, Fach-Agent …) offen.
      input_schema: { ...obj({ name: S('Name'), rolle: S('Ein Satz'), anleitung: S('Wie er arbeitet'), werkzeuge: { type: 'array', items: { type: 'string', enum: [...o.headWerkzeuge] } } }, ['name', 'rolle']), additionalProperties: true } },
    brett_antworten: { name: 'brett_antworten', description: 'Beantwortet eine offene Frage eines Mitarbeiters im Arbeitsstand — sein Lauf setzt danach fort.', input_schema: obj({ frage_id: S('Kennung der Frage'), antwort: S('Die Antwort') }, ['frage_id', 'antwort']) },
    brett_eintragen: { name: 'brett_eintragen', description: 'Trägt einen Fund (mit Beleg) oder eine Entscheidung in den gemeinsamen Arbeitsstand des Auftrags ein.', input_schema: obj({ art: { type: 'string', enum: ['fund', 'entscheidung'] }, text: S('Kurz, mit Beleg') }, ['art', 'text']) },
    hilfe_anfragen: { name: 'hilfe_anfragen', description: 'Fragt deinen Head um Hilfe (höchstens einmal je Lauf). Dein Lauf endet danach mit „wartet“ und setzt fort, sobald die Antwort im Arbeitsstand steht. Nur wenn du ohne die Antwort nicht weiterkommst.', input_schema: obj({ frage: S('Was du brauchst'), warum: L('Wofür', 500), wer: S('Optional: welcher Mitarbeiter helfen könnte') }, ['frage', 'warum']) },
    rat_holen: { name: 'rat_holen', description: 'Fragt ein stärkeres Modell um Rat (höchstens zweimal je Lauf) — es liest den bisherigen Verlauf und antwortet nur mit Text.', input_schema: obj({ frage: S('Wobei du unsicher bist') }, ['frage']) },
    fach_agent: { name: 'fach_agent', description: 'Führt deinen Fach-Agenten aus und liefert sein Ergebnis (Daten).', input_schema: obj({ auftrag: { type: 'string', maxLength: GRENZEN.auftragZeichen, description: 'Konkreter Auftrag' } }) },
  };
}

// ── Fach-Agenten (`fach_agent`) nach Bereich ────────────────────────────────────────────────────────────────────────────

/**
 * Fach-Agenten (lib/manni/agenten.ts), deren Ergebnis NUR Business-Daten bzw. nur den Auftrag trägt — nur sie laufen unter einem Business-Head
 * (Gegenprüfung 09.10.). `okr` liest das ganze Brain (auch private Ziele), `inbox` die Lage ALLER Postfächer, `task` auch Aufgaben aus
 * Privat-Projekten — ihr Ergebnis stünde sonst in einem Business-Thread, den man teilen kann („Sicht X bekommt nichts aus Y“). Privat-Heads
 * gehören einer Person (bzw. den vollen Mitgliedern) und dürfen jeden Fach-Agenten ihres Katalogs nutzen.
 */
export const FACH_AGENTEN_BUSINESS: ReadonlySet<string> = new Set(['board', 'controlling', 'crm', 'prospect', 'prospecting', 'research', 'content', 'outreach', 'meeting']);
/** Darf ein Mitarbeiter mit diesem Fach-Agenten ihn unter einem Head dieses Bereichs ausführen? Rein. */
export const fachAgentErlaubt = (agentId: string | undefined | null, bereich: 'privat' | 'business'): boolean =>
  !!agentId && (bereich !== 'business' || FACH_AGENTEN_BUSINESS.has(agentId));

/**
 * Manni `run_agent` in einer Sicht (Prüf-Funde 11.10.) — dieselbe Regel wie unter einem Head, dazu die alten Business-Heads als Fach-Agenten
 * (`head-sales` …, nur Markttraktion): in Business nur Fach-Agenten ohne private Daten (`FACH_AGENTEN_BUSINESS`; nicht die Ernährung, nicht die
 * Tagesform, nicht die Lage ALLER Postfächer, nicht der Head of Finance mit dem Haushalt); in Privat keine reinen Business-Agenten
 * (`NUR_BUSINESS_AGENTEN`). Ohne Sicht alles (wie bisher). Rein.
 */
export const NUR_BUSINESS_AGENTEN: ReadonlySet<string> = new Set(['board', 'controlling', 'finanzchef', 'crm', 'outreach', 'prospect', 'prospecting', 'content', 'head-sales', 'head-marketing', 'head-event']);
const HEAD_FACH_AGENTEN: ReadonlySet<string> = new Set(['head-sales', 'head-marketing', 'head-event']);
export const fachAgentInSicht = (agentId: string, sicht: 'privat' | 'business' | null | undefined): boolean =>
  !sicht || (sicht === 'business' ? FACH_AGENTEN_BUSINESS.has(agentId) || HEAD_FACH_AGENTEN.has(agentId) : !NUR_BUSINESS_AGENTEN.has(agentId));

// ── Angebot: die Schnittmenge ───────────────────────────────────────────────────────────────────────────────────────────

/** Die Kategorien eines Heads, die gerade an die KI dürfen: Bereiche nach den Schaltern, Gesundheit nur mit (b), Web nur mit Web-Suche. */
export function aktiveKategorien(kats: readonly KiKategorie[], s: KiSchalter, gesundheitKi: boolean): KiKategorie[] {
  return kats.filter(k => k === 'gesundheit' ? gesundheitKi : istBereich(k) ? s.bereiche[k] : k === 'web' ? s.websuche : true);
}

export interface Angebot { tools: WerkzeugDef[]; register: Set<string>; agenten: Set<string> }

/**
 * Was ein Agent angeboten bekommt. `liste` = Katalog-Werkzeuge (Head) bzw. Mitarbeiter ∩ Head. Ein Register-Werkzeug fällt weg,
 * wenn seine Kategorie nicht zu den aktiven des Heads gehört oder der KI-Schalter/die Einwilligung es sperrt.
 */
export function werkzeugAngebot(o: {
  art: 'head' | 'mitarbeiter';
  liste: readonly string[];
  kategorien: readonly KiKategorie[];
  schalter: KiSchalter;
  gesundheitKi: boolean;
  head: HeadDef;
  mitarbeiter: readonly Pick<Mitarbeiter, 'id' | 'name' | 'rolle'>[];
  /** Mitarbeiter-Thread mit Brett (Auftrag des Heads) — sonst kein Brett, keine Hilfe. */
  brett: boolean;
  /** Helfer-Thread: keine Hilfe-Anfrage (R3), nur lesende Register-Werkzeuge (R4). */
  helfer: boolean;
  /** Nur lesende Register-Werkzeuge, KEINE Agenten-Werkzeuge (Manni fragt den Head, `head_fragen` — keine Delegation, keine Vorschläge). */
  nurLesen?: boolean;
  /** Head-Thread mit offenen Fragen im Brett. */
  offeneFragen: boolean;
  agentId?: string;
  stufe?: string;
  lesend: ReadonlySet<string>;
  /**
   * Privater Finanzzugang des Kontos (`KontoSicht.privatFinanzen`, 09.10. Funde Abdeckung #1): ohne ihn fallen die Werkzeuge auf den
   * Finanzbeständen `finanzplan`/`liquiplan` weg (Routen-Klasse `finanz-privat`) — ein Konto „nur Business“ könnte den Vorschlag im Stapel
   * ohnehin nicht freigeben. Fehlt die Angabe (Tests, Katalog-Prüfung), gilt die Liste ungefiltert.
   */
  privatFinanzen?: boolean;
}): Angebot {
  const register = new Set<string>();
  for (const w of o.liste) {
    if (!WERKZEUGE[w] || !registerDefs().has(w)) continue;
    if ((o.helfer || o.nurLesen) && !o.lesend.has(w)) continue;
    if (o.nurLesen && w === 'crm_vorschlag') continue; // legt in den Stapel — eine Frage legt nichts an
    if (o.privatFinanzen === false && FINANZPLAN_ALTWEG_WERKZEUGE.has(w)) continue;
    const k = kategorieVonWerkzeug(w, gruppeVon(w));
    if (k && !o.kategorien.includes(k)) continue;
    if (werkzeugSperre(k, o.schalter, o.gesundheitKi)) continue;
    register.add(w);
  }
  const agenten = new Set<string>();
  if (o.nurLesen) { /* keine Agenten-Werkzeuge */ } else if (o.art === 'head') {
    for (const w of HEAD_WERKZEUGE) agenten.add(w);
    if (!o.mitarbeiter.length) agenten.delete('an_mitarbeiter');
    if (o.offeneFragen) agenten.add('brett_antworten');
  } else {
    for (const w of MITARBEITER_WERKZEUGE) agenten.add(w);
    if (o.brett) { agenten.add('brett_eintragen'); if (!o.helfer) agenten.add('hilfe_anfragen'); }
    if (o.stufe === 'schnell') agenten.add('rat_holen');
    if (fachAgentErlaubt(o.agentId, o.head.bereich)) agenten.add('fach_agent');
  }
  const defs = agentenDefs({ mitarbeiter: o.mitarbeiter, headWerkzeuge: o.head.werkzeuge });
  const tools = [...Array.from(register).map(n => registerDefs().get(n)!), ...Array.from(agenten).map(n => defs[n]).filter(Boolean)];
  return { tools, register, agenten };
}

/** Werkzeuge eines Mitarbeiters für einen Head: seine ∩ die des Heads (geteilte Mitarbeiter immer die Schnittmenge). */
export const mitarbeiterListe = (m: Pick<Mitarbeiter, 'werkzeuge'>, head: HeadDef): string[] => m.werkzeuge.filter(w => head.werkzeuge.includes(w));

// ── Bereich ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Eingaben auf den Bereich des Heads festlegen (Werkzeuge ohne eigenen Bereich): Aufgaben und Fokus im Bereich des Heads,
 * Aufgaben nur für die Person selbst (keine Zuweisung an andere aus dem Agenten-Bereich), Gesundheit nur eigene Werte.
 */
export function eingabeImBereich(name: string, input: Record<string, unknown>, head: HeadDef): Record<string, unknown> {
  const e = { ...input };
  if (name === 'create_task') { e.space = head.bereich; delete e.wer; if (head.bereich === 'privat') delete e.einheit; }
  if (name === 'setze_fokus') e.space = head.bereich;
  if (name === 'gesundheits_index') delete e.person;
  // Feinschliff 09.10.: Aufgaben-Leser ohne eigenen Bereich — wie `lies_postfach`/`suche_arbeit` nur im Bereich des Heads (z. B. Operations nur
  // Business). Das Werkzeug filtert serverseitig über `space`; was das Modell dort angibt, gilt nicht.
  if (BEREICH_IN_EINGABE.has(name)) e.space = head.bereich;
  return e;
}

/** Lesende Werkzeuge, die den Bereich als Eingabe `space` nehmen (der Kern setzt ihn fest auf den des Heads) — EINE Liste mit Manni (lib/manni/bereich.ts). */
export { BEREICH_IN_EINGABE };

/** Lesende Werkzeuge, die der Kern selbst auf den Bereich beschränkt (statt des Manni-Lesers über alle Bereiche). */
export const BEREICHS_LESER = new Set(['lies_postfach', 'suche_arbeit']);

/** Postfächer der Person nur im Bereich des Heads (Inbox 2 filtert serverseitig über `imBereich`). */
export async function postfachImBereich(person: string, bereich: 'privat' | 'business', input: Record<string, unknown>): Promise<WerkzeugRueckgabe> {
  const { stromFuer } = await import('@/lib/inbox/strom-server');
  const [{ lageText }, { tokenSchwaerzen }] = await Promise.all([import('@/lib/inbox/manni-sicht'), import('@/lib/fulfillment/kunde/token')]);
  const s = await stromFuer(person, { space: bereich });
  if (!s.postfaecher.length) return `Im Bereich ${bereich === 'business' ? 'Business' : 'Privat'} ist kein Postfach verbunden.`;
  const suche = String(input.suche ?? '').trim().slice(0, 60).toLowerCase();
  const anzahl = Math.min(20, Math.max(1, Number(input.anzahl) || (suche ? 5 : 20)));
  // 22.12. (A1): Personen mit eingeschränkter Verarbeitung (Art. 18) nie an das Modell — Anzeige nur in der Inbox selbst.
  const liste = s.gespraeche
    .filter(g => g.fach !== 'geblockt' && g.zuordnung?.sperre !== 'eingeschraenkt' && (suche ? `${g.betreff} ${g.ausschnitt} ${g.gegenueber.email} ${g.gegenueber.name ?? ''}`.toLowerCase().includes(suche) : g.inArbeit && g.fach !== 'info'))
    .sort((a, b) => b.am.localeCompare(a.am)).slice(0, anzahl);
  const namen = Object.fromEntries(s.bereiche.map(b => [b.id, b.name]));
  const kopf = s.lage.map(l => lageText(l, l.bereich ? namen[l.bereich] ?? l.bereich : 'Ohne Bereich')).join('\n');
  if (!liste.length) return `${suche ? 'Kein Gespräch zum Suchwort.' : 'Nichts offen.'}\nLAGE:\n${kopf}`;
  const zeilen = liste.map(g => `• [${g.fach}] ${(g.zuordnung?.name ?? g.gegenueber.name ?? g.gegenueber.email).slice(0, 40)} — ${g.betreff.slice(0, 90)}${g.ausschnitt ? ` · ${tokenSchwaerzen(g.ausschnitt.slice(0, 160))}` : ''}`);
  return `GESPRÄCHE (${liste.length}; nur Kopf und Ausschnitt):\n${zeilen.join('\n')}\n\nLAGE:\n${kopf}`;
}

/** Arbeitssuche nur im Bereich: Business-Heads ohne Privat-Space und ohne private Notizen (Agenten-Sicht des Brains). */
export async function arbeitImBereich(person: string, bereich: 'privat' | 'business', input: Record<string, unknown>, erlaubt?: ReadonlySet<string>): Promise<WerkzeugRueckgabe> {
  const frage = String(input.frage ?? input.suche ?? '').replace(/\u0000/g, '').trim();
  if (!frage) return fehlschlag('eingabe', 'Fehlgeschlagen: frage fehlt (Stichworte).');
  if (frage.length > 300) return fehlschlag('eingabe', 'Nicht ausgeführt: die Frage ist länger als 300 Zeichen — bitte Stichworte.');
  const { haushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  const haushalt = await haushaltDesInhabers();
  if (!haushalt) return fehlschlag('rechte', 'Nicht ausgeführt: nur im Haushalt des Inhabers.');
  const anzahl = Math.max(1, Math.min(20, Number(input.anzahl) || 8));
  const A = await import('@/lib/brain/app-index');
  const { mischen, arbeitAntwort, arbeitQuellen } = await import('@/lib/manni/arbeit-werkzeug');
  // Teilquellen nur in den aktiven Kategorien des Heads (Schalter, Katalog — 09.10., Funde #6): ohne „brain“ kein Vault, ohne „crm“ keine Angebote/Mandate.
  const q = arbeitQuellen(input, erlaubt ? { aufgaben: erlaubt.has('aufgaben'), crm: erlaubt.has('crm'), brain: erlaubt.has('brain') } : { aufgaben: true, crm: true, brain: true });
  let app: { treffer: import('@/lib/brain/app-index').AppTreffer[]; durchsucht: number } = { treffer: [], durchsucht: 0 };
  if (q.arten.length) {
    try { await A.appIndexAktualisieren(); } catch { /* ohne frischen Index: der vorhandene */ }
    // Aufgaben, die die Person nicht sieht (12.10.: auch die Firmen-Akte ohne Zugang zu ihr) — in der Abfrage. Unlesbar → keine App-Treffer.
    const ohneAufgaben = await (await import('@/lib/aufgaben/sicht')).verborgeneAufgabenFuer(person).catch(() => null);
    const r: typeof app = ohneAufgaben ? A.appSuche(frage, { haushalt, privat: bereich === 'privat', ohneAufgaben }, anzahl, q.arten) : { treffer: [], durchsucht: 0 };
    app = { treffer: bereich === 'privat' ? r.treffer.filter(t => t.privat) : r.treffer.filter(t => !t.privat), durchsucht: r.durchsucht };
  }
  let brain: { treffer: { id: string; titel: string; ausschnitt: string }[]; durchsucht: number } = { treffer: [], durchsucht: 0 };
  if (q.brain) {
    try { const { suche } = await import('@/lib/manni/vault'); brain = await suche(frage, anzahl, bereich === 'privat' ? { person } : { person, agent: true }); } catch { /* Brain nicht lesbar */ }
  }
  return arbeitAntwort(mischen(app.treffer, brain.treffer, anzahl), { app: app.durchsucht, brain: brain.durchsucht });
}
