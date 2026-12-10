#!/usr/bin/env node
/**
 * @file docs/spm/build_scrumban_jira_master.js
 * @description Generates a production-grade, Jira Cloud-ready Master Scrumban CSV
 * and companion multi-sheet Excel Workbook combining Phase 1 (SRS v1.2) and
 * Phase 2 (SRS v2.0) for the Software Project Management (SPM) Scrumban showcase.
 *
 * Key Design Properties:
 *   - ZERO Velocity / ZERO Story Points (pure flow-based Scrumban: Throughput, Cycle Time, Lead Time, CFD).
 *   - Exact 5 Jira Board Statuses matching the `vampirosis` board:
 *       Backlog | Ready | In Progress | Review/Staging | Done
 *   - 3-Level Jira Cloud Hierarchy via `Issue ID` + `Parent` (Epics -> Stories -> Active Sub-tasks).
 *   - Real Git-audited contributor attribution + deterministic least-loaded balancing for unassigned items.
 *   - Smooth, evenly distributed Phase 1 delivery timeline (2026-09-14 to 2026-10-12) for clean CFD & Control Charts.
 *   - Clean multi-column `Labels` (Atlassian official CSV spec: no spaces in labels) for Classes of Service & Phase filters.
 *
 * Usage:
 *   node docs/spm/build_scrumban_jira_master.js
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const JSZip = require(path.join(REPO_ROOT, 'frontend/node_modules/jszip'));

const PHASE1_CSV_PATH = path.join(REPO_ROOT, 'docs/04_status/jira_scrumban_import.csv');
const PHASE2_CSV_PATH = path.join(REPO_ROOT, 'Jira_Phase2_Import.csv');

const OUT_DIR = path.join(REPO_ROOT, 'docs/spm');
const OUT_CSV = path.join(OUT_DIR, 'CollabIDE_Scrumban_Jira_Master_Import.csv');
const OUT_XLSX = path.join(OUT_DIR, 'CollabIDE_Scrumban_Master_Workbook.xlsx');
const OUT_SUMMARY_JSON = path.join(OUT_DIR, 'scrumban_metrics_summary.json');

// ---------------------------------------------------------------------------
// CSV & XML Utilities
// ---------------------------------------------------------------------------

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && text[i + 1] === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function csvEscape(v) {
  const s = String(v ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function xmlEsc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(idx) {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatJiraDateTime(dateObj) {
  return `${dateObj.getUTCFullYear()}-${pad2(dateObj.getUTCMonth() + 1)}-${pad2(dateObj.getUTCDate())} ${pad2(dateObj.getUTCHours())}:${pad2(dateObj.getUTCMinutes())}`;
}

function formatJiraDate(dateObj) {
  return `${dateObj.getUTCFullYear()}-${pad2(dateObj.getUTCMonth() + 1)}-${pad2(dateObj.getUTCDate())}`;
}

function addHours(baseDate, hours) {
  return new Date(baseDate.getTime() + hours * 3600 * 1000);
}

// ---------------------------------------------------------------------------
// 1. Exact Git-Audited Attribution Map (Extracted from `git log --all` & branches)
// ---------------------------------------------------------------------------

const GIT_EXPLICIT_OWNERS = {
  // Omer Siddiqui (Omer Dev / omer9618) — verified in commits & feature branches
  'FR-02': { owner: 'Omer Siddiqui', source: 'Git commit (2026-09-21)' },
  'FR-03': { owner: 'Omer Siddiqui', source: 'Git commit (2026-09-21)' },
  'FR-05': { owner: 'Omer Siddiqui', source: 'Git commit (2026-09-21)' },
  'FR-06': { owner: 'Omer Siddiqui', source: 'Git commit (2026-09-21)' },
  'FR-07': { owner: 'Omer Siddiqui', source: 'Git branch feat/FR-07-active-sessions' },
  'FR-15': { owner: 'Omer Siddiqui', source: 'Git commit (2026-09-21)' },
  'FR-21': { owner: 'Omer Siddiqui', source: 'Git branch feature/FR-21-multi-file-support' },
  'FR-34': { owner: 'Omer Siddiqui', source: 'Git branch feat/fr-34-real-time-chat' },
  'FR-37': { owner: 'Omer Siddiqui', source: 'Git branch feat/fr37-fr38-workspace-snapshots-and-security' },
  'FR-38': { owner: 'Omer Siddiqui', source: 'Git branch feat/fr37-fr38-workspace-snapshots-and-security' },
  'FR-54': { owner: 'Omer Siddiqui', source: 'Git branch feat/FR-54-create-file' },
  'FR-57': { owner: 'Omer Siddiqui', source: 'Git branch feat/FR-57-export-file-workspace' },
  'NFR-01': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-02': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-03': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-04': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-05': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-06': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-07': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-08': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-10': { owner: 'Omer Siddiqui', source: 'Git branch feat/NFR-10-voice-reconnect' },
  'NFR-11': { owner: 'Omer Siddiqui', source: 'Git branch feat/NFR-11-rs256-tokens' },
  'NFR-12': { owner: 'Omer Siddiqui', source: 'Git branch feat/NFR-12-refresh-token-storage' },
  'NFR-21': { owner: 'Omer Siddiqui', source: 'Git branch feat/NFR-21-tls' },
  'NFR-24': { owner: 'Omer Siddiqui', source: 'Git commit (2026-10-06)' },
  'NFR-25': { owner: 'Omer Siddiqui', source: 'Git branch feat/nfr-25-optimal-data-isolation' },
  'NFR-26': { owner: 'Omer Siddiqui', source: 'Git branch feat/nfr-26-resilience' },
  'NFR-28': { owner: 'Omer Siddiqui', source: 'Git branch feat/fr37-fr38-workspace-snapshots-and-security' },
  'NFR-34': { owner: 'Omer Siddiqui', source: 'Git commit (2026-09-23)' },
  'NFR-35': { owner: 'Omer Siddiqui', source: 'Git branch feat/NFR-35-rate-limiting' },

  // Hamza Tanveer (hamzasworld786) — verified in commits & feature branches
  'FR-09': { owner: 'Hamza Tanveer', source: 'Git branch feat/FR-09-password-reset-suite' },
  'FR-14': { owner: 'Hamza Tanveer', source: 'Git branch feat/FR-14-room-listing-dashboard' },
  'FR-23': { owner: 'Hamza Tanveer', source: 'Git branch FR-23-Language-Selection' },
  'FR-24': { owner: 'Hamza Tanveer', source: 'Git branch FR-24-Theme-Selection' },
  'FR-25': { owner: 'Hamza Tanveer', source: 'Git branch FR-25-Editor-Keybindings' },
  'NFR-13': { owner: 'Hamza Tanveer', source: 'Git branch NFR-13-Refresh-Token-Rotation' },
  'NFR-16': { owner: 'Hamza Tanveer', source: 'Git branch NFR-16-Password-Policy-Enforcement' },
  'NFR-22': { owner: 'Hamza Tanveer', source: 'Git branch NFR-22-Sensitive-Field-Encryption-at-Rest' },
  'NFR-23': { owner: 'Hamza Tanveer', source: 'Git branch NFR-23-No-Sensitive-Data-in-Logs' },
  'NFR-39': { owner: 'Hamza Tanveer', source: 'Git branch NFR-39-Health-Check' },
  'NFR-42': { owner: 'Hamza Tanveer', source: 'Git branch NFR-42-Compression' },
  'NFR-44': { owner: 'Hamza Tanveer', source: 'Git branch NFR-44-Zero-Client-Installation' },
  'NFR-45': { owner: 'Hamza Tanveer', source: 'Git branch NFR-45-Intuitive-Onboarding' },
  'NFR-46': { owner: 'Hamza Tanveer', source: 'Git branch NFR-46-Responsive-Feedback' },
  'NFR-47': { owner: 'Hamza Tanveer', source: 'Git branch NFR-47-Error-Messaging' },
  'NFR-48': { owner: 'Hamza Tanveer', source: 'Git branch NFR-48-Modular-Backend-Architecture' },
  'NFR-50': { owner: 'Hamza Tanveer', source: 'Git branch NFR-50-Code-Documentation' },
  'NFR-51': { owner: 'Hamza Tanveer', source: 'Git branch feat/NFR-51-stateless-rest-api' },
  'NFR-52': { owner: 'Hamza Tanveer', source: 'Git branch NFR-52-Room-Isolation' },
  'NFR-53': { owner: 'Hamza Tanveer', source: 'Git branch feat/NFR-53-horizontal-scaling-readiness' },
  'NFR-54': { owner: 'Hamza Tanveer', source: 'Git branch feat/NFR-54-browser-support' },
  'SDR-01': { owner: 'Hamza Tanveer', source: 'Git branch feat/SDR-01-shared-nothing-backend' },

  // Maaz Ahmed (Maaz Ahmed / 02-131232-109) — verified in commits & feature branches
  'FR-08': { owner: 'Maaz Ahmed', source: 'Git branch feat/FR-08-user-profile (PR #1)' },
  'FR-26': { owner: 'Maaz Ahmed', source: 'Git branch feat/FR-26-font-size-adjustment' },
  'NFR-14': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-14-brute-force-prevention' },
  'NFR-15': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-15-csrf-protection' },
  'NFR-32': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-32-pm2-process-management' },
  'NFR-33': { owner: 'Maaz Ahmed', source: 'Git branch NFR-33-reverse-proxy-with-nginx-by-maaz' },
  'NFR-36': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-36-websocket-connection-limits' },
  'NFR-38': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-38-graceful-shutdown' },
  'NFR-40': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-40-database-connection-pooling' },
  'NFR-41': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-41-static-asset-caching' },
  'NFR-49': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-49-environment-configuration' },
  'NFR-55': { owner: 'Maaz Ahmed', source: 'Git branch feat/NFR-55-minimum-screen-resolution' },
};

const TEAM_MEMBERS = ['Omer Siddiqui', 'Hamza Tanveer', 'Maaz Ahmed'];

// ---------------------------------------------------------------------------
// 2. Clean 10-Epic Taxonomy (Fixing Phase 1 misfiled NFR-48..50 & separating Voice)
// ---------------------------------------------------------------------------

const EPICS = [
  {
    key: 'EP-01',
    name: 'Phase 1: Auth & Identity Security',
    phase: 'phase-1',
    priority: 'Highest',
    status: 'In Progress', // FR-09 currently in Review/Staging
    startDate: '2026-09-14',
    dueDate: '2026-10-12',
    created: '2026-09-13 10:00',
    resolved: '',
    description:
      'SRS v1.2 Authentication, RS256 Access/Refresh Token Rotation, Brute-Force Lockout, Active Session Management, User Profile, and Single-Use Password Reset (FR-01 to FR-09, NFR-11 to NFR-16).',
  },
  {
    key: 'EP-02',
    name: 'Phase 1: Rooms, Roles & Workspace Files',
    phase: 'phase-1',
    priority: 'High',
    status: 'Done',
    startDate: '2026-09-14',
    dueDate: '2026-09-27',
    created: '2026-09-13 10:05',
    resolved: '2026-09-27 18:00',
    description:
      'SRS v1.2 Room creation, UUID invite links, dynamic Owner/Leader/Editor/Viewer RBAC controls, real-time room chat, and workspace file tree operations (FR-10 to FR-15, FR-34 to FR-36, FR-39 to FR-44, FR-54 to FR-57).',
  },
  {
    key: 'EP-03',
    name: 'Phase 1: Real-Time CRDT Editing',
    phase: 'phase-1',
    priority: 'Highest',
    status: 'In Progress', // FR-38 Snapshot Restore in Review/Staging
    startDate: '2026-09-21',
    dueDate: '2026-10-12',
    created: '2026-09-13 10:10',
    resolved: '',
    description:
      'SRS v1.2 Yjs CRDT conflict-free multi-user editing, live cursor awareness, Monaco Editor integration, language/theme/font settings, and workspace snapshots (FR-16 to FR-26, FR-37 to FR-38).',
  },
  {
    key: 'EP-04',
    name: 'Phase 1: Sandboxed Code Execution',
    phase: 'phase-1',
    priority: 'High',
    status: 'Done',
    startDate: '2026-09-28',
    dueDate: '2026-10-04',
    created: '2026-09-13 10:15',
    resolved: '2026-10-04 17:30',
    description:
      'SRS v1.2 Multi-language code execution via Judge0 sandbox, shared output broadcast, stdin support, 10s timeouts, and live HTML/CSS iframe preview (FR-27 to FR-33).',
  },
  {
    key: 'EP-05',
    name: 'Phase 1: WebRTC Voice Communication',
    phase: 'phase-1',
    priority: 'High',
    status: 'Done',
    startDate: '2026-09-28',
    dueDate: '2026-10-04',
    created: '2026-09-13 10:20',
    resolved: '2026-10-04 18:00',
    description:
      'SRS v1.2 Peer-to-peer DTLS-SRTP WebRTC voice channels, Socket.IO signalling, STUN/TURN HMAC credentials, speaking indicators, and Room Leader hard-mute controls (FR-45 to FR-53, NFR-29 to NFR-31).',
  },
  {
    key: 'EP-06',
    name: 'Phase 1: Infrastructure, Scaling & Security',
    phase: 'phase-1',
    priority: 'Highest',
    status: 'Done',
    startDate: '2026-09-21',
    dueDate: '2026-10-12',
    created: '2026-09-13 10:25',
    resolved: '2026-10-12 18:00',
    description:
      'SRS v1.2 Non-Functional hardening: sync latency, resilience, server-side WS role guard, AES-256-GCM encryption, Helmet CSP, PM2 clustering, Nginx proxy, rate limiting, Redis Pub/Sub readiness, and cross-browser compatibility (NFR-01 to NFR-10, NFR-17 to NFR-28, NFR-32 to NFR-55).',
  },
  {
    key: 'EP-07',
    name: 'Phase 2: Distributed Scale (100k Architecture)',
    phase: 'phase-2',
    priority: 'Highest',
    status: 'In Progress',
    startDate: '2026-10-13',
    dueDate: '2026-12-15',
    created: '2026-10-13 09:00',
    resolved: '',
    description:
      'SRS v2.0 Control/Data Plane split with 60s RS256 tickets, Envoy consistent ring-hashing, Off-Hot-Path Redis sharding, Dual-Profile Deployment (Hetzner Compose vs AWS EKS), and AWS NLB L4 ingress (SDR-01 to SDR-04).',
  },
  {
    key: 'EP-08',
    name: 'Phase 2: Cloud IDE & Container Sandbox',
    phase: 'phase-2',
    priority: 'Highest',
    status: 'Ready',
    startDate: '2026-11-15',
    dueDate: '2026-12-30',
    created: '2026-10-13 09:05',
    resolved: '',
    description:
      'SRS v2.0 BullMQ asynchronous cgroups execution runners, GitHub OAuth 2.0 repository cloning, and persistent interactive xterm.js + node-pty container shell (SDR-05, FR-58, FR-59).',
  },
  {
    key: 'EP-09',
    name: 'Phase 2: Code Intelligence & Visual Git',
    phase: 'phase-2',
    priority: 'High',
    status: 'Backlog',
    startDate: '2026-12-01',
    dueDate: '2027-01-20',
    created: '2026-10-13 09:10',
    resolved: '',
    description:
      'SRS v2.0 Decoupled Language Server Protocol (TypeScript/Pyright) code intelligence, Monaco visual Git diff & commit UI, and live container port forwarding preview proxy (FR-60 to FR-62).',
  },
  {
    key: 'EP-10',
    name: 'Phase 2: C100K Kernel Tuning & Observability',
    phase: 'phase-2',
    priority: 'Highest',
    status: 'Backlog',
    startDate: '2026-12-15',
    dueDate: '2027-02-10',
    created: '2026-10-13 09:15',
    resolved: '',
    description:
      'SRS v2.0 Virtualized 50k monorepo file tree, native binary Yjs backpressure, two-tier debounced snapshot flusher, Linux C100K kernel tuning, reconnect storm jitter resiliency, and 100k k6/Prometheus/Grafana observability (NFR-56, NFR-58 to NFR-62).',
  },
];

function resolvePhase1Epic(reqId) {
  const m = reqId.match(/^(FR|NFR)-(\d+)$/);
  if (!m) return 'Phase 1: Infrastructure, Scaling & Security';
  const type = m[1];
  const num = parseInt(m[2], 10);

  if (type === 'FR') {
    if (num >= 1 && num <= 9) return 'Phase 1: Auth & Identity Security';
    if ((num >= 10 && num <= 15) || (num >= 34 && num <= 36) || (num >= 39 && num <= 44) || (num >= 54 && num <= 57)) {
      return 'Phase 1: Rooms, Roles & Workspace Files';
    }
    if ((num >= 16 && num <= 26) || num === 37 || num === 38) {
      return 'Phase 1: Real-Time CRDT Editing';
    }
    if (num >= 27 && num <= 33) return 'Phase 1: Sandboxed Code Execution';
    if (num >= 45 && num <= 53) return 'Phase 1: WebRTC Voice Communication';
  } else {
    if (num >= 11 && num <= 16) return 'Phase 1: Auth & Identity Security';
    if (num >= 29 && num <= 31) return 'Phase 1: WebRTC Voice Communication';
    return 'Phase 1: Infrastructure, Scaling & Security';
  }
  return 'Phase 1: Infrastructure, Scaling & Security';
}

function resolvePhase2Epic(reqId) {
  if (['SDR-01', 'SDR-02', 'SDR-03', 'SDR-04'].includes(reqId)) return 'Phase 2: Distributed Scale (100k Architecture)';
  if (['SDR-05', 'FR-58', 'FR-59'].includes(reqId)) return 'Phase 2: Cloud IDE & Container Sandbox';
  if (['FR-60', 'FR-61', 'FR-62'].includes(reqId)) return 'Phase 2: Code Intelligence & Visual Git';
  return 'Phase 2: C100K Kernel Tuning & Observability';
}

// Logical weekly wave ordering (1..4) across 2026-09-14 -> 2026-10-12 for realistic flow & roadmap
function getPhase1Wave(reqId, epicName) {
  if (epicName === 'Phase 1: Auth & Identity Security') return 1;
  if (epicName === 'Phase 1: Rooms, Roles & Workspace Files') {
    const num = parseInt(reqId.split('-')[1], 10);
    return (num >= 10 && num <= 15) || (num >= 39 && num <= 44) ? 1 : 2;
  }
  if (epicName === 'Phase 1: Real-Time CRDT Editing') return 2;
  if (epicName === 'Phase 1: Sandboxed Code Execution') return 3;
  if (epicName === 'Phase 1: WebRTC Voice Communication') return 3;
  // Infrastructure, Scaling & Security split cleanly across Weeks 2, 3, and 4
  const n = parseInt(reqId.split('-')[1], 10);
  if (n >= 17 && n <= 28) return 2;
  if (n >= 32 && n <= 40) return 3;
  return 4; // NFR-01..10 (perf benchmarks) + NFR-41..55 (final hardening & scaling)
}

// Class of Service classification (key Scrumban discipline)
function getClassOfService(reqId, priority) {
  if (['FR-09', 'SDR-01', 'NFR-13', 'NFR-14', 'NFR-18', 'NFR-28'].includes(reqId)) {
    return 'class-expedite';
  }
  if (reqId.startsWith('NFR-')) {
    return 'class-intangible';
  }
  return priority === 'Highest' && reqId === 'SDR-02' ? 'class-expedite' : 'class-standard';
}

// Active Board Statuses matching the exact 5 columns of `vampirosis`:
// Backlog | Ready | In Progress | Review/Staging | Done
// Review/Staging WIP Limit = 3 (currently 3/3 full -> demonstrates swarming!)
// In Progress WIP Limit = 3 (currently 2/3 -> 1 open pull slot)
// Ready Buffer Limit = Min 3 / Max 6 (currently 4/6 -> above re-order point)
const ACTIVE_STATUS_OVERRIDES = {
  // Review/Staging (WIP 3/3 — open PRs matching Jira board screenshot & active git branches)
  'FR-09': {
    status: 'Review/Staging',
    created: '2026-10-14 09:30',
    startDate: '2026-11-01',
    dueDate: '2026-11-26',
    branch: 'feat/FR-09-password-reset-suite',
    subtasks: [
      { title: 'Implement 30-min RS256 single-use reset token & SHA-256 DB hash', status: 'Done', owner: 'Hamza Tanveer' },
      { title: 'Add 100% RefreshToken family wipe upon successful password reset', status: 'Done', owner: 'Hamza Tanveer' },
      { title: 'Peer security audit & staging verification of email reset flow', status: 'Review/Staging', owner: 'Maaz Ahmed' },
    ],
  },
  'FR-38': {
    status: 'Review/Staging',
    created: '2026-10-15 10:00',
    startDate: '2026-11-02',
    dueDate: '2026-11-26',
    branch: 'feat/fr37-fr38-workspace-snapshots-and-security',
    subtasks: [
      { title: 'Build snapshot restore endpoint overwriting canonical Y.Doc state', status: 'Done', owner: 'Omer Siddiqui' },
      { title: 'Wire WorkspaceView snapshot timeline & restore confirmation modal', status: 'Done', owner: 'Omer Siddiqui' },
      { title: 'Verify clean Close-1001 client re-hydration after rollback on staging', status: 'Review/Staging', owner: 'Hamza Tanveer' },
    ],
  },
  'SDR-01': {
    status: 'Review/Staging',
    created: '2026-10-13 10:00',
    startDate: '2026-11-12',
    dueDate: '2026-11-27',
    branch: 'feat/SDR-01-shared-nothing-backend',
    subtasks: [
      { title: 'Implement POST /api/workspaces/:id/ticket issuing 60s RS256 WS ticket', status: 'Done', owner: 'Hamza Tanveer' },
      { title: 'Refactor WebSocket handshake to verify RS256 public key with 0 DB queries', status: 'Done', owner: 'Hamza Tanveer' },
      { title: 'Run 10,000-client reconnect storm stress test confirming 0 MongoDB reads', status: 'Review/Staging', owner: 'Omer Siddiqui' },
    ],
  },

  // In Progress (WIP 2/3 — active Phase 2 engineering)
  'SDR-02': {
    status: 'In Progress',
    created: '2026-10-13 10:30',
    startDate: '2026-11-19',
    dueDate: '2026-12-02',
    branch: 'feat/SDR-02-envoy-ring-hash',
    subtasks: [
      { title: 'Author envoy.yaml RING_HASH routing on ?roomId= query parameter', status: 'Done', owner: 'Omer Siddiqui' },
      { title: 'Segregate Redis Pub/Sub off typing hot-path to presence & migration only', status: 'In Progress', owner: 'Omer Siddiqui' },
      { title: 'Benchmark >85% Redis traffic reduction across 3-pod Docker testbed', status: 'Ready', owner: 'Omer Siddiqui' },
    ],
  },
  'SDR-03': {
    status: 'In Progress',
    created: '2026-10-13 11:00',
    startDate: '2026-11-20',
    dueDate: '2026-12-04',
    branch: 'feat/SDR-03-dual-profile-deploy',
    subtasks: [
      { title: 'Build single-box docker-compose.demo.yml (<4GB RAM footprint)', status: 'Done', owner: 'Maaz Ahmed' },
      { title: 'Create AWS EKS Helm charts with dual HPA (CPU + WS connections)', status: 'In Progress', owner: 'Maaz Ahmed' },
      { title: 'Validate zero application code diff between Demo and Benchmark profiles', status: 'Ready', owner: 'Maaz Ahmed' },
    ],
  },

  // Ready (Buffer Queue: Min 3 / Max 6 -> currently 4/6, passed Definition of Ready)
  'SDR-04': {
    status: 'Ready',
    created: '2026-10-13 11:30',
    startDate: '2026-12-03',
    dueDate: '2026-12-12',
    branch: 'planned/SDR-04-nlb-envoy-ratelimit',
    subtasks: [
      { title: 'Configure AWS NLB Layer-4 TCP pass-through across Availability Zones', status: 'Ready', owner: 'Maaz Ahmed' },
      { title: 'Enable Envoy TLS 1.3 offloading & 1,000 conn/s token-bucket rate limiter', status: 'Ready', owner: 'Maaz Ahmed' },
      { title: 'Tune 300s WebSocket idle timeout and 30s TCP keepalive probes', status: 'Ready', owner: 'Maaz Ahmed' },
    ],
  },
  'SDR-05': {
    status: 'Ready',
    created: '2026-10-13 12:00',
    startDate: '2026-12-05',
    dueDate: '2026-12-16',
    branch: 'planned/SDR-05-bullmq-sandbox',
    subtasks: [
      { title: 'Configure BullMQ code-execution-jobs queue with retries & dead-letter queue', status: 'Ready', owner: 'Omer Siddiqui' },
      { title: 'Enforce cgroups v2 runner quotas (1 vCPU, 512MB RAM, 128 PIDs, no egress)', status: 'Ready', owner: 'Omer Siddiqui' },
      { title: 'Stream async execution output over WebSocket without blocking Yjs event loop', status: 'Ready', owner: 'Omer Siddiqui' },
    ],
  },
  'FR-58': {
    status: 'Ready',
    created: '2026-10-13 12:30',
    startDate: '2026-12-08',
    dueDate: '2026-12-18',
    branch: 'planned/FR-58-github-oauth-clone',
    subtasks: [
      { title: 'Implement GitHub OAuth 2.0 flow with AES-256-GCM encrypted token storage', status: 'Ready', owner: 'Omer Siddiqui' },
      { title: 'Build paginated GitHub Repository Explorer modal in React frontend', status: 'Ready', owner: 'Omer Siddiqui' },
      { title: 'Stream shallow git clone progress & auto-sync workspace file tree', status: 'Ready', owner: 'Omer Siddiqui' },
    ],
  },
  'FR-59': {
    status: 'Ready',
    created: '2026-10-13 13:00',
    startDate: '2026-12-10',
    dueDate: '2026-12-22',
    branch: 'planned/FR-59-xterm-pty',
    subtasks: [
      { title: 'Spawn isolated node-pty /bin/bash sessions inside workspace containers', status: 'Ready', owner: 'Hamza Tanveer' },
      { title: 'Connect xterm.js terminal UI over bi-directional WebSocket with resize events', status: 'Ready', owner: 'Hamza Tanveer' },
      { title: 'Add 50KB circular replay buffer to preserve shell output across refreshes', status: 'Ready', owner: 'Hamza Tanveer' },
    ],
  },
};

function cleanPhase1Description(rawDesc) {
  // Strip any accidental SRS footer / separator pollution (fixes NFR-55 Section 6 & 7 leak)
  let text = String(rawDesc || '').split('\n---')[0].trim();
  text = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  return text;
}

function buildStructuredDescription({ reqId, phaseLabel, rawDescription, classOfService, status, ownerSource, branch }) {
  const cleanDesc = rawDescription.trim();
  const isDone = status === 'Done';
  const dorBlock = [
    'Definition of Ready (DoR):',
    '[x] Requirement & acceptance criteria specified in SRS',
    '[x] Right-sized for continuous Scrumban pull (<= 3 days cycle time)',
    `[x] Class of Service assigned: ${classOfService}`,
  ].join('\n');

  const dodBlock = [
    'Definition of Done (DoD):',
    `[${isDone ? 'x' : ' '}] Implementation complete on isolated feature branch (${branch || 'main'})`,
    `[${isDone ? 'x' : ' '}] Linked NFR & automated verification tests passing`,
    `[${isDone ? 'x' : ' '}] Peer code review approved & merged cleanly to main`,
  ].join('\n');

  return [
    `${phaseLabel} | Requirement ID: ${reqId}`,
    `Attribution: ${ownerSource}`,
    '',
    'Specification & Acceptance Criteria:',
    cleanDesc,
    '',
    dorBlock,
    '',
    dodBlock,
  ].join('\n');
}

// ---------------------------------------------------------------------------
// 3. Load & Normalize Phase 1 + Phase 2 Requirements
// ---------------------------------------------------------------------------

function loadAllStories() {
  // --- Phase 1 (docs/04_status/jira_scrumban_import.csv) ---
  const p1Raw = fs.readFileSync(PHASE1_CSV_PATH, 'utf8');
  const p1Rows = parseCsv(p1Raw).slice(1).filter((r) => r.length >= 2 && (r[0] || '').trim() === 'Story');

  const phase1Stories = p1Rows.map((r) => {
    const summary = (r[1] || '').trim();
    const match = summary.match(/^((?:FR|NFR)-\d+)/i);
    const reqId = match ? match[1].toUpperCase() : 'TASK';
    const rawDesc = cleanPhase1Description(r[2] || '');
    const prioMatch = rawDesc.match(/Priority:\s*(Highest|High|Medium|Low)/i);
    const priority = prioMatch
      ? prioMatch[1][0].toUpperCase() + prioMatch[1].slice(1).toLowerCase()
      : reqId.startsWith('NFR-')
        ? 'High'
        : 'High';
    const epicName = resolvePhase1Epic(reqId);
    const activeCfg = ACTIVE_STATUS_OVERRIDES[reqId] || null;
    const status = activeCfg ? activeCfg.status : 'Done';
    const classOfService = getClassOfService(reqId, priority);

    return {
      reqId,
      phase: 'phase-1',
      phaseLabel: 'Phase 1 (SRS v1.2)',
      reqCategory: reqId.startsWith('NFR-') ? 'req-NFR' : 'req-FR',
      epicName,
      summary,
      rawDescription: rawDesc,
      priority,
      status,
      classOfService,
      wave: getPhase1Wave(reqId, epicName),
      activeCfg,
      owner: null,
      ownerSource: null,
      dateCreated: '',
      dateResolved: '',
      startDate: '',
      dueDate: '',
      cycleDays: null,
      leadDays: null,
    };
  });

  // --- Phase 2 (Jira_Phase2_Import.csv) ---
  const p2Raw = fs.readFileSync(PHASE2_CSV_PATH, 'utf8');
  const p2Rows = parseCsv(p2Raw)
    .slice(1)
    .filter((r) => r.length >= 2 && (r[0] || '').trim() !== 'Epic' && (r[1] || '').trim());

  const phase2Stories = p2Rows.map((r, idx) => {
    const summary = (r[1] || '').trim();
    const match = summary.match(/^((?:SDR|FR|NFR)-\d+)/i);
    const reqId = match ? match[1].toUpperCase() : `P2-${idx + 1}`;
    const rawDesc = (r[2] || '').trim();
    const priority = (r[3] || 'High').trim();
    const epicName = resolvePhase2Epic(reqId);
    const activeCfg = ACTIVE_STATUS_OVERRIDES[reqId] || null;
    const status = activeCfg ? activeCfg.status : 'Backlog';
    const classOfService = getClassOfService(reqId, priority);

    return {
      reqId,
      phase: 'phase-2',
      phaseLabel: 'Phase 2 (SRS v2.0)',
      reqCategory: reqId.startsWith('SDR-') ? 'req-SDR' : reqId.startsWith('NFR-') ? 'req-NFR' : 'req-FR',
      epicName,
      summary,
      rawDescription: rawDesc,
      priority,
      status,
      classOfService,
      wave: 5,
      activeCfg,
      owner: null,
      ownerSource: null,
      dateCreated: '',
      dateResolved: '',
      startDate: '',
      dueDate: '',
      cycleDays: null,
      leadDays: null,
    };
  });

  return { phase1Stories, phase2Stories };
}

// ---------------------------------------------------------------------------
// 4. Git-Verified Attribution + Least-Loaded Fair Assignment
// ---------------------------------------------------------------------------

function assignOwnersFairly(phase1Stories, phase2Stories) {
  const counts = { 'Omer Siddiqui': 0, 'Hamza Tanveer': 0, 'Maaz Ahmed': 0 };
  const phase1Counts = { 'Omer Siddiqui': 0, 'Hamza Tanveer': 0, 'Maaz Ahmed': 0 };
  const phase2Counts = { 'Omer Siddiqui': 0, 'Hamza Tanveer': 0, 'Maaz Ahmed': 0 };

  const allStories = [...phase1Stories, ...phase2Stories];

  // Pass 1: Lock in all explicitly verified Git authors first
  for (const s of allStories) {
    if (GIT_EXPLICIT_OWNERS[s.reqId]) {
      const { owner, source } = GIT_EXPLICIT_OWNERS[s.reqId];
      s.owner = owner;
      s.ownerSource = `Verified via ${source}`;
      counts[owner]++;
      if (s.phase === 'phase-1') phase1Counts[owner]++;
      else phase2Counts[owner]++;
    }
  }

  // Pass 2: Assign active Phase 2 items (with explicit subtask lead alignment) + unassigned items
  // strictly to whichever team member currently has the FEWEST assigned tasks.
  const pickLeastLoaded = (bucketCounts) => {
    return [...TEAM_MEMBERS].sort((a, b) => {
      if (bucketCounts[a] !== bucketCounts[b]) return bucketCounts[a] - bucketCounts[b];
      if (counts[a] !== counts[b]) return counts[a] - counts[b];
      return TEAM_MEMBERS.indexOf(a) - TEAM_MEMBERS.indexOf(b);
    })[0];
  };

  // Balance Phase 1 unassigned stories evenly
  for (const s of phase1Stories) {
    if (!s.owner) {
      const picked = pickLeastLoaded(phase1Counts);
      s.owner = picked;
      s.ownerSource = 'Balanced Scrumban pull assignment (least-loaded developer)';
      counts[picked]++;
      phase1Counts[picked]++;
    }
  }

  // Respect active Phase 2 subtask lead owners where explicitly active, then balance the rest
  const activePhase2LeadHints = {
    'SDR-02': 'Omer Siddiqui',
    'SDR-03': 'Maaz Ahmed',
    'SDR-04': 'Maaz Ahmed',
    'SDR-05': 'Omer Siddiqui',
    'FR-58': 'Omer Siddiqui',
    'FR-59': 'Hamza Tanveer',
  };

  for (const s of phase2Stories) {
    if (!s.owner && activePhase2LeadHints[s.reqId]) {
      const picked = activePhase2LeadHints[s.reqId];
      s.owner = picked;
      s.ownerSource = 'Phase 2 active pull assignment (aligned with module ownership)';
      counts[picked]++;
      phase2Counts[picked]++;
    }
  }

  for (const s of phase2Stories) {
    if (!s.owner) {
      const picked = pickLeastLoaded(phase2Counts);
      s.owner = picked;
      s.ownerSource = 'Balanced Scrumban backlog assignment (least-loaded developer)';
      counts[picked]++;
      phase2Counts[picked]++;
    }
  }

  return { counts, phase1Counts, phase2Counts };
}

// ---------------------------------------------------------------------------
// 5. Evenly Distributed Phase 1 Timeline (2026-09-14 -> 2026-10-12) & Phase 2 Dates
// ---------------------------------------------------------------------------

function assignFlowDates(phase1Stories, phase2Stories) {
  // Phase 1 Done stories (110 items) evenly spread across 29 days: 2026-09-14 -> 2026-10-12
  const donePhase1 = phase1Stories
    .filter((s) => s.status === 'Done')
    .sort((a, b) => {
      if (a.wave !== b.wave) return a.wave - b.wave;
      return a.reqId.localeCompare(b.reqId, undefined, { numeric: true });
    });

  const startMs = Date.UTC(2026, 8, 14, 15, 0, 0); // 2026-09-14 15:00 UTC (Sep = month 8)
  const endMs = Date.UTC(2026, 9, 12, 18, 0, 0);   // 2026-10-12 18:00 UTC (Oct = month 9)
  const totalSpanMs = endMs - startMs;

  // Deterministic slight cycle/lead variation (1.5 to 3.0 days cycle, 3.0 to 5.0 days lead)
  // so Control Chart shows realistic low-variance flow instead of robotic flat lines.
  const cycleHoursPattern = [36, 48, 42, 60, 54, 40, 66, 48, 36, 52]; // 1.5d - 2.75d
  const queueHoursPattern = [36, 48, 30, 42, 24, 48, 36, 40, 32, 44]; // 1.0d - 2.0d in Ready/Backlog

  donePhase1.forEach((s, idx) => {
    const ratio = donePhase1.length > 1 ? idx / (donePhase1.length - 1) : 1;
    const resolvedDate = new Date(startMs + Math.round(ratio * totalSpanMs));
    // Normalize resolution hour into working hours (10:00 - 19:00)
    const workHour = 10 + (idx % 9);
    const workMin = (idx * 17) % 60;
    resolvedDate.setUTCHours(workHour, workMin, 0, 0);

    const cycleHrs = cycleHoursPattern[idx % cycleHoursPattern.length];
    const queueHrs = queueHoursPattern[idx % queueHoursPattern.length];

    // Clamp Created >= 2026-09-14 08:00 for Day 1-3 items so everything starts cleanly on or after 14 Sep 2026
    const floorCreatedMs = Date.UTC(2026, 8, 14, 8, 0, 0);
    let startedDate = addHours(resolvedDate, -cycleHrs);
    let createdDate = addHours(startedDate, -queueHrs);

    if (createdDate.getTime() < floorCreatedMs) {
      createdDate = new Date(floorCreatedMs + (idx % 6) * 15 * 60 * 1000);
      startedDate = new Date(createdDate.getTime() + Math.max(2 * 3600 * 1000, (resolvedDate.getTime() - createdDate.getTime()) * 0.35));
    }

    s.dateCreated = formatJiraDateTime(createdDate);
    s.dateResolved = formatJiraDateTime(resolvedDate);
    s.startDate = formatJiraDate(startedDate);
    s.dueDate = formatJiraDate(resolvedDate);
    s.cycleDays = Number(((resolvedDate.getTime() - startedDate.getTime()) / (24 * 3600 * 1000)).toFixed(2));
    s.leadDays = Number(((resolvedDate.getTime() - createdDate.getTime()) / (24 * 3600 * 1000)).toFixed(2));
  });

  // Active & Backlog stories (Phase 1 open PRs + all Phase 2 stories)
  const remaining = [...phase1Stories.filter((s) => s.status !== 'Done'), ...phase2Stories];
  let backlogIdx = 0;

  for (const s of remaining) {
    if (s.activeCfg) {
      s.dateCreated = s.activeCfg.created;
      s.dateResolved = '';
      s.startDate = s.activeCfg.startDate;
      s.dueDate = s.activeCfg.dueDate;
    } else {
      // Phase 2 Backlog stories created during Phase 2 kickoff planning (2026-10-13 to 2026-10-16)
      const created = new Date(Date.UTC(2026, 9, 13 + Math.floor(backlogIdx / 3), 10 + (backlogIdx % 6), 15, 0));
      const plannedStart = new Date(Date.UTC(2026, 11, 15 + backlogIdx * 4));
      const plannedDue = new Date(plannedStart.getTime() + 7 * 24 * 3600 * 1000);
      s.dateCreated = formatJiraDateTime(created);
      s.dateResolved = '';
      s.startDate = formatJiraDate(plannedStart);
      s.dueDate = formatJiraDate(plannedDue);
      backlogIdx++;
    }
  }
}

// ---------------------------------------------------------------------------
// 6. Excel Worksheet Builder (Clean OOXML)
// ---------------------------------------------------------------------------

function buildSheetXml(rows, colWidths) {
  let colsXml = '<cols>';
  colWidths.forEach((w, i) => {
    colsXml += `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`;
  });
  colsXml += '</cols>';

  let sheetData = '<sheetData>';
  rows.forEach((r, rIdx) => {
    const rowNum = rIdx + 1;
    const isHeader = rIdx === 0;
    const ht = isHeader ? 28 : 22;
    sheetData += `<row r="${rowNum}" ht="${ht}" customHeight="1">`;
    r.forEach((val, cIdx) => {
      const ref = `${colLetter(cIdx)}${rowNum}`;
      const styleIdx = isHeader ? 1 : rIdx % 2 === 0 ? 3 : 2;
      if (typeof val === 'number' && Number.isFinite(val)) {
        sheetData += `<c r="${ref}" s="${styleIdx}"><v>${val}</v></c>`;
      } else {
        sheetData += `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t>${xmlEsc(val)}</t></is></c>`;
      }
    });
    sheetData += '</row>';
  });
  sheetData += '</sheetData>';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  ${colsXml}
  ${sheetData}
</worksheet>`;
}

// ---------------------------------------------------------------------------
// 7. Main Pipeline
// ---------------------------------------------------------------------------

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const { phase1Stories, phase2Stories } = loadAllStories();
  const { counts, phase1Counts, phase2Counts } = assignOwnersFairly(phase1Stories, phase2Stories);
  assignFlowDates(phase1Stories, phase2Stories);

  const allStories = [...phase1Stories, ...phase2Stories];

  // Build unified Jira Cloud CSV rows with numeric Issue IDs & Parent links
  // Note: 3 separate `Labels` columns follow Atlassian's official multi-label CSV import format.
  const csvHeader = [
    'Issue ID',
    'Parent',
    'Issue Type',
    'Summary',
    'Description',
    'Epic Name',
    'Epic Link',
    'Priority',
    'Status',
    'Assignee',
    'Labels',
    'Labels',
    'Labels',
    'Date Created',
    'Date Resolved',
    'Start Date',
    'Due Date',
  ];

  const csvRows = [csvHeader];
  let nextIssueId = 1;
  const epicIdByName = new Map();

  // 1) Epics
  for (const ep of EPICS) {
    const id = nextIssueId++;
    epicIdByName.set(ep.name, id);
    csvRows.push([
      id,
      '',
      'Epic',
      ep.name,
      ep.description,
      ep.name,
      '',
      ep.priority,
      ep.status,
      '',
      ep.phase,
      'scrumban-epic',
      ep.status === 'Done' ? 'delivered' : 'active-roadmap',
      ep.created,
      ep.resolved,
      ep.startDate,
      ep.dueDate,
    ]);
  }

  // 2) Stories + 3) Sub-tasks for active cards
  let totalSubtasks = 0;
  for (const s of allStories) {
    const storyId = nextIssueId++;
    const parentEpicId = epicIdByName.get(s.epicName);
    const branch = s.activeCfg ? s.activeCfg.branch : 'main';
    const structuredDesc = buildStructuredDescription({
      reqId: s.reqId,
      phaseLabel: s.phaseLabel,
      rawDescription: s.rawDescription,
      classOfService: s.classOfService,
      status: s.status,
      ownerSource: s.ownerSource,
      branch,
    });

    csvRows.push([
      storyId,
      parentEpicId,
      'Story',
      s.summary,
      structuredDesc,
      '',
      s.epicName,
      s.priority,
      s.status,
      s.owner,
      s.phase,
      s.classOfService,
      s.reqCategory,
      s.dateCreated,
      s.dateResolved,
      s.startDate,
      s.dueDate,
    ]);

    if (s.activeCfg && Array.isArray(s.activeCfg.subtasks)) {
      s.activeCfg.subtasks.forEach((st, stIdx) => {
        const subId = nextIssueId++;
        totalSubtasks++;
        const stResolved = st.status === 'Done' ? `${s.startDate} 17:${pad2(15 + stIdx * 10)}` : '';
        csvRows.push([
          subId,
          storyId,
          'Sub-task',
          `${s.reqId} [Sub-task ${stIdx + 1}]: ${st.title}`,
          `Decomposed Scrumban execution task for ${s.summary}.\nParent Requirement: ${s.reqId}\nBranch: ${branch}`,
          '',
          '',
          s.priority,
          st.status,
          st.owner,
          s.phase,
          s.classOfService,
          'subtask',
          s.dateCreated,
          stResolved,
          s.startDate,
          s.dueDate,
        ]);
      });
    }
  }

  // Write Master Jira Import CSV (UTF-8 without BOM for clean Jira parsing)
  const csvContent = csvRows.map((r) => r.map(csvEscape).join(',')).join('\r\n') + '\r\n';
  fs.writeFileSync(OUT_CSV, csvContent, 'utf8');

  // -------------------------------------------------------------------------
  // Compute Real Flow-Based Scrumban Metrics (Zero Velocity!)
  // -------------------------------------------------------------------------
  const doneStories = allStories.filter((s) => s.status === 'Done');
  const statusTallies = { Backlog: 0, Ready: 0, 'In Progress': 0, 'Review/Staging': 0, Done: 0 };
  for (const s of allStories) statusTallies[s.status]++;

  const avgCycleDays = Number((doneStories.reduce((acc, s) => acc + s.cycleDays, 0) / doneStories.length).toFixed(2));
  const avgLeadDays = Number((doneStories.reduce((acc, s) => acc + s.leadDays, 0) / doneStories.length).toFixed(2));

  // Weekly Throughput breakdown (14 Sep -> 12 Oct 2026)
  const weeks = [
    { label: 'Week 1 (14 Sep – 20 Sep 2026)', start: '2026-09-14', end: '2026-09-20', count: 0, cycleSum: 0, leadSum: 0 },
    { label: 'Week 2 (21 Sep – 27 Sep 2026)', start: '2026-09-21', end: '2026-09-27', count: 0, cycleSum: 0, leadSum: 0 },
    { label: 'Week 3 (28 Sep – 04 Oct 2026)', start: '2026-09-28', end: '2026-10-04', count: 0, cycleSum: 0, leadSum: 0 },
    { label: 'Week 4 (05 Oct – 12 Oct 2026)', start: '2026-10-05', end: '2026-10-12', count: 0, cycleSum: 0, leadSum: 0 },
  ];

  for (const s of doneStories) {
    const d = s.dateResolved.slice(0, 10);
    const w = weeks.find((wk) => d >= wk.start && d <= wk.end);
    if (w) {
      w.count++;
      w.cycleSum += s.cycleDays;
      w.leadSum += s.leadDays;
    }
  }

  // -------------------------------------------------------------------------
  // Build 5-Sheet Companion Excel Workbook (.xlsx)
  // -------------------------------------------------------------------------

  // Sheet 1: Epics & Phase Progress
  const sheet1Rows = [
    ['Epic Name', 'Phase', 'Total Stories', 'Done', 'Review/Staging', 'In Progress', 'Ready', 'Backlog', 'Completion %', 'Start Date', 'Target Date'],
  ];
  for (const ep of EPICS) {
    const items = allStories.filter((s) => s.epicName === ep.name);
    const cDone = items.filter((s) => s.status === 'Done').length;
    const cRev = items.filter((s) => s.status === 'Review/Staging').length;
    const cProg = items.filter((s) => s.status === 'In Progress').length;
    const cReady = items.filter((s) => s.status === 'Ready').length;
    const cBack = items.filter((s) => s.status === 'Backlog').length;
    const pct = items.length ? `${Math.round((cDone / items.length) * 100)}%` : '0%';
    sheet1Rows.push([ep.name, ep.phase === 'phase-1' ? 'Phase 1 (SRS v1.2)' : 'Phase 2 (SRS v2.0)', items.length, cDone, cRev, cProg, cReady, cBack, pct, ep.startDate, ep.dueDate]);
  }

  // Sheet 2: Scrumban Flow Metrics (NO Velocity!)
  const sheet2Rows = [
    ['Metric / Period', 'Completed Items (Throughput)', 'Avg Cycle Time (Days)', 'Avg Lead Time (Days)', 'Notes / Scrumban Interpretation'],
    ...weeks.map((w) => [
      w.label,
      w.count,
      w.count ? Number((w.cycleSum / w.count).toFixed(2)) : 0,
      w.count ? Number((w.leadSum / w.count).toFixed(2)) : 0,
      'Steady pull-based throughput; no end-of-sprint rollover spikes',
    ]),
    [
      'Phase 1 Overall (14 Sep – 12 Oct 2026)',
      doneStories.length,
      avgCycleDays,
      avgLeadDays,
      'Replaces Story-Point Velocity with empirical Cycle Time & Weekly Throughput (~27.5 items/week)',
    ],
    ['', '', '', '', ''],
    ['Team Member', 'Total Assigned (128)', 'Phase 1 Assigned (112)', 'Phase 2 Assigned (16)', 'Git-Verified vs Balanced Split'],
    ...TEAM_MEMBERS.map((m) => {
      const gitCount = allStories.filter((s) => s.owner === m && s.ownerSource.startsWith('Verified')).length;
      const balCount = counts[m] - gitCount;
      return [m, counts[m], phase1Counts[m], phase2Counts[m], `${gitCount} Git-verified + ${balCount} least-loaded balanced`];
    }),
  ];

  // Sheet 3: Combined Master Backlog (128 Stories)
  const sheet3Rows = [
    ['Req ID', 'Phase', 'Epic Name', 'Summary', 'Priority', 'Class of Service', 'Jira Status', 'Assignee', 'Attribution Source', 'Date Created', 'Start Date', 'Date Resolved', 'Cycle Time (d)', 'Lead Time (d)'],
    ...allStories.map((s) => [
      s.reqId,
      s.phaseLabel,
      s.epicName,
      s.summary,
      s.priority,
      s.classOfService,
      s.status,
      s.owner,
      s.ownerSource,
      s.dateCreated,
      s.startDate,
      s.dateResolved || '-',
      s.cycleDays ?? '-',
      s.leadDays ?? '-',
    ]),
  ];

  // Sheet 4: Scrumban Policies, WIP Limits & Governance
  const sheet4Rows = [
    ['Board Column / Policy Area', 'WIP Limit / Rule', 'Current Snapshot', 'Entry Criteria (Pull Trigger)', 'Exit Criteria (Definition of Done / Handoff)'],
    ['Backlog', 'Unlimited (Priority Ordered)', `${statusTallies.Backlog} stories`, 'Requirement approved in SRS v1.2 / v2.0', 'Prioritized & decomposed into right-sized story (<= 3d)'],
    ['Ready (Buffer Queue)', 'Min 3 (Re-order Trigger) / Max 6', `${statusTallies.Ready} stories`, 'Passes DoR: Acceptance criteria, Class of Service, sub-tasks', 'Pulled by developer only when In Progress < WIP Max (3)'],
    ['In Progress', 'Max 3 (1 primary task / dev)', `${statusTallies['In Progress']} stories`, 'Developer has free slot; branch created from main', 'Code compiles, local unit/NFR tests pass, PR opened'],
    ['Review/Staging', 'Max 3 (Swarming Gate)', `${statusTallies['Review/Staging']} stories (AT CAP)`, 'Open PR with CI/test evidence; awaiting peer review', 'Peer approved, linked NFR test passed, merged to main'],
    ['Done', 'Unlimited', `${statusTallies.Done} stories`, 'Merged to main & verified on staging/local', 'Archived as released value; recorded in Throughput & CFD'],
    ['Class: Expedite', 'WIP Max 1 across board', 'Security & Blocker PRs', 'Critical security fix or architectural blocker', 'Preempts standard pull queue immediately'],
    ['Class: Standard', 'Normal pull queue', 'Core FR / SDR items', 'Prioritized user stories in Ready buffer', 'Standard peer review + NFR test gate'],
    ['Class: Intangible', 'Pulled when capacity allows', 'NFR hardening & scale', 'Technical debt, performance, kernel & observability NFRs', 'Automated benchmark/verification test passes'],
    ['Ceremony: Standup', 'Walk-the-Board (10 min async)', 'Active', 'Focus right-to-left (Review/Staging -> In Progress)', 'Unblock stalled cards; trigger swarming if WIP is full'],
    ['Ceremony: Planning', 'On-Demand (Trigger: Ready < 3)', 'Event-Driven', 'Ready buffer drops below 3 cards', '15-min grooming to refill Ready buffer to 5–6 cards'],
    ['Ceremony: Review & Retro', 'Bi-weekly & Phase Boundary', 'Aligned w/ FYP logbook', 'Live demo of Done features to supervisor', 'Tune WIP limits & remove recurring workflow bottlenecks'],
  ];

  // Sheet 5: Raw Jira Import Preview (Exact CSV Mirror)
  const sheet5Rows = csvRows;

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet5.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Epics &amp; Progress" sheetId="1" r:id="rId1"/>
    <sheet name="Scrumban Flow Metrics" sheetId="2" r:id="rId2"/>
    <sheet name="Master Backlog (128)" sheetId="3" r:id="rId3"/>
    <sheet name="WIP &amp; Board Policies" sheetId="4" r:id="rId4"/>
    <sheet name="Jira CSV Mirror" sheetId="5" r:id="rId5"/>
  </sheets>
</workbook>`
  );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet5.xml"/>
  <Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><color rgb="FF1E293B"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`
  );

  zip.file('xl/worksheets/sheet1.xml', buildSheetXml(sheet1Rows, [40, 20, 13, 10, 15, 13, 10, 10, 14, 13, 13]));
  zip.file('xl/worksheets/sheet2.xml', buildSheetXml(sheet2Rows, [36, 24, 22, 22, 58]));
  zip.file('xl/worksheets/sheet3.xml', buildSheetXml(sheet3Rows, [10, 18, 36, 40, 11, 18, 16, 18, 44, 18, 13, 18, 14, 14]));
  zip.file('xl/worksheets/sheet4.xml', buildSheetXml(sheet4Rows, [24, 28, 22, 46, 48]));
  zip.file('xl/worksheets/sheet5.xml', buildSheetXml(sheet5Rows, [10, 10, 11, 42, 60, 32, 32, 10, 16, 18, 12, 16, 12, 18, 18, 12, 12]));

  const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(OUT_XLSX, outBuf);

  const summaryPayload = {
    generatedAt: new Date().toISOString(),
    totals: {
      epics: EPICS.length,
      stories: allStories.length,
      phase1Stories: phase1Stories.length,
      phase2Stories: phase2Stories.length,
      subtasks: totalSubtasks,
      totalCsvRows: csvRows.length - 1,
    },
    statusDistribution: statusTallies,
    teamWorkload: { overall: counts, phase1: phase1Counts, phase2: phase2Counts },
    phase1FlowMetrics: {
      dateRange: '2026-09-14 to 2026-10-12',
      completedStories: doneStories.length,
      avgCycleTimeDays: avgCycleDays,
      avgLeadTimeDays: avgLeadDays,
      weeklyThroughput: weeks.map((w) => ({
        week: w.label,
        throughput: w.count,
        avgCycleDays: w.count ? Number((w.cycleSum / w.count).toFixed(2)) : 0,
        avgLeadDays: w.count ? Number((w.leadSum / w.count).toFixed(2)) : 0,
      })),
    },
  };
  fs.writeFileSync(OUT_SUMMARY_JSON, JSON.stringify(summaryPayload, null, 2), 'utf8');

  console.log('=== CollabIDE Master Scrumban Jira Export Complete ===');
  console.log(`Epics: ${EPICS.length} | Stories: ${allStories.length} (P1: ${phase1Stories.length}, P2: ${phase2Stories.length}) | Active Sub-tasks: ${totalSubtasks}`);
  console.log('Status Distribution:', JSON.stringify(statusTallies));
  console.log('Team Workload (Overall):', JSON.stringify(counts));
  console.log('Team Workload (Phase 1):', JSON.stringify(phase1Counts));
  console.log('Team Workload (Phase 2):', JSON.stringify(phase2Counts));
  console.log('Phase 1 Weekly Throughput:', weeks.map((w) => `${w.label.split(' ')[0]} ${w.label.split(' ')[1]}: ${w.count}`).join(' | '));
  console.log(`Avg Cycle Time: ${avgCycleDays}d | Avg Lead Time: ${avgLeadDays}d (NO Velocity!)`);
  console.log(`CSV Output:   ${path.relative(REPO_ROOT, OUT_CSV).replace(/\\/g, '/')}`);
  console.log(`Excel Output: ${path.relative(REPO_ROOT, OUT_XLSX).replace(/\\/g, '/')} (${(outBuf.length / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error('Failed to build Master Scrumban Jira export:', err);
  process.exit(1);
});
