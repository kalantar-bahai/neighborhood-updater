import type { AddressHit } from './clusterNotebook';
import { addressKey } from './households';

// Home's address matches (#203): "12 Example Lane · 3 people", then where it is: the nucleus (a tap opens it), or the
// place marked "(no nucleus)" for people not yet in one.
export function addressHitLine(h: AddressHit): { address: string; target: string; nucleus: string | null } {
  const people = `${h.peopleCount} ${h.peopleCount === 1 ? 'person' : 'people'}`;
  return {
    address: `${h.address} · ${people}`,
    target: h.nucleus ? h.nucleus.name : `${h.placeName} (no nucleus)`,
    nucleus: h.nucleus?.name ?? null,
  };
}

// One list from each cluster's answer, as the Families card sorts addresses (street, then house number), then by
// nucleus (none first); up to `limit`.
export function mergeAddressHits(perCluster: AddressHit[][], limit: number): AddressHit[] {
  const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
  const byAddress = (a: AddressHit, b: AddressHit) => {
    const ka = addressKey(a.address)!, kb = addressKey(b.address)!;
    return cmp(ka.street, kb.street) || ka.num - kb.num;
  };
  return perCluster.flat()
    .sort((a, b) => byAddress(a, b) || cmp(a.nucleus?.name ?? '', b.nucleus?.name ?? ''))
    .slice(0, limit);
}
