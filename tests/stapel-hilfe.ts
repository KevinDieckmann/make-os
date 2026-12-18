// ─── Test-Hilfe: der Freigabe-Stapel über alle Ablagen (18.12., lib/manni/stapel-ablage.ts) ───────────────────────────────────
// Seit 18.12. liegt der Stapel je Haushalt und Bereich in `zoe-stapel--<haushalt>--business|privat|unklar`; der Altbestand `zoe-stapel`
// wird nur noch gelesen. Tests, die „den Stapel“ roh lesen oder leeren, nehmen diese Hilfe statt `loadJson('zoe-stapel')`.
// Dynamische Importe: der Datenordner (MAKE_OS_DATEN_DIR) steht erst nach dem Setzen im Test fest.

type Roh = { vorschlaege: never[] };

/** Alle Vorschläge roh (ohne Sicht-Umrechnung): Fächer aller Haushalte + Altbestand, je Kennung einer — wie `lies()` geordnet. */
export async function stapelRoh<S = { vorschlaege: Record<string, unknown>[] }>(): Promise<S> {
  const db = await import('@/lib/store/local-db');
  const { STAPEL_ALT, stapelFaecherAlle } = await import('@/lib/manni/stapel-ablage');
  const { stapelVereinen } = await import('@/lib/manni/stapel');
  const listen: never[][] = [];
  for (const n of [...(await stapelFaecherAlle()), STAPEL_ALT]) listen.push((await db.loadJson<Roh>(n))?.vorschlaege ?? []);
  return { vorschlaege: stapelVereinen(listen) } as unknown as S;
}

/** Den ganzen Stapel leeren: Altbestand und alle Fächer (nur in Tests). */
export async function stapelLeeren(): Promise<void> {
  const db = await import('@/lib/store/local-db');
  const { STAPEL_ALT, stapelFaecherAlle } = await import('@/lib/manni/stapel-ablage');
  for (const n of [STAPEL_ALT, ...(await stapelFaecherAlle())]) await db.saveJson(n, { vorschlaege: [] });
}

/** Einen Eintrag im Bestand ändern, in dem er liegt (Fach oder Altbestand) — nur in Tests (z. B. Anspruch künstlich altern lassen). */
export async function stapelEintragAendern(id: string, f: (v: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
  const db = await import('@/lib/store/local-db');
  const { STAPEL_ALT, stapelFaecherAlle } = await import('@/lib/manni/stapel-ablage');
  for (const n of [...(await stapelFaecherAlle()), STAPEL_ALT]) {
    const s = await db.loadJson<{ vorschlaege: Record<string, unknown>[] }>(n);
    if (!s?.vorschlaege?.some(v => v.id === id)) continue;
    await db.saveJson(n, { ...s, vorschlaege: s.vorschlaege.map(v => (v.id === id ? f(v) : v)) });
  }
}

// ─── Weitere Manni-Ablagen (18.12., lib/manni/ablagen.ts): Gedächtnis, Protokoll, Aufträge, Empfang ─────────────────────────────────────────
type Basis = 'zoe-gedaechtnis' | 'zoe-protokoll' | 'zoe-auftraege' | 'zoe-empfang';
const ART = async (b: Basis) => {
  const ab = await import('@/lib/manni/ablagen');
  return { 'zoe-gedaechtnis': ab.GEDAECHTNIS, 'zoe-protokoll': ab.PROTOKOLL, 'zoe-auftraege': ab.AUFTRAEGE, 'zoe-empfang': ab.EMPFANG }[b];
};
const FELD: Record<Basis, string> = { 'zoe-gedaechtnis': 'fakten', 'zoe-protokoll': 'eintraege', 'zoe-auftraege': 'auftraege', 'zoe-empfang': 'je' };

/** Ein Manni-Bestand roh über alle Fächer + Altbestand (Listenfeld zusammengefügt; weitere Felder aus dem ersten Bestand, der sie trägt). */
export async function ablageRoh<S = Record<string, unknown>>(basis: Exclude<Basis, 'zoe-empfang'>): Promise<S | null> {
  const db = await import('@/lib/store/local-db');
  const ab = await import('@/lib/manni/ablagen');
  const feld = FELD[basis];
  let gefunden = false;
  const raus: Record<string, unknown> = {};
  const liste: unknown[] = [];
  for (const n of await ab.ablagenMitAlt(await ART(basis))) {
    const s = await db.loadJson<Record<string, unknown>>(n);
    if (!s) continue;
    gefunden = true;
    for (const [k, v] of Object.entries(s)) if (k !== feld && !(k in raus)) raus[k] = v;
    liste.push(...((s[feld] as unknown[]) ?? []));
  }
  return gefunden ? ({ ...raus, [feld]: liste } as S) : null;
}

/** Einen Manni-Bestand leeren: Altbestand und alle Fächer (nur in Tests). */
export async function ablageLeeren(basis: Basis): Promise<void> {
  const db = await import('@/lib/store/local-db');
  const ab = await import('@/lib/manni/ablagen');
  for (const n of await ab.ablagenMitAlt(await ART(basis))) await db.bestandEntfernen(n).catch(() => db.saveJson(n, { [FELD[basis]]: basis === 'zoe-empfang' ? {} : [] }));
}

/** Jede Liste eines Manni-Bestands (Altbestand + Fächer) über `f` ändern (nur in Tests) — z. B. einen Auftrag älter machen. */
export async function ablageAendern<T = Record<string, unknown>>(basis: Exclude<Basis, 'zoe-empfang'>, f: (liste: T[]) => T[]): Promise<void> {
  const db = await import('@/lib/store/local-db');
  const ab = await import('@/lib/manni/ablagen');
  const feld = FELD[basis];
  for (const n of await ab.ablagenMitAlt(await ART(basis))) {
    if ((await db.loadJson(n)) === null) continue;
    await db.updateJson<Record<string, unknown>>(n, cur => ({ ...(cur ?? {}), [feld]: f(((cur?.[feld] as T[]) ?? [])) }));
  }
}
