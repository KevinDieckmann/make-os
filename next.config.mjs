// Build-Kennung (29.09., A2 — lib/bau/kennung.ts): EINMAL je Bau erzeugt und über die Umgebung an die Bau-Arbeiter
// vererbt (die laden diese Datei erneut — ohne `||=` bekäme jeder eine eigene). `env` setzt sie beim Bauen wörtlich in
// Browser- und Server-Code ein; alte Tabs schicken damit eine fremde Kennung und bekommen „bitte neu laden“.
process.env.MAKE_OS_BAU ||= `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Bundesland der Instanz für die Feiertage im Browser (lib/aufgaben/feiertage.ts; leer = NRW). Der Server liest MAKE_OS_BUNDESLAND zur Laufzeit.
  env: { NEXT_PUBLIC_MAKE_BAU: process.env.MAKE_OS_BAU, NEXT_PUBLIC_MAKE_OS_BUNDESLAND: process.env.MAKE_OS_BUNDESLAND || '' },
  // 25.09.: start.sh baut den schnellen Produktionsmodus nach .next-prod —
  // getrennt vom Entwicklungsmodus (.next), damit beide sich nie stören.
  distDir: process.env.MAKE_OS_DIST || '.next',
  // Nicht verraten, womit gebaut ist (25.09., Härtung).
  poweredByHeader: false,
  // 09.10. (Befund der Medien-Recherche): Die Middleware läuft auf allen Pfaden und klont dafür den Anfragekörper — über der
  // Next-Grenze (Vorgabe 10 MB) kommt bei der Route nur der Anfang an (node_modules/next/dist/server/body-streams.js). Die größten
  // Körper: Aufgaben-Dateien 25 MB, JSON_GROSS 20 MB, CRM-Ablage 15 MB — Grenze mit Luft für den Multipart-Rahmen.
  // Wächter: tests/koerper-grenze.test.ts (muss über jeder Upload-Grenze liegen).
  experimental: { middlewareClientMaxBodySize: 30 * 1024 * 1024 },
  // Sicherheits-Kopfzeilen aus der App selbst (26.09.) — gelten auch lokal und über Tailscale, nicht nur
  // hinter Caddy. Die Content-Security-Policy nur im Produktionsbau (der Entwicklungsmodus braucht eval).
  // 08.10. spät: der Altbestand /finanz-dashboard.html (lud Firebase von außen, ohne CSP) ist entfernt — jede Seite trägt die CSP.
  async headers() {
    const basis = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      // 13.12. (Vision Control, Manni zeigt bis zu vier echte Seiten nebeneinander): einbetten nur von DERSELBEN Herkunft — fremde Seiten
      // bleiben ausgesperrt (Clickjacking-Schutz bleibt), die Buchung behält unten ihre eigenen, strengeren Köpfe.
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()' },
    ];
    const csp = process.env.NODE_ENV === 'production'
      ? [{ key: 'Content-Security-Policy', value: [
          "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self'", "worker-src 'self' blob:",
          "media-src 'self' blob:", "frame-src 'self'", "frame-ancestors 'self'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
          // Verstöße gehen an den Head of IT (27.09.): alter Weg (report-uri) und neuer (report-to) — der Browser nimmt, was er kann.
          'report-uri /api/hoi/csp', 'report-to csp',
        ].join('; ') }, { key: 'Reporting-Endpoints', value: 'csp="/api/hoi/csp"' }]
      : [];
    // Öffentliche Buchungsseite (29.09., K4): strengere Richtlinie — kein Einbetten, keine Rahmen, keine Worker, keine
    // Kamera/Mikrofon, keine Referrer (die Status-Adresse trägt das Token im Fragment), nicht indexieren, nicht zwischenspeichern.
    // Steht NACH der allgemeinen Regel: bei gleichem Kopf gewinnt der spätere Eintrag.
    const buchung = [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
      ...(process.env.NODE_ENV === 'production' ? [{ key: 'Content-Security-Policy', value: [
        "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self' data:",
        "connect-src 'self'", "worker-src 'none'", "media-src 'none'", "frame-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'",
        'report-uri /api/hoi/csp', 'report-to csp',
      ].join('; ') }] : []),
    ];
    // Öffentliche Inhalte der Website (31.10.): wie `buchung`, aber ohne `no-store` (die Routen setzen Cache-Control) und mit einer CSP ohne jede Quelle.
    const website = [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
      { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'; sandbox" },
    ];
    return [
      { source: '/:pfad*', headers: [...basis, ...csp] },
      { source: '/buchen/:pfad*', headers: buchung },
      { source: '/api/buchung/:pfad*', headers: buchung },
      // Abmeldelink (05.10., Betroffenenrechte v2): das Token steht im Pfad — dieselbe strenge Richtlinie (kein Referrer, nicht indexieren).
      { source: '/abmelden/:pfad*', headers: buchung },
      { source: '/api/abmelden/:pfad*', headers: buchung },
      // Website-Vorschau der Kampagne „Homepage“ (30.10.): das Token steht im Pfad — dieselbe strenge Richtlinie (kein Referrer, nicht indexieren).
      { source: '/vorschau/:pfad*', headers: buchung },
      // Kunden-Link (10.10., Fulfillment C2): das Token steht im Fragment — dieselbe strenge Richtlinie wie die Buchung (kein Referrer, keine Rahmen,
      // nicht indexieren, nicht zwischenspeichern, CSP ohne fremde Quellen).
      { source: '/kunde/:pfad*', headers: buchung },
      { source: '/api/kunde/:pfad*', headers: buchung },
      // Formular „Angebot anfordern“ für externe Vertriebler (25.10.): das Token steht im Pfad — dieselbe strenge Richtlinie (kein Referrer, keine Rahmen,
      // nicht indexieren, nicht zwischenspeichern, CSP ohne fremde Quellen).
      { source: '/angebot/:pfad*', headers: buchung },
      { source: '/api/angebot/:pfad*', headers: buchung },
      // Innovations-Check (24.10., lib/check/*): öffentliche Strecke — dieselbe strenge Richtlinie (kein Referrer, keine Rahmen, nicht indexieren,
      // nicht zwischenspeichern, CSP ohne fremde Quellen; das Token liegt nur im Browser).
      { source: '/check', headers: buchung },
      { source: '/api/check', headers: buchung },
      // Newsletter-Anmeldung über die Website (30.10., lib/newsletter/*): dieselbe strenge Richtlinie — das Token des Bestätigungslinks steht nur
      // im Fragment, kein Referrer, keine Rahmen, nicht indexieren, nicht zwischenspeichern.
      { source: '/newsletter', headers: buchung },
      { source: '/api/newsletter', headers: buchung },
      // Kontaktformular der Website (31.10., Website-Anbau, lib/kontaktformular/*): dieselbe strenge Richtlinie.
      { source: '/anfrage', headers: buchung },
      { source: '/api/anfrage', headers: buchung },
      // Landingpage der privaten App (28.11.): dieselben strengen Köpfe (keine Kamera/Mikrofon, vorerst noindex, no-store).
      { source: '/willkommen', headers: buchung },
      { source: '/api/warteliste', headers: buchung },
      // Unterlagen per E-Mail (31.10., lib/unterlagen/*): dieselbe strenge Richtlinie — der Download-Link trägt ein Token in der Abfrage (kein Referrer,
      // nicht indexieren, nicht zwischenspeichern); die Download-Route setzt für die Datei zusätzlich `sandbox`.
      { source: '/api/unterlage', headers: buchung },
      { source: '/api/unterlage/:pfad*', headers: buchung },
      // Bausteine bestellen (31.10., lib/bausteine/*): dieselbe strenge Richtlinie — der Download-Link trägt ein Token in der Abfrage.
      { source: '/api/bestellung', headers: buchung },
      { source: '/api/baustein/:pfad*', headers: buchung },
      // Website-Inhalte (31.10., lib/website/*): /erstgespraech wie die Buchung; Inhalte und Bilder ohne Referrer, nicht indexieren, ohne Kamera/Mikrofon —
      // den Zwischenspeicher setzen die Routen selbst (Inhalte fünf Minuten öffentlich, damit die Website nicht bei jedem Aufruf fragt).
      { source: '/erstgespraech', headers: buchung },
      { source: '/api/website/inhalt', headers: website },
      { source: '/api/website/bild/:pfad*', headers: website },
    ];
  },
  // Gesundheit ist seit 23.09. EINE Seite mit vier Segmenten. Die alten
  // Adressen bleiben gültig — Lesezeichen und Manni-Verweise landen richtig.
  // 14.12. (ZOE heißt Manni, auch intern): die Routen liegen unter /api/manni/… — die alten Adressen bleiben gültig, ohne Umweg für den
  // Aufrufer (offene Tabs beim Update, der bei Meta eingetragene WhatsApp-Webhook, ältere Arbeiter). Rewrite statt Redirect: POST bleibt POST.
  async rewrites() {
    return [
      { source: '/api/zoe/:pfad*', destination: '/api/manni/:pfad*' },
      { source: '/api/aufgaben/zoe', destination: '/api/aufgaben/manni' },
      { source: '/api/state/zoe-verlauf', destination: '/api/state/manni-verlauf' },
    ];
  },
  async redirects() {
    return [
      // 14.12.: die Empfangsseite heißt /manni (vorher /zoe); Parameter wandern mit.
      { source: '/zoe', destination: '/manni', permanent: false },
      // 10.10. (Entscheidung: Fokus und Kompass zusammen, oben rechts; „Planung soll nur Planung sein“): der Kompass ist der Abschnitt Prioritäten
      // der Fokus-Seite. Next reicht die Parameter weiter, der Anker öffnet den Abschnitt.
      // 21.10. (Kevin: nur noch zwei Scores — der Wachstums-Score ist weg): alte Adressen des Wachstums-Scores führen auf Heute, wo oben der Score
      // des Bereichs steht (?space= wandert mit).
      { source: '/os/performance', destination: '/os', permanent: false },
      { source: '/os/wachstum', destination: '/os', permanent: false },
      { source: '/os/kompass', destination: '/os/fokus#prioritaeten', permanent: false },
      // 25.09.: „Brain“ heißt in der Leiste so, die Seite liegt unter /os/wissen.
      { source: '/os/brain', destination: '/os/wissen', permanent: false },
      { source: '/os/start', destination: '/os', permanent: false },
      // 08.10. (Aufräumen Etappe 1): EINE Startseite „Heute“ unter /os — die feste Tagesseite /os/heute und die Übersicht je Space
      // (/os/uebersicht?space=…) sind darin aufgegangen. Next reicht die Parameter weiter (?space= bleibt erhalten).
      { source: '/os/heute', destination: '/os', permanent: false },
      { source: '/os/uebersicht', destination: '/os', permanent: false },
      // 26.09.: die Gesundheits-Säule IST der Gesundheits-Index; das Journal (/os/journal) ist wieder eine eigene Seite —
      // dort stehen Energie, Stress und die Flags, aus denen der Index rechnet.
      { source: '/os/saeule/health', destination: '/os/gesundheit?s=index', permanent: false },
      { source: '/os/saeule/social', destination: '/os/familie', permanent: false },
      // 24.09.: eine Kartei im CRM statt Netzwerk + Kontakte + Kunden
      { source: '/os/netzwerk', destination: '/os/markttraktion?s=kontakte', permanent: false },
      { source: '/os/kunden', destination: '/os/markttraktion?s=kunden', permanent: false },
      { source: '/os/ernaehrung', destination: '/os/gesundheit?s=ernaehrung', permanent: false },
      { source: '/os/energie', destination: '/os/gesundheit?s=koerper', permanent: false },
      // 26.09.: der alte Wochen-Rhythmus lebt im Wochenplaner (nicht mehr unter Gesundheit).
      { source: '/os/woche', destination: '/os/kalender?modus=planen', permanent: false },
      // 29.09. (K5): das Alt-Dashboard /calendar (Beispieldaten) ist weg — Lesezeichen landen im Kalender.
      { source: '/calendar', destination: '/os/kalender', permanent: false },
      { source: '/calendar/:ansicht*', destination: '/os/kalender', permanent: false },
      // 02.08.: die Fokus-Regler lebten im Kompass — seit 10.10. die Prioritäten der Fokus-Seite.
      { source: '/os/planung/fokus', destination: '/os/fokus#prioritaeten', permanent: false },
      // 04.10. (Aufräumen): die alte Gruppe app/(dashboard) (Beispieldaten, Stubs, eigene Leiste) ist weg — ein Weg statt zwei.
      // Lesezeichen landen auf der passenden /os-Seite. Wächter: tests/aufraeumen-routen.test.ts.
      { source: '/dashboard', destination: '/os', permanent: false },
      { source: '/tasks', destination: '/os/aufgaben', permanent: false },
      { source: '/tasks/:pfad*', destination: '/os/aufgaben', permanent: false },
      { source: '/wellness', destination: '/os/gesundheit', permanent: false },
      { source: '/routines', destination: '/os/planung/routinen', permanent: false },
      { source: '/groceries', destination: '/os/familie', permanent: false },
      { source: '/dog', destination: '/os/familie', permanent: false },
      // 04.10. (Aufräumen): /os/okr lief neben „Ziele & Planung“ — ein Ort für Ziele. Der OKR-Agent bleibt (Manni, /api/okr).
      { source: '/os/okr', destination: '/os/planung/jahr?space=business', permanent: false },
      // 06.10. (Inbox 2): die volle alte Inbox (Fächer/Screener/Zero) ist in der einen Inbox aufgegangen.
      { source: '/os/inbox/voll', destination: '/os/inbox', permanent: false },
      // 09.10. (Onboarding B1 — Ebenen statt Namen): die Seiten der früheren Spuren mit Personen-Kennung sind weg. Die Inhaber-Spur
      // war die ganze Einrichtung mit Inhaber-Schritten (→ Übersicht), die der zweiten Person „Meine Einrichtung“ (→ Ebene ich).
      { source: '/os/onboarding/kevin', destination: '/os/onboarding', permanent: false },
      { source: '/os/onboarding/malin', destination: '/os/onboarding/ich', permanent: false },
      // 08.10. (Phase 0, Kevin): die Vollansicht des Stapels (Protokoll, Rückgängig, Felder ändern) ist der Reiter „Protokoll“ der Freigaben.
      { source: '/os/stapel/voll', destination: '/os/stapel?t=protokoll', permanent: false },
      // 08.10. (Aufräumen Etappe 2 — Finanzen in höchstens zwei Ebenen, lib/finanzen/navigation.ts): die Nebenseiten sind Reiter bzw.
      // Abschnitte unter /os/finanzen. Next hängt die Parameter der alten Adresse an (?r= ?z= ?p= ?monat= ?kat= ?q= ?ort= ?u= …),
      // der Browser behält den Anker (#kontostaende). Wächter: tests/aufraeumen-etappe2.test.ts.
      { source: '/os/finanzen/planung', destination: '/os/finanzen?s=rechnungen&space=business', permanent: false },
      { source: '/os/finanzen/liquiditaet', destination: '/os/finanzen?s=liquiditaet&space=business', permanent: false },
      { source: '/os/finanzen/buchungen', destination: '/os/finanzen?s=buchungen', permanent: false },
      { source: '/os/finanzen/grundlage', destination: '/os/finanzen?s=finanzplanung&space=privat&u=selbst&alt=grundlage', permanent: false },
      // 08.10. spät (Datenschutz vor dem Upload): das erste Cockpit (public/finanz-dashboard.html, echte Kontobewegungen) ist aus dem
      // Repo entfernt — beide alten Adressen landen beim Altbestand der Selbstständigkeit (Kassenbuch).
      { source: '/os/finanzen/dashboard', destination: '/os/finanzen?s=finanzplanung&space=privat&u=selbst', permanent: false },
      { source: '/finanz-dashboard.html', destination: '/os/finanzen?s=finanzplanung&space=privat&u=selbst', permanent: false },
      { source: '/os/controlling', destination: '/os/finanzen?s=controlling&space=business', permanent: false },
      // Bis 08.10. Weiterleitungs-Seiten unter app/ (Regel: Weiterleitungen nur hier): Finanzplanung → Privat › Planung, Business-Cockpit.
      { source: '/os/finanzplan', destination: '/os/finanzen?s=finanzplanung&space=privat', permanent: false },
      { source: '/os/business', destination: '/os/finanzen?s=business&space=business', permanent: false },
      // 08.10. (Aufräumen Etappe 3): reine Weiterleitungs-Seiten unter app/os sind hierher gezogen (eine Stelle für alte Adressen) —
      // dieselben Ziele wie vorher; Next reicht die Parameter weiter. Wächter: tests/aufraeumen-etappe3.test.ts.
      { source: '/os/crm', destination: '/os/markttraktion', permanent: false },
      { source: '/os/planung/woche', destination: '/os/kalender?modus=planen', permanent: false },
      { source: '/os/datenschutz/nachweise', destination: '/os/datenschutz#nachweise', permanent: false },
      // 08.10. (Aufräumen Etappe 3): Altbestand weg. Der alte Aufgaben-Bau (Board/Zeitstrahl/Delegation) → die eine Aufgaben-Seite
      // (Zeitstrahl = Darstellung „zeitstrahl“ dort); die Roadmap ist der Reiter „Phasen“ im Bauplan; die Säulen-Seiten gehen auf ihre Seiten.
      { source: '/os/aufgaben/board', destination: '/os/aufgaben', permanent: false },
      { source: '/os/roadmap', destination: '/os/bauplan?s=phasen', permanent: false },
      { source: '/os/saeule/business', destination: '/os/finanzen?s=business&space=business', permanent: false },
      { source: '/os/saeule/agents', destination: '/os/agenten', permanent: false },
      { source: '/os/saeule/planning', destination: '/os/aufgaben', permanent: false },
      { source: '/os/saeule/finance', destination: '/os/finanzen', permanent: false },
      // Übrige Säulen des früheren Wachstums-Scores (21.10.: entfallen) → Heute mit dem Score des Bereichs.
      { source: '/os/saeule/:key', destination: '/os', permanent: false },
    ];
  },
};

export default nextConfig;
