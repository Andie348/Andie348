# Farbblick

Mobile-first Web-App: Farben mit Live-Kamera erkennen, Foto aufnehmen oder aus der Galerie laden und mit dem Finger abtasten – deutsche Farbnamen sehen und hören.

## Lokal starten

```bash
cd farbblick
python3 -m http.server 8765 --bind 127.0.0.1
```

Dann im Browser öffnen: `http://127.0.0.1:8765`

Kamera braucht HTTPS oder localhost. Auf dem iPhone die veröffentlichte HTTPS-URL nutzen.

## Bedienung

- **Live:** Kamera, Kreuz in der Mitte
- **Foto:** aktuellen Kamerablick einfrieren, dann Finger über das Bild ziehen
- **Galerie:** Bild vom Gerät wählen und Farben abtasten
