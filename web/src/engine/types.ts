/** 시간표 엔진 도메인 타입 (Python schedule_maker/core 와 1:1 대응) */

export type Day = '월' | '화' | '수' | '목' | '금' | '토' | '일'

export const WEEKDAYS: Day[] = ['월', '화', '수', '목', '금']
/** 한 번에 찾는 조합 수 상한 — 여기에 닿으면 화면에 '10,000개+' 로 표시 */
export const MAX_RESULTS = 10000

/** 수업이 있는 요일 (토요반 포함) — 공강·피하고 싶은 시간 선택용 */
export const CLASS_DAYS: Day[] = [...WEEKDAYS, '토']

export interface TimeSlot {
  day: Day
  start: string // HH:MM
  end: string // HH:MM
  room: string
}

/** public/data/*.json 에 저장된 강의 원본 */
export interface CourseData {
  id: string
  name: string
  credits: number
  professor: string
  category: string
  grade: string
  slots: TimeSlot[]
  /** 비고 (예: 외국인학생 전용강좌) */
  note?: string
  /** 비고에 수강 대상이 적힌 강의 (Python Course.is_restricted) → 무작위 채우기에서 제외 */
  restricted?: boolean
}

/** 엔진 내부용 강의 (충돌 검사용 비트마스크 포함) */
export interface Course extends CourseData {
  mask: bigint
  /** 같은 이름·교수·시간이면 같은 수업으로 취급하기 위한 서명 */
  signature: string
}

/** 강의 필터: 강의번호(정확히 일치) 또는 강의명/교수명 (찾는 규칙은 findCourses) */
export interface CourseFilter {
  courseId?: string
  name?: string
  professor?: string
}

export interface ExcludedTime {
  day: Day
  start: string
  end: string
}

export interface ScheduleConfig {
  minCredits: number
  maxCredits: number
  required: CourseFilter[]
  desired: CourseFilter[]
  excludedDays: Day[]
  excludedTimes: ExcludedTime[]
  /** 담은 강의로 최소 학점이 안 되면 '전학년' 교양으로 채우기 (없으면 켜짐: 이 설정이 생기기 전에 저장한 조건) */
  autoFill?: boolean
}

export interface ScheduleResult {
  courseIds: string[]
  totalCredits: number
  /** 순수 조합이 없어 '전학년' 강의로 무작위로 채운 시간표 */
  randomFilled: boolean
}

export interface GenerationOutput {
  schedules: ScheduleResult[]
  /** 필수 강의 필터에 매칭된 강의명 */
  requiredNames: string[]
  /** 희망 강의 필터에 매칭된 강의명 */
  desiredNames: string[]
  elapsedMs: number
  timedOut: boolean
}

export class GenerationError extends Error {}
