// ─── MAKE OS — Der Gesundheitslauf ──────────────────────────────────────────
// Was der Agent „gesundheit" tut, wenn der Takt ihn ruft: für jede gekoppelte
// Person nachsehen, welcher Slot dran ist, die Nachricht bauen, senden,
// merken. Deterministisch — kein Modell. Das Modell kommt erst, wenn die Person
// antwortet.
//
// Nicht gekoppelt = übersprungen und trotzdem markiert. Sonst würde der Takt
// jede Minute denselben Auftrag einreihen, solange niemand gekoppelt ist.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { speicherFuer, nameVon, type Person } from '@/lib/manni/raum';
import { alleSpeicher, namenVon } from '@/lib/zugang/konten';
import { resolveVitals } from '@/lib/vitals';
import { localDay } from '@/lib/zeit';
import { anPersonMelden, botenEingerichtet, botenKanalFuer, inhalteErlaubtFuer } from '@/lib/manni/an-person';
import { faelligeSlots, markiere, morgenText, mittagText, abendText, wochenText, type Slot, type TaktStand } from './takt';
import { hautTrend, streakStand, rhythmusQuote, type HautLog, type StreakLog, type RoutinenLog } from './eintraege';
import { routinenSichtbarFuer } from '@/lib/planung/bereich-sicht-server';
import { appLink, hinweisCheckIn } from '@/lib/datenschutz/telegram-text';
import { aussenAdresse } from '@/lib/innen';
import { MODULE_AUS, symptomAnzeige, type ModulStand } from './module';

type Routine = import('@/lib/planung/typen').Routine;


/**
 * Aktive Routinen, die `person` sieht — eigene und gemeinsame (`sichtbarFuer`, Praxis-Fund 04.10.); seit 09.10. (E4-Rest) im Umfang der
 * Person (`routinenSichtbarFuer`: ein Konto „nur Business“ bekommt keine Routine des Privat-Bereichs, außerhalb des Haushalts keine).
 */
async function routinen(person: Person): Promise<Routine[]> {
  const f = await loadJson<{ routinen?: Routine[] }>('routinen');
  return routinenSichtbarFuer((f?.routinen ?? []).filter(r => r.aktiv), person);
}

/** Die Module der Person (Symptom-Tagebuch, Zähler „Sauber geblieben“) — NUR aus ihrer eigenen Einstellung bzw. ihrem eigenen
 *  Altbestand (EINE Regel `moduleWirksam`, lib/gesundheit/module.ts; 09.10.): Abendfragen und Wochenrückblick nennen nur Module,
 *  die die Person führt. Nicht lesbar → beide aus (lieber eine Frage zu wenig als eine zu einem Modul, das sie nicht führt). */
async function moduleEinstellung(person: Person): Promise<{ module: ModulStand; symptom: string | null }> {
  try {
    const { moduleUndKoerper } = await import('./module-server');
    const { module: m, koerper } = await moduleUndKoerper(person);
    return { module: m, symptom: symptomAnzeige(koerper, m.haut) };
  } catch { return { module: { ...MODULE_AUS }, symptom: null }; }
}

/** Die Fragen des Tages-Checks, die die Person gewählt hat (09.10.) — nur ihre eigene Einstellung; nicht lesbar → keine. */
async function checkKurz(person: Person): Promise<string[]> {
  try {
    const [{ alltagLaden }, { aktiveFragen }] = await Promise.all([import('./alltag-server'), import('./tages-check')]);
    return aktiveFragen((await alltagLaden(person)).alltag.check).map(f => f.kurz);
  } catch { return []; }
}

/** Schlaf-Hilfe (09.10.): die Schlafenszeit von heute Abend — nur aus der EIGENEN Einstellung und den eigenen Werten, nur mit
 *  Einwilligung (a); diese Zeile steht nur in der vollen Nachricht (Inhalts-Ausnahme der Person). Nicht lesbar → keine Zeile. */
async function schlafenszeitHeute(person: Person, heute: string): Promise<{ schlafenszeit?: string }> {
  try {
    const { gesundheitVerarbeitungErlaubt } = await import('@/lib/datenschutz/gesundheit-einwilligung');
    if (!(await gesundheitVerarbeitungErlaubt(person))) return {};
    const { alltagLaden, schlafLageFuer } = await import('./alltag-server');
    const l = await schlafLageFuer(person, (await alltagLaden(person)).alltag, heute);
    return l.schlafenszeit ? { schlafenszeit: l.schlafenszeit } : {};
  } catch { return {}; }
}

/** WHOOP frisch holen (08.10.): für JEDE Person mit eigener Verbindung (vorher fest nur das Erstkonto) — wartet höchstens 30 s.
 *  Fehler sind hier keine: die Morgennachricht sagt dann eben ehrlich „keine Werte“. */
async function whoopHolen(person: Person): Promise<void> {
  try { const { whoopFrischFuer } = await import('@/lib/whoop/takt'); await whoopFrischFuer(person); } catch { /* nichts — die Nachricht kommt trotzdem */ }
}

/**
 * Fällige private Posten für die Morgennachricht (24.09.). Kevin hat Beträge
 * in Briefings ausdrücklich erlaubt. Nur für Personen mit Haushalt; Telegram-
 * Bot-Chats sind nicht Ende-zu-Ende-verschlüsselt — das weiß Kevin.
 */
async function haushaltZeilen(person: Person): Promise<string> {
  try {
    const { haushaltFuer } = await import('@/lib/finanzen/haushalt/zugriff');
    const z = await haushaltFuer(person);
    if (!z) return '';
    const { ladeHaushalt } = await import('@/lib/finanzen/haushalt/speicher');
    const { faelligeZeilen } = await import('@/lib/finanzen/haushalt/manni');
    const zeilen = faelligeZeilen(await ladeHaushalt(z.haushalt)).slice(0, 4);
    return zeilen.length ? `\n\n💶 Finanzen\n${zeilen.map(t => `• ${t}`).join('\n')}` : '';
  } catch { return ''; }
}

/**
 * Die Nachricht eines Slots aufs Handy. Seit 05.10. (DSGVO, Telegram ist nicht Ende-zu-Ende-verschlüsselt, Drittland):
 * ohne die Ausnahme der Person NUR ein neutraler Hinweis mit Link — keine Werte (Recovery, Schlaf), keine Fragen zu
 * Beschwerden, keine Beträge. Mit der Ausnahme wie früher. Seit 08.10. (Manni auf WhatsApp) zählt die Ausnahme DES Kanals,
 * der genutzt wird (`inhalteErlaubtFuer`: WhatsApp „Inhalte senden“, sonst wie bisher Telegram).
 */
export async function nachrichtFuer(person: Person, slot: Slot, _origin: string, o: { voll?: boolean } = {}): Promise<string> {
  const heute = localDay();
  const name = (await namenVon())[person] ?? nameVon(person);
  // `voll` ausdrücklich: ein Weg, der den Kanal schon kennt (die Telegram-Kopplung schickt direkt in den Chat → Telegram-Ausnahme).
  const voll = o.voll ?? await inhalteErlaubtFuer(person).catch(() => false);
  if (!voll) return hinweisCheckIn(name, slot, appLink(aussenAdresse(), '/os/gesundheit'));
  // Routinen 2 (10.10.): nur, was heute nach Rhythmus dran ist (feste Tage, x-mal pro Woche, Pausen, Zeitraum) — nicht jede aktive Routine.
  const alleAktiv = await routinen(person);
  const { heuteFaellig } = await import('@/lib/planung/routinen');
  const log = (await loadJson<RoutinenLog>(speicherFuer('health-log', person))) ?? {};
  const alle = heuteFaellig(alleAktiv, person, log, heute).map(x => x.routine);
  if (slot === 'morgen') {
    await whoopHolen(person);
    const v = await resolveVitals(heute, person);
    const text = morgenText({
      name,
      vitals: { rec: v.rec, sleep: v.sleep, heute: v.heute },
      routinen: alle.filter(r => r.wann === 'morgen').map(r => r.label),
      ...(await schlafenszeitHeute(person, heute)),
    });
    return text + await haushaltZeilen(person);
  }
  if (slot === 'mittag') return mittagText(name);
  const anzeige = await moduleEinstellung(person);
  if (slot === 'abend') {
    return abendText({
      name,
      routinen: alle.filter(r => r.wann === 'abend').map(r => r.label),
      streakAktiv: anzeige.module.serie,
      symptom: anzeige.symptom,
      check: await checkKurz(person),
    });
  }
  // woche
  // Tagebücher nur der eingeschalteten Module — ein ausgeschaltetes wird gar nicht gelesen.
  const [haut, streak, hl, journal, vitalsLog] = await Promise.all([
    anzeige.module.haut ? loadJson<HautLog>(speicherFuer('haut', person)) : Promise.resolve(null),
    anzeige.module.serie ? loadJson<StreakLog>(speicherFuer('streak', person)) : Promise.resolve(null),
    loadJson<RoutinenLog>(speicherFuer('health-log', person)),
    loadJson<Record<string, unknown>>(speicherFuer('journal', person)),
    loadJson<Record<string, { rec?: number }>>(speicherFuer('vitals', person)),
  ]);
  const t7 = Array.from({ length: 7 }, (_, i) => { const d = new Date(`${heute}T12:00:00`); d.setDate(d.getDate() - i); return localDay(d); });
  const recs = t7.map(d => vitalsLog?.[d]?.rec).filter((x): x is number => typeof x === 'number');
  // Prüf-Fund 11.10.: Quote nach Rhythmus je Routine (nur fällige Tage), nicht „alle Routinen an jedem Tag“.
  const q = rhythmusQuote(hl ?? {}, alleAktiv, heute, 7);
  return wochenText({
    name,
    recovery7: recs.length ? Math.round(recs.reduce((a, b) => a + b, 0) / recs.length) : undefined,
    routinenQuote: q.quote ?? 0, routinenTage: q.tage,
    journalTage: t7.filter(d => journal?.[d]).length,
    haut: hautTrend(haut ?? {}, heute),
    streak: streakStand(streak ?? {}, heute),
    symptom: anzeige.symptom,
    module: anzeige.module,
  });
}

export interface LaufErgebnis { ok: boolean; text: string; gesendet: number; uebersprungen: number }

export async function gesundheitsLauf(origin: string, nur?: Slot, jetzt = new Date()): Promise<LaufErgebnis> {
  if (!(await botenEingerichtet())) return { ok: false, text: 'Kein Bote eingerichtet (Manni auf WhatsApp oder Telegram) — der Gesundheits-Takt hat keinen Weg aufs Handy.', gesendet: 0, uebersprungen: 0 };
  const heute = localDay(jetzt);
  let stand = (await loadJson<TaktStand>('gesundheit-takt')) ?? {};
  const zeilen: string[] = [];
  let gesendet = 0, uebersprungen = 0;

  const namen = await namenVon();
  for (const person of await alleSpeicher()) {
    const slots = faelligeSlots(stand, person, jetzt, heute).filter(s => !nur || s === nur);
    if (!slots.length) continue;
    // Manni auf WhatsApp (verbunden) oder Telegram (gekoppelt) — sonst übersprungen wie bisher (08.10.: EIN Sendeweg, lib/manni/an-person.ts).
    const gekoppelt = (await botenKanalFuer(person)) !== null;
    for (const slot of slots) {
      if (!gekoppelt) {
        uebersprungen++;
        zeilen.push(`${namen[person] ?? nameVon(person)} · ${slot}: nicht gekoppelt, übersprungen`);
      } else {
        const text = await nachrichtFuer(person, slot, origin);
        const r = await anPersonMelden(person, 'gesundheit', text, { link: '/os/gesundheit' });
        if (r.erreicht) { gesendet++; zeilen.push(`${namen[person] ?? nameVon(person)} · ${slot}: gesendet`); }
        else { zeilen.push(`${namen[person] ?? nameVon(person)} · ${slot}: ${r.fehler ?? 'nicht zugestellt'}`); continue; }
      }
      stand = markiere(stand, person, slot, heute);
    }
  }
  await updateJson<TaktStand>('gesundheit-takt', () => stand);
  return { ok: true, text: zeilen.length ? `GESUNDHEIT: ${zeilen.join(' · ')}` : 'GESUNDHEIT: nichts fällig.', gesendet, uebersprungen };
}
