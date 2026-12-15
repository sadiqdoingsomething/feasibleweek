import { render, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const capturedMotionProps: Record<string, unknown>[] = [];
let mockReducedMotion = false;

vi.mock('motion/react', () => {
  const React = require('react');
  const createComponent = (tag: string) =>
    React.forwardRef(({ children, initial, whileInView, viewport, transition, ...rest }: Record<string, unknown>, ref: unknown) => {
      capturedMotionProps.push({ initial, whileInView, viewport, transition });
      return React.createElement(tag, { ref, ...rest }, children);
    });
  return {
    motion: {
      section: createComponent('section'),
      div: createComponent('div'),
      aside: createComponent('aside'),
      article: createComponent('article'),
    },
    useReducedMotion: () => mockReducedMotion,
  };
});

import { RevealWindow } from '../components/RevealWindow';

describe('RevealWindow reversible scroll pop-up, reduced-motion, mobile blur-md & print safety', () => {
  beforeEach(() => {
    capturedMotionProps.length = 0;
    mockReducedMotion = false;
  });

  it('uses whileInView with once:false and spring stiffness 260 / damping 26', () => {
    render(
      <RevealWindow id="test-win">
        <p>Glass content</p>
      </RevealWindow>
    );

    expect(screen.getByText('Glass content')).toBeInTheDocument();
    expect(capturedMotionProps).toHaveLength(1);
    const props = capturedMotionProps[0] as {
      viewport: { once: boolean };
      transition: { type: string; stiffness: number; damping: number };
      initial: { opacity: number; y: number; scale: number };
      whileInView: { opacity: number; y: number; scale: number };
    };

    expect(props.viewport.once).toBe(false);
    expect(props.transition.type).toBe('spring');
    expect(props.transition.stiffness).toBe(260);
    expect(props.transition.damping).toBe(26);
    expect(props.initial.y).toBe(20);
    expect(props.whileInView.y).toBe(0);
    expect(props.whileInView.scale).toBe(1);
  });

  it('disables transform animations completely when prefers-reduced-motion is active', () => {
    mockReducedMotion = true;
    render(
      <RevealWindow id="reduced-win">
        <p>Reduced motion glass</p>
      </RevealWindow>
    );

    const el = document.getElementById('reduced-win');
    expect(el?.getAttribute('data-reduced-motion')).toBe('true');

    const props = capturedMotionProps[0] as {
      initial: Record<string, unknown>;
      whileInView: Record<string, unknown>;
      transition: { duration: number };
    };
    expect(props.initial.y).toBeUndefined();
    expect(props.initial.scale).toBeUndefined();
    expect(props.whileInView.y).toBeUndefined();
    expect(props.whileInView.scale).toBeUndefined();
    expect(props.transition.duration).toBe(0);
  });

  it('uses blur-md (not heavier), AA glass classes, and print-safe utilities & @media print rules', () => {
    render(
      <RevealWindow id="print-win">
        <p>Printable content</p>
      </RevealWindow>
    );

    const el = document.getElementById('print-win');
    expect(el?.className).toContain('backdrop-blur-md');
    expect(el?.className).not.toContain('backdrop-blur-xl');
    expect(el?.className).not.toContain('backdrop-blur-2xl');
    expect(el?.className).toContain('print:opacity-100');
    expect(el?.className).toContain('print:transform-none');
    expect(el?.className).toContain('print:backdrop-blur-none');

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('@media (max-width: 767px)');
    expect(css).toContain('backdrop-filter: blur(12px)');
    expect(css).toContain('@media print');
    expect(css).toContain('transform: none !important;');
    expect(css).toContain('backdrop-filter: none !important;');
  });
});
