# 시간표 생성기 (schedule-maker)

명지대 시간표 조합 생성기. 두 개의 프론트엔드가 같은 강의 데이터와 같은 알고리즘을 공유한다.

- `web/` — 웹 프론트엔드 (Vite + React + TypeScript + Tailwind v4). 서버 없는 정적 앱.
- `schedule_maker/` — PySide6 데스크톱 앱 (기존).
- `tools/export_courses.py` — `data/csv/*.csv` → `web/public/data/*.json` 변환 (데스크톱과 같은 파서 사용).

## 알고리즘 일관성
- 웹 엔진 `web/src/engine/generator.ts`는 Python `schedule_maker/services/scheduler.py`의 이식판이다. 한쪽을 바꾸면 다른 쪽도 같이 바꾼다.
- 두 엔진은 같은 강의 목록(`web/src/engine/fixtures/parity.json`, 가명 처리·학기와 무관)과 같은 기대값(8099, 8984, 4150, 626)으로 검사한다: `web/src/engine/generator.test.ts`, `tests/services/test_parity.py`. 알고리즘을 바꾸면 둘 다 돌린다.
- 테스트에서 학기 데이터(`web/public/data/mju_*.json`)를 이름으로 읽지 않는다. 새 학기를 올리면 지워지는 파일이라 배포가 막힌다.

## 디자인 시스템 규칙
- 색·반경·그림자는 `web/src/styles/tokens.css`의 토큰만 사용한다. hex 값을 컴포넌트에 직접 쓰지 않는다. Tailwind 기본 팔레트는 꺼져 있다.
- 색 원칙 60·30·10: 강조색은 `accent` 하나뿐. 필수/희망 같은 역할에 색을 따로 주지 않는다(필수 = accent, 나머지 = 중립). 빨강(`danger`)은 오류·삭제 확인에만.
- 강의 색 10개는 OKLCH 같은 밝기·채도에 hue 만 36° 간격 (대비 7:1 이상). 새 색이 필요하면 같은 방식으로 계산한다.
- 버튼 위계: 한 영역에 primary 하나, 나머지는 secondary(회색 채움)·ghost(글자). 배지는 neutral·accent·warning 세 가지만. 목록 삭제는 `RemoveButton`, 추가는 `AddRow`. 꺼진 버튼은 투명도가 아니라 회색 채움으로, 할 일 안내는 버튼 글자가 아니라 버튼 옆에 적는다.
- 읽는 글자는 `fg`·`fg-muted`까지만(대비 4.5:1 이상). `fg-subtle`은 아이콘·장식 전용.
- 하단 탭의 배지는 담은 강의 수와 '조합 없음'(빨간 !)에만 쓴다.
- CSS `--color-surface-raised` ↔ Tailwind `bg-surface-raised`.
- 기본 컴포넌트는 `web/src/components/ui.tsx`에 있다. 새 UI는 먼저 여기 있는 컴포넌트를 조합한다.
- 아이콘은 `lucide-react`.
- 글자 크기는 `text-micro`·`caption2`·`caption`·`footnote`·`label`·`subhead`·`callout`·`headline`·`title` 토큰만 쓴다. 자간이 크기마다 들어 있으므로 `text-[13px]`·`tracking-*`를 직접 쓰지 않는다.

## 움직임·모바일 규칙
웹 UI를 고칠 때는 `.claude/skills/apple-design`, `.claude/skills/mobile-native`를 먼저 읽는다. 이 프로젝트에서 정한 것:
- 튕김(overshoot)은 쓰지 않는다. 움직임은 짧게, 레이아웃이 밀리지 않게.
- 끌기는 `web/src/lib/motion.ts`의 `useDrag`·`useSpring`으로 만든다: 손가락을 1:1로 따라오고, 놓은 속도를 이어받고, 도중에 다시 잡을 수 있게. 옆으로 넘기기는 `components/SwipePages.tsx`.
- 누를 수 있는 것에는 `press` 클래스와 `active:` 반응을 넣는다(브라우저 기본 번쩍임은 꺼져 있음). 작은 버튼은 `hit`로 누르는 범위를 44×44px까지 넓히고, 옆 버튼과 범위가 겹치지 않게 중심 사이를 44px 이상 띄운다(`pointer-coarse:gap-*`). 값을 바꾸거나 넘기는 버튼은 `useHold`로 길게 누르기를 지원한다.
- 유리(`glass`, `scroll-edge`)는 떠 있는 바와 헤더에만 쓰고 겹치지 않는다. 내용 영역에는 쓰지 않는다.
- 화면 가장자리에 고정하는 것은 `--bar-*`·`--safe-*` 변수로 위치를 잡는다. 높이는 `vh` 대신 `dvh`.
- 새 움직임·유리에는 `prefers-reduced-motion`·`prefers-reduced-transparency`·`prefers-contrast` 처리를 같이 넣는다(`styles/index.css` 끝).

## 명령
- 웹: `cd web && npm run dev | npm test | npm run build`
- Python 테스트: `venv/Scripts/python -m pytest`
- 이 PC의 사용자 PATH에 잘못된 따옴표가 있어 npm 스크립트가 `node`를 못 찾을 수 있다. PowerShell에서 `$env:Path = $env:Path -replace '"', ''` 후 실행한다.
