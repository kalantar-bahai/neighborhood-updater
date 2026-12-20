// The map's style, in one place so it can later point at a self-hosted copy (#297). VersaTiles "colorful" from the
// public VersaTiles server: free, no key (owner's choice, 2026-12-04). Its sources carry the
// "© OpenStreetMap contributors" credit, which the map's attribution control shows.
export const MAP_STYLE_URL = 'https://tiles.versatiles.org/assets/styles/colorful/style.json';

// The boundary colours: drawn shapes solid blue, census block groups a lighter dashed purple.
export const BOUNDARY_COLORS = { drawn: '#2b6cb0', area: '#805ad5' } as const;

// A town's own outline (#520): a thick dark grey line with no fill, so it isn't taken for a nucleus.
export const TOWN_COLOR = '#2d3748';

// Wait this long for the map style before drawing the boundaries on a plain background instead (#299).
export const STYLE_TIMEOUT_MS = 8000;

// The plain background used when the style can't load, e.g. blocked by a browser extension (#299): the boundaries
// still show, with no streets under them.
export const FALLBACK_STYLE = {
  version: 8 as const,
  sources: {},
  layers: [{ id: 'background', type: 'background' as const, paint: { 'background-color': '#f7fafc' } }],
};

export const MAP_NOTES = {
  noBackground: "The map background couldn't load (a browser extension or network may be blocking it), so the boundaries are shown on a plain background.",
  noWebGl: "This browser can't show the map (WebGL is off or unavailable).",
} as const;

// How long the credit shows on a phone before folding to its (i) (#303), the time OpenStreetMap's guidelines name.
export const CREDIT_SHOW_MS = 5000;
