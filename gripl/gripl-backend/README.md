# GRIPL Backend

The **GRIPL Backend** is a Spring Boot application that provides a REST API for analyzing BPMN files and evaluating labeled datasets of processes. It also includes full CRUD endpoints for managing the test dataset. While it is designed to work seamlessly with the GRIPL frontend, it can also be used independently via a command-line interface (CLI).

## Prerequisites 
Please ensure that you have the following installed and configured on your system before running the backend:
- Postgres Database (Version 15 or higher recommended)
- Java JDK 21
- Maven

If needed change the database connection settings in `src/main/resources/application.properties` to match your local Postgres configuration.

### Authentication

The backend does not issue tokens. It verifies incoming RS256 JWTs against
[`auth-service`](https://github.com/DBIS-Legal-LLMs/auth-service)'s JWKS
(`JwtAuthenticationWebFilter` → `JwksProvider`). Point it at a running
`auth-service` with:

```
app.jwt.jwks-uri = ${AUTH_SERVICE_JWKS_URI:http://localhost:8100/.well-known/jwks.json}
```

The default suits `auth-service` running locally on `:8100`. In Docker, set
`AUTH_SERVICE_JWKS_URI=http://host.docker.internal:8100/.well-known/jwks.json`.
See the repo root README's *Authentication* section for the full picture.

### Role-based access control (GRIPL-v2#40)

The filter also puts the caller's resolved GRIPL role (`app_roles.gripl`) on
the exchange. `security/AuthenticatedUser.kt`'s `requireGriplRole(allowedRoles)`
/ `requirePrivilegedGriplRole()` gate individual endpoints, throwing `403` —
call it after `authenticatedUserId()` (401 for "not logged in" should win over
403 for "logged in but not allowed"). See the repo root README for the full
role→endpoint table.

Note: `ResponseStatusException` (used by both this and the dataset-ownership
guards, GRIPL-v2#33) needs `GlobalExceptionHandler`'s dedicated handler to keep
its real status code — without it, the catch-all `RuntimeException` handler
turns every 403/404 from a guard into a `500`.

### Dataset ownership

Datasets are private to the `auth-service` user (JWT `sub`) that created them
(GRIPL-v2#33). `POST /dataset` stamps the caller as `owner_user_id`; `GET
/dataset` and `DELETE /dataset/{id}` only see the caller's own rows. Test cases
(`/dataset/testcase/**`) inherit this through their parent `dataset_id` — a test
case must live in a dataset you own, and accessing anyone else's returns `404`.

Rows created before this feature (migration `V5`) have `owner_user_id = NULL`
and are owned by nobody, so they disappear from these endpoints until an owner
is assigned by hand:

```sql
UPDATE dataset SET owner_user_id = '<your auth-service user id>' WHERE owner_user_id IS NULL;
```

The evaluation-run code paths still read all datasets regardless of owner;
role-based gating for those is GRIPL-v2#40.

### Global labels

Labels are global within one GRIPL installation. The predefined GDPR labels
remain available for the existing multiclass analysis and evaluation. Researchers
and admins can create custom labels, only admins can edit or delete(archive) labels.

Flyway migration `V15` creates the `labels` table and inserts the predefined GDPR labels. Migration `V16` creates the `evaluation_data_label` assignment table and migrates existing predefined label assignments.

| Endpoint | Purpose | Allowed roles |
|---|---|---|
| `GET /labels` | Returns all active labels available for new assignments. | `researcher`, `admin` |
| `POST /labels` | Creates a custom label. Request body: `name`, `description`. | `researcher`, `admin` |
| `PATCH /labels/{id}` | Updates a label's name and description. Predefined label names must remain unchanged. | `admin` |
| `DELETE /labels/{id}` | Archives a custom label. Labels are never hard-deleted. | `admin` |

A duplicate active label name returns `409 Conflict`. Archived labels are no
longer returned by `GET /labels` and cannot be assigned to new BPMN elements,
but they remain visible on existing test cases.

#### Test case label assignments

`GET /dataset/testcase/{id}` now returns relational label assignments for every
expected value:

```json
{
  "value": "Activity_A",
  "explanation": "Collects personal data.",
  "classification": ["COLLECTION"],
  "labels": [
    {
      "id": 1,
      "name": "COLLECTION",
      "description": "…",
      "predefined": true,
      "deletedAt": null
    },
    {
      "id": 12,
      "name": "Contract review",
      "description": "…",
      "predefined": false,
      "deletedAt": null
    }
  ]
}
```

When creating or updating a test case, send `labelIds` in each entry of
`expectedValues`. `labels` is response-only.

```json
{
  "value": "Activity_A",
  "explanation": "Collects personal data.",
  "classification": ["COLLECTION"],
  "labelIds": [1, 12]
}
```

During the transition, predefined labels are stored both as `labelIds` and as
their existing enum values in `classification`, so analysis and evaluation
continue to work. Custom labels are stored only through `labelIds` and are not
yet used by analysis or evaluation.

#### Dataset transfer

Dataset ZIP exports now contain:

```text
dataset.csv
evaluation_data.csv
labels.csv
evaluation_data_label.csv
```

The two additional files preserve custom label definitions and their BPMN
element assignments. During import, exported label IDs are resolved to the
target database's local label IDs; unknown custom labels are created. Older ZIP
files containing only `dataset.csv` and `evaluation_data.csv` remain supported.

### Dataset and test case duplication

Both endpoints require the `researcher` or `admin` role.

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/dataset/{datasetId}/duplicate` | Copies an owned dataset with all its test cases and label assignments. |
| POST | `/dataset/testcase/{id}/duplicate` | Copies an owned test case into an owned target dataset. |

To duplicate a test case, send the target dataset ID:

```json
{
  "targetDatasetId": 12
}
```

The target may also be the test case's current dataset. Dataset duplication
does not require a request body.

Both endpoints return `201 Created` with the new entry's ID as a JSON number.
A missing or foreign source or target returns `404 Not Found`.

Copies receive new IDs and timestamps. A duplicated dataset gets the suffix
`(copy)` and preserves the names of its test cases. An individually duplicated
test case gets the suffix `(copy)`.

BPMN XML, explanations, existing classifications and relational label
assignments are copied, including assignments to archived labels. Global label
definitions are reused. Assignments in the original and the copy can be
changed independently.

Dataset duplication runs in one transaction. If a test case cannot be copied,
the entire dataset copy is rolled back.

## Running Locally with Maven

You can run the backend locally using **Maven**. Make sure Maven is installed on your system.

There are several ways to run the backend locally:

1. **Run as the backend for the GRIPL frontend:**

   ```bash
   mvn spring-boot:run
   ```

2. **Run CLI commands without starting the frontend:**
   The application will shut down automatically after executing the command.

   ```bash
   mvn spring-boot:run -Dspring-boot.run.arguments="analysis ./path-to-bpmn-file.bpmn --output json"
   mvn spring-boot:run -Dspring-boot.run.arguments="evaluation"
   ```

3. **Run with interactive shell for executing commands while running:**

   ```bash
   mvn spring-boot:run -Dspring-boot.run.arguments="--app.shell.enabled=true"
   ```
   
### Optional – Customising the LLM endpoint

The backend can talk to any OpenAI‑compatible LLM.

If you want to point the analysis command at a private or self‑hosted model, simply add two extra CLI flags:

| Flag	           | Meaning                                                      | Example value                  |
|-----------------|--------------------------------------------------------------|--------------------------------|
| `--llm.base-url` | The base URL of the LLM API (must include /v1 in most cases) | `http://127.0.0.1:1234/v1`     |
| `--llm.model-name` | The name/id of the model to use | `deepseek-r1-distill-llama-8b` |
| `--llm.api-key` | The API key for the LLM (if required) | `sk-...`                       |
| `--llm.timeout-seconds` | The timeout for LLM requests in seconds (default: 30) | `240` (4 Minutes)              |

Usage example

```bash
# Run a single analysis and write JSON to stdout,
# while pointing the LLM at a private endpoint.
mvn spring-boot:run \
-Dspring-boot.run.arguments="analysis ./test-diagram.bpmn -o json \
--llm.base-url=http://127.0.0.1:1234/v1 \
--llm.model-name=deepseek-r1-distill-llama-8b"
```

The two flags are optional – if omitted, the backend falls back to the default openai model.

## Running with Docker

You can also run the backend in a containerized environment using Docker. Ensure Docker is installed on your system.

1. **Build the Docker image:**

   ```bash
   docker build -t gripl-backend .
   ```

2. **Run the Docker container** (ensure the `.env` path is correct):

   ```bash
   docker run -d --name gripl-backend -p 8080:8080 --env-file .env gripl-backend
   ```

## Available CLI Commands

The backend provides several CLI commands for BPMN analysis and dataset evaluation:

* `analysis <bpmn-file>` — Analyzes the specified BPMN file.

   * Optional: `--outputFormat` (Available: `json`, `pretty` *(default)*)
* `evaluation` — Evaluates BPMN processes stored in the database.

   * Optional: `--outputFormat` (Available: `json`, `pretty` *(default)*)
* `-h` — Displays help for commands and options.

> **Tip:** Use `-h` with any command (e.g., `analysis -h`) for detailed command-specific help.
