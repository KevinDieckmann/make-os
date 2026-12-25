# Bereichsregeln `lib/heute`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Heute: Top 3, Tages-Briefing, Freigaben, Jahresziele, Eisenhower (10.10., Branch `heute-top3`, nur lokal; UPDATES.md)
Kevin 08.10. (Fragebogen): „Top-3 Prioritäten, von Manni vorgeschlagen; kurzes Tages-Briefing als Text; offene Freigaben von Manni; Fortschritt der Jahresziele“ · „Täglich Top-3
festlegen; Prioritäten (Eisenhower) sichtbarer“. Karten auf `/os` (je Bereich Privat bzw. Business, Flächen-Kennungen unverändert): `briefing`, `top3`, `zoe` (jetzt „Freigaben von Manni“ mit
den ersten drei), `ziele` (Jahresziele mit Prozent + Link `WEG.ziel`, auch im Business), `aufgaben` (Eisenhower-Zeichen, sortiert nach Feld).
- **Eisenhower an EINER Stelle** `lib/aufgaben/eisenhower.ts` (rein): wichtig = Priorität hoch/kritisch (oder Grund von außen), dringend = Deadline ≤ 2 Tage, `quadrantVon`, `EISENHOWER_NAME`;
  „Geplant“ im Agenten-Bereich nimmt dieselbe Regel. Zeichen `EisenhowerZeichen` (components/os/aufgaben/Zeichen.tsx); **nur kritisch pulsiert** (`krit-puls`). Nie eine zweite Vierfelder-Regel.
- **Top 3 = Regelwerk, kein Modell** (`lib/heute/top3.ts` rein, `top3-server.ts`): Punkte aus überfällig/heute/kritisch/hoch/Meilenstein-Frist/blockiert andere; Vorschlag ab `VORSCHLAG_AB`,
  nie Wartendes/Erledigtes/bei Manni/fremd/anderer Bereich. Liest NUR über `ladeAufgabenSicht(person)` (nie fremdes „nur ich“, Konto „nur Business“ ohne Privat). Festgelegt im Bestand
  `heute-top3--<person>` (IMMER mit Suffix, nur Aufgaben-Kennungen je Tag und Bereich, 45 Tage; `PERSON_BESTAENDE`, `JE_PERSON`); `PUT` mit `stand` (veraltet → 409), eine schon festgelegte
  erledigte Aufgabe darf bleiben. Abhaken nur über den Aufgaben-Schreibweg. **Ein Modell zum Umordnen nur hier andocken** (Kategorie `aufgaben`, KI-Tor), nie je Seitenaufruf.
- **Briefing = Regelwerk aus Zahlen** (`lib/heute/briefing.ts` rein, `briefing-server.ts`, gemerkt 60 s): 4–5 Sätze, nur Zahlen DES Bereichs (nie Gesundheit/Familie/Erholung). Der Manni-Morgenlauf
  taugt dafür nicht (Systemlauf des Inhabers über alle Bereiche).
- Routen `GET/PUT /api/heute/top3`, `GET /api/heute/briefing`: Klasse `person` (`eigenePerson`, Dienstweg 403), `?space=` filtert auf dem Server (ohne: beide Bereiche der Person; Konto „nur Business“
  nie Privat). Wächter `tests/heute-top3.test.ts` („Sicht Business bekommt nichts aus Privat“, „Person B sieht … von A nicht“), Messlatte-Marke `top3`.

## Die nächsten 14 Tage · Jetzt-Leiste · Seit gestern (25.12., 12/10; Wächter `tests/heute-ausblick.test.ts`)
- **Ausblick** rein in `lib/heute/ausblick.ts` (`ausblickRechnen`, 14 Tage, höchstens 5 Punkte + `weitere`), Server `ausblick-server.ts` (gemerkt 60 s je Person/Bereich/Tag). Liest NUR
  vorhandene Wege: Termine `termineLesen` → `maskieren` (ohne „Belegt“ der anderen, Abgesagtes, Arbeitsort, Routinen; nur Kalender des Bereichs), Fristen `fristenLesen` (eigene/ohne Zuständigkeit,
  nur Bereich), Aufgaben `ladeAufgabenSicht(person)` (eigene offene mit Datum, nur Bereich). Privat über `privatAusgeblendetFuer` (fail-closed). **Ton:** rot (`brennt`) NUR bei kritischer
  Aufgabe, Kündigung oder Frist mit Folge (`FOLGE_ARTEN`); gelb (`eng`) = Tag mit ≥ 6 h oder ≥ 4 Punkten; übrige Punkte grau (`voll`). Punkte: Rot zuerst, dann nach Tag.
- Die Briefing-Route reicht `ausblick` und (nur Business) `seitGestern` durch — **neue Felder im `BriefingAntwort` auch in `app/api/heute/briefing/route.ts` eintragen** (die Route kopiert einzeln).
- **Seit gestern** (`lib/heute/seit-gestern.ts`): nur Business, gezählt aus `ereignisseSeit` (nur Kennungen, schon für die Person gefiltert); neue Art = Zeile in `SEIT_GESTERN_ARTEN`. Nie Namen/Beträge.
- **Jetzt-Leiste** (`lib/heute/jetzt.ts`): laufender bzw. nächster Termin + nächster offener Top-3-Punkt, oben in der Briefing-Karte.
- Manni liest denselben Ausblick über `ausblick_lesen` (lib/manni/ausblick-werkzeug.ts, Titel nur im `fremd()`-Block; Bild `antwort-bild-ausblick.ts` nur Zahlen).
