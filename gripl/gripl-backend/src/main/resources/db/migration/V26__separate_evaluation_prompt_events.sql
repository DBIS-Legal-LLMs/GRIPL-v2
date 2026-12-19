ALTER TABLE evaluation_run_event
    ADD COLUMN prompt_key text NOT NULL DEFAULT '',
    ADD COLUMN prompt_info jsonb;

DROP INDEX uq_evaluation_run_event_test_case;

CREATE UNIQUE INDEX uq_evaluation_run_event_test_case
    ON evaluation_run_event(run_id, run_number, model_label, prompt_key, test_case_id)
    WHERE type = 'testCase';