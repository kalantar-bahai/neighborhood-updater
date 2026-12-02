// Address suggestions while typing (person edit stage 4), worked out on the phone from the neighbourhood's address book
// (Nucleus.addressBook, loaded with the page), so typing never waits on the network. Browser-safe.

export interface AddressBook { streets: string[]; buildings: { name: string; street: string | null }[] }

// A leading house number: 12, 12B, 10-12.
const NUMBER = /^(\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?)\s+(.*)$/;
const words = (s: string) => s.toLowerCase().split(/[\s,]+/).filter(Boolean);

// The index of the name's word where the typed words start matching (each typed word the start of a name word, in
// order, next to each other), or -1.
function matchAt(name: string[], typed: string[]): number {
  for (let i = 0; i + typed.length <= name.length; i++) {
    if (typed.every((t, j) => name[i + j].startsWith(t))) return i;
  }
  return -1;
}

// Streets and buildings whose words start with what was typed after an optional house number, the number kept in
// front. Names matched from their first word come first; then the book's order, streets before buildings. Nothing
// for an empty box, a number alone, or a name already typed in full.
export function suggestAddresses(book: AddressBook, typed: string, limit = 5): string[] {
  const text = typed.trim();
  const m = NUMBER.exec(text);
  const number = m ? m[1] : '';
  const want = words(m ? m[2] : text);
  if (want.length === 0) return [];
  const names = [...book.streets, ...book.buildings.map(b => b.name)];
  // Already a known street or building, typed in full: nothing more to offer.
  if (names.some(n => (number ? `${number} ${n}` : n).toLowerCase() === text.toLowerCase())) return [];
  const first: string[] = [], later: string[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const at = matchAt(words(name), want);
    if (at < 0) continue;
    (at === 0 ? first : later).push(number ? `${number} ${name}` : name);
  }
  return [...first, ...later].slice(0, limit);
}
