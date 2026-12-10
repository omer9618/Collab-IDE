# Contributing to CollabIDE — Locked Engineering & Scrumban Governance Rules

> **NON-NEGOTIABLE STANDARD:** CollabIDE is built for **public production rollout** to replace installed desktop coding IDEs. Every line of code shipped to this repository must meet production reliability, security, and performance standards — zero shortcuts, zero stubs, zero crashes, zero security regressions.

---

## 1. Mandatory Assign-Before-Starting Rule (ALL Collaborators & Agents)

Every collaborator (`omer9618`, `hamzasworld786`, `maazahmed001`, and any future contributor or AI agent) **MUST** follow this exact Scrumban pull protocol on **GitHub Project #3** ([CollabIDE Phase 2 Scrumban Board](https://github.com/users/omer9618/projects/3)):

1. **Pick a ticket from `Ready`** (do not pull unrefined `Backlog` items until dependencies and Definition of Ready are satisfied).
2. **ASSIGN FIRST — BEFORE ANY CODE OR BRANCH:**
   - Assign the GitHub issue to yourself **before** writing code or opening a branch:
     ```bash
     gh issue edit <issue-number> --repo omer9618/Collab-IDE --add-assignee <your-github-username>
     ```
   - Move the card on GitHub Project #3 from **`Ready` -> `In Progress`**.
   - Respect strict **Scrumban WIP Limits** (no sprints, no story points):
     - `Ready`: Min 3 / Max 6 (Replenishment buffer)
     - `In Progress`: **Max 3** (strictly **1 active ticket per developer**)
     - `Review/Staging`: **Max 3** (when full, swarm code reviews before pulling new work)
3. **Never work on an unassigned ticket** and **never take over an assigned ticket** without explicit handoff in the issue comments.
4. **Branch Naming:** Always branch off the latest target branch using a ticket-referenced name:
   - `feat/<req-id>-<short-slug>` (e.g., `feat/sdr-01-control-data-plane-tickets`)
   - `fix/<req-id>-<short-slug>`
   - **NEVER commit or push directly to `main`.**

---

## 2. Top-Tier Production Quality Bar (One Ticket at a Time)

Do **not** move to a second ticket until the current ticket meets **every single standard below**:

* **100% Spec Completeness:** Every sub-requirement, wire contract, failure mode, and Acceptance Criterion (`AC-XX.Y`) in the issue and [Phase2_Exhaustive_System_Design_Requirements.md](docs/02_requirements/Phase2_Exhaustive_System_Design_Requirements.md) is fully implemented — no TODO stubs or half-wired mocks.
* **Bulletproof Security:** Validate and sanitize all external inputs; enforce auth/RBAC server-side on every request and socket frame; never log PII, JWTs, or secrets; never hardcode keys; apply least privilege everywhere.
* **Crash-Proof Resilience & Scale:** Explicitly handle `null`/malformed payloads, timeouts, reconnect storms, bounded caches/buffers (no unbounded `Map`/memory leaks), and clean `SIGTERM` shutdowns.
* **Zero Regressions:** Run **all existing tests** before and after your changes, plus add new automated tests covering every Acceptance Criterion, negative security path, and edge case.
* **Clean Build & Lint:** Frontend linter (`npm run lint`), production build (`npm run build`), and backend test suites must all pass with exit code `0`.

---

## 3. PR Review & Completion Gate

1. Open a Pull Request using [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md), referencing the ticket with `Closes #<issue-number>`.
2. Automated CI (`.github/workflows/ticket-governance.yml`) verifies that every PR references an **assigned** GitHub issue.
3. Move the card on Project #3 from **`In Progress` -> `Review/Staging`**.
4. Move the card to **`Done`** only after review approval, green CI, verified Acceptance Criteria checkboxes on the issue, and merge.
