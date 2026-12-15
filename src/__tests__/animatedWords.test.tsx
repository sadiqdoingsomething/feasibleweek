import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AnimatedWords } from '../components/AnimatedWords';

describe('AnimatedWords selective animation', () => {
  it('splits English into words, aria-hidden for parent label', () => {
    const { container } = render(<h1 aria-label="This week doesn't fit"><AnimatedWords text="This week doesn't fit" lang="en" /></h1>);
    expect(screen.getByRole('heading', { name: "This week doesn't fit" })).toBeTruthy();
    expect(container.querySelector('[data-animated-words="words"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-animated-words="words"] > span')).toHaveLength(4);
  });
  it('Bangla whole line, never split', () => {
    const { container } = render(<AnimatedWords text="এই সপ্তাহে ধরছে না" lang="bn" />);
    expect(container.querySelector('[data-animated-words="whole-line"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-animated-words="whole-line"] > span')).toHaveLength(1);
  });
});
