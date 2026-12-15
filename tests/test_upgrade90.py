from datetime import datetime,timedelta,timezone
from fastapi.testclient import TestClient
from app.main import app
from app.models import *
from app.solver import solve_workload,_run_greedy_edf,_GridContext
from app.notice_parser import parse_assignment_notice,validate_parsed_tasks
from app.demo_data import get_demo_bundle
B=datetime(2026,12,14,8)
def req(**kw):
 d=dict(start_datetime=B,horizon_days=2,sleep_hours_per_night=8,tasks=[TaskInput(id='a',title='A',effort_hours=1,deadline=B+timedelta(days=1))]);d.update(kw);return SolveRequest(**d)
def test_sleep_min6(): assert solve_workload(req(sleep_hours_per_night=5)).status==SolverStatus.INVALID
def test_deadline_beyond_horizon(): assert solve_workload(req(tasks=[TaskInput(id='a',title='A',effort_hours=1,deadline=B+timedelta(days=9))])).status==SolverStatus.INVALID
def test_parser_extension_not_effort():
 r=parse_assignment_notice(ParseNoticeRequest(notice_text='Task: Lab\nExtension window: 24 hours\nDeadline: 2026-12-20 14:00',reference_datetime=B)); assert r.tasks[0].effort_hours.value is None
def test_parser_consecutive_tasks_not_lost():
 r=parse_assignment_notice(ParseNoticeRequest(notice_text='Task: One\nDeadline: 2026-12-20 14:00\nEffort: 2 hours\nTask: Two\nDeadline: 2026-12-21 14:00\nEffort: 3 hours',reference_datetime=B)); assert len(r.tasks)==2
def test_parser_weekday_upcoming_and_midnight():
 r=parse_assignment_notice(ParseNoticeRequest(notice_text='Task: Lab\nSubmit Monday rat 12:30\nEffort: 2h 30m',reference_datetime=B)); assert r.tasks[0].deadline.value.startswith('2026-12-21T00:30'); assert r.tasks[0].effort_hours.value==2.5
def test_semantic_citation_rejected():
 t=ParsedNoticeTask(title=CitedField(value='Lab',source_line_index=0,source_line_text='Task: Lab'),deadline=CitedField(),effort_hours=CitedField(value=9,source_line_index=0,source_line_text='Task: Lab'),earliest_start=CitedField(),optional=CitedField())
 ok,err=validate_parsed_tasks(['Task: Lab'],[t]); assert not ok
def test_demo_cached_deepcopy():
 a=get_demo_bundle(); a['synthetic_label']='mutated'; assert get_demo_bundle()['synthetic_label']!='mutated'
def test_body_limit(): assert TestClient(app).post('/solve',content=b'x'*300000,headers={'content-type':'application/json'}).status_code==413
def test_greedy_min_block():
 r=req(max_focus_hours_per_day=8,tasks=[TaskInput(id='a',title='A',effort_hours=2,deadline=B+timedelta(hours=5),min_block_slots=4)],fixed_blocks=[FixedBlockInput(id='f',title='F',start=B+timedelta(hours=1),end=B+timedelta(hours=2)),FixedBlockInput(id='g',title='G',start=B+timedelta(hours=3),end=B+timedelta(hours=4))])
 g=_run_greedy_edf(r,_GridContext(r),False); assert not g.greedy_succeeded
