// ─── Checks — Zoes feste Texte (24.10., Innovations-Check, Beta) ────────────────────────────────────────────────
// Kevin 24.10. (Klickrunde): zur Beta ist Zoe Begleiterin mit FESTEN Texten — keine KI-Antwort an Besucher, bis AVV, Anwalt und
// Leitplanken stehen (Live-KI, Sprache, Upload Ende November). Grundlage ist der Systemprompt der Bauanleitung (erste Nachricht,
// Wahl nach dem Kurzcheck, Ergebnis in drei Sätzen, Einladung zum Gespräch). Namen kommen aus der Instanz (`marke`, `gastgeber`),
// nie fest im Code. Zahlen in den Sätzen kommen nur aus der Auswertung. Rein.

import type { CheckErgebnis, CheckLuecke, DimKey, SaeuleKey, SaeulenErgebnis } from './typen';

export interface ManniKontext { marke: string; gastgeber: string }

/**
 * Erste Nachricht (fest): Zoe sagt, dass sie eine KI ist und wofür die Antworten genutzt werden (Art. 50 KI-VO). `einleitung` ist der
 * Satz der Vorlage (welcher Check, wie lange, welche Bereiche — lib/check/vorlagen/<id>/seite.json).
 */
export const begruessung = (k: ManniKontext, einleitung: string): string[] => [
  `Guten Tag, ich bin Zoe, die KI-Assistentin von ${k.marke}.`,
  `${einleitung} Ihre Antworten nutzen wir für Ihr Ergebnis und, wenn Sie möchten, für Ihren Bericht und Ihr Gespräch mit ${k.gastgeber}. Mehr dazu im Datenschutzhinweis unten.`,
  'Los geht’s: eine Frage nach der anderen, fast alles per Klick.',
];

/** Ein Satz, wenn ein neuer Abschnitt beginnt — für Besucher geschrieben (nicht die internen Intros des Katalogs). */
export const ABSCHNITT_SATZ: Readonly<Record<string, string>> = {
  A: 'Ein paar Eckdaten, damit ich Sie mit Ihrer Branche vergleichen kann.',
  B: 'Zuerst zu Strategie und Führung: Wohin soll es mit KI und neuen Ideen gehen?',
  C: 'Jetzt wird es spannend: Wie fest steckt KI in Ihrem Alltag?',
  D: 'Weiter mit Ihren Abläufen: Was läuft schon ohne Handarbeit?',
  E: 'Kurz zu Daten und Systemen.',
  F: 'Ein paar Fragen zu Robotik und Maschinen.',
  G: 'Und zum Schluss: Ihr Team.',
  H: 'Jetzt ein paar Fragen, die genau zum Handwerk passen.',
  I: 'Jetzt ein paar Fragen, die genau zu Dienstleistern, Agenturen und Beratern passen.',
  J: 'Jetzt ein paar Fragen, die genau zu Tech und Start-ups passen.',
  X: 'Zwei offene Fragen noch — gern in Ihren eigenen Worten.',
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

export const kontaktSatz = (k: ManniKontext): string[] => [
  'Geschafft, das waren die wichtigsten Fragen.',
  `Wohin soll ich Ihren Bericht schicken? Mit Ihrer Adresse können Sie danach auch das kostenlose Erstgespräch mit ${k.gastgeber} buchen.`,
  'Ihr Ergebnis sehen Sie gleich hier, egal wie Sie sich entscheiden.',
];

/**
 * Kontakt-Frage im AUSFÜHRLICHEN Check (31.10., Kevin: „bei den großen sachen müssen sie nachher ihre email abgeben“): ehrlich — ohne Adresse gibt
 * es nur die Stufe, der ganze Bericht kommt per E-Mail (`perMail`: der Website-Absender ist eingerichtet; sonst sieht man ihn hier mit Adresse).
 */
export const kontaktSatzLang = (k: ManniKontext, perMail = true): string[] => [
  'Geschafft, das waren alle Fragen.',
  perMail
    ? 'Ihren vollständigen Bericht schicke ich Ihnen per E-Mail: je Bereich Ihr Wert und der Vergleich mit Ihrer Branche, dazu Ihre nächsten Schritte mit passenden Angeboten.'
    : 'Mit Ihren Kontaktdaten sehen Sie hier gleich Ihren vollständigen Bericht: je Bereich Ihr Wert und der Vergleich mit Ihrer Branche, dazu Ihre nächsten Schritte mit passenden Angeboten.',
  `Mit Ihrer Adresse können Sie danach auch das kostenlose Erstgespräch mit ${k.gastgeber} buchen. Ohne Adresse zeige ich Ihnen gleich nur Ihre Stufe.`,
];

/** Ohne Kontakt im ausführlichen Check: nur die Stufe, dazu, was im Bericht steht — keine Zahl je Bereich. */
export const vorschauSaetze = (e: { stufe: number; stufeName: string; gesamt: number }, perMail = true): string[] => [
  `Sie stehen auf Stufe ${e.stufe}: ${e.stufeName} (${e.gesamt} von 100 Punkten).`,
  perMail
    ? 'Wie Sie in jedem Bereich abschneiden, wo Sie im Vergleich zu Ihrer Branche stehen und welche Schritte jetzt am meisten bringen, steht in Ihrem vollständigen Bericht. Den schicke ich Ihnen per E-Mail.'
    : 'Wie Sie in jedem Bereich abschneiden, wo Sie im Vergleich zu Ihrer Branche stehen und welche Schritte jetzt am meisten bringen, sehen Sie mit Ihren Kontaktdaten.',
];

export const WAHL_SATZ ='Möchten Sie Ihr Ergebnis jetzt sehen oder noch ein paar Fragen mehr beantworten? Dann wird Ihr Bericht genauer.';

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
  const s = [`Sie stehen auf Stufe ${e.stufe}: ${e.stufe_name} (${e.gesamt} von 100 Punkten).`];
  if (werte.length > 1) {
    const hoch = werte.reduce((m, x) => (x[1] > m[1] ? x : m));
    const tief = werte.reduce((m, x) => (x[1] < m[1] ? x : m));
    if (hoch[1] === tief[1]) s.push(`Alle Bereiche liegen gleichauf bei ${hoch[1]} Punkten.`);
    else {
      s.push(`Am stärksten sind Sie bei ${SAEULE_NAME[hoch[0]]} mit ${hoch[1]} Punkten.`);
      s.push(`Den größten Hebel hat ${SAEULE_NAME[tief[0]]} mit ${tief[1]} Punkten. Dazu finden Sie unten Ihren nächsten Schritt.`);
    }
  }
  if (genauigkeit === 'vorlaeufig') s.push('Das ist ein vorläufiges Ergebnis. Mit den weiteren Fragen wird Ihr Bericht genauer.');
  return s;
}

/** Zoe erklärt die Innovation im Detail in drei Sätzen: Stufe, stärkste Dimension, größte Lücke zur Branche. Erfindet nichts. */
export function ergebnisSaetze(e: Pick<CheckErgebnis, 'stufe' | 'stufe_name' | 'gesamt' | 'dimensionen' | 'genauigkeit'>, l: readonly CheckLuecke[]): string[] {
  const dims = Object.entries(e.dimensionen) as [DimKey, number][];
  const staerkste = dims.reduce<[DimKey, number] | null>((m, x) => (!m || x[1] > m[1] ? x : m), null);
  const gleichauf = dims.length > 1 && dims.every(x => x[1] === dims[0][1]);
  const s = [`Bei der Innovation stehen Sie auf Stufe ${e.stufe}: ${e.stufe_name} (${e.gesamt} von 100 Punkten).`];
  if (gleichauf) s.push(`In allen Bereichen liegen Sie gleichauf bei ${dims[0][1]} Punkten.`);
  else if (staerkste) s.push(`Am stärksten sind Sie bei ${DIM_NAME[staerkste[0]]} mit ${staerkste[1]} Punkten.`);
  const groesste = l.find(x => x.abstand > 0);
  s.push(groesste
    ? `Die größte Lücke zu Ihrer Branche liegt bei ${DIM_NAME[groesste.dimension]}: ${groesste.wert} gegenüber ${groesste.branche} Punkten.`
    : 'In keinem Bereich liegen Sie unter dem Branchenwert.');
  return s;
}

export const gespraechSatz = (k: ManniKontext): string =>
  `Im kostenlosen Erstgespräch legen Sie mit ${k.gastgeber} Ihre drei wichtigsten Schritte für die nächsten 90 Tage fest: 30 Minuten per Video-Call, kein Verkaufsgespräch.`;
