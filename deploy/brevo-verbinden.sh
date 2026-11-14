#!/usr/bin/env bash
# ─── MAKE OS · Brevo (CRM) anbinden — nur Kennzahlen (auf dem Server) ─────────────────────────────────────────────────
# Einmal ausführen — vom Mac aus, im Terminal (vorher in Brevo einen API-Schlüssel anlegen: UPDATES.md › 13.11. „Brevo“):
#   ssh -t make@SERVER sudo bash /srv/make-os/app/deploy/brevo-verbinden.sh
# Es fragt:
#   · den API-Schlüssel des Brevo-Kontos — verdeckt, genau EINMAL einfügen (doppelt Eingefügtes wird erkannt)
# Den Webhook-Token (für „Deal gewonnen“, erst Paket C) erzeugt das Skript selbst (Zufall); ein vorhandener bleibt auf Wunsch.
# Schreibt alles in /srv/make-os/app/.env (nur für den Nutzer make lesbar) und startet MAKE OS neu. Danach holt der Takt stündlich
# die Kennzahlen (nur Summen je Tag, keine Personen).
#
# Werte NIE in den Chat, NIE ins Repo. Der Schlüssel erscheint nirgends: nicht auf dem Bildschirm (nur die letzten vier Zeichen),
# nicht in der Prozessliste, nicht im Log.
#
# Entfernen: dieses Skript mit --entfernen (löscht die Zeilen; den Schlüssel in Brevo unter „SMTP & API › API-Schlüssel“ löschen).
# Die gespeicherten Tageswerte (Bestand brevo-kennzahlen) und die Einstellungen bleiben stehen.
set -euo pipefail
cd /srv/make-os/app
ENV_DATEI=/srv/make-os/app/.env
[[ -f "$ENV_DATEI" ]] || { echo "Keine $ENV_DATEI gefunden — ist das der MAKE-OS-Server?"; exit 1; }

schreibe_env() { # $1 = zusätzliche Zeilen (leer beim Entfernen)
  local tmp; tmp="$(mktemp /srv/make-os/.env-neu.XXXXXX)"   # außerhalb des Git-Ordners, gleiches Laufwerk
  chmod 600 "$tmp"
  grep -v -E '^BREVO_(API_KEY|WEBHOOK_TOKEN)=' "$ENV_DATEI" > "$tmp" || true
  [[ -n "$1" ]] && printf '%s\n' "$1" >> "$tmp"
  chown --reference="$ENV_DATEI" "$tmp"
  mv "$tmp" "$ENV_DATEI"
}

neu_starten() {
  echo "Starte MAKE OS neu (etwa eine halbe Minute) …"
  docker compose up -d --force-recreate app arbeiter >/dev/null 2>&1
  for _ in $(seq 1 40); do
    [[ "$(docker compose ps app --format '{{.Status}}')" == *"(healthy)"* ]] && return 0
    sleep 3
  done
  echo "MAKE OS braucht länger als sonst — bitte in ein paar Minuten die Seite öffnen."
}

if [[ "${1:-}" == "--entfernen" ]]; then
  schreibe_env ""
  neu_starten
  echo "Entfernt. MAKE OS fragt Brevo nicht mehr ab. In Brevo: den API-Schlüssel löschen."
  exit 0
fi

SCHLUESSEL=""
for versuch in 1 2 3; do
  read -rsp "API-Schlüssel von Brevo EINMAL einfügen, dann Enter (man sieht nichts): " ROH; echo
  ROH="$(printf '%s' "$ROH" | tr -d '[:space:]')"
  HAELFTE=$(( ${#ROH} / 2 ))
  if [[ -z "$ROH" ]]; then echo "Da kam nichts an — bitte den Schlüssel einfügen (Cmd+V), dann Enter."; continue; fi
  if (( ${#ROH} % 2 == 0 )) && [[ "${ROH:0:$HAELFTE}" == "${ROH:$HAELFTE}" ]]; then echo "Der Schlüssel kam doppelt an (zweimal eingefügt) — bitte genau EINMAL einfügen."; continue; fi
  if [[ "$ROH" =~ ^[A-Za-z0-9_-]{20,400}$ ]]; then
    SCHLUESSEL="$ROH"; echo "Erkannt: ${#SCHLUESSEL} Zeichen, endet auf ••••${SCHLUESSEL: -4}"
    # Annahme (nicht in der API-Doku belegt): Schlüssel der API v3 beginnen mit „xkeysib-“ — nur ein Hinweis, kein Abbruch.
    [[ "$SCHLUESSEL" == xkeysib-* ]] || echo "Hinweis: Der Schlüssel beginnt nicht mit „xkeysib-“ — ist es wirklich ein API-Schlüssel (kein SMTP-Schlüssel)?"
    break
  fi
  echo "Das sieht nicht wie ein API-Schlüssel aus (mindestens 20 Zeichen, Buchstaben/Ziffern/Bindestrich)."
done
unset ROH
if [[ -z "$SCHLUESSEL" ]]; then echo "Abbruch nach drei Versuchen — nichts gespeichert."; exit 1; fi

ALT_TOKEN="$(grep -E '^BREVO_WEBHOOK_TOKEN=' "$ENV_DATEI" | head -1 | cut -d= -f2- || true)"
TOKEN=""
if [[ "$ALT_TOKEN" =~ ^[A-Za-z0-9_-]{24,128}$ ]]; then
  read -rp "Es gibt schon einen Webhook-Token. Behalten? [J/n]: " BEHALTEN
  if [[ ! "${BEHALTEN:-j}" =~ ^[nN] ]]; then TOKEN="$ALT_TOKEN"; fi
fi
if [[ -z "$TOKEN" ]]; then TOKEN="$(od -An -tx1 -N24 /dev/urandom | tr -d ' \n')"; fi
unset ALT_TOKEN

schreibe_env "BREVO_API_KEY=${SCHLUESSEL}
BREVO_WEBHOOK_TOKEN=${TOKEN}"
unset SCHLUESSEL
echo "Gespeichert (nur für den Nutzer make lesbar)."
neu_starten
echo
echo "Danach in MAKE OS (als Inhaber): Brevo-Einstellungen — Pipeline wählen und jede Brevo-Stufe einer Kategorie zuordnen"
echo "(Erstgespräch, SQL, Angebot, Gewonnen, Verloren). Ohne Zuordnung bleiben die Deal-Kennzahlen leer („keine Daten“)."
echo
echo "Webhook „Deal gewonnen“ (Paket C) — in Brevo unter Einstellungen › Webhooks anlegen (UPDATES.md › 13.11. Brevo Paket C):"
echo "  Adresse:            https://<eure-Adresse>/api/brevo/webhook"
echo "  Anmeldung:          Bearer token"
echo "  Token:              ${TOKEN}"
unset TOKEN
echo
echo "Rückmeldungen (zugestellt/geöffnet/Abmeldung/Rückläufer) — in Brevo zwei Webhooks (transaktional + Marketing) mit demselben Token:"
echo "  Adresse:            https://<eure-Adresse>/api/brevo/rueckmeldung"
echo
echo "Optional in der .env (Vorgabe aus, UPDATES.md › 13./14.11. „Brevo nur Versand“):"
echo "  BREVO_SCHREIBEN=1   erlaubt das Schreiben nach Brevo (Vorlagen-Mails per Klick, Newsletter, Notiz am Deal)"
echo "  BREVO_AUTOMATIK=1   Newsletter-Bestätigung und Termin-Bestätigung über Brevo (nur zusammen mit BREVO_SCHREIBEN=1)"
