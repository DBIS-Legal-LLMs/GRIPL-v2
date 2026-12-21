# Issue #19 – Datenschutz-Patterns in der GRIPL-Prozessanalyse

## Idee

- Ich habe mir angeschaut, welche der neun Patterns aus dem Paper *Design patterns for GDPR-aware process modeling in BPMN* zu unseren Modellen passen und wie wir sie in GRIPL einbauen könnten.
- Bisher zeigt unsere Prozessanalyse zum Beispiel, dass bei „Patientendaten aufnehmen“ personenbezogene Daten erhoben werden. Für Issue #19 wäre der nächste Schritt, bei einem konkreten Problem auch eine Verbesserung vorzuschlagen.
- Dafür braucht es mehr als das Label. Bei `ACCESS` kann ein Arzt eine Akte öffnen oder eine Patientin kann Auskunft über ihre eigenen Daten verlangen. Nur im zweiten Fall passt das Auskunfts-Pattern.


## Wie die Patterns im Paper funktionieren

- Ein Pattern ist ein wiederverwendbarer BPMN-Ablauf. Das Paper zeigt für jedes Pattern, wodurch es ausgelöst wird, welche Schritte dazugehören und an welcher Stelle es in einen bestehenden Prozess passt.
- **Consent** wird direkt in den normalen Ablauf eingebaut. Wenn eine Verarbeitung eine Einwilligung voraussetzt, wird diese vor dem betreffenden Schritt geprüft. Im Beispiel des Papers endet der Prozess bei Ablehnung. Bei unseren Modellen müssten wir entscheiden, ob nur der betroffene Zweig endet oder der gesamte Prozess.
![alt text](image.png)
- **Die anderen acht Patterns** beginnen mit einem Ereignis. Bei den sieben Betroffenenrechten ist das eine Anfrage der betroffenen Person, bei einer Datenpanne eine Vorfallmeldung. Dafür verwendet das Paper einen Ereignis-Unterprozess im zuständigen Pool.
![alt text](image-1.png)
- Der eigentliche Ablauf kann als eigener BPMN-Prozess hinterlegt und über eine *Call Activity* aufgerufen werden. So könnten beispielsweise mehrere Modelle auf denselben zentralen Auskunftsprozess verweisen.
- Im Paper sind vor allem die Abbildungen 3–11 für die einzelnen Patterns, Abbildung 12 für die Auswahl und die Abbildungen 13–14 für den Einbau interessant.

## Welche der neun Patterns passen zu unseren Modellen?

- Wenn ein Ablauf im Diagramm fehlt, kann er an anderer Stelle bereits geregelt sein. Genau dann wäre eine gezielte Rückfrage von GRIPL sinnvoll.

### 1. Consent to Use the Data – Einwilligung in die Datenverarbeitung

- **Beispiel:** Im Sprachassistenten folgt auf „Audio aufzeichnen und verarbeiten“ direkt „Audio an Cloud senden“. Außerdem sind ein Cloud-Dienst des Herstellers und ein externer Skill modelliert.
![alt text](image-3.png)
- **Möglicher Hinweis von GRIPL:** „Wird für die Übermittlung der Sprachaufnahme an den Cloud-Dienst eine Einwilligung vorausgesetzt? Falls ja, wird sie bereits bei der Einrichtung eingeholt?“
- **Einbau:** Wenn eine Prüfung an dieser Stelle fehlt, könnte GRIPL sie vor „Audio an Cloud senden“ einfügen. Die Person, die das Modell bearbeitet, müsste bestätigen, wie es bei einer Ablehnung weitergeht.
- **Wichtig:** Allein aus der Aufnahme und Übermittlung lässt sich noch kein Fehler ableiten.



### 2. Right to Access – Auskunft

- **Beispiel:** Im Krankenhausmodell gibt es „Check patient record“. Hier wird im Rahmen einer Behandlung auf eine Akte zugegriffen. Eine Anfrage der betroffenen Person ist im Modell nicht zu sehen.
![alt text](image-4.png)
- **Wann das Pattern passen würde:** Eine Patientin bittet um eine Kopie ihrer Daten. GRIPL könnte fragen, ob die Anfrage an eine zentrale Auskunftsstelle geht oder im dargestellten Prozess bearbeitet wird.
- **Einbau:** Ein Ereignis-Unterprozess im zuständigen Pool könnte die Anfrage entgegennehmen, die Auskunft erstellen und eine Antwort senden.
- **Wichtig:** Guter Test für die Unterscheidung zwischen dem Label `ACCESS` und dem Recht auf Auskunft. 


### 3. Right to Data Portability – Datenübertragbarkeit

- **Beispiel:** Beim Deutschlandstipendium werden vollständige Anträge automatisch nach Excel exportiert. Der Export gehört zur internen Bearbeitung.
![alt text](image-5.png)
- **Wann das Pattern passen würde:** Eine Person beantragt, ihre Daten in einem maschinenlesbaren Format zu erhalten oder übertragen zu lassen. Dann könnte ein Unterprozess die Prüfung, den Export und die Übergabe abbilden.
- **Wichtig:** Der Excel-Export ist eine gute Gegenprobe, weil das Wort „Export“ allein leicht zu einem falschen Vorschlag führt.


### 4. Right to Rectify – Berichtigung

- **Beispiel:** Im Prozess zur Pflege der Lehrendendaten werden Daten überprüft und aktualisiert. Offen bleibt, ob eine Lehrperson selbst eine Berichtigung anstoßen kann.
![alt text](image-6.png)
- **Mögliche Rückfrage:** „Wie kann eine Lehrperson melden, dass ihre gespeicherten Angaben falsch sind?“
- **Einbau:** Ein Berichtigungsantrag könnte den bestehenden Pflegeprozess aufrufen. Dadurch müssten wir den bereits modellierten Aktualisierungsschritt nicht doppelt anlegen.
- **Wichtig:** Sinnvolle spätere Erweiterung, vor allem wenn sich an diesem Modell klären lässt, wie die Datenpflege tatsächlich ausgelöst wird.


### 5. Right to Object – Widerspruch

- **Wann das Pattern passen würde:** Ein Kunde widerspricht einer bestimmten Verwendung seiner Daten, etwa für Werbeanschreiben. Der zuständige Bereich müsste den Widerspruch prüfen und das Ergebnis beim weiteren Versand berücksichtigen.


### 6. Right to Object to Automated Processing – Überprüfung einer automatisierten Entscheidung

- **Beispiel:** Bei der Studienbewerbung werden Qualifikationen automatisch geprüft. Danach folgt die Frage „Vorhandene Qualifikation für Bewerbung ausreichend?“. Der Nein-Pfad endet mit „Bewerbung kann nicht abgeschlossen werden“.
![alt text](image-7.png)
- **Möglicher Hinweis von GRIPL:** „Die automatische Qualifikationsprüfung kann die Bewerbung beenden. Kann die betroffene Person das Ergebnis durch eine zuständige Person überprüfen lassen?“
- **Einbau:** Wenn dafür ein Ablauf fehlt, könnte GRIPL einen Unterprozess für die Anfrage und die menschliche Überprüfung anbieten. Beim Einfügen würden die konkrete Entscheidung und die zuständige Rolle ausgewählt.
- **Wichtig:** Offen bleibt, ob es außerhalb dieses Modells bereits eine Möglichkeit zur Überprüfung gibt.

- **Interessanter Vergleich:** Im Vergabeverfahren gibt es ebenfalls ein automatisiertes Ranking, danach aber ein Gateway mit der Beschriftung „Zuteilungsempfehlung?“. Für den Vorschlag macht es einen Unterschied, ob das System eine Empfehlung abgibt oder ob der Pfad für die Person tatsächlich endet.
![alt text](image-8.png)

### 7. Right to Restrict Processing – Einschränkung der Verarbeitung

- **Wann das Pattern passen würde:** Eine Person beantragt, dass bestimmte Daten vorläufig nur eingeschränkt verwendet werden. Beim Einbau müsste klar sein, welche Daten betroffen sind und welche Folgeaktivitäten die Einschränkung beachten sollen.

### 8. Right to be Forgotten – Löschung

- **Wann das Pattern passen würde:** Eine Person beantragt die Löschung ihrer Daten. Ein eigener Ablauf würde den Antrag prüfen und das Ergebnis zurückmelden. Je nach Ergebnis kann eine Löschung oder eine begründete Antwort folgen.


### 9. Notification of Data Breaches – Umgang mit Datenschutzverletzungen

- **Wann das Pattern passen würde:** Ein Vorfall wird gemeldet, etwa weil personenbezogene Daten an den falschen Empfänger gingen. Der Unterprozess könnte die Bewertung, mögliche Gegenmaßnahmen und die Entscheidung über Benachrichtigungen abbilden.


## Wie man das in GRIPL umsetzen könnte

1. **Pattern während der Analyse auswählen**
   - Der BPMN-Extractor gibt dem Modell bereits Vorgänger, Nachfolger und vorhandene Beschriftungen der Sequenzflüsse mit. Dadurch lässt sich etwa der Nein-Pfad bei der Studienbewerbung untersuchen.
   - Das LLM bekommt die Kriterien der unterstützten Patterns. Bei einem Vorschlag soll es die konkrete Stelle und den Hinweis nennen, auf den es sich stützt. Wenn eine Information wie der Zweck einer Einwilligung fehlt, kann es gezielt danach fragen.

2. **Den Vorschlag strukturiert zurückgeben**
   - Für den Prompt-Test reicht das Textfeld `reason`. Für den Editor braucht das Frontend zusätzlich die Pattern-ID, die Begründung und die ID des betroffenen BPMN-Elements oder Pools.
   - Das Ergebnis sollte erkennen lassen, ob bereits ein konkreter Änderungsvorschlag vorliegt oder zuerst eine Frage beantwortet werden muss. Bei der automatisierten Entscheidung wären die Entscheidung im Modell und der zuständige Pool relevant.
   - Das Backend kann prüfen, ob die referenzierten IDs im analysierten Modell vorkommen. Für bestehende Analyseergebnisse bleibt die Liste der Vorschläge optional.

3. **Fundstelle und Vorschau in der Prozessanalyse anzeigen**
   - Über „Stelle im Modell anzeigen“ springt der Editor zur betroffenen Aktivität oder markiert den Pool.
   - Die Person, die das Modell bearbeitet, kann eine Rückfrage beantworten, auf einen bestehenden Ablauf verweisen oder den Vorschlag verwerfen.
   - Vor dem Übernehmen zeigt die Vorschau, welche Elemente und Pfeile dazukommen oder sich ändern.

4. **Eine feste BPMN-Vorlage einsetzen**
   - Bei **Consent** wird die Vorlage in einen Sequenzfluss eingebaut. Die Person bestätigt die Einfügestelle und das Ziel bei Ablehnung. Bei einer SMS-Erinnerung könnte der Nein-Pfad nur den Versand überspringen, während der Termin bestehen bleibt.
   - Bei einem **anfrage- oder vorfallbasierten Pattern** wird der zuständige Pool ausgewählt. Dort ergänzt der Editor einen Ereignis-Unterprozess. Wenn bereits ein zentraler Ablauf existiert, kann eine Call Activity auf ihn verweisen.

5. **Änderung prüfen und speichern**
   - Die gesamte Einfügung sollte sich mit einem Undo rückgängig machen lassen.

## Quellen

- Agostinelli et al., *Design patterns for GDPR-aware process modeling in BPMN*, insbesondere Abschnitte 6.1–6.3 und Abbildungen 3–14. [Paper](https://www.sciencedirect.com/science/article/pii/S0306437925001322)
- BPMN-Modelle aus den sechs Datensätzen im [GRIPL-v2-Repository](https://github.com/DBIS-Legal-LLMs/GRIPL-v2/tree/dev/dataset).