# Nachtschule

Browser-Horror in der Egoperspektive: jede Runde eine **neue zufällige Flurschule** bei Nacht. Versteck dich in den Spinden vor dem Lehrer (2D-Sticker-Billboard, Klassiker-Spruch + Nähe-Stimmen aus `audio/` — lauter wenn er nah ist, Clips/Spruch laufen zu Ende) und **finde den Ausgang**: offene EXIT-Tür am Campusrand, innen weiß leuchtend — **hineinlaufen = gewonnen** (kein Kompass — nur sanfte Nähe-Hinweise).

## Atmosphäre

Dichte Fog, flackernde/tote Neonröhren, Mondlicht durch Fenster, Notlicht-Rot, Schimmel-Texturen, Klassen/WC/Turnhalle mit eigenen Props (Tafeln, Bänke, Spinde, nasse Böden). Props sitzen am Boden bzw. an Wänden — keine schwebenden Meshes. **Gehgeräusche** (Schritt/Gain nach Tempo), **loopendes BGM** (`audio/bgm-eerie-loop.mp3`, respektiert ♪-Mute) und zeitgesteuerte Events — u. a. **Licht aus ~3 Minuten** (Flurlicht dimmt/aus, Notlicht + EXIT + Taschenlampe bleiben nutzbar). Lehrer-Stimmen und Todesschrei laufen auf eigenen Audio-Bussen. Gameplay bleibt: Random Maps, klassisches FPS, 2D-Lehrer, Spinde, Ausdauer.

## Karte

Pro Solo-**Spiel starten** / **Nochmal** würfelt `resetGame()` einen **neuen Seed** (nie den letzten) und `generateSchool()` baut daraus eine große verzweigte Mehrflügel-Flurschule: **drei parallele Flure** (Nord / Haupt / Süd), viele Quergänge + Stichäste, West- und Ostflügel, Klassen, WC, Turnhalle, Spinde. Im Mehrspieler teilt der Host **einen** Seed pro Runde; Gäste behalten denselben. Typologie und CC0-Referenz: [`docs/floorplan.md`](docs/floorplan.md).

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

## Mehrspieler (wie Flieger / Himmelsstürmer)

Peer-to-Peer über **WebRTC** (Datenkanäle). Kurze 6-Zeichen-Codes werden über denselben Relay-Dienst vermittelt (`ntfy.sh`, Topic-Präfix `nachtschule-`). Danach läuft die Sync direkt zwischen den Browsern — kein eigener Spielserver.

### So verbindet ihr euch

1. Alle öffnen dieselbe Nachtschule-Seite (lokal oder gehostet).
2. Ein Gerät: **Mehrspieler → Spiel erstellen** → 6-Zeichen-Code **kopieren/teilen**.
3. Die anderen: **Mehrspieler → Spiel beitreten** → Code eingeben → **Weiter**.
4. Gastgeber startet, sobald mind. ein Mitspieler verbunden ist. Alle bekommen **dieselbe Schulkarte** (gemeinsamer Seed).
5. Andere Schüler erscheinen als **gekleidete Low-Poly-Figuren** (Oberteil, Hose, Haare, Accessoire). Die Kleidung wird pro Sitzplatz aus dem gemeinsamen Runden-Seed gewürfelt — gleiche Outfits auf allen Clients.
6. Der **Lehrer**-Sticker bleibt unverändert und läuft host-autoritativ (Gastgeber simuliert, Gäste empfangen).
7. Solo bleibt unverändert über **Spiel starten**.

Am zuverlässigsten im **selben WLAN**. Wenn kurze Codes ausfallen: im Lobby-Hinweis „Mit langen Codes verbinden“ (manueller SDP-Tausch wie beim Flieger).

## Technik

Statisches HTML/CSS/JS mit **Three.js** (CDN). Multiplayer in `mp.js` (WebRTC + ntfy-Signaling). Kein eigener Backend-Build. Geeignet für Static Hosting unter `nachtschule/`.
