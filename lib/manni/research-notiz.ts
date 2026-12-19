// ─── Manni › Research-Ergebnis bleibt liegen (19.12.) ───────────────────────────────────────────────────────────────────────────────────
// `run_agent` → Research liefert ins Gespräch nur den Anfang (2.200 Zeichen, lib/manni/agenten.ts) und speicherte bisher nichts — das volle Ergebnis
// war nach dem Zug weg. Jetzt legt Manni nach einem gelungenen Research das VOLLE Ergebnis als Karte „Als Notiz im Brain ablegen“ in den
// Freigabe-Stapel — über das vorhandene Werkzeug `notiz_anlegen` (im Gespräch IMMER Vorschlag, lib/manni/gespraech-schutz.ts `IMMER_VORSCHLAG`) und
// über die eine Hülle `fuehreAus` (Team-Konto, KI-Schalter, Vertrag, Sicht, Protokoll). Geschrieben wird erst auf das Ja der Person.
//   · Text Dritter: das Ergebnis stammt aus dem Netz. Die Karte trägt die Marke `fremdGelesen`; ans Modell geht davon NICHTS zusätzlich (das
//     Gespräch bekommt weiter nur den gekürzten, mit `fremd('web', …)` gekapselten Anfang). Die Notiz sagt im Kopf, woher sie stammt; wer sie später
//     liest (`lies_notiz`, `suche_wissen`), bekommt sie wie jede Notiz gekapselt (Fremd-Quelle „notizen“).
//   · Nie still kürzen: fürs Anlegen einer Notiz gibt es keine Grenze im Bestand (Schema von `notiz_anlegen` und `legeAn` kennen keine); ein Research
//     ist durch die Antwortlänge seiner Route begrenzt (5.000 Token, rund 20.000 Zeichen). Darum EINE Notiz mit dem ganzen Text. Eine eigene Decke
//     hält die Karte handhabbar (`RESEARCH_NOTIZ.zeichen` = 30.000, dieselbe Größe wie ein Lese-Abruf von Manni): darüber wird sauber an Absätzen
//     GETEILT („Teil x von n“, je Teil eine Karte) — nie abgeschnitten; über `teileMax` Teilen wird nichts abgelegt und das steht im Satz.
//   · Bereich: der des Gesprächs (Server). Im Modus Privat entsteht die Notiz privat (nur die Person selbst sieht sie), sonst intern.
// Nach dem Ja steht die Notiz im Brain und lässt sich auf der Bühne öffnen (Art `notiz`: „öffne Notiz <Titel>“ bzw. `ansicht_zeigen`).
// Wächter: tests/manni-gegenstand-research.test.ts.

export const RESEARCH_QUELLE = 'Research';
export const RESEARCH_KARTE = 'Als Notiz im Brain ablegen';
export const RESEARCH_NOTIZ = {
  /** Höchstens so viele Zeichen Ergebnis je Notiz — darüber wird geteilt, nie gekürzt. */
  zeichen: 30_000,
  /** Höchstens so viele Teile — darüber wird nichts abgelegt (der Satz sagt es). */
  teileMax: 4,
  /** Länge des Themas im Titel (der Dateiname trägt höchstens 100 Zeichen; das ganze Thema steht im Kopf der Notiz). */
  themaZeichen: 70,
} as const;

/** Was ein gelungener Research-Lauf zurückgibt (lib/manni/agenten.ts `AgentLauf.research`) — der Text ungekürzt. */
export interface ResearchErgebnis { thema: string; text: string; web: boolean }
export interface ResearchNotiz { titel: string; text: string }

const zahl = (n: number) => n.toLocaleString('de-DE');

/** Rein: Titel der Notiz aus dem Thema — „Research <Thema>“, ohne Zeichen, die ein Dateiname nicht trägt; langes Thema endet an einer Wortgrenze mit „…“. */
export function researchTitel(thema: string): string {
  const t = String(thema ?? '').replace(/[\/\\:*?"<>|#\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return RESEARCH_QUELLE;
  if (t.length <= RESEARCH_NOTIZ.themaZeichen) return `${RESEARCH_QUELLE} ${t}`;
  const fenster = t.slice(0, RESEARCH_NOTIZ.themaZeichen);
  const schnitt = fenster.lastIndexOf(' ');
  return `${RESEARCH_QUELLE} ${(schnitt >= RESEARCH_NOTIZ.themaZeichen / 2 ? fenster.slice(0, schnitt) : fenster).trimEnd()}…`;
}

/** Rein: den Text in Stücke ≤ `max` teilen — an Absatz-, sonst Zeilen-, sonst Wortgrenzen; zusammengesetzt fehlt kein Zeichen außer Leerraum an den Nähten. */
export function researchStuecke(text: string, max: number = RESEARCH_NOTIZ.zeichen): string[] {
  const aus: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const fenster = rest.slice(0, max);
    const ab = Math.floor(max / 2);
    const schnitt = [fenster.lastIndexOf('\n\n'), fenster.lastIndexOf('\n'), fenster.lastIndexOf(' ')].find(i => i >= ab) ?? max;
    aus.push(rest.slice(0, schnitt).trimEnd());
    rest = rest.slice(schnitt).trimStart();
  }
  if (rest) aus.push(rest);
  return aus;
}

/**
 * Rein: die Notiz(en) zum Ergebnis — eine, solange der Text in `RESEARCH_NOTIZ.zeichen` passt, sonst sauber geteilt. `null`: leer oder mehr als
 * `teileMax` Teile (dann wird nichts abgelegt). Jede Notiz nennt im Kopf Quelle, Thema, Länge und — geteilt — ihren Teil.
 */
export function researchNotizen(e: ResearchErgebnis): ResearchNotiz[] | null {
  const text = String(e.text ?? '').trim();
  if (!text) return null;
  const stuecke = researchStuecke(text);
  const n = stuecke.length;
  if (n > RESEARCH_NOTIZ.teileMax) return null;
  const titel = researchTitel(e.thema);
  const thema = String(e.thema ?? '').replace(/\s+/g, ' ').trim();
  return stuecke.map((s, i) => ({
    titel: n > 1 ? `${titel} (Teil ${i + 1} von ${n})` : titel,
    text: [
      [
        `> Quelle: ${RESEARCH_QUELLE} — ${e.web ? 'Web-Recherche' : 'Recherche ohne Web-Suche'} durch den Research-Agenten. Text aus dem Netz, nicht geprüft; KI-erzeugt.`,
        ...(thema ? [`> Thema: ${thema}`] : []),
        n > 1 ? `> Teil ${i + 1} von ${n} — das Ergebnis hat ${zahl(text.length)} Zeichen und ist auf ${n} Notizen verteilt (je höchstens ${zahl(RESEARCH_NOTIZ.zeichen)}); nichts ist gekürzt.` : `> Vollständiges Ergebnis (${zahl(text.length)} Zeichen).`,
      ].join('\n'),
      s,
    ].join('\n\n'),
  }));
}

/** Rein: der Satz an die Person — was liegt (oder warum nichts liegt). Nie „gespeichert“, solange das Ja fehlt. */
export function researchSatz(e: ResearchErgebnis, notizen: ResearchNotiz[] | null, gelegt: number): string {
  const laenge = zahl(String(e.text ?? '').trim().length);
  if (!notizen) return `Das vollständige Ergebnis (${laenge} Zeichen) ist zu lang, um es als Notiz vorzuschlagen (höchstens ${RESEARCH_NOTIZ.teileMax} Teile zu je ${zahl(RESEARCH_NOTIZ.zeichen)} Zeichen) — abgelegt ist nichts, hier steht nur der Anfang.`;
  if (!gelegt) return `Das vollständige Ergebnis (${laenge} Zeichen) konnte ich nicht als Notiz-Karte vorbereiten — abgelegt ist nichts, hier steht nur der Anfang.`;
  const offen = notizen.length - gelegt;
  const basis = notizen.length === 1
    ? `Das vollständige Ergebnis (${laenge} Zeichen) liegt als Karte „${RESEARCH_KARTE}“ im Freigabe-Stapel — noch nichts gespeichert. Nach deinem Ja steht es im Brain; „öffne Notiz ${notizen[0].titel}“ holt es dann auf die Bühne.`
    : `Das vollständige Ergebnis (${laenge} Zeichen) liegt in ${gelegt} Teilen als Karten „${RESEARCH_KARTE}“ im Freigabe-Stapel (je Teil höchstens ${zahl(RESEARCH_NOTIZ.zeichen)} Zeichen, nichts gekürzt) — noch nichts gespeichert. Nach deinem Ja stehen sie im Brain.`;
  return offen > 0 ? `${basis} ${offen} ${offen === 1 ? 'Teil ließ' : 'Teile ließen'} sich nicht vorbereiten.` : basis;
}

type Bereich = 'privat' | 'business';

/**
 * Das volle Ergebnis als Karte(n) in den Freigabe-Stapel der Person legen — über `fuehreAus('notiz_anlegen', …, { vorschlagen: true })`. Schreibt
 * NICHTS ins Brain. `bereich`/`sicht` kommen vom Server (Bereich des Gesprächs); ohne Person keine Karte. Wirft nie.
 */
export async function researchNotizVorschlagen(
  e: ResearchErgebnis,
  o: { origin: string; person: string | null | undefined; bereich?: Bereich | null; sicht?: Bereich | null },
): Promise<{ vorschlagIds: string[]; satz: string }> {
  if (!o.person) return { vorschlagIds: [], satz: '' };
  const notizen = researchNotizen(e);
  if (!String(e.text ?? '').trim()) return { vorschlagIds: [], satz: '' };
  const ids: string[] = [];
  if (notizen) {
    const { fuehreAus } = await import('./ausfuehren');
    const privat = (o.sicht ?? o.bereich) === 'privat';
    for (const n of notizen) {
      try {
        const r = await fuehreAus('notiz_anlegen', { titel: n.titel, text: n.text, ...(privat ? { privat: true } : {}) }, o.origin, {
          person: o.person as import('./raum').Person, vorschlagen: true, quelle: 'lauf', fremdGelesen: true,
          anlass: `${RESEARCH_KARTE} · Quelle: ${RESEARCH_QUELLE} · vollständiges Ergebnis`,
          ...(o.bereich ? { bereich: o.bereich } : {}), ...(o.sicht ? { sicht: o.sicht } : {}),
        });
        if (r.gestapelt && r.vorschlagId) ids.push(r.vorschlagId);
      } catch { /* eine Karte weniger — der Satz sagt, wie viele liegen */ }
    }
  }
  return { vorschlagIds: ids, satz: researchSatz(e, notizen, ids.length) };
}
