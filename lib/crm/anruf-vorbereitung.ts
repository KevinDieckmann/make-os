// ─── Anruf-Vorbereitung je Kontakt (23.12., Manni führt den Vertrieb) — rein, ohne Modell, nichts gespeichert ─────────────────────────────────
// „Bereite mich auf den Anruf mit <Kontakt> vor“ bzw. je Karte der Power Hour: ein kurzes Blatt aus dem Bestand der Markttraktion — wer (Kennung;
// Name/Firma zeigt die Anzeige bzw. der gekapselte Block des Werkzeugs), letzter Kontakt (Art + Tag), offener Deal mit Stufe und nächstem Schritt,
// zuletzt erkannter Einwand (nur die ART, per Regel aus den eigenen Aktivitäten — nie der Wortlaut), Ziel des Anrufs, eine Eröffnung und zwei Fragen.
// Baut auf `terminBrief` (lib/crm/termin-brief.ts) auf — dieselbe Sicht ohne Art.-18-Personen, dieselben Ziele, dieselben offenen Fragen.
// Eröffnung und Fragen sind feste Vorlagen (Sie-Form) — keine Namen, Firmen oder Beträge im Code.

import type { Kontakt } from '@/lib/make-one/crm';
import { ereignisMs } from '@/lib/make-one/crm';
import { tagVon } from '@/lib/zeit';
import { terminBrief, TERMIN_ZIEL_TEXT, type BriefSicht, type TerminZiel } from './termin-brief';
import { einwaendeErkennen, type EinwandArt } from './einwaende';

/** Die Stellschrauben der Anruf-Vorbereitung — an EINER Stelle. */
export const ANRUF_VORBEREITUNG = {
  /** So viele Fragen stehen auf dem Blatt. */
  fragen: 2,
  /** So viele jüngste Aktivitäten werden per Regel auf einen Einwand geprüft. */
  einwandAktivitaeten: 10,
  /** Ein erkannter Einwand zählt nur, wenn er höchstens so viele Tage alt ist. */
  einwandTage: 180,
} as const;

/** Fragen je Kernfrage der Qualifizierung (Kennungen aus `KRITERIEN` bzw. gleichnamige Kriterien der eigenen Einstellungen). */
export const FRAGE_JE_KRITERIUM: Readonly<Record<string, string>> = {
  schmerz: 'Was kostet Sie das Thema heute — Zeit, Geld oder Nerven?',
  entscheider: 'Wer entscheidet außer Ihnen noch mit, und wie läuft so eine Entscheidung bei Ihnen?',
  budget: 'Gibt es dafür schon einen Rahmen bzw. ein Budget?',
  zeitpunkt: 'Bis wann soll das gelöst sein — und was passiert, wenn es später wird?',
  wirkung: 'Woran würden Sie in drei Monaten merken, dass es sich gelohnt hat?',
  alternative: 'Welche Alternativen schauen Sie sich gerade an — oder was passiert, wenn Sie nichts tun?',
};

/** Rückfall-Fragen je Ziel, wenn keine offene Qualifizierungsfrage da ist. */
export const FRAGEN_JE_ZIEL: Readonly<Record<TerminZiel, readonly string[]>> = {
  qualifizieren: ['Was hat Sie dazu gebracht, sich das gerade jetzt anzuschauen?', 'Wie lösen Sie das Thema heute?'],
  folgetermin: ['Wer sollte beim nächsten Gespräch unbedingt dabei sein?', 'Welcher Termin in den nächsten zwei Wochen passt Ihnen?'],
  entscheidung: ['Was brauchen Sie noch, um eine Entscheidung zu treffen?', 'Bis wann möchten Sie entscheiden?'],
  start: ['Wer ist bei Ihnen der Ansprechpartner für den Start?', 'Was muss in den ersten zwei Wochen passieren, damit Sie zufrieden sind?'],
};

/** Eröffnung je Ziel — mit bzw. ohne letzten Kontakt (`{tag}` = Tag des letzten Kontakts). */
export const EROEFFNUNG: Readonly<Record<TerminZiel, { mit: string; ohne: string }>> = {
  qualifizieren: {
    mit: 'Wir hatten am {tag} Kontakt — ich rufe kurz an, um zu verstehen, wo Sie gerade stehen. Passt es zwei Minuten?',
    ohne: 'Ich rufe kurz an, um zu verstehen, ob das Thema bei Ihnen gerade eine Rolle spielt. Passt es zwei Minuten?',
  },
  folgetermin: {
    mit: 'Ich knüpfe an unseren Kontakt vom {tag} an — mein Ziel heute: einen festen nächsten Termin mit allen Beteiligten.',
    ohne: 'Mein Ziel heute: einen festen nächsten Termin mit allen Beteiligten vereinbaren.',
  },
  entscheidung: {
    mit: 'Ich melde mich zu unserem Stand vom {tag} — wie sieht es bei Ihnen mit der Entscheidung aus?',
    ohne: 'Ich melde mich zu unserem Angebot — wie sieht es bei Ihnen mit der Entscheidung aus?',
  },
  start: {
    mit: 'Schön, dass wir zusammenarbeiten — ich knüpfe an den {tag} an und möchte die ersten Schritte festhalten.',
    ohne: 'Schön, dass wir zusammenarbeiten — ich möchte kurz die ersten Schritte festhalten.',
  },
};

/** Anzeige-Wort je Aktivitäts-Art (nur feste Wörter). */
const ART_WORT: Readonly<Record<string, string>> = {
  anruf: 'Anruf', mail: 'Mail', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', termin: 'Termin', gespraech: 'Gespräch', notiz: 'Notiz', antwort: 'Antwort', event: 'Event',
};
const SYSTEM = new Set(['system', 'stufe', 'uebergabe']);

export interface AnrufVorbereitung {
  kontaktId: string;
  firmaId?: string;
  letzterKontakt?: { art: string; tag: string };
  deal?: { id: string; stufe: string; offen: boolean; naechsterSchrittAm?: string; weiterWenn?: string };
  letzterEinwand?: { art: EinwandArt; tag: string };
  wahrscheinlicheEinwaende: EinwandArt[];
  ziel: TerminZiel;
  zielText: string;
  eroeffnung: string;
  fragen: string[];
}

export type AnrufVorbereitungErgebnis = { ok: true; v: AnrufVorbereitung } | { ok: false; grund: 'ausgenommen' | 'nicht-gefunden' | 'ohne-bezug' };

const tagDer = (a: { am: string; wann?: string }): string => {
  const ms = ereignisMs(a as Parameters<typeof ereignisMs>[0]);
  return Number.isFinite(ms) ? tagVon(new Date(ms).toISOString()) : tagVon(a.am);
};
const tageZwischen = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** Der zuletzt erkannte Einwand (nur Art + Tag) aus den jüngsten eigenen Aktivitäten — per Regel, nie der Wortlaut. Rein. */
export function letzterEinwandAus(k: Pick<Kontakt, 'aktivitaeten'>, heute: string): { art: EinwandArt; tag: string } | undefined {
  const akt = [...(k.aktivitaeten ?? [])].filter(a => a && !SYSTEM.has(a.art) && a.von !== 'system' && typeof a.text === 'string' && a.text.trim())
    .sort((a, b) => ereignisMs(b) - ereignisMs(a)).slice(0, ANRUF_VORBEREITUNG.einwandAktivitaeten);
  for (const a of akt) {
    const tag = tagDer(a);
    if (tageZwischen(tag, heute) > ANRUF_VORBEREITUNG.einwandTage) break;
    const e = einwaendeErkennen(a.text!.slice(0, 4000));
    if (e.abmeldung) return undefined; // eine Abmeldung ist kein Einwand — die Kanal-Ampel/Werbesperre regelt das
    if (e.einwaende[0]) return { art: e.einwaende[0].art, tag };
  }
  return undefined;
}

/** Zwei Fragen: zuerst die offenen Qualifizierungsfragen (eigene Kriterien mit Namen), dann die Vorlagen des Ziels. Rein. */
export function fragenAus(offen: readonly { id: string; name: string }[], ziel: TerminZiel, n: number = ANRUF_VORBEREITUNG.fragen): string[] {
  const raus: string[] = [];
  for (const f of offen) {
    if (raus.length >= n) break;
    raus.push(FRAGE_JE_KRITERIUM[f.id] ?? `Noch offen: ${f.name} — wie sieht das bei Ihnen aus?`);
  }
  for (const f of FRAGEN_JE_ZIEL[ziel]) { if (raus.length >= n) break; if (!raus.includes(f)) raus.push(f); }
  return raus;
}

/** Die Eröffnung aus Ziel und letztem Kontakt. Rein. */
export const eroeffnungAus = (ziel: TerminZiel, letzterTag?: string): string =>
  letzterTag ? EROEFFNUNG[ziel].mit.replace('{tag}', letzterTag) : EROEFFNUNG[ziel].ohne;

/** Das Blatt zu einem Kontakt (rein). Eingeschränkte Personen (Art. 18) → kein Blatt. */
export function anrufVorbereitung(s: BriefSicht, kontaktId: string): AnrufVorbereitungErgebnis {
  if (s.eingeschraenkt.has(kontaktId)) return { ok: false, grund: 'ausgenommen' };
  const k = s.kontakte.find(x => x.id === kontaktId);
  if (!k) return { ok: false, grund: 'nicht-gefunden' };
  const b = terminBrief(s, { kontaktId });
  if (!b.ok) return { ok: false, grund: b.grund };
  const brief = b.brief;
  // Letzter Kontakt der PERSON selbst (nicht der Firma) — sonst bleibt er leer, nie geraten.
  const eigene = [...(k.aktivitaeten ?? [])].filter(a => a && !SYSTEM.has(a.art) && a.von !== 'system').sort((a, b2) => ereignisMs(b2) - ereignisMs(a));
  const letzter = eigene[0] ? { art: ART_WORT[eigene[0].art] ?? eigene[0].art, tag: tagDer(eigene[0]) } : undefined;
  const einwand = letzterEinwandAus(k, s.heute);
  return {
    ok: true,
    v: {
      kontaktId: k.id,
      ...(brief.firmaId ? { firmaId: brief.firmaId } : {}),
      ...(letzter ? { letzterKontakt: letzter } : {}),
      ...(brief.deal ? { deal: { id: brief.deal.id, stufe: brief.deal.stufe, offen: brief.deal.offen, ...(brief.deal.naechsterSchrittAm ? { naechsterSchrittAm: brief.deal.naechsterSchrittAm } : {}), ...(brief.deal.weiterWenn ? { weiterWenn: brief.deal.weiterWenn } : {}) } } : {}),
      ...(einwand ? { letzterEinwand: einwand } : {}),
      wahrscheinlicheEinwaende: brief.einwaende,
      ziel: brief.ziel,
      zielText: TERMIN_ZIEL_TEXT[brief.ziel],
      eroeffnung: eroeffnungAus(brief.ziel, letzter?.tag),
      fragen: fragenAus(brief.offeneFragen, brief.ziel),
    },
  };
}

/** Das Blatt als Zeilen OHNE Namen — für Modell, Power-Hour-Lage und Karte (nur Kennungen, Tage, Arten, feste Vorlagen). Rein. */
export function anrufVorbereitungZeilen(v: AnrufVorbereitung, einwandName: (a: EinwandArt) => string): string[] {
  return [
    `Anruf-Vorbereitung · Kontakt ${v.kontaktId}${v.firmaId ? ` · Firma ${v.firmaId}` : ''}`,
    `Letzter Kontakt: ${v.letzterKontakt ? `${v.letzterKontakt.art} am ${v.letzterKontakt.tag}` : 'keiner im Bestand'}`,
    v.deal ? `Deal ${v.deal.id} · Stufe ${v.deal.stufe}${v.deal.offen ? '' : ' (beendet)'}${v.deal.naechsterSchrittAm ? ` · nächster Schritt ${v.deal.naechsterSchrittAm}` : ' · ohne nächsten Schritt'}` : 'Deal: keiner offen',
    `Letzter Einwand: ${v.letzterEinwand ? `${v.letzterEinwand.art} (${einwandName(v.letzterEinwand.art)}) am ${v.letzterEinwand.tag}` : 'keiner erkannt'}${v.wahrscheinlicheEinwaende.length ? ` · rechne mit: ${v.wahrscheinlicheEinwaende.map(einwandName).join(', ')}` : ''}`,
    `Ziel des Anrufs: ${v.zielText}${v.deal?.weiterWenn ? ` (weiter, wenn: ${v.deal.weiterWenn})` : ''}`,
    `Eröffnung: „${v.eroeffnung}“`,
    ...v.fragen.map((f, i) => `Frage ${i + 1}: „${f}“`),
  ];
}
