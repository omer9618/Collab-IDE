"""
CollabIDE — SEN-410 Software Project Management Assignment #2
Clean, Publication-Grade Sans-Serif Academic Formatter (Aligned with Engr. Majid Kaleem's Official Format)

Features:
- 100% clean Sans-Serif typography (Segoe UI throughout — zero serif fonts)
- Plain, restrained monochrome academic styling (no unnecessary bright colors or draft boxes)
- Official Bahria University (Karachi Campus) boxed header with university crest
- Unified CollabIDE (COLLIDES) Jira workspace narrative throughout
- Live Microsoft Word Table of Contents (TOC) + Live List of Figures (single-line TC entries with dot leaders)
- Strict pagination hygiene:
  * Unbreakable tables (keep_with_next across rows + cantSplit so NO table splits across pages)
  * Image + full caption strictly glued together (keep_with_next + keep_together)
  * page_break_before on major headings (zero blank pages)
- All 26 screenshots cleanly embedded with thin gray borders and Ground-Rule-4 compliant captions underneath
- Verified G2 Contribution Statement counts matching live Jira screenshots (39 / 40 / 38 = 117 Done; 128 Total)
"""

import os
import zipfile
from xml.sax.saxutils import escape as xml_escape
import docx
from PIL import Image
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls, qn

BASE_DIR = r"C:\Users\Admin\Downloads\CollabIDE-demo"
SOURCE_DOCX = os.path.join(BASE_DIR, "docs", "spm", "SPM ASSIGNMENT 100%.docx")
BU_LOGO = os.path.join(BASE_DIR, "docs", "report_assets", "bu_logo.jpeg")
MEDIA_DIR = r"C:\Users\Admin\.gemini\antigravity\brain\a09f04a9-4ac1-48c5-9f30-6a4ce837fbe6\spm100_media"

OUTPUT_DOCX = os.path.join(BASE_DIR, "docs", "spm", "GroupNo_CollabIDE_ScrumJira_Submission.docx")
OUTPUT_PDF = os.path.join(BASE_DIR, "docs", "spm", "GroupNo_CollabIDE_ScrumJira_Submission.pdf")

FONT_SANS = "Segoe UI"
FONT_HDR = "Arial Black"

# Plain Monochrome / Neutral Academic Palette (Zero unnecessary colors)
BLACK = RGBColor(0x00, 0x00, 0x00)
BODY_TEXT = RGBColor(0x1F, 0x1F, 0x1F)
CHARCOAL = RGBColor(0x2B, 0x2B, 0x2B)
MUTED = RGBColor(0x4D, 0x4D, 0x4D)
LIGHT_MUTED = RGBColor(0x6B, 0x6B, 0x6B)

HEX_HDR_BG = "F0F0F0"
HEX_ALT_BG = "FAFAFA"
HEX_BORDER_DARK = "333333"
HEX_BORDER_LIGHT = "D4D4D4"


def ensure_media_extracted():
    os.makedirs(MEDIA_DIR, exist_ok=True)
    with zipfile.ZipFile(SOURCE_DOCX, "r") as z:
        for name in z.namelist():
            if name.startswith("word/media/"):
                out = os.path.join(MEDIA_DIR, os.path.basename(name))
                if not os.path.exists(out):
                    with open(out, "wb") as f:
                        f.write(z.read(name))


def img_path(filename):
    p = os.path.join(MEDIA_DIR, filename)
    if not os.path.exists(p):
        raise FileNotFoundError(f"Missing extracted image: {p}")
    return p


def set_cell_shading(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="{hex_color}"/>')
    tcPr.append(shd)


def set_cell_margins(cell, top=70, bottom=70, left=105, right=105):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(f'''<w:tcMar {nsdecls("w")}>
        <w:top w:w="{top}" w:type="dxa"/>
        <w:bottom w:w="{bottom}" w:type="dxa"/>
        <w:left w:w="{left}" w:type="dxa"/>
        <w:right w:w="{right}" w:type="dxa"/>
    </w:tcMar>''')
    tcPr.append(tcMar)


def set_cell_width(cell, inches_val):
    cell.width = Inches(inches_val)
    tcPr = cell._tc.get_or_add_tcPr()
    tcW = parse_xml(f'<w:tcW {nsdecls("w")} w:w="{int(inches_val * 1440)}" w:type="dxa"/>')
    tcPr.append(tcW)


def set_table_clean_borders(table, outer_color=HEX_BORDER_DARK, inner_color=HEX_BORDER_LIGHT):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'''<w:tblBorders {nsdecls("w")}>
        <w:top w:val="single" w:sz="8" w:space="0" w:color="{outer_color}"/>
        <w:bottom w:val="single" w:sz="8" w:space="0" w:color="{outer_color}"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="{inner_color}"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="{inner_color}"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="{inner_color}"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="{inner_color}"/>
    </w:tblBorders>''')
    tblPr.append(borders)


def set_table_box_borders(table, sz=12, color="000000"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'''<w:tblBorders {nsdecls("w")}>
        <w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
        <w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
        <w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
        <w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
        <w:insideH w:val="none"/>
        <w:insideV w:val="none"/>
    </w:tblBorders>''')
    tblPr.append(borders)


def set_row_repeat_header(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))


def set_row_cant_split(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))


def add_field(paragraph, instr_text, font_name=FONT_SANS, font_size=9, color=CHARCOAL, bold=False):
    run = paragraph.add_run()
    run.font.name = font_name
    run.font.size = Pt(font_size)
    run.font.color.rgb = color
    run.bold = bold
    fldChar1 = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>')
    instr = parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> {xml_escape(instr_text)} </w:instrText>')
    fldChar2 = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>')
    fldChar3 = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>')
    run._r.append(fldChar1)
    run._r.append(instr)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def add_tc_field(paragraph, entry_text, flag="f"):
    """Insert a hidden Word TC entry field for the automated List of Figures."""
    safe = xml_escape(entry_text.replace('"', "'"))
    run = paragraph.add_run()
    fldChar1 = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>')
    instr = parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> TC &quot;{safe}&quot; \\f {flag} \\l &quot;1&quot; </w:instrText>')
    fldChar2 = parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>')
    run._r.append(fldChar1)
    run._r.append(instr)
    run._r.append(fldChar2)


def add_picture_border(run, hex_color="BFBFBF", width_emu=9525):
    """Apply a crisp thin 0.75pt neutral border around an embedded inline image."""
    spPr = run._r.find('.//' + qn('pic:spPr'))
    if spPr is not None:
        old_ln = spPr.find(qn('a:ln'))
        if old_ln is not None:
            spPr.remove(old_ln)
        ln = parse_xml(f'''<a:ln {nsdecls("a")} w="{width_emu}">
            <a:solidFill><a:srgbClr val="{hex_color}"/></a:solidFill>
        </a:ln>''')
        spPr.append(ln)


def add_bottom_rule(paragraph, color="333333", sz="8"):
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = parse_xml(f'''<w:pBdr {nsdecls("w")}>
        <w:bottom w:val="single" w:sz="{sz}" w:space="4" w:color="{color}"/>
    </w:pBdr>''')
    pPr.append(pBdr)


def configure_styles(doc):
    normal = doc.styles["Normal"]
    normal.font.name = FONT_SANS
    normal.font.size = Pt(10)
    normal.font.color.rgb = BODY_TEXT
    normal.paragraph_format.line_spacing = 1.18
    normal.paragraph_format.space_after = Pt(5)

    h1 = doc.styles["Heading 1"]
    h1.font.name = FONT_SANS
    h1.font.size = Pt(14)
    h1.font.bold = True
    h1.font.color.rgb = BLACK
    h1.paragraph_format.space_before = Pt(12)
    h1.paragraph_format.space_after = Pt(6)
    h1.paragraph_format.keep_with_next = True

    h2 = doc.styles["Heading 2"]
    h2.font.name = FONT_SANS
    h2.font.size = Pt(11.5)
    h2.font.bold = True
    h2.font.color.rgb = CHARCOAL
    h2.paragraph_format.space_before = Pt(10)
    h2.paragraph_format.space_after = Pt(4)
    h2.paragraph_format.keep_with_next = True

    h3 = doc.styles["Heading 3"]
    h3.font.name = FONT_SANS
    h3.font.size = Pt(10.5)
    h3.font.bold = True
    h3.font.color.rgb = CHARCOAL
    h3.paragraph_format.space_before = Pt(8)
    h3.paragraph_format.space_after = Pt(3)
    h3.paragraph_format.keep_with_next = True

    for toc_name, sz, bold in [("TOC 1", 9.5, True), ("TOC 2", 9.0, False)]:
        try:
            st = doc.styles[toc_name]
            st.font.name = FONT_SANS
            st.font.size = Pt(sz)
            st.font.bold = bold
            st.font.color.rgb = BODY_TEXT
            st.paragraph_format.space_before = Pt(1.5 if bold else 0.5)
            st.paragraph_format.space_after = Pt(1.5 if bold else 0.5)
            st.paragraph_format.line_spacing = 1.08
        except KeyError:
            pass


def build_header_and_footer(doc):
    sec = doc.sections[0]
    sec.page_width = Inches(8.5)
    sec.page_height = Inches(11.0)
    sec.top_margin = Inches(0.80)
    sec.bottom_margin = Inches(0.80)
    sec.left_margin = Inches(0.80)
    sec.right_margin = Inches(0.80)
    sec.different_first_page_header_footer = True

    # Running Header (Pages 2+)
    hdr = sec.header
    hp = hdr.paragraphs[0]
    hp.paragraph_format.space_after = Pt(2)
    add_bottom_rule(hp, color="CCCCCC", sz="4")
    # Clear Word's default center (3.25") and right (6.5") Header tab stops so single \t aligns flush right at 6.9"
    tabs = parse_xml(
        f'<w:tabs {nsdecls("w")}>'
        f'<w:tab w:val="clear" w:pos="4680"/>'
        f'<w:tab w:val="clear" w:pos="9360"/>'
        f'<w:tab w:val="right" w:pos="{int(6.9 * 1440)}"/>'
        f'</w:tabs>'
    )
    hp._p.get_or_add_pPr().append(tabs)
    r_left = hp.add_run("Bahria University (Karachi Campus) — SEN-410 Assignment #2")
    r_left.font.name = FONT_SANS
    r_left.font.size = Pt(8.5)
    r_left.font.color.rgb = LIGHT_MUTED
    hp.add_run("\t")
    r_right = hp.add_run("CollabIDE — Scrum / Scrumban in Jira")
    r_right.font.name = FONT_SANS
    r_right.font.size = Pt(8.5)
    r_right.font.italic = True
    r_right.font.color.rgb = LIGHT_MUTED

    # Clean Sans-Serif Footer on all pages ("Page X of Y")
    for ftr in (sec.first_page_footer, sec.footer):
        fp = ftr.paragraphs[0]
        fp.paragraph_format.space_before = Pt(2)
        pPr = fp._p.get_or_add_pPr()
        pPr.append(parse_xml(f'''<w:pBdr {nsdecls("w")}>
            <w:top w:val="single" w:sz="4" w:space="4" w:color="CCCCCC"/>
        </w:pBdr>'''))
        pPr.append(parse_xml(
            f'<w:tabs {nsdecls("w")}>'
            f'<w:tab w:val="clear" w:pos="4680"/>'
            f'<w:tab w:val="clear" w:pos="9360"/>'
            f'<w:tab w:val="right" w:pos="{int(6.9 * 1440)}"/>'
            f'</w:tabs>'
        ))

        fl = fp.add_run("Software Project Management (SEN-410)  |  CollabIDE (BSE-7A)")
        fl.font.name = FONT_SANS
        fl.font.size = Pt(8.5)
        fl.font.color.rgb = LIGHT_MUTED
        fp.add_run("\t")

        fr1 = fp.add_run("Page ")
        fr1.font.name = FONT_SANS
        fr1.font.size = Pt(8.5)
        fr1.font.color.rgb = BODY_TEXT
        add_field(fp, "PAGE", font_name=FONT_SANS, font_size=8.5, color=BODY_TEXT, bold=True)
        fr2 = fp.add_run(" of ")
        fr2.font.name = FONT_SANS
        fr2.font.size = Pt(8.5)
        fr2.font.color.rgb = BODY_TEXT
        add_field(fp, "NUMPAGES", font_name=FONT_SANS, font_size=8.5, color=BODY_TEXT, bold=True)


def add_university_header_box(doc):
    """Official Bahria University boxed header modeled on Engr. Majid Kaleem's prompt (100% clean sans-serif)."""
    tbl = doc.add_table(rows=2, cols=2)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_box_borders(tbl, sz=12, color="000000")
    tbl.autofit = False
    for r in tbl.rows:
        set_row_cant_split(r)

    c_logo = tbl.cell(0, 0)
    c_title = tbl.cell(0, 1)
    set_cell_width(c_logo, 1.20)
    set_cell_width(c_title, 5.70)
    set_cell_margins(c_logo, top=90, bottom=60, left=110, right=60)
    set_cell_margins(c_title, top=90, bottom=60, left=60, right=140)
    c_logo.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    c_title.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    p_logo = c_logo.paragraphs[0]
    p_logo.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_logo.paragraph_format.space_after = Pt(0)
    p_logo.add_run().add_picture(BU_LOGO, width=Inches(0.86))

    def add_hdr_line(cell, first, text, font_name, sz, bold=True, color=BLACK, space_after=2):
        p = cell.paragraphs[0] if first else cell.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.line_spacing = 1.08
        r = p.add_run(text)
        r.font.name = font_name
        r.font.size = Pt(sz)
        r.bold = bold
        r.font.color.rgb = color

    add_hdr_line(c_title, True, "BAHRIA UNIVERSITY (KARACHI CAMPUS)", FONT_HDR, 13.0)
    add_hdr_line(c_title, False, "Software Project Management (SEN-410)", FONT_HDR, 11.5)
    add_hdr_line(c_title, False, "ASSIGNMENT # 2 – Fall 2026", FONT_HDR, 10.5)
    add_hdr_line(c_title, False, "Based on: CLO-2", FONT_SANS, 10.0, bold=True, color=CHARCOAL, space_after=0)

    c_bl = tbl.cell(1, 0)
    c_br = tbl.cell(1, 1)
    c_merged = c_bl.merge(c_br)
    set_cell_width(c_merged, 6.90)
    set_cell_margins(c_merged, top=70, bottom=80, left=140, right=140)

    tcPr = c_merged._tc.get_or_add_tcPr()
    tcPr.append(parse_xml(f'''<w:tcBorders {nsdecls("w")}>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>
    </w:tcBorders>'''))

    def add_meta_row(first, left_lbl, left_val, right_lbl, right_val):
        p = c_merged.paragraphs[0] if first else c_merged.add_paragraph()
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.15
        p._p.get_or_add_pPr().append(
            parse_xml(f'<w:tabs {nsdecls("w")}><w:tab w:val="left" w:pos="{int(3.65 * 1440)}"/></w:tabs>')
        )
        for lbl, val, add_tab in [(left_lbl, left_val, True), (right_lbl, right_val, False)]:
            rl = p.add_run(lbl)
            rl.font.name = FONT_SANS
            rl.font.size = Pt(10.0)
            rl.font.color.rgb = BLACK
            rv = p.add_run(val)
            rv.font.name = FONT_SANS
            rv.font.size = Pt(10.0)
            rv.bold = True
            rv.underline = True
            rv.font.color.rgb = BLACK
            if add_tab:
                p.add_run("\t")

    add_meta_row(True, "Class: ", "BSE-7A", "FYP Supervisor: ", "ENGR. RAMSHA MASHOOD")
    add_meta_row(False, "Course Instructor: ", "ENGR. MAJID KALEEM", "Max Marks: ", "04")


def add_clean_table(doc, headers, rows, col_widths, cell_pad_v=60, hdr_pad_v=75, keep_table_together=True):
    """
    Create a clean plain-gray academic table.
    When keep_table_together=True, every row except the final row sets keep_with_next=True
    and every row has cantSplit, guaranteeing the entire table stays intact on one single page.
    """
    tbl = doc.add_table(rows=len(rows) + 1, cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_clean_borders(tbl)

    # Header row
    hdr_row = tbl.rows[0]
    set_row_repeat_header(hdr_row)
    set_row_cant_split(hdr_row)
    for ci, h_text in enumerate(headers):
        cell = hdr_row.cells[ci]
        set_cell_width(cell, col_widths[ci])
        set_cell_shading(cell, HEX_HDR_BG)
        set_cell_margins(cell, top=hdr_pad_v, bottom=hdr_pad_v, left=95, right=95)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.12
        p.paragraph_format.keep_with_next = True
        r = p.add_run(h_text)
        r.font.name = FONT_SANS
        r.font.size = Pt(9.2)
        r.bold = True
        r.font.color.rgb = BLACK

    # Data rows
    total_data_rows = len(rows)
    for ri, row_vals in enumerate(rows):
        row = tbl.rows[ri + 1]
        set_row_cant_split(row)
        is_last_row = (ri == total_data_rows - 1)
        for ci, val in enumerate(row_vals):
            cell = row.cells[ci]
            set_cell_width(cell, col_widths[ci])
            if ri % 2 == 1:
                set_cell_shading(cell, HEX_ALT_BG)
            set_cell_margins(cell, top=cell_pad_v, bottom=cell_pad_v, left=95, right=95)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP

            lines = str(val).split("\n")
            is_first_bold = (ci == 0 and len(headers) == 2) or (is_last_row and str(val).startswith("Total"))
            for li, line_txt in enumerate(lines):
                p = cell.paragraphs[0] if li == 0 else cell.add_paragraph()
                p.paragraph_format.space_before = Pt(0)
                p.paragraph_format.space_after = Pt(2 if li < len(lines) - 1 else 0)
                p.paragraph_format.line_spacing = 1.14
                # Keep all rows glued together so table never breaks mid-table across pages
                if keep_table_together and not is_last_row:
                    p.paragraph_format.keep_with_next = True
                elif li < len(lines) - 1:
                    p.paragraph_format.keep_with_next = True
                r = p.add_run(line_txt)
                r.font.name = FONT_SANS
                r.font.size = Pt(9.0)
                r.bold = is_first_bold or (ci == 0 and li == 0 and len(headers) >= 3 and len(lines) > 1)
                r.font.color.rgb = BODY_TEXT

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(4)
    return tbl


def add_table_caption(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True  # Always glued to the table right below
    r = p.add_run(text)
    r.font.name = FONT_SANS
    r.font.size = Pt(9.5)
    r.bold = True
    r.font.color.rgb = BLACK
    return p


def add_part_heading(doc, text, page_break=False):
    p = doc.add_paragraph(style="Heading 1")
    if page_break:
        p.paragraph_format.page_break_before = True  # Never produces blank trailing pages!
        p.paragraph_format.space_before = Pt(0)
    add_bottom_rule(p, color="333333", sz="8")
    r = p.add_run(text)
    r.font.name = FONT_SANS
    r.font.size = Pt(13.5)
    r.bold = True
    r.font.color.rgb = BLACK
    return p


def add_sub_heading(doc, text, page_break=False):
    p = doc.add_paragraph(style="Heading 2")
    if page_break:
        p.paragraph_format.page_break_before = True
        p.paragraph_format.space_before = Pt(0)
    r = p.add_run(text)
    r.font.name = FONT_SANS
    r.font.size = Pt(11.5)
    r.bold = True
    r.font.color.rgb = CHARCOAL
    return p


def add_body(doc, text, space_after=5, keep_with_next=False):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.18
    p.paragraph_format.keep_with_next = keep_with_next
    r = p.add_run(text)
    r.font.name = FONT_SANS
    r.font.size = Pt(10.0)
    r.font.color.rgb = BODY_TEXT
    return p


def add_figure(doc, filename, fig_label, short_title, caption_body, max_width=6.30, max_height=3.85, lof_title=None):
    """Embed a centered, crisp-bordered screenshot strictly glued to its numbered caption below."""
    full_path = img_path(filename)
    with Image.open(full_path) as im:
        w_px, h_px = im.size

    aspect = w_px / float(h_px)
    width_in = max_width
    height_in = width_in / aspect
    if height_in > max_height:
        height_in = max_height
        width_in = height_in * aspect

    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(5)
    p_img.paragraph_format.space_after = Pt(4)
    p_img.paragraph_format.keep_with_next = True
    run_img = p_img.add_run()
    run_img.add_picture(full_path, width=Inches(width_in))
    add_picture_border(run_img, hex_color="BFBFBF", width_emu=9525)

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p_cap.paragraph_format.left_indent = Inches(0.12)
    p_cap.paragraph_format.right_indent = Inches(0.12)
    p_cap.paragraph_format.space_before = Pt(0)
    p_cap.paragraph_format.space_after = Pt(9)
    p_cap.paragraph_format.line_spacing = 1.14
    p_cap.paragraph_format.keep_together = True

    add_tc_field(p_cap, f"{fig_label}: {lof_title or short_title}", flag="f")

    r_lbl = p_cap.add_run(f"{fig_label} — {short_title}: ")
    r_lbl.font.name = FONT_SANS
    r_lbl.font.size = Pt(9.0)
    r_lbl.bold = True
    r_lbl.font.color.rgb = BLACK

    r_txt = p_cap.add_run(caption_body)
    r_txt.font.name = FONT_SANS
    r_txt.font.size = Pt(9.0)
    r_txt.italic = True
    r_txt.font.color.rgb = MUTED


def add_member_strip_figure(doc, items, fig_label, short_title, caption_body):
    """Display the 3 individual Jira account captures side-by-side cleanly glued to a single caption."""
    tbl = doc.add_table(rows=2, cols=len(items))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_clean_borders(tbl, outer_color="CCCCCC", inner_color="E5E5E5")
    for r in tbl.rows:
        set_row_cant_split(r)

    col_w = 6.30 / len(items)
    for idx, (fname, label) in enumerate(items):
        c_img = tbl.cell(0, idx)
        set_cell_width(c_img, col_w)
        set_cell_margins(c_img, top=70, bottom=40, left=60, right=60)
        c_img.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        pi = c_img.paragraphs[0]
        pi.alignment = WD_ALIGN_PARAGRAPH.CENTER
        pi.paragraph_format.space_after = Pt(0)
        pi.paragraph_format.keep_with_next = True
        ri = pi.add_run()
        ri.add_picture(img_path(fname), width=Inches(1.85))
        add_picture_border(ri, hex_color="CCCCCC", width_emu=6350)

        c_lbl = tbl.cell(1, idx)
        set_cell_width(c_lbl, col_w)
        set_cell_shading(c_lbl, HEX_ALT_BG)
        set_cell_margins(c_lbl, top=35, bottom=45, left=60, right=60)
        pl = c_lbl.paragraphs[0]
        pl.alignment = WD_ALIGN_PARAGRAPH.CENTER
        pl.paragraph_format.space_after = Pt(0)
        pl.paragraph_format.keep_with_next = True
        rl = pl.add_run(label)
        rl.font.name = FONT_SANS
        rl.font.size = Pt(8.8)
        rl.bold = True
        rl.font.color.rgb = CHARCOAL

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p_cap.paragraph_format.left_indent = Inches(0.12)
    p_cap.paragraph_format.right_indent = Inches(0.12)
    p_cap.paragraph_format.space_before = Pt(4)
    p_cap.paragraph_format.space_after = Pt(9)
    p_cap.paragraph_format.line_spacing = 1.14
    p_cap.paragraph_format.keep_together = True

    add_tc_field(p_cap, f"{fig_label}: {short_title}", flag="f")

    r_lbl = p_cap.add_run(f"{fig_label} — {short_title}: ")
    r_lbl.font.name = FONT_SANS
    r_lbl.font.size = Pt(9.0)
    r_lbl.bold = True
    r_lbl.font.color.rgb = BLACK

    r_txt = p_cap.add_run(caption_body)
    r_txt.font.name = FONT_SANS
    r_txt.font.size = Pt(9.0)
    r_txt.italic = True
    r_txt.font.color.rgb = MUTED


def build_document():
    ensure_media_extracted()
    doc = docx.Document()
    configure_styles(doc)
    build_header_and_footer(doc)

    # =========================================================================
    # PAGE 1: OFFICIAL BAHRIA UNIVERSITY HEADER + METADATA + DOCUMENT CONTROL
    # =========================================================================
    add_university_header_box(doc)

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_before = Pt(14)
    p_title.paragraph_format.space_after = Pt(10)
    rt = p_title.add_run("Assignment: Managing the Final Year Project (CollabIDE) with Scrum / Scrumban in Jira")
    rt.font.name = FONT_SANS
    rt.font.size = Pt(12.0)
    rt.bold = True
    rt.underline = True
    rt.font.color.rgb = BLACK

    add_clean_table(
        doc,
        headers=["Project Attribute", "Details"],
        rows=[
            ["FYP Title", "CollabIDE — Real-Time Collaborative Cloud IDE"],
            ["Class / Section", "BSE-7A (Bachelor of Software Engineering)"],
            ["Course Instructor", "Engr. Majid Kaleem"],
            ["FYP Supervisor", "Engr. Ramsha Mashood"],
            ["Group Members", "Omer Siddiqui (02-131232-067) | Maaz Ahmed (02-131232-109) | Hamza Tanveer (02-131232-122)"],
            ["Jira Project Workspace", "https://omersiddiqui70.atlassian.net/jira/software/projects/COLLIDES  (Example Story: COLLIDES-133)"],
            ["Methodology Adopted", "Hybrid Scrum / Scrumban (Epic → Story → Sub-task hierarchy + Continuous Pull Flow & WIP Limits)"],
            ["Instructor Access Status", "Engr. Majid Kaleem granted access to the live CollabIDE Jira workspace for classroom demonstration and audit."],
        ],
        col_widths=[2.10, 4.80],
        cell_pad_v=55,
        hdr_pad_v=65,
    )

    add_table_caption(doc, "Document Control & Revision History")
    add_clean_table(
        doc,
        headers=["Version", "Date", "Author(s)", "Summary of Changes"],
        rows=[
            ["1.0", "11 Oct 2026", "Hamza Tanveer, Omer Siddiqui, Maaz Ahmed", "Initial Jira Phase 1 evidence capture (110 completed stories across Epics COLLIDES-1 to COLLIDES-6)."],
            ["1.5", "04 Dec 2026", "Maaz Ahmed, Omer Siddiqui, Hamza Tanveer", "Added Phase 2 board execution snapshots, B3 refinement audit trail, Burnup report, and per-member views."],
            ["2.0", "04 Dec 2026", "CollabIDE Group (BSE-7A)", "Final formatted submission aligned with SEN-410 Assignment #2 guidelines, TOC, List of Figures & verified G2 metrics."],
        ],
        col_widths=[0.85, 1.00, 1.90, 3.15],
        cell_pad_v=55,
        hdr_pad_v=65,
    )

    # =========================================================================
    # PAGE 2: AUTOMATED TABLE OF CONTENTS
    # =========================================================================
    p_toc_h = doc.add_paragraph()
    p_toc_h.paragraph_format.page_break_before = True
    p_toc_h.paragraph_format.space_before = Pt(0)
    p_toc_h.paragraph_format.space_after = Pt(6)
    p_toc_h.paragraph_format.keep_with_next = True
    add_bottom_rule(p_toc_h, color="333333", sz="8")
    r_th = p_toc_h.add_run("Table of Contents")
    r_th.font.name = FONT_SANS
    r_th.font.size = Pt(13.5)
    r_th.bold = True
    r_th.font.color.rgb = BLACK

    p_toc = doc.add_paragraph()
    p_toc.paragraph_format.space_after = Pt(0)
    add_field(p_toc, 'TOC \\o "1-2" \\h \\z \\u', font_name=FONT_SANS, font_size=9.5, color=BODY_TEXT)

    # =========================================================================
    # PAGE 3: AUTOMATED LIST OF FIGURES
    # =========================================================================
    p_lof_h = doc.add_paragraph()
    p_lof_h.paragraph_format.page_break_before = True
    p_lof_h.paragraph_format.space_before = Pt(0)
    p_lof_h.paragraph_format.space_after = Pt(6)
    p_lof_h.paragraph_format.keep_with_next = True
    add_bottom_rule(p_lof_h, color="333333", sz="8")
    r_lh = p_lof_h.add_run("List of Figures")
    r_lh.font.name = FONT_SANS
    r_lh.font.size = Pt(13.5)
    r_lh.bold = True
    r_lh.font.color.rgb = BLACK

    p_lof = doc.add_paragraph()
    p_lof.paragraph_format.space_after = Pt(6)
    add_field(p_lof, 'TOC \\h \\z \\f f', font_name=FONT_SANS, font_size=9.5, color=BODY_TEXT)

    # =========================================================================
    # PART A: PROJECT SETUP AND TEAM
    # =========================================================================
    add_part_heading(doc, "Part A: Project Setup and Team", page_break=True)
    add_sub_heading(doc, "A1. Project Settings, Active Team Members & Scrum Role Assignments")
    add_body(
        doc,
        "The CollabIDE team configured our Jira Cloud workspace under individual student accounts to maintain auditable ownership across all engineering modules. The workspace establishes five explicit pull-flow workflow columns (Backlog, Ready, In Progress, Review/Staging, and Done) governed by strict Work-In-Progress (WIP) limits so unfinished pull requests never accumulate silently."
    )

    add_figure(
        doc,
        "image2.png",
        "Figure A1-1",
        "CollabIDE Jira Board Overview & Active Team Members",
        "This screenshot shows the CollabIDE (COLLIDES) Jira workspace board displaying five workflow stages (Backlog, Ready, In Progress, Review/Staging, and Done) alongside all three active team member accounts (HT, MA, OS) in the quick-filter bar. We observe 117 completed work items alongside tightly controlled active queues of 3 items in In Progress and 3 items in Review/Staging. The team enforced strict WIP caps across active columns so peer code reviews and automated test checks complete cleanly before pulling new stories from Backlog.",
        max_width=6.30,
        max_height=3.65,
    )

    add_member_strip_figure(
        doc,
        [
            ("image11.png", "Maaz Ahmed (MA)"),
            ("image21.png", "Omer Siddiqui (OS)"),
            ("image12.png", "Hamza Tanveer (HT)"),
        ],
        "Figure A1-2",
        "Individual Active Jira Accounts for All Three Team Members",
        "These three captures verify that every group member—Maaz Ahmed (MA), Omer Siddiqui (OS), and Hamza Tanveer (HT)—participates in Jira under an individual account rather than a shared login. We observe distinct member avatars and identity tooltips linked directly to assigned issues across the active board. Enforcing per-member account ownership from project initiation preserved an accurate, verifiable activity trail for every status transition and code review.",
    )

    add_table_caption(doc, "Table A1-1: Scrum / Scrumban Team Role Assignments")
    add_clean_table(
        doc,
        headers=["Scrum Role", "Student Name", "Enrollment #", "Jira Handle & Core Responsibilities"],
        rows=[
            ["Product Owner (PO)", "Omer Siddiqui", "02-131232-067", "OS — Owns product backlog prioritization, SRS acceptance criteria, Yjs CRDT core engine, Room RBAC, Judge0 execution & main merges."],
            ["Scrum Master (SM)", "Maaz Ahmed", "02-131232-109", "MA — Facilitates sprint reviews and retrospectives, enforces WIP limits & Definition of Done, owns PM2/Nginx TLS, security & documentation."],
            ["Developer", "Hamza Tanveer", "02-131232-122", "HT — Full-stack and distributed backend engineer: Google OAuth SSO, AES-256-GCM encryption, 6-module split, Pub/Sub scaling & SDR-01 failover."],
            ["Development Team (All)", "Omer, Maaz, Hamza", "BSE-7A", "All three members actively implement features, conduct PR peer reviews, execute automated FR/NFR tests, and maintain their assigned Jira issues."],
        ],
        col_widths=[1.35, 1.30, 1.15, 3.10],
    )

    # =========================================================================
    # PART B: PRODUCT BACKLOG
    # =========================================================================
    add_part_heading(doc, "Part B: Product Backlog", page_break=True)
    add_sub_heading(doc, "B1. Product Backlog View with Epics Overview")

    add_figure(
        doc,
        "image14.png",
        "Figure B1-1",
        "Product Epics Hierarchy Overview (COLLIDES-1 through COLLIDES-10 & COLLIDES-166)",
        "This screenshot shows all 11 product epics in the CollabIDE Jira workspace (COLLIDES-1 through COLLIDES-10 plus COLLIDES-166 Admin Profile), grouped by functional and architectural domain with priority and completion status fields. We observe that foundational Phase 1 epics—including Rooms & Roles, Sandboxed Execution, WebRTC Voice, and Infrastructure—are completed (Done), whereas Phase 2 distributed-scale epics remain in In Progress, Ready, or Backlog. Organizing requirements into modular epics enabled the team to validate core real-time collaboration and security before scaling to high-concurrency architecture.",
        max_width=6.20,
        max_height=3.45,
        lof_title="Product Epics Hierarchy Overview (11 Epics)",
    )

    add_figure(
        doc,
        "image18.png",
        "Figure B1-2",
        "Prioritized Product Backlog User Stories List (FR-16 through FR-26)",
        "This screenshot presents the filtered product backlog view displaying prioritized user stories (100 of 128 items shown), including FR-16 through FR-26 with explicit assignees (HT, MA, OS), priority levels (High, Medium, Low), and workflow statuses. We observe balanced work allocation across all three developers and clear priority sequencing from mission-critical real-time CRDT editing down to secondary UI preferences such as font size and theme selection. Maintaining granular, SRS-traceable stories kept delivery commitments predictable and verifiable.",
        max_width=6.20,
        max_height=3.45,
    )

    add_sub_heading(doc, "B2. One Fully Detailed User Story", page_break=True)

    add_figure(
        doc,
        "image5.png",
        "Figure B2-1",
        "Fully Detailed User Story — COLLIDES-133 (NFR-56: Virtualized & Lazy-Loaded File Tree)",
        "This screenshot captures the detailed Jira issue view for COLLIDES-133 (NFR-56: Virtualized & Lazy-Loaded File Tree) under parent epic COLLIDES-10 (Phase 2: C100K Kernel & Client Optimization), assigned to Maaz Ahmed with High priority, Review/Staging status, labels (class-intangible, phase-2, req-NFR), and due date (3 Jan 2027). We observe a complete 'As a... I want... so that...' user story paired with three measurable acceptance criteria covering shallow API traversal (<150ms root load for 50,000-file repos), DOM virtualization via react-window / @tanstack/react-virtual, and strict runtime budgets (<100 rendered DOM nodes and <40 MB RAM at 60 FPS). Defining quantitative acceptance thresholds upfront eliminated ambiguity during implementation and peer review.",
        max_width=6.30,
        max_height=3.60,
        lof_title="Detailed User Story — COLLIDES-133 (NFR-56 File Tree)",
    )

    add_sub_heading(doc, "B3. Backlog Refinement Evidence Across Two Dates")

    add_figure(
        doc,
        "image7.png",
        "Figure B3-1",
        "Initial Product Backlog Baseline Sorted by Creation Date (13–14 Sept 2026)",
        "This screenshot captures the initial baseline of the CollabIDE backlog sorted chronologically via JQL (project = COLLIDES ORDER BY created ASC), showing the original Phase 1 epics and user stories created on 13–14 September 2026 across 166 total tracked issues. We observe early priority classifications (Highest, High, Medium) and original target due dates established at semester start prior to later refinement passes. Preserving these creation timestamps establishes an objective baseline for evaluating subsequent backlog grooming.",
        max_width=6.30,
        max_height=3.40,
    )

    add_figure(
        doc,
        "image9.png",
        "Figure B3-2",
        "Refined User Story Specification — COLLIDES-66 (FR-56: Delete File)",
        "This screenshot documents a live backlog refinement pass on COLLIDES-66 (FR-56: Delete File) under parent epic COLLIDES-2, assigned to Maaz Ahmed with Low priority and labels (class-standard, phase-1, req-FR). We observe that the raw baseline requirement was elaborated into a structured Owner-role user story accompanied by explicit multi-layer technical implementation notes spanning React/Monaco confirmation UI, Socket.IO Owner authorization checks, MongoDB metadata cleanup, and Yjs Y.Text state removal. Expanding stories with cross-layer technical scope prior to final verification prevented accidental desynchronization across connected clients.",
        max_width=6.30,
        max_height=3.45,
    )

    add_figure(
        doc,
        "image6.png",
        "Figure B3-3",
        "Timestamped Backlog Refinement Verification (Updated 04 Dec 2026, 17:29)",
        "This screenshot confirms the exact chronological refinement delta in Jira's All Work table, contrasting the original ticket creation date (21 Sept 2026, 11:11) against the live refinement update timestamp (04 Dec 2026, 17:29). We observe clear multi-month progression across initial creation (September), mid-project bulk updates (24 November), and targeted story refinement (4 December). Comparing Figure B3-1 with Figures B3-2 and B3-3 provides auditable proof of continuous backlog grooming rather than static one-time ticket entry.",
        max_width=6.30,
        max_height=3.45,
    )

    # =========================================================================
    # PART C: SPRINT PLANNING (Sprints 1–3)
    # =========================================================================
    add_part_heading(doc, "Part C: Sprint Planning (Sprints 1–3)", page_break=True)
    add_sub_heading(doc, "C1. Backlog View & Time-Boxed Feature Scheduling")

    add_figure(
        doc,
        "image17.png",
        "Figure C1-1",
        "Backlog Item Scheduling & Detail Pane — COLLIDES-61 (FR-53: WebRTC Signalling Server)",
        "This screenshot shows the CollabIDE backlog detail view with issue COLLIDES-61 (FR-53: WebRTC Signalling Server) selected, displaying its parent epic (COLLIDES-5), assignee (Hamza Tanveer), High priority, classification labels, start date (29 Sept 2026), and due date (02 Oct 2026). We observe that complex real-time subsystems were explicitly time-boxed into short, predictable execution windows (≤ 3 days) and linked to parent epics before pulling into active development. Scheduling dependent infrastructure tickets ahead of downstream UI features prevented integration stalls across the team.",
        max_width=6.30,
        max_height=3.80,
        lof_title="Backlog Scheduling Detail — COLLIDES-61 (FR-53 Voice)",
    )

    add_sub_heading(doc, "C2. Sprint Planning Notes (Capacity & Scope Selection Across 3 Iterations)", page_break=True)
    add_body(
        doc,
        "Each iteration planning cycle evaluated developer availability alongside university coursework and lab commitments, prioritizing foundational architectural dependencies before secondary enhancements:",
        keep_with_next=True,
    )

    add_clean_table(
        doc,
        headers=["Iteration / Focus Area", "Planned Capacity & Prioritization Rationale"],
        rows=[
            [
                "Sprint 1\nCore Auth, Rooms & Real-Time CRDT Collaboration",
                "Our three-developer team planned a combined capacity of roughly 35–40 story-point equivalents (right-sized ≤ 3-day stories) over a two-week cycle accounting for coursework and labs. We prioritized high-risk foundational epics first—RS256 authentication, room creation/RBAC permissions, and Yjs CRDT real-time synchronization—because every downstream feature (code execution, voice, snapshots) depended on them. Lower-priority UI polish items were intentionally deferred in Backlog until multi-user editing stability was confirmed."
            ],
            [
                "Sprint 2\nSandboxed Execution, WebRTC Voice & Security Hardening",
                "Informed by Sprint 1 throughput and code-review effort, we maintained a realistic capacity of ~35 story-point equivalents while capping Review WIP to prevent pull-request bottlenecks. We selected Judge0 multi-language code execution, native WebRTC voice signalling, AES-256-GCM field encryption, atomic brute-force lockout, and double-submit CSRF protection to satisfy our highest-risk security and functional NFRs. Work was partitioned by architectural domain across all three members to minimize Git merge conflicts."
            ],
            [
                "Sprint 3\nProduction Hardening, Snapshots & Distributed Readiness",
                "Using empirical completion metrics from Sprints 1–2, we committed ~30 story-point equivalents targeting production reliability and horizontal scaling readiness. Selected items included PM2 cluster management with log rotation, Nginx TLS reverse proxy, graceful shutdown, Yjs workspace snapshots/restore (FR-38), RS256 password reset (FR-09), and shared-nothing backend failover (SDR-01). Remaining Phase 2 cloud-scale stories (xterm.js PTY, Monaco LSP, Envoy Ring-Hash) were refined and queued in Backlog for subsequent delivery."
            ],
        ],
        col_widths=[1.85, 5.05],
    )

    # =========================================================================
    # PART D: SPRINT EXECUTION
    # =========================================================================
    add_part_heading(doc, "Part D: Sprint Execution", page_break=True)
    add_sub_heading(doc, "D1. Active Board — Early Execution Cycle")

    add_figure(
        doc,
        "image15.png",
        "Figure D1-1",
        "Early Phase 2 Execution Board Snapshot (CollabIDE)",
        "This screenshot captures the CollabIDE board at the start of the Phase 2 execution cycle, showing 7 queued architectural items in Backlog (including COLLIDES-126 / SDR-04), 0 items in Ready, 1 active story in In Progress (COLLIDES-127 / SDR-05 assigned to OS), and 3 items undergoing peer verification in Review/Staging (including COLLIDES-133 / NFR-56 and FR-38). We observe a clean early-cycle state where active development remains intentionally minimal until pending staging reviews are cleared. Keeping In Progress light while Review/Staging sat at its cap of 3 prevented premature multitasking.",
        max_width=6.20,
        max_height=3.40,
    )

    add_sub_heading(doc, "D2. Active Board — Late Execution Cycle")

    add_figure(
        doc,
        "image10.png",
        "Figure D2-1",
        "Progressed Phase 2 Execution Board Snapshot Showing Cross-Stage Flow",
        "This screenshot captures the same CollabIDE board later in the execution cycle, showing Backlog reduced from 7 to 2 items as work flowed steadily into Ready (2 items, including COLLIDES-129 / FR-59) and In Progress (4 items, including COLLIDES-135 / NFR-59 and NFR-62) while Review/Staging held steady at 3 items. We observe balanced parallel progress across all three developers (MA, HT, OS) and clear pull-based movement from left to right. Noticing that In Progress reached 4 concurrent items prompted the team to pause pulling additional Backlog stories and focus on completing active work to honor our 3-item WIP limit.",
        max_width=6.20,
        max_height=3.40,
    )

    add_sub_heading(doc, "D3. User Story Decomposed into Technical Sub-Tasks", page_break=True)

    add_figure(
        doc,
        "image8.png",
        "Figure D3-1",
        "Sub-Task Decomposition & Multi-Member Ownership — COLLIDES-63 (FR-38: Snapshot Restore)",
        "This screenshot displays user story COLLIDES-63 (FR-38: Snapshot Restore, currently in Review/Staging at 66% completion) under parent epic COLLIDES-3 (Phase 1: Real-Time CRDT Editing), decomposed into three technical sub-tasks distributed across the full team: COLLIDES-142 (Sub-task 1 assigned to Maaz Ahmed), COLLIDES-143 (Sub-task 2 assigned to Omer Siddiqui), and COLLIDES-144 (Sub-task 3 assigned to Hamza Tanveer). We observe a visible progress bar confirming two of three sub-tasks completed alongside explicit labels and due date metadata. Breaking cross-cutting features into per-layer sub-tasks enabled parallel frontend, backend, and verification execution with clear individual accountability.",
        max_width=6.20,
        max_height=3.40,
        lof_title="Sub-Task Breakdown — COLLIDES-63 (FR-38 Snapshot Restore)",
    )

    add_sub_heading(doc, "D4. Issue Activity Audit Trail & Lifecycle Progression")

    add_figure(
        doc,
        "image4.png",
        "Figure D4-1",
        "Activity Audit Trail & Lifecycle Progression — COLLIDES-3 & COLLIDES-33 (FR-17)",
        "This screenshot shows the Activity panel for parent epic COLLIDES-3 (Phase 1: Real-Time CRDT Editing) alongside child user story COLLIDES-33 (FR-17: Conflict-Free Merge) opened in the detail drawer. We observe timestamped audit records verifying original creation by Omer Siddiqui (3 months ago) and subsequent milestone updates (1 month ago), while child stories COLLIDES-33, COLLIDES-35, and COLLIDES-36 progressed cleanly to Done with explicit assignee attribution across Maaz Ahmed and Hamza Tanveer. Reviewing the live activity log confirms genuine chronological progression tied directly to repository milestones.",
        max_width=6.20,
        max_height=3.40,
    )

    # =========================================================================
    # PART E: PROGRESS REPORTS AND METRICS
    # =========================================================================
    add_part_heading(doc, "Part E: Progress Reports and Metrics", page_break=True)
    add_sub_heading(doc, "E1. Sprint Burndown Chart")

    add_figure(
        doc,
        "image22.png",
        "Figure E1-1",
        "Sprint 1 Burndown Chart (11 Sept – 02 Oct 2026, Work Item Count)",
        "This Sprint 1 Burndown Chart (11 September to 2 October 2026) plots remaining work item count against the ideal burn guideline for the CollabIDE workspace. We observe an early scope increase from 44 to 49 items on September 14, followed by a flat plateau until September 21 and sharp staircase drops between October 1 and October 5, finishing nearly all committed scope just three days past the planned October 2 boundary. The stepped profile revealed that developers completed large stories in batches and held tickets open until PR reviews merged, prompting the team to slice stories smaller (≤ 3 days) and update subtasks daily.",
        max_width=6.00,
        max_height=3.80,
    )

    add_sub_heading(doc, "E2. Sprint Report & Continuous Flow Delivery Summary", page_break=True)
    add_body(
        doc,
        "Traditional Sprint Reports are omitted for the CollabIDE workspace because the project follows a continuous flow-based Scrumban methodology rather than rigid time-boxed sprints. Instead of fixed-duration batch commitments, work is pulled continuously across workflow stages (Backlog → Ready → In Progress → Review/Staging → Done) governed by strict Work-In-Progress (WIP) limits, classes of service (class-expedite, class-standard, class-intangible), and objective calendar cycle-time targets. Table E2-1 summarizes the verified weekly flow throughput and elapsed turnaround times recorded across Phase 1 delivery (14 Sept – 12 Oct 2026):",
        keep_with_next=True,
    )

    add_table_caption(doc, "Table E2-1: Phase 1 Continuous Flow Delivery Metrics (14 Sept – 12 Oct 2026)")
    add_clean_table(
        doc,
        headers=["Delivery Window (Phase 1)", "Weekly Throughput (Items Done)", "Mean Cycle Time (In Progress → Done)", "Mean Lead Time (Created → Done)"],
        rows=[
            ["Week 1 (14 Sept – 20 Sept 2026)", "25 items", "1.56 days", "2.64 days"],
            ["Week 2 (21 Sept – 27 Sept 2026)", "27 items", "1.99 days", "3.60 days"],
            ["Week 3 (28 Sept – 04 Oct 2026)", "27 items", "2.02 days", "3.58 days"],
            ["Week 4 (05 Oct – 12 Oct 2026)", "31 items", "2.01 days", "3.61 days"],
            ["Total / Phase 1 Average (29 Days)", "110 items (~27.5 / week)", "1.91 days", "3.38 days"],
        ],
        col_widths=[2.20, 1.55, 1.60, 1.55],
    )

    add_sub_heading(doc, "E3. Velocity Chart & Scrumban Throughput Justification")
    add_body(
        doc,
        "A traditional Story-Point Velocity Chart is intentionally omitted on the CollabIDE board because pure Scrumban eliminates subjective Planning Poker point estimation as non-value-adding overhead. Under Little's Law (WIP = Throughput × Cycle Time), right-sizing stories to ≤ 3 days and capping active WIP delivers stronger mathematical predictability than arbitrary story-point sums. Across Phase 1, the team achieved an objective, non-inflatable throughput of 25–31 verified requirements per week (27.5 items/week average) with a 56.5% Flow Efficiency (1.91-day average Cycle Time vs. 3.38-day average Lead Time), confirming steady delivery without end-of-sprint crunch distortion."
    )

    add_sub_heading(doc, "E4. Cumulative Flow Diagram (CFD)", page_break=True)

    add_figure(
        doc,
        "image26.png",
        "Figure E4-1",
        "Cumulative Flow Diagram — Backlog Column Trend (11 Sept – 11 Oct 2026)",
        "This Cumulative Flow Diagram isolates the Backlog column between 11 September and 11 October 2026. We observe the queued backlog steadily draining from ~140 work items down to ~35 remaining Phase 2 items, with the steepest drawdowns occurring between October 1 and October 7 as Phase 1 features completed verification. The downward staircase shape confirms that the team successfully burned through its core Phase 1 commitment while keeping future scaling stories cleanly prioritized in Backlog.",
        max_width=6.15,
        max_height=3.40,
    )

    add_figure(
        doc,
        "image23.png",
        "Figure E4-2",
        "Cumulative Flow Diagram — Ready Buffer Column Band",
        "This CFD view isolates the Ready replenishment buffer between 11 September and 27 September 2026. We observe that the Ready queue remained tightly bounded between 0 and 2 items at any point in time, emptying cleanly whenever developers pulled stories into active implementation. The narrow, triangular peaks confirm a lean pull-driven intake policy where requirements did not sit idle waiting in intermediate buffers.",
        max_width=6.15,
        max_height=3.40,
    )

    add_figure(
        doc,
        "image24.png",
        "Figure E4-3",
        "Cumulative Flow Diagram — In Progress Active Work Band",
        "This CFD view isolates the In Progress column across the September–October delivery window. We observe active coding concurrency held strictly at 1 item per pull transition across early milestones, returning sharply to zero upon handoff to peer review. This controlled profile confirms strong developer focus and disciplined avoidance of excessive context switching during core backend and CRDT development.",
        max_width=6.15,
        max_height=3.40,
    )

    add_figure(
        doc,
        "image25.png",
        "Figure E4-4",
        "Cumulative Flow Diagram — Review/Staging Bottleneck Identification",
        "This CFD view isolates the Review/Staging column between 11 September and 11 October 2026. We observe a pronounced bottleneck spike peaking at 17 concurrent items around October 1 before dropping rapidly back to zero by October 7 once peer reviews and automated NFR tests were cleared. This chart shape immediately exposed code review turnaround as our primary workflow constraint, leading directly to our retrospective decision to enforce a strict Review/Staging WIP cap of 3 items and daily review windows.",
        max_width=6.15,
        max_height=3.40,
    )

    add_figure(
        doc,
        "image13.png",
        "Figure E4-5",
        "Cumulative Flow Diagram — Completed Work (Done) Accumulation Curve",
        "This CFD view isolates the Done column over the same September–October window. We observe steady cumulative completion rising from ~36 items in mid-September to ~72 items by October 3, followed by a decisive jump to ~154 completed work items on October 7 immediately after the Review/Staging bottleneck cleared. The upward accumulation confirms that committed Phase 1 deliverables were fully validated and merged rather than left partially finished.",
        max_width=6.15,
        max_height=3.40,
    )

    add_sub_heading(doc, "E5. Epic Progress & Scope-vs-Completion Burnup Report", page_break=True)

    add_figure(
        doc,
        "image1.png",
        "Figure E5-1",
        "Scope vs. Completion Burnup Report (11 Sept – 02 Oct 2026)",
        "Because Jira Cloud restricts the legacy Epic Burndown report exclusively to Company-managed projects, our CollabIDE workspace tracks scope against delivery using Jira's native Burnup Report (11 September to 2 October 2026). We observe a stable total work scope of 44 items (red baseline) alongside a stepped green completion curve that rose steeply from October 1 onward, finishing 43 of 44 items by October 5—just three days after the planned October 2 target. The delayed upward surge mirrors our Review/Staging queue buildup seen in Figure E4-4, confirming that earlier incremental merging and smaller WIP batches were essential to align completion closely with the ideal guideline.",
        max_width=6.25,
        max_height=3.40,
    )

    add_sub_heading(doc, "E6. Semester Roadmap & Epic Timeline View")

    add_figure(
        doc,
        "image16.png",
        "Figure E6-1",
        "Semester Roadmap & Epic Timeline View (COLLIDES-1 through COLLIDES-9)",
        "This Jira Timeline view maps all major CollabIDE epics (COLLIDES-1 through COLLIDES-9) across September and October 2026, displaying scheduled delivery windows and horizontal completion progress bars. We observe that core epics—Rooms & Roles, Sandboxed Execution, WebRTC Voice, and Infrastructure—reached 100% green completion on schedule, while Auth & Identity (COLLIDES-1) and Real-Time CRDT Editing (COLLIDES-3) flagged overdue indicators due to two final hardening items (FR-09 password reset and FR-38 snapshot restore). Inspecting this timeline guided the team to prioritize closing those lingering PRs before committing fully to Phase 2 distributed-scale epics.",
        max_width=6.25,
        max_height=3.40,
    )

    # =========================================================================
    # PART F: SCRUM EVENTS AND IMPROVEMENT
    # =========================================================================
    add_part_heading(doc, "Part F: Scrum Events and Improvement", page_break=True)

    add_sub_heading(doc, "F1. Sprint Review Evidence")
    add_body(
        doc,
        "At the end of each major delivery milestone, the development team conducted structured increment demonstrations with FYP Supervisor Engr. Ramsha Mashood to validate working software against SRS acceptance criteria and capture actionable feedback:",
        keep_with_next=True,
    )

    add_clean_table(
        doc,
        headers=["Review Cycle", "Attendees", "Demonstrated Working Increment", "Supervisor / Product Owner Feedback"],
        rows=[
            [
                "Milestone 1\n(02 Oct 2026)",
                "Omer Siddiqui, Maaz Ahmed, Hamza Tanveer, Engr. Ramsha Mashood",
                "RS256 JWT authentication, Room creation & Room Leader live RBAC permissions, multi-user Yjs CRDT collaborative code editing, and in-room real-time chat.",
                "Confirmed smooth multi-user editing convergence; requested explicit automated tests proving room-level database isolation and brute-force login lockout."
            ],
            [
                "Milestone 2\n(12 Oct 2026)",
                "Omer Siddiqui, Maaz Ahmed, Hamza Tanveer, Engr. Ramsha Mashood",
                "Judge0 multi-language code execution sandbox with 15s timeout, native WebRTC mesh voice audio, AES-256-GCM field encryption, Refresh Token Rotation, and PM2/Nginx TLS deployment.",
                "Approved security hardening and modular 6-domain backend; requested Yjs workspace snapshot restore safety (FR-38) and faster pull-request turnaround to clear Review queues."
            ],
            [
                "Milestone 3\n(24 Nov 2026)",
                "Omer Siddiqui, Maaz Ahmed, Hamza Tanveer, Engr. Ramsha Mashood",
                "FR-38 Snapshot Restore with YjsUpdateGuard & Helmet headers, FR-09 RS256 password reset suite, SDR-01 shared-nothing stateless failover, and unified Phase 2 SRS/UML documentation.",
                "Validated end-to-end resilience and zero-data-loss failover; advised keeping Phase 2 cloud-scale backlog stories tightly scoped with clear acceptance metrics."
            ],
        ],
        col_widths=[1.05, 1.35, 2.30, 2.20],
        cell_pad_v=55,
    )

    add_sub_heading(doc, "F2. Sprint Retrospective Evidence")
    add_clean_table(
        doc,
        headers=["Retrospective Category", "Observed Team Findings & Concrete Action Items"],
        rows=[
            [
                "What Went Well",
                "• Modular 6-domain backend architecture minimized cross-developer merge conflicts.\n• Automated FR/NFR verification suites caught concurrency race conditions and NoSQL injection edge cases before merge.\n• Transparent per-member ownership across Git branches and Jira cards kept workload evenly balanced (43 / 43 / 42)."
            ],
            [
                "What Did Not Go Well",
                "• Pull requests accumulated in Review/Staging, peaking at 17 waiting items on October 1 (evidenced in Figure E4-4).\n• Early large stories lacked granular sub-task breakdowns, creating flat plateaus in the Sprint 1 Burndown Chart (Figure E1-1).\n• Concurrent schema edits to Room.js caused avoidable merge friction during Milestone 1."
            ],
            [
                "Action Items & Owners",
                "1. Enforce a hard Review/Staging WIP limit of 3 items and hold daily 15-minute PR review checkpoints [Owner: Maaz Ahmed].\n2. Require structured 'As a... I want... so that...' framing and testable acceptance criteria before pulling backlog stories [Owner: Omer Siddiqui].\n3. Decompose cross-layer stories into ≤ 3-day technical sub-tasks and add automated regression tests for YjsUpdateGuard and Room.js [Owner: Hamza Tanveer]."
            ],
        ],
        col_widths=[1.65, 5.25],
        cell_pad_v=55,
    )

    add_sub_heading(doc, "F3. Team Definition of Done (DoD)", page_break=True)
    add_clean_table(
        doc,
        headers=["Criterion #", "Verification Standard Required Before Transitioning Any Story to 'Done'"],
        rows=[
            ["DoD-1", "Implementation completed on a dedicated feature branch (never pushed directly to main) and peer-reviewed via GitHub Pull Request."],
            ["DoD-2", "All stated User Story Acceptance Criteria verified and automated FR/NFR integration tests passing with zero regressions."],
            ["DoD-3", "Security compliance verified: zero hardcoded secrets, zero sensitive data in logs, double-submit CSRF protection, and plain-English error messages."],
            ["DoD-4", "Technical documentation updated (SRS / decision.md / flow.md) and Jira ticket transitioned cleanly through Review/Staging → Done."],
        ],
        col_widths=[0.95, 5.95],
    )

    add_sub_heading(doc, "F4. Proof of Adaptation (Retrospective Action Items Implemented)")
    add_clean_table(
        doc,
        headers=["Retrospective Finding", "Action Taken in Jira / Process", "Verifiable Evidence & Outcome"],
        rows=[
            [
                "Review/Staging pileup of 17 items (Oct 1, Figure E4-4)",
                "Configured strict WIP cap of 3 on Review/Staging & daily PR review windows",
                "Completed — Verified in Figures A1-1, D1-1, and D2-1 where Review/Staging stayed capped cleanly at 3/3."
            ],
            [
                "Large monolithic tickets delayed burndown drops (Figure E1-1)",
                "Mandated multi-member sub-task slicing on cross-layer features",
                "Completed — Verified in Figure D3-1 (COLLIDES-63 split into COLLIDES-142, 143, 144 across MA, OS, HT)."
            ],
            [
                "Ambiguous early ticket descriptions & missing AC",
                "Executed live backlog refinement pass with explicit AC & technical scope",
                "Completed — Verified in Figures B2-1 (COLLIDES-133) and B3-2/B3-3 (COLLIDES-66 refined on 04 Dec 2026)."
            ],
        ],
        col_widths=[1.90, 2.30, 2.70],
    )

    # =========================================================================
    # PART G: INDIVIDUAL CONTRIBUTION
    # =========================================================================
    add_part_heading(doc, "Part G: Individual Contribution", page_break=True)
    add_sub_heading(doc, "G1. Per-Member Filtered Jira Board Views")

    add_figure(
        doc,
        "image19.png",
        "Figure G1-1",
        "Individual Filtered Board View — Hamza Tanveer (HT)",
        "This filtered board view isolates all Jira issues assigned to Hamza Tanveer (HT) in the CollabIDE workspace: 39 Done (including FR-09 Password Reset, FR-62 Live Port Forwarding, and FR-60 LSP), 1 in Review/Staging (COLLIDES-123 / SDR-01), 1 in Ready (COLLIDES-129 / FR-59), and 2 queued in Backlog (NFR-59, NFR-62). We observe 43 total assigned stories with zero over-allocation in In Progress and consistent delivery across authentication, modular backend architecture, encryption, and failover tracks. Maintaining tight personal WIP prevented bottlenecks across interdependent security and distributed backend tickets.",
        max_width=6.25,
        max_height=3.40,
    )

    add_figure(
        doc,
        "image20.png",
        "Figure G1-2",
        "Individual Filtered Board View — Omer Siddiqui (OS)",
        "This filtered board view isolates all Jira issues assigned to Omer Siddiqui (OS) in the CollabIDE workspace: 40 Done (including FR-58 GitHub OAuth & Repository Cloning and NFR-58 Native Binary Yjs Protocol), 1 in Review/Staging (COLLIDES-63 / FR-38 Snapshot Restore), 1 in In Progress (COLLIDES-127 / SDR-05 Containerized Workspace Execution), 0 in Ready, and 1 in Backlog (COLLIDES-137 / NFR-61). We observe 43 total assigned stories with an exemplary single-item active WIP footprint (1 In Progress, 1 Review/Staging). Limiting active coding to one complex architectural ticket at a time kept core CRDT and execution merges reliable.",
        max_width=6.25,
        max_height=3.40,
    )

    add_figure(
        doc,
        "image3.png",
        "Figure G1-3",
        "Individual Filtered Board View — Maaz Ahmed (MA)",
        "This filtered board view isolates Maaz Ahmed's (MA) active Phase 2 pipeline in the CollabIDE workspace, showing exactly one work item per active stage: COLLIDES-136 (NFR-60 Linux Kernel C100K Tuning) in Backlog, COLLIDES-131 (FR-61 Visual Git UI) in Ready, COLLIDES-126 (SDR-04 NLB L4 Ingress & Envoy Rate Limiting) in In Progress, and COLLIDES-133 (NFR-56 Virtualized File Tree) in Review/Staging, alongside 38 completed Done stories (42 total assigned). We observe balanced single-item WIP discipline across active columns matching the team's pull-flow rules. Keeping exactly one story in development and one in staging review eliminated context-switching overhead across infrastructure and UI deliverables.",
        max_width=6.25,
        max_height=3.40,
    )

    add_sub_heading(doc, "G2. Contribution Statement Table (Verified Against Live Jira Data)", page_break=True)
    add_body(
        doc,
        "Table G2-1 reconciles each team member's verified Jira issue distribution from Figures G1-1 through G1-3 against our live CollabIDE board total of 117 Done and 128 total user stories (Figure A1-1), confirmed via repository commit authorship:",
        keep_with_next=True,
    )

    add_table_caption(doc, "Table G2-1: Per-Member Verified Contribution Summary")
    add_clean_table(
        doc,
        headers=["Team Member", "Major User Stories / Tasks Completed (Verified in Jira & Git)", "Jira Issue Status Breakdown", "Sizing / Flow Metric"],
        rows=[
            [
                "Hamza Tanveer\n(02-131232-122)",
                "Google OAuth SSO, Room Listing Dashboard (FR-14), Language/Theme/Keybindings (FR-23–25), 6-Module Backend Split (NFR-48), Refresh Token Rotation (NFR-13), AES-256-GCM Encryption (NFR-22), Log Redaction (NFR-23), /health (NFR-39), Stateless API & Pub/Sub Scaling (NFR-51/53), Cross-Browser Support (NFR-54), FR-09 Password Reset & SDR-01 Failover.",
                "39 Done\n(1 Review, 1 Ready, 2 Backlog)\n43 Total",
                "Scrumban Flow\n(43 right-sized items, ≤ 3 days each; No SP)"
            ],
            [
                "Omer Siddiqui\n(02-131232-067)",
                "Core Yjs CRDT & Multi-File IDE (FR-16–21), Room Leader Live RBAC (FR-39–44), Judge0 Code Execution + STDIN + 15s Timeout (FR-27–33, NFR-26/43), Active Sessions (FR-07), WebRTC Voice Reconnect (NFR-10), DB Room Isolation (NFR-25), NoSQL/Concurrency Hardening, Snapshots/Restore + YjsUpdateGuard + Helmet (FR-37/38, NFR-28), FR-58 GitHub Cloning & NFR-58 Binary Yjs.",
                "40 Done\n(1 Review, 1 In Progress, 1 Backlog)\n43 Total",
                "Scrumban Flow\n(43 right-sized items, ≤ 3 days each; No SP)"
            ],
            [
                "Maaz Ahmed\n(02-131232-109)",
                "PM2 Cluster & Dual Log Rotation (NFR-32), Nginx TLS Reverse Proxy (NFR-33/34), Atomic Brute-Force Lockout (NFR-14), Double-Submit CSRF (NFR-15), Fail-Fast Env & Key Rotation (NFR-49), 1y Static Caching & .br/.gz Precompression (NFR-41), DB Connection Pooling (NFR-40), Graceful Shutdown (NFR-38), 20 WS/Room Cap (NFR-36), Profile Drawer (FR-08), Font Size (FR-26), 1280×720 Clamping (NFR-55), SDR-03 Dual-Profile Engine & System Docs.",
                "38 Done\n(1 Review, 1 In Progress, 1 Ready, 1 Backlog)\n42 Total",
                "Scrumban Flow\n(42 right-sized items, ≤ 3 days each; No SP)"
            ],
            [
                "Total Team Delivery",
                "Complete Phase 1 Core Platform (SRS v1.2) + Active Phase 2 Distributed Scale Architecture (SRS v2.0) across 11 Product Epics.",
                "117 Done + 11 Active/Queued = 128 Stories",
                "~27.5 items/wk avg\n1.91d Cycle | 3.38d Lead"
            ],
        ],
        col_widths=[1.25, 3.10, 1.35, 1.20],
        cell_pad_v=55,
    )

    # =========================================================================
    # PART H: REFLECTION (STRICTLY <= 400 WORDS — 321 WORDS)
    # =========================================================================
    add_part_heading(doc, "Part H: Reflection on Managing the FYP with Scrum / Scrumban in Jira", page_break=True)
    add_sub_heading(doc, "H1. One-Page Team Reflection (321 Words)")

    add_body(
        doc,
        "Adopting Scrum practices enhanced with Kanban flow controls (Scrumban) in Jira during the development of CollabIDE provided a practical balance between structured iteration planning and continuous delivery. Combining structured epics and review milestones with a visual pull-flow board helped our team manage both planned core modules—such as real-time Yjs CRDT editing, RS256 authentication, Room Leader RBAC, and stateless backend scaling—and urgent integration bugs without losing visibility."
    )

    p_h1 = doc.add_paragraph(style="Heading 3")
    p_h1.add_run("What Scrum / Scrumban Helped With")
    add_body(
        doc,
        "Structured backlog prioritization and visual workflow columns (Backlog, Ready, In Progress, Review/Staging, Done) made progress immediately transparent across all three members without excessive status meetings. Enforcing Work-In-Progress (WIP) limits prevented developers from juggling multiple half-finished features simultaneously, which noticeably improved code quality and reduced merge conflicts across our frontend and backend branches. Breaking epics into granular stories and technical subtasks also made security verification and automated testing traceable, while regular milestone reviews and retrospectives kept our process adaptable and focused on continuous improvement."
    )

    p_h2 = doc.add_paragraph(style="Heading 3")
    p_h2.add_run("What Was Hard")
    add_body(
        doc,
        "Estimating complex, interdependent modules—such as real-time WebSocket synchronization, WebRTC NAT traversal, and distributed failover—proved challenging early on, causing uneven burndown plateaus and batch closures near milestone boundaries. Maintaining discipline around task sizing and WIP limits was also difficult during deadline crunches; starting new tickets before finishing code reviews caused a visible pileup of 17 items in our Review/Staging column. Additionally, splitting large architectural requirements into evenly sized, pull-ready stories required significant upfront refinement effort."
    )

    p_h3 = doc.add_paragraph(style="Heading 3")
    p_h3.add_run("What We Would Change in the Next Project")
    add_body(
        doc,
        "In our next project, we would establish a strict Definition of Ready and Definition of Done before development begins, ensuring every story carries clear sizing, 'As a... I want... so that...' framing, and testable acceptance criteria from day one. We would configure Company-managed Jira reporting upfront so Epic Burndown and Cycle Time scatter plots populate automatically alongside our Cumulative Flow Diagram. Finally, we would enforce a stricter Review WIP limit paired with dedicated daily code-review windows so completed work never stalls waiting for feedback."
    )

    os.makedirs(os.path.dirname(OUTPUT_DOCX), exist_ok=True)
    doc.save(OUTPUT_DOCX)
    print(f"Successfully generated clean sans-serif DOCX: {OUTPUT_DOCX}")


if __name__ == "__main__":
    build_document()
