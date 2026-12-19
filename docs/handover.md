# Take over the system

What the person who runs GRIPL, auth-service and the server needs to own. Everything here is a checklist of **access and
secrets**; how to do things is in the other pages ([README.md](README.md)). The server also runs **RAGulate**; its own handover
page is [RAGulate `docs/handover.md`](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/handover.md) (its access and secrets, the
OpenRouter key it uses, what is not automated there). Read both: the server, Traefik, the updater, backups, the certificate and the accounts
are shared and described here.

## What there is to run

| Project | Repository | Stacks on the server | Documentation |
|---|---|---|---|
| GRIPL | `GRIPL-v2` | `dev/gripl`, `prod/gripl` | this folder, [deploy/README.md](../deploy/README.md) |
| auth-service | `auth-service` | `dev/auth`, `prod/auth` | [auth-service `docs/`](https://github.com/DBIS-Legal-LLMs/auth-service/tree/dev/docs) |
| RAGulate | `RAGulate_v2` | `prod/ragulate` (no dev stack) | [RAGulate `docs/`](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/tree/main/docs) |
| shared server | `GRIPL-v2` (`deploy/`) | `traefik` | [server-operations.md](server-operations.md), [rebuild-server.md](rebuild-server.md) |

Rules that hold for all repositories: work in a branch and merge by pull request, squash-merge into `dev`, promote with a merge commit
`dev` -> `main` ([develop-and-release.md](develop-and-release.md), [deploy-to-prod.md](deploy-to-prod.md)); never push to `dev` or `main` directly.

## Access

| What | Why you need it | Check |
|---|---|---|
| Account on the GitHub organisation `DBIS-Legal-LLMs`, **admin** on `GRIPL-v2`, `auth-service`, `RAGulate_v2` | merge pull requests, run workflows, create releases, change branch rules | open *Settings* of each repository |
| Write access to the container registry packages (`gripl-frontend`, `gripl-backend`, `gripl-rag`, `auth-service`, `ragulate-frontend`, `ragulate-backend`, `ragulate-rag`) | CI publishes the images, the server pulls them | GitHub -> organisation -> *Packages* |
| SSH account on the server, in the groups `docker` and `project-gripl`, with `sudo` | everything in [server-operations.md](server-operations.md) | `ssh <user>@<server>`, then `id` and `sudo -l` |
| VPN or university network | SSH to the server needs it; dev and RAGulate accept only these networks, prod accepts whatever `ALLOWED_CIDRS` in its `.env` says ([deploy/README.md](../deploy/README.md)) | log in over SSH, open the dev address |
| A superuser account in auth-service | change roles ([users-and-roles.md](users-and-roles.md)) | log in, then `scripts/admin_user.py show <user>` |

Remove accounts of people who leave: server user, GitHub organisation, superuser flag.

## Secrets

Each stack keeps its secrets in files next to its compose file. They are never committed to Git.

| File | Holds |
|---|---|
| `/srv/gripl/<env>/auth/.env` | `SECRETS_ENCRYPTION_KEY`, MongoDB root password |
| `/srv/gripl/<env>/gripl/.env` | Postgres and Neo4j passwords, host name, allowed networks |
| `/srv/gripl/<env>/gripl/rag.env` | the project's OpenRouter key and models for the knowledge graph (`LLM_API_KEY`, `EMBEDDING_API_KEY`) |
| `/srv/gripl/prod/ragulate/.env`, `rag.env` | RAGulate's MongoDB and Neo4j passwords and its own OpenRouter key ([RAGulate handover](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/handover.md)) |
| `/srv/gripl/traefik/` | the proxy's own configuration and the certificate authority (`certs/ca.key` must stay on the server) |

`<env>` is `dev` and `prod`, and every environment has **its own** values (the OpenRouter key of `rag.env` is billed to the project: set a credit limit at OpenRouter). Two of them need care:

- `SECRETS_ENCRYPTION_KEY` encrypts the stored OpenRouter keys. If it is lost or replaced, every stored key becomes unreadable and each user has to enter theirs again.
- The database passwords must stay the same as the ones the volumes were created with ([troubleshooting.md](troubleshooting.md)).

Keep a copy of these files in a place the successor can reach and nobody else can, and update it whenever a value changes.

## Documents that are not in the repository

The setup of the server itself (how it was installed, firewall, users, Traefik) and the original rollout plan were written outside
the repository, since they contain addresses and credentials. They have to be handed over together with the secrets.

## Check that the handover worked

The successor should be able to do each of these alone, with the page named:

1. Release a change and put it on prod ([develop-and-release.md](develop-and-release.md), [deploy-to-prod.md](deploy-to-prod.md)).
2. Roll prod back ([deploy-to-prod.md](deploy-to-prod.md)).
3. Restore a backup ([server-operations.md](server-operations.md)); practise it on dev.
4. Change a user's role ([users-and-roles.md](users-and-roles.md)).
5. Renew the HTTPS certificate ([server-operations.md](server-operations.md#renew-the-https-certificate)); the next date is in that section.
6. Say what a rebuild of the server needs, and where the off-server copies are ([rebuild-server.md](rebuild-server.md)).
7. Find the cause of a failed analysis or evaluation from the message the user saw ([backend-errors.md](backend-errors.md), "Error logs" in [server-operations.md](server-operations.md)).
