/**
 * 设置页德语文案；键集与 zh 完全一致。
 */
import type { Key } from './zh.ts';

export const de: Record<Key, string> = {
  nav: 'Desktop-Pet-Konfiguration',
  intro: 'Mehrere Pets verwalten: Jedes Pet hat eigene Größe und Position (Änderungen werden automatisch gespeichert und gelten sofort).',
  // 卡片标题与卡片级说明；说明统一进问号气泡。
  petCardTitle: 'Pet-Konfiguration',
  avatarLabel: 'Avatar',
  avatarHint:
    'Das kleine Bild neben den Nachrichten dieses Pets im Chatfenster. Ohne Upload erscheint das Standard-Logo des Plugins; ein Upload greift sofort und ersetzt das vorherige.',
  avatarUpload: 'Avatar hochladen',
  avatarChange: 'Ändern',
  avatarUploading: 'Wird hochgeladen…',
  avatarUploaded: 'Avatar aktualisiert',
  petCardHint:
    'Einstellungen pro Pet: Anzeigen oder Ausblenden / Name / Größe. Änderungen werden automatisch gespeichert und gelten sofort.',
  globalTitle: 'Globale Schalter',
  globalHint:
    'Gilt für alle Pets (ein Pet-Pack kann dies in seiner Art-Datei überschreiben). Diese Schalter werden bei Änderungen automatisch gespeichert; Systembenachrichtigungen werden sofort neu eingelesen, ohne Neuladen der Seite.',
  cornerHint: 'An welcher Bildschirmecke das Pet klebt (im Desktop-Modus pro Monitor-Arbeitsbereich).',
  marginXHint: 'Horizontaler Abstand zur gewählten Ecke (px), beliebige Zahl.',
  marginYHint: 'Vertikaler Abstand zur gewählten Ecke (px), beliebige Zahl.',
  // 「/」命令菜单的行标题（图标由 app.ts 经 command-faces.ts 补上）。
  'cmd.pet': 'Pet',
  shortcutCardTitle: 'Tastenkürzel',
  shortcutCardHint: 'Aufgeklappt zwei Gruppen: Pet-Tastenkürzel und globale Tastenkürzel.',
  shortcutRowSleep: 'Schlafen / Aufwachen',
  shortcutGroupPet: 'Pet-Tastenkürzel',
  shortcutGroupPetHint:
    'Im Web genügt der Zeiger auf dem Pet. Im Desktop-Fenster zuerst auf das Pet klicken, damit es den Tastaturfokus bekommt.',
  petsLabel: 'Pet-Liste',
  add: 'Pet hinzufügen',
  remove: 'Entfernen',
  confirmRemove: 'Pet „{id}" wirklich löschen?',
  confirmTitle: 'Aktion bestätigen',
  cancel: 'Abbrechen',
  ok: 'Verstanden',
  atLeastOne: 'Mindestens ein Pet muss erhalten bleiben.',
  emptyPets: 'Noch keine Pets – auf „Pet hinzufügen" klicken, um eines zu erstellen.',
  sizeLabel: 'Größe (Breite px)',
  sizeHint: 'Schieberegler (160–800px); Höhe automatisch = Breite × 9/16.',
  sizePercentLabel: 'Max. Bildschirmbreite (%)',
  sizePercentHint:
    'Wie viel der Bildschirmbreite der Pet höchstens einnimmt: 100 = nie breiter als ein Bildschirm (bei breiten Fenstern identisch mit px); 30–40 macht ihn auf dem Handy deutlich kleiner, ohne den Desktop zu verändern. Wird beim Laden einmal berechnet; nach Größenänderung neu laden.',
  nameLabel: 'Name',
  nameHint:
    'Anzeigename: erscheint beim Hovern über dem Pet und fließt in die KI-Persona ein („Dein Name ist X"). Doppelt erlaubt; leer = es gilt die Pet-ID.',
  workStatusEnabled: 'Arbeitsstatus-Kopplung',
  workStatusEnabledHint:
    'Wenn aktiv, folgt dieses Pet dem DSH-Arbeitsstatus: Denken / Arbeiten / Warten auf Bestätigung / Fertig / Fehler wechseln automatisch die passende Animation und zeigen eine Blase (Animationspool in der Top-Level-Konfiguration; nur Zuhören, keine Modellaufrufe).',
  fixedEnabled: 'Pet fixieren',
  fixedEnabledHint:
    'Wenn aktiv, dreht sich das Pet bei Zufallsanimationen nicht mehr selbst um und läuft nicht weg – es spielt nur Leerlauf und kleine Aktionen am Platz. Rechtsklick-Auswahl, API-Auslöser sowie Arbeitsstatus-Animationen sind nicht betroffen.',
  displayLabel: 'Pet anzeigen',
  displayHint: 'Ein = im Browser und auf dem Desktop sichtbar; aus = überall ausgeblendet. Keine Seite zu wählen: Desktop zeigt das Desktop-Pet, der Browser das Web-Pet.',
  'display.both': 'Sichtbar',
  'display.none': 'Ausgeblendet',
  visibilityOn: 'Pet wird gerade angezeigt',
  visibilityOff: 'Pet ist derzeit ausgeblendet',
  activePetLabel: 'Aktive Figur',
  activePetOn: 'Dieses Pet wird gerade angezeigt',
  activePetOff: 'Es wird nur ein Pet angezeigt; dieses nicht',
  activePetSetBtn: 'Als aktiv festlegen',
  cornerLabel: 'Position',
  'corner.top-left': 'Oben links',
  'corner.top-right': 'Oben rechts',
  'corner.bottom-left': 'Unten links',
  'corner.bottom-right': 'Unten rechts',
  marginX: 'Horizontaler Versatz',
  marginY: 'Vertikaler Versatz',
  save: 'Speichern',
  saveHotkey: 'Ctrl+S / Cmd+S',
  sync: 'Synchronisieren',
  resetPosition: 'Position zurücksetzen',
  resetPositionHint: 'Pet zurück in die Standardecke unten rechts bringen und gezogene Positionen löschen',
  confirmSync:
    'Wirklich synchronisieren? Die mitgelieferte Standardkonfiguration (alle Felder + Kommentare) überschreibt die Benutzerkonfiguration; Ihre aktuellen Anpassungen gehen verloren.',
  corruptTitle: 'Benutzerkonfiguration beschädigt – nicht gespeichert',
  corruptConfirm: 'Trotzdem speichern',
  corruptBody:
    'Die Benutzerkonfigurationsdatei ist nicht lesbar (beschädigt, kein gültiges JSON/JSONC): {path}. Beim Weiterspeichern wird die Datei anhand der Whitelist neu aufgebaut – alle aktuellen Inhalte (animations / physics und weitere eigene Felder) gehen verloren. Abbrechen = Datei unverändert lassen (zuerst die Konfiguration reparieren, dann speichern); Bestätigen = trotzdem speichern (vorhandene Inhalte verwerfen).',
  syncHint:
    '„Synchronisieren" schreibt die mitgelieferte Standardkonfiguration (inkl. Kommentare und aller erweiterten Felder) in die Benutzerkonfigurationsdatei und überschreibt die aktuellen Anpassungen; danach ist die Datei direkt bearbeitbar. Zwei Hinweise: (1) Sobald die Datei existiert, ist sie eine explizite Override-Schicht – spätere Änderungen an den mitgelieferten Standards greifen nicht automatisch (außer bei erneuter Synchronisierung oder Löschen der Datei); (2) „Speichern" auf dieser Seite schreibt die Datei anhand der Whitelist neu (Feldwerte bleiben, Kommentare entfallen).',
  configMeta: 'Erweitert (Dateien)',
  configMetaHint:
    'Die Benutzerkonfiguration kann Pet-Liste / Animationspools / Wiedergabegewichtung überschreiben; Änderungen greifen nach Aktualisieren oder Neustart: im Browser die Seite neu laden, im Desktop-Modus Rechtsklick auf das Pet → „Konfiguration neu laden" (lädt alle Desktop-Pet-Fenster neu); die Standardkonfiguration ist die vollständige Referenz.',
  defaultConfig: 'Standardkonfiguration (schreibgeschützt, vollständige Referenz)',
  userConfig: 'Benutzerkonfiguration (eigene Überschreibungen)',
  animationDir: 'Verzeichnis der Animations-Assets (Animationen anpassen/ergänzen)',
  logFile: 'Protokolldatei (für die Fehlersuche; kann geleert werden)',
  logFileNote:
    'Die Desktop-Version hat keine Konsole, daher gehen alle Laufzeitprotokolle des Plugins (Start, Absturz/Neustart des Desktop-Pets, Fehler und Warnungen) in diese eine Datei; bitte bei Problemmeldungen anhängen. Maximal 1 MB pro Datei, danach bleiben nur die letzten 512 KB erhalten.',
  saved: 'Automatisch gespeichert – die Pets gelten sofort.',
  loadError: 'Konfiguration konnte nicht geladen werden',
  saveError:
    'Konfiguration konnte nicht gespeichert werden. Bitte Serververbindung, Schreibrechte im Konfigurationsverzeichnis und Serverprotokoll prüfen.',
  saveInvalid: 'Konfiguration konnte nicht gespeichert werden: Inhalt ungültig. Bitte prüfen und erneut versuchen.',
  syncError:
    'Synchronisieren fehlgeschlagen. Bitte Serververbindung und Schreibrechte im Konfigurationsverzeichnis prüfen.',
  loading: 'Konfiguration wird geladen…',
  retry: 'Erneut versuchen',
  invalid: 'Bitte Eingaben prüfen: Größe muss positiv sein, Ränder dürfen beliebige Zahlen sein.',
  busy: 'Wird gespeichert…',
  extraPetsHint:
    'Weitere {n} Art(en) stammen aus Dateien im Verzeichnis pet/ (<Name>-config.json + <Name>-animation/); oben in der Zeile „Arten" umschalten und bearbeiten. Speichern schreibt jeweils in die eigene Paketkonfiguration, nie in main-config.jsonc.',
  kindLabel: 'Arten',
  kindMain: 'Integriert',
  lastOfKind:
    '„{entry}" hat nur noch dieses eine Pet – beim Löschen verschwindet die ganze Art. Zum vollständigen Entfernen die Pet-Pack-Dateien löschen.',
  savePartial:
    'Haupt-Pets gespeichert, aber {names} konnten nicht zurückgeschrieben werden: Prüfen Sie, ob die Pack-Konfiguration gültig und das Verzeichnis beschreibbar ist.',
  notifyToggle: 'Systembenachrichtigungen',
  notifyToggleHint:
    'System-Toasts (unten rechts auf dem Desktop) bei Abschluss einer Konversation, Fehlern, Berechtigungsanfragen und Rückfragen. Standardmäßig nur, wenn das Fenster nicht fokussiert ist.',
  notifyWhenFocusedToggle: 'Auch bei Fokus benachrichtigen',
  notifyWhenFocusedToggleHint:
    'Zeigt Toasts und liest Arbeitsstatus-Zeilen auch dann vor, wenn diese Seite sichtbar und das Fenster fokussiert ist. Standardmäßig aus – einschalten, wenn Abschlüsse und Fehler auch beim Hinsehen nicht verloren gehen sollen.',
  nameTooltipToggle: 'Hover-Name',
  nameTooltipToggleHint:
    'Zeigt den Namen, wenn der Zeiger über dem Pet ist (ersetzt den nativen Tooltip). Aus = nur das Pet: Trefferfläche, Ziehen und Rechtsklick-Menü bleiben unverändert, der barrierefreie Name (aria-label) bleibt erhalten. Gilt für Browser und Desktop-Fenster.',
  automationSilentToggle: 'Geplante Läufe stumm',
  automationSilentToggleHint:
    'Von Zeitplan-Aufgaben gestartete Runden bleiben völlig stumm: kein Arbeitsstatus, keine Sprachausgabe, keine Benachrichtigungen. Eigene Nachrichten sind nicht betroffen. Standardmäßig aus.',
  clickSoundToggle: 'Klick-Sound',
  clickSoundToggleHint:
    'Beim Klick auf ein Pet ertönt der integrierte Klick-Sound (assets/sound/click-duck.wav, Lautstärke 0.5); Klicks innerhalb von 100 ms werden nur einmal abgespielt, auch bei mehreren Pets überlagert sich nichts. Aus = völlig stumm. Änderungen werden automatisch gespeichert.',
  confineToggle: 'Auf aktuellen Bildschirm begrenzen',
  confineToggleHint:
    'Mehrere Monitore: Wenn an, bleibt das Pet auf dem Bildschirm, auf dem es sich gerade befindet – ein geworfenes Pet prallt nur innerhalb des Bildschirms ab, auf dem es losgelassen wurde (Bildschirmfugen wirken als Wände, es fliegt nicht zum Nachbarmonitor), und autonomes Umherlaufen bleibt auf dem aktuellen Bildschirm (ein Schritt über die Fuge wird einfach verworfen). Aus = Überqueren der Bildschirme wie gewohnt. Nur Desktop-Modus – das Browser-Overlay bleibt ohnehin im Viewport.',
  trayToggle: 'System-Tray',
  trayToggleHint:
    'Zeigt im Desktop-Modus ein Tray-Symbol (Windows: Infobereich, macOS: Menüleiste). Es listet alle Pets der Konfiguration und schaltet die Anzeige um – auch für Pets, die gerade nicht auf dem Desktop sind und kein Fenster zum Rechtsklicken haben. Ohne Tray lässt sich ein Pet nur über den Browser (Einstellungsseite oder Rechtsklick auf das Web-Pet) zurück auf den Desktop holen. Windows blendet das Symbol ohnehin in die „ausgeblendeten Symbole" aus. Nur Desktop-Modus.',
  menuTitle: 'Rechtsklick-Menü',
  menuHint:
     'Nur die oberste Ebene: Klick blendet aus, erneuter Klick fügt am Ende wieder hinzu; am Griff ⠿ ziehen ändert die Reihenfolge. Aktionspools bleiben unverändert.',
  menuSummary: '{n} aktiv',
  menuShown: 'Angezeigt',
  menuHidden: 'Ausgeblendet',
  menuReset: 'Standard wiederherstellen',
  menuGrip: 'Zum Sortieren ziehen',
  cardReset: 'Auf Standard zurücksetzen',
  confirmReset:
    'Auf Standard zurücksetzen? Die Felder dieser Karte werden auf die mitgelieferten Standardwerte zurückgesetzt und sofort gespeichert; Ihre Änderungen an dieser Karte gehen verloren.',
  physicsTitle: 'Physik (Zieh- und Wurfgefühl)',
  physicsHint:
    'Globaler Standard für alle Pets (ein Pet-Pack kann ihn in seiner Art-Datei überschreiben); wird beim „Speichern" in die Benutzerkonfiguration geschrieben (kein sofortiges Schreiben). Im Browser sofort wirksam, im Desktop-Modus, sobald das Speichern die Pet-Fenster neu lädt.',
  mobileTitle: 'Mobil-Effekte',
  mobileHint:
    'Nur im Handy-Browser sinnvoll: Vibration braucht einen Motor, die beiden Bewegungs-Schalter brauchen Neigungs-/Beschleunigungssensoren, und Sensoren gibt es nur über HTTPS oder localhost.',
  'physics.gravity': 'Schwerkraft',
  'physics.gravityHint': 'px/s², größer = fällt schneller; 0 = schwerelos (fliegt geradeaus weiter)',
  'physics.restitution': 'Elastizität',
  'physics.restitutionHint':
    '0–1, Geschwindigkeitsanteil beim Abprallen von Wand/Boden (1 = voll elastisch, 0 = bleibt sofort stehen)',
  'physics.groundFriction': 'Kontaktreibung',
  'physics.groundFrictionHint':
    '/s, Abklingen der Geschwindigkeit entlang jeder Kontaktfläche (Wand, Boden, Decke); 0 = überall eisglatt',
  'physics.throwPower': 'Wurfkraft',
  'physics.throwPowerHint':
    '> 0, Gesamtfaktor für Federfolge und Abwurfgeschwindigkeit (1 = Standard; höher = folgt enger, wirft härter)',
  physicsCeilingBounce: 'Deckenabprall',
  physicsCeilingBounceHint: 'Aus: Würfe können oben aus dem Bildschirm fliegen (die Schwerkraft holt sie zurück)',
  physicsPetCollision: 'Pet-Kollisionen',
  physicsPetCollisionHint: 'Ein fliegendes Pet prallt mit Impulserhaltung von anderen ab (Masse ∝ Größe²)',
  physicsImpactAnim: 'Aufprall-Animation',
  physicsImpactAnimHint:
    'Spielt beim Stoß gegen Bildschirm- oder Fensterrand oder beim Zusammenstoß mit einem anderen Pet eine zufällige Animation aus animations.impacts (eine laufende wird nicht unterbrochen)',
  physicsDragSpring: 'Feder-Folgen',
  physicsDragSpringHint:
    'An (Standard): Eine überdämpfte Feder folgt dem Zeiger, das Pet hängt leicht zurück und wirkt weich. Aus: starres Echtzeit-Folgen, das Pet klebt am Cursor. Die Wurfkraft bleibt unverändert.',
  physicsFlightTilt: 'Neigung im Flug',
  physicsFlightTiltHint:
    'An (Standard): Der Körper neigt sich in Flugrichtung und richtet sich nach dem Landen oder Stillstand wieder auf. Aus: Der Körper bleibt immer aufrecht. Nur die Haltung – die Flugbahn bleibt gleich.',
  physicsHaptic: 'Kollisions-Vibration',
  physicsHapticHint:
    'Ein Impuls pro Treffer (Wand, Boden, Decke, andere Pets). Funktioniert in Chrome/Edge; nicht auf iOS oder in WebView-Hüllen wie Via. „Nicht stören“ blockiert die Vibration.',
  physicsTilt: 'Schwerkraft per Neigung',
  physicsTiltHint:
    'Handy neigen: die Schwerkraft folgt der Neigung (Betrag = der Wert oben). Bei Schwerkraft 0 bewirkt Neigen nichts. Benötigt HTTPS/localhost.',
  physicsShake: 'Schütteln zum Werfen',
  physicsShakeHint:
    'Schütteln schleudert den Pet in Wurfrichtung; die Stärke folgt throwPower. Unabhängig von der Schwerkraft, funktioniert also auch bei 0. Benötigt HTTPS/localhost.',
  invalidPhysics: 'Bitte Physikwerte prüfen: Schwerkraft / Bodenreibung ≥ 0, Elastizität 0–1, Wurfkraft > 0.',
  fontTitle: 'Aussehen & Schrift',
  fontHint:
    'Die Schriftart gilt für alle Texte, die derzeit die Candy-Schrift nutzen: Pet-Blase, Hover-Tooltip, Chat-Fenster, Score-Popup; die Schriftgröße gilt nur für Pet-Blase und Hover-Tooltip (Chat- und Score-Popup behalten ihre Größe). Globaler Standard für alle Pets (ein Pet-Pack kann ihn in seiner Art-Datei überschreiben); Änderungen werden automatisch gespeichert und gelten sofort.',
  fontFamilyLabel: 'Schriftart',
  fontFamilyHint:
    '„Candy (integriert)" wird mit dem Plugin geliefert; die übrigen sind Systemschriften. Fehlt eine Schrift auf diesem Rechner, greift die nächste im Stapel (nie leer, kein Fehler).',
  fontSizeLabel: 'Schriftgröße (px)',
  fontSizeHint:
    'Schriftgröße des Blasentexts; Tooltip und kleinere Zeilen in der Blase skalieren anteilig. Bereich 4–200.',
  fontFollowToggle: 'Schriftgröße mit Pet-Größe skalieren',
  fontFollowToggleHint:
    'An (Standard): die Schrift wächst mit dem Pet – bei 462 px Breite entspricht sie genau der obigen Größe. Aus: die Größe bleibt unabhängig von der Pet-Größe konstant.',
  invalidFont:
    'Bitte Schrifteinstellungen prüfen: Die Schriftart muss in der Liste stehen, die Größe eine Zahl zwischen 4 und 200 sein.',
  'font.candy': 'Candy (integriert)',
  'font.yahei': 'Microsoft YaHei / PingFang',
  'font.youyuan': 'YouYuan',
  'font.kaiti': 'KaiTi',
  'font.simsun': 'SimSun',
  'font.comic': 'Comic Sans MS',
  'font.system': 'Systemstandard',
  notifyTest: 'Testbenachrichtigung',
  notifyTestOk: 'Testbenachrichtigung gesendet – bitte unten rechts auf dem Desktop prüfen.',
  notifyDenyUnsupported:
    'Systembenachrichtigungen werden in dieser Umgebung nicht unterstützt (keine Notification-API).',
  notifyDenyBlocked: 'Die Benachrichtigungsberechtigung ist im Browser blockiert.',
  notifyDenyRejected: 'Sie haben im Berechtigungsdialog „Blockieren" gewählt.',
  notifyDenyError: 'Fehler beim Anfordern der Berechtigung',
  notifyGuide:
    'Anleitung: links neben der Adressleiste auf 🔒/ⓘ klicken → „Website-Einstellungen" → „Benachrichtigungen" → auf „Zulassen" setzen, Seite neu laden und erneut versuchen.',
  storageTitle: 'Deinstallation & Speicher',
  storageHint:
    'Alle Orte, an denen das Plugin auf diesem Rechner Daten ablegt. Cache löschen ist unschädlich (wird automatisch neu geladen/neu aufgebaut); „Plugin-Benutzerdaten" löschen kostet Konfiguration und Chat-Gedächtnis.',
  'storage.userData':
    'Plugin-Benutzerdaten: eigene Konfiguration main-config.jsonc, Chat-Gedächtnis memory.json, eigene Animations-Assets main-animation/, Datei-Pets pet/',
  'storage.electron':
    'Electron-Laufzeit für das Desktop-Pet (groß; wird beim nächsten Start des Desktop-Modus automatisch neu heruntergeladen)',
  'storage.desktopCache':
    'Cache der Desktop-Pet-Fenster und Skalierungs-Cache des Hauptbildschirms (löschbar, wird automatisch neu aufgebaut)',
  'storage.electronCache': 'Download-Cache des Electron-Installers (löschbar, wird bei Bedarf neu geladen)',
  'storage.package': 'Das Plugin selbst (von DSH verwaltet – mit dem Befehl unten entfernen, nicht von Hand löschen)',
  storageMissing: ' (noch nicht erstellt)',
  uninstallTitle: 'So deinstallieren Sie',
  uninstallStep1:
    '1. Zuerst DSH beenden (das Desktop-Pet beendet sich mit); die obigen Dateien nicht löschen, während das Pet läuft.',
  uninstallStep2:
    '2. Das Plugin selbst entfernen (im Terminal ausführen; entfernt es auch aus der Bundle-Schicht des Profils):',
  uninstallStep3:
    '3. Die obigen Orte nach Bedarf löschen: Caches sind unschädlich; „Plugin-Benutzerdaten" löschen kostet Konfiguration und Chat-Gedächtnis (vorher main-config.jsonc sichern, wenn Sie es behalten wollen).',
  motionTitle: 'Aktionshäufigkeit',
  motionHint:
    'Vier Felder: Leerlauf / Drehen / Bewegen sind editierbar, die Zufallsaktion wird berechnet (100 − die anderen drei). Globaler Standard für alle Pets; ein Pet-Pack kann ihn in seiner Art-Datei überschreiben.',
  'motion.idle': 'Leerlauf',
  'motion.turn': 'Drehen',
  'motion.move': 'Bewegen',
  'motion.action': 'Zufallsaktion',
  uninstallCmd: 'dsh plugin --profile {profile} remove dsh-pet',
};
