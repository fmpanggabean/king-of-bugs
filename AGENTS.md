# Repository Agent Guidelines

This file applies to **all** AI agents and models operating in this repository (Antigravity / agy, Claude Code, Codex, Gemini, etc.).

## Git Flow Workflow (Mandatory)

This repository enforces **Git Flow**. Every agent MUST follow these branch and commit rules without exception.

### Branch Structure

- **`master`** — Production / release branch only (**locked on GitHub: PR merge only, no direct push, no force-push**).
  - **NEVER** commit directly to `master`.
  - **NEVER** push directly to `master`.
  - Updated **only** via Pull Request from `release/*` or `hotfix/*` (`gh pr merge --merge`) and tagged (`vX.Y.Z`).
- **`develop`** — Main integration branch for upcoming releases (**locked on GitHub: PR merge only, no direct push, no force-push**).
  - **NEVER** commit or push directly to `develop`.
  - Updated **only** via Pull Request from `feature/*`, `chore/*`, `release/*`, or `hotfix/*`.
- **`feature/<short-kebab-name>` / `chore/<short-kebab-name>`** — Branched from `develop` for all new features, enhancements, refactors, docs, chores, and non-urgent bug fixes.
  - Push the branch, open a PR targeting `develop`, merge via PR (`gh pr merge --merge --delete-branch`), then sync local `develop`.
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
6. When asked to "commit and push" completed work, commit on `feature/<name>` or `chore/<name>`, push that branch, and open/merge a Pull Request into `develop` (`gh pr create --base develop` / `gh pr merge --merge --delete-branch`). Never push directly to `develop` or `master`.
