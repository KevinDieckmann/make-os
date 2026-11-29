# Private App für ein weiteres Paar — eigene Instanz (29.11.)

Regel aus CLAUDE.md: **Testkunden und andere Paare nie auf unserer Instanz.** Jedes Paar bekommt eine eigene Instanz
(eigener Container, eigener Datenordner, eigene Schlüssel, eigene Adresse). Diese Anleitung beschreibt den Weg von
„leer“ bis „beide sind angekommen“. Geprüft ist der Ablauf in der App fünfmal hintereinander an leeren Instanzen
(`tests/privat-neue-instanz.test.ts`), das Einrichtungs-Skript im Testordner (`tests/privat-container.test.ts`).

## Was die App von selbst richtig macht

- **Eine private Instanz ist ein Haushalt.** Das erste Konto bekommt den Haushalt `zuhause`, wer eingeladen beitritt,
  kommt in denselben Haushalt (`lib/instanz/privat-haushalt.ts`). Business- und volle Instanzen bleiben unverändert.
- **Zweiter Faktor ist Pflicht** ab dem ersten Konto (neue Instanz). Die Anmeldung führt durch die Einrichtung.
- **Ankommen mit Maki** (`/os/ankommen`): Willkommen → Sicherheit → Gesundheit (Einwilligung in drei Stufen, freiwillig) →
  Wer sieht was → Paar-Start → Verbinden (Kalender, WHOOP) → Euer Ort (nur Inhaber: Verantwortlicher, Zugang) → Fertig.
  Jede Person hat ihre eigene Spur, „Heute“ zeigt einen Hinweis, bis sie fertig ist. Wiederholen: Einstellungen › Ankommen.

## Schritte am Server

1. **Server** (eigener, kleiner Hetzner-Server in Deutschland; eine private Instanz braucht etwa 400 MB Arbeitsspeicher):
   `deploy/server-einrichten.sh`, dann `deploy/server-haerten.sh` (SSH nur Schlüssel, Firewall, Auto-Updates).
2. **Adresse** beim Domain-Anbieter auf den Server zeigen lassen (A-Eintrag, auch `www`). Umlaute als Punycode.
3. **Caddy:** in `deploy/caddy/Caddyfile` den Block der privaten App (heute unsere Adresse) auf die neue Adresse ändern.
4. **Instanz anlegen** — leer, ohne Umzug:
   ```bash
   cd /srv/make-os/app && MAKE_OS_PRIVAT_ADRESSE=https://<adresse> deploy/privat-einrichten.sh --ohne-umzug
   ```
   Das Skript legt Ordner, Schlüssel und env-Dateien an (nie überschrieben, nie Werte im Log), startet die Instanz,
   richtet die Nachtsicherung ein und gibt den **Einmal-Code** für das erste Konto aus.
5. **Erstes Konto:** `https://<adresse>/anmelden` → „Einrichten“ mit dem Einmal-Code → zweiter Faktor → Ankommen.
6. **Partnerin/Partner einladen:** Einstellungen › Konto › Einladen → Code weitergeben → sie/er tritt bei → eigenes Ankommen.
7. **Pflicht für die Landingpage und die Datenschutzseiten:** im Schritt „Euer Ort“ (oder Einstellungen › Datenschutz)
   den Verantwortlichen eintragen.

## Noch offen (bewusst nicht eingeschaltet)

- **Selbst registrieren mit Bezahlung:** Ein Klick auf der Landingpage müsste eine NEUE Instanz anlegen (nicht ein Konto
  bei uns). Dafür fehlen: Zahlungsanbieter, AGB, Widerrufsbelehrung, Kündigung, und Server-Platz (der heutige Server hat
  1,9 GB — dort passen keine weiteren Instanzen). Bis Kevin das entscheidet, bleibt es aus; die Landingpage sammelt nur die Warteliste.
- **Server nur mit der privaten App:** Das Skript ist heute für „zweiter Container neben der Business-App“ gebaut (es trägt
  die Brücke „Belegt“ in die Business-`.env` ein). Auf einem eigenen Server ohne Business-App ist das harmlos, aber noch
  nicht am echten Server erprobt — vor dem ersten fremden Paar einmal durchspielen.
- **Einwilligungstexte Gesundheit** nennen noch den Produktnamen des Business-Systems; sie sind eine feste Fassung mit
  Nachweis und werden nur mit neuer Fassung geändert (Entscheidung Kevin).
