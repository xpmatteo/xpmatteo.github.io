import { Hex } from "../../lib/hexlib.js";
import { Command } from "../commands/commands.js";
import { endPhaseCommand } from "../commands/EndPhaseCommand.js";
import { RESULT_FLAG, RESULT_LEADER, RESULT_SWORDS } from "../dice.js";
import { Phase } from "./Phase.js";

/*
    The order phase of Rally and I Am Spartacus: when the card is played, roll dice equal to
    command (executePreliminaryOperations), then assign the results one die at a time, in the
    order heavy, medium, light, leader.  Swords and flags do nothing.

    The phase is replaced by a new one, holding the remaining dice, after each assignment; it
    ends when no die is left.  A die that no unit can use is dropped; a die that only one unit
    can use is assigned to it.  Using a die never hurts
    (it orders a unit, or restores a block), so the player may not skip one, but in the browser
    the End phase button gives up the remaining dice.

    To keep the search small, the AI assigns dice of the same symbol to hexes in increasing
    order (or the same hex, if the rule allows it), so that it does not try every permutation.
    A human may assign the dice in any order: see assignDieCommandAt.
 */

/**
 * @typedef {{hex: Hex, isLeader: boolean}} DieTarget a unit, or a leader if isLeader
 */

/**
 * @param {DieTarget} a
 * @param {DieTarget} b
 * @returns {number}
 */
function compareTargets(a, b) {
    return a.hex.r - b.hex.r || a.hex.q - b.hex.q || (a.isLeader ? 1 : 0) - (b.isLeader ? 1 : 0);
}

/**
 * What the dice do: Rally and I Am Spartacus differ in the targets of each die and its effect
 */
export class DiceOrderRules {
    /** @type {string} */
    name;
    /** true if several dice may go to the same target */
    allowsRepeatedTargets = false;

    /**
     * @param {Game} game
     * @param {DiceResult} result
     * @returns {DieTarget[]} the units, and leaders, that the die can be assigned to
     */
    targets(game, result) {
        throw new Error("abstract method");
    }

    /**
     * @param {Game} game
     * @param {DieTarget} target
     */
    apply(game, target) {
        throw new Error("abstract method");
    }

    /**
     * @param {Game} game
     * @returns {Unit[]} the units that some die could order
     */
    eligibleUnits(game) {
        throw new Error("abstract method");
    }
}

/**
 * @param {DiceResult} result
 * @returns {boolean} true for the results that may order a unit
 */
function isUseful(result) {
    return result !== RESULT_SWORDS && result !== RESULT_FLAG;
}

export class AssignDieCommand extends Command {
    /**
     * @param {DiceResult} result the die assigned
     * @param {Hex} hex
     * @param {boolean} isLeader true to assign it to the leader in the hex, rather than the unit
     */
    constructor(result, hex, isLeader = false) {
        super();
        this.result = result;
        this.hex = hex;
        this.isLeader = isLeader;
    }

    toString() {
        return `AssignDie(${this.result} to ${this.isLeader ? "leader " : ""}${this.hex})`;
    }

    describe(game) {
        const target = this.isLeader ? "leader" : game.unitAt(this.hex);
        return `assigns the ${this.result} die to ${target} at ${this.hex}`;
    }

    play(game) {
        return game.currentPhase.assign(game, { hex: this.hex, isLeader: this.isLeader });
    }

    isDeterministic() {
        return true;
    }
}

export class DiceOrderPhase extends Phase {
    /**
     * @param {DiceOrderRules} rules
     * @param {DiceResult[]|null} results the dice left to assign; null before the roll
     * @param {DieTarget|null} lastTarget the target of the previous die, if it had the same symbol
     *   as the first one left
     */
    constructor(rules, results = null, lastTarget = null) {
        super(results === null ? `${rules.name}: roll dice` : `${rules.name}: assign ${results.join(", ")}`);
        this.rules = rules;
        this.results = results;
        this.lastTarget = lastTarget;
    }

    /** Rolls the dice, when the card is played */
    executePreliminaryOperations(game) {
        if (this.results !== null) {
            return;
        }
        const results = game.roll(game.commandSize()).filter(isUseful).sort((a, b) => a.value - b.value);
        this.#replaceWith(game, results, null);
    }

    /**
     * Replaces this phase with one holding the dice left.  Dice that no unit can use are
     * dropped, and a die that only one unit can use is assigned to it.  With no dice left the
     * phase ends.
     * @param {Game} game
     * @param {DiceResult[]} results
     * @param {DieTarget|null} lastTarget
     */
    #replaceWith(game, results, lastTarget) {
        while (results.length > 0) {
            const targets = this.rules.targets(game, results[0]);
            if (targets.length > 1) {
                break;
            }
            if (targets.length === 1) {
                this.rules.apply(game, targets[0]);
            }
            results = results.slice(1);
            lastTarget = null;
        }
        game.shiftPhase();
        if (results.length > 0) {
            game.unshiftPhase(new DiceOrderPhase(this.rules, results, lastTarget));
        }
    }

    /**
     * Assigns the first die left
     * @param {Game} game
     * @param {DieTarget} target
     * @returns {GameEvent[]}
     */
    assign(game, target) {
        const result = this.results[0];
        this.rules.apply(game, target);
        const rest = this.results.slice(1);
        const sameSymbolNext = rest.length > 0 && rest[0] === result;
        this.#replaceWith(game, rest, sameSymbolNext ? target : null);
        return [];
    }

    /**
     * @param {Game} game
     * @returns {DieTarget[]} the targets of the first die left, in any order
     */
    targets(game) {
        if (this.results === null || this.results.length === 0) {
            return [];
        }
        return this.rules.targets(game, this.results[0]);
    }

    validCommands(game) {
        const all = this.targets(game);
        let targets = all;
        if (this.lastTarget !== null) {
            const minimum = this.rules.allowsRepeatedTargets ? 0 : 1;
            targets = all.filter(target => compareTargets(target, this.lastTarget) >= minimum);
            if (targets.length === 0) {
                targets = all;
            }
        }
        if (targets.length === 0) {
            return [endPhaseCommand()];
        }
        return targets.sort(compareTargets).map(target => new AssignDieCommand(this.results[0], target.hex, target.isLeader));
    }

    __eligibleUnits(game) {
        return this.rules.eligibleUnits(game);
    }

    __eligibleLeaders(game) {
        return [];
    }

    /**
     * @param {Game} game
     * @returns {Set<Hex>}
     */
    orderableHexes(game) {
        return new Set(this.targets(game).map(target => target.hex));
    }

    /**
     * @param {Game} game
     * @param {Hex} hex
     * @returns {AssignDieCommand|undefined} the command that assigns the first die left to the
     *   unit in the hex, or to the leader if the unit cannot take it
     */
    assignDieCommandAt(game, hex) {
        const targets = this.targets(game).filter(target => target.hex === hex);
        if (targets.length === 0) {
            return undefined;
        }
        const target = targets.find(t => !t.isLeader) || targets[0];
        return new AssignDieCommand(this.results[0], target.hex, target.isLeader);
    }

    requiresDeepThought() {
        return true;
    }
}

/**
 * Rally: each unit symbol restores a block to an under strength unit of that weight, in or
 * adjacent to the hex of a friendly leader; a leader symbol, to any such unit.  Elephants and
 * chariots cannot be rallied.  Rallied units are ordered; a unit may be rallied more than once.
 */
class RallyRules extends DiceOrderRules {
    name = "rally";
    allowsRepeatedTargets = true;

    /**
     * @param {Game} game
     * @returns {[Unit, Hex][]} the units that could be rallied by a leader symbol
     */
    #rallyable(game) {
        const result = [];
        game.foreachUnit((unit, hex) => {
            if (unit.side === game.currentSide && unit.canBeRallied &&
                game.unitStrength(unit) < unit.initialStrength && isNearFriendlyLeader(game, hex, unit.side)) {
                result.push([unit, hex]);
            }
        });
        return result;
    }

    targets(game, result) {
        return this.#rallyable(game)
            .filter(([unit]) => result === RESULT_LEADER || unit.weight === result)
            .map(([, hex]) => ({ hex, isLeader: false }));
    }

    apply(game, target) {
        const unit = game.unitAt(target.hex);
        game.rallyUnit(unit);
        if (!game.isOrdered(unit)) {
            game.orderUnit(target.hex);
        }
    }

    eligibleUnits(game) {
        return this.#rallyable(game).map(([unit]) => unit);
    }
}

/**
 * @param {Game} game
 * @param {Hex} hex
 * @param {Side} side
 * @returns {boolean} true if a leader of the side is in the hex or adjacent to it
 */
function isNearFriendlyLeader(game, hex, side) {
    const isFriendlyLeader = h => {
        const leader = game.leaderAt(h);
        return leader !== undefined && leader.side === side;
    };
    return isFriendlyLeader(hex) || game.neighbors(hex).some(isFriendlyLeader);
}

/**
 * I Am Spartacus: each unit symbol orders a unit of that weight, in any section; a leader
 * symbol orders any unit or leader (an attached leader so ordered may detach).
 */
class SpartacusRules extends DiceOrderRules {
    name = "I Am Spartacus";

    targets(game, result) {
        const targets = [];
        game.foreachUnit((unit, hex) => {
            if (unit.side === game.currentSide && !game.isOrdered(unit) &&
                (result === RESULT_LEADER || unit.weight === result)) {
                targets.push({ hex, isLeader: false });
            }
        });
        if (result === RESULT_LEADER) {
            game.foreachLeader((leader, hex) => {
                if (leader.side === game.currentSide && !game.isLeaderOrdered(leader)) {
                    targets.push({ hex, isLeader: true });
                }
            });
        }
        return targets;
    }

    apply(game, target) {
        if (target.isLeader) {
            game.orderLeader(target.hex);
        } else {
            game.orderUnit(target.hex);
        }
    }

    eligibleUnits(game) {
        const units = [];
        game.foreachUnit(unit => {
            if (unit.side === game.currentSide) units.push(unit);
        });
        return units;
    }
}

export const RALLY_RULES = new RallyRules();
export const SPARTACUS_RULES = new SpartacusRules();
