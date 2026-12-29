# Colorful

Mobile-first Web-App (Ordner `farbblick/`): Farben mit Live-Kamera erkennen, Foto aufnehmen oder aus der Galerie laden, mit dem Finger abtasten – und auf Arbeitsblättern **farbige Linien/Striche/Marker** für Rot-Grün-Sehschwäche umfärben, ohne Text, Beschriftungen und Papier anzufassen. Funktioniert als Offline-PWA (Service Worker + lokal gebündelte Schriften).

## Lokal starten

```bash
cd farbblick
python3 -m http.server 8765 --bind 127.0.0.1
```

Dann im Browser öffnen: `http://127.0.0.1:8765`

## Bedienung

- **Aufnahme-Knopf:** Ein kombinierter Knopf zeigt den aktuellen Modus (**Live** oder **Foto**) nur an; der Status selbst ist nicht anklickbar. Tippen nimmt im Live-Modus ein Standbild auf (**Foto aufnehmen**) und führt im Foto-Modus zurück zur Aufnahme (**Neues Foto**) bzw. zur Galerie (**Bild wählen**), solange noch kein Foto geladen ist.
- **Weißabgleich (WB):** Ein Tipp auf **WB** oben rechts kalibriert auf weißes Papier unter warmem Zimmerlicht; erneutes Tippen setzt den Weißabgleich zurück. Verfeinerte Grau-/Beige-Schwellen verhindern, dass neutrale Flächen fälschlich als Gelb benannt werden.
- **Farbkarte:** Zeigt den deutschen Farbnamen, HEX sowie Helligkeit und Sättigung. Ein Tipp auf die Farbkarte kopiert Name und HEX. Standard ist die genaue **1×1-Punktmessung** am weißen Mittelpunkt.
- **Schlauer Farbmodus:** Optional in **Optionen**. Misst eine kleine Fläche um den Punkt, nimmt die dominante Oberflächenfarbe, ignoriert Glanzpunkte und einzelne Ausreißer und benennt Materialien mit Farbe, etwa **Braunes Holz**, **Grauer Stein**, **Hellgrauer Marmor** oder **Graues glänzendes Metall**. Einfarbige Flächen ohne Materialstruktur behalten den normalen Farbnamen. Läuft lokal ohne Cloud.
- **Foto-Modus, Zoom & Teilen:** Pinch-Zoom bis 6× mit **1×**-Reset-Knopf und Doppeltipp. Kurzes Antippen setzt den Messpunkt direkt; das Fadenkreuz bleibt immer im sichtbaren Bereich zwischen Kopfzeile und unteren Knöpfen. **Teilen** öffnet das iPhone-Teilen-Menü (bzw. lädt das Foto herunter).
- **Sehhilfe / Original:** Umschalter in Live und Foto. Im Foto-Modus wird die Berechnung im Hintergrund-Worker (`cvd-worker.js`) ausgeführt und zwischengespeichert, sodass der Wechsel zwischen **Sehhilfe** und **Original** sofort ohne Neuberechnung erfolgt und Zoom sowie Fadenkreuz erhalten bleiben. Remappt nur **farbige Striche/Linien**; **Papier bleibt unverändert**. Zielpalette nur **kräftiges Gelb / Rot / Blau** (kein Grün; Grün-Eingaben → Blau). Farbmessung direkt am kleinen weißen Mittelpunkt (1×1). Keine Cloud-API.
- **Optionen:** Vollbild-Menü mit 44×44-pt-Tippflächen und Schließen-`×` (pausiert Kamera-Auswertung im Hintergrund). Schalter für **Farbnamen an Skizzen** (mit feiner Verbindungslinie), **Schlauer Farbmodus** (beim Start aus), **Farbnamen vorlesen** (auf Deutsch, beim Start standardmäßig aus, Auswahl wird gespeichert) und **Weißabgleich**.
- **Kamera & Licht:** Fordert Full HD (1080p) an und startet die Kamera nach App-Wechsel oder Sperrbildschirm (`visibilitychange`) automatisch neu. **Licht** zeigt im Foto-Modus sowie auf iOS WebKit / Geräten ohne Torch-Unterstützung direkt sichtbar an, dass die Taschenlampe nicht verfügbar ist.
- **Arbeitsblatt erkannt:** Schlägt im Live-Modus ein Foto mit gründlicher Sehhilfe vor und lässt sich bei Bedarf per kleinem `×` schließen.
- **Offline-PWA:** Service Worker (`sw.js`) und lokal gebündelte Schriften (`fonts/`) ermöglichen den Start vom Home-Screen auch ohne Internetverbindung. Die Kopfzeile zeigt die App-Version neben **Colorful**; sie entspricht dem Cache-Namen, aktuell **v8** (`colorful-v8`).
