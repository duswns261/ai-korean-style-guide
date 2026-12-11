// 이 저장소를 Claude Code 에 걸어 둔다. Windows · macOS · Linux 에서 같이 돈다.
//
//   node tools/install.js            걸기
//   node tools/install.js --remove   떼기
//   node tools/install.js --check    지금 어떻게 걸려 있나 보기
//
// 하는 일은 하나다. ~/.claude/settings.json 의 PostToolUse hook 에
// 이 저장소의 hook_check_style.js 를 절대 경로로 적는다. 경로는 저장소 위치에서 구하므로
// PC 마다 다른 자리에 두어도 맞는다.
//
// 돌아오는 값 : 0 = 되었음 · 1 = 되지 않음
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const MATCHER = 'Write|Edit';
const HOOK = path.resolve(__dirname, 'hook_check_style.js');
const RULES = path.resolve(__dirname, '..', 'AGENTS.md');

// Claude Code 는 CLAUDE_CONFIG_DIR 이 있으면 그 자리를 쓴다
const CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const SETTINGS = path.join(CONFIG_DIR, 'settings.json');

const mode = process.argv[2] || '--install';
const command = 'node "' + HOOK.split(path.sep).join('/') + '"';

function die(msg) { console.error('실패 : ' + msg); process.exit(1); }

if (!fs.existsSync(HOOK)) die(HOOK + ' 가 없습니다. 저장소가 온전한지 확인하십시오.');
if (!fs.existsSync(RULES)) die(RULES + ' 가 없습니다.');

// ── 설정 파일 읽기 ──
let settings = {};
if (fs.existsSync(SETTINGS)) {
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
  } catch (e) {
    die(SETTINGS + ' 가 올바른 JSON 이 아닙니다. 먼저 고쳐 주십시오.\n       ' + e.message);
  }
} else if (mode === '--install') {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  console.log('  설정 파일이 없어 새로 만듭니다 : ' + SETTINGS);
}

const list = (settings.hooks && settings.hooks.PostToolUse) || [];
const at = list.findIndex(h => h.matcher === MATCHER);
const mine = at >= 0 && (list[at].hooks || []).some(
  h => typeof h.command === 'string' && h.command.includes('hook_check_style'));

// ── 보기 ──
if (mode === '--check') {
  console.log('  설정 파일   ' + SETTINGS + (fs.existsSync(SETTINGS) ? '' : '  (없음)'));
  console.log('  훅 스크립트 ' + HOOK);
  console.log('  규칙 파일   ' + RULES);
  console.log('');
  if (mine) {
    console.log('  걸려 있습니다.');
    for (const h of list[at].hooks) console.log('    ' + h.command);
  } else if (at >= 0) {
    console.log('  같은 matcher 에 다른 훅이 걸려 있습니다. --install 하면 그 옆에 더합니다.');
    for (const h of list[at].hooks) console.log('    ' + h.command);
  } else {
    console.log('  걸려 있지 않습니다. node tools/install.js 로 겁니다.');
  }
  process.exit(0);
}

// 고치기 전에 복사본을 둔다
if (fs.existsSync(SETTINGS)) {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const bak = SETTINGS + '.bak_' + stamp;
  if (!fs.existsSync(bak)) {
    fs.copyFileSync(SETTINGS, bak);
    console.log('  복사본 ' + path.basename(bak));
  }
}

// ── 떼기 ──
if (mode === '--remove') {
  if (!mine) { console.log('  걸려 있지 않습니다. 할 일이 없습니다.'); process.exit(0); }
  list[at].hooks = list[at].hooks.filter(
    h => !(typeof h.command === 'string' && h.command.includes('hook_check_style')));
  if (!list[at].hooks.length) list.splice(at, 1);
  if (!list.length) delete settings.hooks.PostToolUse;
  if (settings.hooks && !Object.keys(settings.hooks).length) delete settings.hooks;
  fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n');
  console.log('  떼었습니다.');
  process.exit(0);
}

// ── 걸기 ──
const entry = { type: 'command', command, timeout: 20, statusMessage: '문체 검사' };
settings.hooks = settings.hooks || {};
settings.hooks.PostToolUse = settings.hooks.PostToolUse || [];
const post = settings.hooks.PostToolUse;
const i = post.findIndex(h => h.matcher === MATCHER);

if (i < 0) {
  post.push({ matcher: MATCHER, hooks: [entry] });
  console.log('  새로 걸었습니다.');
} else {
  post[i].hooks = post[i].hooks || [];
  const j = post[i].hooks.findIndex(
    h => typeof h.command === 'string' && h.command.includes('hook_check_style'));
  if (j >= 0) { post[i].hooks[j] = entry; console.log('  경로를 이 저장소 자리로 맞췄습니다.'); }
  else { post[i].hooks.push(entry); console.log('  이미 있던 훅 옆에 더했습니다.'); }
}

fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n');

console.log('');
console.log('  설정   ' + SETTINGS);
console.log('  명령   ' + command);
console.log('');
console.log('  이제 .md 파일을 쓰면 문체 검사기가 저절로 돕니다.');
console.log('  돌고 있는 세션에 바로 걸려면 /hooks 를 한 번 열어 주십시오.');
console.log('');
console.log('  규칙을 세션이 읽게 하려면 ' + path.join(CONFIG_DIR, 'CLAUDE.md') + ' 에 아래를 넣습니다.');
console.log('');
console.log('    ## 문서를 쓰기 전에 문체 규칙을 읽는다');
console.log('');
console.log('    문서를 쓰거나 고치기 전에 ' + RULES + ' 를 읽는다.');
console.log('    답변의 문체도 같다. 대화에도 걸린다.');
