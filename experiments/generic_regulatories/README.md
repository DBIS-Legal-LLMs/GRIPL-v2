# Generic Regulatory Evaluation Results

This directory contains the evaluation results for the generic regulatory thesis by Lukas Braun.

## GDPR evaluations

The GDPR evaluation consists of two experiments:

1. **Mistral Medium 3.1 and GPT-OSS-20B**  
   Results: `GDPR/evaluation_report_mistral_gpt-oss.md` and `GDPR/evaluation_report_mistral_gpt-oss.json`.
   The evaluation covered all activities in the selected datasets; ground-truth labels were provided only for activities.

2. **Gemini Flash 2.5**  
   Results: `GDPR/evaluation_report_gemini_gdpr.md` and `GDPR/evaluation_report_gemini_gdpr.json`.

The evaluation configurations are also included in this directory:

- `GDPR/evaluation-config_mistral_gpt-oss.yaml`
- `GDPR/evaluation-config_gemini.yaml`

### Known issue

Run 5 of the first GDPR experiment is incorrect and must not be used for analysis.

## Patient Rights Act evaluation

The `Patient Righs Act` directory contains the evaluation results for the Patient Rights Act:

- `Patient Righs Act/eval_generic_regulatories_patient_rights_act.md`
- `Patient Righs Act/eval_generic_regulatories_patient_rights_act.json`
- `Patient Righs Act/evaluation-config.yaml`