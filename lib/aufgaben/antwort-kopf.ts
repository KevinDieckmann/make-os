// ─── Aufgaben › Überblick: Kopf „Antwort zuerst“ (18.12., Vision-Stil; Form lib/make-one/antwort-kopf.ts) ──────────────────────────────────
// Rein. Dieselben Regeln wie die Kacheln darunter (`kachelAufgaben`: offen, „überfällig“ ohne die, die noch warten) — nur als EINE Zahl:
// „Heute dran“ = meine Aufgaben, die heute fällig oder überfällig sind. Daneben „Meine offenen“ und „Erledigt · 7 Tage“, darunter höchstens drei
// Aufgaben zum Anfassen (überfällige zuerst) bzw. was auf Freigabe wartet. Die Liste kommt gefiltert (Space der Sicht) von der Seite.

import { antwortKopf, type AntwortKopfDaten, type Handgriff } from '@/lib/make-one/antwort-kopf';
import { kachelAufgaben } from './uebersicht';
import { WEG } from '@/lib/wege';
import { tagVon } from '@/lib/zeit';
import type { Task } from '@/types/tasks';

export type AufgabenKopfId = 'auf.heute' | 'auf.offen' | 'auf.erledigt';

/** Tag minus n Tage (JJJJ-MM-TT, Mittag UTC — keine Zeitumstellung). */
const minusTage = (tag: string, n: number) => new Date(Date.parse(`${tag}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);

export function aufgabenKopf(e: { tasks: readonly Task[]; ich: string; heute: string; wartetFreigabe: number; bereich?: 'privat' | 'business' }): AntwortKopfDaten {
  const meine = new Set(kachelAufgaben(e.tasks, 'meine', e.ich, e.heute).map(t => t.id));
  const ueber = kachelAufgaben(e.tasks, 'ueberfaellig', e.ich, e.heute).filter(t => meine.has(t.id));
  const heute = kachelAufgaben(e.tasks, 'heute', e.ich, e.heute).filter(t => meine.has(t.id));
  const dran = ueber.length + heute.length;
  const ab = minusTage(e.heute, 6);
  const erledigt = e.tasks.filter(t => t.status === 'done' && !!e.ich && (t.assignee === e.ich || t.assignee === 'both') && !!t.completedAt && tagVon(t.completedAt) >= ab).length;

  const griffe: Handgriff[] = [
    ...ueber.map(t => ({ id: `t-${t.id}`, text: `${t.title} · überfällig`, href: WEG.aufgabe(t.id), ton: 'kritisch' as const })),
    ...heute.map(t => ({ id: `t-${t.id}`, text: `${t.title} · heute`, href: WEG.aufgabe(t.id), ton: 'achtung' as const })),
  ];
  if (e.wartetFreigabe > 0) griffe.splice(Math.min(griffe.length, 2), 0, { id: 'freigabe', text: `${e.wartetFreigabe} ${e.wartetFreigabe === 1 ? 'Vorschlag wartet' : 'Vorschläge warten'} auf deine Freigabe`, href: WEG.aufgaben({ darstellung: 'zoe', ...(e.bereich ? { bereich: e.bereich } : {}) }) });

  return antwortKopf(
    { id: 'auf.heute', wort: 'Heute dran', wert: String(dran), unter: dran ? (ueber.length ? `davon ${ueber.length} überfällig` : 'alle heute fällig, nichts überfällig') : 'Heute ist nichts fällig — Zeit für das Wichtige ohne Termin.', ...(ueber.length ? { ton: 'achtung' as const } : dran ? {} : { ton: 'gut' as const }) },
    [
      { id: 'auf.offen', wort: 'Meine offenen', wert: String(meine.size), unter: 'mir zugeordnet, noch nicht erledigt' },
      { id: 'auf.erledigt', wort: 'Erledigt · 7 Tage', wert: String(erledigt), unter: 'von mir abgehakt', ...(erledigt ? { ton: 'gut' as const } : {}) },
    ],
    griffe,
  );
}
