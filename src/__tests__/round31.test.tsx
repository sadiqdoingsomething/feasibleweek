import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { toApiSolveRequest } from '../api/feasibleWeekApi';
import { DEFAULT_DAILY_CAP_HOURS, INITIAL_FIXED_BLOCKS, INITIAL_TASKS, SLEEP_PRESETS } from '../data/demoWeek';
import { importFromIcsOrMd, parseClassNotice } from '../utils/noticeParser';
import { addDaysIso, buildWeekDays, mondayIsoForDate, weekRangeLabel } from '../utils/week';

describe('round31 date grid', () => {
  it('builds any week with year and navigates prev/next/today/demo', async () => {
    expect(buildWeekDays('2026-12-21')[6].isoDate).toBe('2026-12-27');
    expect(addDaysIso('2026-12-21', 7)).toBe('2026-12-28');
    expect(mondayIsoForDate(new Date(2026, 11, 16))).toBe('2026-12-14'); // Wed -> Mon
    expect(weekRangeLabel('2026-12-28', 'en')).toContain('2027');
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    render(<App />);
    expect(screen.getByTestId('week-range').textContent).toContain('21 Dec');
    expect(screen.getByTestId('week-tz-chip').textContent).toContain('2026');
    fireEvent.click(screen.getByTestId('week-next'));
    expect(screen.getByTestId('week-range').textContent).toContain('28 Dec');
    fireEvent.click(screen.getByTestId('week-prev'));
    expect(screen.getByTestId('week-range').textContent).toContain('21 Dec');
    fireEvent.click(screen.getByTestId('week-today'));
    expect(screen.getByTestId('week-range').textContent).not.toContain('21 Dec');
    fireEvent.click(screen.getByTestId('week-demo'));
    expect(screen.getByTestId('week-range').textContent).toContain('21 Dec');
    vi.unstubAllGlobals();
  }, 20000);

  it('solve request uses selected week start, demo unchanged by default', () => {
    const demo = toApiSolveRequest(INITIAL_TASKS, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS[0], DEFAULT_DAILY_CAP_HOURS);
    expect(demo.start_datetime).toBe('2026-12-21T08:00:00');
    expect(demo.tasks[0].deadline).toBe('2026-12-23T14:00:00');
    const next = toApiSolveRequest(INITIAL_TASKS, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS[0], DEFAULT_DAILY_CAP_HOURS, 7, '2026-12-28');
    expect(next.start_datetime).toBe('2026-12-28T08:00:00');
    expect(next.tasks[0].deadline).toBe('2026-12-30T14:00:00');
  });

  it('client parser rejects outside horizon, never clamps, floors deadline with warning', () => {
    const out = parseClassNotice('Task: Lab\nDeadline: 2026-12-28 14:00\nEffort: 2 hours', '2026-12-21');
    expect(out.items[0].deadlineDay.value).toBeNull();
    expect(out.warnings.join(' ')).toMatch(/outside the selected week/);
    const named = parseClassNotice('Task: Lab\nDeadline: 28 Dec 2026 14:00\nEffort: 2 hours', '2026-12-21');
    expect(named.items[0].deadlineDay.value).toBeNull();
    const floored = parseClassNotice('Task: Lab\nDeadline: 2026-12-23 14:20\nEffort: 2 hours', '2026-12-21');
    expect(floored.items[0].deadlineDay.value).toBe(2);
    expect(floored.items[0].deadlineTime.value).toBe('14:00');
    expect(floored.warnings.join(' ')).toMatch(/floored to 14:00/);
  });

  it('ICS import skips outside-week events instead of weekday-mapping them', () => {
    const ics = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Next week class\r\nDTSTART:20261228T090000\r\nDTEND:20261228T110000\r\nEND:VEVENT\r\nEND:VCALENDAR';
    const r = importFromIcsOrMd(ics, '2026-12-21');
    expect(r.fixed).toHaveLength(0);
    expect(r.skippedOutside).toBe(1);
  });
});
