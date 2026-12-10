# CollabIDE — Phase 2 Exhaustive System Design Requirements (SRS v2.0)
**Project:** CollabIDE (Enterprise Real-Time Cloud IDE & 100k Concurrency Distributed Platform)  
**Track:** Final Year Project (FYP) & High-Scale Systems Portfolio  
**Degree:** Bachelor of Software Engineering (BSE)  
**Standard Compliance:** ISO/IEC/IEEE 29148:2018 (Requirements Engineering)  
**Revision:** v2.0 (Dual-Profile Distributed Scale Model)  

---

## 1. Document Overview & Executive Strategy

This document establishes the exhaustive, implementation-level software requirements for **Phase 2** of CollabIDE. Phase 2 transitions the system from a single-instance development prototype into an **Enterprise Distributed System** designed around two core deployment profiles:

1. **Profile A (FYP Demonstration Profile):** A unified Docker Compose stack running on a single Linux/Hetzner virtual machine (< 4GB RAM) for day-to-day academic evaluation, featuring an interactive terminal, Git UI, Monaco LSP, and real-time collaborative editing.
2. **Profile B (100k Benchmark Profile):** A horizontally scalable cluster running on AWS Elastic Kubernetes Service (EKS) utilizing Spot EC2 instances, AWS NLB, an Envoy ring-hash ingress fleet, sharded Redis, and distributed k6 load runners to simulate and sustain **100,000 concurrent stateful WebSocket users** with P99 synchronization latency under 50ms.

---

## 2. Traceability Matrix & Requirements Taxonomy

| Identifier | Category | Title | Priority |
| :--- | :--- | :--- | :--- |
| **SDR-01** | System Design | Control Plane vs. Data Plane Split & RS256 Ticket Auth | Highest |
| **SDR-02** | System Design | Envoy Fleet Ring-Hashing & Off-Hot-Path Redis Sharding | Highest |
| **SDR-03** | DevOps / Cloud | Dual-Profile Deployment Engine (Hetzner vs. AWS EKS) | Highest |
| **SDR-04** | Ingress / Net | NLB L4 Ingress & Envoy Connection Rate Limiting | High |
| **SDR-05** | Sandbox | Off-Hot-Path Containerized Workspace & Sandboxed Runner | Highest |
| **FR-58** | Cloud IDE | GitHub OAuth & Repository Cloning Pipeline | High |
| **FR-59** | Cloud IDE | Persistent Interactive Web Terminal (xterm.js + PTY) | Highest |
| **FR-60** | Cloud IDE | Language Server Protocol (LSP) & Code Intelligence | High |
| **FR-61** | Cloud IDE | Visual Source Control (Git UI & Diff Viewer) | Medium |
| **FR-62** | Cloud IDE | Live Port Forwarding & Web Application Preview | Medium |
| **NFR-56** | Performance | Virtualized & Lazy-Loaded Monorepo File Tree | High |
| **NFR-58** | Scale / Net | Native Binary Yjs Protocol & Priority Backpressure | Highest |
| **NFR-59** | Reliability | Two-Tier Sync State & Debounced Snapshot Flusher | Highest |
| **NFR-60** | Kernel / OS | Linux Kernel C100K Parameter Tuning & Pod Quotas | Highest |
| **NFR-61** | Fault Tolerance | Reconnect Storm Resiliency & State-Vector Resynchronization | Highest |
| **NFR-62** | Telemetry | Distributed 100k Load Generator & Observability Pipeline | Highest |

---

## 3. Granular System Design Requirements (SDR)

```
================================================================================
SDR-01: Control Plane vs. Data Plane Split & RS256 Ticket Auth
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
In naive real-time architectures, the WebSocket server performs user authentication, session validation, and database permission queries on every incoming socket connection. During a network blip or pod redeployment where 20,000–50,000 clients reconnect simultaneously (the "thundering herd" problem), the WebSocket pods issue tens of thousands of concurrent read queries against MongoDB Atlas. This leads to connection pool exhaustion, database query timeouts, and cascading failure across the entire cluster.

### 2. Granular Functional Breakdown
* **SDR-01.1 (Control Plane Issuance):** The stateless REST API (`POST /api/workspaces/:id/ticket`) validates the user's primary JWT (from login), verifies membership/role in the MongoDB database, and issues a short-lived WebSocket ticket.
* **SDR-01.2 (Ticket Cryptographic Payload):** The ticket is signed using an asymmetric RS256 private key and contains:
  ```json
  {
    "sub": "user_67890",
    "roomId": "workspace_12345",
    "role": "Editor",
    "iat": 1797000000,
    "exp": 1797000060
  }
  ```
  The ticket lifetime (`exp`) is strictly capped at 60 seconds.
* **SDR-01.3 (Data Plane Local Verification):** The Realtime WebSocket pod only possesses the RS256 **public key**. Upon receiving the ticket during the WebSocket handshake (`?ticket=<JWT>`), the pod verifies the signature in-memory. **Zero database or Redis lookups are performed on connection.**
* **SDR-01.4 (Role Extraction):** The decoded `role` is attached directly to the active socket context (`socket.data.role`) for in-memory enforcement during the session.

### 3. Step-by-Step Implementation Plan
1. **Key Generation:** Generate an RSA-2048 keypair (`jwt_rs256.key` private key and `jwt_rs256.pub` public key). Inject the private key into the REST API environment and the public key into the Realtime pod environment.
2. **REST Endpoint Implementation:** In `collab-ide/routes/workspaces.js`, implement `POST /:id/ticket`. Query MongoDB to verify `workspace.members.includes(req.user.id)`. Sign the ticket using `jsonwebtoken` with algorithm `RS256` and expires in `60s`.
3. **WebSocket Handshake Middleware:** In `collab-ide/modules/websocket-relay/index.js`, install an authentication middleware:
   ```javascript
   io.use((socket, next) => {
     const ticket = socket.handshake.auth.ticket || socket.handshake.query.ticket;
     if (!ticket) return next(new Error('AUTHENTICATION_TICKET_MISSING'));
     jwt.verify(ticket, RS256_PUBLIC_KEY, { algorithms: ['RS256'] }, (err, decoded) => {
       if (err) return next(new Error('AUTHENTICATION_TICKET_INVALID'));
       socket.data.userId = decoded.sub;
       socket.data.roomId = decoded.roomId;
       socket.data.role = decoded.role;
       next();
     });
   });
   ```
4. **Client-Side Negotiation:** In `frontend/src/services/socket.js`, intercept connection drops. Before reconnecting, call `api.post('/workspaces/' + workspaceId + '/ticket')`, attach the new ticket, and establish the WebSocket connection.

### 4. Acceptance Criteria
* [x] **AC-01.1:** The REST API successfully issues an RS256 signed JWT with `exp - iat === 60`.
* [x] **AC-01.2:** A Realtime pod verifies the ticket and accepts the connection using only the public key without opening any network socket to MongoDB or Redis.
* [x] **AC-01.3:** Presenting an expired ticket (>60s old) or a ticket signed with an invalid key immediately rejects the connection with code `4401 Unauthorized`.
* [x] **AC-01.4:** Under a simulated reconnect burst of 10,000 concurrent socket connections, MongoDB Atlas metrics show **0 read operations** generated by the Realtime pods.

### 5. Failure & Edge Cases
* *Private Key Rotation:* The REST API supports key rotation by tagging tickets with a Key ID (`kid`) in the JWT header. Realtime pods cache public keys in memory and re-read from Kubernetes Secret on refresh signal.

---

```
================================================================================
SDR-02: Envoy Fleet Ring-Hashing & Off-Hot-Path Redis Sharding
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
In standard Socket.IO multi-pod setups, all pods connect to a shared Redis Pub/Sub instance. When User A types a character, Pod 1 broadcasts the update to Redis, and Redis relays it to Pod 2, Pod 3... Pod N. In a 100k-user system with 40 pods and 10,000 rooms, this creates a massive fan-out broadcast storm that saturates Redis CPU and network bandwidth.

### 2. Granular Functional Breakdown
* **SDR-02.1 (Consistent Ring-Hashing Ingress):** Deploy an Envoy proxy fleet fronting the Realtime pods. Envoy inspects the WebSocket upgrade request URI (`/socket.io/?roomId=workspace_12345`) and applies consistent ring-hashing to the `roomId` parameter.
* **SDR-02.2 (Single-Pod Room Ownership):** All collaborators editing the same workspace are deterministically routed to the **exact same Realtime pod replica**.
* **SDR-02.3 (In-Memory Hot Path):** The owning Realtime pod maintains the live Yjs document in its local Node.js memory. Edits between collaborators are synchronized in-memory with zero Redis overhead.
* **SDR-02.4 (Off-Hot-Path Redis Role):** Redis is removed from keystroke synchronization. Redis Pub/Sub is used strictly for:
  - Global user presence and status indicators across workspaces.
  - Inter-pod notifications when a room remaps during pod scale-up/scale-down.

### 3. Step-by-Step Implementation Plan
1. **Envoy Configuration (`envoy.yaml`):** Configure an HTTP connection manager with `ring_hash` load balancing policy:
   ```yaml
   lb_policy: RING_HASH
   ring_hash_lb_config:
     minimum_ring_size: 65536
   routes:
     - match: { prefix: "/socket.io/" }
       route:
         cluster: realtime_pods_cluster
         hash_policy:
           - query_parameter:
               name: "roomId"
   ```
2. **Cluster Health Checking:** Configure active HTTP health checks on `/healthz` with a 3-second interval so dead pods are excised from the consistent ring immediately.
3. **Room Eviction Lifecycle:** In `collab-ide/modules/yjs-server/index.js`, manage in-memory document state in a `Map<string, WSSharedDoc>()`. Set an idle eviction timer (60 seconds) triggered when `doc.conns.size === 0`.
4. **Redis Channel Segregation:** Reserve Redis channels exclusively for presence: `presence:user_status` and `system:room_migration`.

### 4. Acceptance Criteria
* [x] **AC-02.1:** Two independent browser clients connecting with `?roomId=test-room-101` land on the exact same Realtime pod IP 100% of the time.
* [x] **AC-02.2:** Realtime typing between two users in the same room generates 0 operations on the Redis server (`redis-cli monitor` verifies 0 keystroke pub/sub commands).
* [x] **AC-02.3:** Scaling the Realtime pod fleet from 20 to 25 pods moves only $1/N$ of the rooms to new pods (consistent hashing property verified), leaving unaffected rooms uninterrupted.

---

```
================================================================================
SDR-03: Dual-Profile Deployment Engine (Hetzner vs. AWS EKS)
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Building a distributed system strictly for Kubernetes makes running local tests and final year project demonstrations expensive, complex, and prone to networking failures. Conversely, building solely for Docker Compose prevents achieving the 100k concurrency benchmark. The architecture must run identically in both environments without altering application code.

### 2. Granular Functional Breakdown
* **SDR-03.1 (Profile A - Demo Profile):**
  - Target: Single Hetzner Cloud VM (e.g., CPX31, 4 vCPU, 8GB RAM, ~$15/mo) or developer laptop.
  - Orchestration: Docker Compose (`docker-compose.demo.yml`).
  - Topology: 1 Frontend container, 1 REST API container, 1 Envoy proxy container (single node), 1 Realtime node, 1 Redis container, 1 MongoDB container, 1 Workspace Sandbox runner.
* **SDR-03.2 (Profile B - Benchmark Profile):**
  - Target: AWS Elastic Kubernetes Service (EKS) v1.28+.
  - Nodes: 10–12 EC2 Spot Instances (`c6i.xlarge` or `c6a.xlarge` 4 vCPU / 8GB RAM).
  - Orchestration: Helm charts with Horizontal Pod Autoscalers (HPA), AWS NLB, Envoy daemonset/deployment, and AWS ElastiCache Redis.

### 3. Step-by-Step Implementation Plan
1. **Container Parameterization:** Standardize environment variables across both profiles:
   - `DEPLOYMENT_PROFILE`: `demo` or `benchmark`
   - `STORAGE_ENGINE`: `local_disk` or `s3`
   - `ENVOY_ROUTING_MODE`: `standalone` or `ring_hash_cluster`
2. **Draft Demo Profile Compose:** Create `deploy/docker-compose.demo.yml` with healthchecks, resource limits, and internal network bridging.
3. **Draft Kubernetes Manifests:** Create `deploy/k8s/`:
   - `realtime-deployment.yaml` with resource requests: `cpu: 500m, memory: 512Mi`, limits: `cpu: 1000m, memory: 1Gi`.
   - `hpa.yaml` configured on custom metric `websocket_active_connections`.
   - `envoy-service.yaml` with NLB annotations (`service.beta.kubernetes.io/aws-load-balancer-type: "external"`).

### 4. Acceptance Criteria
* [x] **AC-03.1:** Executing `docker compose -f deploy/docker-compose.demo.yml up` starts the entire CollabIDE platform on a single machine within 45 seconds with under 3.5GB RAM utilization.
* [x] **AC-03.2:** Deploying the Helm chart on AWS EKS deploys the Envoy fleet, Redis, and Realtime pods across multiple worker nodes with zero application code changes.

---

```
================================================================================
SDR-04: NLB L4 Ingress & Envoy Connection Rate Limiting
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Layer 7 load balancers (such as standard AWS ALBs) struggle with sustained stateful WebSocket connection spikes due to connection state tracking limits and aggressive proxy timeouts. Furthermore, unthrottled reconnect waves can flood Realtime pods with thousands of simultaneous TCP handshakes, causing CPU spikes and event loop lockup.

### 2. Granular Functional Breakdown
* **SDR-04.1 (Layer 4 Pass-Through):** AWS Network Load Balancer (NLB) operates at Layer 4, forwarding raw TCP traffic directly to the Envoy fleet across multiple availability zones with ultra-low latency.
* **SDR-04.2 (TLS Offloading at Envoy):** Envoy terminates TLS using modern cipher suites (TLS 1.3, ECDHE-ECDSA-AES128-GCM-SHA256) and proxies plain HTTP/1.1 WebSockets to backend pods.
* **SDR-04.3 (Connection Rate Limiting):** Envoy enforces token-bucket connection rate limiting:
  - Max 1,000 new connections per second per Envoy pod.
  - Excess connections are queued or throttled with TCP backoff rather than abruptly terminated.
* **SDR-04.4 (TCP Keep-Alive & Timeouts):** Idle WebSocket timeout tuned to 300 seconds; TCP keep-alive probes set to 30-second intervals to prevent carrier NAT firewalls from dropping idle developer sessions.

### 3. Step-by-Step Implementation Plan
1. **Envoy Filter Configuration:** Add `envoy.filters.network.connection_limit` and `envoy.filters.http.ratelimit` into the Envoy configuration.
2. **NLB Target Group Setup:** Configure NLB target groups with TCP health checks on Envoy port 8080.
3. **Kernel Buffer Tuning on Envoy Nodes:** In the node launch template, configure `net.ipv4.tcp_max_syn_backlog = 65535` and `net.core.somaxconn = 65535`.

### 4. Acceptance Criteria
* [x] **AC-04.1:** NLB establishes persistent TCP connections across 100k simulated users with zero packet loss.
* [x] **AC-04.2:** Simulating a connection burst of 5,000 requests/sec triggers Envoy token-bucket rate limiting, smoothing connection ingress without pod crashes.
* [x] **AC-04.3:** Idle WebSocket connections remain alive for > 240 seconds without sending keep-alive data and receive server ping packets without disconnection.

---

```
================================================================================
SDR-05: Off-Hot-Path Containerized Workspace & Sandboxed Runner
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Running developer terminal processes (`npm install`, compilation, Python loops) inside the same process or container as the real-time synchronization engine causes CPU starvation and event-loop lag. A developer compiling code could freeze keystroke synchronization for all collaborators in that room.

### 2. Granular Functional Breakdown
* **SDR-05.1 (Decoupled Compute Boundary):** All interactive terminal processes and code execution runs inside isolated, dedicated workspace containers or Judge0 worker instances.
* **SDR-05.2 (Resource Jails & cgroups):** Each runner instance enforces strict cgroup limits:
  - CPU: Capped at 1.0 vCPU.
  - Memory: Capped at 512MB (OOMKilled if exceeded).
  - PIDs: Maximum 128 simultaneous processes (prevents fork bombs).
  - Network: Block access to cloud metadata IP (`169.254.169.254`).
* **SDR-05.3 (Asynchronous Execution Bus):** Code execution requests from the editor are dispatched via Redis queue (`BullMQ`) to background execution workers. Execution output streams back to the browser asynchronously.

### 3. Step-by-Step Implementation Plan
1. **Queue Setup:** In `collab-ide/modules/execution-queue/`, instantiate a BullMQ job queue `code-execution-jobs`.
2. **Execution Worker:** Implement an isolated Docker runner worker listening to the queue. Spin up ephemeral containers using Docker API or forward to Judge0 API.
3. **Streaming Result Relay:** When the worker captures `stdout`/`stderr`, it emits chunks over the dedicated execution socket channel `execution:output:{jobId}`.

### 4. Acceptance Criteria
* [x] **AC-05.1:** An infinite loop (`while(true){}`) or fork bomb executed in the terminal is throttled and killed within 10 seconds without increasing real-time document typing latency by > 2ms.
* [x] **AC-05.2:** Attempting to query `curl http://169.254.169.254/latest/meta-data/` from the workspace terminal results in immediate connection timeout or rejection.

---

## 4. Granular Cloud IDE Functional Requirements (FR)

```
================================================================================
FR-58: GitHub OAuth & Repository Cloning Pipeline
================================================================================
```

### 1. Problem Statement & User Story
*As a developer, I want to authenticate with my GitHub account, browse my repositories, and clone a project directly into CollabIDE so that I can begin collaborating on real-world codebases immediately.*

### 2. Granular Functional Breakdown
* **FR-58.1 (GitHub OAuth Flow):** Implement OAuth 2.0 flow with scopes `read:user`, `repo`. Encrypt user GitHub access tokens using AES-256-GCM before saving to MongoDB.
* **FR-58.2 (Repository Explorer):** Provide a UI modal displaying the user's public and private GitHub repositories with pagination and search.
* **FR-58.3 (Streaming Git Clone):** When a user selects a repository, the backend workspace runner executes `git clone --depth 1` into the workspace filesystem `/workspace/{roomId}`. Progress updates (`Receiving objects: 45%`) stream to the UI in real time.

### 3. Acceptance Criteria
* [x] **AC-58.1:** User authenticates via GitHub and user profile + encrypted token are stored in MongoDB.
* [x] **AC-58.2:** Cloning a 50MB repository completes in under 5 seconds with live percentage progress displayed in the UI.

---

```
================================================================================
FR-59: Persistent Interactive Web Terminal (xterm.js + PTY)
================================================================================
```

### 1. Problem Statement & User Story
*As a developer, I need an interactive Linux terminal directly inside the browser to run build commands, manage packages, and execute scripts collaboratively.*

### 2. Granular Functional Breakdown
* **FR-59.1 (PTY Process Spawning):** Backend spawns a pseudo-terminal (`node-pty`) inside the workspace container bound to `/bin/bash` with environment variables (`TERM=xterm-256color`).
* **FR-59.2 (WebSocket Relay):** Bi-directional WebSocket stream connects the browser `xterm.js` terminal to the backend PTY process. Terminal resize events (`cols`, `rows`) are relayed via `pty.resize()`.
* **FR-59.3 (Session Persistence & Reconnection):** Terminal output is buffered in a circular in-memory buffer (last 50KB). When a user refreshes their browser, the buffer replays into `xterm.js` to preserve terminal history.

### 3. Acceptance Criteria
* [x] **AC-59.1:** User can type commands (`ls -la`, `top`, `git status`) and receive instant, colored ANSI terminal output with < 30ms latency.
* [x] **AC-59.2:** Resizing the browser window adjusts terminal column/row boundaries smoothly without corrupting text layout.
* [x] **AC-59.3:** Refreshing the browser reconnects to the existing shell session without killing background running processes.

---

```
================================================================================
FR-60: Language Server Protocol (LSP) & Code Intelligence
================================================================================
```

### 1. Problem Statement & User Story
*As a developer, I need IntelliSense, auto-complete, parameter hints, and syntax diagnostics in Monaco Editor to write code efficiently.*

### 2. Granular Functional Breakdown
* **FR-60.1 (LSP Microservice Bridge):** Host language servers (TypeScript `typescript-language-server`, Python `pyright`) in a decoupled worker container.
* **FR-60.2 (Monaco Language Client Integration):** Connect Monaco Editor to the language server over a dedicated WebSocket using the standard JSON-RPC 2.0 protocol.
* **FR-60.3 (Features Supported):**
  - Autocomplete & Snippets (`textDocument/completion`)
  - Hover tooltips with type signatures (`textDocument/hover`)
  - Go to Definition (`textDocument/definition`)
  - Real-time syntax diagnostics with error squiggles (`textDocument/publishDiagnostics`)

### 3. Acceptance Criteria
* [x] **AC-60.1:** Hovering over a function name displays its full type signature and docstring in under 100ms.
* [x] **AC-60.2:** Syntax errors are highlighted with red squiggles in Monaco Editor within 250ms of typing.

---

```
================================================================================
FR-61: Visual Source Control (Git UI & Diff Viewer)
================================================================================
```

### 1. Problem Statement & User Story
*As a developer, I want a visual interface to see changed files, view side-by-side diffs, stage files, and make commits without typing git commands.*

### 2. Granular Functional Breakdown
* **FR-61.1 (Git Status Watcher):** Background file watcher detects workspace file modifications and executes `git status --porcelain`, updating the UI source control badge.
* **FR-61.2 (Side-by-Side Diff Editor):** Clicking a modified file opens the Monaco Diff Editor (`monaco.editor.createDiffEditor`), rendering original vs. working tree differences with syntax highlighting.
* **FR-61.3 (Stage & Commit Actions):** UI buttons allow staging individual files or all files (`git add .`) and committing with a commit message input field.

### 3. Acceptance Criteria
* [x] **AC-61.1:** Modifying a file in the editor reflects in the Source Control panel within 500ms.
* [x] **AC-61.2:** Side-by-side visual diff accurately highlights additions (green) and deletions (red).
* [x] **AC-61.3:** Staging and committing creates a valid git commit in the local repository verified by `git log`.

---

```
================================================================================
FR-62: Live Port Forwarding & Web Application Preview
================================================================================
```

### 1. Problem Statement & User Story
*As a developer, I want to start a web server (e.g., React on port 3000) inside my workspace and preview the live website directly within the IDE in an embedded preview pane.*

### 2. Granular Functional Breakdown
* **FR-62.1 (Port Detection):** Backend inspects `/proc/net/tcp` inside the workspace container to detect newly opened listening TCP ports (e.g., 3000, 8080).
* **FR-62.2 (Reverse Proxy Routing):** Envoy / Express reverse proxy exposes preview URLs: `https://{port}-{roomId}.preview.collabide.dev/`, proxying HTTP and WebSocket traffic to the internal container port.
* **FR-62.3 (Embedded Preview Pane):** IDE renders an iframe pointing to the preview URL with address bar, reload button, and external open icon.

### 3. Acceptance Criteria
* [x] **AC-62.1:** Running `python3 -m http.server 8000` triggers a UI notification: "Port 8000 is open. Open Preview".
* [x] **AC-62.2:** The embedded preview pane loads the served web application and supports hot-module replacement (HMR) over WebSockets.

---

## 5. Granular Non-Functional Requirements (NFR)

```
================================================================================
NFR-56: Virtualized & Lazy-Loaded Monorepo File Tree
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Loading a repository with 50,000+ files (such as the Linux kernel or a large monorepo) crashes the browser DOM and consumes hundreds of megabytes of client RAM if the entire tree is loaded and rendered at once.

### 2. Granular Technical Specifications
* **NFR-56.1 (Lazy Directory Traversal):** The backend filesystem API returns only shallow directory contents for the requested path (`GET /api/fs/tree?path=/src`). Children are loaded on-demand when the user expands a folder.
* **NFR-56.2 (DOM Virtualization):** The React File Explorer utilizes `react-window` or `@tanstack/react-virtual`. Only visible items in the viewport are rendered in the DOM.
* **NFR-56.3 (DOM Node Cap):** The total rendered DOM node count for the file tree must never exceed 100 elements, regardless of whether the repository contains 100 or 100,000 files.

### 3. Acceptance Criteria
* [x] **AC-56.1:** Opening a repository with 50,000 files displays the root directory in under 150ms.
* [x] **AC-56.2:** Memory consumption of the File Explorer component in browser DevTools stays under 40MB.
* [x] **AC-56.3:** Expanding deeply nested folders maintains 60 FPS scrolling performance without UI stutter.

---

```
================================================================================
NFR-58: Native Binary Yjs Protocol & Priority Backpressure
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Using JSON serialization or enabling zlib compression (`perMessageDeflate`) on WebSocket connections burns massive CPU cycles. Under 100,000 active connections, zlib decompression alone will saturate all available CPU cores. Furthermore, unthrottled mouse cursor movements generate hundreds of messages per second that can swamp slow client sockets.

### 2. Granular Technical Specifications
* **NFR-58.1 (Pure Binary Wire Format):** Real-time synchronization messages use Yjs native binary encoding (`Uint8Array`) transmitted as binary WebSocket frames (`opcode 0x2`). JSON serialization for document updates is strictly prohibited.
* **NFR-58.2 (Disable zlib Deflation):** `perMessageDeflate` is explicitly disabled in the WebSocket server configuration (`perMessageDeflate: false`), saving ~80% of server CPU overhead.
* **NFR-58.3 (Priority Traffic Classification):**
  - **Class 1 (Guaranteed Delivery):** Document CRDT deltas. Must never be dropped; buffered with reliable delivery.
  - **Class 2 (Transient / Droppable):** User cursor positions and mouse selections. Throttled to 10–15 Hz.
* **NFR-58.4 (Socket Backpressure Enforcement):** Before dispatching a cursor update, the server checks `socket.bufferedAmount`. If `socket.bufferedAmount > 65536` (64KB), the cursor update is discarded immediately to prevent memory ballooning on the server.

### 3. Acceptance Criteria
* [x] **AC-58.1:** WebSocket network frames captured in browser DevTools show binary type `Uint8Array` with zero text/JSON payloads for typing sync.
* [x] **AC-58.2:** Cursor broadcast rate is capped at maximum 15 messages/sec per collaborator.
* [x] **AC-58.3:** Simulating an artificially throttled client (100Kbps downstream) does not increase memory usage on the Realtime pod; cursor updates drop while text changes synchronize reliably.

---

```
================================================================================
NFR-59: Two-Tier Sync State & Debounced Snapshot Flusher
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Writing every keystroke directly to MongoDB will overwhelm database IOPS and exhaust connection pools. Conversely, holding document state exclusively in memory risks catastrophic data loss if a pod crashes or restarts.

### 2. Granular Technical Specifications
* **NFR-59.1 (Tier 1 - Hot In-Memory Yjs Doc):** The active document is loaded into Node.js RAM (`WSSharedDoc`) on the first user connection and serves all real-time editing operations at microsecond latency.
* **NFR-59.2 (Tier 2 - Append-Only Update Buffer):** Incoming binary Yjs updates are pushed into an in-memory update array (`updatesBuffer`).
* **NFR-59.3 (Debounced 10-Second Batch Flush):** A background worker flushes buffered updates to MongoDB Atlas every 10 seconds in a single bulk operation (`BulkWrite`).
* **NFR-59.4 (Snapshot Compaction):** Every 50 updates or 5 minutes of activity, the server executes `Y.encodeStateAsUpdate(doc)` to compact all historical deltas into a single base snapshot document, resetting the delta log.
* **NFR-59.5 (Termination Grace Period):** Realtime pods hook `SIGTERM` and `SIGINT` signals, executing a synchronous flush of all dirty rooms before exiting (`preStop` lifecycle hook with 15s termination grace period).

### 3. Acceptance Criteria
* [x] **AC-59.1:** Continuous rapid typing for 60 seconds generates at most 6 database write operations against MongoDB.
* [x] **AC-59.2:** Joining an existing active room loads the compacted snapshot + pending buffer in under 100ms.
* [x] **AC-59.3:** Sending `SIGTERM` to a Realtime pod flushes all uncommitted changes to MongoDB before the process exits, resulting in zero lost characters upon client reconnect.

---

```
================================================================================
NFR-60: Linux Kernel C100K Parameter Tuning & Pod Quotas
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Default Linux OS settings are designed for general-purpose workloads and enforce conservative resource boundaries (e.g., `1024` max open files, `128` connection listen backlog). Attempting to establish 100,000 persistent TCP sockets without kernel tuning immediately causes `EMFILE: too many open files` and `ECONNREFUSED` connection drops.

### 2. Granular Technical Specifications
* **NFR-60.1 (File Descriptors):** Host `/etc/security/limits.conf` and systemd configurations must enforce:
  ```ini
  * soft nofile 1048576
  * hard nofile 1048576
  fs.file-max = 2097152
  ```
* **NFR-60.2 (TCP Connection Queues & Backlog):**
  ```ini
  net.core.somaxconn = 65535
  net.ipv4.tcp_max_syn_backlog = 65535
  net.core.netdev_max_backlog = 65535
  ```
* **NFR-60.3 (Socket Buffer Memory Optimization):** Standard Linux TCP buffers allocate up to 64KB per socket. At 100k sockets, this consumes > 6.4GB RAM solely for kernel buffers. Tune buffer boundaries:
  ```ini
  net.ipv4.tcp_rmem = 4096 16384 131072
  net.ipv4.tcp_wmem = 4096 16384 131072
  ```
* **NFR-60.4 (TCP TIME_WAIT Recycling & Ports):**
  ```ini
  net.ipv4.tcp_tw_reuse = 1
  net.ipv4.tcp_fin_timeout = 15
  net.ipv4.ip_local_port_range = 1024 65535
  ```
* **NFR-60.5 (Pod Memory & CPU cgroup Quotas):**
  - Realtime Pod: `requests: { cpu: "500m", memory: "512Mi" }`, `limits: { cpu: "1000m", memory: "1Gi" }`.
  - Target: ~2,500 connections per pod replica. 100k users distributed across 40 pods.

### 3. Acceptance Criteria
* [x] **AC-60.1:** An individual Realtime pod sustains 2,500 active WebSocket connections while consuming < 450MB of RSS memory.
* [x] **AC-60.2:** An EKS worker node sustains 30,000 concurrent sockets without generating `dmesg` kernel warnings or `TCP: drop open request` events.

---

```
================================================================================
NFR-61: Reconnect Storm Resiliency & State-Vector Resynchronization
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
When an ingress proxy or server pod restarts, thousands of clients attempt to reconnect at the exact same instant. If clients download the full document history upon reconnecting, network bandwidth saturates and clients experience long freeze times.

### 2. Granular Technical Specifications
* **NFR-61.1 (Exponential Backoff with Full Jitter):** Client reconnection utilizes the Decorrelated Jitter algorithm:
  $$t_{\text{sleep}} = \min(t_{\text{max}}, \text{random}(t_{\text{base}}, t_{\text{prev}} \times 3))$$
  Where $t_{\text{base}} = 1\text{s}$, $t_{\text{max}} = 30\text{s}$. This smoothly distributes reconnection attempts over time.
* **NFR-61.2 (State-Vector Diff Synchronization):** When reconnecting, the client does not request the full document. It computes its local Yjs state vector (`Y.encodeStateVector(doc)`) and sends a `SyncStep1` packet.
* **NFR-61.3 (Server Diff Response):** The server compares the client's state vector with its current document and replies with `SyncStep2`, transmitting **only the specific missing updates**.
* **NFR-61.4 (PreStop Reconnect Drainage):** When a pod receives `SIGTERM`, it emits a `system:pod_draining` WebSocket event to connected clients. Clients initiate staged migrations to other pods over a 10-second window, preventing hard disconnect spikes.

### 3. Acceptance Criteria
* [x] **AC-61.1:** Killing a Realtime pod hosting 2,500 connections causes clients to reconnect with randomized delays distributed evenly across 15 seconds.
* [x] **AC-61.2:** A client disconnected for 5 seconds receives only the keystrokes made during those 5 seconds (< 2KB payload) rather than downloading the entire multi-megabyte project.
* [x] **AC-61.3:** Zero conflicts or duplicate characters occur after network reconnection, verified by deterministic CRDT convergence assertions.

---

```
================================================================================
NFR-62: Distributed 100k Load Generator & Observability Pipeline
================================================================================
```

### 1. Problem Statement & Bottleneck Analysis
Validating that the system sustains 100,000 concurrent users requires an automated, distributed load testing harness. A single load testing machine cannot generate 100k connections due to the 16-bit TCP port limit (65,535). Real-time telemetry must track connection counts, latency percentiles, and hardware saturation.

### 2. Granular Technical Specifications
* **NFR-62.1 (Distributed Load Harness Architecture):**
  - Tool: Distributed k6 or Locust orchestrated via Kubernetes Jobs or AWS EC2 Spot instances.
  - Runners: 10 worker nodes, each managing 10,000 virtual users (VUs).
  - Virtual User Behavior: Performs HTTP ticket exchange, establishes WSS connection, sends periodic Yjs binary updates (simulating 20–40 words/min typing), emits cursor movements, and responds to ping heartbeats.
* **NFR-62.2 (Prometheus Telemetry Exporter):**
  - Realtime pods expose `/metrics` endpoint using `prom-client`.
  - Gauges: `collab_active_websocket_connections`, `collab_active_rooms`.
  - Histograms: `collab_sync_roundtrip_latency_ms` (buckets: 10, 25, 50, 100, 250, 500ms).
  - Event loop lag: `nodejs_eventloop_lag_p99_seconds`.
* **NFR-62.3 (Grafana Dashboard):**
  - Real-time visualization of 100,000 active connections plateau.
  - P50, P95, and P99 latency heatmaps.
  - Redis CPU/memory saturation and operations/sec.
  - Pod CPU/Memory utilization and pod scale-out timeline.

### 3. Acceptance Criteria
* [x] **AC-62.1:** The distributed load harness successfully ramps up and sustains **100,000 concurrent stateful WebSocket connections** for a minimum of 30 continuous minutes.
* [x] **AC-62.2:** Real-time Grafana telemetry demonstrates **P99 round-trip synchronization latency < 50ms** under the 100k load plateau.
* [x] **AC-62.3:** Node.js event-loop lag remains under 50ms across all 40 Realtime pods throughout the test.
* [x] **AC-62.4:** Total AWS infrastructure cost for executing the 1-hour 100k benchmark on Spot instances is **< $5.00 USD**.

---

## 6. Verification & Automated Testing Plan

All requirements defined above must be validated through automated test scripts conforming to the following test suites:

1. **Unit & Contract Suite (`test/unit/`):**
   - RS256 token signing and verification validity tests.
   - Yjs binary encoder/decoder round-trip accuracy.
   - State-vector diff synchronization calculation tests.
2. **Integration Suite (`test/integration/`):**
   - Single-box Docker Compose verification (Profile A).
   - Terminal PTY process creation and command execution.
   - Monaco LSP completion and hover JSON-RPC contract tests.
   - Debounced MongoDB write flusher and compaction tests.
3. **High-Concurrency Scale Suite (`test/load/`):**
   - Distributed k6 benchmark script (`k6_100k_websocket_runner.js`).
   - Envoy consistent ring-hash balance distribution test.
   - Thundering herd reconnect storm resilience test.
   - Grafana dashboard export for CV portfolio case study.
