'use client';

// ─── Heute: Tages-Briefing (10.10., Branch `heute-top3`) ────────────────────────────────────────────────────────────────────────
// Kevin 08.10. (Fragebogen): „kurzes Tages-Briefing als Text“. Drei bis fünf Sätze: was ansteht, was brennt, was auf Freigabe wartet, die Top 3,
// ein Hinweis zum Fokus. Der Text kommt vom Server (GET /api/heute/briefing?space=…, Regelwerk aus den Zahlen DIESES Bereichs — kein Modell,
// nichts aus dem anderen Bereich) und frischt sich auf, wenn sich etwas ändert (Top 3 festgelegt) oder man ins Fenster zurückkehrt.
// 11.10. (Kevin: „über die Visualisierungen verstehen“): ÜBER dem Text steht die Lage als Bild — Termine, Top 3, Überfällig, Freigaben (Business
// dazu fällige Follow-ups) als Kacheln mit dem Weg dorthin (`Lage`, components/os/ui/lage.tsx). Dieselben Zahlen wie im Text, vom Server.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { hauch } from '@/lib/make-one/hauch';
import { SPACE_FARBE, SPACE_LABEL } from '@/lib/make-one/space-regeln';
import { WEG } from '@/lib/wege';
import { Karte, Ueberschrift, Leer, Lage, type LageEintrag } from '../ui';
import type { TopBereich } from '@/lib/heute/top3';
import type { VertriebBriefing } from '@/lib/crm/vertrieb-assist';
import type { BriefingZahlen } from '@/lib/heute/briefing';
import { jetztZeile } from '@/lib/heute/jetzt';
import { saeulenText, wochentag, type Ausblick, type AusblickTon } from '@/lib/heute/ausblick';
import type { SeitGestern } from '@/lib/heute/seit-gestern';
import { assistentName } from '@/lib/make-one/assistent';

/** Die Lage des Tages als Kacheln (höchstens fünf): was als Nächstes kommt, wo wir stehen, was hängt — Rot nur bei Überfälligem. */
export function briefingLage(z: BriefingZahlen, sicht: TopBereich): LageEintrag[] {
  const t = z.termine;
  const n = z.top3.titel.length;
  const fertig = z.top3.art === 'festgelegt' && n > 0 && z.top3.erledigt >= n;
  const liste: LageEintrag[] = [
    { id: 'termine', wert: String(t.anzahl), label: t.anzahl === 1 ? 'Termin heute' : 'Termine heute', unter: t.erster ? (t.erster.uhr ? `zuerst ${t.erster.uhr}` : 'ganztägig') : 'freie Bahn', href: `/os/kalender?space=${sicht}` },
    {
      // Festgelegt: „1/3 erledigt“ mit Balken; ein Vorschlag von Manni zählt als „0/n“ (noch nicht übernommen); ohne beides „—“.
      // Wie die Karte (16.10., C6): mit einem oder zwei Einträgen „Wichtig heute“, sonst „Top 3“.
      id: 'top3', label: n > 0 && n < 3 ? 'Wichtig heute' : 'Top 3', wert: n ? `${z.top3.art === 'festgelegt' ? z.top3.erledigt : 0}/${n}` : '—',
      unter: z.top3.art === 'festgelegt' ? (fertig ? 'alle erledigt' : 'erledigt') : z.top3.art === 'vorschlag' ? `Vorschlag von ${assistentName()}` : 'noch keine',
      ...(n ? { anteil: z.top3.art === 'festgelegt' ? z.top3.erledigt / n : 0 } : {}), ...(fertig ? { bedeutung: 'gut' as const } : {}),
    },
    {
      id: 'ueberfaellig', wert: String(z.ueberfaellig), label: 'Überfällig', bedeutung: z.ueberfaellig ? 'kritisch' : 'gut', href: WEG.aufgaben({ space: sicht }),
      unter: [z.kritisch ? `${z.kritisch} kritisch` : '', z.heuteFaellig ? `${z.heuteFaellig} heute fällig` : ''].filter(Boolean).join(' · ') || 'nichts brennt',
    },
    { id: 'freigaben', wert: String(z.freigaben), label: 'Freigaben', unter: z.freigaben ? 'warten auf dich' : 'nichts offen', ...(z.freigaben ? { bedeutung: 'achtung' as const } : {}), href: WEG.freigaben(undefined, sicht) },
  ];
  if (sicht === 'business' && z.followups > 0) liste.push({ id: 'followups', wert: String(z.followups), label: z.followups === 1 ? 'Follow-up fällig' : 'Follow-ups fällig', bedeutung: 'achtung', href: WEG.followup() });
  return liste;
}

/** Andere Karten von Heute melden hiermit, dass sich etwas geändert hat, das im Briefing steht (Top 3 festgelegt). */
export const HEUTE_GEAENDERT = 'make-heute-geaendert';
export const heuteGeaendert = (): void => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(HEUTE_GEAENDERT)); };

/** `vorgabe` (+ `vorgabeZahlen`): schon geladene Sätze und Zahlen als Startzustand (Render-Test, Vorschau) — im Betrieb leer, die Karte lädt dann selbst. */
export function BriefingKarte({ i, sicht, titel, vorgabe, vorgabeZahlen }: { i: number; sicht: TopBereich; titel?: string; vorgabe?: string[]; vorgabeZahlen?: BriefingZahlen }) {
  const [saetze, setSaetze] = useState<string[] | null | undefined>(vorgabe);
  const [zahlen, setZahlen] = useState<BriefingZahlen | null>(vorgabeZahlen ?? null);
  // 23.12.: Vertriebs-Block — kommt vom Server nur in Business (Privat bekommt das Feld nie).
  const [vertrieb, setVertrieb] = useState<{ satz: string; v: VertriebBriefing } | null>(null);
  const [ausblick, setAusblick] = useState<Ausblick | null>(null);
  const [seit, setSeit] = useState<SeitGestern | null>(null);
  const laden = useCallback(async () => {
    try {
      const r = await fetch(`/api/heute/briefing?space=${sicht}`, { cache: 'no-store' });
      const d = r.ok ? await r.json() as { saetze?: string[]; zahlen?: BriefingZahlen; vertrieb?: VertriebBriefing; vertriebSatz?: string; ausblick?: Ausblick; seitGestern?: SeitGestern } : null;
      setSaetze(Array.isArray(d?.saetze) && d!.saetze!.length ? d!.saetze! : null);
      setZahlen(d?.zahlen && typeof d.zahlen === 'object' ? d.zahlen : null);
      setVertrieb(sicht === 'business' && d?.vertrieb && typeof d.vertriebSatz === 'string' ? { satz: d.vertriebSatz, v: d.vertrieb } : null);
      setAusblick(d?.ausblick && Array.isArray(d.ausblick.tage) && d.ausblick.tage.length ? d.ausblick : null);
      setSeit(sicht === 'business' && d?.seitGestern && Array.isArray(d.seitGestern.teile) && d.seitGestern.teile.length ? d.seitGestern : null);
    } catch { setSaetze(prev => prev ?? null); }
  }, [sicht]);
  // Bereich gewechselt: Text UND Kacheln leeren, bis die Zahlen des neuen Bereichs da sind (nie kurz die des anderen Bereichs zeigen).
  useEffect(() => { setSaetze(undefined); setZahlen(null); setVertrieb(null); setAusblick(null); setSeit(null); void laden(); }, [laden]);
  useEffect(() => {
    const frisch = () => { if (document.visibilityState === 'visible') void laden(); };
    const spaeter = () => { window.setTimeout(() => { void laden(); }, 600); };
    document.addEventListener('visibilitychange', frisch);
    window.addEventListener('focus', frisch);
    window.addEventListener(HEUTE_GEAENDERT, spaeter);
    return () => { document.removeEventListener('visibilitychange', frisch); window.removeEventListener('focus', frisch); window.removeEventListener(HEUTE_GEAENDERT, spaeter); };
  }, [laden]);

  if (saetze === null) return null; // der Bereich gehört nicht zu dieser Person oder nichts erreichbar — keine leere Karte
  return (
    <Karte i={i} akzent={SPACE_FARBE[sicht]}>
      <Ueberschrift farbe={SPACE_FARBE[sicht]} erklaerung="heute.briefing">{titel ?? `Tages-Briefing · ${SPACE_LABEL[sicht]}`}</Ueberschrift>
      {zahlen && <JetztLeiste z={zahlen} farbe={SPACE_FARBE[sicht]} />}
      {seit && (
        <div aria-label={seit.satz} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 12 }}>
          <span style={{ fontSize: TYP.mikro, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise, marginRight: 4 }}>Seit gestern</span>
          {seit.teile.map(t => (
            <Link key={t.art} href={t.href} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 10px', borderRadius: 999, border: `1px solid ${C.linie}`, background: hauch(0.04), color: C.ink, fontSize: TYP.bedien, textDecoration: 'none' }}>
              <b style={{ fontWeight: 700 }}>{t.n}</b><span style={{ color: C.inkDim }}>{t.wort}</span>
            </Link>
          ))}
        </div>
      )}
      {zahlen && <div style={{ marginBottom: 14 }}><Lage eintraege={briefingLage(zahlen, sicht)} label={`Lage heute · ${SPACE_LABEL[sicht]}`} /></div>}
      {saetze === undefined ? <Leer>lade …</Leer> : <p style={{ margin: 0, fontSize: TYP.body, lineHeight: 1.6, color: zahlen ? C.inkDim : C.ink }}>{saetze.join(' ')}</p>}
      {vertrieb && (
        <div style={{ marginTop: 12, fontSize: TYP.body, lineHeight: 1.6, color: C.inkDim }}>
          <p style={{ margin: 0 }}>{vertrieb.satz}</p>
          {vertrieb.v.haengen.top.length > 0 && (
            <p style={{ margin: '4px 0 0' }}>Hängt: {vertrieb.v.haengen.top.map((d, n) => <span key={d.id}>{n ? ' · ' : ''}<Link href={WEG.deal(d.id)} style={{ color: C.ink }}>{d.grund || 'Deal'}</Link></span>)}</p>
          )}
        </div>
      )}
      {ausblick && <AusblickBild a={ausblick} sicht={sicht} />}
    </Karte>
  );
}

const TON_FARBE: Record<AusblickTon, string> = { ruhig: C.inkLeise, voll: C.inkDim, eng: LEUCHT.achtung, brennt: LEUCHT.kritisch };

/** Die nächsten 14 Tage (25.12.): je Tag eine Säule (Höhe = Termin-Stunden, bis 8 h), darunter ein Punkt in der Farbe des Tons; dann höchstens drei Punkte. */
function AusblickBild({ a, sicht }: { a: Ausblick; sicht: TopBereich }) {
  const farbe = SPACE_FARBE[sicht];
  // Höhe relativ zum vollsten Tag des Fensters (mindestens 4 h als Maßstab) — sonst bleiben ruhige Wochen flach wie Striche.
  const massstab = Math.max(4, ...a.tage.map(t => t.stunden));
  return (
    <figure aria-label={`Die nächsten 14 Tage. ${a.satz}`} style={{ margin: '16px 0 0', paddingTop: 14, borderTop: `1px solid ${C.linieWeich}` }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10 }}>
        <span style={{ flex: '0 0 auto', whiteSpace: 'nowrap', fontSize: TYP.mikro, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>Nächste 14 Tage</span>
        <span style={{ fontSize: TYP.bedien, color: C.inkDim, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.satz}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${a.tage.length}, minmax(0, 1fr))`, gap: 4, alignItems: 'end' }}>
        {a.tage.map((t, n) => {
          const s = saeulenText(t), we = s.wt === 'Sa' || s.wt === 'So';
          const hoehe = Math.min(1, t.stunden / massstab);
          const was = [t.termine ? `${t.termine} Termin${t.termine === 1 ? '' : 'e'} (${t.stunden} h)` : '', t.fristen ? `${t.fristen} Frist${t.fristen === 1 ? '' : 'en'}` : '', t.aufgaben ? `${t.aufgaben} fällig` : ''].filter(Boolean).join(' · ') || 'frei';
          return (
            <Link key={t.tag} href={`${WEG.kalender(t.tag)}${WEG.kalender(t.tag).includes('?') ? '&' : '?'}space=${sicht}`} title={`${s.wt} ${t.tag.slice(8, 10)}.${t.tag.slice(5, 7)}.: ${was}`} aria-label={`${s.wt} ${s.tag}: ${was}`}
              style={{ display: 'grid', justifyItems: 'center', gap: 4, textDecoration: 'none', minHeight: 44, color: n === 0 ? C.ink : we ? C.inkLeise : C.inkDim, fontSize: 12 }}>
              <span aria-hidden style={{ width: '64%', maxWidth: 18, height: 56, display: 'flex', alignItems: 'flex-end', borderBottom: `1px solid ${C.linie}` }}>
                {hoehe > 0 && <span style={{ width: '100%', height: `${Math.max(10, hoehe * 100)}%`, borderRadius: '3px 3px 0 0', background: t.ton === 'eng' || t.ton === 'brennt' ? hauch(0.22) : `${farbe}99` }} />}
              </span>
              <span aria-hidden style={{ width: 6, height: 6, borderRadius: '50%', background: t.ton === 'ruhig' ? 'transparent' : TON_FARBE[t.ton], border: t.ton === 'ruhig' ? `1px solid ${C.linie}` : 'none' }} />
              <span style={{ fontWeight: n === 0 ? 700 : 500 }}>{s.wt}</span>
            </Link>
          );
        })}
      </div>
      {a.punkte.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
          {a.punkte.slice(0, 3).map(p => (
            <li key={p.id} style={{ minWidth: 0 }}>
              <Link href={p.href} style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, minHeight: 40, textDecoration: 'none', color: C.ink, fontSize: TYP.body }}>
                <span aria-hidden style={{ width: 6, height: 6, borderRadius: '50%', flex: '0 0 auto', background: TON_FARBE[p.ton] }} />
                <span style={{ flex: '0 0 auto', width: 64, color: C.inkDim, fontSize: TYP.bedien }}>{p.inTagen === 0 ? 'heute' : p.inTagen === 1 ? 'morgen' : `${wochentag(p.tag)} ${p.tag.slice(8, 10)}.${p.tag.slice(5, 7)}.`}</span>
                <span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.titel}</span>
                <span style={{ marginLeft: 'auto', flex: '0 0 auto', color: C.inkLeise, fontSize: TYP.bedien }}>{p.grund}</span>
              </Link>
            </li>
          ))}
          {a.punkte.length + a.weitere > 3 && <li style={{ fontSize: TYP.bedien, color: C.inkLeise, paddingLeft: 16 }}>+ {a.punkte.length + a.weitere - 3} weitere im Kalender</li>}
        </ul>
      )}
      <figcaption style={{ marginTop: 8, fontSize: 13, lineHeight: 1.45, color: C.inkLeise }}><b style={{ color: C.inkDim, fontWeight: 600 }}>Was sehe ich?</b> Jede Säule ist ein Tag: die Höhe zeigt die Stunden in Terminen, der Punkt darunter den Ton — gelb wird es eng, rot steht eine Frist mit Folge oder eine kritische Aufgabe an. Ein Klick öffnet den Tag im Kalender.</figcaption>
    </figure>
  );
}

/** Berliner Wandzeit „HH:MM“ (der Browser kann in einer anderen Zone stehen). */
const berlinUhr = (): string => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());

/** „Jetzt · als Nächstes“ (25.12.): eine ruhige Zeile über der Lage — was gerade läuft bzw. kommt, und der nächste offene Top-3-Punkt.
 *  Die Uhr läuft im Browser mit (jede Minute neu gerechnet, kein Abruf). */
function JetztLeiste({ z, farbe }: { z: BriefingZahlen; farbe: string }) {
  const [uhr, setUhr] = useState(berlinUhr);
  useEffect(() => { const t = window.setInterval(() => setUhr(berlinUhr()), 60_000); return () => window.clearInterval(t); }, []);
  const j = jetztZeile(z, uhr);
  if (!j.termin && !j.naechstes) return null;
  const teil = { display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0, flex: '1 1 240px' } as const;
  const wort = { fontSize: TYP.mikro, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise, flex: '0 0 auto' } as const;
  const text = { fontSize: TYP.body, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 } as const;
  return (
    <div role="status" aria-label="Jetzt und als Nächstes" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 24px', alignItems: 'center', padding: '10px 14px', marginBottom: 12, borderRadius: 12, background: hauch(.03), border: `1px solid ${hauch(.07)}` }}>
      {j.termin && (
        <div style={teil}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', flex: '0 0 auto', alignSelf: 'center', background: j.termin.laeuft ? LEUCHT.gut : farbe, boxShadow: j.termin.laeuft ? `0 0 8px ${LEUCHT.gut}66` : undefined }} />
          <span style={wort}>{j.termin.laeuft ? 'Jetzt' : 'Als Nächstes'}</span>
          {j.termin.href ? <Link href={j.termin.href} style={{ ...text, textDecoration: 'none' }}>{j.termin.titel}</Link> : <span style={text}>{j.termin.titel}</span>}
          <span style={{ fontSize: TYP.bedien, color: C.inkDim, flex: '0 0 auto' }}>{j.termin.text}</span>
        </div>
      )}
      {j.naechstes && (
        <div style={teil}>
          <span style={wort}>Top 3</span>
          <span style={text}>{j.naechstes}</span>
        </div>
      )}
    </div>
  );
}
