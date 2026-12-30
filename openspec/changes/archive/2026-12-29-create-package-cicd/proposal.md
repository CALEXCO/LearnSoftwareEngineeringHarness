# Proposal

## Why

To install the extension today, you must clone the repository and build it with Node.js. CI already builds `learn-se-harness.vsix` on every pull request, but throws it away.

## What Changes

- Pushing a version tag such as `v0.1.0` tests, packages and publishes a GitHub Release with `learn-se-harness.vsix`.
- One fixed link always downloads the latest version:
  `https://github.com/CALEXCO/LearnSoftwareEngineeringHarness/releases/latest/download/learn-se-harness.vsix`
- `README.md`: "Install it in VS Code" starts from that download. Building from source moves to "Develop it", next to how to publish a version.
- **The owner makes the repository public**, by hand, before the first release. While it is private, only collaborators can download.

Out of scope: the VS Code Marketplace, automatic updates, and images in the README of the installed extension.

## Capabilities

### New Capabilities

- `extension-release`: how a version of the extension is published, and how users download it.

### Modified Capabilities

None.

## Impact

- `.github/workflows/ci.yml`: runs on version tags too, and has a new job that publishes.
- `scripts/package.mjs`: only a comment that says the repository is private.
- `README.md`, and the version in `package.json` and `package-lock.json`.
- No new dependencies, no secrets and no change in the extension's code.
