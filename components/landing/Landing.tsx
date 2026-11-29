// ─── Landingpage der privaten App (28.11., neu am 28.11. abends) — „nur für uns“ im Zuhause-CI ───────────────────────────────────────
// Auftrag 28.11.: verkaufsfähig, Marke „nur für uns“, für Eltern-Paare mit Business-Alltag — Beziehung der Eltern stärken, Familie & Kinder
// organisieren, Planung & Zukunft, Bewusstheit für sich selbst, ein abgeschalteter Ort außerhalb des Business. 29.11.: Gesundheit als eigener
// Abschnitt (wichtig für Unternehmer-Paare), Kinderbereich „bald“ (Wachstum & Mindset — in der App noch NICHT gebaut, steht im Bauplan),
// Tarife Paar / Familie (bis zu sechs Zugänge), monatlich oder jährlich — aber nur „bald verfügbar“: es gibt die Warteliste, verkauft wird nichts.
// Farben wie lib/make-one/zuhause.ts (nur als Variablen in landing.module.css), Überschriften Fraunces (--schrift-zuhause, lokal).
// Bewusst ohne erfundene Stimmen, Zahlen oder Termine. Keine Namen, keine privaten Inhalte, keine externen Quellen.

import Link from 'next/link';
import {
  Heart, MessageCircle, CalendarHeart, Target, Sparkles, Lock, ShieldCheck, Moon, Sun, Coffee, Sunset, Users,
  Baby, ShoppingBasket, Compass, NotebookPen, Leaf, Check, Handshake, HeartPulse, Salad, BedDouble, Footprints, Sprout, Brain, Star, Puzzle,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { MakiEinflug } from './MakiEinflug';
import { WartelisteFormular } from './WartelisteFormular';
import { DATENSCHUTZ_PFAD, IMPRESSUM_PFAD, euroText, jahresVorteil, type LandingPreise, type LandingTarif } from '@/lib/instanz/landing';
import s from './landing.module.css';

type Ton = 'terra' | 'salbei' | 'sand';

const SAEULEN: { titel: string; satz: string; punkte: string[]; icon: ReactNode; ton: Ton }[] = [
  {
    titel: 'Ihr zwei', satz: 'Die Beziehung der Eltern stärken — jeden Tag ein kleines Stück.', icon: <Heart size={22} />, ton: 'terra',
    punkte: ['Eine Frage am Tag, die euch wieder ins Gespräch bringt', 'Danke sagen und gute Nachrichten teilen', 'Feste Paarzeiten und Dates, die nicht nach hinten rutschen', 'Der Wochen-Check zu zweit: kurz, ehrlich, liebevoll'],
  },
  {
    titel: 'Eure Familie', satz: 'Das Leben mit Kindern organisiert — ohne dass einer alles im Kopf tragen muss.', icon: <Users size={22} />, ton: 'salbei',
    punkte: ['Euer Familienchat — ohne Werbung, nur für euch', 'Termine, wichtige Tage und Routinen der ganzen Familie', 'Aufgaben fair verteilt und sichtbar für beide', 'Essensplan und gemeinsame Einkaufsliste'],
  },
  {
    titel: 'Eure Zukunft', satz: 'Wohin wollt ihr als Familie? Ziele und Träume, die ihr wirklich angeht.', icon: <Compass size={22} />, ton: 'sand',
    punkte: ['Gemeinsame Ziele und eure eigenen', 'Euer Jahr mit Meilensteinen im Blick', 'Der nächste kleine Schritt statt großer Vorsätze', 'Was euch wichtig ist, steht über allem'],
  },
  {
    titel: 'Du selbst', satz: 'Bewusst bei dir ankommen — auch wenn draußen alles drängt.', icon: <Leaf size={22} />, ton: 'salbei',
    punkte: ['Ein ruhiger Tagesstart für dich', 'Journal und Gedanken, die nur dir gehören', 'Gesundheit, Bewegung und Erholung im Blick', 'Geteilt wird nur, was du teilen willst'],
  },
];

const TAG: { zeit: string; titel: string; text: string; icon: ReactNode }[] = [
  { zeit: 'Morgens', titel: 'Bei dir ankommen', text: 'Ein kurzer Tagesstart: Wie geht es dir, was ist heute wichtig — bevor das Geschäft ruft.', icon: <Sun size={18} /> },
  { zeit: 'Tagsüber', titel: 'Kurz abstimmen', text: 'Ein Satz im Familienchat, ein Tipp auf die Einkaufsliste — und keiner muss sich alles merken.', icon: <Coffee size={18} /> },
  { zeit: 'Abends', titel: 'Wieder zueinander', text: 'Eure Frage des Tages und ein Danke. Zwei Minuten, die den Abend verändern.', icon: <Sunset size={18} /> },
  { zeit: 'Sonntags', titel: 'Gemeinsam vorausdenken', text: 'Der Wochen-Check: Was lief gut, was steht an, was braucht ihr voneinander?', icon: <CalendarHeart size={18} /> },
];

const GESUNDHEIT: { titel: string; text: string; icon: ReactNode; ton: Ton }[] = [
  { titel: 'Schlaf & Erholung', text: 'Seht, wann es eng wird — und plant Pausen ein, bevor der Akku leer ist.', icon: <BedDouble size={20} />, ton: 'salbei' },
  { titel: 'Bewegung', text: 'Eure Trainings im Wochenplan, gern auch gemeinsam — damit Sport nicht der erste Termin ist, der ausfällt.', icon: <Footprints size={20} />, ton: 'terra' },
  { titel: 'Ernährung', text: 'Essensplan und Einkaufsliste für die ganze Familie — gesund essen, ohne jeden Tag neu zu überlegen.', icon: <Salad size={20} />, ton: 'sand' },
  { titel: 'Kopf & Stress', text: 'Ein kurzer Check, wie es dir geht. Muster erkennen, bevor aus Druck Dauerstress wird.', icon: <Brain size={20} />, ton: 'salbei' },
];

const KINDER: { titel: string; text: string; icon: ReactNode }[] = [
  { titel: 'Wachstum & Mindset', text: 'Kleine Impulse, die Neugier, Mut und Durchhalten stärken — passend zum Alter.', icon: <Sprout size={18} /> },
  { titel: 'Stärken entdecken', text: 'Was kann euer Kind besonders gut, was macht ihm Freude? Gemeinsam sichtbar machen.', icon: <Star size={18} /> },
  { titel: 'Routinen, die tragen', text: 'Morgens, abends, Hausaufgaben — klare Abläufe, die Kinder selbst abhaken.', icon: <Puzzle size={18} /> },
  { titel: 'Gesund groß werden', text: 'Bewegung, Schlaf und Vorsorgetermine der Kinder im Blick der Eltern.', icon: <HeartPulse size={18} /> },
];

const ENTHALTEN = ['Familienchat, Beziehung, Familie, Gesundheit, Ziele und Ich-Bereich', 'Maki, euer freundlicher Begleiter', 'Eure eigene, private Umgebung — ohne Werbung'];

function Tarif({ name, fuer, tarif, punkte, hervor, marke }: { name: string; fuer: string; tarif: LandingTarif; punkte: string[]; hervor?: boolean; marke?: string }) {
  const vorteil = jahresVorteil(tarif);
  return (
    <article className={`${s.preis} ${hervor ? s.preisHervor : ''}`}>
      {marke ? <span className={s.preisMarke}>{marke}</span> : null}
      <h3 className={s.preisName}>{name}</h3>
      <p className={s.betrag}><strong>{euroText(tarif.monatCent)}</strong><span>im Monat</span></p>
      <p className={s.jahr}>
        oder <strong>{euroText(tarif.jahrCent)}</strong> im Jahr
        {vorteil.monate > 0 ? <span className={s.jahrMarke}>{vorteil.monate === 1 ? 'ein Monat' : `${vorteil.monate} Monate`} geschenkt</span> : null}
      </p>
      <p className={s.preisFuer}>{fuer}</p>
      <ul className={s.liste}>{punkte.map(p => <li key={p}><Check size={16} aria-hidden="true" />{p}</li>)}</ul>
      <a className={hervor ? s.haupt : s.zweit} href="#warteliste">{hervor ? 'Auf die Warteliste' : 'Vormerken lassen'}</a>
    </article>
  );
}

function Bildmarke({ groesse = 28 }: { groesse?: number }) {
  // Zwei Ringe, die sich überschneiden — ihr zwei, ein gemeinsamer Ort. Farben über currentColor/Variablen der Seite.
  return (
    <svg width={groesse} height={groesse} viewBox="0 0 32 32" aria-hidden="true" className={s.bildmarke}>
      <circle cx="12" cy="16" r="8.5" fill="none" strokeWidth="3" className={s.ringA} />
      <circle cx="20" cy="16" r="8.5" fill="none" strokeWidth="3" className={s.ringB} />
    </svg>
  );
}

export function Landing({ name, absender, impressum, angemeldet, hinweis, stempel, preise }: {
  name: string;
  /** Die Gesellschaft hinter dem Angebot (lib/einheiten.ts `UG_NAME`). */
  absender: string;
  /** Externes Impressum der Instanz (`MAKE_OS_IMPRESSUM_URL`) — ohne Angabe die eigene Seite. */
  impressum: string | null;
  angemeldet: boolean;
  /** Zeilen des Datenschutzhinweises — null: Warteliste noch nicht eingerichtet (kein Formular). */
  hinweis: string[] | null;
  stempel: string | null;
  preise: LandingPreise;
}) {
  return (
    <main className={s.seite}>
      <div className={s.innen}>
        <header className={s.kopf}>
          <span className={s.marke}><Bildmarke />{name.toLocaleLowerCase('de-DE')}</span>
          <Link className={s.anmelden} href={angemeldet ? '/os' : '/anmelden'}>{angemeldet ? 'Zur App' : 'Anmelden'}</Link>
        </header>

        <section className={s.held}>
          <div>
            <p className={s.plakette}><span className={s.punktLeben} aria-hidden="true" />Bald verfügbar · Warteliste offen</p>
            <h1 className={s.titel}>Euer Zuhause für alles, <em>was nicht Business ist.</em></h1>
            <p className={s.lead}>Ihr führt ein Unternehmen, habt Familie und einen vollen Kalender. {name} ist der ruhige Ort daneben: für eure Beziehung, eure Kinder und eure gemeinsame Zukunft — abgeschaltet vom Geschäft.</p>
            <div className={s.knoepfe}>
              <a className={s.haupt} href="#warteliste">Auf die Warteliste</a>
              <a className={s.zweit} href="#preise">Preise ansehen</a>
            </div>
          </div>
          <MakiEinflug gruss="Schön, dass ihr da seid!" />
        </section>

        <section className={s.abschnitt} id="wofuer" aria-labelledby="wofuer-titel">
          <p className={s.zeile}>Wofür {name.toLocaleLowerCase('de-DE')} da ist</p>
          <h2 className={s.ueber} id="wofuer-titel">Vier Dinge, die im Business-Alltag zuerst zu kurz kommen</h2>
          <div className={s.saeulen}>
            {SAEULEN.map(b => (
              <article key={b.titel} className={`${s.saeule} ${s[`ton_${b.ton}`]}`}>
                <div className={s.symbol} aria-hidden="true">{b.icon}</div>
                <h3 className={s.saeuleTitel}>{b.titel}</h3>
                <p className={s.saeuleSatz}>{b.satz}</p>
                <ul className={s.liste}>
                  {b.punkte.map(p => <li key={p}><Check size={16} aria-hidden="true" />{p}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className={`${s.abschnitt} ${s.band}`} aria-labelledby="tag-titel">
          <p className={s.zeile}>Ein ganz normaler Tag</p>
          <h2 className={s.ueber} id="tag-titel">Wenige Minuten, die viel verändern</h2>
          <ol className={s.tag}>
            {TAG.map(t => (
              <li key={t.zeit}>
                <span className={s.tagZeit}>{t.icon}{t.zeit}</span>
                <strong>{t.titel}</strong>
                <span>{t.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className={s.abschnitt} aria-labelledby="ort-titel">
          <div className={s.zwei}>
            <div>
              <p className={s.zeile}>Ein abgeschalteter Ort</p>
              <h2 className={s.ueber} id="ort-titel">Hier hat das Geschäft Pause.</h2>
              <p className={s.unter}>Keine Mails, keine Kunden, keine Kennzahlen. {name} ist bewusst getrennt von allem, was ihr beruflich nutzt — damit ihr hier nur Familie seid.</p>
            </div>
            <div className={s.versprechen}>
              <div className={s.punkt}><div className={`${s.symbol} ${s.ton_salbei}`} aria-hidden="true"><Lock size={20} /></div><p><strong>Eure eigene Umgebung</strong>Getrennt vom Geschäft — ohne Werbung, ohne Vertrieb.</p></div>
              <div className={s.punkt}><div className={`${s.symbol} ${s.ton_terra}`} aria-hidden="true"><Heart size={20} /></div><p><strong>Jede Person für sich</strong>Was nur dir gehört, sieht nur du. Geteilt wird, was ihr teilen wollt.</p></div>
              <div className={s.punkt}><div className={`${s.symbol} ${s.ton_sand}`} aria-hidden="true"><ShieldCheck size={20} /></div><p><strong>Nichts ohne euer Okay</strong>Maki schlägt vor — entscheiden tut ihr.</p></div>
              <div className={s.punkt}><div className={`${s.symbol} ${s.ton_salbei}`} aria-hidden="true"><Moon size={20} /></div><p><strong>Ruhig gestaltet</strong>Warme Farben, keine Punkte, kein Druck — ein Ort zum Durchatmen.</p></div>
            </div>
          </div>
        </section>

        <section className={`${s.abschnitt} ${s.band}`} id="gesundheit" aria-labelledby="gesundheit-titel">
          <div className={s.zwei}>
            <div>
              <p className={s.zeile}><HeartPulse size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />Gesundheit</p>
              <h2 className={s.ueber} id="gesundheit-titel">Eure Gesundheit ist euer wichtigstes Kapital.</h2>
              <p className={s.unter}>Wer ein Unternehmen führt, verschiebt Schlaf, Sport und Pausen oft zuerst. {name} holt sie zurück in euren Alltag — für jeden von euch und für euch als Paar, ohne Druck und ohne Bewertung.</p>
              <p className={s.klein}>Gesundheitsangaben gehören der Person selbst. Geteilt wird nur, was sie ausdrücklich freigibt. Kein Ersatz für ärztlichen Rat.</p>
            </div>
            <div className={s.versprechen}>
              {GESUNDHEIT.map(g => (
                <div key={g.titel} className={s.punkt}><div className={`${s.symbol} ${s[`ton_${g.ton}`]}`} aria-hidden="true">{g.icon}</div><p><strong>{g.titel}</strong>{g.text}</p></div>
              ))}
            </div>
          </div>
        </section>

        <section className={s.abschnitt} id="kinder" aria-labelledby="kinder-titel">
          <div className={s.baldKarte}>
            <p className={s.plakette}><span className={s.punktLeben} aria-hidden="true" />Kinderbereich · bald verfügbar</p>
            <h2 className={s.ueber} id="kinder-titel">Eure Kinder wachsen mit.</h2>
            <p className={s.unter}>Unternehmerkinder erleben jeden Tag, was Verantwortung heißt. Im Kinderbereich nehmt ihr sie mit — mit Impulsen für Wachstum und Mindset, eigenen Routinen und einem Blick auf ihre Gesundheit. Die Eltern entscheiden immer, was Kinder sehen und nutzen.</p>
            <ul className={s.kinder}>
              {KINDER.map(k => <li key={k.titel}><span className={s.kinderSymbol} aria-hidden="true">{k.icon}</span><strong>{k.titel}</strong><span>{k.text}</span></li>)}
            </ul>
            <p className={s.klein}>Der Kinderbereich ist in Arbeit und startet erst, wenn er wirklich gut und sicher ist. Familien auf der Warteliste erfahren es zuerst.</p>
          </div>
        </section>

        <section className={s.abschnitt} id="anders" aria-labelledby="anders-titel">
          <p className={s.zeile}>Was {name.toLocaleLowerCase('de-DE')} anders macht</p>
          <h2 className={s.ueber} id="anders-titel">Nicht noch eine Familien-App.</h2>
          <p className={s.unter}>Kalender-Apps organisieren Termine, Paar-Apps stellen Fragen, Gesundheits-Apps zählen Schritte. Für Paare, die ein Unternehmen führen, gehört das zusammen — und es gehört euch.</p>
          <div className={s.versprechen}>
            <div className={s.punkt}><div className={`${s.symbol} ${s.ton_terra}`} aria-hidden="true"><Heart size={20} /></div><p><strong>Ihr als Paar im Mittelpunkt</strong>Beziehung, Familie, Gesundheit und Ziele an einem Ort — statt fünf Apps, die nichts voneinander wissen.</p></div>
            <div className={s.punkt}><div className={`${s.symbol} ${s.ton_salbei}`} aria-hidden="true"><Users size={20} /></div><p><strong>Wer trägt was?</strong>Die unsichtbare Arbeit im Familienalltag wird sichtbar und fair verteilt — nicht nur die Termine.</p></div>
            <div className={s.punkt}><div className={`${s.symbol} ${s.ton_sand}`} aria-hidden="true"><CalendarHeart size={20} /></div><p><strong>Getrennt vom Business — und doch abgestimmt</strong>Auf Wunsch seht ihr nur „belegt“ aus dem Firmenkalender. Keine Inhalte, keine Kunden, keine Mails.</p></div>
            <div className={s.punkt}><div className={`${s.symbol} ${s.ton_salbei}`} aria-hidden="true"><Lock size={20} /></div><p><strong>Eure Daten bleiben eure Daten</strong>Eigene Umgebung je Familie auf Servern in Deutschland. Keine Werbung, kein Weiterverkauf, Gesundheit nur mit eurer Einwilligung.</p></div>
          </div>
        </section>

        <section className={s.abschnitt} aria-labelledby="maki-titel">
          <div className={s.makiKarte}>
            <div className={`${s.symbol} ${s.ton_terra}`} aria-hidden="true"><Sparkles size={22} /></div>
            <div>
              <h2 className={s.ueberKlein} id="maki-titel">Maki kümmert sich um den Kleinkram</h2>
              <p className={s.unter}>Euer freundlicher Begleiter erinnert sanft an das, was euch wichtig ist, schlägt eine Idee fürs nächste Date vor oder setzt etwas auf die Einkaufsliste — nur, wenn ihr ihn fragt, und nie ohne euer Okay.</p>
            </div>
          </div>
        </section>

        <section className={s.abschnitt} id="preise" aria-labelledby="preise-titel">
          <p className={s.zeile}>Preise zum Start</p>
          <h2 className={s.ueber} id="preise-titel">Für euch zwei — oder die ganze Familie</h2>
          <p className={s.unter}>Monatlich kündbar oder jährlich mit Rabatt. Noch ist nichts buchbar: Wir öffnen nach und nach und melden uns persönlich bei euch.</p>
          <div className={s.preise}>
            <Tarif name="Paar" fuer={`für euch beide · ${preise.paar.konten} Zugänge`} tarif={preise.paar}
              punkte={[`${preise.paar.konten} Zugänge — einer für jede und jeden von euch`, ...ENTHALTEN]} />
            <Tarif name="Familie" fuer={`bis zu ${preise.familie.konten} Zugänge`} tarif={preise.familie} hervor marke="Für die ganze Familie"
              punkte={[`Bis zu ${preise.familie.konten} Zugänge — für euch, größere Kinder oder Großeltern`, ...ENTHALTEN, 'Der Kinderbereich inklusive, sobald er startet']} />
          </div>
          <p className={s.klein}>Geplante Preise inkl. MwSt. Jahrespreis einmal im Jahr im Voraus. Bald verfügbar — eine Zahlung gibt es erst, wenn ihr dabei seid und euch entschieden habt.</p>
        </section>

        <section className={s.abschnitt} aria-labelledby="ablauf-titel">
          <p className={s.zeile}>So geht es los</p>
          <h2 className={s.ueber} id="ablauf-titel">In Ruhe ankommen</h2>
          <ol className={s.schritte}>
            <li><strong>Auf die Warteliste</strong>Namen und E-Mail genügen — gern ein paar Sätze zu euch.</li>
            <li><strong>Wir melden uns persönlich</strong>Sobald ein Platz frei wird, schreiben wir euch. Kein Newsletter, keine automatischen Mails.</li>
            <li><strong>Gemeinsamer Start</strong>Wir richten alles mit euch ein — Schritt für Schritt, für euch beide.</li>
          </ol>
        </section>

        <section className={s.abschnitt} id="warteliste" aria-labelledby="warteliste-titel">
          <div className={s.formRahmen}>
            <div>
              <p className={s.zeile}><Baby size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />Für Paare mit Familie und Business</p>
              <h2 className={s.ueber} id="warteliste-titel">Auf die Warteliste</h2>
              <p className={s.unter}>Wir nehmen nach und nach neue Paare auf. Tragt euch ein — wir melden uns persönlich, sobald ihr starten könnt.</p>
              <ul className={s.listeRuhig}>
                <li><MessageCircle size={16} aria-hidden="true" />Familienchat und Paarzeiten</li>
                <li><ShoppingBasket size={16} aria-hidden="true" />Familie organisiert, fair verteilt</li>
                <li><Target size={16} aria-hidden="true" />Ziele und Träume zu zweit</li>
                <li><HeartPulse size={16} aria-hidden="true" />Gesundheit für euch und die Familie</li>
                <li><NotebookPen size={16} aria-hidden="true" />Raum nur für dich</li>
              </ul>
            </div>
            <div className={s.formKarte}>
              {hinweis && stempel ? (
                <>
                  <WartelisteFormular stempel={stempel} />
                  <details className={s.hinweis} id="datenschutz">
                    <summary>Datenschutzhinweis zur Warteliste</summary>
                    {hinweis.map(z => <p key={z}>{z}</p>)}
                  </details>
                </>
              ) : (
                <p className={s.bald}><Handshake size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 8 }} />Die Warteliste öffnet in Kürze — schaut bald wieder vorbei.</p>
              )}
            </div>
          </div>
        </section>

        <footer className={s.fuss}>
          <span className={s.marke}><Bildmarke groesse={22} />{name.toLocaleLowerCase('de-DE')}</span>
          <span>Ein Angebot der {absender}</span>
          <span className={s.fussLinks}>
            {impressum ? <a href={impressum} rel="noopener noreferrer">Impressum</a> : <Link href={IMPRESSUM_PFAD}>Impressum</Link>}
            <Link href={DATENSCHUTZ_PFAD}>Datenschutz</Link>
          </span>
        </footer>
      </div>
    </main>
  );
}
