// ─── Angenommen → Vertragsentwurf (nur Server, 14.11.) ──────────────────────────────────────────────────────────────────────────────────
// Kevin 14.11.: „Abschlüsse bzw. Angebot und Vertragserstellung müssen über MAKE OS laufen“ — angenommen → ein Vertragsentwurf entsteht von selbst.
// Die Unterschrift bleibt ein PDF-Upload (Verträge › „Unterschrieben hochladen“).
//   · EIN Entwurf je Angebot: feste Kennung `vtr-<angebot>` und „schon ein Vertrag zu diesem Angebot?“ in der Sperre (`vertragAnlegenIdempotent`).
//   · Vorlage: die jüngste nicht archivierte, ein Dienstleistungsvertrag geht vor. Ohne Vorlage kein Entwurf — dann nur das Follow-up mit dem Weg.
//   · Follow-up `fu-vp-<angebot>` „Vertrag prüfen und senden“ (idempotent, nie an einer Art.-18-Person) + Glocke an die Zuständige.
// Wirft nie — die Annahme selbst ist schon gespeichert; ein Fehler kommt als Hinweis zurück.

import type { Wer } from '@/lib/store/aenderungsprotokoll';
import type { VertragVorlage } from './modell';

export const vertragIdFuerAngebot = (angebotId: string) => `vtr-${angebotId.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`.slice(0, 64);
export const vertragPruefenFollowupId = (angebotId: string) => `fu-vp-${angebotId}`.slice(0, 80);

/** Die Vorlage für den Entwurf: jüngste nicht archivierte, ein Dienstleistungsvertrag geht vor. Rein. */
export function vorlageFuerEntwurf(vorlagen: readonly VertragVorlage[]): VertragVorlage | undefined {
  const offen = vorlagen.filter(v => !v.archiviert).sort((a, b) => (b.geaendert ?? b.angelegt ?? '').localeCompare(a.geaendert ?? a.angelegt ?? ''));
  return offen.find(v => v.art === 'dienstleistung') ?? offen[0];
}

export interface EntwurfErgebnis {
  /** Der Entwurf (neu oder schon da). */
  vertragId?: string;
  schonDa?: boolean;
  /** Keine Vorlage — nur das Follow-up mit dem Weg zur Vorlage. */
  ohneVorlage?: boolean;
  hinweis?: string;
}

export async function vertragEntwurfAusAngebot(p: { angebotId: string; haushalt: string; person: string; wer?: Wer; jetzt?: Date }): Promise<EntwurfErgebnis> {
  const jetzt = p.jetzt ?? new Date();
  try {
    const { vorlagenLaden, vertragAnlegenIdempotent, VertragFehler } = await import('./server');
    const vorlage = vorlageFuerEntwurf((await vorlagenLaden(p.haushalt)).vorlagen);
    let raus: EntwurfErgebnis;
    if (!vorlage) raus = { ohneVorlage: true, hinweis: 'Kein Vertragsentwurf — es gibt noch keine Vertragsvorlage (Unternehmen › Verträge › Vorlagen).' };
    else {
      try {
        const r = await vertragAnlegenIdempotent({ haushalt: p.haushalt, person: p.person, vorlageId: vorlage.id, vorbelegung: { angebotId: p.angebotId }, id: vertragIdFuerAngebot(p.angebotId), ...(p.wer ? { wer: p.wer } : {}), jetzt });
        raus = { vertragId: r.vertrag.id, ...(r.schonDa ? { schonDa: true } : {}) };
      } catch (e) {
        if (!(e instanceof VertragFehler)) throw e;
        raus = { hinweis: `Kein Vertragsentwurf: ${e.message}` };
      }
    }
    // Schon da (zweites „angenommen“, Wiederholung): kein zweites Follow-up, keine zweite Glocke.
    if (!raus.schonDa && (raus.vertragId || raus.ohneVorlage)) await pruefenFollowup(p, raus.vertragId, jetzt);
    return raus;
  } catch (e) {
    console.warn('[vertraege] Entwurf aus Angebot:', e instanceof Error ? e.message.slice(0, 120) : e);
    return { hinweis: 'Vertragsentwurf nicht angelegt — bitte unter Verträge „Neu aus Angebot“.' };
  }
}

/** Follow-up „Vertrag prüfen und senden“ (bzw. „Vorlage anlegen“) am Deal, sonst am Kontakt/Firma + Glocke. Idempotent über die Kennung. */
async function pruefenFollowup(p: { angebotId: string; person: string; wer?: Wer }, vertragId: string | undefined, jetzt: Date): Promise<void> {
  const [{ aendereCrm, ladeCrm }, { kontakteFuerVerarbeitung }, { werktagePlus }, { localDay }, { verantwortlich }, { inhaberSpeicher }, { WEG }] = await Promise.all([
    import('@/lib/crm/speicher'), import('@/lib/crm/verarbeitung'), import('@/lib/zeit/kalender-kern'), import('@/lib/zeit'), import('@/lib/crm/team'),
    import('@/lib/zugang/haushalt-inhaber'), import('@/lib/wege'),
  ]);
  const a = ((await ladeCrm()).angebote ?? []).find(x => x.id === p.angebotId);
  if (!a) return;
  // Art. 18: an einer eingeschränkten Person wird nichts vorbereitet (die verarbeitbare Kartei kennt sie nicht).
  if (a.kontaktId && !(await kontakteFuerVerarbeitung()).some(k => k.id === a.kontaktId)) return;
  const id = vertragPruefenFollowupId(p.angebotId);
  const jetztIso = jetzt.toISOString();
  const text = (vertragId ? `Vertrag zum Angebot ${a.nummer ?? ''} prüfen und senden` : `Vertragsvorlage anlegen, dann Vertrag zum Angebot ${a.nummer ?? ''} senden`).replace('  ', ' ');
  const zust0 = (await inhaberSpeicher()) ?? '';
  let zustaendig = '';
  await aendereCrm(b => {
    const liste = b.followups ?? [];
    if (liste.some(f => f.id === id)) return b;
    const deal = a.dealId ? b.chancen.find(c => c.id === a.dealId) : undefined;
    const bezug = deal ? { art: 'chance' as const, id: deal.id } : a.kontaktId ? { art: 'kontakt' as const, id: a.kontaktId } : a.firmaId ? { art: 'firma' as const, id: a.firmaId } : null;
    if (!bezug) return b;
    zustaendig = deal?.besitzer || zust0 || verantwortlich('sales');
    return { ...b, followups: [...liste, { id, bezug, ...(a.kontaktId ? { kontaktId: a.kontaktId } : {}), art: 'mail' as const, text, faellig: werktagePlus(localDay(jetzt), 1), zustaendig, status: 'offen' as const, quelle: 'deal' as const, anlass: 'vertrag' as const, angelegt: jetztIso, geaendert: jetztIso, geaendertVon: p.person }] };
  }, p.wer);
  if (!zustaendig || zustaendig === 'beide') return;
  const { melde } = await import('@/lib/meldungen/melden');
  await melde({ an: zustaendig, art: 'vertrag', titel: (vertragId ? `Vertragsentwurf zum Angebot ${a.nummer ?? ''} liegt bereit` : `Angebot ${a.nummer ?? ''} angenommen — Vertragsvorlage fehlt`).replace('  ', ' ').slice(0, 200), link: vertragId ? WEG.vertrag({ vertragId }) : WEG.vertrag({ angebotId: a.id }), von: p.person }).catch(() => 0);
}
