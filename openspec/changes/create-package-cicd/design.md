# Design

## Context

- `.github/workflows/ci.yml` has one job, `test`. It installs every language, runs `npm test`, fails if a language was skipped, and runs `npm run package`.
- `package.json` has version `0.0.1`. There are no tags or releases.
- `package.json` is the only source of the version: `scripts/package.mjs` copies it into the `.vsix`.

## Goals / Non-Goals

**Goals:**
- Publish exactly the file that was built in the run that passed the tests.
- Give write permission only to the step that publishes.

**Non-Goals:**
- Pre-releases such as `v0.1.0-beta`.
- Changing the version or creating the tag automatically.

## Decisions

- **Extend `ci.yml`, no second workflow.** Add `tags: ['v*']` to `on.push`, and a job `release` with `needs: test` and `if: github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')`. The checks are written once.
- **Check the tag first.** On a tag, the first step after `checkout` in `test` compares it with `v` + the version in `package.json`. A wrong tag fails in seconds, not after the tests.
- **Pass the file between jobs.** On a tag, `test` uploads `learn-se-harness.vsix` with `actions/upload-artifact@v7` (`if-no-files-found: error`, `retention-days: 1`). `release` gets it with `actions/download-artifact@v8`. It is not built twice.
- **Separate job for permissions.** Only `release` has `contents: write`. `test` runs npm packages and exercise code, so it stays with `contents: read`.
- **Publish with `gh`, no third-party action.** It is already on the runner and uses the automatic `github.token`:
  `gh release create "$GITHUB_REF_NAME" learn-se-harness.vsix --repo "$GITHUB_REPOSITORY" --verify-tag --generate-notes`
  It fails if the release exists, so nothing is replaced.
- **File name without the version.** This keeps the `releases/latest/download/` link fixed.
- **First version `0.1.0`.** `0.0.1` is already installed from local builds, and the two would look the same.
- **Keep the publisher `local`.** VS Code stores courses and progress under `publisher.name`. Changing it makes existing courses disappear from the extension.

## Risks / Trade-offs

- [Making the repository public shows all its history, including the owner's personal email in the commits] → The owner reviews it first (task 3.1). A quick search for common API key formats found none.
- [There is no `LICENSE`, so others have no permission to reuse the code] → The owner decides in task 3.1. It does not block the download.
- [The publisher `local` gets harder to change once there are users] → The owner confirms it in task 3.1, before the first release.
- [`prompts/` and `media/` are not in git yet, and packaging needs them] → Merge the pending work before the tag (task 3.2).
- [VS Code does not update an extension installed from a file] → The README says how to update.
- [A release has a bug] → Publish a higher version. For something serious, also delete the release, and the link goes back to the previous one.
