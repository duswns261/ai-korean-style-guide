// 이 저장소를 Claude Code 에 걸어 둔다. Windows · macOS · Linux 에서 같이 돈다.
//
//   node tools/install.js            등록
//   node tools/install.js --remove   해제
//   node tools/install.js --check    현재 등록 상태 확인
//
// 하는 일은 하나다. ~/.claude/settings.json 의 PostToolUse hook 에
// 이 저장소의 hook_check_style.js 를 절대 경로로 적는다. 경로는 저장소 위치에서 구하므로
// PC 마다 다른 자리에 두어도 맞는다.
//
// 돌아오는 값 : 0 = 성공 · 1 = 실패
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const MATCHER = 'Write|Edit';
const HOOK = path.resolve(__dirname, 'hook_check_style.js');
const DUE = path.resolve(__dirname, 'hook_collect_due.js');

// 거는 훅 둘. key 로 찾고 지운다
const HOOKS = [
  {
    key: 'hook_check_style', event: 'PostToolUse', matcher: 'Write|Edit',
    file: HOOK, timeout: 20, status: '문체 검사', what: '.md 를 쓰면 문체 검사기가 돕니다',
  },
  {
    key: 'hook_collect_due', event: 'SessionStart', matcher: null,
    file: DUE, timeout: 15, status: '문체 측정 집계 확인',
    what: '금~일에 켠 세션에 주간 집계가 밀렸는지 알립니다',
  },
];

const cmdOf = (f) => 'node "' + f.split(path.sep).join('/') + '"';

// 그 훅이 이미 등록돼 있는지 본다
function findHook(settings, h) {
  const list = (settings.hooks && settings.hooks[h.event]) || [];
  const gi = list.findIndex(g => (g.matcher || null) === h.matcher);
  if (gi < 0) return { list, gi, hi: -1 };
  const hi = (list[gi].hooks || []).findIndex(
    x => typeof x.command === 'string' && x.command.includes(h.key));
  return { list, gi, hi };
}
const RULES = path.resolve(__dirname, '..', 'AGENTS.md');

// Claude Code 는 CLAUDE_CONFIG_DIR 이 있으면 그 자리를 쓴다
const CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const SETTINGS = path.join(CONFIG_DIR, 'settings.json');

const mode = process.argv[2] || '--install';
const command = 'node "' + HOOK.split(path.sep).join('/') + '"';

function die(msg) { console.error('실패 : ' + msg); process.exit(1); }

for (const f of [HOOK, DUE]) {
  if (!fs.existsSync(f)) die(f + ' 가 없습니다. 저장소가 온전한지 확인하십시오.');
}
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



// ── 보기 ──
if (mode === '--check') {
  console.log('  설정 파일   ' + SETTINGS + (fs.existsSync(SETTINGS) ? '' : '  (없음)'));
  console.log('  규칙 파일   ' + RULES);
  console.log('');
  let all = true;
  for (const h of HOOKS) {
    const { list, gi, hi } = findHook(settings, h);
    const ok = hi >= 0;
    if (!ok) all = false;
    console.log('  ' + (ok ? '등록됨  ' : '없음    ') + h.event + '  ' + path.basename(h.file));
    console.log('          ' + h.what);
    if (ok) {
      const cur = list[gi].hooks[hi].command;
      if (cur !== cmdOf(h.file)) console.log('          경로가 다릅니다. --install 로 맞춥니다');
    } else if (gi >= 0) {
      console.log('          같은 자리에 다른 훅이 있습니다. --install 하면 그 옆에 더합니다');
    }
    console.log('');
  }
  console.log(all ? '  둘 다 등록돼 있습니다.' : '  node tools/install.js 로 등록합니다.');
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

// ── 해제 ──
if (mode === '--remove') {
  let n = 0;
  for (const h of HOOKS) {
    const { list, gi, hi } = findHook(settings, h);
    if (hi < 0) continue;
    list[gi].hooks.splice(hi, 1);
    if (!list[gi].hooks.length) list.splice(gi, 1);
    if (!list.length) delete settings.hooks[h.event];
    n++;
  }
  if (settings.hooks && !Object.keys(settings.hooks).length) delete settings.hooks;
  if (!n) { console.log('  등록돼 있지 않습니다. 할 일이 없습니다.'); process.exit(0); }
  fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n');
  console.log('  훅 ' + n + '개를 해제했습니다.');
  process.exit(0);
}

// ── 등록 ──
settings.hooks = settings.hooks || {};
for (const h of HOOKS) {
  const entry = {
    type: 'command', command: cmdOf(h.file), timeout: h.timeout, statusMessage: h.status,
  };
  settings.hooks[h.event] = settings.hooks[h.event] || [];
  const list = settings.hooks[h.event];
  const gi = list.findIndex(g => (g.matcher || null) === h.matcher);

  if (gi < 0) {
    const group = h.matcher ? { matcher: h.matcher, hooks: [entry] } : { hooks: [entry] };
    list.push(group);
    console.log('  등록  ' + h.event + '  ' + path.basename(h.file));
    continue;
  }
  list[gi].hooks = list[gi].hooks || [];
  const hi = list[gi].hooks.findIndex(
    x => typeof x.command === 'string' && x.command.includes(h.key));
  if (hi >= 0) {
    list[gi].hooks[hi] = entry;
    console.log('  경로 맞춤  ' + h.event + '  ' + path.basename(h.file));
  } else {
    list[gi].hooks.push(entry);
    console.log('  옆에 등록  ' + h.event + '  ' + path.basename(h.file));
  }
}

fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n');
console.log('');
console.log('  설정   ' + SETTINGS);
for (const h of HOOKS) console.log('  명령   ' + cmdOf(h.file));
console.log('');
console.log('  이제 .md 파일을 쓰면 문체 검사기가 저절로 돕니다.');
console.log('  금~일에 세션을 켜면 주간 집계가 밀렸는지 알려 줍니다.');
console.log('  이미 돌고 있는 세션에 적용하려면 /hooks 를 한 번 열어 주십시오.');
console.log('');
console.log('  규칙을 세션이 읽게 하려면 ' + path.join(CONFIG_DIR, 'CLAUDE.md') + ' 에 아래를 넣습니다.');
console.log('');
console.log('    ## 문서를 쓰기 전에 문체 규칙을 읽는다');
console.log('');
console.log('    문서를 쓰거나 고치기 전에 ' + RULES + ' 를 읽는다.');
console.log('    답변의 문체도 같다. 대화에도 걸린다.');
