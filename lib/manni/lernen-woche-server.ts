// ─── Manni lernt aus Rückmeldungen · Wochen-Rückblick — der Leser (22.12., MANNI_5X_PLAN.md › A6) ────────────────────────────────────────────
// Liest IMMER genau EINE Person in genau EINEM Bereich (Privat oder Business) — nie eine andere Person, nie den anderen Bereich:
//   Karten   `vorschlaegeFuer(person, …, bereich)` (Fächer ihres Haushalts in dieser Sicht) und davon NUR Karten mit GENAU diesem Bereich, die SIE
//            entschieden hat (Klärfach „unklar“ zählt nicht — es ist keinem Bereich zugeordnet).
//   Daumen · „Warum?“  nur ihre eigenen Manni-Threads dieses Bereichs (`faedenSeit`, eigene Ablage). Vom Antworttext gehen nur Merkmale weiter.
//   Läufe    `laeufeLesen(person)` + `laufImBereich` (dieselbe Filterstelle wie /api/agenten/laeufe).
//   Merksätze  `lies({ raum: person, bereich })` und davon nur die mit GENAU diesem Bereich (neutrale zählen nicht als neu im Bereich).
// Ergebnis „Was ich gelernt habe“ NUR als Vorschlag in `_inbox/` (Vertraulichkeit `privat-<person>` — die andere Person sieht ihn nie), einmal je
// Person, Bereich und Woche (`einmalig`), nichts an leeren Wochen. Der Lauf hängt am nächtlichen Brain-Lauf (lib/brain/konsolidierung.ts).

import { localDay } from '@/lib/zeit';
import {
  antwortMerkmale, gelerntKurz, hatRueckmeldung, imFenster, kartenArtVon, lernenAus, lernenText, lernenTitel, letzteSiebenTage, rueckblickAus, rueckblickText,
  vorigeWoche, BEREICH_NAME, type DaumenEintrag, type Fenster, type KarteEntschieden, type LaufEintrag, type LernBereich, type WarumEintrag, type WocheDaten,
} from './lernen-woche';

const PERSON = /^[a-z0-9-]{1,40}$/;

/** Darf die Person diesen Bereich sehen? (Konto-Sicht, fail-closed.) */
async function bereichErlaubt(person: string, bereich: LernBereich): Promise<boolean> {
  if (!PERSON.test(person)) return false;
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  const k = await kontoSicht(person).catch(() => null);
  if (!k || !k.imHaushalt) return false;
  return bereich === 'privat' ? k.privat : k.business;
}

/** Die Rohdaten EINER Person in EINEM Bereich im Fenster. null = kein Zugang zu diesem Bereich. */
export async function wocheDatenLesen(person: string, bereich: LernBereich, f: Pick<Fenster, 'von' | 'bis'>): Promise<WocheDaten | null> {
  if (!(await bereichErlaubt(person, bereich))) return null;
  const vonIso = `${f.von}T00:00:00.000Z`;

  // Karten: nur die eigenen Entscheidungen, nur GENAU dieser Bereich.
  const { vorschlaegeFuer } = await import('./stapel');
  const karten: KarteEntschieden[] = (await vorschlaegeFuer(person, undefined, bereich))
    .filter(v => v.bereich === bereich && v.entschiedenVon === person && imFenster(v.entschiedenAm, f)
      && (v.status === 'freigegeben' || v.status === 'abgelehnt' || v.status === 'fehlgeschlagen'))
    .map(v => ({ art: kartenArtVon(v), status: v.status as KarteEntschieden['status'], ...(v.grund ? { grund: v.grund } : {}), am: v.entschiedenAm! }));

  // Daumen und „Warum?“: nur eigene Manni-Threads GENAU dieses Bereichs. Der Antworttext bleibt hier — weiter gehen nur Merkmale.
  const daumen: DaumenEintrag[] = [];
  const warum: WarumEintrag[] = [];
  const { faedenSeit, bestandLesen } = await import('@/lib/agenten/faeden-server');
  const { daumenVon } = await import('@/lib/agenten/leistung');
  for (const faden of await faedenSeit(person, k => k.agent?.art === 'zoe' && k.bereich === bereich && k.besitzer === person, vonIso)) {
    for (const n of faden.nachrichten) {
      if (n.rolle !== 'agent') continue;
      const d = daumenVon(n);
      if (d && imFenster(d.am, f)) daumen.push({ wert: d.wert, ...(d.grund ? { grund: d.grund } : {}), am: d.am, merkmale: antwortMerkmale(n.text) });
      if (typeof n.warumAm === 'string' && imFenster(n.warumAm, f)) warum.push({ am: n.warumAm, werkzeuge: (n.werkzeuge ?? []).map(w => w.name).filter(x => /^[a-z][a-z0-9_]{0,39}$/.test(x)) });
    }
  }

  // Hintergrund-Läufe: dieselbe Bereichs-Filterstelle wie /api/agenten/laeufe. Nicht lesbar → null (der Rückblick sagt es offen).
  let laeufe: LaufEintrag[] | null = null;
  try {
    const { laeufeLesen } = await import('@/lib/agenten/laeufe');
    const { laufImBereich } = await import('@/lib/agenten/sicht');
    const fadenBereich = new Map<string, unknown>((await bestandLesen(person)).faeden.map(k => [k.id, k.bereich]));
    laeufe = (await laeufeLesen(person)).filter(l => imFenster(l.start, f) && laufImBereich(l, bereich, fadenBereich)).map(l => ({ status: l.status, start: l.start }));
  } catch { laeufe = null; }

  // Neue Merksätze der Person GENAU in diesem Bereich (nur gezählt).
  const { lies } = await import('./gedaechtnis');
  const merksaetzeNeu = (await lies({ raum: person, bereich, anzahl: 1200 }).catch(() => []))
    .filter(x => x.bereich === bereich && x.raum === person && imFenster(x.tag, f)).length;

  return { karten, daumen, warum, laeufe, merksaetzeNeu, gesparteMinuten: null };
}

/** Wo die angenommene Zusammenfassung im Brain landet (relativ zum Brain). */
export const LERNEN_ORDNER = '10. Lage/Manni Wochen';

/**
 * „Was ich gelernt habe“ der VORIGEN Woche für EINE Person in EINEM Bereich als Vorschlag in `_inbox/` — privat für die Person, einmal je Woche.
 * Nie direkt in Regeln oder Lernsätze. Wirft nie.
 */
export async function lernenAblegen(person: string, bereich: LernBereich, heute = localDay()): Promise<{ ok: boolean; abgelegt: boolean; grund?: string; id?: string }> {
  try {
    const f = vorigeWoche(heute);
    const d = await wocheDatenLesen(person, bereich, f);
    if (!d) return { ok: true, abgelegt: false, grund: 'kein Zugang' };
    const g = lernenAus(d);
    if (!hatRueckmeldung(g)) return { ok: true, abgelegt: false, grund: 'keine Rückmeldungen' };
    const { vorschlagAblegen } = await import('@/lib/brain/inbox');
    const r = await vorschlagAblegen({
      titel: lernenTitel(f, bereich, person), text: lernenText(g, f, bereich), ziel: 'neu', zielOrdner: LERNEN_ORDNER,
      begruendung: `Wochen-Zusammenfassung ${f.name} (${BEREICH_NAME[bereich]}): gerechnet aus Karten, Daumen und „Warum?“ — ohne KI. Wirkt erst nach dem Annehmen.`,
      quelle: 'Manni-Rückmeldungen (Freigabe-Stapel, Daumen, Warum?)', vertraulichkeit: `privat-${person}`, erstelltVon: 'zoe',
    }, { tag: f.von, einmalig: true });
    return r.ok ? { ok: true, abgelegt: !r.schonDa, id: r.id, ...(r.schonDa ? { grund: 'schon da' } : {}) } : { ok: false, abgelegt: false, grund: r.fehler };
  } catch (e) { return { ok: false, abgelegt: false, grund: e instanceof Error ? e.message.slice(0, 120) : 'Fehler' }; }
}

/** Der wöchentliche Lauf (im nächtlichen Brain-Lauf, idempotent je Woche): jede Person im Haushalt der Inhaber, je Bereich, den sie sieht. Nur Zahlen ins Log. */
export async function lernenWochenlauf(heute = localDay()): Promise<{ text: string; abgelegt: number }> {
  const { ladeKonten } = await import('@/lib/zugang/konten');
  const { kontenImHaushaltDerInhaber } = await import('@/lib/zugang/inhaber');
  let abgelegt = 0, fehler = 0;
  for (const k of kontenImHaushaltDerInhaber(await ladeKonten())) {
    for (const b of ['business', 'privat'] as const) {
      const r = await lernenAblegen(k.speicher, b, heute);
      if (r.abgelegt) abgelegt++;
      if (!r.ok) fehler++;
    }
  }
  return { abgelegt, text: `Manni-Lernen ${vorigeWoche(heute).name}: ${abgelegt} Vorschlag${abgelegt === 1 ? '' : 'e'}${fehler ? `, ${fehler} Fehler` : ''}` };
}

/** Rückblick + Gelerntes der letzten 7 Tage fürs Gespräch (Werkzeug `manni_woche`) — nur Zahlen und feste Sätze, keine eigenen Freitexte. */
export async function manniWocheText(person: string, bereich: LernBereich, teil: 'rueckblick' | 'gelernt' | 'beides', heute = localDay()): Promise<string | null> {
  const f = letzteSiebenTage(heute);
  const d = await wocheDatenLesen(person, bereich, f);
  if (!d) return null;
  const teile: string[] = [];
  if (teil !== 'gelernt') teile.push(rueckblickText(rueckblickAus(d), f, bereich));
  if (teil !== 'rueckblick') teile.push(`Was ich daraus lerne:\n${gelerntKurz(lernenAus(d))}`);
  teile.push('Die ausführliche Zusammenfassung legt Manni jede Woche als Vorschlag ins Brain (Brain › Vorschläge) — sie wirkt erst nach dem Annehmen.');
  return teile.join('\n\n');
}
