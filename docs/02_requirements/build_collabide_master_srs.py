import os
import re
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

OUTPUT_DIR = r"C:\Users\Admin\Downloads\CollabIDE-demo\docs\02_requirements"
DOCX_PATH = os.path.join(OUTPUT_DIR, "CollabIDE_Master_Requirements_Specification.docx")
PDF_PATH = os.path.join(OUTPUT_DIR, "CollabIDE_Master_Requirements_Specification.pdf")

P1_MD = os.path.join(OUTPUT_DIR, "CollabIDE-Requirements.md")
P2_MD = os.path.join(OUTPUT_DIR, "Phase2_Exhaustive_System_Design_Requirements.md")

NAVY = RGBColor(0x1B, 0x36, 0x5D)
CARDINAL = RGBColor(0x8C, 0x15, 0x15)
DARK_SLATE = RGBColor(0x2E, 0x3D, 0x49)
MUTED_GRAY = RGBColor(0x5F, 0x6B, 0x76)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)

def set_cell_background(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    tcPr.append(shd)

def set_cell_margins(cell, top=100, bottom=100, left=140, right=140):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(f'''<w:tcMar {nsdecls("w")}>
        <w:top w:w="{top}" w:type="dxa"/>
        <w:bottom w:w="{bottom}" w:type="dxa"/>
        <w:left w:w="{left}" w:type="dxa"/>
        <w:right w:w="{right}" w:type="dxa"/>
    </w:tcMar>''')
    tcPr.append(tcMar)

def set_table_borders(table, color="D3D3D3"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'''<w:tblBorders {nsdecls("w")}>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="{color}"/>
        <w:left w:val="none"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="{color}"/>
        <w:right w:val="none"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="{color}"/>
        <w:insideV w:val="none"/>
    </w:tblBorders>''')
    tblPr.append(borders)

def build_document():
    doc = docx.Document()
    
    style_normal = doc.styles['Normal']
    style_normal.font.name = 'Calibri'
    style_normal.font.size = Pt(11)
    style_normal.font.color.rgb = DARK_SLATE
    style_normal.paragraph_format.line_spacing = 1.15
    style_normal.paragraph_format.space_after = Pt(4)

    for sec in doc.sections:
        sec.top_margin = Inches(1.0)
        sec.bottom_margin = Inches(1.0)
        sec.left_margin = Inches(1.0)
        sec.right_margin = Inches(1.0)
        
        header = sec.header
        hp = header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hrun = hp.add_run("Stanford University Administrative Systems | CollabIDE Master Requirements Specification")
        hrun.font.name = "Calibri"
        hrun.font.size = Pt(8.5)
        hrun.font.color.rgb = MUTED_GRAY

        footer = sec.footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.LEFT
        frun1 = fp.add_run("Confidential & Proprietary — ISO/IEC/IEEE 29148:2018 Compliant Specification")
        frun1.font.name = "Calibri"
        frun1.font.size = Pt(8.5)
        frun1.font.color.rgb = MUTED_GRAY

    def add_p(text, bold=False, italic=False, color=DARK_SLATE, space_before=0, space_after=4, align=WD_ALIGN_PARAGRAPH.LEFT, size=11):
        p = doc.add_paragraph()
        p.alignment = align
        pPr = p.paragraph_format
        pPr.space_before = Pt(space_before)
        pPr.space_after = Pt(space_after)
        pPr.line_spacing = 1.15
        run = p.add_run(text)
        run.font.name = "Calibri"
        run.font.size = Pt(size)
        run.font.color.rgb = color
        run.bold = bold
        run.italic = italic
        return p

    def add_heading_1(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(18)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.font.name = "Calibri"
        run.font.size = Pt(17)
        run.font.color.rgb = CARDINAL
        run.bold = True
        return p

    def add_heading_2(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(13)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.font.name = "Calibri"
        run.font.size = Pt(13.5)
        run.font.color.rgb = NAVY
        run.bold = True
        return p

    def add_heading_3(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(9)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.font.name = "Calibri"
        run.font.size = Pt(11.5)
        run.font.color.rgb = DARK_SLATE
        run.bold = True
        return p

    def add_callout(text, prefix="SPECIFICATION NOTE"):
        p = doc.add_paragraph()
        pPr = p._p.get_or_add_pPr()
        pBdr = parse_xml(f'''<w:pBdr {nsdecls("w")}>
            <w:left w:val="single" w:sz="24" w:space="12" w:color="8C1515"/>
        </w:pBdr>''')
        pPr.append(pBdr)
        shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="F9F9FA"/>')
        pPr.append(shd)
        p.paragraph_format.space_before = Pt(5)
        p.paragraph_format.space_after = Pt(5)
        
        r1 = p.add_run(f"[{prefix}] ")
        r1.font.name = "Calibri"
        r1.font.size = Pt(10)
        r1.font.color.rgb = CARDINAL
        r1.bold = True

        r2 = p.add_run(text)
        r2.font.name = "Calibri"
        r2.font.size = Pt(10)
        r2.font.color.rgb = DARK_SLATE
        return p

    def add_code_block(code_text):
        p = doc.add_paragraph()
        pPr = p._p.get_or_add_pPr()
        shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="F1F5F9"/>')
        pPr.append(shd)
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.line_spacing = 1.05
        run = p.add_run(code_text)
        run.font.name = "Consolas"
        run.font.size = Pt(9)
        run.font.color.rgb = DARK_SLATE
        return p

    # COVER PAGE - STANFORD FORMAT FOR COLLABIDE
    add_p("STANFORD UNIVERSITY — ADMINISTRATIVE SYSTEMS", bold=True, color=CARDINAL, size=13, space_before=24, space_after=4)
    add_p("MASTER SOFTWARE REQUIREMENTS SPECIFICATION", bold=True, color=NAVY, size=23, space_before=2, space_after=6)
    add_p("Unified Business Requirements (BRD) & Exhaustive System Specifications (SRS v1.2 + v2.0)", bold=False, italic=True, color=MUTED_GRAY, size=12.5, space_after=18)
    
    add_callout("Project Name: CollabIDE (Enterprise Real-Time Cloud IDE & Distributed Systems Platform) | Track: Final Year Project & Systems Architecture | Document Version: 2.0 (Master Baseline) | Date: 11/27/2026 | Degree: Bachelor of Software Engineering (BSE)", prefix="SYSTEM BASELINE")

    doc.add_paragraph()

    # Document Authors Table
    add_heading_3("1. Document Authors & Lead Engineering Team")
    t_auth = doc.add_table(rows=4, cols=3)
    t_auth.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(t_auth)
    headers_auth = ["Name", "Role", "Department / Institutional Track"]
    for col_idx, h in enumerate(headers_auth):
        cell = t_auth.cell(0, col_idx)
        cell.text = h
        set_cell_background(cell, "1B365D")
        set_cell_margins(cell, 120, 120, 140, 140)
        p = cell.paragraphs[0]
        p.runs[0].font.bold = True
        p.runs[0].font.color.rgb = WHITE
        p.runs[0].font.name = "Calibri"
    
    auth_data = [
        ("Muhammad Omer Siddiqui", "Lead Systems Architect & Core Engine Developer", "Distributed Systems & Real-Time CRDT Infrastructure"),
        ("Hamza Tanveer", "Cloud Infrastructure & Security Lead", "DevOps, Ingress Proxy & Network Security"),
        ("Maaz Ahmed", "Frontend Architect & Execution Runtime Engineer", "Full-Stack Web, WebAssembly & Sandbox Isolation")
    ]
    for row_idx, data in enumerate(auth_data, start=1):
        for col_idx, val in enumerate(data):
            cell = t_auth.cell(row_idx, col_idx)
            cell.text = val
            set_cell_margins(cell, 70, 70, 120, 120)
            if row_idx % 2 == 1:
                set_cell_background(cell, "F8FAFC")
            p = cell.paragraphs[0]
            p.runs[0].font.name = "Calibri"
            p.runs[0].font.size = Pt(9.5)

    # Document Version Control & History
    add_heading_3("2. Document Version Control & Revision History")
    t_hist = doc.add_table(rows=4, cols=4)
    t_hist.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(t_hist)
    hist_headers = ["Date", "Version", "Document Revision Description", "Author / Reviewer"]
    for col_idx, h in enumerate(hist_headers):
        cell = t_hist.cell(0, col_idx)
        cell.text = h
        set_cell_background(cell, "1B365D")
        set_cell_margins(cell, 120, 120, 140, 140)
        p = cell.paragraphs[0]
        p.runs[0].font.bold = True
        p.runs[0].font.color.rgb = WHITE
        p.runs[0].font.name = "Calibri"

    hist_data = [
        ("09/01/2026", "1.0", "Initial System Requirements Specification Baseline (FR-01 to FR-57, NFR-01 to NFR-55)", "Omer Siddiqui, Hamza Tanveer, Maaz Ahmed"),
        ("10/15/2026", "1.2", "Phase 1 Complete Implementation Baseline: 110 Verified Stories (Monolith + WebRTC + Yjs CRDT)", "Muhammad Omer Siddiqui"),
        ("11/27/2026", "2.0", "Master Requirements Specification: Integrated Phase 1 BRD/SRS + Phase 2 High-Scale Distributed SDRs (SDR-01 to SDR-05, FR-58 to FR-64, NFR-56 to NFR-60)", "Omer Siddiqui & Engineering Team")
    ]
    for row_idx, data in enumerate(hist_data, start=1):
        for col_idx, val in enumerate(data):
            cell = t_hist.cell(row_idx, col_idx)
            cell.text = val
            set_cell_margins(cell, 70, 70, 120, 120)
            if row_idx % 2 == 1:
                set_cell_background(cell, "F8FAFC")
            p = cell.paragraphs[0]
            p.runs[0].font.name = "Calibri"
            p.runs[0].font.size = Pt(9.5)

    # Approvals Table
    add_heading_3("3. Engineering Approvals & Institutional Sign-Off")
    t_appr = doc.add_table(rows=3, cols=4)
    t_appr.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(t_appr)
    appr_headers = ["Approval Date", "Approved Version", "Approver Role", "Approver"]
    for col_idx, h in enumerate(appr_headers):
        cell = t_appr.cell(0, col_idx)
        cell.text = h
        set_cell_background(cell, "1B365D")
        set_cell_margins(cell, 120, 120, 140, 140)
        p = cell.paragraphs[0]
        p.runs[0].font.bold = True
        p.runs[0].font.color.rgb = WHITE
        p.runs[0].font.name = "Calibri"

    appr_data = [
        ("11/27/2026", "2.0", "Academic Supervisor & Project Sponsor", "Faculty Advisory Board / Department of Software Engineering"),
        ("11/27/2026", "2.0", "Lead Systems Architect", "Muhammad Omer Siddiqui")
    ]
    for row_idx, data in enumerate(appr_data, start=1):
        for col_idx, val in enumerate(data):
            cell = t_appr.cell(row_idx, col_idx)
            cell.text = val
            set_cell_margins(cell, 70, 70, 120, 120)
            if row_idx % 2 == 1:
                set_cell_background(cell, "F8FAFC")
            p = cell.paragraphs[0]
            p.runs[0].font.name = "Calibri"
            p.runs[0].font.size = Pt(9.5)

    doc.add_page_break()

    # TABLE OF CONTENTS
    add_heading_1("Executive Table of Contents")
    toc_p = doc.add_paragraph()
    toc_pPr = toc_p._p.get_or_add_pPr()
    fldSimple = parse_xml(r'<w:fldSimple %s w:instr="TOC \o &quot;1-3&quot; \h \z \u"/>' % nsdecls('w'))
    toc_pPr.append(fldSimple)

    toc_items = [
        ("PART I: BUSINESS REQUIREMENTS & PHASE 1 SYSTEM SPECIFICATION (SRS v1.2)", 1),
        ("1. Project Overview, Problem Statement & Academic Utility", 2),
        ("2. Stakeholder Profiles, User Groups & Persona Taxonomy", 2),
        ("3. Exhaustive Business Requirements (BR-01 through BR-08)", 2),
        ("4. Phase 1 Core Functional Requirements (FR-01 through FR-57)", 2),
        ("   4.1 User Authentication and Account Security (FR-01 to FR-09)", 3),
        ("   4.2 Room Management & Granular RBAC Permissions (FR-10 to FR-16)", 3),
        ("   4.3 Room Leader Real-Time Governance & Seat Leasing (FR-17 to FR-20)", 3),
        ("   4.4 Real-Time CRDT Collaborative Engine & Yjs Sync (FR-21 to FR-25)", 3),
        ("   4.5 Multi-Tab Monaco Code Editor & Syntax Architecture (FR-26 to FR-30)", 3),
        ("   4.6 Sandboxed Remote Code Execution Engine & Piston Runner (FR-31 to FR-36)", 3),
        ("   4.7 In-Room Ephemeral Chat & Operational Messaging (FR-37 to FR-40)", 3),
        ("   4.8 Integrated WebRTC Mesh Voice Communication (FR-41 to FR-46)", 3),
        ("   4.9 Live User Presence, Cursor Awareness & Heartbeat (FR-47 to FR-51)", 3),
        ("   4.10 Snapshot Lifecycle, Version History & Diff Viewer (FR-52 to FR-55)", 3),
        ("   4.11 Responsive Modern Web UI & Fluid Workspace (FR-56 to FR-57)", 3),
        ("5. Phase 1 Non-Functional Requirements & Performance SLAs (NFR-01 to NFR-55)", 2),
        ("PART II: PHASE 2 DISTRIBUTED SCALE & SYSTEM DESIGN REQUIREMENTS (SRS v2.0)", 1),
        ("6. Phase 2 Executive Strategy & 100k Concurrency Scale Model", 2),
        ("7. Traceability Matrix & Requirements Taxonomy (SDR, FR, NFR Split)", 2),
        ("8. Granular System Design Requirements (SDR-01 through SDR-05)", 2),
        ("   8.1 SDR-01: Control Plane vs. Data Plane Split & RS256 Verification", 3),
        ("   8.2 SDR-02: Envoy Proxy Fleet, Ring-Hashing & Off-Hot-Path Redis Sharding", 3),
        ("   8.3 SDR-03: Dual-Profile Deployment Engine (Hetzner Compose vs. AWS EKS)", 3),
        ("   8.4 SDR-04: NLB L4 Ingress & Envoy Token-Bucket Rate Limiting", 3),
        ("   8.5 SDR-05: Off-Hot-Path Containerized Workspace Execution & Sandbox", 3),
        ("9. Advanced Enterprise Functional Requirements (FR-58 through FR-64)", 2),
        ("10. High-Scale Non-Functional Requirements & Latency Budgets (NFR-56 to NFR-60)", 2),
        ("11. Hardware, Software & Environmental Boundary Constraints", 2)
    ]
    for item, level in toc_items:
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.left_indent = Inches((level - 1) * 0.25)
        run = p.add_run(item)
        run.font.name = "Calibri"
        if level == 1:
            run.font.size = Pt(11)
            run.font.color.rgb = CARDINAL
            run.bold = True
        elif level == 2:
            run.font.size = Pt(10.5)
            run.font.color.rgb = NAVY
            run.bold = True
        else:
            run.font.size = Pt(10)
            run.font.color.rgb = DARK_SLATE

    doc.add_page_break()

    # Markdown Parser
    def render_markdown(md_path, part_title):
        add_heading_1(part_title)
        with open(md_path, 'r', encoding='utf-8') as f:
            lines = f.readlines()

        in_table = False
        table_rows = []
        in_code = False
        code_lines = []

        skip_frontmatter = True
        frontmatter_count = 0

        for line in lines:
            line_str = line.rstrip('\r\n')
            
            # Skip initial headers/frontmatter that we already put on cover page
            if skip_frontmatter:
                if line_str.startswith("# ") or line_str.startswith("### Revision History") or line_str.startswith("## Table of Contents"):
                    continue
                if line_str.startswith("## 1. ") or line_str.startswith("## 1."):
                    skip_frontmatter = False
                elif line_str.startswith("---"):
                    frontmatter_count += 1
                    if frontmatter_count >= 2:
                        skip_frontmatter = False
                    continue
                else:
                    continue

            # Code blocks
            if line_str.startswith("```"):
                if in_code:
                    add_code_block("\n".join(code_lines))
                    code_lines = []
                    in_code = False
                else:
                    in_code = True
                    code_lines = []
                continue

            if in_code:
                code_lines.append(line_str)
                continue

            # Table handling
            if "|" in line_str and line_str.strip().startswith("|") and line_str.strip().endswith("|"):
                if re.match(r'^\|(\s*:?-+:?\s*\|)+$', line_str.strip()):
                    continue
                
                parts = [p.strip() for p in line_str.strip().split('|')[1:-1]]
                if not in_table:
                    in_table = True
                    table_rows = [parts]
                else:
                    table_rows.append(parts)
                continue
            else:
                if in_table:
                    if len(table_rows) > 0:
                        num_cols = max(len(r) for r in table_rows)
                        tbl = doc.add_table(rows=len(table_rows), cols=num_cols)
                        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
                        set_table_borders(tbl)
                        
                        for r_idx, row in enumerate(table_rows):
                            is_hdr = (r_idx == 0)
                            for c_idx in range(num_cols):
                                cell = tbl.cell(r_idx, c_idx)
                                val = row[c_idx] if c_idx < len(row) else ""
                                cell.text = val
                                set_cell_margins(cell, 70, 70, 100, 100)
                                if is_hdr:
                                    set_cell_background(cell, "1B365D")
                                    p = cell.paragraphs[0]
                                    if len(p.runs) > 0:
                                        p.runs[0].font.bold = True
                                        p.runs[0].font.color.rgb = WHITE
                                        p.runs[0].font.size = Pt(9.5)
                                else:
                                    if r_idx % 2 == 1:
                                        set_cell_background(cell, "F8FAFC")
                                    p = cell.paragraphs[0]
                                    if len(p.runs) > 0:
                                        p.runs[0].font.size = Pt(9)
                                        p.runs[0].font.color.rgb = DARK_SLATE
                    in_table = False
                    table_rows = []

            # Headers
            if line_str.startswith("# "):
                add_heading_1(line_str[2:].strip())
            elif line_str.startswith("## "):
                add_heading_2(line_str[3:].strip())
            elif line_str.startswith("### "):
                add_heading_3(line_str[4:].strip())
            elif line_str.startswith("#### "):
                p = doc.add_paragraph()
                p.paragraph_format.space_before = Pt(7)
                p.paragraph_format.space_after = Pt(2)
                p.paragraph_format.keep_with_next = True
                run = p.add_run(line_str[5:].strip())
                run.font.name = "Calibri"
                run.font.size = Pt(11)
                run.font.color.rgb = NAVY
                run.bold = True
            elif line_str.startswith("##### "):
                p = doc.add_paragraph()
                p.paragraph_format.space_before = Pt(5)
                p.paragraph_format.space_after = Pt(2)
                run = p.add_run(line_str[6:].strip())
                run.font.name = "Calibri"
                run.font.size = Pt(10)
                run.font.color.rgb = DARK_SLATE
                run.bold = True
            elif line_str.startswith("* ") or line_str.startswith("- "):
                p = doc.add_paragraph(style='List Bullet')
                p.paragraph_format.space_before = Pt(1)
                p.paragraph_format.space_after = Pt(2)
                p.paragraph_format.line_spacing = 1.15
                
                bullet_text = line_str[2:].strip()
                match = re.match(r'^\*\*(.*?)\*\*(.*)$', bullet_text)
                if match:
                    r1 = p.add_run(match.group(1))
                    r1.font.name = "Calibri"
                    r1.font.bold = True
                    r1.font.size = Pt(10.5)
                    r1.font.color.rgb = DARK_SLATE
                    
                    r2 = p.add_run(match.group(2))
                    r2.font.name = "Calibri"
                    r2.font.size = Pt(10.5)
                    r2.font.color.rgb = DARK_SLATE
                else:
                    run = p.add_run(bullet_text)
                    run.font.name = "Calibri"
                    run.font.size = Pt(10.5)
                    run.font.color.rgb = DARK_SLATE
            elif line_str.strip().startswith(">"):
                add_callout(line_str.strip()[1:].strip())
            elif line_str.strip() == "---":
                continue
            elif line_str.strip():
                add_p(line_str.strip())

        if in_table and len(table_rows) > 0:
            num_cols = max(len(r) for r in table_rows)
            tbl = doc.add_table(rows=len(table_rows), cols=num_cols)
            tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
            set_table_borders(tbl)
            for r_idx, row in enumerate(table_rows):
                for c_idx in range(num_cols):
                    cell = tbl.cell(r_idx, c_idx)
                    val = row[c_idx] if c_idx < len(row) else ""
                    cell.text = val

    # Render Part I (CollabIDE Phase 1: SRS v1.2 with BRD + 57 FRs + 55 NFRs)
    render_markdown(P1_MD, "PART I: BUSINESS REQUIREMENTS & CORE SYSTEM SPECIFICATION (SRS v1.2)")
    doc.add_page_break()

    # Render Part II (CollabIDE Phase 2: SRS v2.0 Distributed Scale & SDR-01 to 05)
    render_markdown(P2_MD, "PART II: PHASE 2 DISTRIBUTED SCALE & SYSTEM DESIGN REQUIREMENTS (SRS v2.0)")

    print(f"Saving compiled DOCX to {DOCX_PATH}...")
    doc.save(DOCX_PATH)
    print("DOCX successfully generated!")

if __name__ == "__main__":
    build_document()
