// The map's style, in one place so it can later point at a self-hosted copy (#297). VersaTiles "colorful" from the
// public VersaTiles server: free, no key (owner's choice, 2026-12-04). Its sources carry the
// "© OpenStreetMap contributors" credit, which the map's attribution control shows.
export const MAP_STYLE_URL = 'https://tiles.versatiles.org/assets/styles/colorful/style.json';

// The boundary colours: drawn shapes solid blue, census block groups a lighter dashed purple.
export const BOUNDARY_COLORS = { drawn: '#2b6cb0', area: '#805ad5' } as const;
