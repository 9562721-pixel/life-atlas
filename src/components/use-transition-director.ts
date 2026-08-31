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
  const framesRef = useRef<number[]>([]);
  const pendingRef = useRef<{ kind: TransitionKind; changeScene: () => void } | null>(null);
  const directTransitionRef = useRef<(kind: TransitionKind, changeScene: () => void) => boolean>(
    () => false,
  );

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
    framesRef.current.forEach((frame) => window.cancelAnimationFrame(frame));
    framesRef.current = [];
  }, []);

  useEffect(
    () => () => {
      clearTimers();
      pendingRef.current = null;
    },
    [clearTimers],
  );

  const directTransition = useCallback((kind: TransitionKind, changeScene: () => void) => {
    if (busyRef.current) {
      pendingRef.current = { kind, changeScene };
      return true;
    }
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
        const pending = pendingRef.current;
        pendingRef.current = null;
        if (pending) {
          const frame = window.requestAnimationFrame(() => {
            framesRef.current = framesRef.current.filter((value) => value !== frame);
            directTransitionRef.current(pending.kind, pending.changeScene);
          });
          framesRef.current.push(frame);
        }
      }, timing.reveal);
      timersRef.current.push(revealTimer);
    }, timing.cover);
    timersRef.current.push(coverTimer);
    return true;
  }, []);

  directTransitionRef.current = directTransition;

  return { transition, directTransition };
}
