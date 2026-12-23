'use client';

// ─── MAKE OS — Brain als Sonnensystem (22.12.2026, dritte Darstellung neben Netz und Kugel) ───────────────────────────────────────────
// Inhaber 22.12.: „Das Brain … wie die Daten gerade alle arbeiten, sauber visualisiert — wie das Sonnensystem … weil wir auch schon die Welt
// haben, können wir immer auf die Welt schauen.“ Netz und Kugel bleiben wählbar („beide Varianten drin lassen“).
//   · In der Mitte steht die ECHTE Erde von Vision Control: diese Ansicht sagt der Hülle über `BRAIN_WELT_EREIGNIS`, wo und wie groß sie
//     stehen soll (Mitte der Scheibe). Um sie kreisen die Einträge auf Bahnen (lib/brain/system.ts) — der Kugel-Motor dreht die Scheibe.
//   · Jede Bahn ein Staubring in ihrer Farbe, außen das Galaxie-Band; Namen der Bahnen am Rand (abschaltbar), Klick auf einen Namen hebt die Bahn hervor.
//   · Zeigen: Linien zu den verknüpften Einträgen, Karte mit Art, Bahn, Verbindungen, Datum, „Öffnen“ und „Manni fragen“.
//   · Live: Einträge mit frischem Ereignis (Mail, Deal-Stufe, Rechnung …) senden Funkringe; unten links „Gerade im Brain“, oben rechts die Uhr.
//   · Rundflug: hebt nacheinander jede Bahn hervor und nennt, was darauf liegt; jede Bedienung beendet ihn.
// Daten NUR aus den schon gefilterten Punkten (GET /api/brain/punkte) — hier wird nichts nachgeladen, versteckt oder neu gefiltert.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FARBE, KUGEL_BEREICH_FARBE, LICHT_GLAS, VISION, mischHex, HIMMEL_SCHRIFT, TIEF } from '@/lib/make-one/design';
import { ART_NAME, BEREICH_NAME, nachbarn, wegFuer, type BrainPunkt } from '@/lib/brain/kugel';
import { bahnenBilden, PLANET_RADIUS, vorWann, type AktivPunkt, type Bahn, type BahnGruppe } from '@/lib/brain/system';
import { EREIGNIS_NAME } from '@/lib/ereignisse/arten';
import { assistentName } from '@/lib/make-one/assistent';
import { Kugel, useRuhig } from './Kugel';
import { beschriftungenWaehlen, schilderStapeln, wachstum, wachstumSatz, SCHRIFT_MIN, type NamenKandidat } from './bild-regeln';
import { RUHE } from './geometrie';
import { kugelEingabe, type KugelEingabe } from './eingabe';
import { TASTE_ZOOM, LUPE_MAX } from './steuerung';
import { systemLayout, SYSTEM_MENGEN, SYSTEM_MENGEN_HANDY } from './system-layout';
import type { KameraStand, Motor } from './motor';
import { FLAECHE_BEZUG, pixelDichte } from './dichte';
import { Leer, useHandy } from '../ui';

const ASSISTENT_NAME = assistentName();
/** Die Hülle (VisionHuelle › ErdHintergrund) hört darauf: wo die Erde stehen soll (Bildschirm-Pixel) — `null` = wieder wie sonst. */
export const BRAIN_WELT_EREIGNIS = 'make-brain-welt';
export interface BrainWeltOrt { x: number; y: number; radius: number }
const MERKER = 'make-brain-system';
const RUNDFLUG_MS = 6500;
const KREIS_STUECKE = 120;
const KEINE: readonly string[] = [];

export interface BrainSystemProps {
  punkte: readonly BrainPunkt[];
  aktiv: readonly AktivPunkt[];
  modus: 'business' | 'privat';
  oeffnen: (href: string, titel: string) => void;
  fragen: (p: BrainPunkt) => void;
  hoehe: string;
}

interface Einstellung { gruppe: BahnGruppe; namen: boolean }

const datumText = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }) : 'ohne Datum');
const heuteTag = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ereignisName = (a: string) => (EREIGNIS_NAME as Record<string, string>)[a] ?? 'Änderung';

export function BrainSystem({ punkte, aktiv, modus, oeffnen, fragen, hoehe }: BrainSystemProps) {
  const handy = useHandy();
  const akzent = VISION[modus].akzent;
  const [einst, setEinst] = useState<Einstellung>({ gruppe: 'bereich', namen: true });
  useEffect(() => {
    try { const e = JSON.parse(localStorage.getItem(MERKER) ?? 'null'); if (e && (e.gruppe === 'bereich' || e.gruppe === 'ordner')) setEinst({ gruppe: e.gruppe, namen: e.namen !== false }); } catch { /* egal */ }
  }, []);
  const aendere = (e: Partial<Einstellung>) => setEinst(v => { const n = { ...v, ...e }; try { localStorage.setItem(MERKER, JSON.stringify(n)); } catch { /* egal */ } return n; });

  // ── Bahnen, Farben, Layout ──
  const bahnen = useMemo(() => bahnenBilden(punkte, einst.gruppe).map(b => (b.name ? b : { ...b, name: BEREICH_NAME[b.bereich] })), [punkte, einst.gruppe]);
  const farbe = useMemo(() => {
    const licht = VISION[modus].licht;
    const m = new Map<string, string>();
    let i = 0;
    for (const b of bahnen) {
      if (b.key.startsWith('ordner:')) { const basis = licht[i % licht.length]; m.set(b.key, i < licht.length ? basis : mischHex(basis, FARBE.ink, 0.45)); i++; }
      else m.set(b.key, b.bereich === 'wissen' ? mischHex(FARBE.inkDim, akzent, 0.35) : KUGEL_BEREICH_FARBE[b.bereich]);
    }
    return m;
  }, [bahnen, modus, akzent]);
  const layout = useMemo(() => systemLayout(punkte, bahnen, heuteTag(), handy ? SYSTEM_MENGEN_HANDY : SYSTEM_MENGEN, b => farbe.get(b.key) ?? FARBE.inkDim), [punkte, bahnen, handy, farbe]);
  const nachId = useMemo(() => new Map(punkte.map(p => [p.id, p])), [punkte]);
  const netz = useMemo(() => nachbarn(punkte), [punkte]);
  const bahnVon = useMemo(() => { const m = new Map<string, Bahn>(); for (const b of bahnen) for (const id of b.ids) m.set(id, b); return m; }, [bahnen]);
  const aktivNach = useMemo(() => new Map(aktiv.map(a => [a.id, a])), [aktiv]);

  // ── Zustand der Bedienung ──
  const [hover, setHover] = useState<string | null>(null);
  const [auswahl, setAuswahl] = useState<string | null>(null);
  const [fokusBahn, setFokusBahn] = useState<string | null>(null);
  const [rundflug, setRundflug] = useState(false);
  const [suche, setSuche] = useState('');
  const [mitGl, setMitGl] = useState(true);
  const [gezoomt, setGezoomt] = useState(false);
  const [amMax, setAmMax] = useState(false);
  const [veraendert, setVeraendert] = useState(false);
  const motor = useRef<Motor | null>(null);
  const flaeche = useRef<HTMLDivElement | null>(null);
  const eingabe = useRef<KugelEingabe | null>(null);
  const linien = useRef<HTMLCanvasElement>(null);
  const karte = useRef<HTMLDivElement>(null);
  const mitteSchild = useRef<HTMLDivElement>(null);
  const uhr = useRef<HTMLSpanElement>(null);
  const schilder = useRef(new Map<string, HTMLButtonElement>());

  const aktivId = hover ?? auswahl;
  const aktivPunkt = aktivId ? nachId.get(aktivId) ?? null : null;
  const aktivNachbarn = useMemo(() => (aktivId ? netz.get(aktivId) ?? KEINE : KEINE), [aktivId, netz]);

  // ── Die Erde in die Mitte holen (und beim Verlassen zurückgeben) ──
  const weltOrt = useRef<BrainWeltOrt | null>(null);
  useEffect(() => {
    const h = document.documentElement;
    h.dataset.brainSystem = 'an';
    return () => {
      delete h.dataset.brainSystem;
      weltOrt.current = null;
      window.dispatchEvent(new CustomEvent<BrainWeltOrt | null>(BRAIN_WELT_EREIGNIS, { detail: null }));
    };
  }, []);

  // Was der Bild-Takt braucht, ohne React je Bild zu bemühen.
  const ruhig = useRuhig();
  const stand = useRef({ layout, bahnen, farbe, aktivId, aktivNachbarn, fokusBahn, aktiv, namen: einst.namen, ruhig, takt: 0, start: 0 });
  stand.current = { ...stand.current, layout, bahnen, farbe, aktivId, aktivNachbarn, fokusBahn, aktiv, namen: einst.namen, ruhig };
  const schrift = useRef('');
  const textBreiten = useRef(new Map<string, number>());

  const nachBild = useCallback(() => {
    const m = motor.current, c = linien.current, el = flaeche.current;
    if (!m || !c || !el) return;
    const s = stand.current;
    if (!s.start) s.start = performance.now();
    const zeit = (performance.now() - s.start) / 1000;
    s.takt = (s.takt + 1) % 4;
    const rahmen = el.getBoundingClientRect();
    const mitte = m.ort([0, 0, 0]);

    // Erde: höchstens jedes 4. Bild, nur bei echter Änderung.
    if (s.takt === 0) {
      const ort = { x: rahmen.left + mitte.x, y: rahmen.top + mitte.y, radius: m.schirmRadius() * PLANET_RADIUS };
      const alt = weltOrt.current;
      if (!alt || Math.abs(alt.x - ort.x) > 0.5 || Math.abs(alt.y - ort.y) > 0.5 || Math.abs(alt.radius - ort.radius) > 0.5) {
        weltOrt.current = ort;
        window.dispatchEvent(new CustomEvent<BrainWeltOrt | null>(BRAIN_WELT_EREIGNIS, { detail: ort }));
      }
    }
    if (mitteSchild.current) mitteSchild.current.style.transform = `translate(${mitte.x.toFixed(1)}px, ${(mitte.y + m.schirmRadius() * PLANET_RADIUS + 14).toFixed(1)}px) translate(-50%, 0)`;

    const dpr = pixelDichte();
    const w = Math.round(rahmen.width * dpr), h = Math.round(rahmen.height * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, rahmen.width, rahmen.height);
    g.lineCap = 'round';

    // Bahnen als feine Ellipsen; vorne kräftiger. Die hervorgehobene (Klick auf den Namen, Rundflug) leuchtet, die anderen treten zurück.
    // 23.12.: je Bahn ZWEI Pfade (vorne · hinten) statt 120 Einzelstriche je Bild — gleiche Form, ein Bruchteil der Arbeit. Die hervorgehobene
    // bekommt einen weichen Schein nach TIEF (breiter, leiser Strich unter der Linie), die anderen treten zurück.
    const rechts: { key: string; x: number; y: number }[] = [];
    for (const b of s.bahnen) {
      const f = s.farbe.get(b.key) ?? FARBE.inkDim;
      const hervor = s.fokusBahn === b.key, leise = !!s.fokusBahn && !hervor;
      let bester = { x: -Infinity, y: 0 };
      const pv = new Path2D(), ph = new Path2D();
      let alt = m.ort([b.radius, 0, 0]);
      for (let k = 1; k <= KREIS_STUECKE; k++) {
        const a1 = (k / KREIS_STUECKE) * Math.PI * 2;
        const p1 = m.ort([Math.cos(a1) * b.radius, 0, Math.sin(a1) * b.radius]);
        const pfad = alt.vorne ? pv : ph;
        pfad.moveTo(alt.x, alt.y); pfad.lineTo(p1.x, p1.y);
        if (alt.vorne && alt.x > bester.x) bester = { x: alt.x, y: alt.y };
        alt = p1;
      }
      const staerke = hervor ? 2.6 : leise ? 0.4 : 1;
      g.strokeStyle = f;
      if (hervor) { g.globalAlpha = 0.14; g.lineWidth = 7; g.stroke(pv); }
      g.lineWidth = hervor ? 1.6 : 0.9;
      g.globalAlpha = Math.min(0.9, 0.24 * staerke); g.stroke(pv);
      g.globalAlpha = Math.min(0.5, 0.09 * staerke); g.stroke(ph);
      if (bester.x > -Infinity) rechts.push({ key: b.key, ...bester });
    }
    // Namen der Bahnen am rechten Rand ihrer Ellipse — jedes 4. Bild (die CSS-Überblendung glättet); gestapelt ohne Überlappung und
    // immer innerhalb der Fläche (oben bleibt die Suche frei, unten die Live-Liste und der Zoom).
    if (s.takt === 0) {
      const hoehen = schilderStapeln(rechts, { hoehe: rahmen.height, abstand: 30, oben: 72, unten: 260 }); // 23.12.: unten liegen Live-Liste und Zoom
      for (const r of rechts) {
        const knopf = schilder.current.get(r.key);
        if (!knopf) continue;
        const y = hoehen.get(r.key) ?? r.y;
        knopf.style.visibility = s.namen || s.fokusBahn === r.key ? '' : 'hidden';
        knopf.style.transform = `translate(${Math.max(8, Math.min(r.x + 10, rahmen.width - knopf.offsetWidth - 8)).toFixed(1)}px, ${y.toFixed(1)}px) translate(0, -50%)`;
      }
    }

    // Funkringe an Einträgen, die gerade arbeiten.
    g.globalCompositeOperation = 'lighter';
    s.aktiv.forEach((a, j) => {
      const i = s.layout.index.get(a.id);
      if (i === undefined) return;
      const q = m.bildschirm(i);
      if (!q) return;
      // Bei „weniger Bewegung“ steht der Ring (ein ruhiger Kreis statt Puls).
      const ph = s.ruhig ? 0.35 : (zeit * 0.45 + j * 0.37) % 1;
      g.strokeStyle = akzent;
      g.globalAlpha = (1 - ph) * (q.vorne ? 0.8 : 0.3);
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(q.x, q.y, 4 + ph * 22, 0, Math.PI * 2); g.stroke();
      g.globalAlpha = q.vorne ? 0.9 : 0.4; g.fillStyle = akzent;
      g.beginPath(); g.arc(q.x, q.y, 2.2, 0, Math.PI * 2); g.fill();
    });

    // Gezeigter Eintrag: Linien zu seinen Verknüpfungen, die Karte daneben.
    const kt = karte.current;
    const namen: NamenKandidat[] = [];
    if (s.aktivId) {
      const i = s.layout.index.get(s.aktivId);
      const a = i === undefined ? null : m.bildschirm(i);
      if (a) {
        const fa = s.farbe.get(bahnVon.get(s.aktivId)?.key ?? '') ?? FARBE.ink;
        for (const id of s.aktivNachbarn) {
          const j = s.layout.index.get(id);
          const b = j === undefined ? null : m.bildschirm(j);
          if (!b) continue;
          const fb = s.farbe.get(bahnVon.get(id)?.key ?? '') ?? FARBE.ink;
          const verlauf = g.createLinearGradient(a.x, a.y, b.x, b.y);
          verlauf.addColorStop(0, fa); verlauf.addColorStop(1, fb);
          g.strokeStyle = verlauf;
          g.globalAlpha = b.vorne ? 0.16 : 0.06; g.lineWidth = 6; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
          g.globalAlpha = b.vorne ? 0.85 : 0.35; g.lineWidth = 1.1; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
          g.fillStyle = fb; g.beginPath(); g.arc(b.x, b.y, 2.6, 0, Math.PI * 2); g.fill();
          if (b.vorne && j !== undefined) namen.push({ i: j, x: b.x, y: b.y, r: 3, gewicht: 1, text: nachId.get(id)?.titel ?? '' });
        }
        g.globalAlpha = 1; g.strokeStyle = fa; g.lineWidth = 1.4;
        g.beginPath(); g.arc(a.x, a.y, 9, 0, Math.PI * 2); g.stroke();
        if (kt) {
          kt.style.visibility = 'visible';
          const kx = a.x + 18 + 260 > rahmen.width ? a.x - 18 - 260 : a.x + 18;
          kt.style.transform = `translate(${Math.max(8, kx).toFixed(1)}px, ${Math.min(Math.max(8, a.y - 40), rahmen.height - 160).toFixed(1)}px)`;
        }
      } else if (kt) kt.style.visibility = 'hidden';
    } else if (kt) kt.style.visibility = 'hidden';
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

    // Namen (23.12.): nur, was gerade zählt — die Nachbarn des Gezeigten bzw. die neuesten Einträge der hervorgehobenen Bahn. Ohne
    // Überlappung, ≥ 12 px, mit einem Rand in der Farbe der Bühne, damit keine Linie durch die Schrift läuft.
    if (!s.aktivId && s.fokusBahn) {
      const b = s.bahnen.find(x => x.key === s.fokusBahn);
      b?.ids.slice(0, 40).forEach((id, k) => {
        const j = s.layout.index.get(id);
        const q = j === undefined ? null : m.bildschirm(j);
        if (q?.vorne) namen.push({ i: j!, x: q.x, y: q.y, r: 3, gewicht: 40 - k, text: nachId.get(id)?.titel ?? '' });
      });
    }
    if (namen.length) {
      g.font = `500 ${SCHRIFT_MIN}px ${schrift.current || (schrift.current = getComputedStyle(c).fontFamily)}`;
      const frei = [{ x: 0, y: 0, w: Math.min(340, rahmen.width), h: 64 }, { x: rahmen.width - 380, y: rahmen.height - 240, w: 380, h: 240 }];
      if (kt && kt.style.visibility === 'visible') { const r = kt.getBoundingClientRect(); frei.push({ x: r.left - rahmen.left, y: r.top - rahmen.top, w: r.width, h: r.height }); }
      const breiten = textBreiten.current;
      const schilderListe = beschriftungenWaehlen(namen, { breite: rahmen.width, hoehe: rahmen.height, max: s.aktivId ? 10 : 6, frei,
        messen: t => { let w0 = breiten.get(t); if (w0 === undefined) { w0 = g.measureText(t).width; if (breiten.size > 2000) breiten.clear(); breiten.set(t, w0); } return w0; } });
      g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
      g.strokeStyle = VISION[modus].buehne; g.lineWidth = 4; g.fillStyle = FARBE.ink;
      for (const sch of schilderListe) {
        g.globalAlpha = 0.85; g.strokeText(sch.text, sch.x + sch.w / 2, sch.y + 2);
        g.globalAlpha = 0.86; g.fillText(sch.text, sch.x + sch.w / 2, sch.y + 2);
      }
      g.globalAlpha = 1;
    }
  }, [akzent, bahnVon, nachId, modus]);

  // ── Uhr (ohne React je Sekunde) ──
  useEffect(() => {
    const t = () => { if (uhr.current) uhr.current.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
    t();
    const id = window.setInterval(t, 1000);
    return () => window.clearInterval(id);
  }, []);

  // ── Rundflug ──
  useEffect(() => {
    if (!rundflug || !bahnen.length) { if (!rundflug) setFokusBahn(null); return; }
    let i = 0;
    setFokusBahn(bahnen[0].key);
    const id = window.setInterval(() => { i = (i + 1) % bahnen.length; setFokusBahn(bahnen[i].key); }, RUNDFLUG_MS);
    return () => window.clearInterval(id);
  }, [rundflug, bahnen]);

  const zeige = useCallback((id: string | null) => {
    setHover(id);
    motor.current?.hebeHervor(id === null ? null : stand.current.layout.index.get(id) ?? null);
    motor.current?.halte(id !== null);
  }, []);
  const waehle = useCallback((id: string | null) => {
    setAuswahl(id);
    motor.current?.hebeHervor(id === null ? null : stand.current.layout.index.get(id) ?? null);
  }, []);

  const beiKamera = useCallback((k: KameraStand) => { setGezoomt(k.s > 1.001); setAmMax(k.s >= LUPE_MAX - 0.001); setVeraendert(k.veraendert); }, []);
  const zuruecksetzen = useCallback(() => { motor.current?.zuruecksetzen(); }, []);
  const flaecheSetzen = useCallback((el: HTMLDivElement | null) => {
    eingabe.current?.abbauen();
    eingabe.current = null;
    flaeche.current = el;
    if (!el) return;
    eingabe.current = kugelEingabe(el, { motor: () => motor.current, zuruecksetzen, hinweis: () => { /* der Hinweis steht immer unten */ } });
  }, [zuruecksetzen]);
  useEffect(() => () => { eingabe.current?.abbauen(); }, []);

  const trifft = (e: React.PointerEvent<HTMLDivElement>) => {
    const m = motor.current;
    if (!m) return null;
    const r = e.currentTarget.getBoundingClientRect();
    const i = m.treffer(e.clientX - r.left, e.clientY - r.top, e.pointerType === 'mouse' ? 14 : 24);
    return i === null ? null : layout.ids[i] ?? null;
  };
  const zeigerBewegt = (e: React.PointerEvent<HTMLDivElement>) => {
    if (eingabe.current?.zieht()) { if (hover) zeige(null); return; }
    if ((e.target as HTMLElement).closest('button,a,input,details')) return;
    const id = trifft(e);
    if (id !== hover) zeige(id);
  };
  const tippen = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button,a,input,details')) return;
    if (eingabe.current?.warZiehen()) return;
    const id = trifft(e);
    waehle(id);
  };

  // Suche „/“: Taste fokussiert das Feld, Enter wählt den besten Treffer.
  const sucheFeld = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey) return;
      const a = document.activeElement as HTMLElement | null;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
      e.preventDefault(); sucheFeld.current?.focus();
    };
    window.addEventListener('keydown', t);
    return () => window.removeEventListener('keydown', t);
  }, []);
  const treffer = useMemo(() => {
    const q = suche.trim().toLowerCase();
    if (!q) return [];
    return punkte.filter(p => p.titel.toLowerCase().includes(q)).slice(0, 6);
  }, [punkte, suche]);

  const gesamt = punkte.length;
  const notizen = useMemo(() => punkte.filter(p => p.art === 'notiz').length, [punkte]);
  // Antwort zuerst (23.12.): welche Bahnen in den letzten sieben Tagen wachsen.
  const waechst = useMemo(() => wachstum(bahnen, id => nachId.get(id)?.datum, heuteTag()), [bahnen, nachId]);
  const glas = { background: LICHT_GLAS.flaeche, border: `1px solid ${VISION.rand}`, borderRadius: 14, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } as const;
  const knopf = { minHeight: 44, minWidth: 44, padding: '0 14px', borderRadius: 999, border: `1px solid ${VISION.rand}`, background: LICHT_GLAS.flaeche, color: FARBE.ink, fontFamily: 'inherit', fontSize: 14, cursor: 'pointer' } as const;
  const fokus = fokusBahn ? bahnen.find(b => b.key === fokusBahn) ?? null : null;
  const aktivBahn = aktivPunkt ? bahnVon.get(aktivPunkt.id) : undefined;
  const aktivLive = aktivPunkt ? aktivNach.get(aktivPunkt.id) : undefined;

  if (!mitGl) return <Leer symbol="◌">Dieses Gerät zeigt keine 3D-Grafik — nimm „Netz“, dort ist dasselbe Brain zu sehen.</Leer>;

  return (
    <div data-brain-system="" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10 }}>
      {/* Antwort-Zeile und Legende: was das Bild sagt, bevor man hineinschaut. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 16px', fontSize: 14, color: FARBE.inkDim }}>
        <span role="status" style={{ color: FARBE.ink }}>
          {gesamt.toLocaleString('de-DE')} Einträge auf {bahnen.length} {bahnen.length === 1 ? 'Bahn' : 'Bahnen'}
          <span style={{ color: waechst.length ? akzent : FARBE.inkDim }}> · {wachstumSatz(waechst)}</span>
        </span>
        <span aria-label="Legende" style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 13 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden style={{ width: 5, height: 5, borderRadius: 999, background: FARBE.inkDim }} />
            <span aria-hidden style={{ width: 9, height: 9, borderRadius: 999, background: FARBE.ink, boxShadow: TIEF.schein(FARBE.ink, 10) }} />
            größer = mehr Verbindungen, heller = frischer
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden style={{ width: 10, height: 10, borderRadius: 999, border: `1.5px solid ${TIEF.rand(akzent)}` }} /> gerade aktiv
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden style={{ width: 16, height: 1.5, background: TIEF.rand(akzent) }} /> Verknüpfung (beim Zeigen)
          </span>
        </span>
      </div>
      <div ref={flaecheSetzen} tabIndex={0} role="group"
        aria-label={`Brain als Sonnensystem: ${gesamt} Einträge auf ${bahnen.length} Bahnen um die Erde. Ziehen dreht und neigt, Pinch oder Taste plus Mausrad zoomt, Schrägstrich sucht.`}
        onPointerMove={zeigerBewegt} onPointerLeave={() => zeige(null)} onPointerUp={tippen}
        onPointerDown={() => { if (rundflug) setRundflug(false); }}
        style={{ position: 'relative', width: '100%', height: handy ? '78vh' : hoehe, cursor: hover ? 'pointer' : 'grab', touchAction: gezoomt ? 'none' : 'pan-y', overflow: 'hidden', userSelect: 'none', WebkitUserSelect: 'none', borderRadius: 18 }}>
        {/* Nebel hinter den Sternen — weich, aus den Lichtfarben des Modus; die Mitte bleibt frei für die Erde. Gegen Stufen in den
            dunklen Verläufen: sanft auslaufende Stopps und ein feines Rauschen darüber (globals.css › .brain-system-nebel::after). */}
        <div aria-hidden className="brain-system-nebel" style={{
          position: 'absolute', inset: '-10%', pointerEvents: 'none',
          background: [
            `radial-gradient(38% 30% at 36% 34%, ${VISION[modus].licht[2]}22, ${VISION[modus].licht[2]}0c 45%, transparent 72%)`,
            `radial-gradient(34% 26% at 66% 30%, ${VISION[modus].licht[0]}1c, ${VISION[modus].licht[0]}0a 45%, transparent 74%)`,
            `radial-gradient(46% 22% at 54% 70%, ${VISION[modus].licht[4]}16, ${VISION[modus].licht[4]}08 45%, transparent 72%)`,
          ].join(', '),
          filter: 'blur(24px)',
        }} />
        <div aria-hidden className="brain-system-korn" />
        <Kugel name="brain-system" art="brain" daten={layout.daten} zustand={RUHE}
          optionen={{ neigung: 0.58, fuellung: handy ? 0.95 : 1.32, drehTempo: 0.018, grund: 1, tiefe: 0.35, punktPx: handy ? 3.4 : 4.2, zeigerRadius: 0.05, flare: 0.03, bloom: 1.5, flaecheBezug: FLAECHE_BEZUG }}
          nachBild={nachBild} onMotor={m => { motor.current = m; }} bedienbar beiKamera={beiKamera}
          rueckfall={<Rueckfall aus={() => setMitGl(false)} />} />
        <canvas ref={linien} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />

        {/* Mitte: was hier um die Erde kreist. */}
        <div ref={mitteSchild} aria-hidden style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', textAlign: 'center', whiteSpace: 'nowrap', fontSize: 11, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: FARBE.ink, textShadow: HIMMEL_SCHRIFT.schatten }}>
          Brain
          <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: '.08em', color: FARBE.inkDim, marginTop: 2 }}>{gesamt.toLocaleString('de-DE')} Einträge · {bahnen.length} Bahnen</div>
        </div>

        {/* Namen der Bahnen — Klick hebt die Bahn hervor (noch ein Klick: wieder alle). */}
        {bahnen.map(b => (
          <button key={b.key} type="button" ref={el => { if (el) schilder.current.set(b.key, el); else schilder.current.delete(b.key); }}
            onClick={() => { setRundflug(false); setFokusBahn(f => (f === b.key ? null : b.key)); }}
            aria-pressed={fokusBahn === b.key} aria-label={`Bahn ${b.name}: ${b.ids.length} Einträge — ${fokusBahn === b.key ? 'alle Bahnen zeigen' : 'hervorheben'}`}
            style={{
              position: 'absolute', left: 0, top: 0, transform: 'translate(-9999px, 0)', minHeight: 32, padding: '0 8px', border: 'none', background: 'transparent', cursor: 'pointer',
              fontFamily: 'inherit', fontSize: 12, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', whiteSpace: 'nowrap',
              color: farbe.get(b.key), opacity: fokusBahn && fokusBahn !== b.key ? 0.45 : 1, transition: 'opacity .4s ease, transform .12s linear', textShadow: HIMMEL_SCHRIFT.schattenStark,
            }}>
            {b.name} <span style={{ color: FARBE.inkDim, fontVariantNumeric: 'tabular-nums' }}>{b.ids.length}</span>
          </button>
        ))}

        {/* Oben links: Suche. */}
        <div style={{ position: 'absolute', left: 12, top: 12, width: 'min(320px, 60%)', zIndex: 3 }}>
          <input ref={sucheFeld} value={suche} onChange={e => setSuche(e.target.value)} placeholder="Im Brain suchen  /" aria-label="Im Brain suchen"
            onKeyDown={e => { if (e.key === 'Enter' && treffer[0]) { waehle(treffer[0].id); setSuche(''); } if (e.key === 'Escape') { setSuche(''); e.currentTarget.blur(); e.preventDefault(); } }}
            style={{ ...glas, width: '100%', minHeight: 44, padding: '0 14px', color: FARBE.ink, fontSize: 16, fontFamily: 'inherit' }} />
          {treffer.length > 0 && (
            <ul style={{ ...glas, listStyle: 'none', margin: '6px 0 0', padding: 4 }}>
              {treffer.map(p => (
                <li key={p.id}><button type="button" onClick={() => { waehle(p.id); setSuche(''); }}
                  style={{ width: '100%', minHeight: 40, textAlign: 'left', padding: '0 10px', border: 'none', background: 'transparent', color: FARBE.ink, fontFamily: 'inherit', fontSize: 14, cursor: 'pointer', borderRadius: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <span style={{ color: farbe.get(bahnVon.get(p.id)?.key ?? '') }}>●</span> {p.titel} <span style={{ color: FARBE.inkLeise }}>· {ART_NAME[p.art].ein}</span>
                </button></li>
              ))}
            </ul>
          )}
        </div>

        {/* Oben rechts: Live-Uhr und Einstellungen (eingeklappt). */}
        <div style={{ position: 'absolute', right: 12, top: handy ? 72 : 12, zIndex: 3, display: 'grid', justifyItems: 'end', gap: 8 }}>
          <div aria-label="Live" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, letterSpacing: '.14em', color: FARBE.ink, textShadow: HIMMEL_SCHRIFT.schatten }}>
            <span className="brain-system-live" style={{ width: 8, height: 8, borderRadius: 999, background: akzent, boxShadow: `0 0 10px ${akzent}` }} /> LIVE <span ref={uhr} style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500, color: FARBE.inkDim }} />
          </div>
          <details style={{ ...glas, padding: '0 4px', minWidth: 200 }}>
            <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', padding: '0 10px', cursor: 'pointer', fontSize: 14, color: FARBE.ink }}>Einstellungen</summary>
            <div style={{ display: 'grid', gap: 8, padding: '4px 8px 10px' }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: FARBE.inkLeise }}>Bahnen nach</div>
              <div role="group" aria-label="Bahnen nach" style={{ display: 'flex', gap: 6 }}>
                {(['bereich', 'ordner'] as const).map(gr => (
                  <button key={gr} type="button" aria-pressed={einst.gruppe === gr} onClick={() => aendere({ gruppe: gr })}
                    style={{ ...knopf, borderColor: einst.gruppe === gr ? `${akzent}99` : VISION.rand, color: einst.gruppe === gr ? akzent : FARBE.inkDim }}>
                    {gr === 'bereich' ? 'Bereich' : 'Ordner'}
                  </button>
                ))}
              </div>
              <button type="button" aria-pressed={einst.namen} onClick={() => aendere({ namen: !einst.namen })} style={{ ...knopf, justifySelf: 'start', color: einst.namen ? akzent : FARBE.inkDim }}>
                Namen der Bahnen {einst.namen ? 'an' : 'aus'}
              </button>
              <button type="button" aria-pressed={rundflug} onClick={() => setRundflug(r => !r)} style={{ ...knopf, justifySelf: 'start', color: rundflug ? akzent : FARBE.inkDim }}>
                Rundflug {rundflug ? 'läuft' : 'starten'}
              </button>
            </div>
          </details>
        </div>

        {/* Unten links: was gerade im Brain passiert. */}
        <div style={{ position: 'absolute', right: 12, bottom: 68, zIndex: 3, width: 'min(320px, 38%)', display: 'grid', gap: 6 }}>
          {fokus && (
            <div role="status" style={{ ...glas, padding: '10px 14px', fontSize: 14, color: FARBE.ink }}>
              <span style={{ color: farbe.get(fokus.key), fontWeight: 700 }}>{fokus.name}</span> · {fokus.ids.length} Einträge
              {fokus.ids[0] && nachId.get(fokus.ids[0]) ? <div style={{ color: FARBE.inkDim, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Zuletzt: {nachId.get(fokus.ids[0])!.titel}</div> : null}
            </div>
          )}
          <div style={{ ...glas, padding: '8px 6px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: FARBE.inkLeise, padding: '0 8px 4px' }}>Gerade im Brain</div>
            {aktiv.length ? aktiv.slice(0, 3).map(a => {
              const p = nachId.get(a.id);
              if (!p) return null;
              return (
                <button key={a.id} type="button" onClick={() => waehle(a.id)} style={{ display: 'flex', width: '100%', boxSizing: 'border-box', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 8px', border: 'none', background: 'transparent', color: FARBE.ink, fontFamily: 'inherit', fontSize: 13, cursor: 'pointer', borderRadius: 10, textAlign: 'left' }}>
                  <span style={{ width: 7, height: 7, borderRadius: 999, background: akzent, flex: 'none' }} />
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ereignisName(a.ereignis)} · {p.titel}</span>
                  <span style={{ color: FARBE.inkLeise, whiteSpace: 'nowrap' }}>{vorWann(a.am, Date.now())}</span>
                </button>
              );
            }) : <div style={{ fontSize: 13, color: FARBE.inkDim, padding: '2px 8px 4px' }}>In den letzten drei Tagen kam nichts Neues an.</div>}
          </div>
        </div>

        {/* Unten rechts: Zoom. */}
        <div style={{ position: 'absolute', right: 12, bottom: 12, zIndex: 3, display: 'flex', gap: 8 }}>
          {veraendert && <button type="button" onClick={zuruecksetzen} style={knopf}>Zurücksetzen</button>}
          <button type="button" aria-label="Herauszoomen" disabled={!gezoomt} onClick={() => motor.current?.zoome(1 / TASTE_ZOOM)} style={{ ...knopf, padding: 0, opacity: gezoomt ? 1 : 0.45 }}>−</button>
          <button type="button" aria-label="Hineinzoomen" disabled={amMax} onClick={() => motor.current?.zoome(TASTE_ZOOM)} style={{ ...knopf, padding: 0, opacity: amMax ? 0.45 : 1 }}>+</button>
        </div>

        {/* Karte des gezeigten Eintrags. */}
        <div ref={karte} style={{ ...glas, position: 'absolute', left: 0, top: 0, zIndex: 4, width: 260, visibility: 'hidden', padding: '10px 14px', pointerEvents: auswahl ? 'auto' : 'none',
          borderColor: aktivBahn ? `${farbe.get(aktivBahn.key)}66` : VISION.rand }}>
          {aktivPunkt && <>
            <div style={{ fontSize: 15, fontWeight: 650, color: FARBE.ink, lineHeight: 1.35, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{aktivPunkt.titel}</div>
            <div style={{ fontSize: 13, color: FARBE.inkDim, marginTop: 3 }}>
              <span style={{ color: aktivBahn ? farbe.get(aktivBahn.key) : FARBE.ink }}>{ART_NAME[aktivPunkt.art].ein}</span>{aktivBahn ? ` · ${aktivBahn.name}` : ''} · {aktivNachbarn.length} {aktivNachbarn.length === 1 ? 'Verbindung' : 'Verbindungen'} · {datumText(aktivPunkt.datum)}
            </div>
            {aktivLive && <div style={{ fontSize: 13, color: akzent, marginTop: 3 }}>{ereignisName(aktivLive.ereignis)} · {vorWann(aktivLive.am, Date.now())}</div>}
            {auswahl === aktivPunkt.id && (
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" onClick={() => oeffnen(wegFuer(aktivPunkt), aktivPunkt.titel)} style={{ ...knopf, color: akzent, borderColor: `${akzent}80` }}>Öffnen ›</button>
                <button type="button" onClick={() => fragen(aktivPunkt)} style={knopf}>{ASSISTENT_NAME} fragen</button>
              </div>
            )}
          </>}
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 13, color: FARBE.inkLeise, textAlign: 'center' }}>
        {notizen ? `${notizen.toLocaleString('de-DE')} Notizen aus Obsidian · ` : ''}Ziehen dreht und neigt · Klick auf einen Stern zeigt seine Verknüpfungen · Klick auf eine Bahn zeigt ihre neuesten Einträge · / sucht
      </p>

      {/* Dieselben Bahnen als Liste — für Tastatur und Vorleser. */}
      <details style={{ borderTop: `1px solid ${VISION.rand}`, paddingTop: 8 }}>
        <summary style={{ cursor: 'pointer', fontSize: 14, color: FARBE.inkDim, minHeight: 40, display: 'flex', alignItems: 'center' }}>Alle Bahnen als Liste ({bahnen.length})</summary>
        {bahnen.map(b => (
          <div key={b.key} style={{ margin: '8px 0' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: farbe.get(b.key) }}>{b.name} · {b.ids.length}</div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {b.ids.slice(0, 12).map(id => { const p = nachId.get(id); return p ? (
                <li key={id}><button type="button" onClick={() => oeffnen(wegFuer(p), p.titel)} style={{ minHeight: 40, border: 'none', background: 'transparent', color: FARBE.ink, fontFamily: 'inherit', fontSize: 14, cursor: 'pointer', padding: '0 4px', textAlign: 'left' }}>{p.titel} <span style={{ color: FARBE.inkLeise }}>· {ART_NAME[p.art].ein}</span></button></li>
              ) : null; })}
              {b.ids.length > 12 && <li style={{ fontSize: 13, color: FARBE.inkLeise, padding: '2px 4px' }}>… und {b.ids.length - 12} weitere — im Netz oder über die Suche.</li>}
            </ul>
          </div>
        ))}
      </details>
    </div>
  );
}

function Rueckfall({ aus }: { aus: () => void }) {
  useEffect(() => { aus(); }, [aus]);
  return null;
}
