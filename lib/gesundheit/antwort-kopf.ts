// ─── Gesundheit › Heute: Kopf „Antwort zuerst“ (18.12., Vision-Stil; Form lib/make-one/antwort-kopf.ts) ─────────────────────────────────
// Rein. NUR für die EIGENE Ansicht (Art. 9: der Kopf zeigt nie die Werte einer anderen Person und steht nie im Business) — die Seite gibt nur
// Werte, die sie für die eigene Person schon geladen hat. EINE Zahl „Tagesform“ (Erholung in %, Grenzen wie der Satz der Seite: ab 66 gut,
// unter 40 achtung — nie rot, eine niedrige Erholung ist keine Dringlichkeit), daneben „Schlaf“ und „Routinen heute“, darunter höchstens drei
// Handgriffe (Morgen-Check, offene Routinen).

import { antwortKopf, type AntwortKopfDaten } from '@/lib/make-one/antwort-kopf';
import { WEG } from '@/lib/wege';

export type GesundheitKopfId = 'ges.form' | 'ges.schlaf' | 'ges.routinen';

/** Stunden → „7,5 h“. */
export const stundenText = (h: number) => `${(Math.round(h * 10) / 10).toLocaleString('de-DE')} h`;

export function gesundheitKopf(e: { rec?: number; schlaf?: number; vonGestern?: boolean; routinen: readonly { label: string; heute: boolean }[] }): AntwortKopfDaten {
  const erledigt = e.routinen.filter(r => r.heute).length;
  const offen = e.routinen.filter(r => !r.heute);
  const form = e.rec == null
    ? { id: 'ges.form', wort: 'Tagesform', wert: '—', unter: 'Noch keine Werte von heute.' }
    : {
      id: 'ges.form', wort: 'Tagesform', wert: `${Math.round(e.rec)} %`,
      unter: `${e.rec >= 66 ? 'Heute darf es Druck sein.' : e.rec >= 40 ? 'Fokussiert, mit Puffer.' : 'Heute nur das Nötige.'}${e.vonGestern ? ' Werte von gestern.' : ''}`,
      ...(e.rec >= 66 ? { ton: 'gut' as const } : e.rec < 40 ? { ton: 'achtung' as const } : {}),
    };
  return antwortKopf(
    form,
    [
      { id: 'ges.schlaf', wort: 'Schlaf', wert: e.schlaf != null ? stundenText(e.schlaf) : '—', unter: e.schlaf != null ? 'letzte Nacht' : 'noch kein Wert' },
      e.routinen.length ? { id: 'ges.routinen', wort: 'Routinen heute', wert: `${erledigt}/${e.routinen.length}`, unter: offen.length ? `${offen.length} offen` : 'alle erledigt', ...(!offen.length ? { ton: 'gut' as const } : {}) } : null,
    ],
    [
      e.rec == null && { id: 'morgen', text: 'Morgen-Check eintragen', href: WEG.gesundheit('morgen') },
      offen.length > 0 && { id: 'routinen', text: offen.length === 1 ? `Routine „${offen[0].label}“ abhaken` : `${offen.length} Routinen heute noch offen`, href: WEG.gesundheit('routinen') },
    ],
  );
}
