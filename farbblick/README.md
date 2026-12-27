# Colorful

Mobile-first Web-App (Ordner `farbblick/`): Farben mit Live-Kamera erkennen, Foto aufnehmen oder aus der Galerie laden, mit dem Finger abtasten – und auf Arbeitsblättern **farbige Linien/Flächen/Marker** für Rot-Grün-Sehschwäche umfärben, ohne Text und Beschriftungen anzufassen.

## Lokal starten

```bash
cd farbblick
python3 -m http.server 8765 --bind 127.0.0.1
```

Dann im Browser öffnen: `http://127.0.0.1:8765`

## Bedienung

- **Aufnahme-Knopf:** Ein kombinierter Knopf zeigt den aktuellen Modus (**Live** oder **Foto**) nur an; der Status selbst ist nicht anklickbar. Tippen nimmt im Live-Modus ein Standbild auf (**Foto aufnehmen**) und führt im Foto-Modus zurück zur Aufnahme (**Neues Foto**) bzw. zur Galerie (**Bild wählen**), solange noch kein Foto geladen ist.
- **Galerie:** Lädt ein bestehendes Foto vom Gerät direkt in den Foto-Modus.
- Kreuz erst beim Ziehen bewegen; im Ring 2×-Zoom.
- **Optionen:** Vollbild-Menü mit Schließen-X oben rechts. Farbnamen/Labels an Skizzenstrichen per Schalter An/Aus (gespeichert in localStorage).
- **Licht / Licht an:** Schaltet die Kamera-Taschenlampe (Rückkamera-Torch) im Live-Modus ein oder aus; auf Geräten ohne Torch-Unterstützung erscheint ein kurzer Hinweis.
- **Sehhilfe / Original:** Umschalter in Live und Foto. Remappt nur **farbige Striche/Linien** (Marker, Buntstift, Diagrammkanten); **Papier bleibt unverändert** (auch cremiges/beigefarbenes/leicht bläuliches Blatt). Zielpalette nur **kräftiges Gelb / Rot / Blau** (kein Grün; Grün-Eingaben → Blau). Farbmessung direkt am kleinen weißen Mittelpunkt. Live bis ~2880 px; Optionen für Skizzen-Labels. Farbnamen/Kreuz zeigen weiter die **Originalfarbe**. Keine Cloud-API.
- **Arbeitsblatt erkannt:** Kamera schlägt Foto vor → gründliche Offline-Sehhilfe über das ganze Blatt.
