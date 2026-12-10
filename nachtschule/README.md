# Nachtschule

Browser-Horror in der Egoperspektive: jede Runde eine **neue zufällige Flurschule** bei Nacht. Versteck dich in den Spinden vor dem Lehrer (2D-Sticker-Billboard, Klassiker-Spruch + Nähe-Stimmen aus `audio/` — lauter wenn er nah ist, Clips/Spruch laufen zu Ende) und **finde den Ausgang**: offene EXIT-Tür am Campusrand, innen weiß leuchtend — **hineinlaufen = gewonnen** (kein Kompass — nur sanfte Nähe-Hinweise).

## Atmosphäre

Dichte Fog, flackernde/tote Neonröhren, Mondlicht durch Fenster, Notlicht-Rot, Schimmel-Texturen, Klassen/WC/Turnhalle mit eigenen Props (Tafeln, Bänke, Spinde, nasse Böden). Props sitzen am Boden bzw. an Wänden — keine schwebenden Meshes. Gameplay bleibt: Random Maps, klassisches FPS, 2D-Lehrer, Spinde, Ausdauer.

## Karte

Pro Start / Neustart erzeugt `generateSchool()` eine große Mehrflügel-Flurschule: **drei parallele Flure** (Nord / Haupt / Süd), Quergänge, Ostflügel, viele Klassen, WC, Turnhalle, Spinde. Typologie und CC0-Referenz: [`docs/floorplan.md`](docs/floorplan.md).

## Spielen

Öffne `index.html` lokal oder starte einen Static-Server im Ordner:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Dann `http://127.0.0.1:8765` öffnen.

### Steuerung

- **Bewegen:** WASD / Pfeiltasten / Touch-Stick — klassisch relativ zur Blickrichtung (W = vorwärts)
- **Sprinten:** Shift halten / Button „Sprinten“ — verbraucht Ausdauer, regeneriert in Ruhe
- **Umschauen:** Maus (Pointer Lock) / auf dem Bildschirm wischen (Touch)
- **Interagieren:** E / Leertaste / Button „Interagieren“ (Spind)
- **Ausgang:** offene Tür mit EXIT-Schild — reinlaufen zum Gewinnen
- Sticky Keys werden bei Unlock, Blur und Neustart geleert
- Im Spind stillhalten, bis der Lehrer vorbei ist
- ♪ = Stumm

## Technik

Statisches HTML/CSS/JS mit **Three.js** (CDN). Kein Backend, kein Build-Schritt. Geeignet für Static Hosting unter `nachtschule/`.
