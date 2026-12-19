// ─── Vision Control › Gesprächsmodus: reden — antworten — wieder reden (19.12. spät; rein, ohne React, ohne DOM) ──────────────────────
// Inhaber 19.12.: „dass er mit mir ganz klar spricht wie in einem Gespräch … ich rede, er antwortet, ich wieder rede — das muss sauber laufen.“
// Die Schleife als Zustandsmaschine (getestet in tests/vision-klar.test.ts); das Dock (ManniDock.tsx) führt nur die Wirkungen aus:
//   hoert ──satz──▶ denkt ──antwortSatz──▶ spricht ──antwortEnde──▶ hoert …
//   · ins Wort fallen: `unterbrechen` während spricht → Vorlesen aus, die laufende Antwort läuft weiter (Text bleibt sichtbar), Manni hört zu;
//   · Ende: Esc, Knopf, „danke, das war's“/„Ende“/„stopp“ oder zweimal hintereinander Stille → aus;
//   · Freigaben: ein gesprochenes Ja/Nein wirkt NUR auf die eine zuletzt angesagte, noch offene Karte — und nie, wenn die Karte den Klick verlangt
//     (Geld · nach außen · Löschen · nach fremdem Text; Regel `klickPflicht` in karte.ts, lib/manni/CLAUDE.md › „J/N auf der fokussierten Karte“).
//     Dann sagt Manni „bitte tipp auf Ja“. Gesendet wird über den vorhandenen Freigabeweg (`per: 'wort'`, der Server prüft selbst noch einmal).

import { jaNein, type JaNein } from '@/lib/manni/ja';

export type SchleifenZustand = 'aus' | 'hoert' | 'denkt' | 'spricht';

export interface Schleife {
  zustand: SchleifenZustand;
  /** Wie oft hintereinander nichts erkannt wurde. */
  stille: number;
  /** Die zuletzt angesagte Karte (Kennung) — nur auf sie wirkt ein gesprochenes Ja/Nein. */
  angesagt: string | null;
}

export const SCHLEIFE_AUS: Schleife = { zustand: 'aus', stille: 0, angesagt: null };
/** Nach so vielen stillen Runden hintereinander endet der Modus von selbst. */
export const STILLE_MAX = 2;

/** Was die Schleife über die angesagte Karte wissen muss (aus dem Gespräch, frisch gelesen). */
export interface KarteLage { id: string; offen: boolean; klickPflicht: boolean }

export type Ereignis =
  | { art: 'start' }
  | { art: 'satz'; text: string; karte?: KarteLage | null }
  | { art: 'antwortSatz' }
  | { art: 'antwortEnde' }
  | { art: 'unterbrechen' }
  | { art: 'stille' }
  | { art: 'ende' }
  | { art: 'esc' }
  | { art: 'angesagt'; id: string | null };

export type Wirkung =
  | { art: 'zuhoeren' }
  | { art: 'schweigen' }
  | { art: 'senden'; text: string }
  | { art: 'entscheiden'; id: string; entscheidung: 'freigeben' | 'ablehnen' }
  | { art: 'sagen'; text: string }
  | { art: 'beenden' };

export const SATZ = {
  start: 'Ich höre.',
  abschied: 'Gut, bis gleich.',
  stille: 'Ich habe nichts gehört — ich bin noch da.',
  klick: 'Das braucht deinen Klick — bitte tipp auf „Ja“ an der Karte.',
  keineKarte: 'Gerade wartet keine Karte auf dein Ja. Tipp sie bitte direkt an.',
} as const;

const norm = (t: string) => t.toLowerCase().normalize('NFC').replace(/[.!?,;:…"'„“’]/g, ' ').replace(/\s+/g, ' ').trim();

/** Beendet den Gesprächsmodus („danke, das war's“, „Ende“, „stopp“, „tschüss“ …) — nur als ganzer, kurzer Satz. */
export function endeSatz(text: string): boolean {
  const t = norm(text);
  if (!t || t.length > 40) return false;
  // Ein bloßes „danke“ beendet nicht (man bedankt sich auch mitten im Gespräch) — erst „danke, das war's“, „Ende“, „stopp“ …
  return /^(ok |okay |gut |super )?(danke( dir| schön)? )?(das wars?|das war es|das war s|das wärs|das wäre es|ende|stopp?|schluss|tschüss|tschüs|ciao|gespräch beenden|beenden)( danke)?$/.test(t);
}

/**
 * Echo-Schutz (20.12.): Hört das Mikrofon während oder kurz nach Mannis Vorlesen etwas, das fast nur aus Wörtern besteht, die er gerade selbst
 * gesagt hat, ist es seine eigene Stimme aus dem Lautsprecher — dann wird es verworfen, sonst spräche Manni mit sich selbst.
 * Echo = mindestens 3 Wörter und mindestens 70 % davon kommen in den zuletzt gesagten Sätzen vor. Kurze Antworten („ja“, „nein“) sind nie Echo.
 */
export function istEcho(gehoert: string, gesagt: readonly string[]): boolean {
  const woerter = norm(gehoert).split(' ').filter(w => w.length > 1);
  if (woerter.length < 3 || !gesagt.length) return false;
  const vorrat = new Set(gesagt.flatMap(x => norm(x).split(' ')));
  const treffer = woerter.filter(w => vorrat.has(w)).length;
  return treffer / woerter.length >= 0.7;
}

/** Startet den Gesprächsmodus per Sprache („Manni, lass uns reden“ — das Weckwort ist schon abgetrennt). */
export function startSatz(text: string): boolean {
  const t = norm(text);
  return t.length <= 60 && /^(?:[\p{L}]+ ){0,2}(?:lass uns (?:mal |kurz |doch )?(?:reden|sprechen|quatschen)|gesprächsmodus(?: an| starten| ein)?)$/u.test(t);
}

/** Wie Manni eine neue Karte ansagt — mit Klick-Pflicht ohne Frage nach dem Ja. */
export function ansage(k: { titel: string; klickPflicht: boolean }, weitere = 0): string {
  const titel = k.titel.replace(/\s+/g, ' ').trim().slice(0, 140) || 'eine Freigabe';
  const mehr = weitere > 0 ? ` Danach ${weitere === 1 ? 'wartet noch eine' : `warten noch ${weitere}`}.` : '';
  return k.klickPflicht ? `Zur Freigabe: ${titel}. ${SATZ.klick}${mehr}` : `Soll ich: ${titel}? Sag ja oder nein.${mehr}`;
}

/** Ein Schritt der Schleife: neuer Zustand und die Wirkungen, die das Dock ausführt. Aus „aus“ heraus wirkt nur `start`. */
export function schritt(s: Schleife, e: Ereignis): { s: Schleife; wirkung: Wirkung[] } {
  if (e.art === 'start') return { s: { zustand: 'hoert', stille: 0, angesagt: null }, wirkung: [{ art: 'zuhoeren' }] };
  if (s.zustand === 'aus') return { s, wirkung: [] };
  switch (e.art) {
    case 'ende': case 'esc':
      return { s: SCHLEIFE_AUS, wirkung: [{ art: 'schweigen' }, { art: 'beenden' }] };
    case 'angesagt':
      return { s: { ...s, angesagt: e.id }, wirkung: [] };
    case 'unterbrechen':
      // Ins Wort fallen: nur das Vorlesen hört auf — die Antwort selbst läuft weiter.
      return s.zustand === 'spricht' ? { s: { ...s, zustand: 'hoert' }, wirkung: [{ art: 'schweigen' }, { art: 'zuhoeren' }] } : { s, wirkung: [] };
    case 'antwortSatz':
      return s.zustand === 'denkt' ? { s: { ...s, zustand: 'spricht' }, wirkung: [] } : { s, wirkung: [] };
    case 'antwortEnde':
      return s.zustand === 'denkt' || s.zustand === 'spricht' ? { s: { ...s, zustand: 'hoert' }, wirkung: [{ art: 'zuhoeren' }] } : { s, wirkung: [] };
    case 'stille': {
      if (s.zustand !== 'hoert') return { s, wirkung: [] };
      const n = s.stille + 1;
      if (n >= STILLE_MAX) return { s: SCHLEIFE_AUS, wirkung: [{ art: 'beenden' }] };
      return { s: { ...s, stille: n, zustand: 'spricht' }, wirkung: [{ art: 'sagen', text: SATZ.stille }] };
    }
    case 'satz': {
      const text = e.text.trim();
      if (!text) return { s, wirkung: [] };
      if (endeSatz(text)) return { s: SCHLEIFE_AUS, wirkung: [{ art: 'schweigen' }, { art: 'sagen', text: SATZ.abschied }, { art: 'beenden' }] };
      const wort: JaNein | null = jaNein(text);
      const s0 = { ...s, stille: 0 };
      if (wort) {
        const k = e.karte;
        // Nur die EINE angesagte Karte, nur solange sie offen (sichtbar) ist.
        if (!k || !s.angesagt || k.id !== s.angesagt || !k.offen) return { s: { ...s0, zustand: 'spricht' }, wirkung: [{ art: 'sagen', text: SATZ.keineKarte }] };
        if (k.klickPflicht) return { s: { ...s0, zustand: 'spricht' }, wirkung: [{ art: 'sagen', text: SATZ.klick }] };
        return { s: { ...s0, zustand: 'denkt', angesagt: null }, wirkung: [{ art: 'entscheiden', id: k.id, entscheidung: wort === 'nein' ? 'ablehnen' : 'freigeben' }] };
      }
      return { s: { ...s0, zustand: 'denkt' }, wirkung: [{ art: 'senden', text }] };
    }
  }
  return { s, wirkung: [] };
}

/**
 * Satzweise vorlesen, sobald der Strom Sätze liefert: die vollständigen Sätze ab `ab` (Zeichenstelle) und die neue Stelle. Ein Satz endet an
 * . ! ? … oder : mit Leerraum danach, oder an einem Absatz. Sehr kurze Stücke (Aufzählungs-Ziffern „1.“) hängen am nächsten Satz.
 */
export function saetzeAus(text: string, ab: number): { saetze: string[]; bis: number } {
  const saetze: string[] = [];
  let bis = ab, start = ab;
  const re = /([.!?…:]+)(\s+)|\n\s*\n/g;
  re.lastIndex = ab;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const ende = m.index + m[0].length;
    const stueck = text.slice(start, ende).trim();
    if (stueck.replace(/[^\p{L}\p{N}]/gu, '').length < 4) continue;
    saetze.push(stueck);
    start = bis = ende;
  }
  return { saetze, bis };
}
