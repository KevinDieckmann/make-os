// ─── Vision Control › „Woran Manni arbeitet“: ein entstehender Ablauf als kleiner Fluss (23.12.; rein, client-sicher) ───────────────────
// Wunsch des Inhabers (23.12.): „am Anfang will ich alles sehen, was er macht und baut — auch wenn er die Prozesse baut … ich will verstehen, woran er
// arbeitet, damit ich es bewerten kann.“ Baut Manni einen Ablauf (Mehrkanal-Ablauf, Kampagne aus Gesprächen, Follow-up-Regel, eigene Regel), liegt
// er als KARTE im Stapel der Person. Diese Datei liest aus der Eingabe DIESER Karte nur die Form des Ablaufs — Reihenfolge, Kanal, Tag — und macht
// daraus Knoten für das Bild im Arbeitsplan und an der Karte.
//
// Leitplanke (Wächter tests/manni-arbeit-ansicht.test.ts): KEIN freier Text gelangt in das Bild — kein Kampagnenname, kein Betreff, kein Mailtext,
// keine Adresse, keine Kontakt-Kennung. Jeder Knotentext stammt aus den festen Listen unten; Zahlen nur als ganze Tage, Uhrzeit nur in der Form HH:MM.
// Unbekanntes fällt weg (nie geraten). Neues Ablauf-Werkzeug = ein Fall in `prozessBildAus` + Test.

export type ProzessArt = 'mehrkanal' | 'kampagne' | 'followup' | 'regel';

export interface ProzessKnoten {
  /** Reihenfolge im Fluss, ab 1. */
  nr: number;
  art: 'start' | 'schritt' | 'ende';
  /** Fester Text aus den Listen dieser Datei. */
  text: string;
  /** „Tag 3“ · „nach 5 Tagen“ · „08:30“ — nur gerechnet, nie übernommen. */
  wann?: string;
  /** Kanal des Schritts (für das Symbol) — nur aus der festen Liste. */
  kanal?: ProzessKanal;
}

export type ProzessKanal = 'mail' | 'anruf' | 'linkedin' | 'instagram' | 'takt' | 'pruefen' | 'karte';

export interface ProzessBild {
  art: ProzessArt;
  /** Fester Titel der Art („Mehrkanal-Ablauf“ …) — nie der Name, den die Karte trägt. */
  titel: string;
  knoten: ProzessKnoten[];
}

/** Werkzeuge, die einen Ablauf bauen — nur sie bekommen ein Bild. */
export const PROZESS_WERKZEUGE = ['mehrkanal_ablauf_vorbereiten', 'kampagne_aus_gespraechen_vorbereiten', 'followup_regel_vorbereiten', 'regel_anlegen'] as const;
export const istProzessWerkzeug = (name: string | null | undefined): boolean => typeof name === 'string' && (PROZESS_WERKZEUGE as readonly string[]).includes(name);

export const PROZESS_TITEL: Readonly<Record<ProzessArt, string>> = {
  mehrkanal: 'Mehrkanal-Ablauf',
  kampagne: 'Kampagne mit Reihe',
  followup: 'Follow-up-Regel',
  regel: 'Eigene Regel',
};

/** Schritt-Arten des Mehrkanal-Ablaufs (lib/manni/mehrkanal.ts `MK_SCHRITT_ARTEN`) → Text und Kanal. Der Wächter hält beide Listen gleich. */
export const MK_KNOTEN: Readonly<Record<string, { text: string; kanal: ProzessKanal }>> = {
  linkedin_vernetzen: { text: 'LinkedIn vernetzen (du klickst selbst)', kanal: 'linkedin' },
  anruf: { text: 'Anruf (Follow-up in der Power Hour)', kanal: 'anruf' },
  mail: { text: 'Mail (Entwurf zum Ja)', kanal: 'mail' },
  linkedin_nachricht: { text: 'LinkedIn-Nachricht (du schreibst selbst)', kanal: 'linkedin' },
  instagram_nachricht: { text: 'Instagram (du schreibst selbst)', kanal: 'instagram' },
};

const KANAL_KNOTEN: Readonly<Record<'mail' | 'anruf', { text: string; kanal: ProzessKanal }>> = {
  mail: { text: 'Mail', kanal: 'mail' },
  anruf: { text: 'Anruf', kanal: 'anruf' },
};

const RHYTHMUS_TEXT: Readonly<Record<string, string>> = { werktags: 'werktags', taeglich: 'täglich', woechentlich: 'wöchentlich' };

/** Höchstens so viele Schritte zeigt das Bild (die Karten erlauben selbst höchstens acht). */
export const PROZESS_MAX = 8;

const ganzerTag = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 365 ? v : null);
const uhrzeit = (v: unknown): string | null => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);

function mitRahmen(art: ProzessArt, start: string, schritte: Omit<ProzessKnoten, 'nr' | 'art'>[], ende: string): ProzessBild | null {
  if (!schritte.length || schritte.length > PROZESS_MAX) return null;
  const knoten: ProzessKnoten[] = [
    { nr: 1, art: 'start', text: start },
    ...schritte.map((s, i) => ({ nr: i + 2, art: 'schritt' as const, ...s })),
    { nr: schritte.length + 2, art: 'ende', text: ende },
  ];
  return { art, titel: PROZESS_TITEL[art], knoten };
}

/**
 * Das Bild eines Ablaufs aus einer Karte des Stapels (`werkzeug` + `eingabe`) — oder null, wenn die Karte keinen Ablauf baut oder ihre Form nicht
 * eindeutig ist. Rein; liest nur Kennfelder mit festen Werten (`_plan[].art|kanal|tag`, `_tage`, `_arten`, `rhythmus`, `uhrzeit`).
 */
export function prozessBildAus(v: { werkzeug?: unknown; eingabe?: Record<string, unknown> | null } | null | undefined): ProzessBild | null {
  if (!v || typeof v.werkzeug !== 'string' || !istProzessWerkzeug(v.werkzeug)) return null;
  const e = v.eingabe && typeof v.eingabe === 'object' ? v.eingabe : {};
  if (v.werkzeug === 'mehrkanal_ablauf_vorbereiten') {
    if (e._art !== 'mehrkanal' || !Array.isArray(e._plan)) return null;
    const schritte: Omit<ProzessKnoten, 'nr' | 'art'>[] = [];
    for (const p of e._plan as unknown[]) {
      const x = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
      const k = typeof x.art === 'string' && Object.prototype.hasOwnProperty.call(MK_KNOTEN, x.art) ? MK_KNOTEN[x.art] : null;
      const tag = ganzerTag(x.tag);
      if (!k || tag === null) return null;
      schritte.push({ text: k.text, kanal: k.kanal, wann: `Tag ${tag}` });
    }
    return mitRahmen('mehrkanal', 'Person aus der Leadgruppe startet', schritte, 'Antwortet jemand, endet die Reihe für ihn');
  }
  if (v.werkzeug === 'kampagne_aus_gespraechen_vorbereiten') {
    if (e._art === 'folge') return mitRahmen('kampagne', 'Reihe läuft', [{ text: 'Nächste Mails der Reihe zum Ja', kanal: 'karte' }], 'Danach weiter nach Zeitplan');
    if (e._art !== 'neu' || !Array.isArray(e._plan)) return null;
    const schritte: Omit<ProzessKnoten, 'nr' | 'art'>[] = [];
    for (const p of e._plan as unknown[]) {
      const x = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
      const k = x.kanal === 'mail' || x.kanal === 'anruf' ? KANAL_KNOTEN[x.kanal] : null;
      const tag = ganzerTag(x.tag);
      if (!k || tag === null) return null;
      schritte.push({ text: k.text, kanal: k.kanal, wann: `Tag ${tag}` });
    }
    return mitRahmen('kampagne', 'Kampagne startet nach deinem Ja', schritte, 'Antwortet jemand, endet die Reihe für ihn');
  }
  if (v.werkzeug === 'followup_regel_vorbereiten') {
    const tage = Array.isArray(e._tage) ? e._tage : null;
    const arten = Array.isArray(e._arten) ? e._arten : null;
    if (!tage || !arten || tage.length !== arten.length) return null;
    const schritte: Omit<ProzessKnoten, 'nr' | 'art'>[] = [];
    for (let i = 0; i < tage.length; i++) {
      const t = ganzerTag(tage[i]);
      const k = arten[i] === 'mail' || arten[i] === 'anruf' ? KANAL_KNOTEN[arten[i] as 'mail' | 'anruf'] : null;
      if (t === null || !k) return null;
      schritte.push({ text: `Stufe ${i + 1}: ${k.text}`, kanal: k.kanal, wann: `nach ${t} ${t === 1 ? 'Tag' : 'Tagen'}` });
    }
    return mitRahmen('followup', 'Keine Antwort', schritte, 'Antwort kommt — die Regel stoppt');
  }
  // regel_anlegen: Takt → Prüfen → Karte zum Ja.
  const rhythmus = typeof e.rhythmus === 'string' && Object.prototype.hasOwnProperty.call(RHYTHMUS_TEXT, e.rhythmus) ? RHYTHMUS_TEXT[e.rhythmus] : null;
  if (!rhythmus) return null;
  const zeit = uhrzeit(e.uhrzeit);
  return mitRahmen('regel', 'Takt', [
    { text: `Läuft ${rhythmus}`, kanal: 'takt', ...(zeit ? { wann: zeit } : {}) },
    { text: 'Bedingung wird geprüft', kanal: 'pruefen' },
    { text: 'Trifft sie zu: Karte zum Ja', kanal: 'karte' },
  ], 'Nichts wirkt ohne dein Ja');
}

/** Ein Satz für Vorleser und die Karte: „Mehrkanal-Ablauf in 4 Schritten: LinkedIn vernetzen … → Mail …“. */
export function prozessSatz(b: ProzessBild): string {
  const s = b.knoten.filter(k => k.art === 'schritt');
  return `${b.titel} in ${s.length} ${s.length === 1 ? 'Schritt' : 'Schritten'}: ${s.map(k => `${k.text}${k.wann ? ` (${k.wann})` : ''}`).join(' → ')}`;
}
