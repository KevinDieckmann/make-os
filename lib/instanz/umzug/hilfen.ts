// ─── Privat-Umzug: Bausteine für Teilregeln (rein) ─────────────────────────────────────────────────────────────────────────
import { istObj, text, type Seite, type Teilung } from './typen';

export type Ziel = Seite | 'beide' | 'weg';
export const BEIDE: Ziel = 'beide';

const hat = (z: Ziel, s: Seite) => z === s || z === 'beide';
const kennung = (e: unknown, i: number): string => (istObj(e) ? text(e.id) ?? text(e.uid) ?? `#${i}` : `#${i}`);

/** Eine Liste nach einer Zuordnung je Eintrag teilen. `umformen` liefert die Fassung je Seite (z. B. schlanke Kopie). */
export function listeTeilen<T>(
  l: unknown, zu: (e: T, i: number) => Ziel, umformen?: (e: T, s: Seite) => T,
): { privat: T[]; business: T[]; weg: string[]; zahl: Record<Ziel, number> } {
  const out = { privat: [] as T[], business: [] as T[], weg: [] as string[], zahl: { privat: 0, business: 0, beide: 0, weg: 0 } as Record<Ziel, number> };
  if (!Array.isArray(l)) return out;
  l.forEach((e, i) => {
    const z = zu(e as T, i);
    out.zahl[z]++;
    if (z === 'weg') { out.weg.push(kennung(e, i)); return; }
    for (const s of ['privat', 'business'] as Seite[]) if (hat(z, s)) out[s].push(umformen ? umformen(e as T, s) : e as T);
  });
  return out;
}

/** Ein Objekt-Eintrag (Record) nach Schlüssel teilen. */
export function recordTeilen<T>(r: unknown, zu: (wert: T, schluessel: string) => Ziel, umformen?: (wert: T, s: Seite, schluessel: string) => T) {
  const out = { privat: {} as Record<string, T>, business: {} as Record<string, T>, weg: [] as string[], zahl: { privat: 0, business: 0, beide: 0, weg: 0 } as Record<Ziel, number> };
  if (!istObj(r)) return out;
  for (const [k, v] of Object.entries(r)) {
    const z = zu(v as T, k);
    out.zahl[z]++;
    if (z === 'weg') { out.weg.push(k); continue; }
    for (const s of ['privat', 'business'] as Seite[]) if (hat(z, s)) out[s][k] = umformen ? umformen(v as T, s, k) : v as T;
  }
  return out;
}

export type ListenRegeln = Record<string, (e: Record<string, unknown>, i: number) => Ziel>;

/**
 * Ein Bestand `{ liste1: [...], liste2: [...], sonst: … }`: die genannten Listen werden geteilt, alle anderen Schlüssel gehen auf beide Seiten
 * (bzw. nach `uebrige`). Zähler je Liste und Seite; die Kennungen weggefallener Einträge in `weg` als `<liste>:<id>`.
 */
export function objektTeilen(
  roh: unknown, listen: ListenRegeln,
  o: { uebrige?: (schluessel: string) => Ziel; umformen?: Record<string, (e: Record<string, unknown>, s: Seite) => Record<string, unknown>> } = {},
): Teilung {
  if (!istObj(roh)) return { privat: roh, business: roh, hinweise: ['Bestand hat nicht die erwartete Form — auf beide Seiten kopiert'] };
  const privat: Record<string, unknown> = {}, business: Record<string, unknown> = {};
  const weg: string[] = [], zahlen: Record<string, number> = {};
  for (const [k, v] of Object.entries(roh)) {
    const r = listen[k];
    if (r && Array.isArray(v)) {
      const t = listeTeilen<Record<string, unknown>>(v, (e, i) => (istObj(e) ? r(e, i) : 'beide'), o.umformen?.[k]);
      privat[k] = t.privat; business[k] = t.business;
      weg.push(...t.weg.map(id => `${k}:${id}`));
      zahlen[`${k}.privat`] = t.privat.length; zahlen[`${k}.business`] = t.business.length;
      if (t.weg.length) zahlen[`${k}.weg`] = t.weg.length;
      continue;
    }
    const z = o.uebrige ? o.uebrige(k) : 'beide';
    if (z === 'weg') { weg.push(k); continue; }
    if (hat(z, 'privat')) privat[k] = v;
    if (hat(z, 'business')) business[k] = v;
  }
  return { privat, business, weg, zahlen };
}

/** Kennungen eines Objekt-Bestands: `<liste>:<id>` für Listen, `<schluessel>` sonst. */
export function objektEintraege(wert: unknown): string[] {
  if (!istObj(wert)) return wert === undefined ? [] : ['*'];
  const l: string[] = [];
  for (const [k, v] of Object.entries(wert)) {
    if (Array.isArray(v)) v.forEach((e, i) => l.push(`${k}:${kennung(e, i)}`));
    else l.push(k);
  }
  return l;
}
/** Kennungen eines Record-Felds `feld`: `<feld>:<schluessel>`; sonst wie objektEintraege. */
export function recordEintraege(wert: unknown, felder: string[]): string[] {
  if (!istObj(wert)) return wert === undefined ? [] : ['*'];
  const l: string[] = [];
  for (const [k, v] of Object.entries(wert)) {
    if (felder.includes(k) && istObj(v)) for (const s of Object.keys(v)) l.push(`${k}:${s}`);
    else if (Array.isArray(v)) v.forEach((e, i) => l.push(`${k}:${kennung(e, i)}`));
    else l.push(k);
  }
  return l;
}
export const seiteZiel = (s: Seite | undefined, sonst: Ziel = 'business'): Ziel => s ?? sonst;
export const seitenZiel = (s: Set<Seite> | undefined, sonst: Ziel = 'business'): Ziel =>
  !s || !s.size ? sonst : s.size === 2 ? 'beide' : [...s][0];
