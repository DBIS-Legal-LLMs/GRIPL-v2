# Rebuild the server

What to do if the virtual machine is lost or has to be replaced. The installation itself is not repeated here: it is the **One-time setup**
in [`deploy/README.md`](../deploy/README.md), the same steps that created the server.

## What is lost with the machine

| Data | Where | If it is not restored |
|---|---|---|
| GRIPL data (datasets, test cases, process models, settings) | Postgres volume | users' work is gone |
| Accounts, roles, stored OpenRouter keys | MongoDB volume | everybody has to register again |
| Knowledge graph | Neo4j and RAG volumes | ingest again, which costs OpenRouter credit |
| RAGulate: chats and folders, its knowledge graph | MongoDB, Neo4j and RAG volumes of `prod/ragulate` | the users' chats are gone; the graph has to be restored or ingested again ([RAGulate server-backup.md](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/server-backup.md), [corpus-restore.md](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/corpus-restore.md)) |
| `.env` and `rag.env` of every stack (including `prod/ragulate`) | `/srv/gripl/<env>/<stack>/` | without `SECRETS_ENCRYPTION_KEY` the stored OpenRouter keys are unreadable; the database passwords must match the restored volumes |
| `/srv/gripl/traefik/certs/` | next to the proxy | new CA: everybody has to install the new `ca.crt` |

The automatic backups under `/srv/gripl/backups/` are on the same machine and are lost with it. Whatever should survive has to be copied to
another place beforehand ([server-operations.md](server-operations.md), *Backups*; secrets: [handover.md](handover.md)). Keep copies of the
dumps, of every `.env`/`rag.env` and of `traefik/certs/`.

## Rebuild

1. Ask the university's server administrators for a new Ubuntu VM with the same network access. If the IP address changes, all host names
   change with it (`<ip>.nip.io`): set the new `GRIPL_HOST` and base domain in the `.env` files. The old CA only accepts the old names (name
   constraints), so delete `traefik/certs/` and run the certificate script again; everybody has to install the new `ca.crt`.
2. Do the **One-time setup** in [`deploy/README.md`](../deploy/README.md) up to and including the `init-stack.sh` calls and the certificate. If you
   have the old `traefik/certs/` folder and the names are the same, put it back instead of running the certificate script, so installed CAs stay valid.
3. Put the saved `.env` and `rag.env` files into the stack folders instead of filling in the examples. The RAGulate stack
   (`prod/ragulate`) is created and started as in [RAGulate server-install.md](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/server-install.md); it needs `AUTH_EXPOSE=true` in the prod auth stack.
4. Restore the data **before** the applications start. Start only the databases, restore into them with the commands of
   [server-operations.md](server-operations.md#restore-a-backup) (RAGulate: [its server-backup.md](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/server-backup.md)), then start everything:

   ```bash
   cd /srv/gripl/<env>/auth  && docker compose up -d --wait auth-mongo
   cd /srv/gripl/<env>/gripl && docker compose up -d --wait gripl-postgres
   # restore here, then in each of the two folders:
   docker compose up -d --wait
   ```

   Start `traefik` first, as in the setup. The first-start chores of the setup (registering GRIPL in auth-service, creating a superuser,
   ingesting the knowledge base) are only needed for what was **not** restored.
5. Re-enable the update timers from the setup, and the 03:00 run of prod ([server-operations.md](server-operations.md#update-once-a-night-prod); RAGulate's timer: its server-install.md).
6. Check: log in on prod and dev, open an old dataset, and run `docker compose ps` in every stack.

## The IP address changed (same machine)

This happened after a power outage on 2026-12-10: the VM came back with another IP address (`134.60.71.167` to `134.60.71.165`). The
containers and data are fine, only the names change, because every host name is `<name>.<ip>.nip.io`. Ask the university's server
administrators for a fixed address first; if it is the old one again, nothing below is needed.

1. Back up first (see [server-operations.md](server-operations.md), "Make a backup of one system by hand") and keep a copy of the `.env` files.
2. Issue a new CA and certificate next to the live ones. The old CA only accepts the old names, so it cannot be reused. Use the script of a
   current checkout (the `repo/` folder of `/srv/gripl/traefik` is not updated by the timers and may predate the name constraints; check with
   `grep -c nameConstraints <script>`, it must print `1`):

   ```bash
   cd /srv/gripl/traefik && <current checkout>/deploy/traefik/make-selfsigned-cert.sh <new-ip>.nip.io <new-ip> certs-new
   ```

3. Swap the folders and recreate Traefik (it mounts `./certs`): `mv certs certs.old && mv certs-new certs && docker compose up -d --force-recreate traefik`.
4. In each stack's `.env` change `GRIPL_HOST` / `AUTH_HOST` to the new base (everything else is derived from them), then run `docker compose up -d`
   in the four stacks. Containers whose labels or CORS origin changed are recreated, the databases are not touched. RAGulate (`prod/ragulate`) needs the
   same change of `RAGULATE_HOST`, and **a new frontend image**: its public address is compiled in at build time (the repository variable
   `RAGULATE_PUBLIC_URL` of `RAGulate_v2`, see [RAGulate server-install.md](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/server-install.md), "Images and promotion").
5. Check from the server: `curl --cacert /srv/gripl/traefik/certs/ca.crt https://gripl.<new-ip>.nip.io/` answers (a `307` to the login page).
6. Give everybody the new `certs/ca.crt`. They must **delete the old "GRIPL server CA" first** (browser and OS store): both CAs have the same name,
   and a browser that still trusts the old one fails with `SEC_ERROR_CERT_NOT_IN_NAME_SPACE` (Firefox) or a name-constraint error. Bookmarks and the
   frontend configuration of anyone who uses the API change to the new names.

## Start over on the same machine

This deletes every database of this server, so take the backups first:

```bash
for s in prod/gripl dev/gripl prod/auth dev/auth prod/ragulate traefik; do (cd /srv/gripl/$s && docker compose down -v); done
```

`-v` removes the volumes; without it the data survives. Then continue with step 2 (the stack folders and their `.env` files stay).
