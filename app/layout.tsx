import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';

// ─── Schrift (Härtung 06.09., selbst mitgeliefert seit 25.09.) ──────────────
// Archivo trägt große Zahlen — der Score-Ring, der Kontostand — mit echten
// Tabellenziffern. Public Sans ist auf kleine Größen ausgelegt. Beide liegen
// als Dateien im Repo (app/schriften, SIL Open Font License): Beim Bauen auf
// dem Server gibt es so keine Abhängigkeit von Google (ein Aussetzer dort ließ
// am 25.09. das Ausrollen scheitern), kein Nachladen, kein Schriftsprung.
const archivo = localFont({
  src: './schriften/archivo-latin.woff2', weight: '500 700', style: 'normal',
  variable: '--schrift-display', display: 'swap', adjustFontFallback: 'Arial',
});
const publicSans = localFont({
  src: './schriften/public-sans-latin.woff2', weight: '400 600', style: 'normal',
  variable: '--schrift-text', display: 'swap', adjustFontFallback: 'Arial',
});
// Private Instanz „Zuhause“ (28.11.): Fraunces für die Überschriften (variabel 300–800, SIL OFL, app/schriften/LIESMICH.md). Nicht
// vorgeladen und nur in der privaten Instanz als Klasse am <html> — volle und Business-Instanz bleiben bit-gleich.
const fraunces = localFont({
  src: './schriften/fraunces-latin.woff2', weight: '300 800', style: 'normal',
  variable: '--schrift-zuhause', display: 'swap', preload: false, adjustFontFallback: 'Times New Roman',
});
import { TasksProvider } from '@/context/TasksContext';
import { VerlaufWaechter } from '@/components/os/Verlauf';
import { BauWache } from '@/components/os/BauWache';
import { instanzArt, INSTANZ_ATTRIBUT } from '@/lib/instanz/art';
import { ciName, CI_ATTRIBUT } from '@/lib/make-one/ci';
import { ciSatzZu } from '@/lib/make-one/ci-satz';
import { landingName } from '@/lib/instanz/landing';

const METADATEN_VOLL: Metadata = {
  title: 'make — Life & Business OS',
  description: 'MAKE OS — Life & Business OS',
  // PWA: auf dem iPhone „Zum Home-Bildschirm" → läuft wie eine echte App.
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'MAKE' },
  icons: { apple: '/apple-touch-icon.png' },
};

// Private Instanz (30.11., Klicktest): Tab-Titel und Name auf dem Home-Bildschirm tragen den Namen der Instanz (`landingName`,
// Plattform-Regel: nie fest) statt „MAKE OS“; eigenes Manifest in Creme (app/zuhause.webmanifest/route.ts).
export function generateMetadata(): Metadata {
  if (instanzArt() !== 'privat') return METADATEN_VOLL;
  const name = landingName();
  return {
    title: name,
    description: name,
    manifest: '/zuhause.webmanifest',
    appleWebApp: { capable: true, statusBarStyle: 'default', title: name },
    icons: { apple: '/apple-touch-icon.png' },
  };
}

export const viewport = {
  // Private Instanz (28.11.): „Zuhause“ — Creme statt Schwarzblau (lib/make-one/zuhause.ts).
  themeColor: instanzArt() === 'privat' ? '#F5EFE6' : (ciSatzZu(ciName())?.farbe.grund ?? '#0B0E10'),
  width: 'device-width',
  initialScale: 1,
  // Kein Auto-Zoom in Eingabefeldern auf iOS.
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Instanz-Art an den Browser (27.11., Etappe 3): die private Instanz läuft im SELBEN Bild wie die Business-App — der beim Bauen
  // eingesetzte NEXT_PUBLIC-Wert ist dort leer. Der Server kennt `MAKE_OS_INSTANZ`; ohne sie (voll) bleibt das Attribut weg (bit-gleich).
  const art = instanzArt();
  const instanz = art === 'voll' ? {} : { [INSTANZ_ATTRIBUT]: art };
  // Erscheinungsbild der Instanz (19.12., lib/make-one/ci.ts): der Server kennt `MAKE_OS_CI`; die Vorgabe lässt das Merkmal weg (bit-gleich).
  // Die private Instanz hat ihr eigenes Erscheinungsbild („Zuhause“) — dort zählt die Wahl nicht.
  // Seit 19.12. ist „Aurora“ die Vorgabe: das Merkmal steht IMMER am <html> (auch `klar`, der Rückweg) — der Browser liest es dort, die
  // Stilregeln hängen daran. Nur die private Instanz trägt keines.
  const ci = ciName();
  const erscheinung = art === 'privat' ? {} : { [CI_ATTRIBUT]: ci };
  // Ein helles Erscheinungsbild läuft ohne die Klasse `dark` und mit der Serifenschrift der Überschriften (wie die private Instanz).
  const hell = art === 'privat' || !!ciSatzZu(ci)?.hell;
  return (
    <html lang="de" className={hell ? `${archivo.variable} ${publicSans.variable} ${fraunces.variable}` : `dark ${archivo.variable} ${publicSans.variable}`} {...instanz} {...erscheinung}>
      <body className="antialiased bg-zinc-950 text-foreground">
        {/* Sauber zurück, überall: Tiefe je Verlaufseintrag und Scrollposition (components/os/Verlauf.tsx). */}
        <VerlaufWaechter />
        {/* Alte Tabs nach dem Hochladen: Build-Kennung an jeder Schreibung, „bitte neu laden“ (29.09., lib/bau/kennung.ts). */}
        <BauWache />
        {/* Seit 29.09. (K5) ohne CalendarProvider: das Alt-Dashboard /calendar ist weg — sein Abruf von
            /api/apple-calendar lief auf JEDER Seite (auch /anmelden → 401/500). Kalender: /os/kalender.
            Seit 04.10. (Aufräumen) auch ohne MakeOS-, Privacy- und App-Kontext: sie gehörten nur der alten Gruppe
            app/(dashboard) (Beispieldaten, Stubs) — die alten Adressen leiten weiter (next.config.mjs). */}
        <TasksProvider>
          {children}
        </TasksProvider>
      </body>
    </html>
  );
}
