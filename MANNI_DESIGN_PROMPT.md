# Vision Control — Prompt für fünf Design-Richtungen (Nano Banana)

Ziel: fünf klar verschiedene Stil-Richtungen für **ein einziges Fenster**, in dem man das ganze Business im Gespräch mit Manni führt. Manni steht in der Mitte. Öffnet er etwas, wandert er nach links, und rechts erscheinen die Ergebnisse.

## So benutzt du die Prompts

1. Lade als Referenzbild die Manni-Figur hoch (die leuchtende Kugel mit Augen von der Website). Schreib dazu: „Use this character exactly as the assistant, keep its shape, eyes and glow.“
2. Kopiere zuerst den **Grundauftrag** (Block A) und direkt darunter **eine** Richtung (Block C1 bis C5). Ein Durchlauf je Richtung.
3. Lass je Richtung die **drei Zustände** (Block B) als drei Bilder erzeugen, im Format 16:9. So sieht man die Bewegung.
4. Gefällt eine Richtung, nutze die **Folge-Prompts** (Block D) für Handy, Detail und Vergleich.
5. Schick mir die zwei oder drei Bilder, die dir am besten gefallen. Daraus baue ich den neuen Stil in die Software.

Die Prompts sind auf Englisch, weil Bild-Modelle das genauer umsetzen. Die Texte in der Oberfläche bleiben Deutsch.

---

## Block A — Grundauftrag (immer zuerst einfügen)

```
You are designing a high-fidelity UI mockup for a desktop web app called "Vision Control".
It is the single command window of a business operating system. The user runs their whole
company by talking to one AI assistant called "Manni" — a friendly glowing orb with two
simple eyes (use the attached reference image for the character: keep its shape, eyes and
soft glow; it must stay recognisable and never become a robot or a human).

CORE IDEA
One window, nothing else. No sidebar navigation, no menu bar full of modules, no dashboard
grid of equal tiles. The assistant is the interface. Everything the user needs appears
because Manni brings it, and disappears when it is no longer needed.

THE CHOREOGRAPHY (most important)
- Resting state: Manni sits large in the centre of an otherwise calm screen, with one input
  line beneath him and three or four soft suggestion chips.
- Working state: when Manni opens something, he glides to the left third of the screen and
  becomes smaller. The conversation continues next to him. On the right two thirds, result
  panels slide in — a pipeline, an invoice list, a calendar, a document.
- Decision state: anything that changes data, costs money or leaves the company appears as
  one clear approval card with a single primary button "Ja, freigeben" and a quiet
  secondary "Nein". Money and outside actions carry a small label ("Geld", "geht nach außen").
- A thin line of light ("Lichtfaden") connects Manni to the panel he is talking about, so
  the eye always knows what he refers to.

WHAT MUST BE VISIBLE
- A slim instrument strip (five small gauges): Nordstern, MRR, Runway, Pipeline, Überfällig.
- The conversation: short user bubbles on the right, Manni's answers as plain text, each
  answer with tiny actions (copy, retry, read aloud, thumbs up/down, "Warum?").
- Live steps while Manni works, e.g. "öffnet Rechnungen ✓", "liest Pipeline …".
- A small status under Manni's name: "Bereit", "denkt …", "spricht".
- A microphone button and a paperclip next to the input.
- A small counter for waiting approvals.

CONTENT (German UI text, invented neutral demo data only)
Use German labels exactly: "Vision Control", "Manni", "Bereit", "Was ist los in der Firma?",
"Was steht heute an?", "Offene Freigaben", "Ja, freigeben", "Nein", "Warum?",
"Laufende Aufträge", "Heute wichtig", "Sag Manni, was zu tun ist …".
Example user line: "Wie stehen wir diese Woche?"
Example Manni answer: "Drei Dinge zuerst: zwei Rechnungen sind überfällig, ein Angebot wartet
auf Antwort, und der Termin am Donnerstag ist noch nicht bestätigt."
Example companies: "Nordwerk GmbH", "Grünfeld Bau", "Atelier Lindqvist".
Example amounts: "4.200 €", "12.750 €". No real brands, no real people, no logos.

HARD RULES
- Business only. Nothing private, no health, no family.
- Calm, confident, premium. Generous empty space. One accent, used sparingly.
- Red only for genuine urgency. Every number carries its label.
- Real, readable typography; no lorem ipsum, no garbled letters, no fake glyphs.
- Flat, straight-on screen render. No laptop, no hands, no desk, no perspective tilt,
  no device frame. 16:9, 2560×1440, crisp, pixel-accurate UI.
- Minimum touch target 44 px, body text large enough to read comfortably.
```

---

## Block B — Die drei Zustände (an jede Richtung anhängen)

```
Produce three separate images of the SAME screen in the SAME style, as a sequence:

IMAGE 1 — "Ruhe": Manni large in the centre, greeting line, one input line, four suggestion
chips, the instrument strip very quiet at the top. Nothing else. This frame must feel like
a calm invitation.

IMAGE 2 — "Arbeit": the user asked "Wie stehen wir diese Woche?". Manni has moved to the
left third and is smaller. Beside him the conversation with live steps. On the right two
panels have slid in: a sales pipeline with four stages and a short list of overdue invoices.
A thin line of light links Manni to the panel he is currently talking about.

IMAGE 3 — "Entscheidung": Manni still on the left. In the centre-right, in front of the
panels, one approval card: "Mahnung senden — Rechnung 2026-0142, Grünfeld Bau, 4.200 €,
12 Tage überfällig", label "geht nach außen", primary button "Ja, freigeben", secondary
"Nein", small link "Warum?". The panels behind are slightly dimmed.

Keep character, colours, type, spacing and corner radius identical across the three images.
```

---

## Block C — Fünf Richtungen (jeweils eine wählen)

### C1 — „Bühne“ (dunkel, filmisch, wie ein Kontrollraum)

```
STYLE DIRECTION 1 — "Bühne" (cinematic dark stage)
Near-black background (#0B0E10) with a very soft vignette. Manni is the only light source:
his glow gently lights the panels around him, like a spotlight on a stage. Panels are dark
glass with a hairline border and subtle depth. Accent: petrol/teal (#21B5AA, lighter
#58D9CD) for anything interactive; warm copper (#DE9E63) only for money. Typeface: a clean
geometric grotesk, large and airy. Motion feel: slow, weighty, deliberate. Mood: a quiet
mission control room at night — serious, focused, expensive.
```

### C2 — „Papier“ (hell, ruhig, redaktionell)

```
STYLE DIRECTION 2 — "Papier" (bright editorial calm)
Warm off-white background, deep ink text, wide margins, almost no boxes. Results are laid
out like a beautifully set magazine page: strong headline numbers, thin rules, small
captions. Manni is the single colourful element — a soft glowing orb on a paper-white
field. Accent: one deep petrol used for links and the primary button only. Typeface: an
elegant serif for headings paired with a quiet sans for data. Mood: a calm morning
briefing on good paper — clear, grown-up, unhurried.
```

### C3 — „Orbit“ (räumlich, Ergebnisse kreisen um Manni)

```
STYLE DIRECTION 3 — "Orbit" (spatial, results orbit the assistant)
Dark deep-blue-black space with a faint grid. Results are not rectangles in a column but
rounded cards arranged on gentle arcs around Manni, at different depths, the active one
largest and sharpest, the others smaller and softly blurred. Thin luminous arcs connect
them to Manni. In IMAGE 2 the orbit opens to the right as Manni moves left. Accent: teal
with a hint of violet in the glow. Typeface: modern rounded sans. Mood: a living system
you can reach into — playful but precise.
```

### C4 — „Werkbank“ (dicht, professionell, für Vielnutzer)

```
STYLE DIRECTION 4 — "Werkbank" (dense professional workbench)
Dark graphite surface with clearly separated, resizable panes — like a pro tool for
traders or editors, but tidy. A narrow conversation column on the left with a compact
Manni at its top, a wide working area on the right holding up to four panes in a grid,
each with a small title bar and one key number in large type. Keyboard hints visible
("⌘J", "/", "Esc"). Accent: a single crisp teal; states shown with small coloured dots.
Typeface: a precise sans with tabular numbers. Mood: fast, exact, built for someone who
uses it eight hours a day.
```

### C5 — „Gespräch“ (nur der Dialog, alles andere erscheint im Text)

```
STYLE DIRECTION 5 — "Gespräch" (conversation-first, results inline)
One centred column, like a very refined chat. Manni floats at the top of the column.
Results do not open in side panels — they unfold inline inside the answer as rich blocks:
a mini pipeline bar, a three-row invoice table, a calendar strip. A tap expands a block
to full width; then Manni slides to the left edge and the block grows to the right.
Soft dark background, large comfortable type, lots of vertical rhythm. Accent: teal.
Mood: as simple as texting a brilliant chief of staff.
```

---

## Block D — Folge-Prompts für die Richtung, die dir gefällt

**Mehr Varianten derselben Richtung**
```
Keep the character, layout logic and content exactly. Give me four variations that differ
only in: (a) how strong the glow is, (b) corner radius, (c) density of the right panels,
(d) whether the instrument strip sits at the top or wraps around Manni as a ring.
```

**Die Bewegung als Bildfolge**
```
Show the transition between IMAGE 1 and IMAGE 2 as six small frames in one wide strip:
Manni travelling from the centre to the left third while shrinking, the conversation
appearing beside him, the first panel sliding in from the right. Same style throughout.
```

**Handy**
```
Now the same design as a phone screen, portrait 1170×2532. Manni at the top, conversation
filling the screen, input with microphone and paperclip at the bottom above the home
indicator. When a result opens, it rises as a sheet from the bottom while Manni shrinks
into the header. Show three frames: Ruhe, Arbeit, Entscheidung.
```

**Die Freigabe-Karte groß**
```
A close-up of the approval card only, at 2× size, in this style. Show three versions:
an internal change (no label), an outside action (label "geht nach außen"), a money
action (label "Geld", amount prominent). Primary button "Ja, freigeben", secondary "Nein",
link "Warum?", and a tiny line "Rückgängig 12 s" after approval.
```

**Zwei Richtungen mischen**
```
Combine the calm emptiness and typography of direction [X] with the spatial result
arrangement of direction [Y]. Keep Manni, the German labels and the three-state sequence.
```

**Vergleich auf einem Blatt**
```
Put IMAGE 2 of all five directions side by side on one wide sheet, each labelled with its
German name (Bühne, Papier, Orbit, Werkbank, Gespräch), same content in each, so the styles
can be compared at a glance.
```

---

## Worauf du beim Ansehen achten kannst

- **Erkennst du in zwei Sekunden, was zuerst dran ist?** Wenn nicht, ist es zu voll.
- **Bleibt Manni die Hauptfigur**, auch wenn rechts viel offen ist?
- **Ist die Freigabe-Karte unübersehbar**, ohne zu schreien?
- **Würdest du darin acht Stunden arbeiten wollen?** „Bühne“ und „Orbit“ beeindrucken, „Werkbank“ und „Gespräch“ ermüden weniger.
- **Geht es auch am Handy?** Richtungen, die viele Flächen nebeneinander brauchen, tun sich dort schwer.

## Was ich danach von dir brauche

- Die zwei oder drei Lieblingsbilder (am besten Bild 2 „Arbeit“ je Richtung).
- Ein Satz je Bild: was dir daran gefällt und was stört.
- Hell oder dunkel als Standard, oder beides umschaltbar.
