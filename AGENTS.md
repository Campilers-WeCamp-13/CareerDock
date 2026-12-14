# CareerDock Agent Guidelines

Shared rules for AI coding agents working in this repository.

## General repository rules
- Follow [GitHub guidelines](docs/github-guidelines.md): never push directly to `main`, use `area/short-task-name` branches, Conventional Commits, and include the Jira ticket key (`CDK-xx`) in the branch name, commit message, or PR title.
- Never commit `.env` files, database passwords, JWT secrets, or real credentials. Keep `.env.example` placeholder-only.
- Keep API, Swagger, and schema docs in sync: whenever API endpoints, request/response payloads, error codes/statuses, or DB tables change, update [docs/openapi.yaml](docs/openapi.yaml) (served by Swagger at `/api/docs`), [docs/api.md](docs/api.md), and [docs/erd-and-schema.md](docs/erd-and-schema.md) in the same PR.

## Scope-specific rules
- **Backend (`backend/`):** Whenever you read, modify, or create files under `backend/`, you **must** read and follow [backend/AGENTS.md](backend/AGENTS.md) as well as [docs/testing-guidelines.md](docs/testing-guidelines.md) and [docs/migration-guidelines.md](docs/migration-guidelines.md).
- **Frontend (`frontend/`):** No agent rule set is configured for `frontend/` yet; follow existing code patterns and `frontend/eslint.config.js` when asked to touch frontend files.
