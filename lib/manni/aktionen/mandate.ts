// ─── Aktions-Katalog · Mandate (22.12., Abdeckung) ───────────────────────────────────────────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). „Mandat beenden“ der Mandatsakte (components/os/crm/Kunden.tsx): Ende-Datum setzen UND den
// Liquiditätsplan an das Ende angleichen — EIN Vorgang über `POST /api/crm/liquiplan { aktion: 'mandat-beenden' }` (Absichtsprotokoll, Art
// `mandat-beenden`, lib/crm/mandat-beenden-server.ts; dieselben Regeln wie die Akte: `beendenHinweise`). Betrifft geplante Einnahmen → Wirkung `geld`:
// ausgeführt nur auf den Klick aus der eigenen Sitzung. `nurBusiness`: ein Mandat einer Privat-Einheit lehnt der Server ab. Rein, client-sicher.
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const tagDe = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

export const AKTIONEN_MANDATE: readonly AktionDef[] = [
  {
    id: 'mandat_beenden', bereich: 'vertrieb', titel: 'Mandat beenden',
    beschreibung: 'Beendet ein laufendes Mandat zum Ende-Datum und gleicht die Posten im Liquiditätsplan daran an (letzter Monat anteilig). Mindestlaufzeit und Kündigungsfrist nennt der Server als Hinweis; ein Ende vor dem Beginn lehnt er ab. Nur Business-Mandate.',
    route: '/api/crm/liquiplan', methode: 'POST', wirkung: 'geld', liestAus: 'mandate_lage',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Mandats aus mandate_lage' },
      ende: { typ: 'datum', beschreibung: 'Letzter Tag des Mandats JJJJ-MM-TT' },
    },
    pflicht: ['id', 'ende'],
    pruefen: f => (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(String(f.id ?? '')) ? 'id als Kennung des Mandats aus mandate_lage — nie ein Name.' : !ISO.test(String(f.ende ?? '')) ? 'ende als Datum JJJJ-MM-TT.' : null),
    // 23.12. (Härtung 3): Stand des Mandats beim Vorbereiten aus GET /api/crm/liquiplan festgehalten; die Route prüft ihn (geändert → 409).
    stand: { liste: 'mandate', feld: 'stand', idFeld: 'id' },
    anfrage: (f, _k, stand) => ({ aktion: 'mandat-beenden', mandatId: String(f.id), ende: String(f.ende), nurBusiness: true, ...(stand ? { stand } : {}) }),
    vorschau: f => `Mandat ${String(f.id)} zum ${ISO.test(String(f.ende ?? '')) ? tagDe(String(f.ende)) : String(f.ende)} beenden und die geplanten Einnahmen im Liquiditätsplan an das Ende angleichen`,
    zeigen: f => WEG.mandat(String(f.id)),
  },
  {
    // 24.12. (Ausbau mt): die drei Knöpfe „Liquiditätsplan“ der Mandatsakte (Kunden.tsx `liquiplan(aktion, postenId)`) — derselbe Körper
    // `{ mandatId, aktion, postenId }`. Der Stand des Mandats wird beim Vorbereiten festgehalten (gibt es das Mandat noch?) und beim Ja erneut gelesen;
    // die Route selbst nimmt für diese drei keinen Stand. Betrag und Monate rechnet allein der Server aus dem Mandat (`mandatLiquiplanEintragen`).
    id: 'mandat_liquiplan', bereich: 'vertrieb', titel: 'Mandat im Liquiditätsplan',
    beschreibung: 'Trägt ein Mandat in den Liquiditätsplan ein bzw. gleicht den Plan an (anlegen — Monatsposten aus dem Mandat), verknüpft es mit einem vorhandenen Planposten (verknuepfen, postenId aus liquiplan_lage) oder lässt die Posten eines BEENDETEN Mandats mit ihm enden (beenden). Beträge kommen nur aus dem Mandat.',
    route: '/api/crm/liquiplan', methode: 'POST', wirkung: 'geld', liestAus: 'mandate_lage',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Mandats aus mandate_lage' },
      art: { typ: 'wahl', werte: ['anlegen', 'verknuepfen', 'beenden'], beschreibung: 'anlegen · verknuepfen · beenden' },
      postenId: { typ: 'text', max: 80, beschreibung: 'Nur bei verknuepfen: Kennung des Planpostens (aus liquiplan_lage)' },
    },
    pflicht: ['id', 'art'],
    pruefen: f => {
      if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(String(f.id ?? ''))) return 'id als Kennung des Mandats aus mandate_lage — nie ein Name.';
      if (f.art === 'verknuepfen') return /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(String(f.postenId ?? '')) ? null : 'verknuepfen braucht postenId (Kennung aus liquiplan_lage).';
      return f.postenId !== undefined ? 'postenId nur bei verknuepfen.' : null;
    },
    stand: { liste: 'mandate', feld: 'stand', idFeld: 'id' },
    anfrage: f => ({ mandatId: String(f.id), aktion: f.art, ...(f.art === 'verknuepfen' ? { postenId: String(f.postenId) } : {}) }),
    vorschau: f => (f.art === 'anlegen' ? `Mandat ${String(f.id)}: Monatsposten im Liquiditätsplan anlegen bzw. angleichen (Beträge aus dem Mandat)`
      : f.art === 'verknuepfen' ? `Mandat ${String(f.id)} mit dem Planposten ${String(f.postenId)} verknüpfen`
      : `Posten des beendeten Mandats ${String(f.id)} enden mit dem Mandat (letzter Monat anteilig)`),
    zeigen: f => WEG.mandat(String(f.id)),
  },
];
