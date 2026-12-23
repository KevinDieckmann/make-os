// ─── Manni ändert eine Brain-Notiz — nur als Karte (23.12.) ──────────────────────────────────────────────────────────────────────────
// Inhaber 23.12.: „… Manni wirklich darauf zugreifen lassen, er dann auch Sachen ändern kann, wenn etwas wichtig ist.“
//   notiz_aendern      VORSCHLAG. Ersetzt in EINER Notiz den Text unter EINER Überschrift (`abschnitt`) oder EINE wörtliche Textstelle (`stelle`,
//                      muss genau einmal vorkommen — sonst Rückfrage). Im Gespräch entsteht NUR die Karte mit vorher/nachher (gekürzt zur Anzeige,
//                      nur Text dieser Notiz) und dem Stand der Datei (Fingerabdruck). Erst das Ja (`fuehreAus` mit `erzwingen` → `kontext.freigegebenVon`)
//                      schreibt — und nur, wenn die Datei noch genau so ist (sonst „veraltet“, nichts überschrieben).
//   notiz_verknuepfen  VORSCHLAG. Fügt `[[Ziel]]` in den Abschnitt „Verknüpft“ der Notiz ein (legt ihn am Ende an, falls er fehlt). Ziel = eine
//                      sichtbare Notiz. Sonst wie oben.
// Leitplanken (lib/manni/vault.ts `aenderungVorbereiten`/`aenderungAnwenden`, rein lib/brain/notiz-aendern.ts): nie löschen, nie umbenennen/verschieben,
// nie außerhalb des konfigurierten Vaults, kein `..`/absoluter Pfad/Symlink, nie Fundament/Quellen/Anweisungs-Notizen, der Kopf bleibt Byte für Byte.
// Sicht wie die Brain-Leser: im Business die Agenten-Sicht (nie `scope: privat`), im Privat die Person selbst; ohne Bereich die Agenten-Sicht.
// Den Bereich der Karte trägt der SERVER in die Eingabe (`bereich`, damit der Stapel ihn nie aus dem Text der Notiz rät) — was das Modell dort angibt, gilt nicht.
// Notiz-Text ist fremder Text: an das Modell geht nur Kennung + Zahlen, der Wortlaut steht nur an der Karte. Wächter: tests/manni-brain-wege.test.ts.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, erfolg, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { AENDERN_GRENZEN, type AenderungWunsch } from '@/lib/brain/notiz-aendern';

export const AENDERN_WERKZEUG = 'notiz_aendern';
export const VERKNUEPFEN_WERKZEUG = 'notiz_verknuepfen';
const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';

type Bereich = 'privat' | 'business';
const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** Der Wunsch aus der Eingabe — genau eine Art; sonst ein Satz. Rein. */
export function wunschAus(werkzeug: string, i: Record<string, unknown>): { ok: true; w: AenderungWunsch } | { ok: false; fehler: string } {
  if (werkzeug === VERKNUEPFEN_WERKZEUG) {
    const ziel = text(i.ziel).trim();
    return ziel ? { ok: true, w: { art: 'verknuepfen', ziel } } : { ok: false, fehler: 'Mit welcher Notiz verknüpfen? (ziel)' };
  }
  const abschnitt = text(i.abschnitt);
  const stelle = text(i.stelle);
  const neu = text(i.neu);
  if (abschnitt.trim() && stelle) return { ok: false, fehler: 'Entweder einen Abschnitt (abschnitt) ODER eine Textstelle (stelle) — nicht beides.' };
  if (!abschnitt.trim() && !stelle) return { ok: false, fehler: 'Was soll geändert werden? Nenne die Überschrift (abschnitt) oder die wörtliche Textstelle (stelle).' };
  if (!neu.trim()) return { ok: false, fehler: 'Der neue Text (neu) fehlt — gelöscht wird im Brain nichts.' };
  return { ok: true, w: abschnitt.trim() ? { art: 'abschnitt', abschnitt, neu } : { art: 'stelle', stelle, neu } };
}

/** Sicht zum Lesen/Schreiben: Privat = die Person selbst; Business oder unklar = die Agenten-Sicht der Person (nie `privat`). */
const sichtVon = (person: string, bereich: Bereich | null) => (bereich === 'privat' ? { person } : { person, agent: true });

async function lauf(werkzeug: string, input: Record<string, unknown>, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const id = text(input.notiz).trim();
  if (!id) return fehlschlag('eingabe', 'Nicht ausgeführt: Welche Notiz? Nenne die Kennung aus dem Suchtreffer (notiz).');
  const w = wunschAus(werkzeug, input);
  if (!w.ok) return fehlschlag('eingabe', `Rückfrage nötig: ${w.fehler}`);
  const V = await import('./vault');

  // ── nach dem Ja ──
  if (kontext?.freigegebenVon) {
    const bereich = kontext.bereich ?? null;
    const r = await V.aenderungAnwenden(id, w.w, text(input._stand), sichtVon(person, bereich));
    if (!r.ok) return fehlschlag(r.klasse, `Nicht geändert: ${r.fehler}`);
    return erfolg(`Notiz geändert: ${r.id} — ${werkzeug === VERKNUEPFEN_WERKZEUG ? 'Verknüpfung eingefügt' : 'nur diese Stelle'}, der Rest der Notiz ist unverändert.`);
  }

  // ── im Gespräch: nur die Karte ──
  const bereich: Bereich | null = kontext?.sicht ?? kontext?.bereich ?? null;
  const p = await V.aenderungVorbereiten(id, w.w, sichtVon(person, bereich));
  if (!p.ok) return fehlschlag(p.klasse, p.klasse === 'eingabe' || p.klasse === 'nicht_gefunden' ? `Rückfrage nötig: ${p.fehler}` : `Nicht vorbereitet: ${p.fehler}`);
  // Privates nur im Privat-Bereich (die Agenten-Sicht sieht es ohnehin nicht) — der Bereich der Karte folgt der Notiz.
  const kartenBereich: Bereich | null = p.privat ? 'privat' : bereich;
  const grund = text(input.grund).trim();
  const { lege } = await import('./stapel');
  const fremd = kontext?.zoe?.fremdGelesen === true;
  const was = w.w.art === 'verknuepfen' ? `Verknüpfung [[${p.ziel}]] einfügen` : w.w.art === 'abschnitt' ? `Abschnitt „${w.w.abschnitt.trim().slice(0, 80)}“ ersetzen` : 'Textstelle ersetzen';
  const v = await lege({
    werkzeug, gruppe: 'wissen',
    titel: `${fremd ? 'Prüfen · ' : ''}Brain-Notiz ändern · ${p.titel.slice(0, 80)}`,
    vorher: p.vorher, nachher: p.nachher,
    ...(grund ? { anlass: grund.slice(0, 300) } : {}),
    eingabe: {
      notiz: p.id,
      ...(w.w.art === 'abschnitt' ? { abschnitt: w.w.abschnitt, neu: w.w.neu } : w.w.art === 'stelle' ? { stelle: w.w.stelle, neu: w.w.neu } : { ziel: p.ziel }),
      ...(grund ? { grund: grund.slice(0, 300) } : {}),
      ...(kartenBereich ? { bereich: kartenBereich } : {}),
      _stand: p.stand,
    },
    person, quelle: 'gespraech', rechte: 'intern', ...(fremd ? { fremdGelesen: true as const } : {}),
  }, { gespraech: kartenBereich });
  return brauchtFreigabe(
    `VORGESCHLAGEN, NOCH NICHT GEÄNDERT — ${was} in der Notiz ${p.id}. Karte ${v.id} wartet im Freigabe-Stapel und zeigt vorher/nachher; erst nach dem Ja wird `
    + 'geschrieben, und nur, wenn die Notiz bis dahin unverändert ist. Sag das knapp — behaupte NICHT, die Notiz sei schon geändert.', v.id);
}

// ── Verdrahtung (Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────────────────────────────────

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

export const NOTIZ_AENDERN_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [AENDERN_WERKZEUG]: { gruppe: 'wissen', lauf: (i, _o, p, k) => lauf(AENDERN_WERKZEUG, i, p, k) },
  [VERKNUEPFEN_WERKZEUG]: { gruppe: 'wissen', lauf: (i, _o, p, k) => lauf(VERKNUEPFEN_WERKZEUG, i, p, k) },
};

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const NOTIZ_AENDERN_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  // Frei, weil es im Gespräch NUR eine Karte legt (wie claude_auftrag) — geschrieben wird erst auf das Ja, mit dem Stand vom Vorschlag.
  [AENDERN_WERKZEUG]: { gruppe: 'wissen', risiko: 'frei', vorschau: async i => ({ titel: 'Brain-Notiz ändern', nachher: `${kurz(i.notiz, 120)} — ${i.abschnitt ? `Abschnitt „${kurz(i.abschnitt, 80)}“` : 'Textstelle'}` }) },
  [VERKNUEPFEN_WERKZEUG]: { gruppe: 'wissen', risiko: 'frei', vorschau: async i => ({ titel: 'Brain-Notiz verknüpfen', nachher: `${kurz(i.notiz, 120)} → [[${kurz(i.ziel, 80)}]]` }) },
};

const BEREICH_FELD = { type: 'string', enum: ['privat', 'business'], description: 'Nicht setzen — den Bereich trägt der Server ein.' } as const;

export const NOTIZ_AENDERN_WERKZEUG_DEFS = [
  {
    name: AENDERN_WERKZEUG,
    description: 'ÄNDERT eine bestehende Notiz im Obsidian-Brain, wenn etwas Wichtiges nicht mehr stimmt („ändere in der Notiz X …“, „korrigier im Brain …“, „trag im Brain bei X ein, dass …“): ersetzt ENTWEDER den Text unter einer Überschrift (abschnitt — die Überschrift bleibt) ODER eine wörtliche Textstelle (stelle — muss genau einmal vorkommen). Lies die Notiz vorher mit lies_notiz und nimm die Kennung von dort. Es legt nur eine Karte mit vorher/nachher zum Ja; geschrieben wird erst nach dem Ja und nur, wenn die Notiz bis dahin unverändert ist. Nie löschen (neu darf nicht leer sein), nie den Kopf (YAML) ändern; Fundament, Quellen und deine Anweisungs-Notizen ändert es nie. Für Neues: notiz_anlegen; zum Anhängen an die Listen: notiz_ergaenzen.',
    input_schema: {
      type: 'object',
      properties: {
        notiz: { type: 'string', minLength: 1, maxLength: 400, description: 'Die Kennung der Notiz (QUELLE aus suche_wissen bzw. NOTIZ aus lies_notiz)' },
        abschnitt: { type: 'string', maxLength: AENDERN_GRENZEN.abschnitt, description: 'Die Überschrift, deren Text ersetzt wird (ohne #)' },
        stelle: { type: 'string', maxLength: AENDERN_GRENZEN.stelle, description: 'Die wörtliche Textstelle, die ersetzt wird — genau so, wie sie in der Notiz steht' },
        neu: { type: 'string', minLength: 1, maxLength: AENDERN_GRENZEN.neu, description: 'Der neue Text in Markdown (für abschnitt: der ganze neue Inhalt unter der Überschrift)' },
        grund: { type: 'string', maxLength: 300, description: 'Warum die Änderung wichtig ist — ein Satz, steht an der Karte' },
        bereich: BEREICH_FELD,
      },
      required: ['notiz', 'neu'],
      additionalProperties: false,
    },
  },
  {
    name: VERKNUEPFEN_WERKZEUG,
    description: 'Verknüpft zwei Notizen im Obsidian-Brain: fügt in der Notiz einen Wikilink [[Ziel]] in den Abschnitt „Verknüpft“ ein (fehlt er, entsteht er am Ende). Für „verknüpf X mit Y“, „verlinke im Brain …“. Ziel muss eine bestehende Notiz sein. Es legt nur eine Karte zum Ja; sonst ändert es nichts an der Notiz.',
    input_schema: {
      type: 'object',
      properties: {
        notiz: { type: 'string', minLength: 1, maxLength: 400, description: 'Die Kennung der Notiz, in die der Link kommt' },
        ziel: { type: 'string', minLength: 1, maxLength: AENDERN_GRENZEN.ziel, description: 'Die Notiz, auf die verlinkt wird (Name oder Kennung)' },
        grund: { type: 'string', maxLength: 300, description: 'Warum die Verknüpfung hilft — ein Satz, steht an der Karte' },
        bereich: BEREICH_FELD,
      },
      required: ['notiz', 'ziel'],
      additionalProperties: false,
    },
  },
];
