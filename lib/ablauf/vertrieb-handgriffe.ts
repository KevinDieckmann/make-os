// ─── Die Vertriebs-Handgriffe des Tages (22.12., Vertrieb geschärft) — erste Zeile im Schritt „Briefing“ von „Tag starten“ (nur Business) ───────────────
// Rein gerechnet aus Zahlen: fällige Follow-ups · heutige Business-Termine · offene gestellte Angebote ohne nächsten Schritt · neue Leads. Höchstens DREI
// Handgriffe, jeder mit dem Ablauf, der ihn abarbeitet. Nie Namen, Firmen, Beträge — nur Zahlen (die Zeile geht an das Modell, das Gespräch bleibt „nicht fremd“).
// Gelesen über `crmSicht` (Art. 18 fehlt ganz) und dieselben Rechnungen wie die Seiten bzw. die Runden.

export interface VertriebZahlen { followups: number; termine: number; angeboteOhneSchritt: number; neueLeads: number }
export interface VertriebHandgriff { was: keyof VertriebZahlen; anzahl: number; satz: string; ablauf: string }

export const VERTRIEB_HANDGRIFFE_MAX = 3;

/** Rein: höchstens drei Handgriffe in fester Reihenfolge der Dringlichkeit (Follow-ups, Termine, Angebote, neue Leads); 0 fällt weg. */
export function vertriebsHandgriffe(z: VertriebZahlen): VertriebHandgriff[] {
  const alle: VertriebHandgriff[] = [
    { was: 'followups', anzahl: z.followups, satz: `${z.followups} Follow-ups fällig`, ablauf: 'followup-runde' },
    { was: 'termine', anzahl: z.termine, satz: `${z.termine} Termine heute vorbereiten`, ablauf: 'termin-vorbereiten' },
    { was: 'angeboteOhneSchritt', anzahl: z.angeboteOhneSchritt, satz: `${z.angeboteOhneSchritt} offene Angebote ohne nächsten Schritt`, ablauf: 'angebote-runde' },
    { was: 'neueLeads', anzahl: z.neueLeads, satz: `${z.neueLeads} neue Leads qualifizieren`, ablauf: 'qualifizierung-runde' },
  ];
  return alle.filter(h => Number.isFinite(h.anzahl) && h.anzahl > 0).slice(0, VERTRIEB_HANDGRIFFE_MAX);
}

/** Rein: die eine Zeile für `lage` — oder null, wenn nichts ansteht. */
export function vertriebsZeile(hs: readonly VertriebHandgriff[]): string | null {
  return hs.length ? `Vertrieb heute (höchstens ${VERTRIEB_HANDGRIFFE_MAX}): ${hs.map(h => `${h.satz} → Ablauf ${h.ablauf}`).join(' · ')}.` : null;
}

/** Rein: gestellte Angebote der Person (wie die Angebote-Runde), an denen kein offenes Follow-up hängt (am Deal oder am Kontakt). */
export function angeboteOhneSchritt(
  eintraege: readonly { kontaktId?: string; dealId?: string }[],
  followups: readonly { status: string; kontaktId?: string; bezug?: { art?: string; id?: string } }[],
): number {
  const offen = followups.filter(f => f.status === 'offen');
  return eintraege.filter(e => !offen.some(f => (e.dealId && f.bezug?.id === e.dealId) || (e.kontaktId && (f.kontaktId === e.kontaktId || f.bezug?.id === e.kontaktId)))).length;
}

/** Server: die Zahlen der Person (Business). Ohne CRM-Sicht (Team-Konto) → null. Termine kommen vom Aufrufer (Briefing-Zahlen). */
export async function vertriebZahlenLesen(person: string, termine: number): Promise<VertriebZahlen | null> {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  const s = await crmSicht(person);
  if (!s) return null;
  const [{ faellige }, { leads }, { arRunde }] = await Promise.all([import('@/lib/crm/followup'), import('@/lib/crm/leads'), import('./arten/angebote-runde')]);
  const fus = faellige(s.kontakte, s.crm, s.heute, { wertelisten: s.crm.wertelisten })
    .filter(f => f.tageUeber >= 0 && (!f.zustaendig || f.zustaendig === person || f.zustaendig === 'beide') && !(f.kontaktId && s.eingeschraenkt.has(f.kontaktId)));
  const proPerson = new Set(fus.map(f => f.kontaktId ?? f.id)).size;
  const angebote = arRunde(s.crm.angebote ?? [], s.crm.chancen ?? [], person, s.eingeschraenkt, s.heute, 500);
  const neue = leads(s.kontakte, s.crm, s.heute).filter(z => z.status === 'neu' && (!z.besitzer || z.besitzer === person || z.besitzer === 'beide')
    && !(z.art === 'person' && s.eingeschraenkt.has(z.id))).length;
  return { followups: proPerson, termine: Math.max(0, termine), angeboteOhneSchritt: angeboteOhneSchritt(angebote, s.crm.followups ?? []), neueLeads: neue };
}
