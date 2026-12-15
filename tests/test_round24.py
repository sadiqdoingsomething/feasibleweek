import json
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
ROOT=Path(__file__).resolve().parents[1]
def read(p): return (ROOT/p).read_text(encoding='utf-8')
def test_package_name_and_scripts():
    d=json.loads(read('package.json')); assert d['name']=='feasibleweek'; assert d['scripts']['test']=='vitest run'
    assert '@google/genai' not in d['dependencies'] and 'express' not in d['dependencies']
def test_reveal_window_reversible():
    s=read('src/components/RevealWindow.tsx'); assert 'whileInView' in s and 'once: false' in s and 'useReducedMotion' in s
def test_api_client_and_fallback_label():
    assert '/api/solve' in read('src/api/feasibleWeekApi.ts') or 'api/solve' in read('src/api/feasibleWeekApi.ts')
    assert 'fallback' in read('src/solver/fallbackEstimator.ts').lower()
def test_react_components_present():
    for n in ['GuidedDemoBar','MethodologyAndProof','PrintableReceipt','RevealWindow']:
        assert (ROOT/f'src/components/{n}.tsx').exists()
def test_api_aliases():
    c=TestClient(app); assert c.get('/api/health').status_code==200; assert c.get('/api/methodology').status_code==200; assert c.get('/api/demo').status_code==200
def test_readme_architecture_honesty():
    s=read('README.md'); assert 'React' in s and 'fallback' in s.lower() and '272' not in s
