// ─── Vision Control › „Laufende Aufträge“: der Plan in Schritten (18.12., Punkt 6) — rein, Server UND Browser ──────────────────────────
// Gibt die Person Manni einen größeren Auftrag, reicht Manni ihn mit `an_head` an den zuständigen Head (lib/agenten/manni-heads.ts): ein Thread
// beim Head (Eltern = das Manni-Gespräch, Kette beginnt mit „zoe“), der Head plant (Plan-Freigabe, lib/agenten/plan-stapel.ts), verteilt Aufträge
// an Mitarbeiter (Bretter + Kind-Threads) und berichtet zurück. Hier wird NICHTS Neues gespeichert — die Anzeige liest genau diese Bausteine:
//   (a) der Plan in Schritten: gesendet → Plan (wartet auf Ja / freigegeben) → je Auftrag an einen Mitarbeiter ein Schritt → Bericht an Manni,
//   (b) je Schritt offen · läuft · fertig · wartet · Fehler,
//   (c) nach einer Unterbrechung geht es weiter: der Thread trägt den Stand (Bretter, Funde, Pläne) — „Weitermachen“ reiht denselben Thread
//       neu ein (vorhandene Aktion `neu-starten` von POST /api/agenten/laeufe, Kennung `fd:<thread>`), nichts beginnt von vorn.
// Nur Business, nur eigene Aufträge der Person — gewählt HIER aus den Köpfen (`auftragKoepfe`); die Sicht des Kontos prüft der Server zusätzlich
// über die EINE Filterstelle (lib/agenten/sicht.ts `fadenSichtbar`). Wächter: tests/manni-auftraege-anzeige.test.ts.

import type { AgentRef, Brett, FadenStatus, LaufZustand, PlanFreigabe } from '@/lib/agenten/typen';
import { laufEingereiht } from '@/lib/agenten/typen';
import { fadenImBereich, headImBereich } from '@/lib/agenten/sicht';

export const AUFTRAEGE_ANZEIGE = {
  /** So viele Aufträge höchstens in der Spalte — darüber steht die Zahl der weiteren (nie still weg). */
  hoechstens: 5,
  /** Abgeschlossene und unterbrochene bleiben so lange stehen (Stunden). */
  fertigStunden: 48,
  titelZeichen: 90,
  schrittZeichen: 90,
} as const;

export type SchrittStatus = 'offen' | 'laeuft' | 'fertig' | 'wartet' | 'fehler';
export interface AuftragSchritt { id: string; titel: string; status: SchrittStatus }
export type AuftragStatus = 'laeuft' | 'wartet' | 'fertig' | 'unterbrochen';

export interface AuftragAnzeige {
  /** Kennung des Head-Threads. */
  id: string;
  titel: string;
  headId: string;
  status: AuftragStatus;
  /** Wartet auf ein Ja der Person (Plan-Freigabe) bzw. auf ihre Antwort (Frage eines Mitarbeiters). */
  wartetAuf?: 'ja' | 'antwort' | 'system';
  /** Ein Satz dazu (z. B. warum ein Lauf wartet oder woran er scheiterte) — vom Server, gekürzt. */
  hinweis?: string;
  schritte: AuftragSchritt[];
  fertig: number;
  gesamt: number;
  aktualisiert: string;
  /** Nur bei „unterbrochen“: die Lauf-Kennung für „Weitermachen“ (`neu-starten`). */
  weiter?: string;
}

/** Was die Auswahl von einem Kopf braucht (Index). */
export interface AuftragKopf {
  id: string;
  besitzer: string;
  agent: AgentRef;
  bereich?: unknown;
  titel: string;
  status: FadenStatus;
  elternId?: string;
  kette?: string[];
  lauf?: Pick<LaufZustand, 'status' | 'fehler' | 'wartetAuf' | 'schritte' | 'ende'>;
  aktualisiert: string;
  zaehler?: { plaeneOffen: number; fragenOffen: number };
}
/** Der Head-Thread ganz: Kopf + Pläne + Bretter. */
export type AuftragFaden = AuftragKopf & { plaene?: PlanFreigabe[]; bretter?: Brett[] };

const kurz = (t: string, n: number) => { const e = String(t ?? '').replace(/\s+/g, ' ').trim(); return e.length > n ? `${e.slice(0, n - 1)}…` : e; };
const laeuftNoch = (k: AuftragKopf): boolean =>
  k.status === 'laeuft' || k.status === 'wartet' || k.lauf?.status === 'laeuft' || k.lauf?.status === 'wartet' || (k.zaehler?.plaeneOffen ?? 0) > 0 || (k.zaehler?.fragenOffen ?? 0) > 0;

/** Ist das ein Auftrag, den Manni für DIESE Person an einen Business-Head gegeben hat? (rein — die EINE Auswahlregel.) */
export function istManniAuftrag(k: AuftragKopf, person: string, bereich: 'business' | 'privat' = 'business'): boolean {
  if (!k || k.agent?.art !== 'head' || k.besitzer !== person) return false;
  if (k.kette?.[0] !== 'zoe') return false; // nur, was über Manni kam (an_head) — eigene Head-Chats stehen im Agenten-Bereich
  // GENAU der Bereich (Vorgabe Business; seit 18.12. je Modus von Vision Control): der Head UND der Thread (ein Thread ohne Bereich gilt über seinen Head).
  const anderer = bereich === 'business' ? 'privat' : 'business';
  return headImBereich(k.agent.headId, bereich) && k.bereich !== anderer && fadenImBereich({ bereich: k.bereich, agent: k.agent }, bereich);
}

/**
 * Die Aufträge für die Spalte (rein, nur Köpfe): laufende und wartende immer, abgeschlossene/unterbrochene `fertigStunden` lang; laufende zuerst,
 * dann die jüngsten. Höchstens `hoechstens` — `weitere` nennt den Rest.
 */
export function auftragKoepfe<K extends AuftragKopf>(koepfe: readonly K[], o: { person: string; jetzt: string; bereich?: 'business' | 'privat' }): { koepfe: K[]; weitere: number } {
  const ab = new Date(Date.parse(o.jetzt) - AUFTRAEGE_ANZEIGE.fertigStunden * 3_600_000).toISOString();
  const alle = koepfe
    .filter(k => istManniAuftrag(k, o.person, o.bereich ?? 'business') && (laeuftNoch(k) || k.aktualisiert >= ab))
    .sort((a, b) => Number(laeuftNoch(b)) - Number(laeuftNoch(a)) || b.aktualisiert.localeCompare(a.aktualisiert));
  return { koepfe: alle.slice(0, AUFTRAEGE_ANZEIGE.hoechstens), weitere: Math.max(0, alle.length - AUFTRAEGE_ANZEIGE.hoechstens) };
}

/** Status eines Schritts aus den Mitarbeiter-Threads seines Bretts (rein). */
function brettStatus(b: Brett, kinder: ReadonlyMap<string, AuftragKopf>): SchrittStatus {
  if ((b.eintraege ?? []).some(e => e.art === 'frage' && e.status === 'offen')) return 'wartet';
  const ks = (b.fadenIds ?? []).map(id => kinder.get(id)).filter((k): k is AuftragKopf => !!k);
  if (!ks.length) return 'offen';
  if (ks.some(k => k.status === 'laeuft' || k.lauf?.status === 'laeuft')) return 'laeuft';
  if (ks.some(k => k.status === 'fehler' || k.status === 'abgebrochen')) return 'fehler';
  if (ks.every(k => k.status === 'fertig')) return 'fertig';
  // Nur eingereiht (noch nicht begonnen) ist „offen“; ein Lauf, der auf etwas wartet, ist „wartet“.
  if (ks.some(k => k.status === 'wartet' && !laufEingereiht({ status: k.status, lauf: k.lauf ? { status: k.lauf.status, fehler: k.lauf.fehler, wartetAuf: k.lauf.wartetAuf, schritte: k.lauf.schritte ?? [] } : undefined }))) return 'wartet';
  return ks.some(k => k.status === 'fertig') ? 'laeuft' : 'offen';
}

/**
 * EIN Auftrag als Plan in Schritten (rein). `f` = der Head-Thread ganz, `kinder` = die Köpfe seiner Mitarbeiter-Threads (elternId = f.id),
 * `headName` = Name des Heads aus dem Katalog.
 */
export function auftragAnzeige(f: AuftragFaden, kinder: readonly AuftragKopf[], headName: string): AuftragAnzeige {
  const kind = new Map(kinder.filter(k => k.elternId === f.id).map(k => [k.id, k]));
  const headId = f.agent.art === 'head' ? f.agent.headId : '';
  const plaene = f.plaene ?? [];
  const bretter = f.bretter ?? [];
  const planOffen = plaene.filter(p => p.status === 'offen');
  const abgebrochen = f.status === 'fehler' || f.status === 'abgebrochen' || f.lauf?.status === 'fehler' || f.lauf?.status === 'abgebrochen';
  const fertig = f.status === 'fertig' && !planOffen.length;
  const systemWartet = !abgebrochen && !fertig && f.lauf?.status === 'wartet' && (!!f.lauf.wartetAuf || !!f.lauf.fehler) && f.lauf.wartetAuf !== 'plan';

  const schritte: AuftragSchritt[] = [{ id: 'gesendet', titel: `An ${headName} gegeben`, status: 'fertig' }];
  for (const p of plaene) {
    const n = p.auftraege.length;
    if (p.status === 'offen') {
      schritte.push({ id: `plan-${p.id}`, titel: `Plan freigeben · ${n} ${n === 1 ? 'Auftrag' : 'Aufträge'} an Mitarbeiter`, status: 'wartet' });
      // Die geplanten Aufträge stehen schon da — sie beginnen erst nach dem Ja.
      p.auftraege.forEach((a, i) => schritte.push({ id: `plan-${p.id}-${i}`, titel: kurz(a.auftrag.ziel, AUFTRAEGE_ANZEIGE.schrittZeichen) || `Auftrag ${i + 1}`, status: 'offen' }));
    } else {
      schritte.push({ id: `plan-${p.id}`, titel: p.status === 'freigegeben' ? 'Plan freigegeben' : 'Plan abgelehnt', status: p.status === 'freigegeben' ? 'fertig' : 'fehler' });
    }
  }
  bretter.forEach((b, i) => schritte.push({ id: `brett-${b.id}`, titel: kurz(b.ziel, AUFTRAEGE_ANZEIGE.schrittZeichen) || `Auftrag ${i + 1}`, status: fertig ? 'fertig' : brettStatus(b, kind) }));
  if (!bretter.length && !plaene.length) {
    schritte.push({ id: 'arbeit', titel: `${headName} arbeitet`, status: fertig ? 'fertig' : abgebrochen ? 'fehler' : systemWartet ? 'wartet' : f.status === 'laeuft' || f.lauf?.status === 'laeuft' ? 'laeuft' : 'offen' });
  }
  const alleDurch = schritte.every(s => s.status === 'fertig');
  schritte.push({ id: 'bericht', titel: 'Bericht an Manni', status: fertig ? 'fertig' : abgebrochen ? 'offen' : alleDurch && !planOffen.length ? 'laeuft' : 'offen' });

  const fragen = bretter.some(b => (b.eintraege ?? []).some(e => e.art === 'frage' && e.status === 'offen'));
  const status: AuftragStatus = fertig ? 'fertig' : abgebrochen ? 'unterbrochen' : planOffen.length || fragen || systemWartet ? 'wartet' : 'laeuft';
  const wartetAuf = status !== 'wartet' ? undefined : planOffen.length ? 'ja' as const : fragen ? 'antwort' as const : 'system' as const;
  const grund = (abgebrochen || wartetAuf === 'system') && f.lauf?.fehler ? kurz(f.lauf.fehler, 200) : undefined;
  return {
    id: f.id, titel: kurz(f.titel, AUFTRAEGE_ANZEIGE.titelZeichen) || 'Auftrag', headId, status,
    ...(wartetAuf ? { wartetAuf } : {}),
    ...(grund ? { hinweis: grund } : {}),
    schritte, fertig: schritte.filter(s => s.status === 'fertig').length, gesamt: schritte.length,
    aktualisiert: f.aktualisiert,
    ...(status === 'unterbrochen' ? { weiter: `fd:${f.id}` } : {}),
  };
}

/** Ein Satz je Auftrag (für Mannis flüchtigen Prompt und für Screenreader): „Schritt 2 von 4 · wartet auf dein Ja“. */
export function auftragSatz(a: Pick<AuftragAnzeige, 'status' | 'wartetAuf' | 'fertig' | 'gesamt'>): string {
  const stand = `${a.fertig} von ${a.gesamt} Schritten fertig`;
  if (a.status === 'fertig') return 'fertig — Bericht liegt im Gespräch';
  if (a.status === 'unterbrochen') return `${stand} · unterbrochen — geht mit „Weitermachen“ dort weiter`;
  if (a.status === 'wartet') return `${stand} · ${a.wartetAuf === 'ja' ? 'wartet auf das Ja der Person (Plan-Freigabe)' : a.wartetAuf === 'antwort' ? 'wartet auf eine Antwort der Person' : 'wartet'}`;
  return `${stand} · läuft`;
}
