// ─── Checks — Zoes feste Texte (24.10., Innovations-Check, Beta) ────────────────────────────────────────────────
// Kevin 24.10. (Klickrunde): zur Beta ist Zoe Begleiterin mit FESTEN Texten — keine KI-Antwort an Besucher, bis AVV, Anwalt und
// Leitplanken stehen (Live-KI, Sprache, Upload Ende November). Grundlage ist der Systemprompt der Bauanleitung (erste Nachricht,
// Wahl nach dem Kurzcheck, Ergebnis in drei Sätzen, Einladung zum Gespräch). Namen kommen aus der Instanz (`marke`, `gastgeber`),
// nie fest im Code. Zahlen in den Sätzen kommen nur aus der Auswertung. Rein.

import type { CheckErgebnis, CheckLuecke, DimKey, SaeuleKey, SaeulenErgebnis } from './typen';

/** `name` = Name der Figur aus den Einstellungen der Instanz (ohne Angabe „Zoe“). */
export interface ManniKontext { marke: string; gastgeber: string; name?: string }

/**
 * Erste Nachricht (fest): Zoe sagt, dass sie eine KI ist und wofür die Antworten genutzt werden (Art. 50 KI-VO). `einleitung` ist der
 * Satz der Vorlage (welcher Check, wie lange, welche Bereiche — lib/check/vorlagen/<id>/seite.json).
 */
export const begruessung = (k: ManniKontext, einleitung: string): string[] => [
  `Hallo, ich bin ${k.name ?? 'Zoe'}, die KI-Assistenz von ${k.marke}.`,
  `${einleitung} Deine Antworten nutzen wir für dein Ergebnis und, wenn du möchtest, für deinen Bericht und dein Gespräch mit ${k.gastgeber}. Mehr dazu im Datenschutzhinweis unten.`,
  'Los geht’s: eine Frage nach der anderen, fast alles per Klick.',
];

/**
 * Dieselbe Begrüßung in Teilen (13.12., Startbild): Gruß und Einleitung stehen in der Sprechblase, der Satz zur Nutzung der Antworten
 * ruhig unter der Auswahl — er bleibt vor dem Start sichtbar, nur nicht mehr mitten im Gruß.
 */
export const begruessungStart = (k: ManniKontext, einleitung: string): { gruss: string; einleitung: string; daten: string } => ({
  gruss: `Hallo, ich bin ${k.name ?? 'Zoe'}, die KI-Assistenz von ${k.marke}.`,
  einleitung,
  daten: `Deine Antworten nutzen wir für dein Ergebnis und, wenn du möchtest, für deinen Bericht und dein Gespräch mit ${k.gastgeber}. Mehr dazu im Datenschutzhinweis unten.`,
});

/** Was die Figur zu den Etappen des Ergebnisses sagt, wenn die Auswertung dafür keinen eigenen Satz hat (11.12., Ergebnis Schritt für Schritt). */
export const ETAPPE_SATZ = {
  bereiche: 'So stehst du in den einzelnen Bereichen.',
  schritte: 'Das bringt dich jetzt am meisten voran. Ich habe dir die passenden Schritte herausgesucht.',
  gespraech: 'Wenn du magst, gehen wir dein Ergebnis gemeinsam durch.',
} as const;

/** Ein Satz, wenn ein neuer Abschnitt beginnt — für Besucher geschrieben (nicht die internen Intros des Katalogs). */
export const ABSCHNITT_SATZ: Readonly<Record<string, string>> = {
  A: 'Ein paar Eckdaten, damit ich dich mit deiner Branche vergleichen kann.',
  B: 'Zuerst zu Strategie und Führung: Wohin soll es mit KI und neuen Ideen gehen?',
  C: 'Jetzt wird es spannend: Wie fest steckt KI in deinem Alltag?',
  D: 'Weiter mit deinen Abläufen: Was läuft schon ohne Handarbeit?',
  E: 'Kurz zu Daten und Systemen.',
  F: 'Ein paar Fragen zu Robotik und Maschinen.',
  G: 'Und zum Schluss: dein Team.',
  H: 'Jetzt ein paar Fragen, die genau zum Handwerk passen.',
  I: 'Jetzt ein paar Fragen, die genau zu Dienstleistern, Agenturen und Beratern passen.',
  J: 'Jetzt ein paar Fragen, die genau zu Tech und Start-ups passen.',
  X: 'Zwei offene Fragen noch, gern in deinen eigenen Worten.',
};

/** Kurze Bestätigung nach einer Antwort — bewertet nie (keine Punkte, kein Lob, kein Tadel), wechselt ab. */
const QUITTUNG = ['Danke.', 'Notiert.', 'Gut zu wissen.', 'Verstanden.', 'Alles klar.'];
export const quittung = (nummer: number): string => QUITTUNG[Math.abs(nummer) % QUITTUNG.length];

/** Hilfe unter einer Beleg-Frage: Zoes Nachfragen aus dem Katalog als ein Satz. */
export const belegHilfe = (nachfragen: readonly string[] | undefined): string =>
  nachfragen?.length ? `Ein konkretes Beispiel reicht. Hilfreich: ${nachfragen.join(' ')}` : 'Ein konkretes Beispiel reicht.';

/** Antwort-Bausteine zum Antippen bei Beleg-Fragen (füllen nur das Textfeld, die Person kann weiterschreiben). */
export const BELEG_BAUSTEINE: Readonly<Record<string, readonly string[]>> = {
  C5: ['Noch kein fester Ablauf.', 'Wir probieren gerade aus: ', 'Fest im Einsatz: '],
  D6: ['Noch keiner.', 'Teilweise automatisch: ', 'Läuft komplett automatisch: '],
};

export const kontaktSatz = (k: ManniKontext, perMail = true): string[] => [
  'Geschafft, das waren die wichtigsten Fragen.',
  perMail
    ? `Wohin soll ich deinen Bericht schicken? Mit deiner Adresse kannst du danach auch das kostenlose Erstgespräch mit ${k.gastgeber} buchen.`
    : `Magst du mir deine Kontaktdaten dalassen? Dann gehen wir dein Ergebnis im kostenlosen Erstgespräch mit ${k.gastgeber} gemeinsam durch.`,
  'Dein Ergebnis siehst du gleich hier, egal wie du dich entscheidest.',
];

/**
 * Kontakt-Frage im AUSFÜHRLICHEN Check (31.10., Kevin: „bei den großen sachen müssen sie nachher ihre email abgeben“): ehrlich — ohne Adresse gibt
 * es nur die Stufe, der ganze Bericht kommt per E-Mail (`perMail`: der Website-Absender ist eingerichtet; sonst sieht man ihn hier mit Adresse).
 */
export const kontaktSatzLang = (k: ManniKontext, perMail = true): string[] => [
  'Geschafft, das waren alle Fragen.',
  perMail
    ? 'Deinen vollständigen Bericht schicke ich dir per E-Mail: je Bereich dein Wert und der Vergleich mit deiner Branche, dazu deine nächsten Schritte mit passenden Angeboten.'
    : 'Mit deinen Kontaktdaten siehst du hier gleich deinen vollständigen Bericht: je Bereich dein Wert und der Vergleich mit deiner Branche, dazu deine nächsten Schritte mit passenden Angeboten.',
  `Mit deiner Adresse kannst du danach auch das kostenlose Erstgespräch mit ${k.gastgeber} buchen. Ohne Adresse zeige ich dir gleich nur deine Stufe.`,
];

/** Ohne Kontakt im ausführlichen Check: nur die Stufe, dazu, was im Bericht steht — keine Zahl je Bereich. */
export const vorschauSaetze = (e: { stufe: number; stufeName: string; gesamt: number }, perMail = true): string[] => [
  `Du stehst auf Stufe ${e.stufe}: ${e.stufeName} (${e.gesamt} von 100 Punkten).`,
  perMail
    ? 'Wie du in jedem Bereich abschneidest, wo du im Vergleich zu deiner Branche stehst und welche Schritte jetzt am meisten bringen, steht in deinem vollständigen Bericht. Den schicke ich dir per E-Mail.'
    : 'Wie du in jedem Bereich abschneidest, wo du im Vergleich zu deiner Branche stehst und welche Schritte jetzt am meisten bringen, siehst du mit deinen Kontaktdaten.',
];

export const WAHL_SATZ ='Möchtest du dein Ergebnis jetzt sehen oder noch ein paar Fragen mehr beantworten? Dann wird dein Bericht genauer.';

const DIM_NAME: Readonly<Record<DimKey, string>> = {
  strategie: 'Strategie und Führung', ki: 'KI im Alltag', automatisierung: 'Automatisierung', daten: 'Daten und Systeme', robotik: 'Robotik', team: 'Team und Kompetenz',
};
export const dimensionName = (d: DimKey): string => DIM_NAME[d];

/**
 * Zoe erklärt das Gesamtergebnis (30.10.) in drei Sätzen: Stufe, stärkste Säule, größter Hebel. Erfindet nichts — alle Zahlen kommen
 * aus der Auswertung, die Namen der Bereiche aus der Vorlage. Die Innovations-Details erklärt `ergebnisSaetze` im aufklappbaren Teil.
 */
export function saeulenSaetze(e: SaeulenErgebnis, genauigkeit: CheckErgebnis['genauigkeit'], namen: Readonly<Record<SaeuleKey, string>>): string[] {
  const SAEULE_NAME = namen;
  const werte = Object.entries(e.werte) as [SaeuleKey, number][];
  const s = [`Du stehst auf Stufe ${e.stufe}: ${e.stufe_name} (${e.gesamt} von 100 Punkten).`];
  if (werte.length > 1) {
    const hoch = werte.reduce((m, x) => (x[1] > m[1] ? x : m));
    const tief = werte.reduce((m, x) => (x[1] < m[1] ? x : m));
    if (hoch[1] === tief[1]) s.push(`Alle Bereiche liegen gleichauf bei ${hoch[1]} Punkten.`);
    else {
      s.push(`Am stärksten bist du bei ${SAEULE_NAME[hoch[0]]} mit ${hoch[1]} Punkten.`);
      s.push(`Den größten Hebel hat ${SAEULE_NAME[tief[0]]} mit ${tief[1]} Punkten. Dazu findest du unten deinen nächsten Schritt.`);
    }
  }
  if (genauigkeit === 'vorlaeufig') s.push('Das ist ein vorläufiges Ergebnis. Mit den weiteren Fragen wird dein Bericht genauer.');
  return s;
}

/** Zoe erklärt die Innovation im Detail in drei Sätzen: Stufe, stärkste Dimension, größte Lücke zur Branche. Erfindet nichts. */
export function ergebnisSaetze(e: Pick<CheckErgebnis, 'stufe' | 'stufe_name' | 'gesamt' | 'dimensionen' | 'genauigkeit'>, l: readonly CheckLuecke[]): string[] {
  const dims = Object.entries(e.dimensionen) as [DimKey, number][];
  const staerkste = dims.reduce<[DimKey, number] | null>((m, x) => (!m || x[1] > m[1] ? x : m), null);
  const gleichauf = dims.length > 1 && dims.every(x => x[1] === dims[0][1]);
  const s = [`Bei der Innovation stehst du auf Stufe ${e.stufe}: ${e.stufe_name} (${e.gesamt} von 100 Punkten).`];
  if (gleichauf) s.push(`In allen Bereichen liegst du gleichauf bei ${dims[0][1]} Punkten.`);
  else if (staerkste) s.push(`Am stärksten bist du bei ${DIM_NAME[staerkste[0]]} mit ${staerkste[1]} Punkten.`);
  const groesste = l.find(x => x.abstand > 0);
  s.push(groesste
    ? `Die größte Lücke zu deiner Branche liegt bei ${DIM_NAME[groesste.dimension]}: ${groesste.wert} gegenüber ${groesste.branche} Punkten.`
    : 'In keinem Bereich liegst du unter dem Branchenwert.');
  return s;
}

export const gespraechSatz = (k: ManniKontext): string =>
  `Im kostenlosen Erstgespräch legst du mit ${k.gastgeber} deine drei wichtigsten Schritte für die nächsten 90 Tage fest: 30 Minuten per Video-Call, kein Verkaufsgespräch.`;
