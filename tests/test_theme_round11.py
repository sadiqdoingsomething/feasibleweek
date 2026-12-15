"""Round 11 theme audit: system/saved resolution (real theme.js run in
Node), no raw colors outside the variable blocks, WCAG AA in both themes.
No app import, so it runs without fastapi/ortools."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "app/static/styles.css").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
THEME_JS = ROOT / "app/static/theme.js"
NODE = shutil.which("node")

VAR_BLOCKS = {":root", 'html[data-theme="dark"]'}
COLOR = re.compile(r"#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(")


def raw_colors_outside_variable_blocks(css: str):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    stack, buf, bad, line = [], "", [], 1

    def check(text):
        sel = stack[-1] if stack else ""
        if sel not in VAR_BLOCKS and COLOR.search(text):
            bad.append((line, sel, text.strip()[:80]))

    for ch in css:
        if ch == "\n":
            line += 1
        if ch == "{":
            stack.append(buf.strip()); buf = ""
        elif ch == "}":
            if buf.strip():
                check(buf)
            buf = ""
            if stack:
                stack.pop()
        elif ch == ";":
            check(buf); buf = ""
        else:
            buf += ch
    return bad


def tokens(selector_re: str, css: str = CSS) -> dict:
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    out = {}
    for m in re.finditer(selector_re + r"\s*\{([^{}]*)\}", css):
        for k, v in re.findall(r"(--[\w-]+)\s*:\s*([^;]+?)\s*(?:;|$)", m.group(1)):
            out[k] = v.strip()
    return out


LIGHT = tokens(r"(?<![\w\]]):root")
DARK = {**LIGHT, **tokens(r'html\[data-theme="dark"\]')}


def _lum(hex_):
    h = hex_.lstrip("#")
    h = "".join(c * 2 for c in h) if len(h) == 3 else h
    ch = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    f = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in ch]
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]


def contrast(a, b):
    hi, lo = sorted((_lum(a), _lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


# --- theme logic: run the REAL bootstrap against a fake window ----------
def _resolve(saved, system_dark, storage_throws=False):
    script = r"""
const fs=require('fs');
const [saved,sysDark,throws]=JSON.parse(process.argv[2]);
const root={dataset:{},style:{}};
global.document={documentElement:root};
global.localStorage={getItem(){ if(throws) throw new Error('blocked'); return saved; }};
global.window={matchMedia:()=>({matches:sysDark})};
eval(fs.readFileSync(process.argv[1],'utf8'));
console.log(JSON.stringify({pref:root.dataset.themePref,theme:root.dataset.theme,cs:root.style.colorScheme}));
"""
    r = subprocess.run(
        [NODE, "-e", script, str(THEME_JS), json.dumps([saved, system_dark, storage_throws])],
        capture_output=True, text=True, timeout=20,
    )
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


@pytest.mark.skipif(NODE is None, reason="node not installed")
@pytest.mark.parametrize("saved,system_dark,pref,theme", [
    (None, True, "system", "dark"),
    (None, False, "system", "light"),
    ("system", True, "system", "dark"),
    ("light", True, "light", "light"),   # explicit choice beats OS
    ("dark", False, "dark", "dark"),
    ("neon", True, "system", "dark"),     # corrupted value -> system
])
def test_theme_resolution_matrix(saved, system_dark, pref, theme):
    r = _resolve(saved, system_dark)
    assert (r["pref"], r["theme"], r["cs"]) == (pref, theme, theme)


@pytest.mark.skipif(NODE is None, reason="node not installed")
def test_theme_storage_blocked_falls_back_to_system():
    r = _resolve(None, True, storage_throws=True)
    assert (r["pref"], r["theme"]) == ("system", "dark")


def test_no_flash_init_is_blocking_head_script_before_css():
    head = HTML.split("</head>")[0]
    assert head.index("/static/theme.js") < head.index("styles.css")
    tag = re.search(r"<script[^>]*theme\.js[^>]*>", head).group(0)
    assert "defer" not in tag and "async" not in tag and "module" not in tag
    assert 'name="color-scheme" content="light dark"' in head.replace("'", '"')


# --- all colors are variables -----------------------------------------
def test_no_raw_color_literals_outside_variable_blocks():
    bad = raw_colors_outside_variable_blocks(CSS)
    assert bad == [], f"raw colors outside :root/dark blocks: {bad[:5]}"


def test_scanner_catches_a_raw_color():
    assert raw_colors_outside_variable_blocks(".a{color:#fff}")
    assert raw_colors_outside_variable_blocks("@media(x){.a{background:rgba(0,0,0,.1)}}")
    assert not raw_colors_outside_variable_blocks(":root{--a:#fff}.b{color:var(--a)}")


def test_every_light_color_token_is_reset_in_dark():
    dark_only = tokens(r'html\[data-theme="dark"\]')
    missing = [k for k, v in LIGHT.items() if COLOR.search(v) and k not in dark_only]
    assert missing == [], f"colors not re-themed for dark: {missing}"


# --- WCAG AA, both themes ----------------------------------------------
TEXT_PAIRS = [
    ("ink-primary", "bg-surface"), ("ink-primary", "bg-paper"),
    ("ink-secondary", "bg-surface"), ("ink-muted", "bg-surface"),
    ("ink-muted", "bg-paper"), ("ink-muted", "bg-muted"),
    ("status-feasible-fg", "status-feasible-bg"),
    ("status-infeasible-fg", "status-infeasible-bg"),
    ("status-unknown-fg", "status-unknown-bg"),
    ("status-invalid-fg", "status-invalid-bg"),
    ("slot-sleep-fg", "slot-sleep-bg"), ("slot-fixed-fg", "slot-fixed-bg"),
    ("slot-focus-fg", "slot-focus-bg"), ("slot-greedy-fg", "slot-greedy-bg"),
    ("chip-ink", "chip-bg"), ("accent-primary-ink", "accent-primary"),
    ("accent-primary-ink", "accent-primary-hover"),
    ("accent-soft-ink", "accent-soft"), ("error-ink", "bg-surface"),
    ("ok-ink", "bg-surface"), ("break-ink", "bg-surface"),
]
NONTEXT_PAIRS = [  # WCAG 1.4.11: UI boundaries / focus >= 3:1
    ("focus-color", "bg-surface"), ("focus-color", "bg-paper"),
    ("status-feasible-border", "status-feasible-bg"),
    ("status-infeasible-border", "status-infeasible-bg"),
    ("status-unknown-border", "status-unknown-bg"),
    ("status-invalid-border", "status-invalid-bg"),
    ("slot-focus-border", "slot-focus-bg"), ("border-strong", "bg-surface"),
    ("plan-placed", "bg-surface"),
]


@pytest.mark.parametrize("theme,toks", [("light", LIGHT), ("dark", DARK)])
def test_text_contrast_aa_both_themes(theme, toks):
    for fg, bg in TEXT_PAIRS:
        ratio = contrast(toks[f"--{fg}"], toks[f"--{bg}"])
        assert ratio >= 4.5, f"{theme}: {fg} on {bg} = {ratio:.2f}"


@pytest.mark.parametrize("theme,toks", [("light", LIGHT), ("dark", DARK)])
def test_non_text_contrast_3_to_1_both_themes(theme, toks):
    for fg, bg in NONTEXT_PAIRS:
        ratio = contrast(toks[f"--{fg}"], toks[f"--{bg}"])
        assert ratio >= 3.0, f"{theme}: {fg} vs {bg} = {ratio:.2f}"


def test_dark_grid_kinds_distinguishable_without_color():
    # Sleep / fixed / focus differ by border STYLE and carry a text tag,
    # so the grid reads in dark mode (and for color-blind users).
    styles = {}
    for kind, want in (("sleep", "dashed"), ("fixed", "dotted"), ("task", "solid")):
        m = re.search(r"\.grid-block-%s\s*\{([^}]*)\}" % kind, CSS)
        assert m and want in m.group(1), kind
        styles[kind] = want
    assert len(set(styles.values())) == 3
    assert "border-left-width: 4px" in re.search(r"\.grid-block-task\s*\{([^}]*)\}", CSS).group(1)
    for k in ("sleep", "fixed", "focus"):
        assert DARK[f"--slot-{k}-bg"] != DARK["--bg-surface"]
    js = (ROOT / "app/static/app.js").read_text()
    assert 'sleepTag' in js and 'fixedTag' in js and 'focusTag' in js


def test_focus_visible_and_hidden_rules_present():
    assert re.search(r":focus-visible\s*\{[^}]*outline:\s*var\(--focus-ring\)", CSS)
    assert re.search(r"\[hidden\]\s*\{[^}]*display:\s*none\s*!important", CSS)
    assert DARK["--focus-ring"].endswith(DARK["--focus-color"]) or "F2C14E" in DARK["--focus-ring"].upper()
