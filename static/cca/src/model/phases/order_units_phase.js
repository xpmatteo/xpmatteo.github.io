import { choose } from "../../lib/combinatorial.js";
import { endPhaseCommand } from "../commands/EndPhaseCommand.js";
import { OrderUnitCommand } from "../commands/order_unit_command.js";
import { Phase } from "./Phase.js";
import { Hex } from "../../lib/hexlib.js";

/**
 * Sorts hexes in a canonical order, so that equivalent order commands have the same
 * key (see Command.key)
 * @param {Hex[]} hexes
 * @returns {Hex[]}
 */
export function sortHexes(hexes) {
    return hexes.slice().sort((a, b) => a.r - b.r || a.q - b.q);
}

export class DoubleOrderUnitsPhase extends Phase {
    /**
     * @param {OrderUnitsPhase} phase0
     * @param {OrderUnitsPhase} phase1
     */
    constructor(phase0, phase1) {
        super(`${phase0} and ${phase1}`);
        this.phase0 = phase0;
        this.phase1 = phase1;
    }

    /**
     * The phase ends only when both sub-phases have nothing left to order
     * @param {Game} game
     * @returns {Command[]}
     */
    validCommands(game) {
        const commands = this.phase0.validCommands(game).concat(this.phase1.validCommands(game))
            .filter(command => command !== endPhaseCommand());
        if (commands.length === 0) {
            return [endPhaseCommand()];
        }
        return commands;
    }

    requiresDeepThought() {
        return true;
    }

    __eligibleUnits(game) {
        return this.phase0.__eligibleUnits(game).concat(this.phase1.__eligibleUnits(game));
    }

    __eligibleLeaders(game) {
        return this.phase0.__eligibleLeaders(game).concat(this.phase1.__eligibleLeaders(game));
    }

    /* Auto-order units if there is no choice to be made */
    executePreliminaryOperations(game) {
        this.phase0.executePreliminaryOperations(game);
        this.phase1.executePreliminaryOperations(game);
    }

    /**
     * @param {Game} game
     * @returns {Set<Hex>}
     */
    orderableHexes(game) {
        return new Set([...this.phase0.orderableHexes(game), ...this.phase1.orderableHexes(game)]);
    }

    /**
     * @param {Game} game
     * @param {Hex} hex
     * @returns {OrderUnitsPhase|undefined} the sub-phase that may order the unit or leader in the hex
     */
    subPhaseAt(game, hex) {
        return [this.phase0, this.phase1].find(phase =>
            phase.isUnitEligibleAt(game, hex) || phase.isLeaderEligibleAt(game, hex));
    }
}

export class OrderUnitsPhase extends Phase {
    /**
     * @param {number} numberOfUnits the number of orders: each unit or leader ordered costs one
     * @param {(Unit, Game, Hex)=>boolean} isEligible
     * @param {(Leader, Game, Hex)=>boolean|null} isLeaderEligible null if the card orders no leader.
     *   An attached leader is eligible only if the card allows detaching
     *   (card.allowsLeaderDetach): ordering it means it may move by himself.
     */
    constructor(numberOfUnits, isEligible = null, isLeaderEligible = null) {
        super(`order ${numberOfUnits} units`);
        this.numberOfUnits = numberOfUnits;
        this.isEligible = isEligible;
        this.isLeaderEligible = isLeaderEligible;
    }

    /**
     * @param {Game} game
     * @returns {Command[]}
     */
    validCommands(game) {
        const remaining = this.numberOfUnits - this.__orderedUnits(game);
        if (remaining <= 0) {
            return [endPhaseCommand()];
        }
        const items = [];
        game.foreachUnit((unit, hex) => {
            if (this.__isEligible(unit, game, hex) && !game.isOrdered(unit)) {
                items.push(hex);
            }
        });
        const unitCount = items.length;
        this.__foreachOrderableLeader(game, (leader, hex) => items.push(hex));
        if (items.length === unitCount) {
            return this.__commandsOrNothing(choose(items, remaining)
                .map(combination => new OrderUnitCommand(combination)));
        }
        // the indices tell units from leaders, since an attached leader shares the hex of its unit
        const indices = items.map((_, i) => i);
        return this.__commandsOrNothing(choose(indices, remaining).map(combination => new OrderUnitCommand(
            combination.filter(i => i < unitCount).map(i => items[i]),
            combination.filter(i => i >= unitCount).map(i => items[i]))));
    }

    __commandsOrNothing(commands) {
        if (commands.length === 0)
            commands.push(endPhaseCommand());
        return commands;
    }

    /* Auto-order units if there is no choice to be made */
    executePreliminaryOperations(game) {
        if (this.__eligibleUnits(game).length + this.__eligibleLeaders(game).length <= this.numberOfUnits) {
            this.__orderAllUnits(game);
        }
    }

    /**
     * @param {Game} game
     * @returns {Set<Hex>}
     */
    orderableHexes(game) {
        if (this.__orderedUnits(game) >= this.numberOfUnits) {
            return new Set();
        }
        const result = new Set();
        game.foreachUnit((unit, hex) => {
            if (this.__isEligible(unit, game, hex) && !game.isOrdered(unit)) {
                result.add(hex);
            }
        });
        this.__foreachOrderableLeader(game, (leader, hex) => result.add(hex));
        return result;
    }

    /**
     * @param {Game} game
     * @param {Hex} hex
     * @returns {boolean} true if the hex holds a unit that this phase may order, ordered or not
     */
    isUnitEligibleAt(game, hex) {
        const unit = game.unitAt(hex);
        return unit !== undefined && this.__isEligible(unit, game, hex);
    }

    /**
     * @param {Game} game
     * @param {Hex} hex
     * @returns {boolean} true if the hex holds a leader that this phase may order, ordered or not
     */
    isLeaderEligibleAt(game, hex) {
        const leader = game.leaderAt(hex);
        return leader !== undefined && this.__isLeaderEligibleAt(leader, game, hex);
    }

    /**
     * @param {Game} game
     * @returns {number} the orders not yet given
     */
    remainingOrders(game) {
        return this.numberOfUnits - this.__orderedUnits(game);
    }

    /**
     * @param {Unit} unit
     * @param {Game} game
     * @param {Hex} hex the unit's hex, when the caller knows it: finding it is a scan of the board
     */
    __isEligible(unit, game, hex = undefined) {
        return unit.side === game.currentSide && this.isEligible(unit, game, hex);
    }

    /**
     * @param {Leader} leader
     * @param {Game} game
     * @param {Hex} hex
     */
    __isLeaderEligibleAt(leader, game, hex) {
        if (!this.isLeaderEligible || leader.side !== game.currentSide) {
            return false;
        }
        if (game.unitAt(hex) && !(game.currentCard && game.currentCard.allowsLeaderDetach)) {
            return false;
        }
        return this.isLeaderEligible(leader, game, hex);
    }

    __foreachOrderableLeader(game, f) {
        if (!this.isLeaderEligible) return;
        game.foreachLeader((leader, hex) => {
            if (this.__isLeaderEligibleAt(leader, game, hex) && !game.isLeaderOrdered(leader)) {
                f(leader, hex);
            }
        });
    }

    __eligibleUnits(game) {
        let units = [];
        game.foreachUnit((unit, hex) => {
            if (this.__isEligible(unit, game, hex)) {
                units.push(unit);
            }
        });
        return units;
    }

    __eligibleLeaders(game) {
        const leaders = [];
        if (!this.isLeaderEligible) return leaders;
        game.foreachLeader((leader, hex) => {
            if (this.__isLeaderEligibleAt(leader, game, hex)) {
                leaders.push(leader);
            }
        });
        return leaders;
    }

    __orderAllUnits(game) {
        game.foreachUnit((unit, hex) => {
            if (this.__isEligible(unit, game, hex) && !game.isOrdered(unit)) {
                game.orderUnit(hex);
            }
        });
        this.__foreachOrderableLeader(game, (leader, hex) => game.orderLeader(hex));
    }

    requiresDeepThought() {
        return true;
    }

    /** @returns {number} the orders already given: units and leaders */
    __orderedUnits(game) {
        let count = game.orderedUnits.filter(unit => this.__isEligible(unit, game)).length;
        if (this.isLeaderEligible) {
            count += game.orderedLeaders.filter(leader =>
                this.__isLeaderEligibleAt(leader, game, game.hexOfLeader(leader))).length;
        }
        return count;
    }
}

/*
    Orders one unit in each of a list of sections (Coordinated Attack).  A unit on a
    section border may fill either section, but it is ordered only once.
 */
export class OneUnitInEachOrderPhase extends Phase {
    /**
     * @param {((unit: Unit, game: Game, hex: Hex) => boolean)[]} slots one test per section
     * @param {boolean} ordersLeaders true if a slot may be filled by a leader instead of a unit
     *   (an attached leader only if the card allows detaching)
     */
    constructor(slots, ordersLeaders = false) {
        super(`order 1 unit in each of ${slots.length} sections`);
        this.slots = slots;
        this.ordersLeaders = ordersLeaders;
    }

    /**
     * The units, and leaders if the card orders them, of the current side in some section.
     * A leader is told from the unit in his hex by isLeader.
     * @param {Game} game
     * @returns {{hex: Hex, piece: Unit|Leader, isLeader: boolean, ordered: boolean}[]}
     */
    #candidates(game) {
        const candidates = [];
        game.foreachUnit((unit, hex) => {
            if (unit.side === game.currentSide && this.slots.some(slot => slot(unit, game, hex))) {
                candidates.push({ hex, piece: unit, isLeader: false, ordered: game.isOrdered(unit) });
            }
        });
        if (this.ordersLeaders) {
            const canDetach = game.currentCard && game.currentCard.allowsLeaderDetach;
            game.foreachLeader((leader, hex) => {
                if (leader.side === game.currentSide && (canDetach || !game.unitAt(hex))
                    && this.slots.some(slot => slot(leader, game, hex))) {
                    candidates.push({ hex, piece: leader, isLeader: true, ordered: game.isLeaderOrdered(leader) });
                }
            });
        }
        return candidates;
    }

    /**
     * The maximal sets of units and leaders that may be ordered together, that include
     * those already ordered
     * @param {Game} game
     * @returns {Object[][]} sets of candidates
     */
    #completions(game) {
        const candidates = this.#candidates(game);
        const ordered = candidates.filter(c => c.ordered);
        const key = c => (c.isLeader ? "L" : "") + c.hex;
        const groups = new Map();
        const fill = (i, chosen) => {
            if (i === this.slots.length) {
                if (ordered.every(c => chosen.includes(c))) {
                    const group = chosen.slice().sort((a, b) => a.hex.r - b.hex.r || a.hex.q - b.hex.q || a.isLeader - b.isLeader);
                    groups.set(group.map(key).toString(), group);
                }
                return;
            }
            const available = candidates.filter(c => !chosen.includes(c) && this.slots[i](c.piece, game, c.hex));
            if (available.length === 0) {
                fill(i + 1, chosen);
            }
            available.forEach(c => fill(i + 1, chosen.concat([c])));
        };
        fill(0, []);
        const all = Array.from(groups.values());
        return all.filter(group => !all.some(other => other.length > group.length && group.every(c => other.includes(c))));
    }

    validCommands(game) {
        const commands = this.#completions(game)
            .map(group => group.filter(c => !c.ordered))
            .filter(group => group.length > 0)
            .map(group => new OrderUnitCommand(
                group.filter(c => !c.isLeader).map(c => c.hex),
                group.filter(c => c.isLeader).map(c => c.hex)));
        if (commands.length === 0) {
            return [endPhaseCommand()];
        }
        return commands;
    }

    /* Auto-order units if there is no choice to be made */
    executePreliminaryOperations(game) {
        const completions = this.#completions(game);
        if (completions.length === 1) {
            completions[0].filter(c => !c.ordered)
                .forEach(c => c.isLeader ? game.orderLeader(c.hex) : game.orderUnit(c.hex));
        }
    }

    __eligibleUnits(game) {
        return this.#candidates(game).filter(c => !c.isLeader).map(c => c.piece);
    }

    __eligibleLeaders(game) {
        return this.#candidates(game).filter(c => c.isLeader).map(c => c.piece);
    }

    /**
     * The hexes of the units and leaders that can be added to those already ordered
     * @param {Game} game
     * @returns {Set<Hex>}
     */
    orderableHexes(game) {
        const result = new Set();
        this.#completions(game).forEach(group => group.forEach(c => {
            if (!c.ordered) {
                result.add(c.hex);
            }
        }));
        return result;
    }

    /**
     * @param {Game} game
     * @param {Hex} hex
     * @returns {{unit: boolean, leader: boolean}} whether the unit, and the leader, in the hex
     *   can be added to those already ordered
     */
    orderableAt(game, hex) {
        const candidates = this.#completions(game).flat().filter(c => !c.ordered && c.hex === hex);
        return {
            unit: candidates.some(c => !c.isLeader),
            leader: candidates.some(c => c.isLeader),
        };
    }

    requiresDeepThought() {
        return true;
    }
}
