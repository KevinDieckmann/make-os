// Server-Teil des Vertriebs-Wochenberichts (Regeln rein in lib/manni/vertrieb-woche.ts). NUR lesen — die App schreibt hier nie.
// Ort: der Vault des Brains (`BRAIN`, auf dem Server `MAKE_VAULT_DIR` = /vault) › `_App/AI Akquise/<Mandant>/Vertrieb/`.
// Symlinks werden nicht verfolgt (nur echte Ordner/Dateien unter dem Vault). Fehler → null, nie ein Absturz des Kontexts.

import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { BRAIN } from '@/lib/manni/vault';
import { isoWoche } from '@/lib/zeit/kalender-kern';
import { istVertriebsBericht, juengsteWoche, VERTRIEB_ORDNER, VERTRIEB_UNTERORDNER, wochenAlt } from './vertrieb-woche';

export interface VertriebsBericht { woche: string; texte: string[]; wochenAlt: number }

const echterOrdner = async (p: string) => { try { const s = await lstat(p); return s.isDirectory() && !s.isSymbolicLink(); } catch { return false; } };

/** Der jüngste Wochenbericht (alle Mandanten-Ordner dieser Woche) — oder null, wenn keiner da ist. */
export async function vertriebsBerichtLesen(heute: string, wurzel: string = BRAIN): Promise<VertriebsBericht | null> {
  const basis = path.join(wurzel, ...VERTRIEB_ORDNER);
  if (!(await echterOrdner(basis))) return null;
  const dateien: { pfad: string; name: string }[] = [];
  for (const mandant of await readdir(basis).catch(() => [] as string[])) {
    const ordner = path.join(basis, mandant, VERTRIEB_UNTERORDNER);
    if (mandant.startsWith('.') || !(await echterOrdner(path.join(basis, mandant))) || !(await echterOrdner(ordner))) continue;
    for (const name of await readdir(ordner).catch(() => [] as string[])) dateien.push({ pfad: path.join(ordner, name), name });
  }
  const j = juengsteWoche(dateien);
  if (!j) return null;
  const texte: string[] = [];
  for (const p of j.pfade) {
    try {
      const s = await lstat(p);
      if (!s.isFile() || s.isSymbolicLink()) continue;
      const t = await readFile(p, 'utf8');
      if (istVertriebsBericht(t, j.woche)) texte.push(t);
    } catch { /* nächste Datei */ }
  }
  if (!texte.length) return null;
  const { kw, jahr } = isoWoche(heute);
  return { woche: j.woche, texte, wochenAlt: wochenAlt(j.woche, `${jahr}-W${String(kw).padStart(2, '0')}`) };
}
