# GitHub guidelines (draft, edit together)

## Rules
1. `main` is protected. Nobody pushes to it directly.
2. One task = one branch = one pull request (PR).
3. Commit small and often, with clear messages.
4. Every PR gets at least one review before merging.
5. **Always pull the latest `main` before you start a new branch, and again before you open your PR.** Most merge conflicts come from working on an old copy.

Stuck on anything (Git, a conflict, a bug)? Ask in the team chat. Anyone can help, and asking early is always better than being stuck alone.

## Branch names: `area/short-task-name`
| Area | Use for | Example |
|---|---|---|
| `fe/` | frontend work | `fe/skills-page`, `fe/application-form` |
| `be/` | backend work | `be/applications-api`, `be/dashboard-endpoint` |
| `db/` | schema, seed data | `db/schema-v1` |
| `docs/` | docs, slides, README | `docs/api-contract` |
| `chore/` | setup, config, tooling | `chore/eslint-config` |
| `fix/` | bug fixes | `fix/search-empty-result` |

Use lowercase and hyphens. Keep names short. Never create a branch called just `fe` or `be`.

## Jira ticket key
Every task has a Jira ticket (for example `CDK-32`). Add its key to the **branch name**, a **commit message**, or the **PR title**, so Jira links the work to the right ticket. You do not need all three: one is enough.
- Branch: `fe/CDK-32-authentication`
- Commit: `feat(fe): add registration form (CDK-32)`
- PR title: `feat(fe): add register and login forms (CDK-32)`

Put the key at the end, so the message still starts with `type(scope):`. We squash and merge, so the PR title becomes the commit on `main`: the PR title is the best place for it.

## Commit messages (Conventional Commits)
Format: `type(scope): short description`

- **type:** `feat` (new feature), `fix` (bug fix), `docs`, `chore` (setup, config), `refactor`, `test`, `style` (formatting only)
- **scope:** `fe`, `be`, or `db` (optional but recommended)
- **description:** lowercase, imperative, no full stop

Examples:
- `feat(fe): add status filter to applications list`
- `fix(be): return 404 when application does not exist`
- `docs: add api contract`
- `chore(be): add eslint config`

## Daily flow
```
git checkout main
git pull                                  # get the latest main
git checkout -b fe/CDK-12-skills-page     # new branch from the latest main

# work, then:
git add .
git commit -m "feat(fe): add skills page form"
git push -u origin fe/CDK-12-skills-page
```
Then open a PR on GitHub. The PR's **base branch is `main`**, and its compare branch is yours.

## What "latest" means
Latest `main`: the shared branch on GitHub that everyone merges into.
- Before starting a task: `git checkout main`, then `git pull`, then create your branch.
- While working (if the task takes more than a day, or teammates merged something): bring the new `main` into your branch:
```
git checkout main
git pull
git checkout fe/skills-page
git merge main
```
- Before opening the PR: do this once more, then run the app to check that it still works.

## Merging a PR: "Squash and merge"
Squash means all your small commits on the branch are combined into one single commit on `main`. Your branch might have 8 commits like "wip", "fix typo", "try again". After squashing, `main` shows one clean commit with the PR title. Use the PR title in the same style as commit messages (`feat(fe): add skills page (CDK-12)`).

## Branches after merging
Delete the branch on GitHub after merging, to keep the branch list clean. Nothing is lost:
- The PR page keeps every commit, comment and diff forever.
- GitHub shows a **Restore branch** button on the merged PR if you ever need it back.
- The code itself is already in `main` through the squash commit.

## Merge conflicts
Open the file (VS Code shows Accept Current / Incoming / Both), choose the right result, then `git add .` and `git commit`. If stuck, ask the team.

## Do not
- Do not `git push --force` on shared branches.
- Do not commit `.env`, `node_modules`, or passwords and keys.
- Do not open huge PRs. Aim for less than a day of work each.

## Pull requests
- Title: same style as commit messages, with the Jira key at the end, e.g. `feat(fe): add skills page (CDK-12)`.
- Description: what changed, how to test it, and a screenshot if it is UI.
- The author fixes review comments. The reviewer re-checks and approves.

## Review checklist
- Does it run (frontend and backend)?
- Does it match `docs/api.md`?
- No stray `console.log`, secrets, or commented-out code?
- Names and folders follow the agreed structure?
