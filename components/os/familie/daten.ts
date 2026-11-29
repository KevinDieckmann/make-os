'use client';

// ─── Familie & Partnerschaft — Daten auf der Seite ──────────────────────────
// Jede Handlung schickt genau eine Einzeländerung (PATCH). Zu zweit bleibt so
// erhalten, was der andere gerade an anderen Einträgen ändert; der Abgleich
// holt alle 20 Sekunden den gemeinsamen Stand.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAbgleich } from '@/hooks/useAbgleich';
import type { Familie, Liste, PaarListe, PaarFunktion, DateIdee } from '@/lib/familie/typen';
import type { TagesFrage } from '@/lib/familie/paar-fragen';
import type { Rhythmus } from '@/lib/familie/logik';
import { neueKennung } from '@/lib/kennung';

export interface TagFaellig { id: string; titel: string; art: string; am: string; faelligAb: string; inTagen: number; erledigt: boolean; wer: string; aktion: string; vorlaufTage: number; datum: string }
export interface Antwort {
  ok: boolean; fehler?: string; person: string; heute: string;
  familie: Familie; rhythmus: Rhythmus;
  gespraech: { datum: string; laufend: Familie['gespraeche'][number] | null };
  tage: TagFaellig[];
  kontakte: (Familie['menschen'][number] & { seit: number | null })[];
  frage: { id: string; text: string; tiefe: number };
  agenda: { offeneThemen: Familie['themen']; offeneVereinbarungen: Familie['vereinbarungen']; businessThemen: Familie['themen']; faelligeKarten: Familie['karten'] };
  mitglieder: { person: string; name: string }[];
  /** Paar-Funktionen (27.11., lib/familie/paar.ts) — fehlt bei einem älteren Server. */
  paar?: PaarLage;
}
export interface PaarLage {
  aus: PaarFunktion[];
  frage: TagesFrage | null;
  erinnern: boolean; erinnerung: string | null;
  slots: string[];
  handyfrei: { fenster: { von: string; bis: string } | null; jetzt: boolean } | null;
  neues: DateIdee | null;
  fairness: { monat: string; bild: { personen: { person: string; karten: number; minuten: number }[]; ohne: { karten: number; minuten: number }; gesamt: number } } | null;
  teilen: { id: string; titel: string }[];
}
/** Paar-Einträge tragen den Stand aus der Antwort; fremde Antworten vor der eigenen kommen nur `verborgen` (ohne Text). */
export type MitStand<T> = T & { stand?: string; verborgen?: boolean };

export const neueId = (p: string) => neueKennung(p);

/**
 * Konflikt (29.11., Stand je Eintrag): der Server hat die Änderung abgelehnt, weil inzwischen jemand anderes schrieb (409). Die eigene Fassung
 * bleibt hier stehen (nie still verworfen) — `erneut` speichert sie über den inzwischen geladenen Serverstand, `verwerfen` nimmt den Serverstand.
 */
export interface FamilieKonflikt { text: string; eigene: string; erneut: () => Promise<unknown>; verwerfen: () => void }

/** Der lesbare Kern einer eigenen Fassung (Titel, Text …) für den Konflikt-Hinweis. Rein. */
export function eigeneFassung(e: Record<string, unknown>): string {
  for (const k of ['titel', 'text', 'name', 'leitbild', 'notiz', 'beschreibung']) if (typeof e[k] === 'string' && (e[k] as string).trim()) return (e[k] as string).trim();
  return '';
}

export function useFamilie() {
  const [d, setD] = useState<Antwort | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [konflikt, setKonflikt] = useState<FamilieKonflikt | null>(null);
  const unterwegs = useRef(0);
  // Der jüngste Stand für `erneut` (nach dem Nachladen) — nie der aus einer alten Schließung.
  const dRef = useRef<Antwort | null>(null);
  dRef.current = d;

  const laden = useCallback(async () => {
    if (unterwegs.current) return;
    try {
      const r = await fetch('/api/familie', { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok || !j.ok) { setFehler(j.fehler ?? 'Nicht erreichbar.'); return; }
      setD(j); setFehler(null);
    } catch { setFehler('Nicht erreichbar.'); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);
  useAbgleich(laden, { alle: 20_000, pausiert: () => unterwegs.current > 0 });

  const schicke = useCallback(async (body: Record<string, unknown>) => {
    unterwegs.current++;
    try {
      const r = await fetch('/api/familie', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (r.ok && j.ok) { setD(j); setFehler(null); } else setFehler(j.fehler ?? 'Nicht gespeichert.');
      return { ...j, status: r.status } as Antwort & { abgelehnt?: number; status: number; konflikte?: unknown[] };
    } catch { setFehler('Nicht gespeichert — keine Verbindung.'); return null; }
    finally { unterwegs.current--; }
  }, []);

  /** Nach 409: Serverstand nachladen, die eigene Fassung als Konflikt behalten (nie still verwerfen). */
  const konfliktMerken = useCallback(async (text: string, eigene: string, erneut: () => Promise<unknown>) => {
    await laden();
    setFehler(null);
    setKonflikt({ text, eigene, erneut: async () => { setKonflikt(null); await erneut(); }, verwerfen: () => setKonflikt(null) });
  }, [laden]);

  /** Einen Eintrag anlegen oder ändern — sofort sichtbar, dann bestätigt. Mit dem Stand aus der letzten Antwort (29.11.): veraltet → Konflikt. */
  const setze = useCallback(<T extends { id: string }>(liste: Liste, eintrag: T): Promise<unknown> => {
    const vorher = (dRef.current?.familie[liste] as unknown as MitStand<{ id: string }>[] | undefined)?.find(x => x.id === eintrag.id);
    setD(alt => {
      if (!alt) return alt;
      const l = (alt.familie[liste] as unknown as { id: string }[]);
      const neu = l.some(x => x.id === eintrag.id) ? l.map(x => (x.id === eintrag.id ? { ...x, ...eintrag } : x)) : [...l, eintrag];
      return { ...alt, familie: { ...alt.familie, [liste]: neu } };
    });
    const { stand, ...ohne } = { ...(vorher ?? {}), ...eintrag } as MitStand<T>;
    return schicke({ ops: [{ liste, op: 'upsert', eintrag: ohne, ...(vorher && stand ? { stand } : {}) }] }).then(j => {
      if (j?.status === 409 && j.konflikte) {
        // Die eigene Änderung (nur die geänderten Felder) bleibt erhalten und lässt sich auf den neuen Stand legen.
        void konfliktMerken(j.fehler ?? 'Inzwischen geändert.', eigeneFassung(eintrag as unknown as Record<string, unknown>), () => setze(liste, eintrag));
      }
      return j;
    });
  }, [schicke, konfliktMerken]);

  const weg = useCallback((liste: Liste, id: string) => {
    const vorher = (dRef.current?.familie[liste] as unknown as MitStand<{ id: string }>[] | undefined)?.find(x => x.id === id);
    setD(alt => (alt ? { ...alt, familie: { ...alt.familie, [liste]: (alt.familie[liste] as unknown as { id: string }[]).filter(x => x.id !== id) } } : alt));
    return schicke({ ops: [{ liste, op: 'delete', id, ...(vorher?.stand ? { stand: vorher.stand } : {}) }] }).then(j => {
      if (j?.status === 409 && j.konflikte) void konfliktMerken(j.fehler ?? 'Inzwischen geändert.', eigeneFassung((vorher ?? {}) as Record<string, unknown>), async () => { await weg(liste, id); });
      return j;
    });
  }, [schicke, konfliktMerken]);

  const felder = useCallback((f: Record<string, unknown>) => schicke({ felder: f }), [schicke]);

  /**
   * Vision feldweise (29.11.): genau EINE Änderung gegen den Serverstand — Leitbild (mit dem gesehenen Text), ein Ziel, ein Ziel weg.
   * Leitbild inzwischen geändert → Konflikt, die eigene Fassung bleibt stehen.
   */
  const vision = useCallback(async (jahr: number, teil: { leitbild?: string; ziel?: { id: string; text?: string; erreicht?: boolean }; zielWeg?: string }): Promise<unknown> => {
    const sah = dRef.current?.familie.visionen.find(v => v.jahr === jahr)?.leitbild ?? '';
    const j = await schicke({ felder: { visionTeil: { jahr, ...teil, ...('leitbild' in teil ? { leitbildVorher: sah } : {}) } } });
    if (j?.status === 409 && 'leitbild' in teil) void konfliktMerken(j.fehler ?? 'Inzwischen geändert.', teil.leitbild ?? '', () => vision(jahr, teil));
    return j;
  }, [schicke, konfliktMerken]);

  /**
   * Paar-Funktionen (27.11.): Änderung mit dem Stand aus der letzten Antwort (neu = ohne Stand). Bei 409 (inzwischen geändert) lädt die
   * Seite neu und zeigt den Hinweis — die Eingabe der Person bleibt im Feld stehen.
   */
  const paar = useCallback(async (liste: PaarListe, op: 'upsert' | 'teil' | 'delete', eintrag: Record<string, unknown> & { id: string }) => {
    const alt = (d?.familie[liste] as MitStand<{ id: string }>[] | undefined)?.find(x => x.id === eintrag.id);
    const stand = alt?.stand;
    const body = op === 'delete' ? { liste, op, id: eintrag.id, stand } : op === 'teil' ? { liste, op, id: eintrag.id, felder: (({ id: _i, ...r }) => r)(eintrag), stand } : { liste, op, eintrag, stand };
    const j = await schicke({ ops: [body] });
    if (!j || !j.ok) void laden();
    return j;
  }, [d, schicke, laden]);

  const name = useCallback((person: string | null | undefined) => {
    if (!person) return '—';
    return d?.mitglieder.find(m => m.person === person)?.name ?? (person.charAt(0).toUpperCase() + person.slice(1));
  }, [d]);

  return { d, fehler, konflikt, laden, setze, weg, felder, vision, paar, name };
}
export type FamilieApi = ReturnType<typeof useFamilie>;

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export function datumLang(iso: string, heute?: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const kurz = `${WT[d.getUTCDay()]}, ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
  if (!heute) return kurz;
  const n = Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${heute}T12:00:00Z`)) / 864e5);
  return n === 0 ? `heute · ${kurz}` : n === 1 ? `morgen · ${kurz}` : n > 1 && n < 7 ? `in ${n} Tagen · ${kurz}` : kurz;
}
