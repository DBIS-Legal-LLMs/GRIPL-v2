# GRIPL - GDPR Risk Identification in Processes using Large Language Models

Identifying GDPR-critical tasks in business processes using large language
models: model or import a BPMN process, have an LLM classify GDPR-relevant
activities, manage versioned prompts, label your own evaluation datasets, and
run evaluations against them. Backed by a Kotlin/Spring backend, a Next.js
frontend, and RAGulate's sibling RAG service (`gripl-rag`) for
retrieval-augmented, GDPR-grounded reasoning. It runs on the project server in two environments (dev and prod); see [Documentation](#documentation).

**[Installation Guide](#installation-guide) · [Quick Start (Already Installed)](#quick-start-already-installed) · [Features](#features) · [Project Structure](#project-structure) · [Authentication & Roles](#authentication--roles) · [Running the Tests](#running-the-tests) · [Endpoints](#endpoints) · [Useful Docker Commands](#useful-docker-commands) · [TODOs](#todos) · [Tech Stack](#tech-stack)**

---

## Documentation

| Where | What |
|---|---|
| [docs/README.md](docs/README.md) | how-tos for the person who runs GRIPL: release, deploy to prod, users and roles, the server, backups, handover, troubleshooting |
| [docs/backend-errors.md](docs/backend-errors.md) | the error body, error codes and evaluation error events the backend sends (for frontend work) |
| [deploy/README.md](deploy/README.md) | how the server deployment is built (stacks, Traefik, updater, HTTPS, security) |
| [GRIPL_Handbuch.md](GRIPL_Handbuch.md) | user manual (German): Process Analysis, Labeling, Evaluation, Custom Endpoints, BPMN editor |
| [GRIPL_Labeling_Guide.md](GRIPL_Labeling_Guide.md) | guide for labeling datasets |
| [DEPENDENCY_UPDATES.md](DEPENDENCY_UPDATES.md) | check, apply and test dependency updates |

This README covers running GRIPL locally; the server is documented in `docs/` and `deploy/`.

---

## Installation Guide

### Prerequisites

- [Docker](https://docs.docker.com/engine/install/) & [Docker Compose](https://docs.docker.com/compose/install/)
- An OpenRouter API key for `gripl-rag`'s shared knowledge-graph ingestion/embeddings (the RAG corpus is shared infrastructure, billed to the project). gripl-backend itself holds no LLM key — every analysis is billed to the *calling user's own* OpenRouter account, set on their auth-service profile (see [Authentication & Roles](#authentication--roles)).
- A running instance of [`auth-service`](https://github.com/DBIS-Legal-LLMs/auth-service) — login/register won't work without it. See that repo's README; by default GRIPL expects it at `http://localhost:8100` (or `http://host.docker.internal:8100` from inside Docker).

> **Windows**: Docker Desktop → Settings → General → enable "Expose daemon on tcp://localhost:2375 without TLS"; Settings → Docker Engine → add `"min-api-version": "1.24"`.
> **Linux** (production Traefik setup only): `docker-compose.traefik.yml` needs `--providers.docker.endpoint=unix://var/run/docker.sock` and the socket mounted read-only — see the file.

### 1. Local development

```bash
git clone <repo-url>
cd GRIPL-v2
cp .env.local.example .env.local
```

Fill in `.env.local` — at minimum the `LLM_*`/`EMBEDDING_*` block for `gripl-rag`'s shared knowledge graph; the `AUTH_SERVICE_JWKS_URI`/`AUTH_SERVICE_INTERNAL_URL` defaults already point at `auth-service` running in Docker on the same host (see [Authentication & Roles](#authentication--roles)). gripl-backend needs no LLM key of its own — each user sets their own OpenRouter API key on their auth-service account and every analysis they run is billed to that key.

```bash
docker compose -f docker-compose.local.yml up --build
```

Starts:

| Service | URL |
|---|---|
| Frontend | http://localhost:3001 (3000 is reserved for RAGulate's frontend on this machine) |
| Backend (Swagger UI) | http://localhost:8001/swagger-ui (8000 is reserved for RAGulate's backend) |
| RAG service | http://localhost:8081 |
| Neo4j browser | http://localhost:7474 |
| Postgres | `localhost:5432`, database `gripl_db` |

Login/register go through `auth-service` — it must already be running (its own `docker compose up`).

> **Reproducing the paper's dataset**: `dataset/` ships the labeled BPMN corpus as CSV exports. `python scripts/import_all_data.py` (needs `psycopg2`, reads `.env.local` for the Postgres connection) imports `dataset.csv` then `evaluation_data.csv`; `scripts/check_datasets.py` sanity-checks what's already imported against the CSVs.

#### One-time: ingest the GDPR knowledge base (RAG)

The frontend shows a yellow "GDPR knowledge graph is empty" warning until `gripl-rag` has ingested its corpus (the GDPR text plus ~35 EDPB guidelines, under `gripl/gripl-rag/data/`). The Docker stack does **not** do this automatically — run it once per fresh Neo4j volume, with the stack up:

```bash
docker compose -f docker-compose.local.yml exec gripl-rag python scripts/ingest.py
```

- It reads the pre-extracted `.txt` files in `gripl/gripl-rag/data/extracted/` (committed to the repo), asks the LLM to extract entities/relations from each document, embeds them, and writes the graph to Neo4j. It prints per-document progress and a summary with failures at the end.
- **It costs money**: it uses the project's own `LLM_API_KEY`/`EMBEDDING_API_KEY` from `.env.local` (not a user's key), so check your OpenRouter balance first and watch the first document or two before leaving it running. It can take a long while — keep the terminal open (or use `docker compose ... exec -d` and follow `docker compose ... logs -f gripl-rag`).
- Check it worked: `curl http://localhost:8081/api/status` should return `{"ingested": true, ...}`; the warning in the UI disappears within ~2 minutes (it polls).
- The graph lives in Neo4j's `neo4j_data` volume and LightRAG's own state in `gripl/gripl-rag/rag_working_dir/`. If you ever wipe the Neo4j volume, also empty `rag_working_dir/` before re-ingesting so the two don't disagree about what's already ingested.
- Only needed if you add new PDFs under `data/` (not for a fresh clone): run `docker compose -f docker-compose.local.yml exec gripl-rag python scripts/extract_pdfs.py` first to regenerate the `.txt` files, then ingest.
- RAG is only used for an analysis when **Use RAG** is switched on in the Analysis Settings dialog (on by default for new users; it can be switched off there), and it only returns anything once this ingestion has run. On the server the same command runs in the stack folder as `docker compose exec gripl-rag python scripts/ingest.py` ([docs/server-operations.md](docs/server-operations.md), "Knowledge base (RAG)").

### 2. Production (the project server)

Prod and dev run on the project server, not from the compose files in this folder. Each environment is a *stack* (GRIPL, auth-service, and
RAGulate on prod) with its own `.env`; CI builds the images and a timer on the server pulls them. How that is set up and operated:
[deploy/README.md](deploy/README.md) (setup, updater, HTTPS, security) and [docs/](docs/README.md) (releasing, promoting, backups, users, rebuild,
handover). The root-level `docker-compose.prod.yml`, `docker-compose.traefik.yml` and `docker-compose.watchtower.yml` belong to the previous
deployment approach and are superseded by `deploy/`.

### Running components locally without Docker

See [`gripl/gripl-backend/README.md`](gripl/gripl-backend/README.md) (Maven, CLI commands, needs a Postgres instance — Flyway applies pending migrations automatically on startup) and [`gripl/gripl-frontend/README.md`](gripl/gripl-frontend/README.md). `gripl-rag` needs its own dependencies (`gripl/gripl-rag/requirements.txt`) plus a running Neo4j; on Linux it additionally needs system packages `libgl1`/`libglib2.0-0` for PyMuPDF/LightRAG (the Docker image installs these automatically).

## Quick Start (Already Installed)

Everything above already done once (`.env.local` filled in, images built) — just bringing the local stack back up:

```bash
# auth-service must already be running — see its own README
docker compose -f docker-compose.local.yml up -d
```

Health checks: backend Swagger at `http://localhost:8001/swagger-ui`, frontend at `http://localhost:3001`, RAG service status via the frontend or `GET /gdpr/rag/status` on the backend. The sidebar footer shows the version (`dev-vX.Y.Z` on the server, `dev` for a local build).

## Features

The GRIPL tool has four main areas. Which ones you can reach depends on your role, see [Authentication & Roles](#authentication--roles). A step-by-step user manual (German) is [GRIPL_Handbuch.md](GRIPL_Handbuch.md).

**1. Process Analysis** — upload or model BPMN processes (files that are not valid BPMN are rejected on upload and on save), let the LLM analyze and classify GDPR-relevant activities, with reasoning per classification. Several models are queued and analyzed one after another in the background; the result of each is stored with the process model, and failed analyses show the reason. Analysis settings are saved per user. Open to every role.

<img width="2232" height="1265" alt="sandbox-analyzed-model-annotated" src="https://github.com/user-attachments/assets/1e7ac03b-2f76-4e10-8f21-ed4fc1d4af16" />
<img width="1138" height="607" alt="sandbox-ai-reasoning" src="https://github.com/user-attachments/assets/7ed9f60b-18d8-4a06-b8b5-09e4e15d682b" />

**2. Custom Endpoints** — define your own prompts as analysis endpoints (binary or multiclass) and use them in Process Analysis and in evaluations. Open to every role; every endpoint belongs to its creator.

**3. The Labeling Editor** — create and label your own BPMN 2.0 evaluation datasets, with an optional reasoning per label; duplicate datasets and test cases, import and export them as ZIP, set the language of a test case, and show dataset statistics (with LaTeX and CSV export). Analyzed process models can be turned into a labeling dataset. `admin`/`researcher` only.

<img width="2227" height="1258" alt="labeling-datasets" src="https://github.com/user-attachments/assets/7651e26e-b3a5-48bb-beca-67daee7d6c7e" />
<img width="2232" height="1260" alt="labeling-editor-annotated" src="https://github.com/user-attachments/assets/e7f03bc1-2a74-44c6-adf7-e05f906594a2" />

**4. The Prompt Library** — create, inspect, and version system prompts independently of the application code. The library is available in the frontend to `admin` and `researcher` users and prompts created in the library are private to their owner; built-in prompts are available for inspection but cannot be changed. Each privileged user can select a personal default version for regular analyses, while evaluations can reference stored versions.

<img width="1650" height="936" alt="prompt_library" src="https://github.com/user-attachments/assets/3ea40849-d655-46c7-b2e5-d16ac62efa47" />

**5. The Evaluation Platform** — configure evaluations via the GUI or a YAML file; results broken down by model, by run, and by test case. An evaluation runs as a **background job** that keeps going when the browser is closed, stores every result, and can be cancelled and resumed (**Evaluation runs**). A model whose test cases all fail, or a run that stops, is reported with its reason ([docs/backend-errors.md](docs/backend-errors.md)). `admin`/`researcher` only.

<img width="1137" height="1183" alt="evaluation-config_new" src="https://github.com/user-attachments/assets/7ccd4c36-a674-4a69-88c5-6ae181fae186" />
<img width="1327" height="1211" alt="evaluation-result-by-model" src="https://github.com/user-attachments/assets/52a3e330-22d4-42ad-9e70-14e3a4baef7a" />
<img width="1318" height="1125" alt="evaluation-result-by-run_new" src="https://github.com/user-attachments/assets/c82634f2-71c4-4bf8-9b94-5a059ecada9c" />
<img width="1503" height="1268" alt="evaluation-result-by-testcase_new" src="https://github.com/user-attachments/assets/6272dfc7-533e-47dc-a57d-c143e1caa864" />

Datasets are **private per user** — you only see and manage your own (see [Authentication & Roles](#authentication--roles)).

## Project Structure

```
GRIPL-v2/
├── gripl/
│   ├── gripl-frontend/       # Next.js application (Process Analysis, Labeling, Prompt Library, Evaluation, Custom Endpoints)
│   ├── gripl-backend/        # Spring Boot (Kotlin) API + CLI — analysis, datasets, evaluation
│   └── gripl-rag/            # RAG service (FastAPI + LightRAG + Neo4j), GDPR knowledge graph
├── deploy/                   # server deployment: compose files per stack, Traefik, updater scripts, systemd units
├── docs/                     # how-tos for running, releasing and handing over the system
├── .github/                  # CI (tests, image builds, releases), the promote workflow, the migration check
├── dataset/                  # Labeled BPMN corpus (CSV exports) for reproducing the evaluation
├── experiments/              # Experiment configurations and results
├── scripts/                  # import_all_data.py, check_datasets.py — reproduce the dataset in Postgres
├── system demo/              # Recorded demo video
├── docker-compose.local.yml         # local dev/testing
├── docker-compose.yml               # base services (used by the local file and the legacy files below)
├── docker-compose.prod.yml          # legacy: previous deployment approach, superseded by deploy/
├── docker-compose.traefik.yml       # legacy, see above
├── docker-compose.watchtower.yml    # legacy, see above
├── .env.local.example
└── .env.prod.example                # legacy
```

## Authentication & Roles

User accounts, login, registration, and JWT issuance are **not** handled by
this repository. They live in
[`auth-service`](https://github.com/DBIS-Legal-LLMs/auth-service), a
standalone identity service shared with RAGulate and future DBIS tools.

- `auth-service` signs tokens with RS256 and publishes its public key at `/.well-known/jwks.json`. `gripl-backend` only *verifies* incoming tokens against that JWKS (`JwtAuthenticationWebFilter`) — no shared secret, nothing to keep in sync between repos.
- `gripl-frontend` never talks to `auth-service` cross-origin: its `/login` page calls `/auth/*`, which Next.js rewrites server-side to `auth-service` (`next.config.ts`, `AUTH_SERVICE_INTERNAL_URL`).
- `auth-service` runs as its **own** `docker-compose` stack, listening on `:8100`, and must be running and reachable before login/register work.

| Variable | Used by | Example (Docker on the same host) |
|---|---|---|
| `AUTH_SERVICE_JWKS_URI` | `gripl-backend` (token verification) | `http://host.docker.internal:8100/.well-known/jwks.json` |
| `AUTH_SERVICE_INTERNAL_URL` | `gripl-frontend` (proxies `/auth/*`) and `gripl-backend` (fetches the caller's own OpenRouter key) | `http://host.docker.internal:8100` |

The same account works across GRIPL and RAGulate — both verify the same `auth-service` tokens.

**Sessions.** The access token lives 15 minutes; the browser keeps it in the `gripl_token` cookie and swaps it for a new one in the background with a refresh token (`gripl_refresh`, `HttpOnly`, valid 30 days), so users stay logged in and a changed role arrives within one token lifetime. The frontend side is `src/lib/session.ts`, `src/middleware.ts`, `src/lib/authenticated-fetch.ts` and the route handlers under `src/app/api/session`; the token rules are in auth-service's [sessions-and-refresh-tokens.md](https://github.com/DBIS-Legal-LLMs/auth-service/blob/dev/docs/sessions-and-refresh-tokens.md). Accounts, roles and applications: [auth-service docs](https://github.com/DBIS-Legal-LLMs/auth-service/tree/dev/docs) and [docs/users-and-roles.md](docs/users-and-roles.md).

### OpenRouter API key

`gripl-backend` holds no LLM provider key of its own — every analysis
(Sandbox and Evaluation) is billed to the *calling user's own* OpenRouter
account. A user sets/changes their key on their auth-service profile
(`PUT /users/me`, see that repo's [openrouter-keys.md](https://github.com/DBIS-Legal-LLMs/auth-service/blob/dev/docs/openrouter-keys.md)); `gripl-backend` fetches it per
request by forwarding the caller's own already-verified bearer token to
`GET {AUTH_SERVICE_INTERNAL_URL}/users/me` (`adapter/auth/AuthServiceClient.kt`)
— no service-to-service secret needed, since auth-service independently
re-verifies that token itself. A caller with no key set gets a `400` telling
them to set one first, rather than the request silently falling back to any
shared key.

`gripl-rag`'s shared knowledge-graph ingestion and RAG retrieval are the one
exception — that's a shared corpus every user queries, not any one user's
own data, so it still uses its own env-configured OpenRouter key
(`LLM_API_KEY`/`EMBEDDING_API_KEY` in `.env.local`).

### Roles

`auth-service` resolves each user's GRIPL role into the token's `app_roles.gripl` claim: `admin`, `researcher`, `dpo`, or `user` (the default role). Enforced at two layers:

- **Backend** (real enforcement) — `requireGriplRole`/`requirePrivilegedGriplRole` (`security/AuthenticatedUser.kt`) gate individual endpoints, `403` if the caller's role isn't allowed.
- **Frontend** (UX only, not a security boundary) — the sidebar hides nav entries the caller can't use, and `middleware.ts` redirects direct navigation to them.

| Surface | Routes / endpoints | Roles |
|---|---|---|
| Process Analysis, Custom Endpoints | `/`, `/process-analysis`, `/custom-endpoints`, `/settings`, `/process-models/**` (except the two labeling routes), `/gdpr/analysis/**`, `/custom-analysis-endpoints/**`, `/analysis-settings`, `/bpmn/**`, `/gdpr/rag/status` | all four |
| Labeling | `/labeling`, `/dataset/**`, `/labels` (changing or archiving labels: `admin` only), `/process-models/export-labels`, `/process-models/labeling-dataset` | `admin`, `researcher` |
| Evaluation | `/evaluation`, `/gdpr/evaluation/**` | `admin`, `researcher` |
| Prompt Library | `/prompts`, `/gdpr/prompts/**` | `admin`, `researcher` |

`dpo`'s RAG-knowledge-base access (#37/#38) isn't built yet — until then `dpo` gets Process Analysis and Custom Endpoints only, same as `user`. Datasets and test cases are additionally scoped **per owner** on top of the role check — see `gripl/gripl-backend/README.md`.

## Running the Tests

The backend has a few hundred automated tests (`./mvnw test`). A local Postgres must be running with two databases: `gripl_db` for the
application-context test and `gripl_labels_test` for the tests that touch the database (labels, datasets, evaluation runs). A throwaway one:

```bash
docker run -d --name gripl-test-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=gripl_db -p 5432:5432 postgres:15.18
docker exec gripl-test-pg psql -U postgres -c 'CREATE DATABASE gripl_labels_test'
```

In Git Bash:

```bash
cd gripl/gripl-backend
./mvnw test
```

In PowerShell:

```powershell
cd gripl\gripl-backend
.\mvnw.cmd test
```

The Maven Wrapper is included in the repository, so no separate Maven installation is required. The tests write the daily error file under
`target/test-logs`. CI does the same against a Postgres service container (`.github/workflows/ci.yml`).

To compile the backend without running tests:

```bash
cd gripl/gripl-backend
./mvnw -DskipTests compile
```

The frontend has no automated test suite. CI runs the type check, which you can run yourself: `cd gripl/gripl-frontend && npx tsc --noEmit` (`npm run lint` is clean today but not part of CI) — see [TODOs](#todos).

## Endpoints

All paths below except `/actuator/health`, `/actuator/info`, `/swagger-ui`, `/v3/api-docs` and `/thesis/pdf` require a valid `auth-service` token; the **Role** column is the additional role check on top of that. Swagger UI (`/swagger-ui`, switched off on the server unless `API_DOCS_ENABLED=true`) has the full request and response shapes. A failed request always answers with the same JSON body, see [docs/backend-errors.md](docs/backend-errors.md).

| Surface | Method | Path | Role | Description |
|---|---|---|---|---|
| Process Analysis | `POST` `GET` | `/process-models` | any | Upload a BPMN file (multipart `bpmnFile`; anything that is not valid BPMN is rejected with 400 and not stored) or list the caller's process models |
| Process Analysis | `GET` `PUT` `DELETE` | `/process-models/{id}` | any | Get, save a changed diagram (needs the `bpmnVersion` it is based on, 409 if saved elsewhere meanwhile), or delete |
| Process Analysis | `PATCH` | `/process-models/{id}/name` | any | Rename a process model |
| Process Analysis | `POST` | `/process-models/analyze` | any | Queue process models for analysis; they run one after another in the background and the result (or the readable failure message) is stored with the model |
| Process Analysis | `GET` `POST` | `/process-models/export-labels`, `/process-models/labeling-dataset` | admin, researcher | Export analyzed models as a labeling ZIP, or create a labeling dataset from them |
| Process Analysis | `GET` `PUT` | `/analysis-settings` | any | The caller's saved Process Analysis settings |
| Analysis | `GET` | `/gdpr/analysis/endpoints`, `/gdpr/analysis/default-prompts` | any | List available analysis endpoints, the built-in prompts |
| Analysis | `POST` | `/gdpr/analysis/prompt-engineering`, `/gdpr/analysis/multiclass` | any | Analyze a BPMN file (binary or multiclass classification) |
| Analysis | `POST` | `/gdpr/analysis/custom/{id}` | any | Analyze with one of the caller's custom endpoints |
| Analysis | `POST` | `/bpmn/extract` | any | Extract BPMN elements from an uploaded file |
| Analysis | `GET` | `/gdpr/rag/status` | any | Whether the RAG knowledge graph currently holds ingested data |
| Custom Endpoints | `POST` `GET` `DELETE` | `/custom-analysis-endpoints`, `/custom-analysis-endpoints/{id}` | any | Create, list or delete custom analysis endpoints (owner-scoped) |
| Labeling | `POST` `GET` `DELETE` | `/dataset`, `/dataset/{id}` | admin, researcher | Create, list, update (`POST /dataset/{id}`) or delete datasets (owner-scoped) |
| Labeling | `GET` `POST` | `/labels` | admin, researcher | List active labels or create a custom label |
| Labeling | `PATCH` `DELETE` | `/labels/{id}` | admin | Update or archive a label; labels are never hard-deleted |
| Labeling | `GET` `POST` `DELETE` | `/dataset/testcase`, `/dataset/testcase/{id}` | admin, researcher | List, create, get, update (`POST /dataset/testcase/{id}`) or delete test cases; invalid BPMN is rejected with 400; expected values return `labels` and accept `labelIds` |
| Labeling | `POST` `PATCH` | `/dataset/testcase/{id}/name`, `/dataset/testcase/{id}/language` | admin, researcher | Rename a test case, or set its language by hand |
| Labeling | `GET` | `/dataset/testcase/{id}/preview` | admin, researcher | SVG preview of a test case's process model |
| Labeling | `GET` `POST` | `/dataset/export`, `/dataset/{id}/export`, `/dataset/import` | admin, researcher | Export or import datasets as ZIP files; ZIP transfers preserve custom labels and their assignments |
| Labeling | `POST` | `/dataset/{datasetId}/duplicate`, `/dataset/testcase/{id}/duplicate` | admin, researcher | Duplicate an owned dataset (with test cases and label assignments), or a test case into the dataset given as `targetDatasetId` |
| Labeling | `POST` | `/dataset/statistics`, `/dataset/statistics/latex` | admin, researcher | Dataset statistics as JSON, or as a LaTeX table (`perClass=true` for the GDPR classes); the CSV export is made in the browser |
| Prompt Library | `GET` `POST` | `/gdpr/prompts`, `/gdpr/prompts/{promptId}/versions` | any for `GET`; `admin`, `researcher` for `POST` | List prompts or prompt versions; create a prompt or a prompt version |
| Prompt Library | `PATCH` `DELETE` | `/gdpr/prompts/{promptId}` | `admin`, `researcher` | Rename or delete a prompt; built-in and foreign prompts are protected |
| Prompt Library | `DELETE` | `/gdpr/prompts/versions/{promptVersionId}` | `admin`, `researcher` | Delete an eligible latest version of a prompt |
| Prompt Library | `PUT` | `/gdpr/prompts/versions/{promptVersionId}/default` | `admin`, `researcher` | Select a personal default prompt version |
| Prompt Library | `GET` | `/gdpr/prompts/default-selection` | any | Get visible prompt versions and the caller's personal default selection |
| Evaluation | `POST` | `/gdpr/evaluation/markdown`, `/gdpr/evaluation/stream` | admin, researcher | Run an evaluation within the request: markdown report, or NDJSON stream; supports one or two prompt configurations |
| Evaluation | `POST` `GET` | `/gdpr/evaluation/runs` | admin, researcher | Start an evaluation as a background job (202; 409 if the caller already has one running) or list the caller's runs. The job keeps running when the browser disconnects and stores every result |
| Evaluation | `GET` `PATCH` `DELETE` | `/gdpr/evaluation/runs/{id}` | admin, researcher | Status, metadata and current progress of a run; rename it; or delete a stopped run with its results (owner-scoped) |
| Evaluation | `GET` | `/gdpr/evaluation/runs/{id}/events?after=&limit=` | admin, researcher | Stored `testCase`, `error`, `modelError`, `fatal` and `summary` events after an event id, in the same JSON form as the NDJSON stream |
| Evaluation | `POST` | `/gdpr/evaluation/runs/{id}/cancel`, `/gdpr/evaluation/runs/{id}/resume` | admin, researcher | Cancel a running evaluation (results stay stored), or resume a cancelled, interrupted or failed one (only missing and failed test cases run again) |
| — | `GET` | `/thesis/pdf` | — (public) | Serves the thesis PDF |
| — | `GET` | `/actuator/health`, `/actuator/info`, `/swagger-ui`, `/v3/api-docs` | — (public) | Liveness, version, API docs |

## Useful Docker Commands

For a **local** run (container names of `docker-compose.local.yml`). On the server use `docker compose` in the stack folder instead, see [docs/server-operations.md](docs/server-operations.md).

```bash
# Show running containers
docker ps

# Follow logs for each piece
docker logs -f gripl-backend
docker logs -f gripl-rag
docker logs -f gripl-neo4j
docker logs -f auth-service      # separate compose project

# Open a shell inside a container
docker exec -it gripl-backend bash

# Open a Postgres shell
docker exec -it gripl-postgres psql -U postgres -d gripl_db
```

## TODOs

- [GRIPL#37](https://github.com/DBIS-Legal-LLMs/GRIPL-v2/issues/37) — DPO: read-only overview of the RAG knowledge base's ingested documents
- [GRIPL#38](https://github.com/DBIS-Legal-LLMs/GRIPL-v2/issues/38) — DPO: upload/remove RAG knowledge base documents
- [GRIPL#14](https://github.com/DBIS-Legal-LLMs/GRIPL-v2/issues/14) — Embed RAGulate's chat widget (blocked on RAGulate_v2#123, not built yet)
- [GRIPL#48](https://github.com/DBIS-Legal-LLMs/GRIPL-v2/issues/48) — Check auth-service on startup and register GRIPL there by itself (today a script does it, see [docs/users-and-roles.md](docs/users-and-roles.md))
- [GRIPL#57](https://github.com/DBIS-Legal-LLMs/GRIPL-v2/issues/57) — Show whether the OpenRouter key was accepted when it is saved
- [GRIPL#78](https://github.com/DBIS-Legal-LLMs/GRIPL-v2/issues/78) — Tell the user when a missing API key stops an evaluation or analysis
- The diagram preview loads `bpmn-js` from `unpkg.com` on every preview, so the backend container needs internet for it (bundle it instead)
- Frontend automated test suite (currently lint-only)

## Tech Stack

- [Next.js](https://nextjs.org/) 15 / [React](https://react.dev/) 18, [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS](https://tailwindcss.com/) — frontend
- [Spring Boot](https://spring.io/projects/spring-boot) 4 (Kotlin, WebFlux) — backend API + CLI
- [FastAPI](https://fastapi.tiangolo.com/) + [LightRAG](https://github.com/HKUDS-LightRAG/LightRAG) + [Neo4j](https://neo4j.com/) — `gripl-rag`, the GDPR knowledge graph
- [PostgreSQL](https://www.postgresql.org/) — datasets, test cases, evaluation results
- [Docker](https://www.docker.com/) / [Docker Compose](https://docs.docker.com/compose/), [Traefik](https://traefik.io/) + [Watchtower](https://containrrr.dev/watchtower/) — running and deploying it