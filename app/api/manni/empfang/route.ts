// ─── MAKE OS — Der Empfang ──────────────────────────────────────────────────
// Zwei Sätze zur Begrüßung: was heute zählt. Dieselbe Grundlage wie der
// Morgenlauf — echte Zahlen, Kalender, Stapel — nur kurz und zum Vorlesen.
//
// ZWISCHENGESPEICHERT je Stunde. Man macht den Bildschirm am Tag mehrfach
// auf; ohne das kostete jedes Öffnen einen Modellaufruf. Bei rund drei Cent je
// Aufruf ist das der Unterschied zwischen „läuft nebenbei mit" und „ich mache
// die Software lieber nicht so oft auf".

import { assistentName, istMaki, MAKI_GRUSS } from '@/lib/make-one/assistent';
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { askText, hasAnthropicKey } from '@/lib/anthropic';
import { MODEL_BY_TIER, modellStufenLaden } from '@/lib/agent-config';
import { gatherBrain, promptBrain, brainKategorien } from '@/lib/brain';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { ladeHaushalt } from '@/lib/finanzen/haushalt/speicher';
import { blockHaushalt } from '@/lib/finanzen/haushalt/manni';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { offeneAnzahlFuer } from '@/lib/manni/stapel';
import { vornameVon } from '@/lib/manni/grundauftrag';
import { modellSchranke } from '@/lib/zugang/umfang';
import { kiAus } from '@/lib/datenschutz/ki-lauf';
import { kiSchalterFuer, type KiKategorie } from '@/lib/datenschutz/ki-einstellungen';
import { bereichAus, lageFuerSicht } from '@/lib/manni/bereich';
import { KI_SCHLUESSEL_FEHLT } from '@/lib/betrieb/betreiber';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Stand { je: Record<string, { stunde: string; text: string }> }

/** Volle Stunde als Schlüssel — feiner braucht es die Begrüßung nicht. */
const stundeJetzt = () => new Date().toISOString().slice(0, 13);

/** Wie man um diese Uhrzeit grüßt. */
function tageszeit(h: number): string {
  if (h < 5) return 'mitten in der Nacht';
  if (h < 11) return 'am Morgen';
  if (h < 14) return 'am Mittag';
  if (h < 18) return 'am Nachmittag';
  if (h < 22) return 'am Abend';
  return 'spät abends';
}

/** 08.10. spät: Name aus dem Konto der auslösenden Person, EINE Anrede für alle (vorher je Person fest im Code). */
function anweisung(name: string, offen: number): string {
  return [
    `Du bist ${assistentName()}. ${name} hat gerade die Software geöffnet und sieht dich als Erstes.`,
    istMaki() ? `Du bist ein kleiner, verspielter, warmer Begleiter. Beginne mit „${MAKI_GRUSS}“ und bleib leicht — keine Zahlen-Kolonnen.` : '',
    // Ohne diese Zeile grüßte er am 07.09. um halb drei nachmittags mit
    // „Guten Morgen" — er hat keine Uhr, er weiß nur, was im Prompt steht.
    `Es ist ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr, also ${tageszeit(new Date().getHours())}. Grüße passend dazu.`,
    `Sprich ${name} mit dem Vornamen an — ruhig, warm und direkt.`,
    '',
    'AUFTRAG: Begrüße kurz und sag in HÖCHSTENS ZWEI SÄTZEN, was heute zählt.',
    'Nimm die EINE wichtigste Sache aus der Lage — nicht drei. Nenne eine konkrete Zahl, wenn es eine gibt.',
    offen ? `Erwähne beiläufig, dass ${offen} Vorschläge auf Freigabe warten.` : '',
    '',
    'Das wird VORGELESEN: kein Markdown, keine Aufzählung, keine Klammern, keine Abkürzungen.',
    // 24.12.: der Text steht auch SICHTBAR im Gespräch — ausgeschriebene Beträge („eintausendsiebenhundert…“) waren dort unlesbar.
    // Die Stimme liest Ziffern richtig vor; deshalb Ziffern mit Tausenderpunkt, ausgeschriebene Einheit, gern gerundet.
    'Zahlen als Ziffern mit ausgeschriebener Einheit: „1.785 Euro", „3 Tage", „keine Monate" statt „0.0 Monaten" — nie Zahlwörter wie „eintausend…".',
    'Gern gerundet: „rund 2.700 Euro". Lieber gerundet und verständlich als exakt und sperrig.',
    'DUZEN: „auf deine Freigabe", nie „auf Ihre".',
    'Schreib, wie du sprechen würdest. Höchstens 45 Wörter.',
  ].filter(Boolean).join('\n');
}

export async function GET(req: Request) {
  // Regel 5 (08.10. abends): die Person kommt aus dem Tor (Sitzung bzw. Dienstweg MIT Person) — nie der Rückfall von `personAus`.
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const person = zugang.person;
  // Sicht Privat/Business (09.10. spät): Zahl der Freigaben und Lage nur dieses Bereichs (lib/manni/bereich.ts `lageFuerSicht`); je Sicht gehalten.
  const roh = new URL(req.url).searchParams.get('space');
  const space = bereichAus(roh);
  if (roh && roh !== 'alles' && !space) return NextResponse.json({ ok: false, error: 'space ist privat oder business.' }, { status: 400 });
  const teile = lageFuerSicht(space);
  const stunde = stundeJetzt();
  const schluessel = `${person}:${stunde}${space ? `:${space}` : ''}`;

  // 18.12. (Audit „Firma und Privat getrennt — auch in der Datenhaltung“): je Haushalt und Sicht ein eigener Bestand
  // `zoe-empfang--<haushalt>--business|privat|beide` (lib/manni/ablagen.ts); der Altbestand `zoe-empfang` wird nur noch gelesen (er hält nur die Stunde).
  const { EMPFANG, ablageName } = await import('@/lib/manni/ablagen');
  const { haushaltFuer } = await import('@/lib/manni/entscheidungen');
  const ablage = ablageName(EMPFANG, await haushaltFuer(person), space ?? 'beide');
  const da = (await loadJson<Stand>(ablage))?.je?.[schluessel] ?? (await loadJson<Stand>(EMPFANG.basis))?.je?.[schluessel];
  if (da?.text) return NextResponse.json({ text: da.text, gehalten: true });

  if (!hasAnthropicKey()) {
    return NextResponse.json({ text: `Ich bin da. ${KI_SCHLUESSEL_FEHLT}` });
  }
  // Modell-Schranke erst hier (25.12.): eine schon gehaltene Begrüßung kostet kein Modell und zählt nicht gegen das Gesprächs-Budget —
  // sonst bremst häufiges Neuladen Manni im Gespräch aus (Prüf-Durchlauf 25.12.: 429 nach rund 40 Seitenaufrufen je Minute).
  const schranke = modellSchranke(req); if (schranke) return schranke;

  // Nur die Vorschläge, die diese Person sieht (Sicherheitsprüfung 09.10.: vorher zählte die Zahl die der anderen Person mit).
  const offen = await offeneAnzahlFuer(person, space).catch(() => 0);
  const name = await vornameVon(person);
  let lage = '';
  // KI-Schalter (05.10.): nur erlaubte Bereiche, Gesundheit nur mit Einwilligung (b) — `kategorien` = was drinsteht.
  const kiS = await kiSchalterFuer(person);
  let kategorien: KiKategorie[] = ['allgemein'];
  const bereiche = { ...kiS.bereiche, ...Object.fromEntries(teile.aus.map(x => [x, false])) };
  try { const b = await gatherBrain(undefined, person); lage = promptBrain(b, { bereiche, ...(teile.koerper ? {} : { koerper: false }), sicht: space }); kategorien = brainKategorien(b, { bereiche, ...(teile.koerper ? {} : { koerper: false }) }); } catch { /* ohne Lage geht es auch */ }
  // Privat-Finanzen (09.10., Anbieter-Tor): nur mit erlaubtem Zugang (mit Tor: nur EU) — sonst ohne den Haushalt.
  try { const hz = teile.haushalt && kiS.bereiche.finanzen && (await (await import('@/lib/ki/tor')).kategorienMoeglich(['finanzen-privat'])) ? await haushaltVon(req) : null; if (hz) { lage += `\n\n${blockHaushalt(await ladeHaushalt(hz.haushalt))}`; kategorien = [...kategorien, 'finanzen', 'finanzen-privat']; } } catch { /* ohne Haushalt geht es auch */ }

  // 19.12. (Kosten): die Begrüßung ist ein kurzer Text aus einer fertigen Lage — das schnelle Modell reicht; das große bleibt dem Gespräch.
  await modellStufenLaden();
  const r = await askText({
    zweck: 'empfang', ki: kiAus(req, kategorien, { person }), model: MODEL_BY_TIER.schnell,
    system: anweisung(name, offen),
    user: lage ? `LAGE:\n${lage}` : 'Begrüße kurz, die Lage ist gerade nicht lesbar.',
    maxTokens: 300,
    timeoutMs: 60_000,
  });

  const text = (r.text ?? '').trim()
    || `Schön, dass du da bist, ${name}. Womit fangen wir an?`;

  // Je Person ändern (09.10., Agenten-Datenschicht): vorher ersetzte `saveJson` die ganze Datei mit nur diesem Schlüssel — der Gruß der
  // anderen Person derselben Stunde war weg (und kostete beim nächsten Öffnen einen zweiten Modellaufruf). Jetzt ein Teil-Merge in der
  // Sperre: der eigene Eintrag kommt dazu, behalten werden nur Einträge der laufenden Stunde (die Datei wächst nicht mit jeder Stunde).
  await updateJson<Stand>(ablage, cur => ({
    je: { ...Object.fromEntries(Object.entries(cur?.je ?? {}).filter(([k, v]) => k !== schluessel && v?.stunde === stunde)), [schluessel]: { stunde, text } },
  }));
  return NextResponse.json({ text, gehalten: false });
}
