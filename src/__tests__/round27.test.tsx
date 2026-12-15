import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { humanProofNote } from '../api/feasibleWeekApi';
import { COPY } from '../i18n/translations';
import { parseClassNotice } from '../utils/noticeParser';

describe('round27 plain provenance, language toggle, citations', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  });

  it('provenance copy is plain and honest in both languages', () => {
    expect(COPY.en.engine.liveDesc).not.toMatch(/authoritative|FastAPI|\/api\//i);
    expect(COPY.en.engine.fallbackDesc).toMatch(/not a proof/i);
    expect(COPY.bn.engine.fallbackDesc).toContain('প্রমাণ নয়');
    expect(humanProofNote('proven_optimal', 'en')).toMatch(/proven best/i);
    expect(humanProofNote('best_found_feasible', 'en')).toMatch(/not proven best/i);
    expect(humanProofNote('proven_optimal', 'bn')).not.toContain('proven_optimal');
  });

  it('circular EN/বাংলা slash toggle is 44px and accessible', async () => {
    render(<App />);
    const btn = await screen.findByTestId('language-toggle');
    expect(btn.className).toContain('rounded-full');
    expect(btn.className).toContain('h-11');
    expect(btn.className).toContain('w-11');
    expect(btn.getAttribute('aria-label')).toMatch(/Switch language to Bangla/i);
    expect(btn.textContent).toContain('EN');
    expect(btn.textContent).toContain('বাংলা');
    fireEvent.click(btn);
    expect(btn.getAttribute('aria-label')).toMatch(/Switch language to English/i);
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('certificate scope is labelled and no AI sparkle text remains', async () => {
    render(<App />);
    const scope = await screen.findByTestId('certificate-scope');
    expect(scope.textContent).toMatch(/busy window/i);
    expect(scope.textContent).toMatch(/not the whole week/i);
    expect(document.body.textContent).not.toMatch(/authoritative|proven_optimal|Solver source/i);
  });

  it('arbitrary 12:30 deadline survives parsing and the editor', async () => {
    const out = parseClassNotice(
      'Task: CSE 331 Quiz\nDeadline: Wednesday 12:30\nEstimated effort: 1.5 hours\nMandatory'
    );
    expect(out.items[0].deadlineTime.value).toBe('12:30');
    expect(out.items[0].deadlineTime.sourceLineIndex).toBe(1);

    render(<App />);
    const timeInputs = await screen.findAllByLabelText(/Deadline time|জমার সময়/i);
    expect(timeInputs.length).toBeGreaterThan(0);
    const input = timeInputs[0] as HTMLInputElement;
    fireEvent.change(input, { target: { value: '12:30' } });
    expect(input.value).toBe('12:30');
  });

  it('citations display human 1-based line numbers', async () => {
    render(<App />);
    expect((await screen.findAllByText(/Line 1/)).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/From line \[0\]|line \[0\]/);
  });
});
