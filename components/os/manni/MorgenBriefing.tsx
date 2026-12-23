'use client';

// ─── Vision Control › Morgen-Briefing über der Welt (18.12., Paket B1; Entwurf prototype/vision-control › Kapitel des Briefings) ─────────────
// Beim ersten Öffnen am Tag (je Person auf dem Server gemerkt) läuft in der Ruhe von Vision Control das Briefing in Kapiteln: Börse · Deutschland ·
// Weltlage · USA · Innovation & Tech — die Erde dreht zum Ort der Meldung (über `weltFokus`, gezeichnet nur von der Hülle), der Ort pulsiert,
// ruhige Bögen verbinden die Orte. Im Business steht DAVOR „Dein Tag“ aus dem vorhandenen Tages-Briefing (/api/heute/briefing) — seit 19.12.
// als erstes Kapitel (erst die eigene Lage, dann die Welt; Reihenfolge rein in `briefingFolge`) und ohne Weiterblättern von selbst.
// Kapitel-Leiste zum Springen, „Weiter“, „Überspringen“; jederzeit wieder über den Knopf „Briefing“. Die Meldungen sind fremder Text: nur
// angezeigt, jede öffnet ihre Quelle. Ohne Meldungen ein ehrlicher Leerzustand — nie erfundene Nachrichten.
//   · „Weniger Bewegung“: kein Weiterblättern von selbst, die Erde springt (Motor), keine Einblendung.
//   · Handy: die Kapitel als Karten untereinander, die Erde bleibt gedimmt im Hintergrund.
// Liest nur: GET /api/manni/welt-briefing (ETag), GET /api/heute/briefing. Schreibt nur: POST gesehen (am Ende/Überspringen), holen (Klick), quellen (Inhaber).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Knopf, Erklaert, useMedien } from '../ui';
import { KiMarke } from '../KiMarke';
import { useRuhig } from '../kugel/Kugel';
import { weltFokus } from './welt-fokus';
import { stadtBlickOeffnen, useStaedte, BRIEFING_STARTEN, type StadtMitBildern } from './stadt-blick';
import { bildAdresse, faktDesTages, type StadtOrt } from '@/lib/welt/staedte';
import { localDay } from '@/lib/zeit';
import { BEDEUTUNG_FARBE, FARBE, VISION } from '@/lib/make-one/design';
import { BRIEFING_KOPF, KAPITEL, briefingFolge, kapitelKopf, kapitelWelt, type Kapitel, type KapitelId, type Quelle } from '@/lib/welt-briefing/kapitel';
import type { MissionModus } from '@/lib/manni/modus';

interface Antwort {
  ok: boolean; kapitel: Kapitel[]; geholt: string | null; quellen: Quelle[]; eigeneQuellen: boolean; fehler: { quelle: string; grund: string }[];
  gesehenHeute: boolean; darfHolen: boolean; inhaber: boolean; ki?: unknown;
}
type Schritt = { art: 'welt'; k: Kapitel } | { art: 'leer' } | { art: 'tag' } | { art: 'stadt'; stadt: StadtMitBildern; ort: StadtOrt; fakt: string };

/** Wie lange ein Kapitel steht, bevor es von selbst weitergeht (nicht bei „weniger Bewegung“). */
export const KAPITEL_MS = 11_000;

const uhrzeit = (iso: string | null) => (iso ? new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).format(new Date(iso)) : '');
const tagUndZeit = (iso: string | null) => (iso ? new Intl.DateTimeFormat('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).format(new Date(iso)) : '');

export function MorgenBriefing({ modus, beiLauf }: { modus: MissionModus; beiLauf?: (laeuft: boolean) => void }) {
  const handy = useMedien('(max-width: 720px)');
  const ruhig = useRuhig();
  const [daten, setDaten] = useState<Antwort | null | undefined>(undefined);
  const [tag, setTag] = useState<string[] | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [stelle, setStelle] = useState(0);
  const autoGestartet = useRef(false);

  const laden = useCallback(async () => {
    const r = await fetch(`/api/manni/welt-briefing?space=${modus}`).then(x => (x.ok ? x.json() as Promise<Antwort> : null)).catch(() => null);
    setDaten(r);
    return r;
  }, [modus]);

  useEffect(() => { autoGestartet.current = false; setLaeuft(false); void laden(); }, [laden]);
  // „Starte das Briefing“ im Gespräch (19.12.): das Dock meldet es über ein Ereignis.
  useEffect(() => {
    const an = () => { setStelle(0); setLaeuft(true); };
    window.addEventListener(BRIEFING_STARTEN, an);
    return () => window.removeEventListener(BRIEFING_STARTEN, an);
  }, []);
  useEffect(() => {
    if (modus !== 'business') { setTag(null); return; }
    void fetch('/api/heute/briefing?space=business').then(x => (x.ok ? x.json() : null)).then(d => setTag(Array.isArray(d?.saetze) ? d.saetze as string[] : null)).catch(() => setTag(null));
  }, [modus]);

  const staedte = useStaedte();
  // Ein Ort der Stadt mit einem Fakt des Tages (19.12., Stadt-Blick) — nur, wenn ihre Luftbilder auf dieser Instanz liegen.
  const stadtSchritt: Schritt | null = useMemo(() => {
    const st = staedte[0];
    const f = st ? faktDesTages(st, localDay()) : null;
    return st && f ? { art: 'stadt', stadt: st, ort: f.ort, fakt: f.fakt } : null;
  }, [staedte]);
  const schritte: Schritt[] = useMemo(() => {
    const welt: Schritt[] = (daten?.kapitel ?? []).map(k => ({ art: 'welt' as const, k }));
    return briefingFolge<Schritt>(modus, { tag: { art: 'tag' }, welt, leer: { art: 'leer' }, stadt: stadtSchritt });
  }, [daten, modus, stadtSchritt]);

  // Einmal am Tag von selbst — nur wenn der Server sagt, dass es heute noch nicht lief.
  useEffect(() => {
    if (!daten || autoGestartet.current) return;
    autoGestartet.current = true;
    if (!daten.gesehenHeute) { setStelle(0); setLaeuft(true); }
  }, [daten]);

  useEffect(() => { beiLauf?.(laeuft); }, [laeuft, beiLauf]);

  const beenden = useCallback(() => {
    setLaeuft(false);
    weltFokus(null);
    void fetch('/api/manni/welt-briefing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'gesehen' }) }).catch(() => undefined);
  }, []);
  const weiter = useCallback(() => setStelle(s => { if (s + 1 >= schritte.length) { beenden(); return s; } return s + 1; }), [schritte.length, beenden]);

  // Erde: je Kapitel zum Ort drehen; „Dein Tag“ und Leerzustand → zurück in die Ruhe.
  const jetzt = laeuft ? schritte[Math.min(stelle, schritte.length - 1)] : undefined;
  useEffect(() => {
    if (!laeuft || handy) { weltFokus(null); return; }
    if (jetzt?.art === 'welt') {
      const w = kapitelWelt(jetzt.k);
      weltFokus({ mitte: w.mitte, weite: w.weite, orte: w.orte, boegen: w.boegen });
    } else if (jetzt?.art === 'stadt') {
      weltFokus({ mitte: [jetzt.ort.lat, jetzt.ort.lon], weite: 4, orte: [{ id: jetzt.ort.id, lat: jetzt.ort.lat, lon: jetzt.ort.lon, ton: 'ruhig', puls: true }], boegen: [] });
    } else weltFokus(null);
  }, [laeuft, handy, jetzt]);
  useEffect(() => () => weltFokus(null), []);

  // Von selbst weiter (nicht bei „weniger Bewegung“, nicht am Handy, nicht im letzten Schritt) — und nie von „Dein Tag“ weg: die eigene Lage
  // bleibt stehen, bis man selbst weitergeht.
  const aufDeinTag = jetzt?.art === 'tag';
  useEffect(() => {
    if (!laeuft || ruhig || handy || stelle >= schritte.length - 1 || aufDeinTag) return;
    const t = window.setTimeout(weiter, KAPITEL_MS);
    return () => window.clearTimeout(t);
  }, [laeuft, ruhig, handy, stelle, schritte.length, weiter, aufDeinTag]);

  // Tastatur: → weiter, ← zurück, Esc überspringen.
  useEffect(() => {
    if (!laeuft) return;
    const taste = (e: KeyboardEvent) => {
      const ziel = e.target as HTMLElement | null;
      if (ziel && (ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA' || ziel.isContentEditable)) return;
      if (e.key === 'ArrowRight') weiter();
      else if (e.key === 'ArrowLeft') setStelle(s => Math.max(0, s - 1));
      else if (e.key === 'Escape') beenden();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [laeuft, weiter, beenden]);

  if (daten === undefined) return null;
  if (!laeuft) {
    return (
      <div style={{ marginTop: 14 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Knopf leise onClick={() => { setStelle(0); setLaeuft(true); }} ariaLabel="Morgen-Briefing starten">◐ Briefing</Knopf>
        {stadtSchritt?.art === 'stadt' && <Knopf leise onClick={() => stadtBlickOeffnen({ stadt: stadtSchritt.stadt.id })} ariaLabel={`In ${stadtSchritt.stadt.name} hineinsehen`}>◎ {stadtSchritt.stadt.name}</Knopf>}
      </div>
      </div>
    );
  }

  const akzent = VISION[modus].akzent;
  const leiste = (
    // Grafik 19.12.: Fortschritt als EINE Reihe schmaler Abschnitte (wie Stories) statt Reitern, die in zwei Zeilen umbrachen — der Name des
    // Kapitels steht ohnehin groß darunter (Kopfzeile „Börse · Frankfurt“). Jeder Abschnitt bleibt ein 44 px hohes Ziel mit Namen für Vorleser.
    <nav aria-label="Kapitel des Briefings" style={{ display: 'flex', gap: 6 }}>
      {schritte.map((s, i) => {
        const name = s.art === 'welt' ? s.k.titel : s.art === 'tag' ? 'Dein Tag' : s.art === 'stadt' ? s.stadt.name : 'Welt';
        const an = i === stelle;
        return (
          <button key={`${s.art}-${i}`} type="button" onClick={() => setStelle(i)} aria-current={an ? 'step' : undefined}
            aria-label={`Kapitel ${i + 1} von ${schritte.length}: ${name}`} title={name}
            style={{ flex: 1, minWidth: 0, minHeight: 44, padding: 0, background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
            <span aria-hidden style={{ display: 'block', width: '100%', height: an ? 4 : 3, borderRadius: 2, transition: 'background .35s ease, height .2s ease',
              background: an ? akzent : i < stelle ? `${akzent}80` : VISION.linie, boxShadow: an ? `0 0 12px ${akzent}66` : 'none' }} />
          </button>
        );
      })}
    </nav>
  );

  const fuss = <BriefingFuss daten={daten} neuLaden={laden} />;
  const knoepfe = (
    <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
      <Knopf haupt onClick={weiter}>{stelle >= schritte.length - 1 ? 'Fertig' : 'Weiter'}</Knopf>
      {stelle < schritte.length - 1 && <Knopf leise onClick={beenden}>Überspringen</Knopf>}
    </div>
  );

  // Handy: alle Kapitel als Karten untereinander.
  if (handy) {
    return (
      <section aria-label="Morgen-Briefing" style={{ width: '100%', textAlign: 'left', display: 'grid', gap: 12 }}>
        <Kopf modus={modus} geholt={daten?.geholt ?? null} />
        {schritte.map((s, i) => <div key={i} style={{ padding: 16, borderRadius: 16, background: VISION[modus].glas, border: `1px solid ${VISION.rand}` }}><Inhalt s={s} tag={tag} modus={modus} ruhig /></div>)}
        <div><Knopf haupt voll onClick={beenden}>Fertig</Knopf></div>
        {fuss}
      </section>
    );
  }

  return (
    <section aria-label="Morgen-Briefing" aria-live="polite" style={{ alignSelf: 'flex-start', width: 'min(600px, 48%)', textAlign: 'left', display: 'grid', gap: 10, padding: '22px 26px', borderRadius: 22, background: `linear-gradient(160deg, ${VISION.lese.oben}, ${VISION.lese.unten})`, border: `1px solid ${VISION.rand}`, backdropFilter: 'blur(14px) saturate(1.1)', WebkitBackdropFilter: 'blur(14px) saturate(1.1)', boxShadow: `0 20px 60px ${VISION.schatten}` }}>
      <Kopf modus={modus} geholt={daten?.geholt ?? null} />
      {leiste}
      {jetzt && <div key={stelle} className={ruhig ? undefined : 'briefing-ein'}><Inhalt s={jetzt} tag={tag} modus={modus} ruhig={ruhig} /></div>}
      {knoepfe}
      {fuss}
      {!ruhig && <style>{'@keyframes briefingEin{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}.briefing-ein{animation:briefingEin .6s cubic-bezier(.2,.7,.2,1) both}'}</style>}
    </section>
  );
}

function Kopf({ modus, geholt }: { modus: MissionModus; geholt: string | null }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 0 }}>
      <Erklaert erklaerung="manni.weltBriefing" name="Morgen-Briefing">
        <span style={{ fontSize: 12, letterSpacing: '.14em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: VISION[modus].akzent }}>{BRIEFING_KOPF[modus]}</span>
      </Erklaert>
      {/* 23.12.: Der Zeitpunkt gilt nur für die Weltlage (Meldungen geholt), nicht für „Dein Tag“ — der kommt immer frisch. Älter als ein Tag → sichtbar „älter“. */}
      {geholt && <span style={{ fontSize: 12, color: FARBE.inkLeise, whiteSpace: 'nowrap' }}>Weltlage {weltStandText(geholt)}</span>}
    </div>
  );
}

function Inhalt({ s, tag, modus, ruhig }: { s: Schritt; tag: string[] | null; modus: MissionModus; ruhig: boolean }) {
  void ruhig;
  if (s.art === 'leer') {
    return (
      <div>
        <h2 style={{ fontSize: 30, fontWeight: 300, margin: '6px 0 8px', color: FARBE.ink }}>Noch keine Meldungen.</h2>
        <p style={{ fontSize: 15, lineHeight: 1.55, color: FARBE.inkDim, margin: 0 }}>Die Nachrichten holt der Morgenlauf aus den eingestellten Quellen. Sind sie nicht erreichbar, steht hier nichts — Manni erfindet keine Meldungen.</p>
      </div>
    );
  }
  if (s.art === 'stadt') return <StadtFakt s={s} modus={modus} />;
  if (s.art === 'tag') {
    return (
      <div>
        <div style={{ fontSize: 13, letterSpacing: '.2em', textTransform: 'uppercase', color: VISION[modus].akzent }}>Dein Tag</div>
        <h2 style={{ fontSize: 34, fontWeight: 300, letterSpacing: '-.02em', margin: '10px 0 12px', color: FARBE.ink }}>Zuerst zu uns.</h2>
        {tag?.length ? tag.map((t, i) => <Punkt key={i} farbe={VISION[modus].akzent}>{t}</Punkt>) : <p style={{ fontSize: 15, color: FARBE.inkDim, margin: 0 }}>Für heute liegt noch kein Tages-Briefing vor.</p>}
      </div>
    );
  }
  const k = s.k;
  const art = KAPITEL.find(x => x.id === k.id);
  const farbe = k.ton === 'achtung' ? BEDEUTUNG_FARBE.achtung : VISION[modus].akzent;
  const kopf = kapitelKopf(k);
  const rest = k.satz ? k.meldungen : k.meldungen.slice(1);
  const ort = k.meldungen[0]?.ort?.name;
  return (
    <div>
      <div style={{ fontSize: 13, letterSpacing: '.2em', textTransform: 'uppercase', color: farbe }}>{art?.titel ?? k.titel}{ort && ort !== (art?.titel ?? k.titel) ? ` · ${ort}` : ''}</div>
      <h2 style={{ fontSize: 'clamp(26px, 2.6vw, 40px)', lineHeight: 1.12, fontWeight: 300, letterSpacing: '-.02em', margin: '10px 0 14px', color: FARBE.ink }}>
        {k.satz ? kopf : <a href={k.meldungen[0].link} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>{kopf}</a>}
      </h2>
      {rest.map(m => (
        <Punkt key={m.link} farbe={farbe}>
          <a href={m.link} target="_blank" rel="noopener noreferrer" style={{ color: FARBE.inkDim, textDecoration: 'none' }}>{m.titel}</a>
          <span style={{ color: FARBE.inkLeise, fontSize: 12 }}> · {m.quelle}{m.zeit ? ` · ${uhrzeit(m.zeit)}` : ''}</span>
        </Punkt>
      ))}
      {!k.satz && k.meldungen[0] && <div style={{ fontSize: 12, color: FARBE.inkLeise, marginTop: 4 }}>{k.meldungen[0].quelle}{k.meldungen[0].zeit ? ` · ${uhrzeit(k.meldungen[0].zeit)} Uhr` : ''}</div>}
      {k.satz && <div style={{ marginTop: 8 }}><KiMarke /></div>}
    </div>
  );
}

/** Der Ort des Tages: Luftbild, Name, ein Fakt — ein Klick fliegt im Stadt-Blick hinein. */
function StadtFakt({ s, modus }: { s: Extract<Schritt, { art: 'stadt' }>; modus: MissionModus }) {
  const akzent = VISION[modus].akzent;
  const oeffnen = () => stadtBlickOeffnen({ stadt: s.stadt.id, ort: s.ort.id });
  return (
    <div>
      <div style={{ fontSize: 13, letterSpacing: '.2em', textTransform: 'uppercase', color: akzent }}>{s.stadt.name} · Wusstest du?</div>
      <button type="button" onClick={oeffnen} aria-label={`${s.ort.name} im Stadt-Blick ansehen`}
        style={{ display: 'block', width: '100%', margin: '12px 0 12px', padding: 0, border: `1px solid ${VISION.rand}`, borderRadius: 16, overflow: 'hidden', cursor: 'zoom-in', background: 'transparent', aspectRatio: '16 / 7' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Luftbild aus der eigenen Route */}
        <img src={bildAdresse(s.stadt.id, s.ort.id, '2k')} alt="" loading="lazy" decoding="async" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
      </button>
      <h2 style={{ fontSize: 'clamp(26px, 2.6vw, 38px)', lineHeight: 1.12, fontWeight: 300, letterSpacing: '-.02em', margin: '0 0 8px', color: FARBE.ink }}>{s.ort.name}</h2>
      <p style={{ fontSize: 16, lineHeight: 1.55, color: FARBE.inkDim, margin: 0 }}>{s.fakt}</p>
      <div style={{ marginTop: 12 }}><Knopf leise onClick={oeffnen}>◎ Hineinsehen</Knopf></div>
    </div>
  );
}

function Punkt({ children, farbe }: { children: React.ReactNode; farbe: string }) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', fontSize: 16, lineHeight: 1.45, margin: '8px 0', color: FARBE.inkDim }}>
      <i aria-hidden style={{ flex: 'none', width: 6, height: 6, borderRadius: '50%', background: farbe, transform: 'translateY(-3px)' }} />
      <span>{children}</span>
    </div>
  );
}

/** Quellen, Stand, „Neu holen“ und (nur Inhaber) die eigene Liste der Feeds. */
function BriefingFuss({ daten, neuLaden }: { daten: Antwort | null; neuLaden: () => Promise<Antwort | null> }) {
  const [meldung, setMeldung] = useState('');
  if (!daten) return <p style={{ fontSize: 12, color: FARBE.inkLeise, margin: 0 }}>Die Quellen sind gerade nicht lesbar.</p>;
  const namen = Array.from(new Set(daten.quellen.map(q => q.name))).join(' · ');
  const holen = async () => {
    const r = await fetch('/api/manni/welt-briefing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'holen' }) }).then(x => x.json()).catch(() => null);
    setMeldung(r?.ok ? `${r.meldungen} Meldungen geholt${r.fehler ? ` · ${r.fehler} Quelle${r.fehler === 1 ? '' : 'n'} nicht erreichbar` : ''}.` : r?.error ?? 'Holen ging nicht.');
    await neuLaden();
  };
  return (
    <details style={{ fontSize: 12, color: FARBE.inkLeise, marginTop: 6 }}>
      <summary style={{ cursor: 'pointer', minHeight: 44, display: 'flex', alignItems: 'center' }}>Quellen: {namen}{daten.fehler.length ? ` · ${daten.fehler.length} nicht erreichbar` : ''}</summary>
      <div style={{ display: 'grid', gap: 10, paddingTop: 6 }}>
        <span>Öffentliche Nachrichten-Feeds, geholt im Morgenlauf. Jede Meldung öffnet ihre Quelle.</span>
        {daten.darfHolen && <div><Knopf leise onClick={holen}>Neu holen</Knopf></div>}
        {meldung && <span role="status">{meldung}</span>}
        {daten.inhaber && <QuellenBearbeiten quellen={daten.quellen} eigene={daten.eigeneQuellen} neuLaden={neuLaden} />}
      </div>
    </details>
  );
}

function QuellenBearbeiten({ quellen, eigene, neuLaden }: { quellen: Quelle[]; eigene: boolean; neuLaden: () => Promise<Antwort | null> }) {
  const [text, setText] = useState<Record<KapitelId, string>>(() => Object.fromEntries(KAPITEL.map(k => [k.id, quellen.filter(q => q.kapitel === k.id).map(q => q.url).join('\n')])) as Record<KapitelId, string>);
  const [meldung, setMeldung] = useState('');
  const speichern = async (leer = false) => {
    const liste = leer ? [] : KAPITEL.flatMap(k => text[k.id].split('\n').map(z => z.trim()).filter(Boolean).map(url => ({ kapitel: k.id, url, name: quellen.find(q => q.url === url)?.name })));
    const r = await fetch('/api/manni/welt-briefing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'quellen', quellen: liste }) }).then(x => x.json()).catch(() => null);
    setMeldung(r?.ok ? (leer ? 'Zurück auf die Vorgabe.' : 'Gespeichert — gilt ab dem nächsten Abruf.') : r?.error ?? 'Speichern ging nicht.');
    await neuLaden();
  };
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <Erklaert erklaerung="manni.weltQuellen" name="Quellen des Briefings"><span style={{ color: FARBE.inkDim }}>Quellen je Kapitel (eine https-Adresse je Zeile)</span></Erklaert>
      {KAPITEL.map(k => (
        <label key={k.id} style={{ display: 'grid', gap: 4 }}>
          <span>{k.titel}</span>
          <textarea value={text[k.id]} rows={2} onChange={e => setText(t => ({ ...t, [k.id]: e.target.value }))}
            style={{ fontSize: 13, padding: 8, borderRadius: 10, border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.ink, resize: 'vertical' }} />
        </label>
      ))}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Knopf leise onClick={() => speichern(false)}>Quellen speichern</Knopf>
        {eigene && <Knopf leise onClick={() => speichern(true)}>Vorgabe ab Werk</Knopf>}
      </div>
      {meldung && <span role="status">{meldung}</span>}
    </div>
  );
}

/** Rein: „Stand 09:12 Uhr“ für heute geholte Meldungen, sonst „vom Sa., 12:32 Uhr · älter“ — nie ein alter Zeitpunkt, der wie der heutige aussieht. */
export function weltStandText(geholt: string, jetzt: Date = new Date()): string {
  const alter = jetzt.getTime() - new Date(geholt).getTime();
  return alter > 24 * 3600 * 1000 ? `vom ${tagUndZeit(geholt)} Uhr · älter` : `Stand ${tagUndZeit(geholt)} Uhr`;
}
