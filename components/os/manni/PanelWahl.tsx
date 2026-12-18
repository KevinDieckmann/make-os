'use client';

// ─── Das schwebende Chat-Fenster nur, wenn Vision Control NICHT sichtbar ist (Audit 18.12., Tempo) ───────────────────────────────────────
// In Vision Control sitzt Manni links im Dock; das Chat-Fenster war bisher trotzdem gebaut (Threads geladen, Zähler abgefragt) und nur per CSS
// versteckt. Jetzt wird es dort gar nicht erst gebaut. Am Handy und ausgeschaltet bleibt alles wie bisher. „Manni fragen“ nimmt in Vision Control
// das Dock an (MANNI_FRAGEN_EREIGNIS, `missionSichtbar`) — das Fenster hat dort nichts mehr zu tun.

import { ManniPanel } from '../ManniPanel';
import { useMissionSichtbar } from './useMission';

export function ManniPanelAusserMission() {
  return useMissionSichtbar() ? null : <ManniPanel />;
}
