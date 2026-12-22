import React, { useEffect, useRef, useState } from "react";

export default function AnimatedNumber({ value = 0, suffix = "" }) {
  const numericTarget = Number(value) || 0;
  const [display, setDisplay] = useState(numericTarget);
  const prevRef = useRef(numericTarget);

  useEffect(() => {
    const start = prevRef.current;
    const end = numericTarget;
    if (start === end) {
      setDisplay(end);
      return;
    }

    const duration = 380;
    const startTime = performance.now();
    let rafId;

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = start + (end - start) * eased;
      setDisplay(Number.isInteger(end) ? Math.round(current) : Number(current.toFixed(1)));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        prevRef.current = end;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [numericTarget]);

  return (
    <span>
      {display}
      {suffix}
    </span>
  );
}
