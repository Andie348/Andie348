# Nachtschule floor plan source

## Basis

Playable **Erdgeschoss** layouts are generated at runtime by `generateSchool()` in `game.js`. Solo **Spiel starten** / restart always picks a **fresh random seed** (never reuses the previous solo seed). Multiplayer host rolls one shared seed per round; guests keep that host seed. The generator follows a Prussian **Flurschule** typology expanded into a multi-wing campus (parallel corridors + Quergänge), not a fixed CAD copy.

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
| Parallel Mittelkorridore (~3–4 m) | Three E–W halls: Nordflügel, Hauptflur, Südflügel with Spinde **only flush to walls** (never freestanding) |
| Quergänge | 3–5 full N–S cross halls linking all three Flure, plus partial Stichäste (Nord↔Haupt or Haupt↔Süd) |
| West-/Ostflügel | N–S wing halls on both ends with extra Klassen |
| Stichgänge | Short E–W branches off Quergänge into classroom bands (T-junctions) |
| Klassenzimmer | Sealed classrooms off every hall/branch (both sides where space allows); doors only at wall-segment ends |
| Abortanlagen | WC blocks (tile 5) near vestibules / wings |
| Versammlungssaal / Turnhalle wing | Large south hall (tile 6) via one or two Quergänge from Südflügel |
| Ausgang | Open EXIT doorway on outer campus edge (Südflügel vestibule, opposite spawn); white portal glow; walk-in win |

Footprint is roughly **~98–119 × 80–97** tiles (≈1 m each). Room counts, cross/branch placement, wing offsets, gym links, and exit side vary per seed — always a coherent multi-wing campus, not a single long corridor.
