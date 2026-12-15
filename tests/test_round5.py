from datetime import datetime, timedelta
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app, _client_key
from app.models import FixedBlockInput, ParseNoticeRequest, SolveRequest, SolverStatus, TaskInput
from app.notice_parser import parse_assignment_notice
from app.solver import solve_workload, _compute_uncertainty_band
from app.demo_data import get_demo_bundle
ROOT=Path(__file__).resolve().parents[1]
B=datetime(2026,12,21,8)
client=TestClient(app)

def req(**kw):
    d=dict(start_datetime=B,horizon_days=2,tasks=[TaskInput(id='a',title='A',effort_hours=1,deadline=B+timedelta(days=1))])
    d.update(kw); return SolveRequest(**d)

def test_ai_gate_default_false_even_with_key(monkeypatch):
    monkeypatch.setenv('GEMINI_API_KEY','test-key-not-real')
    monkeypatch.delenv('ALLOW_AI_NOTICE_EXTRACTION',raising=False)
    r=parse_assignment_notice(ParseNoticeRequest(notice_text='Task: Lab\nDeadline: 2026-12-23 14:00\nEffort: 2 hours',use_ai=True,reference_datetime=B))
    assert r.mode=='deterministic_offline' and r.valid and any('disabled' in w for w in r.warnings)
    assert client.get('/health').json()['ai_configured'] is False

def test_proxy_rate_key_only_when_trusted(monkeypatch):
    class C: host='10.0.0.1'
    class R: client=C(); headers={'x-forwarded-for':'203.0.113.7, 10.0.0.1'}
    monkeypatch.delenv('TRUST_PROXY',raising=False); assert _client_key(R())=='10.0.0.1'
    monkeypatch.setenv('TRUST_PROXY','true'); assert _client_key(R())=='203.0.113.7'
    R.headers={'x-forwarded-for':'not-an-ip'}; assert _client_key(R())=='10.0.0.1'

def test_unaligned_start_invalid():
    r=solve_workload(req(start_datetime=datetime(2026,12,21,8,15)))
    assert r.status==SolverStatus.INVALID and any('30-minute' in e for e in r.validation_errors)
    assert solve_workload(req(start_datetime=datetime(2026,12,21,8,30))).status!=SolverStatus.INVALID

def test_bangla_combined_effort_minutes():
    r=parse_assignment_notice(ParseNoticeRequest(
        notice_text='কাজ: ল্যাব\nজমা: 2026-12-23 14:00\nসময় লাগবে ৩ ঘণ্টা ৩০ মিনিট',reference_datetime=B))
    assert r.tasks[0].effort_hours.value==3.5

def test_fixed_overlap_sleep_warned_not_hidden():
    # sleep 23:00 + 8h; fixed 22:00-01:00 overlaps 2h of sleep
    r=solve_workload(req(fixed_blocks=[FixedBlockInput(id='f',title='Night shift',
        start=datetime(2026,12,21,22),end=datetime(2026,12,22,1))]))
    assert any('overlaps protected sleep by 2.0h' in w for w in r.warnings)

def test_failed_repair_shortfall_labelled_estimate():
    bundle=get_demo_bundle(); sol=bundle['scenarios']['sust_crunch_week']['initial_solution']
    failed=[x for x in sol['repairs'] if x['resulting_status']=='INFEASIBLE']
    assert failed and all(x['remaining_shortfall_is_estimate'] for x in failed)
    assert all(x['remaining_shortfall_label']=='estimate_all_remaining_tasks' for x in failed)
    assert all('estimated' in x['after_summary'] for x in failed)

def test_demo_deepcopy_mutation_isolated():
    a=get_demo_bundle(); a['scenarios'].clear()
    assert get_demo_bundle()['scenarios']

def test_uncertainty_edges_clamped():
    small=req(tasks=[TaskInput(id='a',title='A',effort_hours=0.3,deadline=B+timedelta(days=1))])
    band=_compute_uncertainty_band(small,SolverStatus.FEASIBLE,1.0)
    assert band.low_total_hours<=band.expected_total_hours<=band.high_total_hours
    big=req(horizon_days=14,tasks=[TaskInput(id='a',title='A',effort_hours=168,deadline=B+timedelta(days=13))])
    band=_compute_uncertainty_band(big,SolverStatus.INFEASIBLE,1.0)
    assert band.high_total_hours==168 and band.low_total_hours<168

def test_pwa_and_frontend_features_present():
    assert client.get('/manifest.webmanifest').status_code==200
    sw=client.get('/sw.js'); assert sw.status_code==200 and 'feasibleweek-v20' in sw.text
    html=(ROOT/'app/static/index.html').read_text(); js=(ROOT/'app/static/app.js').read_text()
    for token in ('btn-guided','btn-disruption','ics-file','manifest.webmanifest'): assert token in html
    for token in ('tourSteps','parseIcs','serviceWorker','getDate() + d'): assert token in js
    assert '86400000' not in js  # DST-safe calendar-day construction
