/* The six HDR light studios were removed to lighten the site (Dec 2026): the room is lit by the window
 * skies (WindowDaylight.ts) or by a sky image the user uploads ('custom'). Old saved studio numbers fall
 * back to the default window sky. */
export type StudioLightingId = number;

export const skyLightDefaults = { color: '#ffffff', brightness: 100, opacity: 85 };
