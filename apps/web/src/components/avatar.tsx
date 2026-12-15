/** The Avatar of the design system: the initial in a circle, until the creatures of D4. */
export function Avatar({ name }: { name: string }) {
  const initial = [...name.trim()][0]?.toLocaleUpperCase('it') ?? '?';
  return (
    <span
      aria-hidden
      className="grid size-[2.5rem] shrink-0 place-items-center rounded-pill border-(length:--border-ink) border-border bg-canopy-soft type-title-s text-text"
    >
      {initial}
    </span>
  );
}
