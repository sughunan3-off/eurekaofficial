import React, { useEffect, useRef } from 'react';
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';

/**
 * Shared compositor-only motion tokens aligned across all public pages,
 * dashboards, modals, and micro-interactions.
 */
export const MOTION_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.9,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
  mass: 1,
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: 'some' as const,
};

/**
 * Global thin emerald scroll progress indicator pinned to the top edge.
 * Uses window scroll only so it never hits ref-hydration issues.
 */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: '0% 50%' }}
      className="no-print scroll-progress-bar fixed top-0 left-0 right-0 z-[65] h-[2.5px] bg-[#15803D] pointer-events-none"
    />
  );
}

/**
 * Smooth page-level wrapper used inside <AnimatePresence mode="wait">.
 */
export function PageTransition({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Compact tab panel transition for dashboards and segmented views.
 */
export function TabPanelTransition({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.18, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Scroll-triggered fade + subtle vertical rise reveal.
 */
export function RevealSection({
  children,
  delay = 0,
  y = 18,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.4, delay, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered container & item primitives for card grids and lists.
 */
export function StaggerContainer({
  children,
  stagger = 0.045,
  delay = 0.02,
  className = '',
}: {
  children: React.ReactNode;
  stagger?: number;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_ONCE}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
            delayChildren: delay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
  hoverLift = false,
}: {
  children: React.ReactNode;
  className?: string;
  hoverLift?: boolean;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.34, ease: MOTION_EASE },
        },
      }}
      whileHover={hoverLift ? { y: -3, transition: { duration: 0.16, ease: MOTION_EASE } } : undefined}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Compositor-friendly animated counter for numeric KPIs and totals.
 * Respects reduced-motion preferences by jumping straight to the target value.
 */
export function AnimatedNumber({
  value,
  duration = 0.65,
  format,
}: {
  value: number;
  duration?: number;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const shouldReduceMotion = useReducedMotion();
  const motionVal = useMotionValue(shouldReduceMotion ? value : 0);
  const rounded = useTransform(motionVal, (latest) => {
    const intVal = Math.round(latest);
    return format ? format(intVal) : intVal.toLocaleString();
  });

  useEffect(() => {
    if (!inView) return;
    if (shouldReduceMotion) {
      motionVal.set(value);
      return;
    }
    const controls = animate(motionVal, value, {
      duration,
      ease: MOTION_EASE,
    });
    return () => controls.stop();
  }, [inView, value, duration, motionVal, shouldReduceMotion]);

  return (
    <motion.span ref={ref}>
      {rounded}
    </motion.span>
  );
}
