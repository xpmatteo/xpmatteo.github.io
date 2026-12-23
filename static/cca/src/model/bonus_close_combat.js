/*
    Bonus close combat (rules, section 13): after a successful close combat and a
    momentum advance, some units may battle in close combat a second time.
    A bonus close combat is optional; after a successful bonus close combat the unit
    may momentum advance again, but may not battle a third time.
*/
import { WarriorInfantry } from "./units.js";

/**
 * @param {Unit} unit
 * @returns {boolean} true for the units that may make a bonus close combat without a leader
 */
export function battlesTwiceWithoutLeader(unit) {
    return unit.isMountedUnit() || unit instanceof WarriorInfantry;
}

/**
 * The single place that decides which units may make a bonus close combat after a
 * momentum advance.  Per the rules: mounted units (cavalry, chariots, elephants, and also
 * camels, which we do not have yet), warriors, with or without a leader, and
 * non-war-machine foot units with an attached leader (war machines are not implemented yet).
 * @param {Unit} unit
 * @param {Game} game
 * @returns {boolean}
 */
export function isEligibleForBonusCloseCombat(unit, game) {
    if (battlesTwiceWithoutLeader(unit)) {
        return true;
    }
    const hex = game.hexOfUnit(unit);
    const leader = hex && game.leaderAt(hex);
    return leader !== undefined && leader.side === unit.side;
}
