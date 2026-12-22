import pytest
from schedule_maker.services.scheduler import ScheduleGenerator
from schedule_maker.core.models import Course, TimeSlot
from schedule_maker.core.config import ScheduleConfig, CourseFilter

# --- Fixtures ---

@pytest.fixture
def mock_courses():
    """Generates a small set of mock courses."""
    return [
        Course('101', 'Math', 3, 'Prof. A', [TimeSlot('월', '09:00', '10:30')]),
        Course('102', 'English', 3, 'Prof. B', [TimeSlot('화', '10:00', '11:30')]),
        Course('103', 'Physics', 3, 'Prof. C', [TimeSlot('수', '13:00', '15:00')]),
        Course('104', 'History', 2, 'Prof. D', [TimeSlot('목', '15:00', '17:00')]),
        Course('105', 'Programming', 3, 'Prof. E', [TimeSlot('금', '09:00', '12:00')]),
        # Conflict with 101
        Course('106', 'Math (B)', 3, 'Prof. A', [TimeSlot('월', '10:00', '11:30')]), 
        # Conflict with 102
        Course('107', 'English (B)', 3, 'Prof. B', [TimeSlot('화', '11:00', '12:30')]),
    ]

@pytest.fixture
def basic_config():
    return ScheduleConfig(
        min_credits=3,
        max_credits=18,
        required_filters=[],
        desired_filters=[],
        excluded_days=[],
        excluded_time_slots=[]
    )

# --- Tests ---

def test_find_all_matching_courses(mock_courses, basic_config):
    generator = ScheduleGenerator(mock_courses, basic_config)
    
    # Filter by name
    f = CourseFilter(name='Math')
    matched = generator._find_all_matching_courses(f)
    assert [c.course_id for c in matched] == ['101'] # 똑같은 이름만, Math (B)는 제외

    # 똑같은 이름이 없으면 키워드로 (띄어쓰기 = AND)
    ids = lambda **kw: [c.course_id for c in generator._find_all_matching_courses(CourseFilter(**kw))]
    assert ids(name='Mat') == ['101', '106']
    assert ids(name='(B) English') == ['107']
    assert ids(name='Math', professor='Prof. B') == []

def test_generate_required_combinations(mock_courses, basic_config):
    # Setup: Math is Required
    basic_config.required_filters = [CourseFilter(name='Math')]
    
    generator = ScheduleGenerator(mock_courses, basic_config)
    combinations = generator._generate_required_combinations(generator.required_course_groups)
    
    # Math 하나뿐 (Math (B)는 다른 과목)
    assert len(combinations) == 1
    assert combinations[0].total_credits == 3

def test_excluded_time_logic(mock_courses, basic_config):
    # Exclude Monday Morning
    basic_config.excluded_time_slots = [('월', '09:00', '11:00')]
    
    generator = ScheduleGenerator(mock_courses, basic_config)
    
    # Math (Mon 09:00-10:30) should be excluded
    math_course = next(c for c in mock_courses if c.name == 'Math')
    assert generator._is_excluded_time(math_course) is True
    
    # Physics (Wed) should not be excluded
    phy_course = next(c for c in mock_courses if c.name == 'Physics')
    assert generator._is_excluded_time(phy_course) is False

def test_generate_schedules_integration(mock_courses, basic_config):
    # Scenario:
    # Required: Math (3 credits)
    # Desired: English, Physics
    # Min Credits: 6
    
    basic_config.required_filters = [CourseFilter(name='Math')] # Will pick 101
    basic_config.desired_filters = [CourseFilter(name='English'), CourseFilter(name='Physics')]
    basic_config.min_credits = 6
    
    generator = ScheduleGenerator(mock_courses, basic_config)
    results = generator.generate_all_schedules()
    
    assert len(results) > 0
    for sched in results:
        # Check credits
        assert sched.total_credits >= 6
        # Check required course existence
        course_names = [c.name for c in sched.courses]
        assert 'Math' in course_names

def test_credit_limit_enforcement(mock_courses, basic_config):
    # Max Credits 5
    # Required Math (3)
    # Desired English (3) -> Total 6 (Overflow)
    basic_config.max_credits = 5
    basic_config.required_filters = [CourseFilter(name='Math')]
    basic_config.desired_filters = [CourseFilter(name='English')]
    
    generator = ScheduleGenerator(mock_courses, basic_config)
    results = generator.generate_all_schedules()
    
    # Should return schedules with ONLY Math (3 credits) because adding English would exceed 5
    # But wait, min_credits is 3 (default fixture). So Math alone is valid.
    
    for sched in results:
        assert sched.total_credits <= 5
        assert len(sched.courses) == 1 # Only Math fits


def test_required_course_excluded_time_enforcement(mock_courses, basic_config):
    # Required: Math (Mon 09:00-10:30)
    # Exclude: Monday 09:00-12:00
    basic_config.required_filters = [CourseFilter(name='Math')]
    basic_config.excluded_time_slots = [('월', '09:00', '12:00')]

    generator = ScheduleGenerator(mock_courses, basic_config)
    combinations = generator._generate_required_combinations(generator.required_course_groups)
    assert len(combinations) == 0

    from schedule_maker.services.scheduler import GenerationError
    with pytest.raises(GenerationError):
        generator.generate_all_schedules()



def test_required_over_max_credits_excluded(mock_courses, basic_config):
    # Required: Math(3) + English(3) = 6 > max 5 → 결과 없음 (최대 학점 초과 시간표 금지)
    basic_config.max_credits = 5
    basic_config.required_filters = [CourseFilter(name='Math'), CourseFilter(name='English')]

    generator = ScheduleGenerator(mock_courses, basic_config)
    results = generator.generate_all_schedules()

    assert all(s.total_credits <= 5 for s in results)


def test_online_placeholder_slots_do_not_conflict(basic_config):
    # 00:00~03:00 은 온라인 강의 자리표시 → 같은 요일이어도 겹치지 않고, 공강 요일에도 걸리지 않음
    courses = [
        Course('201', 'Online A', 3, 'Prof. X', [TimeSlot('월', '00:00', '03:00')]),
        Course('202', 'Online B', 3, 'Prof. Y', [TimeSlot('월', '00:00', '03:00')]),
        Course('203', 'Math', 3, 'Prof. A', [TimeSlot('화', '09:00', '10:30')]),
    ]
    basic_config.min_credits = 9
    basic_config.excluded_days = ['월']
    basic_config.required_filters = [CourseFilter(name='Online A'), CourseFilter(name='Online B'), CourseFilter(name='Math')]

    results = ScheduleGenerator(courses, basic_config).generate_all_schedules()

    assert len(results) == 1
    assert {c.course_id for c in results[0].courses} == {'201', '202', '203'}


def test_restricted_courses_are_not_used_to_fill(basic_config):
    # 비고에 수강 대상이 적힌 강의는 빈 학점 채우기에 쓰지 않음
    courses = [
        Course('101', 'Math', 3, 'Prof. A', [TimeSlot('월', '09:00', '10:30')]),
        Course('301', '교양 A', 3, 'Prof. X', [TimeSlot('화', '09:00', '10:30')], target_grade='전학년', note='경영 전공 인정'),
        Course('302', '교양 B', 3, 'Prof. Y', [TimeSlot('수', '09:00', '10:30')], target_grade='전학년', note='외국인학생 전용강좌'),
    ]
    basic_config.min_credits = 6
    basic_config.required_filters = [CourseFilter(name='Math')]

    results = ScheduleGenerator(courses, basic_config).generate_all_schedules()

    assert [sorted(c.course_id for c in s.courses) for s in results] == [['101', '301']]

    # 교양으로 채우기를 끄면 채우지 않고 빈 결과
    basic_config.auto_fill = False
    assert ScheduleGenerator(courses, basic_config).generate_all_schedules() == []


@pytest.mark.parametrize('note, restricted', [
    ('외국인학생 전용강좌', True),
    ('미래융합대학 웹툰콘텐츠학과 전용 강좌(타 단과대 학생 수강 불가)', True),
    ('TOPIK4급 이상 외국인학생 전용강좌', True),
    ('3-4학년', True),
    ('', False),
    ('N/P', False),
    ('외국인학생의 경우 Topik 4-5급 이상', False),
    ('경영대학 외국인신입생(9월입학) 일괄수강+일반학생 수강가능', False),
    ('온라인(원격수업)', False),
    ('경영,경정, 24학번 이전 국통 전공 인정 (합반강좌)', False),
])
def test_restricted_note(note, restricted):
    assert Course('1', 'A', 3, 'P', [], note=note).is_restricted is restricted
