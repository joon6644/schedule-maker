/**
 * 손가락을 따라오는 움직임의 기반 (.claude/skills/apple-design)
 * - 놓은 순간의 속도를 이어받는 스프링, 언제든 다시 잡을 수 있음
 * - 튕김 없음(감쇠비 1.0)
 */
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

/** 놓은 뒤 관성으로 더 갈 거리 (px). velocity 는 px/s */
export function project(velocity: number, deceleration = 0.998) {
  return ((velocity / 1000) * deceleration) / (1 - deceleration)
}

/** 끝을 넘겨 당기면 점점 덜 따라옴 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot))
}

/** 옆으로 민 거리·속도로 넘길 방향 결정: 1 = 다음, -1 = 이전, 0 = 제자리 */
export function pageDirection(offset: number, velocity: number, width: number): -1 | 0 | 1 {
  const end = offset + project(velocity)
  // 되돌아가는 방향으로 튕기면 반대쪽으로 넘기지 않고 제자리로
  if (Math.abs(end) < width / 2 || Math.sign(end) !== Math.sign(offset)) return 0
  return end < 0 ? 1 : -1
}

/** t초 뒤의 임계 감쇠 스프링: 목표까지 남은 거리와 속도 */
export function springAt(distance: number, velocity: number, response: number, t: number) {
  const w = (2 * Math.PI) / response
  // 목표를 지나칠 만큼 빠르면 지나치지 않을 속도까지만
  const v0 = distance * velocity < 0 && Math.abs(velocity) > w * Math.abs(distance) ? -w * distance : velocity
  const c = v0 + w * distance
  const decay = Math.exp(-w * t)
  return { distance: (distance + c * t) * decay, velocity: (v0 - w * c * t) * decay }
}

/** 화면에 바로 반영되는 값. to() 도중에 set()·to() 를 불러도 지금 위치에서 이어짐 */
export class Spring {
  value = 0
  running = false
  private frame = 0
  private apply: (value: number) => void
  private epsilon: number

  constructor(apply: (value: number) => void, epsilon = 0.5) {
    this.apply = apply
    this.epsilon = epsilon
  }

  set(value: number) {
    this.stop()
    this.value = value
    this.apply(value)
  }

  stop() {
    cancelAnimationFrame(this.frame)
    this.running = false
  }

  to(target: number, { velocity = 0, response = 0.35 } = {}, onRest?: () => void) {
    this.stop()
    this.running = true
    const from = this.value - target
    let start: number | null = null
    const tick = (now: number) => {
      start ??= now
      const s = springAt(from, velocity, response, (now - start) / 1000)
      const done = Math.abs(s.distance) < this.epsilon && Math.abs(s.velocity) < this.epsilon * 20
      this.value = done ? target : target + s.distance
      this.apply(this.value)
      if (!done) this.frame = requestAnimationFrame(tick)
      else {
        this.running = false
        onRest?.()
      }
    }
    this.frame = requestAnimationFrame(tick)
  }
}

/** 컴포넌트가 사는 동안 하나만 쓰는 스프링 */
export function useSpring(apply: (value: number) => void, epsilon?: number) {
  const latest = useRef(apply)
  latest.current = apply
  const ref = useRef<Spring>(null)
  ref.current ??= new Spring((v) => latest.current(v), epsilon)
  useEffect(() => () => ref.current?.stop(), [])
  return ref.current
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 이만큼 움직여야 끌기로 봄 (그 전에는 누르기·스크롤) */
const THRESHOLD = 10
/** 놓을 때 속도를 재는 구간 */
const VELOCITY_WINDOW = 100

interface DragOptions {
  axis: 'x' | 'y'
  /** 마우스로도 끌 수 있는지 (기본: 터치·펜만) */
  mouse?: boolean
  /** 손을 댄 순간. true 를 돌려주면 (움직이던 것을 잡은 경우) 바로 끌기 시작 */
  onGrab: () => boolean
  onDrag: (distance: number) => void
  onRelease: (velocity: number) => void
}

/** 한 방향 끌기. 반대 방향이면 바로 포기해서 스크롤을 막지 않음 */
export function useDrag({ axis, mouse, onGrab, onDrag, onRelease }: DragOptions) {
  const drag = useRef<{ id: number; x: number; y: number; active: boolean; samples: { at: number; pos: number }[] } | null>(null)
  const releasedAt = useRef(-Infinity)
  const along = (e: PointerEvent) => (axis === 'x' ? e.clientX : e.clientY)

  const end = (e: PointerEvent, cancelled: boolean) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.active) return
    if (!cancelled) releasedAt.current = e.timeStamp
    const recent = [...d.samples, { at: e.timeStamp, pos: along(e) }].filter((s) => e.timeStamp - s.at < VELOCITY_WINDOW)
    const [first, last] = [recent[0], recent[recent.length - 1]]
    const elapsed = last.at - first.at
    onRelease(cancelled || elapsed <= 0 ? 0 : ((last.pos - first.pos) / elapsed) * 1000)
  }

  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && (!mouse || e.button !== 0))) return
      const active = onGrab()
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, active, samples: [] }
      if (active) e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      if (!d.active) {
        const [dx, dy] = [Math.abs(e.clientX - d.x), Math.abs(e.clientY - d.y)]
        if (Math.max(dx, dy) < THRESHOLD) return
        if (axis === 'x' ? dx <= dy : dy <= dx) {
          drag.current = null
          return
        }
        // 여기서부터 1:1 (문턱만큼 튀지 않게 기준점을 옮김)
        Object.assign(d, { active: true, x: e.clientX, y: e.clientY })
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      d.samples.push({ at: e.timeStamp, pos: along(e) })
      if (d.samples.length > 20) d.samples.shift()
      onDrag(along(e) - (axis === 'x' ? d.x : d.y))
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => end(e, false),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => end(e, true),
    /** 끌고 놓은 자리의 강의가 눌리지 않게 */
    onClickCapture: (e: MouseEvent) => {
      if (e.detail > 0 && e.timeStamp - releasedAt.current < 350) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
  }
}
