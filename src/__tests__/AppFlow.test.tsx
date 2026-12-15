import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_FALLBACK_BUNDLE } from '../api/feasibleWeekApi';
import App from '../App';

function mockOfflineBackend() {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new Error('Backend offline in preview'))
  );
}

describe('FeasibleWeek Verdict-first UI, Apply best fix, Deadline chips, Sleep compression, Proof & i18n/Theme', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    vi.restoreAllMocks();
    mockOfflineBackend();
  });

  it('leads with infeasible verdict, labels prebaked CP-SAT demo honestly, and runs Apply best fix with Before/After', async () => {
    render(<App />);

    // Verdict headline + 5.0h shortfall
    expect(await screen.findByText(/This week doesn't fit/i)).toBeInTheDocument();
    const provenance = screen.getByTestId('solver-source-indicator');
    expect(provenance.getAttribute('data-engine-source')).toBe('prebaked-cpsat-demo');

    // Single primary Apply best fix button -> drops SUST CP optional task
    const bestFixBtn = screen.getByTestId('apply-best-fix-btn');
    fireEvent.click(bestFixBtn);

    // Immediately transitions to FEASIBLE + shows Before/After comparison + switches custom edit to labeled ts-fallback when offline
    await waitFor(() => {
      expect(screen.getByText(/Week fits/i)).toBeInTheDocument();
    });

    const beforeAfter = screen.getByTestId('before-after-summary');
    expect(beforeAfter).toHaveTextContent('Before: INFEASIBLE');
    expect(beforeAfter).toHaveTextContent('After: FEASIBLE');

    await waitFor(() => {
      expect(screen.getByTestId('solver-source-indicator').getAttribute('data-engine-source')).toBe(
        'ts-fallback'
      );
    });
  });

  it('uses FastAPI CP-SAT backend response as authoritative truth when online', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => DEMO_FALLBACK_BUNDLE.scenarios.sust_crunch_week.initial_solution,
      })
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('solver-source-indicator').getAttribute('data-engine-source')).toBe(
        'cpsat-backend'
      );
    });
    expect(screen.getByTestId('solver-source-indicator')).toHaveTextContent(
      /CP-SAT Backend \(Authoritative\)/i
    );
  });

  it('highlights the target task card when clicking an interactive deadline chip', async () => {
    render(<App />);

    const chip = await screen.findByTestId('deadline-chip-os_lab4');
    fireEvent.click(chip);

    const card = document.getElementById('task-card-os_lab4');
    expect(card?.getAttribute('data-highlighted')).toBe('true');
  });

  it('warns explicitly when sleep is compressed below 8.0h and allows restoring 8.0h baseline', async () => {
    render(<App />);

    expect(screen.queryByTestId('sleep-compression-alert')).not.toBeInTheDocument();

    const decSleepBtn = screen.getByLabelText('Decrease sleep hours by 0.5 hours');
    fireEvent.click(decSleepBtn);

    const alert = await screen.findByTestId('sleep-compression-alert');
    expect(alert).toHaveTextContent('0.5h/night');
    expect(alert).toHaveTextContent('3.5h/week');

    const restoreBtn = screen.getByRole('button', { name: /Restore 8\.0h sleep/i });
    fireEvent.click(restoreBtn);

    await waitFor(() => {
      expect(screen.queryByTestId('sleep-compression-alert')).not.toBeInTheDocument();
    });
  });

  it('preserves Bangla i18n and Light/Dark themes across new proof & receipt sections', async () => {
    render(<App />);

    // Dark theme toggle
    const darkBtn = screen.getByRole('button', { name: 'Dark' });
    fireEvent.click(darkBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Light theme toggle
    const lightBtn = screen.getByRole('button', { name: 'Light' });
    fireEvent.click(lightBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Bangla toggle
    const langBtn = screen.getByRole('button', { name: /Switch language to Bangla/i });
    fireEvent.click(langBtn);

    expect(await screen.findByText(/এই সপ্তাহ ধরছে না/i)).toBeInTheDocument();
    expect(screen.getByText(/পদ্ধতি ও পার্সার প্রমাণ/i)).toBeInTheDocument();
    expect(screen.getByText(/প্রিন্টযোগ্য সম্ভাব্যতা রসিদ/i)).toBeInTheDocument();
    expect(screen.getByText(/৪৫-সেকেন্ডের গাইডেড ডেমো/i)).toBeInTheDocument();

    // Switch back to EN & test Parser Proof trap check + Printable Receipt
    fireEvent.click(screen.getByRole('button', { name: /Switch language to English/i }));
    const trapBtn = await screen.findByRole('button', { name: /Trap check/i });
    fireEvent.click(trapBtn);
    expect(screen.getByTestId('parser-proof-panel')).toHaveTextContent('null (unstated / rejected)');

    expect(document.getElementById('printable-receipt')).toHaveTextContent('Print receipt');
  });
});
