#!/usr/bin/env node
// Claude Code SessionStart hook. 주간 집계가 밀렸으면 그 세션에 알린다.
//
//   settings.json 의 hooks.SessionStart 에서 부른다.
//   금요일에 세션이 돌고 있다는 보장이 없어, 금~일에 켠 세션에 알리는 방식으로 둔다.
//
// 아무것도 막지 않는다. 알리기만 한다.
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const STAMP = path.join(ROOT, '측정', '마지막집계.txt');
const DAY_DIR = path.join(ROOT, '측정', '일일');

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const n = Math.ceil(((t - y0) / 86400000 + 1) / 7);
  return t.getUTCFullYear() + '-W' + String(n).padStart(2, '0');
}

const Q = String.fromCharCode(39);              // 작은따옴표. 한국어 관례다

function quiet() { process.exit(0); }

// stdin 은 읽고 버린다. 이 훅은 입력이 필요 없다
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { raw += d; });
process.stdin.on('end', () => {
  const now = new Date();
  const dow = now.getDay();                       // 0 일 · 5 금 · 6 토
  if (dow !== 5 && dow !== 6 && dow !== 0) quiet();

  const week = isoWeek(now);

  let last = '';
  try { last = fs.readFileSync(STAMP, 'utf8').trim(); } catch { /* 처음이면 없다 */ }
  if (last === week) quiet();                     // 이번 주는 이미 돌았다

  // 쌓인 기록이 없으면 알릴 것이 없다
  let rows = 0;
  try {
    for (const name of fs.readdirSync(DAY_DIR).filter(f => f.endsWith('.jsonl'))) {
      rows += fs.readFileSync(path.join(DAY_DIR, name), 'utf8')
        .split(/\r?\n/).filter(l => l.trim()).length;
    }
  } catch { quiet(); }
  if (!rows) quiet();

  const msg = [
    '문체 측정 : ' + week + ' 주간 집계가 아직 없습니다.',
    last ? '마지막 집계는 ' + last + ' 입니다.' : '집계를 한 번도 돌리지 않았습니다.',
    '',
    '이 세션이 돌립니다. 작성자가 따로 부르지 않아도 됩니다.',
    '',
    '  node ' + path.join(ROOT, 'tools', 'collect.js') + ' --주간',
    '',
    '돌리기 전에 이번 주 대화 지적을 ' + path.join(ROOT, '측정', '지적') + ' 에 적었는지 봅니다.',
    '적지 않으면 집계에 ' + Q + '적힌 지적이 없습니다' + Q + ' 로 나오고, 그 기록은 영영 빠집니다.',
    '서식은 측정/지적/서식.md 에 있습니다.',
  ].join('\n');

  console.log(JSON.stringify({
    systemMessage: '문체 측정 : ' + week + ' 주간 집계가 밀렸습니다',
    suppressOutput: true,
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext: msg,
    },
  }));
  process.exit(0);
});
