# GRIPL-Reg: Universal Regulatory Process Labeling Guide

**Version:** 1.0 **Stand:** Oktober 2026

Dieser Guide beschreibt, wie BPMN-Prozesselemente für die Ground-Truth-Evaluation in **übergreifenden regulatorischen und Compliance-Kontexten** (z. B. Datenschutz, Finanzprüfung, Informationssicherheit, Medizin, KI-Governance) gelabelt werden. Ziel ist ein einheitliches, nachvollziehbares Annotationsergebnis über verschiedene Domänen hinweg.

## 1. Zweck und Geltungsbereich

GRIPL nutzt die Labels als Ground Truth, um LLMs und Prüf-Endpunkte miteinander zu vergleichen. Gelabelt wird deshalb immer die größtmögliche Menge: alle relevanten Elemente mit allen zutreffenden Compliance-Klassen des jeweiligen Regelwerks. Vereinfachte Sichten wie „binär“ oder „nur Aktivitäten“ leitet die Evaluation automatisch daraus ab.

### Zu labelnde Elementtypen

| Elementtyp                                      | Wird gelabelt? | Regel                                                                                                                                     |
| ----------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Aktivitäten (Tasks)                             | ✅ Ja           | Wenn sie eine regulatorische Anforderung umsetzen, kontrollieren oder berühren.                                                           |
| Events                                          | ✅ Ja           | Wenn sie eine regulatorische Anforderung umsetzen, kontrollieren oder berühren.                                                           |
| Data Objects                                    | ✅ Ja           | Wenn sie regulierte oder geschützte Assets (z. B. PII, sicherheitsrelevante Daten, Audit-Logs) enthalten; nur die Reference labeln.       |
| Data Stores                                     | ✅ Ja           | Wenn sie regulierte Assets dauerhaft speichern; Klasse nach den Regeln im Regulatorium (z. B. Storage, Access); nur die Reference labeln. |
| Gateways                                        | ⚠️ Nur bedingt  | Nur wenn die Verzweigungsentscheidung auf regulierten Daten, Risikoparametern oder Compliance-Schwellenwerten beruht                      |
| Subprozesse                                     | ⚠️ Nur bedingt  | Siehe Abschnitt 4                                                                                                                         |
| Sequence Flows, Pools, Lanes, Text Annotationen | ❌ Nein         | Nie direkt labeln. Als Kontext nutzen (siehe Abschnitt 6)                                                                                 |


## 2. Definition: Wann ist ein Element relevant?

Ein Element ist im Kontext des jeweiligen Regulatoriums relevant (regulatorisch kritisch), wenn es eine vom Regelwerk geforderte Handlung darstellt, einen Kontrollpunkt bildet oder geschützte Assets verarbeitet/beeinflusst.

##### Regulatorischer Geltungsbereich: Maßgeblich ist das spezifische Regelwerk, das für den Prozess hinterlegt wurde (z. B. Artikel/Klauseln der ISO 27001, des EU AI Acts oder der DSGVO).
##### Wirkungsgrad: Jede Handlung, deren fehlerhafte Ausführung oder Auslassung zu einem Compliance-Verstoß (Audit-Mangel, rechtliches Risiko) führt, ist einzubeziehen.


## 3. Entscheidungsregeln
1. Ist der Elementtyp zugelassen (siehe Tabelle Abschnitt 1)
  - Nein &rarr; nicht labeln
2. Berührt das Element die Anforderungen des gewählten Regulatoriums (z. B. Risiko, Pflicht, Kontrolle, Schutzgut)?
  - Nein &rarr; nicht labeln
3. Begründung (reason) eintragen: Aus gründen der Nachvollziehbarkeit sollte ein Grund eingetragten werden, gegen welchen Teil der Compliance Anforderung das jeweilige Element verstoßt 

Im Zweifel: Im Sinne der maximalen Nachvollziehbarkeit das Element als relevant labeln. Die Entscheidung in jedem Fall im Feld `reason` begründen.

## 4. Sonderregeln für Modellstrukturen

- **Subprozesse:** Die enthaltenen Tasks werden gelabelt. Den Subprozess selbst nur dann, wenn er zugeklappt ist und keine sichtbaren Kinder hat.
- **Vage Aktivitätsnamen:** Den gesamten verfügbaren Kontext (Lane, Data Objects, Text Annotationen, Beschreibung) heranziehen und auf Grundlage dessen entscheiedn. Das LLM erhält diese Informationen ebenfalls.
- **Text Annotationen:** Werden nie gelabelt, aber immer als essenzieller Kontext gelesen (enthalten oft entscheidende Vorgaben oder Schwellenwerte).
- **Gateways:** Verarbeiten selten selbst Daten/Regeln, sondern steuern den Ablauf. Sie werden nur gelabelt, wenn die Bedingung direkt an eine Compliance-Vorgabe gekoppelt ist.
- **Data Objects und Data Stores:** Nur References labeln (dataObjectReference / dataStoreReference), nie die Definitionen.


## 5. Qualitätssicherung & Anonymisierung
-   **Mehrheitsentscheid:** Bei mehreren Annotatoren entscheidet die Mehrheit über Relevanz und einzelne Klassen.
-   **Konsistente Anonymisierung:** Vor der Evaluation müssen sensible Echtspezifika (Namen, spezifische Firmen, Standorte) konsequent durch neutrale Platzhalter (z. B.  `[ENTITY_1]`,  `[SYSTEM_1]`) ersetzt werden. Standardisierte Rollenbezeichnungen („Auditor“, „Bearbeiter“) und etablierte Software-Namen („SAP“, „Jira“) bleiben erhalten.


<!-- # Old
### Die sieben universellen Compliance-Verarbeitungsklassen

Diese Klassen spiegeln standardisierte Daten- und Kontrolllebenszyklen wider:


| **Klasse**     | **Definition (Universal)**                                       | **Präzisierung für das Labeling**                                                                                                       |
| -------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `COLLECTION`   | Gathering, entering or intaking regulated assets                 | Geschützte Daten/Werte kommen neu in den Prozessraum (z. B. Erfassung, Empfang, Messung, automatisierter Import).                       |
| `STORAGE`      | Storing, archiving or maintaining assets persistently            | Daten/Werte werden dauerhaft festgehalten (z. B. in Datenbanken, physischen Akten, Audit-Logs, Archiven).                               |
| `USAGE`        | Using, analysing, scoring or processing assets for decisions     | Daten/Werte werden ausgewertet (z. B. Validierung, Risikobewertung, Berechnung, automatisierte Entscheidungsfindung).                   |
| `TRANSFERAL`   | Sending, sharing or exporting assets to external parties/systems | Daten/Werte werden aktiv an Dritte oder andere Systemgrenzen übergeben (Push-Prinzip).                                                  |
| `MODIFICATION` | Updating, correcting, augmenting or changing asset status        | Vorhandene Daten, Status oder Berechtigungen werden geändert, korrigiert oder erweitert.                                                |
| `DELETION`     | Purging, destroying, anonymising or pseudonymising assets        | Daten/Werte werden gelöscht, vernichtet oder irreversibel unkenntlich gemacht (z. B. zur Erfüllung von Löschfristen).                   |
| `ACCESS`       | Retrieving, viewing or displaying assets without altering them   | Daten/Werte werden gesucht, eingesehen oder zum Abruf bereitgestellt, ohne dass eine inhaltliche Auswertung stattfindet (Pull-Prinzip). |

Die Klassen orientieren sich an den Verarbeitungsvorgängen nach Art. 4 Nr. 2 DSGVO.

## 3. Entscheidungs-Algorithmus
Prüfen Sie jedes Element in dieser festen Reihenfolge:

1.  **Ist der Elementtyp zugelassen?** (Tabelle in Abschn. 1) $\rightarrow$ Nein $\rightarrow$ Nicht labeln.
2.  **Verarbeitet das Element regulierte Daten, Finanzwerte oder steuert es einen Compliance-Kontrollpunkt?**  $\rightarrow$ Nein $\rightarrow$ Nicht labeln. 
3.  **Werden Daten/Assets neu in den Prozess geholt?**  $\rightarrow$  `COLLECTION` 
4.  **Werden Daten dauerhaft abgelegt?** (Neu $\rightarrow$  `STORAGE`, Aktualisierung $\rightarrow$  `MODIFICATION`)
5.  **Werden Daten analysiert, bewertet oder als Entscheidungsgrundlage genutzt?**  $\rightarrow$  `USAGE`
6.  **Werden Daten lediglich gesucht oder angezeigt?**  $\rightarrow$  `ACCESS`  
7.  **Werden Daten aktiv nach extern/an andere Systeme übermittelt?**  $\rightarrow$  `TRANSFERAL`  
8.  **Werden Daten gelöscht, vernichtet oder anonymisiert?**  $\rightarrow$  `DELETION`   
9.  **Begründung (`reason`)** für jede Klasse zwingend dokumentieren.

> **Im Zweifel:** Im Sinne der maximalen Nachvollziehbarkeit als relevant einstufen und im `reason`-Feld argumentieren.

## 4. Abgrenzungsregeln für komplexe Fälle
-   **`ACCESS` vs. `USAGE`:** Das bloße Aufrufen, Suchen oder Anzeigen von Datensätzen ist `ACCESS`. Sobald die Daten analysiert, verglichen, geprüft oder für eine Entscheidung herangezogen werden, ist es `USAGE`. (Hinweis: Das Lesen von Daten als technischer Teilschritt einer Auswertung erfordert kein separates `ACCESS`).
-   **`COLLECTION` vs. `STORAGE`:** Erstmalige Entstehung oder Eingang im Prozess = `COLLECTION`. Das anschließende Übertragen in ein geordnetes System, Register oder Archiv = `STORAGE`.   
-   **`STORAGE` vs. `MODIFICATION`:** Neuanlage eines Datensatzes = `STORAGE`. Jede nachträgliche Änderung, Ergänzung oder Statusanpassung eines bestehenden Datensatzes = `MODIFICATION`.   
-   **`TRANSFERAL` vs. `ACCESS`:** Aktives Senden (Push) an einen Empfänger = `TRANSFERAL`. Bereitstellen zum Abruf (Pull, z. B. in einem Portal) = `ACCESS`.  
-   **Richtung:** Immer aus der Perspektive des ausführenden Prozesses/Akteurs bewerten (Senden = `TRANSFERAL`, Empfangen = `COLLECTION`).

## 5. Domänenübergreifende Kontextregeln

### Kontext schlägt Bezeichnung
Elementnamen können irreführend oder generisch sein (z. B. „Daten verarbeiten“, „Prüfung durchführen“).  **Der BPMN-Kontext (Lanes, verknüpfte Data Objects, Text-Annotationen und Prozessbeschreibung) ist stets maßgeblich.**

### Industrielle & Technische Prozesse (Produktion, IoT, Logistik)
Prozesse ohne direkten Personenbezug (z. B. Maschinensteuerung, Materiallogistik) sind **nur dann relevant**, wenn sie unter eine spezifische Regulierung fallen (z. B. Chargenrückverfolgbarkeit nach ISO/GMP, IT-Sicherheitsprotokolle nach ISO 27001 mitarbeiterbezogener Logs oder Arbeitssicherheits-Audits). Reine Maschinen-Messwerte ohne Personen- oder Compliance-Bezug bleiben irrelevant.

## 6. Sonderregeln für Modellstrukturen

-   **Subprozesse:** Enthält der Subprozess sichtbare Aktivitäten, werden diese einzeln gelabelt. Nur geschlossene (collapsed) Subprozesse ohne sichtbare Kinder werden als eigenständiges Element bewertet.
-   **Text Annotationen:** Werden **niemals direkt gelabelt**, dienen jedoch als primäre Kontextquelle (z. B. für daten- oder sicherheitskritische Spezifikationen).
-   **Data Objects & Stores:** Es werden **ausschließlich die Referenzen** (`dataObjectReference` / `dataStoreReference`) gelabelt, niemals die abstrakten Definitionen. Jede Referenz im Prozess wird separat bewertet. 
-   **Gateways:** Werden nur dann gelabelt, wenn der Verzweigungspfad direkt auf geschützten Daten oder Risiko-Schwellenwerten basiert (z. B. Gateway:  _„Bonität ausreichend?“_  $\rightarrow$  `USAGE`).

## 7. Qualitätssicherung & Anonymisierung
-   **Mehrheitsentscheid:** Bei mehreren Annotatoren entscheidet die Mehrheit über Relevanz und einzelne Klassen.
-   **Konsistente Anonymisierung:** Vor der Evaluation müssen sensible Echtspezifika (Namen, spezifische Firmen, Standorte) konsequent durch neutrale Platzhalter (z. B.  `[ENTITY_1]`,  `[SYSTEM_1]`) ersetzt werden. Standardisierte Rollenbezeichnungen („Auditor“, „Bearbeiter“) und etablierte Software-Namen („SAP“, „Jira“) bleiben erhalten.
 -->
