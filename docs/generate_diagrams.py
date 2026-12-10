"""
CollabIDE FYP Report Diagram Generator
Generates high-resolution, publication-grade PNG diagrams for the Bahria University FYP Final Report.
"""

import os
from PIL import Image, ImageDraw, ImageFont

ASSETS_DIR = r"docs/report_assets"
os.makedirs(ASSETS_DIR, exist_ok=True)

FONT_REG = r"C:\Windows\Fonts\arial.ttf"
FONT_BOLD = r"C:\Windows\Fonts\arialbd.ttf"
FONT_MONO = r"C:\Windows\Fonts\consola.ttf"

def get_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except:
        return ImageFont.load_default()

def draw_rounded_rect(draw, bbox, fill, outline, width=2, radius=10):
    draw.rounded_rectangle(bbox, radius=radius, fill=fill, outline=outline, width=width)

def draw_arrow(draw, start, end, fill=(70, 80, 95), width=2, arrow_len=12, arrow_w=6, label="", font=None, label_offset=(0, -18)):
    x1, y1 = start
    x2, y2 = end
    draw.line([start, end], fill=fill, width=width)
    import math
    angle = math.atan2(y2 - y1, x2 - x1)
    # Arrow head
    p1 = (x2 - arrow_len * math.cos(angle - math.pi / 6), y2 - arrow_len * math.sin(angle - math.pi / 6))
    p2 = (x2 - arrow_len * math.cos(angle + math.pi / 6), y2 - arrow_len * math.sin(angle + math.pi / 6))
    draw.polygon([end, p1, p2], fill=fill)
    if label and font:
        mid_x = (x1 + x2) / 2 + label_offset[0]
        mid_y = (y1 + y2) / 2 + label_offset[1]
        draw.text((mid_x, mid_y), label, fill=fill, font=font, anchor="mm")

def draw_actor(draw, x, y, label, font_bold):
    # Head
    draw.ellipse([x - 14, y - 40, x + 14, y - 12], outline=(30, 41, 59), width=3, fill=(241, 245, 249))
    # Body
    draw.line([(x, y - 12), (x, y + 20)], fill=(30, 41, 59), width=3)
    # Arms
    draw.line([(x - 22, y), (x + 22, y)], fill=(30, 41, 59), width=3)
    # Legs
    draw.line([(x, y + 20), (x - 18, y + 50)], fill=(30, 41, 59), width=3)
    draw.line([(x, y + 20), (x + 18, y + 50)], fill=(30, 41, 59), width=3)
    # Label
    draw.text((x, y + 68), label, fill=(15, 23, 42), font=font_bold, anchor="mm")

# -------------------------------------------------------------
# 1. PROCESS MODEL DIAGRAM (Scrumban / Agile Iterative Framework)
# -------------------------------------------------------------
def make_process_model():
    w, h = 1800, 900
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = get_font(FONT_BOLD, 36)
    f_sub = get_font(FONT_REG, 20)
    f_box_h = get_font(FONT_BOLD, 22)
    f_box_p = get_font(FONT_REG, 17)

    draw.text((w/2, 45), "CollabIDE Engineering Process Model: Scrumban Iterative Delivery", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw.text((w/2, 85), "Structured 2-Week Sprints with Continuous Kanban Flow, CI/CD Gateways & Rigorous NFR Testing", fill=(100, 116, 139), font=f_sub, anchor="mm")

    steps = [
        ("1. Backlog & Inception", ["User Story Grooming", "NFR Specification", "Traceability Mapping"], (239, 246, 255), (37, 99, 235)),
        ("2. Architecture & Design", ["C4 Component Design", "Control/Data Plane Split", "CRDT & Protocol Specs"], (240, 253, 250), (13, 148, 136)),
        ("3. Test-Driven Dev", ["Feature Branching", "RS256 & Yjs Modules", "Modular Unit Suites"], (254, 242, 242), (225, 29, 72)),
        ("4. Continuous Integration", ["GitHub Actions Automated", "Linting & Security Scan", "NoSQL/Race Guard Checks"], (254, 243, 199), (217, 119, 6)),
        ("5. NFR & Benchmark", ["SDR-01 Pod Failover", "Judge0 Sandbox Load", "Memory & Event Loop"], (245, 243, 255), (124, 58, 237)),
        ("6. Deploy & Review", ["Docker Compose Hetzner", "EKS Benchmark Fleet", "Supervisor Demo/Review"], (236, 253, 245), (16, 185, 129)),
    ]

    bx, by, bw, bh = 60, 160, 255, 340
    gap = 35

    for i, (stitle, items, bg_c, bord_c) in enumerate(steps):
        x = bx + i * (bw + gap)
        draw_rounded_rect(draw, [x, by, x + bw, by + bh], bg_c, bord_c, width=3, radius=12)
        # Header banner
        draw_rounded_rect(draw, [x, by, x + bw, by + 65], bord_c, bord_c, width=0, radius=12)
        draw.rectangle([x, by + 30, x + bw, by + 65], fill=bord_c)
        draw.text((x + bw/2, by + 32), stitle, fill=(255, 255, 255), font=f_box_h, anchor="mm")

        # Content bullets
        for j, itm in enumerate(items):
            iy = by + 95 + j * 70
            draw.ellipse([x + 20, iy - 6, x + 30, iy + 4], fill=bord_c)
            draw.text((x + 40, iy), itm, fill=(30, 41, 59), font=f_box_p, anchor="lm")

        # Forward arrow
        if i < len(steps) - 1:
            ax = x + bw
            draw_arrow(draw, (ax + 5, by + bh/2), (ax + gap - 5, by + bh/2), fill=(100, 116, 139), width=3, label="")

    # Feedback / Iteration Loop
    draw_rounded_rect(draw, [60, 560, w - 60, 830], (248, 250, 252), (203, 213, 225), width=2, radius=16)
    draw.text((90, 595), "Iterative Feedback & Continuous Quality Gates:", fill=(15, 23, 42), font=get_font(FONT_BOLD, 22))
    
    gates = [
        ("Daily Standups & WBS Tracking", "Track WIP limits, remove blockers, sync backend and frontend teams.", (37, 99, 235)),
        ("Automated Regression Suite", "Zero regression guarantee via 154 modular test assertions prior to PR merge.", (225, 29, 72)),
        ("Supervisor Demonstration & Sign-off", "Fortnightly deliverables validation against IEEE 830-1998 compliance specs.", (16, 185, 129)),
    ]
    for idx, (gt, gd, gc) in enumerate(gates):
        gy = 635 + idx * 55
        draw.rectangle([90, gy, 98, gy + 38], fill=gc)
        draw.text((115, gy + 8), gt, fill=(15, 23, 42), font=get_font(FONT_BOLD, 18))
        draw.text((450, gy + 8), f"— {gd}", fill=(71, 85, 105), font=get_font(FONT_REG, 17))

    img.save(os.path.join(ASSETS_DIR, "diagram_process_model.png"))
    print("Generated: diagram_process_model.png")

# -------------------------------------------------------------
# 2. GANTT CHART / TIMETABLE
# -------------------------------------------------------------
def make_gantt_chart():
    w, h = 1800, 950
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = get_font(FONT_BOLD, 34)
    f_sub = get_font(FONT_REG, 19)
    f_hdr = get_font(FONT_BOLD, 17)
    f_row = get_font(FONT_REG, 16)
    f_bar = get_font(FONT_BOLD, 14)

    draw.text((w/2, 40), "CollabIDE Project Schedule & Milestones (32-Week FYP Lifecycle)", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw.text((w/2, 75), "Comprehensive Work Breakdown Schedule Across FYP-1 (Inception & Design) and FYP-2 (Build & Benchmark)", fill=(100, 116, 139), font=f_sub, anchor="mm")

    tasks = [
        ("Sprint 1: Inception & SRS Elicitation", 1, 4, (37, 99, 235)),
        ("Sprint 2: Architecture & High-Level Design (SDD)", 3, 8, (13, 148, 136)),
        ("Sprint 3: Auth & Cryptography (RS256 JWT, Refresh)", 7, 12, (225, 29, 72)),
        ("Sprint 4: Real-time Engine (Yjs CRDT & RoomManager)", 11, 17, (124, 58, 237)),
        ("Sprint 5: Polyglot Execution Sandbox (Judge0 Proxy)", 16, 21, (217, 119, 6)),
        ("Sprint 6: WebRTC Mesh Audio & Terminal Integration", 20, 25, (16, 185, 129)),
        ("Sprint 7: Shared-Nothing Backend & NFR Hardening", 24, 29, (234, 88, 12)),
        ("Sprint 8: EKS Deployment, Benchmarking & Report", 28, 32, (79, 70, 229)),
    ]

    # Grid parameters
    gx, gy = 420, 130
    col_w = (w - gx - 60) / 32
    row_h = 85

    # Draw timeline header
    draw.rectangle([gx, gy, w - 60, gy + 45], fill=(241, 245, 249))
    draw.line([gx, gy + 45, w - 60, gy + 45], fill=(203, 213, 225), width=2)
    for wk in range(1, 33):
        wx = gx + (wk - 1) * col_w
        draw.line([wx, gy, wx, gy + len(tasks) * row_h + 45], fill=(241, 245, 249), width=1)
        if wk % 2 == 1 or wk == 32:
            draw.text((wx + col_w/2, gy + 22), f"W{wk}", fill=(71, 85, 105), font=get_font(FONT_BOLD, 14), anchor="mm")

    # Milestone boundary FYP-1 / FYP-2
    mid_x = gx + 16 * col_w
    draw.line([mid_x, gy, mid_x, gy + len(tasks) * row_h + 45], fill=(225, 29, 72), width=3)
    draw.text((mid_x - 10, gy + 15), "FYP-1 END", fill=(225, 29, 72), font=get_font(FONT_BOLD, 13), anchor="rm")
    draw.text((mid_x + 10, gy + 15), "FYP-2 START", fill=(37, 99, 235), font=get_font(FONT_BOLD, 13), anchor="lm")

    # Draw tasks
    for i, (tname, start_wk, end_wk, col) in enumerate(tasks):
        ry = gy + 45 + i * row_h
        # Row zebra
        if i % 2 == 0:
            draw.rectangle([40, ry, w - 60, ry + row_h], fill=(248, 250, 252))
        draw.line([40, ry + row_h, w - 60, ry + row_h], fill=(226, 232, 240), width=1)

        # Task Name
        draw.text((50, ry + row_h/2), tname, fill=(15, 23, 42), font=f_hdr, anchor="lm")

        # Bar
        bx1 = gx + (start_wk - 1) * col_w + 4
        bx2 = gx + end_wk * col_w - 4
        by1 = ry + 16
        by2 = ry + row_h - 16
        draw_rounded_rect(draw, [bx1, by1, bx2, by2], col, col, radius=8)
        draw.text(((bx1 + bx2)/2, (by1 + by2)/2), f"Weeks {start_wk}–{end_wk}", fill=(255, 255, 255), font=f_bar, anchor="mm")

    # Legend / Summary footer
    fy = gy + 45 + len(tasks) * row_h + 30
    draw_rounded_rect(draw, [40, fy, w - 60, fy + 75], (255, 255, 255), (203, 213, 225), radius=10)
    draw.text((70, fy + 38), "Milestones: [M1] SRS Approved (W4) | [M2] Architecture Frozen (W8) | [M3] Yjs Sync Verified (W17) | [M4] Final Defense & 100k EKS Benchmark (W32)", fill=(30, 41, 59), font=get_font(FONT_BOLD, 17), anchor="lm")

    img.save(os.path.join(ASSETS_DIR, "diagram_gantt_chart.png"))
    print("Generated: diagram_gantt_chart.png")

# -------------------------------------------------------------
# 3. SYSTEM WORKFLOW DIAGRAM
# -------------------------------------------------------------
def make_workflow_diagram():
    w, h = 1800, 1000
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = get_font(FONT_BOLD, 34)
    f_sub = get_font(FONT_REG, 19)
    f_box_h = get_font(FONT_BOLD, 20)
    f_box_p = get_font(FONT_REG, 15)

    draw.text((w/2, 40), "CollabIDE End-to-End System Workflow", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw.text((w/2, 75), "User Onboarding, Control Plane Ticket Acquisition, Realtime Data Plane Sync & Remote Execution", fill=(100, 116, 139), font=f_sub, anchor="mm")

    # Boxes definitions
    # Layer 1: Client entry
    b_auth = (80, 150, 340, 310)
    b_room = (480, 150, 740, 310)
    b_ticket = (880, 150, 1140, 310)
    b_envoy = (1280, 150, 1540, 310)

    # Layer 2: Realtime interaction
    b_ws = (1280, 440, 1540, 600)
    b_crdt = (880, 440, 1140, 600)
    b_monaco = (480, 440, 740, 600)
    b_voice = (80, 440, 340, 600)

    # Layer 3: Persistence & Execution
    b_db = (880, 730, 1140, 890)
    b_judge0 = (480, 730, 740, 890)
    b_term = (80, 730, 340, 890)

    boxes = [
        (b_auth, "1. Authentication", ["User Login / Register", "RS256 JWT Signed", "HttpOnly Cookie Set"], (37, 99, 235)),
        (b_room, "2. Room Selection", ["Create / Join Room", "Role Check (RBAC)", "MongoDB Room Lookup"], (13, 148, 136)),
        (b_ticket, "3. Ticket Issuance", ["Short-Lived Room Ticket", "Payload: {uid, rid, exp}", "Signed via RSA-256"], (124, 58, 237)),
        (b_envoy, "4. Envoy L4 Routing", ["Ring-Hash on ?roomId", "Affinity to Pod Fleet", "Zero Session State"], (217, 119, 6)),
        
        (b_ws, "5. WS Data Plane", ["Ticket Verification", "Join WebSocket Room", "Local RAM Doc Ingest"], (234, 88, 12)),
        (b_crdt, "6. Yjs CRDT Engine", ["State Vector Exchange", "Step-1 & Step-2 Sync", "Zero-Collision Merge"], (16, 185, 129)),
        (b_monaco, "7. Monaco IDE", ["Shared Keystrokes", "Remote Cursor Render", "Multi-file Tree Tabs"], (59, 130, 246)),
        (b_voice, "8. WebRTC Mesh Voice", ["Socket.IO Signaling", "P2P RTCPeerConnection", "Opus Codec < 50ms"], (225, 29, 72)),

        (b_db, "9. Batched Storage", ["10s Debounced Writes", "Binary ydocState Blob", "Snapshot Compaction"], (100, 116, 139)),
        (b_judge0, "10. Judge0 Sandbox", ["Code Execution Queue", "Isolated Docker Box", "Memory/Time Enforced"], (217, 119, 6)),
        (b_term, "11. Terminal Output", ["Real-time Stdout / Stderr", "Broadcast to All Clients", "Execution History Log"], (15, 23, 42)),
    ]

    for (bx1, by1, bx2, by2), title, lines, col in boxes:
        draw_rounded_rect(draw, [bx1, by1, bx2, by2], (255, 255, 255), col, width=2, radius=10)
        draw_rounded_rect(draw, [bx1, by1, bx2, by1 + 45], col, col, radius=10)
        draw.rectangle([bx1, by1 + 20, bx2, by1 + 45], fill=col)
        draw.text(((bx1 + bx2)/2, by1 + 22), title, fill=(255, 255, 255), font=f_box_h, anchor="mm")
        for idx, ln in enumerate(lines):
            draw.text((bx1 + 18, by1 + 65 + idx * 30), f"• {ln}", fill=(51, 65, 85), font=f_box_p)

    # Connectors
    f_arr = get_font(FONT_BOLD, 13)
    # L1 horizontal
    draw_arrow(draw, (340, 230), (480, 230), fill=(37, 99, 235), font=f_arr, label="Verified")
    draw_arrow(draw, (740, 230), (880, 230), fill=(13, 148, 136), font=f_arr, label="Authorized")
    draw_arrow(draw, (1140, 230), (1280, 230), fill=(124, 58, 237), font=f_arr, label="Ticket URL")

    # L1 -> L2
    draw_arrow(draw, (1410, 310), (1410, 440), fill=(217, 119, 6), font=f_arr, label="Upgrade WS", label_offset=(45, 0))

    # L2 horizontal
    draw_arrow(draw, (1280, 520), (1140, 520), fill=(234, 88, 12), font=f_arr, label="Binary Yjs")
    draw_arrow(draw, (880, 520), (740, 520), fill=(16, 185, 129), font=f_arr, label="Bind Editor")
    draw_arrow(draw, (480, 520), (340, 520), fill=(59, 130, 246), font=f_arr, label="Start Mesh")

    # L2 -> L3
    draw_arrow(draw, (1010, 600), (1010, 730), fill=(100, 116, 139), font=f_arr, label="Flush Timer", label_offset=(45, 0))
    draw_arrow(draw, (610, 600), (610, 730), fill=(217, 119, 6), font=f_arr, label="Run Code", label_offset=(-40, 0))
    draw_arrow(draw, (480, 810), (340, 810), fill=(15, 23, 42), font=f_arr, label="Stream Result")

    img.save(os.path.join(ASSETS_DIR, "diagram_workflow.png"))
    print("Generated: diagram_workflow.png")

# -------------------------------------------------------------
# 4. BUSINESS WORKFLOW DIAGRAM
# -------------------------------------------------------------
def make_business_workflow():
    w, h = 1800, 900
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = get_font(FONT_BOLD, 34)
    f_sub = get_font(FONT_REG, 19)
    f_box_h = get_font(FONT_BOLD, 20)
    f_box_p = get_font(FONT_REG, 16)

    draw.text((w/2, 40), "CollabIDE Business & Operational Workflow", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw.text((w/2, 75), "User Tiers, Resource Quotas, Execution Sandboxing, and High-Availability SLAs", fill=(100, 116, 139), font=f_sub, anchor="mm")

    tiers = [
        ("Guest / Anonymous User", ["Instant Sandbox Access", "Read & Ephemeral Edit", "No Persistent Storage", "CPU Limit: 0.5 vCPU"], (241, 245, 249), (100, 116, 139)),
        ("Authenticated Developer", ["Personal & Shared Workspaces", "Multi-file Project Tree", "Yjs Snapshot Durability", "Full WebRTC Audio Mesh"], (239, 246, 255), (37, 99, 235)),
        ("Room Owner / Admin", ["Role Management (Owner/Editor/Viewer)", "Workspace Freeze / Close", "Audit & Execution Logs", "Export Project (ZIP/JSON)"], (245, 243, 255), (124, 58, 237)),
        ("Sandboxed Execution Service", ["Judge0 Polyglot Worker Fleet", "Max Execution Time: 10s", "Memory Cap: 256MB", "Strict Network Isolation"], (254, 243, 199), (217, 119, 6)),
    ]

    bx, by, bw, bh = 80, 150, 380, 360
    gap = 40
    for i, (ttitle, bullets, bg_c, bord_c) in enumerate(tiers):
        x = bx + i * (bw + gap)
        draw_rounded_rect(draw, [x, by, x + bw, by + bh], bg_c, bord_c, width=3, radius=12)
        draw_rounded_rect(draw, [x, by, x + bw, by + 65], bord_c, bord_c, radius=12)
        draw.rectangle([x, by + 30, x + bw, by + 65], fill=bord_c)
        draw.text((x + bw/2, by + 32), ttitle, fill=(255, 255, 255), font=f_box_h, anchor="mm")
        for j, b in enumerate(bullets):
            draw.text((x + 25, by + 95 + j * 55), f"• {b}", fill=(30, 41, 59), font=f_box_p)

    # Operational SLAs Box
    draw_rounded_rect(draw, [80, 560, w - 80, 830], (255, 255, 255), (203, 213, 225), width=2, radius=14)
    draw.text((110, 595), "Platform Service Level Objectives (SLOs) & Scaling Bounds:", fill=(15, 23, 42), font=get_font(FONT_BOLD, 22))

    slas = [
        ("Realtime Keystroke Latency", "< 50ms roundtrip across 99th percentile of concurrent WebSocket connections.", (37, 99, 235)),
        ("High Availability & Zero Loss", "99.9% uptime with crash-resilient stateless pods and instantaneous state-vector resync.", (16, 185, 129)),
        ("Benchmark Scale Profile", "100,000 concurrent collaborative connections sustained across 40 realtime worker pods.", (124, 58, 237)),
        ("Security & Isolation", "RS256 asymmetric cryptographic tokens with zero client code execution on host machines.", (225, 29, 72)),
    ]
    for idx, (st, sd, sc) in enumerate(slas):
        sy = 635 + idx * 45
        draw.rectangle([110, sy, 118, sy + 32], fill=sc)
        draw.text((135, sy + 6), st, fill=(15, 23, 42), font=get_font(FONT_BOLD, 18))
        draw.text((430, sy + 6), f"— {sd}", fill=(71, 85, 105), font=get_font(FONT_REG, 17))

    img.save(os.path.join(ASSETS_DIR, "diagram_business_workflow.png"))
    print("Generated: diagram_business_workflow.png")

# -------------------------------------------------------------
# 5. WORK BREAKDOWN STRUCTURE (WBS)
# -------------------------------------------------------------
def make_wbs():
    w, h = 1800, 1000
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = get_font(FONT_BOLD, 34)
    f_sub = get_font(FONT_REG, 19)
    f_box_h = get_font(FONT_BOLD, 19)
    f_box_p = get_font(FONT_REG, 15)

    draw.text((w/2, 40), "CollabIDE Work Breakdown Structure (WBS)", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw.text((w/2, 75), "Hierarchical Decomposition of Project Engineering Deliverables", fill=(100, 116, 139), font=f_sub, anchor="mm")

    # Root
    rx1, ry1, rx2, ry2 = w/2 - 220, 110, w/2 + 220, 180
    draw_rounded_rect(draw, [rx1, ry1, rx2, ry2], (15, 23, 42), (15, 23, 42), radius=10)
    draw.text((w/2, (ry1 + ry2)/2), "CollabIDE System Architecture", fill=(255, 255, 255), font=get_font(FONT_BOLD, 22), anchor="mm")

    # 5 Major Categories
    cats = [
        ("1.0 Auth & Security", ["1.1 RS256 JWT Token Engine", "1.2 Refresh Token Rotation", "1.3 Password Reset (FR-09)", "1.4 Account Lockout Guard"], (37, 99, 235)),
        ("2.0 CRDT Engine", ["2.1 Yjs WebSocket Relay", "2.2 State Vector Differential", "2.3 RoomManager RAM Cache", "2.4 Snapshot Compaction"], (124, 58, 237)),
        ("3.0 Execution Sandbox", ["3.1 Judge0 Queue Integration", "3.2 Polyglot Runtime Isolation", "3.3 Timeout & Memory Enforcer", "3.4 Stdout / Stderr Stream"], (217, 119, 6)),
        ("4.0 WebRTC Audio", ["4.1 Socket.IO Mesh Signalling", "4.2 RTCPeerConnection Manager", "4.3 Audio Visualizer Dock", "4.4 Auto-Leave & ICE Fallback"], (225, 29, 72)),
        ("5.0 Infra & Scale", ["5.1 Envoy Consistent Hashing", "5.2 Shared-Nothing Backend", "5.3 Docker Compose Profile", "5.4 EKS 100k Benchmark Fleet"], (16, 185, 129)),
    ]

    bx, by, bw, bh = 50, 270, 310, 480
    gap = 40

    # Draw root trunk lines
    draw.line([(w/2, ry2), (w/2, 225)], fill=(100, 116, 139), width=3)
    draw.line([(bx + bw/2, 225), (w - bx - bw/2, 225)], fill=(100, 116, 139), width=3)

    for i, (ctitle, tasks, col) in enumerate(cats):
        x = bx + i * (bw + gap)
        # Drop line from trunk
        draw.line([(x + bw/2, 225), (x + bw/2, by)], fill=(100, 116, 139), width=3)

        # Category box
        draw_rounded_rect(draw, [x, by, x + bw, by + 65], col, col, radius=10)
        draw.text((x + bw/2, by + 32), ctitle, fill=(255, 255, 255), font=f_box_h, anchor="mm")

        # Task child boxes
        for j, t in enumerate(tasks):
            ty = by + 85 + j * 95
            draw_rounded_rect(draw, [x + 10, ty, x + bw - 10, ty + 75], (248, 250, 252), (203, 213, 225), width=2, radius=8)
            draw.text((x + bw/2, ty + 38), t, fill=(30, 41, 59), font=f_box_p, anchor="mm")
            # Connect category to task
            draw.line([(x + bw/2, by + 65), (x + bw/2, ty)], fill=(203, 213, 225), width=1)

    # Deliverables Bar
    draw_rounded_rect(draw, [50, 800, w - 50, 940], (255, 255, 255), (203, 213, 225), radius=12)
    draw.text((w/2, 840), "Core Project Milestones & Verification Suites:", fill=(15, 23, 42), font=get_font(FONT_BOLD, 22), anchor="mm")
    draw.text((w/2, 885), "• 154 Modular Backend Regressions (NFR-48) • 41 Shared-Nothing Tests (SDR-01) • 48 Password Reset Assertions (FR-09) • 100k Benchmark Harness", fill=(71, 85, 105), font=get_font(FONT_REG, 18), anchor="mm")

    img.save(os.path.join(ASSETS_DIR, "diagram_wbs.png"))
    print("Generated: diagram_wbs.png")

# -------------------------------------------------------------
# 6. USE CASE DIAGRAM
# -------------------------------------------------------------
def make_usecase():
    w, h = 1800, 1000
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = get_font(FONT_BOLD, 34)
    f_sub = get_font(FONT_REG, 19)
    f_actor = get_font(FONT_BOLD, 17)
    f_uc = get_font(FONT_BOLD, 16)

    draw.text((w/2, 40), "CollabIDE Use Case Model (UML Standard)", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw.text((w/2, 75), "User Interactions, Administrative Controls, and Subsystem Boundaries", fill=(100, 116, 139), font=f_sub, anchor="mm")

    # System boundary box
    sys_x1, sys_y1, sys_x2, sys_y2 = 340, 120, 1460, 940
    draw_rounded_rect(draw, [sys_x1, sys_y1, sys_x2, sys_y2], (255, 255, 255), (148, 163, 184), width=3, radius=16)
    draw.text((sys_x1 + 30, sys_y1 + 35), "CollabIDE System Boundary", fill=(71, 85, 105), font=get_font(FONT_BOLD, 22))

    # Actors Left
    draw_actor(draw, 160, 260, "Registered Developer", f_actor)
    draw_actor(draw, 160, 680, "Room Owner / Admin", f_actor)

    # Actor Right
    draw_actor(draw, 1640, 480, "Judge0 Sandbox Engine", f_actor)

    use_cases = [
        ("UC-01: Authenticate with RS256 JWT", 450, 200, (37, 99, 235)),
        ("UC-02: Manage Account & Reset Password", 880, 200, (37, 99, 235)),
        ("UC-03: Create & Configure Workspace", 450, 350, (13, 148, 136)),
        ("UC-04: Join Workspace via Signed Ticket", 880, 350, (13, 148, 136)),
        ("UC-05: Real-time Collaborative Code Editing", 665, 490, (124, 58, 237)),
        ("UC-06: Execute Polyglot Code in Sandbox", 1120, 490, (217, 119, 6)),
        ("UC-07: Engage in Low-Latency Voice Mesh", 665, 630, (225, 29, 72)),
        ("UC-08: Manage File Tree & Save Snapshot", 450, 770, (16, 185, 129)),
        ("UC-09: Close / Delete Workspace & Lock Room", 880, 770, (225, 29, 72)),
        ("UC-10: Export Workspace to ZIP/JSON", 1120, 770, (100, 116, 139)),
    ]

    uc_locs = {}
    for code, ux, uy, col in use_cases:
        uw, uh = 310, 70
        draw.ellipse([ux - uw/2, uy - uh/2, ux + uw/2, uy + uh/2], outline=col, width=3, fill=(248, 250, 252))
        draw.text((ux, uy), code, fill=(15, 23, 42), font=f_uc, anchor="mm")
        uc_locs[code] = (ux, uy)

    # Actor associations (lines)
    # Dev lines
    dev_pt = (190, 260)
    for uc in ["UC-01: Authenticate with RS256 JWT", "UC-02: Manage Account & Reset Password", "UC-03: Create & Configure Workspace", "UC-04: Join Workspace via Signed Ticket", "UC-05: Real-time Collaborative Code Editing", "UC-06: Execute Polyglot Code in Sandbox", "UC-07: Engage in Low-Latency Voice Mesh"]:
        draw.line([dev_pt, uc_locs[uc]], fill=(148, 163, 184), width=2)

    # Owner lines
    owner_pt = (190, 680)
    for uc in ["UC-05: Real-time Collaborative Code Editing", "UC-07: Engage in Low-Latency Voice Mesh", "UC-08: Manage File Tree & Save Snapshot", "UC-09: Close / Delete Workspace & Lock Room", "UC-10: Export Workspace to ZIP/JSON"]:
        draw.line([owner_pt, uc_locs[uc]], fill=(148, 163, 184), width=2)

    # Engine lines
    eng_pt = (1610, 480)
    draw.line([eng_pt, uc_locs["UC-06: Execute Polyglot Code in Sandbox"]], fill=(217, 119, 6), width=3)

    img.save(os.path.join(ASSETS_DIR, "diagram_usecase.png"))
    print("Generated: diagram_usecase.png")

# -------------------------------------------------------------
# 7. SEQUENCE DIAGRAMS (Yjs CRDT, Auth Handshake, Code Execution, Voice)
# -------------------------------------------------------------
def make_sequence_diagrams():
    # Sequence 1: Yjs CRDT
    w, h = 1600, 900
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = get_font(FONT_BOLD, 30)
    f_sub = get_font(FONT_REG, 17)
    f_actor = get_font(FONT_BOLD, 17)
    f_msg = get_font(FONT_REG, 15)
    f_note = get_font(FONT_REG, 14)

    draw.text((w/2, 40), "Sequence Diagram 1: Real-time Yjs CRDT Vector Resync & Snapshotting", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw.text((w/2, 70), "State Vector Differential Handshake and Debounced Atlas Persistence", fill=(100, 116, 139), font=f_sub, anchor="mm")

    cols = [
        ("Client A (Alice)", 180),
        ("Envoy Proxy", 500),
        ("Realtime Pod", 820),
        ("Redis Shard", 1140),
        ("MongoDB Atlas", 1420),
    ]

    for name, cx in cols:
        draw_rounded_rect(draw, [cx - 90, 110, cx + 90, 160], (241, 245, 249), (30, 41, 59), radius=8)
        draw.text((cx, 135), name, fill=(15, 23, 42), font=f_actor, anchor="mm")
        draw.line([(cx, 160), (cx, 850)], fill=(203, 213, 225), width=2)

    # Messages
    msgs = [
        (180, 500, 200, "1. WS Connect (?roomId=xyz&ticket=jwt)", True),
        (500, 820, 250, "2. Hash roomId -> Route to Owner Pod", True),
        (820, 180, 300, "3. Step 1: Send Server State Vector", False),
        (180, 820, 350, "4. Step 2: Send Client Missing CRDT Updates", True),
        (820, 820, 400, "5. Y.applyUpdate(doc, clientUpdate)", True),
        (820, 1140, 460, "6. Publish Presence to Redis Shard", True),
        (820, 180, 520, "7. Broadcast Synced Update (Binary)", False),
        (820, 1420, 600, "8. Flush Batched Doc Blob (10s Debounce)", True),
        (1420, 820, 660, "9. Ack DB Write Committed", False),
        (820, 1420, 740, "10. Compact Snapshot & Update Version", True),
    ]

    for x1, x2, y, text, is_fwd in msgs:
        col = (37, 99, 235) if is_fwd else (16, 185, 129)
        if x1 == x2:
            # Self loop
            draw.line([(x1, y), (x1 + 60, y), (x1 + 60, y + 30), (x1, y + 30)], fill=col, width=2)
            draw_arrow(draw, (x1 + 60, y + 30), (x1, y + 30), fill=col)
            draw.text((x1 + 70, y + 15), text, fill=(15, 23, 42), font=f_msg)
        else:
            draw_arrow(draw, (x1, y), (x2, y), fill=col, label=text, font=f_msg)

    img.save(os.path.join(ASSETS_DIR, "diagram_sequence_yjs.png"))
    print("Generated: diagram_sequence_yjs.png")

    # Sequence 2: RS256 Auth & Ticket
    img2 = Image.new("RGB", (1600, 850), (255, 255, 255))
    draw2 = ImageDraw.Draw(img2)
    draw2.text((w/2, 40), "Sequence Diagram 2: RS256 Asymmetric Auth & Room Ticket Issuance", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw2.text((w/2, 70), "Control Plane / Data Plane Decoupled Authentication Architecture", fill=(100, 116, 139), font=f_sub, anchor="mm")

    cols2 = [
        ("Browser Client", 200),
        ("REST API Control Plane", 600),
        ("MongoDB Atlas", 1000),
        ("Realtime Pod Data Plane", 1400),
    ]
    for name, cx in cols2:
        draw_rounded_rect(draw2, [cx - 110, 110, cx + 110, 160], (241, 245, 249), (30, 41, 59), radius=8)
        draw2.text((cx, 135), name, fill=(15, 23, 42), font=f_actor, anchor="mm")
        draw2.line([(cx, 160), (cx, 800)], fill=(203, 213, 225), width=2)

    msgs2 = [
        (200, 600, 210, "1. POST /api/auth/login {email, password}", True),
        (600, 1000, 270, "2. Query User & Verify Argon2/Bcrypt Hash", True),
        (1000, 600, 330, "3. Return User Record & Permissions", False),
        (600, 200, 390, "4. Issue RS256 Access Token & Refresh Cookie", False),
        (200, 600, 460, "5. POST /api/rooms/:roomId/ticket", True),
        (600, 1000, 520, "6. Verify Room Membership & Role in DB", True),
        (600, 200, 580, "7. Return 30s Signed Room Ticket {uid, rid, role}", False),
        (200, 1400, 660, "8. WS Connect with ?ticket=...", True),
        (1400, 1400, 720, "9. Verify RS256 Public Key (Zero DB Calls!)", True),
    ]
    for x1, x2, y, text, is_fwd in msgs2:
        col = (37, 99, 235) if is_fwd else (16, 185, 129)
        if x1 == x2:
            draw2.line([(x1, y), (x1 + 60, y), (x1 + 60, y + 30), (x1, y + 30)], fill=col, width=2)
            draw_arrow(draw2, (x1 + 60, y + 30), (x1, y + 30), fill=col)
            draw2.text((x1 + 70, y + 15), text, fill=(15, 23, 42), font=f_msg)
        else:
            draw_arrow(draw2, (x1, y), (x2, y), fill=col, label=text, font=f_msg)

    img2.save(os.path.join(ASSETS_DIR, "diagram_sequence_auth.png"))
    print("Generated: diagram_sequence_auth.png")

    # Sequence 3: Judge0 Execution
    img3 = Image.new("RGB", (1600, 850), (255, 255, 255))
    draw3 = ImageDraw.Draw(img3)
    draw3.text((w/2, 40), "Sequence Diagram 3: Sandboxed Polyglot Code Execution Pipeline", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw3.text((w/2, 70), "Asynchronous Job Submission, Resource Limits, and Terminal Broadcast", fill=(100, 116, 139), font=f_sub, anchor="mm")

    cols3 = [
        ("IDE Client", 200),
        ("Realtime Pod", 600),
        ("Judge0 Proxy / Queue", 1050),
        ("Isolated Docker Container", 1450),
    ]
    for name, cx in cols3:
        draw_rounded_rect(draw3, [cx - 100, 110, cx + 100, 160], (241, 245, 249), (30, 41, 59), radius=8)
        draw3.text((cx, 135), name, fill=(15, 23, 42), font=f_actor, anchor="mm")
        draw3.line([(cx, 160), (cx, 800)], fill=(203, 213, 225), width=2)

    msgs3 = [
        (200, 600, 210, "1. Click 'Run Code' -> POST /api/execute", True),
        (600, 1050, 280, "2. Dispatch Job {source_code, lang_id, stdin}", True),
        (1050, 1450, 350, "3. Spawn Ephemeral Container (CPU: 1, RAM: 256M)", True),
        (1450, 1450, 430, "4. Compile & Execute with 10s Wall-Time Limit", True),
        (1450, 1050, 510, "5. Return Status (stdout, stderr, exit_code)", False),
        (1050, 600, 590, "6. Webhook / Polling Result Retrieved", False),
        (600, 200, 670, "7. Broadcast Execution Payload to All Room Clients", False),
        (200, 200, 740, "8. Render Stdout / Stderr in Interactive Terminal Dock", True),
    ]
    for x1, x2, y, text, is_fwd in msgs3:
        col = (217, 119, 6) if is_fwd else (16, 185, 129)
        if x1 == x2:
            draw3.line([(x1, y), (x1 + 60, y), (x1 + 60, y + 30), (x1, y + 30)], fill=col, width=2)
            draw_arrow(draw3, (x1 + 60, y + 30), (x1, y + 30), fill=col)
            draw3.text((x1 + 70, y + 15), text, fill=(15, 23, 42), font=f_msg)
        else:
            draw_arrow(draw3, (x1, y), (x2, y), fill=col, label=text, font=f_msg)

    img3.save(os.path.join(ASSETS_DIR, "diagram_sequence_judge0.png"))
    print("Generated: diagram_sequence_judge0.png")

# -------------------------------------------------------------
# 8. ENTITY-RELATIONSHIP DIAGRAM (ERD)
# -------------------------------------------------------------
def make_erd():
    w, h = 1800, 1000
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = get_font(FONT_BOLD, 34)
    f_sub = get_font(FONT_REG, 19)
    f_ent_h = get_font(FONT_BOLD, 20)
    f_attr = get_font(FONT_REG, 15)
    f_pk = get_font(FONT_BOLD, 15)

    draw.text((w/2, 40), "CollabIDE Relational & Document Entity-Relationship Diagram (ERD)", fill=(15, 23, 42), font=f_title, anchor="mm")
    draw.text((w/2, 75), "MongoDB Atlas Document Schemas, Indexes, and Relational Keys", fill=(100, 116, 139), font=f_sub, anchor="mm")

    entities = [
        ("User", 100, 140, 360, 440, [
            ("PK _id : ObjectId", True),
            ("email : String (Unique, Indexed)", False),
            ("password : String (Bcrypt Hash)", False),
            ("name : String", False),
            ("resetPasswordToken : String (RS256)", False),
            ("resetPasswordExpires : Date", False),
            ("failedLoginAttempts : Number", False),
            ("lockUntil : Date", False),
            ("createdAt : Date", False),
        ], (37, 99, 235)),

        ("Room", 600, 140, 420, 520, [
            ("PK _id : ObjectId", True),
            ("roomId : String (Unique, Indexed)", False),
            ("title : String", False),
            ("ownerId : ObjectId (FK -> User)", True),
            ("ydocState : Buffer (Binary CRDT)", False),
            ("files : Array<FileNode>", False),
            ("participants : Array<Participant>", False),
            ("isClosed : Boolean", False),
            ("version : Number", False),
            ("updatedAt : Date", False),
        ], (124, 58, 237)),

        ("WorkspaceSnapshot", 1200, 140, 420, 420, [
            ("PK _id : ObjectId", True),
            ("roomId : String (Indexed)", True),
            ("snapshotData : Buffer (Binary Yjs)", False),
            ("fileTreeSnapshot : Array", False),
            ("snapshotVersion : Number", False),
            ("createdAt : Date (TTL Index)", False),
            ("createdByUser : ObjectId (FK)", False),
        ], (16, 185, 129)),

        ("RefreshToken", 100, 620, 360, 320, [
            ("PK _id : ObjectId", True),
            ("userId : ObjectId (FK -> User)", True),
            ("tokenHash : String (Indexed)", False),
            ("expiresAt : Date (TTL Index)", False),
            ("createdAt : Date", False),
        ], (225, 29, 72)),

        ("ExecutionLog", 600, 620, 420, 320, [
            ("PK _id : ObjectId", True),
            ("roomId : String (FK -> Room)", True),
            ("userId : ObjectId (FK -> User)", True),
            ("languageId : Number", False),
            ("status : String", False),
            ("executionTime : Number", False),
            ("memoryUsed : Number", False),
            ("createdAt : Date", False),
        ], (217, 119, 6)),

        ("RoomParticipant", 1200, 620, 420, 320, [
            ("PK _id : ObjectId", True),
            ("roomId : String (FK -> Room)", True),
            ("userId : ObjectId (FK -> User)", True),
            ("role : Enum('Owner','Editor','Viewer')", False),
            ("joinedAt : Date", False),
            ("lastActiveAt : Date", False),
        ], (100, 116, 139)),
    ]

    for name, ex, ey, ew, eh, attrs, col in entities:
        draw_rounded_rect(draw, [ex, ey, ex + ew, ey + eh], (255, 255, 255), col, width=3, radius=10)
        draw_rounded_rect(draw, [ex, ey, ex + ew, ey + 45], col, col, radius=10)
        draw.rectangle([ex, ey + 20, ex + ew, ey + 45], fill=col)
        draw.text((ex + ew/2, ey + 22), name, fill=(255, 255, 255), font=f_ent_h, anchor="mm")
        for idx, (att, is_pk) in enumerate(attrs):
            fnt = f_pk if is_pk else f_attr
            col_txt = (225, 29, 72) if is_pk else (30, 41, 59)
            draw.text((ex + 15, ey + 65 + idx * 30), att, fill=col_txt, font=fnt)

    # Relationships Crow's Foot Lines
    # User -> Room (1 to N)
    draw.line([(460, 260), (600, 260)], fill=(100, 116, 139), width=3)
    draw.text((475, 240), "1", fill=(15, 23, 42), font=get_font(FONT_BOLD, 16))
    draw.text((580, 240), "N", fill=(15, 23, 42), font=get_font(FONT_BOLD, 16))

    # Room -> Snapshot (1 to N)
    draw.line([(1020, 260), (1200, 260)], fill=(100, 116, 139), width=3)
    draw.text((1035, 240), "1", fill=(15, 23, 42), font=get_font(FONT_BOLD, 16))
    draw.text((1180, 240), "N", fill=(15, 23, 42), font=get_font(FONT_BOLD, 16))

    # User -> RefreshToken (1 to N)
    draw.line([(280, 580), (280, 620)], fill=(100, 116, 139), width=3)
    draw.text((290, 590), "1:N", fill=(15, 23, 42), font=get_font(FONT_BOLD, 16))

    # Room -> ExecutionLog (1 to N)
    draw.line([(810, 660), (810, 620)], fill=(100, 116, 139), width=3)
    draw.text((820, 640), "1:N", fill=(15, 23, 42), font=get_font(FONT_BOLD, 16))

    # Room -> Participant (1 to N)
    draw.line([(1020, 450), (1110, 450), (1110, 780), (1200, 780)], fill=(100, 116, 139), width=2)
    draw.text((1120, 760), "1:N", fill=(15, 23, 42), font=get_font(FONT_BOLD, 16))

    img.save(os.path.join(ASSETS_DIR, "diagram_erd.png"))
    print("Generated: diagram_erd.png")

# -------------------------------------------------------------
# 9. UI SCREEN MOCKUPS (Landing, Auth, IDE Workspace)
# -------------------------------------------------------------
def make_ui_screens():
    # Screen 1: IDE Workspace
    w, h = 1800, 1000
    img = Image.new("RGB", (w, h), (30, 30, 30))
    draw = ImageDraw.Draw(img)
    f_top = get_font(FONT_BOLD, 16)
    f_code = get_font(FONT_MONO, 17)
    f_tree = get_font(FONT_REG, 16)

    # Top Menu Bar
    draw.rectangle([0, 0, w, 45], fill=(45, 45, 45))
    draw.text((25, 22), "CollabIDE — Distributed Cloud Workspace [Room: production-engine-v2]", fill=(204, 204, 204), font=f_top, anchor="lm")
    # Voice Bar & Avatars Right
    draw_rounded_rect(draw, [w - 450, 8, w - 180, 38], (34, 197, 94), (34, 197, 94), radius=6)
    draw.text((w - 315, 23), "🎙️ Voice Connected (3 Peers)", fill=(255, 255, 255), font=get_font(FONT_BOLD, 14), anchor="mm")
    draw.ellipse([w - 150, 8, w - 120, 38], fill=(59, 130, 246))
    draw.text((w - 135, 23), "A", fill=(255, 255, 255), font=get_font(FONT_BOLD, 15), anchor="mm")
    draw.ellipse([w - 110, 8, w - 80, 38], fill=(236, 72, 153))
    draw.text((w - 95, 23), "B", fill=(255, 255, 255), font=get_font(FONT_BOLD, 15), anchor="mm")
    draw.ellipse([w - 70, 8, w - 40, 38], fill=(16, 185, 129))
    draw.text((w - 55, 23), "C", fill=(255, 255, 255), font=get_font(FONT_BOLD, 15), anchor="mm")

    # Left Activity Bar (Icons)
    draw.rectangle([0, 45, 55, h - 30], fill=(51, 51, 51))
    draw.text((27, 80), "📁", fill=(255, 255, 255), font=get_font(FONT_REG, 24), anchor="mm")
    draw.text((27, 140), "🔍", fill=(150, 150, 150), font=get_font(FONT_REG, 24), anchor="mm")
    draw.text((27, 200), "⚙️", fill=(150, 150, 150), font=get_font(FONT_REG, 24), anchor="mm")

    # File Explorer Sidebar
    draw.rectangle([55, 45, 340, h - 30], fill=(37, 37, 38))
    draw.text((75, 75), "EXPLORER: COLLAB-IDE", fill=(187, 187, 187), font=get_font(FONT_BOLD, 14))
    
    files = [
        ("📁 src/", 0),
        ("  📁 modules/", 1),
        ("    📄 roomManager.js", 2),
        ("    📄 yjsRelay.js", 2),
        ("    📄 judge0Proxy.js", 2),
        ("  📄 server.js", 1),
        ("  📄 package.json", 1),
        ("📄 Dockerfile", 0),
        ("📄 README.md", 0),
    ]
    for idx, (f, lvl) in enumerate(files):
        fy = 110 + idx * 32
        if "roomManager.js" in f:
            draw.rectangle([55, fy - 6, 340, fy + 24], fill=(55, 55, 61))
            draw.text((75, fy), f, fill=(255, 255, 255), font=f_tree)
        else:
            draw.text((75, fy), f, fill=(204, 204, 204), font=f_tree)

    # Editor Header Tabs
    draw.rectangle([340, 45, w, 85], fill=(45, 45, 45))
    draw.rectangle([340, 45, 540, 85], fill=(30, 30, 30))
    draw.text((370, 65), "📄 roomManager.js", fill=(255, 255, 255), font=f_top, anchor="lm")
    draw.text((515, 65), "×", fill=(150, 150, 150), font=f_top, anchor="mm")

    # Run Button
    draw_rounded_rect(draw, [w - 180, 50, w - 30, 80], (37, 99, 235), (37, 99, 235), radius=5)
    draw.text((w - 105, 65), "▶ RUN CODE", fill=(255, 255, 255), font=get_font(FONT_BOLD, 14), anchor="mm")

    # Monaco Editor Code Area
    code_lines = [
        "const Y = require('yjs');",
        "const { WebsocketProvider } = require('y-websocket');",
        "",
        "class RoomManager {",
        "  constructor() {",
        "    this.docs = new Map(); // Local RAM Yjs Documents Cache",
        "    this.dirtyRooms = new Set();",
        "  }",
        "",
        "  async getOrCreateRoom(roomId) {",
        "    if (this.docs.has(roomId)) {",
        "      return this.docs.get(roomId);",
        "    }",
        "    // Reconcile snapshot from MongoDB Atlas",
        "    const snapshot = await MongoDatabase.getSnapshot(roomId);",
        "    const ydoc = new Y.Doc();",
        "    if (snapshot) Y.applyUpdate(ydoc, snapshot.binary);",
        "    this.docs.set(roomId, ydoc);",
        "    return ydoc;",
        "  }",
        "}",
        "module.exports = { RoomManager };",
    ]

    for idx, cl in enumerate(code_lines):
        cy = 110 + idx * 26
        # Line number
        draw.text((365, cy), f"{idx+1:2d}", fill=(110, 118, 129), font=f_code)
        # Code text
        draw.text((410, cy), cl, fill=(220, 220, 220), font=f_code)

    # Collaborative Cursor Simulation (Bob)
    draw.line([(550, 368), (550, 394)], fill=(236, 72, 153), width=2)
    draw.rectangle([550, 350, 600, 368], fill=(236, 72, 153))
    draw.text((575, 359), "Bob", fill=(255, 255, 255), font=get_font(FONT_BOLD, 12), anchor="mm")

    # Terminal Output Panel (Bottom Dock)
    term_y = 680
    draw.rectangle([340, term_y, w, h - 30], fill=(24, 24, 24))
    draw.rectangle([340, term_y, w, term_y + 35], fill=(37, 37, 38))
    draw.text((360, term_y + 18), "TERMINAL / JUDGE0 EXECUTION OUTPUT", fill=(204, 204, 204), font=get_font(FONT_BOLD, 13), anchor="lm")

    term_lines = [
        ("[2026-11-18 10:15:02] [Judge0 Sandbox] Environment initialized: Node.js v20.11.0", (34, 197, 94)),
        ("[2026-11-18 10:15:03] [Judge0 Sandbox] Compiling and executing roomManager.js...", (148, 163, 184)),
        ("✅ RoomManager initialized with 0 active leaks. Memory cap: 256MB.", (255, 255, 255)),
        ("📊 Benchmark: Snapshot compaction completed in 4.2ms. Zero data loss invariant confirmed.", (59, 130, 246)),
        ("Process finished with exit code 0 (Execution time: 0.124s, Memory: 18.4MB)", (34, 197, 94)),
    ]
    for idx, (tl, col) in enumerate(term_lines):
        draw.text((360, term_y + 50 + idx * 26), tl, fill=col, font=get_font(FONT_MONO, 15))

    # Bottom Status Bar
    draw.rectangle([0, h - 30, w, h], fill=(0, 122, 204))
    draw.text((25, h - 15), "⚡ CollabIDE Ready | UTF-8 | JavaScript | Tab Size: 2 | Latency: 18ms", fill=(255, 255, 255), font=get_font(FONT_REG, 13), anchor="lm")
    draw.text((w - 25, h - 15), "Hetzner Node: pod-alpha-01 | Envoy Ring-Hash: OK", fill=(255, 255, 255), font=get_font(FONT_REG, 13), anchor="rm")

    img.save(os.path.join(ASSETS_DIR, "screen_workspace.png"))
    print("Generated: screen_workspace.png")

    # Screen 2: Landing Page Mockup
    img_land = Image.new("RGB", (1800, 950), (15, 23, 42))
    draw_l = ImageDraw.Draw(img_land)
    draw_l.text((w/2, 140), "CollabIDE", fill=(255, 255, 255), font=get_font(FONT_BOLD, 64), anchor="mm")
    draw_l.text((w/2, 210), "Distributed, Fault-Tolerant, Real-Time Cloud Collaborative IDE", fill=(148, 163, 184), font=get_font(FONT_REG, 26), anchor="mm")
    draw_l.text((w/2, 260), "Conflict-Free Replicated Data Types (CRDT) • Polyglot Sandboxed Execution • WebRTC Mesh Audio", fill=(59, 130, 246), font=get_font(FONT_BOLD, 20), anchor="mm")

    draw_rounded_rect(draw_l, [w/2 - 200, 320, w/2 + 200, 390], (37, 99, 235), (37, 99, 235), radius=10)
    draw_l.text((w/2, 355), "LAUNCH WORKSPACE", fill=(255, 255, 255), font=get_font(FONT_BOLD, 22), anchor="mm")

    # 3 Feature cards
    features = [
        ("Zero-Conflict CRDTs", "Mathematically proven Yjs CRDT synchronization with state vector differential exchange.", (30, 41, 59)),
        ("Polyglot Judge0 Sandbox", "Compile and run C++, Python, JavaScript, and Java in resource-isolated containers.", (30, 41, 59)),
        ("Shared-Nothing Pods", "Envoy ring-hash routing guarantees 100k scale and zero data loss on pod failover.", (30, 41, 59)),
    ]
    card_w = 480
    card_gap = 50
    for idx, (ft, fd, fc) in enumerate(features):
        cx = 120 + idx * (card_w + card_gap)
        draw_rounded_rect(draw_l, [cx, 470, cx + card_w, 750], fc, (51, 65, 85), width=2, radius=14)
        draw_l.text((cx + card_w/2, 530), ft, fill=(255, 255, 255), font=get_font(FONT_BOLD, 24), anchor="mm")
        draw_l.text((cx + 40, 600), fd, fill=(203, 213, 225), font=get_font(FONT_REG, 18))

    img_land.save(os.path.join(ASSETS_DIR, "screen_landing.png"))
    print("Generated: screen_landing.png")

if __name__ == "__main__":
    make_process_model()
    make_gantt_chart()
    make_workflow_diagram()
    make_business_workflow()
    make_wbs()
    make_usecase()
    make_sequence_diagrams()
    make_erd()
    make_ui_screens()
    print("ALL DIAGRAMS SUCCESSFULLY GENERATED IN docs/report_assets/")
