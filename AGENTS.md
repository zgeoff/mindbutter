# Agent Guidelines

This repo is mindbutter, a tool that remembers the decisions its owner makes and gets them to the coding agents that need them. Read [the docs index](docs/README.md) to see what is documented. Hand back a pull request into `main` with green CI.

## Vision

Aim every design, build and review decision at these goals:

- An agent never asks the owner about a decision the owner has already made, and never acts against one without saying so.
- The owner's decisions reach every agent that needs them, in any session, repo or tool, without the agent having to know to look.
- A record keeps what the owner chose, why the owner chose it, and what the owner turned down.
- The owner can open the store at any time and ask an agent what the store holds and why. Every record leads back to the moment the owner made its decision.
- Records will sometimes be wrong. Fixing one is cheap and keeps its history. Auditing is routine work that runs outside mindbutter.
- An agent can pick up work in a fresh session with nothing lost, because a handoff carries the state of the work, and mindbutter carries the owner's decisions.

## Required reading

The rules a task needs are not repeated here. Load the skill for the work before starting it. The shared skills come from your agent's own install. This repo's project skills are in `.agents/skills/`, and `.claude/skills` links to that folder.

| Skill           | Load before                                                                 |
| --------------- | --------------------------------------------------------------------------- |
| `code-style`    | writing, reviewing, or renaming any TypeScript                              |
| `testing`       | designing, writing, or reviewing tests                                      |
| `docs-writing`  | writing or editing any committed prose: `docs/`, READMEs, this file, skills |
| `ci-design`     | adding, changing, or reviewing a workflow, a job or a step                  |
| `skill-writing` | writing or editing a skill                                                  |
| `cold-read`     | checking a skill you wrote or changed, before its PR                        |
| `deslop`        | editing the prose of a skill you wrote or changed, before its PR            |

Change a shared skill in [zgeoff/skills](https://github.com/zgeoff/skills), never here. Put a rule of this repo's own about code, tests, docs or CI in a `project-<name>` skill beside the shared skill on that topic. Before you write a design or a decision record, load the `design-docs` skill.

When you write or edit a skill of this repo's own, such as a project skill:

1. Load the `skill-writing`, `cold-read` and `deslop` skills.
2. Do every step in the "Check it" section of the `skill-writing` skill. In its last step, tick the Deslop and Cold read lines of the PR template's `## Checks` section, each with the short hash of the commit you checked, and leave the chex line for CI.

## Repo structure

mindbutter is one Bun workspace. The folders follow the five-folder layout of the architecture skill, and the allowed imports between packages are in `turbo.json`; run `bun run boundaries` to check them. When the check fails, move the import, and add an edge to `turbo.json` only when the architecture skill allows it. Only the CLI imports a service from an app, for `mindbutter serve`, which starts the daemon.

```text
apps/            the clients that a person or an agent runs
  cli/           the mindbutter command line
services/        the deployed servers and daemons
  server/        the daemon: the contract over RPC and MCP on 127.0.0.1
modules/         the rules of one domain area each, with no I/O
  decisions/     writing and reading the owner's decisions
adapters/        one outside system each
  store-sqlite/  the decisions store in one SQLite file
  workspace-git/ the repo and branch of a folder, read with git
libs/            code that belongs to no domain
  contract/      the oRPC contract of the decisions
docs/            the documentation
  decisions/     the numbered decision records
scripts/         the repo tooling
```

## Packages

- Every external version lives once, in the root `workspaces.catalog`. A package writes `"catalog:"` for an external dependency and `"workspace:*"` for an internal one.
- Pin exact versions, with no `^` or `~` ranges. `bun add` saves exact versions; apply the same rule to hand-written edits.

## Commands

- Rerun the test files you're working on by naming them. The pre-push hook runs the related tests of the files you push, so don't run `bun run test:related` by hand first. Leave folders, lanes and whole suites to CI, because on a small host they are slow and can time out tests your change didn't break.
- `bun run format` fixes formatting.
- lefthook fixes the staged files before a commit. Before a push, it runs the chex baseline, which lints the files you changed, typechecks, runs their related tests and runs the docs checks. Fix what it reports. Run the docs checks when a skill you load says to.
- A bare `bun run lint` or `bun run typecheck` refuses outside CI. To check your work before a push, lint named files with `bun run lint <file>...`, or run `bun run typecheck` in one package's folder.
- After you change a procedure or a command, run `bun run render`, which rewrites the contract snapshot (`libs/contract/openapi.json`) and the CLI snapshot (`apps/cli/cli.json`). A test fails when either is stale.
- Leave `bun run lint:full`, the type-aware lint, to CI. It can run out of memory on a small host.

## Commits and pull requests

- Every change reaches `main` through a pull request from its own branch. Open it with the repo's pull request template.
- Write each commit message and PR title as a Conventional Commit in the imperative mood, such as "add X". A squash merge makes the PR title the commit subject.
- Write the subject in lower case, file names included, such as `docs: update agents.md`. commitlint and the PR-title check reject a capital letter.
- Never add attribution lines, such as co-author trailers or generator notes.
