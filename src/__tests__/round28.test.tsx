import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { COPY } from '../i18n/translations';

describe('round28 heading, capacity, sensitivity, sticky, reload', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  });

  it('feasible state says Why it fits, never Why it does not fit', async () => {
    render(<App />);
    expect(await screen.findByText(/Why it does not fit/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('apply-best-fix-btn'));
    expect(await screen.findByText(/Why it fits/)).toBeTruthy();
    expect(screen.queryByText(/Why it does not fit/)).toBeNull();
    expect(COPY.bn.hero.certificateTitleFeasible).toBe('কেন ধরছে');
  });

  it('+0.5h headroom segment has a minimum width so it cannot clip', async () => {
    render(<App />);
    fireEvent.click(await screen.findByTestId('apply-best-fix-btn'));
    const seg = await screen.findByTestId('capacity-headroom-segment');
    expect(seg.textContent).toContain('+0.5h');
    expect((seg as HTMLElement).style.minWidth).toBe('3.5rem');
    expect(seg.className).toContain('shrink-0');
  });

  it('sensitivity is labelled and explained consistently', async () => {
    render(<App />);
    const band = await screen.findByTestId('sensitivity-band');
    expect(band.textContent).toContain('Low estimate');
    expect(band.textContent).toContain('Expected estimate: 20.0h');
    expect(band.textContent).toContain('High estimate');
    expect(band.textContent).toContain('matches the verdict');
    expect(band.textContent).not.toMatch(/INFEASIBLE|FEASIBLE/);
  });

  it('sticky offset covers wrapped header below 1180px', () => {
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toContain('scroll-margin-top: 10.5rem');
    expect(css).toContain('@media (min-width: 1180px)');
    expect(css).toContain('scroll-padding-top: 6rem');
  });

  it('mount scrolls to top for the demo and disables scroll restoration', async () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    Object.defineProperty(window.history, 'scrollRestoration', { value: 'auto', writable: true, configurable: true });
    render(<App />);
    await screen.findByTestId('language-toggle');
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(window.history.scrollRestoration).toBe('manual');
  });
});
