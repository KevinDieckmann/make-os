'use client';

// ─── Markttraktion · Überblick ──────────────────────────────────────────────
// Oben „Für dich“ und „Zuletzt im Team“, dann neue Leads ohne Schritt, BEAN, Übergaben und was jetzt zu tun ist.
// Der Traktions-Index (26.09.) steht mit allen Details unter „Auswertung“ (`TraktionsIndex` unten, components/os/crm/Auswertung.tsx) und seit 24.10.
// (Kevin) zusätzlich als kompakte Kennzahl OBEN im Überblick (`TraktionKurz`: Ring, Status, „vorläufig“, die drei Welten; ein Klick führt über
// `WEG.auswertung()` in die Auswertung). Derselbe Kern wie Business- und Privat-Index — Sales 50 % · Marketing 40 % · Event 10 % (KEMARIS-Konzept,
// geometrisches Mittel), dazu die Grundlage, die nicht zählt; in der Auswertung jede Kennzahl mit Ampel, den Punkten dahinter und Fenster mit
// Formel, Schwellen, Verlauf, in jeder Welt ihr Head, dazwischen das Wochen-Scoreboard. Überblick und Auswertung lesen /api/crm/traktion über
// `useTraktion` — EIN Abruf, eine Form, keine zweite Rechnung.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Liste, Zeile, Leer, Chip, Punkt, Ring, LEUCHT, FlussKarte } from '../ui';
import type { FlussReihe } from '@/lib/fluss/modell';
import { Flaeche, Kachel } from '../flaeche/Flaeche';
import { useAbgleich } from '@/hooks/useAbgleich';
import type { Befund } from '@/lib/crm/befunde';
import type { Traktion, Uebergabe, Welt } from '@/lib/crm/traktion';
import type { FuerDich, TeamEreignis } from '@/lib/crm/team';
import { verantwortlich, nameVon } from '@/lib/crm/team';
import { indexStatus, type IndexErgebnis, type SaeulenStand } from '@/lib/kennzahlen/kern';
import type { IndexVerlauf } from '@/lib/kennzahlen/speicher';
import { IndexAnsicht } from '../kennzahlen/IndexAnsicht';
import { scoreFarbe } from '../business/teile';
import { WEG } from '@/lib/wege';
import { Person } from './team';
import { Scoreboard } from './Scoreboard';
import type { CrmApi } from './daten';
import { BeanVerteilungKarte, useOffeneAngebote } from './bean-teile';
import { beanVerteilung } from '@/lib/crm/bean';
import { datum } from './daten';
import { neueOhneSchritt } from '@/lib/crm/person-anlegen';
import { anzeigename } from '@/lib/make-one/crm';
import { MARKE_EVENTS } from '@/lib/crm/marke';
import { leadsFilterSetzen } from './Leads';
import type { LeadFilter } from '@/lib/crm/leads';

/** Farbe je Welt — dieselbe in der Leiste, im Überblick und an den Übergaben. */
export const WELT_FARBE: Record<Welt, string> = { sales: LEUCHT.business, marketing: LEUCHT.puls, event: LEUCHT.beziehung };
const WELT_LABEL: Record<Welt, string> = { sales: 'Sales', marketing: 'Marketing', event: 'Event' };
const INDEX_FARBE: Record<string, string> = { ...WELT_FARBE, grundlage: C.inkLeise };
const STATUS = { ruhig: LEUCHT.gut, beobachten: LEUCHT.achtung, handeln: LEUCHT.kritisch } as const;
/** Wohin ein Befund gehört — für die Farbe am Rand. */
const BEFUND_WELT: Record<Befund['bereich'], Welt | null> = { heute: 'sales', followup: 'sales', pipeline: 'sales', kunden: 'sales', marketing: 'marketing', events: 'event', kontakte: null, firmen: null, stammdaten: null };
const PRIO = { 1: LEUCHT.kritisch, 2: LEUCHT.achtung, 3: LEUCHT.puls, 4: C.inkDim, 5: C.inkLeise } as const;

interface HeadKurz { id: Welt; name: string; verantwortlich: string; offen: number; status: 'ruhig' | 'beobachten' | 'handeln' | null; zeit: string | null; zusammenfassung: string | null }
/** Die Antwort von /api/crm/traktion — Überblick und Auswertung lesen dieselbe Form. */
export interface TraktionDaten { heute: string; ich: string; fuerDich: FuerDich[]; fluss?: FlussReihe; teamFeed: TeamEreignis[]; traktion: Traktion; index: IndexErgebnis; indexVerlauf: IndexVerlauf; uebergaben: Uebergabe[]; befunde: Befund[]; heads: HeadKurz[]; bestand: Record<string, number>;
  /** Brevo (13.11., Paket B): nur gesetzt, wenn Brevo das CRM führt — Stand des Abgleichs und offene Maßnahmen je Kennzahl (nur Zahlen). */
  crmQuelle?: 'make' | 'brevo'; brevo?: { letzterErfolg: string | null; zustand: string; tage: number; link: string; massnahmen?: Record<string, number> } }
type Daten = TraktionDaten;

const leise = { background: 'none', border: 'none', color: C.inkLeise, cursor: 'pointer', fontSize: TYP.bedien, padding: 0 } as const;

/** /api/crm/traktion laden (und jede Minute abgleichen) — EIN Weg für Überblick und Auswertung. */
export function useTraktion() {
  const [d, setD] = useState<Daten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = useCallback(() => fetch('/api/crm/traktion', { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`Antwort ${r.status}`)))).then(x => { if (x.ok) { setD(x); setFehler(null); } else setFehler(x.fehler ?? 'Überblick nicht ladbar.'); }).catch(e => setFehler(e instanceof Error ? e.message : 'Nicht erreichbar.')), []);
  useEffect(() => { void laden(); }, [laden]);
  useAbgleich(laden, { alle: 60_000 });
  return { d, fehler, laden };
}

export function Ueberblick({ api, zuBereich }: { api: CrmApi; zuBereich: (b: string, a?: string, k?: string) => void }) {
  const router = useRouter();
  // 6.7 (08.10.): Ziele außerhalb der Markttraktion (Mandate) tragen `href` — sonst der Bereich der Markttraktion.
  // `filter` (14.10., B5): der Sprung in die Leads-Liste öffnet den Filter, nach dem die Zahl gezählt hat (dieselbe Regel `passtLeadFilter`).
  // `wer` (16.10., B11): „Für dich“ zählt die eigenen — die Liste öffnet dann auf „Meins“ und zeigt dieselbe Zahl.
  const geh = (z: { s: string; a?: string; k?: string; href?: string; filter?: LeadFilter; wer?: 'ich' }) => { if (z.filter) leadsFilterSetzen(z.filter, z.wer); return z.href ? router.push(z.href) : zuBereich(z.s, z.a, z.k); };
  const { d, fehler, laden } = useTraktion();
  const [alle, setAlle] = useState(false);
  // BEAN-Verteilung (28.09., H4): über die ganze Kartei, mit den offenen Angeboten der Dateiablage.
  const angebote = useOffeneAngebote();
  const bean = useMemo(() => (api.kontakte ? beanVerteilung(api.kontakte, api.crm?.stand, { angebote }) : null), [api.kontakte, api.crm, angebote]);
  // 1.12 (09.10.): neu angelegte Personen ohne nächsten Schritt — sonst fallen sie durch „Für dich“ (kein Follow-up, kein Schritt).
  const ohneSchritt = useMemo(() => (api.kontakte && api.crm ? neueOhneSchritt(api.kontakte, api.crm.stand, api.crm.heute) : []), [api.kontakte, api.crm]);
  if (!d) return <Karte i={0}>{fehler || api.fehler ? <div style={{ fontSize: TYP.bedien, color: LEUCHT.kritisch, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><span>Überblick konnte nicht geladen werden: {fehler ?? api.fehler}</span><button onClick={() => void laden()} style={{ background: 'rgba(255,255,255,.06)', border: 'none', borderRadius: 8, padding: '5px 10px', color: C.ink, cursor: 'pointer' }}>Noch einmal</button></div> : <Leer>Lädt …</Leer>}</Karte>;
  const befunde = alle ? d.befunde : d.befunde.slice(0, 5);
  const zeit = (iso: string) => { const tg = iso.slice(0, 10); return tg === d.heute ? iso.slice(11, 16) : datum(tg, d.heute); };
  return (
    <>
      <Flaeche seite="markttraktion-ueberblick">
          {/* Der Traktions-Index als kompakte Kennzahl (24.10.): dieselbe Antwort wie die Auswertung, ein Klick führt dorthin. */}
          <Kachel id="traktion-kurz" titel="Traktions-Index" breite={6}>
            <TraktionKurz d={d} />
          </Kachel>
          <Kachel id="fuer-dich" titel="Für dich" breite={3}>
          {/* Überblick „Für dich“ (04.10. abends, Muster für jeden Bereich): Umsatz der letzten 3 Monate → heute → Pipeline × Wahrscheinlichkeit
              (FlussKarte, Reihe serverseitig aus /api/crm/traktion), darunter die priorisierten Zeilen aus dem Team-Modell. */}
          <FlussKarte i={0} fluss={d.fluss ?? null} rechts={<Person id={d.ich} name />} farbe={LEUCHT.gut}>
            {!d.fuerDich.length ? <Leer>Bei dir liegt gerade nichts Fälliges — Zeit für die Power Hour oder einen Beitrag.</Leer> : (
              <Liste>
                {d.fuerDich.map(f => (
                  <Zeile key={f.id} onClick={() => geh(f.ziel)} links={<Punkt farbe={WELT_FARBE[f.welt]} />}
                    titel={<span style={{ whiteSpace: 'normal' }}>{f.titel}</span>} unter={<span style={{ whiteSpace: 'normal' }}>{WELT_LABEL[f.welt]} · {f.text}</span>}
                    rechts={<Chip farbe={WELT_FARBE[f.welt]}>{f.anzahl}</Chip>} />
                ))}
              </Liste>
            )}
          </FlussKarte>
          </Kachel>
          <Kachel id="team" titel="Zuletzt im Team" breite={3}>
          <Karte i={1}>
            <Ueberschrift rechts={<span>14 Tage</span>}>Zuletzt im Team</Ueberschrift>
            {!d.teamFeed.length ? <Leer>Noch nichts festgehalten. Was ihr notiert, übergebt und bearbeitet, steht hier.</Leer> : (
              <Liste>
                {d.teamFeed.slice(0, 7).map((e, i) => (
                  <Zeile key={i} onClick={() => geh(e.ziel)} links={<Person id={e.person} />}
                    titel={<span style={{ whiteSpace: 'normal', fontSize: TYP.bedien }}>{e.text}</span>}
                    unter={`${nameVon(e.person)} · ${zeit(e.zeit)}`} />
                ))}
              </Liste>
            )}
          </Karte>
          </Kachel>

      {ohneSchritt.length > 0 && (
        <Kachel id="neu-ohne-schritt" titel="Neue Leads ohne Schritt" breite={6}>
          <Karte i={1} akzent={LEUCHT.achtung}>
            <Ueberschrift farbe={LEUCHT.achtung} rechts={<span>{ohneSchritt.length}</span>}>Neue Leads ohne nächsten Schritt</Ueberschrift>
            <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginBottom: 8 }}>In den letzten 14 Tagen angelegt, ohne Schritt, Follow-up oder Deal — einen Schritt setzen, sonst gehen sie unter.</div>
            <Liste>
              {ohneSchritt.slice(0, 8).map(k => (
                <Zeile key={k.id} onClick={() => zuBereich('kontakte', 'akte', k.id)} links={<Person id={k.besitzer ?? verantwortlich('sales')} groesse={18} />}
                  titel={anzeigename(k)} unter={[k.firma, k.importiertAm ? `angelegt ${datum(k.importiertAm, d.heute)}` : ''].filter(Boolean).join(' · ')} rechts={<Chip farbe={LEUCHT.achtung}>Schritt setzen</Chip>} />
              ))}
            </Liste>
          </Karte>
        </Kachel>
      )}
      <Kachel id="bean" titel="Kundengruppen · BEAN" breite={6}>
        {bean ? <BeanVerteilungKarte je={bean.je} vonHand={bean.vonHand} i={1} /> : <Karte i={1}><Leer>Kartei lädt …</Leer></Karte>}
      </Kachel>

          <Kachel id="uebergaben" titel="Übergaben" breite={3}>
          <Karte i={8}>
            <Ueberschrift rechts={<span>was eine Welt der anderen hinlegt</span>}>Übergaben</Ueberschrift>
            {!d.uebergaben.length ? <Leer>Nichts liegt zwischen den Welten — alles ist übergeben.</Leer> : (
              <Liste>
                {d.uebergaben.map(u => (
                  <Zeile key={u.id} onClick={() => zuBereich(u.ziel.s, u.ziel.a)}
                    links={<span aria-label={`${WELT_LABEL[u.von]} an ${WELT_LABEL[u.an]}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: C.inkLeise }}><Punkt farbe={WELT_FARBE[u.von]} groesse={7} />→<Punkt farbe={WELT_FARBE[u.an]} groesse={7} /></span>}
                    titel={<span style={{ whiteSpace: 'normal' }}>{u.titel}</span>}
                    unter={<span style={{ whiteSpace: 'normal' }}>{WELT_LABEL[u.von]} → {WELT_LABEL[u.an]} · {u.text}</span>}
                    rechts={<Chip farbe={WELT_FARBE[u.an]}>{u.anzahl}</Chip>} />
                ))}
              </Liste>
            )}
          </Karte>
          </Kachel>
          <Kachel id="befunde" titel="Was jetzt zu tun ist" breite={3}>
          <Karte i={9}>
            <Ueberschrift rechts={d.befunde.length ? <span>{d.befunde.length}</span> : undefined}>Was jetzt zu tun ist</Ueberschrift>
            {!d.befunde.length ? <Leer>Nichts Rotes — alles im Rahmen.</Leer> : (
              <Liste>
                {befunde.map((b, i) => {
                  // Runden aus der Kartei, die in Sales wirken (Qualifizierung), zählen zu Sales.
                  const w = b.ansicht === 'runde-chancen' ? 'sales' : BEFUND_WELT[b.bereich];
                  return <Zeile key={i} onClick={() => geh({ s: b.bereich, a: b.ansicht, href: b.href })} links={<Punkt farbe={PRIO[b.prio]} />}
                    titel={<span style={{ whiteSpace: 'normal' }}>{b.titel}</span>} unter={<span style={{ whiteSpace: 'normal' }}>{b.grund}</span>}
                    rechts={<span style={{ fontSize: 12, color: w ? WELT_FARBE[w] : C.inkLeise, whiteSpace: 'nowrap' }}>{w ? WELT_LABEL[w] : 'Grundlage'} ›</span>} />;
                })}
              </Liste>
            )}
            {d.befunde.length > 5 && <button onClick={() => setAlle(!alle)} style={{ marginTop: 6, ...leise }}>{alle ? 'weniger' : `alle ${d.befunde.length}`}</button>}
          </Karte>
          </Kachel>
      </Flaeche>
    </>
  );
}

/**
 * Der Traktions-Index als kompakte Kennzahl im Überblick (24.10., Kevin: „auch oben im Überblick“): Ring mit Zahl und Ampelfarbe, Status
 * (dasselbe Wort wie überall — `indexStatus`), „vorläufig“, wenn Welten noch ohne Messung sind, und die drei Welten mit ihrem Wert. Ring und
 * Link führen in die Auswertung (`WEG.auswertung()`), dort stehen Säulen, Kennzahlen und Verlauf. Gerechnet wird nichts: `d.index` und
 * `d.traktion` sind die Antwort von /api/crm/traktion (`traktionsIndex`/`alsTraktion` — EINE Zahl, auch im Business-Index).
 */
export function TraktionKurz({ d, i = 0 }: { d: Pick<TraktionDaten, 'index' | 'traktion'>; i?: number }) {
  const pi = d.index;
  const farbe = scoreFarbe(pi.index);
  const status = indexStatus(pi);
  const vorlaeufig = d.traktion.vorlaeufig && !status.vorlaeufig;
  const href = WEG.auswertung();
  return (
    <Karte i={i} akzent={farbe}>
      <div data-traktion-kurz="" style={{ display: 'flex', gap: 'clamp(14px, 3vw, 28px)', alignItems: 'center', flexWrap: 'wrap' }}>
        <Ring groesse="klein" wert={pi.index != null ? String(pi.index) : undefined} anteil={pi.index != null ? pi.index / 100 : undefined} farbe={farbe}
          label="Traktion" href={href} hinweis="Traktions-Index in der Auswertung öffnen" />
        <div style={{ flex: '1 1 260px', minWidth: 0, display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: TYP.body, fontWeight: 700, color: C.ink }}>Traktions-Index</span>
            <Chip farbe={farbe}>{status.titel}</Chip>
            {vorlaeufig && <Chip farbe={LEUCHT.achtung}>vorläufig</Chip>}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {d.traktion.welten.map(w => (
              <Chip key={w.id} farbe={w.score != null ? WELT_FARBE[w.id] : C.inkLeise}>{w.label} {w.score ?? '—'}</Chip>
            ))}
          </div>
          <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.45 }}>{d.traktion.hinweis}</div>
          <Link href={href} style={{ fontSize: TYP.bedien, color: C.inkLeise, textDecoration: 'none', width: 'fit-content' }}>Auswertung öffnen ›</Link>
        </div>
      </div>
    </Karte>
  );
}

/**
 * Der Traktions-Index mit dem Wochen-Scoreboard dazwischen (seit 22.10. unter „Auswertung“; vorher im Überblick). Oben in jeder Welt, wer sie
 * verantwortet und was ihr Head zuletzt gesagt hat; in der Grundlage der Bestand mit Wegen in die Listen.
 */
export function TraktionsIndex({ api, d, laden, zuBereich, i0 = 2 }: { api: CrmApi; d: TraktionDaten; laden: () => unknown; zuBereich: (b: string, a?: string, k?: string) => void; i0?: number }) {
  const zahl = (n: number, wort: string, href: string) => <Link href={href} style={{ color: C.inkDim, textDecoration: 'none', borderBottom: '1px dotted rgba(255,255,255,.25)' }}>{n} {wort}</Link>;

  /** Oben in jeder Welt-Karte: wer sie verantwortet und was ihr Head zuletzt gesagt hat; in der Grundlage der Bestand. */
  const saeuleKopf = (s: SaeulenStand) => {
    if (s.id === 'grundlage') {
      const b = d.bestand;
      return (
        <div style={{ fontSize: TYP.bedien, color: C.inkDim, marginBottom: 12, display: 'flex', gap: '4px 10px', flexWrap: 'wrap' }}>
          {zahl(b.kontakte, 'Kontakte', WEG.kontakt())} · {zahl(b.firmen, 'Firmen', WEG.firma())} · {zahl(b.chancen, 'Deals', WEG.deals())} · {zahl(b.mandate, 'Mandate', WEG.mandat())} · {zahl(b.events, `${MARKE_EVENTS}-Abende`, WEG.event())} · {zahl(b.besuche ?? 0, 'besuchte Events', WEG.besuch())} · {zahl(b.kampagnen, 'Kampagnen', WEG.kampagne())}
          <button onClick={() => zuBereich('stammdaten')} style={leise}>Stammdaten ›</button>
        </div>
      );
    }
    const w = s.id as Welt;
    const h = d.heads.find(x => x.id === w);
    const v = verantwortlich(w);
    return (
      <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: TYP.bedien, color: C.inkDim, flexWrap: 'wrap' }}>
          <Person id={v} groesse={18} /> verantwortet {nameVon(v)}{v === d.ich ? ' · dein Bereich' : ''}
          <button onClick={() => zuBereich(w === 'sales' ? 'deals' : w)} style={{ ...leise, marginLeft: 'auto' }}>{WELT_LABEL[w]} öffnen ›</button>
        </div>
        <div style={{ display: 'grid', gap: 4, padding: '10px 12px', borderRadius: 12, background: 'rgba(199,125,255,.06)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Punkt farbe={LEUCHT.agenten} groesse={7} />
            <span style={{ fontSize: TYP.bedien, fontWeight: 600 }}>{h?.name ?? 'Head'}</span>
            {h?.status && <Chip farbe={STATUS[h.status]}>{h.status}</Chip>}
            {!!h?.offen && <Link href="/os/stapel" style={{ textDecoration: 'none' }}><Chip farbe={LEUCHT.agenten}>{h.offen} zur Freigabe</Chip></Link>}
          </div>
          <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {/* Leerzustand mit dem Weg dahin (15.10., Abnahme 2 C5): der Head läuft im Bereich seiner Welt. */}
            {h?.zusammenfassung ?? <>Noch kein Lauf — der Head liest Kartei und Bestand und legt Vorschläge zur Freigabe vor. <button onClick={() => zuBereich(w === 'sales' ? 'deals' : w)} style={leise}>Unter {WELT_LABEL[w]} starten ›</button></>}
          </div>
          {h?.zeit && <div style={{ fontSize: 12, color: C.inkLeise }}>{datum(h.zeit, d.heute)}</div>}
        </div>
      </div>
    );
  };
  return (
    <IndexAnsicht d={{ pi: d.index, ...d.indexVerlauf }} name="Traktion" chip="Traktions-Index" farben={INDEX_FARBE} scope="markttraktion" i0={i0} fadenLinie
      chips={d.traktion.vorlaeufig ? <Chip farbe={LEUCHT.achtung}>vorläufig</Chip> : undefined}
      schwelleSenden={schwelle => fetch('/api/crm/traktion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schwelle }) }).then(r => r.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung.' }))}
      onGespeichert={() => void laden()} saeuleKopf={saeuleKopf} zwischen={<Scoreboard api={api} />}
      hinweis={<>{d.traktion.hinweis}. Die fünf Säulen des Markttraktion-Konzepts (Sichtbarkeit, Marketing, Vertrieb, Events, Conversions) liegen in den drei Welten. Punkte je Kennzahl: an der roten Schwelle 20, an der grünen 100, dazwischen linear; gesamt als gewichtetes geometrisches Mittel — ein Ungleichgewicht zwischen den Welten kostet mehr als ein Durchschnitt. Dieselbe Zahl steht als „Traktions-Score“ im Business-Index.</>} />
  );
}
