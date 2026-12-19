// ─── Vision Control › Sätze, die eine ANSICHT der Hülle öffnen (19.12., Funktions-Check) ───────────────────────────────────────────────
// Rein, client-sicher. Stadt-Blick, Morgen-Briefing und das Brain-Netz gingen bisher nur über Knöpfe auf. Hier erkennt der CODE (nicht das
// Modell) die wenigen eindeutigen Sätze — „zeig mir <Stadt>“, „was ist los am <Ort>“, „starte das Briefing“, „öffne das Brain“ —, die
// Ansicht geht sofort auf, ohne Wartezeit und ohne KI-Kosten. Vorsichtig: nur ganze, kurze Sätze in Befehlsform; alles andere → null, und
// Manni antwortet wie bisher. Städte und Orte kommen aus lib/welt/staedte.json (keine Namen hier).

import { STAEDTE, type Stadt } from '@/lib/welt/staedte';

export type SichtBefehl =
  | { art: 'stadt'; stadt: string; ort?: string; rundgang?: boolean; titel: string }
  | { art: 'briefing' }
  | { art: 'brain' };

const norm = (s: string): string => s.toLowerCase().normalize('NFC')
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

const HOEFLICH = /^(?:bitte |manni |hey manni )+|(?: bitte| mal)+$/g;
const OEFFNEN = /^(?:oeffne|zeig(?:e)?(?: mir)?|starte|geh(?:e)? (?:zu[rm]?|in|auf|nach)|flieg(?:e)? (?:zu[rm]?|nach|ueber)|bring mich (?:zu[rm]?|nach)|schau(?:en wir)? (?:nach|auf)|was (?:ist|geht)(?: heute)? (?:los|ab) (?:in|am|an|auf|im|beim?))\s+(.+)$/;
const ARTIKEL = /^(?:die|den|das|dem|der|unsere[nmr]?|meine[nmr]?|mal)\s+/;

/** Höchstens so lang darf ein Satz sein, den der Code selbst beantwortet — längere Sätze meinen meist mehr. */
export const SICHT_BEFEHL_MAX = 60;

function stadtZu(rest: string, staedte: readonly Stadt[]): SichtBefehl | null {
  const rundgang = /\brundgang\b/.test(rest);
  const q = rest.replace(/\b(?:rundgang|stadt blick|stadtblick|von oben|luftbild|durch|in|von)\b/g, ' ').replace(/\s+/g, ' ').trim().replace(ARTIKEL, '');
  if (q.length < 3) return null;
  for (const s of staedte) {
    if (norm(s.name) === q) return { art: 'stadt', stadt: s.id, titel: s.name, ...(rundgang ? { rundgang: true } : {}) };
    // Ein Ort der Stadt: ganzer Name oder ein Namensteil (zwei mit „&“ verbundene Namen → beide einzeln), nur wenn eindeutig.
    const treffer = s.orte.filter(o => {
      const teile = [norm(o.name), ...o.name.split(/[&·,]/).map(norm)].filter(t => t.length >= 4);
      return teile.includes(q);
    });
    if (treffer.length === 1) return { art: 'stadt', stadt: s.id, ort: treffer[0].id, titel: treffer[0].name };
  }
  return null;
}

/** Den Satz als Ansichts-Befehl lesen — oder null (dann geht er normal an Manni). */
export function sichtBefehl(text: string, staedte: readonly Stadt[] = STAEDTE): SichtBefehl | null {
  if (text.length > SICHT_BEFEHL_MAX) return null;
  const q = norm(text).replace(HOEFLICH, '').trim();
  if (!q) return null;
  if (/^(?:(?:starte|zeig(?:e)?(?: mir)?|oeffne|spiel(?:e)?)\s+)?(?:das |mein |unser )?(?:morgen ?|welt ?)?briefing(?: ab| starten)?$/.test(q)) return { art: 'briefing' };
  if (/^was ist(?: heute)? los in der welt$/.test(q)) return { art: 'briefing' };
  const m = OEFFNEN.exec(q);
  if (!m) return null;
  const rest = m[1].replace(ARTIKEL, '');
  if (/^(?:brain|gehirn|brain netz|netz|wissens ?netz)(?: als netz)?$/.test(rest)) return { art: 'brain' };
  return stadtZu(rest, staedte);
}
