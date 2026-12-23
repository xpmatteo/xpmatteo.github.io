/*
    What covers a hex, besides the open ground.  A scenario says which hexes have terrain, and the
    terrain never changes during a game: so it belongs to the scenario, and clones of a game share it.
*/

/**
 * @typedef {Object} Terrain
 * @property {string} name
 * @property {boolean} [isImpassable] true if no unit or leader may enter the hex, by moving, retreating or evading
 * @property {boolean} [stopsMovement] true if a unit or leader that enters the hex may move no further that turn; it
 *   does not stop who retreats or evades
 * @property {boolean} [isHill]
 * @property {number} [maxCloseCombatDice] the most dice a unit rolls in close combat out of the hex or into it
 * @property {number} [maxRangedCombatDice] the most dice a unit rolls in ranged combat out of the hex
 */

/**
 * A river that cannot be forded, as rivers are unless the scenario says otherwise.  It does not block the line of sight.
 * @type {Terrain}
 */
export const RIVER = Object.freeze({ name: "river", isImpassable: true });

/**
 * A river hex that the scenario says can be forded.  It does not block the line of sight.
 * @type {Terrain}
 */
export const FORDABLE_RIVER = Object.freeze({
    name: "fordable river", stopsMovement: true, maxCloseCombatDice: 2, maxRangedCombatDice: 1,
});

/**
 * A hill does not hinder movement; for its dice see maxCloseCombatDice, for the line of sight hillBlocksLineOfSight
 * @type {Terrain}
 */
export const HILL = Object.freeze({ name: "hill", isHill: true });

const UPHILL_DICE = 2;
const FOOT_ON_HILL_DICE = 3;
const MOUNTED_ON_HILL_DICE = 2;

const isHill = terrain => terrain !== undefined && terrain.isHill === true;

/**
 * The terrain limits the dice of a unit in close combat, but not those that a card adds.
 * Undefined terrain is open ground.
 * @param {Unit} unit the unit that rolls the dice
 * @param {Terrain|undefined} from the terrain it battles from
 * @param {Terrain|undefined} to the terrain of its target
 * @returns {number} Infinity if there is no limit
 */
export function maxCloseCombatDice(unit, from, to) {
    let max = Infinity;
    if (from && from.maxCloseCombatDice) max = Math.min(max, from.maxCloseCombatDice);
    if (to && to.maxCloseCombatDice) max = Math.min(max, to.maxCloseCombatDice);
    if (isHill(from)) {
        max = Math.min(max, unit.isFootUnit() ? FOOT_ON_HILL_DICE : MOUNTED_ON_HILL_DICE);
    } else if (isHill(to)) {
        max = Math.min(max, UPHILL_DICE);
    }
    return max;
}

/**
 * @param {Terrain|undefined} from the terrain the unit shoots from
 * @returns {number} Infinity if there is no limit
 */
export function maxRangedCombatDice(from) {
    return from && from.maxRangedCombatDice || Infinity;
}

/**
 * A hill hides what is behind it, except between two hexes that are on a hill themselves: they are at the same level
 * @param {Terrain|undefined} between the terrain of a hex on the line of sight
 * @param {Terrain|undefined} from
 * @param {Terrain|undefined} to
 * @returns {boolean}
 */
export function hillBlocksLineOfSight(between, from, to) {
    return isHill(between) && !(isHill(from) && isHill(to));
}
