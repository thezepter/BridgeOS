# BridgeOS · Touchpanel für Star Citizen

BridgeOS zeigt auf einem zweiten Bildschirm Flugdaten, Schiffsstatus und Reserven aus Star Citizen. Mit einem Fingertipp lassen sich zum Beispiel Fahrwerk, Licht und VTOL bedienen. Der Rust-Host verbindet sich direkt mit der offiziellen Telemetrie-Schnittstelle des Spiels. Ein zweiter Bildschirm mit Touchfunktion genügt.

**[BridgeOS 0.5.2 für Windows x64 herunterladen](https://github.com/thezepter/BridgeOS/releases/download/v0.5.2/BridgeOS-0.5.2-Windows-x64.zip)** · [Kurzanleitung](START.txt) · [Versionsverlauf](CHANGELOG.md) · [Selbst bauen](#quellcode-und-build)

![Demo mit Flugdaten, Schiffsstatus und zehn Tasten für das Flugprofil](Vorschau.png)

## Installation und erster Start

1. Das Windows-Paket `BridgeOS-0.5.2-Windows-x64.zip` unter [Releases](https://github.com/thezepter/BridgeOS/releases/latest) auswählen und vollständig entpacken. Das von GitHub angebotene Quellcodearchiv enthält keine ausführbare Datei.
2. Eine ältere BridgeOS-Instanz schließen. `BridgeOS.exe` starten und das Konsolenfenster geöffnet lassen. Für das Touchfenster wird die [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) benötigt.
3. In der Demo kannst du alle Profile ausprobieren. Bis du die Verbindung einrichtest, sendet BridgeOS keine Befehle an das Spiel.
4. Für den ersten Live-Test die [Telemetrie im Spiel einrichten](#spiel-und-bedienung) und in BridgeOS bei **Verbinden** die Option **Nur anzeigen** aktivieren. Wenn die Daten ankommen, kannst du die Verbindung mit aktivierten Spielaktionen erneut herstellen.

**Umstieg von 0.2 bis 0.4** – Beim ersten Start übernimmt BridgeOS das bisherige Windows-Profil, sofern noch kein neues Profil existiert. Tastenbelegungen und die Auto-Einstellung bleiben beim gleichen lokalen Port erhalten. Im Browser gilt die Übernahme für denselben Browser und dieselbe Adresse. Die Spiel-Passphrase gibst du nach jedem Programmstart neu ein.

## Spielmodus am Touchmonitor

1. BridgeOS.exe starten, das Fenster auf den Touchmonitor ziehen und die Verbindung einrichten.
2. Oben rechts **Spielmodus** antippen. Der grüne Knopf **Spielmodus beenden** zeigt, dass der Fokusschutz aktiv ist.
3. Einmal zu Star Citizen wechseln. Jetzt lassen sich die Tasten, die Profile und Auto bedienen. Zum Bearbeiten oder erneuten Verbinden den Spielmodus verlassen.

Im Spielmodus empfängt das Windows-Fenster die Kontakte und lässt WebView2 nur die Anzeige und die Bedienlogik verarbeiten. Es nutzt [WS_EX_NOACTIVATE](https://learn.microsoft.com/windows/win32/winmsg/extended-window-styles) und beantwortet die Windows-Anfragen [WM_POINTERACTIVATE](https://learn.microsoft.com/windows/win32/inputmsg/wm-pointeractivate) sowie [WM_MOUSEACTIVATE](https://learn.microsoft.com/windows/win32/inputdev/wm-mouseactivate) ohne Aktivierung. BridgeOS setzt den Fokus anderer Fenster nicht um. Der Schutz gilt ausschließlich für diesen Modus. Alte Browser-Tabs nach dem Umstieg schließen.

### Mauszeiger nach einem Tipp

Ab Version 0.3 filtert BridgeOS im Spielmodus zusätzliche Mausnachrichten heraus, die Windows aus Touch- und Stifteingaben erzeugt. Das Fenster setzt bei Berührung keinen Standardpfeil. Die Mausposition, die Mausbegrenzung und die globalen Zeigereinstellungen bleiben unverändert. Ein ähnliches Verhalten in Star Citizen mit einem anderen Touchpanel beschreibt der [Fehlerbericht STARC-226735](https://jira.external-share.com/issue/8c03f3e8-a6ae-41cb-9622-39f98e413075/BGMR-20026).

Um einen verbleibenden Fehler einzugrenzen, im Dialog **Verbindung** die **Mausdiagnose im Spielmodus** einschalten. In den Spielmodus wechseln und Star Citizen wieder aktivieren. Dann auf den Profilnamen **Systeme** tippen und direkt danach die Maus bewegen. Der Profilwechsel bleibt lokal und sendet keinen Spielbefehl. Die Fußzeile vergleicht den Windows-Zeiger, das aktive Fenster und die Mausbegrenzung beim ersten Kontakt und 1,3 Sekunden später. **Touch** bedeutet, dass Windows den Zeiger wegen Touch oder Stift unterdrückt. **Außerhalb** bezieht sich auf das BridgeOS-Fenster. Einen vom Spiel selbst gezeichneten Zeiger erkennt die Diagnose nicht. BridgeOS speichert die Messwerte nicht und sendet sie an kein anderes Gerät.

## Spiel und Bedienung

- Die Demo startet ohne Kontakt zum Spiel. Sie zeigt Beispielwerte und bestätigt Berührungen lokal.
- In den Star-Citizen-Optionen unter **Comms, FOIP, VR & Head Tracking** die Option **Game Telemetry** einschalten. **Local Services Access** auf **Local Only** lassen. Nur für Steuerung auch **Game Telemetry Actions** aktivieren. **Game Telemetry Debug Info** ist optional.
- In BridgeOS **Verbinden** wählen und die Spiel-Telemetrie-Passphrase einsetzen. **Nur anzeigen** blockiert Aktionen serverseitig für alle verbundenen Oberflächen. Bei einer neuen Passphrase im Spiel erneut verbinden.
- **Flug**, **Systeme**, **Taktik**, **Industrie** und **Anzug** starten mit je zehn Tasten und drei Anzeigen pro Profil. **Auto** folgt der Rolle und dem Betriebsmodus. Die manuell gewählte Seite bleibt bis zum nächsten Kontextwechsel.
- Die vom Spiel gemeldete Liste entscheidet über zulässige Aktionen. Welche davon in der aktuellen Situation funktionieren, entscheidet das Spiel beim Tastendruck. Selbstzerstörung, Schleudersitz, Notausstieg und Abwurf flüchtiger Ladung sind zusätzlich gesperrt. Es gibt keine Makros, Tastatursimulation oder automatischen Aktionen.
- Die Schiffszeichnung dient als Schema für jedes Schiff. Messwerte erscheinen nur, wenn der aktuelle Spielkontext sie enthält. Die Geschwindigkeit wird in m/s angezeigt. Das Profil **Anzug** startet mit persönlichen Anzeigen und Warnungen. Schiffswerte erscheinen dort nur, wenn du sie selbst hinzufügst.

## Auftragsbuch und aUEC

Tippe oben auf **Aufträge**. Das Fenster lässt sich auch im geschützten Spielmodus bedienen. Es bleibt über dem aktuellen Profil, bis du es mit **×** schließt. Bei langen Listen helfen die Pfeile unten rechts.

- **Aktuell** zeigt den im mobiGlas verfolgten Auftrag, den Auftraggeber, den aktuellen Zieltext und den Fortschritt der sichtbaren Ziele. Die Restzeit erscheint bei befristeten Aufträgen und wird in den letzten fünf Minuten orange. Ändert sich das Ziel, leuchtet die Anzeige kurz auf.
- **Verlauf** zeigt die auf diesem PC beobachteten Aufträge. Tippe auf einen Eintrag, um die damals angezeigten Ziele mit Uhrzeit zu lesen. Wird ein Auftrag nach einer Unterbrechung wieder verfolgt, kann ein weiterer Eintrag entstehen.
- **Im Dashboard** kannst du über den Stift, **+ Anzeige** und **Aktiver Auftrag** eine verschiebbare Anzeige in jedem Profil ergänzen. Ein Tipp auf diese Anzeige öffnet das Auftragsbuch.

Die [Spielertelemetrie](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/sc-game-telemetry-v1/messages/actorstate/) liefert jeweils den verfolgten Auftrag. Die [Auftragsdaten](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/sc-game-telemetry-v1/messages/contractdetails/) enthalten keine vollständige Auftragsliste oder Prämie. Eine beendete Verfolgung ist kein Beleg für Erfolg oder Abbruch.

![Auftragsbuch mit Ziel, Fortschritt und Countdown in der Demo](Auftragsbuch.png)

### Finanzen

Der goldene **aUEC-Kontostand** links neben **Demo** oder **Live** öffnet die Finanzen. Grün und Rot zeigen beobachtete Änderungen. Unter **Optionen** kannst du die Anzeige samt Finanzreiter für dieses Gerät ausblenden. Die lokale Aufzeichnung läuft weiter.

**Sitzung** zeigt Einnahmen, Ausgaben, Bilanz und nach einer Minute den rechnerischen Nettobetrag pro Stunde. **Archiv** umfasst alle gespeicherten Sitzungen im Windows-Profil. Der erste bekannte Stand ist eine Referenz. Bei fehlenden Werten, nach einer Trennung oder beim Spielerwechsel setzt BridgeOS die Vergleichsbasis neu. Ein vom SDK als unbekannt behandelter Nullwert erscheint als Strich. Zwischen zwei Messungen können mehrere Zahlungen zusammenfallen. Ein Zahlungsgrund lässt sich daraus nicht ablesen.

![Finanzfenster mit simulierten Kontobewegungen](Finanzen.png)

### Lokale Speicherung

BridgeOS schreibt bei Änderungen Zeitpunkte, Kontostände, Differenzen und beobachtete Auftragsdaten als Klartext nach `%LOCALAPPDATA%\BridgeOS\journal.jsonl`. Der Verlauf bleibt über Neustarts und Updates erhalten. Das Archiv ist gemeinsam für das Windows-Benutzerprofil. Die Spiel-Passphrase und der Spielername werden nicht als Felder gespeichert. Auftragsziele können Namen enthalten. Halte die Datei privat. Zum Sichern oder Zurücksetzen BridgeOS beenden und die Datei kopieren oder umbenennen.

Die Demo erzeugt keine Einträge. Das echte Archiv bleibt zum Nachschlagen auch im Demomodus verfügbar. Ein optional gekoppeltes Tablet erhält die aktuellen Live-Daten einschließlich Kontostand und Auftrag. Die gespeicherten Einträge sind ausschließlich über das lokale PC-Panel abrufbar.

## Dashboard einrichten

Oben rechts öffnet die Schaltfläche mit den Schiebereglern die **Optionen**. Dort wählst du **BridgeOS SIM** mit Kippschaltern und eingelassenen Leuchttasten oder **BridgeOS Blue** mit der bisherigen blauen Oberfläche. Du kannst Größe, Helligkeit und das Pulsieren der Warnleuchten anpassen.

Beende den **Spielmodus**, wähle ein Profil und tippe unten auf den **Stift**. Solange du das Dashboard bearbeitest, sind die Spielaktionen in diesem Panel gesperrt.

### Größe und Position ändern

1. Tippe auf eine Taste, einen Kippschalter oder eine Anzeige. Unter **Format** wählst du **Automatisch** für die vorgegebene Größe oder **Manuell** für eine eigene Größe.
2. Tippe auf **Speichern**. Ziehe bei manuellen Elementen die **blaue Ecke unten rechts** mit dem Finger oder der Maus. Die Vorschau zeigt **Spalten × Zeilen**. Beim Loslassen rastet die Größe ein. Andere Elemente weichen auf freie Plätze aus.
3. Für genaue Maße kannst du Spalten und Zeilen direkt im Dialog eingeben. Die Breite reicht von einer Spalte bis zur aktuellen Rasterbreite, die Höhe von einer bis zehn Zeilen. Beim Ziehen bleibt die linke obere Ecke fest. Am rechten Rand kannst du das Element erst nach links verschieben oder die gewünschte Breite eingeben.
4. Zum **Verschieben** ziehst du am restlichen Element. Gleich große Elemente tauschen Plätze. **Anordnen** schließt Lücken. Bei Platzmangel blätterst du mit den Pfeilen unten, auch im Spielmodus.

![Dashboard im Editor mit der blauen Ecke an der manuellen Anzeige Panzerung](Editor.png)

Kleine Instrumente zeigen weniger Details. Für lange Texte und den Kontostand sind mehrere Spalten sinnvoll. Bei passenden Aktionen wählst du in SIM unter **Bauart** zwischen Drucktaste und Kippschalter. Du kannst die Größe unabhängig davon ändern. Eine Haltedauer steht für Aktionen zur Verfügung, die das Spiel dafür freigibt.

### Tasten und Anzeigen finden

**+ Taste** und **+ Anzeige** öffnen in allen fünf Profilen dieselbe Auswahl für den jeweiligen Elementtyp. Unter **Kategorie** zeigt **Alle** den kompletten Bestand. Die **Suche** filtert nach Bezeichnung, Kategorie oder technischer ID. Beide Filter lassen sich kombinieren. So findest du etwa im Flugprofil über **Systeme** und `v_power` die Tasten für die Stromversorgung.

![Tastenauswahl mit Kategorie Systeme, Suche und manueller Größe](Auswahl.png)

- **Tasten** enthalten die Vorlagen aus allen Profilen. Bei einer Live-Verbindung mit Steuerung kommen die vom Spiel freigegebenen Aktionen und Kategorien hinzu. Die oben beschriebenen Sperren bleiben aktiv.
- **Anzeigen** umfassen sieben Instrumente, alle 138 Felder des eingebundenen CIG-Katalogs und die Boost-Anzeige. Du kannst etwa die Herzfrequenz neben die Fluggeschwindigkeit setzen. Die Diagramme laufen unabhängig. Ein Strich steht für einen fehlenden Wert. Die Demo liefert nur für einen Teil der Felder Beispieldaten.

**Entfernen** löscht ein einzelnes Element. **Standard** in der Werkzeugleiste setzt das ganze Profil nach Rückfrage für beide Designs zurück. **Rückgängig** holt bis zu 30 Schritte pro Profil in dieser Sitzung zurück.

Mit **Fertig** verlässt du den Editor. Änderungen werden sofort lokal gespeichert. Die Belegungen gelten für beide Designs. Positionen und manuelle Größen speichert BridgeOS getrennt je Design und Spaltenzahl. Beim Umstieg von 0.5.0 oder 0.5.1 übernimmt der Editor bisherige Größen und Schaltertypen.

### Was die Leuchten bedeuten

Im Live-Betrieb zeigen Schalter den vom Spiel gemeldeten Zustand. Eine bestätigte Anfrage allein schaltet keine Dauerleuchte ein. Einmalige Aktionen ohne Status haben nur kurzes Druckfeedback. In der Demo kannst du Schalter lokal ausprobieren.

Im aktuellen Quellstand fasst **Hauptstrom** die [neun Stromgruppen des Spiels](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/sc-game-telemetry-v1/messages/vehiclepowerstate/) zusammen. **Ein** bedeutet, dass alle neun als eingeschaltet gemeldet sind. **Aus** bedeutet, dass alle neun ausgeschaltet gemeldet sind. Bei unterschiedlichen Meldungen steht dort **Gemischt**, etwa wenn nur der Waffenstrom aus ist. Fehlen die Stromdaten, bleibt der Zustand unbekannt. Das Windows-Paket 0.5.2 zeigt bei gemischten Zuständen noch **Aus**.

In SIM zeigen die Schiffsprofile die Warnungen für Energie, Kühlung, Nähe und Raketen, sofern sie im Telemetriestrom enthalten sind. Orange und Rot geben die vom Spiel gemeldete Warnstufe wieder. Im Anzugprofil warnen die Leuchten bei höchstens 20 % Blutsauerstoff, Gesundheit oder Flüssigkeit. Diese Schwelle setzt BridgeOS.

![Eigenes Anzugprofil mit Puls, Helm und Vitalwerten](Anzug.png)

## Verbindung und Daten

Der Rust-Host öffnet standardmäßig nur 127.0.0.1 auf Port 47294. Das eigene Fenster hält den Zugriffsschlüssel im Sitzungsspeicher. Layout, Belegung, Darstellung und Auto-Einstellung bleiben im eigenen Profil unter `%LOCALAPPDATA%\BridgeOS\WebView2`. Einstellungen aus dem früheren Browserprofil werden nicht automatisch übernommen. Im optionalen Browserbetrieb bleibt Port 47292 voreingestellt.

Nach einem manuellen Verbindungsaufbau verwendet der Host die [offizielle Telemetry API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/) über lokales gRPC an 127.0.0.1 auf Port 2942. Die Spiel-Passphrase wird nur am PC eingegeben. Die Spiel-Passphrase bleibt im Arbeitsspeicher. [Kontostände und Auftragsdaten](#lokale-speicherung) werden lokal gespeichert. Den Link und die Passphrase privat halten und die Browser-Passwortspeicherung für dieses Formular ablehnen. Mit **Trennen** oder **BridgeOS beenden** wird der Client verworfen. Ein Tab allein beendet den Host nicht.

Der SDK-Client liest TelemetryStream, ListTriggerableActions und TriggerGameAction. BridgeOS gibt ausgewählte Anzeigefelder weiter. Zusätzliche Einzelwerte im sichtbaren Profil fragt die Oberfläche während der Live-Verbindung etwa alle 250 ms beim Rust-Host ab. Die Werte stammen aus dem vorhandenen Spielstream und werden nicht zusätzlich im Journal erfasst. Die Oberfläche erhält den aktuellen Stand über einen HTTP-Datenstrom mit maximal 20 Aktualisierungen pro Sekunde. Bei unveränderten Daten sendet der Host ein Lebenszeichen alle zwei Sekunden. Fünf Sekunden ohne neue Sequenznummer führen zum Status **Veraltet**. Aktionen werden dann abgewiesen. Der Client versucht nach einer unterbrochenen Verbindung automatisch, sie wiederherzustellen. Ein abgelehnter Zugang benötigt eine neue Eingabe.

### Optionale Startparameter

| Parameter | Wirkung |
| --- | --- |
| `--browser` | Im Standardbrowser öffnen, ohne Windows-Fokusschutz |
| `--no-open` | Sitzungslink nur im Konsolenfenster anzeigen |
| `--port 47292` | Lokalen HTTP-Port wählen, mit 0 einen freien Port zuweisen |
| `--lan 192.168.1.20` | Zusätzlich HTTPS auf der angegebenen privaten IPv4-Adresse des PCs und Port 47293 anbieten |

Für den Touchmonitor am PC sind keine Parameter nötig. Den optionalen LAN-Modus nur für ein eigenes Tablet im vertrauten lokalen Netz benutzen. Die Beispiel-IP durch die private IP des PCs ersetzen. Im lokalen Verbindungsdialog erscheint **Tablet koppeln**. Das startbezogene TLS-Zertifikat ist selbstsigniert. Vergleiche den SHA-256-Fingerabdruck mit dem im PC-Panel gezeigten Wert. Bei Abweichung oder fehlender Prüfmöglichkeit keine Verbindung herstellen. Der QR-Code berechtigt während dieser Sitzung zur Anzeige und bei aktivierter Steuerung zu Spielaktionen. Er enthält keine Spiel-Passphrase. Das Tablet kann den Host weder umkonfigurieren noch beenden. BridgeOS ändert keine Firewall-Regeln. Spielport 2942 im lokalen Modus belassen.

## Fehler eingrenzen

| Beobachtung | Nächster Schritt |
| --- | --- |
| BridgeOS startet nicht oder meldet einen belegten Port | Eine noch laufende Version schließen. Für einen Test wählt `BridgeOS.exe --port 0` einen freien Port. |
| **Offline** oder **Passphrase** | Star Citizen starten, Game Telemetry einschalten und die aktuelle Telemetrie-Passphrase erneut eingeben. |
| Werte erscheinen grau oder die Tasten sind gesperrt | Bei **Veraltet** neue Spielwerte abwarten. Bei **Live** die Einstellung **Nur anzeigen**, die Freigabe von Game Telemetry Actions und die aktuelle Rolle im Spiel prüfen. |
| Das Spiel verliert nach einem Tipp den Fokus | Das Windows-Fenster öffnen und den [Spielmodus](#spielmodus-am-touchmonitor) einschalten. |
| Der Mauszeiger bleibt sichtbar | Die [Mausdiagnose](#mauszeiger-nach-einem-tipp) einschalten und den Profilwechsel testen. |

Für Unterstützung und allgemeine Fragen zum Datenschutz erreichst du das Projekt über [BridgeOS Issues](https://github.com/thezepter/BridgeOS/issues). Für eine Fehlermeldung reichen zunächst BridgeOS-Version, Spielversion, Windows-Version, Bildschirmauflösung und die Schritte zum Nachstellen. Die Meldungen sind öffentlich. Passphrasen, Sitzungslinks, QR-Codes und persönliche Spieldaten bitte weglassen.

## Quellcode und Build

- `src/telemetry.rs` liest aus den SDK-Kanälen, wertet Datenalter und Berechtigungen aus und liefert Beispieldaten.
- `src/main.rs` enthält Startlogik, Sitzungsverwaltung, Webserver und API. `web/` enthält den Browserclient.
- `src/desktop.rs` implementiert Windows-Fenster, Eingabebehandlung und Spielmodus. `src/desktop_test.rs` prüft den Weg von den Fensternachrichten bis zur gRPC-Testinstanz.
- Die Abhängigkeiten aus [CIGs StarDeck-Repository](https://github.com/cig-oss/sc-stardeck-plugin/tree/8e7c47f9f8834e31eb4363d9aff0d7fbd1ffc78b) sind auf Revision `8e7c47f` (StarDeck v1.0.1) festgelegt. Die vier Crates für Client, Protokoll, Katalog und Testserver bleiben unverändert. Bei einem inkompatiblen Spielupdate diese vier gemeinsam gegen das [passende SDK](https://developers.robertsspaceindustries.com/) prüfen. Die Kompatibilität kann sich zwischen Spielversionen ändern.
- Voraussetzungen sind PowerShell 7, Rust ab 1.95 mit MSVC, Visual Studio C++ Build Tools, ein Windows SDK, Git und protoc. Das Skript findet optionale lokale Installationen von Rust und protoc unter `.work/`. Alternativ kann `PROTOC` auf die ausführbare Datei verweisen.
- Aus PowerShell 7 im Projektordner `./build.ps1` ausführen. Das Skript testet und baut mit Cargo.lock und erstellt den Versionsordner unter `dist` und das ZIP samt Lizenztexten. Bei der ersten Auflösung ist Internetzugriff für GitHub und crates.io erforderlich.
- Einzelne Prüfungen bei eingerichteter Toolchain mit `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` und `cargo test --locked` ausführen. Zusätzliche Browserprüfungen benötigen Node, ein auflösbares playwright-core und dessen Chromium. Mit `cargo test --locked -- --include-ignored` läuft auch der Touch-Test mit CIGs gRPC-Testserver. `node tests/touch.cjs dist/BridgeOS-0.5.2/BridgeOS.exe` prüft die Release-Datei im Demobetrieb.

### Änderungen testen und veröffentlichen

Für den vollständigen Testlauf muss die WebView2 Runtime installiert sein. Node muss `playwright-core` mit einem passenden Chromium finden. Die Tests verwenden Demo- und Testdaten. Ein laufendes Spiel und eine echte Passphrase sind dafür entbehrlich.

```powershell
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked -- --include-ignored
./build.ps1 -OutputDirectory dist/github
node tests/touch.cjs dist/github/BridgeOS-0.5.2/BridgeOS.exe
```

Nach erfolgreichen Tests die zugehörigen Änderungen an Code, README und [Versionsverlauf](CHANGELOG.md) gemeinsam einchecken. Für die nächsten Ausbauschritte bleibt BridgeOS in der Reihe **0.5.x**. Für eine neue Version die Nummern in Cargo.toml, Cargo.lock, Fenstertitel, Kurzanleitung und Downloadlinks abgleichen. Das Windows-ZIP mit den Lizenztexten gehört zum jeweiligen GitHub-Release. Vor der Veröffentlichung den Paketinhalt und die SHA-256-Prüfsumme kontrollieren.

## Prüfung und Grenzen

Der Windows-Test verwendet ein unsichtbares WebView2-Fenster, adressierte Windows-Nachrichten und einen lokalen CIG-Testserver. Er prüft Aktivierungsantworten, Touch, Maus, abgebrochene Kontakte und Rückkehr zur Einrichtung. Die übrigen Tests decken unter anderem eine abgelehnte Passphrase, Anzeigemodus, Kontextwechsel, manuelles Auslösen, Haltedauer, eingefrorene Frames, getrennte Sitzungsrechte und lokale TLS-Initialisierung ab. Der Demo-Browsertest prüft das Auftragsbuch und das Finanzarchiv mit isolierten Beispieldaten nach einem Neustart. Er prüft außerdem Größenänderungen und Verschieben mit Touch und Maus, Suche und Kategorien, Abbruch, Profilwechsel, Wiederherstellen, Übernahme alter Größen und Belegungen sowie acht Ansichtsgrößen von 390 × 844 bis 3072 × 1280. Ein echter Spielflug, der physische Touchmonitor, der Spielton und ein separates Tablet wurden nicht getestet.

## Projekt und Komponenten

BridgeOS ist ein kostenloses, unabhängiges Projekt für Star Citizen. RSI und Cloud Imperium Games geben BridgeOS weder heraus noch leisten sie Support dafür. Die Bedienoberfläche, Symbole und das Schiffsschema sind eigene Entwürfe.

Die SDK-Komponenten von CIG werden unverändert eingebunden. Für sie gelten die [CIG-Lizenz](https://github.com/cig-oss/sc-stardeck-plugin/blob/8e7c47f9f8834e31eb4363d9aff0d7fbd1ffc78b/LICENSE) und die [Hinweise von CIG](https://github.com/cig-oss/sc-stardeck-plugin/blob/8e7c47f9f8834e31eb4363d9aff0d7fbd1ffc78b/NOTICE). Das Windows-Paket enthält die beiden Texte und die Lizenzhinweise der weiteren Bibliotheken.
