# Repository Agent Guidelines

This file applies to **all** AI agents and models operating in this repository (Antigravity / agy, Claude Code, Codex, Gemini, etc.).

## Git Flow Workflow (Mandatory)

This repository enforces **Git Flow**. Every agent MUST follow these branch and commit rules without exception.

### Branch Structure

- **`master`** — Production / release branch only.
  - **NEVER** commit directly to `master`.
  - **NEVER** push direct commits to `master`.
  - Updated **only** by merging `release/*` or `hotfix/*` branches (`git merge --no-ff`) and tagging releases (`vX.Y.Z`).
- **`develop`** — Main integration branch for upcoming releases.
  - **NEVER** commit directly to `develop`.
  - Updated **only** by merging `feature/*`, `release/*`, or `hotfix/*` branches (`git merge --no-ff`).
- **`feature/<short-kebab-name>`** — Branched from `develop` for all new features, enhancements, refactors, docs, and non-urgent bug fixes.
  - Merge back into `develop` with `--no-ff` when complete, then delete the feature branch.
- **`release/<version>`** — Branched from `develop` when preparing a release (e.g. `release/1.2.0`).
  - Only release prep, version bumps, and release bug fixes are allowed.
  - Merge into **both** `master` (tag `v<version>`) and `develop` with `--no-ff`, then delete the release branch.
- **`hotfix/<short-kebab-name>`** — Branched from `master` for urgent production fixes.
  - Merge into **both** `master` (tag `v<version>`) and `develop` with `--no-ff`, then delete the hotfix branch.

### Agent Pre-Commit & Pre-Push Checklist

1. **Check current branch** (`git branch --show-current`) before staging or committing.
2. If you are on `master` or `develop`, **stop and create/switch to** an appropriate `feature/*` (from `develop`) or `hotfix/*` (from `master`) branch first.
3. **Commit format**: Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `style:`).
4. **Never force-push** `master` or `develop` unless explicitly instructed by the user.
5. **Never commit** temporary/local artifacts (e.g. `tmp-chrome-*`, local logs, `.env`).
6. When asked to "commit and push" completed feature work, commit on `feature/<name>`, merge into `develop` with `--no-ff`, and push `develop` (and delete the merged local `feature/<name>` branch, or push `feature/<name>` if a PR is requested).
