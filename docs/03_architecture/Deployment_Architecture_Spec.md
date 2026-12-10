# CollabIDE Production Deployment & Scale Architecture (v2 Master Spec)

| Version | Date       | Author (Softex Agent ID) | Description of Changes                                                                 | Status   |
| :------ | :--------- | :----------------------- | :------------------------------------------------------------------------------------- | :------- |
| v2.0    | 2026-10-12 | `system_architect`       | Unified dual-profile architecture: Hetzner Demo Profile + EKS 100k Benchmark Profile. | Approved |

---

## 1. Executive Summary & Dual-Profile Strategy

CollabIDE operates as a **single codebase with two distinct deployment profiles**:

1. **Demo Profile (FYP Defense & Day-to-Day Demo):**
   - Packaged in a unified `docker-compose.demo.yml`.
   - Runs on a single low-cost Hetzner or local Linux server (< 4GB RAM total).
   - Serves the frontend, REST API, single Envoy/Nginx proxy, single Realtime node, local Redis, and containerized workspace sandboxes.
   - Purpose: Zero-cost, 100% reliable live demonstration for academic evaluation and portfolio showcase.

2. **Benchmark Profile (100k Concurrency Validation):**
   - Deployed on AWS Elastic Kubernetes Service (EKS) using Spot EC2 instances.
   - Orchestrates an Envoy proxy fleet with consistent ring-hashing, horizontally autoscaled Realtime pods, sharded Redis, and distributed k6 load runners.
   - Purpose: Spun up on-demand for a 1–2 hour benchmark run (< $4 total cloud cost) to produce P99 latency heatmaps, saturation metrics, and system design case study data.

---

## 2. End-to-End System Topology

```mermaid
graph TD
    subgraph "Clients / Load Tier"
        Browser["Browser Client (React + Monaco + Yjs)"]
        K6["Distributed k6 Runner Fleet (100k Virtual Users)"]
    end

    subgraph "Control Plane (Stateless Auth & Workspaces)"
        REST["REST API (Express / RS256 JWT)<br>• Login & Workspace DB Lookups<br>• Issues short-lived WS Tickets"]
        MongoAuth["MongoDB Atlas<br>(Users, Workspaces, Metadata)"]
    end

    subgraph "Data Plane (High-Concurrency Realtime Ingress)"
        NLB["AWS Network Load Balancer (NLB L4)"]
        Envoy["Envoy Proxy Fleet<br>• TLS Offloading<br>• Ring-Hash on '?roomId'<br>• Connection Rate Limiting"]
    end

    subgraph "Realtime Worker Cluster (EKS / Docker)"
        Pod1["Realtime Pod 1<br>(Yjs Room A Doc in RAM)"]
        Pod2["Realtime Pod 2<br>(Yjs Room B Doc in RAM)"]
        PodN["Realtime Pod N (~2.5k conns ea)"]
    end

    subgraph "Off-Hot-Path Data & Coordination"
        RedisSharded["Redis Sharded Cluster<br>(Presence & Re-hash Stragglers only)"]
        MongoUpdates["MongoDB Atlas<br>(Debounced Update Log & Snapshots)"]
    end

    subgraph "Isolated Workspaces (Off Hot Path)"
        RunnerQueue["Execution Job Queue"]
        WorkspacePods["Containerized Workspace / Judge0<br>(xterm PTY & Sandboxed Runner)"]
    end

    %% Flow
    Browser -->|"1. HTTP POST /auth/join"| REST
    REST <--> MongoAuth
    REST -.->|"2. Short-lived signed Ticket"| Browser

    Browser & K6 -->|"3. WSS + Ticket"| NLB
    NLB --> Envoy
    Envoy -->|"Consistent Ring Hash (?roomId)"| Pod1 & Pod2 & PodN

    Pod1 & Pod2 & PodN <-->|"Presence Only (Off Hot Path)"| RedisSharded
    Pod1 & Pod2 & PodN -->|"Batched Flush every 10s"| MongoUpdates

    Browser -.->|"Interactive Terminal & Code Run"| RunnerQueue
    RunnerQueue --> WorkspacePods
```

---

## 3. Core Architectural Upgrades (Lessons from Slack, Discord & Figma)

### 3.1 Control Plane vs. Data Plane Split
- **The Problem:** In naive architectures, the WebSocket server queries the database on every connection. A 20k-client reconnect storm triggers 20k database reads, crashing MongoDB Atlas.
- **The Solution:** The REST API performs authentication, workspace permissions, and database lookups once, issuing an RS256-signed ticket `{roomId, userId, exp}` with a 60-second TTL. The Realtime pod validates the signature locally using the public key—**zero database lookups on connect**.

### 3.2 Envoy Room Ownership & Ring-Hashing
- **The Problem:** Broadcasting every keystroke across a shared Redis Pub/Sub cluster causes an $O(N \times M)$ broadcast storm that saturates Redis single-threaded CPU at scale.
- **The Solution:** Envoy applies consistent ring-hashing to the `?roomId` query parameter. All collaborators editing the same file land on the **same realtime pod**. The owner pod keeps the live Yjs document in memory. Keystroke synchronization occurs entirely in pod memory, bypassing Redis for live edits. Redis is used only for presence and rare re-hash stragglers.

### 3.3 Two-Tier State Synchronization
- **Tier 1 (Hot In-Memory):** The active Yjs CRDT document resides in Node.js RAM while users are active in the room. Evicted 60 seconds after the last user departs.
- **Tier 2 (Durable Storage):** Edits are appended to an in-memory buffer and flushed to MongoDB Atlas in background batches every 10 seconds. Periodically compacted into full document snapshots. Loading a room requires only the latest snapshot plus any newer updates.

### 3.4 Traffic Priority & Backpressure
- **Document Edits:** Strictly prioritized and never dropped.
- **Cursor & Presence:** Throttled to 10–15 Hz. If a client's socket buffer exceeds 64KB (`socket.bufferedAmount > 65536`), cursor packets are dropped immediately to preserve document synchronization integrity.
- **Native Binary Wire Protocol:** `perMessageDeflate` (zlib) is disabled to prevent CPU starvation. Messages are transmitted as native `Uint8Array` binary buffers.

---

## 4. Cloud IDE Feature Isolation (Off the Hot Path)

All interactive IDE services from Phase 1/Phase 2 remain fully functional but are strictly decoupled from the realtime synchronization loop:

| Service | Mechanism | Isolation Boundary |
| :--- | :--- | :--- |
| **Interactive Terminal** | `node-pty` over WebSocket + `xterm.js` | Runs inside dedicated workspace container; zero impact on document editing thread. |
| **Code Execution** | Judge0 / isolated Docker runner | Dispatched via asynchronous queue; memory capped at 512MB, CPU capped at 1 vCPU. |
| **Language Server (LSP)** | Monaco Language Client + JSON-RPC | Out-of-process language server communicates via decoupled worker/socket. |
| **Git & File Operations** | Node Git worker + lazy-loaded virtual tree | Virtualized via `react-window` with lazy child expansion; memory stays under 60MB in browser. |

---

## 5. Linux Kernel Tuning for 100k Sockets (`/etc/sysctl.conf`)

Configured in the EKS node launch template to overcome the C100K operating system limits:

```ini
# Maximum open file descriptors
fs.file-max = 2097152

# TCP socket backlog queues
net.core.somaxconn = 65535
net.ipv4.tcp_max_syn_backlog = 65535

# Fast TCP connection reuse
net.ipv4.tcp_tw_reuse = 1
net.ipv4.tcp_fin_timeout = 15

# Ephemeral port range expansion
net.ipv4.ip_local_port_range = 1024 65535

# Memory buffers for TCP read/write (min, default, max bytes)
net.ipv4.tcp_rmem = 4096 16384 131072
net.ipv4.tcp_wmem = 4096 16384 131072
```

---

## 6. Implementation & Validation Roadmap

1. **Sprint 1 (Core Data/Control Plane Split):** Implement RS256 ticket auth, binary Yjs serialization, debounced MongoDB batch snapshotting, and Prometheus `/metrics` exporter.
2. **Sprint 2 (Resilience & Reconnection):** Implement client exponential backoff with jitter, Yjs state-vector resynchronization, and cursor throttling/backpressure.
3. **Sprint 3 (Hetzner FYP Demo Profile):** Package `docker-compose.demo.yml` with terminal PTY, Monaco LSP, Git UI, and sandboxed runner for university supervisor evaluation.
4. **Sprint 4 (EKS 100k Benchmark Profile):** Deploy Envoy ring-hash fleet on EKS Spot instances, launch distributed k6 runners, execute 100k concurrency test, and export Grafana latency heatmaps for CV portfolio case study.
