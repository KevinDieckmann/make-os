// ─── Manni: gehört ein Termin der Person und liegt er im Business-Kalender? (23.12., Sicherheitsprüfung) ───────────────────────────
// Eigene Datei, damit Tests den Kalender-Leser ersetzen können. Dieselbe Regel wie beim Verknüpfen (lib/manni/termin-verknuepfen.ts).

/**
 * 23.12. (Sicherheitsprüfung): Gehört der Termin der Person UND liegt er in einem Business-Kalender? Dieselbe Regel wie beim Verknüpfen
 * (`terminIstEigen`, `spaceVonKalender`). Nur für den Hintergrund-Lauf: ein fremder oder privater Termin gibt dort keinen Bezug (→ keine Karte).
 * Fail-closed: Kalender nicht lesbar → kein Bezug.
 */
export async function eigenerBusinessTermin(person: string, terminId: string): Promise<boolean> {
  try {
    const [{ termineFuerManni }, { spaceVonKalender }, { terminIstEigen }, { localDay: heuteTag, tagePlus }] = await Promise.all([
      import('@/lib/kalender/manni-sicht-server'), import('@/lib/kalender/space'), import('@/lib/manni/termin-werkzeug'), import('@/lib/zeit'),
    ]);
    const h = heuteTag();
    const r = await termineFuerManni(person, tagePlus(h, -30), tagePlus(h, 2));
    const t = (r.termine as unknown as { id: string; kalender: string; maskiert?: boolean; von?: string; wer?: string; persoenlich?: string }[]).find(x => x.id === terminId);
    if (!t || t.maskiert || !r.einstellungen || spaceVonKalender(r.einstellungen, t.kalender) !== 'business') return false;
    const google = ((r.einstellungen as { google?: Record<string, string> } | null)?.google ?? {});
    const fach = await (await import('@/lib/kalender/einstellungen')).fachVonPerson(person).catch(() => null);
    return terminIstEigen(t as Parameters<typeof terminIstEigen>[0], person, fach, google);
  } catch { return false; }
}
