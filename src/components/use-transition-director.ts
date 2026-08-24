import { useCallback, useEffect, useRef, useState } from "react";
import { TRANSITION_TIMINGS, type TransitionKind } from "@/domain/transitions";

type TransitionPhase = "cover" | "reveal";

export type DirectedTransition = {
  kind: TransitionKind;
  phase: TransitionPhase;
};

export function useTransitionDirector() {
  const [transition, setTransition] = useState<DirectedTransition | null>(null);
  const busyRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  useEffect(
    () => () => {
      clearTimers();
    },
    [clearTimers],
  );

  const directTransition = useCallback((kind: TransitionKind, changeScene: () => void) => {
    if (busyRef.current) return false;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      changeScene();
      return true;
    }

    busyRef.current = true;
    const timing = TRANSITION_TIMINGS[kind];
    setTransition({ kind, phase: "cover" });

    const coverTimer = window.setTimeout(() => {
      changeScene();
      window.requestAnimationFrame(() => setTransition({ kind, phase: "reveal" }));

      const revealTimer = window.setTimeout(() => {
        setTransition(null);
        busyRef.current = false;
        timersRef.current = [];
      }, timing.reveal);
      timersRef.current.push(revealTimer);
    }, timing.cover);
    timersRef.current.push(coverTimer);
    return true;
  }, []);

  return { transition, directTransition };
}
