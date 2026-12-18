// ─── Dateien im Manni-Chat · Prüfung auf dem Server (18.12.) ────────────────────────────────────────────────────────────────────────
// Bevor eine Nachricht einen Anhang trägt, prüft der Server jede Kennung gegen die Aufgaben-Ablage — mit DENSELBEN Regeln wie die Route
// `/api/aufgaben/dateien` und das Werkzeug `datei_lesen`: Person im Haushalt der Inhaber (`aufgabenDateienZugang`), nicht an einer
// verborgenen Aufgabe („nur ich“), Konto „nur Business“ nur Business, Team-Konto nur freigegebene Projekte — und die Datei muss im BEREICH
// DES GESPRÄCHS liegen (Business-Chat nie eine Privat-Datei und umgekehrt). Eine Kennung der CRM-Ablage oder eines anderen Haushalts ist
// hier schlicht „nicht gefunden“ (der Bestand ist je Haushalt, die CRM-Ablage ein anderer Bestand).

import { aufgabenDateienListe, aufgabenDateienZugang, aufgabenDateiSichtbar } from '@/lib/dateien/aufgaben-ablage';
import { TYP_LABEL, typGruppe } from '@/lib/dateien/aufgaben-regeln';
import { freieProjekteFuer, verborgeneAufgabenFuer } from '@/lib/aufgaben/sicht';
import type { ChatBereich, GepruefterAnhang } from './chat-anhang';

export type AnhangPruefung = { ok: true; anhaenge: GepruefterAnhang[] } | { ok: false; status: number; fehler: string };

export async function chatAnhaengePruefen(person: string, ids: readonly string[], bereich: ChatBereich | null): Promise<AnhangPruefung> {
  if (!ids.length) return { ok: true, anhaenge: [] };
  const z = await aufgabenDateienZugang(person);
  if (!z) return { ok: false, status: 403, fehler: 'Dateien im Chat gibt es nur für Personen im Haushalt des Inhabers. Nichts gesendet.' };
  if (!bereich) return { ok: false, status: 400, fehler: 'Dateien im Chat brauchen einen Bereich (Privat oder Business). Nichts gesendet.' };
  const [liste, verborgen, frei] = await Promise.all([aufgabenDateienListe(z.haushalt), verborgeneAufgabenFuer(z.person), freieProjekteFuer(z.person)]);
  const anhaenge: GepruefterAnhang[] = [];
  for (const id of ids) {
    const e = liste.find(x => x.id === id);
    // Fremder Bereich zählt wie „nicht gefunden“ — die Antwort verrät nicht, dass es die Datei im anderen Bereich gibt.
    if (!e || e.bereich !== bereich || !aufgabenDateiSichtbar(e, z, verborgen) || (frei && !frei.has(e.projektId))) {
      return { ok: false, status: 404, fehler: 'Einen Anhang gibt es in diesem Bereich nicht (mehr). Nichts gesendet.' };
    }
    const g = typGruppe(e.datei.typ);
    anhaenge.push({ art: 'datei', id: e.id, name: e.datei.name, gruppe: TYP_LABEL[g], bild: g === 'bild' });
  }
  return { ok: true, anhaenge };
}
