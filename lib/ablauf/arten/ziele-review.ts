// ─── Ablauf-Art „Ziele-Review“ (18.12., Vision Control, Paket A5a) — Bereich Business; Privat in ./ziele-review-privat.ts ─────────────────────
// Monat, Quartal oder Jahr durchgehen (Jahr seit 23.12. spät — „Lass uns das Jahr planen“): je offenem Ziel des Horizonts ein Schritt (Ziel auf der Bühne), dazu selbst gerechnet: Fortschritt, Termin, wie viele
// Meilensteine offen/überfällig sind und welcher als nächster fällig ist (nur Kennungen).
//   starten      liest die Ziele über die offizielle Route (`?space=` — Sicht, eigene Ziele, nur Business wie ein Klick) und friert NUR Kennung und
//                Fortschritt beim Start ein.
//   ergebnis     „angesehen“. Mit `fortschritt` (0–100, die Zahl der Person): eine Änderung am Ziel — wie `setze_ziele` IMMER erst auf ein Ja: die Karte
//                (`ablauf_weiter`) liegt im Stapel, der Schritt wartet; das Ja schreibt über PATCH /api/state/ziele mit dem Stand (409 bei fremder Änderung).
//   Plan-Check   (23.12. spät) vor dem Abschluss: Zeit · Geld · Umsatz · To-dos über `planCheckZug` (./woche-planen.ts — derselbe Lese-Weg wie
//                `plan_pruefen`, Vorschläge als Karten über create_task/setze_meilenstein, nie direkt). Horizont: Monat → monat, Quartal/Jahr → quartal.
//   ueberspringen · abschliessen (zählt, schreibt nichts).
// Antworten an Manni: Kennungen und Zahlen — keine Ziel-Titel (die stehen auf der Bühne; lesen kann Manni sie über `planung_lage`).

import { nichtsZuTun } from '../typen';
import { PLAN_CHECK, planCheckZug } from './woche-planen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufBereich, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufStart, AblaufZug } from '../typen';

export const ZIELE_REVIEW_ART = 'ziele-review';
export const ZR = { maxZiele: 20, abschluss: 'abschluss', planCheck: PLAN_CHECK, horizonte: ['monat', 'quartal', 'jahr'] as const } as const;
export type ZrHorizont = (typeof ZR.horizonte)[number];
const HORIZONT_NAME: Readonly<Record<ZrHorizont, string>> = { monat: 'Monat', quartal: 'Quartal', jahr: 'Jahr' };
/** Rein (getestet): der Horizont des Plan-Checks — Geld schaut ohnehin 12 Wochen voraus, das Jahr prüft deshalb das Quartal. */
export const zrPlanHorizont = (h: ZrHorizont): 'monat' | 'quartal' => (h === 'monat' ? 'monat' : 'quartal');

export interface ZrZiel { id: string; fortschritt: number; neu?: number }
export interface ZrDaten { horizont: ZrHorizont; ziele: ZrZiel[]; planKarten?: string[] }
type ZielRoh = { id: string; fortschritt?: number; erledigt?: boolean; archiviertAm?: string; termin?: string; stand?: string } & Record<string, unknown>;
type MsRoh = { id: string; zielId?: string; erledigt?: boolean; faellig?: string };

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const ZIEL_HORIZONTE_ALLE = ['tag', 'woche', 'monat', 'quartal', 'jahr'] as const;
/** Rein (getestet): hat das Ziel Teile, aus denen sich sein Fortschritt rechnet (Meilenstein oder Unterziel)? */
export const zrHatTeile = (zielId: string, ms: readonly MsRoh[], ziele: readonly { id: string; oberzielId?: unknown }[]): boolean =>
  ms.some(m => m.zielId === zielId) || ziele.some(z => z.oberzielId === zielId);

export function zrDaten(a: Pick<Ablauf, 'daten'>): ZrDaten {
  const d = a.daten as Partial<ZrDaten>;
  return {
    horizont: d.horizont === 'monat' || d.horizont === 'jahr' ? d.horizont : 'quartal',
    ziele: Array.isArray(d.ziele) ? (d.ziele as ZrZiel[]).filter(z => z && typeof z.id === 'string') : [],
    ...(Array.isArray(d.planKarten) ? { planKarten: (d.planKarten as unknown[]).filter((x): x is string => typeof x === 'string') } : {}),
  };
}

/** Rein (getestet): die offenen Ziele eines Horizonts — Rang/Termin-Reihenfolge wie geliefert, höchstens `ZR.maxZiele`. */
export function zrZieleAus(liste: readonly ZielRoh[]): ZrZiel[] {
  return liste.filter(z => z && typeof z.id === 'string' && !z.erledigt && !z.archiviertAm).slice(0, ZR.maxZiele).map(z => ({ id: z.id, fortschritt: Math.round(Number(z.fortschritt) || 0) }));
}

/** Rein (getestet): was zu einem Ziel an Meilensteinen hängt — offen, überfällig, nächster fällig (nur Kennung + Tag). */
export function zrMeilensteine(ms: readonly MsRoh[], zielId: string, heute: string): { offen: number; ueberfaellig: number; naechster?: { id: string; faellig: string } } {
  const offen = ms.filter(m => m.zielId === zielId && !m.erledigt);
  const mitTag = offen.filter(m => typeof m.faellig === 'string' && /^\d{4}-\d{2}-\d{2}/.test(m.faellig)).sort((a, b) => a.faellig!.localeCompare(b.faellig!));
  const n = mitTag.find(m => m.faellig! >= heute) ?? mitTag[0];
  return { offen: offen.length, ueberfaellig: mitTag.filter(m => m.faellig! < heute).length, ...(n ? { naechster: { id: n.id, faellig: n.faellig!.slice(0, 10) } } : {}) };
}

async function lesen(person: string, bereich: AblaufBereich) {
  const { planungLesen } = await import('@/lib/manni/planung-werkzeuge');
  const [z, m] = await Promise.all([planungLesen('/api/state/ziele', person, `space=${bereich}`), planungLesen('/api/state/meilensteine', person, `space=${bereich}`)]);
  return { z, ms: m.ok && Array.isArray(m.json.meilensteine) ? m.json.meilensteine as MsRoh[] : [] };
}

function bauen(bereich: AblaufBereich, art: string, titel: string, beschreibung: string): AblaufArt {
  async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
    const h = start.eingabe.horizont ?? 'quartal';
    if (!(ZR.horizonte as readonly unknown[]).includes(h)) return nein(400, 'horizont ist monat, quartal oder jahr.');
    const { z } = await lesen(start.person, bereich);
    if (!z.ok) return nein(z.status, z.fehler);
    const ziele = zrZieleAus(Array.isArray(z.json[h as string]) ? z.json[h as string] as ZielRoh[] : []);
    if (!ziele.length) return nichtsZuTun(`Keine offenen Ziele im Horizont ${h} — nichts gestartet.`);
    const daten: ZrDaten = { horizont: h as ZrDaten['horizont'], ziele };
    return {
      ok: true, titel: `${titel} · ${HORIZONT_NAME[h as ZrHorizont]}`,
      schritte: [
        ...ziele.map((x, i) => ({ id: `z${i + 1}`, titel: `Ziel ${i + 1}`, zusatz: `${x.fortschritt} %`, ziel: { seite: 'ziel', kennung: x.id } })),
        { id: ZR.planCheck, titel: 'Plan-Check', zusatz: 'Zeit · Geld · To-dos' },
        { id: ZR.abschluss, titel: 'Abschluss', zusatz: 'Review abschließen' },
      ],
      daten: daten as unknown as Record<string, unknown>,
    };
  }

  async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
    const d = zrDaten(a);
    if (e.aktion === 'abschliessen') {
      const geaendert = d.ziele.filter(x => x.neu !== undefined).length;
      return { ok: true, fertig: true, abschlussSchritt: ZR.abschluss, meldung: `Review ${d.horizont} abgeschlossen: ${d.ziele.length} Ziele angesehen, ${geaendert} mit neuem Fortschritt (gilt nach dem Ja)${d.planKarten?.length ? `, ${d.planKarten.length} Karte(n) aus dem Plan-Check` : ''}.` };
    }
    if (a.schritte[a.stelle]?.id === ZR.planCheck) {
      if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: 'Plan-Check übersprungen.' };
      if (e.aktion !== 'ergebnis') return nein(400, 'Aktion unbekannt (ergebnis · ueberspringen · abschliessen · abbrechen).');
      const p = await planCheckZug(bereich, zrPlanHorizont(d.horizont), d.planKarten, k);
      if (!p.ok) return p;
      return { ok: true, schritt: 'fertig', zusatz: p.zusatz, daten: { ...d, planKarten: p.planKarten } as unknown as Record<string, unknown>, meldung: `${p.meldung}\nDann „abschliessen“.` };
    }
    const ziel = d.ziele[a.stelle];
    if (!ziel) return nein(409, 'Alle Ziele sind durch — jetzt nur noch „abschliessen“.');
    if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Ziel ${a.stelle + 1} übersprungen.` };
    if (e.aktion !== 'ergebnis') return nein(400, 'Aktion unbekannt (ergebnis · ueberspringen · abschliessen · abbrechen).');
    const roh = e.fortschritt;
    if (roh === undefined || roh === null) return { ok: true, schritt: 'fertig', zusatz: 'angesehen', meldung: `Ziel ${a.stelle + 1} (ziel=${ziel.id}) angesehen. Noch ${d.ziele.length - a.stelle - 1} Ziele.` };
    const neu = Number(roh);
    if (!Number.isInteger(neu) || neu < 0 || neu > 100) return nein(400, 'fortschritt ist eine ganze Zahl von 0 bis 100.');
    // Ein Ziel mit Meilensteinen oder Unterzielen rechnet seinen Fortschritt selbst (`zielFortschrittAusTeilen`) — ein eigener Wert würde beim
    // Schreiben überschrieben. Dann ehrlich ablehnen, statt eine Karte zu legen, die nichts bewirkt.
    {
      const { z, ms } = await lesen(k.person, bereich);
      const alle = z.ok ? ZIEL_HORIZONTE_ALLE.flatMap(h => (Array.isArray(z.json[h]) ? z.json[h] as ZielRoh[] : [])) : [];
      if (zrHatTeile(ziel.id, ms, alle)) return nein(409, `Ziel ${ziel.id} hat Meilensteine oder Unterziele — sein Fortschritt rechnet sich daraus. Ändere den Fortschritt am Meilenstein (setze_meilenstein); hier nur „ergebnis“ ohne fortschritt (angesehen) oder „ueberspringen“.`);
    }

    if (!k.freigegebenVon) {
      // Ziele ändert Manni nur auf ein Ja (wie setze_ziele) — auch im eigenen Gespräch.
      const { lege } = await import('@/lib/manni/stapel');
      const v = await lege({
        werkzeug: 'ablauf_weiter', gruppe: 'meilensteine', titel: `${k.fremdGelesen ? 'Prüfen · ' : ''}Ziele-Review · Fortschritt setzen`,
        nachher: `Ziel ${ziel.id}: ${ziel.fortschritt} % → ${neu} %`,
        eingabe: { ablauf: a.id, ...(k.schritt ? { schritt: k.schritt } : {}), aktion: 'ergebnis', fortschritt: neu }, person: k.person, quelle: 'gespraech', rechte: 'intern',
        ...(k.fremdGelesen ? { fremdGelesen: true as const } : {}),
      }, { gespraech: bereich });
      return { ok: true, schritt: 'wartet_ja', vorschlagId: v.id, zusatz: `${neu} % wartet auf dein Ja`, meldung: `VORGESCHLAGEN, NICHT GEÄNDERT — Ziel ${ziel.id}: Fortschritt ${neu} % liegt als Karte ${v.id} im Freigabe-Stapel und gilt erst nach dem Ja.` };
    }

    const { z } = await lesen(k.person, bereich);
    if (!z.ok) return nein(z.status, z.fehler);
    const jetzt = (Array.isArray(z.json[d.horizont]) ? z.json[d.horizont] as ZielRoh[] : []).find(x => x.id === ziel.id);
    if (!jetzt) return nein(404, 'Dieses Ziel gibt es in diesem Bereich nicht mehr — nichts geändert.');
    const { stand, ...eintrag } = jetzt;
    const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
    const r = await innen('/api/state/ziele', 'PATCH', { horizont: d.horizont, ops: [{ op: 'upsert', eintrag: { ...eintrag, fortschritt: neu }, ...(stand ? { stand } : {}) }] }, k.person);
    if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht geändert: ${innenFehler(r)}`);
    return {
      ok: true, schritt: 'fertig', zusatz: `${neu} %`,
      daten: { ...d, ziele: d.ziele.map((x, i) => (i === a.stelle ? { ...x, neu } : x)) } as unknown as Record<string, unknown>,
      meldung: `Geändert — Ziel ${ziel.id}: Fortschritt ${neu} %.`,
    };
  }

  async function lage(a: Ablauf, k: { person: string; heute: string }): Promise<AblaufErgebnis<{ text: string }>> {
    const d = zrDaten(a);
    const ziel = d.ziele[a.stelle];
    if (a.schritte[a.stelle]?.id === ZR.planCheck) return { ok: true, text: `Alle ${d.ziele.length} Ziele durch · Horizont ${d.horizont}. Aktueller Schritt: Plan-Check — „ergebnis“ prüft Zeit · Geld · Umsatz · To-dos und legt Vorschläge als Karten (create_task/setze_meilenstein, nur zum Ja); „ueberspringen“ lässt aus.` };
    if (!ziel) return { ok: true, text: `Alle ${d.ziele.length} Ziele durch${d.planKarten?.length ? ` · Plan-Check: ${d.planKarten.length} Karte(n) im Stapel (${d.planKarten.join(', ')})` : ''} — es fehlt nur noch „abschliessen“.` };
    const { ms } = await lesen(k.person, bereich);
    const m = zrMeilensteine(ms, ziel.id, k.heute);
    return { ok: true, text: [
      `Ziel ${a.stelle + 1} von ${d.ziele.length} · ziel=${ziel.id} · Horizont ${d.horizont} · Fortschritt beim Start ${ziel.fortschritt} %${ziel.neu !== undefined ? ` · neu ${ziel.neu} %` : ''}`,
      `Meilensteine: ${m.offen} offen${m.ueberfaellig ? `, ${m.ueberfaellig} überfällig` : ''}${m.naechster ? ` · nächster meilenstein=${m.naechster.id} fällig ${m.naechster.faellig}` : ''}`,
      '„ergebnis“ = angesehen; mit „fortschritt“ (0–100, die Zahl der Person) als Karte zum Ja. Titel und Inhalte sieht die Person auf der Bühne (planung_lage liest sie).',
    ].join('\n') };
  }

  // Der Plan-Check gibt Geld (und im Business den Umsatz der Markttraktion) als Zahlen an das Modell — das Etikett trägt es.
  const kategorien = bereich === 'business' ? ['aufgaben', 'kalender', 'finanzen', 'crm'] : ['aufgaben', 'kalender', 'finanzen-privat'];
  return { art, bereich, titel, beschreibung, aktionen: ['ergebnis', 'ueberspringen', 'abschliessen'], kategorien, schritteFuer, weiter, lage };
}

export const zieleReviewFuer = bauen;

export const ZIELE_REVIEW: AblaufArt = bauen('business', ZIELE_REVIEW_ART, 'Ziele-Review',
  'Die Business-Ziele des Monats, Quartals oder Jahres nacheinander: Stand, Meilensteine, nächster Schritt; neuer Fortschritt nur auf ein Ja; am Ende der Plan-Check (Zeit · Geld · Umsatz · To-dos, Vorschläge als Karten).');
