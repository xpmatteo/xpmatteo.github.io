/*
    Where can a piece go?  Every movement, retreat and evasion is the same walk over the map.
    What changes is which hexes are next (all around, or only towards home), and the footing:
    what a hex does to the piece that steps into it.  The footings are all here, so a new rule
    about entering or crossing hexes (e.g. other terrain) has one place to go.

    This code is hot in the AI: validDestinations runs in every rollout.
*/

/** The piece may end here, and may go on */
export const OPEN = "open";
/** The piece may go on, but may not end here */
export const CROSS = "cross";
/** The piece may end here, but may not go on */
export const STOP = "stop";
/** The piece may not enter */
export const BLOCKED = "blocked";

/**
 * @param {Hex} fromHex never among the hexes reached
 * @param {number} steps the most hexes the piece may walk
 * @param {function(Hex): ReadonlyArray<Hex>} neighbors the hexes of the map that come next
 * @param {function(Hex): string} footing OPEN, CROSS, STOP or BLOCKED
 * @returns {{openAt: Hex[][], stopsAt: Hex[][]}} for each distance from 0 to steps, the hexes
 *   where the piece may end: in openAt it could go on, in stopsAt it must stop.  Each hex is
 *   listed once, at its shortest distance.
 */
export function walk(fromHex, steps, neighbors, footing) {
    const visited = new Set([fromHex]);
    const openAt = [[]];
    const stopsAt = [[]];
    let frontier = [fromHex];
    for (let distance = 1; distance <= steps; distance++) {
        const open = [];
        const stops = [];
        const newFrontier = [];
        for (const hex of frontier) {
            for (const next of neighbors(hex)) {
                if (visited.has(next)) continue;
                visited.add(next);
                const found = footing(next);
                if (found === BLOCKED) continue;
                if (found === STOP) {
                    stops.push(next);
                    continue;
                }
                newFrontier.push(next);
                if (found === OPEN) open.push(next);
            }
        }
        openAt.push(open);
        stopsAt.push(stops);
        frontier = newFrontier;
    }
    return { openAt, stopsAt };
}

/**
 * @param {{openAt: Hex[][], stopsAt: Hex[][]}} walked as returned by walk
 * @param {number} [min] the shortest distance
 * @param {number} [max] the longest distance
 * @returns {Hex[]} all the hexes where the piece may end, between those distances
 */
export function destinations({ openAt, stopsAt }, min = 1, max = openAt.length - 1) {
    const result = [];
    for (let distance = min; distance <= max; distance++) {
        result.push(...stopsAt[distance], ...openAt[distance]);
    }
    return result;
}

/**
 * No piece enters impassable terrain.  A unit may not enter a hex with another unit, though some
 * cards let it cross friendly ones.  A lone enemy leader blocks it.  It may join a lone friendly leader, if it has no leader of
 * its own, but it must stop there.
 * @param {Game} game
 * @param {Side} side the side of the unit
 * @param {Hex} fromHex where the unit is, with its attached leader if any
 * @param {boolean} [crossesFriendlies] true if the unit may cross friendly units
 * @returns {function(Hex): string}
 */
export function unitFooting(game, side, fromHex, crossesFriendlies = false) {
    const hasLeader = game.leaderAt(fromHex) !== undefined;
    return hex => {
        if (game.isImpassable(hex)) return BLOCKED;
        const unit = game.unitAt(hex);
        if (unit) return crossesFriendlies && unit.side === side ? CROSS : BLOCKED;
        const leader = game.leaderAt(hex);
        if (!leader) return OPEN;
        return leader.side === side && !hasLeader ? STOP : BLOCKED;
    };
}

/**
 * No piece enters impassable terrain.  A leader moving or evading by himself goes through friendly
 * units and leaders but not through enemy ones.  He may end on a friendly unit, but not on another leader.
 * @param {Game} game
 * @param {Side} side the side of the leader
 * @returns {function(Hex): string}
 */
export function leaderFooting(game, side) {
    return hex => {
        if (game.isImpassable(hex)) return BLOCKED;
        const unit = game.unitAt(hex);
        if (unit && unit.side !== side) return BLOCKED;
        const leader = game.leaderAt(hex);
        if (!leader) return OPEN;
        return leader.side === side ? CROSS : BLOCKED;
    };
}

/**
 * Who moves into a hex that stops movement (a ford) goes no further, and so cannot cross it if he may not end there.
 * Only for movement: terrain does not stop who retreats or evades.
 * @param {Game} game
 * @param {function(Hex): string} footing one of the footings above
 * @returns {function(Hex): string}
 */
export function movementFooting(game, footing) {
    if (game.terrain.size === 0) return footing;
    return hex => {
        const found = footing(hex);
        if (!game.stopsMovement(hex)) return found;
        return found === OPEN || found === STOP ? STOP : BLOCKED;
    };
}
