# Deploy to prod

Prod never builds anything. It runs an image that was already built and tested on dev: **promoting** a version only points the
tag `:prod` at the existing `:X.Y.Z` images. So what you tested on dev is byte for byte what runs on prod.

## Put a version on prod

Only after the version has been tested on dev and approved.

1. Check on GitHub (**Releases**) that the newest release is the version you approved, and that nobody merged anything
   into `dev` after it that you do not want in prod.
2. Open a pull request **`dev` -> `main`**, titled `chore: promote dev to main`.
3. Merge it with **Create a merge commit** (not squash).
4. The `Promote` workflow starts on `main`. It
   - finds the newest release tag in `main`'s history (the version),
   - stops with an error if there is a `fix:`/`feat:` commit newer than that tag without a release (the release build on dev is still running;
     wait for it and re-run the workflow),
   - checks that all three images `:X.Y.Z` exist,
   - points `:prod` at them (no rebuild),
   - marks that GitHub Release as the normal, **Latest** release, and clears the pre-release flag of every older version,
   - warns if there are commits after the tag that are **not** in the images (`chore:`, `docs:`, non-conventional ones).
5. The prod timers on the server pull `:prod` at the next scheduled run (nightly at 03:00) and restart what changed, after taking a
   backup. To have the version live right away, run the updater by hand ([server-operations.md](server-operations.md), "Update now, by hand").

Implemented in: `.github/workflows/promote.yml`. auth-service and RAGulate are promoted the same way from their own repositories
([auth-service `releases.md`](https://github.com/DBIS-Legal-LLMs/auth-service/blob/dev/docs/releases.md), [RAGulate `develop-and-release.md`](https://github.com/DBIS-Legal-LLMs/RAGulate_v2/blob/main/docs/develop-and-release.md)).

## Check that prod got the version

```bash
gh run list --workflow Promote --limit 2
```

The newest run must be successful; its summary says "Prod now runs vX.Y.Z". To compare the images yourself (replace `X.Y.Z`),
the digest under `Manifests:` of `:prod` must equal the `Digest:` of `:X.Y.Z`:

```bash
for i in gripl-frontend gripl-backend gripl-rag; do docker buildx imagetools inspect ghcr.io/dbis-legal-llms/$i:prod | grep -E '@sha256'; docker buildx imagetools inspect ghcr.io/dbis-legal-llms/$i:X.Y.Z | grep -E '^Digest'; done
```

(`:prod` is a one-entry index that wraps the image, so its own `Digest:` differs; ignore it.) In the app, the sidebar footer
on prod shows `prod-vX.Y.Z`.

## Promote a specific version (not the newest)

Use this to put an older version on prod (a rollback), or a version that is not the newest release. GitHub -> Actions -> **Promote** ->
*Run workflow*, branch `main`, enter the version, e.g. `1.5.0`. It points `:prod` at that version's images without a rebuild, marks that
release **Latest**, and clears the pre-release flag of every *older* release; newer releases stay pre-releases. The commit warning in
the run is expected. The prod timers pull `:prod` at the nightly run (03:00); to have it live at once, run the updater by hand
([server-operations.md](server-operations.md), "Update now, by hand").

Two things to know before choosing a version:

- **Prod's compose definition follows `main`, not the version.** The updater takes the stack's compose file from the `main` branch and the
  images from `:prod`. A version newer than what `main` last received may need settings that `main`'s compose file does not have yet; this
  is what broke saving the OpenRouter key on prod on 2026-11-18 ([troubleshooting.md](troubleshooting.md)). So for such a version, first
  merge `dev` into `main` as described above, then run the workflow with the version you want. The merge itself runs `Promote` for the newest
  release (or fails and changes nothing if a release is still being built), so until your manual run finishes `:prod` points at that newest
  release; if the nightly run falls in between, prod takes it. Start the manual run right after the merge.
- **Migrations only go forward.** Flyway applies the migrations up to the promoted version; later ones are applied when a newer version is
  promoted. Going back to a version older than a migration that already ran is a rollback, see below.

## Roll prod back

Two ways, use the first one if the schema did not change.

**A. Promote an older version (no server access needed).** Run the workflow with that version, see
[Promote a specific version](#promote-a-specific-version-not-the-newest).

**B. Pin a version on the server.** In `/srv/gripl/prod/gripl/.env` set `IMAGE_TAG=1.3.0` (the file ships with
`IMAGE_TAG=prod`), then:

```bash
cd /srv/gripl/prod/gripl && docker compose up -d
```

Set it back to `prod` to follow promotions again. The same works for `/srv/gripl/prod/auth`.

**If the bad version applied a database migration**, the old image will not fix it (migrations are not undone, and Flyway in the old
backend may refuse a database that is ahead of it). Restore the backup the updater took just before that update
([server-operations.md](server-operations.md), "Restore a backup"), then roll back.
