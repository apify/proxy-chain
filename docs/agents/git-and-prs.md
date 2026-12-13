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

- See [`RELEASING.md`](../../RELEASING.md) for the current release process. Stable releases are dispatched manually, while every push to `master` publishes a beta release.
- Do not bump the `version` in `package.json` or edit `CHANGELOG.md` in a PR. Versions and changelog entries are generated from conventional commits, and the squashed PR title determines the release bump.
- The package is published and widely depended on. Adding to `src/index.ts` is cheap, changing or removing from it is a major version.

## CI

- [`.github/workflows/check.yaml`](../../.github/workflows/check.yaml) runs lint, type-check and the Bun jobs on Node 26, unit tests on Node 20, 22, 24 and 26, and e2e tests on Node 20, 24 and 26.
- `[skip ci]` in the head commit message skips every job.

## Reviews

- Review in two passes, high level first, then details.
- Prefix comments with `important`, `suggestion` or `nit`.
