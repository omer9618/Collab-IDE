#!/usr/bin/env python3
"""
CollabIDE Phase 2 (SRS v3.2) -> GitHub Issues + GitHub Projects V2 Pure Scrumban Sync.

Methodology: Pure Flow-Based Scrumban (ZERO Sprints, ZERO Iterations, ZERO Story Points).
Board Columns: Backlog | Ready (Min 3 / Max 6) | In Progress (Max 3) | Review/Staging (Max 3) | Done

Features:
- Parses docs/02_requirements/Phase2_Exhaustive_System_Design_Requirements.md verbatim so ZERO detail is lost.
- Produces 89 exhaustive tickets: 10 Workstream Epics + 17 SDRs + 35 FRs + 22 NFRs + 5 Cross-Cutting Arch/QA tickets.
- Exports full auditable JSON manifest to docs/spm/CollabIDE_Phase2_GitHub_Scrumban_Tickets.json.
- Idempotent GitHub sync: reuses existing project/fields/labels/issues if re-run, links native GitHub Sub-Issues,
  configures 5 exact Scrumban columns via GraphQL, and populates all custom Project V2 fields in batched mutations.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parents[2]
SRS_PATH = REPO_ROOT / "docs" / "02_requirements" / "Phase2_Exhaustive_System_Design_Requirements.md"
MANIFEST_PATH = REPO_ROOT / "docs" / "spm" / "CollabIDE_Phase2_GitHub_Scrumban_Tickets.json"
DEFAULT_OWNER = "omer9618"
DEFAULT_REPO = "omer9618/Collab-IDE"
PROJECT_TITLE = "CollabIDE Phase 2 — Agentic Cloud IDE & 100k Scale (Scrumban)"

# ---------------------------------------------------------------------------
# Scrumban Taxonomy (100% Pure Scrumban — ZERO Sprints / ZERO Story Points)
# ---------------------------------------------------------------------------

SCRUMBAN_STATUS_OPTIONS = [
    {"name": "Backlog", "color": "GRAY", "description": "Prioritized pull queue (Unlimited WIP)"},
    {"name": "Ready", "color": "BLUE", "description": "Replenishment buffer — Passed DoR (WIP: Min 3 / Max 6)"},
    {"name": "In Progress", "color": "YELLOW", "description": "Active engineering pull (WIP: Max 3 — 1 per dev)"},
    {"name": "Review/Staging", "color": "PURPLE", "description": "PR review, swarm & QA gate (WIP: Max 3)"},
    {"name": "Done", "color": "GREEN", "description": "Verified against DoD & merged (Unlimited)"},
]

WORKSTREAMS = [
    "E01: Realtime Core & 100k Scale",
    "E02: Real-Time Comms (Meet/Discord/WhatsApp)",
    "E03: Decoupled Sandboxes & CRDT-POSIX Bridge",
    "E04: Full VS Code Browser Workbench",
    "E05: Ghost-Key Vault & Agent Runtime (claude/agy)",
    "E06: Editor AI & Mission Control",
    "E07: Artifacts & Browser Subagent (CDP)",
    "E08: Multi-Agent Orchestration & Customizations",
    "E09: Commercial SaaS, Local Tunnel & Mobile PWA",
    "E10: Security, 100k Benchmark & QA Verification",
]

FLOW_ORDERS = [
    "1 - Foundation",
    "2 - Comms & Sync",
    "3 - Cloud IDE Core",
    "4 - Agent Runtime & Security",
    "5 - Antigravity & CLI Parity",
    "6 - Multi-Agent & Customizations",
    "7 - SaaS, Tunnel & Mobile",
    "8 - 100k Scale & Chaos Proof",
]

TYPES = [
    "Epic",
    "System Design (SDR)",
    "Functional (FR)",
    "Non-Functional (NFR)",
    "Architecture & QA",
]

PRIORITIES = [
    "P0 - Critical",
    "P1 - High",
    "P2 - Medium",
]

CLASSES_OF_SERVICE = [
    "Expedite",
    "Standard",
    "Intangible",
    "Fixed-Date",
]

DELIVERY_TIERS = [
    "CORE",
    "SCALE-100K",
    "SAAS",
    "ENTERPRISE",
]

# Initial Replenishment Buffer (5 Foundation Tickets in Ready — within Min 3 / Max 6 WIP!)
INITIAL_READY_IDS = {"SDR-01", "ARCH-01", "SDR-03", "NFR-58", "NFR-59"}

# ---------------------------------------------------------------------------
# Complete Deterministic Mapping of Every Single Requirement (Zero Gaps)
# ---------------------------------------------------------------------------

EPICS_DEF: List[Dict[str, Any]] = [
    {
        "id": "EPIC-01",
        "title": "Hyperscale Realtime Core & 100k Concurrency Engine",
        "workstream": WORKSTREAMS[0],
        "priority": "P0 - Critical",
        "cos": "Expedite",
        "tier": "SCALE-100K",
        "flow_order": FLOW_ORDERS[0],
        "deps": "Phase 1 Baseline",
        "summary": (
            "Transforms CollabIDE's real-time synchronization tier into a horizontally scalable, "
            "zero-DB-on-handshake, zero-Redis-on-keystroke distributed CRDT engine capable of sustaining "
            "100,000 concurrent stateful WebSocket users at P99 latency < 50ms across both Profile A "
            "(Hetzner single-VM Docker Compose) and Profile B (AWS EKS Spot)."
        ),
        "children": ["SDR-01", "ARCH-01", "SDR-02", "SDR-03", "SDR-04", "NFR-58", "NFR-59", "NFR-60", "NFR-61"],
        "exit_criteria": [
            "Zero MongoDB/Redis reads on WebSocket handshake verified under 10k burst.",
            "Envoy Consistent Ring-Hash routes 100% of same-room peers to the Owner Pod with 0 Redis keystroke traffic.",
            "Single Realtime pod holds 2,500 stateful binary Yjs sockets under 450MB RSS and < 50ms event-loop lag.",
            "Dual-profile single codebase boots cleanly via docker-compose.demo.yml (<3.5GB core) and EKS Helm charts.",
        ],
    },
    {
        "id": "EPIC-02",
        "title": "World-Class Real-Time Comms (Google Meet, Discord & WhatsApp Grade)",
        "workstream": WORKSTREAMS[1],
        "priority": "P0 - Critical",
        "cos": "Standard",
        "tier": "CORE",
        "flow_order": FLOW_ORDERS[1],
        "deps": "EPIC-01",
        "summary": (
            "Replaces Phase 1's P2P Mesh audio and ephemeral chat with enterprise-grade real-time communication: "
            "LiveKit/MediaSoup cascaded WebRTC SFU (Simulcast/SVC, GCC, Dominant Speaker, SFrame/MLS E2EE, TURN/TLS:443), "
            "Discord-grade 10-day bucketed ScyllaDB/MongoDB messaging with 64-bit Snowflakes and Singleflight Request Coalescing, "
            "WhatsApp 4-state delivery receipts & optional Signal Sender Keys, sharded presence/read-states, and Follow/Spotlight mode."
        ),
        "children": ["SDR-07", "SDR-08", "SDR-09", "FR-68", "NFR-63", "NFR-64", "NFR-70"],
        "exit_criteria": [
            "25+ participant SFU huddle sustains < 150ms E2E audio latency and < 80 kbps upload/client.",
            "500 concurrent cold room joins trigger exactly 1 upstream DB query via Request Coalescing.",
            "4-state WhatsApp delivery receipts and Y.RelativePosition anchored code comments work cleanly across reconnects.",
            "SFrame + MLS E2EE media mode encrypts RTP payloads end-to-end without SFU plaintext visibility.",
        ],
    },
    {
        "id": "EPIC-03",
        "title": "Decoupled Compute Sandboxes & CRDT-POSIX Reconciliation",
        "workstream": WORKSTREAMS[2],
        "priority": "P0 - Critical",
        "cos": "Expedite",
        "tier": "CORE",
        "flow_order": FLOW_ORDERS[2],
        "deps": "EPIC-01",
        "summary": (
            "Decouples all untrusted code execution, terminals, LSPs, compilers, and AI agents off the real-time CRDT hot path "
            "into hardened Docker/gVisor (Profile A) and Firecracker MicroVM Warm Pool (Profile B) sandboxes, bridged via "
            "vfs-crdt-bridge (inotify + SHA-256 echo suppression + minimal Myers diffs) with Git worktree isolation and shadow-git checkpoints."
        ),
        "children": ["SDR-05", "SDR-06", "SDR-14", "ARCH-02", "NFR-65", "NFR-66", "NFR-69"],
        "exit_criteria": [
            "Fork bombs, OOM spikes, and SSRF attempts (169.254.169.254) are contained inside sandbox with < 1ms CRDT impact.",
            "Concurrent human Monaco typing + external CLI agent disk writes converge byte-identically with 0 lost edits or echo loops.",
            "Warm Pool claim boots < 50ms (Firecracker) / < 300ms (Docker) and auto-hibernates idle sandboxes to S3/R2 after 15m.",
            "Shadow-git /rewind restores 30+ modified/deleted files across disk and live Yjs in < 300ms without polluting user git history.",
        ],
    },
    {
        "id": "EPIC-04",
        "title": "Full Browser-Native VS Code Workbench Parity",
        "workstream": WORKSTREAMS[3],
        "priority": "P0 - Critical",
        "cos": "Standard",
        "tier": "CORE",
        "flow_order": FLOW_ORDERS[2],
        "deps": "EPIC-03",
        "summary": (
            "Upgrades the frontend from a single-file editor into a full browser-native VS Code-class workbench: "
            "split editor grids, virtualized 100k-file Explorer, Piece Tree 100MB+ editing, WebGL2 OSC 633 terminals, "
            "multi-language LSP + Tree-sitter WASM, full visual Git & 3-way merge, Ripgrep global search, DAP debugger, "
            "OpenVSX marketplace with Split Web Worker + Remote Node Extension Hosts, live HMR port previews, Test Explorer, "
            "and Room Leader granular RBAC / Exam Mode."
        ),
        "children": [
            "SDR-10", "FR-58", "FR-59", "FR-60", "FR-61", "FR-62", "FR-63", "FR-64",
            "FR-65", "FR-66", "FR-67", "FR-69", "NFR-56", "NFR-57", "NFR-72",
        ],
        "exit_criteria": [
            "Browser maintains <= 2 multiplexed WebSockets regardless of active terminals, LSPs, DAPs, and extensions.",
            "50,000-file monorepo Explorer loads root in < 150ms with <= 100 DOM nodes and < 40MB RAM.",
            "Any Linux-supported language/SDK installs cleanly inside workspace VM and lights up LSP/DAP via OpenVSX.",
            "Desktop Workbench passes WCAG 2.1 AA keyboard navigation at >= 1280x720 with COOP/COEP headers.",
        ],
    },
    {
        "id": "EPIC-05",
        "title": "Zero-Exposure Ghost-Key Vault & Unified Agent Runtime (claude & agy CLIs)",
        "workstream": WORKSTREAMS[4],
        "priority": "P0 - Critical",
        "cos": "Expedite",
        "tier": "CORE",
        "flow_order": FLOW_ORDERS[3],
        "deps": "EPIC-03, EPIC-04",
        "summary": (
            "Delivers the core security and agent orchestration backbone: Zero-Exposure Ghost-Key Egress Credential Proxy "
            "(zero real API/Git keys inside sandboxes, DNS-rebinding SSRF shield, hard spend circuit breakers), collab-agentd "
            "unifying Native Open-Source Core + unmodified claude CLI (PTY + stream-json/ACP) + unmodified agy CLI (PTY + ACP/SDK), "
            "granular permission presets + bwrap OS terminal sandboxing, turn checkpoints/rewind/compaction/prompt caching, and strict ToS compliance."
        ),
        "children": ["SDR-11", "SDR-12", "FR-76", "FR-86", "FR-87", "NFR-67", "NFR-68", "NFR-74"],
        "exit_criteria": [
            "Zero real API keys or Git OAuth tokens exist anywhere inside sandbox env, /proc, or disk.",
            "Users run unmodified claude and agy CLIs both in xterm.js TUI and bridged into native IDE chat/diff/approval UI.",
            "Prompt-injection red-team attempts fail to exfiltrate secrets or bypass bwrap/domain allowlists.",
            "Cancel/Stop aborts upstream LLM stream in < 100ms and kills child process groups in < 500ms.",
        ],
    },
    {
        "id": "EPIC-06",
        "title": "Antigravity Editor AI & Mission Control Command Center",
        "workstream": WORKSTREAMS[5],
        "priority": "P0 - Critical",
        "cos": "Standard",
        "tier": "CORE",
        "flow_order": FLOW_ORDERS[4],
        "deps": "EPIC-05",
        "summary": (
            "Implements every interactive Antigravity IDE and Antigravity 2.0 user surface in the browser: "
            "Antigravity Tab (Autocomplete, Supercomplete floating diffs, Tab-to-Jump, Tab-to-Import at < 180ms TTFT), "
            "Ctrl/Cmd+I Inline Command, Symbol Code Lenses, Inline Visual Diff Hunk overlays, Diagnostic Auto-Fix, "
            "Sidebar Chat (Fast/Planning/Agent modes, rich @-mentions, media uploads, ask_question), Mission Control "
            "(Inbox, multi-workspace roster, Live Focus/Steps, 6-tab Auxiliary Inspector), Knowledge Items, and full Slash Command suite."
        ),
        "children": ["FR-70", "FR-71", "FR-72", "FR-73", "FR-88"],
        "exit_criteria": [
            "Tab Autocomplete P95 TTFT < 180ms with working Supercomplete diffs, Tab-to-Jump, and Tab-to-Import.",
            "Ctrl/Cmd+E switches seamlessly between Editor View and Mission Control without interrupting running tasks.",
            "Mission Control Inbox surfaces pending approvals, plans, and questions across parallel workspaces in real time.",
            "Knowledge Items and dual-tier transcripts (transcript.jsonl / transcript_full.jsonl) persist across sessions.",
        ],
    },
    {
        "id": "EPIC-07",
        "title": "Structured Artifacts Engine & Autonomous Browser Subagent (CDP)",
        "workstream": WORKSTREAMS[6],
        "priority": "P0 - Critical",
        "cos": "Standard",
        "tier": "CORE",
        "flow_order": FLOW_ORDERS[4],
        "deps": "EPIC-05, EPIC-06",
        "summary": (
            "Delivers Antigravity's signature human-in-the-loop verification surfaces: first-class Artifacts "
            "(Implementation Plans with Proceed gate, Walkthroughs, Mermaid, KaTeX, Carousels, sandboxed interactive HTML Generative UI widgets, "
            "and Google-Docs-style inline commenting) paired with an isolated Chromium CDP Browser Subagent streaming live video/screencast, "
            "recording WebM verification proofs, and pausing cleanly for human login/CAPTCHA handoff."
        ),
        "children": ["SDR-13", "FR-74", "FR-75"],
        "exit_criteria": [
            "Implementation Plan with requestFeedback=true pauses agent, accepts inline comments, revises, and executes on Proceed.",
            "Sandboxed Generative UI widgets render cleanly while blocking parent DOM and unauthorized network access.",
            "Browser Subagent inspects localhost preview apps, captures console/network errors, records WebM walkthroughs, and hands off CAPTCHAs/logins cleanly to the user.",
        ],
    },
    {
        "id": "EPIC-08",
        "title": "Multi-Agent Orchestration & Antigravity/Claude Customization Ecosystem",
        "workstream": WORKSTREAMS[7],
        "priority": "P1 - High",
        "cos": "Standard",
        "tier": "CORE",
        "flow_order": FLOW_ORDERS[5],
        "deps": "EPIC-05, EPIC-06, EPIC-07",
        "summary": (
            "Implements the full autonomous multi-agent and extensibility platform: dynamic Subagents (inherit|share|branch), "
            "/swarm Shared Message Board with Coordinator, sharded workers, stall Monitor & Swarm Overview UI, programmatic DAG Workflows "
            "(run_workflow), Hierarchical Rules (AGENTS.md/GEMINI.md/CLAUDE.md w/ 24KB cap & 20k budget), Progressive Skills, "
            "Plugins + Agent Marketplace + Multi-Account OAuth + MCP Apps, all 6 hooks.json lifecycle events (protojson + fail-open/closed), "
            "MCP Hub (Stdio + Streamable HTTP), and Scheduled Cron/Timers & Self-Healing Sidecars."
        ),
        "children": ["FR-77", "FR-78", "FR-79", "FR-80", "FR-81", "FR-82", "FR-83", "FR-84", "FR-85"],
        "exit_criteria": [
            "4 parallel /swarm workers in share worktrees coordinate via @mentions, sleep at 0 token burn when waiting, and land clean merges.",
            "Rules enforce exact path deduplication, 24KB per-file cap, and 20,000-token aggregate budget with pointer demotion.",
            "All 6 hooks.json events parse strict camelCase protojson with fail-open user hooks and fail-closed org policy hooks.",
            "Scheduled cron tasks wake hibernated cloud VMs on schedule even when all browser tabs are closed.",
        ],
    },
    {
        "id": "EPIC-09",
        "title": "Commercial Multi-Tier SaaS, Local Companion Tunnel & Mobile PWA",
        "workstream": WORKSTREAMS[8],
        "priority": "P1 - High",
        "cos": "Standard",
        "tier": "SAAS",
        "flow_order": FLOW_ORDERS[6],
        "deps": "EPIC-05, EPIC-06",
        "summary": (
            "Enables full commercial SaaS operation across Free, Pro, Team, and Enterprise tiers alongside zero-paywall self-hosting: "
            "Managed Commercial AI Gateway with two-phase ACID double-entry micro-USD credit ledger and BYOK overflow, "
            "Hybrid Local Workstation Companion Tunnel (collabide-tunnel) for $0-cloud-VM local hardware/GPU execution, "
            "Tier-Isolated Compute Pools & ticket-embedded zero-DB entitlements, Stripe usage metering, anti-cryptomining controls, "
            "and the touch-first Mobile & Tablet Mission Control PWA (<250KB gzip) with VAPID Web Push alerts."
        ),
        "children": ["SDR-15", "SDR-16", "SDR-17", "FR-89", "FR-90", "FR-91", "FR-92", "NFR-75", "NFR-76", "NFR-77"],
        "exit_criteria": [
            "16 concurrent /swarm calls against a $0.50 balance never drive the double-entry credit ledger negative.",
            "collabide-tunnel pairs a local laptop behind NAT in < 10s with full Monaco, Yjs, and local claude/agy parity.",
            "Mobile PWA (390x844) loads in < 1.5s (<250KB gzip, 0 Monaco chunks) and delivers VAPID push approval alerts in < 5s.",
            "100% saturation of free-burstable pool causes < 1% P99 latency impact on Pro/Team Firecracker workloads.",
        ],
    },
    {
        "id": "EPIC-10",
        "title": "Observability, 100k Concurrency Simulation, Chaos & Red-Team QA",
        "workstream": WORKSTREAMS[9],
        "priority": "P0 - Critical",
        "cos": "Fixed-Date",
        "tier": "SCALE-100K",
        "flow_order": FLOW_ORDERS[7],
        "deps": "EPIC-01, EPIC-02, EPIC-03, EPIC-05, EPIC-09",
        "summary": (
            "Validates the entire platform scientifically: end-to-end OpenTelemetry W3C distributed tracing, Prometheus & Grafana "
            "real-time telemetry dashboards, automated Security Red-Team + 10k CRDT-POSIX Fuzz harness, Desktop & Mobile Playwright E2E suite, "
            "Dual-Profile resource/cost enforcement, Benchmark Run A (100,000 concurrent stateful WSS plateau >= 30 min at P99 < 50ms for < $5/hr Spot), "
            "Benchmark Run B (100 active sandboxes + 500 SFU peers), and 25% pod-kill chaos fault injection."
        ),
        "children": ["NFR-62", "NFR-71", "NFR-73", "ARCH-03", "ARCH-04", "ARCH-05"],
        "exit_criteria": [
            "100,000 concurrent stateful WebSocket users sustained >= 30 minutes with P99 sync latency < 50ms and cost < $5.00 USD.",
            "10,000-iteration CRDT-POSIX fuzz suite passes with 0 divergences, 0 lost keystrokes, and 0 echo loops.",
            "All Red-Team security tests (env dump, IMDS SSRF, DNS rebinding, fork bomb, zip-slip, Viewer write inject) pass 100%.",
            "Exported Grafana heatmaps and E2E verification reports archived for FYP defense & engineering portfolio.",
        ],
    },
]

# Per-requirement metadata: (epic_id, workstream, type, priority, cos, tier, flow_order, deps)
REQ_META: Dict[str, Tuple[str, str, str, str, str, str, str, str]] = {
    # EPIC-01
    "SDR-01": ("EPIC-01", WORKSTREAMS[0], TYPES[1], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[0], "None (Day-1 Foundation)"),
    "ARCH-01": ("EPIC-01", WORKSTREAMS[0], TYPES[4], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[0], "None (Day-1 Foundation)"),
    "SDR-02": ("EPIC-01", WORKSTREAMS[0], TYPES[1], "P0 - Critical", "Expedite", "SCALE-100K", FLOW_ORDERS[0], "SDR-01, ARCH-01"),
    "SDR-03": ("EPIC-01", WORKSTREAMS[0], TYPES[1], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[0], "None (Day-1 Foundation)"),
    "SDR-04": ("EPIC-01", WORKSTREAMS[0], TYPES[1], "P0 - Critical", "Standard", "SCALE-100K", FLOW_ORDERS[0], "SDR-02, SDR-03"),
    "NFR-58": ("EPIC-01", WORKSTREAMS[0], TYPES[3], "P0 - Critical", "Expedite", "SCALE-100K", FLOW_ORDERS[0], "ARCH-01"),
    "NFR-59": ("EPIC-01", WORKSTREAMS[0], TYPES[3], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[0], "SDR-01"),
    "NFR-60": ("EPIC-01", WORKSTREAMS[0], TYPES[3], "P0 - Critical", "Intangible", "SCALE-100K", FLOW_ORDERS[7], "SDR-03, SDR-04"),
    "NFR-61": ("EPIC-01", WORKSTREAMS[0], TYPES[3], "P0 - Critical", "Standard", "SCALE-100K", FLOW_ORDERS[1], "SDR-01, SDR-02, NFR-58"),

    # EPIC-02
    "SDR-07": ("EPIC-02", WORKSTREAMS[1], TYPES[1], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[1], "SDR-01, SDR-03"),
    "SDR-08": ("EPIC-02", WORKSTREAMS[1], TYPES[1], "P1 - High", "Standard", "CORE", FLOW_ORDERS[1], "SDR-01, ARCH-01, NFR-59"),
    "SDR-09": ("EPIC-02", WORKSTREAMS[1], TYPES[1], "P1 - High", "Standard", "SCALE-100K", FLOW_ORDERS[1], "SDR-02, SDR-08, NFR-58"),
    "FR-68": ("EPIC-02", WORKSTREAMS[1], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[1], "SDR-07, SDR-08, SDR-09"),
    "NFR-63": ("EPIC-02", WORKSTREAMS[1], TYPES[3], "P1 - High", "Standard", "CORE", FLOW_ORDERS[1], "SDR-07"),
    "NFR-64": ("EPIC-02", WORKSTREAMS[1], TYPES[3], "P1 - High", "Intangible", "SCALE-100K", FLOW_ORDERS[1], "SDR-08"),
    "NFR-70": ("EPIC-02", WORKSTREAMS[1], TYPES[3], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[1], "SDR-01, SDR-07, SDR-08"),

    # EPIC-03
    "SDR-05": ("EPIC-03", WORKSTREAMS[2], TYPES[1], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[2], "SDR-03"),
    "SDR-06": ("EPIC-03", WORKSTREAMS[2], TYPES[1], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[2], "SDR-05, ARCH-01, NFR-58"),
    "SDR-14": ("EPIC-03", WORKSTREAMS[2], TYPES[1], "P1 - High", "Standard", "CORE", FLOW_ORDERS[3], "SDR-05, SDR-06"),
    "ARCH-02": ("EPIC-03", WORKSTREAMS[2], TYPES[4], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[1], "SDR-08, NFR-59"),
    "NFR-65": ("EPIC-03", WORKSTREAMS[2], TYPES[3], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[2], "SDR-05"),
    "NFR-66": ("EPIC-03", WORKSTREAMS[2], TYPES[3], "P1 - High", "Intangible", "SCALE-100K", FLOW_ORDERS[7], "SDR-05"),
    "NFR-69": ("EPIC-03", WORKSTREAMS[2], TYPES[3], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[2], "SDR-06"),

    # EPIC-04
    "SDR-10": ("EPIC-04", WORKSTREAMS[3], TYPES[1], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[2], "ARCH-01, SDR-05"),
    "FR-58": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[2], "SDR-05, SDR-12"),
    "FR-59": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[2], "SDR-05, SDR-10"),
    "FR-60": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[2], "SDR-06, SDR-10"),
    "FR-61": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[2], "SDR-06, FR-58"),
    "FR-62": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[2], "SDR-04, SDR-05"),
    "FR-63": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[2], "SDR-10, NFR-56, NFR-57"),
    "FR-64": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[2], "SDR-06, SDR-10"),
    "FR-65": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[2], "SDR-10, FR-63"),
    "FR-66": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[2], "SDR-10, FR-63"),
    "FR-67": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P2 - Medium", "Standard", "CORE", FLOW_ORDERS[2], "FR-59, FR-60, FR-63"),
    "FR-69": ("EPIC-04", WORKSTREAMS[3], TYPES[2], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[3], "SDR-01, FR-59, SDR-12"),
    "NFR-56": ("EPIC-04", WORKSTREAMS[3], TYPES[3], "P1 - High", "Intangible", "CORE", FLOW_ORDERS[2], "SDR-06, SDR-10"),
    "NFR-57": ("EPIC-04", WORKSTREAMS[3], TYPES[3], "P1 - High", "Intangible", "CORE", FLOW_ORDERS[2], "FR-59, FR-63"),
    "NFR-72": ("EPIC-04", WORKSTREAMS[3], TYPES[3], "P2 - Medium", "Intangible", "CORE", FLOW_ORDERS[6], "FR-63, FR-92"),

    # EPIC-05
    "SDR-11": ("EPIC-05", WORKSTREAMS[4], TYPES[1], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[3], "SDR-05, SDR-06, SDR-10"),
    "SDR-12": ("EPIC-05", WORKSTREAMS[4], TYPES[1], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[3], "SDR-05, NFR-70"),
    "FR-76": ("EPIC-05", WORKSTREAMS[4], TYPES[2], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[4], "SDR-06, SDR-11, SDR-12, FR-59"),
    "FR-86": ("EPIC-05", WORKSTREAMS[4], TYPES[2], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[3], "SDR-05, SDR-11, SDR-12"),
    "FR-87": ("EPIC-05", WORKSTREAMS[4], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[3], "SDR-11, SDR-14"),
    "NFR-67": ("EPIC-05", WORKSTREAMS[4], TYPES[3], "P1 - High", "Intangible", "CORE", FLOW_ORDERS[4], "SDR-11, FR-70"),
    "NFR-68": ("EPIC-05", WORKSTREAMS[4], TYPES[3], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[3], "SDR-12, FR-83, FR-86"),
    "NFR-74": ("EPIC-05", WORKSTREAMS[4], TYPES[3], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[3], "SDR-12, FR-76"),

    # EPIC-06
    "FR-70": ("EPIC-06", WORKSTREAMS[5], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[4], "SDR-11, SDR-12, FR-60"),
    "FR-71": ("EPIC-06", WORKSTREAMS[5], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[4], "SDR-11, FR-60, FR-63"),
    "FR-72": ("EPIC-06", WORKSTREAMS[5], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[4], "SDR-11, FR-59, FR-63"),
    "FR-73": ("EPIC-06", WORKSTREAMS[5], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[4], "SDR-11, FR-72, FR-74"),
    "FR-88": ("EPIC-06", WORKSTREAMS[5], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[5], "SDR-11, FR-72, FR-73"),

    # EPIC-07
    "SDR-13": ("EPIC-07", WORKSTREAMS[6], TYPES[1], "P1 - High", "Standard", "CORE", FLOW_ORDERS[4], "SDR-05, SDR-12, FR-62"),
    "FR-74": ("EPIC-07", WORKSTREAMS[6], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[4], "SDR-11, FR-72"),
    "FR-75": ("EPIC-07", WORKSTREAMS[6], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[4], "SDR-13, FR-73, FR-74, FR-86"),

    # EPIC-08
    "FR-77": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[5], "SDR-11, SDR-14, FR-73"),
    "FR-78": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[5], "FR-77, SDR-14"),
    "FR-79": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P2 - Medium", "Standard", "CORE", FLOW_ORDERS[5], "FR-77"),
    "FR-80": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[5], "SDR-11"),
    "FR-81": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[5], "SDR-11, FR-80"),
    "FR-82": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[5], "FR-80, FR-81, FR-83, FR-84"),
    "FR-83": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[5], "SDR-11, FR-86"),
    "FR-84": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P0 - Critical", "Standard", "CORE", FLOW_ORDERS[5], "SDR-11, SDR-12"),
    "FR-85": ("EPIC-08", WORKSTREAMS[7], TYPES[2], "P2 - Medium", "Standard", "CORE", FLOW_ORDERS[5], "SDR-05, SDR-11, FR-73"),

    # EPIC-09
    "SDR-15": ("EPIC-09", WORKSTREAMS[8], TYPES[1], "P0 - Critical", "Standard", "SAAS", FLOW_ORDERS[6], "SDR-12, ARCH-02"),
    "SDR-16": ("EPIC-09", WORKSTREAMS[8], TYPES[1], "P1 - High", "Standard", "CORE", FLOW_ORDERS[6], "SDR-06, SDR-10, SDR-11"),
    "SDR-17": ("EPIC-09", WORKSTREAMS[8], TYPES[1], "P1 - High", "Standard", "SAAS", FLOW_ORDERS[6], "SDR-01, SDR-05, SDR-15"),
    "FR-89": ("EPIC-09", WORKSTREAMS[8], TYPES[2], "P0 - Critical", "Standard", "SAAS", FLOW_ORDERS[6], "SDR-15, FR-72"),
    "FR-90": ("EPIC-09", WORKSTREAMS[8], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[6], "SDR-16"),
    "FR-91": ("EPIC-09", WORKSTREAMS[8], TYPES[2], "P1 - High", "Standard", "SAAS", FLOW_ORDERS[6], "SDR-15, SDR-17"),
    "FR-92": ("EPIC-09", WORKSTREAMS[8], TYPES[2], "P1 - High", "Standard", "CORE", FLOW_ORDERS[6], "FR-73, FR-74, FR-75, SDR-01"),
    "NFR-75": ("EPIC-09", WORKSTREAMS[8], TYPES[3], "P0 - Critical", "Intangible", "SAAS", FLOW_ORDERS[6], "SDR-17"),
    "NFR-76": ("EPIC-09", WORKSTREAMS[8], TYPES[3], "P0 - Critical", "Expedite", "SAAS", FLOW_ORDERS[6], "SDR-15, SDR-17"),
    "NFR-77": ("EPIC-09", WORKSTREAMS[8], TYPES[3], "P1 - High", "Intangible", "CORE", FLOW_ORDERS[6], "FR-92"),

    # EPIC-10
    "NFR-62": ("EPIC-10", WORKSTREAMS[9], TYPES[3], "P0 - Critical", "Fixed-Date", "SCALE-100K", FLOW_ORDERS[7], "EPIC-01, NFR-60"),
    "NFR-71": ("EPIC-10", WORKSTREAMS[9], TYPES[3], "P2 - Medium", "Intangible", "SCALE-100K", FLOW_ORDERS[7], "SDR-04, SDR-11, SDR-12"),
    "NFR-73": ("EPIC-10", WORKSTREAMS[9], TYPES[3], "P0 - Critical", "Fixed-Date", "SCALE-100K", FLOW_ORDERS[7], "SDR-03, NFR-62"),
    "ARCH-03": ("EPIC-10", WORKSTREAMS[9], TYPES[4], "P0 - Critical", "Expedite", "CORE", FLOW_ORDERS[7], "SDR-05, SDR-06, SDR-12, FR-86"),
    "ARCH-04": ("EPIC-10", WORKSTREAMS[9], TYPES[4], "P1 - High", "Standard", "CORE", FLOW_ORDERS[7], "FR-63, FR-74, FR-75, FR-92"),
    "ARCH-05": ("EPIC-10", WORKSTREAMS[9], TYPES[4], "P0 - Critical", "Fixed-Date", "SCALE-100K", FLOW_ORDERS[7], "NFR-60, NFR-62, SDR-05, SDR-07"),
}


# ---------------------------------------------------------------------------
# Verbatim SRS v3.2 Parser (Guarantees Zero Detail Left Out)
# ---------------------------------------------------------------------------

def parse_srs_sections(srs_text: str) -> Dict[str, Tuple[str, str]]:
    """
    Extract exact (title, full_markdown_body) for every SDR-01..17, FR-58..92,
    NFR-56..77, plus cross-cutting Sections 9.4, 9.5, 10.1-10.3, and 11.2.
    """
    extracted: Dict[str, Tuple[str, str]] = {}

    # 1. Banner-delimited blocks: SDR-01..17, FR-58..92, NFR-56..62
    banner_pattern = re.compile(
        r"```\n={40,}\n((?:SDR|FR|NFR)-\d+):\s*(.+?)\n={40,}\n```",
        re.MULTILINE,
    )
    matches = list(banner_pattern.finditer(srs_text))

    # Also locate major section headings so the last item in each section stops cleanly
    section_starts = [m.start() for m in re.finditer(r"^## \d+\. ", srs_text, re.MULTILINE)]
    nfr_group_banner = re.search(
        r"```\n={40,}\nNFR-63 through NFR-74:.*?\n={40,}\n```", srs_text, re.MULTILINE
    )
    if nfr_group_banner:
        section_starts.append(nfr_group_banner.start())
    section_starts.sort()

    for idx, m in enumerate(matches):
        req_id = m.group(1).strip()
        title = m.group(2).strip()
        body_start = m.end()
        candidates = []
        if idx + 1 < len(matches):
            candidates.append(matches[idx + 1].start())
        for s_pos in section_starts:
            if s_pos > body_start:
                candidates.append(s_pos)
                break
        body_end = min(candidates) if candidates else len(srs_text)
        body = srs_text[body_start:body_end].strip()
        # Trim trailing standalone horizontal rules
        body = re.sub(r"\n+---\s*$", "", body).strip()
        extracted[req_id] = (title, body)

    # 2. Individual bullet-block NFRs: NFR-63 through NFR-77
    if nfr_group_banner:
        sec9 = re.search(r"^## 9\. ", srs_text, re.MULTILINE)
        nfr_tail_region = srs_text[nfr_group_banner.end(): (sec9.start() if sec9 else len(srs_text))]
        nfr_item_pat = re.compile(r"^\* \*\*(NFR-\d+)\s*\((.+?)\):\*\*", re.MULTILINE)
        n_matches = list(nfr_item_pat.finditer(nfr_tail_region))
        for idx, m in enumerate(n_matches):
            req_id = m.group(1).strip()
            title = m.group(2).strip().replace("`", "")
            start = m.start()
            end = n_matches[idx + 1].start() if idx + 1 < len(n_matches) else len(nfr_tail_region)
            body = re.sub(r"\n+---\s*$", "", nfr_tail_region[start:end]).strip()
            extracted[req_id] = (title, body)

    # 3. Cross-cutting Architecture, Wire Protocol, Schema, and Verification Specs (ARCH-01..05)
    def slice_between(start_pat: str, end_pat: str) -> str:
        s = re.search(start_pat, srs_text, re.MULTILINE)
        if not s:
            return ""
        e = re.search(end_pat, srs_text[s.end():], re.MULTILINE)
        end_idx = s.end() + e.start() if e else len(srs_text)
        return re.sub(r"\n+---\s*$", "", srs_text[s.start():end_idx]).strip()

    extracted["ARCH-01"] = (
        "Canonical 9-Byte Multiplexed Binary Wire Protocol (Channels 0x00–0x0A) & Frame Codec",
        slice_between(r"^### 9\.4 Canonical Binary Multiplexed Wire Protocol", r"^### 9\.5 "),
    )
    extracted["ARCH-02"] = (
        "Core Persistent Data Schemas & Migrations (ScyllaDB/MongoDB, Yjs Snapshots, Agent/Vault/Ledger)",
        slice_between(r"^### 9\.5 Core Persistent Data Schemas", r"^## 10\. "),
    )
    sec11_2 = slice_between(r"^### 11\.2 Comprehensive Automated Verification", r"^### 11\.3 ")
    sec11_3 = slice_between(r"^### 11\.3 Engineering, Security & Legal Risk Register", r"^\*End of CollabIDE")
    extracted["ARCH-03"] = (
        "Automated Security Red-Team, Prompt-Injection & 10k CRDT-POSIX Fuzz Suite (test/security & test/fuzz)",
        (
            "Build and integrate automated security red-team and deterministic CRDT-POSIX fuzz verification suites "
            "validating zero secret leakage, sandbox containment, RBAC/ToS compliance, and concurrent edit convergence.\n\n"
            + sec11_2
            + "\n\n### Covered Risk Register Controls\n\n"
            + sec11_3
        ),
    )
    extracted["ARCH-04"] = (
        "End-to-End Desktop & Mobile Playwright Verification Suite (1280x720 + 390x844 + WCAG 2.1 AA)",
        (
            "Implement cross-browser Playwright E2E verification covering desktop split workbench, 50k virtualized Explorer "
            "(<=100 DOM nodes), Artifact inline comments + Proceed gate, Browser Subagent CDP screencast + human handoff, "
            "Mobile Mission Control PWA (<250KB gzip, 0 Monaco chunks), and WCAG 2.1 AA keyboard/touch operability.\n\n"
            + sec11_2
        ),
    )
    sec10 = slice_between(r"^## 10\. Capacity Planning", r"^## 11\. ")
    extracted["ARCH-05"] = (
        "Dual-Tier 100k WSS Benchmark (Run A < $5/hr Spot), Compute/SFU Stress (Run B) & 25% Pod-Kill Chaos Suite",
        (
            "Execute and automate the complete capacity, scale, cost, and chaos validation suite on AWS EKS Spot "
            "and export verifiable Grafana latency/saturation portfolio evidence.\n\n"
            + sec10
            + "\n\n"
            + sec11_2
        ),
    )

    return extracted


def extract_subtask_checklist(req_id: str, raw_body: str) -> List[str]:
    """Extract actionable implementation checklist items from sub-requirement IDs & numbered steps."""
    items: List[str] = []
    # Match bold sub-requirement headings like **SDR-01.1 (Title):** or **FR-58.2 (...):** or **NFR-56.1 (...):**
    for m in re.finditer(r"\*\*((?:SDR|FR|NFR)-\d+\.\d+\s*\([^)]+\)):?\*\*", raw_body):
        items.append(f"Implement `{m.group(1)}`")

    # Match numbered steps under Implementation Plan if present
    impl_match = re.search(r"### 3\. Step-by-Step Implementation Plan\s*\n(.*?)(?=\n### |\Z)", raw_body, re.DOTALL)
    if impl_match:
        for step_m in re.finditer(r"^\d+\.\s+\*\*(.+?)\*\*", impl_match.group(1), re.MULTILINE):
            step_label = step_m.group(1).rstrip(":")
            items.append(f"Engineering Step: {step_label}")

    if not items:
        items = [
            f"Design & implement core module/config contracts for `{req_id}`",
            f"Add automated unit/integration/SLA verification tests covering `{req_id}`",
            f"Verify Profile A (Hetzner/Local Demo) and Profile B (Cloud/100k) compatibility",
        ]
    return items


def build_child_issue_body(
    req_id: str,
    title: str,
    raw_body: str,
    meta: Tuple[str, str, str, str, str, str, str, str],
) -> str:
    epic_id, workstream, req_type, priority, cos, tier, flow_order, deps = meta
    subtasks = extract_subtask_checklist(req_id, raw_body)
    subtask_md = "\n".join(f"- [ ] {s}" for s in subtasks)

    # Guarantee an explicit Acceptance Criteria section even for compact NFR-63..77 bullets
    has_ac = bool(re.search(r"AC-\d+\.\d+|Acceptance Criteria", raw_body))
    extra_ac = ""
    if not has_ac:
        extra_ac = (
            f"\n\n### Measurable Verification Criteria\n"
            f"- [ ] **{req_id}-V1:** Automated test suite proves every quantitative SLA and invariant stated in `{req_id}` above.\n"
            f"- [ ] **{req_id}-V2:** Zero regressions in existing Phase 1 (`FR-01`–`FR-57`, `NFR-01`–`NFR-55`) and peer Phase 2 modules.\n"
            f"- [ ] **{req_id}-V3:** Telemetry / audit metrics exported and verified under target deployment profile (`{tier}`)."
        )

    return f"""## Scrumban Ticket Metadata

| Field | Value |
| :--- | :--- |
| **Requirement ID** | `{req_id}` |
| **Parent Epic** | `{epic_id}` — {workstream} |
| **Ticket Type** | {req_type} |
| **Priority** | `{priority}` |
| **Class of Service** | `{cos}` |
| **Delivery Tier** | `{tier}` |
| **Dependency Flow Order** | `{flow_order}` *(Pure Scrumban Pull Order — NO Sprints)* |
| **Dependencies** | {deps} |
| **Authoritative Spec** | `docs/02_requirements/Phase2_Exhaustive_System_Design_Requirements.md` (SRS v3.2) |

---

## Exhaustive Specification (Verbatim from SRS v3.2)

{raw_body}{extra_ac}

---

## Granular Implementation Sub-Tasks

{subtask_md}

---

## Scrumban Pull Policies (No Sprints / No Story Points)

### Definition of Ready (DoR — Required Before Pulling into `Ready`)
- [ ] Upstream dependencies (`{deps}`) resolved or mocked behind verified interface contracts.
- [ ] Security, isolation, and dual-profile (`demo` vs `benchmark`/`prod`) config env vars confirmed.
- [ ] Test strategy & measurable acceptance assertions agreed before coding begins.

### Definition of Done (DoD — Required Before Moving to `Done`)
- [ ] Feature branch created (`feat/...` or `fix/...`), small focused commits, PR reviewed & approved in `Review/Staging`.
- [ ] All Acceptance Criteria above verified by automated unit, integration, security, or load tests.
- [ ] Linter, type-checker, and production build pass with zero dead code, stray logs, or exposed secrets.
- [ ] Relevant README, architecture docs, and telemetry dashboards updated.
"""


def build_epic_issue_body(epic: Dict[str, Any], extracted: Dict[str, Tuple[str, str]]) -> str:
    child_lines = []
    for cid in epic["children"]:
        ctitle = extracted[cid][0] if cid in extracted else cid
        child_lines.append(f"- [ ] **`[{cid}]`** {ctitle}")
    children_md = "\n".join(child_lines)
    exit_md = "\n".join(f"- [ ] {c}" for c in epic["exit_criteria"])

    return f"""## Scrumban Workstream Epic Overview

| Field | Value |
| :--- | :--- |
| **Epic ID** | `{epic['id']}` |
| **Workstream** | {epic['workstream']} |
| **Priority** | `{epic['priority']}` |
| **Class of Service** | `{epic['cos']}` |
| **Primary Tier** | `{epic['tier']}` |
| **Dependency Flow Order** | `{epic['flow_order']}` *(Pure Scrumban — NO Sprints)* |
| **Dependencies** | {epic['deps']} |
| **Child Tickets** | **{len(epic['children'])} linked sub-issues** |
| **Authoritative Spec** | `docs/02_requirements/Phase2_Exhaustive_System_Design_Requirements.md` (SRS v3.2) |

---

## Executive Scope & Architectural Goal

{epic['summary']}

---

## Complete Child Ticket Breakdown ({len(epic['children'])} Native Sub-Issues)

{children_md}

---

## Workstream Exit Criteria (Scrumban Completion Gate)

{exit_md}
"""


def label_list_for_ticket(req_type: str, priority: str, cos: str, tier: str) -> List[str]:
    type_map = {
        "Epic": "epic",
        "System Design (SDR)": "type:sdr",
        "Functional (FR)": "type:fr",
        "Non-Functional (NFR)": "type:nfr",
        "Architecture & QA": "type:arch-qa",
    }
    prio_map = {
        "P0 - Critical": "priority:p0-critical",
        "P1 - High": "priority:p1-high",
        "P2 - Medium": "priority:p2-medium",
    }
    cos_map = {
        "Expedite": "cos:expedite",
        "Standard": "cos:standard",
        "Intangible": "cos:intangible",
        "Fixed-Date": "cos:fixed-date",
    }
    tier_map = {
        "CORE": "tier:core",
        "SCALE-100K": "tier:scale-100k",
        "SAAS": "tier:saas",
        "ENTERPRISE": "tier:enterprise",
    }
    return ["phase-2", "scrumban", type_map[req_type], prio_map[priority], cos_map[cos], tier_map[tier]]


REPO_LABELS: List[Tuple[str, str, str]] = [
    ("phase-2", "0e8a16", "CollabIDE Phase 2 SRS v3.2 deliverable"),
    ("scrumban", "1d76db", "Pure flow-based Scrumban work item (no sprints)"),
    ("epic", "5319e7", "Workstream parent tracking Epic"),
    ("type:sdr", "b60205", "System Design & Distributed Architecture Requirement"),
    ("type:fr", "0052cc", "Functional Product / IDE / Agentic Requirement"),
    ("type:nfr", "fbca04", "Non-Functional Requirement / SLA"),
    ("type:arch-qa", "006b75", "Cross-cutting Wire Protocol, Schema, Chaos or QA Suite"),
    ("priority:p0-critical", "d93f0b", "Highest / Critical path requirement"),
    ("priority:p1-high", "e99695", "High priority requirement"),
    ("priority:p2-medium", "f9d0c4", "Medium priority requirement"),
    ("cos:expedite", "b60205", "Class of Service: Expedite (foundation/security blocker)"),
    ("cos:standard", "0075ca", "Class of Service: Standard flow pull"),
    ("cos:intangible", "c5def5", "Class of Service: Intangible (tech debt / tuning / perf)"),
    ("cos:fixed-date", "d4c5f9", "Class of Service: Fixed-Date (defense / benchmark milestone)"),
    ("tier:core", "0e8a16", "Core FYP & Browser-Native Agentic IDE Tier"),
    ("tier:scale-100k", "5319e7", "100k Concurrency Distributed Benchmark Tier"),
    ("tier:saas", "1d76db", "Commercial Multi-Tier Cloud SaaS Tier"),
    ("tier:enterprise", "000000", "Enterprise VPC / BYOC / Compliance Tier"),
]


def build_all_tickets() -> List[Dict[str, Any]]:
    srs_text = SRS_PATH.read_text(encoding="utf-8")
    extracted = parse_srs_sections(srs_text)

    # Sanity check: verify 100% of expected IDs were extracted
    missing = [rid for rid in REQ_META if rid not in extracted or not extracted[rid][1].strip()]
    if missing:
        raise RuntimeError(f"Failed to extract full text for requirements: {missing}")

    tickets: List[Dict[str, Any]] = []

    # 1. Create the 10 Workstream Epics first
    for epic in EPICS_DEF:
        tickets.append({
            "req_id": epic["id"],
            "title": f"[{epic['id']}] {epic['title']}",
            "parent_epic": None,
            "workstream": epic["workstream"],
            "type": "Epic",
            "priority": epic["priority"],
            "cos": epic["cos"],
            "tier": epic["tier"],
            "flow_order": epic["flow_order"],
            "deps": epic["deps"],
            "initial_status": "Backlog",
            "labels": label_list_for_ticket("Epic", epic["priority"], epic["cos"], epic["tier"]),
            "body": build_epic_issue_body(epic, extracted),
        })

    # 2. Create all 79 granular child tickets ordered cleanly by Epic -> Dependency order
    for epic in EPICS_DEF:
        for rid in epic["children"]:
            meta = REQ_META[rid]
            title_text, raw_body = extracted[rid]
            initial_status = "Ready" if rid in INITIAL_READY_IDS else "Backlog"
            tickets.append({
                "req_id": rid,
                "title": f"[{rid}] {title_text}",
                "parent_epic": epic["id"],
                "workstream": meta[1],
                "type": meta[2],
                "priority": meta[3],
                "cos": meta[4],
                "tier": meta[5],
                "flow_order": meta[6],
                "deps": meta[7],
                "initial_status": initial_status,
                "labels": label_list_for_ticket(meta[2], meta[3], meta[4], meta[5]),
                "body": build_child_issue_body(rid, title_text, raw_body, meta),
            })

    return tickets


# ---------------------------------------------------------------------------
# GitHub CLI / GraphQL Helpers with Retry & Secondary Rate-Limit Backoff
# ---------------------------------------------------------------------------

def run_gh(args: List[str], stdin_data: Optional[str] = None, retries: int = 5) -> str:
    delay = 2.0
    for attempt in range(1, retries + 1):
        proc = subprocess.run(
            ["gh"] + args,
            input=stdin_data,
            text=True,
            encoding="utf-8",
            capture_output=True,
        )
        if proc.returncode == 0:
            return proc.stdout
        err = (proc.stderr or "") + (proc.stdout or "")
        if any(tok in err.lower() for tok in ["secondary rate limit", "rate limit", "502", "503", "504", "timed out", "connection reset"]):
            sleep_s = delay * attempt
            print(f"  [retry {attempt}/{retries}] Rate/transient error, sleeping {sleep_s:.1f}s: {err.strip()[:160]}", flush=True)
            time.sleep(sleep_s)
            delay *= 1.8
            continue
        raise RuntimeError(f"gh {' '.join(args[:4])} failed (exit {proc.returncode}): {err.strip()}")
    raise RuntimeError(f"gh {' '.join(args[:4])} exhausted {retries} retries")


def gh_graphql(query: str, variables: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    payload: Dict[str, Any] = {"query": query}
    if variables:
        payload["variables"] = variables
    out = run_gh(["api", "graphql", "--input", "-"], stdin_data=json.dumps(payload))
    data = json.loads(out)
    if "errors" in data and data["errors"]:
        raise RuntimeError(f"GraphQL error: {json.dumps(data['errors'])}")
    return data["data"]


def gh_rest_json(method: str, endpoint: str, body: Optional[Dict[str, Any]] = None) -> Any:
    args = ["api", "-X", method, endpoint]
    stdin_data = None
    if body is not None:
        args += ["--input", "-"]
        stdin_data = json.dumps(body)
    out = run_gh(args, stdin_data=stdin_data)
    return json.loads(out) if out.strip() else {}


# ---------------------------------------------------------------------------
# Idempotent GitHub Provisioning & Upload Pipeline
# ---------------------------------------------------------------------------

def ensure_labels(repo: str) -> None:
    print(f"[1/6] Ensuring {len(REPO_LABELS)} Scrumban labels on {repo}...", flush=True)
    existing_raw = run_gh(["label", "list", "--repo", repo, "--limit", "200", "--json", "name"])
    existing = {item["name"] for item in json.loads(existing_raw)}
    created = 0
    for name, color, desc in REPO_LABELS:
        if name not in existing:
            run_gh(["label", "create", name, "--repo", repo, "--color", color, "--description", desc])
            created += 1
            time.sleep(0.25)
    print(f"      Labels ready ({created} newly created, {len(REPO_LABELS) - created} already existed).", flush=True)


def ensure_project_and_fields(owner: str, repo: str) -> Dict[str, Any]:
    print(f"[2/6] Ensuring GitHub Project V2 '{PROJECT_TITLE}'...", flush=True)
    plist_raw = run_gh(["project", "list", "--owner", owner, "--limit", "50", "--format", "json"])
    plist = json.loads(plist_raw).get("projects", [])
    proj = next((p for p in plist if p.get("title") == PROJECT_TITLE), None)

    if proj is None:
        created_raw = run_gh(["project", "create", "--owner", owner, "--title", PROJECT_TITLE, "--format", "json"])
        proj = json.loads(created_raw)
        print(f"      Created Project #{proj['number']} ({proj['id']}) -> {proj['url']}", flush=True)
    else:
        print(f"      Reusing existing Project #{proj['number']} ({proj['id']}) -> {proj['url']}", flush=True)

    proj_num = str(proj["number"])
    proj_id = proj["id"]

    # Link project to repo (ignore if already linked)
    try:
        run_gh(["project", "link", proj_num, "--owner", owner, "--repo", repo])
    except RuntimeError as exc:
        if "already" not in str(exc).lower():
            print(f"      Note on project link: {exc}", flush=True)

    # Set Project README with Pure Scrumban WIP Policy (Zero Sprints!)
    readme = (
        "# CollabIDE Phase 2 — Pure Flow-Based Scrumban Board (SRS v3.2)\n\n"
        "> **Methodology:** Pure Flow-Based Scrumban (**ZERO Sprints / ZERO Story Points / ZERO Velocity**)\n"
        "> **Authoritative Spec:** `docs/02_requirements/Phase2_Exhaustive_System_Design_Requirements.md` (SRS v3.2)\n\n"
        "## Board Columns & Explicit WIP Policies\n"
        "| Column | WIP Limit | Policy |\n"
        "| :--- | :---: | :--- |\n"
        "| **Backlog** | Unlimited | Prioritized by Dependency `Flow Order` & `Priority` |\n"
        "| **Ready** | **Min 3 / Max 6** | Replenishment buffer; triggers replenishment pull when < 3; must pass DoR |\n"
        "| **In Progress** | **Max 3** | Strict 1 active ticket per developer; no multitasking |\n"
        "| **Review/Staging** | **Max 3** | Swarm gate: when at 3/3, team swarms PR reviews & QA before pulling new work |\n"
        "| **Done** | Unlimited | Passed all Acceptance Criteria, automated tests, linter, build & DoD |\n\n"
        "## Flow Metrics Tracked (No Velocity)\n"
        "- **Cycle Time:** `In Progress` -> `Done`\n"
        "- **Lead Time:** `Created` -> `Done`\n"
        "- **Throughput:** Completed items per week\n"
        "- **WIP Age:** Days spent in `In Progress` / `Review/Staging`\n"
    )
    gh_graphql(
        """
        mutation($id: ID!, $readme: String!, $shortDesc: String!) {
          updateProjectV2(input: {projectId: $id, readme: $readme, shortDescription: $shortDesc}) {
            projectV2 { id title }
          }
        }
        """,
        {
            "id": proj_id,
            "readme": readme,
            "shortDesc": "CollabIDE Phase 2 SRS v3.2 — Full Browser-Native Agentic IDE & 100k Scale (Pure Scrumban, No Sprints)",
        },
    )

    # Fetch existing fields
    def fetch_fields() -> Dict[str, Any]:
        res = gh_graphql(
            """
            query($id: ID!) {
              node(id: $id) {
                ... on ProjectV2 {
                  fields(first: 50) {
                    nodes {
                      ... on ProjectV2Field { id name dataType }
                      ... on ProjectV2SingleSelectField {
                        id name dataType
                        options { id name }
                      }
                    }
                  }
                }
              }
            }
            """,
            {"id": proj_id},
        )
        return {n["name"]: n for n in res["node"]["fields"]["nodes"] if n}

    fields = fetch_fields()

    # Configure built-in Status field to exact 5 Scrumban columns!
    status_field = fields["Status"]
    existing_status_names = [o["name"] for o in status_field.get("options", [])]
    desired_status_names = [o["name"] for o in SCRUMBAN_STATUS_OPTIONS]
    if existing_status_names != desired_status_names:
        print("      Updating built-in Status columns -> Backlog | Ready | In Progress | Review/Staging | Done...", flush=True)
        gh_graphql(
            """
            mutation($fieldId: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]!) {
              updateProjectV2Field(input: {fieldId: $fieldId, singleSelectOptions: $options}) {
                projectV2Field { ... on ProjectV2SingleSelectField { id options { id name } } }
              }
            }
            """,
            {"fieldId": status_field["id"], "options": SCRUMBAN_STATUS_OPTIONS},
        )

    # Create custom Scrumban fields (ZERO sprint/iteration fields!)
    desired_custom_fields: List[Tuple[str, str, Optional[List[str]]]] = [
        ("Req ID", "TEXT", None),
        ("Workstream", "SINGLE_SELECT", WORKSTREAMS),
        ("Ticket Category", "SINGLE_SELECT", TYPES),
        ("Priority", "SINGLE_SELECT", PRIORITIES),
        ("Class of Service", "SINGLE_SELECT", CLASSES_OF_SERVICE),
        ("Delivery Tier", "SINGLE_SELECT", DELIVERY_TIERS),
        ("Flow Order", "SINGLE_SELECT", FLOW_ORDERS),
        ("Dependencies", "TEXT", None),
    ]

    palette = ["BLUE", "GREEN", "PURPLE", "ORANGE", "RED", "PINK", "YELLOW", "GRAY"]
    for fname, dtype, options in desired_custom_fields:
        if fname not in fields:
            args = ["project", "field-create", proj_num, "--owner", owner, "--name", fname, "--data-type", dtype]
            if options:
                args += ["--single-select-options", "placeholder"]
            run_gh(args)
            time.sleep(0.3)
            print(f"      Created custom field: {fname} ({dtype})", flush=True)

    fields = fetch_fields()
    for fname, dtype, options in desired_custom_fields:
        if dtype != "SINGLE_SELECT" or not options:
            continue
        existing_opts = [o["name"] for o in fields[fname].get("options", [])]
        if existing_opts != options:
            opt_inputs = [
                {"name": name, "color": palette[i % len(palette)], "description": ""}
                for i, name in enumerate(options)
            ]
            gh_graphql(
                """
                mutation($fieldId: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]!) {
                  updateProjectV2Field(input: {fieldId: $fieldId, singleSelectOptions: $options}) {
                    projectV2Field { ... on ProjectV2SingleSelectField { id options { id name } } }
                  }
                }
                """,
                {"fieldId": fields[fname]["id"], "options": opt_inputs},
            )
            print(f"      Synced exact options via GraphQL for field: {fname} ({len(options)} options)", flush=True)
            time.sleep(0.3)

    fields = fetch_fields()
    return {
        "number": int(proj_num),
        "id": proj_id,
        "url": proj["url"],
        "fields": fields,
    }


def fetch_existing_issues(repo: str) -> Dict[str, Dict[str, Any]]:
    """Map req_id prefix '[SDR-01]' -> {number, node_id, url, title} for idempotent sync."""
    existing: Dict[str, Dict[str, Any]] = {}
    page = 1
    while True:
        batch = gh_rest_json("GET", f"repos/{repo}/issues?state=all&per_page=100&page={page}")
        if not batch:
            break
        for iss in batch:
            if "pull_request" in iss:
                continue
            m = re.match(r"^\[([A-Z]+-\d+)\]\s+", iss["title"])
            if m:
                existing[m.group(1)] = {
                    "number": iss["number"],
                    "node_id": iss["node_id"],
                    "url": iss["html_url"],
                    "title": iss["title"],
                }
        if len(batch) < 100:
            break
        page += 1
    return existing


def upload_issues(repo: str, tickets: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
    print(f"[3/6] Uploading {len(tickets)} exhaustive issues to {repo} (idempotent, rate-safe)...", flush=True)
    issue_map = fetch_existing_issues(repo)
    created_count = 0

    for idx, t in enumerate(tickets, start=1):
        rid = t["req_id"]
        if rid in issue_map:
            print(f"      [{idx:02d}/{len(tickets)}] Exists: #{issue_map[rid]['number']} {t['title'][:72]}", flush=True)
            continue

        res = gh_rest_json(
            "POST",
            f"repos/{repo}/issues",
            {
                "title": t["title"],
                "body": t["body"],
                "labels": t["labels"],
            },
        )
        issue_map[rid] = {
            "number": res["number"],
            "node_id": res["node_id"],
            "url": res["html_url"],
            "title": res["title"],
        }
        created_count += 1
        print(f"      [{idx:02d}/{len(tickets)}] Created #{res['number']}: {t['title'][:72]}", flush=True)
        # Polite pacing (~1.1s/issue) avoids GitHub secondary rate limit completely
        time.sleep(1.1)

    print(f"      Issues ready ({created_count} newly created, {len(tickets) - created_count} reused).", flush=True)
    return issue_map


def link_native_sub_issues(tickets: List[Dict[str, Any]], issue_map: Dict[str, Dict[str, Any]]) -> None:
    print("[4/6] Linking 79 child issues as Native GitHub Sub-Issues under EPIC-01..EPIC-10...", flush=True)
    linked = 0
    skipped = 0
    for t in tickets:
        parent_id = t.get("parent_epic")
        if not parent_id:
            continue
        p_node = issue_map[parent_id]["node_id"]
        c_node = issue_map[t["req_id"]]["node_id"]
        try:
            gh_graphql(
                """
                mutation($parentId: ID!, $childId: ID!) {
                  addSubIssue(input: {issueId: $parentId, subIssueId: $childId}) {
                    issue { number }
                    subIssue { number }
                  }
                }
                """,
                {"parentId": p_node, "childId": c_node},
            )
            linked += 1
            time.sleep(0.35)
        except RuntimeError as exc:
            msg = str(exc).lower()
            if "already" in msg or "duplicate" in msg or "sub-issue" in msg:
                skipped += 1
            else:
                raise
    print(f"      Sub-issue hierarchy linked ({linked} new links, {skipped} already linked).", flush=True)


def sync_project_items_and_fields(
    project: Dict[str, Any],
    tickets: List[Dict[str, Any]],
    issue_map: Dict[str, Dict[str, Any]],
) -> None:
    proj_id = project["id"]
    fields = project["fields"]

    print(f"[5/6] Adding all {len(tickets)} issues to Project #{project['number']} and setting Scrumban fields...", flush=True)

    # Fetch existing project items (content.id -> item.id) for idempotency
    existing_items: Dict[str, str] = {}
    cursor: Optional[str] = None
    while True:
        res = gh_graphql(
            """
            query($id: ID!, $after: String) {
              node(id: $id) {
                ... on ProjectV2 {
                  items(first: 100, after: $after) {
                    pageInfo { hasNextPage endCursor }
                    nodes {
                      id
                      content { ... on Issue { id } }
                    }
                  }
                }
              }
            }
            """,
            {"id": proj_id, "after": cursor},
        )
        items_conn = res["node"]["items"]
        for node in items_conn["nodes"]:
            if node and node.get("content") and node["content"].get("id"):
                existing_items[node["content"]["id"]] = node["id"]
        if not items_conn["pageInfo"]["hasNextPage"]:
            break
        cursor = items_conn["pageInfo"]["endCursor"]

    def opt_id(field_name: str, opt_name: str) -> str:
        f = fields[field_name]
        for o in f.get("options", []):
            if o["name"] == opt_name:
                return o["id"]
        raise KeyError(f"Option '{opt_name}' not found on field '{field_name}'")

    for idx, t in enumerate(tickets, start=1):
        rid = t["req_id"]
        issue_node_id = issue_map[rid]["node_id"]

        if issue_node_id in existing_items:
            item_id = existing_items[issue_node_id]
        else:
            add_res = gh_graphql(
                """
                mutation($projId: ID!, $contentId: ID!) {
                  addProjectV2ItemById(input: {projectId: $projId, contentId: $contentId}) {
                    item { id }
                  }
                }
                """,
                {"projId": proj_id, "contentId": issue_node_id},
            )
            item_id = add_res["addProjectV2ItemById"]["item"]["id"]
            existing_items[issue_node_id] = item_id

        # Batch ALL 9 field updates in ONE GraphQL mutation per item!
        gh_graphql(
            """
            mutation(
              $projId: ID!, $itemId: ID!,
              $fStatus: ID!, $vStatus: String!,
              $fReqId: ID!, $vReqId: String!,
              $fWorkstream: ID!, $vWorkstream: String!,
              $fType: ID!, $vType: String!,
              $fPriority: ID!, $vPriority: String!,
              $fCos: ID!, $vCos: String!,
              $fTier: ID!, $vTier: String!,
              $fFlow: ID!, $vFlow: String!,
              $fDeps: ID!, $vDeps: String!
            ) {
              uStatus: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fStatus, value: {singleSelectOptionId: $vStatus}}) { projectV2Item { id } }
              uReqId: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fReqId, value: {text: $vReqId}}) { projectV2Item { id } }
              uWorkstream: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fWorkstream, value: {singleSelectOptionId: $vWorkstream}}) { projectV2Item { id } }
              uType: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fType, value: {singleSelectOptionId: $vType}}) { projectV2Item { id } }
              uPriority: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fPriority, value: {singleSelectOptionId: $vPriority}}) { projectV2Item { id } }
              uCos: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fCos, value: {singleSelectOptionId: $vCos}}) { projectV2Item { id } }
              uTier: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fTier, value: {singleSelectOptionId: $vTier}}) { projectV2Item { id } }
              uFlow: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fFlow, value: {singleSelectOptionId: $vFlow}}) { projectV2Item { id } }
              uDeps: updateProjectV2ItemFieldValue(input: {projectId: $projId, itemId: $itemId, fieldId: $fDeps, value: {text: $vDeps}}) { projectV2Item { id } }
            }
            """,
            {
                "projId": proj_id,
                "itemId": item_id,
                "fStatus": fields["Status"]["id"],
                "vStatus": opt_id("Status", t["initial_status"]),
                "fReqId": fields["Req ID"]["id"],
                "vReqId": rid,
                "fWorkstream": fields["Workstream"]["id"],
                "vWorkstream": opt_id("Workstream", t["workstream"]),
                "fType": fields["Ticket Category"]["id"],
                "vType": opt_id("Ticket Category", t["type"]),
                "fPriority": fields["Priority"]["id"],
                "vPriority": opt_id("Priority", t["priority"]),
                "fCos": fields["Class of Service"]["id"],
                "vCos": opt_id("Class of Service", t["cos"]),
                "fTier": fields["Delivery Tier"]["id"],
                "vTier": opt_id("Delivery Tier", t["tier"]),
                "fFlow": fields["Flow Order"]["id"],
                "vFlow": opt_id("Flow Order", t["flow_order"]),
                "fDeps": fields["Dependencies"]["id"],
                "vDeps": t["deps"],
            },
        )
        if idx % 10 == 0 or idx == len(tickets):
            print(f"      Synced {idx}/{len(tickets)} project items & Scrumban fields...", flush=True)
        time.sleep(0.35)


def update_epic_bodies_with_issue_links(
    repo: str,
    tickets: List[Dict[str, Any]],
    issue_map: Dict[str, Dict[str, Any]],
) -> None:
    """Enrich Epic bodies with real clickable #issue numbers for every child ticket."""
    print("[6/6] Updating Epic checklists with live GitHub #issue links...", flush=True)
    for t in tickets:
        if t["type"] != "Epic":
            continue
        body = t["body"]
        for cid, info in issue_map.items():
            body = body.replace(f"**`[{cid}]`**", f"**`[{cid}]`** (#{info['number']})")
        epic_num = issue_map[t["req_id"]]["number"]
        gh_rest_json("PATCH", f"repos/{repo}/issues/{epic_num}", {"body": body})
        time.sleep(0.4)
    print("      All 10 Epic tracking bodies updated with clickable child issue links!", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate & upload CollabIDE Phase 2 SRS v3.2 Scrumban tickets to GitHub Projects V2.")
    parser.add_argument("--dry-run", action="store_true", help="Parse SRS and write JSON manifest without calling GitHub API.")
    parser.add_argument("--upload", action="store_true", help="Upload all tickets and configure GitHub Project V2 board.")
    parser.add_argument("--owner", default=DEFAULT_OWNER)
    parser.add_argument("--repo", default=DEFAULT_REPO)
    args = parser.parse_args()

    if not args.dry_run and not args.upload:
        parser.error("Specify --dry-run or --upload")

    tickets = build_all_tickets()
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(
        json.dumps(
            {
                "methodology": "Pure Flow-Based Scrumban (Zero Sprints / Zero Story Points)",
                "srs_version": "v3.2",
                "project_title": PROJECT_TITLE,
                "total_tickets": len(tickets),
                "columns": SCRUMBAN_STATUS_OPTIONS,
                "tickets": tickets,
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    by_type: Dict[str, int] = {}
    by_status: Dict[str, int] = {}
    for t in tickets:
        by_type[t["type"]] = by_type.get(t["type"], 0) + 1
        by_status[t["initial_status"]] = by_status.get(t["initial_status"], 0) + 1

    print(f"Manifest exported -> {MANIFEST_PATH}", flush=True)
    print(f"Total tickets: {len(tickets)} | By Type: {by_type} | Initial Status: {by_status}", flush=True)

    # Verify zero sprint references inside ticket metadata
    bad_sprint_titles = [t["req_id"] for t in tickets if "sprint" in t["title"].lower()]
    if bad_sprint_titles:
        raise RuntimeError(f"Sprint term found in titles: {bad_sprint_titles}")

    if args.dry_run:
        min_body = min(len(t["body"]) for t in tickets)
        max_body = max(len(t["body"]) for t in tickets)
        print(f"Dry-run validation PASSED! Body char range: {min_body}..{max_body} chars.", flush=True)
        return

    ensure_labels(args.repo)
    project = ensure_project_and_fields(args.owner, args.repo)
    issue_map = upload_issues(args.repo, tickets)
    link_native_sub_issues(tickets, issue_map)
    sync_project_items_and_fields(project, tickets, issue_map)
    update_epic_bodies_with_issue_links(args.repo, tickets, issue_map)

    # Save enriched manifest with live GitHub issue URLs & project URL
    for t in tickets:
        info = issue_map[t["req_id"]]
        t["github_issue_number"] = info["number"]
        t["github_issue_url"] = info["url"]

    MANIFEST_PATH.write_text(
        json.dumps(
            {
                "methodology": "Pure Flow-Based Scrumban (Zero Sprints / Zero Story Points)",
                "srs_version": "v3.2",
                "project_title": PROJECT_TITLE,
                "project_number": project["number"],
                "project_url": project["url"],
                "repo": args.repo,
                "total_tickets": len(tickets),
                "columns": SCRUMBAN_STATUS_OPTIONS,
                "tickets": tickets,
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    print("\n============================================================", flush=True)
    print(f"SUCCESS! All {len(tickets)} Scrumban tickets live on GitHub!", flush=True)
    print(f"Project Board URL: {project['url']}", flush=True)
    print(f"Repository Issues: https://github.com/{args.repo}/issues", flush=True)
    print("============================================================", flush=True)


if __name__ == "__main__":
    main()
