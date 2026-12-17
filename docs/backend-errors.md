# Backend errors for the frontend

What the GRIPL backend answers when something fails, and what the frontend does with it. The messages are written for the
user and are safe to show: they never contain stack traces, keys, prompts or internals. **Show `message` as it is; use
`code` only to decide on extra behaviour.** Where the operator finds the cause is in [troubleshooting.md](troubleshooting.md).

Source of truth: `FailureCode` and `FailureMapper` in `application/failure/Failure.kt`, `ApiError` in
`adapter/web/error/GlobalExceptionHandler.kt`, examples per code in `FailureMapperTest.kt`.

## Error body

Every non-2xx answer has this JSON body:

```json
{
  "status": 400,
  "code": "LLM_REQUEST_REJECTED",
  "message": "OpenRouter rejected the request: gpt-3.5-turbo is not a valid model ID",
  "requestId": "a1b2c3d4"
}
```

| Field | Meaning |
|---|---|
| `status` | the HTTP status again |
| `code` | stable name, see below; for errors raised with a plain HTTP status it is the status name (`NOT_FOUND`, `BAD_REQUEST`, `FORBIDDEN`, ...) |
| `message` | text for the user |
| `requestId` | only present when the backend logged the failure as an error, i.e. when an operator may have to look into it. Absent for answers like "you sent something wrong" |

Show the `requestId` whenever it is present, small and copyable, e.g. "Reference: a1b2c3d4". It is the key to the log line
of that failure. Do not show it when it is absent. Show `message` for codes you do not know; new codes may be added.

## Codes

| Code | HTTP | When | Example message | Frontend |
|---|---|---|---|---|
| `LLM_REQUEST_REJECTED` | 400 | OpenRouter refused the request, usually a wrong model id | `OpenRouter rejected the request: gpt-3.5-turbo is not a valid model ID` | show; for a model id hint that ids look like `openai/gpt-4o-mini` |
| `LLM_CREDITS_EXHAUSTED` | 402 | the user's OpenRouter account has no credits | `OpenRouter reports that the account has no credits left. Add credits and try again.` | show, link to Account Settings |
| `LLM_AUTH_FAILED` | 502 | OpenRouter did not accept the user's API key | `OpenRouter did not accept the API key. Check the key in your account settings.` | show, link to Account Settings. Do **not** treat as an expired session (see below) |
| `LLM_RATE_LIMITED` | 429 | too many requests at OpenRouter | `OpenRouter is rate limiting requests. Wait a moment and try again, or lower the number of concurrent requests.` | show; offer to retry |
| `LLM_UNAVAILABLE` | 502 | OpenRouter had an error or could not be reached | `OpenRouter had a problem on its side: upstream overloaded. Please try again later.` | show; offer to retry |
| `LLM_TIMEOUT` | 504 | OpenRouter did not answer in time | `OpenRouter did not answer in time. Please try again.` | show; offer to retry |
| `LLM_BAD_OUTPUT` | 502 | the model's answer was not the expected JSON, also after retries | `The model's answer could not be read as the expected JSON. Try again or choose another model.` | show |
| `RAG_UNAVAILABLE` | 502 | the knowledge graph service failed | `The GDPR knowledge graph service could not be reached.` | show. During an analysis this is only a warning, see "Warnings" |
| `RAGAS_UNAVAILABLE` | 502 | the RAG quality scoring service failed | `The RAG quality scoring service did not answer in time.` | show; during an evaluation only a warning |
| `AUTH_SERVICE_UNAVAILABLE` | 502 | auth-service could not be reached to look up the user's key | `The login service could not be reached to look up your OpenRouter API key. Please try again.` | show; offer to retry |
| `AUTH_SERVICE_REJECTED_TOKEN` | 401 | auth-service did not accept the session | `The login service did not accept your session. Please sign in again.` | handled by the session logic (see below) |
| `ANALYSIS_ENDPOINT_INVALID` | 400 | the chosen analysis endpoint does not exist (any more) | `Custom analysis endpoint 42 no longer exists` | show; ask the user to choose another endpoint |
| `EVALUATION_ENDPOINT_FAILED` | 502 | an external analysis endpoint answered with an error | `The analysis endpoint 'https://...' answered with status 500.` | show |
| `EVALUATION_TIMEOUT` | 504 | one test case took longer than 15 minutes | `The analysis of one test case at endpoint '...' took longer than 15m and was stopped.` | show |
| `BPMN_PARSE_ERROR` | 400 | the BPMN is not valid XML | `The BPMN XML could not be parsed.` | show |
| `BPMN_VALIDATION_ERROR` | 400 | the XML is not a valid BPMN model | `The BPMN XML is not a valid BPMN model.` | show |
| `INTERNAL_ERROR` | 500 | anything else | `An internal error occurred. Please try again; if it keeps happening, contact the operator and mention the request id.` | show with the `requestId` |

The older codes keep their meaning: `MISSING_REQUEST_VALUE`, `JSON_PARSE_ERROR`, `DATASET_IMPORT_ERROR`, `RESOURCE_NOT_FOUND` and the
status names. Messages of status-name codes (ownership 404s, role 403s, "Set your OpenRouter API key ...") are written for the user too.

### Two special cases

- **`LLM_AUTH_FAILED` is 502 on purpose.** A 401 or 403 makes `authenticatedFetch` renew the session and repeat the
  request. A bad OpenRouter key has nothing to do with the session, so the backend never answers 401/403 for an OpenRouter problem.
- **`AUTH_SERVICE_REJECTED_TOKEN` is 401 on purpose.** The existing renew-and-retry in `authenticatedFetch` is the right
  reaction; show the message only if the retry fails as well.

## Evaluation stream

`POST /gdpr/evaluation/stream` answers with NDJSON, one `{modelLabel, runNumber, report}` per line, `report.type` tells the kind.
Three of them report failures.

A request the backend rejects before the stream starts (no model selected, no OpenRouter key set, missing role) is a normal error
body with a non-2xx status. Read it and show it; do not just log it.

**`error`, one test case failed.** `errorMessage` is the readable message, `code` is optional (same codes as above, plus
`RAG_NOT_SUPPORTED` when RAG metrics were requested for an endpoint that returns no RAG context).

```json
{"modelLabel": "Model 1", "runNumber": 1,
 "report": {"type": "error", "testCaseId": 12, "datasetId": 3, "testCaseName": "Order process.bpmn",
            "errorMessage": "OpenRouter rejected the request: gpt-3.5-turbo is not a valid model ID",
            "code": "LLM_REQUEST_REJECTED"}}
```

**`modelError`, every test case of one model failed.** Sent once for that model and repetition, after its last `error`. Show it
prominently on that model (a banner above the identical per-test-case errors), with the `requestId`. The model's `summary`
still follows; do not read it as a success.

```json
{"modelLabel": "Model 1", "runNumber": 1,
 "report": {"type": "modelError", "totalTestCases": 6, "failedTestCases": 6,
            "errorMessage": "All 6 test cases failed: OpenRouter rejected the request: gpt-3.5-turbo is not a valid model ID",
            "code": "LLM_REQUEST_REJECTED", "requestId": "a1b2c3d4"}}
```

**`fatal`, the evaluation stopped.** Always the last event of the stream; it belongs to no model (`modelLabel` is empty). Show it
as an error for the whole evaluation, keep the results received so far, and do not mark the evaluation as finished. If the
connection breaks without a `fatal` event, say that the connection was lost instead of finishing silently.

```json
{"modelLabel": "", "runNumber": 1,
 "report": {"type": "fatal", "errorMessage": "OpenRouter is rate limiting requests. ...",
            "code": "LLM_RATE_LIMITED", "requestId": "a1b2c3d4"}}
```

## Evaluation runs (background jobs)

An evaluation started as a background job (`POST /gdpr/evaluation/runs`) produces the same events. They are stored, and
`GET /gdpr/evaluation/runs/{id}/events` returns `testCase`, `error`, `modelError`, `fatal` and `summary` events in the JSON form of the
stream above, so the same handling applies to a run that is opened later. The run itself has a `status` and, when it did not end well, an
`errorMessage`:

- a `fatal` event ends the run with the status `ERROR` and the readable message, followed by `(request id a1b2c3d4)`; show the message as it is;
- a run in which **no test case succeeded in any model** (every model ended with a `modelError`, for example a retired or invalid model name)
  also ends with the status `ERROR`: the message is the one of the first `modelError`, followed by its request id. Show it like the `fatal` case,
  with the red **Failed** badge. As soon as at least one test case succeeded anywhere, the run ends `DONE`, and the per-test-case and per-model
  errors show what failed. A run without any test case is `DONE` as well, as nothing failed. Runs that ended before this rule stay `DONE`;
- the message `Interrupted by application restart, resume the run to evaluate the remaining test cases` belongs to the status `INTERRUPTED`:
  the backend restarted while the run was active; offer **Resume**;
- **Resume** (also of an `ERROR` run) runs the missing and the failed test cases again and removes the `error`, `modelError` and `fatal` events of
  the earlier attempt, so a resumed run shows only what is still true. Test cases that succeeded before the stop count as successes, so a resume
  ends `DONE` as soon as anything succeeded in the whole run, and `ERROR` again only if nothing did.

## Failed analyses

A process model whose analysis failed has `status: "ERROR"` and `errorMessage` set to the readable message, e.g. `OpenRouter rejected
the request: gpt-3.5-turbo is not a valid model ID`. Show it as a line under the name in the list and as an alert in the detail view,
not only as a tooltip. There is no request id: the operator finds the failure by the process model id. The fixed message `Interrupted
by application restart, queue the analysis again` means the backend restarted while the analysis was queued or running.

## Warnings

A result can carry `warnings: string[]` (empty when all is well); show it as a notice above the result and keep showing the result.

- **Analysis results** (also inside a stored process model result): RAG was requested but the knowledge graph could not be queried,
  e.g. `The GDPR knowledge graph could not be queried (...). The analysis ran without GDPR context.`, or, for some of the queries,
  `... for 2 of 9 queries (...). The analysis used incomplete GDPR context.`
- **Evaluation test case reports** (`type: "testCase"`): the warnings of the analysis, and when Ragas scoring failed
  `RAG quality metrics could not be computed (...). The classification metrics are not affected.` Show a warning icon with the text on
  the test case card, and a note on the RAG metrics block when they are missing because of it.
