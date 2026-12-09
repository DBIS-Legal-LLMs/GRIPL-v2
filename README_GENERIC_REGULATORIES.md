# Generic Regulatory Analysis

## 1. Overview

This work extends GRIPL beyond GDPR-specific process analysis. BPMN models can be analyzed against selected regulatory requirements, allowing the same application to support different regulatory frameworks. The work includes the analysis workflow, source-code changes for regulation and rule management, support for generic-regulatory datasets and evaluations, and labeling guidance.

## 2. Source Code

### Backend

The generic-regulatory backend is implemented in Kotlin under [`gripl/gripl-backend/src/main/kotlin/de/lukasbraun/genericregulatories/`](gripl/gripl-backend/src/main/kotlin/de/lukasbraun/genericregulatories/). It provides the `POST /generic-regulatories/conformance/analyze` endpoint, extracts BPMN elements, and loads the regulations and compliance rules selected for analysis.

Analysis uses two LLM stages: the first builds a strategy from the selected requirements and BPMN context; the second applies that strategy and returns relevant elements with evidence-based explanations and matching rule IDs. The backend maps those IDs to the corresponding stored compliance rules in its response.

### Frontend

The Next.js implementation is in [`gripl/gripl-frontend/src/actions/generic-regulatories/`](gripl/gripl-frontend/src/actions/generic-regulatories/) and [`gripl/gripl-frontend/src/components/sandbox/`](gripl/gripl-frontend/src/components/sandbox/). The server actions support creating, retrieving, updating, and deleting regulations, compliance rules, constraints, and exceptions. The Sandbox UI lets users run generic-regulatory analysis on a BPMN model and view its results.

### Evaluation support

The dataset and evaluation changes connect generic-regulatory datasets and conformance rules to GRIPL's evaluation workflow. This allows evaluations to run against the generic analysis endpoint, alongside the existing GDPR-specific evaluation paths.

## 3. Datasets and Labeling

Example regulatory data exports are in [`dataset/generic_regulatories/`](dataset/generic_regulatories/), including GDPR and German Patient Rights Act treatment-contract rules.

The labeling guides document the ground-truth approach:

- [`GRIPL_Label_Guide_Generic_Regulatories.md`](GRIPL_Label_Guide_Generic_Regulatories.md) describes cross-regulatory labeling of BPMN elements and the use of model context.
- [`GRIPL_Label_Label_Patient_Rights_Act.md`](GRIPL_Label_Label_Patient_Rights_Act.md) applies the approach to the German Patient Rights Act.

## 4. Experiments

Evaluation configurations, reports, and results are in [`experiments/generic_regulatories/`](experiments/generic_regulatories/). This includes GDPR experiments with GPT-OSS-20B and Mistral Medium 3.1, and Gemini Flash 2.5, as well as a Patient Rights Act evaluation. The experiment README describes their scopes and flags the incorrect fifth run in the first GDPR experiment.

## 5. Re-running an Evaluation

The evaluations can be run from the backend CLI using the YAML configurations in the experiment directories.

### Prerequisites

- Java 21, Maven, and PostgreSQL (15 or later); see the [backend setup instructions](gripl/gripl-backend/README.md).
- A running database populated with the datasets and test cases selected by the configuration. The YAML files refer to database dataset IDs, so those IDs must exist in your database.
- The [database backup](dataset/generic_regulatories/db_backup.sql) includes the models and regulations used by these evaluations; restore it to the database before running them.
- An API key for the model provider configured in the YAML file.

In the YAML configuration, set each model's `apiKey` to `${OPEN_ROUTER_KEY}`. Then, in PowerShell, set the key for the current terminal session:

```powershell
$env:OPEN_ROUTER_KEY = "<your OpenRouter API key>"
```

Do not commit a real API key to the repository.

### Run from the backend

From the repository root, run the following in PowerShell to execute the GPT-OSS-20B and Mistral experiment and write a new Markdown report:

```powershell
Set-Location .\gripl\gripl-backend
mvn spring-boot:run "-Dspring-boot.run.arguments=evaluation --config ..\..\experiments\generic_regulatories\GDPR\evaluation-config_mistral_gpt-oss.yaml --out ..\..\experiments\generic_regulatories\GDPR\rerun_mistral_gpt-oss.md"
```

Use the corresponding configuration file to run a different experiment:

- Gemini GDPR experiment: `experiments/generic_regulatories/GDPR/evaluation-config_gemini.yaml`
- Patient Rights Act experiment: `experiments/generic_regulatories/Patient Righs Act/evaluation-config.yaml`

Update the `--config` and `--out` paths in the command when switching configurations. Each run writes a separate Markdown report; the existing reports are not overwritten by the example command.

### Matching the published experiment

Before rerunning, compare the configuration with the report metadata. In particular, the current Mistral/GPT-OSS YAML sets `activitiesOnly: true`, while its report describes an all-BPMN-elements evaluation. Set it to `false` to match the report's stated scope. Gemini's report is activities-only. To reproduce the recorded run seeds, add the corresponding `seed` from the report metadata to the YAML configuration. Model-provider behavior can still vary, so a rerun may not reproduce identical results.

The report seeds are `516860254` for the Mistral/GPT-OSS GDPR experiment, `1594241241` for the Gemini GDPR experiment, and `995120850` for the Patient Rights Act experiment. For the latter two, the reports use activity-only evaluation.
