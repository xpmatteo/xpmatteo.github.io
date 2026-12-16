/*
    Commands are immutable objects representing the actions that can be taken by the player.
    They are used by both the human player and the AI to execute a move.
*/

export class Command {
    /**
     * @param {Game} game
     * @returns {GameEvent[]}
     */
    play(game) {
        throw new Error("abstract method");
    }

    isDeterministic() {
        return true;
    }

    /**
     * Identifies the command for the AI search: equal keys mean the same choice.
     * The ISMCTS tree merges the statistics of commands with equal keys, so the key
     * must be unique among the valid commands of a state, and stable across
     * determinizations (it must not depend on hidden cards or on dice to be rolled).
     * The default is toString(); override it when the printed form is not a good key.
     * @returns {string}
     */
    key() {
        return this.toString();
    }

    /**
     * What the command does, in words for the player, e.g. "plays Order Two Left".
     * Call it before the command is executed, while the units are still where it finds them.
     * @param {Game} game
     * @returns {string}
     */
    describe(game) {
        return this.toString();
    }
}

export class FlagResult {
    constructor(damage, retreatHexes) {
        this.damage = damage;
        this.retreats = retreatHexes;
    }

    static NO_EFFECT = new FlagResult(0, []);

    toString() {
        return `FlagResult(damage: ${this.damage}, retreatHexes: ${this.retreats})`;
    }

    static retreat(hexes) {
        return new FlagResult(0, hexes);
    }

    static damage(number) {
        return new FlagResult(number, []);
    }
}

/**
 * Computes the effect of the flags rolled against a unit.
 * The owner may ignore up to ignorableFlags flags; each flag not ignored requires
 * retreatHexesPerFlag hexes of retreat, and each hex that cannot be retreated costs one block.
 * A retreat onto a lone friendly leader (retreatPaths.leaderStops) stops there and fulfills it.
 * Among the choices, those with the least damage are offered: the result lists every hex the
 * unit may end in; it includes the unit's own hex if all flags may be ignored without losses.
 * @param {number} flags
 * @param {number} retreatHexesPerFlag
 * @param {number} ignorableFlags
 * @param {Object} retreatPaths as returned by Game.retreatPaths
 * @returns {FlagResult}
 */
export function handleFlags(flags, retreatHexesPerFlag, ignorableFlags, retreatPaths) {
    if (flags === 0) {
        return FlagResult.NO_EFFECT;
    }
    const maxDistance = retreatPaths.maxDistance;
    const leaderStops = retreatPaths.leaderStops || [];
    const options = [];
    for (let ignored = Math.min(ignorableFlags, flags); ignored >= 0; ignored--) {
        const required = (flags - ignored) * retreatHexesPerFlag;
        if (required === 0) {
            options.push({ damage: 0, hexes: retreatPaths[0], stay: true });
            continue;
        }
        const stops = leaderStops.filter(([, distance]) => distance <= required).map(([hex]) => hex);
        if (required <= maxDistance) {
            options.push({ damage: 0, hexes: retreatPaths[required].concat(stops) });
        } else if (stops.length > 0) {
            options.push({ damage: 0, hexes: stops });
        } else {
            options.push({ damage: required - maxDistance, hexes: maxDistance > 0 ? retreatPaths[maxDistance] : [] });
        }
    }
    const minDamage = Math.min(...options.map(option => option.damage));
    const best = options.filter(option => option.damage === minDamage);
    if (best.every(option => option.stay || option.hexes.length === 0)) {
        return new FlagResult(minDamage, []);
    }
    const hexes = [];
    for (const option of best) {
        for (const hex of option.hexes) {
            if (!hexes.includes(hex)) hexes.push(hex);
        }
    }
    return new FlagResult(minDamage, hexes);
}
