// ─── Ablauf-Art „Gesundheit einrichten“ (25.12.) — Bereich Privat ──────────────────────────────────────────────────────────────────────────────
// Inhaber: „Ich will mir jetzt die Tage alles einstellen mit ihm zusammen.“ Manni geht mit der Person die noch offenen Einstellungen des Bereichs
// Gesundheit durch — Reihenfolge, Texte und „steht schon?“ kommen aus EINER Stelle (lib/gesundheit/einrichtung.ts, Fakten aus den eigenen Beständen).
//   Die Art schreibt selbst NICHTS: eingerichtet wird über die vorhandenen Karten (Manni fragt, schlägt die Karte vor, erst das Ja wirkt) oder auf der
//   Seite; `pruefen` liest danach neu und hakt den Schritt erst ab, wenn er wirklich steht (nie „fertig“ ohne getane Arbeit).
//   Art. 9: gestartet und gelesen nur mit Einwilligung (b) „an die KI“ — ohne sie richtet die Person auf den Seiten selbst ein (die Karte unter
//   Gesundheit › Heute zeigt den Weg). Einwilligungen, WHOOP, Teilen und „Kopf & Energie“ erklärt NUR die Person selbst: dafür zeigt Manni die Seite.
//   In `daten` stehen nur Schritt-Kennungen; Befunde sind ja/nein und Zähler, nie ein Wert. Kein Rat, keine Diagnose.

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import { nichtsZuTun } from '../typen';
import { EINRICHTUNG_SCHRITTE, einrichtungLage, einrichtungSchrittDef, type EinrichtungLage } from '@/lib/gesundheit/einrichtung';

export const GESUNDHEIT_EINRICHTEN_ART = 'gesundheit-einrichten';
export const GE_ABSCHLUSS = 'abschluss';
const PREFIX = 'g-';
const OHNE_EINWILLIGUNG = 'Gemeinsam einrichten geht über Gesundheitsdaten — dafür braucht Manni die Einwilligung „An die KI geben“ (Einstellungen › Datenschutz › Gesundheit). Bis dahin richtest du alles auf den Seiten unter Gesundheit ein.';

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

async function lageLesen(person: string): Promise<EinrichtungLage> {
  const { einrichtungFakten } = await import('@/lib/gesundheit/einrichtung-server');
  return einrichtungLage(await einrichtungFakten(person));
}

/** Rein: die Schritte aus einer Lage — alle offenen (Pflicht zuerst in Listen-Reihenfolge, dann die zusätzlichen), danach der Abschluss. */
export function geSchritte(lage: EinrichtungLage): AblaufAnfang['schritte'] {
  const offen = lage.schritte.filter(s => s.status === 'offen');
  const reihe = [...offen.filter(s => !s.optional), ...offen.filter(s => s.optional)];
  return [
    ...reihe.map(s => ({
      id: `${PREFIX}${s.id}`, titel: s.titel, zusatz: s.optional ? `zusätzlich · ${s.befund}` : s.befund,
      ...(s.seite ? { ziel: { seite: s.seite } } : {}),
    })),
    { id: GE_ABSCHLUSS, titel: 'Abschluss', zusatz: 'was jetzt steht' },
  ];
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const lage = await lageLesen(start.person);
  if (!lage.manni) return nein(403, OHNE_EINWILLIGUNG);
  const schritte = geSchritte(lage);
  if (schritte.length <= 1) return nichtsZuTun(`Dein Bereich Gesundheit ist eingerichtet — ${lage.fertig} von ${lage.gesamt} Grundschritten und ${lage.extraFertig} von ${lage.extraGesamt} zusätzlichen stehen.`);
  return { ok: true, titel: 'Gesundheit einrichten', schritte, daten: { vorher: lage.fertig, gesamt: lage.gesamt } };
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const vorher = typeof a.daten.vorher === 'number' ? a.daten.vorher : 0;
  if (e.aktion === 'abschliessen') {
    const lage = await lageLesen(k.person);
    return { ok: true, fertig: true, abschlussSchritt: GE_ABSCHLUSS, meldung: `Gesundheit einrichten abgeschlossen: ${lage.fertig} von ${lage.gesamt} Grundschritten stehen (vorher ${vorher}), dazu ${lage.extraFertig} von ${lage.extraGesamt} zusätzlichen. Den Stand zeigt Gesundheit › Heute.` };
  }
  const s = a.schritte[a.stelle];
  if (!s || s.id === GE_ABSCHLUSS) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'später', meldung: `„${s.titel}“ übersprungen — geht jederzeit später.` };
  if (e.aktion !== 'pruefen') return nein(400, 'Hier: „pruefen“ (nachdem die Karte bestätigt oder die Seite gespeichert ist), „ueberspringen“ oder „abschliessen“.');
  const id = s.id.slice(PREFIX.length);
  const lage = await lageLesen(k.person);
  const jetzt = lage.schritte.find(x => x.id === id);
  if (!jetzt) return nein(409, 'Diesen Schritt gibt es nicht mehr.');
  if (jetzt.status !== 'fertig') return nein(409, `Steht noch nicht: ${jetzt.titel} — ${jetzt.befund}. Erst die Karte bestätigen bzw. auf der Seite speichern, dann wieder „pruefen“. Nichts abgehakt.`);
  return { ok: true, schritt: 'fertig', zusatz: jetzt.befund, meldung: `„${jetzt.titel}“ steht (${jetzt.befund}). ${lage.fertig} von ${lage.gesamt} Grundschritten.` };
}

/** Beim Lesen: was in diesem Schritt zu klären ist (feste Texte der Liste — nie gespeichert). */
async function anzeige(a: Ablauf): Promise<AblaufSchritt[]> {
  return a.schritte.map(s => {
    const d = s.id.startsWith(PREFIX) ? einrichtungSchrittDef(s.id.slice(PREFIX.length)) : undefined;
    return d ? { ...s, auftrag: d.nurSeite ? `${d.warum} Das erklärst du selbst auf der Seite.` : d.fragen ?? d.warum } : s;
  });
}

async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
  const l = await lageLesen(k.person);
  if (!l.manni) return nein(403, OHNE_EINWILLIGUNG);
  const kopf = `Gesundheit einrichten: ${l.fertig} von ${l.gesamt} Grundschritten stehen, ${l.extraFertig} von ${l.extraGesamt} zusätzlichen.`;
  const s = a.schritte[a.stelle];
  if (!s || s.id === GE_ABSCHLUSS) return { ok: true, text: `${kopf} Es fehlt nur noch „abschliessen“.` };
  const d = einrichtungSchrittDef(s.id.slice(PREFIX.length));
  if (!d) return { ok: true, text: `${kopf} Möglich: pruefen · ueberspringen · abschliessen.` };
  const jetzt = l.schritte.find(x => x.id === d.id);
  const grenze = 'Kein Rat, keine Diagnose, nichts erfinden — nur eintragen, was die Person selbst sagt.';
  if (d.nurSeite) {
    return { ok: true, text: `${kopf} Jetzt: ${d.titel} (${jetzt?.befund ?? '—'}). ${d.warum} Das erklärt NUR die Person selbst auf der Seite — zeig ihr die Seite (ansicht_zeigen seite „${d.seite ?? 'gesundheit'}“), schlag keine Karte vor. Danach „pruefen“. Möglich: pruefen · ueberspringen · abschliessen.` };
  }
  return { ok: true, text: `${kopf} Jetzt: ${d.titel} (${jetzt?.befund ?? '—'}). ${d.warum} Frag: ${d.fragen ?? '—'} Dann als Karte vorschlagen (${(d.karten ?? []).join(' · ') || 'auf der Seite'}); nach dem Ja „pruefen“. ${grenze} Möglich: pruefen · ueberspringen · abschliessen.` };
}

export const GESUNDHEIT_EINRICHTEN_AKTIONEN = ['pruefen', 'ueberspringen', 'abschliessen'] as const;

export const GESUNDHEIT_EINRICHTEN: AblaufArt = {
  art: GESUNDHEIT_EINRICHTEN_ART,
  bereich: 'privat',
  titel: 'Gesundheit einrichten',
  beschreibung: `Gemeinsam alle offenen Einstellungen des Bereichs Gesundheit durchgehen (bis zu ${EINRICHTUNG_SCHRITTE.length}): Manni fragt, schlägt Karten vor, prüft danach — eingerichtet ist erst, was wirklich steht.`,
  aktionen: GESUNDHEIT_EINRICHTEN_AKTIONEN,
  kategorien: ['gesundheit'],
  schritteFuer, weiter, anzeige, lage,
};
