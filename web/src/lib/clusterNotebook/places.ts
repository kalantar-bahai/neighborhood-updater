import type { PlaceData } from '../place';

// PROVISIONAL until cluster-notebook settles its shape (their #535): not to be merged like this.
export async function getPlace(id: string): Promise<PlaceData | null> {
  void id;
  return null;
}
