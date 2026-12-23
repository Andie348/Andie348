# Street Runner 3D

Endlos-Laufspiel im Browser. Drei Spuren, springen, rollen und ausweichen.

## Spielen

Öffne `index.html` in Safari oder einem anderen Browser mit WebGL.

Vor dem Start eine Stufe wählen: Leicht, Mittel, Schwer, Hardcore oder Impossible. Jede Stufe hat mehr Hindernisse und ein höheres Tempo. Hardcore ist deutlich dichter und schneller als Schwer. Impossible ist zehnmal schneller als Hardcore. In jeder Reihe bleibt mindestens eine Spur frei: leer, zum Springen, zum Ducken oder über eine Rampe. Zwischen Bussen bleibt eine Spur frei. Höchstens sechs Busse hängen hintereinander. Ab drei Bussen auf einer Spur liegt eine Rampe davor.

Auf Objekten kannst du landen und weiterlaufen. Am Ende des Objekts fällst du herunter. Die meisten Busse stehen ohne Rampe auf der Spur. Nur selten liegt vor einem Bus eine flache Rampe. Ein Sprung auf die Rampe oder ein hoher Sprung von einem Dach landet wieder auf der Fläche. Die Busse sind kürzer. Direkt hinter einem Bus kann ein weiterer Bus ohne Lücke folgen, und du kannst über ihre Dächer weiterlaufen.

Booster liegen auf der Strecke: Schild, Magnet, Jetpack, Sprungfeder und doppelte Münzen. Das Jetpack hebt dich über die Hindernisse.

Auf dem iPad: Links / Rechts, Springen und Rollen über die Knöpfe oder durch Wischen. Oben links pausiert der Pause-Knopf das Spiel. Oben rechts steht die Version.

Im Hardcore-Modus und im Impossible-Modus wird die Strecke weiter voraus und schneller erzeugt.

## Lokal starten

```bash
cd street-runner
python3 -m http.server 8767 --bind 127.0.0.1
```

Dann `http://127.0.0.1:8767` öffnen.
