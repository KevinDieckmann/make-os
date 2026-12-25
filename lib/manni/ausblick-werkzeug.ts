// ─── Manni: Die nächsten 14 Tage (25.12., 12/10 — „Manni weiß einfach voll Bescheid“) ─────────────────────────────────────────
// Werkzeug `ausblick_lesen` (lesen, frei): dieselbe Rechnung wie die Karte auf Heute (lib/heute/ausblick-server.ts — nur der Bereich der Sicht,
// nur eigene offene Aufgaben, Fristen über `fristenLesen`, Termine maskiert). Antwort: Satz + höchstens fünf Punkte; die Titel stehen im
// `fremd()`-Block (Fristen tragen Kunden-/Vertragsnamen). Dazu das Bild „Ausblick“ (nur Zahlen, lib/manni/antwort-bild-ausblick.ts).
// Ohne Sicht kein Ausblick (die Sicht wird nie geraten); Manni wechselt den Modus nie.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import { erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import { fremd } from '@/lib/anthropic';
import { wochentag } from '@/lib/heute/ausblick';

export const AUSBLICK_LESEN = 'ausblick_lesen';
const KEINE_PERSON = 'Keine Person — den Ausblick liest Manni nur für eine angemeldete Person.';

async function lauf(_input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const sicht = kontext?.sicht;
  if (sicht !== 'privat' && sicht !== 'business') return fehlschlag('sperre', 'Den Ausblick gibt es je Bereich — oben Privat oder Business wählen.');
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  const k = await kontoSicht(person).catch(() => null);
  if (!k?.imHaushalt || k.operativ) return fehlschlag('rechte', 'Den Ausblick gibt es nur für Mitglieder des Haushalts.');
  const [{ ausblickLesen }, { ausblickBild }] = await Promise.all([import('@/lib/heute/ausblick-server'), import('./antwort-bild-ausblick')]);
  const a = await ausblickLesen(person, sicht).catch(() => null);
  if (!a) return fehlschlag(sicht === 'privat' ? 'rechte' : 'voruebergehend', sicht === 'privat' ? 'Den Bereich Privat gibt es für dieses Konto nicht.' : 'Der Ausblick ist gerade nicht lesbar.');
  const zeilen = a.punkte.map(p => `- ${p.inTagen === 0 ? 'heute' : p.inTagen === 1 ? 'morgen' : `${wochentag(p.tag)} ${p.tag.slice(8, 10)}.${p.tag.slice(5, 7)}.`} · ${p.grund}${p.ton === 'brennt' ? ' (rot)' : ''}: ${p.titel}`);
  const tage = a.tage.filter(t => t.ton !== 'ruhig').map(t => `${wochentag(t.tag)} ${t.tag.slice(8, 10)}.: ${t.ton}, ${t.stunden} h Termine${t.fristen + t.aufgaben ? `, ${t.fristen + t.aufgaben} fällig` : ''}`);
  const text = [
    `Ausblick ${sicht === 'privat' ? 'Privat' : 'Business'}, 14 Tage ab heute. ${a.satz}`,
    tage.length ? `Tage mit Last: ${tage.join(' · ')}.` : 'Kein Tag mit besonderer Last.',
    zeilen.length ? fremd('ausblick', `Das Dringendste zuerst${a.weitere ? ` (${a.weitere} weitere im Kalender)` : ''}:\n${zeilen.join('\n')}`) : 'Keine Fristen und keine fälligen eigenen Aufgaben in den nächsten 14 Tagen.',
    'Zeig das Bild und nenne höchstens die ersten drei Punkte; schlage für einen roten Punkt den nächsten Schritt vor (nur als Vorschlag).',
  ].join('\n');
  return erfolg(text, { bild: ausblickBild(a) });
}

export const AUSBLICK_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof lauf }> = {
  [AUSBLICK_LESEN]: { gruppe: 'aufgaben', lauf },
};

export const AUSBLICK_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [AUSBLICK_LESEN]: { gruppe: 'aufgaben', risiko: 'frei', vorschau: async () => ({ titel: 'Die nächsten 14 Tage lesen', nachher: 'Termine, Fristen und fällige Aufgaben des Bereichs' }) },
};

export const AUSBLICK_DEFS = [
  {
    name: AUSBLICK_LESEN,
    description: 'Die nächsten 14 Tage des aktuellen Bereichs in EINEM Bild: Termin-Stunden je Tag, Fristen, eigene fällige Aufgaben und was davon brennt (rot nur bei Frist mit Folge oder kritischer Aufgabe). Für „Was kommt auf mich zu?“, „Wie sehen die nächsten zwei Wochen aus?“, „Was brennt bald?“. Nur lesen.',
    input_schema: { type: 'object' as const, properties: {}, additionalProperties: false },
  },
];
