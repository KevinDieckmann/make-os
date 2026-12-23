// ─── Manni › „Bereich anfordern“ (23.12., Bewertung Lücke 4) ─────────────────────────────────────────────────────────────────────────────────
// Die Werkzeug-Wahl je Zug läuft per Regelwerk (werkzeug-wahl.ts, ≤ 20 Werkzeuge). Trifft ein Satz kein Muster, fehlte Manni das Werkzeug und
// er musste ausweichen („frag den Head“). Jetzt kann er EINEN Bereich nachfordern: die Werkzeuge des Bereichs stehen ab der nächsten Runde
// desselben Zugs bereit — nur, was die Person ohnehin haben darf (dieselbe Prüfung `darf` wie bei der Wahl), nur Bereiche des Modus.
// Keine Wirkung, kein Lauf: reine Steuerung wie `ansicht_zeigen`. Rein und getestet (tests/manni-bereich-anfordern.test.ts).
import type { WerkzeugDef } from './werkzeug-defs';

export const BEREICH_ANFORDERN = 'bereich_anfordern';
/** Höchstens so oft je Zug, und je Anforderung höchstens so viele neue Werkzeuge. */
export const ANFORDERN_JE_ZUG = 2;
export const NEU_JE_ANFORDERUNG = 10;

/** Schema: im Register ohne Liste (Kennung als Muster), im Zug mit den Bereichen des Modus als Auswahl. */
export function bereichAnfordernDef(bereiche?: readonly string[]): WerkzeugDef {
  return {
    name: BEREICH_ANFORDERN,
    description: 'Fehlt dir für die Frage ein Werkzeug (etwa Finanzen, Kalender, Marketing, Planung), hol den Bereich dazu: seine Werkzeuge stehen ab der nächsten Runde bereit. Nur, wenn keins der angebotenen Werkzeuge passt — nie als Ersatz für eine Antwort.',
    input_schema: {
      type: 'object',
      properties: {
        bereich: bereiche?.length
          ? { type: 'string', enum: [...bereiche], description: 'Der Bereich, dessen Werkzeuge du brauchst' }
          : { type: 'string', pattern: '^[a-z][a-z-]{0,39}$', description: 'Kennung des Bereichs' },
        warum: { type: 'string', maxLength: 200, description: 'Ein kurzer Satz, wofür' },
      },
      required: ['bereich'],
      additionalProperties: false,
    },
  } as WerkzeugDef;
}

export interface AnforderungEingang {
  bereich: unknown;
  /** Erlaubte Bereiche dieses Zugs (Modus, Sicht). */
  erlaubt: readonly string[];
  /** Werkzeuge des Bereichs in Vorrang-Reihenfolge. */
  werkzeugeVon: (bereich: string) => readonly string[];
  /** Darf die Person das Werkzeug haben (Rechte, Sicht, KI-Schalter)? */
  darf: (name: string) => boolean;
  /** Schon angeboten. */
  angeboten: ReadonlySet<string>;
  /** Wie oft in diesem Zug schon angefordert. */
  bisher: number;
}

export type Anforderung = { ok: true; bereich: string; neu: string[] } | { ok: false; satz: string };

/** Welche Werkzeuge kommen dazu? Rein — fügt nichts selbst hinzu. */
export function anforderungPruefen(e: AnforderungEingang): Anforderung {
  if (e.bisher >= ANFORDERN_JE_ZUG) return { ok: false, satz: `Höchstens ${ANFORDERN_JE_ZUG} Bereiche je Zug nachfordern — antworte mit dem, was du hast.` };
  if (typeof e.bereich !== 'string' || !e.erlaubt.includes(e.bereich)) return { ok: false, satz: 'Diesen Bereich gibt es in dieser Sicht nicht.' };
  const neu = e.werkzeugeVon(e.bereich).filter(n => !e.angeboten.has(n) && e.darf(n)).slice(0, NEU_JE_ANFORDERUNG);
  if (!neu.length) return { ok: false, satz: 'Die Werkzeuge dieses Bereichs hast du schon (oder sie sind für dieses Konto aus).' };
  return { ok: true, bereich: e.bereich, neu };
}

/** Satz ans Modell nach erfolgreicher Anforderung — nur Namen der Werkzeuge, keine Daten. */
export const anforderungSatz = (a: { bereich: string; neu: readonly string[] }): string =>
  `Bereich „${a.bereich}“ dazugeholt — ab jetzt verfügbar: ${a.neu.join(', ')}.`;
