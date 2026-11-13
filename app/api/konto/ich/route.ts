// GET → wer bin ich, wer ist sonst noch da (Namen, keine Geheimnisse).
// PUT → Name oder Passwort ändern.
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { personStreng, ohnePerson } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { ladeKonten, aendereKonten, oeffentlich, passwortTauglich, passwortHashen, passwortStimmt, zweiFaktorOffen } from '@/lib/zugang/konten';
import { mitSitzung } from '@/lib/zugang/antwort';
import { pruefe, fehlschlag, erfolg, adresse } from '@/lib/zugang/drossel';
import { notiere, adresseGekuerzt, letzte } from '@/lib/zugang/anmeldungen';
import { eigeneZieleLesbar, partnerVon } from '@/lib/planung/eigene-ziele-sicht';
import { istHauptInhaber, istWirksamerInhaber } from '@/lib/zugang/inhaber';
import { kontoSichtAus, haushaltsNachbarn, teilenErlaubt } from '@/lib/zugang/konto-sicht';
import { istBetreiberInstanz } from '@/lib/betrieb/betreiber-server';
import { hauptInhaber } from '@/lib/zugang/inhaber';
import { haushaltFuer, privatFinanzZugangFuer } from '@/lib/finanzen/haushalt/zugriff';
import { ohneGeraete } from '@/lib/zugang/geraete';
import { freigabeVon } from '@/lib/zugang/freigabe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const wer = personStreng(req);
  if (!wer) return ohnePerson();
  const s = await ladeKonten();
  const ich = s.konten.find(k => k.speicher === wer);
  if (!ich) return NextResponse.json({ error: 'Konto nicht gefunden.' }, { status: 401 });
  return NextResponse.json({
    ich: oeffentlich(ich),
    // Mehrere Inhaber (09.10., R9): Inhaber-Rechte (jeder Inhaber im Haushalt der Inhaber) und ob dieses Konto der Haupt-Inhaber ist.
    inhaber: istWirksamerInhaber(s, wer),
    hauptInhaber: istHauptInhaber(s, wer),
    // EINE Konto-Sicht (09.10., E4-Rest): sieht dieses Konto nur den Business-Bereich? Der Kopf blendet dann „Privat“ aus — die Trennung selbst
    // geschieht auf dem Server (jede Route filtert), das hier spart nur einen Schalter, hinter dem nichts kommt.
    nurBusiness: kontoSichtAus(s, wer).nurBusiness,
    // Operativ (05.11.): ohne Firmenfinanzen und Management — die Leiste lässt „Finanzen“ weg; gesperrt wird auf dem Server (lib/zugang/operativ.ts).
    operativ: kontoSichtAus(s, wer).operativ,
    // Team-Freigaben (13.11.): was einem operativen Konto freigegeben ist (Module + Gesellschaften) — die Leiste zeigt nur das; gesperrt wird auf dem
    // Server (Middleware-Whitelist + Filter je Route). Für alle anderen Konten fehlt das Feld.
    ...(kontoSichtAus(s, wer).operativ ? { freigabe: freigabeVon(ich) } : {}),
    // Zugang zu den privaten Haushaltsfinanzen (15.10., Abnahme 2 B8 — dieselbe Regel wie `/api/haushalt?nur=zugang`, `haushaltFuer`): die
    // Finanzen-Seite fragt hier, statt eine Anfrage zu stellen, die für ein Konto „nur Business“ mit 403 endet.
    haushaltZugang: !!(await haushaltFuer(wer)),
    privatFinanzen: !!(await privatFinanzZugangFuer(wer)),
    // Betreiber-Instanz (14.10., lib/betrieb/betreiber.ts): nur dann zeigen Verbindungen, Konto und Nachweise den Weg am Server — sonst neutral.
    betreiber: await istBetreiberInstanz({ hauptInhaberAngelegt: hauptInhaber(s)?.angelegt ?? null }),
    // 2FA-Pflicht der Instanz (05.10.): /anmelden führt dann zur Einrichtung statt weiter.
    zweiterFaktorEinrichten: zweiFaktorOffen(s.einstellungen, ich),
    anmeldungen: await letzte(wer, 5),
    // `teiltZieleMitMir` (08.10.): ob ich die EIGENEN Ziele dieser Person lesen darf (lib/planung/eigene-ziele-sicht.ts — dieselbe Regel wie die Ziele-Route).
    // `partner` (09.10.): anderes volles Mitglied meines Haushalts — bekommt in Planung und auf Heute eine eigene Spalte mit dem, was es
    // einzeln teilt (die Ziele selbst filtert der Server, hier steht nur, wessen Spalte es gibt).
    // Seit 18.10. (Gesamtprüfung L4 B6) nur Konten DESSELBEN Haushalts (`haushaltsNachbarn`) — ein Konto ohne Haushalt sieht niemanden und steht bei
    // niemandem. `nurBusiness` (Rolle des anderen Kontos) und `gesundheitTeilbar`: mit einem Konto „nur Business“ wird Gesundheit nie geteilt.
    andere: haushaltsNachbarn(s.konten, wer).map(k => ({
      speicher: k.speicher, name: k.name, rolle: k.rolle, ...(k.finanzRecht === 'business' ? { nurBusiness: true } : {}),
      gesundheitTeilbar: teilenErlaubt(s.konten, wer, k.speicher, 'gesundheit'),
      teiltGesundheitMitMir: k.teilt.gesundheit.includes(wer) && teilenErlaubt(s.konten, k.speicher, wer, 'gesundheit'),
      teiltZieleMitMir: eigeneZieleLesbar(s.konten, k.speicher, wer), partner: partnerVon(s.konten, wer).includes(k.speicher),
    })),
    // Nur für Inhaber: wie viele andere Konten die Instanz hat (eine Zahl, keine Namen) — „Konto löschen“ erst, wenn es keine mehr gibt.
    ...(ich.rolle === 'inhaber' ? { andereKonten: s.konten.length - 1 } : {}),
  });
}

export async function PUT(req: Request) {
  const wer = personStreng(req);
  if (!wer) return ohnePerson();
  let b: { name?: string; passwortAlt?: string; passwortNeu?: string };
  try { b = await jsonBegrenzt(req); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const s = await ladeKonten();
  const ich = s.konten.find(k => k.speicher === wer);
  if (!ich) return NextResponse.json({ error: 'Konto nicht gefunden.' }, { status: 401 });
  const name = b.name ? String(b.name).trim().slice(0, 80) : undefined;
  let neu: { hash: string; salz: string } | undefined;
  if (b.passwortNeu !== undefined) {
    // Auch hier eine Bremse: mit gestohlener Sitzung ließe sich sonst das alte Passwort online raten (26.09.).
    const bremse = `pw:${wer}`;
    const warte = pruefe(bremse).warteSek;
    if (warte > 0) return NextResponse.json({ error: `Zu viele Versuche — bitte in ${warte} Sekunden erneut.` }, { status: 429, headers: { 'Retry-After': String(warte) } });
    if (!(await passwortStimmt(String(b.passwortAlt ?? ''), ich))) { fehlschlag(bremse); return NextResponse.json({ error: 'Das alte Passwort stimmt nicht.' }, { status: 403 }); }
    erfolg(bremse);
    if (!passwortTauglich(b.passwortNeu)) return NextResponse.json({ error: 'Neues Passwort: mindestens 10 Zeichen.' }, { status: 400 });
    neu = await passwortHashen(b.passwortNeu);
  }
  // Neues Passwort (16.10.): gemerkte Geräte fallen weg — der Stand ändert sich ohnehin, hier zusätzlich ausdrücklich.
  await aendereKonten(st => ({ ...st, konten: st.konten.map(k => {
    if (k.speicher !== wer) return k;
    const x = { ...k, ...(name && name.length >= 2 ? { name } : {}), ...(neu ?? {}) };
    return neu ? ohneGeraete(x) : x;
  }) }));
  // Neues Passwort → neuer Stand: dieses Gerät bekommt sofort einen passenden Zettel, alle anderen
  // fallen binnen einer Minute raus (lib/zugang/stand-pruefung.ts).
  if (neu) {
    await notiere({ speicher: wer, art: 'passwort', ok: true, adresse: adresseGekuerzt(adresse(req)) });
    const frisch = (await ladeKonten()).konten.find(k => k.speicher === wer);
    if (frisch) return mitSitzung(frisch);
  }
  return NextResponse.json({ ok: true });
}
