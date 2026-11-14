// ─── Verbindungsprüfung: Brevo (rein, getestet, 14.11.2026 — Kevin: „keine Daten dürfen ins Leere laufen“) ─────────────────────
// Eingehängt in lib/crm/verbindungen.ts (Prüfen/Reparieren) und app/api/crm/verbindungen (Schreiben in `brevo-gewonnen--<haushalt>`).
//   aktivitaet-brevo-vorlage-tot   Eine Mail-Aktivität (Spur `brevo.vorlageId`) zeigt auf eine Brevo-Vorlage, die es in Brevo nicht mehr gibt —
//                                  nur Hinweis (der Verlauf bleibt richtig, nur die Vorschau der Vorlage fehlt). Geprüft nur, wenn die Vorlagen
//                                  vollständig aus Brevo geholt sind (`abgeholtAm` gesetzt, `vollstaendig`) — sonst schweigt die Prüfung.
//                                  Seit 14.11. (P4) auch die System-Aktivität „Vorlage gesendet? unklar“ (`brevoUnklar.vorlageId`). Beleg-Mails
//                                  (Spur `vorlageId: 0`, eigener Text) haben keine Vorlage und zählen nie. Bewusst KEINE Prüfung „message-id zeigt auf
//                                  einen gelöschten Beleg“: ein erneutes Senden ersetzt die message-id am Beleg (die alte Zeile im Verlauf bliebe ohne
//                                  Gegenstück) — ohne eine Liste aller message-ids je Beleg wären das Fehlalarme.
//   brevo-gewonnen-verweis-tot     Eine gestartete Karte „Neuer Kunde“ zeigt auf ein Mandat, eine Firma oder einen Kontakt, die es nicht mehr gibt
//                                  („Mandat öffnen“ ginge ins Leere). Reparieren löst NUR den toten Verweis (Mandat/Firma → leer, Kontakt → weg)
//                                  und vermerkt es in `hinweise` — die Karte bleibt, Status und Zeitstempel bleiben.
// Beispiele sind Kennungen (Kontakt bzw. Karte) — nie Namen, Betreffzeilen oder Beträge.

/** Was die Prüfung aus den Brevo-Beständen braucht — nur Kennungen. null = nicht geprüft. */
export interface BrevoPruefStand {
  /** Kennungen der Brevo-Vorlagen — nur, wenn vollständig geholt (sonst null). */
  vorlagen: number[] | null;
  /** Gestartete Karten „Neuer Kunde“ mit ihren Verweisen; `speicher` = Bestandsname für das Zurückschreiben. */
  gewonnen: { speicher: string; karten: { id: string; mandatId?: string; firmaId?: string; kontaktId?: string }[] } | null;
}

/** Die lebenden Kennungen, gegen die geprüft wird (aus Kartei + CRM, nach deren Reparatur). */
export interface BrevoLebend { kontakte: ReadonlySet<string>; firmen: ReadonlySet<string>; mandate: ReadonlySet<string> }

/** Nur der Teil einer Aktivität, den die Prüfung liest. */
interface AktivitaetKurz { brevo?: { vorlageId?: unknown }; brevoUnklar?: { vorlageId?: unknown } }

/** Vorlage einer Aktivität, die es in Brevo geben müsste (Mail mit Vorlage oder „Vorlage gesendet? unklar“) — Beleg-Mails (0) nie. */
const vorlagenVon = (a: AktivitaetKurz): number[] =>
  [a.brevo?.vorlageId, a.brevoUnklar?.vorlageId].filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1);

const e = (n: number, ein: string, mehr: string) => (n === 1 ? ein : mehr);

export const PRUEFUNGEN_BREVO = {
  'aktivitaet-brevo-vorlage-tot': { schwere: 'hinweis', bereich: 'marketing', reparierbar: false, art: 'kontakt', text: (n: number) => `${n} ${e(n, 'Kontakt hat', 'Kontakte haben')} eine Mail (oder einen ungeklärten Versand) im Verlauf, deren Brevo-Vorlage es in Brevo nicht mehr gibt — der Verlauf bleibt, nur die Vorschau der Vorlage fehlt.` },
  'brevo-gewonnen-verweis-tot': { schwere: 'warnung', bereich: 'mandate', reparierbar: true, art: 'kennung', text: (n: number) => `${n} ${e(n, 'gestartete Karte „Neuer Kunde“ zeigt', 'gestartete Karten „Neuer Kunde“ zeigen')} auf ein Mandat, eine Firma oder einen Kontakt, die es nicht mehr gibt — Reparieren löst den Verweis (die Karte bleibt).` },
} as const;
export type BrevoPruefungId = keyof typeof PRUEFUNGEN_BREVO;

const tot = (id: string | undefined, da: ReadonlySet<string>): boolean => !!id && !da.has(id);

/** Karten mit mindestens einem toten Verweis. */
export function gewonnenTot(s: BrevoPruefStand | null | undefined, l: BrevoLebend): string[] {
  return (s?.gewonnen?.karten ?? []).filter(k => tot(k.mandatId, l.mandate) || tot(k.firmaId, l.firmen) || tot(k.kontaktId, l.kontakte)).map(k => k.id);
}

export function brevoPruefen(
  s: BrevoPruefStand | null | undefined,
  kontakte: readonly { id: string; aktivitaeten?: readonly AktivitaetKurz[] }[],
  l: BrevoLebend,
  melde: (id: BrevoPruefungId, kennung: string) => void,
): void {
  if (!s) return;
  if (s.vorlagen) {
    const da = new Set(s.vorlagen);
    for (const k of kontakte) {
      if ((k.aktivitaeten ?? []).some(a => vorlagenVon(a).some(v => !da.has(v)))) melde('aktivitaet-brevo-vorlage-tot', k.id);
    }
  }
  for (const id of gewonnenTot(s, l)) melde('brevo-gewonnen-verweis-tot', id);
}

/** Nur der Teil einer gestarteten Karte, den die Bereinigung liest und schreibt. */
type GestartetMin = { mandatId: string; firmaId: string; kontaktId?: string; hinweise: string[] };

export const GEWONNEN_VERWEIS_HINWEIS = 'Verbindungsprüfung: Verweis auf gelöschtes Mandat/Firma/Kontakt gelöst.';

/**
 * Den gespeicherten Gewonnen-Bestand bereinigen (rein, für die Route in der Schreibsperre): an gestarteten Karten nur die toten Verweise lösen
 * (`mandatId`/`firmaId` → '', `kontaktId` weg) und den Vermerk in `hinweise` setzen (einmal). Alles andere — Status, `geaendert`, Karten — bleibt.
 */
export function gewonnenBereinigen<K extends { gestartet?: GestartetMin }, B extends { karten: Record<string, K> }>(bestand: B, l: BrevoLebend): { bestand: B; n: number } {
  let n = 0;
  const karten: Record<string, K> = { ...bestand.karten };
  for (const [id, k] of Object.entries(bestand.karten)) {
    const g = k.gestartet;
    if (!g || !(tot(g.mandatId, l.mandate) || tot(g.firmaId, l.firmen) || tot(g.kontaktId, l.kontakte))) continue;
    n++;
    const { kontaktId, ...rest } = g;
    const hinweise = Array.isArray(g.hinweise) ? g.hinweise : [];
    karten[id] = {
      ...k,
      gestartet: {
        ...rest,
        mandatId: tot(g.mandatId, l.mandate) ? '' : g.mandatId,
        firmaId: tot(g.firmaId, l.firmen) ? '' : g.firmaId,
        ...(kontaktId && !tot(kontaktId, l.kontakte) ? { kontaktId } : {}),
        hinweise: hinweise.includes(GEWONNEN_VERWEIS_HINWEIS) ? hinweise : [...hinweise, GEWONNEN_VERWEIS_HINWEIS],
      },
    } as K;
  }
  return n ? { bestand: { ...bestand, karten }, n } : { bestand, n: 0 };
}

/** Vorschau/Bestand nach der Reparatur (rein): Stand ohne die toten Verweise. */
export function brevoReparieren(s: BrevoPruefStand | null | undefined, l: BrevoLebend, will: ReadonlySet<string>): { brevo: BrevoPruefStand | null | undefined; aenderungen: { befundId: BrevoPruefungId; speicher: 'brevo-gewonnen'; anzahl: number; text: string }[] } {
  if (!s?.gewonnen || !will.has('brevo-gewonnen-verweis-tot')) return { brevo: s, aenderungen: [] };
  const weg = new Set(gewonnenTot(s, l));
  if (!weg.size) return { brevo: s, aenderungen: [] };
  const karten = s.gewonnen.karten.map(k => (weg.has(k.id) ? {
    id: k.id,
    ...(k.mandatId && !tot(k.mandatId, l.mandate) ? { mandatId: k.mandatId } : {}),
    ...(k.firmaId && !tot(k.firmaId, l.firmen) ? { firmaId: k.firmaId } : {}),
    ...(k.kontaktId && !tot(k.kontaktId, l.kontakte) ? { kontaktId: k.kontaktId } : {}),
  } : k));
  return {
    brevo: { ...s, gewonnen: { ...s.gewonnen, karten } },
    aenderungen: [{ befundId: 'brevo-gewonnen-verweis-tot', speicher: 'brevo-gewonnen', anzahl: weg.size, text: `${weg.size} ${e(weg.size, 'Karte', 'Karten')} „Neuer Kunde“: toter Verweis gelöst` }],
  };
}
