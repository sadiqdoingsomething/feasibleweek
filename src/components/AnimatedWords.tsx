import { motion, useReducedMotion } from 'motion/react';
import { Language } from '../types/planner';

interface AnimatedWordsProps {
  text: string;
  lang: Language;
  className?: string;
  /** Change to replay once when phrase changes (e.g. feasible <-> infeasible). */
  animateKey?: string;
  delay?: number;
}

/**
 * Selective word-rise: English words rise in sequence once; Bangla animates
 * as one whole line (never split grapheme clusters). Numbers are never
 * passed here — callers render them instantly outside this component.
 * Parent heading should carry aria-label with full text; spans are aria-hidden.
 */
export function AnimatedWords({ text, lang, className = '', animateKey, delay = 0 }: AnimatedWordsProps) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <span className={className} data-animated-words="reduced">{text}</span>;
  }
  const parts = lang === 'bn' ? [text] : text.split(/\s+/).filter(Boolean);
  return (
    <span key={animateKey ?? text} className={className} data-animated-words={lang === 'bn' ? 'whole-line' : 'words'} aria-hidden="true">
      {parts.map((part, i) => (
        <motion.span
          key={`${part}-${i}`}
          className="inline-block will-change-transform"
          initial={{ opacity: 0, y: '0.45em' }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.42, delay: delay + i * 0.055, ease: [0.16, 1, 0.3, 1] }}
        >
          {part}{i < parts.length - 1 ? '\u00A0' : ''}
        </motion.span>
      ))}
    </span>
  );
}
