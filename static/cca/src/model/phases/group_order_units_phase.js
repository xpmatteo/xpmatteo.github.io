import { Hex } from "../../lib/hexlib.js";
import { MAP_CENTER, MAP_EAST, MAP_WEST } from "../board.js";
import { endPhaseCommand } from "../commands/EndPhaseCommand.js";
import { OrderUnitCommand } from "../commands/order_unit_command.js";
import { sortHexes } from "./order_units_phase.js";
import { Phase } from "./Phase.js";

/**
 * Units in "adjacent linked hexes": each unit is adjacent to another one of the group
 * @param {Hex[]} hexes
 * @returns {boolean} true if the hexes form one connected group
 */
export function isConnected(hexes) {
    if (hexes.length <= 1) {
        return true;
    }
    const reached = new Set([hexes[0]]);
    const queue = [hexes[0]];
    while (queue.length > 0) {
        const hex = queue.shift();
        for (const other of hexes) {
            if (!reached.has(other) && hex.distance(other) === 1) {
                reached.add(other);
                queue.push(other);
            }
        }
    }
    return reached.size === hexes.length;
}

/**
 * A hex on a section border belongs to both sections
 * @param {Hex[]} hexes
 * @returns {boolean} true if the hexes are all in the left and center sections, or all in
 *   the center and right sections
 */
export function spansAtMostTwoSections(hexes) {
    return hexes.every(hex => MAP_WEST.has(hex) || MAP_CENTER.has(hex)) ||
        hexes.every(hex => MAP_EAST.has(hex) || MAP_CENTER.has(hex));
}

function anySpan(hexes) {
    return true;
}

/*
    Orders a group of units in adjacent linked hexes (Line Command, Double Time).

    Ordering every connected subset would make far too many commands for the AI, and
    ordering more units never hurts, since ordered units need not move or battle.  So the
    AI chooses among the groups grown from each eligible unit, in breadth-first order, up to
    the maximum size: with no maximum, that is each whole linked group.
    A human may build any linked group: see orderableHexes and canUnorder.
 */
export class GroupOrderUnitsPhase extends Phase {
    /**
     * @param {number} maxUnits the maximum size of the group; Infinity for no limit
     * @param {(unit: Unit, game: Game, hex: Hex) => boolean} isEligible
     * @param {(hexes: Hex[]) => boolean} isSpanAllowed a test on the sections the group spans
     */
    constructor(maxUnits, isEligible, isSpanAllowed = anySpan) {
        super(maxUnits === Infinity ? `order a group of linked units` : `order a group of up to ${maxUnits} linked units`);
        this.maxUnits = maxUnits;
        this.isEligible = isEligible;
        this.isSpanAllowed = isSpanAllowed;
    }

    /**
     * @param {Game} game
     * @returns {Hex[]}
     */
    #eligibleHexes(game) {
        const hexes = [];
        game.foreachUnit((unit, hex) => {
            if (unit.side === game.currentSide && this.isEligible(unit, game, hex)) {
                hexes.push(hex);
            }
        });
        return sortHexes(hexes);
    }

    /**
     * @param {Game} game
     * @returns {Hex[]}
     */
    orderedHexes(game) {
        return this.#eligibleHexes(game).filter(hex => game.isOrdered(game.unitAt(hex)));
    }

    /**
     * The groups grown breadth-first from each eligible unit, without duplicates
     * @param {Game} game
     * @returns {Hex[][]}
     */
    candidateGroups(game) {
        const eligible = this.#eligibleHexes(game);
        const groups = new Map();
        for (const seed of eligible) {
            const group = [seed];
            const queue = [seed];
            while (queue.length > 0 && group.length < this.maxUnits) {
                const hex = queue.shift();
                for (const other of eligible) {
                    if (group.length >= this.maxUnits) break;
                    if (hex.distance(other) === 1 && !group.includes(other) && this.isSpanAllowed(group.concat([other]))) {
                        group.push(other);
                        queue.push(other);
                    }
                }
            }
            const sorted = sortHexes(group);
            const key = sorted.toString();
            if (!groups.has(key)) {
                groups.set(key, sorted);
            }
        }
        return Array.from(groups.values());
    }

    validCommands(game) {
        if (this.orderedHexes(game).length > 0) {
            return [endPhaseCommand()];
        }
        const commands = this.candidateGroups(game).map(group => new OrderUnitCommand(group));
        if (commands.length === 0) {
            return [endPhaseCommand()];
        }
        return commands;
    }

    /* Auto-order units if there is no choice to be made */
    executePreliminaryOperations(game) {
        const groups = this.candidateGroups(game);
        if (groups.length === 1) {
            groups[0].filter(hex => !game.isOrdered(game.unitAt(hex))).forEach(hex => game.orderUnit(hex));
        }
    }

    __eligibleUnits(game) {
        return this.#eligibleHexes(game).map(hex => game.unitAt(hex));
    }

    /**
     * The units that may join the group ordered so far
     * @param {Game} game
     * @returns {Set<Hex>}
     */
    orderableHexes(game) {
        const eligible = this.#eligibleHexes(game);
        const ordered = eligible.filter(hex => game.isOrdered(game.unitAt(hex)));
        if (ordered.length >= this.maxUnits) {
            return new Set();
        }
        if (ordered.length === 0) {
            return new Set(eligible);
        }
        return new Set(eligible.filter(hex =>
            !ordered.includes(hex) &&
            ordered.some(o => o.distance(hex) === 1) &&
            this.isSpanAllowed(ordered.concat([hex]))));
    }

    /**
     * @param {Game} game
     * @param {Hex} hex an ordered hex
     * @returns {boolean} true if the rest of the group stays linked without the hex
     */
    canUnorder(game, hex) {
        return isConnected(this.orderedHexes(game).filter(h => h !== hex));
    }

    requiresDeepThought() {
        return true;
    }
}
