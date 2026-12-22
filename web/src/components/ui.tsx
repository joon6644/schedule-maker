/**
 * 기본 UI 컴포넌트 — 새 화면은 먼저 여기 있는 컴포넌트를 조합한다
 *
 * Apple 스타일 원칙: 테두리·구분선 없음, 캡슐 버튼, 채워진(fill) 입력 컨트롤, 그룹은 배경 대비로만 구분
 */
import { Minus, Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { prefersReducedMotion, project, rubberband, useDrag, useSpring } from '../lib/motion'
import { useMediaQuery } from '../lib/useMediaQuery'

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

/** 닫힐 때 나가는 움직임이 끝날 때까지 남겨 둠 */
function usePresence(open: boolean, ms = 140) {
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  useEffect(() => {
    if (open) return
    const t = setTimeout(() => setShown(false), ms)
    return () => clearTimeout(t)
  }, [open, ms])
  return shown
}

/** 닫으면 열기 전에 초점이 있던 곳으로 (키보드로 쓸 때 자리를 잃지 않게) */
function useReturnFocus(open: boolean) {
  const opener = useRef<Element | null>(null)
  const wasOpen = useRef(false)
  if (open && !wasOpen.current) opener.current = document.activeElement
  wasOpen.current = open
  useEffect(() => {
    if (!open) return
    return () => {
      const now = document.activeElement
      if (now && now !== document.body && !now.closest('[inert]')) return
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true })
    }
  }, [open])
}

/** 누르고 있으면 계속 반복 (iOS 스테퍼처럼). 짧게 누르면 한 번 */
export function useHold(step: () => void, disabled = false) {
  const latest = useRef(step)
  latest.current = step
  const timer = useRef<number | undefined>(undefined)
  const repeated = useRef(false)
  const stop = () => clearTimeout(timer.current)
  // 끝 값에 닿아 버튼이 꺼지면 손을 떼는 신호가 오지 않으므로 직접 멈춤
  useEffect(() => {
    if (disabled) stop()
  }, [disabled])
  useEffect(() => stop, [])
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return
      repeated.current = false
      const tick = () => {
        repeated.current = true
        latest.current()
        timer.current = window.setTimeout(tick, 100)
      }
      stop()
      timer.current = window.setTimeout(tick, 450)
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: MouseEvent) => repeated.current && e.preventDefault(),
    onClick: (e: MouseEvent) => {
      if (repeated.current && e.detail > 0) return
      latest.current()
    },
  }
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md'

/**
 * 버튼 위계 (Material 3 / Apple HIG): 한 영역에 primary 는 하나만
 * - primary: 가장 중요한 동작 (강조색 채움)
 * - secondary: 그 밖의 동작 (중립 회색 채움)
 * - ghost: 보조·취소·링크성 동작 (글자만)
 */
const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-fg-on-accent hover:bg-accent-hover disabled:bg-surface-sunken disabled:text-fg-muted',
  secondary: 'bg-surface-sunken text-fg hover:brightness-95',
  ghost: 'text-accent-fg hover:bg-surface-hover',
  danger: 'text-danger hover:bg-danger-soft',
}
const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-7 px-3 text-footnote gap-1',
  md: 'h-9 px-4 text-subhead gap-1.5',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <button
      type="button"
      className={cx(
        'hit press inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap transition active:scale-[0.97] disabled:pointer-events-none',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    />
  )
}

export function IconButton({
  label,
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'hit press inline-flex shrink-0 items-center justify-center rounded-full text-fg-muted transition hover:bg-surface-hover hover:text-fg active:scale-95 active:bg-surface-sunken disabled:pointer-events-none disabled:opacity-30',
        size === 'sm' ? 'size-7' : 'size-9',
        className,
      )}
      {...props}
    />
  )
}

/** 배지는 세 가지만: 중립(기본) · 강조(필수처럼 중요한 것 하나) · 경고 */
type BadgeTone = 'neutral' | 'accent' | 'warning'
const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-sunken text-fg-muted',
  accent: 'bg-accent-soft text-accent-fg',
  warning: 'bg-warning-soft text-warning',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex h-[1.125rem] items-center gap-0.5 rounded-full px-1.5 text-caption2 font-semibold whitespace-nowrap', badgeTones[tone], className)}>
      {children}
    </span>
  )
}

/** iOS UISegmentedControl */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  size = 'md',
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (value: T) => void
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div role="tablist" className={cx('flex rounded-[9px] bg-surface-sunken p-[2px]', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'hit press flex flex-1 items-center justify-center gap-1.5 rounded-[7px] font-medium whitespace-nowrap transition duration-200 active:opacity-60',
            size === 'sm' ? 'h-[26px] px-2.5 text-caption pointer-coarse:h-8 pointer-coarse:text-footnote' : 'h-8 px-3 text-footnote',
            o.value === value ? 'bg-thumb text-fg shadow-md' : 'text-fg-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** iOS 설정 앱의 inset grouped 섹션: 머리글(밖) + 둥근 그룹 + 바닥글(밖) */
export function Section({ title, footer, action, children, className, flush }: {
  title?: ReactNode
  footer?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  /** 리스트 행(ListRow)을 담을 때: 안쪽 여백 없이 */
  flush?: boolean
}) {
  return (
    <section className={className}>
      {(title || action) && (
        <header className="flex items-end justify-between gap-3 px-4 pb-1.5">
          {title && <h3 className="text-footnote font-medium text-fg-muted">{title}</h3>}
          {action}
        </header>
      )}
      <div className={cx('rounded-lg bg-surface-raised', flush ? 'py-1' : 'p-4')}>{children}</div>
      {footer && <p className="px-4 pt-1.5 text-caption leading-relaxed text-fg-muted">{footer}</p>}
    </section>
  )
}

export interface ToastData {
  id: number
  message: ReactNode
  action?: { label: string; onClick: () => void }
}

/** 화면 아래 떠 있는 캡슐 알림 (선택적으로 '되돌리기' 같은 동작 하나) */
export function Toast({ toast, onClose, onHold, className }: {
  toast: ToastData | null
  onClose: () => void
  /** 가리키거나 초점이 있는 동안은 사라지지 않게 */
  onHold: (held: boolean) => void
  className?: string
}) {
  const last = useRef(toast)
  if (toast) last.current = toast
  const shown = usePresence(!!toast)
  if (!shown || !last.current) return null
  const { id, message, action } = last.current
  return (
    <div
      key={id}
      role="status"
      inert={!toast}
      data-closing={!toast || undefined}
      onPointerEnter={() => onHold(true)}
      onPointerLeave={() => onHold(false)}
      onFocus={() => onHold(true)}
      onBlur={() => onHold(false)}
      aria-live="polite"
      className={cx(
        // 좌우 16px 안에서 가운데 정렬 (left-1/2 기준이면 좁은 화면에서 폭이 절반으로 줄어듦)
        // 동작 버튼이 없으면 좌우 여백을 같게, 있으면 버튼 쪽만 좁게
        'animate-toast fixed inset-x-4 z-50 mx-auto flex w-fit max-w-xl items-center gap-2 rounded-[22px] bg-toast py-1.5 text-footnote leading-snug font-medium text-toast-fg shadow-lg',
        action ? 'pr-1.5 pl-4' : 'px-4',
        className,
      )}
    >
      {/* 띄어쓰기 없는 긴 과목명도 캡슐 밖으로 넘치지 않게 */}
      <span className="min-w-0 py-1 text-center break-keep [overflow-wrap:anywhere]">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.onClick()
            onClose()
          }}
          className="hit press shrink-0 rounded-full bg-toast-fg/15 px-3 py-1 font-semibold text-toast-fg transition hover:bg-toast-fg/25 active:scale-[0.97]"
        >
          {action.label}
        </button>
      )}
    </div>
  )
}

/** 목록 행의 삭제: 평소엔 회색, 가리키면 빨강 (빨간 동그라미를 늘어놓지 않음) */
export function RemoveButton({ label = '삭제', onClick }: { label?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="hit press flex size-7 shrink-0 items-center justify-center rounded-full text-fg-subtle transition hover:bg-danger-soft hover:text-danger active:scale-90"
    >
      <X size={15} strokeWidth={2.2} />
    </button>
  )
}

/** 목록 끝의 '+ 추가' 행 (강조색 글자) */
export function AddRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press flex min-h-11 w-full items-center gap-2 px-4 text-left text-subhead font-medium text-accent-fg transition hover:bg-surface-hover active:opacity-60"
    >
      <Plus size={17} strokeWidth={2.2} />
      {label}
    </button>
  )
}

/**
 * 버튼 아래 떠서 열리는 작은 창 — 바깥을 누르거나 Esc 면 닫힘 (주변 레이아웃을 밀지 않음)
 * 넓은 화면은 버튼의 오른쪽 끝에, 좁은 화면은 가장 가까운 relative 부모(버튼 묶음)의 오른쪽 끝에 맞춤
 * → 버튼이 화면 가운데쯤 있어도 창 왼쪽이 화면 밖으로 잘리지 않게
 */
export function Popover({ open, onClose, trigger, children, className }: {
  open: boolean
  onClose: () => void
  trigger: ReactNode
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const shown = usePresence(open)
  useReturnFocus(open)
  useEffect(() => {
    if (!open) return
    const onDown = (e: globalThis.PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  return (
    <div ref={ref} className="sm:relative">
      {trigger}
      {shown && <div inert={!open} data-closing={!open || undefined} className={cx('animate-popover absolute top-full right-0 z-40 origin-top sm:origin-top-right mt-2 w-64 rounded-lg bg-surface-raised p-3 shadow-lg', className)}>{children}</div>}
    </div>
  )
}

/**
 * 가운데(모바일은 아래) 뜨는 대화상자 — 배경을 누르거나 Esc 면 닫힘
 * 모바일은 아래에서 올라오고, 윗부분을 끌어내리면 닫힘 (들어온 길로 나감)
 * body 로 portal: 반투명 헤더(backdrop-filter) 안에서 열어도 화면 전체를 덮도록
 */
export function Dialog(props: DialogProps) {
  const [mounted, setMounted] = useState(props.open)
  if (props.open && !mounted) setMounted(true)
  return mounted ? <DialogWindow {...props} onExited={() => setMounted(false)} /> : null
}

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

function DialogWindow({ open, onClose, onExited, title, children }: DialogProps & { onExited: () => void }) {
  const scrim = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const sheet = !useMediaQuery('(min-width: 640px)')
  /** 0 = 다 열림, 1 = 다 닫힘 */
  const spring = useSpring((closed) => {
    if (!scrim.current || !panel.current) return
    const slide = sheet && !prefersReducedMotion()
    scrim.current.style.opacity = `${1 - Math.max(0, closed)}`
    panel.current.style.opacity = slide ? '' : `${1 - closed}`
    panel.current.style.transform = slide ? `translateY(${closed * 100}%)` : prefersReducedMotion() ? '' : `scale(${1 - closed * 0.03})`
  }, 0.002)
  useReturnFocus(open)
  const entered = useRef(false)
  const releaseVelocity = useRef(0)
  const exited = useRef(onExited)
  exited.current = onExited

  useLayoutEffect(() => {
    if (!entered.current) {
      spring.set(1)
      panel.current?.focus({ preventScroll: true })
    }
    entered.current = true
    spring.to(open ? 0 : 1, { velocity: releaseVelocity.current, response: sheet ? 0.3 : 0.18 }, () => !open && exited.current())
    releaseVelocity.current = 0
    // 열고 닫을 때만. 창 크기가 바뀌었다고 다시 움직이지 않음
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const base = useRef(0)
  const height = () => panel.current?.offsetHeight || 1
  const drag = useDrag({
    axis: 'y',
    mouse: true,
    onGrab: () => {
      const moving = spring.running
      spring.stop()
      base.current = spring.value
      return moving
    },
    onDrag: (distance) => {
      const y = base.current * height() + distance
      spring.set((y < 0 ? rubberband(y, height()) : y) / height())
    },
    onRelease: (velocity) => {
      if (spring.value * height() + project(velocity) > height() / 2) {
        releaseVelocity.current = velocity / height()
        onClose()
      } else spring.to(0, { velocity: velocity / height(), response: 0.3 })
    },
  })

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  return createPortal(
    <div inert={!open} className={cx('fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6', !open && 'pointer-events-none')}>
      <div ref={scrim} className="absolute inset-0 bg-overlay" onClick={onClose} />
      {/* 크기 고정: 내용이 바뀌어도 창이 커졌다 작아졌다 하지 않게, 넘치면 안에서 스크롤 */}
      <div
        ref={panel}
        role="dialog"
        tabIndex={-1}
        style={{ outline: 'none' }}
        aria-modal="true"
        aria-label={title}
        // after: 위로 당겨도 아래에 빈틈이 보이지 않게
        className="relative flex h-[min(32.5rem,85dvh)] w-full flex-col rounded-t-2xl bg-surface shadow-lg after:absolute after:inset-x-0 after:top-full after:h-1/2 after:bg-surface sm:w-[26.25rem] sm:rounded-2xl sm:after:hidden"
      >
        {/* 끌어내리는 손잡이 겸 제목 */}
        <header className="relative flex shrink-0 touch-none items-center justify-between px-5 pt-5 pb-3 sm:touch-auto sm:pt-4" {...(sheet ? drag : {})}>
          <span aria-hidden className="absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-border-strong sm:hidden" />
          <h2 className="text-headline font-semibold">{title}</h2>
          <IconButton label="닫기" size="sm" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem_+_var(--safe-bottom))] sm:pb-4">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

interface ConfirmProps {
  open: boolean
  title: ReactNode
  detail?: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** 작은 확인 팝업 — 다른 창 위에 한 겹 더 뜸. Esc·배경 = 취소 (뒤 창은 그대로) */
export function ConfirmDialog({ open, title, detail, confirmLabel, onConfirm, onCancel }: ConfirmProps) {
  // 닫히는 동안 글자가 먼저 사라지지 않게 마지막 내용을 유지
  const last = useRef({ title, detail })
  if (open) last.current = { title, detail }
  useReturnFocus(open)
  const shown = usePresence(open)
  useEffect(() => {
    if (!open) return
    // 캡처 단계에서 먼저 받아 뒤의 대화상자까지 Esc 로 닫히지 않게
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onCancel()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [open, onCancel])
  if (!shown) return null
  return createPortal(
    <div
      inert={!open}
      data-closing={!open || undefined}
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-overlay p-6"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div role="alertdialog" aria-modal="true" data-closing={!open || undefined} className="animate-popover w-full max-w-[18.75rem] rounded-2xl bg-surface-raised p-5 shadow-lg">
        <p className="text-callout font-semibold break-keep">{last.current.title}</p>
        {last.current.detail && <p className="mt-1 text-footnote text-fg-muted">{last.current.detail}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button onClick={onCancel}>취소</Button>
          <Button variant="primary" autoFocus onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** 이름 입력 + 취소/저장 (Popover 안에서 사용). 같은 이름이 있으면 덮어쓸지 한 번 묻는다 */
export function NameForm({ initial, taken, onSubmit, onCancel }: {
  initial: string
  /** 이미 있는 이름인지 */
  taken?: (name: string) => boolean
  onSubmit: (name: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial)
  const [confirming, setConfirming] = useState(false)
  const value = name.trim() || initial

  if (confirming) {
    return (
      <div className="space-y-3">
        <p className="text-label leading-snug">
          <span className="font-semibold">{value}</span>
          <br />
          같은 이름이 있어요. 덮어쓸까요?
        </p>
        <div className="flex justify-end gap-1.5">
          {/* 되돌릴 수 없는 동작이라 강조하지 않고, Enter 를 연달아 눌러도 덮어쓰지 않게 초점은 취소에 */}
          <Button variant="ghost" size="sm" autoFocus onClick={() => setConfirming(false)}>
            취소
          </Button>
          <Button variant="danger" size="sm" onClick={() => onSubmit(value)}>
            덮어쓰기
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (taken?.(value)) setConfirming(true)
        else onSubmit(value)
      }}
    >
      <input
        name="name"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.target.select()}
        maxLength={30}
        enterKeyHint="done"
        autoComplete="off"
        aria-label="이름"
        className="h-9 w-full rounded-md bg-surface-sunken px-3 text-subhead outline-none focus:ring-2 focus:ring-accent-soft"
      />
      <div className="flex justify-end gap-1.5">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          취소
        </Button>
        <Button variant="primary" size="sm" type="submit">
          저장
        </Button>
      </div>
    </form>
  )
}

/** '조건 1', '조건 2' … 처럼 이어지는 다음 기본 이름 */
export function nextName(prefix: string, names: string[]) {
  const pattern = new RegExp(`^${prefix} (\\d+)$`)
  const used = names.map((n) => n.match(pattern)?.[1]).filter(Boolean).map(Number)
  return `${prefix} ${Math.max(0, ...used) + 1}`
}

/** iOS UISwitch */
export function Switch({ checked, onChange, label, disabled }: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  /** 회색으로 잠금 (켜 둔 값은 손잡이 위치로 남김) */
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('hit relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200', checked && !disabled ? 'bg-toggle' : 'bg-surface-sunken')}
    >
      <span
        className={cx(
          'absolute top-[2px] left-[2px] size-[27px] rounded-full bg-fg-on-accent transition duration-200',
          disabled ? 'opacity-50' : 'shadow-md',
          checked && 'translate-x-5',
        )}
      />
    </button>
  )
}

/** inset grouped 리스트의 한 행: 왼쪽 라벨, 오른쪽 컨트롤 */
export function ListRow({ label, detail, children }: { label: ReactNode; detail?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 px-4 py-1.5">
      <div className="min-w-0">
        <p className="text-subhead">{label}</p>
        {detail && <p className="text-caption text-fg-muted">{detail}</p>}
      </div>
      {children}
    </div>
  )
}

/** iOS UIStepper: 값 + [− | +]. 누르고 있으면 계속 바뀜 */
export function Stepper({ value, min, max, onChange, label }: {
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  label: string
}) {
  const less = useHold(() => value > min && onChange(value - 1), value <= min)
  const more = useHold(() => value < max && onChange(value + 1), value >= max)
  const button = 'hit press flex h-full w-10 items-center justify-center text-fg transition active:opacity-50 disabled:text-fg-subtle disabled:opacity-60 pointer-coarse:w-11'
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <span className="w-7 text-right text-headline font-semibold tabular-nums">{value}</span>
      <div className="flex h-8 items-center rounded-sm bg-surface-sunken pointer-coarse:h-9">
        <button type="button" aria-label={`${label} 줄이기`} disabled={value <= min} className={button} {...less}>
          <Minus size={16} strokeWidth={2.4} />
        </button>
        <button type="button" aria-label={`${label} 늘리기`} disabled={value >= max} className={button} {...more}>
          <Plus size={16} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  )
}

export function EmptyState({ icon, title, description, action }: {
  icon: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 text-fg-subtle">{icon}</div>
      <p className="text-headline font-semibold text-fg">{title}</p>
      {description && <p className="mt-1.5 max-w-80 text-label leading-relaxed text-fg-muted break-keep text-balance">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
