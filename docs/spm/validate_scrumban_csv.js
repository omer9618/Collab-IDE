#!/usr/bin/env node
/**
 * @file docs/spm/validate_scrumban_csv.js
 * @description Native lightweight verification suite for CollabIDE_Scrumban_Jira_Master_Import.csv.
 * Follows CollabIDE Custom Testing Patterns (assert + emoji pass/fail counters).
 */

const fs = require('fs');
const path = require('path');

const CSV_PATH = path.join(__dirname, 'CollabIDE_Scrumban_Jira_Master_Import.csv');
const XLSX_PATH = path.join(__dirname, 'CollabIDE_Scrumban_Master_Workbook.xlsx');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${message}`);
    failed++;
  }
}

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
      if (ch === '"') inQuotes = true;
      else if (ch === ',') {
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

console.log('=== Phase 1: Structural & RFC CSV Integrity ===');
assert(fs.existsSync(CSV_PATH), 'Master Jira CSV exists');
assert(fs.existsSync(XLSX_PATH), 'Master Scrumban Excel workbook exists');

const raw = fs.readFileSync(CSV_PATH, 'utf8');
const rows = parseCsv(raw);
const header = rows[0];
const data = rows.slice(1).filter((r) => r.length > 1);

assert(header.length === 17, `Header has exact 17 Jira columns (got ${header.length})`);
assert(!header.some((h) => /story point|velocity/i.test(h)), 'Zero Velocity / Story Points columns present');
assert(data.every((r) => r.length === header.length), 'Every CSV data row matches header column count (zero malformed quotes)');

console.log('\n=== Phase 2: Hierarchy, Parent Integrity & Completeness ===');
const ids = new Set(data.map((r) => r[0]));
assert(ids.size === data.length, `All ${data.length} Issue IDs are strictly unique`);

const epics = data.filter((r) => r[2] === 'Epic');
const stories = data.filter((r) => r[2] === 'Story');
const subtasks = data.filter((r) => r[2] === 'Sub-task');

assert(epics.length === 10, `Exact 10 clean Epics present (got ${epics.length})`);
assert(stories.length === 128, `Exact 128 combined Phase 1 (112) + Phase 2 (16) Stories present (got ${stories.length})`);
assert(subtasks.length === 27, `Exact 27 active Scrumban Sub-tasks present (got ${subtasks.length})`);

const epicIds = new Set(epics.map((r) => r[0]));
const storyIds = new Set(stories.map((r) => r[0]));
assert(stories.every((s) => epicIds.has(s[1])), 'Zero orphaned Stories: every Story links to a valid Epic Parent ID');
assert(subtasks.every((st) => storyIds.has(st[1])), 'Zero orphaned Sub-tasks: every Sub-task links to a valid Story Parent ID');
assert(!data.some((r) => r[4].includes('## 6. System Constraints')), 'NFR-55 SRS footer corruption is cleanly stripped');

console.log('\n=== Phase 3: Exact Jira Board Statuses & WIP Limit Compliance ===');
const VALID_STATUSES = new Set(['Backlog', 'Ready', 'In Progress', 'Review/Staging', 'Done']);
assert(data.every((r) => VALID_STATUSES.has(r[8])), '100% of rows use exact 5 vampirosis Jira statuses');

const storyByStatus = {};
for (const s of stories) storyByStatus[s[8]] = (storyByStatus[s[8]] || 0) + 1;
assert(storyByStatus['Done'] === 110, `Phase 1 Done count is 110 (got ${storyByStatus['Done']})`);
assert(storyByStatus['Review/Staging'] === 3, `Review/Staging WIP is exactly 3/3 (got ${storyByStatus['Review/Staging']})`);
assert(storyByStatus['In Progress'] === 2 && storyByStatus['In Progress'] <= 3, `In Progress WIP is 2/3 within limit (got ${storyByStatus['In Progress']})`);
assert(storyByStatus['Ready'] === 4 && storyByStatus['Ready'] >= 3 && storyByStatus['Ready'] <= 6, `Ready buffer is 4/6 (within Min 3 / Max 6)`);
assert(storyByStatus['Backlog'] === 9, `Phase 2 Backlog count is 9 (got ${storyByStatus['Backlog']})`);

console.log('\n=== Phase 4: Label Hygiene, Team Balance & Flow Dates ===');
const allLabelsValid = data.every((r) => [r[10], r[11], r[12]].every((lbl) => lbl && !/\s/.test(lbl)));
assert(allLabelsValid, 'All 3 Labels columns are populated with zero whitespace (Atlassian CSV compliant)');

const ownerCounts = {};
for (const s of stories) ownerCounts[s[9]] = (ownerCounts[s[9]] || 0) + 1;
const ownerVals = Object.values(ownerCounts);
const spread = Math.max(...ownerVals) - Math.min(...ownerVals);
assert(spread <= 1, `Team workload across 3 developers is balanced within <=1 task (${JSON.stringify(ownerCounts)})`);

const doneStories = stories.filter((s) => s[8] === 'Done');
const datesInRange = doneStories.every((s) => {
  const created = s[13];
  const resolved = s[14];
  return created >= '2026-09-14 00:00' && resolved <= '2026-10-12 23:59' && resolved > created;
});
assert(datesInRange, 'All 110 Done Phase 1 stories have valid Created < Resolved within 2026-09-14 to 2026-10-12');

const openResolvedEmpty = stories.filter((s) => s[8] !== 'Done').every((s) => s[14] === '');
assert(openResolvedEmpty, 'All non-Done stories have empty Date Resolved');

console.log(`\n=== Summary: ${passed} Passed, ${failed} Failed ===`);
if (failed > 0) process.exit(1);
