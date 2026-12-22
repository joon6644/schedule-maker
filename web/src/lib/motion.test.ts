import { describe, expect, it } from 'vitest'
import { pageDirection, project, rubberband, springAt } from './motion'

describe('손가락을 따라오는 움직임', () => {
  it('짧아도 빠르게 튕기면 넘어가고, 천천히 조금 밀면 제자리', () => {
    expect(pageDirection(-40, -600, 360)).toBe(1)
    expect(pageDirection(40, 600, 360)).toBe(-1)
    expect(pageDirection(-40, 0, 360)).toBe(0)
    expect(pageDirection(-200, 0, 360)).toBe(1)
  })

  it('밀다가 반대로 튕기면 반대쪽으로 넘기지 않고 제자리', () => {
    expect(pageDirection(-60, 900, 360)).toBe(0)
  })

  it('관성 거리는 속도에 비례', () => {
    expect(project(1000)).toBeCloseTo(499, 0)
    expect(project(0)).toBe(0)
  })

  it('끝에서는 당길수록 덜 따라옴', () => {
    expect(rubberband(100, 360)).toBeLessThan(100)
    expect(rubberband(200, 360) - rubberband(100, 360)).toBeLessThan(rubberband(100, 360))
    expect(rubberband(-100, 360)).toBe(-rubberband(100, 360))
  })

  it('스프링은 놓은 속도에서 시작해 목표를 지나치지 않고 멈춤', () => {
    expect(springAt(300, -500, 0.35, 0)).toEqual({ distance: 300, velocity: -500 })
    for (const v of [-20000, -500, 0, 500]) {
      for (let t = 0; t < 1.5; t += 0.01) expect(springAt(300, v, 0.35, t).distance).toBeGreaterThanOrEqual(0)
      expect(springAt(300, v, 0.35, 1.5).distance).toBeLessThan(0.5)
    }
  })
})
