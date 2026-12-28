"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { LARGEST_WIDTH, imageUrl } from "@/lib/image-url";

type LoopVideoProps = {
  src: string;
  /** The first frame, shown until the video plays and with reduced motion. */
  poster: string;
  alt: string;
  /** Plain MDX attributes arrive as strings. */
  width: number | string;
  height: number | string;
};

/**
 * A silent screen recording that loops like a GIF, at a fraction of the size.
 * It only downloads and plays while it's on screen. Visitors who ask for less
 * motion see the poster.
 */
export function LoopVideo({ src, poster, alt, width, height }: LoopVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const video = ref.current;
    if (!video || reduceMotion) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        // A browser may refuse to autoplay (battery saver): the poster stays.
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [reduceMotion]);

  return (
    <video
      ref={ref}
      className="block h-auto w-full bg-[#f4efe7]"
      src={src}
      poster={imageUrl({ src: poster, width: LARGEST_WIDTH })}
      width={width}
      height={height}
      preload="none"
      loop
      muted
      playsInline
      role="img"
      aria-label={alt}
    />
  );
}
