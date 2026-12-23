# Tagwerk · Homeoffice-Planer

Öffne **index.html** im Browser, um die erste Version direkt auszuprobieren. Die Website ist statisch und benötigt keinen Build. Stunden und Urlaub werden ausschließlich auf dem Gerät gespeichert.

## Auf GitHub Pages veröffentlichen

Übertrage die Projektdateien einschließlich `.nojekyll` in den Branch `main` deines GitHub-Repositorys. Wähle im Repository unter **Settings → Pages** die Quelle **Deploy from a branch**, den Branch **main** und den Ordner **/(root)**. Speichere die Auswahl. [GitHub-Anleitung](https://docs.github.com/de/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

Öffne die veröffentlichte HTTPS-Adresse auf dem Handy und tippe unten auf **App installieren**. Auf dem iPhone führt der Weg über das Teilen-Menü von Safari. Nach dem ersten vollständigen Laden steht der Rechner auch offline zur Verfügung.

## So liest du den Plan

- **Planungsbeginn** ist beim ersten Öffnen heute. Trage die Büro- und Homeoffice-Stunden des Kalenderjahres bis zum Ende des Vortags ein. Ein gespeicherter Stand behält sein Bezugsdatum. Mit **Ab heute planen** setzt du das Datum bei der nächsten Eingabe weiter.
- **Quote** verwendet alternativ den bisherigen Homeoffice-Anteil. Ohne Gesamtstunden schätzt die App die bisherige Arbeitszeit mit acht Stunden je vergangenem Arbeitstag. Urlaub, Krankheit und Gleitzeit können diese Schätzung verändern. Mit bekannten Gesamtstunden rechnet sie anhand der eingegebenen Quote. Eine gerundete Quote bleibt entsprechend ungenau.
- **Freier Resturlaub** umfasst die noch frei planbaren Urlaubstage. Der Betriebsurlaub zählt seit der Buchung Anfang Januar als bereits genommener Urlaub. Bei 30 Tagen Jahresurlaub, 25 bereits genommenen Tagen und 3 Tagen Betriebsurlaub bleiben 2 freie Tage. Trage diese 2 Tage ein. Das Hauptergebnis plant alle einplanbaren freien Tage ein. Die Tabelle vergleicht 0 bis zum eingetragenen Wert und zeigt die verbleibenden HO-Stunden. Gespeicherte Eingaben werden als frei verfügbarer Resturlaub übernommen.
- **Fotoimport** öffnet über **Tabelle fotografieren** die Handykamera oder über **Foto auswählen** ein vorhandenes Bild. Fotografiere die Zahlenzeile möglichst gerade und vollständig. Die App erkennt die Spalten Resturlaub, gebuchter Urlaub, frei verfügbarer Urlaub, Saldo, Bürostunden, HO-Stunden und HO-Quote. Übernommen werden der frei verfügbare Urlaub aus der dritten Spalte sowie Büro-, HO-Stunden und Quote. Der Saldo hilft beim Auffinden der Zeile. Stunden sind als Dezimalzahl oder `Stunden:Minuten` möglich. Der Import setzt den Planungsbeginn auf heute und berechnet sofort. Bei mehreren passenden Zeilen oder unsicheren Werten wählst du die gewünschte Zeile aus. Der Bildausschnitt lässt sich mit dem Finger markieren und drehen. Zeigt das Foto nur die drei Stundenspalten, verwendet die App den vorhandenen freien Resturlaub.
- **Geplante Gleittage** werden manuell in ganzen oder halben Tagen eingetragen und gespeichert. Ein Gleittag reduziert die verbleibende Arbeitszeit um acht Stunden. Alle Urlaubsvarianten berücksichtigen dieselbe eingegebene Anzahl Gleittage. Beim Fotoimport wird diese Eingabe beibehalten.
- **Arbeitskalender** zählt Montag bis Freitag und berücksichtigt die landesweiten Feiertage in Bayern. Mariä Himmelfahrt ist standardmäßig aktiviert. Im Kalenderdialog lassen sich dieser Feiertag am Arbeitsort und das Augsburger Friedensfest einstellen. [Bayerisches Feiertagsgesetz](https://www.gesetze-bayern.de/Content/Document/BayFTG-1)
- **Betriebsschließung** gilt vom 24. bis einschließlich 31. Dezember. Der 24. und der 31. kosten keinen Urlaubstag. Der Betriebsurlaub für die regulären Arbeitstage in diesem Zeitraum ist bereits Anfang Januar im Urlaubskonto verbucht. Die gesamte Schließung ist im Arbeitskalender arbeitsfrei.
- **Homeoffice gesamt** ist die größte noch mögliche Homeoffice-Zeit bei höchstens 50 % im gesamten Kalenderjahr. Mit bisherigen Bürostunden B, bisherigen Homeoffice-Stunden H und verbleibenden Arbeitsstunden R beträgt das Kontingent (B − H + R) / 2, begrenzt auf 0 bis R. Ein negatives Ergebnis bedeutet, dass auch durchgehend im Büro die Jahresgrenze unerreichbar bleibt. Die App weist darauf hin.
- **Pro Woche** verteilt das Kontingent auf die verbleibenden Kalenderwochen mit mindestens einem offenen Arbeitstag. Angebrochene Wochen zählen mit. Frei planbarer Urlaub reduziert die Stunden. Seine zeitliche Lage ist unbekannt. Die Wochenzahl bleibt deshalb im Urlaubsvergleich konstant.
- **Anzeige** verwendet 8-Stunden-Tage, Reststunden und bei Bedarf Minuten. Homeoffice-Kontingent und Wochenschnitt werden auf volle Minuten abgerundet. Die Büroanzeige zeigt die übrige Zeit bei voller Nutzung des Homeoffice.

## Lokal prüfen

Die Rechen- und Erkennungstests laufen mit `node --test tests/*.test.cjs`. Zum Prüfen der Installation und Offline-Funktion lokal `python3 -m http.server 8000 --bind 127.0.0.1` im Projektordner starten und im Browser `http://localhost:8000` öffnen. Bei neuen App-Versionen die Cache-Version in `sw.js` erhöhen.

Die Fotoerkennung läuft auf dem Gerät mit [Tesseract.js 7.0.0](https://github.com/naptha/tesseract.js). HEIC-Dateien werden bei Bedarf mit [heic-to 1.6.7](https://github.com/hoppergee/heic-to) lokal geöffnet. Die Bibliotheken und Erkennungsdaten werden bei Verwendung von jsDelivr geladen, wofür eine Internetverbindung erforderlich ist. Die Fotos bleiben während der Verarbeitung im Arbeitsspeicher. Gespeichert werden die übernommenen Zahlenwerte. Die manuelle Berechnung ist weiterhin offline verfügbar.

Die Erkennung prüft zunächst einzelne Textbereiche und anschließend die zusammenhängende Zeile. Bei Bedarf folgt ein Durchlauf mit verstärktem Kontrast und einem Ausschnitt innerhalb der Tabellenzeile, der die waagerechten Gitterlinien ausspart. Typische Lesefehler bei Zeittrennzeichen werden anhand des gemeinsamen Stundenformats behandelt. Ein fehlendes Dezimaltrennzeichen in der Quote wird nur ergänzt, wenn genau eine Deutung zur aus Büro- und HO-Stunden berechneten Quote passt. Widersprüchliche Ergebnisse bleiben zur Auswahl sichtbar. Bei Änderungen am Fotoimport die Versionskennung seiner Skripte in `index.html` und der Dateiliste in `sw.js` zusammen mit der Cache-Version erhöhen.

<details>
<summary>Herkunft der Kopfillustration</summary>

Die Illustration in `assets/arbeitsplatz.webp` wurde mit dem integrierten ImageGen-Werkzeug erzeugt. Der verwendete Prompt lautet:

> Editorial spot illustration for the right side of a personal Homeoffice planner website masthead, landscape 3:2. An open sage and warm ivory laptop computer in three-quarter view on a desk, screen shows a minimalist five-column workweek planner of abstract green and apricot blocks with no text; a small stacked ochre notebook under the left side, a single simple leafy houseplant in a muted terracotta pot behind the right of the laptop, a little ochre coffee cup in front on the right. Meticulously composed artisanal midcentury print illustration, compact dense silhouette, flat warm ivory and muted sage colored shapes with confident fine inky dark green contour linework, subtle risograph screen-print grain and hatching for shadows. Ground line only, neutral empty uniform very pale warm green #ecf1e7 background edge to edge, absolutely no desk borders, room, horizon or framing. Objects entirely within canvas, gently dynamic angles, warm, crisp, sophisticated and playful. No text, letters, labels, numbers or watermark.

</details>
