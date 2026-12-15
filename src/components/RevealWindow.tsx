import { motion, useReducedMotion } from 'motion/react';
import { ReactNode } from 'react';

interface RevealWindowProps {
  children: ReactNode;
  id?: string;
  as?: 'section' | 'div' | 'aside';
  className?: string;
  ariaLabelledBy?: string;
  glass?: boolean;
  delay?: number;
}

function detectsReducedMotion(hookVal: boolean | null): boolean {
  if (hookVal) return true;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

/**
 * Reversible scroll-triggered floating glass window.
 * - Uses motion `whileInView` with `viewport={{ once: false }}` and spring `stiffness: 260, damping: 26`
 *   so panels pop in on scroll down and reverse cleanly on scroll up.
 * - Respects `prefers-reduced-motion`: disables transform/scale/y animation completely.
 * - Uses `backdrop-blur-md` (not heavier) on mobile for smooth frame times, while keeping AA contrast.
 * - Print-safe: full opacity, no blur, no transform in `@media print`.
 */
export function RevealWindow({
  children,
  id,
  as = 'section',
  className = '',
  ariaLabelledBy,
  glass = true,
  delay = 0,
}: RevealWindowProps) {
  const hookReduced = useReducedMotion();
  const reducedMotion = detectsReducedMotion(hookReduced);

  const glassClasses = glass
    ? 'glass-window backdrop-blur-md text-[#0B3B3C] dark:text-[#E7F2EF] rounded-2xl'
    : '';

  const printSafeClasses =
    'reveal-window print:opacity-100 print:transform-none print:backdrop-blur-none print:shadow-none print:bg-white print:text-black';

  const combinedClass = `${glassClasses} ${printSafeClasses} ${className}`.trim();

  const initial = reducedMotion ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.985 };
  const whileInView = reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 };
  const transition = reducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 260, damping: 26, delay };

  const Tag = as === 'aside' ? motion.aside : as === 'div' ? motion.div : motion.section;

  return (
    <Tag
      id={id}
      aria-labelledby={ariaLabelledBy}
      data-reveal-window="true"
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      initial={initial}
      whileInView={whileInView}
      viewport={{ once: false, amount: 0.08 }}
      transition={transition}
      className={combinedClass}
    >
      {children}
    </Tag>
  );
}
