// Which cards are open on first seeing a page, the same on a nucleus's and a place's (#518). Every other card starts
// closed. One the user has opened or closed stays as they left it (AppClient).
const OPEN_AT_FIRST = ['diagram', 'people', 'families', 'activities', 'narrative'];

export function opensAtFirst(card: string): boolean { return OPEN_AT_FIRST.includes(card); }

// The card listing the nuclei in this one or in a locality (owner, #518). The cluster's lists its localities.
export function includedNucleiTitle(n: number): string { return `Included nuclei · ${n}`; }
// An Area's card (#626): nuclei and localities together.
export function includedTitle(n: number): string { return `Included · ${n}`; }
