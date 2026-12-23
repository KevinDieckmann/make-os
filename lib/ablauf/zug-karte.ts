// ─── Ablauf: einen Zug als Karte in den Freigabe-Stapel legen (18.12., Paket A1 „Vertrieb komplett“) ─────────────────────────────────────
// Dasselbe Muster wie die Power Hour (arten/power-hour.ts): ein Zug, der ein Ja braucht (Werbesperre, Lead parken/raus, alles nach fremdem Text), wird
// als Karte `ablauf_weiter` mit der GENAUEN Eingabe des Zugs abgelegt; der Schritt steht dann auf `wartet_ja`. Erst das Ja führt den Zug aus (dann mit
// `freigegebenVon`/`vorschlagId`). Der Kern kennt keine Art beim Namen — die Arten rufen diese Hilfe. Titel und „nachher“ kommen von der Art (ohne Text Dritter).
// Die Gruppe nennt die Art (`KartenZug.gruppe`), ohne Angabe `markttraktion` (Gegenprüfung 18.12., Punkt 6).

import type { AblaufErgebnis, AblaufKontext, AblaufZug } from './typen';

export interface KartenZug {
  ablaufId: string;
  titel: string;
  nachher: string;
  /** Die Eingabe des Zugs, wie sie beim Ja wieder an `ablauf_weiter` geht (nur Kennungen, Zahlen und die eigenen Angaben der Person). */
  eingabe: Record<string, unknown>;
  /** Kurz am Schritt, z. B. „wartet auf dein Ja“. */
  zusatz: string;
  /** Satz an Manni — nur Kennungen. */
  meldung: (vorschlagId: string) => string;
  /**
   * Rechteklasse der WIRKUNG (Gegenprüfung 18.12., Befund 1; Vorbild `terminRechte`): Vorgabe `intern`. Kaum umkehrbare Wirkungen (Werbesperre)
   * tragen `loeschen` — dann gibt nur der Klick aus der eigenen Sitzung mit Stand frei, nie Kanal (Telegram/WhatsApp) oder Wort (`freigabeWegPruefen`).
   */
  rechte?: KartenRechte;
  /**
   * Gruppe der Karte (Gegenprüfung 18.12., Punkt 6): fehlt sie, gilt `markttraktion` (Vertriebs-Arten, Netzwerk, Events — unverändert). Arten anderer
   * Fachbereiche nennen ihre Gruppe (Unternehmen: `business`); der Bereich des Stapel-Fachs folgt aus ihr (`kartenBereich`).
   */
  gruppe?: string;
}

/** Vorgabe-Gruppe, wenn eine Art keine nennt — die Vertriebs-Arten bleiben, wie sie waren. */
export const KARTEN_GRUPPE_VORGABE = 'markttraktion';
/** Privat-Gruppen (wie lib/manni/bereich.ts PRIVAT_GRUPPEN + Abläufe Privat) — alles andere ist Business; `zugAlsKarte` ist der Weg der Business-Arten. */
const PRIVAT_KARTEN_GRUPPEN: ReadonlySet<string> = new Set(['gesundheit', 'haushalt', 'familie']);
/** Rein (getestet): Gruppe und Bereich einer Karte aus dem Zug. */
export function kartenGruppe(z: Pick<KartenZug, 'gruppe'>): { gruppe: string; bereich: 'business' | 'privat' } {
  const gruppe = typeof z.gruppe === 'string' && z.gruppe.trim() ? z.gruppe.trim() : KARTEN_GRUPPE_VORGABE;
  return { gruppe, bereich: PRIVAT_KARTEN_GRUPPEN.has(gruppe) ? 'privat' : 'business' };
}

export type KartenRechte = 'intern' | 'aussen' | 'geld' | 'loeschen';

/** Eingabe der Karte: Ablauf + Gegenprobe des aktuellen Schritts (`k.schritt`, setzt der Kern) + die Eingabe des Zugs. */
export const kartenEingabe = (k: Pick<AblaufKontext, 'schritt'>, z: Pick<KartenZug, 'ablaufId' | 'eingabe'>): Record<string, unknown> =>
  ({ ablauf: z.ablaufId, ...(k.schritt ? { schritt: k.schritt } : {}), ...z.eingabe });

/** Muss dieser Zug als Karte gehen? Ein Ja aus dem Stapel und der Klick in der eigenen Sitzung wirken direkt; sonst `immerKarte` oder fremder Text. */
export const brauchtKarte = (k: Pick<AblaufKontext, 'freigegebenVon' | 'sitzung' | 'fremdGelesen'>, immerKarte = false): boolean =>
  !k.freigegebenVon && !k.sitzung && (immerKarte || !!k.fremdGelesen);

export async function zugAlsKarte(k: AblaufKontext, z: KartenZug): Promise<AblaufErgebnis<AblaufZug>> {
  const { lege } = await import('@/lib/manni/stapel');
  const { gruppe, bereich } = kartenGruppe(z);
  const v = await lege({
    werkzeug: 'ablauf_weiter', gruppe,
    titel: `${k.fremdGelesen ? 'Prüfen · ' : ''}${z.titel}`.slice(0, 160),
    nachher: z.nachher,
    eingabe: kartenEingabe(k, z),
    person: k.person, quelle: 'gespraech', rechte: z.rechte ?? 'intern',
    ...(k.fremdGelesen ? { fremdGelesen: true as const } : {}),
  }, { gespraech: bereich });
  if (k.person) await (await import('./karte-ersetzen')).aeltereSchrittKartenErsetzen(k.person, z.ablaufId, k.schritt ?? null, v.id);
  return { ok: true, schritt: 'wartet_ja', vorschlagId: v.id, zusatz: z.zusatz, meldung: z.meldung(v.id) };
}
