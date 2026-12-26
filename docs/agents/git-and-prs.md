# Git and PRs

## Branch naming

- Lowercase and DNS-friendly, a `prefix/` is allowed.
- Prefer `feat/`, `fix/` or `chore/`.

## Commits and PR titles

- Use Conventional Commits with an optional scope `fix(forward): destroy outbound socket when client disconnects early`.
- The PR title becomes the final commit.
- The target branch is `master`.

## Pull requests

- Explain what, why and how. Keep it concise. Mention risks when relevant.
- Keep PRs small. Split large work into stacked PRs when there is a clear logical separation.
- Link the related issue or resource.
- This is a public repository. Keep internal Apify references, infrastructure details and customer names out of code, comments, commit messages and PR descriptions.

## Releases

- See [`RELEASING.md`](../../RELEASING.md) for the full release process (`release.yaml` runs on pushes to `master` and manual dispatch).
- Do not bump `version` in `package.json` or edit `CHANGELOG.md` in a PR: versions are derived from Conventional Commits, and the PR title decides the release.
- The package is published and widely depended on. Adding to `src/index.ts` is cheap, changing or removing from it is a major version.

## CI

- [`.github/workflows/check.yaml`](../../.github/workflows/check.yaml) runs lint and type-check on Node 26, unit tests on Node 20, 22, 24 and 26, e2e on Node 20, 24 and 26, and the Bun jobs.
- `[skip ci]` in the head commit message skips every job.

## Reviews

- Review in two passes, high level first, then details.
- Prefix comments with `important`, `suggestion` or `nit`.
