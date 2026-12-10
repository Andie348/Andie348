# Nachtschule

Browser-Horror in der Egoperspektive: große alte Schule bei Nacht. Versteck dich in den Spinden vor dem Lehrer (2D-Sticker-Billboard, „raus raus raus ich muss nach abudabi“) und folge den goldenen EXIT-Zeichen zum Ost-Nebeneingang.

## Karte / Bauplan

Das Erdgeschoss folgt einer klassischen preußischen **Flurschule** (Mittelkorridor, Klassen beiderseits, WC, Turnhalle/Aula). Grundlage und Lizenz: siehe [`docs/floorplan.md`](docs/floorplan.md) (CC0-Referenz: Gemeindeschulhaus Kurfürstenstraße, Berlin 1869).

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
- **Interagieren:** E / Leertaste / Button „Interagieren“ (Spind oder Ausgang)
- Im Spind stillhalten, bis der Lehrer vorbei ist
- ♪ = Stumm

## Technik

Statisches HTML/CSS/JS mit **Three.js** (CDN). Kein Backend, kein Build-Schritt. Geeignet für Static Hosting unter `nachtschule/`.
