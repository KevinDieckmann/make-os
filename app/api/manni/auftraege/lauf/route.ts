// ─── MAKE OS — Einen Auftrag ausführen ──────────────────────────────────────
// Der Arbeiter ruft das je Auftrag auf — er selbst kennt keine Fachlogik.
// Dadurch gibt es weiterhin nur EINEN Weg zur Wirkung: fuehreAus mit Risiko-
// Stufe, Trockenlauf und Protokoll. Ein Werkzeug, das eine Freigabe braucht,
// landet auch aus dem Hintergrund im Stapel statt im Bestand.

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { lies, melde, pachtGueltig, pachtHalten } from '@/lib/manni/auftraege';
import { fuehreAus } from '@/lib/manni/ausfuehren';
import { runAgent, AUSFUEHRBAR, type Ausfuehrbar } from '@/lib/manni/agenten';
import { researchNotizVorschlagen } from '@/lib/manni/research-notiz';
import { innenAdresse } from '@/lib/innen';
import { istDienst } from '@/lib/zugang/dienst';
import { imHintergrund } from '@/lib/datenschutz/ki-lauf';
import { kiSchalterFuer } from '@/lib/datenschutz/ki-einstellungen';
import { KI_LAEUFE } from '@/lib/manni/takt';
import { mitSpurBezug } from '@/lib/agenten/spur-server';
import { wiederholbar } from '@/lib/werkzeuge/vertrag';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!istDienst(req)) return NextResponse.json({ ok: false, error: 'Nur der Arbeiter (Dienstschlüssel).' }, { status: 403 });
  let body: { id?: string; token?: string };
  try { body = await jsonBegrenzt(req); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const id = String(body.id ?? '');
  if (!(await lies()).some(x => x.id === id)) return NextResponse.json({ ok: false, error: 'Auftrag nicht gefunden.' }, { status: 404 });
  // Pacht-Token (29.09., Paket D-A #20): nur der aktuelle Halter führt aus — ein Läufer mit abgelaufener
  // oder neu vergebener Pacht bekommt 409 und wirkt nicht (kein doppelter Lauf, keine doppelten KI-Kosten).
  const a = await pachtGueltig(id, body.token);
  if (!a) return NextResponse.json({ ok: false, error: 'Pacht abgelaufen oder neu vergeben — nicht ausgeführt.' }, { status: 409 });
  const token = a.pachtToken!;

  const origin = innenAdresse(req);
  // Herzschlag (09.10., Takt robust): solange dieser Lauf lebt, bleibt seine Pacht frisch (höchstens `LAUF_MAX_MS`) — vorher lief sie nach
  // 300 s ab, während Heads/Head of Finance/Agenten-Läufe bis 400 s rechneten, und ein zweiter Arbeiter nahm denselben Auftrag.
  const herz = pachtHalten(a.id, token);
  try {
    if (a.art === 'agent') {
      if (!(AUSFUEHRBAR as readonly string[]).includes(a.name)) {
        await melde(a.id, token, 'fehler', `Unbekannter Agent: ${a.name}`);
        return NextResponse.json({ ok: false, error: 'Unbekannter Agent.' });
      }
      // Der Lauf sagt selbst, ob er geklappt hat. Vorher wurde das am Text
      // erraten — und ein gutes Board-Pack dreimal wiederholt, weil darin
      // „… ist nicht erreichbar" über die Run-Rate stand (gefunden 07.09.).
      // Datenschutz (05.10.): was der Takt eingereiht hat, ist ein Hintergrund-Lauf — mit ausgeschalteter Hintergrund-KI
      // laufen die KI-Läufe gar nicht erst (Entscheidung, kein Aussetzer: nicht neu einreihen); sonst trägt der Lauf die
      // Art im selben Prozess (AsyncLocalStorage) und über den Kopf `x-make-lauf` weiter ans KI-Tor.
      const hintergrund = /^Takt:/.test(a.anlass ?? '');
      if (hintergrund && KI_LAEUFE.has(a.name) && !(await kiSchalterFuer(a.person ?? null)).hintergrund) {
        // Durchstich 09.10.: ein Agenten-Lauf (`faden`) endet sichtbar als „fehler“ — sonst blieb sein Thread für immer „wartet“ (der Auftrag
        // war „fertig“, das Aufräumen im Takt sah keinen Grund). Der Takt räumt den Thread dann mit Satz und Glocke auf. Nicht neu einreihen.
        await melde(a.id, token, a.name === 'faden' ? 'fehler' : 'fertig', 'Hintergrund-KI ist ausgeschaltet (Einstellungen › Datenschutz) — nicht gelaufen.', true);
        return NextResponse.json({ ok: true, ergebnis: 'Hintergrund-KI aus' });
      }
      // Not-Aus (für alle bzw. je Head), ausgeschalteter Head, Head-Budget erreicht (09.10., Agenten-Bereich Paket 4b): eine Entscheidung,
      // kein Aussetzer — der Auftrag läuft nicht und wird nicht neu eingereiht.
      const gesperrt = await import('@/lib/agenten/einstellung').then(m => m.auftragGesperrt(a)).catch(() => null);
      if (gesperrt) {
        await melde(a.id, token, 'fehler', gesperrt, true);
        return NextResponse.json({ ok: true, ergebnis: gesperrt });
      }
      // Lauf-Spur (10.10., Paket V1): kam der Auftrag aus einer Kette (Manni-Zug, Head-Lauf), läuft er in ihrem Zusammenhang weiter — der
      // Sprung zur Lauf-Route trägt ihn als `x-make-spur` (runAgent), die Modellaufrufe zählen in dieselbe Kette.
      const lauf = await mitSpurBezug(a.spur, a.person ?? null, () => (hintergrund
        ? imHintergrund(() => runAgent(a.name as Ausfuehrbar, a.auftrag ?? '', origin, a.person ?? undefined, { hintergrund: true }))
        : runAgent(a.name as Ausfuehrbar, a.auftrag ?? '', origin, a.person ?? undefined)));
      // Ein abgeschalteter Agent ist eine Entscheidung, kein Aussetzer —
      // den Auftrag deshalb nicht wieder in die Schlange legen.
      const abgeschaltet = /ist ausgeschaltet/.test(lauf.text);
      // Research aus der Warteschlange (19.12., lib/manni/research-notiz.ts): auch hier bleibt das VOLLE Ergebnis liegen — als Karte „Als Notiz im Brain
      // ablegen“ im Stapel der Person, für die der Auftrag lief (nie ohne Person). Den Bereich ordnet der Stapel zu (ohne erkennbaren: Klärfach).
      // 19.12. (Assists): kam der Auftrag aus einem Gespräch mit Bereich (Lauf-Spur), landet die Karte gleich in diesem Bereich statt im Klärfach.
      const spurBereich = a.spur?.bereich === 'privat' || a.spur?.bereich === 'business' ? a.spur.bereich : null;
      const karte = lauf.ok && lauf.research && a.person ? await researchNotizVorschlagen(lauf.research, { origin, person: a.person, ...(spurBereich ? { bereich: spurBereich, sicht: spurBereich } : {}) }).catch(() => null) : null;
      // Der Satz zur Karte steht vorn — die Warteschlange hält vom Ergebnis nur den Anfang fest.
      const ergebnis = karte?.satz ? `${karte.satz}\n\n${lauf.text}` : lauf.text;
      await melde(a.id, token, lauf.ok ? 'fertig' : 'fehler', ergebnis, abgeschaltet || !!lauf.endgueltig);
      return NextResponse.json({ ok: lauf.ok, ergebnis });
    }
    // Die Identität kommt aus dem AUFTRAG, nicht aus dieser Anfrage: der
    // Arbeiter ruft hier an, nicht die Person. Sonst liefe alles, was nachts
    // passiert, unter einer Dienst-Identität.
    const lauf = await mitSpurBezug(a.spur, a.person ?? null, () => fuehreAus(a.name, a.eingabe, origin, { anlass: a.anlass, person: a.person, hintergrund: true }));
    // Werkzeug-Verträge (V3): nur ein vorübergehender (bzw. unklarer) Fehler lohnt eine Wiederholung — eine ungültige Eingabe, fehlende Rechte, eine
    // Sperre oder „nicht gefunden“ würden dreimal genauso scheitern (vorher wiederholte die Warteschlange jeden Fehlschlag).
    await melde(a.id, token, lauf.ok ? 'fertig' : 'fehler', lauf.text, !lauf.ok && !wiederholbar(lauf.ergebnis.klasse));
    return NextResponse.json({ ok: lauf.ok, ergebnis: lauf.text, gestapelt: lauf.gestapelt });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await melde(a.id, token, 'fehler', msg);
    return NextResponse.json({ ok: false, error: msg.slice(0, 300) });
  } finally {
    herz.stop();
  }
}
