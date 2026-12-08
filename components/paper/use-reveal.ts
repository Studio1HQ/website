"use client";

import {
  useInView,
  useReducedMotion,
  type UseInViewOptions,
} from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";

/** The site's ease-out curve (as in components/home/ui). */
const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * A scroll-in reveal that never hides what's already on screen. The server
 * HTML draws every block, so the first paint (and Largest Contentful Paint
 * on phones, where the JavaScript takes seconds) doesn't wait for hydration.
 * Once the page is running, only blocks still below the viewport are hidden,
 * to rise in as they're scrolled to.
 *
 * Use with `initial={false}` and `animate={reveal(shown)}` on a motion element.
 */
export function useReveal<T extends Element>(
  margin: UseInViewOptions["margin"] = "-80px",
) {
  const ref = useRef<T>(null);
  const reduceMotion = useReducedMotion();
  const [below, setBelow] = useState(false);
  const inView = useInView(ref, { once: true, margin });
  useLayoutEffect(() => {
    const top = ref.current?.getBoundingClientRect().top;
    if (top !== undefined && top > window.innerHeight) setBelow(true);
  }, []);
  return { ref, shown: Boolean(reduceMotion) || !below || inView };
}

/**
 * The animate target for a revealed block: hidden at once (it's off screen),
 * shown with a rise. Plain values rather than variant labels, so nothing
 * inside the block picks them up.
 */
export function reveal(
  shown: boolean,
  { y = 28, delay = 0, duration = 0.9 } = {},
) {
  return shown
    ? { opacity: 1, y: 0, transition: { duration, ease: EASE, delay } }
    : { opacity: 0, y, transition: { duration: 0 } };
}
