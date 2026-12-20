# Versionsverlauf

## 0.3.0

- Vector filtert zusätzliche Mausereignisse, die Windows bei Berührungen oder Stifteingaben erzeugen kann. Das Panel setzt beim Antippen im Spielmodus keinen Standardpfeil.
- Die optionale **Mausdiagnose im Spielmodus** vergleicht den Windows-Zeiger, das aktive Fenster und die Mausbegrenzung. Sie zeigt das Ergebnis lokal in der Fußzeile.
- Die Windows-Tests prüfen die Erkennung von Touchereignissen, die Diagnoseanzeige und die Rückkehr zum normalen Fenster.

**Noch offen** ist, ob der Mauszeiger bei allen Kombinationen aus Star Citizen, Windows und Touchmonitor nach einer Berührung verborgen bleibt. Die [Anleitung zur Mausdiagnose](README.md#mauszeiger-nach-einem-tipp) hilft beim Eingrenzen.

## 0.2.0

- Das native Windows-Fenster mit WebView2 startet standardmäßig auf dem PC. Im Spielmodus nimmt Vector Berührungen auf dem zweiten Bildschirm entgegen, während Star Citizen aktiv bleibt.
- Mit `--browser` lässt sich die bisherige Browseransicht öffnen. Das Windows-Fenster verwendet ein eigenes Profil für die Tastenbelegung.

## 0.1.0

- Erste Fassung des Rust-Hosts mit lokaler Star-Citizen-Telemetrie, Demo, Anzeigemodus und manuellen Spielaktionen.
- Die Touchoberfläche bietet fünf anpassbare Profile mit je zehn Tasten. Ein Tablet lässt sich optional über das lokale Netzwerk verbinden.
