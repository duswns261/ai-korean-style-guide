// Claude Code PostToolUse hook. .md 파일을 쓴 뒤 문체 검사기를 돌린다.
//
//   settings.json 의 hooks.PostToolUse 에서 matcher "Write|Edit" 로 부른다.
//   stdin 으로 hook 입력 JSON 을 받고, stdout 으로 hook 출력 JSON 을 낸다.
//
// jq 를 쓰지 않는다. Windows 에 jq 가 없는 경우가 있어 node 가 직접 읽는다.
// 글을 막지 않는다. 걸린 것을 알리기만 한다 (continue 를 false 로 두지 않는다).
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const CHECKER = path.join(__dirname, 'check_style.js');
const RULES = path.join(__dirname, '..', 'AGENTS.md');

// 검사하지 않는 자리 : 남의 저장소에 들어온 문서, 패키지가 가져온 문서
const SKIP = [/node_modules/, /[\\/]\.git[\\/]/, /CHANGELOG/i, /LICENSE/i];

// 측정 : 문서를 쓸 때마다 한 줄 남긴다. 통과한 것도 남겨야 분모가 생긴다.
// 실패해도 훅을 멈추지 않는다. 측정이 글쓰기를 막으면 안 된다.
const LOG_DIR = path.join(__dirname, '..', '측정', '일일');

function rulesetVersion() {
  try {
    const head = fs.readFileSync(path.join(__dirname, '..', '.git', 'HEAD'), 'utf8').trim();
    const m = head.match(/^ref: (.+)$/);
    const p = m
      ? path.join(__dirname, '..', '.git', m[1])
      : null;
    return (p ? fs.readFileSync(p, 'utf8').trim() : head).slice(0, 7);
  } catch { return '?'; }
}

function record(file, hits, rules, sessionId) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    let chars = 0;
    try { chars = fs.readFileSync(file, 'utf8').length; } catch {}
    const row = {
      때: now.toISOString().slice(0, 16),
      세션: String(sessionId || '?').slice(0, 8),
      파일: path.basename(file),
      걸린수: hits,
      규칙: rules,
      규칙판: rulesetVersion(),
      글자수: chars,
    };
    fs.appendFileSync(path.join(LOG_DIR, day + '.jsonl'), JSON.stringify(row) + '\n', 'utf8');
  } catch { /* 측정 실패는 조용히 넘긴다 */ }
}

// 걸린 것의 규칙 이름을 뽑는다
function rulesOf(out) {
  const names = new Set();
  for (const m of out.matchAll(/^\s+\d+행\s+.+?\s{2}(.+?)$/gm)) names.add(m[1].trim());
  for (const m of out.matchAll(/^\s+0행\s+.+?\s{2}(.+?)\s+-\s/gm)) names.add(m[1].trim());
  // 수치가 붙은 이름은 수치를 떼어낸다. 집계할 때 같은 규칙으로 묶이게 한다
  const clean = [...names]
    .map(x => x.split(" - ")[0].trim())
    .filter(Boolean);
  return [...new Set(clean)].slice(0, 8);
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { raw += d; });
process.stdin.on('end', () => {
  let file, sessionId;
  try {
    const input = JSON.parse(raw);
    file = (input.tool_response && input.tool_response.filePath) ||
           (input.tool_input && input.tool_input.file_path);
    sessionId = input.session_id;
  } catch { process.exit(0); }                       // 입력을 못 읽으면 가만히 있는다

  if (!file || !/\.md$/i.test(file)) process.exit(0);
  if (SKIP.some(re => re.test(file))) process.exit(0);

  let out = '';
  try {
    execFileSync(process.execPath, [CHECKER, file], { encoding: 'utf8' });
    record(file, 0, [], sessionId);                  // 통과도 남긴다. 분모가 된다
    process.exit(0);
  } catch (e) {
    if (e.status !== 1) process.exit(0);              // 2 = 검사를 하지 못함. 조용히 넘긴다
    out = String(e.stdout || '').trim();
  }

  const n = (out.match(/걸린 곳 (\d+)군데/) || [])[1] || '?';
  record(file, Number(n) || 0, rulesOf(out), sessionId);
  console.log(JSON.stringify({
    systemMessage: '문체 검사 : ' + path.basename(file) + ' 에 ' + n + '군데',
    suppressOutput: true,
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext:
        '문체 검사기가 방금 쓴 문서에서 걸린 것을 찾았습니다. 규칙은 ' + RULES + ' 에 있습니다.\n' +
        '고칠 수 있는 것은 고치고, 일부러 그렇게 쓴 것이면 그 까닭을 작성자에게 말하십시오.\n\n' + out,
    },
  }));
});
