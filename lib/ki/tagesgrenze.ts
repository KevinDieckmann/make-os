// ─── Tagesgrenze je Lauf-Art (23.12., Kosten-Paket Punkt 9) ─────────────────────────────────────────────────────────────────────────────────
// Ein Sicherheitsnetz gegen Ausreißer (Schleife im Takt, Fehlerwiederholung): je Lauf-Art (gespraech · aufruf · hintergrund) höchstens so viel
// Euro am Berliner Tag. Gerechnet aus dem KI-Protokoll des Tages (nur Zahlen: Modell, Token) — Preise aus dem Katalog (lib/manni/verbrauch.ts).
// Vorgabe: NUR der Hintergrund hat eine Grenze (3 € am Tag — mit Haiku 5.5 rund 20 Mio. Token, ein normaler Tag liegt weit darunter).
// Gespräch und Aufruf ohne Grenze, solange die Instanz keine setzt. Umgebung: MAKE_OS_KI_TAG_<LAUF>_EURO (z. B. MAKE_OS_KI_TAG_HINTERGRUND_EURO=5;
// 0 oder „aus“ = keine Grenze). Wird sie erreicht, sperrt askText mit `ki-gesperrt:tagesgrenze-<lauf>` — die Läufe nehmen ihr Regelwerk.
import type { KiLauf } from '@/lib/datenschutz/ki-lauf';

export const TAGESGRENZE_VORGABE_EURO: Readonly<Record<KiLauf, number | null>> = { gespraech: null, aufruf: null, hintergrund: 3 };

/** Grenze in Euro-Cent für eine Lauf-Art, oder null (keine). Rein. */
export function tagesgrenzeCent(lauf: KiLauf, env: Record<string, string | undefined> = process.env): number | null {
  const roh = env[`MAKE_OS_KI_TAG_${lauf.toUpperCase()}_EURO`];
  if (roh !== undefined && roh.trim() !== '') {
    const t = roh.trim().toLowerCase();
    if (t === 'aus' || t === '0') return null;
    const z = Number(t.replace(',', '.'));
    if (Number.isFinite(z) && z > 0) return Math.round(z * 100);
  }
  const v = TAGESGRENZE_VORGABE_EURO[lauf];
  return v === null ? null : Math.round(v * 100);
}

export interface TagesZeile { lauf: KiLauf; modell: string; ergebnis: string; tokenEin?: number; tokenAus?: number; kostenCent?: number; anbieter?: string }

/**
 * Summe der Kosten einer Lauf-Art in EURO-Cent. Rein. `kostenCent` im Protokoll ist schon Euro-Cent (ki-protokoll.ts) und zählt direkt; sonst
 * rechnet `preisUsd` (US-Cent) aus den Token, `inEuro` wandelt um.
 */
export function tagesKostenEuroCent(zeilen: readonly TagesZeile[], lauf: KiLauf, preisUsd: (modell: string, ein: number, aus: number) => number, inEuro: (usdCent: number) => number): number {
  let euro = 0, usd = 0;
  for (const z of zeilen) {
    if (z.lauf !== lauf || z.ergebnis !== 'ok') continue;
    if (typeof z.kostenCent === 'number') euro += z.kostenCent; else usd += preisUsd(z.modell, z.tokenEin ?? 0, z.tokenAus ?? 0);
  }
  return euro + inEuro(usd);
}

// Im Prozess 60 s gemerkt — nicht jede Anfrage liest die Tagesdatei.
let merker: { tag: string; bis: number; zeilen: TagesZeile[]; ueberlauf: number } | null = null;
export const _tagesgrenzeMerkerLeeren = (): void => { merker = null; };

/**
 * Ist die Tagesgrenze dieser Lauf-Art erreicht? Ohne Grenze kein Lesezugriff.
 * 23.12. (Prüfung): Für den HINTERGRUND sperrt ein Lesefehler (fail-closed — die Läufe haben ihr Regelwerk), und ein Überlauf des Tagesprotokolls
 * (mehr Zeilen, als es fasst) gilt als erreicht — sonst stiege die Summe gerade in einer Schleife nicht mehr. Gespräch und Aufruf: ein Lesefehler
 * sperrt nicht (dort sitzt die Person davor; Budget und KI-Tor gelten ohnehin).
 */
export async function tagesgrenzeErreicht(lauf: KiLauf, jetzt = new Date()): Promise<boolean> {
  const grenze = tagesgrenzeCent(lauf);
  if (grenze === null) return false;
  try {
    const [{ protokollTagName, tagVon }, { loadJson }, { kosten }, { inEuroCent }] = await Promise.all([
      import('@/lib/datenschutz/ki-protokoll'), import('@/lib/store/local-db'), import('@/lib/manni/verbrauch'), import('@/lib/ki/kosten'),
    ]);
    const tag = tagVon(jetzt);
    if (!merker || merker.tag !== tag || merker.bis < jetzt.getTime()) {
      const d = await loadJson<{ eintraege?: TagesZeile[]; ueberlauf?: number }>(protokollTagName(tag));
      merker = { tag, bis: jetzt.getTime() + 60_000, zeilen: Array.isArray(d?.eintraege) ? d.eintraege : [], ueberlauf: Number(d?.ueberlauf) || 0 };
    }
    if (lauf === 'hintergrund' && merker.ueberlauf > 0) return true;
    return tagesKostenEuroCent(merker.zeilen, lauf, (m, e, a) => kosten(m, e, a), inEuroCent) >= grenze;
  } catch { return lauf === 'hintergrund'; }
}
