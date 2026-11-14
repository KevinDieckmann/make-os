// ─── Brevo — Rückmeldungen ohne Kontakt (14.11., N1, rein) ───────────────────────────────────────────────────────────────────
// Kevin 14.11.: „keine Daten dürfen ins Leere laufen.“ Ein Ereignis von Brevo (Zustellung, Rückläufer, Abmeldung …) an eine Adresse, die kein
// Kontakt (oder mehrere) trägt, wurde bisher nur gezählt (`ohneKontakt`). Jetzt steht es je Adresse in `brevo-unzugeordnet`:
//   · Adresse (verschlüsselt im Bestand, nie in einer Antwort — die Oberfläche sieht nur `adresseMaskiert`), Fingerabdruck als Schlüssel,
//     Arten mit Zähler, erstes/letztes Ereignis, „mehrdeutig“ (mehrere Kontakte tragen sie).
//   · Feste Frist 90 Tage nach dem letzten Ereignis (Löschfristen-Lauf), Obergrenze `UNZUGEORDNET_MAX` — darüber zählt `verworfen` sichtbar mit
//     (die Sperrliste, die Werbesperre und die Firmen-Rückläufer laufen davon unabhängig; nur die Liste „bitte zuordnen“ ist begrenzt).
//   · Wege: „Kontakt suchen“ (Adresse an einen vorhandenen Kontakt hängen), „anlegen“ (neuer Kontakt nur mit der Adresse), „ignorieren“.
//     Sobald ein Kontakt die Adresse trägt, fällt der Eintrag beim Lesen weg.

import type { RmArt } from './rueckmeldung-text';
import { RM_ARTEN } from './rueckmeldung-text';

export const UNZUGEORDNET = 'brevo-unzugeordnet';
export const UNZUGEORDNET_TAGE = 90;
export const UNZUGEORDNET_MAX = 500;

export interface UnzugeordnetEintrag {
  /** Fingerabdruck der Adresse (Schlüssel, auch für die Antwort). */
  h: string;
  /** Die Adresse selbst — nur im (verschlüsselten) Bestand, nie in einer Antwort. */
  adresse: string;
  arten: Partial<Record<RmArt, number>>;
  erstes: string;
  letztes: string;
  mehrdeutig?: true;
  /** „ignorieren“: bleibt bis zur Frist liegen (damit dieselbe Adresse nicht sofort wieder auftaucht), zeigt sich aber nicht. */
  ignoriertAm?: string;
}
export interface UnzugeordnetBestand { v: 1; eintraege: UnzugeordnetEintrag[]; verworfen: number }
export const leerUnzugeordnet = (): UnzugeordnetBestand => ({ v: 1, eintraege: [], verworfen: 0 });

/** Für die Oberfläche — nie die Adresse. */
export interface UnzugeordnetZeile { h: string; maske: string; arten: Partial<Record<RmArt, number>>; erstes: string; letztes: string; mehrdeutig: boolean }

export function unzugeordnetSaeubern(roh: unknown): UnzugeordnetBestand {
  if (!roh || typeof roh !== 'object') return leerUnzugeordnet();
  const o = roh as Partial<UnzugeordnetBestand>;
  const eintraege: UnzugeordnetEintrag[] = [];
  for (const e of Array.isArray(o.eintraege) ? o.eintraege : []) {
    if (!e || typeof e.h !== 'string' || typeof e.adresse !== 'string' || typeof e.erstes !== 'string' || typeof e.letztes !== 'string') continue;
    const arten: Partial<Record<RmArt, number>> = {};
    for (const a of RM_ARTEN) { const n = Number(e.arten?.[a]); if (Number.isFinite(n) && n > 0) arten[a] = Math.floor(n); }
    eintraege.push({ h: e.h, adresse: e.adresse, arten, erstes: e.erstes, letztes: e.letztes, ...(e.mehrdeutig ? { mehrdeutig: true as const } : {}), ...(typeof e.ignoriertAm === 'string' ? { ignoriertAm: e.ignoriertAm } : {}) });
  }
  return { v: 1, eintraege, verworfen: Math.max(0, Math.floor(Number(o.verworfen) || 0)) };
}

/** Neue Ereignisse aufnehmen (idempotent je Ereignis ist nicht nötig: die Schlange liefert jedes Ereignis genau einmal). */
export function unzugeordnetAufnehmenRein(
  b: UnzugeordnetBestand, neu: readonly { adresse: string; art: RmArt; am: string; mehrdeutig: boolean }[], fingerabdruck: (adresse: string) => string,
): UnzugeordnetBestand {
  if (!neu.length) return b;
  const map = new Map<string, UnzugeordnetEintrag>(b.eintraege.map(e => [e.h, { ...e, arten: { ...e.arten } }]));
  let verworfen = b.verworfen;
  for (const x of neu) {
    const h = fingerabdruck(x.adresse);
    const alt = map.get(h);
    if (!alt) {
      if (map.size >= UNZUGEORDNET_MAX) { verworfen++; continue; }
      map.set(h, { h, adresse: x.adresse, arten: { [x.art]: 1 }, erstes: x.am, letztes: x.am, ...(x.mehrdeutig ? { mehrdeutig: true as const } : {}) });
      continue;
    }
    alt.arten[x.art] = (alt.arten[x.art] ?? 0) + 1;
    if (x.am < alt.erstes) alt.erstes = x.am;
    if (x.am > alt.letztes) alt.letztes = x.am;
    if (x.mehrdeutig) alt.mehrdeutig = true;
  }
  return { v: 1, eintraege: [...map.values()], verworfen };
}

/** Frist: Einträge, deren letztes Ereignis älter als `UNZUGEORDNET_TAGE` ist, fallen weg. */
export function unzugeordnetFrist(b: UnzugeordnetBestand, jetztMs: number): { bestand: UnzugeordnetBestand; entfernt: number } {
  const grenze = new Date(jetztMs - UNZUGEORDNET_TAGE * 86_400_000).toISOString();
  const eintraege = b.eintraege.filter(e => e.letztes >= grenze);
  return { bestand: { ...b, eintraege }, entfernt: b.eintraege.length - eintraege.length };
}

/** Was die Oberfläche sieht: ohne Ignorierte, ohne Adressen, die inzwischen ein Kontakt trägt (`bekannt`), neueste zuerst. */
export function unzugeordnetZeilen(b: UnzugeordnetBestand, bekannt: ReadonlySet<string>, maskiere: (adresse: string) => string): UnzugeordnetZeile[] {
  return b.eintraege
    .filter(e => !e.ignoriertAm && !bekannt.has(e.adresse))
    .sort((a, c) => (a.letztes < c.letztes ? 1 : -1))
    .map(e => ({ h: e.h, maske: maskiere(e.adresse), arten: e.arten, erstes: e.erstes, letztes: e.letztes, mehrdeutig: !!e.mehrdeutig }));
}
