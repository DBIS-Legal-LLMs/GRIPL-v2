# LabelGuide: Classification of Hospital Activities by Relevance to the Patient Rights Act

**Version:** 1.0  
**Classification:** binary (`Yes` / `No`)  
**Legal Framework:** Sections 630a–630h of the German Civil Code (BGB)  
**Scope of Application:** Activities in the provided hospital BPMN process models  
**Status of Legal Source Review:** November 3, 2026

---

## 1. Purpose and Scope

This LabelGuide specifies when an activity is designated as **relevant** to the Patient Rights Act within the meaning of §§ 630a–630h of the German Civil Code (BGB).

Only activities are classified. Processes, events, gateways, and other BPMN elements are not classified. However, the surrounding process context remains relevant when labeling an activity.

The classification is binary:

| Label | Meaning |
|---|---|
| **Yes** | Based on its description and—where available—its process context, the activity has a recognizable direct connection to at least one provision of §§ 630a–630h BGB. |
| **No** | No such connection is apparent from the activity description and the available process context. In particular, the activity appears to be a general administrative, scheduling, personnel, material, or transportation task. |

**Important:** “Relevant” or “critical” is a relevance label here. It does **not** mean that the activity is unlawful, incorrect, particularly risky, or inadequately implemented. Conversely, “No” does not mean that the activity is unimportant or irrelevant to other areas of law.


## 2. Legal Sources

The legal text currently in effect is relevant. The following links lead to the official individual statutes on the “Laws on the Internet” website (Federal Ministry of Justice / Federal Office of Justice):

- [§ 630a BGB – Vertragstypische Pflichten beim Behandlungsvertrag](https://www.gesetze-im-internet.de/bgb/__630a.html)
- [§ 630b BGB – Anwendbare Vorschriften](https://www.gesetze-im-internet.de/bgb/__630b.html)
- [§ 630c BGB – Mitwirkung der Vertragsparteien; Informationspflichten](https://www.gesetze-im-internet.de/bgb/__630c.html)
- [§ 630d BGB – Einwilligung](https://www.gesetze-im-internet.de/bgb/__630d.html)
- [§ 630e BGB – Aufklärungspflichten](https://www.gesetze-im-internet.de/bgb/__630e.html)
- [§ 630f BGB – Dokumentation der Behandlung](https://www.gesetze-im-internet.de/bgb/__630f.html)
- [§ 630g BGB – Einsichtnahme in die Behandlungsakte](https://www.gesetze-im-internet.de/bgb/__630g.html)
- [§ 630h BGB – Beweislast bei Haftung für Behandlungs- und Aufklärungsfehler](https://www.gesetze-im-internet.de/bgb/__630h.html)

## 3. Decision Rules

An activity is assigned **`Yes`** as soon as at least one of the following questions can be answered with **Yes**. If none of the questions apply, **`No`** is assigned.

### Decsion Tree

```mermaid
graph TD
    Start([Start: Consider activity and available process context]) --> Q1

    Q1{"1. Does the activity perform a<br>medical/diagnostic measure,<br>prepare it specifically, monitor it,<br>evaluate it, or decide on it?"}
    Q1 -- "Yes" --> LabelJa1["LABEL YES"]
    Q1 -- "No" --> Q2

    Q2{"2. Does the activity inform or educate<br>the patient about diagnosis, prognosis,<br>therapy, risks, alternatives,<br>or further steps?"}
    Q2 -- "Yes" --> LabelJa2["LABEL YES"]
    Q2 -- "No" --> Q3

    Q3{"3. Does the activity obtain consent,<br>verify it, document it,<br>or process a revocation?"}
    Q3 -- "Yes" --> LabelJa3["LABEL YES"]
    Q3 -- "No" --> Q4

    Q4{"4. Does it generate, supplement, check,<br>correct, validate, or archive<br>treatment-relevant documentation?"}
    Q4 -- "Yes" --> LabelJa4["LABEL YES"]
    Q4 -- "No" --> Q5

    Q5{"5. Does it process a request for<br>inspection or copies of<br>the medical record?"}
    Q5 -- "Yes" --> LabelJa5["LABEL YES"]
    Q5 -- "No" --> LabelNein["LABEL NO"]

    style LabelJa1 fill:#d4edda,stroke:#28a745,color:#155724
    style LabelJa2 fill:#d4edda,stroke:#28a745,color:#155724
    style LabelJa3 fill:#d4edda,stroke:#28a745,color:#155724
    style LabelJa4 fill:#d4edda,stroke:#28a745,color:#155724
    style LabelJa5 fill:#d4edda,stroke:#28a745,color:#155724
    style LabelNein fill:#f8d7da,stroke:#dc3545,color:#721c24
```

### Short Form

> **Yes**, if the activity directly relates to medical treatment/diagnostics, a clinical decision, patient information/counseling, informed consent, or treatment-related documentation or access to medical records.

> **No**, if the activity clearly involves only general administration, scheduling, personnel management, procurement of supplies, or logistics, and no direct clinical or patient rights-related connection is evident from the context of the process.


### Brief Explanation
For every positive Classification a short explanation muss be provided.
