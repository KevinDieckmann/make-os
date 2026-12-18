# Bereichsregeln `lib/scores`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Die zwei Scores — Privat-Score und Business-Score (21.10., Branch `zwei-scores`, nur lokal)
Kevin 21.10.: „Am Ende müssen wir Privat wie auch im Business einen Score haben, der alles zusammenbringt, dann haben wir es sauber.“ **Den Wachstums-Score
(Privat + Business gemischt) gibt es nicht mehr** — nie wieder eine gemischte Zahl zeigen (auch nicht an Manni).
- **Business-Score = der Business-Index (Gesamtsicht)**, keine neue Rechnung (lib/business). Säule `ff` heißt sichtbar „Prozesse“ (Kennung bleibt, nur mit
  Messung; Prozess-Kennzahlen kommen als weitere `FF_KENNZAHLEN` dazu — Kommentar in lib/fulfillment/prozesse/kennzahlen.ts).
- **Privat-Score je Person** rein in `lib/scores/privat-score.ts` (nur über `berechneModell`): Gesundheit (EIGENER Gesundheits-Index, nur mit Einwilligung (a)) ·
  Finanzen privat (Privat-Index) · Planung (eigene private Aufgaben, `lib/scores/planung.ts`) · Familie & Partnerschaft (Pflege-Rhythmus); Gewichte als Daten
  `PRIVAT_SCORE_GEWICHTE` (35 · 15 · 10 · 10 → 50 · 21 · 14 · 14 %). Säulen mit Index tragen GENAU dessen Zahl (eine Kennzahl `direkt`); Säulen, die es für die
  Person nicht geben kann (keine Einwilligung, kein Haushalt, Ausnahmezeit), tragen `nurMitMessung`. Bestand `privat-score--<person>` (immer mit Suffix, Art. 9).
- **EINE Filterstelle** `lib/scores/sicht.ts` (`scoreRechte`, `scoresFuer`, `scoresAusliefern`): Privat-Score NUR die Person selbst (kein Parameter für andere,
  auch „Teilen“ öffnet ihn nicht), nie für `finanzRecht: 'business'`; Business-Score wer den Business-Index sehen darf. Route `GET/POST /api/scores` (Klasse
  `person`, `eigenePerson`, Dienstweg 403, `?space=` schränkt ein, `leseZugriff` Gesundheit). Server-Lesen nur `lib/scores/server.ts`.
- **Manni/Agenten** lesen die Scores nur über `Brain.scores` (gatherBrain → `scoreFuerKi`: ohne Einwilligung (b) ohne Gesundheits-Säule und ohne Gesamtzahl) und
  `scoresSatz` (lib/scores/text.ts); `brainNurBereich` lässt den Score des anderen Bereichs weg. `/api/performance` = nur noch Score-Agent + Tagespunkt (POST),
  kein GET. `lib/performance.ts` trägt nur noch `personDatei`; die Verläufe `performance`/`performance--*` bleiben liegen.
- **Oberfläche:** oben auf Heute `BereichScores` (components/os/scores, vor der Fläche, folgt dem Kopf-Schalter; `beide` = nebeneinander), antippen → `/os/score`
  (`WEG.score(sicht)`: Privat = IndexAnsicht, Business = `BusinessCockpit teil="index"`, Fläche `score-business`). Finanzen › Business › Cockpit =
  `BusinessCockpit teil="finanzen"` (Fläche `business` wie bisher): nur die Finanzielle Gesundheit; Privat zeigt den Privat-Index. Fokus › Wirkung = der Score des
  Bereichs. Das Widget `score` gibt es nicht mehr (gespeicherte Plätze zeigen nichts). Wächter: `tests/zwei-scores.test.ts`, `tests/zwei-scores-route.test.ts`.

- **Finanzen in zwei Ebenen (08.10., Aufräumen Etappe 2; bis dahin „Alles unter Zahlen“)** (`components/os/FinanzenView.tsx`, Aufbau NUR in
  `lib/finanzen/navigation.ts`): Bereich aus `?space=` → Reiter → Kopf-Schalter (Privat · Business; ohne Haushalt Business). Privat: Überblick
  (inkl. Gesamt `#gesamt`) · Konten & Buchungen (Ebene 2) · Planung (Blätter als EINE Pillenreihe, `blaetterFuer`; Altbestand unter
  Selbstständigkeit) · Steuern. Business: Überblick (Cockpit · Controlling & Ziele) · Rechnungen & Zahlungen · Liquidität · Buchungen · Planung ·
  Steuern. Head of Finance = Knopf. Keine Nebenseiten unter app/os/finanzen — neue Finanz-Ansicht = Reiter/Ebene 2 dort, nie eine dritte Ebene,
  nie eine eigene Seite; alte Adressen nur in `next.config.mjs` (Wächter `tests/aufraeumen-etappe2.test.ts`). Links nur über `WEG`.
  Seit 22.10. abends ist Ebene 1 das Menü des Werkzeugs Finanzen in der linken Leiste (`FINANZ_MENUE`; Cockpit und Controlling & Ziele zwei Punkte der
  Gruppe Überblick) — die Seite trägt keine Reiterleiste mehr (Abschnitt „Werkzeug-Muster“); neue Ansicht = Eintrag in `FINANZ_MENUE` bzw. Ebene 2.
- **Blätter der Planung zusammengelegt (08.10. abends, Fragebogen Teil 3 Frage 10, Branch `finanzplan-blaetter`):** Privat 9 Blätter (Lage · Wochen-Check ·
  Planen · Monat · Privat · Selbstständigkeit · Gesellschaften · Gesamt · Fällig & Schulden), Business 6 (ohne Wochen-Check, Privat, Selbstständigkeit);
  „Treiber, Annahmen & Steuern“ samt Protokoll hinter dem Zahnrad (`ZAHNRAD`). Aufbau NUR in `lib/finanzen/plan/hilfen.ts` (`BLAETTER`, `ABSCHNITTE`,
  `blaetterFuer`, `abschnitteFuer`, `blattAus`); zusammengestellt in `components/os/finanzplan/Blaetter.tsx` (`BlattSeite`: Kopf + Abschnitte mit
  `Klappbar` aus `components/os/ui` — zugeklappt NICHT gerendert, Anker `#<abschnitt>`, Offen-Zustand im Browser gemerkt). Die Kennungen der früheren Blätter
  SIND die Kennungen der Blätter/Abschnitte — `geh('buchungen')`, Entscheidungen, Lücken und alte Adressen `?u=…` laufen über `blattAus` (Finanzplan.tsx
  schreibt alte Adressen per `router.replace` um, Parameter bleiben). Nur-Privat-Abschnitte (Budget, Entwicklung, Geldfluss) rendert die Business-Sicht gar
  nicht. Neue Ansicht der Planung = Abschnitt in `ABSCHNITTE` + Inhalt in `ABSCHNITT_INHALT`, nie eine neue Pille oder dritte Ebene; `steuern=<ort>` öffnet
  die Steuerkarte genau einer Gesellschaft. Wächter `tests/finanzplan-blaetter.test.ts` (≤ 9/6, alles erreichbar, jede Handwert-Kennung mit Eingabestelle,
  je Blatt-Tabelle jede Kennung einmal) und `tests/aufraeumen-etappe2.test.ts` (jede alte `?u=` in beiden Sichten).
- **Gemeinsamer Kern** `lib/kennzahlen/kern.ts` (Punkte, Ampel, Gewichte, Details) — Business-Index
  und Privat-Index rechnen damit. Neue Indizes: Register + Messungen, nie eigene Punkte-Logik.
- **Jede Kennzahl liefert `details`** (2–3 Punkte mit `href`) — alle Links über `lib/wege.ts` (WEG),
  nie Pfade von Hand. Zielseiten lesen den Link: Rechnung `?r=`, Zahlung `?z=`, Planposten `?p=`,
  Woche `?tag=`, Buchungen `?monat=&kat=&q=`, Anker `#abschluss` usw. (`components/os/ziel.ts`).
  Beendete Mandate und geschlossene Deals öffnen sich über den Link auch hinter Filtern.
  `tests/business-modell.test.ts` prüft, dass kein Link ins Leere zeigt.
- **Privat-Index** `lib/privat/` + `/api/privat`: nur der eigene Haushalt (`haushaltVon`), nur
  `einheit: privat`; Rücklage/Schwellen/Verlauf in `privat-index--<haushalt>`. Private Hälfte der
  Finanzen im Wachstums-Score = Privat-Index (veraltet > 45 Tage = Lücke).
- **Steuern** `lib/steuern/` + `/api/steuern`: nur Haushalt des Inhabers. Hinweis, keine
  Steuerberatung — Termine gerechnet (§ 108 AO), Beträge mit offengelegten Annahmen. Aufgaben vor
  Fristen heißen `steuer-<frist>` (private tragen „haushalt“), ohne Betrag im Titel.
- Lokaler Dev-Server: kommen Änderungen an bestehenden Dateien nicht an (alter Stand im Bundle),
  die Vorschau „make-os-entwicklung“ einmal neu starten. Produktionsbau prüfen: `MAKE_OS_DIST=.next-pruefbau
  npx next build`, dann Vorschau „make-os-pruefbau“ (Port 3011, mit CSP) — danach `.next-pruefbau` löschen.
- Next 15.5 (seit 26.09.): `params`/`searchParams`/`cookies()` sind Promises (`await`).
