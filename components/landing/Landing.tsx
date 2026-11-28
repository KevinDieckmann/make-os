// ─── Landingpage der privaten App (28.11.) — der Aufbau ─────────────────────────────────────────────────────────────────────────────
// Private Planung für Unternehmer-Paare: Beziehung, Gesundheit & Sport, Routinen, Ziele je Person, feste Paarzeiten, Wochen-Check zu zweit,
// Essen & Einkauf — mit Maki als freundlichem Begleiter. Verkauft wird über die Warteliste; nichts geht automatisch raus.
// Bewusst ohne Preise, Zahlen, Stimmen oder Termine (nichts Erfundenes). Keine Namen, keine privaten Inhalte, keine externen Quellen.
// Datenschutzhinweis zur Warteliste direkt auf der Seite (Verantwortlicher aus der Einrichtung) — Hinweis, keine Rechtsberatung.

import Link from 'next/link';
import { Heart, HeartPulse, Repeat, Target, CalendarHeart, ClipboardCheck, ShoppingBasket, Sparkles, Lock, ShieldCheck, Handshake, MessageCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { MakiEinflug } from './MakiEinflug';
import { WartelisteFormular } from './WartelisteFormular';
import s from './landing.module.css';

/** Impressum der Gesellschaft (fester Ort auf der Website der Gesellschaft). */

const BEREICHE: { titel: string; text: string; icon: ReactNode; ton?: 'rose' | 'lav' }[] = [
  { titel: 'Euer Chat', text: 'Nur ihr zwei, ohne Werbung, auf eurer eigenen Instanz. Dringend heißt dringend: bleibt oben, bis die andere Seite „gesehen“ tippt — und aus jeder Nachricht wird mit einem Tipp eine Aufgabe.', icon: <MessageCircle size={20} />, ton: 'rose' },
  { titel: 'Beziehung', text: 'Kleine Gesten, gute Nachrichten, Dates — damit im vollen Kalender Platz für euch beide bleibt.', icon: <Heart size={20} />, ton: 'rose' },
  { titel: 'Gesundheit & Sport', text: 'Training, Erholung und Schlaf im Blick — jede und jeder für sich, geteilt nur, wenn ihr wollt.', icon: <HeartPulse size={20} /> },
  { titel: 'Routinen', text: 'Was euch guttut, wird zur Gewohnheit: täglich, wöchentlich, so wie es zu eurem Leben passt.', icon: <Repeat size={20} /> },
  { titel: 'Ziele je Person', text: 'Eigene Ziele und gemeinsame — sichtbar, ohne Druck, mit dem nächsten kleinen Schritt.', icon: <Target size={20} />, ton: 'lav' },
  { titel: 'Feste Paarzeiten', text: 'Zeit zu zweit steht im Kalender wie ein wichtiger Termin — und rutscht nicht mehr nach hinten.', icon: <CalendarHeart size={20} />, ton: 'rose' },
  { titel: 'Wochen-Check zu zweit', text: 'Einmal die Woche kurz zusammensetzen: Was lief gut, was steht an, was braucht ihr voneinander?', icon: <ClipboardCheck size={20} /> },
  { titel: 'Essen & Einkauf', text: 'Wochenplan, Lieblingsgerichte und eine gemeinsame Einkaufsliste — am Handy, zu zweit.', icon: <ShoppingBasket size={20} /> },
  { titel: 'Maki', text: 'Euer freundlicher Begleiter: erinnert sanft, schlägt Ideen vor und spielt auch mal mit euch.', icon: <Sparkles size={20} />, ton: 'lav' },
];

export function Landing({ name, absender, impressum, angemeldet, hinweis, stempel }: {
  name: string;
  /** Die Gesellschaft hinter dem Angebot (lib/einheiten.ts `UG_NAME`). */
  absender: string;
  /** Impressum der Instanz (`MAKE_OS_IMPRESSUM_URL`) — ohne Angabe kein Link. */
  impressum: string | null;
  angemeldet: boolean;
  /** Zeilen des Datenschutzhinweises — null: Warteliste noch nicht eingerichtet (kein Formular). */
  hinweis: string[] | null;
  stempel: string | null;
}) {
  return (
    <main className={s.seite}>
      <div className={s.innen}>
        <header className={s.kopf}>
          <span className={s.marke}>{name}<span>.</span></span>
          <Link className={s.anmelden} href={angemeldet ? '/os' : '/anmelden'}>{angemeldet ? 'Zur App' : 'Anmelden'}</Link>
        </header>

        <section className={s.held}>
          <div>
            <p className={s.zeile}>Für Unternehmer-Paare</p>
            <h1 className={s.titel}>Private Planung — <em>nur für euch zwei.</em></h1>
            <p className={s.lead}>Ihr baut Unternehmen auf. {name} hält das Private zusammen: Beziehung, Gesundheit, Routinen und Ziele an einem ruhigen Ort — getrennt vom Geschäft.</p>
            <div className={s.knoepfe}>
              <a className={s.haupt} href="#warteliste">Auf die Warteliste</a>
              <a className={s.zweit} href="#bereiche">Was drin ist</a>
            </div>
          </div>
          <MakiEinflug gruss="Hallo, ich bin Maki!" />
        </section>

        <section className={s.abschnitt} id="bereiche" aria-labelledby="bereiche-titel">
          <h2 className={s.ueber} id="bereiche-titel">Alles, was euer Privates braucht</h2>
          <p className={s.unter}>Kein Dashboard voller Zahlen — sondern ein Ort, der euch näher zusammenbringt.</p>
          <div className={s.raster}>
            {BEREICHE.map(b => (
              <article key={b.titel} className={s.karte}>
                <div className={`${s.symbol} ${b.ton === 'rose' ? s.symbolRose : b.ton === 'lav' ? s.symbolLav : ''}`} aria-hidden="true">{b.icon}</div>
                <h3 className={s.karteTitel}>{b.titel}</h3>
                <p className={s.karteText}>{b.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={s.abschnitt} aria-labelledby="privat-titel">
          <h2 className={s.ueber} id="privat-titel">Privat bleibt privat</h2>
          <div className={s.versprechen}>
            <div className={s.punkt}><div className={s.symbol} aria-hidden="true"><Lock size={20} /></div><p><strong>Getrennt vom Geschäft</strong>Eine eigene, private Umgebung — keine Kundendaten, kein Vertrieb, keine Werbung.</p></div>
            <div className={s.punkt}><div className={`${s.symbol} ${s.symbolRose}`} aria-hidden="true"><Heart size={20} /></div><p><strong>Jede Person für sich</strong>Was nur dir gehört, sieht nur du. Geteilt wird, was ihr teilen wollt.</p></div>
            <div className={s.punkt}><div className={`${s.symbol} ${s.symbolLav}`} aria-hidden="true"><ShieldCheck size={20} /></div><p><strong>Ihr entscheidet</strong>Nichts geht ohne euer Okay nach draußen.</p></div>
          </div>
        </section>

        <section className={s.abschnitt} aria-labelledby="ablauf-titel">
          <h2 className={s.ueber} id="ablauf-titel">So geht es los</h2>
          <ol className={s.schritte}>
            <li><strong>Auf die Warteliste</strong>Namen und E-Mail genügen — gern ein paar Sätze zu euch.</li>
            <li><strong>Wir melden uns persönlich</strong>Sobald ein Platz frei wird, schreiben wir euch. Kein Newsletter, keine automatischen Mails.</li>
            <li><strong>Gemeinsamer Start</strong>Wir richten alles mit euch ein — in Ruhe, Schritt für Schritt.</li>
          </ol>
        </section>

        <section className={s.abschnitt} id="warteliste" aria-labelledby="warteliste-titel">
          <h2 className={s.ueber} id="warteliste-titel">Auf die Warteliste</h2>
          <p className={s.unter}>Wir nehmen nach und nach neue Paare auf und melden uns persönlich bei euch.</p>
          <div className={s.formKarte}>
            {hinweis && stempel ? (
              <>
                <WartelisteFormular stempel={stempel} />
                <details className={s.hinweis} id="datenschutz" open>
                  <summary>Datenschutzhinweis zur Warteliste</summary>
                  {hinweis.map(z => <p key={z}>{z}</p>)}
                </details>
              </>
            ) : (
              <p className={s.bald}><Handshake size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 8 }} />Die Warteliste öffnet in Kürze — schaut bald wieder vorbei.</p>
            )}
          </div>
        </section>

        <footer className={s.fuss}>
          <span>Ein Angebot der {absender}</span>
          <span style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            {impressum && <a href={impressum} rel="noopener noreferrer">Impressum</a>}
            {hinweis && <a href="#datenschutz">Datenschutz</a>}
          </span>
        </footer>
      </div>
    </main>
  );
}
