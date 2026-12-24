'use client';

// ─── MAKE OS — Aufträge & Freigaben (der Stapel) ────────────────────────────
// Was Manni vorbereitet hat und auf dein Ja wartet. Seit 24.09. im
// lebendigen Muster: offene Vorschläge je Gruppe mit Freigeben/Ablehnen,
// zuletzt Entschiedenes, der Arbeiter mit seinen Aufträgen, Gedächtnis und
// Verbrauch.
// 08.10. (Phase 0, Kevin): zwei Reiter — „Offen“ (diese Ansicht) und „Protokoll“ (`?t=protokoll`, components/os/StapelProtokoll.tsx:
// was Manni getan hat mit Rückgängig, Gedächtnis, Wissen). Die frühere Vollansicht /os/stapel/voll leitet dorthin (next.config.mjs);
// „Ändern & freigeben“ steht jetzt hier am offenen Vorschlag (lib/manni/stapel-aendern.ts, nur gewöhnliche Werkzeug-Vorschläge).
// Gegenprüfung 08.10.: ein Zahl-Feld geht nur als EINDEUTIGE Zahl raus („1.500“ = 1500, „1500,50“), sonst ist das Freigeben
// gesperrt und das Feld sagt, warum; der Anlass trägt wieder seine Herkunft („weil du gesagt hast“ / „Manni:“, `anlassText`);
// geladen (und im 5-s-Takt nachgefragt) wird nur im Reiter „Offen“ — das Protokoll lädt selbst.
// 29.09. (#94/#97): Manni-Aufgaben-Vorschläge zeigen je Feld „alt → neu“ mit Häkchen; „Alle freigeben“ nur für risikoarme
// (nur Notiz-Entwurf/Unteraufgaben) — alles andere braucht einzeln einen Blick; freigegebene Chargen lassen sich zurücknehmen.
// 09.10. spät (Kevin: „Manni muss unterscheiden, wo wir schreiben … und das dem richtigen Stapel zuordnen“): die Liste folgt dem Kopf-Schalter —
// der SERVER liefert unter Privat bzw. Business nur Vorschläge dieses Bereichs und die „unklaren“ (`?space=`; Privat bekommt nie einen
// Business-Vorschlag und umgekehrt). Unklare stehen in beiden Sichten OBEN unter „Bereich wählen“. Jeder Vorschlag trägt sein Bereichs-Etikett;
// „Bereich wählen“ setzt ihn vor der Freigabe (mit Stand, 409 bei veraltetem). Freigeben schickt den Stand mit.

import { hauch } from '@/lib/make-one/hauch';
import { instanzArt } from '@/lib/instanz/art';
import { linkInArt } from '@/lib/instanz/routen-arten';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { eur } from '@/lib/make-one/finance-data';
import { Seite, Karte, Ueberschrift, Liste, Zeile, Leer, Chip, Knopf, Punkt, Zahl, Fortschritt, Hinweis, Pillen, feld, LEUCHT, Spalten, Spalte, useRueckfrage } from './ui';
import { WEG, freigabenReiterAus, type FreigabenReiter } from '@/lib/wege';
import { vorschlagAnzeige } from '@/lib/manni/vorschlag-anzeige';
import { aenderbareFelder, aenderungFehler, darfAendern, eingabeMitAenderung, feldNachAenderung, hatAenderung, zahlAnzeige } from '@/lib/manni/stapel-aendern';
import { StapelProtokoll } from './StapelProtokoll';
import { markttraktion } from '@/lib/crm/adresse';
import { CrmStapelDetail } from './crm/ManniFragen';
import { RechtStapelDetail } from './unternehmen/schild/Recht';
import { useTasks } from '@/context/TasksContext';
import { risikoarm, vorschlagSauber, nurGewaehlt, manniStandLesen, MANNI_AUFGABE_WERKZEUG, type ManniFeld } from '@/lib/aufgaben/manni';
import { felderZurWahl, crmSammelTauglich } from '@/lib/manni/crm-felder-wahl';
import { FreigabeFelder, alleFelder } from './aufgaben/ManniAufgabe';
import { useSpace } from '@/hooks/useSpace';
import { SPACE_FARBE } from '@/lib/make-one/space-regeln';
import { BeispielMarke } from './BeispielMarke';
import { terminZusatzZeilen, terminFarbeHex } from '@/lib/manni/termin-anzeige';
import { BEREICH_NAME, bereichGrund, bereichVonVorschlag, type Bereich, type BereichNennt, type BereichOrt, type BereichQuelle } from '@/lib/manni/bereich';

interface Vorschlag { id: string; zeit: string; werkzeug: string; gruppe: string; titel: string; vorher?: string; nachher: string; eingabe: Record<string, unknown>; anlass?: string; /** Aus dem Gespräch oder aus einem Lauf — fürs Etikett des Anlasses. */ quelle?: 'gespraech' | 'lauf'; status: 'offen' | 'in_arbeit' | 'freigegeben' | 'abgelehnt' | 'fehlgeschlagen'; ergebnis?: string; grund?: string; /** Wer entschieden hat (29.09.). */ entschiedenVon?: string; /** Art mit Bezug (lib/manni/stapel-arten.ts), z. B. „aufgabe“. */ bezug?: { art: string; id: string };
  /** Bereich (09.10. spät) — fehlt = unklar. */ bereich?: Bereich; bereichQuelle?: BereichQuelle; bereichOrt?: BereichOrt; bereichNennt?: BereichNennt[];
  /** Stand vom Server — geht beim Freigeben und „Bereich wählen“ zurück (409, wenn inzwischen geändert). */ stand?: string }
interface Auftrag { id: string; zeit: string; art: string; name: string; auftrag?: string; status: 'offen' | 'laeuft' | 'fertig' | 'fehler'; ergebnis?: string; fehler?: string }
interface Fakt { id: string; tag: string; art: string; thema: string; satz: string; bereich?: Bereich }
interface Kosten { heuteCent: number; summeCent: number; jeZweck: { zweck: string; cent: number; anzahl: number }[] }
/** Die Freigabe-Listen der Heads (eigene Speicher, eigene Seiten) — hier gebündelt sichtbar (27.09.). */
interface HeadFreigaben { id: string; name: string; href: string; offen: number; titel: string[]; fehler?: boolean }
const HEADS_QUELLEN: { id: string; name: string; api: string; href: string }[] = [
  { id: 'sales', name: 'Head of Sales', api: '/api/heads/sales', href: WEG.powerHour() },
  { id: 'marketing', name: 'Head of Marketing', api: '/api/heads/marketing', href: markttraktion('marketing') },
  { id: 'event', name: 'Head of Event', api: '/api/heads/event', href: markttraktion('event') },
  { id: 'finanzchef', name: 'Head of Finance', api: '/api/finanzchef', href: WEG.chef() },
];

const GRUPPE: Record<string, { label: string; href: string; farbe: string }> = {
  finanzen: { label: 'Geld', href: '/os/finanzen', farbe: LEUCHT.geld }, meilensteine: { label: 'Meilensteine', href: WEG.jahr(), farbe: LEUCHT.schlaf },
  fokus: { label: 'Fokus & Ziele', href: WEG.fokus(), farbe: LEUCHT.schlaf }, aufgaben: { label: 'Aufgaben', href: '/os/aufgaben', farbe: LEUCHT.achtung },
  kunden: { label: 'Mandate', href: '/os/mandate', farbe: LEUCHT.business }, planer: { label: 'Planung', href: '/os/kalender?modus=planen', farbe: LEUCHT.puls },
  inbox: { label: 'Postfach', href: '/os/inbox', farbe: LEUCHT.puls }, gesundheit: { label: 'Gesundheit', href: '/os/gesundheit', farbe: LEUCHT.gut },
  kalender: { label: 'Kalender', href: '/os/kalender', farbe: LEUCHT.schlaf },
};
const STATUS: Record<string, { label: string; farbe: string }> = {
  offen: { label: 'offen', farbe: LEUCHT.achtung }, laeuft: { label: 'läuft', farbe: LEUCHT.puls }, fertig: { label: 'fertig', farbe: LEUCHT.gut }, fehler: { label: 'Fehler', farbe: LEUCHT.kritisch },
  in_arbeit: { label: 'wird übernommen', farbe: LEUCHT.puls }, freigegeben: { label: 'freigegeben', farbe: LEUCHT.gut }, abgelehnt: { label: 'abgelehnt', farbe: C.inkLeise }, fehlgeschlagen: { label: 'fehlgeschlagen', farbe: LEUCHT.kritisch },
};
/** Farbe je Bereich (Etikett): Privat und Business wie im Kopf-Schalter, „unklar“ als Achtung. */
const BEREICH_FARBE: Record<Bereich | 'unklar', string> = { privat: SPACE_FARBE.privat, business: SPACE_FARBE.business, unklar: LEUCHT.achtung };
const her = (iso: string) => { const min = Math.floor((Date.now() - Date.parse(iso)) / 60000); return min < 1 ? 'gerade' : min < 60 ? `vor ${min} min` : min < 1440 ? `vor ${Math.floor(min / 60)} h` : `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`; };

export function StapelView() {
  const router = useRouter();
  const reiter = freigabenReiterAus(useSearchParams()?.get('t'));
  /** Nur der Reiter „Offen“ braucht Stapel, Arbeiter, Heads, Gedächtnis und Verbrauch — das Protokoll lädt selbst (1-vCPU-Server). */
  const offenReiter = reiter === 'offen';
  const { bestaetigen, dialog } = useRueckfrage();
  // Die Sicht des Kopf-Schalters (Privat · Business — immer konkret) — der Server filtert danach, die Seite zeigt nur, was er liefert.
  const { space: sichtSpace } = useSpace();
  const sicht = `space=${sichtSpace}`;
  /** „Ändern & freigeben“: je Vorschlag die geänderten Felder (Text), erst beim Freigeben in ihre Form gebracht. */
  const [aendern, setAendern] = useState<Record<string, Record<string, string>>>({});
  const [vorschlaege, setVorschlaege] = useState<Vorschlag[]>([]);
  const [auftraege, setAuftraege] = useState<Auftrag[]>([]);
  const [fakten, setFakten] = useState<Fakt[]>([]);
  const [kosten, setKosten] = useState<Kosten | null>(null);
  const [heads, setHeads] = useState<HeadFreigaben[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [offenId, setOffenId] = useState<string | null>(null);
  const [grund, setGrund] = useState<Record<string, string>>({});
  const [meldung, setMeldung] = useState('');
  const [laedt, setLaedt] = useState(true);
  const { state: aufgabenStand, rehydrate } = useTasks();
  const [haekchen, setHaekchen] = useState<Record<string, ReadonlySet<ManniFeld>>>({});
  /** Häkchen je Feld bei CRM-Vorschlägen aus einem Prozess-Schritt (22.10. spät, M6 — lib/manni/crm-felder-wahl.ts). */
  const [crmHaken, setCrmHaken] = useState<Record<string, ReadonlySet<string>>>({});
  const crmWahl = (v: Vorschlag) => (v.bezug?.art === 'crm' ? felderZurWahl(v.eingabe) : null);
  /** Manni-Aufgaben-Vorschlag (Art „aufgabe“) — gesäubert, sonst null. */
  const aufgabenInhalt = (v: Vorschlag) => (v.werkzeug === MANNI_AUFGABE_WERKZEUG && v.bezug?.art === 'aufgabe' ? vorschlagSauber(v.eingabe, v.bezug.id) : null);
  const sammelTauglich = (v: Vorschlag) => risikoarm(aufgabenInhalt(v)) || crmSammelTauglich(v);

  const laden = useCallback(async () => {
    try {
      const [s, a, g] = await Promise.all([fetch(`/api/manni/stapel?alle=1${sicht ? `&${sicht}` : ''}`).then(r => r.json()), fetch('/api/manni/auftraege').then(r => r.json()), fetch(`/api/manni/gedaechtnis${sicht ? `?${sicht}` : ''}`).then(r => r.json())]);
      setVorschlaege(Array.isArray(s.vorschlaege) ? s.vorschlaege : []); setAuftraege(Array.isArray(a.auftraege) ? a.auftraege : []); setFakten(Array.isArray(g.fakten) ? g.fakten : []);
    } catch { /* offline — der alte Stand bleibt */ }
    setLaedt(false);
  }, [sicht]);
  useEffect(() => {
    if (!offenReiter) return;
    void laden();
    fetch('/api/manni/verbrauch').then(r => r.json()).then(d => { if (d.ok) setKosten(d); }).catch(() => {});
  }, [laden, offenReiter]);
  // Die Heads führen ihre Freigaben selbst — hier die Summe, damit EINE Seite zeigt, was überall wartet.
  useEffect(() => {
    if (!offenReiter) return;
    let aktiv = true;
    // Private Instanz: nur Heads, deren Seite es dort gibt (Markttraktion fehlt dort ganz).
    const art = instanzArt();
    void Promise.all(HEADS_QUELLEN.filter(q => linkInArt(q.href, art)).map(async q => {
      try {
        const d = await fetch(q.api, { cache: 'no-store' }).then(r => r.json());
        const offen = (Array.isArray(d?.vorschlaege) ? d.vorschlaege : []).filter((v: { status?: string }) => v.status === 'offen') as { titel?: string }[];
        return { id: q.id, name: q.name, href: q.href, offen: offen.length, titel: offen.slice(0, 2).map(v => String(v.titel ?? '')).filter(Boolean) };
      } catch { return { id: q.id, name: q.name, href: q.href, offen: 0, titel: [], fehler: true }; }
    })).then(l => { if (aktiv) setHeads(l); });
    return () => { aktiv = false; };
  }, [offenReiter]);
  const headsOffen = heads.reduce((s, h) => s + h.offen, 0);
  const inArbeit = auftraege.filter(a => a.status === 'laeuft' || a.status === 'offen').length;
  useEffect(() => { if (!inArbeit || !offenReiter) return; const iv = setInterval(() => { void laden(); }, 5000); return () => clearInterval(iv); }, [inArbeit, laden, offenReiter]);

  async function entscheide(v: Vorschlag, entscheidung: 'freigeben' | 'ablehnen') {
    setBusy(v.id);
    // Häkchen (#94): bei Manni-Aufgaben-Vorschlägen nur die gewählten Felder.
    const inhalt = entscheidung === 'freigeben' ? aufgabenInhalt(v) : null;
    const auswahl = inhalt ? haekchen[v.id] ?? alleFelder(inhalt) : null;
    // „Ändern & freigeben“ (08.10., vorher nur in der Vollansicht): die volle Eingabe mit den geänderten Feldern. Ein Zahl-Feld
    // ohne eindeutige Zahl geht nie raus — der Knopf ist dann gesperrt; kommt der Klick trotzdem an, bleibt alles stehen.
    const aenderung = entscheidung === 'freigeben' && !inhalt && darfAendern(v) && aendern[v.id] && hatAenderung(v.eingabe, aendern[v.id]) ? eingabeMitAenderung(v.eingabe, aendern[v.id]) : null;
    if (aenderung && !aenderung.ok) {
      setOffenId(v.id); setBusy(null);
      setMeldung(`Nicht freigegeben: ${aenderung.fehler.map(f => `„${f.schluessel}“ — ${f.grund}`).join(' · ')}`);
      return;
    }
    // CRM-Vorschlag mit Häkchen je Feld: nur die gewählten der vorbereiteten Felder (der Server prüft dieselbe Regel).
    const wahl = entscheidung === 'freigeben' && !inhalt && !aenderung ? crmWahl(v) : null;
    const crmAuswahl = wahl ? [...(crmHaken[v.id] ?? new Set(wahl.map(f => f.id)))] : null;
    if (crmAuswahl && !crmAuswahl.length) { setOffenId(v.id); setBusy(null); setMeldung('Nicht freigegeben: mindestens ein Feld wählen.'); return; }
    const eingabe = inhalt && auswahl ? nurGewaehlt(inhalt, auswahl) : aenderung?.eingabe ?? (crmAuswahl ? { _felder: crmAuswahl } : null);
    // Freigeben mit Stand (09.10. spät): hat sich der Vorschlag inzwischen geändert (z. B. Bereich in einem anderen Fenster), kommt 409 — nichts freigegeben.
    const d = await fetch('/api/manni/stapel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: v.id, entscheidung, ...(grund[v.id] ? { grund: grund[v.id] } : {}), ...(eingabe ? { eingabe } : {}), ...(entscheidung === 'freigeben' && v.stand ? { stand: v.stand } : {}) }) }).then(r => r.json()).catch(() => ({ error: 'nicht erreichbar' }));
    setMeldung(d.ergebnis ?? (entscheidung === 'ablehnen' ? `Abgelehnt: ${v.titel}` : d.error ?? '')); setBusy(null);
    if (d.ok !== false) { setOffenId(null); setAendern(a => { const { [v.id]: _weg, ...rest } = a; return rest; }); }
    void laden();
    if (inhalt) void rehydrate();
  }
  /** „Bereich wählen“ (09.10. spät): Privat oder Business von Hand — mit dem Stand, den diese Seite gesehen hat. */
  async function bereichWaehlen(v: Vorschlag, bereich: Bereich) {
    setBusy(v.id);
    const d = await fetch('/api/manni/stapel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'bereich', id: v.id, bereich, ...(v.stand ? { stand: v.stand } : {}) }) }).then(r => r.json()).catch(() => ({ error: 'nicht erreichbar' }));
    setMeldung(d.ok ? `„${v.titel}“ gehört jetzt zu ${BEREICH_NAME[bereich]}.${sichtSpace !== bereich ? ` Du findest ihn unter „${BEREICH_NAME[bereich]}“.` : ' Jetzt kannst du ihn freigeben.'}` : (d.error ?? 'Bereich nicht geändert.'));
    setBusy(null); void laden();
  }
  async function alleFreigeben(gruppe?: string) {
    setBusy(gruppe ?? 'alle');
    // „Alle freigeben“ nimmt nur, was diese Sicht zeigt (der Server filtert mit derselben Sicht).
    const d = await fetch('/api/manni/stapel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alle: true, ...(gruppe ? { gruppe } : {}), space: sichtSpace }) }).then(r => r.json()).catch(() => ({ error: 'nicht erreichbar' }));
    setMeldung(d.error ?? `${d.erledigt ?? 0} risikoarme Vorschläge übernommen.${d.einzeln ? ` ${d.einzeln} brauchen einzeln einen Blick (ändern Status/Deadline, CRM oder anderes).` : ''}`); setBusy(null); void laden(); void rehydrate();
  }
  async function chargeZurueck(charge: string) {
    if (!(await bestaetigen({ titel: 'Alle Übernahmen dieser Charge zurücknehmen?', text: 'Felder, die inzwischen jemand geändert hat, bleiben.', ja: 'Zurücknehmen' }))) return;
    setBusy(charge);
    const d = await fetch('/api/aufgaben/manni', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'charge-zurueck', charge }) }).then(r => r.json()).catch(() => ({ ok: false, error: 'nicht erreichbar' }));
    setMeldung(d?.ok ? `${d.bericht?.zurueck ?? 0} zurückgenommen.${d.bericht?.teilweise?.length ? ` ${d.bericht.teilweise.map((x: { titel: string; grund: string }) => `„${x.titel}“: ${x.grund}`).join(' · ')}` : ''}` : (d?.error ?? 'Nicht zurückgenommen.'));
    setBusy(null); void laden(); void rehydrate();
  }
  async function vergiss(id: string) {
    setBusy(id); await fetch(`/api/manni/gedaechtnis?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {}); setBusy(null); void laden();
  }

  const offen = vorschlaege.filter(v => v.status === 'offen');
  // Unklare oben unter „Bereich wählen“ (in beiden Sichten), darunter die zugeordneten nach Gruppe. „Alle freigeben“ nimmt nur zugeordnete.
  const unklar = offen.filter(v => bereichVonVorschlag(v) === 'unklar');
  const zugeordnet = offen.filter(v => bereichVonVorschlag(v) !== 'unklar');
  const risikoarmOffen = zugeordnet.filter(sammelTauglich);
  const entschieden = vorschlaege.filter(v => v.status !== 'offen').slice(0, 10);
  const gruppen = Array.from(new Set(zugeordnet.map(v => v.gruppe)));
  const g = (id: string) => GRUPPE[id] ?? { label: id, href: '/os', farbe: C.inkLeise };

  /** Eine Zeile des Stapels mit aufklappbarem Detail (Vorher/Nachher, Ändern, Bereich, Art-Details, Grund). */
  const zeileVon = (v: Vorschlag) => {
    const feldFehler = darfAendern(v) && aendern[v.id] ? aenderungFehler(v.eingabe, aendern[v.id]) : [];
    // B10 (14.10.): Titel · Was · Wofür · Bezug aus EINER Stelle — leere Alt-Einträge lesbar beschriftet.
    const a = vorschlagAnzeige(v);
    return (
    <div key={v.id}>
      <Zeile onClick={() => setOffenId(o => (o === v.id ? null : v.id))} aktiv={offenId === v.id} titel={a.beispiel ? <>{a.titel} <BeispielMarke /></> : a.titel} unter={`${a.was} · ${a.wofuer}`}
        rechts={<span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{bereichVonVorschlag(v) === 'unklar' ? <>
          {/* Ohne Bereich keine Freigabe (Kevin 09.10. spät): erst Privat oder Business wählen, danach steht hier „Freigeben“. */}
          {(['privat', 'business'] as const).map(x => <Knopf key={x} farbe={BEREICH_FARBE[x]} aus={busy === v.id} onClick={() => bereichWaehlen(v, x)}>{BEREICH_NAME[x]}</Knopf>)}
        </> : <><BereichEtikett v={v} /><Knopf onClick={() => entscheide(v, 'freigeben')} aus={busy === v.id || feldFehler.length > 0} titel={feldFehler.length ? `Erst „${feldFehler[0].schluessel}“ berichtigen: ${feldFehler[0].grund}` : undefined} farbe={LEUCHT.gut}>{aendern[v.id] && hatAenderung(v.eingabe, aendern[v.id]) ? 'Ändern & freigeben' : 'Freigeben'}</Knopf></>}<Knopf leise onClick={() => entscheide(v, 'ablehnen')} aus={busy === v.id}>Ablehnen</Knopf></span>} />
      {offenId === v.id && (
        <div style={{ padding: '6px 2px 16px 2px', borderBottom: `1px solid ${hauch(.06)}` }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 14px', fontSize: TYP.bedien, color: C.inkDim }}>
            {v.vorher && <><span style={{ color: C.inkLeise }}>vorher</span><span>{v.vorher}</span></>}
            <span style={{ color: C.inkLeise }}>nachher</span><span style={{ color: C.ink, fontWeight: 600 }}>{v.nachher}</span>
            <span style={{ color: C.inkLeise }}>Werkzeug</span><span style={{ fontFamily: SCHRIFT.mono, fontSize: TYP.bedien }}>{v.werkzeug}</span>
            <span style={{ color: C.inkLeise }}>seit</span><span>{her(v.zeit)}</span>
          </div>
          {a.link && v.bezug?.art !== 'inbox' && <div style={{ marginTop: 8 }}><Knopf leise href={a.link.href}>{a.link.text} ›</Knopf></div>}
          {/* Ändern & freigeben (08.10., vorher nur in der Vollansicht): die Felder, die das Werkzeug bekommt — Text und Zahl. */}
          {darfAendern(v) && (aendern[v.id] ? (
            <div style={{ marginTop: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                {aenderbareFelder(v.eingabe).map(f => {
                  // Zahl-Feld: daneben, was Manni bekommt („= 1.500“), oder warum es so nicht geht.
                  const lage = f.zahl ? feldNachAenderung(f, aendern[v.id][f.schluessel] ?? f.wert) : null;
                  const fehler = lage && 'grund' in lage ? lage.grund : null;
                  return (
                  <label key={f.schluessel} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <span style={{ fontSize: TYP.mikro, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>{f.schluessel}</span>
                    {/* Mehrzeiliger Text (18.12., Mail-Antwort): ein Textfeld mit Zeilen — ein einzeiliges Feld würde die Umbrüche verschlucken. */}
                    {!f.zahl && f.wert.includes('\n')
                      ? <textarea value={aendern[v.id][f.schluessel] ?? f.wert} rows={Math.min(14, Math.max(4, f.wert.split('\n').length + 1))}
                          onChange={e => { const wert = e.target.value; setAendern(a => ({ ...a, [v.id]: { ...a[v.id], [f.schluessel]: wert } })); }} style={{ ...feld, minHeight: 120, resize: 'vertical' }} />
                      : <input value={aendern[v.id][f.schluessel] ?? f.wert} inputMode={f.zahl ? 'decimal' : undefined} aria-invalid={fehler ? true : undefined}
                      onChange={e => { const wert = e.target.value; setAendern(a => ({ ...a, [v.id]: { ...a[v.id], [f.schluessel]: wert } })); }} style={feld} />}
                    {lage && (fehler
                      ? <span role="alert" style={{ fontSize: TYP.bedien, color: LEUCHT.kritisch }}>{fehler}</span>
                      : 'wert' in lage && typeof lage.wert === 'number' && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>= {zahlAnzeige(lage.wert)}</span>)}
                  </label>
                  );
                })}
              </div>
              <div style={{ marginTop: 8 }}><Knopf leise onClick={() => setAendern(a => { const { [v.id]: _weg, ...rest } = a; return rest; })}>Änderungen verwerfen</Knopf></div>
            </div>
          ) : <div style={{ marginTop: 10 }}><Knopf leise onClick={() => setAendern(a => ({ ...a, [v.id]: {} }))}>Felder ändern</Knopf></div>)}
          <BereichWahl v={v} aus={busy === v.id} onWahl={b => bereichWaehlen(v, b)} />
          {v.bezug?.art === 'aufgabe' && <AufgabeVorschlag v={v} />}
          {aufgabenInhalt(v) && (
            <div style={{ marginTop: 10 }}>
              <FreigabeFelder inhalt={aufgabenInhalt(v)!} aufgabe={aufgabenStand.tasks.find(t => t.id === v.bezug!.id)} stand={manniStandLesen(v.eingabe._stand)} eigene={aufgabenStand.statusEigen ?? []} bestand={aufgabenStand.tasks}
                gewaehlt={haekchen[v.id] ?? alleFelder(aufgabenInhalt(v)!)} onWahl={f => setHaekchen(h => ({ ...h, [v.id]: f }))} />
            </div>
          )}
          {/* Art „crm“ (28.09., C7): Text zum Kopieren, Mail-Programm, Sprung in die Markttraktion. */}
          {v.bezug?.art === 'crm' && <CrmStapelDetail v={v} wahl={crmWahl(v)} gewaehlt={crmHaken[v.id]} onWahl={f => setCrmHaken(h => ({ ...h, [v.id]: f }))} />}
          {v.bezug?.art === 'inbox' && <InboxStapelDetail v={v} />}
          {/* Art „kalender“ (24.12.): Art, Serie, Erinnerung, Sichtbarkeit, Farbe eines Termins lesbar — wie die Route sie einträgt. */}
          {v.bezug?.art === 'kalender' && <TerminStapelDetail v={v} />}
          {/* Art „mail“ (18.12.): Antwort-Entwurf von Manni — der ganze Text mit Zeilen; Freigeben sendet über das eigene Postfach, „Felder ändern“ ändert nur den Text. */}
          {v.bezug?.art === 'mail' && typeof v.eingabe?.text === 'string' && (
            <div style={{ marginTop: 10 }}>
              <div style={{ whiteSpace: 'pre-wrap', fontSize: TYP.bedien, color: C.ink, border: `1px solid ${hauch(.08)}`, borderRadius: 10, padding: 12 }}>{v.eingabe.text}</div>
              <div style={{ marginTop: 8, fontSize: TYP.bedien, color: C.inkLeise }}>Freigeben sendet diese {v.werkzeug === 'mail_neu_vorbereiten' ? 'Mail' : 'Antwort'} über dein Postfach{Array.isArray(v.eingabe._an) ? ` an ${(v.eingabe._an as unknown[]).map(String).join(', ')}` : ''} — der Entwurf stammt von Manni, bitte vorher lesen.</div>
            </div>
          )}
          {/* Art „recht“ (10.10., Head of Recht): Checkliste, Aufgabentext bzw. Fundstelle zum Lesen — keine Rechtsberatung. */}
          {v.bezug?.art === 'recht' && <RechtStapelDetail v={v} />}
          {/* Art „inbox“ (10.10.): Aufgabe aus einer Mail/WhatsApp — der Sprung zurück ins Gespräch (nur die eigene Inbox sieht es). */}
          {v.bezug?.art === 'inbox' && typeof v.eingabe?.gespraech === 'string' && (
            <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Knopf leise href={`/os/inbox?offen=${encodeURIComponent(v.eingabe.gespraech)}`}>Gespräch öffnen ›</Knopf>
              <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Freigeben legt die Aufgabe an — mit Link zurück ins Gespräch. Erkannt ohne KI.</span>
            </div>
          )}
          {/* Art „angebot-anfrage“ (25.10., Formulare): ein angefordertes Angebot — Freigeben stellt es und verschickt es über das Absender-Postfach. */}
          {v.bezug?.art === 'angebot-anfrage' && typeof v.eingabe?.angebotId === 'string' && (
            <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Knopf leise href={WEG.angebot({ angebotId: v.eingabe.angebotId })}>Angebot ansehen ›</Knopf>
              <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Freigeben stellt das Angebot (Nummer, PDF) und verschickt es über das Absender-Postfach — nur ein Inhaber.</span>
            </div>
          )}
          <input value={grund[v.id] ?? ''} onChange={e => setGrund(x => ({ ...x, [v.id]: e.target.value }))} placeholder="Grund fürs Ablehnen (optional) — Manni lernt daraus" style={{ ...feld, marginTop: 12 }} />
        </div>
      )}
    </div>
    );
  };

  return (
    <Seite titel="Aufträge & Freigaben" unter="Was Manni vorbereitet hat und auf dein Ja wartet. Ohne dich passiert nichts.">
      {/* Reiter der Freigaben (08.10.): Ort wechseln = push (Zurück führt zum vorigen Reiter). */}
      <div><Pillen<FreigabenReiter> einzeilig liste={[{ id: 'offen', label: offen.length ? `Offen · ${offen.length}` : 'Offen' }, { id: 'protokoll', label: 'Protokoll' }]}
        aktiv={reiter} onWahl={t => router.push(WEG.freigaben(t), { scroll: false })} /></div>
      {reiter === 'protokoll' ? <StapelProtokoll /> : <>
      {meldung && <Hinweis art="info" rolle="status">{meldung}</Hinweis>}
      {/* Sicht (09.10. spät): unter Privat bzw. Business nur dieser Bereich — unklare stehen in beiden oben, bis ihr Bereich gewählt ist. */}
      <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Vorschläge aus {BEREICH_NAME[sichtSpace]} — dazu oben die, bei denen Manni den Bereich nicht sicher erkannt hat.</div>

      <Spalten verhaeltnis="2:1">
        <Spalte>
      <Karte i={0} ton={offen.length ? LEUCHT.achtung : undefined}>
        <Ueberschrift farbe={offen.length ? LEUCHT.achtung : C.inkLeise} rechts={risikoarmOffen.length > 1 ? <Knopf onClick={() => alleFreigeben()} aus={busy === 'alle'}>{risikoarmOffen.length === offen.length ? `Alle ${offen.length} freigeben` : `${risikoarmOffen.length} risikoarme freigeben`}</Knopf> : `${offen.length} offen`}>Wartet auf dich</Ueberschrift>
        {!laedt && offen.length === 0 && <Leer>Nichts offen. Manni legt hier ab, was er vorbereitet hat — du entscheidest.</Leer>}
        {/* Bereich wählen (09.10. spät): ZOE konnte Privat/Business nicht sicher erkennen — in beiden Sichten oben, ein Klick ordnet zu. */}
        {unklar.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 2px' }}>
              <Punkt farbe={LEUCHT.achtung} /><span style={{ fontSize: 12, fontWeight: 700, color: C.inkDim, letterSpacing: '.04em', textTransform: 'uppercase' }}>Bereich wählen · {unklar.length}</span>
            </div>
            <div style={{ fontSize: TYP.bedien, color: C.inkLeise, margin: '2px 0 4px' }}>Manni konnte nicht sicher erkennen, ob das Privat oder Business ist. Öffne den Vorschlag und wähle den Bereich — dann steht er im richtigen Stapel.</div>
            <Liste>{unklar.map(zeileVon)}</Liste>
          </div>
        )}
        {gruppen.map(gr => (
          <div key={gr} style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 2px' }}>
              <Punkt farbe={g(gr).farbe} /><span style={{ fontSize: 12, fontWeight: 700, color: C.inkDim, letterSpacing: '.04em', textTransform: 'uppercase' }}>{g(gr).label}</span>
              <Link href={g(gr).href} style={{ fontSize: TYP.bedien, color: C.inkLeise, textDecoration: 'none' }}>lieber selbst ›</Link>
              {risikoarmOffen.filter(v => v.gruppe === gr).length > 1 && <Knopf leise onClick={() => alleFreigeben(gr)} aus={busy === gr} style={{ marginLeft: 'auto' }}>alle in {g(gr).label} freigeben</Knopf>}
            </div>
            <Liste>
              {zugeordnet.filter(v => v.gruppe === gr).map(zeileVon)}
            </Liste>
          </div>
        ))}
      </Karte>
        </Spalte>
        <Spalte>
        <Karte i={1}>
          <Ueberschrift farbe={inArbeit ? LEUCHT.puls : C.inkLeise} rechts={inArbeit ? `${inArbeit} in Arbeit` : undefined}>Der Arbeiter</Ueberschrift>
          <Liste>
            {auftraege.length === 0 && <Leer>Noch kein Auftrag.</Leer>}
            {auftraege.slice(0, 8).map(a => <Zeile key={a.id} links={<Punkt farbe={STATUS[a.status]?.farbe ?? C.inkLeise} />} titel={a.auftrag ?? a.name} unter={`${a.name} · ${her(a.zeit)}${a.fehler ? ` · ${a.fehler}` : a.ergebnis ? ` · ${a.ergebnis.slice(0, 80)}` : ''}`} rechts={<Chip farbe={STATUS[a.status]?.farbe ?? C.inkLeise}>{STATUS[a.status]?.label ?? a.status}</Chip>} />)}
          </Liste>
        </Karte>
        <Karte i={2} akzent={headsOffen ? LEUCHT.achtung : undefined}>
          <Ueberschrift farbe={headsOffen ? LEUCHT.achtung : C.inkLeise} rechts={heads.length ? `${headsOffen} offen` : undefined}>Freigaben der Heads</Ueberschrift>
          <Liste>
            {heads.length === 0 && <Leer>Wird gelesen …</Leer>}
            {heads.map(h => (
              <Link key={h.id} href={h.href} style={{ textDecoration: 'none', color: 'inherit' }}>
                <Zeile onClick={() => {}} links={<Punkt farbe={h.fehler ? C.inkLeise : h.offen ? LEUCHT.achtung : LEUCHT.gut} />} titel={h.name}
                  unter={h.fehler ? 'nicht lesbar' : h.offen ? `${h.offen} offen${h.titel.length ? ` · ${h.titel.join(' · ')}` : ''}` : 'nichts offen'} rechts={<span style={{ color: C.inkLeise }}>›</span>} />
              </Link>
            ))}
          </Liste>
          <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginTop: 8 }}>Entschieden wird beim Head selbst — dort steht die Begründung und der Prüfer-Vermerk.</div>
        </Karte>
        <Karte i={3}>
          <Ueberschrift farbe={LEUCHT.schlaf}>Zuletzt entschieden</Ueberschrift>
          <Liste>
            {entschieden.length === 0 && <Leer>Noch nichts entschieden.</Leer>}
            {entschieden.map(v => {
              const charge = v.status === 'freigegeben' && v.werkzeug === MANNI_AUFGABE_WERKZEUG && v.eingabe?._vorher ? (typeof v.eingabe._sammel === 'string' ? v.eingabe._sammel : typeof v.eingabe._charge === 'string' ? v.eingabe._charge : null) : null;
              return <Zeile key={v.id} links={<Punkt farbe={STATUS[v.status]?.farbe ?? C.inkLeise} />} titel={v.titel} unter={`${g(v.gruppe).label} · ${her(v.zeit)}${v.entschiedenVon ? ` · ${v.entschiedenVon}` : ''}${v.grund ? ` · ${v.grund}` : v.ergebnis ? ` · ${v.ergebnis.slice(0, 80)}` : ''}`}
                rechts={<span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>{charge && <button onClick={() => void chargeZurueck(charge)} disabled={busy === charge} title="Alle Übernahmen dieses Laufs bzw. dieser Sammelfreigabe zurücknehmen" style={{ background: 'none', border: 'none', color: C.inkLeise, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien }}>Charge rückgängig</button>}<Chip farbe={STATUS[v.status]?.farbe ?? C.inkLeise}>{STATUS[v.status]?.label ?? v.status}</Chip></span>} />;
            })}
          </Liste>
        </Karte>
        <Karte i={4}>
          <Ueberschrift farbe={LEUCHT.agenten} rechts={`${fakten.length}`}>Gedächtnis</Ueberschrift>
          <Liste>
            {fakten.length === 0 && <Leer>Manni hat sich noch nichts gemerkt. Sag ihm „merk dir …“.</Leer>}
            {fakten.slice(0, 10).map(f => <Zeile key={f.id} titel={f.satz} unter={`${f.thema} · ${f.tag}${f.bereich ? ` · ${BEREICH_NAME[f.bereich]}` : ''}`} rechts={<button onClick={() => vergiss(f.id)} disabled={busy === f.id} style={{ background: 'none', border: 'none', color: C.inkLeise, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien }}>vergessen</button>} />)}
          </Liste>
        </Karte>
        <Karte i={4}>
          <Ueberschrift farbe={LEUCHT.geld}>Verbrauch der KI</Ueberschrift>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 12 }}>
            <Zahl wert={kosten ? eur(kosten.heuteCent / 100) : undefined} label="heute" farbe={LEUCHT.geld} />
            <Zahl wert={kosten ? eur(kosten.summeCent / 100) : undefined} label="insgesamt" />
          </div>
          {(kosten?.jeZweck ?? []).slice(0, 5).map(z => (
            <div key={z.zweck} style={{ display: 'grid', gridTemplateColumns: 'minmax(80px,130px) 1fr 64px', alignItems: 'center', gap: 10, padding: '4px 0' }}>
              <span style={{ fontSize: TYP.bedien, color: C.inkDim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{z.zweck}</span>
              <Fortschritt anteil={z.cent / Math.max(kosten!.jeZweck[0]?.cent ?? 1, 1)} farbe={LEUCHT.geld} />
              <span style={{ fontFamily: SCHRIFT.display, fontSize: TYP.bedien, fontVariantNumeric: 'tabular-nums', color: C.inkDim, textAlign: 'right' }}>{eur(z.cent / 100)}</span>
            </div>
          ))}
        </Karte>
        </Spalte>
      </Spalten>
      </>}
      {dialog}
    </Seite>
  );
}

/** Bereichs-Etikett an der Zeile (09.10. spät): Privat · Business · „Bereich wählen“ (unklar). */
function BereichEtikett({ v }: { v: Vorschlag }) {
  const b = bereichVonVorschlag(v);
  return <Chip farbe={BEREICH_FARBE[b]}>{b === 'unklar' ? 'Bereich wählen' : `${BEREICH_NAME[b]}${v.bereichOrt ? ` · ${v.bereichOrt.name}` : ''}`}</Chip>;
}

/**
 * Bereich im geöffneten Vorschlag (09.10. spät): woher er kommt, Knöpfe Privat/Business (setzen bzw. ändern, vor der Freigabe) und — nennt der
 * Inhalt einen Eintrag der Markttraktion — der Weg dorthin.
 */
function BereichWahl({ v, aus, onWahl }: { v: Vorschlag; aus: boolean; onWahl: (b: Bereich) => void }) {
  const b = bereichVonVorschlag(v);
  return (
    <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
      <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>{bereichGrund(v)}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: TYP.mikro, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>{b === 'unklar' ? 'Bereich wählen' : 'Bereich ändern'}</span>
        {(['privat', 'business'] as const).map(x => (
          <Knopf key={x} leise={b !== x} farbe={BEREICH_FARBE[x]} aus={aus || b === x} onClick={() => onWahl(x)}>{BEREICH_NAME[x]}</Knopf>
        ))}
      </div>
      {(v.bereichNennt ?? []).map(n => (
        <Link key={`${n.art}:${n.id}`} href={n.art === 'firma' ? WEG.firma(n.id) : WEG.akte(n.id)} style={{ fontSize: TYP.bedien, color: C.aktiv, textDecoration: 'none' }}>
          {n.art === 'firma' ? 'Firma in der Markttraktion öffnen ›' : 'Kontakt in der Markttraktion öffnen ›'}
        </Link>
      ))}
    </div>
  );
}

/** Art „aufgabe“ (Paket C4): was Manni an der Aufgabe übernehmen würde — nur Text, Link zur Aufgabe. */
function AufgabeVorschlag({ v }: { v: Vorschlag }) {
  const e = v.eingabe;
  const entwurf = typeof e.entwurf === 'string' ? e.entwurf : '';
  const unter = Array.isArray(e.unteraufgaben) ? e.unteraufgaben.filter((x): x is string => typeof x === 'string') : [];
  return (
    <div style={{ marginTop: 12, display: 'grid', gap: 8, fontSize: TYP.bedien, color: C.inkDim }}>
      {entwurf && <div style={{ whiteSpace: 'pre-wrap', background: hauch(.03), border: `1px solid ${hauch(.06)}`, borderRadius: 10, padding: '10px 12px', maxHeight: 240, overflowY: 'auto', lineHeight: 1.5 }}>{entwurf}</div>}
      {unter.length > 0 && <ul style={{ margin: 0, paddingLeft: 18 }}>{unter.map(u => <li key={u}>{u}</li>)}</ul>}
      <Link href={WEG.aufgabe(v.bezug!.id)} style={{ fontSize: TYP.bedien, color: C.aktiv, textDecoration: 'none' }}>Aufgabe öffnen ›</Link>
    </div>
  );
}

/**
 * Inbox-Vorschlag (Prüf-Fund 11.10.): `nachher` ist neutral (geht in Prompts) — Titel der Aufgabe und Fälligkeit stehen nur in der Eingabe
 * und werden NUR hier in der Oberfläche gezeigt.
 */
function TerminStapelDetail({ v }: { v: Vorschlag }) {
  const e = v.eingabe ?? {};
  const start = typeof e.start === 'string' ? e.start.slice(0, 10) : '';
  const zeilen = terminZusatzZeilen(e, start);
  if (!zeilen.length) return null;
  const farbe = terminFarbeHex(e.farbe);
  return (
    <dl style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 12, rowGap: 4, fontSize: TYP.bedien }}>
      {zeilen.map(z => (
        <div key={z.name} style={{ display: 'contents' }}>
          <dt style={{ color: C.inkLeise }}>{z.name}</dt>
          <dd style={{ margin: 0, color: C.ink, display: 'flex', alignItems: 'center', gap: 6 }}>
            {z.name === 'Farbe' && farbe && <span aria-hidden style={{ width: 10, height: 10, borderRadius: 999, background: farbe, flex: '0 0 auto' }} />}
            {z.wert}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function InboxStapelDetail({ v }: { v: Vorschlag }) {
  const a = v.eingabe?.aufgabe && typeof v.eingabe.aufgabe === 'object' ? v.eingabe.aufgabe as { title?: unknown; dueDate?: unknown } : null;
  const titel = typeof a?.title === 'string' ? a.title : '';
  if (!titel) return null;
  const faellig = typeof a?.dueDate === 'string' ? a.dueDate : '';
  return <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>Aufgabe: <span style={{ color: C.ink, fontWeight: 600 }}>„{titel}“</span>{faellig ? ` · fällig ${faellig.slice(8, 10)}.${faellig.slice(5, 7)}.` : ''}</div>;
}
