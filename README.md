<div align="center">

# 한국어 문서 문체 규칙

**AI 세션이 쓴 글에서 "AI 티"를 걷어내는 규칙과 검사기**

[![검사기](https://img.shields.io/badge/검사기-Node.js-339933?logo=nodedotjs&logoColor=white)](tools/check_style.js)
[![자동 실행](https://img.shields.io/badge/자동_실행-Claude_Code_Hook-D97757)](tools/hook_check_style.js)
[![표준](https://img.shields.io/badge/바탕-개조식_·_Google_·_Microsoft-4285F4)](#바탕으로-삼은-표준)

</div>

---

## 왜 만들었나

AI 에게 문서를 맡기면 문체가 일정하지 않습니다. 작성자가 매번 같은 곳을 손봐야 했습니다.

실제로 받은 지적은 이런 것이었습니다.

| 지적받은 표현 | 무엇이 문제인가 |
|---|---|
| `가르는 기준` · `앞엣것` · `뒤엣것` | 문어에서 쓰지 않는 구어체 |
| `~하는 것이` · `것이다` | 형식명사를 겹쳐 써 문장이 늘어짐 |
| `상당한` · `대체로` · `적극적으로` | 내용이 없는 말 |
| 이모지 · `★` · `※` | 장식으로 쓴 기호 |

**매번 고치는 대신 규칙으로 못 박고 검사기를 붙였습니다.**

---

## 무엇이 들어 있나

```
korean-doc-style/
├─ AGENTS.md                      규칙 본문 (1~6절)
├─ tools/
│  ├─ check_style.js              검사기. 손으로 돌린다
│  ├─ hook_check_style.js         .md 를 쓰면 저절로 도는 wrapper
│  └─ install.js                 Claude Code 에 걸어 주는 설치 도구 (OS 무관)
├─ .gitattributes                줄끝을 LF 로 고정
└─ 검토_문체_표준화_20261211.md     조사 경위와 출처
```

규칙은 여섯 절입니다.

| 절 | 내용 |
|---|---|
| **1** | 문서 종류별 문체 (보고 · 규칙 · 고객 · 협의 기록 · 커밋) |
| **2** | 쓰지 않는 표현 **15개** |
| **3** | 문장 쓰는 법 |
| **4** | 기호와 표기 |
| **5** | 검사 |
| **6** | 이 규칙이 닿는 곳 |

---

## 핵심 : 문서 종류마다 문체가 다릅니다

통일 단위는 문서 전체가 아니라 **역할이 같은 구역**입니다. 개조식 표준이 정한 방식입니다.

```
보고 문서    명사형 종결      실제값 33개 확정 · 일정 회신 대기
규칙 문서    ~합니다          산출물 문서만 기재합니다
고객 문서    존대 서술형      확인 부탁드립니다
협의 기록    ~합니다
커밋 제목    명사형           DB 포트 하드코딩 제거
```

---

## 기호는 줄이는 것이 목적이 아닙니다

뜻이 분명한 기호는 계속 씁니다. 걸러낼 것은 **장식으로 쓰는 기호** 셋뿐입니다.

<table>
<tr><th>쓰는 기호</th><th>쓰지 않는 기호</th></tr>
<tr valign="top"><td>

```
·      같은 계열 나열
→      바뀐 결과
~      범위
「 」   문서 · 시트 이름
`  `   파일 · 경로
**굵게**  가장 중요한 한 군데
…      인용 줄임
```

</td><td>

```
💡 📌 ✅ 🔴      이모지
★ ※ ▶ ■ ◆ ●     장식 기호
| 온도 | ✔ |     표의 값으로 쓴 체크
```

</td></tr>
</table>

`✔` `✘` 는 **예시 대조**에는 씁니다. 금지하는 것은 표에서 "적용됨 / 안 됨" 같은 **값**으로 쓰는 경우입니다.

```
✔  설비 시계, 없으면 서버 시계        예시 대조. 씁니다
✘  설비 시계로 보인다

| 항목 | 적용 |                       표의 값. O · X 로 적습니다
| 온도 | ✔   |
```

중요한 것을 알릴 때도 기호 대신 낱말을 앞에 둡니다. AsciiDoc 의 `NOTE` · `WARNING` 과 같은 방식입니다.

```
쓰지 않습니다   ⚠ 이 파일은 열려 있으면 쓸 수 없습니다
씁니다          주의 : 이 파일은 열려 있으면 쓸 수 없습니다
```

---

## 검사기

```bash
node tools/check_style.js <파일 또는 폴더>
```

| 돌아오는 값 | 뜻 |
|:---:|---|
| `0` | 걸린 것 없음 |
| `1` | 걸린 것 있음 |
| `2` | 검사를 하지 못함 |

실제로 돌린 결과입니다.

```
★ 주간보고/AGENTS.md
    143행  「가르는」  구어적
        -> 구분합니다 · 구분 기준 · 달라집니다
        가르는 기준은 그 문서가 고객사나 팀에 전달되어 일의 결과가 되는가 다.
    144행  「앞엣것」  문어에서 쓰지 않는 말
        -> 앞의 것 · 뒤의 것, 또는 이름을 다시 적는다

걸린 곳 10군데 (4개 파일 중). 문맥이 필요한 어색함은 사람이 봐야 합니다.
```

검사기가 **자기 규칙 파일을 통과**하도록 맞춰 두었습니다. 금지 표현을 예로 든 표,
`✘` `✔` 대조 줄, 코드 울타리 안은 건너뜁니다.

---

## 쓰는 법

**Windows · macOS · Linux 에서 같이 돕니다.** 필요한 것은 Node.js 하나뿐이고,
경로는 저장소를 둔 자리에서 구하므로 PC 마다 다른 곳에 두어도 맞습니다.

### 1. 가져옵니다

```bash
git clone https://github.com/duswns261/korean-doc-style.git
cd korean-doc-style
```

### 2. 걸어 둡니다

```bash
node tools/install.js
```

`~/.claude/settings.json` 의 `PostToolUse` hook 에 이 저장소의 경로를 적습니다.
고치기 전에 복사본을 두고, 다른 설정은 건드리지 않습니다.

| 명령 | 하는 일 |
|---|---|
| `node tools/install.js` | 걸기. 이미 걸려 있으면 경로만 맞춥니다 |
| `node tools/install.js --check` | 지금 어떻게 걸려 있나 보기 |
| `node tools/install.js --remove` | 떼기 |

`.md` 파일을 쓰면 검사기가 돌고, 걸린 것이 있으면 그 자리에서 세션에게 보입니다.
**글을 막지는 않습니다.** 알리기만 합니다.

돌고 있는 세션에 바로 걸려면 `/hooks` 를 한 번 열면 됩니다.

### 3. 세션이 규칙을 읽게 합니다

Hook 은 검사만 합니다. **규칙 본문을 읽히려면** `~/.claude/CLAUDE.md` 에 한 절을 넣습니다.
모든 세션이 시작할 때 읽습니다.

```markdown
## 문서를 쓰기 전에 문체 규칙을 읽는다

**문서를 쓰거나 고치기 전에** <클론한 경로>/AGENTS.md 를 읽는다.
답변의 문체도 같다. 대화에도 걸린다.
```

`node tools/install.js` 가 끝나며 이 PC 의 실제 경로를 넣은 문안을 찍어 줍니다.

### 손으로 설정할 때

설치 도구를 쓰지 않으려면 `~/.claude/settings.json` 에 직접 적습니다.

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "node \"/Users/me/korean-doc-style/tools/hook_check_style.js\"",
            "timeout": 20,
            "statusMessage": "문체 검사"
          }
        ]
      }
    ]
  }
}
```

Windows 에서는 경로만 `"D:/path/to/korean-doc-style/tools/hook_check_style.js"` 꼴로 바꿉니다.
**정슬래시(`/`)로 적습니다.** JSON 에서 역슬래시는 탈출 문자입니다.

### OS 를 가리지 않게 한 것

| 자리 | 어떻게 |
|---|---|
| 경로 | `__dirname` 과 `path.join` 으로 구합니다. 하드코딩이 없습니다 |
| node 실행 | `process.execPath` 를 씁니다. `node` 가 PATH 에 없어도 됩니다 |
| `jq` | 쓰지 않습니다. node 가 stdin 을 직접 읽습니다 |
| 줄끝 | `.gitattributes` 로 LF 에 고정합니다 |

**nvm 으로 node 를 깔았다면** hook 의 PATH 에 `node` 가 없을 수 있습니다.
그때는 설정의 `command` 를 `/Users/me/.nvm/versions/node/v22.x.x/bin/node "..."` 처럼
node 의 전체 경로로 적습니다 (`which node` 로 확인합니다).

## 바탕으로 삼은 표준

| 표준 | 가져온 것 |
|---|---|
| [개조식](https://ko.wikipedia.org/wiki/개조식) (한국 공문서) | 문서 종류별 문체, 명사형 종결 |
| [Google Developer Documentation Style Guide](https://developers.google.com/style) | 쓰지 않을 표현 목록, 소리 내어 읽기 |
| [Microsoft Writing Style Guide](https://learn.microsoft.com/style-guide/welcome/) | 한 문장 한 가지, 능동태 |
| [AsciiDoc Admonitions](https://docs.asciidoctor.org/asciidoc/latest/blocks/admonitions/) | 경고는 기호가 아니라 낱말로 |
| [Dynatrace](https://styleguide.dynatrace.com/docs/style/emoji) · [New Relic](https://docs.newrelic.com/docs/style-guide/ui-writing/emojis/) Style Guide | 이모지를 아이콘 대신 쓰지 않음 |
| [한글 맞춤법 문장부호](https://www.korean.go.kr) (2015 개정) | 가운뎃점은 같은 계열의 낱말에만 |

조사 경위는 [`검토_문체_표준화_20261211.md`](검토_문체_표준화_20261211.md) 에 남겨 두었습니다.

---

## 알아 둘 것

**검사기를 통과해도 좋은 글이라고 할 수 없습니다.** 문맥이 필요한 어색함은 사람이 봐야 합니다.
검사기는 되풀이되는 실수를 걸러내는 그물이고, 판단을 대신하지 않습니다.

규칙은 **문체와 기호만** 다룹니다. 용어와 표기는 각 프로젝트의 규칙 파일이 주인입니다.

---

<div align="center">
<sub>2026-12-11 작성 · 되풀이되는 지적을 규칙으로 옮긴 결과입니다</sub>
</div>
