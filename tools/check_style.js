// 문체 검사기. 같은 저장소의 AGENTS.md 2·3·4절을 기계적으로 확인한다.
//
//   node check_style.js <파일 또는 폴더> [...]
//   node check_style.js --help
//
// 돌아오는 값 : 0 = 걸린 것 없음 · 1 = 걸린 것 있음 · 2 = 검사를 하지 못함
//
// 주의 : 이 도구를 통과해도 좋은 글이라고 할 수 없다. 문맥이 필요한 자리는 사람이 봐야 한다.
'use strict';
const fs = require('fs');
const path = require('path');

// ── 2절 : 쓰지 않는 표현 ────────────────────────────────
// [정규식, 무엇이 문제인가, 어떻게 고치나]
const BANNED = [
  [/앞엣것|뒤엣것|이엣것/g,            '문어에서 쓰지 않는 말',  '앞의 것 · 뒤의 것, 또는 이름을 다시 적는다'],
  [/가른다|가르는|갈린다|갈라야/g,      '구어적',                '구분합니다 · 구분 기준 · 달라집니다'],
  [/뭉개지|뭉개 |샌다|곪는|훑는다/g,    '비유라 뜻이 흐려짐',     '그 현상을 그대로 적는다'],
  [/는가 다\b|는가다\b/g,              '비문',                  '~는지입니다, 또는 문장을 나눈다'],
  [/것이다\.|것입니다\./g,             '형식명사 과다',          '명사로 바꾸거나 문장을 줄인다'],
  [/하는 것[을이은는]/g,               '형식명사 과다',          '명사로 바꾼다'],
  [/에 있어서/g,                       '번역투',                '~에서 · ~의'],
  [/[을를] 필요로/g,                   '번역투',                '~이 필요합니다'],
  [/에 의해 .{0,12}[되된됩]/g,         '번역투',                '능동으로 바꾼다'],
  [/시킨다|시킵니다|시켰다/g,           '사동 남용',             '~합니다 · ~하게 합니다'],
  [/대체로|상당한|다양한|어느 정도/g,   '애매한 말',             '수치나 범위를 적는다'],
  [/적극적으로|최대한/g,               '내용이 없음',           '무엇을 어떻게 할지 적는다'],
  [/간단히|쉽게 |빠르게 /g,            '읽는 사람을 낮잡음',     '지운다'],
  [/참고로|아시다시피|말씀드리면/g,     '빈말',                  '지운다'],
  [/\b쪽\b|[0-9]+쪽/g,                 '단위 표기',             '페이지'],
];

// ── 4절 : 쓰지 않는 기호 ────────────────────────────────
// 기호를 줄이는 것이 목적이 아니다. 장식으로 쓰는 것만 잡는다.
// · → ~ 「」 … 는 뜻이 분명해 그대로 쓴다. ✔ ✘ 는 예시 대조에 쓰므로 표의 값일 때만 잡는다.
const SYMBOLS = [
  [/[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F0FF}\u{2700}-\u{27BF}]/gu, '이모지', '지운다'],
  [/[★※▶■□◆●▲]/g,       '장식 기호',        '표 또는 **굵게**'],
  [/[—–]/g,              '긴 줄표 · 반각 줄표', '하이픈(-)'],
  [/[、。]/g,             '일본어 문장부호',   ', 와 .'],
];

// 표의 칸 값으로 쓰인 체크 기호만 잡는다 (예시 대조는 그대로 둔다)
const TABLE_CHECK = /\|\s*[✔✘✓✗❌⭕]\s*\|/g;

// 낱말을 "쓴 것" 과 "가리킨 것" 을 구분한다.
//   `앞엣것` 처럼 백틱 안에 있거나 [기술문서 쉽게 쓰기](url) 처럼 링크 글자에 있으면
//   그 낱말을 쓴 것이 아니라 이름으로 가리킨 것이다. 글자 수를 지켜 공백으로 바꾼다.
function maskQuoted(line) {
  return line
    .replace(/`[^`]*`/g, m => ' '.repeat(m.length))
    .replace(/\[[^\]]*\]\([^)]*\)/g, m => ' '.repeat(m.length));
}

// ── 3절 : 같은 표현으로 문장을 잇따라 시작하지 않는다 ──
const REPEAT_MIN = 3;        // 몇 줄이 같은 말로 시작하면 알릴 것인가
const HEAD_LEN = 6;          // 앞 몇 글자를 견줄 것인가

// ── 3절 : 두루 쓰이는 낱말의 빈도 ──────────────────────
// 금지어가 아니다. 맞게 쓰이는 데가 있다 (「그 자리에서 고친다」).
// 다만 잦으면 구체어를 피하고 있다는 신호다. 그래서 막지 않고 알린다.
const WATCH = ['자리', '부분', '내용', '것들', '사항'];
const WATCH_PER_100 = 5;     // 100 줄에 몇 번을 넘으면 알릴 것인가

// ── 3절 : 표의 줄은 혼자 읽혀야 한다 ──────────────────
// 앞 줄을 읽어야 뜻이 통하는 말을 표 칸에 쓰지 않는다.
const TABLE_DEP = [
  // 첫 칸이 앞 줄을 가리키며 시작한다 - 「그중 담당」 처럼 뒤에 글이 더 붙어도 잡는다
  /^\s*\|\s*(그\s?중|위와 같|상기|해당|동일)/,
  // 어느 칸이든 값 대신 「같음」 하나만 적혀 있다
  /\|\s*(같음|상동|위와 동일)\s*\|/,
];

// 검사하지 않는 줄 : 코드 울타리 안 · 표 구분선 · 링크만 있는 줄
function scan(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const hits = [];
  let inFence = false;

  // 2절
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return; }
    if (inFence) return;                              // 코드·예시 안은 보지 않는다
    if (/^\s*\|?\s*-{3,}/.test(line)) return;         // 표 구분선
    // 규칙을 설명하는 줄은 건너뛴다. 금지 표현을 예로 들어야 하는 자리다.
    //   - 표 한 줄에 「쓰지 않습니다 | 씁니다 | 까닭」 세 칸이 있는 꼴
    //   - ✘ / ✔ 로 좋은 예와 나쁜 예를 든 줄
    //   - 「…라고 적지 않는다」 처럼 금지를 말하는 줄
    // 앞 줄에 기대는 표 칸도 건너뛰기 전에 먼저 본다
    if (!/쓰지 않|✘|✔/.test(line)) {
      for (const re of TABLE_DEP) {
        const m = line.match(re);
        if (!m) continue;
        hits.push({
          line: i + 1, word: m[1],
          why: '표 칸이 앞 줄에 기댐', fix: '그 줄만 읽어도 뜻이 통하게 다시 적는다', text: line.trim(),
        });
      }
    }

    // 표의 칸 값으로 쓰인 체크 기호는 건너뛰기 전에 먼저 본다
    TABLE_CHECK.lastIndex = 0;
    let t;
    while ((t = TABLE_CHECK.exec(line)) !== null) {
      hits.push({
        line: i + 1, word: t[0].replace(/[|\s]/g, ''),
        why: '체크 기호를 표의 값으로 씀', fix: 'O · X 또는 낱말로 적는다', text: line.trim(),
      });
      TABLE_CHECK.lastIndex = t.index + 1;   // 이웃한 칸도 잡는다
    }

    if (/✘|✔/.test(line)) return;
    if (/^\s*\|/.test(line) && (line.match(/\|/g) || []).length >= 3) return;
    if (/쓰지 않|적지 않|금지|대신 씁니다|고칩니다/.test(line)) return;

    const masked = maskQuoted(line);
    for (const [re, why, fix] of BANNED.concat(SYMBOLS)) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(masked)) !== null) {
        hits.push({ line: i + 1, word: m[0], why, fix, text: line.trim() });
        if (!re.global) break;
      }
    }
  });

  // 3절 : 문장 시작 반복
  inFence = false;
  let run = [];
  const flush = () => {
    if (run.length >= REPEAT_MIN) {
      hits.push({
        line: run[0].line, word: run[0].head, why: '같은 표현으로 ' + run.length + '줄이 잇따라 시작',
        fix: '하나를 다른 말로 바꾼다', text: run.map(x => x.line).join(' · ') + '행',
      });
    }
    run = [];
  };
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; flush(); return; }
    // 표는 칸이 나란히 놓이는 것이 당연하다. 반복으로 보지 않는다.
    if (/^\s*\|/.test(line) && (line.match(/\|/g) || []).length >= 3) { flush(); return; }
    const t = line.replace(/^[\s\-*>|#]+/, '').replace(/\*\*/g, '').trim();
    if (inFence || t.length < HEAD_LEN + 2) { flush(); return; }
    const head = t.slice(0, HEAD_LEN);
    if (run.length && run[run.length - 1].head === head && run[run.length - 1].line === i) { /* 같은 줄 */ }
    if (run.length && run[run.length - 1].head === head) run.push({ line: i + 1, head });
    else { flush(); run = [{ line: i + 1, head }]; }
  });
  flush();

  // 3절 : 두루 쓰이는 낱말의 빈도. 막지 않고 알린다.
  const body = lines.filter(l => !/^\s*```/.test(l));
  const per100 = Math.max(1, body.length) / 100;
  for (const w of WATCH) {
    const n = (fs.readFileSync(file, 'utf8').match(new RegExp(w, 'g')) || []).length;
    const rate = n / per100;
    if (rate <= WATCH_PER_100) continue;
    hits.push({
      line: 0, word: w, why: '두루 쓰이는 낱말이 잦음 - ' + n + '회 (100줄에 ' + rate.toFixed(1) + '회)',
      fix: '구체어로 바꿀 곳이 있는지 본다. 금지어는 아니다',
      text: '문서 전체',
    });
  }

  return hits;
}

function collect(target) {
  const st = fs.statSync(target);
  if (st.isFile()) return target.endsWith('.md') ? [target] : [];
  const out = [];
  for (const name of fs.readdirSync(target)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    out.push(...collect(path.join(target, name)));
  }
  return out;
}

const args = process.argv.slice(2);
if (!args.length || args[0] === '--help') {
  console.log('문체 검사기 - ' + path.join(__dirname, '..', 'AGENTS.md') + ' 의 2·3·4절을 확인합니다.');
  console.log('');
  console.log('  node check_style.js <파일.md 또는 폴더> [...]');
  console.log('');
  console.log('  돌아오는 값  0 걸린 것 없음 · 1 걸린 것 있음 · 2 검사를 하지 못함');
  console.log('  코드 울타리(```) 안과 금지 목록 줄은 보지 않습니다.');
  process.exit(args.length ? 0 : 2);
}

let files = [];
for (const a of args) {
  if (!fs.existsSync(a)) { console.log('★ 없는 자리 : ' + a); process.exit(2); }
  files.push(...collect(a));
}
if (!files.length) { console.log('★ 검사할 .md 파일이 없습니다. **검사를 하지 못했습니다.**'); process.exit(2); }

let total = 0;
for (const f of files) {
  const hits = scan(f);
  if (!hits.length) continue;
  total += hits.length;
  console.log('\n★ ' + f);
  for (const h of hits) {
    console.log('   ' + String(h.line).padStart(4) + '행  「' + h.word + '」  ' + h.why);
    console.log('        -> ' + h.fix);
    if (h.text.length < 110) console.log('        ' + h.text);
  }
}

console.log('');
if (total === 0) console.log('걸린 것 없음 (' + files.length + '개 파일)');
else console.log('걸린 곳 ' + total + '군데 (' + files.length + '개 파일 중). 문맥이 필요한 어색함은 사람이 봐야 합니다.');
process.exit(total ? 1 : 0);
