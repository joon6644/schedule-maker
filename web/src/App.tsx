import { BookOpen, Bookmark, CalendarRange, Loader2, Monitor, Moon, Search, SlidersHorizontal, Sun } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type UIEvent } from 'react'
import { cx, IconButton, Segmented, Toast, type ToastData } from './components/ui'
import { BasketPanel } from './features/BasketPanel'
import { ConditionsButton } from './features/ConditionsDialog'
import { ConstraintsPanel } from './features/ConstraintsPanel'
import { ResultSummary } from './features/ResultSummary'
import { ResultView } from './features/ResultView'
import type { PreviewItem } from './features/Timetable'
import { SavedPanel } from './features/SavedPanel'
import { SearchPanel } from './features/SearchPanel'
import { useCourses, useGeneration, useTerms } from './lib/data'
import { countLabel, isCapped } from './lib/format'
import { prefersReducedMotion } from './lib/motion'
import { useMediaQuery } from './lib/useMediaQuery'
import { useConfig, useSaved, useStore, type ThemePref } from './lib/store'
import { describeChange, EMPTY_VIEWER, reconcileViewer, scheduleKey, type ViewerState } from './lib/viewer'
import type { GenerationOutput, ScheduleConfig } from './engine/types'

type Tab = 'search' | 'basket' | 'constraints' | 'saved' | 'result'

export default function App() {
  const { state, dispatch } = useStore()
  const config = useConfig()
  const { terms, error: termsError } = useTerms()
  const { courses, error: coursesError } = useCourses(state.termKey)
  const generation = useGeneration(state.termKey, courses, config)
  const [tab, setTab] = useState<Tab>('search')
  const isDesktop = useMediaQuery('(min-width: 1024px)')

  useResolvedTheme(state.theme, isDesktop || tab === 'result' ? '--color-bg' : '--color-surface')

  // ── 보기 상태 (보던 시간표·고정) + 재계산 알림 ──
  const [viewer, setViewer] = useState<ViewerState>(EMPTY_VIEWER)
  const viewerRef = useRef(viewer)
  viewerRef.current = viewer
  const [toast, setToast] = useState<ToastData | null>(null)
  const [toastHeld, setToastHeld] = useState(false)
  const notify = useCallback((message: string, action?: ToastData['action']) => {
    setToastHeld(false)
    setToast({ id: Date.now() + Math.random(), message, action })
  }, [])
  const closeToast = () => {
    setToastHeld(false)
    setToast(null)
  }
  // 항상 최신 학기만 사용. 새 학기 데이터가 올라오면 그 학기로 넘어가고 한 번 알림
  const term = terms?.[0] ?? null
  useEffect(() => {
    if (!term || state.termKey === term.key) return
    if (state.termKey) notify(`${term.label} 강의로 바뀌었어요`)
    dispatch({ type: 'setTerm', termKey: term.key })
  }, [term, state.termKey, dispatch, notify])

  useEffect(() => {
    if (!toast || toastHeld) return
    const t = setTimeout(() => setToast(null), toast.action ? 5000 : 3200)
    return () => clearTimeout(t)
  }, [toast, toastHeld])

  /** 마지막으로 반영한 결과 (변화량 계산·되돌리기용) */
  const lastRef = useRef<{ termKey: string; config: ScheduleConfig; count: number; output: GenerationOutput | null } | null>(null)
  const undoingRef = useRef(false)
  /** 되돌리기 할 때 복원할, 설정을 바꾸기 직전의 보기 상태 */
  const undoViewerRef = useRef<ViewerState | null>(null)

  useEffect(() => {
    if (generation.status === 'idle') {
      lastRef.current = null
      return
    }
    if (generation.status === 'running' || !courses) return
    const prev = lastRef.current
    const output = generation.status === 'done' ? generation.output : null
    if (prev && prev.config === generation.config && prev.termKey === generation.termKey && prev.output === output) return
    const count = output ? output.schedules.length : 0

    // 보던 시간표·고정을 새 결과에 맞춤 (학기가 바뀌면 처음부터)
    const sameTerm = prev?.termKey === generation.termKey
    const viewerBefore = viewerRef.current
    const base = !sameTerm ? EMPTY_VIEWER : undoingRef.current && undoViewerRef.current ? undoViewerRef.current : viewerBefore
    const reconciled = output ? reconcileViewer(base, output.schedules, new Map(courses.map((c) => [c.id, c]))) : null
    if (reconciled) setViewer(reconciled.viewer)

    // 같은 학기에서 설정이 바뀌어 눈에 보이는 변화가 있을 때만 짧게 알림 + 되돌리기
    if (prev && sameTerm && prev.config !== generation.config) {
      const undo = undoingRef.current
      undoingRef.current = false
      const lostView = !undo && !!reconciled?.lostView
      const dropped = reconciled?.droppedPins.length ?? 0
      const what = describeChange(prev.config, generation.config)
      const isListChange = /담음|뺌|옮김/.test(what)
      if (undo || count !== prev.count || lostView || dropped) {
        const message = undo
          ? '되돌렸어요'
          : [
              count === 0
                ? `${what} → 조합 없음`
                : isCapped(prev.count) && isCapped(count)
                  ? // 둘 다 상한(10,000개+)이면 수 변화는 의미 없음 → 무엇이 바뀌었는지만
                    what
                  : // 담기·빼기·옮기기는 무엇이 바뀌었는지 앞에 붙임
                    `${isListChange ? `${what} · ` : ''}조합 ${countLabel(prev.count)} → ${countLabel(count)}`,
              lostView && count > 0 && '보던 시간표 바뀜',
              dropped > 0 && `고정 ${dropped}개 풀림`,
            ]
              .filter(Boolean)
              .join(' · ')
        const prevConfig = prev.config
        notify(
          message,
          undo
            ? undefined
            : {
                label: '되돌리기',
                onClick: () => {
                  undoingRef.current = true
                  undoViewerRef.current = viewerBefore
                  dispatch({ type: 'replaceConfig', config: prevConfig })
                },
              },
        )
      }
    }
    lastRef.current = { termKey: generation.termKey, config: generation.config, count, output }
  }, [generation, courses, dispatch, notify])

  const shownOutput = generation.status === 'done' ? generation.output : generation.status === 'running' ? generation.previous : null
  const currentSchedule = useMemo(() => {
    if (!shownOutput) return null
    return (viewer.key ? shownOutput.schedules.find((x) => scheduleKey(x) === viewer.key) : shownOutput.schedules[0]) ?? null
  }, [shownOutput, viewer.key])
  const currentCredits = currentSchedule?.totalCredits ?? null

  /** 강의 검색에서 펼친 과목·분반을 시간표에 흐릿하게 미리보기 */
  const [preview, setPreview] = useState<PreviewItem[] | null>(null)
  const [barCompact, setBarCompact] = useCollapseOnScroll(!isDesktop, tab)
  const page = useScrollPerTab(tab)
  useEffect(() => {
    if (tab !== 'search') setPreview(null)
  }, [tab])

  const basketCount = config.required.length + config.desired.length

  /** 저장 탭에서 연 시간표 (모바일은 열면 시간표 화면으로) */
  const savedCount = useSaved().length
  const [savedView, setSavedView] = useState<string | null>(null)
  const openSaved = (id: string | null) => {
    setSavedView(id)
    if (id && !isDesktop) setTab('result')
  }
  const resultCount = generation.status === 'done' ? generation.output.schedules.length : null
  const error = termsError || coursesError

  const sidebarTabs: { value: Exclude<Tab, 'result'>; label: ReactNode }[] = [
    { value: 'search', label: '강의 검색' },
    { value: 'basket', label: <>담은 강의{basketCount > 0 && <Count n={basketCount} />}</> },
    { value: 'constraints', label: '조건' },
    { value: 'saved', label: <>저장{savedCount > 0 && <Count n={savedCount} />}</> },
  ]
  const sidebarTab = tab === 'result' ? 'search' : tab

  // PC 사이드바는 패널마다 자체 스크롤, 모바일은 화면 전체가 스크롤 (목록이 떠 있는 바 뒤까지 이어지게)
  const scrollBox = isDesktop ? 'h-full overflow-y-auto overscroll-contain' : undefined
  const panel = (t: Exclude<Tab, 'result'>) =>
    !courses ? (
      <Loading />
    ) : t === 'search' ? (
      <SearchPanel courses={courses} onPreview={setPreview} pageScroll={!isDesktop} />
    ) : t === 'basket' ? (
      <div className={scrollBox}>
        <BasketPanel courses={courses} onBrowse={() => setTab('search')} />
      </div>
    ) : t === 'saved' ? (
      <div className={scrollBox}>
        <SavedPanel courses={courses} activeId={savedView} onOpen={openSaved} notify={notify} />
      </div>
    ) : (
      <div className={scrollBox}>
        <ConstraintsPanel />
      </div>
    )

  const results = courses && (
    <ResultView
      generation={generation}
      courses={courses}
      onAddCourses={() => setTab('search')}
      emptyGrid={isDesktop}
      viewer={viewer}
      onViewerChange={setViewer}
      notify={notify}
      preview={isDesktop ? preview : null}
      savedView={savedView}
      onSavedViewChange={setSavedView}
    />
  )

  const controls = (
    <>
      <ConditionsButton notify={notify} onApplied={() => setSavedView(null)} />
      <ThemeButton />
    </>
  )
  const errorBanner = error && <p className="mx-4 mt-2 rounded-md bg-danger-soft px-4 py-2.5 text-footnote text-danger lg:mx-10">{error}</p>

  if (isDesktop) {
    /* 데스크톱 (macOS 앱 구조): 회색 사이드바 + 흰 메인, 구분선 없이 배경 대비로만 나눔 */
    return (
      <div className="flex h-full">
        <aside className="flex shrink-0 flex-col bg-surface" style={{ width: 'var(--layout-sidebar-width)' }}>
          <div className="flex items-center gap-3 px-6 pt-5 pb-4">
            <Logo />
            <div className="min-w-0">
              <h1 className="truncate text-headline leading-tight font-semibold">시간표 생성기</h1>
              <p className="text-caption leading-tight text-fg-muted">명지대학교{term && ` · ${term.label}`}</p>
            </div>
          </div>
          <div className="px-4 pb-3">
            <Segmented value={sidebarTab} onChange={setTab} options={sidebarTabs} />
          </div>
          {/* 데스크톱은 결과가 바로 옆에 보이므로 요약 바 없이 (정보 중복) */}
          <div className="min-h-0 flex-1">{panel(sidebarTab)}</div>
        </aside>
        {/* 머리글도 같은 스크롤 안에 두어 내용이 유리 아래로 지나감 */}
        <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain [--page:var(--color-bg)]">
          <header className="scroll-edge sticky top-0 z-30 flex items-center justify-end gap-1.5 px-8" style={{ height: 'var(--layout-header-height)' }}>
            {controls}
          </header>
          {errorBanner}
          <main className="px-10 pt-2 pb-12">{results}</main>
        </div>
        <Toast toast={toast} onClose={closeToast} onHold={setToastHeld} className="bottom-8 left-[calc(var(--layout-sidebar-width)+1rem)]" />
      </div>
    )
  }

  /* 모바일 (iOS 앱 구조): 반투명 내비게이션 바 + 떠 있는 캡슐 탭 바 */
  const openTab = (t: Tab) => {
    setBarCompact(false)
    // 지금 탭을 다시 누르면 맨 위로 (iOS 와 같게)
    if (t === tab) page.ref.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    setTab(t)
  }
  return (
    <div
      {...page}
      className={cx(
        'h-full overflow-y-auto overscroll-contain pr-(--safe-right) pl-(--safe-left)',
        tab === 'result' ? 'bg-bg [--page:var(--color-bg)]' : 'bg-surface [--page:var(--color-surface)]',
      )}
    >
      {/* 내용이 유리 아래로 지나감. 검색 탭은 검색창까지 한 덩어리라 유리를 겹치지 않고 불투명하게 */}
      <header className={cx('scroll-edge sticky top-0 z-30 flex h-(--header-space) items-center gap-2.5 px-4 pt-(--safe-top)', tab === 'search' && 'scroll-edge-solid')}>
        <Logo />
        <h1 className="hidden text-headline font-semibold min-[420px]:block">시간표 생성기</h1>
        {term && <span className="min-w-0 truncate text-caption text-fg-muted">{term.label}</span>}
        <div className="ml-auto flex shrink-0 items-center gap-1 pointer-coarse:gap-2">{controls}</div>
      </header>
      {errorBanner}
      <div className={cx(tab !== 'search' && 'pt-2', tab === 'result' ? 'pb-[calc(var(--bar-bottom)_+_6rem)]' : 'pb-[calc(var(--bar-bottom)_+_10rem)]')}>
        {tab === 'result' ? <div className="px-4">{results}</div> : panel(tab)}
      </div>
      {tab !== 'result' && (
        <ResultSummary generation={generation} credits={currentCredits} variant="floating" compact={barCompact} onOpen={() => openTab('result')} />
      )}
      <Toast
        toast={toast}
        onClose={closeToast}
        onHold={setToastHeld}
        className={
          barCompact
            ? 'bottom-[calc(var(--bar-bottom-compact)_+_3.25rem)]'
            : tab === 'result'
              ? 'bottom-[calc(var(--bar-bottom)_+_5rem)]'
              : 'bottom-[calc(var(--bar-bottom)_+_8.5rem)]'
        }
      />
      {/* 떠 있는 바 뒤로 내용이 부드럽게 사라지도록 아래쪽을 배경색으로 흐리게 */}
      <div
        aria-hidden
        className={cx(
          'pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-linear-to-t to-transparent transition-[height] duration-500 ease-ios',
          tab === 'result' ? 'from-bg' : 'from-surface',
          barCompact ? 'h-[calc(var(--bar-bottom)_+_5rem)]' : tab === 'result' ? 'h-[calc(var(--bar-bottom)_+_6rem)]' : 'h-[calc(var(--bar-bottom)_+_9rem)]',
        )}
      />
      {/* 아래로 스크롤하면 탭 바는 얇아지고(탭은 그대로) 요약 바는 숨김 — 위로 스크롤하거나 누르면 원래대로 */}
      <nav
        className={cx(
          'glass fixed z-30 grid rounded-full transition-[left,right,bottom,height,padding] duration-500 ease-ios',
          // 접혀도 탭은 모두 그대로, 높이·폭만 줄고 이름 글자가 사라짐
          // 좌우 폭은 85%로(양옆에서 7.5%씩), 높이는 64→44
          barCompact
            ? 'right-[calc(var(--bar-right)_+_(100%_-_2rem)_*_0.075)] bottom-(--bar-bottom-compact) left-[calc(var(--bar-left)_+_(100%_-_2rem)_*_0.075)] h-11 grid-cols-5 p-0.5'
            : 'right-(--bar-right) bottom-(--bar-bottom) left-(--bar-left) h-16 grid-cols-5 p-1',
        )}
      >
        <NavItem compact={barCompact} active={tab === 'search'} onClick={() => openTab('search')} icon={<Search size={20} />} label="검색" />
        <NavItem compact={barCompact} active={tab === 'basket'} onClick={() => openTab('basket')} icon={<BookOpen size={20} />} label="담은 강의" badge={basketCount || undefined} />
        <NavItem compact={barCompact} active={tab === 'constraints'} onClick={() => openTab('constraints')} icon={<SlidersHorizontal size={20} />} label="조건" />
        <NavItem compact={barCompact} active={tab === 'saved'} onClick={() => openTab('saved')} icon={<Bookmark size={20} />} label="저장" />
        <NavItem
          compact={barCompact}
          active={tab === 'result'}
          onClick={() => openTab('result')}
          icon={generation.status === 'running' ? <Loader2 size={20} className="animate-spin" /> : <CalendarRange size={20} />}
          label="시간표"
          alert={(generation.status === 'error' && generation.expected) || resultCount === 0 ? '조합 없음' : undefined}
        />
      </nav>
    </div>
  )
}

function Logo() {
  return (
    <div className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent shadow-sm">
      <svg viewBox="0 0 32 32" className="size-[22px]" aria-hidden>
        <rect x="5" y="6" width="9" height="8" rx="2.5" fill="white" />
        <rect x="18" y="6" width="9" height="14" rx="2.5" fill="white" opacity=".75" />
        <rect x="5" y="18" width="9" height="8" rx="2.5" fill="white" opacity=".75" />
      </svg>
    </div>
  )
}

function Count({ n }: { n: number }) {
  return <span className="text-caption font-semibold text-accent-fg tabular-nums">{n}</span>
}

function NavItem({ active, onClick, icon, label, badge, alert, compact }: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
  /** 담은 수 */
  badge?: number
  /** 봐야 할 문제가 있을 때만 (빨간 !) */
  alert?: string
  /** 작아진 탭 바: 아이콘만 (이름은 사라짐) */
  compact?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active}
      aria-label={[label, badge && `${badge}개`, alert].filter(Boolean).join(', ')}
      className={cx(
        'press relative flex flex-col items-center justify-center rounded-full font-semibold transition-[gap,font-size,background-color,color,scale] duration-300 ease-ios active:scale-95',
        compact ? 'gap-0 text-[0px] [&_svg]:size-[18px]' : 'gap-0.5 text-micro',
        active ? 'bg-accent-soft text-accent-fg' : 'text-fg-muted active:bg-surface-hover',
      )}
    >
      {icon}
      <span className={cx('transition-opacity duration-300', compact && 'opacity-0')}>{label}</span>
      {(badge !== undefined || alert) && (
        <span
          className={cx(
            'absolute left-1/2 min-w-4 rounded-full px-1 text-center text-micro leading-4 font-semibold tabular-nums shadow-sm transition-all duration-500 ease-ios',
            alert ? 'bg-danger text-bg' : 'bg-accent text-fg-on-accent',
            compact ? 'top-0.5 ml-2' : 'top-1.5 ml-2.5',
          )}
        >
          {alert ? '!' : badge}
        </span>
      )}
    </button>
  )
}

function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-label text-fg-muted">
      <Loader2 size={16} className="animate-spin" /> 강의 데이터를 불러오는 중…
    </div>
  )
}

function ThemeButton() {
  const { state, dispatch } = useStore()
  // 시스템 다음은 지금과 반대 밝기부터 → 누르면 항상 화면이 바뀜
  const order: ThemePref[] = window.matchMedia('(prefers-color-scheme: dark)').matches ? ['system', 'light', 'dark'] : ['system', 'dark', 'light']
  const icon = { system: <Monitor size={16} />, light: <Sun size={16} />, dark: <Moon size={16} /> }[state.theme]
  const label = { system: '시스템 테마', light: '라이트 테마', dark: '다크 테마' }[state.theme]
  return (
    <IconButton label={`${label} (눌러서 변경)`} onClick={() => dispatch({ type: 'setTheme', theme: order[(order.indexOf(state.theme) + 1) % 3] })}>
      {icon}
    </IconButton>
  )
}

/** 모바일: 탭마다 보던 스크롤 위치를 기억 (화면 전체가 하나의 스크롤이라 그냥 두면 옆 탭 위치가 따라옴) */
function useScrollPerTab(tab: Tab) {
  const ref = useRef<HTMLDivElement>(null)
  const positions = useRef<Partial<Record<Tab, number>>>({})
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = positions.current[tab] ?? 0
  }, [tab])
  return {
    ref,
    onScroll: (e: UIEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) positions.current[tab] = e.currentTarget.scrollTop
    },
  }
}

/** 모바일 탭 바 접기: 아래로 스크롤하면 접고, 위로 스크롤하거나 맨 위에 오면 펼침 (탭을 바꾸면 펼침) */
function useCollapseOnScroll(enabled: boolean, resetKey: unknown) {
  const [compact, setCompact] = useState(false)
  const resetAt = useRef(0)
  useLayoutEffect(() => {
    resetAt.current = performance.now()
    setCompact(false)
  }, [resetKey])
  useEffect(() => {
    if (!enabled) return
    // 패널마다 스크롤 영역이 달라서 문서 전체의 scroll 을 캡처 단계에서 받음
    const last = new WeakMap<EventTarget, number>()
    const onScroll = (e: Event) => {
      const el = e.target instanceof Element ? e.target : document.scrollingElement
      if (!el) return
      const y = el.scrollTop
      const prev = last.get(el) ?? y
      last.set(el, y)
      // 탭을 바꾸며 스크롤 위치가 되살아난 것은 사용자의 스크롤이 아님
      if (performance.now() - resetAt.current < 150) return
      if (y < 24) setCompact(false)
      else if (y - prev > 6) setCompact(true)
      else if (prev - y > 6) setCompact(false)
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', onScroll, { capture: true })
  }, [enabled])
  return [compact, setCompact] as const
}

/** system 이면 OS 설정을 따라 data-theme 을 light/dark 로 맞추고, 브라우저 위쪽 색도 화면 배경과 같게 */
function useResolvedTheme(pref: ThemePref, pageColor: '--color-bg' | '--color-surface') {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const root = document.documentElement
    let fading: number | undefined
    const apply = () => {
      const theme = pref === 'system' ? (media.matches ? 'dark' : 'light') : pref
      // 밝기가 갑자기 바뀌지 않게 잠깐만 색을 이어 줌 (처음 열 때는 바로)
      if (root.dataset.theme && root.dataset.theme !== theme) {
        root.classList.add('theme-fade')
        clearTimeout(fading)
        fading = window.setTimeout(() => root.classList.remove('theme-fade'), 250)
      }
      root.dataset.theme = theme
      const color = getComputedStyle(root).getPropertyValue(pageColor).trim()
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => (m.content = color))
      document.body.style.backgroundColor = `var(${pageColor})`
    }
    apply()
    media.addEventListener('change', apply)
    return () => {
      media.removeEventListener('change', apply)
      clearTimeout(fading)
      root.classList.remove('theme-fade')
    }
  }, [pref, pageColor])
}
