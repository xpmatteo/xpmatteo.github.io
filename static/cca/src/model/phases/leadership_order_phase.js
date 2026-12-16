import { Hex } from "../../lib/hexlib.js";
import { endPhaseCommand } from "../commands/EndPhaseCommand.js";
import { Command } from "../commands/commands.js";
import { OrderUnitCommand } from "../commands/order_unit_command.js";
import { isConnected } from "./group_order_units_phase.js";
import { sortHexes } from "./order_units_phase.js";
import { Phase } from "./Phase.js";

/*
    The order phase of the Leadership cards: order one leader (the "designated" leader), the
    unit he is attached to, and up to N units or lone leaders in adjacent linked hexes: the
    leader's hex and the ordered hexes form one connected group.  Or order one unit of your choice.

    The card (game.currentCard) may restrict the leader to one section, with
    sectionAreas(game): the leader's hex must lie in one of the areas.  The linked units need
    not: they only need to be linked to the leader.
    Designating a leader replaces game.currentCard with card.withLeader(hex), which remembers
    the leader's hex (the phase reads it from there) and, for Leadership Any Section, the
    section chosen, for Counter Attack.

    A leader may not detach on a Leadership card: an attached designated leader moves with his
    unit, so only the unit is ordered.  A lone designated leader is ordered, and may move.

    The AI chooses among a few groups for each leader: those grown breadth-first from each of
    his neighbors, up to N hexes (ordering more units never hurts, since ordered units need
    not move or battle); and among single units that are in none of those groups.
 */

/**
 * Orders the designated leader and his group
 */
export class LeadershipOrderCommand extends Command {
    /**
     * @param {Hex} leaderHex the designated leader's hex
     * @param {Hex[]} hexes the linked hexes: units, or lone leaders
     */
    constructor(leaderHex, hexes) {
        super();
        this.leaderHex = leaderHex;
        this.hexes = sortHexes(hexes);
    }

    toString() {
        return `Leadership(${this.leaderHex}: ${this.hexes})`;
    }

    play(game) {
        designateLeader(game, this.leaderHex);
        this.hexes.forEach(hex => orderHex(game, hex));
        return [];
    }

    isDeterministic() {
        return true;
    }
}

/**
 * @param {Game} game
 * @param {Hex} hex a hex with a unit, or with a lone leader
 */
function orderHex(game, hex) {
    if (game.unitAt(hex)) {
        game.orderUnit(hex);
    } else {
        game.orderLeader(hex);
    }
}

function unorderHex(game, hex) {
    if (game.unitAt(hex)) {
        game.unorderUnit(hex);
    } else {
        game.unorderLeader(hex);
    }
}

function isHexOrdered(game, hex) {
    const unit = game.unitAt(hex);
    if (unit) {
        return game.isOrdered(unit);
    }
    const leader = game.leaderAt(hex);
    return leader !== undefined && game.isLeaderOrdered(leader);
}

/**
 * @param {Game} game
 * @param {Hex} leaderHex
 */
function designateLeader(game, leaderHex) {
    game.currentCard = game.currentCard.withLeader(leaderHex, game);
    orderHex(game, leaderHex);
}

/**
 * @param {Game} game
 * @returns {Hex|null} the hex of the leader designated this turn
 */
function designatedLeaderHex(game) {
    return (game.currentCard && game.currentCard.designatedLeaderHex) || null;
}

export class LeadershipOrderPhase extends Phase {
    /**
     * @param {number} linkedHexes the number of linked hexes, besides the leader's, that may be ordered
     */
    constructor(linkedHexes) {
        super(`order a leader and up to ${linkedHexes} linked units, or 1 unit`);
        this.linkedHexes = linkedHexes;
    }

    /**
     * @param {Game} game
     * @returns {Set<Hex>[]|null} the areas the leader must be in, null for any section
     */
    #areas(game) {
        const card = game.currentCard;
        return card && card.sectionAreas ? card.sectionAreas(game) : null;
    }

    /**
     * @param {Hex} hex
     * @param {Set<Hex>[]|null} areas
     * @returns {boolean} true if the hex is in one of the areas
     */
    #fits(hex, areas) {
        return areas === null || areas.some(area => area.has(hex));
    }

    /**
     * @param {Game} game
     * @returns {Hex[]} the hexes of the leaders that may be designated
     */
    leaderHexes(game) {
        const areas = this.#areas(game);
        const result = [];
        game.foreachLeader((leader, hex) => {
            if (leader.side === game.currentSide && this.#fits(hex, areas)) {
                result.push(hex);
            }
        });
        return sortHexes(result);
    }

    /**
     * @param {Game} game
     * @param {Hex} leaderHex
     * @returns {Hex[]} the hexes that could join the leader's group: friendly units, and lone
     *   friendly leaders, other than the leader's hex
     */
    #linkable(game, leaderHex) {
        const result = [];
        game.foreachUnit((unit, hex) => {
            if (unit.side === game.currentSide && hex !== leaderHex) {
                result.push(hex);
            }
        });
        game.foreachLeader((leader, hex) => {
            if (leader.side === game.currentSide && hex !== leaderHex && !game.unitAt(hex)) {
                result.push(hex);
            }
        });
        return sortHexes(result);
    }

    /**
     * The groups of linked hexes grown breadth-first from each neighbor of the leader
     * @param {Game} game
     * @param {Hex} leaderHex
     * @returns {Hex[][]} without the leader's hex
     */
    groupsOf(game, leaderHex) {
        const linkable = this.#linkable(game, leaderHex);
        const seeds = linkable.filter(hex => hex.distance(leaderHex) === 1);
        if (seeds.length === 0 || this.linkedHexes === 0) {
            return [[]];
        }
        const groups = new Map();
        for (const seed of seeds) {
            const group = [seed];
            const queue = [seed, leaderHex];
            while (queue.length > 0 && group.length < this.linkedHexes) {
                const hex = queue.shift();
                for (const other of linkable) {
                    if (group.length >= this.linkedHexes) break;
                    if (hex.distance(other) === 1 && !group.includes(other)) {
                        group.push(other);
                        queue.push(other);
                    }
                }
            }
            const sorted = sortHexes(group);
            groups.set(sorted.toString(), sorted);
        }
        return Array.from(groups.values());
    }

    /**
     * @param {Game} game
     * @returns {boolean} true if a leader was designated or a unit ordered
     */
    hasOrdered(game) {
        return designatedLeaderHex(game) !== null || game.orderedUnits.length > 0 || game.orderedLeaders.length > 0;
    }

    /**
     * @param {Game} game
     * @returns {Command[]} the group of each designated leader, and the single units not in any group
     */
    #options(game) {
        const commands = [];
        const covered = new Set();
        for (const leaderHex of this.leaderHexes(game)) {
            for (const group of this.groupsOf(game, leaderHex)) {
                commands.push(new LeadershipOrderCommand(leaderHex, group));
                covered.add(leaderHex);
                group.forEach(hex => covered.add(hex));
            }
        }
        const singles = [];
        game.foreachUnit((unit, hex) => {
            if (unit.side === game.currentSide && !covered.has(hex)) {
                singles.push(hex);
            }
        });
        sortHexes(singles).forEach(hex => commands.push(new OrderUnitCommand([hex])));
        return commands;
    }

    validCommands(game) {
        if (this.hasOrdered(game)) {
            return [endPhaseCommand()];
        }
        const commands = this.#options(game);
        return commands.length > 0 ? commands : [endPhaseCommand()];
    }

    /* Order automatically if there is no choice to be made */
    executePreliminaryOperations(game) {
        if (this.hasOrdered(game)) {
            return;
        }
        const commands = this.#options(game);
        if (commands.length === 1) {
            commands[0].play(game);
        }
    }

    /** Any unit may be ordered, as the unit of your choice */
    __eligibleUnits(game) {
        const units = [];
        game.foreachUnit(unit => {
            if (unit.side === game.currentSide) {
                units.push(unit);
            }
        });
        return units;
    }

    __eligibleLeaders(game) {
        return this.leaderHexes(game).map(hex => game.leaderAt(hex));
    }

    /**
     * @param {Game} game
     * @param {Hex} leaderHex
     * @returns {Hex[]} the hexes ordered in the leader's group, besides his own
     */
    orderedLinked(game, leaderHex) {
        return this.#linkable(game, leaderHex).filter(hex => isHexOrdered(game, hex));
    }

    /**
     * Before choosing: every friendly unit and every leader that may be designated.
     * After designating a leader: the hexes that may join his group.
     * @param {Game} game
     * @returns {Set<Hex>}
     */
    orderableHexes(game) {
        const leaderHex = designatedLeaderHex(game);
        if (leaderHex === null) {
            if (this.hasOrdered(game)) {
                return new Set();
            }
            const result = new Set(this.leaderHexes(game));
            game.foreachUnit((unit, hex) => {
                if (unit.side === game.currentSide) result.add(hex);
            });
            return result;
        }
        const ordered = this.orderedLinked(game, leaderHex);
        if (ordered.length >= this.linkedHexes) {
            return new Set();
        }
        const group = [leaderHex, ...ordered];
        return new Set(this.#linkable(game, leaderHex).filter(hex =>
            !ordered.includes(hex) &&
            group.some(h => h.distance(hex) === 1)));
    }

    /**
     * @param {Game} game
     * @returns {Hex|null} the hex of the leader designated this turn
     */
    designatedLeaderHex(game) {
        return designatedLeaderHex(game);
    }

    /**
     * @param {Game} game
     * @param {Hex} leaderHex one of leaderHexes(game)
     */
    designateLeader(game, leaderHex) {
        designateLeader(game, leaderHex);
    }

    /**
     * Unorders the designated leader and his group, to choose again
     * @param {Game} game
     */
    undesignateLeader(game) {
        const leaderHex = designatedLeaderHex(game);
        this.orderedLinked(game, leaderHex).forEach(h => unorderHex(game, h));
        unorderHex(game, leaderHex);
        game.currentCard = game.currentCard.withoutLeader();
    }

    /**
     * @param {Game} game
     * @param {Hex} hex a hex with a unit, or with a lone leader
     * @returns {boolean}
     */
    isHexOrdered(game, hex) {
        return isHexOrdered(game, hex);
    }

    /**
     * Adds a hex to the designated leader's group
     * @param {Game} game
     * @param {Hex} hex one of orderableHexes(game)
     */
    orderLinked(game, hex) {
        orderHex(game, hex);
    }

    /**
     * Removes a hex from the designated leader's group, if the rest of the group stays linked
     * @param {Game} game
     * @param {Hex} hex an ordered hex of the group
     */
    unorderLinked(game, hex) {
        const leaderHex = designatedLeaderHex(game);
        const remaining = this.orderedLinked(game, leaderHex).filter(h => h !== hex);
        if (isConnected([leaderHex, ...remaining])) {
            unorderHex(game, hex);
        }
    }

    requiresDeepThought() {
        return true;
    }
}
