# Nachtschule floor plan source

## Basis

Playable **Erdgeschoss** layouts are generated at runtime by `generateSchool()` in `game.js` (new seed each start/restart). The generator follows a classic Prussian **Flurschule** typology (Mittelkorridor with rooms on both sides), not a fixed CAD copy.

Primary historical reference (CC0 / public domain):

- **Gemeindeschulhaus Kurfürstenstraße, Berlin** — Grundrisse (Keller / OG), *Atlas zur Zeitschrift für Bauwesen*, Jg. 19, **1869**
- Rights: **Architekturmuseum der Technischen Universität Berlin (CC0)**
- Record: https://nat.museum-digital.de/object/2146498  
  Related sheet (Grundriss / Ansicht / Querschnitte): https://berlin.museum-digital.de/object/269155

Thumbnail of the CC0 sheet is stored as `../floorplan-source-thumb.jpg` (museum-digital preview).

## Typology mapped into tiles

| Historic element | In-game |
| --- | --- |
| Vorhalle / entrance | Spawn vestibule (west **or** east end of Hauptflur) |
| Mittelkorridor / Hauptflur (~3–4 m) | Wide E–W hall (3–4 tiles), Spinde along walls |
| Klassenzimmer (north & south rows) | Sealed classrooms with punched doorways |
| Abortanlagen | WC blocks (tile 5) near vestibules |
| Lehrerzimmer | South-side classroom block (flavour) |
| Treppenhaus / Nebeneingang | Opposite vestibule from spawn |
| Versammlungssaal / Turnhalle wing | Large south hall (tile 6) via random Quergang |
| Ausgang | EXIT far from spawn (player must find it; soft proximity hints only) |

Room counts, corridor placement, gym offset, and exit side vary per seed. Corridor logic still follows that Flurschule type.
