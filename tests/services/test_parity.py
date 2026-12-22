"""웹 엔진(web/src/engine/generator.test.ts)과 같은 강의 목록·조건·기대값으로 두 엔진의 결과가 같은지 확인"""
import json
import os

import pytest

from schedule_maker.core.config import CourseFilter, ScheduleConfig
from schedule_maker.core.models import Course, TimeSlot
from schedule_maker.services.scheduler import ScheduleGenerator

FIXTURE = os.path.join(os.path.dirname(__file__), '..', '..', 'web', 'src', 'engine', 'fixtures', 'parity.json')

REQUIRED = [CourseFilter(name='영어2', professor='교수3'), CourseFilter(name='재무관리')]
DESIRED = [CourseFilter(name=name) for name in (
    '공급사슬관리', '인적자원관리', '미적분학1', '데이터분석프로그래밍', 'AI와데이터분석을위한기초수학및통계',
    '채플', '비즈니스프로세스애널리틱스', '경영과학',
)] + [CourseFilter(name='머신러닝', professor='교수18')]
AVOID = [(day, '09:00', '10:29') for day in '월화수목'] + [('수', '18:00', '19:00'), ('목', '18:00', '19:00')]
MORNINGS = [(day, '09:00', '10:50') for day in '월화수목금']


@pytest.fixture(scope='module')
def courses():
    with open(FIXTURE, encoding='utf-8') as f:
        raw = json.load(f)['courses']
    return [
        Course(c['id'], c['name'], c['credits'], c['professor'],
               [TimeSlot(s['day'], s['start'], s['end']) for s in c['slots']],
               category=c['category'], target_grade=c['grade'], note=c.get('note', ''))
        for c in raw
    ]


@pytest.mark.parametrize('min_credits, max_credits, days, times, expected', [
    (20, 23, [], AVOID, 8099),
    (15, 18, ['토'], AVOID, 8984),
    (18, 21, ['금'], AVOID, 4150),
    (20, 23, [], MORNINGS, 626),
])
def test_same_count_as_web_engine(courses, min_credits, max_credits, days, times, expected):
    config = ScheduleConfig(min_credits, max_credits, REQUIRED, DESIRED, days, times)
    assert len(ScheduleGenerator(courses, config).generate_all_schedules()) == expected
