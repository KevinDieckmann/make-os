// ─── Einwände erkennen und beantworten (19.12., Vertrieb mit Manni) — rein, client-sicher, ohne Modell ─────────────────────────────────────
// Was jemand im Gespräch oder in einer Antwort sagt („zu teuer“, „schicken Sie mir Unterlagen“, „machen wir intern“), ordnet diese Datei per Regel
// einer festen Einwand-Art zu — gelesen wird nur der EIGENE Teil eines Textes (Zitat einer früheren Mail, Weiterleitungs-Kopf und Signatur fallen
// weg), und je Treffer steht der Satz dabei, aus dem gelesen wurde (nur für die Oberfläche — das Manni-Werkzeug gibt ihn nie zurück).
//
// Eine ABMELDUNG („rufen Sie mich nicht mehr an“, „abmelden“, „löschen Sie meine Daten“) ist NIE ein Einwand: sie wird als `abmeldung` gemeldet,
// alle Einwände treten dahinter zurück. Folge ist eine Karte „Werbesperre“ — nie automatisch, nie ein weiterer Verkaufsversuch.
//
// Antwortvorschläge je Art sind kurze, neutrale Sätze in der Sie-Form ohne Firmen, Produkte, Namen oder Beträge. Der Haushalt kann sie je Art
// überschreiben (Bestand `einwand-antworten--<haushalt>`, gelesen in lib/crm/einwaende-server.ts) — ein Vorschlag bleibt immer ein Vorschlag:
// nichts wird gesendet oder gespeichert.
// `wahrscheinlicheEinwaende` sagt aus dem Stand der Qualifizierung und der Deal-Stufe, womit vor einem Termin zu rechnen ist (Termin-Brief).

import type { ChancenStufe, Kriterien } from './typen';

export const EINWAND_ARTEN = [
  'herkunft', 'preis', 'budget', 'anbieter', 'intern', 'unterlagen', 'kein_interesse', 'kein_bedarf', 'spaeter', 'zustaendig', 'vertrag', 'referenzen',
] as const;
export type EinwandArt = typeof EINWAND_ARTEN[number];
export const istEinwandArt = (x: unknown): x is EinwandArt => typeof x === 'string' && (EINWAND_ARTEN as readonly string[]).includes(x);

/** Kurzer Name je Art — für Oberfläche und Werkzeug-Antwort (eigene Worte). */
export const EINWAND_NAME: Readonly<Record<EinwandArt, string>> = {
  herkunft: 'Woher die Kontaktdaten stammen',
  preis: 'Preis zu hoch',
  budget: 'Kein Budget',
  anbieter: 'Schon ein Anbieter',
  intern: 'Machen wir selbst',
  unterlagen: 'Schicken Sie Unterlagen',
  kein_interesse: 'Kein Interesse',
  kein_bedarf: 'Kein Bedarf',
  spaeter: 'Keine Zeit / später',
  zustaendig: 'Jemand anderes entscheidet',
  vertrag: 'Vertrag läuft noch',
  referenzen: 'Wer arbeitet schon mit Ihnen?',
};

/**
 * Standard-Antworten je Art: kurz, neutral, Sie-Form, ohne Firma, Produkt, Name oder Betrag. Jede Antwort fragt nach oder bietet einen kleinen
 * nächsten Schritt an — nie Druck. Der Haushalt überschreibt sie je Art (`eigeneAntwortenAus`).
 */
export const STANDARD_ANTWORTEN: Readonly<Record<EinwandArt, readonly string[]>> = {
  herkunft: [
    'Berechtigte Frage — ich sage Ihnen genau, woher ich Ihre Kontaktdaten habe.',
    'Wenn Sie keinen Kontakt wünschen, trage ich das sofort ein und melde mich nicht mehr.',
  ],
  preis: [
    'Verstehe. Zu teuer im Vergleich wozu — zu einem anderen Angebot oder zum erwarteten Nutzen?',
    'Lassen Sie uns kurz ansehen, was es Sie heute kostet, wenn das Problem bleibt — dann sehen wir, ob es sich rechnet.',
    'Wenn der Rahmen nicht passt, können wir den Umfang kleiner schneiden und mit einem ersten Schritt beginnen.',
  ],
  budget: [
    'Verstehe. Wann wird das Budget für die nächste Periode geplant — und wer entscheidet darüber?',
    'Ist das Problem groß genug, lohnt sich oft ein kleiner Einstieg. Sollen wir gemeinsam prüfen, ob es sich rechnet?',
  ],
  anbieter: [
    'Gut, dass Sie versorgt sind. Was läuft dort richtig gut — und was würden Sie sich noch wünschen?',
    'Ein kurzer Vergleich schadet nicht. Passt Ihnen ein Gespräch von fünfzehn Minuten?',
  ],
  intern: [
    'Verstehe. Wie viel Zeit bindet das intern heute — und reicht sie für das, was Sie vorhaben?',
    'Wir können Ihr Team auch nur an einer Stelle ergänzen, statt etwas zu ersetzen.',
  ],
  unterlagen: [
    'Gern. Damit ich Ihnen das Richtige schicke: Welches Thema ist für Sie gerade das wichtigste?',
    'Mache ich. Wollen wir gleich einen kurzen Termin festhalten, um die Unterlagen gemeinsam durchzugehen?',
  ],
  kein_interesse: [
    'Verstehe. Darf ich fragen, woran es liegt — am Zeitpunkt oder am Thema?',
    'Danke für die offene Antwort. Soll ich mich in einigen Monaten noch einmal melden oder lieber gar nicht?',
  ],
  kein_bedarf: [
    'Verstehe. Wie lösen Sie das Thema heute?',
    'Danke. Woran würden Sie merken, dass es doch Bedarf gibt?',
  ],
  spaeter: [
    'Kein Problem. Wann passt es Ihnen besser — sollen wir direkt einen Termin festhalten?',
    'Verstehe. Ich melde mich zu dem Zeitpunkt, den Sie nennen — welcher wäre das?',
  ],
  zustaendig: [
    'Danke. Wer entscheidet darüber — und darf ich mich auf unser Gespräch beziehen?',
    'Wäre es sinnvoll, die Person gleich mit ins nächste Gespräch zu holen?',
  ],
  vertrag: [
    'Verstehe. Bis wann läuft der Vertrag — dann melde ich mich rechtzeitig vorher?',
    'Gut zu wissen. Was möchten Sie beim nächsten Mal anders haben als heute?',
  ],
  referenzen: [
    'Gern. Ich schicke Ihnen Beispiele aus ähnlichen Aufgaben — welche Branche ist für Sie am aussagekräftigsten?',
    'Möchten Sie mit jemandem sprechen, der schon mit uns arbeitet? Das frage ich gern an.',
  ],
};

/** Was bei einer Abmeldung zu tun ist (eigene Worte, für Oberfläche und Werkzeug). */
export const ABMELDUNG_HINWEIS =
  'Abmeldung — kein Einwand. Nicht weiter verkaufen: freundlich bestätigen, dass kein Kontakt mehr folgt, und die Werbesperre nur als Karte vorschlagen (z. B. Ergebnis „sperre“ in der Power Hour) — nie automatisch.';
/** Der Satz unter jedem Vorschlag. */
export const EINWAND_NUR_VORSCHLAG = 'Nur Vorschlag — in eigenen Worten sagen; nichts wird gesendet oder gespeichert.';

// ── Eigener Teil eines Textes ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Ab hier beginnt nicht mehr der eigene Text: Antwort-Kopf, Weiterleitung, Kopfzeilen einer zitierten Mail, Signatur, „Gesendet von …“. */
const SCHNITT: readonly RegExp[] = [
  /^\s*(am|on)\s.{0,200}(schrieb|wrote)/i,
  /^\s*-{2,}\s*(original|urspr|weitergeleitet|forwarded)/i,
  /^\s*(von|from)\s*:/i,
  /^\s*(gesendet|sent)\s+(von|from|mit|with)\b/i,
  /^--\s*$/,
  /^_{5,}\s*$/,
];

/** Der eigene Teil eines Textes: zitierte Zeilen („>“), Antwort-/Weiterleitungs-Kopf und Signatur fallen weg (erst, wenn schon eigener Text da ist). */
export function eigenerTeil(text: string): string {
  const zeilen = String(text ?? '').normalize('NFC').replace(/\r\n?/g, '\n').split('\n');
  const eigen: string[] = [];
  const hatInhalt = () => eigen.some(z => z.trim());
  for (const z of zeilen) {
    if (/^\s*>/.test(z)) { if (hatInhalt()) break; continue; }
    if (SCHNITT.some(r => r.test(z)) && hatInhalt()) break;
    eigen.push(z);
  }
  return eigen.join('\n').trim();
}

/** Klein, NFC, Umlaute ausgeschrieben, Anführungszeichen vereinheitlicht — die Regeln stehen in dieser Form. */
export function einwandNorm(s: string): string {
  return s.normalize('NFC').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[„“”‚‘’»«]/g, '"').replace(/\s+/g, ' ').trim();
}

/** Sätze des Textes (Satzzeichen oder Zeilenumbruch) — leere fallen weg. */
export function saetze(text: string): string[] {
  return text.split(/(?<=[.!?…])\s+|\n+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// ── Regeln ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Abmeldung / Widerspruch — geht jedem Einwand vor. */
const ABMELDUNG: readonly RegExp[] = [
  /\b(abmelden|abmeldung|abbestellen|austragen|unsubscribe|werbesperre)\b/,
  /\b(widerspreche|widerspruch|widersprechen)\b/,
  /^\W*stopp?\W*$/,
  /\bstopp?(en sie)? (bitte )?(die |alle |jede |ihre )?(anrufe|mails|e-?mails|nachrichten|kontaktaufnahme|werbung)\b/,
  /\b(nicht|nie|nimmer) mehr (an)?(rufen|anrufen|anschreiben|schreiben|kontaktieren|mailen|melden|belaestigen)\b/,
  /\b(rufen|schreiben|kontaktieren|mailen|melden) sie (mich|uns|mir) (bitte )?(nicht|nie) mehr\b/,
  /\bkeine (weiteren |weitere )?(anrufe|mails|e-?mails|nachrichten|werbung|werbemails|kontaktaufnahme|kontaktversuche)( mehr)?\b/,
  /\b(loeschen sie|loescht) (bitte )?(meine|unsere|die) (daten|nummer|telefonnummer|adresse|kontaktdaten|e-?mail-?adresse)\b/,
  /\b(meine|unsere) (daten|kontaktdaten|nummer|adresse) (bitte |sofort )?(loeschen|entfernen)\b/,
  /\b(von|aus) (ihrer|der|ihrem|dem) (liste|verteiler|datenbank|kartei) (nehmen|streichen|entfernen|loeschen)\b/,
  /\b(nehmen|streichen|entfernen) sie (mich|uns) (bitte )?(von|aus)\b/,
  /\blassen sie (mich|uns) (bitte )?in ruhe\b/,
];

/** Einwände je Art — in der Form von `einwandNorm` (ae/oe/ue/ss). Reihenfolge = Vorrang bei mehreren Treffern im selben Satz. */
const REGELN: readonly { art: EinwandArt; muster: readonly RegExp[] }[] = [
  { art: 'herkunft', muster: [
    /\bwoher haben sie (meine|unsere|die|diese|ihre) (nummer|telefonnummer|handynummer|adresse|e-?mail|mailadresse|e-?mail-?adresse|kontaktdaten|daten)\b/,
    /\bwie (sind|kommen) sie (an|auf) (meine|unsere|mich|uns)\b/,
    /\bwoher (kennen|wissen|haben) sie\b/,
  ] },
  { art: 'budget', muster: [
    /\bkein(e|en)? (budget|geld|mittel)\b/,
    /\bbudget (ist |sind )?(schon |bereits )?(aufgebraucht|verplant|weg|erschoepft|gestrichen|ausgeschoepft)\b/,
    /\bnicht im budget\b/,
    /\b(koennen|koennten) (uns|wir) (das|es|so etwas|sowas) (gerade |derzeit |aktuell )?nicht leisten\b/,
  ] },
  { art: 'preis', muster: [
    /\bzu teuer\b/,
    /\b(preis|preise|kosten|honorar|tagessatz|stundensatz|angebot) (ist |sind |waere |waeren |liegt |liegen )?(uns )?(deutlich |viel |etwas )?(zu hoch|ueberzogen)\b/,
    /\b(guenstiger|billiger|preiswerter)\b/,
    /\bkostet (uns |mir )?(zu viel|einiges zu viel)\b/,
  ] },
  { art: 'intern', muster: [
    /\bmachen wir (das )?(selbst|selber|intern|inhouse)\b/,
    /\b(eigenes|internes) team\b/,
    /\bintern (geloest|abgedeckt|erledigt)\b/,
    /\b(machen|loesen|erledigen) (das|es) (lieber )?(selbst|selber|intern)\b/,
  ] },
  { art: 'anbieter', muster: [
    /\b(haben|hab|habe|arbeiten|arbeite) (schon|bereits) (einen|eine|mit einem|mit einer|mit|jemanden|wen)\b/,
    /\b(haben|arbeiten) wir (schon|bereits) (einen|eine|mit einem|mit einer|mit|jemanden|wen)\b/,
    /\b(sind|bin) (schon|bereits|gut) versorgt\b/,
    /\bschon (gut )?versorgt\b/,
    /\b(bestehenden|festen|aktuellen) (anbieter|partner|dienstleister|agentur|berater)\b/,
  ] },
  { art: 'vertrag', muster: [
    /\bvertrag (laeuft|geht|gilt) (noch|bis)\b/,
    /\b(vertraglich )?gebunden\b/,
    /\b(laufenden|bestehenden|aktuellen|laufender|bestehender|aktueller) vertrag\b/,
  ] },
  { art: 'unterlagen', muster: [
    /\b(schicken|senden|mailen|geben) sie (mir|uns) (doch |gerne |gern |bitte |einfach |erstmal |erst mal )*(mal )?(infos|informationen|unterlagen|material|etwas|was|eine mail|eine e-?mail|ein angebot|details|eine uebersicht|einen flyer|eine broschuere)\b/,
    /\b(infos|informationen|unterlagen|material) (per|via|ueber) (mail|e-?mail|post)\b/,
    /\b(schreiben sie|schicken sie) (mir|uns) (doch )?(mal )?(eine )?(mail|e-?mail)\b/,
  ] },
  { art: 'kein_interesse', muster: [
    /\bkein(e|en)? interesse\b/,
    /\b(interessiert|interessiere) (uns|mich) nicht\b/,
    /\bnicht interessiert\b/,
  ] },
  { art: 'kein_bedarf', muster: [
    /\bkein(en)? bedarf\b/,
    /\bbrauchen (wir|ich) (gerade |derzeit |aktuell )?nicht\b/,
    /\b(brauche|benoetige|benoetigen) (ich|wir) nicht\b/,
  ] },
  { art: 'zustaendig', muster: [
    /\bnicht (dafuer )?zustaendig\b/,
    /\b(das|dafuer|darueber) (entscheidet|entscheiden|macht|ist zustaendig) (mein|meine|unser|unsere|der|die)\b/,
    /\b(muss|muesste|will|moechte) (ich )?(das )?(erst|zuerst|erstmal|erst mal)? ?(mit|mal mit) (meinem|meiner|dem|der|unserem|unserer|meinen|unseren) [a-z]+ (sprechen|reden|abstimmen|klaeren|besprechen)\b/,
    /\bwenden sie sich (bitte )?an\b/,
    /\b(chef|chefin|geschaeftsfuehrung|geschaeftsfuehrer|vorgesetzte|einkauf) entscheidet\b/,
  ] },
  { art: 'spaeter', muster: [
    /\bkeine zeit\b/,
    /\b(melden sie sich|rufen sie (mich |uns )?(doch )?(bitte )?(wieder )?an) (in|im|naechste|spaeter|nach)\b/,
    /\b(naechste[nms]? (woche|monat|quartal|jahr)|im neuen jahr|nach den ferien|nach dem sommer)\b/,
    /\b(zu frueh|noch nicht so weit|gerade (ganz )?schlecht|passt (gerade|jetzt|derzeit|aktuell) nicht|im moment nicht|derzeit nicht|aktuell nicht|gerade nicht)\b/,
    /\bspaeter\b/,
  ] },
  { art: 'referenzen', muster: [
    /\breferenzen\b/,
    /\bwer (arbeitet|nutzt) (schon|bereits)\b/,
    /\bmit wem arbeiten sie\b/,
    /\b(beispiele|kunden) (von|bei) ihnen\b/,
  ] },
];

/** Höchstens so lang steht ein Satz in der Oberfläche — länger mit „…“ (sichtbar gekürzt; der Satz wird nie gespeichert). */
export const SATZ_MAX = 160;
const satzKurz = (s: string) => (s.length > SATZ_MAX ? `${s.slice(0, SATZ_MAX - 1).trimEnd()}…` : s);

export interface EinwandTreffer { art: EinwandArt; satz: string }
export interface EinwandErkennung {
  /** Eine Abmeldung / ein Widerspruch — dann sind `einwaende` leer (eine Abmeldung ist nie ein Einwand). */
  abmeldung: boolean;
  abmeldeSatz?: string;
  /** Je Art höchstens ein Treffer, in der Reihenfolge des Textes. */
  einwaende: EinwandTreffer[];
}

/** Erkennt Abmeldung und Einwände im EIGENEN Teil eines Textes — rein, ohne Modell. */
export function einwaendeErkennen(text: string): EinwandErkennung {
  const liste = saetze(eigenerTeil(text));
  for (const s of liste) {
    const n = einwandNorm(s);
    if (ABMELDUNG.some(r => r.test(n))) return { abmeldung: true, abmeldeSatz: satzKurz(s), einwaende: [] };
  }
  const einwaende: EinwandTreffer[] = [];
  for (const s of liste) {
    const n = einwandNorm(s);
    for (const r of REGELN) {
      if (einwaende.some(e => e.art === r.art)) continue;
      if (r.muster.some(m => m.test(n))) einwaende.push({ art: r.art, satz: satzKurz(s) });
    }
  }
  return { abmeldung: false, einwaende };
}

// ── Eigene Antworten des Haushalts ──────────────────────────────────────────────────────────────────────────────────────────────

/** So sieht der Bestand `einwand-antworten--<haushalt>` aus: je Art eigene Sätze (ersetzen die Standard-Antworten dieser Art). */
export interface EinwandAntwortenBestand { antworten?: Partial<Record<EinwandArt, string[]>> }
export const EINWAND_ANTWORT_GRENZEN = { jeArt: 5, zeichen: 300 } as const;

/**
 * Eigene Antworten aus dem gelesenen Bestand (rein). Eine Art, deren Liste die Grenzen überschreitet oder keinen gültigen Satz trägt, gilt als
 * nicht überschrieben (Standard) — gekürzt wird nie; Schreibwege, die es später gibt, lehnen über den Grenzen mit 413 ab.
 */
export function eigeneAntwortenAus(roh: unknown): Partial<Record<EinwandArt, string[]>> {
  const a = roh && typeof roh === 'object' ? (roh as EinwandAntwortenBestand).antworten : undefined;
  if (!a || typeof a !== 'object') return {};
  const raus: Partial<Record<EinwandArt, string[]>> = {};
  for (const art of EINWAND_ARTEN) {
    const l = (a as Record<string, unknown>)[art];
    if (!Array.isArray(l) || !l.length || l.length > EINWAND_ANTWORT_GRENZEN.jeArt) continue;
    const saetzeArt = l.map(x => (typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : ''));
    if (saetzeArt.some(x => !x || x.length > EINWAND_ANTWORT_GRENZEN.zeichen)) continue;
    raus[art] = saetzeArt;
  }
  return raus;
}

/** Die Antworten einer Art: eigene des Haushalts, sonst der Standard. */
export const antwortenFuer = (art: EinwandArt, eigene: Partial<Record<EinwandArt, string[]>> = {}): readonly string[] =>
  eigene[art]?.length ? eigene[art]! : STANDARD_ANTWORTEN[art];

export interface EinwandVorschlag { art: EinwandArt; text: string; eigen: boolean }

/** Bis zu `max` Vorschläge über die erkannten Arten — reihum (je Art erst die erste Antwort, dann die zweite …). */
export function einwandVorschlaege(arten: readonly EinwandArt[], eigene: Partial<Record<EinwandArt, string[]>> = {}, max = 3): EinwandVorschlag[] {
  const raus: EinwandVorschlag[] = [];
  const listen = arten.map(art => ({ art, l: antwortenFuer(art, eigene), eigen: !!eigene[art]?.length }));
  for (let i = 0; raus.length < max && listen.some(x => x.l.length > i); i++) {
    for (const x of listen) if (raus.length < max && x.l[i]) raus.push({ art: x.art, text: x.l[i], eigen: x.eigen });
  }
  return raus;
}

// ── Womit vor einem Termin zu rechnen ist ───────────────────────────────────────────────────────────────────────────────────────

/**
 * Wahrscheinliche Einwände (rein, bis zu `max`): aus dem, was in der Qualifizierung noch NICHT „ja“ ist, und aus der Deal-Stufe — spät im Deal
 * zuerst der Preis; ohne Deal und ohne Gespräch die typischen Erstkontakt-Einwände.
 */
export function wahrscheinlicheEinwaende(e: { kriterien?: Kriterien | null; stufe?: ChancenStufe | null; gespraeche?: number }, max = 3): EinwandArt[] {
  const r: EinwandArt[] = [];
  const add = (a: EinwandArt) => { if (!r.includes(a)) r.push(a); };
  const spaet = e.stufe === 'angebot' || e.stufe === 'abschluss';
  if (spaet) add('preis');
  const k = e.kriterien;
  if (k) {
    if (k.budget !== 'ja') add(spaet ? 'preis' : 'budget');
    if (k.schmerz !== 'ja') add('kein_bedarf');
    if (k.entscheider !== 'ja') add('zustaendig');
    if (k.alternative !== 'ja') add('anbieter');
    if (k.zeitpunkt !== 'ja') add('spaeter');
  }
  if (!e.stufe && !e.gespraeche) { add('kein_interesse'); add('unterlagen'); }
  for (const a of ['spaeter', 'unterlagen', 'anbieter'] as const) add(a);
  return r.slice(0, max);
}
