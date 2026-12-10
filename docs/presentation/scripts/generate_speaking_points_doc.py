"""
CollabIDE Slide Speaking Points Document Generator
Extracts and structures exhaustive speaking points, technical rationales,
and examiner Q&A defenses for Slides 3, 4, 5, 6, 7, 14, and 15 into a professional PDF.
"""

import os
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

OUTPUT_DOCX = r"c:\Users\Admin\Downloads\CollabIDE-demo\docs\presentation\CollabIDE_Slide_Speaking_Points.docx"
OUTPUT_PDF = r"c:\Users\Admin\Downloads\CollabIDE-demo\docs\presentation\CollabIDE_Slide_Speaking_Points.pdf"

def build_speaking_points_doc():
    doc = docx.Document()

    # Set 1-inch margins
    for s in doc.sections:
        s.top_margin = Inches(0.8)
        s.bottom_margin = Inches(0.8)
        s.left_margin = Inches(0.8)
        s.right_margin = Inches(0.8)

    # Styles helper
    def add_p(text="", size=11, bold=False, italic=False, color="1E293B", align=WD_ALIGN_PARAGRAPH.LEFT, space_before=0, space_after=4, line_spacing=1.15):
        p = doc.add_paragraph()
        p.alignment = align
        p.paragraph_format.space_before = Pt(space_before)
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.line_spacing = line_spacing
        if text:
            run = p.add_run(text)
            run.font.name = "Segoe UI"
            run.font.size = Pt(size)
            run.bold = bold
            run.italic = italic
            r, g, b = int(color[0:2], 16), int(color[2:4], 16), int(color[4:6], 16)
            run.font.color.rgb = RGBColor(r, g, b)
        return p

    def add_title(text):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(2)
        run = p.add_run(text)
        run.font.name = "Segoe UI"
        run.font.size = Pt(24)
        run.bold = True
        run.font.color.rgb = RGBColor(30, 41, 59)
        return p

    def add_subtitle(text):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(18)
        run = p.add_run(text)
        run.font.name = "Segoe UI"
        run.font.size = Pt(12)
        run.italic = True
        run.font.color.rgb = RGBColor(71, 85, 105)
        return p

    def add_slide_header(slide_num, title, category):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(16)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_with_next = True

        # Slide pill
        r_num = p.add_run(f" SLIDE {slide_num} ")
        r_num.font.name = "Segoe UI"
        r_num.font.size = Pt(10)
        r_num.bold = True
        r_num.font.color.rgb = RGBColor(255, 255, 255)
        # Background color for pill
        shd = parse_xml(r'<w:shd {} w:fill="2563EB"/>'.format(nsdecls('w')))
        r_num._r.get_or_add_rPr().append(shd)

        r_space = p.add_run("  ")
        r_title = p.add_run(title)
        r_title.font.name = "Segoe UI"
        r_title.font.size = Pt(16)
        r_title.bold = True
        r_title.font.color.rgb = RGBColor(15, 23, 42)

        r_cat = p.add_run(f"  •  [{category}]")
        r_cat.font.name = "Segoe UI"
        r_cat.font.size = Pt(11)
        r_cat.font.color.rgb = RGBColor(100, 116, 139)

    def add_box(title, text_lines, bg_hex="F1F5F9", border_hex="CBD5E1", title_color="0F172A"):
        table = doc.add_table(rows=1, cols=1)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = False
        cell = table.cell(0, 0)
        cell.width = Inches(6.9)

        shd = parse_xml(r'<w:shd {} w:fill="{}"/>'.format(nsdecls('w'), bg_hex))
        cell._tc.get_or_add_tcPr().append(shd)

        tblBorders = parse_xml(r'''<w:tblBorders xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
            <w:top w:val="none"/>
            <w:left w:val="single" w:sz="24" w:space="0" w:color="''' + border_hex + r'''"/>
            <w:bottom w:val="none"/>
            <w:right w:val="none"/>
        </w:tblBorders>''')
        table._tbl.tblPr.append(tblBorders)

        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(2)
        r_t = p.add_run(title + "\n")
        r_t.font.name = "Segoe UI"
        r_t.font.size = Pt(11)
        r_t.bold = True
        r_t.font.color.rgb = RGBColor(int(title_color[0:2], 16), int(title_color[2:4], 16), int(title_color[4:6], 16))

        for line in text_lines:
            p_line = cell.add_paragraph()
            p_line.paragraph_format.space_before = Pt(1)
            p_line.paragraph_format.space_after = Pt(2)
            p_line.paragraph_format.line_spacing = 1.15
            r = p_line.add_run(line)
            r.font.name = "Segoe UI"
            r.font.size = Pt(10)
            r.font.color.rgb = RGBColor(30, 41, 59)

        p_spacer = doc.add_paragraph()
        p_spacer.paragraph_format.space_before = Pt(0)
        p_spacer.paragraph_format.space_after = Pt(4)

    def add_bullet_point(lead, body):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.2)
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.15
        
        r_bullet = p.add_run("• ")
        r_bullet.font.name = "Segoe UI"
        r_bullet.font.size = Pt(11)
        r_bullet.bold = True
        r_bullet.font.color.rgb = RGBColor(37, 99, 235)

        r_lead = p.add_run(lead + " ")
        r_lead.font.name = "Segoe UI"
        r_lead.font.size = Pt(10.5)
        r_lead.bold = True
        r_lead.font.color.rgb = RGBColor(15, 23, 42)

        r_body = p.add_run(body)
        r_body.font.name = "Segoe UI"
        r_body.font.size = Pt(10.5)
        r_body.font.color.rgb = RGBColor(51, 65, 85)

    def add_section_h(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.font.name = "Segoe UI"
        run.font.size = Pt(12)
        run.bold = True
        run.font.color.rgb = RGBColor(30, 41, 59)

    # -------------------------------------------------------------
    # DOCUMENT HEADER
    # -------------------------------------------------------------
    add_title("CollabIDE Final Defense: Master Slide Speaking Points")
    add_subtitle("Exhaustive Presentation Script, Architectural Deep Dives & Examiner Defense Traps for Slides 3, 4, 5, 6, 7, 14, and 15")

    # =============================================================
    # SLIDE 3: INTRODUCTION
    # =============================================================
    add_slide_header(3, "Introduction", "Foundations & Vision")
    add_box("🎯 15-Second Executive Takeaway (Elevator Pitch)", [
        "\"CollabIDE is an open-source, zero-install collaborative Cloud IDE engineered to eliminate the friction of modern software development and academic pair-programming. Unlike traditional desktop extensions or raw collaborative text boxes, CollabIDE unifies conflict-free CRDT editing, live instructor RBAC controls, native peer-to-peer audio, interactive terminal tooling, and containerized polyglot execution in a single browser tab.\""
    ], bg_hex="EFF6FF", border_hex="3B82F6", title_color="1E40AF")

    add_section_h("Key Speaking Points & Technical Flow")
    add_bullet_point("The Vision & Problem Context:", "Start by emphasizing that software education and modern development are inherently collaborative, yet teams remain forced to context-switch across 4 disconnected tools (Zoom for voice, VS Code Live Share for typing, local compilers for running, and GitHub for syncing). CollabIDE unifies all four.")
    add_bullet_point("Pillar 1 — Conflict-Free CRDT Synchronization:", "Explain that real-time typing is powered by Yjs binary Conflict-Free Replicated Data Types bound to the Monaco Editor. Highlight that CRDTs mathematically guarantee convergence across concurrent multi-file edits without a central transformation server, completely eliminating merge collisions.")
    add_bullet_point("Pillar 2 — Dynamic Room Leader RBAC:", "Explain that in academic pair-programming and live university lab sessions, unrestricted access leads to chaos. CollabIDE gives instructors/owners granular controls to grant/revoke Editor permissions and enforce microphone mute live without disconnecting active sockets.")
    add_bullet_point("Pillar 3 — Complete In-Browser Cloud Workspace:", "Detail the full developer workflow: virtualized file tree supporting 50,000+ files, embedded xterm.js PTY terminal, live port preview iframes for web apps, and visual Git diff viewing.")
    add_bullet_point("Pillar 4 — High-Scale Resilient Architecture:", "Introduce the high-performance foundation: stateless Control/Data Plane split with 60-second RS256 tickets, Envoy consistent ring-hashing, off-hot-path Redis, and encrypted WebRTC audio.")

    add_box("⚠️ Examiner Trap & Winning Defense", [
        "Q: \"Why build a custom collaborative IDE when Microsoft VS Code Live Share and Google Docs already exist?\"",
        "Model Answer: Google Docs is a text processor—it lacks syntax trees, Language Server Protocols, terminal emulation, and code execution. VS Code Live Share requires both users to install desktop software, depends entirely on the host developer's machine staying awake, and officially deprecated built-in audio in 2022. CollabIDE is 100% browser-based (zero-install), host-independent, persistent, and integrates native voice directly."
    ], bg_hex="FEF3C7", border_hex="D97706", title_color="92400E")

    # =============================================================
    # SLIDE 4: BACKGROUND
    # =============================================================
    add_slide_header(4, "Background & Competitive Landscape", "Market Need")
    add_box("🎯 15-Second Executive Takeaway (Elevator Pitch)", [
        "\"The collaborative development landscape is fragmented between expensive, closed-source cloud platforms and desktop-bound tools with deprecated communication features. CollabIDE bridges this critical engineering gap by delivering an open-source, self-hostable solution combining zero-install browser access, native voice, and live access control.\""
    ], bg_hex="EFF6FF", border_hex="3B82F6", title_color="1E40AF")

    add_section_h("Key Speaking Points & Technical Flow")
    add_bullet_point("Analysis of Cloud Platforms (Replit, CodeSandbox, Codespaces):", "Point out that while cloud containers exist, they are closed-source, expensive, lack built-in voice chat, and lack structured instructor-led access controls. Furthermore, their reliance on dedicated virtual machines per user results in high operational bills that prevent university self-hosting.")
    add_bullet_point("Analysis of Installed/Desktop Tools (Live Share, Zed):", "Highlight that VS Code Live Share audio was discontinued by Microsoft in 2022, and sessions die the moment the host closes their laptop. Zed is restricted to macOS/Linux desktop installations and lacks browser zero-install access.")
    add_bullet_point("The Academic Computer Lab Dilemma:", "Stress that university lab workstations have locked administrative privileges. Students cannot install custom runtimes, desktop extensions, or heavy toolchains. A browser-accessible URL is the only universally viable deployment model.")
    add_bullet_point("The Market Gap Closed by CollabIDE:", "Conclude that CollabIDE is the first platform to combine: (1) Browser zero-install access, (2) Yjs CRDT sync, (3) Native WebRTC voice, (4) Instructor RBAC, and (5) Safe containerized code execution into a single self-hostable system.")

    # =============================================================
    # SLIDE 5: COMPETITOR COMPARISON
    # =============================================================
    add_slide_header(5, "Competitor Comparison Matrix", "Empirical Evaluation")
    add_box("🎯 15-Second Executive Takeaway (Elevator Pitch)", [
        "\"Across 12 rigorous pedagogical and distributed system criteria, CollabIDE is the only platform that achieves green checkmarks across zero-install access, CRDT conflict-free editing, built-in voice, shared execution output, live instructor RBAC, and complete self-hostability.\""
    ], bg_hex="EFF6FF", border_hex="3B82F6", title_color="1E40AF")

    add_section_h("Key Speaking Points & Technical Flow")
    add_bullet_point("Guiding the Committee through the Matrix:", "Walk the committee through the visual contrast: CollabIDE features green checks across all 12 operational dimensions, whereas competitors have severe gaps.")
    add_bullet_point("Differentiating CRDT vs. Operational Transformation (OT):", "Highlight that VS Code Live Share and Google Docs rely on OT, which requires centralized locking servers that freeze under network latency. CollabIDE uses Yjs CRDTs for O(1) state-vector synchronization.")
    add_bullet_point("The Voice Differentiator:", "Point out that built-in voice is missing from Replit, CodeSandbox, and Codespaces, and deprecated in Live Share. CollabIDE embeds native P2P voice without third-party services.")
    add_bullet_point("Shared Execution vs. Private Terminals:", "In Replit and Live Share, terminal execution is either private to the runner or tied to the host. In CollabIDE, execution results and stdout/stderr are broadcast to the room so all collaborators see the results simultaneously.")

    add_box("⚠️ Examiner Trap & Winning Defense", [
        "Q: \"Why do you have a red cross for 'No account required for guests'? Wouldn't anonymous access be more convenient?\"",
        "Model Answer: Allowing unauthenticated guests into a cloud IDE with remote code execution is a critical security vulnerability. It invites automated bot nets, cryptocurrency mining scripts, and severe abuse. We intentionally enforce RS256 authentication to ensure complete auditability, account lockout protection, and resource accountability."
    ], bg_hex="FEF3C7", border_hex="D97706", title_color="92400E")

    # =============================================================
    # SLIDE 6: PROBLEM STATEMENT & STAKEHOLDERS
    # =============================================================
    add_slide_header(6, "Problem Statement & Stakeholders", "Requirements Engineering")
    add_box("🎯 15-Second Executive Takeaway (Elevator Pitch)", [
        "\"Collaborative coding today suffers from a fragmented multi-app tool stack, lack of structured access controls in shared environments, and severe scalability bottlenecks during reconnect storms. CollabIDE is engineered specifically to empower Students, Instructors, and Engineering Teams.\""
    ], bg_hex="EFF6FF", border_hex="3B82F6", title_color="1E40AF")

    add_section_h("Key Speaking Points & Technical Flow")
    add_bullet_point("Problem 1 — The Fragmented Tool Stack:", "Describe the friction of a real-world coding session: developers juggle Discord for voice, Zoom for screen share, VS Code for typing, and GitHub for syncing. This creates constant context-switching and version desynchronization.")
    add_bullet_point("Problem 2 — Lack of Structured Access Control:", "In live university lab demonstrations or technical interviews, unconstrained collaborative editors permit any participant to inadvertently overwrite code or delete files. There is no concept of a 'Presenter' or 'Room Leader'.")
    add_bullet_point("Problem 3 — Reconnect Storms ('Thundering Herd'):", "Explain the hidden backend bottleneck: when 1,000 students experience a network blip, naive WebSocket servers fire 1,000 simultaneous database queries to re-authenticate users, causing database pool exhaustion and cascading cluster crashes.")
    add_bullet_point("Stakeholder Impact Mapping:", 
        "\n  • Students: Instant, zero-install persistent coding workspace with integrated terminal, Git UI, and voice."
        "\n  • Instructors: Live edit controls, hard mute, and shared execution output without messy screen shares."
        "\n  • Small Dev Teams: Self-hostable Cloud IDE with snapshots, LSP autocompletion, and low infrastructure costs."
    )

    # =============================================================
    # SLIDE 7: PROPOSED SOLUTION & TECH STACK
    # =============================================================
    add_slide_header(7, "Proposed Solution & Tech Stack", "Unified Architecture")
    add_box("🎯 15-Second Executive Takeaway (Elevator Pitch)", [
        "\"CollabIDE is architected across four cohesive tiers: a modern React 19 + Monaco frontend with Language Server Protocols, an edge ingress layer featuring Nginx and Envoy consistent ring-hashing, a modular stateless Node.js backend with 60s RS256 tickets, and an off-hot-path compute tier backed by MongoDB Atlas, BullMQ, and Judge0 sandboxes.\""
    ], bg_hex="EFF6FF", border_hex="3B82F6", title_color="1E40AF")

    add_section_h("Key Speaking Points & Technical Flow")
    add_bullet_point("Tier 1 — Frontend & Cloud IDE:", "Explain React 19 + Vite for sub-second UI rendering, Monaco Editor integrated with real Language Server Protocols (TS/Pyright) for desktop-grade autocomplete, xterm.js PTY terminal, Yjs CRDTs, and WebRTC.")
    add_bullet_point("Tier 2 — Edge, Ingress & Voice:", "Highlight Nginx TLS reverse proxying, precompressed Brotli/Gzip assets, and Helmet CSP security headers. Emphasize that **Envoy uses consistent ring-hashing on `?roomId=`** to route all room members to the exact same backend pod, keeping the live document in local RAM.")
    add_bullet_point("Tier 3 — Modular Stateless Backend:", "Detail Node.js Express structured into 6 independent domains running on PM2 Cluster Mode. Highlight the **Control/Data Plane split with 60s RS256 tickets**, Bcrypt Refresh Token Rotation, and server-authoritative `YjsUpdateGuard`.")
    add_bullet_point("Tier 4 — Compute, Data & Telemetry:", "Explain MongoDB Atlas connection pooling (min=5, max=20) for canonical snapshots, **Off-Hot-Path Redis & BullMQ** for background execution queues, Judge0 Docker sandboxes with Linux cgroups v2 resource capping (256MB RAM, 1 CPU limit), and Prometheus/Grafana telemetry.")

    # =============================================================
    # SLIDE 14: UML SEQUENCE — AUTH & RS256 TICKETS
    # =============================================================
    add_slide_header(14, "UML Sequence — Auth, Rotation & Tickets", "Security Architecture")
    add_box("🎯 15-Second Executive Takeaway (Elevator Pitch)", [
        "\"This sequence diagram proves our enterprise zero-trust security architecture across four unified flows: brute-force atomic lockout, silent refresh rotation with replay family revocation, 30-minute RS256 password resets, and 60-second asymmetric tickets that eliminate database queries during reconnect storms.\""
    ], bg_hex="EFF6FF", border_hex="3B82F6", title_color="1E40AF")

    add_section_h("Step-by-Step Flow Walkthrough for Examiners")
    add_bullet_point("Flow 1 (Green) — Login & Atomic Lockout (FR-02, NFR-14):", "Explain that login checks IP blocks and uses an **HMAC Blind Index** to find users because emails are AES-256-GCM encrypted. On failure, MongoDB atomically increments attempts—locking the account for 15 minutes after 5 failures. On success, an RS256 access token (15m) and HttpOnly SameSite=Strict refresh cookie (7d) are issued.")
    add_bullet_point("Flow 2 (Blue) — Silent Refresh & Replay Revocation (FR-03, NFR-13):", "Explain that the frontend uses a **mutex promise** to prevent multiple simultaneous refresh calls. Tokens belong to a `familyId`. If an attacker steals and replays an already-rotated token (`isRotated == true`), the server triggers the **nuclear option**: it permanently deletes the entire `familyId`, instantly locking out the attacker.")
    add_bullet_point("Flow 3 (Orange) — 30-Min RS256 Password Reset (FR-09):", "Explain that reset links contain an RS256 token whose SHA-256 hash is tracked in MongoDB for single-use enforcement. Upon password reset, the server **deletes 100% of active refresh tokens across all devices**, instantly terminating all stolen sessions.")
    add_bullet_point("Flow 4 (Purple) — Control/Data Plane Split (SDR-01):", "Explain the crown jewel: The client asks the REST API for a ticket once. The Control Plane signs a **60-second RS256 ticket** with its private key. The client sends this ticket to the Realtime Pod via WebSocket. The pod verifies the signature in memory using its public key—**executing zero database queries**. 20,000 clients can reconnect simultaneously without touching MongoDB!")

    # =============================================================
    # SLIDE 15: UML SEQUENCE — CRDT SYNC, ROLES & SNAPSHOTS
    # =============================================================
    add_slide_header(15, "UML Sequence — CRDT Sync & Snapshots", "Real-Time Engine")
    add_box("🎯 15-Second Executive Takeaway (Elevator Pitch)", [
        "\"This sequence diagram demonstrates our core real-time collaboration engine: TCP noDelay socket handshakes, server-authoritative write barriers via YjsUpdateGuard, two-tier max-wait persistence, live role modifications without disconnects, and clean snapshot rollbacks.\""
    ], bg_hex="EFF6FF", border_hex="3B82F6", title_color="1E40AF")

    add_section_h("Step-by-Step Phase Walkthrough for Examiners")
    add_bullet_point("Phase A (Blue) — WS Handshake & Capacity Guard (NFR-17, NFR-36):", "Explain that the WebSocket enables `setNoDelay=true` (disabling Nagle's algorithm) to transmit keystrokes with zero packet buffering. It checks active room connections—if a room exceeds **20 connections**, it rejects the incoming socket with Close Code `1008` (Policy Violation) to guarantee performance.")
    add_bullet_point("Phase B (Green) — CRDT Sync & Max-Wait Flush (FR-16, NFR-08):", "Edits arrive as compact binary Yjs frames (<= 512KB, <= 300 msg/s). **`YjsUpdateGuard` evaluates the update on the server**: if a user with a Viewer role tampered with their frontend to inject edits, the server blocks the write! Verified edits merge into the in-memory `Y.Doc` and broadcast in < 20ms. To protect MongoDB, writes follow a dual timer: a **2-second idle debounce** or a **10-second max-wait throttle**.")
    add_bullet_point("Phase C (Orange) — Live Role Grant/Revoke (FR-39 to FR-44):", "When an instructor changes a student from Editor to Viewer, the backend updates the database via `atomic bulkWrite` and flips the user's role **in memory first**, broadcasting the updated roster. The student's editor locks to read-only **without disconnecting their WebSocket**.")
    add_bullet_point("Phase D (Purple) — Snapshots & Clean Rollback (FR-37, FR-38):", "Pressing `Ctrl+S` appends a binary snapshot to MongoDB bounded by **`$slice: -20`** (capping history at 20 snapshots). When an owner restores an old version, the server destroys the active in-memory session with Close Code `1001` (Going Away), causing all browsers to reconnect and cleanly re-hydrate the historical state with **zero CRDT corruption**.")

    # Save document
    print("Saving DOCX to:", OUTPUT_DOCX)
    doc.save(OUTPUT_DOCX)
    print("DOCX successfully generated!")

if __name__ == "__main__":
    build_speaking_points_doc()
