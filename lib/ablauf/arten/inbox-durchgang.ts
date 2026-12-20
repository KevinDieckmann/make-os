// ─── Ablauf-Art „Inbox-Durchgang“ (18.12., Vision Control, Paket A5b) — Bereich Business; Privat steht in ./inbox-durchgang-privat.ts ────────
// Die Gespräche, die etwas von der Person wollen, nacheinander durchgehen — auf dem VORHANDENEN Strom der Inbox (eine Filterstelle, `stromFuer` mit
// der Sicht des Ablaufs), ohne zweiten Schreibweg:
//   starten     friert höchstens `ID.maxPosten` Gespräche in Arbeit ein (Antworten · Termine · Geld & Papier · Neue Absender · Warten mit „nachfassen“;
//               Antworten zuerst, wer am längsten wartet zuerst). In `daten` steht je Gespräch NUR die neutrale Kennung (`ig-…`, HMAC — WhatsApp-Kennungen
//               tragen eine Nummer) und das Fach — nie Betreff, Absender, Adresse. Je Gespräch ein Schritt mit `ziel { seite: 'gespraech', kennung }`.
//   erledigt    im Postfach archivieren (derselbe Weg wie der Knopf der Inbox) — wartet der Schritt auf eine Antwort-Karte, nur „weiter“ ohne Wirkung.
//   spaeter     Wiedervorlage (bis) · aufgabe — daraus eine Aufgabe (faellig; Art. 18 geprüft) · ueberspringen — zurückstellen.
//   antworten   Antwort-Entwurf in der Stimme der Person (hinweis) über `mail_antwort_vorbereiten` — NUR als Karte (Außenwirkung, Klick der Person);
//               der Schritt steht auf `wartet_ja`. Nur Mail-Gespräche (kein WhatsApp, kein Team-Postfach).
//   abschliessen zählt nach — schreibt nichts.
// Nach fremdem Text im Gespräch werden erledigt/spaeter/aufgabe nur Karte. Antworten an Manni tragen nur Kennungen, Zahlen, feste Sätze.

import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufBereich, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import { brauchtKarte } from '../zug-karte';

export const INBOX_DURCHGANG_ART = 'inbox-durchgang';
export const INBOX_DURCHGANG_PRIVAT_ART = 'inbox-durchgang-privat';
export const ID = { maxPosten: 25, abschluss: 'abschluss', hinweis: 500 } as const;
export const INBOX_DURCHGANG_AKTIONEN = ['erledigt', 'spaeter', 'aufgabe', 'antworten', 'ueberspringen', 'abschliessen'] as const;
const DURCHGANG_FAECHER: ReadonlySet<string> = new Set(['antworten', 'termine', 'geld', 'neu']);
const FACH_NAME: Readonly<Record<string, string>> = { antworten: 'Antworten', warten: 'Warten auf', termine: 'Termine', geld: 'Geld & Papier', neu: 'Neue Absender' };
const TAG = /^\d{4}-\d{2}-\d{2}$/;

export interface IdPosten { h: string; fach: string }
export interface IdDaten { start: string; posten: IdPosten[] }
const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function idDaten(a: Pick<Ablauf, 'daten'>): IdDaten {
  const d = a.daten as Partial<IdDaten>;
  return { start: typeof d.start === 'string' ? d.start : '', posten: Array.isArray(d.posten) ? (d.posten as IdPosten[]).filter(p => p && typeof p.h === 'string') : [] };
}

/** Rein (getestet): welche Gespräche der Durchgang einfriert — in Arbeit, nicht Info/geblockt, Warten nur mit „nachfassen“; Reihenfolge der Arbeitsliste. */
export function durchgangAuswahl(liste: readonly import('@/lib/inbox/strom').Gespraech[], arbeitsliste: (l: readonly import('@/lib/inbox/strom').Gespraech[]) => import('@/lib/inbox/strom').Gespraech[]): import('@/lib/inbox/strom').Gespraech[] {
  return arbeitsliste(liste).filter(g => DURCHGANG_FAECHER.has(g.fach) || (g.fach === 'warten' && !!g.nachfassen));
}

async function lesen(person: string, bereich: AblaufBereich) {
  const w = await import('@/lib/manni/inbox-werkzeuge');
  return { w, r: await w.gespraecheDerSicht(person, bereich) };
}

export function inboxDurchgangArt(bereich: AblaufBereich): AblaufArt {
  const art = bereich === 'privat' ? INBOX_DURCHGANG_PRIVAT_ART : INBOX_DURCHGANG_ART;
  const name = bereich === 'privat' ? 'Privat' : 'Business';

  async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
    const { w, r } = await lesen(start.person, bereich);
    if (!r.ok) return nein(503, r.fehler);
    if (!r.postfaecher) return nein(409, `In ${name} ist kein Postfach verbunden (Inbox › Postfächer) — nichts gestartet.`);
    const alle = durchgangAuswahl(r.liste, l => w.arbeitsliste(l));
    if (!alle.length) return nichtsZuTun(`In der Inbox ${name} wartet gerade nichts auf dich — nichts gestartet.`);
    const posten: IdPosten[] = alle.slice(0, ID.maxPosten).map(g => ({ h: w.gespraechHandle(g.id), fach: g.fach }));
    const mehr = alle.length - posten.length;
    return {
      ok: true,
      titel: `Inbox-Durchgang · ${name} · ${posten.length} Gespräche${mehr > 0 ? ` (+${mehr} später)` : ''}`,
      schritte: [
        ...posten.map((p, i) => ({ id: `g${i + 1}`, titel: `Gespräch ${i + 1}`, zusatz: FACH_NAME[p.fach] ?? p.fach, ziel: { seite: 'gespraech', kennung: p.h } })),
        { id: ID.abschluss, titel: 'Abschluss', zusatz: 'Inbox-Durchgang abschließen' },
      ],
      daten: { start: start.heute, posten } as unknown as Record<string, unknown>,
    };
  }

  /** Anzeige: Betreff und Gegenüber je Gespräch aus dem heutigen Strom — nur für die Oberfläche, nie an das Modell. */
  async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
    const { w, r } = await lesen(k.person, bereich);
    if (!r.ok) return a.schritte;
    const d = idDaten(a);
    return a.schritte.map((s, i) => {
      const p = d.posten[i];
      if (!p || s.id === ID.abschluss) return s;
      const g = w.gespraechZuHandle(r.liste, p.h);
      if (!g) return { ...s, titel: 'Nicht mehr in der Inbox' };
      const wer = g.zuordnung?.name ?? g.gegenueber.name ?? g.whatsapp?.profilname ?? g.gegenueber.email;
      return { ...s, titel: (g.betreff || '(ohne Betreff)').replace(/\s+/g, ' ').slice(0, 110), zusatz: [s.zusatz, wer].filter(Boolean).join(' · ').slice(0, 200) };
    });
  }

  async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
    const d = idDaten(a);
    if (e.aktion === 'abschliessen') {
      const n = (z: string) => a.schritte.filter(s => s.id !== ID.abschluss && s.zustand === z).length;
      return { ok: true, fertig: true, abschlussSchritt: ID.abschluss, meldung: `Inbox-Durchgang abgeschlossen: ${d.posten.length} Gespräche — ${n('fertig')} erledigt, ${n('wartet_ja')} warten auf ein Ja, ${n('uebersprungen')} zurückgestellt, ${d.posten.length - n('fertig') - n('wartet_ja') - n('uebersprungen')} nicht angefasst.` };
    }
    const i = a.stelle;
    const p = d.posten[i];
    const s = a.schritte[i];
    if (!p || !s) return nein(409, 'Alle Gespräche sind durch — jetzt nur noch „abschliessen“.');
    if (e.gespraech !== undefined && e.gespraech !== null && e.gespraech !== p.h) return nein(409, `Das aktuelle Gespräch ist ${p.h} (Schritt ${i + 1}) — die Angabe gehört zu einem anderen. Nichts geändert.`);
    const rest = Math.max(0, d.posten.length - i - 1);
    if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: s.zustand === 'wartet_ja' ? 'zurückgestellt — die Karte bleibt im Stapel' : 'zurückgestellt', meldung: `Gespräch ${i + 1} (${p.h}) zurückgestellt — noch ${rest} offen.` };
    // Die Antwort liegt als Karte: „erledigt“ geht weiter, ohne zu archivieren (das Gespräch wandert nach dem Senden selbst nach „Warten auf“).
    if (e.aktion === 'erledigt' && s.zustand === 'wartet_ja' && !k.freigegebenVon) return { ok: true, schritt: 'fertig', zusatz: 'Antwort als Karte', meldung: `Gespräch ${i + 1} (${p.h}): weiter — die Antwort-Karte ${s.vorschlagId ?? ''} bleibt im Stapel, bis die Person sie sendet. Noch ${rest} offen.`.replace('  ', ' ') };

    const { w, r } = await lesen(k.person, bereich);
    if (!r.ok) return nein(503, r.fehler);
    const g = w.gespraechZuHandle(r.liste, p.h);
    if (!g) return { ok: true, schritt: 'fertig', zusatz: 'nicht mehr in der Inbox', meldung: `Gespräch ${i + 1} (${p.h}) ist in dieser Sicht nicht mehr da (schon erledigt oder verschoben) — weiter. Noch ${rest} offen.` };

    if (e.aktion === 'antworten') {
      const hinweis = typeof e.hinweis === 'string' ? e.hinweis.replace(/\s+/g, ' ').trim() : '';
      if (!hinweis) return nein(400, 'antworten braucht hinweis — was die Antwort sagen soll, in den Worten der Person.');
      if (hinweis.length > ID.hinweis) return nein(413, `hinweis höchstens ${ID.hinweis} Zeichen — nichts vorbereitet.`);
      if (s.zustand === 'wartet_ja' && s.vorschlagId) return nein(409, `Für dieses Gespräch liegt schon die Karte ${s.vorschlagId} im Stapel.`);
      const { MAIL_WERKZEUGE, MAIL_WERKZEUG, mailGespraech } = await import('@/lib/manni/mail-entwurf');
      if (!mailGespraech(g)) return nein(400, 'Antworten bereitet Manni nur in eigenen Mail-Gesprächen vor (kein WhatsApp, kein Team-Postfach) — bitte in der Inbox selbst antworten oder „ueberspringen“.');
      const v = await MAIL_WERKZEUGE[MAIL_WERKZEUG].lauf({ gespraech: g.id, hinweis }, '', k.person, { sicht: bereich, bereich });
      const ergebnis = typeof v === 'string' ? null : v;
      if (!ergebnis || ergebnis.art !== 'braucht_freigabe' || !ergebnis.vorschlagId) {
        // Fehlersätze des Entwurfs sind feste Sätze ohne Text Dritter (lib/manni/mail-entwurf.ts).
        return nein(ergebnis?.art === 'abgelehnt' ? 409 : 503, `Kein Entwurf: ${(ergebnis?.meldung ?? 'nicht vorbereitet').split('\n')[0].slice(0, 200)}`);
      }
      return { ok: true, schritt: 'wartet_ja', vorschlagId: ergebnis.vorschlagId, zusatz: 'Antwort wartet auf deinen Klick', meldung: `VORBEREITET, NICHT GESENDET — Gespräch ${i + 1} (${p.h}): Antwort-Entwurf liegt als Karte ${ergebnis.vorschlagId} im Freigabe-Stapel; gesendet wird nur auf den Klick der Person an der Karte. Danach „erledigt“ (weiter) — behaupte NICHT, die Mail sei gesendet.` };
    }

    if (e.aktion !== 'erledigt' && e.aktion !== 'spaeter' && e.aktion !== 'aufgabe') return nein(400, 'Aktion unbekannt.');
    const bis = typeof e.bis === 'string' ? e.bis : undefined;
    const faellig = typeof e.faellig === 'string' ? e.faellig : undefined;
    if (e.aktion === 'spaeter' && (!bis || !TAG.test(bis) || bis <= k.heute)) return nein(400, 'spaeter braucht bis — einen Tag JJJJ-MM-TT ab morgen.');
    if (e.aktion === 'aufgabe' && faellig !== undefined && (!TAG.test(faellig) || faellig < k.heute)) return nein(400, 'faellig ist ein Tag JJJJ-MM-TT ab heute.');
    const was = e.aktion === 'erledigt' ? 'erledigen (archivieren)' : e.aktion === 'spaeter' ? `Wiedervorlage ${bis}` : `Aufgabe anlegen${faellig ? ` (fällig ${faellig})` : ''}`;
    if (brauchtKarte(k)) {
      const { zugAlsKarteIm } = await import('../zug-karte-bereich');
      return zugAlsKarteIm(bereich, 'inbox', k, {
        ablaufId: a.id, titel: `Inbox-Durchgang · Gespräch ${i + 1} · ${was}`, nachher: `Gespräch ${p.h} · ${was}`,
        eingabe: { aktion: e.aktion, gespraech: p.h, ...(bis ? { bis } : {}), ...(faellig ? { faellig } : {}) }, zusatz: 'wartet auf dein Ja',
        meldung: v => `VORGESCHLAGEN, NICHT AUSGEFÜHRT — Gespräch ${i + 1} (${p.h}): ${was} liegt als Karte ${v} im Freigabe-Stapel und wartet auf das Ja der Person.`,
      });
    }
    const h = await w.inboxHandgriff(k.person, g, e.aktion, { bis, faellig });
    if (!h.ok) return nein(h.status, h.fehler);
    const zusatz = e.aktion === 'erledigt' ? 'erledigt' : e.aktion === 'spaeter' ? `Wiedervorlage ${bis}` : 'Aufgabe angelegt';
    return { ok: true, schritt: 'fertig', zusatz, meldung: `Gespräch ${i + 1} (${p.h}): ${h.text}${h.aufgabe ? ` Aufgabe ${h.aufgabe}.` : ''} Noch ${rest} offen.` };
  }

  /** Der aktuelle Schritt für Manni — nur eigene Angaben (Kennung, Fach, Alter, Zähler), kein Betreff, kein Absender, kein Inhalt. */
  async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
    const d = idDaten(a);
    const p = d.posten[a.stelle];
    if (!p) return { ok: true, text: 'Alle Gespräche sind durch — es fehlt nur noch „abschliessen“.' };
    const { w, r } = await lesen(k.person, bereich);
    if (!r.ok) return nein(503, r.fehler);
    const g = w.gespraechZuHandle(r.liste, p.h);
    if (!g) return { ok: true, text: `Aktuelles Gespräch ${a.stelle + 1} von ${d.posten.length} (${p.h}): nicht mehr in der Inbox — „erledigt“ geht weiter.` };
    const mail = g.quelle === 'gmail' || g.quelle === 'imap';
    return {
      ok: true,
      text: `Aktuelles Gespräch ${a.stelle + 1} von ${d.posten.length}: ${w.inboxZeile(g, k.heute, r.namen)}. Betreff, Absender und Inhalt sieht die Person auf der Bühne; den Inhalt liest du nur mit lies_postfach (danach wird jede Wirkung eine Karte). Möglich: erledigt · spaeter (bis) · aufgabe (faellig)${mail && !g.team ? ' · antworten (hinweis — nur als Karte)' : ''} · ueberspringen · abschliessen.`,
    };
  }

  return {
    art, bereich,
    titel: 'Inbox-Durchgang',
    beschreibung: 'Die Gespräche, die etwas von dir wollen, nacheinander: erledigen, auf später legen, zur Aufgabe machen oder eine Antwort vorbereiten (nur als Karte) — am Ende nachzählen.',
    aktionen: INBOX_DURCHGANG_AKTIONEN,
    kategorien: ['postfach'],
    schritteFuer, weiter, anzeige, lage,
  };
}

export const INBOX_DURCHGANG: AblaufArt = inboxDurchgangArt('business');
