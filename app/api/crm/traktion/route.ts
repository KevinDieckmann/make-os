// ─── Markttraktion — Überblick ──────────────────────────────────────────────
// GET → Traction-Score über Sales, Marketing, Event (lib/crm/traktion.ts),
//       die Kennzahlen je Welt, die Grundlage (zählt nicht in den Score),
//       die Übergaben zwischen den Welten, die Befunde („was jetzt zu tun
//       ist“) und je Head: letzter Lauf, Status, offene Vorschläge.
//       Zu zweit (25.09.): „für dich“ (nur das Eigene der angemeldeten Person),
//       „zuletzt im Team“ (14 Tage) und je Welt, wer sie verantwortet.
//       Rhythmus (25.09.): einmal je Tag ein Schnappschuss des Scores in
//       „traktion-verlauf“ (der letzte Stand des Tages gilt; geschrieben wird
//       nur, wenn er sich geändert hat), dazu `verlauf` (90 Tage), das
//       Wochen-Scoreboard (8 Kalenderwochen, lib/crm/scoreboard.ts) und ob der
//       Telegram-Bote für die angemeldete Person bereitsteht.

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { NextResponse } from 'next/server';
import { merken } from '@/lib/store/memo';
import { loadJson, updateJson, speicherStand } from '@/lib/store/local-db';
import type { Kontakt } from '@/lib/make-one/crm';
import { ladeCrm } from '@/lib/crm/speicher';
import { kennzahlen } from '@/lib/crm/kennzahlen';
import { marketingKennzahlen } from '@/lib/crm/marketing';
import { eventKennzahlen, uebergaben, GRUNDLAGE } from '@/lib/crm/traktion';
import { traktionsIndex, alsTraktion, ersterLauf, TRAKTION_KENNZAHLEN } from '@/lib/crm/traktion-index';
import { ladeIndexDatei, fortschreiben, speichereSchwelle } from '@/lib/kennzahlen/speicher';
import { befunde } from '@/lib/crm/befunde';
import { HEADS, HEAD_NAME } from '@/lib/heads/prompt';
import { leererStand, standName, type HeadStand } from '@/lib/heads/stand';
import { localDay } from '@/lib/zeit';
import { personAus } from '@/lib/manni/raum';
import { fuerDich, teamFeed, verantwortlich, TEAM } from '@/lib/crm/team';
import { flussAusCrm } from '@/lib/fluss/server';
import { istNetzwerkenEvent } from '@/lib/crm/marke';
import { wochenScoreboard, verlaufEintrag, verlaufFortschreiben, verlaufSeit, gleicherStand, jePersonSieben, VERLAUF_SPEICHER, type TraktionVerlauf, type VerlaufTag } from '@/lib/crm/scoreboard';
import { ladeStand as ladeTelegram, chatsFuerPerson, telegramKonfiguriert } from '@/lib/telegram';
import { botenKanalFuer, botenEingerichtet } from '@/lib/manni/an-person';
import { planWochenziele } from '@/lib/crm/planung-server';
import { brevoVerlaufMischen, BREVO_LINK } from '@/lib/brevo/traktion';
import { massnahmenFuer } from '@/lib/brevo/massnahmen-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Schnappschuss des Tages schreiben und den Verlauf der letzten 90 Tage
 * liefern. Geschrieben wird nur, wenn sich der Tagesstand geändert hat — der
 * Überblick fragt jede Minute, die Datei soll nicht jede Minute neu entstehen.
 * Ein Fehler hier darf den Überblick nie kippen: dann eben ohne Verlauf.
 */
async function schnappschuss(eintrag: VerlaufTag, heute: string): Promise<VerlaufTag[]> {
  try {
    const alt = await loadJson<TraktionVerlauf>(VERLAUF_SPEICHER);
    const bisher = Array.isArray(alt?.tage) ? alt!.tage.find(t => t.tag === heute) : undefined;
    const stand = alt && gleicherStand(bisher, eintrag) ? alt : await updateJson<TraktionVerlauf>(VERLAUF_SPEICHER, cur => verlaufFortschreiben(cur, eintrag));
    return verlaufSeit(stand, heute, 90);
  } catch (err) {
    console.error('[MAKE OS] Traction-Verlauf nicht fortgeschrieben:', err);
    return [];
  }
}

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  const ich = personAus(req);
  // Tempo (26.09.): die ganze Antwort eine Minute merken (je Person) — jede Schreibung setzt zurück.
  // 09.10. (Agenten-Datenschicht): die Head-Bestände sind Rauschen (lib/store/memo.ts, jeder Lauf schreibt) — ihr Stand steht deshalb im
  // Schlüssel, damit eine Entscheidung oder ein Lauf die Zahl offener Vorschläge sofort zeigt.
  const headStand = await speicherStand(HEADS.map(h => standName(h)));
  const body = await merken(`traktion:${ich}:${localDay()}:${headStand}`, 60_000, async () => {
  const heute = localDay();
  const [roh, crm, ...staende] = await Promise.all([
    loadJson<{ kontakte: Kontakt[] }>('kontakte'), ladeCrm(),
    ...HEADS.map(h => loadJson<HeadStand>(standName(h))),
  ]);
  const kontakte = roh?.kontakte ?? [];
  const sales = kennzahlen(kontakte, crm, heute);
  const marketing = marketingKennzahlen(kontakte, crm, heute);
  const event = eventKennzahlen(kontakte, crm, heute);
  // Traktions-Index (26.09.): derselbe Kern wie Business und Privat — mit eigenen Schwellen und Verlauf.
  const datei = await ladeIndexDatei('traktion-index');
  // Die Kennzahlen der drei Welten gehen mit — der Index rechnet sie nicht noch einmal (Prüfbericht 27.09., Punkt 18).
  // 7.1 (08.10.): die ersten Wochen nach dem ersten Lauf „vorläufig“ (Kern-Mechanik).
  // Website, Social und Kampagnen-Motor (02.11., M3): EINE Lesestelle für alle Aufrufer des Index.
  const quellen = await (await import('@/lib/crm/traktion-quellen-server')).traktionQuellenLaden();
  const index = traktionsIndex({ kontakte, crm, heute, schwellen: datei.schwellen, kpis: [...sales, ...marketing, ...event], ersterLauf: ersterLauf(datei, heute), ...quellen });
  const heads = HEADS.map((h, i) => {
    const s = { ...leererStand(), ...(staende[i] ?? {}) };
    const b = s.berichte[s.berichte.length - 1];
    return { id: h, name: HEAD_NAME[h], verantwortlich: verantwortlich(h), offen: s.vorschlaege.filter(v => v.status === 'offen').length, status: b?.antwort.status ?? null, zeit: b?.zeit ?? null, zusammenfassung: b?.antwort.zusammenfassung ?? s.ruhig?.text ?? null };
  });
  const t = alsTraktion(index);
  const [verlauf, tg, indexVerlauf, bote, boteDa, plan] = await Promise.all([
    schnappschuss(verlaufEintrag(t, heute, jePersonSieben(kontakte, crm, heute)), heute),
    ladeTelegram().catch(() => null),
    fortschreiben('traktion-index', datei, index, heute, kontakte.length > 0 || !!quellen.brevo?.tage.length),
    // 7.3 (08.10.): der EINE Sendeweg (`anPersonMelden`: Manni auf WhatsApp, sonst Telegram) — die Karte nennt den Kanal der Person.
    botenKanalFuer(ich).catch(() => null),
    botenEingerichtet().catch(() => false),
    // 10.10. (Schnellknopf „Planung“): die Wochenziele aus der Planung — ohne Plan null, das Scoreboard bleibt wie bisher.
    planWochenziele(heute),
  ]);
  return {
    ok: true, heute, ich, team: TEAM,
    // 02.11. (Prüfung D): Mail-Stapel, Druckliste, Homepage-Funde — dieselbe Zahl wie Glocke und Heute › Steht an.
    fuerDich: fuerDich(ich, kontakte, crm, heute, await (await import('@/lib/crm/motor-dran-server')).motorDranLesen(ich, crm).catch(() => [])),
    // Überblick „Für dich“ (04.10. abends): Umsatz der letzten 3 Monate → heute → Pipeline × Wahrscheinlichkeit (lib/fluss).
    fluss: flussAusCrm(crm, heute),
    teamFeed: teamFeed(kontakte, crm, new Date(Date.now() - 14 * 864e5).toISOString(), 14),
    traktion: t,
    index,
    // Brevo (13.11., Paket B): der Verlauf je Kennzahl aus den Brevo-Tagen; ohne Schalter unverändert.
    indexVerlauf: quellen.brevo ? { ...indexVerlauf, verlauf: brevoVerlaufMischen(indexVerlauf.verlauf, quellen.brevo) } : indexVerlauf,
    crmQuelle: quellen.brevo ? 'brevo' : 'make',
    // „n Maßnahmen offen“ je Kennzahl (nur Zahlen, Sicht der Person — lib/brevo/massnahmen-server.ts).
    ...(quellen.brevo ? { brevo: { letzterErfolg: quellen.brevo.letzterErfolg ?? null, zustand: quellen.brevo.zustand ?? 'nie', tage: quellen.brevo.tage.length, link: BREVO_LINK, massnahmen: await massnahmenFuer(ich).catch(() => ({})) } } : {}),
    verlauf,
    scoreboard: wochenScoreboard(kontakte, crm, heute, 8, plan),
    planWoche: plan,
    telegram: { konfiguriert: telegramKonfiguriert(), gekoppelt: !!tg && chatsFuerPerson(tg, ich).length > 0 },
    bote: { kanal: bote, eingerichtet: boteDa },
    grundlage: [...sales, ...marketing].filter(k => GRUNDLAGE.includes(k.id)),
    uebergaben: uebergaben(kontakte, crm, heute),
    befunde: befunde(kontakte, crm, heute),
    heads,
    bestand: { kontakte: kontakte.length, firmen: crm.firmen.length, chancen: crm.chancen.length, mandate: crm.mandate.length, events: crm.events.filter(e => !istNetzwerkenEvent(e)).length, besuche: crm.events.filter(istNetzwerkenEvent).length, kampagnen: (crm.kampagnen ?? []).length },
  };
  });
  return NextResponse.json(body);
}

/** Eigene Schwelle einer Traktions-Kennzahl setzen oder zurücksetzen (Team-weit). */
export async function POST(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  if (!b.schwelle || typeof b.schwelle !== 'object') return NextResponse.json({ ok: false, fehler: 'Schwelle fehlt.' }, { status: 400 });
  const r = await speichereSchwelle('traktion-index', TRAKTION_KENNZAHLEN, b.schwelle as Record<string, unknown>);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
