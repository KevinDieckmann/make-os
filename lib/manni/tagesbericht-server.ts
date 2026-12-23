// ─── Vision Control › Tagesbilanz am Abend — der Leser (19.12.) ─────────────────────────────────────────────────────────────────────────
// Liest je Sicht GETRENNT nur über die vorhandenen Leser und Filterstellen und reicht der reinen Regel (./tagesbericht.ts) nur, was die Sicht sehen darf:
//   · Aufgaben: `ladeAufgabenSicht(person)` („nur ich“ anderer fällt dort weg), Bereich wie in der Runde (`bereichVonSpace`/`spaceVonAufgabe`);
//   · Business: Aktivitäten NUR über `crmSicht` (ohne Art.-18-Kontakte), Follow-ups morgen über `faellige` + `fuerPerson` auf derselben Sicht,
//     fällige Follow-ups und Termine ohne Nachbereitung aus `anstehendLesen` → `anstehendFuerSpace(…, 'business')`;
//   · Privat: KEINE CRM-, Postfach- oder Follow-up-Quelle — nur private Aufgaben, Abläufe des Privat-Bereichs, Freigaben des Privat-Fachs;
//   · Abläufe über `ablaeufeLesen(person, modus, { anzeige: false })` (nur die eigenen des Bereichs), Freigaben über `vorschlaegeFuer(person, 'offen', modus)`.
// Vor 17 Uhr (Berliner Zeit) wird nichts gelesen. Rein lesend, ohne KI. Jede Quelle für sich — fällt eine aus, zählt der Rest.
import { localDay, tagePlus, tagVon } from '@/lib/zeit';
import { WEG } from '@/lib/wege';
import { istAbend, tagesbilanz, type BilanzAblauf, type BilanzAktivitaet, type BilanzAufgabe, type BilanzFaelligkeit, type Tagesbilanz } from './tagesbericht';
import type { MissionModus } from './modus';

export interface TagesbilanzLage extends Tagesbilanz {
  /** Wie viele Zeilen von „morgen“ aus der Kartei stammen (für das Lese-Protokoll der Route — nur die Zahl). */
  ausKartei: number;
}

/** `immer` (23.12., Werkzeug `tagesbilanz_lesen`): auch vor 17 Uhr lesen — „Wie läuft mein Tag bisher?“. Die Karte am Abend bleibt bei 17 Uhr. */
export async function tagesbilanzLesen(person: string, modus: MissionModus, jetzt: Date = new Date(), opt: { immer?: boolean } = {}): Promise<TagesbilanzLage> {
  const heute = localDay(jetzt);
  const abend = istAbend(jetzt) || opt.immer === true;
  if (!abend) return { ...tagesbilanz({ person, heute, modus, aufgaben: [], wege: {} }, false), ausKartei: 0 };
  const business = modus === 'business';

  const [{ ladeAufgabenSicht }, { bereichVonSpace }, { spaceVonAufgabe }, { ablaeufeLesen }, { ablaufArt }, { vorschlaegeFuer }] = await Promise.all([
    import('@/lib/aufgaben/sicht'), import('@/lib/aufgaben/struktur'), import('@/lib/make-one/space-regeln'),
    import('@/lib/ablauf/server'), import('@/lib/ablauf/arten'), import('./stapel'),
  ]);
  const [stand, liste, offeneKarten, crm] = await Promise.all([
    ladeAufgabenSicht(person).catch(() => null),
    ablaeufeLesen(person, modus, { anzeige: false }).catch(() => null),
    vorschlaegeFuer(person, 'offen', modus).catch(() => null),
    business ? businessQuellen(person, heute) : Promise.resolve(null),
  ]);

  const aufgaben: BilanzAufgabe[] = (stand?.tasks ?? [])
    .filter(t => (t.spaceId ? bereichVonSpace(t.spaceId) : spaceVonAufgabe(t, {})) === modus)
    .map(t => ({
      id: t.id, titel: t.title, status: t.status, faellig: t.dueDate, uhrzeit: t.dueTime, prioritaet: t.priority, zustaendig: t.assignee,
      erledigtAm: t.completedAt, verlauf: (t.verlauf ?? []).filter(v => v.was === 'status'), href: WEG.aufgabe(t.id),
    }));
  const ablaeufe: BilanzAblauf[] = liste?.ok
    ? liste.beendet.map(a => ({ art: a.art, titel: ablaufArt(a.art)?.titel ?? 'Ablauf', person: a.person, zustand: a.zustand, ende: a.ende, daten: a.daten }))
    : [];

  // Der Leser zeigt nur die jüngsten beendeten Abläufe; endete auch der älteste davon heute, kann es heute noch mehr geben → „mindestens“.
  const ablaeufeMehr = !!liste?.ok && liste.weitereBeendet > 0 && ablaeufe.length > 0 && !!ablaeufe[ablaeufe.length - 1].ende && tagVon(ablaeufe[ablaeufe.length - 1].ende as string) === heute;
  const b = tagesbilanz({
    person, heute, modus, aufgaben, ablaeufe, ablaeufeMehr,
    freigaben: Array.isArray(offeneKarten) ? offeneKarten.length : 0,
    ...(crm ? { aktivitaeten: crm.aktivitaeten, followupsFaellig: crm.followupsFaellig, nachbereiten: crm.nachbereiten, followupsMorgen: crm.morgen } : {}),
    wege: {
      aufgaben: WEG.aufgaben({ space: modus }), ablaeufe: WEG.manni(modus), freigaben: WEG.freigaben(undefined, modus),
      ...(business ? { crm: WEG.markttraktion(), followup: WEG.followup(), nachbereiten: WEG.heute('business') } : {}),
    },
  }, true);
  const ausKartei = b.bloecke.find(x => x.art === 'morgen')?.zeilen.filter(z => z.schluessel.startsWith('f:')).length ?? 0;
  return { ...b, ausKartei };
}

/** Business-Quellen — nur über `crmSicht` (Art. 18 fehlt ganz) und das Anstehende des Bereichs. */
async function businessQuellen(person: string, heute: string): Promise<{ aktivitaeten: BilanzAktivitaet[]; followupsFaellig: number; nachbereiten: number; morgen: BilanzFaelligkeit[] } | null> {
  const [{ crmSicht }, { faellige, fuerPerson }, { anstehendLesen }, { anstehendFuerSpace }] = await Promise.all([
    import('./crm-sicht'), import('@/lib/crm/followup'), import('@/lib/heute/anstehend-server'), import('@/lib/heute/anstehend'),
  ]);
  const [sicht, anstehend] = await Promise.all([
    crmSicht(person).catch(() => null),
    anstehendLesen(person).then(a => anstehendFuerSpace(a, 'business')).catch(() => null),
  ]);
  const aktivitaeten: BilanzAktivitaet[] = (sicht?.kontakte ?? []).flatMap(k => (k.aktivitaeten ?? [])
    .filter(a => typeof a.am === 'string' && typeof a.von === 'string')
    .map(a => ({ art: a.art, am: a.am, von: a.von, ...((a as { freigegebenVon?: string }).freigegebenVon ? { freigegebenVon: (a as { freigegebenVon?: string }).freigegebenVon } : {}) })));
  const morgen = tagePlus(heute, 1);
  let morgenListe: BilanzFaelligkeit[] = [];
  if (sicht) {
    try {
      morgenListe = fuerPerson(faellige(sicht.kontakte, sicht.crm, heute, { horizont: 1, wertelisten: sicht.crm.wertelisten }), person)
        .filter(f => f.faellig === morgen && f.quelle !== 'kadenz')
        .map(f => ({ id: f.id, titel: f.text || 'Follow-up', faellig: f.faellig, ...(f.uhrzeit ? { uhrzeit: f.uhrzeit } : {}), href: WEG.followup() }));
    } catch { morgenListe = []; }
  }
  return {
    aktivitaeten,
    followupsFaellig: (anstehend?.followups ?? []).length,
    nachbereiten: (anstehend?.nachbereiten ?? []).length,
    morgen: morgenListe,
  };
}
