// A ref for an inline confirm that opens below its button: scrolls it into view as it opens, since at the end of a
// long panel or card it would otherwise open below the fold on a phone (#356). Pass it as `ref={revealOnOpen}`. Being one
// module-level function, React calls it only when the element mounts, not on every render (a typed reason or a
// ticked box doesn't pull the page back).
export function revealOnOpen(el: HTMLElement | null): void {
  el?.scrollIntoView({ block: 'nearest' });
}
