import type { DirectedTransition } from "./use-transition-director";

export function TransitionDirector({ transition }: { transition: DirectedTransition | null }) {
  if (!transition) return null;

  return (
    <div
      className={`transition-director transition-director--${transition.kind} is-${transition.phase}`}
      aria-hidden="true"
    >
      <i className="transition-director__paper" />
      <i className="transition-director__grain" />
    </div>
  );
}
