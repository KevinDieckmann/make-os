// ─── Finanzen › Überblick: Kopf „Antwort zuerst“ (18.12., Vision-Stil; Form lib/make-one/antwort-kopf.ts) ─────────────────────────────────
// Rein. Gerechnet wird hier nichts Neues: die Zahlen kommen fertig aus `GET /api/finanzplan?nur=kennzahlen&sicht=<bereich>` (kennzahlenVon →
// kennzahlenFuerSicht — die Business-Sicht trägt dort keine Privat-Werte, der Server filtert). Business: „Frei verfügbar“ der Gesellschaften;
// Privat: wie lange das Geld im Plan reicht. Handgriffe: fällige Posten, offene Buchungen im Ist-Abgleich, fehlende Kontostände, Ziele außer Plan.

import { antwortKopf, anzahl, euroKopf, type AntwortKachel, type AntwortKopfDaten, type Handgriff } from '@/lib/make-one/antwort-kopf';
import { finanzAdresse, type FinanzBereich } from './navigation';

/** Was der Kopf aus der Kennzahlen-Antwort liest — jedes Feld optional (die Business-Sicht lässt Privates weg, ein leerer Plan hat nichts). */
export interface FinanzKennzahlenKurz {
  leer?: boolean;
  freiJetzt?: number;
  runwayUG?: number | null;
  runwayPrivat?: number | null;
  runwayHorizont?: number;
  steuerRuecklage?: number;
  offeneBuchungen?: number;
  faelligePosten?: number;
  kontostaendeFehlen?: number;
  zieleImPlan?: number;
  zieleGesamt?: number;
}

export type FinanzKopfId = 'fin.frei' | 'fin.reicht' | 'fin.ruecklage' | 'fin.reicht.privat' | 'fin.faellig' | 'fin.ziele';

const zahl = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** „7 Mon.“ bzw. „36+ Mon.“ (im ganzen Planzeitraum nie unter null). */
export function reichtText(monate: number | null | undefined, horizont: number | undefined): string | undefined {
  if (monate === null) return zahl(horizont) ? `${horizont}+ Mon.` : 'über den Plan';
  return zahl(monate) ? `${monate} Mon.` : undefined;
}
/** Ton der Reichweite: ≤ 1 Monat kritisch (echte Dringlichkeit), ≤ 3 Monate achtung. */
const reichtTon = (m: number | null | undefined): AntwortKachel['ton'] => (zahl(m) ? (m <= 1 ? 'kritisch' : m <= 3 ? 'achtung' : undefined) : m === null ? 'gut' : undefined);

export function finanzKopf(k: FinanzKennzahlenKurz | null | undefined, bereich: FinanzBereich): AntwortKopfDaten | null {
  if (!k || k.leer) return null;
  const griffe: Handgriff[] = [];
  const faellig = k.faelligePosten ?? 0;
  if (faellig > 0) griffe.push({ id: 'faellig', text: `${anzahl(faellig, 'Zahlung ist', 'Zahlungen sind')} in den nächsten 7 Tagen fällig`, href: finanzAdresse(bereich, bereich === 'business' ? 'liquiditaet' : 'finanzplanung'), ton: 'achtung' });
  const offen = k.offeneBuchungen ?? 0;
  if (offen > 0) griffe.push({ id: 'buchungen', text: `${anzahl(offen, 'Buchung wartet', 'Buchungen warten')} im Ist-Abgleich auf Zuordnung`, href: finanzAdresse(bereich, 'finanzplanung') });
  const fehlen = k.kontostaendeFehlen ?? 0;
  if (fehlen > 0) griffe.push({ id: 'konten', text: `${anzahl(fehlen, 'Kontostand fehlt', 'Kontostände fehlen')} — eintragen, dann stimmt „frei“`, href: finanzAdresse(bereich, 'finanzplanung') });
  const ausser = zahl(k.zieleGesamt) && zahl(k.zieleImPlan) ? k.zieleGesamt - k.zieleImPlan : 0;
  if (ausser > 0) griffe.push({ id: 'ziele', text: `${anzahl(ausser, 'Ziel liegt', 'Ziele liegen')} nicht im Plan`, href: finanzAdresse(bereich, bereich === 'business' ? 'controlling' : 'finanzplanung'), ton: 'achtung' });

  const zieleKachel: AntwortKachel | null = zahl(k.zieleGesamt) && k.zieleGesamt > 0 && zahl(k.zieleImPlan)
    ? { id: 'fin.ziele', wort: 'Ziele im Plan', wert: `${k.zieleImPlan}/${k.zieleGesamt}`, unter: ausser ? `${ausser} außer Plan` : 'alle auf Kurs', ...(ausser ? { ton: 'achtung' as const } : { ton: 'gut' as const }) }
    : null;

  if (bereich === 'business') {
    const frei = zahl(k.freiJetzt) ? k.freiJetzt : undefined;
    const reicht = reichtText(k.runwayUG, k.runwayHorizont);
    return antwortKopf(
      { id: 'fin.frei', wort: 'Frei verfügbar', wert: frei != null ? euroKopf(frei) : '—', unter: 'Geld der Gesellschaften nach Steuer-Rücklage und offener Umsatzsteuer — dieser Monat.', ...(frei != null && frei < 0 ? { ton: 'kritisch' as const } : {}) },
      [
        reicht ? { id: 'fin.reicht', wort: 'Reicht', wert: reicht, unter: k.runwayUG === null ? 'im ganzen Plan nie unter null' : 'bis „frei“ unter null fällt', ton: reichtTon(k.runwayUG) } : null,
        zahl(k.steuerRuecklage) ? { id: 'fin.ruecklage', wort: 'Steuer-Rücklage', wert: euroKopf(k.steuerRuecklage), unter: 'schon beiseitegelegt' } : zieleKachel,
      ],
      griffe,
    );
  }
  const reicht = reichtText(k.runwayPrivat, k.runwayHorizont);
  return antwortKopf(
    { id: 'fin.reicht.privat', wort: 'Privat reicht', wert: reicht ?? '—', unter: k.runwayPrivat === null ? 'Im ganzen Plan fällt das private Geld nie unter null.' : reicht ? 'So lange, bis das private Geld im Plan unter null fällt.' : 'Noch keine Planung für Privat.', ...(reicht ? { ton: reichtTon(k.runwayPrivat) } : {}) },
    [
      { id: 'fin.faellig', wort: 'Fällig · 7 Tage', wert: String(faellig), unter: faellig === 1 ? 'Zahlung steht an' : 'Zahlungen stehen an', ...(faellig ? { ton: 'achtung' as const } : {}) },
      zieleKachel,
    ],
    griffe,
  );
}
