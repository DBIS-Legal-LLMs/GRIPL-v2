# Server deployment

How auth-service, GRIPL and RAGulate run on the shared server
`project-gripl` (`134.60.71.165`), in two environments: **prod** (branch `main`)
and **dev** (branch `dev`).

> **The server is reachable from the internet on ports 80 and 443.** Everything
> published there must be protected; see [Security](#security).
>
> This file explains how the deployment is built. For day-to-day tasks (releasing, promoting to prod, backups,
> users and roles) see [`docs/README.md`](../docs/README.md). RAGulate (prod only) uses the same Traefik, network and updater;
> its own stack is described in [RAGulate `docs/server-install.md`](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/server-install.md).

## The idea in one picture

```
                    internet / university network
                                 │ :80 (only redirects) / :443
                          ┌──────▼──────┐
                          │   Traefik   │  one reverse proxy for everything,
                          └──┬───────┬──┘  routes by host name, applies the protections
   gripl.<base>  ────────────┘       └────────────  gripl-dev.<base>
                │                                        │
   ┌────────────▼─────────┐               ┌─────────────▼────────┐
   │ network  dbis-prod   │               │ network  dbis-dev    │
   │ gripl-frontend       │               │ gripl-frontend       │
   │ gripl-backend        │               │ gripl-backend        │
   │ auth-service         │               │ auth-service         │
   └─ private per stack: ─┘               └─ private per stack: ─┘
     postgres, neo4j, rag, mongo            postgres, neo4j, rag, mongo
```

* **Environments.** Each has its own Docker network (`dbis-prod`, `dbis-dev`), so a
  prod container can never talk to a dev one.
* **Only Traefik publishes ports.** Databases and the RAG service sit on a private
  network of their own stack. To look into a database use `docker compose exec` as
  the stack user.
* **Only the frontend is routed publicly.** The browser talks to the Next.js
  frontend, which proxies `/api` to the backend and `/auth` to auth-service inside
  the environment network. auth-service has no public address of its own unless
  `AUTH_EXPOSE=true`.
* **Host names.** There is no domain yet, so the names come from
  [nip.io](https://nip.io): `gripl.134.60.71.165.nip.io` resolves to the server's IP
  (as does any other name in front of `.134.60.71.165.nip.io`). One IP can only serve
  several sites by host name, which is why plain `https://134.60.71.165/` is not
  enough. With a real domain later, only `GRIPL_HOST` / `BASE_DOMAIN` change.
* **The service names are part of the contract.** The frontend image has the proxy
  targets baked in at build time (`http://gripl-backend:8080`, `http://gripl-rag:8081`,
  `http://auth-service:8000`). Because each environment has its own network, the
  *same* image works in prod and dev. Do not rename the services.

## What is in this folder

| Path | What |
|---|---|
| `traefik/` | the shared reverse proxy, its security rules (`dynamic/`), the self-signed certificate script, and an optional Let's Encrypt overlay |
| `gripl/` | the GRIPL stack: `docker-compose.yml`, `env.example`, `rag.env.example` |
| `scripts/init-stack.sh` | creates a stack directory on the server |
| `scripts/update-stack.sh` | pulls new images and applies them (run by a timer) |
| `scripts/clone-prod-to-dev.sh` | overwrites the GRIPL dev databases with a copy of prod |
| `scripts/clone-dev-to-prod.sh` | one-time cutover: copies the GRIPL dev data into an empty prod (see `docs/move-dev-to-prod.md`) |
| `systemd/` | timer + service templates that run the updater |

auth-service and RAGulate have their own `deploy/` folder in their repositories (same structure; auth-service
also has its own `clone-prod-to-dev.sh` and `clone-dev-to-prod.sh`). The scripts above are shared; they live here
until there is a dedicated infrastructure repository.

## Server layout

```
/srv/gripl/
  bin/                  -> symlink to traefik/repo/deploy/scripts
  traefik/              compose.yaml, .env, certs/, repo/
  backups/<env>/<app>/  the updater's backups before every update (newest 5 per stack)
  prod/auth/            compose.yaml, .env, logs/, repo/            (branch main)
  prod/gripl/           compose.yaml, .env, rag.env, logs/, repo/   (branch main)
  prod/ragulate/        compose.yaml, .env, rag.env, logs/, repo/   (RAGulate_v2, branch main; there is no dev stack)
  dev/auth/             ... same, branch dev
  dev/gripl/
```

Each stack directory holds the stack's **own configuration and secrets** (`.env`,
`rag.env`; never committed), a `logs/` folder (the daily error files of the application,
bind-mounted into its container, never committed or backed up; created by `init-stack.sh` and
`update-stack.sh`) plus a `repo/` checkout of the app repository on the
matching branch. `compose.yaml` is a symlink into that checkout, so a merge into
`dev` or `main` updates the compose definition as well as the images. Always run
`docker compose` from the stack directory.

## One-time setup (needs root)

```bash
# 1. Docker from Docker's own apt repository
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# 2. the account that maintains the stacks (the stack user) is added to `docker`
#    (membership is root-equivalent; there is no separate service account)
sudo usermod -aG docker "$USER"

# 3. /srv/gripl already exists (group project-gripl, setgid, group-writable); the stack
#    user must be in that central (sssd) group, which the university admins manage

# 4. optional but recommended: swap, because prod + dev share 11 GB of RAM
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Then, as the stack user (log in again so the `docker` group applies):

```bash
cd /srv/gripl
G=https://github.com/DBIS-Legal-LLMs/GRIPL-v2.git
A=https://github.com/DBIS-Legal-LLMs/auth-service.git

# bootstrap: the scripts live in the repo, so fetch them once to create the first
# stack (traefik, which also creates the dbis-prod / dbis-dev networks).
# Until this folder is on `main`, use `dev` (or the branch it is on) instead of `main`.
git clone --depth 1 --branch main "$G" /tmp/gripl-bootstrap
/tmp/gripl-bootstrap/deploy/scripts/init-stack.sh traefik "$G" main deploy/traefik/docker-compose.yml
ln -sfn traefik/repo/deploy/scripts bin
rm -rf /tmp/gripl-bootstrap

bin/init-stack.sh prod/auth  "$A" main deploy/docker-compose.yml
bin/init-stack.sh dev/auth   "$A" dev  deploy/docker-compose.yml
bin/init-stack.sh prod/gripl "$G" main deploy/gripl/docker-compose.yml
bin/init-stack.sh dev/gripl  "$G" dev  deploy/gripl/docker-compose.yml

# the self-signed certificate Traefik serves (see "HTTPS" below)
cd traefik && repo/deploy/traefik/make-selfsigned-cert.sh 134.60.71.165.nip.io 134.60.71.165 && cd ..
```

The RAGulate stack is created and started the same way, from its own repository; the steps (one extra setting in the prod auth stack, the
knowledge graph restore before the first start, the timer) are in [RAGulate `docs/server-install.md`](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/server-install.md).

Fill in the `.env` / `rag.env` files (the init script created them from the
examples; secrets: `openssl rand -base64 24 | tr -d '/+='`). Set `ENVIRONMENT`,
`COMPOSE_PROJECT_NAME`, `IMAGE_TAG`, the host names, and:

* prod: `ALLOWED_CIDRS=0.0.0.0/0,::/0` (public) or the university ranges if prod
  should not be public either; `API_DOCS_ENABLED=false`
* dev: `ALLOWED_CIDRS=<university network ranges>` (dev holds a copy of prod's
  data and must not be public), `API_DOCS_ENABLED=true` if wanted

Start in this order, each with `cd <stack> && docker compose up -d --wait`:
`traefik`, `prod/auth`, `dev/auth`, `prod/gripl`, `dev/gripl`.

First-start chores per environment:

* **Register GRIPL in auth-service** and create the first superuser (see the
  auth-service README): `docker compose exec auth-service python scripts/register_application.py gripl ...`
* **Ingest the RAG knowledge base** once per environment (costs OpenRouter credit),
  or copy it from prod with `clone-prod-to-dev.sh --with-rag`:
  `docker compose exec gripl-rag python scripts/ingest.py`

## How updates reach the server (pull-based)

```
merge into dev/main ──► CI builds the images ──► ghcr.io/dbis-legal-llms/<name>:dev|prod
                                                          │
         timer on the server, every ~3 min, per stack ◄───┘  update-stack.sh:
           git fetch (compose definition) → docker compose pull (one service at a time)
           → dry run → backup, when something running is about to be replaced
           → docker compose up -d --wait
```

* Nothing connects *into* the server for deployments.
* A registry outage or a failing pull leaves the running containers untouched. Images are pulled
  one at a time (three attempts each): pulled in parallel, images that share layers make containerd fail
  with `failed commit on ref layer-sha256...`.
* **Backup before every update that replaces something.** A dry run of `up` decides whether anything changes;
  if so, Postgres (GRIPL) and MongoDB (auth-service, RAGulate) are dumped to
  `/srv/gripl/backups/<env>/<app>/<timestamp>-before-update/` (newest 5 kept, `BACKUP_KEEP`, `BACKUP_DIR`), and on
  prod the Neo4j and RAG volumes (GRIPL or RAGulate) are archived when the RAG service is about to be replaced
  (`BACKUP_VOLUMES=1|0`). The script finds what to back up by the stack's service names (`gripl-postgres`,
  `auth-mongo`, `ragulate-mongo`, `<app>-rag` + `<app>-neo4j`); a stack without one of them skips that step.
  The dumps are read back once to prove they are usable. **If the backup fails, nothing is updated.** A migration that
  a new backend applies cannot be undone by going back to the old image, so this is how you get the data back.
  These backups are on the same server; they do not replace an off-server copy (SERVER-SETUP.md, part 11).
* `up -d` only recreates containers whose image or configuration changed.
* A container that never becomes healthy makes the run fail (visible with
  `journalctl -u 'dbis-update@*'`); the previous image is not rolled back
  automatically. To roll back, set `IMAGE_TAG=sha-<commit>` in the stack's `.env`
  and run `docker compose up -d`; remove the line again to follow the branch.

Enable the timers (root, once per stack):

```bash
sudo cp /srv/gripl/traefik/repo/deploy/systemd/dbis-update@.* /etc/systemd/system/
sudo sed -i "s/^User=deploy/User=$USER/" /etc/systemd/system/dbis-update@.service   # the stack user
sudo systemctl daemon-reload
for s in prod/auth dev/auth prod/gripl dev/gripl; do
  sudo systemctl enable --now "dbis-update@$(systemd-escape --path /srv/gripl/$s).timer"
done
```

Why not Watchtower? The upstream project (`containrrr/watchtower`) was archived in
December 2025 and its old Docker API version no longer works with Docker 29, which
Ubuntu 26.04 ships. The updater above needs no extra container and no access to the
Docker socket beyond the stack user, and it honours compose's health checks.

### What CI has to produce

Per repository and branch, images named exactly like this (public GHCR packages, so
the server needs no login, which also means **never bake secrets into an image**):

| Image | `main` → tag | `dev` → tag |
|---|---|---|
| `ghcr.io/dbis-legal-llms/gripl-frontend` | `prod` | `dev` |
| `ghcr.io/dbis-legal-llms/gripl-backend` | `prod` | `dev` |
| `ghcr.io/dbis-legal-llms/gripl-rag` | `prod` | `dev` |
| `ghcr.io/dbis-legal-llms/auth-service` | `prod` | `dev` |
| `ghcr.io/dbis-legal-llms/ragulate-frontend`, `-backend`, `-rag` | `prod` | (no dev stack) |

(plus an immutable `sha-<commit>` tag each, for rollbacks). The frontend must be built
with these build args, because Next.js freezes its proxy targets at build time:

```
NEXT_PUBLIC_API_BASE_URL=http://gripl-backend:8080
RAG_INTERNAL_URL=http://gripl-rag:8081
AUTH_SERVICE_INTERNAL_URL=http://auth-service:8000
```

This is implemented in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (GRIPL-v2) and in
auth-service's own `.github/workflows/ci.yml`:

* every push and pull request runs the tests (GRIPL: backend tests against a Postgres service
  container, frontend type check; auth-service: pytest) and builds every image
* only a push to `dev` builds and publishes (`:dev`, `:sha-<commit>`, and `:X.Y.Z` when the push is a release); `:prod` is set by the promote workflow after the `dev` → `main` merge, without a build; pull requests
  build but publish nothing
* layers are cached in the registry (`:buildcache` tag), because the RAG image is several GB
* third-party actions are pinned to commits; the workflows only get the permissions they need

After the **first** publish, each of the packages has to be made **public** once, otherwise
the server cannot pull it without a login. New packages are created **private**; a package
inherits the access permissions of its repository, but not its visibility. In the organisation's
*Packages* page open the package, then *Package settings → Danger Zone → Change visibility →
Public*. GitHub does not allow switching a public package back to private (deleting it is the
way back), so only do this for images that contain nothing secret. These do not: they are built
from the public repositories by CI, and no `.env` or key ever enters an image. A manual re-run
of the pipeline is possible via *Actions → CI → Run workflow*.

## HTTPS

Port 80 only redirects to HTTPS; every site lives on 443. Until the project has a
domain, Traefik serves a **self-signed certificate**
(`traefik/make-selfsigned-cert.sh`), valid for `*.134.60.71.165.nip.io` and the IP.
The connection is encrypted, but browsers warn on every new visit. Two ways around
the warning for the people who work with it regularly: install `traefik/certs/ca.crt`
as a trusted CA on their machine (it is a small private CA created by the script,
limited by X.509 name constraints to this server's names, so trusting it does not
make any other website trusted; keep `ca.key` on the server), or accept the warning.

The certificate is valid for 397 days; how to check and renew it is in
[`docs/server-operations.md`](../docs/server-operations.md#renew-the-https-certificate).

### A real certificate later

Once there is a domain, the overlay `traefik/docker-compose.https.yml` obtains a
Let's Encrypt wildcard certificate with the DNS-01 challenge (Traefik creates a
`_acme-challenge` TXT record; this needs a DNS server that accepts RFC2136 updates with
a TSIG key restricted to `_acme-challenge`, or another lego DNS provider). Steps:
fill `BASE_DOMAIN`, `ACME_EMAIL` and `RFC2136_*` in `traefik/.env`, start with
`docker compose -f compose.yaml -f repo/deploy/traefik/docker-compose.https.yml up -d`
(it begins against the Let's Encrypt staging CA, switch `ACME_CA_SERVER` to production
once that works), then change `GRIPL_HOST` in the stacks' `.env` files. Add HSTS to
`traefik/dynamic/middlewares.yml` at that point, not before. Certificates for
`*.nip.io` names are not an option: Let's Encrypt's limits are shared by everyone using
nip.io.

## Security

What is in place:

* **Only 80/443 are open**; Traefik is the only container with published ports (and
  binds IPv4 only, so the client address stays visible for rate limiting and
  allow-lists). Databases, RAG service and backend are not reachable from outside.
* **Traefik reads the Docker API through a read-only socket proxy**, not the raw socket.
* **Per-environment allow-list** (`ALLOWED_CIDRS`): dev should only be reachable from
  the university network because it holds a copy of prod's users and data.
* **Rate limits per client IP** on `/auth/login` (20/min) and `/auth/register`
  (5/min), see `traefik/dynamic/middlewares.yml`.
* **`/rag/*` is blocked** (403), except `/rag/api/pdf/` (the sandbox's PDF viewer). The RAG
  service has no authentication and runs on the project's own LLM key; the PDF routes only serve
  the corpus's public source documents and match names against existing files (no path input).
* **API docs are off** (`API_DOCS_ENABLED=false`): the backend serves Swagger without a
  login, and auth-service's `/docs`/`/redoc` are blocked.
* Security headers (no sniffing, no framing, referrer policy); logs are rotated
  (10 MB × 5 per container); database images are pinned; MongoDB requires a password.
* Dev has its own token signing key and secrets key, so a dev token is useless on prod.

Known gaps (application level, not solved by this folder):

* **auth-service has no lockout or brute-force protection**; the rate limit only slows
  guessing down. Registration is open to everyone on the internet.
* A registered user with the default role can run analyses with RAG, which uses the
  project's LLM key. Decide whether registration should stay open on prod, and set a
  spending limit on the OpenRouter key either way.
* The access-token cookie (`gripl_token`) is readable by JavaScript, because the app attaches it to its requests; the refresh-token
  cookie (`gripl_refresh`) is `HttpOnly`. Both are `Secure` when the request reached the frontend over HTTPS (Traefik's forwarded protocol).
* Rate limits count per client IP, so many users behind one university NAT address
  share a budget.

## Database migrations

Flyway applies the migrations in `gripl/gripl-backend/src/main/resources/db/migration` when a new backend
starts, on dev and on prod. Going back to the old image does not undo them, which is why the updater takes a
backup first. The pull request check `Migrations` (`.github/workflows/migrations.yml`) enforces the rules:

* an existing `V*.sql` is never edited, renamed or deleted (Flyway stores a checksum of each applied file and the
  backend would not start); add a new migration instead
* a new migration has a higher version than the newest one on the target branch (Flyway does not apply them out
  of order); if two pull requests both add `V17`, the second one has to be renumbered
* statements that can lose data (`DROP TABLE/COLUMN`, `TRUNCATE`, `DELETE FROM`, a column type change, a rename)
  only produce a **warning**. Treat it as the reminder to run the migration on dev against a copy of prod's data
  (`clone-prod-to-dev.sh`) before a release with it is approved.

## Dev as a copy of prod

```bash
# auth-service: users and roles (not the signing key, not the stored OpenRouter keys)
/srv/gripl/prod/auth/repo/deploy/scripts/clone-prod-to-dev.sh
# GRIPL: Postgres; add --with-rag to also copy the knowledge graph
/srv/gripl/bin/clone-prod-to-dev.sh [--with-rag]
```

* Prod is only read. `--with-rag` stops prod's RAG service and Neo4j for roughly a
  minute to get a consistent copy, and needs the same `NEO4J_PASSWORD` in both `.env`
  files.
* Dev deliberately keeps **its own** token signing key and `SECRETS_ENCRYPTION_KEY`.
  With prod's key, a token minted in dev (where developers can edit the database)
  would be accepted by prod.

## Notes and gotchas

* **Memory.** Prod and dev together should idle at roughly 4–6 GB, and RAGulate's limits add up to about 4 GB more. Each container has
  an upper limit (`MEM_*` in `.env`) so one environment cannot starve the other.
* **CORS.** The browser sends an `Origin` header with every write (upload, saving settings, delete), and the
  backend answers 403 with an empty body unless the origin is in `APP_CORS_ALLOWED_ORIGINS` (set from
  `PUBLIC_SCHEME` and `GRIPL_HOST` in the compose file). Symptom when it is wrong: all reads work, every write
  fails with 403 and nothing shows up in the logs. Change the host name of a stack and this follows by itself.
* **Error files.** The GRIPL backend and auth-service write their warnings and errors to `<stack>/logs/<app>-errors-YYYY-MM-DD.log` (30 days kept);
  how to read them is in [`docs/server-operations.md`](../docs/server-operations.md#error-logs). `update-stack.sh` creates the folder, and the
  container runs as root, so it can write to it even if Docker created the folder.
* **Database versions are pinned** (`postgres:15.18`, `neo4j:5.26.30-community`,
  `mongo:7.0.25`). A floating tag such as `postgres:15` would make the updater upgrade
  and restart a database whenever the registry publishes a new patch release. Bump the
  pin deliberately, preferably in dev first.
* **Looking into a database:** nothing is published, so use
  `docker compose exec gripl-postgres psql -U postgres gripl_db` as the stack user.
* **VPN and Docker subnets (your laptop, not the server).** Some university VPN clients
  claim `172.17.0.0/16` and `172.20.0.0/16`, which are Docker's default bridge ranges;
  containers on those subnets become unreachable from the host while the VPN is up. If
  that bites, give Docker other ranges (`default-address-pools` in
  `/etc/docker/daemon.json`).
* The older root-level `docker-compose.prod.yml`, `docker-compose.traefik.yml` and
  `docker-compose.watchtower.yml` belong to the previous deployment approach (images
  from another Docker Hub account, Traefik talking to a Windows Docker daemon) and are
  superseded by this folder.
