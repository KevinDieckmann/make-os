// ─── MAKE OS — Telegram: eine Nachricht kommt an ────────────────────────────
// Der Bote (bote.mjs) reicht jedes Update hierher. Diese Route entscheidet:
//   · /start CODE     → Chat mit einer Person koppeln
//   · unbekannter Chat → ein Satz, sonst nichts. Keine Daten, kein Manni.
//   · gekoppelt        → die Nachricht geht an Manni (/api/kimmi) — mit der
//                        Person im Kopf, damit Werkzeuge in den richtigen
//                        Raum schreiben. Die Antwort landet seit 05.10. (DSGVO)
//                        im Manni-Verlauf der Person in MAKE OS; in den Chat geht nur
//                        „Neue Nachricht in MAKE OS“ mit Link — außer die Person hat
//                        die Ausnahme „Manni-Antworten vollständig über Telegram“ an.
//
// GET liefert dem Boten, wo er weitermachen soll (letzte update_id).
//
// Seit 19.12. spät (lib/telegram-medien.ts): Sprachnachrichten über die eigene
// Spracherkennung des Servers, Fotos/Dokumente als Anhang (Aufgaben-Ablage, wie
// im Browser), Weitergeleitetes als Text Dritter im Kontext. Team-Konten werden
// VOR jedem Laden abgewiesen.
//
// Seit 22.12. (MANNI_5X_PLAN.md › A5, lib/manni/telegram-zug.ts): Telegram ist Vision Control gleichwertig — /api/kimmi mit `buehne: true` und dem Modus als
// `space` (Standard Business, „privat: …“ für eine Nachricht, „privat“/„business“ als ganzer Satz schaltet den Chat um). Damit gelten dieselbe Werkzeug-Wahl,
// dieselben Befehle und dieselben Freigabe-Regeln; weil der Kontext „telegram“ nie leer ist, liegt alles Wirksame als Karte im Stapel. Zurück an den Chat geht
// ohne Ausnahme NUR ein neutraler Satz („3 Karten warten auf dich — Link“) mit einem Link, der in Vision Control genau die Karte bzw. Ansicht öffnet.

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { nurDienstweg } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { ladeStand, aendereStand, loeseCode, personFuerChat, sendeAnChat, modusFuerChat, modusSetzen, telegramSicher } from '@/lib/telegram';
import { nameVon } from '@/lib/manni/raum';
import { nachrichtFuer } from '@/lib/gesundheit/lauf';
import { faelligeSlots, type TaktStand } from '@/lib/gesundheit/takt';
import { loadJson } from '@/lib/store/local-db';
import { istDienst } from '@/lib/zugang/dienst';
import { kanalKoepfe } from '@/lib/zugang/kanal';
import { localDay } from '@/lib/zeit';
import { innenAdresse, aussenAdresse } from '@/lib/innen';
import { telegramVollFuer } from '@/lib/datenschutz/ki-einstellungen';
import { TELEGRAM_FREMD, appLink } from '@/lib/datenschutz/telegram-text';
import { telegramModusAus, telegramSprung, telegramAntwortSatz, TG_MODUS_SATZ, type TgModus, type TgKimmiAntwort } from '@/lib/manni/telegram-zug';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Update {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; type: string };
    from?: { first_name?: string; username?: string };
    text?: string;
    caption?: string;
    voice?: unknown; photo?: unknown; document?: unknown;
    forward_origin?: unknown; forward_from?: unknown; forward_from_chat?: unknown; forward_sender_name?: unknown; forward_date?: unknown;
  };
}

// Neutral (Plattform-Regel, 05.10.): kein Name, kein Haushalt — ein fremder Chat erfährt nur, dass es eine private Instanz ist.
const FREMD = TELEGRAM_FREMD;

/**
 * Frage und Antwort aus Telegram in den Manni-Thread der Person (ein Thread je Tag, Paket 4a — vorher `zoe-verlauf`) — dort liest sie die
 * Antwort; ZoePanel, Empfang und Agenten-Seite zeigen denselben Thread (lib/agenten/manni-faden.ts).
 */
// 22.12. spät (A5): je Modus ein eigener Tages-Thread („Telegram Business“ / „Telegram Privat“) — aus ihm liest /api/kimmi die letzten Wechsel
// DESSELBEN Modus als Vorgeschichte (`manniKanalVerlauf`); ein Business-Zug sieht nie den Privat-Verlauf und umgekehrt.
async function inDenVerlauf(person: string, frage: string, antwort: string, jetzt: Date, modus: TgModus): Promise<string> {
  const { manniKanalZug } = await import('@/lib/agenten/manni-faden');
  return manniKanalZug(person, 'telegram', frage, antwort, jetzt, modus);
}

export async function GET(req: Request) {
  if (!istDienst(req)) return nurDienstweg();
  const s = await ladeStand();
  const je: Record<string, number> = {};
  for (const k of s.kopplungen) je[k.person] = (je[k.person] ?? 0) + 1;
  return NextResponse.json({ letzteUpdate: s.letzteUpdate ?? -1, gekoppelt: je });
}

export async function POST(req: Request) {
  // Nur der Bote (Dienstschlüssel) liefert Telegram-Updates an — sonst könnte jede Sitzung als gekoppelte Person schreiben (26.09.).
  if (!istDienst(req)) return NextResponse.json({ error: 'Nur der Bote.' }, { status: 403 });
  let b: { update?: Update };
  try { b = await jsonBegrenzt(req); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const u = b.update;
  if (!u || typeof u.update_id !== 'number') return NextResponse.json({ error: 'update fehlt.' }, { status: 400 });

  // Doppelte nach einem Neustart des Boten still schlucken.
  const vorher = await ladeStand();
  if (typeof vorher.letzteUpdate === 'number' && u.update_id <= vorher.letzteUpdate) {
    return NextResponse.json({ ok: true, was: 'doppelt' });
  }
  await aendereStand(s => ({ ...s, letzteUpdate: u.update_id }));

  const m = u.message;
  if (!m || m.chat.type !== 'private') return NextResponse.json({ ok: true, was: 'ignoriert' });
  const chatId = m.chat.id;
  const text = (m.text ?? '').trim();
  const jetzt = new Date();

  // ── Kopplung ──
  if (/^\/start\b/i.test(text)) {
    const code = text.replace(/^\/start\s*/i, '').trim();
    const schon = personFuerChat(vorher, chatId);
    if (!code) {
      await sendeAnChat(chatId, schon
        ? `Du bist gekoppelt als ${nameVon(schon)}. Schreib mir einfach.`
        : 'Zum Koppeln: in MAKE OS unter Gesundheit → Telegram einen Code holen und hier senden als: /start CODE');
      return NextResponse.json({ ok: true, was: 'start' });
    }
    let person: string | undefined; let grund: string | undefined;
    await aendereStand(s => { const r = loeseCode(s, code, chatId, jetzt, m.from?.first_name); person = r.person; grund = r.grund; return r.stand; });
    if (!person) { await sendeAnChat(chatId, grund ?? 'Code unbekannt.'); return NextResponse.json({ ok: true, was: 'code abgelehnt' }); }
    // Gekoppelt — und wenn heute gerade ein Slot offen ist, kommt er sofort.
    let gruss = `Gekoppelt als ${nameVon(person)}. Ich melde mich morgens, mittags und abends — und du kannst mir jederzeit schreiben. Meine Antworten liegen in MAKE OS; hier kommt nur ein Hinweis (außer du schaltest unter Einstellungen › Datenschutz die Telegram-Ausnahme ein).`;
    try {
      const st = (await loadJson<TaktStand>('gesundheit-takt')) ?? {};
      const slot = faelligeSlots(st, person, jetzt, localDay(jetzt))[0];
      // Direkt in den Telegram-Chat → es zählt die Telegram-Ausnahme (nicht die des Manni-Kanals auf WhatsApp, 08.10.).
      if (slot) gruss += '\n\n' + await nachrichtFuer(person, slot, innenAdresse(req), { voll: await telegramVollFuer(person).catch(() => false) });
    } catch { /* der Gruß reicht */ }
    await sendeAnChat(chatId, gruss);
    return NextResponse.json({ ok: true, person, was: 'gekoppelt' });
  }

  // ── Wer schreibt? ──
  const person = personFuerChat(vorher, chatId);
  if (!person) {
    await sendeAnChat(chatId, FREMD);
    return NextResponse.json({ ok: true, was: 'fremd' });
  }

  // Team-Konto (14.11., Prüfung vor dem Upload): eine Kopplung von früher öffnet nie Manni — kein /api/kimmi (sperrt dort zusätzlich), kein
  // Eintrag im Manni-Verlauf, kein Link auf eine Seite, die das Konto nicht öffnen darf. Fail-closed (lib/zugang/operativ.ts).
  // 19.12. spät: VOR jedem Laden einer Datei oder Sprachnachricht.
  const { manniGesperrtFuer, NUR_OHNE_MANNI } = await import('@/lib/zugang/operativ');
  if (await manniGesperrtFuer(person)) {
    await sendeAnChat(chatId, NUR_OHNE_MANNI);
    return NextResponse.json({ ok: true, person, was: 'team-konto' });
  }

  // Konto „nur Business“? Fail-closed: ohne lesbare Konto-Sicht gilt Business (kimmi entscheidet ohnehin selbst noch einmal).
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  const nurBusiness = (await kontoSicht(person).catch(() => null))?.nurBusiness !== false;

  // ── Was ist angekommen? (19.12. spät) ──
  const medien = await import('@/lib/telegram-medien');
  const medium = medien.mediumAus(m);
  const unterschrift = (m.caption ?? '').trim();
  const weiter = medien.istWeitergeleitet(m as unknown as Record<string, unknown>);
  let nachricht = text;
  let verstanden: string | null = null;
  let anhang: { id: string; bereich: 'privat' | 'business' } | null = null;
  let weitergeleitet: string | null = null;

  if (medium?.art === 'sprache') {
    const t = await medien.tgSpracheAbschreiben(person, medium);
    if (!t.ok) { await sendeAnChat(chatId, t.satz); return NextResponse.json({ ok: true, person, was: 'sprache abgelehnt' }); }
    verstanden = t.text;
    // Sicherheitsprüfung 20.12.: eine WEITERGELEITETE Sprachnachricht ist Text Dritter — nie eine Anweisung der Person (wie Text/Datei).
    if (weiter) { weitergeleitet = t.text; nachricht = medien.TG_SAETZE.nurWeitergeleitet; }
    else nachricht = t.text;
  } else if (medium) {
    const b = medien.tgBereich(unterschrift, nurBusiness);
    const a = await medien.tgDateiAblegen(person, medium, b.bereich);
    if (!a.ok) { await sendeAnChat(chatId, a.satz); return NextResponse.json({ ok: true, person, was: 'datei abgelehnt' }); }
    anhang = { id: a.id, bereich: b.bereich };
    // Eine weitergeleitete Bildunterschrift ist Text Dritter → in den Kontext, die Nachricht der Person bleibt der feste Satz.
    if (weiter && b.text) weitergeleitet = b.text;
    nachricht = !weiter && b.text ? b.text : medien.TG_SAETZE.nurAnhang;
  } else if (weiter && text) {
    weitergeleitet = text;
    nachricht = medien.TG_SAETZE.nurWeitergeleitet;
  }
  if (weitergeleitet && weitergeleitet.length > medien.TG_GRENZEN.weitergeleitetZeichen) {
    await sendeAnChat(chatId, medien.TG_SAETZE.weitergeleitetZuLang);
    return NextResponse.json({ ok: true, person, was: 'weitergeleitet zu lang' });
  }
  // ── Modus (22.12., A5): Anhang → sein Bereich; Weitergeleitetes → der gemerkte Modus (fremder Text schaltet nie um); sonst Satz der Person. ──
  const gemerkt = modusFuerChat(vorher, chatId);
  let modus: TgModus;
  if (anhang) modus = anhang.bereich;
  else if (weitergeleitet) modus = telegramModusAus('', { gemerkt, nurBusiness }).modus;
  else {
    const mz = telegramModusAus(nachricht, { gemerkt, nurBusiness });
    if (mz.wechsel) {
      if (!mz.abgelehnt) await aendereStand(s => modusSetzen(s, chatId, mz.wechsel!));
      await sendeAnChat(chatId, mz.abgelehnt ? TG_MODUS_SATZ.nurBusiness : TG_MODUS_SATZ[mz.wechsel]);
      return NextResponse.json({ ok: true, person, was: mz.abgelehnt ? 'modus abgelehnt' : `modus ${mz.wechsel}` });
    }
    modus = mz.modus;
    nachricht = mz.text;
  }
  if (!nachricht) {
    await sendeAnChat(chatId, 'Das konnte ich nicht lesen.');
    return NextResponse.json({ ok: true, person, was: 'kein text' });
  }
  const kontext = medien.tgKontext({ weitergeleitet, links: !weitergeleitet && medien.hatLink(nachricht) });

  // ── An Manni ──
  // Derselbe Weg wie im Browser: /api/kimmi mit der Person im Kopf. Kein
  // zweiter Gesprächspfad, kein zweites Werkzeug-Register.
  const origin = innenAdresse(req);
  let antwort = '';
  let ergebnis: TgKimmiAntwort = {};
  try {
    const r = await fetch(`${origin}/api/kimmi`, {
      method: 'POST',
      // 18.12. (Bank-Audit): eingeschränkter Kanal-Schlüssel statt Dienstschlüssel — öffnet nur POST /api/kimmi (lib/zugang/kanal.ts);
      // ohne MAKE_OS_KANAL_KEY übergangsweise wie bisher (HOI gelb).
      headers: kanalKoepfe(person, 'telegram'),
      // 22.12. (A5): wie Vision Control — Bühne an, Modus als Bereich. Der Server entscheidet den Modus noch einmal (`gespraechModus`: „nur Business“ immer Business).
      body: JSON.stringify({ message: nachricht, context: kontext, buehne: true, space: modus, ...(anhang ? { anhaenge: [{ art: 'datei', id: anhang.id }], bereich: anhang.bereich } : {}) }),
      signal: AbortSignal.timeout(170_000),
    });
    const d = await r.json();
    ergebnis = { vorschlagIds: d.vorschlagIds, buehne: d.buehne, buehnen: d.buehnen, ablauf: d.ablauf };
    antwort = String(d.reply ?? '').trim() || 'Ich habe nichts zu sagen — frag mich anders.';
  } catch {
    antwort = 'Ich bin gerade nicht erreichbar. Versuch es gleich nochmal.';
  }
  // Datenschutz (05.10.): die Antwort bleibt in MAKE OS (Manni-Verlauf); über Telegram nur der Hinweis mit Link — außer die
  // Person hat die Ausnahme „Manni-Antworten vollständig über Telegram“ ausdrücklich eingeschaltet (System › Datenschutz).
  const voll = await telegramVollFuer(person).catch(() => false);
  // Sprachnachricht: was verstanden wurde, steht vor der Antwort (im Verlauf immer, über Telegram nur mit der Ausnahme).
  const gezeigt = verstanden ? `${medien.verstandenZeile(verstanden)}\n\n${antwort}` : antwort;
  const frage = weitergeleitet ? `${nachricht}\n\n[Weitergeleitet — Text Dritter]` : anhang ? `${nachricht}\n\n[Datei aus Telegram]` : verstanden ? `🎙 ${nachricht}` : nachricht;
  await inDenVerlauf(person, frage, gezeigt, jetzt, modus).catch(() => undefined);
  // 22.12. (A5): Link in Vision Control auf genau die Karte bzw. Ansicht dieses Zugs; der Satz trägt nur Zahlen (Wortlaut nur mit der Ausnahme).
  // Durch `telegramSicher` (Sicherheitsnetz der Telegram-Regel: Beträge/Gesundheit/Adressen ohne Ausnahme → nur der Hinweis).
  const sprung = telegramSprung(ergebnis, modus);
  const satz = telegramAntwortSatz({ sprung, link: appLink(aussenAdresse(), sprung.pfad), voll, wortlaut: gezeigt, modus });
  const s = await sendeAnChat(chatId, await telegramSicher(person, satz));
  return NextResponse.json({ ok: s.ok, person, was: s.ok ? (voll ? 'beantwortet' : 'hinweis') : `senden: ${s.fehler}` });
}
