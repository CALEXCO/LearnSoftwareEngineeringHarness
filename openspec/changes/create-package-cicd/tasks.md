# Tasks

## 1. Workflow

- [x] 1.1 In `ci.yml`, add the tag trigger and the step that compares the tag with `package.json`. Verify by running the step's script locally: `v` + the current version passes, and `v9.9.9` fails and shows both versions.
- [x] 1.2 In the `test` job, upload the `.vsix` after packaging, only on a version tag. Verify that the step has the options in `design.md`.
- [x] 1.3 Add the `release` job as in `design.md`. Verify that only this job has `contents: write`, and that `actionlint` reports no errors in `ci.yml`.

## 2. Documentation

- [x] 2.1 In `README.md`, rewrite "Install it in VS Code": download from the fixed link, install, and update by downloading again. Remove Node.js from step 1, because "What each topic needs" already lists it. Verify that the section has no `git` or `npm` command for the extension itself.
- [x] 2.2 In "Develop it", add how to build and install from source (Node.js 22 or later). Verify that `npm install` and `npm run package` create the `.vsix`.
- [x] 2.3 In "Develop it", add how to publish: `npm version <version> --no-git-tag-version`, merge to `main`, then tag that commit and push the tag. Verify that the steps match `ci.yml`, and that the links in "Contents" work.
- [x] 2.4 In `scripts/package.mjs`, correct the comment that says the repository is private. Verify that `npm test` and `npm run package` pass.

## 3. First release

- [ ] 3.1 **Owner:** review the history, the license and the publisher (see Risks in `design.md`), then make the repository public. Verify that its page opens in a private browser window.
- [ ] 3.2 Set the version to `0.1.0` and, with the owner's approval, merge all the pending work to `main`. Verify that CI passes on the pull request and on `main`, with `release` skipped.
- [ ] 3.3 With the owner's approval, push the tag `v0.1.0` on that commit of `main`. Verify that the release has `learn-se-harness.vsix`.
- [ ] 3.4 Download the file from the fixed link without signing in, and install it in VS Code. Verify that the version is `0.1.0` and the **Learn** panel opens.
- [ ] 3.5 Run the `release` job of that tag again. Verify that it fails and that the release keeps its file.
