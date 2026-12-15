#!/usr/bin/env node
// 측정/일일/*.jsonl 을 읽어 주간과 월간 요약을 만든다.
//
//   node tools/collect.js --주간 2026-W51
//   node tools/collect.js --월간 2026-12
//   node tools/collect.js --주간            이번 주
//   node tools/collect.js --월간 --미리보기  파일을 쓰지 않고 화면에만
//
// 규칙판(git SHA)이 바뀐 구간은 나누어 적는다. 한 줄로 합치면 규칙이 강해진 것인지
// 글이 나빠진 것인지 구분되지 않는다.
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DAY_DIR = path.join(ROOT, '측정', '일일');
const WEEK_DIR = path.join(ROOT, '측정', '주간');
const MONTH_DIR = path.join(ROOT, '측정', '월간');
const NOTE_DIR = path.join(ROOT, '측정', '지적');
const STAMP = path.join(ROOT, '측정', '마지막집계.txt');

// ── 날짜 ───────────────────────────────────────────────────────────

// ISO 주 번호. 목요일이 든 주가 그 해의 주다
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const n = Math.ceil(((t - y0) / 86400000 + 1) / 7);
  return t.getUTCFullYear() + '-W' + String(n).padStart(2, '0');
}

// 그 주에 드는 날짜 목록 (월~일)
function daysOfWeek(tag) {
  const m = tag.match(/^(\d{4})-W(\d{2})$/);
  if (!m) return null;
  const [, y, w] = m;
  const jan4 = new Date(Date.UTC(+y, 0, 4));
  const mon = new Date(jan4);
  mon.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() || 7) - 1) + (+w - 1) * 7);
  const out = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon);
    d.setUTCDate(mon.getUTCDate() + i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

const fmt = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');

// ── 읽기 ───────────────────────────────────────────────────────────

function readRows(dayList) {
  const rows = [];
  if (!fs.existsSync(DAY_DIR)) return rows;
  for (const name of fs.readdirSync(DAY_DIR).filter(f => f.endsWith('.jsonl'))) {
    const day = name.replace(/\.jsonl$/, '');
    if (dayList && !dayList.includes(day)) continue;
    for (const line of fs.readFileSync(path.join(DAY_DIR, name), 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        r.날 = day;
        rows.push(r);
      } catch { /* 깨진 줄은 넘긴다 */ }
    }
  }
  return rows;
}

// 그 기간에 세션이 적은 지적 기록을 센다
function readNotes(dayList) {
  const out = [];
  if (!fs.existsSync(NOTE_DIR)) return out;
  for (const name of fs.readdirSync(NOTE_DIR).filter(f => f.endsWith('.md') && f !== '서식.md')) {
    const text = fs.readFileSync(path.join(NOTE_DIR, name), 'utf8');
    for (const block of text.split(/^---$/m)) {
      const day = (block.match(/^\s*때\s+(\d{4}-\d{2}-\d{2})/m) || [])[1];
      if (!day) continue;
      if (dayList && !dayList.includes(day)) continue;
      out.push({
        날: day,
        세션: (block.match(/^\s*세션\s+(.+)$/m) || [])[1] || '?',
        지적: (block.match(/^\s*지적\s+(.+)$/m) || [])[1] || '?',
        종류: (block.match(/^\s*종류\s+(.+)$/m) || [])[1] || '?',
        자리: (block.match(/^\s*자리\s+(.+)$/m) || [])[1] || '?',
      });
    }
  }
  return out;
}

// ── 집계 ───────────────────────────────────────────────────────────

function summarize(rows) {
  const docs = rows.length;
  const bad = rows.filter(r => (r.걸린수 || 0) > 0).length;
  const hits = rows.reduce((a, r) => a + (r.걸린수 || 0), 0);
  const chars = rows.reduce((a, r) => a + (r.글자수 || 0), 0);
  return {
    문서수: docs,
    걸린문서: bad,
    걸린비율: docs ? (bad / docs) * 100 : NaN,
    걸린수: hits,
    글자수: chars,
    만자당: chars ? hits / (chars / 10000) : NaN,
  };
}

function groupBy(rows, key) {
  const m = new Map();
  for (const r of rows) {
    const k = r[key] || '?';
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return m;
}

function ruleCounts(rows) {
  const m = new Map();
  for (const r of rows) for (const x of (r.규칙 || [])) m.set(x, (m.get(x) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

// ── 쓰기 ───────────────────────────────────────────────────────────

function table(head, body) {
  const lines = ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|'];
  for (const row of body) lines.push('| ' + row.join(' | ') + ' |');
  return lines.join('\n');
}

function report(tag, rows, notes, kind) {
  const all = summarize(rows);
  const L = [];

  L.push('# ' + kind + ' 집계 ' + tag);
  L.push('');
  L.push('`tools/collect.js` 가 `측정/일일/*.jsonl` 에서 만들었습니다.');
  L.push('집계 시각 ' + new Date().toISOString().slice(0, 16) + ' (작성자 PC 시계)');
  L.push('');

  if (!rows.length) {
    L.push('이 기간에 쌓인 기록이 없습니다. 문서를 쓰지 않았거나 훅이 걸려 있지 않습니다.');
    L.push('');
    L.push('```');
    L.push('node tools/install.js --check    훅이 걸렸는지 확인합니다');
    L.push('```');
    return L.join('\n') + '\n';
  }

  L.push('## 1. 문서');
  L.push('');
  L.push(table(['항목', '값'], [
    ['쓴 문서', all.문서수 + '건'],
    ['걸린 문서', all.걸린문서 + '건'],
    ['걸린 비율', fmt(all.걸린비율) + '%'],
    ['걸린 수 합', all.걸린수 + '개'],
    ['쓴 글자', (all.글자수 / 10000).toFixed(1) + '만 자'],
    ['만 자당 걸린 수', fmt(all.만자당)],
  ]));
  L.push('');

  // 규칙판이 둘 이상이면 나누어 적는다
  const byVer = groupBy(rows, '규칙판');
  if (byVer.size > 1) {
    L.push('## 2. 규칙판별');
    L.push('');
    L.push('**규칙이 바뀐 구간은 합치지 않습니다.** 규칙이 강해지면 같은 글도 더 걸립니다.');
    L.push('');
    const body = [...byVer.entries()]
      .sort((a, b) => a[1][0].때.localeCompare(b[1][0].때))
      .map(([ver, rs]) => {
        const s = summarize(rs);
        return ['`' + ver + '`', s.문서수 + '건', fmt(s.걸린비율) + '%', fmt(s.만자당)];
      });
    L.push(table(['규칙판', '문서', '걸린 비율', '만 자당'], body));
    L.push('');
  }

  const rules = ruleCounts(rows);
  if (rules.length) {
    L.push('## ' + (byVer.size > 1 ? '3' : '2') + '. 규칙별 빈도');
    L.push('');
    L.push(table(['규칙', '걸린 문서'], rules.map(([k, v]) => [k, v + '건'])));
    L.push('');
  }

  const bySession = groupBy(rows, '세션');
  if (bySession.size > 1) {
    L.push('## ' + (byVer.size > 1 ? '4' : '3') + '. 세션별');
    L.push('');
    const body = [...bySession.entries()].map(([k, rs]) => {
      const s = summarize(rs);
      return ['`' + k + '`', s.문서수 + '건', fmt(s.걸린비율) + '%', fmt(s.만자당)];
    });
    L.push(table(['세션', '문서', '걸린 비율', '만 자당'], body));
    L.push('');
  }

  // 대화 지적은 세션이 적은 것이라 따로 둔다
  L.push('## 대화 지적');
  L.push('');
  if (!notes.length) {
    L.push('적힌 지적이 없습니다. **지적이 없었다는 뜻은 아닙니다** - 세션이 적지 않으면 빠집니다.');
    L.push('서식은 `측정/지적/서식.md` 에 있습니다.');
  } else {
    L.push('세션이 적은 것이라 **실제보다 적게 나옵니다.** 문서 수치와 합치지 않습니다.');
    L.push('');
    L.push(table(['때', '지적', '종류', '자리'],
      notes.map(n => [n.날, n.지적, n.종류, n.자리])));
    L.push('');
    const byPlace = groupBy(notes, '자리');
    L.push('모두 ' + notes.length + '건입니다 (' +
      [...byPlace.entries()].map(([k, v]) => k + ' ' + v.length).join(', ') + ').');
  }
  L.push('');

  L.push('## 읽을 때');
  L.push('');
  L.push('- 규칙이 늘어난 구간은 수치가 올라갑니다. 규칙판으로 구간을 나눕니다');
  L.push('- 대화 지적은 세션이 적은 것이라 빠진 것이 있습니다');
  L.push('- 문서 수가 적은 기간은 비율이 널뜁니다. 분모가 ' + all.문서수 + '건입니다');

  return L.join('\n') + '\n';
}

// ── 실행 ───────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const dry = argv.includes('--미리보기') || argv.includes('--dry');
const wantWeek = argv.includes('--주간');
const wantMonth = argv.includes('--월간');
const tagArg = argv.find(a => /^\d{4}-(W\d{2}|\d{2})$/.test(a));

if (!wantWeek && !wantMonth) {
  console.error('쓰는 법 : node tools/collect.js --주간 [2026-W51] | --월간 [2026-12] [--미리보기]');
  process.exit(2);
}

const now = new Date();
let tag, days, kind, outDir;

if (wantWeek) {
  tag = tagArg && tagArg.includes('W') ? tagArg : isoWeek(now);
  days = daysOfWeek(tag);
  if (!days) { console.error('주 표기가 틀렸습니다 : ' + tag); process.exit(2); }
  kind = '주간';
  outDir = WEEK_DIR;
} else {
  tag = tagArg && !tagArg.includes('W') ? tagArg : now.toISOString().slice(0, 7);
  days = null;                                   // 월은 접두사로 거른다
  kind = '월간';
  outDir = MONTH_DIR;
}

let rows = readRows(days);
let notes = readNotes(days);
if (wantMonth) {
  rows = rows.filter(r => r.날.startsWith(tag));
  notes = notes.filter(n => n.날.startsWith(tag));
}

const text = report(tag, rows, notes, kind);

if (dry) {
  console.log(text);
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, tag + '.md');
fs.writeFileSync(out, text, 'utf8');
if (wantWeek) fs.writeFileSync(STAMP, tag + '\n', 'utf8');

const s = summarize(rows);
console.log('  ' + path.relative(ROOT, out));
console.log('  문서 ' + s.문서수 + '건 · 걸린 비율 ' + fmt(s.걸린비율) + '% · 대화 지적 ' + notes.length + '건');
