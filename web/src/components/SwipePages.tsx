import { useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { pageDirection, prefersReducedMotion, rubberband, useDrag, useSpring } from '../lib/motion'
import { useMediaQuery } from '../lib/useMediaQuery'
import { cx } from './ui'

/** 이웃 장과의 간격 (px). 화면 여백(16px)보다 넓어 가만히 있을 때 옆 장이 보이지 않음 */
const GAP = 32

/**
 * 터치로 옆으로 넘기는 장: 손가락을 1:1로 따라오고, 놓으면 그 속도로 이어서 넘어감
 * 넘어가는 중에도 다시 잡을 수 있음. 세로 스크롤은 브라우저가 그대로 처리
 */
export function SwipePages({ total, go, page, className }: {
  total: number
  go: (delta: number) => void
  /** 지금 장(0)과 양옆(-1, 1) */
  page: (offset: -1 | 0 | 1) => ReactNode
  className?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const spring = useSpring((x) => {
    if (track.current) track.current.style.transform = x ? `translateX(${x}px)` : ''
  })
  const base = useRef(0)
  /** 밀어서 넘긴 횟수 = 장의 key. 넘겨도 화면에 있던 장이 그대로 남아 깜박이지 않음 */
  const [turn, setTurn] = useState(0)
  const touch = useMediaQuery('(any-pointer: coarse)')
  const offsets = touch && total > 1 ? ([-1, 0, 1] as const) : ([0] as const)
  const width = () => (track.current?.offsetWidth ?? 0) + GAP

  const drag = useDrag({
    axis: 'x',
    onGrab: () => {
      const moving = spring.running
      spring.stop()
      base.current = spring.value
      return moving
    },
    onDrag: (distance) => {
      const x = base.current + distance
      spring.set(total > 1 ? x : rubberband(x, width()))
    },
    onRelease: (velocity) => {
      const direction = total > 1 ? pageDirection(spring.value, velocity, width()) : 0
      if (direction) {
        // 먼저 장을 바꾸고 같은 프레임에서 위치를 옮김 → 화면은 그대로, 목표는 항상 0
        flushSync(() => {
          go(direction)
          setTurn((t) => t + direction)
        })
        spring.set(spring.value + direction * width())
      }
      if (prefersReducedMotion()) {
        spring.set(0)
        if (direction) track.current?.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease-out' })
      } else spring.to(0, { velocity })
    },
  })

  return (
    <div className={cx('-mx-4 touch-pan-y touch-pinch-zoom overflow-x-clip px-4 lg:mx-0 lg:px-0', className)} {...drag}>
      <div ref={track} className="relative">
        {offsets.map((o) => (
          <div
            key={turn + o}
            inert={o !== 0}
            className={o === 0 ? undefined : 'absolute top-0 w-full'}
            style={o === 0 ? undefined : { left: `calc(${o} * (100% + ${GAP}px))` }}
          >
            {page(o)}
          </div>
        ))}
      </div>
    </div>
  )
}
