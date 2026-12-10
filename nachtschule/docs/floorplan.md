# Nachtschule floor plan source

## Basis

Playable **Erdgeschoss** schematic for `game.js`, self-authored for the FPS grid, but laid out after a classic Prussian **Flurschule** (Mittelkorridor with rooms on both sides).

Primary historical reference (CC0 / public domain):

- **Gemeindeschulhaus Kurfürstenstraße, Berlin** — Grundrisse (Keller / OG), *Atlas zur Zeitschrift für Bauwesen*, Jg. 19, **1869**
- Rights: **Architekturmuseum der Technischen Universität Berlin (CC0)**
- Record: https://nat.museum-digital.de/object/2146498  
  Related sheet (Grundriss / Ansicht / Querschnitte): https://berlin.museum-digital.de/object/269155

Thumbnail of the CC0 sheet is stored as `../floorplan-source-thumb.jpg` (museum-digital preview).

## Typology mapped into tiles

| Historic element | In-game |
| --- | --- |
| Vorhalle / west entrance | Spawn vestibule (west end of Hauptflur) |
| Mittelkorridor / Hauptflur (~3–4 m) | Wide E–W hall (4 tiles), Spinde along walls |
| Klassenzimmer (north & south rows) | Sealed classrooms with punched doorways |
| Abortanlagen | WC blocks (tile 5) west vestibule + south mid |
| Lehrerzimmer | South mid office room |
| Treppenhaus / Nebeneingang | East vestibule |
| Versammlungssaal / Turnhalle wing | Large south hall (tile 6) via Quergang |
| Ausgang | EXIT at east Nebeneingang |

The grid is **not** a 1:1 CAD copy of the 1869 sheet (scale, gym wing, and locker rows are adapted for chase gameplay and mobile performance). Room order and corridor logic follow that Flurschule type.
