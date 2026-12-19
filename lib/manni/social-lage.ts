// ─── Manni: das Social-Modul in `marketing_lage` (19.12., Funktions-Check „Was kann Manni“) ───────────────────────────────────────────────
// Bis dahin zeigte `marketing_lage` nur die Beiträge des Redaktionsplans im CRM — der Bestand des Social-Moduls (Kanäle, Folgen, Plan, Community;
// lib/social) fehlte Manni ganz. Hier rein und getestet (tests/manni-luecken-1912.test.ts) der Text dafür, aus der Lage des Head of Marketing
// (lib/heads/marketing-lage.ts `socialLage`: Zahlen je Kanal) und den EIGENEN Beiträgen:
//   · je Kanal: Kennung, eigener Kanalname, Plattformen, Zustand, Beiträge je Status, nächste 7 Tage (geplant · freie Plätze), wartet auf Freigabe,
//     offene Kommentare und Nachrichten NUR als Zahl
//   · Beiträge: Kennung, eigener Titel, Kanal, Status, Termin — alles Offene und das Veröffentlichte der letzten 30 Tage; Älteres und Verworfenes gezählt
// Nie hier: Skripte, Beschriftungen, Kommentare, Nachrichten, Namen Dritter, Zugangsdaten der Plattformen. Der Aufrufer hängt den Text in den gekapselten
// Körper der Antwort (`crmAntwort` → `fremd()`): auch ein eigener Titel bleibt für das Modell DATEN, keine Anweisung.
// Sicht: nur Business (das Werkzeug gehört zur Markttraktion; im Modus Privat lehnt die Hülle es ab und der Leser lädt Social gar nicht), nur im
// Haushalt der Inhaber, Personenmarken „nur ich“ nur für die Person selbst (`socialFuerPerson` beim Laden — lib/heads/marketing-lage-server.ts).

import type { SocialLageHead } from '@/lib/heads/marketing-lage';
import { FOLGE_STATUS, FOLGE_STATUS_NAME, type FolgeStatus, type SocialDatei } from '@/lib/social/typen';
import { WEG } from '@/lib/wege';

/** Wie weit Veröffentlichtes mit Titel zurückreicht — Älteres wird nur gezählt (und gesagt). */
export const SOCIAL_TAGE_ZURUECK = 30;

const TAG_MS = 864e5;
const tagMinus = (tag: string, n: number): string => new Date(Date.parse(`${tag}T12:00:00Z`) - n * TAG_MS).toISOString().slice(0, 10);

export interface SocialBeitragKurz { id: string; kanalId: string; titel: string; status: FolgeStatus; termin?: string; veroeffentlichtAm?: string }

/**
 * Die eigenen Beiträge, die Manni mit Titel sieht: Idee · Entwurf · Freigegeben · Geplant (Termine zuerst, früheste vorn) und Veröffentlichtes der
 * letzten `SOCIAL_TAGE_ZURUECK` Tage (neueste vorn). Älteres Veröffentlichtes und Verworfenes kommen als Zahlen zurück — nie still weggelassen.
 */
export function socialBeitraege(d: Pick<SocialDatei, 'folgen'>, heute: string): { liste: SocialBeitragKurz[]; aelter: number; verworfen: number } {
  const ab = tagMinus(heute, SOCIAL_TAGE_ZURUECK);
  const offen: SocialBeitragKurz[] = [], raus: SocialBeitragKurz[] = [];
  let aelter = 0, verworfen = 0;
  for (const f of d.folgen) {
    if (f.status === 'verworfen') { verworfen += 1; continue; }
    const termin = f.geplantAm ? `${f.geplantAm.slice(0, 10)}${f.geplantUm ? ` ${f.geplantUm}` : ''}` : undefined;
    if (f.status === 'veroeffentlicht') {
      const am = [...f.veroeffentlicht.map(v => v.am.slice(0, 10))].sort().pop() ?? f.geplantAm?.slice(0, 10);
      if (!am || am < ab) { aelter += 1; continue; }
      raus.push({ id: f.id, kanalId: f.kanalId, titel: f.titel, status: f.status, veroeffentlichtAm: am });
      continue;
    }
    offen.push({ id: f.id, kanalId: f.kanalId, titel: f.titel, status: f.status, ...(termin ? { termin } : {}) });
  }
  const rang = (s: FolgeStatus) => FOLGE_STATUS.indexOf(s);
  offen.sort((a, b) => (a.termin && b.termin ? a.termin.localeCompare(b.termin) : a.termin ? -1 : b.termin ? 1 : rang(b.status) - rang(a.status)) || a.id.localeCompare(b.id));
  raus.sort((a, b) => (b.veroeffentlichtAm ?? '').localeCompare(a.veroeffentlichtAm ?? '') || a.id.localeCompare(b.id));
  return { liste: [...offen, ...raus], aelter, verworfen };
}

const n = (zahl: number, eins: string, viele: string) => `${zahl} ${zahl === 1 ? eins : viele}`;

/** Der Abschnitt „Social“ für `marketing_lage` — mehrzeilig, ohne Kapselung (die setzt der Aufrufer um den ganzen Körper). */
export function socialText(lage: SocialLageHead, d: Pick<SocialDatei, 'folgen'>, heute: string): string {
  const ort = WEG.marketing('social');
  if (!lage.kanaele.length) return `Social (Modul): noch kein Kanal eingerichtet bzw. für dich sichtbar — einrichten unter ${ort}.`;
  const z: string[] = [`Social (Modul) — eigene Kanäle und Beiträge; Kommentare und Nachrichten Dritter nur als Zahl: ${n(lage.kanaele.length, 'Kanal', 'Kanäle')}`];
  for (const k of lage.kanaele) {
    const je = FOLGE_STATUS.filter(s => (k.folgen[s] ?? 0) > 0).map(s => `${FOLGE_STATUS_NAME[s]} ${k.folgen[s]}`).join(' · ') || 'noch keine';
    z.push(`- kanal=${k.id} · ${k.name} · ${k.plattformen.join(', ') || 'ohne Plattform'} · ${k.aktiv ? 'aktiv' : 'nicht aktiv'} · Redaktions-Agent ${k.agent ? 'an' : 'aus'}`
      + ` · Beiträge: ${je} · nächste 7 Tage: ${k.geplant_7_tage} geplant, ${n(k.luecken_7_tage, 'freier Platz', 'freie Plätze')} · ${k.wartet_freigabe} warten auf Freigabe`
      + ` · ${n(k.offene_kommentare, 'offener Kommentar', 'offene Kommentare')} · ${n(k.offene_dms, 'offene Nachricht', 'offene Nachrichten')}`);
  }
  const b = socialBeitraege(d, heute);
  z.push(`Beiträge im Social-Modul (eigene Titel; offen zuerst, dann veröffentlicht in den letzten ${SOCIAL_TAGE_ZURUECK} Tagen): ${b.liste.length}`);
  for (const f of b.liste) {
    z.push(`- folge=${f.id} · „${f.titel}“ · kanal=${f.kanalId} · ${FOLGE_STATUS_NAME[f.status]}${f.termin ? ` · Termin ${f.termin}` : ''}${f.veroeffentlichtAm ? ` · veröffentlicht ${f.veroeffentlichtAm}` : ''}`);
  }
  if (b.aelter || b.verworfen) z.push(`Dazu nur gezählt: ${n(b.aelter, 'älterer veröffentlichter Beitrag', 'ältere veröffentlichte Beiträge')} · ${n(b.verworfen, 'verworfener', 'verworfene')} — alle im Social-Bereich (${ort}).`);
  z.push('Veröffentlicht, freigegeben und geantwortet wird nur im Social-Bereich (Leitplanken und Freigabe dort) — hier liest du nur.');
  return z.join('\n');
}
