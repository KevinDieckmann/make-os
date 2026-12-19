// ─── Manni: der Datensatz des aktuellen Ablauf-Schritts als Bezug (19.12., Paket „Kette“) ────────────────────────────────────────────
// In einer laufenden Power Hour sagt die Person „ich brauche ein Angebot“ oder „Anruf am Dienstag um 14 Uhr“ — gemeint ist die Person der
// AKTUELLEN Karte. Damit Manni dafür nicht nachfragen (oder raten) muss, gibt `/api/kimmi` den Datensatz des aktuellen Schritts als Hinweis in
// den VARIABLEN Teil des Auftrags (er wechselt mit jedem Schritt — nie in den stabilen, Cache-Wächter tests/manni-cache.test.ts).
// Regeln:
//   · Der Server liest den Ablauf selbst (`ablaeufeLesen`: nur die Abläufe DIESER Person im Bereich) — nie eine Angabe des Browsers.
//   · Nur Business (Kontakte, Firmen, Deals der Markttraktion gibt es in Privat nicht).
//   · Nur Kennungen: Art + Kennung aus `ziel` des Schritts (`schrittBezug`), in der Power Hour dazu der Deal der Karte. Kein Name, kein Text
//     Dritter — das Gespräch wird davon nicht „fremd gelesen“.
//   · Nur, was die Person über die EINE Sicht (`crmSicht`) sehen darf: ein eingeschränkter Kontakt (Art. 18) oder ein Datensatz, den es nicht
//     mehr gibt, ergibt keinen Bezug.
// Wirft nie (eine Nebenquelle darf das Gespräch nicht umwerfen).

import { schrittBezug, type CrmBezug } from './crm-bezug';

export interface AblaufBezug { ablauf: string; art: string; bezug: CrmBezug; dealId?: string }

const DEAL = /^ch-[a-z0-9-]{1,60}$/;

/** Rein: Bezug + (Power Hour) Deal der aktuellen Karte aus einem Ablauf — ohne Prüfung der Sicht. */
export function ablaufBezugAus(a: { id: string; art: string; zustand?: string; stelle?: number; schritte?: readonly { ziel?: { seite?: string; kennung?: string } }[]; daten?: Record<string, unknown> }): AblaufBezug | null {
  const bezug = schrittBezug(a);
  if (!bezug) return null;
  // Karten-Arten (Power Hour, Runden) führen je Schritt einen Eintrag in `daten.karten` — dessen `bezug` ist bei einem Deal die Deal-Kennung.
  const karten = Array.isArray(a.daten?.karten) ? a.daten!.karten as { bezug?: unknown }[] : [];
  const deal = bezug.art === 'kontakt' ? karten[a.stelle ?? -1]?.bezug : undefined;
  return { ablauf: a.id, art: a.art, bezug, ...(typeof deal === 'string' && DEAL.test(deal) ? { dealId: deal } : {}) };
}

/** Der Bezug aus dem zuletzt bewegten laufenden Ablauf der Person — nur Business, nur was ihre Sicht zeigt. */
export async function ablaufBezugFuer(person: string | null | undefined, bereich: 'business' | 'privat' | null | undefined): Promise<AblaufBezug | null> {
  if (!person || bereich !== 'business') return null;
  try {
    const { ablaeufeLesen } = await import('@/lib/ablauf/server');
    const r = await ablaeufeLesen(person, 'business', { anzeige: false });
    if (!r.ok) return null;
    const laufend = [...r.laufend].sort((x, y) => y.geaendert.localeCompare(x.geaendert));
    for (const a of laufend) {
      // Gegenprobe: `ablaeufeLesen` liefert nur eigene — ein fremder Ablauf käme hier trotzdem nie durch.
      if (a.person !== person) continue;
      const b = ablaufBezugAus(a);
      if (!b) continue;
      const { crmSicht } = await import('./crm-sicht');
      const s = await crmSicht(person);
      if (!s) return null;
      const id = b.bezug.id ?? '';
      const da = b.bezug.art === 'kontakt' ? !!s.kontakt(id) && !s.eingeschraenkt.has(id)
        : b.bezug.art === 'firma' ? s.crm.firmen.some(f => f.id === id)
          : b.bezug.art === 'deal' ? s.crm.chancen.some(c => c.id === id)
            : b.bezug.art === 'angebot' ? (s.crm.angebote ?? []).some(x => x.id === id)
              : b.bezug.art === 'mandat' ? s.crm.mandate.some(m => m.id === id) : false;
      if (!da) return null;
      const dealDa = b.dealId && s.crm.chancen.some(c => c.id === b.dealId) ? b.dealId : undefined;
      const { dealId: _weg, ...rest } = b;
      return { ...rest, ...(dealDa ? { dealId: dealDa } : {}) };
    }
    return null;
  } catch { return null; }
}

const FELD: Readonly<Record<string, string>> = { kontakt: 'kontakt', firma: 'firma', deal: 'deal', angebot: 'angebot', mandat: 'mandat' };

/** Der Satz für den variablen Teil des Auftrags — nur Kennungen. Bewusst OHNE „lies zuerst nach“: Nachlesen macht das Gespräch „fremd gelesen“. */
export function ablaufBezugHinweis(b: AblaufBezug): string {
  const wer = `${b.bezug.art} ${b.bezug.id}${b.dealId ? ` (Deal ${b.dealId})` : ''}`;
  return `ABLAUF-BEZUG: Im laufenden Ablauf ist der aktuelle Schritt ${wer}. Sagt die Person etwas ohne Namen („ich brauche ein Angebot“, „Follow-up in drei Tagen“, „Anruf am Dienstag um 14 Uhr“, „schick ihm …“), meint sie diesen Datensatz: nimm genau diese Kennung (crm_vorschlag: ${FELD[b.bezug.art]}${b.dealId ? ', deal' : ''} · termin_vorbereiten: kontakt${b.dealId ? ', deal' : ''}) — ohne nachzufragen und ohne dafür erst die Akte zu lesen. Nennt sie einen anderen Namen, gilt der. Der Bezug wechselt mit dem Schritt; alles mit Wirkung bleibt eine Karte zum Ja.`;
}
