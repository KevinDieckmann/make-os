// ─── MAKE OS — Welt: Luftbilder der Städte auf der Platte (19.12.2026, Vision Control › Stadt-Blick) — nur Server ──────────────────────
// Die Bilder sind öffentliche Luftbilder (Lizenzen in lib/welt/staedte.json), kein Personenbezug, nicht verschlüsselt. Sie liegen NICHT im Repo
// und nicht in `public/` (Next liefert dort nur, was beim Bauen da war), sondern in einem eigenen Ordner der Instanz: `MAKE_OS_WELT_BILDER`,
// sonst `<Arbeitsordner>/.welt-bilder` — gefüllt von scripts/welt-bilder-laden.mjs. Ein Pfad entsteht NUR aus Kennungen des Verzeichnisses
// (`bildBekannt`), nie aus einer Eingabe; der fertige Pfad muss im Ordner liegen.
import fs from 'node:fs/promises';
import path from 'node:path';
import { STAEDTE, KARTE, KENNUNG, bildBekannt, type BildStufe } from './staedte';

export const weltBilderOrdner = (): string => path.resolve(process.env.MAKE_OS_WELT_BILDER || path.join(process.cwd(), '.welt-bilder'));

/** Der Pfad eines Bildes — oder null, wenn Stadt/Ort/Stufe nicht im Verzeichnis stehen. */
export function bildPfad(stadt: string, ort: string, stufe: BildStufe): string | null {
  if (!KENNUNG.test(stadt) || !KENNUNG.test(ort) || !bildBekannt(stadt, ort, stufe)) return null;
  const basis = weltBilderOrdner();
  const p = path.resolve(basis, stadt, `${ort}-${stufe}.jpg`);
  return p.startsWith(basis + path.sep) ? p : null;
}

const da = (p: string | null) => (p ? fs.stat(p).then(s => s.isFile() && s.size > 0, () => false) : Promise.resolve(false));

/** Welche Städte und Orte diese Instanz zeigen kann (je Ort: ob die Vorschau und das scharfe Bild liegen). */
export async function verfuegbar(): Promise<{ stadt: string; karte: boolean; orte: { id: string; vorschau: boolean; scharf: boolean }[] }[]> {
  const raus = [];
  for (const s of STAEDTE) {
    const karte = await da(bildPfad(s.id, KARTE, '2k'));
    if (!karte) continue;
    const orte = await Promise.all(s.orte.map(async o => ({ id: o.id, vorschau: await da(bildPfad(s.id, o.id, '2k')), scharf: await da(bildPfad(s.id, o.id, '8k')) })));
    raus.push({ stadt: s.id, karte, orte });
  }
  return raus;
}
