/** A season is a calendar month in UTC. Its lists are fixed once it is over: nobody can still earn a place. */
export type Season = { id: string; name: string; from: number; to?: number };
export const SEASON: Season = { id: '2026-12', name: 'December 2026', from: 136_706_447, to: 142651765 }; // the block at 2026-12-01T00:00:00Z
