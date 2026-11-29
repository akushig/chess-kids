# 게임 셸 · 게임 톤 디자인 (2026-11-29)

요청: ① 앱 전체에 세로 스크롤이 너무 많아 게임에 방해 → 세로 스크롤 최대한 없애기, ② 함께 두기·두 기기에서 적진 말이 안 보임, ③ 홈 화면이 게임답지 않음.

## 1. 한 화면 셸 — 세로 스크롤 없음

- `css/game.css`(마지막에 로드)가 `html/body`를 고정하고, 화면마다 `.screen-wrap`/`.home-wrap`이 정확히 한 화면 높이를 쓴다.
- **긴 목록은 옆으로 넘긴다**: `.h-pager`(가로 격자, 행 수는 남는 높이에 맞춰 자동). 바로 뒤의 `.pager-dots`는 마크업에 미리 넣는다(늦게 끼어들면 높이가 바뀌어 카드가 밀린다). 공방·기록·수업·승급·규칙 문제·하나 남기기·한 장면에 쓴다.
- **더 보기 패널은 아래 시트**: 열린 `details.setup-disclosure`/`details.game-options` 자체가 화면 아래 시트가 된다. 어두운 배경(`::before`)을 누르거나 Esc로 닫는다(`js/app-shell.js`).
- **하단 독**(홈·배우기·놀이터·공방·기록): `gameDock()`. 기존 `browseNav()`가 독을 돌려준다.
- 정말 넣을 수 없는 아주 낮은 화면(가로 667×320 등)에서만 화면 안쪽이 조금 스크롤된다(대전 설정 8px, 승급 33px).

## 2. 게임 화면 — 보드가 남는 공간을 채우고, 움직이지 않는다

`renderGameScreen()` → `placeBoardStage()` (`js/app-core.js`)

1. 보드를 `.board-stage`로 감싸고, 보드 아래 줄들은 `.game-below` 하나로 모은다.
2. 보드 크기는 **화면 + 놀이 종류(대전은 모드·내용) + 화면 크기 + 보드 위 줄 구성** 기준으로 한 번 재서 기억한다. 힌트·체크 도움·결과·다시 연결이 나와도 보드는 그대로다(기존 보드 고정 검사 156상황 통과).
3. 대전 화면에는 도움 칩 줄(`.chip-rail`)이 비어 있어도 자리를 차지한다(캐슬링 안내·도움 다시 보기 칩이 생겨도 보드 고정).
4. 두 기기 대전은 연결 줄(표정 ↔ 다시 연결)을 측정에서 빼고 한 줄(56px)을 예약한다.
5. **끝난 대전의 결과**가 아래 공간에 다 안 들어가면 `.game-below.raised`로 보드 위에 결과 패널이 올라온다. `판 보기 ▾`로 접을 수 있다. 대국 중에는 패널이 보드를 덮지 않는다(넘치면 아래 영역 안에서만 스크롤).
6. 낮은 가로 화면은 보드 왼쪽, 안내·버튼 오른쪽 2단.

## 3. 적진 말이 안 보이던 문제

원인: 그림 말(`.royal-piece`, 기본 스킨)은 흔들림 연출 때문에 회전 기준점이 **발밑**(`transform-origin:center bottom`)이다. 마주 보기(함께 두기)와 판 뒤집기(두 기기 흑)에서 말을 180° 돌리면 말이 한 칸 아래로 밀려 칸 밖에서 잘려 보이지 않았다.
수정: 돌리는 말만 `transform-origin:center`(`css/style.css`). 판 뒤집기도 `rotate` 속성 대신 `transform`을 써서 스킨별 흔들림(`rotate` 키프레임)과 겹치지 않게 했다.
회귀 검사: `tests/game-shell-browser.cjs` — 6개 화면 크기에서 마주 보기·뒤집힌 판의 모든 말 중심이 자기 칸 안에 있는지 확인.

## 4. 게임 톤

- 밝은 하늘 배경, 두꺼운 남색 외곽선, 눌리는 3D 버튼, 둥근 `Jua` 글꼴(Google Fonts).
- 홈 = 게임 로비: Codex 생성 배경(`icons/ui/lobby.webp`), 글자 로고, 큰 `체스 대전` 버튼, 3개 타일(기사의 여행·배우기·놀이터), 하단 독.
- 메뉴 아이콘 6종(`icons/ui/game-icons.webp`, 256px × 6: 대전·배우기·놀이터·공방·기록·여행) → `gameIcon(name,size)`.
- 생성 기록: `docs/imagegen/ui/`(요청문·원본). 아이콘 분리: `node scripts/split-ui-icons.cjs [원본] [출력폴더]` 뒤 `magick 0..5.png +append` 로 한 줄 WebP.

## 5. 검증

```sh
npm test
CHESS_BROWSER_EXECUTABLE=<Chromium> npm run test:browser   # game-shell 검사 포함
CHESS_BROWSER_EXECUTABLE=<Chromium> npm run test:workshop
```
