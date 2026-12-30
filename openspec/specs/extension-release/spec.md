# extension-release Specification

## Purpose

Lets anyone install the extension from a downloaded file, without cloning the repository or building it.

## Requirements

### Requirement: A version tag publishes a release
When a tag `v<version>` is pushed, the system SHALL publish a GitHub Release for that tag, with the packaged extension attached as `learn-se-harness.vsix`.

#### Scenario: Correct tag
- **WHEN** the version in `package.json` is `0.1.0`, the tests pass and the tag `v0.1.0` is pushed
- **THEN** the release `v0.1.0` exists and has `learn-se-harness.vsix`
- **AND** the extension installed from that file has version `0.1.0`

#### Scenario: No tag
- **WHEN** a commit is pushed to `main` or a pull request is updated
- **THEN** no release is created or changed

### Requirement: Only a checked version is published
The system MUST NOT publish a release if the free tests fail, a language is skipped, packaging fails, or the tag does not match the version in `package.json`.

#### Scenario: A test fails
- **WHEN** a version tag is pushed and a test fails
- **THEN** the workflow fails and no release is created

#### Scenario: The tag does not match
- **WHEN** the tag `v0.2.0` is pushed and the version in `package.json` is `0.1.0`
- **THEN** the workflow fails with a message that shows both versions, and no release is created

### Requirement: A published version is not replaced
The system MUST NOT change the file of a release that already exists.

#### Scenario: The workflow runs again
- **WHEN** the workflow runs again for a tag that already has a release
- **THEN** it fails, and the release keeps its file

### Requirement: A fixed link downloads the latest version
The system SHALL offer one link that does not change between versions and downloads the latest release, without an account.

#### Scenario: Download without signing in
- **WHEN** the repository is public and someone who is not signed in to GitHub opens the link
- **THEN** `learn-se-harness.vsix` of the latest release downloads

### Requirement: The README explains how to install the download
`README.md` SHALL explain how to download, install and update the extension without cloning the repository or running a build.

#### Scenario: A new user
- **WHEN** a user with VS Code follows "Install it in VS Code"
- **THEN** the extension is installed with no `git` or `npm` command for the extension itself
