# Versionsverlauf

## Noch nicht veröffentlicht

- **Hauptstrom** zeigt bei teilweise eingeschalteten Stromgruppen **Gemischt**. Bisher genügte eine ausgeschaltete Gruppe für die Anzeige **Aus**. Die Korrektur betrifft die Taste, die Einzelanzeige und die Demo. Der Spielbefehl bleibt unverändert.

## 0.5.2

- **Automatisch** und **Manuell** ersetzen die bisherigen Größenformate. Die blaue Ecke unten rechts ändert die Größe von Tasten, Schaltern und Anzeigen in Rasterstufen. Der Dialog erlaubt auch die direkte Eingabe von Spalten und Zeilen.
- Die Vorschau zeigt die neue Größe, benachbarte Elemente weichen aus. **Rückgängig** stellt Größe und Positionen gemeinsam wieder her. Vorhandene Größen und Schaltertypen werden übernommen.
- Jedes Profil bietet alle verfügbaren Tasten und Anzeigen. Kategorie und Suche nach Namen oder ID lassen sich kombinieren. Schaltertyp und Größe sind unabhängig.
- Alle 138 SDK-Felder stehen als Einzelwerte zur Wahl. Zusätzliche Messwerte kommen aus dem vorhandenen Telemetriestrom. Puls und Geschwindigkeit haben getrennte Kurven.
- Tests prüfen den SDK-Katalog, die Live-Anzeige mit dem CIG-Testserver, Größenänderungen mit Touch und Maus, Filter, Abbruch und Übernahme alter Layouts.

**Hinweis zu den Downloads von 0.3.0 bis 0.5.2** – Die Kurzanleitung in den fünf Windows-Paketen wurde redaktionell überarbeitet. Die EXE und die Lizenzdateien sind unverändert. Für die neu gepackten ZIPs gelten die SHA-256-Prüfsummen im jeweiligen [GitHub-Release](https://github.com/thezepter/BridgeOS/releases).

## 0.5.1

- Neben dem Verbindungsstatus steht der aUEC-Kontostand. Antippen öffnet die Finanzen mit Sitzungsbilanz und Archiv. Die Anzeige lässt sich ausblenden.
- Das aufklappbare Auftragsbuch zeigt den verfolgten Auftrag, das aktuelle Ziel, den Fortschritt und die Restzeit. Eine optionale Anzeige für das Dashboard steht in jedem Profil zur Verfügung.
- Aufträge, beobachtete Zieländerungen und Kontobewegungen bleiben lokal im Windows-Profil erhalten. Die Demo schreibt keine Einträge. Unterbrechungen setzen den Kontovergleich zurück.
- Tests prüfen das Archiv nach Neustart, beschädigte Einträge, Kontowechsel sowie die Bedienung im geschützten Spielmodus.

## 0.5.0

- Im Editor lassen sich Tasten, Instrumente und einzelne Messwerte per Touch oder Maus in einem gemeinsamen Raster verschieben, ergänzen, anpassen und entfernen. Anordnen, Rückgängig und Zurücksetzen gelten je Profil.
- **BridgeOS SIM** ist die neue Standardansicht. Die Optionen bieten weiterhin **BridgeOS Blue** sowie Einstellungen für Größe, Helligkeit und Warnleuchten. Vorhandene Belegungen und Auto werden übernommen.
- Die Anordnung bleibt pro Profil, Design und Rasterbreite auf dem Gerät erhalten. Bei Platzmangel erlauben Pfeile das Blättern im Spielmodus.
- Im **Anzug** ersetzen Puls, Helm, Vitaldaten und persönliche Warnleuchten die Schiffsinstrumente. In SIM stammen die Warnungen für Energie, Kühlung, Nähe und Raketen aus der Schiffstelemetrie.
- Der Wechsel vom Editor in den Spielmodus schließt die Bearbeitung. Tests decken diesen Wechsel, die Neuberechnung der Zeilenhöhe, das Verschieben und die Übernahme älterer Belegungen ab.

## 0.4.0

- Die Anwendung heißt jetzt **BridgeOS**. Touchpanel, Windows-Titel, Browser, Konsole, Dateieigenschaften und Downloads tragen den neuen Namen und die App hat ein eigenes Symbol.
- Das Windows-Paket heißt `BridgeOS-0.4-Windows-x64.zip`. Nach dem Entpacken startest du `BridgeOS.exe`.
- BridgeOS übernimmt das bisherige WebView2-Profil beim ersten Start. Gespeicherte Tastenbelegungen und die Auto-Einstellung haben im neuen Profil Vorrang.
- Zusätzliche Tests prüfen die Profilübernahme, den Fenstertitel und die Beschriftung der Oberfläche.

## 0.3.0

- BridgeOS filtert zusätzliche Mausereignisse, die Windows bei Berührungen oder Stifteingaben erzeugen kann. Das Panel setzt beim Antippen im Spielmodus keinen Standardpfeil.
- Die optionale **Mausdiagnose im Spielmodus** vergleicht den Windows-Zeiger, das aktive Fenster und die Mausbegrenzung. Sie zeigt das Ergebnis lokal in der Fußzeile.
- Die Windows-Tests prüfen die Erkennung von Touchereignissen, die Diagnoseanzeige und die Rückkehr zum normalen Fenster.

**Noch offen** ist, ob der Mauszeiger bei allen Kombinationen aus Star Citizen, Windows und Touchmonitor nach einer Berührung verborgen bleibt. Die [Anleitung zur Mausdiagnose](README.md#mauszeiger-nach-einem-tipp) hilft beim Eingrenzen.

## 0.2.0

- Das native Windows-Fenster mit WebView2 startet standardmäßig auf dem PC. Im Spielmodus nimmt BridgeOS Berührungen auf dem zweiten Bildschirm entgegen, während Star Citizen aktiv bleibt.
- Mit `--browser` lässt sich die bisherige Browseransicht öffnen. Das Windows-Fenster verwendet ein eigenes Profil für die Tastenbelegung.

## 0.1.0

- Erste Fassung des Rust-Hosts mit lokaler Star-Citizen-Telemetrie, Demo, Anzeigemodus und manuellen Spielaktionen.
- Die Touchoberfläche bietet fünf anpassbare Profile mit je zehn Tasten. Ein Tablet lässt sich optional über das lokale Netzwerk verbinden.
