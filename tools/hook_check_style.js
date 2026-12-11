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

const CHECKER = path.join(__dirname, 'check_style.js');
const RULES = path.join(__dirname, '..', 'AGENTS.md');

// 검사하지 않는 자리 : 남의 저장소에 들어온 문서, 패키지가 가져온 문서
const SKIP = [/node_modules/, /[\\/]\.git[\\/]/, /CHANGELOG/i, /LICENSE/i];

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { raw += d; });
process.stdin.on('end', () => {
  let file;
  try {
    const input = JSON.parse(raw);
    file = (input.tool_response && input.tool_response.filePath) ||
           (input.tool_input && input.tool_input.file_path);
  } catch { process.exit(0); }                       // 입력을 못 읽으면 가만히 있는다

  if (!file || !/\.md$/i.test(file)) process.exit(0);
  if (SKIP.some(re => re.test(file))) process.exit(0);

  let out = '';
  try {
    execFileSync(process.execPath, [CHECKER, file], { encoding: 'utf8' });
    process.exit(0);                                 // 걸린 것 없음
  } catch (e) {
    if (e.status !== 1) process.exit(0);              // 2 = 검사를 하지 못함. 조용히 넘긴다
    out = String(e.stdout || '').trim();
  }

  const n = (out.match(/걸린 곳 (\d+)군데/) || [])[1] || '?';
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
