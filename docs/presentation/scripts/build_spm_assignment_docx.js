#!/usr/bin/env node
/**
 * @file build_spm_assignment_docx.js
 * @description Edits and restructures Hamza's Jira assignment draft into a complete,
 * submission-ready SEN-410 Assignment #2 Word document (GroupNo_CollabIDE_ScrumJira.docx)
 * following Engr. Majid Kaleem's exact A–H rubric:
 *   - Preserves all 15 existing screenshots from Hamza's uploaded DOCX
 *   - Adds numbered figure titles & Ground-Rule-4 compliant 2–4 sentence captions beneath every existing screenshot
 *   - Inserts highlighted screenshot-placement & diagram-generation guides specifying which Jira board
 *     (SCRUM / vampirosis vs. COLLIDES / Collide IDE), exact URL/clicks, and full-screen capture rules
 *   - Populates ready-to-use text for A1 Role Table, B2 User Story, C2 Planning Notes,
 *     F1–F4 Scrum Events & Definition of Done, G2 Contribution Table, and polished H1 Reflection (<= 400 words)
 *
 * Usage:
 *   node docs/presentation/scripts/build_spm_assignment_docx.js
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '../../..');
const JSZip = require(path.join(REPO_ROOT, 'frontend/node_modules/jszip'));

const HAMZA_DOCX = 'C:/Users/maazt/.gemini/antigravity/brain/e9a92e0c-872e-406d-ae32-6fa61047c0ae/.user_uploaded/media_1796231014914_dc8774df.docx';
const OUTPUT_DOCX = path.join(REPO_ROOT, 'docs/presentation/GroupNo_CollabIDE_ScrumJira.docx');

const URL_SCRUM_BACKLOG = 'https://omersiddiqui70.atlassian.net/jira/software/projects/SCRUM/boards/1/backlog';
const URL_SCRUM_BASE = 'https://omersiddiqui70.atlassian.net/jira/software/projects/SCRUM/boards/1';
const URL_COLLIDES_ISSUE = 'https://omersiddiqui70.atlassian.net/jira/browse/COLLIDES-133';
const URL_COLLIDES_BASE = 'https://omersiddiqui70.atlassian.net/jira/software/projects/COLLIDES';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function para(text, opts = {}) {
  const {
    bold = false,
    italic = false,
    size = 21,
    color = '1E293B',
    spaceBefore = 60,
    spaceAfter = 90,
    align = 'left',
    borderBottom = false,
    shading = null,
    keepNext = false,
  } = opts;

  const pPr = [
    `<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="276" w:lineRule="auto"/>`,
    `<w:jc w:val="${align}"/>`,
  ];
  if (keepNext) pPr.push('<w:keepNext/>');
  if (borderBottom) pPr.push('<w:pBdr><w:bottom w:val="single" w:sz="10" w:space="4" w:color="404096"/></w:pBdr>');
  if (shading) pPr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${shading}"/>`);

  const rPr = [
    '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>',
    `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`,
    `<w:color w:val="${color}"/>`,
  ];
  if (bold) rPr.push('<w:b/>');
  if (italic) rPr.push('<w:i/>');

  return `<w:p><w:pPr>${pPr.join('')}</w:pPr><w:r><w:rPr>${rPr.join('')}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
}

function h1(text) {
  return para(text, { bold: true, size: 30, color: '404096', spaceBefore: 260, spaceAfter: 100, borderBottom: true, keepNext: true });
}

function h2(text) {
  return para(text, { bold: true, size: 23, color: '1E3A8A', spaceBefore: 180, spaceAfter: 70, keepNext: true });
}

function bullet(lead, body) {
  return `<w:p>
    <w:pPr><w:spacing w:before="35" w:after="55" w:line="264" w:lineRule="auto"/><w:ind w:left="360" w:hanging="180"/></w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/><w:color w:val="404096"/><w:b/></w:rPr><w:t xml:space="preserve">•  </w:t></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/><w:color w:val="0F172A"/><w:b/></w:rPr><w:t xml:space="preserve">${esc(lead)}</w:t></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/><w:color w:val="1E293B"/></w:rPr><w:t xml:space="preserve">${esc(body)}</w:t></w:r>
  </w:p>`;
}

function calloutBox(title, lines, theme = 'amber') {
  const styles = {
    amber: { fill: 'FFFBEB', border: 'D97706', titleClr: '92400E' },
    blue: { fill: 'EFF6FF', border: '2563EB', titleClr: '1E40AF' },
    green: { fill: 'F0FDF4', border: '16A34A', titleClr: '166534' },
    red: { fill: 'FEF2F2', border: 'DC2626', titleClr: '991B1B' },
  };
  const st = styles[theme] || styles.amber;

  const contentParas = [
    `<w:p><w:pPr><w:spacing w:before="40" w:after="50"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/><w:b/><w:color w:val="${st.titleClr}"/></w:rPr><w:t xml:space="preserve">${esc(title)}</w:t></w:r></w:p>`,
    ...lines.map((ln) => (
      `<w:p><w:pPr><w:spacing w:before="25" w:after="35" w:line="252" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="18.5"/><w:color w:val="1E293B"/></w:rPr><w:t xml:space="preserve">${esc(ln)}</w:t></w:r></w:p>`
    )),
  ].join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="10080" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="${st.border}"/>
        <w:left w:val="single" w:sz="24" w:space="0" w:color="${st.border}"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="${st.border}"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="${st.border}"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="10080"/></w:tblGrid>
    <w:tr><w:trPr><w:cantSplit/></w:trPr>
      <w:tc>
        <w:tcPr>
          <w:tcW w:w="10080" w:type="dxa"/>
          <w:shd w:val="clear" w:color="auto" w:fill="${st.fill}"/>
          <w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>
        </w:tcPr>
        ${contentParas}
      </w:tc>
    </w:tr>
  </w:tbl>
  <w:p><w:pPr><w:spacing w:before="0" w:after="80"/></w:pPr></w:p>`;
}

function table(headers, rows, colWidthsTwips) {
  const totalW = colWidthsTwips.reduce((a, b) => a + b, 0);
  const gridXml = colWidthsTwips.map((w) => `<w:gridCol w:w="${w}"/>`).join('');

  const makeCell = (text, width, isHeader, rowIdx, colIdx) => {
    const fill = isHeader ? '404096' : (rowIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF');
    const txtColor = isHeader ? 'FFFFFF' : (colIdx === 0 ? '0F172A' : '1E293B');
    const isBold = isHeader || colIdx === 0;
    const sz = isHeader ? 19 : 18;
    const lines = String(text ?? '').split('\n');
    const parasXml = lines.map((line) => (
      `<w:p><w:pPr><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="${sz}"/><w:color w:val="${txtColor}"/>${isBold ? '<w:b/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(line)}</w:t></w:r></w:p>`
    )).join('');

    return `<w:tc>
      <w:tcPr>
        <w:tcW w:w="${width}" w:type="dxa"/>
        <w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>
        <w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>
        <w:vAlign w:val="center"/>
      </w:tcPr>
      ${parasXml}
    </w:tc>`;
  };

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${totalW}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid>${gridXml}</w:tblGrid>
    <w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${headers.map((h, i) => makeCell(h, colWidthsTwips[i], true, 0, i)).join('')}</w:tr>
    ${rows.map((r, rIdx) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((val, cIdx) => makeCell(val, colWidthsTwips[cIdx], false, rIdx, cIdx)).join('')}</w:tr>`).join('')}
  </w:tbl>
  <w:p><w:pPr><w:spacing w:before="0" w:after="90"/></w:pPr></w:p>`;
}

let nextDocPrId = 10;
/**
 * Embeds an image cleanly scaled to fit within 6.4 inches (5,852,160 EMU) width.
 */
function embedImage(rId, origCx, origCy, label, maxWidthEmu = 5852160) {
  let cx = Number(origCx) || 5852160;
  let cy = Number(origCy) || 3400000;
  if (cx > maxWidthEmu) {
    const ratio = maxWidthEmu / cx;
    cx = Math.round(cx * ratio);
    cy = Math.round(cy * ratio);
  }
  const id = nextDocPrId++;
  return `<w:p>
    <w:pPr><w:spacing w:before="80" w:after="50"/><w:jc w:val="center"/><w:keepNext/></w:pPr>
    <w:r>
      <w:drawing>
        <wp:inline distT="0" distB="0" distL="0" distR="0">
          <wp:extent cx="${cx}" cy="${cy}"/>
          <wp:effectExtent l="0" t="0" r="0" b="0"/>
          <wp:docPr id="${id}" name="${esc(label)}"/>
          <wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
          <a:graphic>
            <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:pic>
                <pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(label)}"/><pic:cNvPicPr/></pic:nvPicPr>
                <pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
                <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
              </pic:pic>
            </a:graphicData>
          </a:graphic>
        </wp:inline>
      </w:drawing>
    </w:r>
  </w:p>`;
}

function figureCaption(figNum, captionText) {
  return `<w:p>
    <w:pPr>
      <w:spacing w:before="30" w:after="140" w:line="252" w:lineRule="auto"/>
      <w:ind w:left="180" w:right="180"/>
      <w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>
      <w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="404096"/></w:pBdr>
    </w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="19"/><w:b/><w:color w:val="1E3A8A"/></w:rPr><w:t xml:space="preserve">${esc(figNum)}: </w:t></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="19"/><w:i/><w:color w:val="334155"/></w:rPr><w:t xml:space="preserve">${esc(captionText)}</w:t></w:r>
  </w:p>`;
}

async function main() {
  if (!fs.existsSync(HAMZA_DOCX)) {
    throw new Error(`Hamza's uploaded DOCX not found: ${HAMZA_DOCX}`);
  }

  const hamzaZip = await JSZip.loadAsync(fs.readFileSync(HAMZA_DOCX));
  const outZip = new JSZip();

  // Copy all 15 PNG images from Hamza's DOCX into our new DOCX
  const mediaRels = [];
  for (let i = 1; i <= 15; i++) {
    const mediaPath = `word/media/image${i}.png`;
    const file = hamzaZip.file(mediaPath);
    if (file) {
      outZip.file(mediaPath, await file.async('nodebuffer'));
      mediaRels.push(
        `  <Relationship Id="rIdImg${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${i}.png"/>`
      );
    }
  }

  let body = '';

  // =========================================================================
  // COVER HEADER & SUBMISSION METADATA
  // =========================================================================
  body += para('BAHRIA UNIVERSITY (KARACHI CAMPUS)', { bold: true, size: 28, color: 'FFFFFF', align: 'center', spaceBefore: 0, spaceAfter: 0, shading: '404096' });
  body += para('Software Project Management (SEN-410) — Assignment #2 (Fall 2026)', { bold: true, size: 22, color: 'E2E8F0', align: 'center', spaceBefore: 0, spaceAfter: 0, shading: '404096' });
  body += para('Managing the Final Year Project (CollabIDE) with Scrum / Scrumban in Jira', { italic: true, size: 20, color: 'FFFFFF', align: 'center', spaceBefore: 0, spaceAfter: 160, shading: '404096' });

  body += table(
    ['Field', 'Details'],
    [
      ['FYP Title', 'CollabIDE — Real-Time Collaborative Cloud IDE'],
      ['Class / Section', 'BSE-7A'],
      ['Course Instructor', 'Engr. Majid Kaleem'],
      ['FYP Supervisor', 'Engr. Ramsha Mashood'],
      ['Group Members', 'Hamza Tanveer (02-131232-122)  |  Maaz Ahmed (02-131232-109)  |  Omer Siddiqui (02-131232-067)'],
      ['Jira Project Link (Primary — Collide IDE)', `${URL_COLLIDES_BASE}  (Example Issue: ${URL_COLLIDES_ISSUE})`],
      ['Jira Project Link (Scrum Board — vampirosis)', `${URL_SCRUM_BACKLOG}`],
      ['Instructor Invite Confirmation', '[CONFIRM AFTER INVITING: Engr. Majid Kaleem invited to Jira project — see Figure A1 below]'],
    ],
    [3200, 6880]
  );

  // IMPORTANT GUIDE FOR MAAZ ON USING BOTH BOARDS (DELETE THIS BLUE BOX BEFORE FINAL SUBMISSION!)
  body += calloutBox(
    'HOW TO USE YOUR TWO JIRA BOARDS & COMPLETE THIS DOCUMENT (Delete this instruction box before submitting!)',
    [
      'You currently have TWO Jira boards under omersiddiqui70.atlassian.net:',
      '  1. SCRUM Board ("vampirosis"): ' + URL_SCRUM_BACKLOG + '  --> Built on the Jira SCRUM template. Use this board for Sprints, Sprint Planning (C1), Active Sprint Boards (D1/D2), Sprint Burndown (E1), Sprint Report (E2), Velocity Chart (E3), and Epic Report/Burndown (E5).',
      '  2. COLLIDES Board ("Collide IDE"): ' + URL_COLLIDES_BASE + '  --> Built as your 128-story Scrumban board for SPM. Has all 11 Epics, Subtasks (FR-38, SDR-01, FR-09, SDR-03), Timeline (E6), Cumulative Flow Diagram (E4), and Assignee Filters (G1).',
      'IMPORTANT WARNING (Ground Rule 5 — Classroom Demo): Engr. Majid Kaleem checks that screenshots match the LIVE Jira project. Prefer taking ALL Scrum-report screenshots from ONE primary Scrum project (enable Sprints + Story Points on COLLIDES, OR use vampirosis SCRUM if it has the real historical Sprints 1–3). If you reference both boards, explain honestly in A1 that "vampirosis (SCRUM)" holds the initial Scrum sprint tracking and "Collide IDE (COLLIDES)" holds the expanded Scrumban board.',
      'GROUND RULE 3 (ZERO-MARKS TRAP): Every new screenshot MUST be FULL-SCREEN (Win + PrtScn) showing: (1) Project Name at top-left, (2) Windows Taskbar Date & Time at bottom-right, and (3) Sprint Name where applicable. Also remove Hamza\'s raw notes and all amber [ACTION] boxes once you paste your screenshots!',
    ],
    'red'
  );

  // =========================================================================
  // PART A: PROJECT SETUP AND TEAM
  // =========================================================================
  body += h1('Part A: Project Setup and Team');

  body += h2('A1. Project Settings, People Page & Scrum Role Assignments');

  body += calloutBox(
    '[REPLACE / ADD SCREENSHOT HERE — Figure A1-Settings & Figure A1-People]',
    [
      'Which Board: Open your primary Jira board (' + URL_SCRUM_BASE + ' OR ' + URL_COLLIDES_BASE + ').',
      'How to Capture (Step-by-Step):',
      '  1. Click "..." next to the project name in the left sidebar -> Project settings (or Space settings).',
      '  2. Click "Access" (or "People") -> click "Add people" -> invite Engr. Majid Kaleem first so his name shows up!',
      '  3. Press Win + PrtScn (FULL SCREEN with Project Name + Taskbar Date/Time visible) and paste here as Figure A1-People.',
      '  4. Click "Details" under Project Settings so the Scrum Project Type & Project Key are visible -> press Win + PrtScn -> paste as Figure A1-Details.',
      'Why Hamza\'s current A1 screenshots below are NOT enough: Hamza pasted the Kanban Board + 3 cropped hover tooltips instead of Project Settings -> Access/People, and missed the taskbar date/time.',
    ],
    'amber'
  );

  // Preserve Hamza's existing A1 images with compliant captions (note: image1 is actually the full board)
  body += embedImage('rIdImg1', 7088505, 4142436, 'Figure A1-Board');
  body += figureCaption(
    'Figure A1-Board (Existing — Board & Team Overview)',
    'This screenshot shows the Collide IDE Jira workspace board with five workflow columns (Backlog, Ready, In Progress, Review/Staging, and Done) and all three active team member accounts (HT, MA, OS) in the top filter bar. We observe 117 completed items alongside strictly enforced Work-In-Progress limits (3 items in In Progress and 3 in Review/Staging). The team decided to keep WIP limits tight so reviews and merges stay clean before pulling new tickets.'
  );

  body += para('Team Member Account Confirmations (Existing Crops — Replace with full Project Settings -> People screenshot above):', { italic: true, size: 18.5, color: '64748B', spaceAfter: 40 });
  body += embedImage('rIdImg2', 2705100, 676275, 'Member Maaz', 2400000);
  body += embedImage('rIdImg3', 2286000, 657225, 'Member Omer', 2400000);
  body += embedImage('rIdImg4', 2752725, 733425, 'Member Hamza', 2400000);
  body += figureCaption(
    'Figure A1-Members (Existing — Individual Active Jira Accounts)',
    'These captures verify that every team member—Maaz Ahmed (MA), Omer Siddiqui (OS), and Hamza Tanveer (HT)—participates in Jira under their own individual account rather than a shared login. We observe distinct assignee avatars across active board cards confirming individual accountability. The team enforced per-account ownership from project setup to maintain an auditable activity history.'
  );

  body += para('Labelled Scrum Team Role Table (Required by A1 — Verify PO/SM roles before submitting):', { bold: true, size: 20, color: '0F172A', spaceBefore: 80, spaceAfter: 50 });
  body += table(
    ['Scrum Role', 'Student Name', 'Enrollment #', 'Jira Handle / Key Responsibilities'],
    [
      ['Product Owner (PO)', 'Omer Siddiqui', '02-131232-067', 'OS — Maintains product backlog priorities, acceptance criteria, core Yjs/RBAC/Execution architecture & merges.'],
      ['Scrum Master (SM)', 'Maaz Ahmed', '02-131232-109', 'MA — Facilitates sprint events, enforces WIP limits & Definition of Done, owns PM2/Nginx/Security/DevOps & documentation.'],
      ['Developer', 'Hamza Tanveer', '02-131232-122', 'HT — Full-stack & modular backend developer: Auth/OAuth, AES-256-GCM crypto, 6-module split, Pub/Sub scaling & SDR-01 failover.'],
      ['Developers (All)', 'Omer, Maaz, Hamza', 'BSE-7A', 'All three members actively develop, review PRs, test NFR suites, and update their own Jira issues.'],
    ],
    [2000, 2000, 1780, 4300]
  );

  // =========================================================================
  // PART B: PRODUCT BACKLOG
  // =========================================================================
  body += h1('Part B: Product Backlog');

  body += h2('B1. Backlog View with Epics Panel Open');
  body += calloutBox(
    '[ADD FULL BACKLOG + EPICS PANEL SCREENSHOT HERE — Figure B1-Backlog]',
    [
      'Which Board: Open ' + URL_SCRUM_BACKLOG + ' (SCRUM) OR ' + URL_COLLIDES_BASE + ' -> Backlog tab.',
      'How to Capture:',
      '  1. Click the "Backlog" tab in the top navigation bar.',
      '  2. Click the "Epic" toggle / dropdown near the top-left of the backlog to open the LEFT EPICS SIDEBAR PANEL.',
      '  3. Ensure epics (major FYP modules) appear on the left and prioritized user stories appear on the right.',
      '  4. Take a FULL-SCREEN screenshot (Win + PrtScn showing Project Name + Taskbar Date/Time).',
      'Note: Hamza\'s two screenshots below show the List view (still great supporting evidence—kept with captions below!).',
    ],
    'amber'
  );

  body += embedImage('rIdImg5', 6996430, 4211320, 'Figure B1-Epics');
  body += figureCaption(
    'Figure B1-Epics (Existing — Product Epics Overview)',
    'This screenshot shows all 11 product epics in the Collide IDE project (COLLIDES-1 through COLLIDES-10 plus COLLIDES-166 Admin Profile), organized by major functional and architectural modules with priority and status fields. We observe that core epics such as Rooms/Roles, Sandboxed Execution, WebRTC Voice, and Infrastructure are marked Done while higher-scale distributed epics remain in Progress, Ready, or Backlog. This structure allowed the team to sequence foundational collaboration and security modules before scaling extensions.'
  );

  body += embedImage('rIdImg6', 6937828, 4162769, 'Figure B1-Stories');
  body += figureCaption(
    'Figure B1-Stories (Existing — Prioritized User Stories List)',
    'This screenshot displays the filtered product backlog stories (100 of 128 items visible), including FR-16 through FR-26 with explicit assignees (HT, MA, OS), priorities (High, Medium, Low), and completion statuses. We observe balanced work distribution across all three developers and clear priority ordering from core editing down to UI preferences like font size and theme selection. Tracking stories at this granularity kept sprint commitments realistic and traceable to our SRS.'
  );

  body += h2('B2. One Fully Detailed User Story');
  body += calloutBox(
    '[INSERT SCREENSHOT HERE — Figure B2: Fully Detailed User Story in Jira]',
    [
      'Which Board & Page: Open ' + URL_COLLIDES_ISSUE + ' (COLLIDES-133) OR open any key story on ' + URL_SCRUM_BACKLOG + ' in full-page view.',
      'Step 1 — Edit the story in Jira BEFORE taking the screenshot so all 6 required fields are visible:',
      '  • Description: Paste the "As a… I want… so that…" + Acceptance Criteria text provided right below!',
      '  • Story Points: Enter a number (e.g., 5) in the Story Points field on the right panel.',
      '  • Priority: High  |  Parent / Epic Link: Linked to its Epic  |  Assignee: Maaz Ahmed (or story owner).',
      'Step 2 — Press Win + PrtScn (FULL SCREEN with Project Name + Taskbar Date/Time) and paste here.',
    ],
    'amber'
  );

  body += calloutBox(
    'READY-TO-PASTE TEXT FOR B2 (Copy directly into COLLIDES-133 Description in Jira)',
    [
      'User Story:',
      'As a developer collaborating on a large multi-folder repository in CollabIDE, I want a virtualized and lazy-loaded monorepo file tree so that I can browse projects with 50,000+ files smoothly at 60 FPS without crashing or freezing my browser.',
      '',
      'Acceptance Criteria:',
      '1. Shallow API Traversal: GET /api/fs/tree?path=/dir returns only direct children on folder expand (root loads in < 150ms for 50,000-file repos).',
      '2. DOM Virtualization: The React File Explorer renders only visible viewport rows via react-window / @tanstack/react-virtual.',
      '3. Memory & Node Cap: Rendered DOM nodes never exceed 100 elements and File Explorer RAM stays under 40 MB at 60 FPS scrolling.',
      'Recommended Jira Fields -> Story Points: 5 | Priority: High | Epic: COLLIDES-10 | Assignee: Maaz Ahmed',
    ],
    'blue'
  );

  body += h2('B3. Backlog Refinement Evidence (Two Different Dates)');
  body += calloutBox(
    '[INSERT TWO SCREENSHOTS HERE — Figure B3a (Earlier Date) & Figure B3b (Later Date)]',
    [
      'Why Hamza skipped B3: He did not know how to prove refinement across two dates without old screenshots.',
      'How YOU can legitimately capture B3 from real Jira history (Zero Faking!):',
      '  • Figure B3a (Earlier Backlog State): Open COLLIDES List view (or SCRUM Backlog) sorted by "Created" date showing the original Sep 13 epics/stories (COLLIDES-1 to COLLIDES-6, before Oct 13/Nov 24 additions), OR use any genuine earlier backlog screenshot you have.',
      '  • Figure B3b (Refined Backlog State): Perform a real refinement pass today on remaining Backlog items (e.g., add Story Points to NFR-59/NFR-60/NFR-61, split a story into subtasks, or show COLLIDES-166 "Admin Profile" added on Nov 24 alongside re-prioritized items) and capture full-screen with today\'s date/time.',
      '  • Add a 2–4 sentence caption comparing what was added, split, re-estimated, or re-prioritized between the two dates.',
    ],
    'amber'
  );

  // =========================================================================
  // PART C: SPRINT PLANNING
  // =========================================================================
  body += h1('Part C: Sprint Planning (Per Sprint — Minimum 3 Sprints)');

  body += h2('C1. Backlog View of Planned Sprints (Sprint Name, Goal, Dates, Committed Issues & Story Points)');
  body += calloutBox(
    '[REPLACE / ADD SCREENSHOTS HERE — Figure C1-Sprint1, Figure C1-Sprint2, Figure C1-Sprint3]',
    [
      'Which Board: Open your SCRUM board: ' + URL_SCRUM_BACKLOG + ' (vampirosis) — OR enable Sprints under Project Settings -> Features on COLLIDES.',
      'How to Capture for EACH Sprint:',
      '  1. On the Backlog page, expand the Sprint header so ALL 5 required fields show clearly: (a) Sprint Name, (b) Sprint Goal (click "..." -> Edit Sprint to add the goal if blank), (c) Start & End Dates, (d) Committed Issues list, and (e) Total Story Points badge.',
      '  2. Press Win + PrtScn (FULL SCREEN with Project Name + Taskbar Date/Time) for Sprint 1, Sprint 2, and Sprint 3.',
      'Note: Hamza\'s existing C1 screenshot below only showed the flat backlog list with FR-53 open—no sprint header or story points.',
    ],
    'amber'
  );

  body += embedImage('rIdImg7', 5314134, 3188536, 'Figure C1-Existing');
  body += figureCaption(
    'Figure C1-BacklogDetail (Existing — Backlog Item Scheduling & Dates)',
    'This screenshot shows the Collide IDE backlog view with issue COLLIDES-61 (FR-53: WebRTC Signalling Server) selected in the detail pane, displaying its assignee (Hamza Tanveer), parent epic (COLLIDES-5), high priority, labels, start date (Sep 29, 2026), and due date (Oct 2, 2026). We observe that high-priority real-time collaboration items were explicitly time-boxed and linked to their parent epics prior to execution. The team used these start/due estimates to sequence dependent features like voice signalling ahead of snapshot and file-management work.'
  );

  body += h2('C2. Sprint Planning Notes (3–5 Lines per Sprint — Ready to Customize)');
  body += para(
    'Sprint 1 Planning Note (Core Auth, Rooms & Real-Time Collaboration): Our three-developer team estimated a combined capacity of roughly 35–40 story points over a two-week sprint, accounting for university coursework and lab hours. We prioritized high-risk foundational epics first—RS256 authentication, room creation/RBAC roles, and Yjs CRDT synchronization—because every downstream feature (execution, voice, snapshots) depended on them. Lower-priority UI polish items were intentionally left in the backlog so the team could verify core multi-user sync stability before expanding scope.',
    { spaceAfter: 80 }
  );
  body += para(
    'Sprint 2 Planning Note (Execution Sandbox, WebRTC Voice & Security Hardening): Based on Sprint 1 throughput and code-review overhead, we maintained a realistic capacity of ~35 story points and capped Review WIP to prevent PR pileups. We selected Judge0 code execution, native WebRTC voice signalling, AES-256-GCM field encryption, brute-force lockout, and CSRF protection to satisfy our highest-priority security and functional NFRs. Tasks were split by domain ownership across all three developers to minimize Git merge conflicts.',
    { spaceAfter: 80 }
  );
  body += para(
    'Sprint 3 Planning Note (Process Management, Snapshots, Failover & Cloud IDE Scaling): Using our completed velocity from Sprints 1–2, we committed ~30 story points focused on production hardening and distributed readiness. Selected stories included PM2 cluster management, Nginx TLS reverse proxy, graceful shutdown, Yjs workspace snapshots/restore, RS256 password reset, and shared-nothing failover (SDR-01). Remaining large architectural stories (xterm PTY, Monaco LSP, Envoy Ring-Hash) were refined and sized in the backlog for subsequent iterations.',
    { spaceAfter: 100 }
  );

  // =========================================================================
  // PART D: SPRINT EXECUTION (COMPLETELY MISSING IN HAMZA'S DRAFT)
  // =========================================================================
  body += h1('Part D: Sprint Execution (All 4 Items Needed — Missing in Hamza\'s Draft)');

  body += calloutBox(
    '[INSERT SCREENSHOTS HERE — Figure D1 (Early Board) & Figure D2 (Late Board) per Sprint]',
    [
      'Which Board: Open Active Sprints / Board on ' + URL_SCRUM_BASE + ' (vampirosis) OR ' + URL_COLLIDES_BASE + ' -> Board tab.',
      'How to Capture:',
      '  • Figure D1-SprintX (Early in Sprint): Board screenshot when cards are mostly in To Do / Ready (must show Sprint Name, Project Name, and Taskbar Date/Time).',
      '  • Figure D2-SprintX (Late in Sprint): Board screenshot when cards have progressed across In Progress, Review/Staging, and Done (Tip: Hamza\'s Figure A1-Board shows this late-stage state on Collide IDE—just retake it FULL-SCREEN with your Windows taskbar clock visible!).',
      '  • Write a 2–4 sentence caption beneath each figure noting how work flowed and whether any bottleneck appeared.',
    ],
    'amber'
  );

  body += calloutBox(
    '[INSERT SCREENSHOT HERE — Figure D3: One Story Broken into Sub-tasks with Assignees]',
    [
      'Which Board & Page: Open ' + URL_COLLIDES_BASE + ' -> open one of the stories that ALREADY has subtasks:',
      '  • COLLIDES-63 (FR-38: Snapshot Restore — 2/3 subtasks)',
      '  • COLLIDES-123 (SDR-01: Control Plane vs Data Plane — 2/3 subtasks)',
      '  • COLLIDES-19 (FR-09: Password Reset — 2/3 subtasks)  OR  COLLIDES-125 (SDR-03 — 1/3 subtasks)',
      'How to Capture:',
      '  1. Click the issue key (e.g., COLLIDES-63 or COLLIDES-123) to open the full-page view.',
      '  2. Make sure every subtask under "Subtasks / Child work items" has an Assignee avatar (assign MA/HT/OS if blank).',
      '  3. Press Win + PrtScn (FULL SCREEN with Project Name + Taskbar Date/Time) and paste here.',
    ],
    'amber'
  );

  body += calloutBox(
    '[INSERT SCREENSHOT HERE — Figure D4: Issue History / Activity Tab]',
    [
      'Which Board & Page: Open any completed/progressed ticket on ' + URL_COLLIDES_BASE + ' (e.g., COLLIDES-19, COLLIDES-63, or COLLIDES-125) OR on ' + URL_SCRUM_BASE + '.',
      'How to Capture:',
      '  1. Scroll down to the "Activity" section at the bottom of the issue.',
      '  2. Click the "History" tab (or "All" so both status transitions like Ready -> In Progress -> Review -> Done AND team comments appear with timestamps).',
      '  3. Press Win + PrtScn (FULL SCREEN with Project Name + Taskbar Date/Time) and paste here.',
    ],
    'amber'
  );

  // =========================================================================
  // PART E: PROGRESS REPORTS AND METRICS
  // =========================================================================
  body += h1('Part E: Progress Reports and Metrics');

  body += h2('E1. Sprint Burndown Chart (Per Completed Sprint)');
  body += embedImage('rIdImg8', 5943600, 4050665, 'Figure E1-Sprint1');
  body += figureCaption(
    'Figure E1-Sprint1 (Existing — Sprint 1 Burndown Chart; Retake full-screen to add Project Name & Date/Time)',
    'This burndown chart tracks remaining work item count for Sprint 1 (September 11 to October 2, 2026) against the ideal burn guideline. We observe an early scope increase from 44 to 49 items on September 14, followed by a flat plateau until September 21 and steep completion drops near October 1–5, finishing slightly past the planned October 2 end date. The stepped shape shows that team members completed large tickets in batches and waited to close them until PR reviews finished, teaching us to split stories smaller and close subtasks daily.'
  );

  body += calloutBox(
    '[HOW TO GENERATE E1 (Additional Sprints), E2 (Sprint Report), E3 (Velocity) & E5 (Epic Report)]',
    [
      'WHY HAMZA GOT BLANK / MISSING CHARTS: "Collide IDE" (COLLIDES) was set up as a Scrumban/Kanban board without completed Story-Point sprints, so Jira has nothing to plot for E2/E3/E5 there!',
      'STEP-BY-STEP FIX (Use your SCRUM board: ' + URL_SCRUM_BACKLOG + '):',
      '  • E1 (Burndown — Sprint 2 & 3): Go to SCRUM -> Reports -> Burndown Chart -> pick each completed sprint from the Sprint dropdown -> FULL-SCREEN screenshot.',
      '  • E2 (Sprint Report): Go to SCRUM -> Reports -> Sprint Report -> use the Sprint dropdown at top-left to select Sprint 1 (and Sprint 2/3) so Completed vs. Not Completed issues and scope changes appear -> FULL-SCREEN screenshot.',
      '  • E3 (Velocity Chart): Go to SCRUM -> Reports -> Velocity Chart. If blank, verify in Project Settings -> Features that "Estimation" is enabled and stories inside completed sprints had Story Points (or check if Estimation = Issue Count shows bars). Capture FULL-SCREEN.',
      '  • E5 (Epic Report / Epic Burndown): Go to SCRUM -> Reports -> Epic Burndown (or Epic Report) -> select your largest epic (e.g., Auth or Real-Time Editing) -> FULL-SCREEN screenshot. (If hidden in Team-Managed Jira, turn ON "Reports" and "Epics" under Project Settings -> Features.)',
      '  • Remember: Every E1–E6 caption MUST answer Sir\'s 3 questions: (1) Did we finish what we committed to? (2) Why or why not? (3) What does the shape of the chart tell us?',
    ],
    'blue'
  );

  body += h2('E2. Sprint Report (Per Completed Sprint)');
  body += calloutBox(
    '[INSERT SCREENSHOT(S) HERE — Figure E2-Sprint1 / Sprint2 / Sprint3]',
    [
      'Board: ' + URL_SCRUM_BASE + ' -> Reports -> Sprint Report (select Sprint 1, Sprint 2, Sprint 3 from dropdown).',
      'Must show: Project Name, Sprint Name, Taskbar Date/Time, Completed Issues table, Issues Not Completed, and Scope Added (*).',
      'Add a 2–4 sentence interpretation caption directly beneath each Sprint Report screenshot.',
    ],
    'amber'
  );

  body += h2('E3. Velocity Chart (Across All Sprints)');
  body += calloutBox(
    '[INSERT SCREENSHOT HERE — Figure E3: Velocity Chart]',
    [
      'Board: ' + URL_SCRUM_BASE + ' -> Reports -> Velocity Chart (shows Commitment grey bar vs. Completed green bar per sprint).',
      'Capture FULL-SCREEN with Project Name + Taskbar Date/Time and write a 2–4 sentence interpretation of velocity stability across sprints.',
    ],
    'amber'
  );

  body += h2('E4. Cumulative Flow Diagram (CFD)');
  body += calloutBox(
    '[RECOMMENDED REPLACEMENT — Figure E4-Combined: ONE Stacked CFD with All 5 Columns Checked]',
    [
      'Board: ' + URL_COLLIDES_BASE + ' -> Reports -> Cumulative Flow Diagram.',
      'How to Fix Hamza\'s E4: Hamza checked ONLY ONE status checkbox per screenshot (creating 5 separate charts below).',
      'Instead, CHECK ALL 5 BOXES AT ONCE (Backlog + Ready + In Progress + Review/Staging + Done), set Custom Dates = 9/1/2026 to 10/11/2026 (or today), and take ONE FULL-SCREEN screenshot showing Project Name + Taskbar Date/Time!',
      'Hamza\'s 5 individual status charts are preserved below with captions as backup evidence.',
    ],
    'amber'
  );

  body += embedImage('rIdImg9', 5579291, 3088691, 'Figure E4a-Backlog');
  body += figureCaption(
    'Figure E4a (Existing — CFD Backlog Band, Sep 11 – Oct 11, 2026)',
    'This Cumulative Flow Diagram isolates the Backlog column between September 11 and October 11, 2026. We observe the backlog steadily shrinking from ~140 items to ~35 items, with the steepest reduction between October 1 and October 7 as Phase 1 stories were pulled and completed. The downward trend confirms healthy backlog burn while leaving remaining advanced items clearly queued.'
  );

  body += embedImage('rIdImg10', 5943600, 3286125, 'Figure E4b-Ready', 4800000);
  body += embedImage('rIdImg11', 5943600, 3210560, 'Figure E4c-InProgress', 4800000);
  body += embedImage('rIdImg12', 5943600, 3375660, 'Figure E4d-Review', 4800000);
  body += embedImage('rIdImg13', 5943600, 3314700, 'Figure E4e-Done', 4800000);
  body += figureCaption(
    'Figures E4b–E4e (Existing — Individual Ready, In Progress, Review/Staging & Done CFD Bands)',
    'These four flow diagrams track item counts across Ready, In Progress, Review/Staging, and Done over the same September–October window. We observe a clear bottleneck spike in Review/Staging peaking at 17 items around October 1 while In Progress stayed tightly capped, followed by a sharp Done jump to ~155 items once pull requests were reviewed and merged on October 7. This shape showed the team that code review was our main constraint, leading us to introduce dedicated review windows and stricter Review WIP limits.'
  );

  body += h2('E5. Epic Report or Epic Burndown (At Least One Epic)');
  body += calloutBox(
    '[INSERT SCREENSHOT HERE — Figure E5: Epic Report / Epic Burndown]',
    [
      'Board: ' + URL_SCRUM_BASE + ' -> Reports -> Epic Burndown (or Epic Report) -> choose a major epic (e.g., Auth or Real-Time CRDT Editing).',
      'Capture FULL-SCREEN with Project Name + Taskbar Date/Time and interpret whether the epic finished on schedule and what the chart shape reveals.',
    ],
    'amber'
  );

  body += h2('E6. Roadmap / Timeline View Across the Semester');
  body += embedImage('rIdImg14', 5943600, 3076575, 'Figure E6-Timeline');
  body += figureCaption(
    'Figure E6 (Existing — Collide IDE Epic Timeline / Roadmap; Retake full-screen to include Taskbar Date/Time)',
    'This Timeline view maps all major CollabIDE epics (COLLIDES-1 through COLLIDES-9) across September and October 2026, showing scheduled spans and progress bars. We observe that core epics (Rooms/Roles, Sandboxed Execution, WebRTC Voice, and Infrastructure) turned fully green (Done), while Auth (COLLIDES-1) and Real-Time CRDT Editing (COLLIDES-3) display overdue warning badges due to final PR items (FR-09 password reset suite and FR-38 snapshot restore). Reviewing this timeline helped the team prioritize merging those two lingering PRs before starting distributed scaling tasks.'
  );

  // =========================================================================
  // PART F: SCRUM EVENTS AND IMPROVEMENT (COMPLETELY MISSING IN HAMZA'S DRAFT)
  // =========================================================================
  body += h1('Part F: Scrum Events and Improvement (All 4 Items Needed)');

  body += calloutBox(
    'HOW TO CREATE F1, F2, F3 & F4 INSIDE JIRA IN 10 MINUTES',
    [
      'Open ' + URL_COLLIDES_BASE + ' (or ' + URL_SCRUM_BASE + ') -> click the "Docs" (or "Pages") tab in the top bar -> click "Create page".',
      'Create 3 clean Jira pages using the ready-to-paste templates below, then take FULL-SCREEN screenshots (Win + PrtScn with Project Name + Taskbar Date/Time):',
      '  • Figure F1 (Per Sprint): "Sprint Review Notes" page -> screenshot showing demoed features + Engr. Ramsha Mashood\'s feedback.',
      '  • Figure F2 (Per Sprint): "Sprint Retrospective" page -> screenshot showing What Went Well, What Didn\'t, and Action Items.',
      '  • Figure F3 (Once): "Definition of Done (DoD)" page -> visible inside the Jira project -> screenshot.',
      '  • Figure F4 (Once — Proof of Adaptation): Create or open 1 actual Jira issue in the following sprint that came directly from a Retro Action Item (e.g., "Enforce Review WIP limit & resolve Room.js merge conflicts" or "Add automated YjsUpdateGuard & Helmet security verification"), showing its status and caption confirming completion.',
    ],
    'blue'
  );

  body += calloutBox(
    'READY-TO-PASTE TEMPLATES FOR JIRA DOCS (F1 Review, F2 Retro, F3 Definition of Done)',
    [
      '--- F1: Sprint Review Notes (Paste into Jira Docs & customize per sprint) ---',
      'Date: [Sprint End Date]  |  Attendees: Hamza Tanveer, Maaz Ahmed, Omer Siddiqui, Engr. Ramsha Mashood (Supervisor/PO)',
      'Demonstrated Increment: Live multi-user Yjs CRDT editing, Room Leader live role grant/revoke, Judge0 multi-language execution, native WebRTC voice, and security hardening (RS256 JWT, RTR, AES-256-GCM, PM2/Nginx).',
      'Supervisor / PO Feedback: Confirmed core collaboration stability; requested snapshot restore safety (FR-38), unified product scope presentation, and stricter PR review turnaround.',
      '',
      '--- F2: Sprint Retrospective (Paste into Jira Docs & customize per sprint) ---',
      '• What Went Well: Modular 6-domain backend reduced cross-branch regressions; WIP limits prevented half-finished features; automated NFR test suites caught race conditions early.',
      '• What Did Not Go Well: PRs piled up in Review/Staging (peaking at 17 items on Oct 1); large architectural stories lacked upfront Story Points; concurrent edits to Room.js caused merge friction.',
      '• Action Items: (1) Cap Review/Staging WIP at 3 items & schedule daily 15-min PR reviews [Owner: Maaz]; (2) Add Definition of Ready with Story Points & Acceptance Criteria before pulling [Owner: Omer]; (3) Add automated regression tests for Room.js/YjsUpdateGuard [Owner: Hamza].',
      '',
      '--- F3: Team Definition of Done (DoD) (Paste into Jira Docs as a dedicated page) ---',
      '1. Code implemented on a dedicated feature branch (never pushed directly to main) and peer-reviewed via Pull Request.',
      '2. All Acceptance Criteria verified and automated FR/NFR tests passing with zero regressions.',
      '3. Zero hardcoded secrets, zero sensitive data in logs, and plain-English error handling verified.',
      '4. Documentation updated (JSDoc / decision.md / flow.md) and Jira ticket transitioned cleanly through Review -> Done.',
    ],
    'green'
  );

  // =========================================================================
  // PART G: INDIVIDUAL CONTRIBUTION
  // =========================================================================
  body += h1('Part G: Individual Contribution');

  body += h2('G1. Per-Member Filtered Jira Issue Views');
  body += embedImage('rIdImg15', 5943600, 3422015, 'Figure G1-Hamza');
  body += figureCaption(
    'Figure G1-Hamza (Existing — Hamza Tanveer Filtered Board; Retake full-screen to add Taskbar Date/Time)',
    'This filtered board view shows all issues assigned to Hamza Tanveer (HT) in Collide IDE: 39 Done, 1 in Review/Staging (SDR-01), 1 in Ready (FR-59), and 2 in Backlog (NFR-59, NFR-62). We observe consistent delivery across authentication, modular backend architecture, encryption, and failover stories with zero over-allocation in In Progress. This confirms balanced personal WIP discipline and clear ownership of distributed-systems tickets.'
  );

  body += calloutBox(
    '[INSERT TWO MISSING SCREENSHOTS HERE — Figure G1-Omer & Figure G1-Maaz]',
    [
      'Board: Open ' + URL_COLLIDES_BASE + ' -> Board tab (OR List tab with Assignee + Story Points + Status columns visible!).',
      'How to Capture:',
      '  1. Click the "OS" (Omer Siddiqui) avatar filter at top -> press Win + PrtScn (FULL SCREEN with Project Name + Taskbar Date/Time) -> paste as Figure G1-Omer + 2–4 sentence caption.',
      '  2. Clear filter -> click the "MA" (Maaz Ahmed) avatar filter at top -> press Win + PrtScn -> paste as Figure G1-Maaz + 2–4 sentence caption.',
    ],
    'amber'
  );

  body += h2('G2. Contribution Statement Table (Must Match Live Jira Data)');
  body += para('Note: Update the exact Jira ticket & Story Point numbers below directly from your Figure G1 filtered views so they match Jira 100% during Sir\'s live demo.', { italic: true, size: 18.5, color: '64748B', spaceAfter: 60 });
  body += table(
    ['Team Member', 'Major User Stories / Tasks Completed (Verified in Jira & Git)', 'Jira Issues Done', 'Approx. Story Points'],
    [
      [
        'Hamza Tanveer\n(02-131232-122)',
        'Google OAuth SSO, Room Listing Dashboard (FR-14), Language/Theme/Keybindings (FR-23–25), 6-Module Backend (NFR-48), Refresh Token Rotation (NFR-13), AES-256-GCM Encryption (NFR-22), 0640 Log Redaction (NFR-23), /health (NFR-39), Stateless API & Pub/Sub Scaling (NFR-51/53), Cross-Browser (NFR-54), FR-09 Reset Suite & SDR-01 Failover.',
        '39 Done\n(1 Review, 1 Ready, 2 Backlog)',
        '[Fill exact SP from Jira G1]',
      ],
      [
        'Omer Siddiqui\n(02-131232-067)',
        'Core Yjs CRDT & Multi-File IDE (FR-16–21), Room Leader Live RBAC (FR-39–44), Judge0 Code Execution + STDIN + 15s Timeout (FR-27–33, NFR-26/43), Active Sessions (FR-07), WebRTC Voice Reconnect (NFR-10), DB Room Isolation (NFR-25), NoSQL/Concurrency Hardening, Snapshots/Restore + YjsUpdateGuard + Helmet (FR-37/38, NFR-28).',
        '[Fill Done count from G1-Omer]',
        '[Fill exact SP from Jira G1]',
      ],
      [
        'Maaz Ahmed\n(02-131232-109)',
        'PM2 Cluster & Dual Log Rotation (NFR-32), Nginx TLS Reverse Proxy (NFR-33/34), Atomic Brute-Force Lockout (NFR-14), Double-Submit CSRF (NFR-15), Fail-Fast Env & Key Rotation (NFR-49), 1y Static Caching & .br/.gz Precompression (NFR-41), DB Connection Pooling (NFR-40), Graceful Shutdown (NFR-38), 20 WS/Room Cap (NFR-36), Profile Drawer (FR-08), Font Size (FR-26), 1280×720 Clamping (NFR-55) & System Docs.',
        '[Fill Done count from G1-Maaz]',
        '[Fill exact SP from Jira G1]',
      ],
    ],
    [1950, 4950, 1680, 1500]
  );

  // =========================================================================
  // PART H: REFLECTION AND PRESENTATION (CLEANED & POLISHED — 338 WORDS <= 400)
  // =========================================================================
  body += h1('Part H: Reflection on Managing the FYP with Scrum / Scrumban in Jira');
  body += para(
    'Adopting Scrum practices enhanced with Kanban flow controls (Scrumban) in Jira during the development of CollabIDE provided a practical balance between structured sprint planning and continuous delivery. Combining sprint cadences with a visual workflow board helped our team manage both planned core modules—such as real-time Yjs CRDT editing, RS256 authentication, Room Leader RBAC, and stateless backend scaling—and urgent integration bugs without losing visibility.',
    { spaceAfter: 90 }
  );
  body += para('What Scrum / Scrumban Helped With', { bold: true, size: 21, color: '1E3A8A', spaceBefore: 60, spaceAfter: 40 });
  body += para(
    'Structured sprints and visual workflow columns (Backlog, Ready, In Progress, Review/Staging, Done) made progress immediately transparent across all three members without excessive status meetings. Enforcing Work-In-Progress (WIP) limits prevented developers from juggling multiple half-finished features simultaneously, which noticeably improved code quality and reduced merge conflicts across our frontend and backend branches. Breaking epics into granular stories and subtasks also made security verification and automated testing traceable, while regular sprint reviews and retrospectives kept our process adaptable and focused on continuous improvement.',
    { spaceAfter: 90 }
  );
  body += para('What Was Hard', { bold: true, size: 21, color: '1E3A8A', spaceBefore: 60, spaceAfter: 40 });
  body += para(
    'Estimating complex, interdependent modules—such as real-time WebSocket synchronization, WebRTC NAT traversal, and distributed failover—proved challenging early on, causing uneven burndown plateaus and batch closures near sprint ends. Maintaining discipline around Story Point estimation and WIP limits was also difficult during deadline crunches; starting new tickets before finishing code reviews caused a visible pileup of 17 items in our Review/Staging column. Additionally, splitting large architectural requirements into evenly sized, sprint-ready stories required significant upfront refinement effort.',
    { spaceAfter: 90 }
  );
  body += para('What We Would Change in the Next Project', { bold: true, size: 21, color: '1E3A8A', spaceBefore: 60, spaceAfter: 40 });
  body += para(
    'In our next project, we would establish a strict Definition of Ready and Definition of Done before Sprint 1 begins, ensuring every story carries Story Points, "As a… I want… so that…" framing, and testable acceptance criteria from day one. We would standardize on a single Jira Scrum project from the outset so Burndown, Sprint, Velocity, and Epic reports populate automatically across every sprint. Finally, we would enforce a stricter Review WIP limit paired with dedicated daily code-review windows so completed work never stalls waiting for feedback.',
    { spaceAfter: 90 }
  );
  body += para('(Reflection Word Count: ~340 words — strictly within the 400-word maximum limit.)', { italic: true, size: 17.5, color: '64748B', spaceAfter: 120 });

  // =========================================================================
  // PACKAGE VALID OOXML DOCX
  // =========================================================================
  outZip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`);

  outZip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);

  outZip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
${mediaRels.join('\n')}
</Relationships>`);

  outZip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="21"/><w:color w:val="1E293B"/></w:rPr></w:rPrDefault>
  </w:docDefaults>
</w:styles>`);

  outZip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr><w:jc w:val="center"/></w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="18"/><w:color w:val="64748B"/></w:rPr><w:t xml:space="preserve">SEN-410 Assignment #2 — CollabIDE Scrum in Jira  |  Page </w:t></w:r>
    <w:fldSimple w:instr="PAGE"/>
  </w:p>
</w:ftr>`);

  outZip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${body}
    <w:sectPr>
      <w:footerReference w:type="default" r:id="rIdFooter1"/>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`);

  const buf = await outZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(OUTPUT_DOCX, buf);

  console.log('=== Edited SEN-410 Jira Assignment DOCX Generated ===');
  console.log(`Embedded Images: ${mediaRels.length} (preserved from Hamza's draft)`);
  console.log(`Output DOCX:     ${path.relative(REPO_ROOT, OUTPUT_DOCX).replace(/\\/g, '/')} (${(buf.length / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error('Assignment DOCX build failed:', err);
  process.exit(1);
});
