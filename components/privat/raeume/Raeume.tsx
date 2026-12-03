'use client';

// ─── Zuhause — die vier Räume der privaten Instanz (28.11., Entwurf „A · Unser Zuhause“) ──────────────────────────────────────
// Heute · Wir · Zuhause · Ich auf `/os?raum=…` (keine neue Seite, kein neuer Datenweg): gelesen und geschrieben wird NUR über die vorhandenen
// Wege — Familie (`useFamilie`, /api/familie), Einkauf (/api/state/ernaehrung), Aufgaben (`useTasks`), Kalender (`useKalender`, /api/kalender,
// maskiert fremde private). Die Karten der Familie werden nur eingebunden, nicht verändert. Keine Kacheln, keine Ringe, keine Zahlen-Kästen —
// ruhige Listen auf Weiß. Leere Zustände sagen freundlich, was als Nächstes geht. Nichts Persönliches im Code: Namen kommen aus den Konten.

import { MakiFreigaben } from '../MakiFreigaben';
import { RaumReden } from '../reden/Reden';
import { ZukunftEinstieg } from '../zukunft/ZukunftEinstieg';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFamilie, type FamilieApi } from '@/components/os/familie/daten';
import { Tagesfrage, WerTraegtWas, WertschaetzungTeil, GuteNachrichten } from '@/components/os/familie/Paar';
import { useGespraeche } from '@/components/os/familie/gespraeche-daten';
import { WochengespraechKarte, StressmodusKarte, ReflexionKarte, FragenTiefeKarte } from './Gespraeche';
import { RhythmusKarte } from '@/components/os/familie/RhythmusKarte';
import { PaarStartKarte } from '@/components/os/familie/PaarStartKarte';
import { WochenCheckKarte } from '@/components/os/familie/WochenCheckKarte';
import { MonatsCheckKarte } from '@/components/os/familie/MonatsCheckKarte';
import { PaarzeitenKarte } from '@/components/os/familie/PaarzeitenKarte';
import { UnserJahrKarte } from '@/components/os/familie/UnserJahrKarte';
import { RuheKarte } from '@/components/os/familie/RuheKarte';
import { KonfliktHinweis } from '@/components/os/familie/KonfliktHinweis';
import { useKalender } from '@/components/os/kalender/teile';
import { useTasks } from '@/context/TasksContext';
import { istOffen } from '@/lib/aufgaben/struktur';
import { spaceVonAufgabe } from '@/lib/make-one/space-regeln';
import { postenAus, type EinkaufPosten, type Lebensmittel } from '@/lib/ernaehrung/modell';
import { neueKennung } from '@/lib/kennung';
import { WEG } from '@/lib/wege';
import { fortschritt as ankommenFortschritt, type AnkommenStand } from '@/lib/ankommen/schritte';
import { abendOrdnen, gruss, wocheVon, type AbendPunkt, type RaumId } from '@/lib/make-one/zuhause-raeume';

export function ZuhauseRaum({ raum }: { raum: RaumId }) {
  if (raum === 'wir') return <RaumWir />;
  if (raum === 'reden') return <RaumReden />;
  if (raum === 'zuhause') return <RaumZuhause />;
  if (raum === 'ich') return <RaumIch />;
  return <HeuteZuhause />;
}

// ── kleine Bausteine ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
function Abschnitt({ titel, children, weiter }: { titel: string; children: React.ReactNode; weiter?: { href: string; text: string } }) {
  return (
    <section aria-label={titel}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <h2 className="zh-abschnitt-titel">{titel}</h2>
        {weiter && <Link href={weiter.href} className="zh-link" style={{ fontSize: 14, minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>{weiter.text}</Link>}
      </div>
      {children}
    </section>
  );
}
function Leer({ children }: { children: React.ReactNode }) {
  return <p className="zh-leise" style={{ padding: '14px 16px', background: '#FFFFFF', borderRadius: 18 }}>{children}</p>;
}
function Haken({ an }: { an: boolean }) {
  return (
    <span className={`zh-haken${an ? ' zh-an' : ''}`} aria-hidden>
      {an && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
    </span>
  );
}
const uhrVon = (wand: string) => (/T(\d\d:\d\d)/.exec(wand)?.[1] ?? null);
const vorname = (n: string) => n.trim().split(/\s+/)[0] ?? '';

// ── Einkauf (vorhandener Weg /api/state/ernaehrung, Einzeländerungen per PATCH) ─────────────────────────────────────────────────────
// Teiländerung statt ganzer Posten (29.11.): Abhaken schickt nur `{ id, erledigt }` — der Server führt es in SEINEN Stand zusammen
// (lib/ernaehrung/modell.ts `wendeAn`), was die andere Person inzwischen geändert hat, bleibt stehen. Neuer Posten: die Eingabe bleibt im Feld,
// bis der Server bestätigt (Fehler, z. B. 413 „Liste voll“ oder „zu lang“, steht sichtbar darunter) — nie still verworfen.
function useEinkauf() {
  const [daten, setDaten] = useState<{ einkauf: EinkaufPosten[]; lebensmittel: Lebensmittel[] } | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = useCallback(async () => {
    const r = await fetch('/api/state/ernaehrung').then(x => (x.ok ? x.json() : null)).catch(() => null);
    if (r && Array.isArray(r.einkauf)) setDaten({ einkauf: r.einkauf, lebensmittel: Array.isArray(r.lebensmittel) ? r.lebensmittel : [] });
    else setDaten({ einkauf: [], lebensmittel: [] });
  }, []);
  useEffect(() => { void laden(); }, [laden]);
  const patch = useCallback(async (ops: unknown[]): Promise<boolean> => {
    const r = await fetch('/api/state/ernaehrung', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops }) }).then(x => x.json()).catch(() => null);
    if (!r?.ok) setFehler(typeof r?.error === 'string' ? r.error : 'Nicht gespeichert — bitte noch einmal versuchen.');
    else setFehler(null);
    await laden();
    return !!r?.ok;
  }, [laden]);
  const umschalten = (p: EinkaufPosten) => {
    setDaten(d => (d ? { ...d, einkauf: d.einkauf.map(x => (x.id === p.id ? { ...x, erledigt: !x.erledigt } : x)) } : d));
    void patch([{ liste: 'einkauf', op: 'upsert', eintrag: { id: p.id, erledigt: !p.erledigt } }]);
  };
  const hinzu = async (text: string): Promise<boolean> => {
    const t = text.trim();
    if (!t || !daten) return false;
    return patch([{ liste: 'einkauf', op: 'upsert', eintrag: { ...postenAus(t, daten.lebensmittel, { quelle: 'hand' }), id: neueKennung('ek') } }]);
  };
  return { daten, fehler, umschalten, hinzu };
}

// ── Ankommen (29.11.): solange die Person den geführten Start nicht abgeschlossen hat, steht er oben auf Heute ─────────────────────────
function AnkommenHinweis() {
  const [d, setD] = useState<{ stand: AnkommenStand; inhaber: boolean } | null>(null);
  useEffect(() => { void fetch('/api/ankommen', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(x => setD(x?.ok ? x : null)).catch(() => setD(null)); }, []);
  if (!d || d.stand.fertigAm) return null;
  const f = ankommenFortschritt(d.stand, d.inhaber);
  return (
    <Link href="/os/ankommen" className="zh-frage" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
      <span style={{ flex: 1 }}>
        <span className="zh-klein">{f.gesehen === 0 ? 'Willkommen' : `${f.gesehen} von ${f.gesamt} Schritten`}</span>
        <span className="zh-frage-text" style={{ display: 'block' }}>{f.gesehen === 0 ? 'Lass uns kurz alles einrichten.' : 'Weiter, wo du warst.'}</span>
        <span className="zh-link" style={{ fontSize: 14, display: 'inline-block', marginTop: 10 }}>{f.gesehen === 0 ? 'Ankommen ›' : 'Weiter ›'}</span>
      </span>
    </Link>
  );
}

// ── Heute ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function HeuteZuhause() {
  const api = useFamilie();
  const d = api.d;
  const [stunde, setStunde] = useState<number | null>(null);
  useEffect(() => { setStunde(Number(new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Berlin' }).formatToParts(new Date()).find(t => t.type === 'hour')?.value ?? 12)); }, []);
  const heute = d?.heute ?? '';
  const morgen = heute ? new Date(new Date(`${heute}T12:00:00Z`).getTime() + 864e5).toISOString().slice(0, 10) : '';
  const kal = useKalender(heute || '2000-01-01', morgen || '2000-01-02', 'privat');
  const { state } = useTasks();
  const einkauf = useEinkauf();
  const gespraeche = useGespraeche();
  // Frage des Tages aus /api/familie/gespraeche (Rotation, Tageswahl, Stressmodus); die ältere Antwort von /api/familie nur als Rückfall.
  const frage = gespraeche.d?.frage ?? d?.paar?.frage ?? null;
  const entlasten = gespraeche.d?.stress.entlasten ?? [];

  const vornamen = (d?.mitglieder ?? []).map(m => vorname(m.name));
  const abends = stunde !== null && stunde >= 16;

  const punkte = useMemo<AbendPunkt[]>(() => {
    if (!d) return [];
    const p: AbendPunkt[] = [];
    const tag = d.familie.ritualtage.find(r => r.datum === d.heute);
    for (const r of d.familie.rituale.filter(r => r.rhythmus === 'taeglich')) {
      p.push({ id: `r-${r.id}`, titel: r.titel, uhr: null, art: 'ritual', erledigt: !!tag?.erledigt.includes(r.id) });
    }
    for (const t of kal.daten?.termine ?? []) {
      if (!t.start.startsWith(d.heute)) continue;
      p.push({ id: `t-${t.id}`, titel: t.titel || 'Belegt', uhr: t.ganztags ? null : uhrVon(t.start), art: 'termin', href: WEG.kalender(d.heute) });
    }
    for (const t of state.tasks) {
      if (t.parentId || !istOffen(t) || t.dueDate !== d.heute || spaceVonAufgabe(t) !== 'privat') continue;
      p.push({ id: `a-${t.id}`, titel: t.title, uhr: t.dueTime ?? null, art: 'aufgabe', wer: t.assignee && t.assignee !== 'both' ? api.name(t.assignee) : undefined, href: WEG.aufgabe(t.id) });
    }
    const fenster = d.paar?.handyfrei?.fenster;
    if (fenster) p.push({ id: 'ruhe', titel: 'Handyfreie Zeit', uhr: fenster.von, art: 'ruhe' });
    return abendOrdnen(p);
  }, [d, kal.daten, state.tasks, api]);

  const ritualUm = (id: string, an: boolean) => { if (d) void api.felder({ ritual: { datum: d.heute, id, an } }); };
  const offenEinkauf = (einkauf.daten?.einkauf ?? []).filter(p => !p.erledigt).length;
  const dankHeute = d ? d.familie.wertschaetzungen.some(w => w.datum === d.heute) : false;

  return (
    <div className="zh-raum">
      <div>
        <h1 className="zh-titel" suppressHydrationWarning>{stunde === null ? ' ' : gruss(stunde, vornamen)}</h1>
        <p className="zh-leise" style={{ marginTop: 6 }}>Schön, dass ihr da seid.</p>
      </div>

      <AnkommenHinweis />

      {/* 29.11. (Go-live privat): Makis offene Vorschläge hier entscheiden — `/os/stapel` gibt es in der privaten App nicht. */}
      <MakiFreigaben zuhause />

      {entlasten.map(e => (
        <Link key={e.person} href="/os?raum=wir" className="zh-hinweis">
          <span className="zh-art zh-art-ruhe" aria-hidden />
          <span style={{ flex: 1 }}>Bei {e.name} ist gerade viel los. {e.satz}</span>
          <span aria-hidden>›</span>
        </Link>
      ))}

      {frage && (
        <Link href="/os?raum=wir" className="zh-frage">
          <span className="zh-klein">Die Frage von heute</span>
          <div className="zh-frage-text">{frage.text}</div>
          <span className="zh-link" style={{ fontSize: 14, display: 'inline-block', marginTop: 10 }}>Antworten ›</span>
        </Link>
      )}

      <Abschnitt titel={abends ? 'Der Abend' : 'Der Tag'} weiter={heute ? { href: WEG.kalender(heute), text: 'Kalender ›' } : undefined}>
        {!d ? <Leer>Einen Moment …</Leer> : punkte.length === 0 ? (
          <Leer>Heute steht nichts an. Zeit für euch — oder ihr legt ein kleines Ritual an: <Link href="/os?raum=zuhause" className="zh-link">Rituale ›</Link></Leer>
        ) : (
          <ul className="zh-liste">
            {punkte.map(p => {
              const inhalt = (
                <>
                  {p.art === 'ritual' ? <Haken an={!!p.erledigt} /> : <span className={`zh-art zh-art-${p.art}`} aria-hidden />}
                  {p.uhr && <span className="zh-zeile-uhr">{p.uhr}</span>}
                  <span className="zh-zeile-text">{p.titel}</span>
                  {p.wer && <span className="zh-zeile-neben">{p.wer}</span>}
                </>
              );
              return (
                <li key={p.id} className={p.erledigt ? 'zh-erledigt' : undefined}>
                  {p.art === 'ritual'
                    ? <button type="button" className="zh-zeile" aria-pressed={!!p.erledigt} onClick={() => ritualUm(p.id.slice(2), !p.erledigt)}>{inhalt}</button>
                    : p.href ? <Link href={p.href} className="zh-zeile">{inhalt}</Link> : <div className="zh-zeile">{inhalt}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </Abschnitt>

      <div style={{ display: 'grid', gap: 10 }}>
        {offenEinkauf > 0 && (
          <Link href="/os?raum=zuhause" className="zh-hinweis">
            <span className="zh-art" aria-hidden />
            <span style={{ flex: 1 }}>{offenEinkauf === 1 ? 'Eine Sache' : `${offenEinkauf} Sachen`} auf der Einkaufsliste</span>
            <span aria-hidden>›</span>
          </Link>
        )}
        {d && !dankHeute && (
          <Link href="/os?raum=wir" className="zh-hinweis">
            <span className="zh-art zh-art-ritual" aria-hidden />
            <span style={{ flex: 1 }}>Heute noch Danke sagen?</span>
            <span aria-hidden>›</span>
          </Link>
        )}
      </div>
    </div>
  );
}

// ── Wir ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function RaumWir() {
  const api = useFamilie();
  const d = api.d;
  const partner = d ? d.mitglieder.find(m => m.person !== d.person)?.person ?? null : null;
  return (
    <div className="zh-raum">
      <div>
        <h1 className="zh-titel">Wir</h1>
        <p className="zh-leise" style={{ marginTop: 6 }}>Was euch zwei verbindet — Fragen, Danke, eure Rituale und euer Jahr.</p>
      </div>
      <KonfliktHinweis api={api} zuhause />
      <Link href="/os/familie/chat" className="zh-hinweis"><span className="zh-art" aria-hidden /><span style={{ flex: 1 }}>Euer Chat</span><span aria-hidden>›</span></Link>
      {/* Ziele & Zukunft (29.11., Etappe C) — eigene Komponente, nur diese Zeile hier */}
      <ZukunftEinstieg />
      {!d ? <Leer>Einen Moment …</Leer> : (
        <div className="zh-karten">
          <Tagesfrage api={api} />
          <WertschaetzungTeil api={api} partner={partner} />
          <StressmodusKarte />
          <GuteNachrichten api={api} />
          <WochengespraechKarte />
          <PaarStartKarte />
          <RhythmusKarte />
          <WochenCheckKarte />
          <MonatsCheckKarte />
          <PaarzeitenKarte />
          <RuheKarte api={api} />
          <UnserJahrKarte />
          <ReflexionKarte />
          <FragenTiefeKarte />
        </div>
      )}
      <Link href={WEG.familie('wir')} className="zh-link" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Alles zu Familie & Partnerschaft ›</Link>
    </div>
  );
}

// ── Zuhause ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function RaumZuhause() {
  const api = useFamilie();
  const d = api.d;
  const einkauf = useEinkauf();
  const [neu, setNeu] = useState('');
  const { state } = useTasks();
  const haushalt = useMemo(() => state.tasks
    .filter(t => !t.parentId && istOffen(t) && spaceVonAufgabe(t) === 'privat')
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
    .slice(0, 8), [state.tasks]);
  const woche = d ? wocheVon(d.heute) : [];
  const rituale = d ? d.familie.rituale : [];

  return (
    <div className="zh-raum">
      <div>
        <h1 className="zh-titel">Zuhause</h1>
        <p className="zh-leise" style={{ marginTop: 6 }}>Einkauf, was ansteht und wer was trägt.</p>
      </div>

      <Abschnitt titel="Einkauf" weiter={{ href: WEG.ernaehrung(), text: 'Essen planen ›' }}>
        <form style={{ display: 'flex', gap: 8, marginBottom: 10 }} onSubmit={e => { e.preventDefault(); const t = neu; void einkauf.hinzu(t).then(ok => { if (ok) setNeu(x => (x === t ? '' : x)); }); }}>
          <label htmlFor="zh-einkauf-neu" className="zh-unsichtbar">Auf die Liste</label>
          <input id="zh-einkauf-neu" className="zh-feld" value={neu} onChange={e => setNeu(e.target.value)} placeholder="Was fehlt?" autoComplete="off" enterKeyHint="done" maxLength={200} />
          <button type="submit" className="zh-knopf">Dazu</button>
        </form>
        {einkauf.fehler && <p className="zh-klein" role="alert" style={{ marginBottom: 8, color: '#B23A3A' }}>{einkauf.fehler}</p>}
        {!einkauf.daten ? <Leer>Einen Moment …</Leer> : einkauf.daten.einkauf.length === 0 ? (
          <Leer>Die Liste ist leer — alles da. Was fehlt, schreibt ihr einfach oben hinein.</Leer>
        ) : (
          <ul className="zh-liste">
            {[...einkauf.daten.einkauf].sort((a, b) => Number(!!a.erledigt) - Number(!!b.erledigt)).map(p => (
              <li key={p.id} className={p.erledigt ? 'zh-erledigt' : undefined}>
                <button type="button" className="zh-zeile" aria-pressed={!!p.erledigt} onClick={() => einkauf.umschalten(p)}>
                  <Haken an={!!p.erledigt} />
                  <span className="zh-zeile-text">{p.text}</span>
                  {p.menge && <span className="zh-zeile-neben">{p.menge}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Abschnitt>

      <Abschnitt titel="Rituale der Woche" weiter={{ href: WEG.familie('wir'), text: 'Rituale pflegen ›' }}>
        {!d ? <Leer>Einen Moment …</Leer> : rituale.length === 0 ? (
          <Leer>Noch keine Rituale. Ein gemeinsamer Tee am Abend reicht für den Anfang — <Link href={WEG.familie('wir')} className="zh-link">anlegen ›</Link></Leer>
        ) : (
          <ul className="zh-liste">
            {rituale.map(r => {
              const heuteAn = !!d.familie.ritualtage.find(t => t.datum === d.heute)?.erledigt.includes(r.id);
              return (
                <li key={r.id}>
                  <div className="zh-zeile" style={{ flexWrap: 'wrap' }}>
                    <span className="zh-zeile-text" style={{ flexBasis: '100%' }}>{r.titel}</span>
                    <span className="zh-woche" aria-label="Diese Woche">
                      {woche.map(w => {
                        const an = !!d.familie.ritualtage.find(t => t.datum === w.tag)?.erledigt.includes(r.id);
                        return <span key={w.tag} className="zh-tag" title={w.tag}>{w.kurz}<span className={`zh-tag-punkt${an ? ' zh-an' : ''}`} aria-label={an ? 'gemacht' : 'offen'} /></span>;
                      })}
                    </span>
                    <button type="button" className="zh-pille" aria-pressed={heuteAn} onClick={() => void api.felder({ ritual: { datum: d.heute, id: r.id, an: !heuteAn } })}>
                      {heuteAn ? 'Heute gemacht' : 'Heute'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Abschnitt>

      <Abschnitt titel="Was ansteht" weiter={{ href: '/os/aufgaben?space=privat', text: 'Alle Aufgaben ›' }}>
        {haushalt.length === 0 ? <Leer>Nichts offen im Haushalt. Genießt es.</Leer> : (
          <ul className="zh-liste">
            {haushalt.map(t => (
              <li key={t.id}>
                <Link href={WEG.aufgabe(t.id)} className="zh-zeile">
                  <span className="zh-art" aria-hidden />
                  <span className="zh-zeile-text">{t.title}</span>
                  {t.assignee && t.assignee !== 'both' && <span className="zh-zeile-neben">{api.name(t.assignee)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Abschnitt>

      {d && <WerTraegt api={api} />}
    </div>
  );
}

/** „Wer trägt was“ — die vorhandene Karte der Familie, eingebunden; dazu eine ruhige Liste der Zuhause-Karten je Person. */
function WerTraegt({ api }: { api: FamilieApi }) {
  const d = api.d!;
  const karten = d.familie.karten.filter(k => k.aktiv && k.bereich === 'zuhause');
  const gruppen = new Map<string, string[]>();
  for (const k of karten) {
    const wer = k.inhaber ? api.name(k.inhaber) : 'Noch offen';
    gruppen.set(wer, [...(gruppen.get(wer) ?? []), k.titel]);
  }
  return (
    <Abschnitt titel="Wer trägt was" weiter={{ href: WEG.familie('familie'), text: 'Aufteilen ›' }}>
      {karten.length === 0 ? <Leer>Noch nichts aufgeteilt. Wäsche, Küche, Müll — ihr legt fest, wer was im Blick hat.</Leer> : (
        <ul className="zh-liste">
          {[...gruppen.entries()].map(([wer, titel]) => (
            <li key={wer}><div className="zh-zeile"><span className="zh-zeile-uhr" style={{ width: 'auto', minWidth: 72 }}>{wer}</span><span className="zh-zeile-text">{titel.join(' · ')}</span></div></li>
          ))}
        </ul>
      )}
      <div style={{ marginTop: 16 }}><WerTraegtWas api={api} /></div>
    </Abschnitt>
  );
}

// ── Ich ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ICH: { href: string; titel: string; satz: string }[] = [
  { href: '/os/gesundheit', titel: 'Gesundheit', satz: 'Wie es dir geht — Schlaf, Erholung, Morgen-Check.' },
  { href: WEG.energie(), titel: 'Körper', satz: 'Dein eigenes Profil — sieht nur du.' },
  { href: '/os/sport', titel: 'Sport', satz: 'Plan, Läufe, Training.' },
  { href: '/os/journal', titel: 'Journal', satz: 'Gedanken des Tages.' },
  { href: '/os/ritual', titel: 'Tagesstart & Tagesende', satz: 'Dein Morgen und dein Abend.' },
  { href: '/os/konto', titel: 'Konto', satz: 'Name, Anmeldung, Sicherheit.' },
];
function RaumIch() {
  return (
    <div className="zh-raum">
      <div>
        <h1 className="zh-titel">Ich</h1>
        <p className="zh-leise" style={{ marginTop: 6 }}>Was nur dir gehört. Andere sehen es nur, wenn du es teilst.</p>
      </div>
      <ul className="zh-liste">
        {ICH.map(e => (
          <li key={e.href}>
            <Link href={e.href} className="zh-zeile">
              <span className="zh-zeile-text"><span style={{ display: 'block', fontWeight: 500 }}>{e.titel}</span><span className="zh-zeile-neben">{e.satz}</span></span>
              <span aria-hidden>›</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
