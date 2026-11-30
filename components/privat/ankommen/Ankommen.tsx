'use client';

// ─── Ankommen — der geführte erste Start der privaten App (29.11.) ──────────────────────────────────────────────────────────────────
// Ein Schritt je Bildschirm, Maki führt. Jeder Schritt bindet den VORHANDENEN Baustein ein (zweiter Faktor, Gesundheits-Einwilligung,
// „Euer Start“, iCloud, WHOOP, Verantwortlicher, 2FA-Pflicht) — keine eigenen Datenwege. Gemerkt wird nur die Spur (`/api/ankommen`).
// Adresse `?schritt=<id>` (Gleichrangiges tauschen = replace). Regeln rein in lib/ankommen/schritte.ts. Namen nur aus dem Konto.

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MakiFigur } from '@/components/os/maki/MakiFigur';
import type { MakiZustand } from '@/components/os/maki/figur';
import { PaarStartKarte } from '@/components/os/familie/PaarStartKarte';
import { IcloudVerbindung } from '@/components/os/kalender/IcloudVerbindung';
import { WhoopKarte } from '@/components/os/gesundheit/WhoopKarte';
import { VerantwortlicherKarte, type EinrichtungAntwort } from '@/components/os/datenschutz/Verantwortlicher';
import { ZugangEinstellungen } from '@/components/os/ZugangEinstellungen';
import { WEG } from '@/lib/wege';
import { nachOben } from '@/components/os/Verlauf';
import { istAnkommenId, naechsterSchritt, schritteFuer, type AnkommenId, type AnkommenStand } from '@/lib/ankommen/schritte';
import { ZweiFaktorEinrichten } from './ZweiFaktorEinrichten';
import { GesundheitStufen } from './GesundheitStufen';

interface Ich { name: string; zweiterFaktorAn?: boolean; rolle: 'inhaber' | 'mitglied' }

const json = (url: string, body?: unknown) => fetch(url, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => ({ status: r.status, d: await r.json().catch(() => ({})) }))
  .catch(() => ({ status: 0, d: {} as Record<string, unknown> }));

export function Ankommen() {
  const router = useRouter();
  const suche = useSearchParams();
  const [stand, setStand] = useState<AnkommenStand | null>(null);
  const [inhaber, setInhaber] = useState(false);
  const [ich, setIch] = useState<Ich | null>(null);
  const [fehler, setFehler] = useState('');

  const laden = useCallback(async () => {
    const [a, k] = await Promise.all([json('/api/ankommen'), json('/api/konto/ich')]);
    if (a.status !== 200) { setFehler('Der Start lässt sich gerade nicht laden. Bitte gleich noch einmal.'); return; }
    setStand((a.d as { stand: AnkommenStand }).stand);
    setInhaber(!!(a.d as { inhaber?: boolean }).inhaber);
    const i = (k.d as { ich?: Ich }).ich;
    if (i) setIch(i);
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const liste = useMemo(() => schritteFuer(inhaber), [inhaber]);
  const gewuenscht = suche.get('schritt');
  const aktuell: AnkommenId | null = !stand ? null
    : istAnkommenId(gewuenscht) && liste.some(s => s.id === gewuenscht) ? gewuenscht : naechsterSchritt(stand, inhaber);
  const index = aktuell ? liste.findIndex(s => s.id === aktuell) : -1;
  const schritt = index >= 0 ? liste[index] : null;

  // Neuer Schritt beginnt oben — der Inhalt rollt in <main> (nachOben), das Fenster nur als Rückfall.
  const gehe = (id: AnkommenId) => { router.replace(`/os/ankommen?schritt=${id}`, { scroll: false }); nachOben(); window.scrollTo?.({ top: 0 }); };

  async function weiter(uebersprungen = false) {
    if (!schritt) return;
    setFehler('');
    if (schritt.id === 'fertig') {
      const r = await json('/api/ankommen', { aktion: 'fertig' });
      if (r.status !== 200) { setFehler('Das hat nicht geklappt — bitte noch einmal.'); return; }
      router.push(WEG.heute());
      return;
    }
    const r = await json('/api/ankommen', { aktion: 'schritt', id: schritt.id, uebersprungen });
    if (r.status !== 200) { setFehler((r.d as { error?: string }).error ?? 'Das hat nicht geklappt — bitte noch einmal.'); return; }
    setStand((r.d as { stand: AnkommenStand }).stand);
    const nach = liste[index + 1];
    if (nach) gehe(nach.id);
  }
  async function vonVorn() {
    const r = await json('/api/ankommen', { aktion: 'neu' });
    if (r.status === 200) { setStand((r.d as { stand: AnkommenStand }).stand); gehe(liste[0].id); }
  }

  if (fehler && !stand) return <div className="zh-raum"><p className="zh-leise" role="alert">{fehler}</p></div>;
  if (!stand || !schritt) return <div className="zh-raum"><p className="zh-leise">Einen Moment …</p></div>;

  const vorname = (ich?.name ?? '').trim().split(/\s+/)[0] ?? '';
  const makiZustand: MakiZustand = schritt.id === 'fertig' ? 'freut' : schritt.id === 'willkommen' ? 'spricht' : 'bereit';
  // Ohne zweiten Faktor geht es im Schritt „Sicherheit“ nur mit bewusstem „Später“ weiter (Hinweis statt Sperre — ihr entscheidet).
  const sicherheitOffen = schritt.id === 'sicherheit' && !ich?.zweiterFaktorAn;

  return (
    <div className="zh-raum zh-ankommen">
      <nav aria-label="Schritte" className="zh-ankommen-schritte">
        {liste.map((s, i) => {
          const gesehen = !!stand.schritte[s.id];
          return (
            <button key={s.id} type="button" onClick={() => gehe(s.id)} aria-current={s.id === schritt.id ? 'step' : undefined}
              className={`zh-ankommen-punkt${s.id === schritt.id ? ' zh-an' : ''}${gesehen ? ' zh-gesehen' : ''}`} title={s.kurz}>
              <span aria-hidden>{gesehen && s.id !== schritt.id ? '✓' : i + 1}</span><span className="zh-ankommen-kurz">{s.kurz}</span>
            </button>
          );
        })}
      </nav>

      <header className="zh-ankommen-kopf">
        <span className="zh-ankommen-maki"><MakiFigur groesse={76} zustand={makiZustand} /></span>
        <div>
          <p className="zh-klein">Schritt {index + 1} von {liste.length}</p>
          <h1 className="zh-titel">{schritt.id === 'willkommen' && vorname ? `Hallo ${vorname} — schön, dass du da bist.` : schritt.titel}</h1>
          <p className="zh-leise" style={{ marginTop: 8, fontSize: 17, lineHeight: 1.55 }}>{schritt.satz}</p>
        </div>
      </header>

      <section className="zh-ankommen-inhalt" aria-label={schritt.titel}>
        {schritt.id === 'willkommen' && <Willkommen ich={ich} onName={n => setIch(i => (i ? { ...i, name: n } : i))} />}
        {schritt.id === 'sicherheit' && <ZweiFaktorEinrichten an={!!ich?.zweiterFaktorAn} onAn={() => void laden()} />}
        {schritt.id === 'gesundheit' && <GesundheitStufen />}
        {schritt.id === 'sichtbar' && <WerSiehtWas />}
        {schritt.id === 'paar' && <PaarStartKarte titel="Euer Start zu zweit" />}
        {schritt.id === 'verbinden' && <Verbinden />}
        {schritt.id === 'instanz' && <EuerOrt />}
        {schritt.id === 'fertig' && <Fertig />}
      </section>

      {fehler && <p className="zh-leise" role="alert" style={{ color: 'var(--zh-terrakotta-tief)' }}>{fehler}</p>}

      <footer className="zh-ankommen-fuss">
        {index > 0 ? <button type="button" className="zh-pille" onClick={() => gehe(liste[index - 1].id)}>Zurück</button> : <span />}
        <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {(schritt.ueberspringbar || sicherheitOffen) && <button type="button" className="zh-pille" onClick={() => void weiter(true)}>{sicherheitOffen ? 'Später einrichten' : 'Überspringen'}</button>}
          <button type="button" className="zh-knopf zh-ankommen-weiter" disabled={sicherheitOffen} onClick={() => void weiter(false)}>
            {schritt.id === 'fertig' ? 'Los geht’s' : schritt.id === 'willkommen' ? 'Los' : 'Weiter'}
          </button>
        </span>
      </footer>

      {stand.fertigAm && schritt.id !== 'fertig' && (
        <p className="zh-leise" style={{ fontSize: 14 }}>Du bist schon angekommen — hier kannst du jederzeit etwas nachholen. <button type="button" className="zh-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }} onClick={() => void vonVorn()}>Noch einmal von vorn</button></p>
      )}
    </div>
  );
}

// ── Schritt 1 · Willkommen: Name bestätigen ─────────────────────────────────────────────────────────────────────────────────────
function Willkommen({ ich, onName }: { ich: Ich | null; onName: (n: string) => void }) {
  const [name, setName] = useState(ich?.name ?? '');
  const [meldung, setMeldung] = useState('');
  useEffect(() => { if (ich?.name) setName(ich.name); }, [ich?.name]);
  async function speichern() {
    const n = name.trim();
    if (n.length < 2 || n.length > 80) { setMeldung('Bitte 2 bis 80 Zeichen.'); return; }
    const r = await fetch('/api/konto/ich', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: n }) }).catch(() => null);
    if (r?.ok) { onName(n); setMeldung('Gespeichert.'); } else setMeldung('Das hat nicht geklappt.');
  }
  return (
    <div className="zh-frage" style={{ display: 'grid', gap: 12 }}>
      <label className="zh-klein" htmlFor="ankommen-name">So nenne ich dich</label>
      <form style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }} onSubmit={e => { e.preventDefault(); void speichern(); }}>
        <input id="ankommen-name" className="zh-feld" value={name} onChange={e => setName(e.target.value)} autoComplete="name" />
        <button type="submit" className="zh-pille" disabled={!ich || name.trim() === ich.name}>Speichern</button>
      </form>
      {meldung && <p className="zh-leise" style={{ fontSize: 14 }}>{meldung}</p>}
      <ul className="zh-ankommen-liste">
        <li><strong>Wir</strong> — eure Frage des Tages, Danke sagen, Date-Abend und Wochen-Check.</li>
        <li><strong>Zuhause</strong> — Termine, Einkauf, Rituale und wer was trägt.</li>
        <li><strong>Ich</strong> — dein Journal, deine Gesundheit, deine Ziele. Gehört nur dir.</li>
      </ul>
    </div>
  );
}

// ── Schritt 4 · Wer sieht was (Regeln, wie sie im Server gelten) ─────────────────────────────────────────────────────────────────────
function WerSiehtWas() {
  const zeilen: { titel: string; text: string }[] = [
    { titel: 'Nur du', text: 'Dein Journal, deine Gesundheitswerte (solange du sie nicht teilst) und alles, was du als „nur ich“ markierst.' },
    { titel: 'Ihr beide', text: 'Termine, Einkauf, Rituale, Aufgaben der Familie, eure Ziele, der Familienchat.' },
    { titel: 'Erst nach dir', text: 'Die Antwort deines Partners auf die Frage des Tages siehst du erst, wenn du selbst geantwortet hast.' },
    { titel: 'Nur mit deinem Okay', text: 'Deine Gesundheitswerte für deinen Partner — die dritte Stufe im Schritt davor und unter Konto mit ihm geteilt. Und alles, was Maki in deinem Namen anlegen würde.' },
    { titel: 'Maki', text: 'Arbeitet immer für die Person, die fragt, und sieht nie mehr als sie selbst. Gespräche mit Maki gehören dir.' },
    { titel: 'Niemand sonst', text: 'Diese App ist nur für euch: eigener Server in Deutschland, keine Werbung, kein Verkauf von Daten — und strikt getrennt vom Geschäft.' },
  ];
  return (
    <ul className="zh-liste">
      {zeilen.map(z => (
        <li key={z.titel}><div className="zh-zeile" style={{ alignItems: 'flex-start' }}><span className="zh-zeile-text"><strong style={{ display: 'block', marginBottom: 2 }}>{z.titel}</strong><span className="zh-leise">{z.text}</span></span></div></li>
      ))}
    </ul>
  );
}

// ── Schritt 6 · Verbinden (jedes Stück einzeln, alles freiwillig) ─────────────────────────────────────────────────────────────────────
function Verbinden() {
  return (
    <div className="zh-karten">
      <div className="zh-frage" style={{ display: 'grid', gap: 8 }}>
        <span className="zh-klein">Kalender</span>
        <p className="zh-leise">Deine iCloud-Termine erscheinen in eurem Kalender, damit ihr beide seht, was ansteht. Du wählst, welche Kalender dazugehören.</p>
        <IcloudVerbindung />
      </div>
      <div className="zh-frage" style={{ display: 'grid', gap: 8 }}>
        <span className="zh-klein">Ziele fürs Jahr</span>
        <p className="zh-leise">Was willst du dieses Jahr erreichen — für dich und mit euch? Ein, zwei Ziele genügen für den Anfang.</p>
        <Link className="zh-link" href={WEG.jahr()} target="_blank" rel="noopener">Ziele anlegen ›</Link>
      </div>
      <div className="zh-frage" style={{ display: 'grid', gap: 8 }}>
        <span className="zh-klein">WHOOP</span>
        <p className="zh-leise">Schlaf und Erholung direkt von deinem Band. Geht erst, wenn du im Schritt Gesundheit die erste Stufe erlaubt hast.</p>
        <WhoopKarte eingebettet />
      </div>
    </div>
  );
}

// ── Schritt 7 · Euer Ort (nur Inhaber): Verantwortlicher + zweiter Faktor für alle ───────────────────────────────────────────────────
function EuerOrt() {
  const [d, setD] = useState<EinrichtungAntwort | null>(null);
  const laden = useCallback(() => { void fetch('/api/datenschutz/einrichtung', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(x => setD(x)).catch(() => setD(null)); }, []);
  useEffect(() => { laden(); }, [laden]);
  return (
    <div className="zh-karten">
      <p className="zh-leise">Der Verantwortliche steht im Impressum und im Datenschutzhinweis eurer Seite. Ohne ihn zeigt die Seite kein Impressum und nimmt keine Anfragen an.</p>
      {d ? <VerantwortlicherKarte d={d} onGeaendert={laden} privat /> : <p className="zh-leise">Einen Moment …</p>}
      <ZugangEinstellungen i={1} />
    </div>
  );
}

function Fertig() {
  return (
    <div className="zh-frage" style={{ display: 'grid', gap: 10 }}>
      <span className="zh-klein">Drei Ideen für heute</span>
      <ul className="zh-ankommen-liste">
        <li><Link className="zh-link" href="/os?raum=wir">Die Frage des Tages beantworten ›</Link></li>
        <li><Link className="zh-link" href="/os?raum=wir">Deinem Partner Danke sagen ›</Link></li>
        <li><Link className="zh-link" href="/os?raum=zuhause">Etwas auf die Einkaufsliste setzen ›</Link></li>
      </ul>
    </div>
  );
}
