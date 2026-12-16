import { Hex, hasLineOfSight } from "../lib/hexlib.js";
import * as dice from "./dice.js";
import { DiceResult, RESULT_LIGHT } from "./dice.js";

export class Unit {
    /** @type {DiceResult} */
    weight;
    /** @type {number} */
    range;
    /** @type {Side} */
    side;
    /** @type {number} */
    movement = 1;

    /**
     * A unit is a unit type (the subclass) fielded by a side.  How it looks on screen is the
     * view's business (see view/piece_images.js).
     * @param {Side} side
     */
    constructor(side) {
        this.side = side;
    }
    /** @type {number} */
    diceCount;

    get retreatHexes() {
        return this.movement;
    }

    get isLightFootUnit() {
        return this.weight === RESULT_LIGHT && this.isFootUnit();
    }

    /**
     * The maximum number of hexes the unit may move and still battle
     * @returns {number}
     */
    get battleMovement() {
        return this.movement;
    }

    /**
     * The card being played, if it rules over this unit: cards change the rules only for
     * the units they order
     * @param {Game} game
     * @returns {Card|undefined}
     */
    #ruling(game) {
        const card = game.currentCard;
        if (card && game.isOrdered && game.isOrdered(this)) {
            return card;
        }
        return undefined;
    }

    /**
     * @param {Game} game
     * @returns {number} the maximum number of hexes the unit may move this turn
     */
    movementAllowance(game) {
        const card = this.#ruling(game);
        return card ? card.movementAllowance(this, game) : this.movement;
    }

    /**
     * @param {Game} game
     * @returns {number} the maximum number of hexes the unit may have moved this turn and still battle
     */
    battleMovementAllowance(game) {
        const card = this.#ruling(game);
        return card ? card.battleMovementAllowance(this, game) : this.battleMovement;
    }

    /**
     * @param {Hex} fromHex
     * @param {Game} game
     * @returns {boolean} true if the unit moved too far this turn to battle
     */
    #movedTooFarToBattle(fromHex, game) {
        return game.unitDistanceMoved !== undefined &&
            game.unitDistanceMoved(fromHex) > this.battleMovementAllowance(game);
    }

    validDestinations(fromHex, game) {
        const allowance = this.movementAllowance(game);
        if (game.currentCard && game.currentCard.allowsLightFootMovementThroughFriendlies && this.isLightFootUnit) {
            return this.__validDestinationsPassingThroughFriendlies(fromHex, game, allowance);
        }
        return this.__validDestinations(fromHex, game, allowance);
    }

    /*
        Leaders: a unit may not move onto or through an enemy lone leader.  It may move onto
        a friendly lone leader, if it has no leader of its own, but it must stop there.
     */
    __validDestinations(fromHex, game, allowance = this.movement) {
        const hasLeader = game.leaderAt(fromHex) !== undefined;
        let seed = new Set([fromHex]);
        let result = new Set();
        for (let i = 0; i < allowance; i++) {
            let newSeed = new Set();
            seed.forEach(hex => {
                for (const next of game.neighbors(hex)) {
                    if (game.unitAt(next)) continue;
                    const leader = game.leaderAt(next);
                    if (leader) {
                        if (leader.side === this.side && !hasLeader) result.add(next);
                        continue;
                    }
                    newSeed.add(next);
                }
            });
            newSeed.forEach(hex => result.add(hex));
            seed = newSeed;
        }
        return Array.from(result);
    }

    /**
     * @param {Hex} fromHex
     * @param {Game} game
     * @param {number} allowance
     * @returns {any[]}
     * @private
     */
    __validDestinationsPassingThroughFriendlies(fromHex, game, allowance = this.movement) {
        const hasLeader = game.leaderAt(fromHex) !== undefined;
        let seed = [fromHex];
        let result = new Set();
        for (let i = 0; i < allowance; i++) {
            let newSeed = [];
            seed.forEach(hex => {
                for (const next of game.neighbors(hex)) {
                    const unit = game.unitAt(next);
                    if (unit && unit.side !== this.side) continue;
                    const leader = game.leaderAt(next);
                    if (leader && !unit) {
                        // a lone leader: stop on a friendly one, never pass an enemy one
                        if (leader.side === this.side && !hasLeader) result.add(next);
                        continue;
                    }
                    newSeed.push(next);
                    if (!unit) result.add(next);
                }
            });
            seed = newSeed;
        }
        return Array.from(result);
    }

    /**
     * The adjacent enemy units the unit may battle in close combat
     * @param {Hex} fromHex
     * @param {Game} game
     * @returns {Hex[]}
     */
    validCloseCombatTargets(fromHex, game) {
        if (this.#movedTooFarToBattle(fromHex, game)) {
            return [];
        }
        return this.adjacentEnemyHexes(fromHex, game);
    }

    /**
     * @param {Hex} fromHex
     * @param {Game|Board} board
     * @returns {Hex[]}
     */
    adjacentEnemyHexes(fromHex, board) {
        let targets = [];
        let hexes = board.subtractOffMap(fromHex.neighbors());
        hexes.forEach(hex => {
            let unit = board.unitAt(hex);
            if (unit && unit.side !== this.side) {
                targets.push(hex);
            }
        });
        return targets;
    }

    validRangedCombatTargets(fromHex, board) {
        if (!this.isRanged() || this.hasAdjacentEnemies(fromHex, board) || this.#movedTooFarToBattle(fromHex, board)) {
            return [];
        }
        let targets = [];
        const isBlocked = hex => board.unitAt(hex) || board.leaderAt(hex);
        board.foreachUnit((otherUnit, toHex) => {
            if (otherUnit.side !== this.side) {
                const distance = fromHex.distance(toHex);
                if (distance >= 2 && distance <= this.range && hasLineOfSight(toHex, fromHex, isBlocked)) {
                    targets.push(toHex);
                }
            }
        });
        return targets;
    }

    /**
     * Enemy leaders alone in a hex adjacent to this unit: they can be attacked in close combat
     * @param {Hex} fromHex
     * @param {Game} game
     * @returns {Hex[]}
     */
    validCloseCombatLeaderTargets(fromHex, game) {
        if (this.#movedTooFarToBattle(fromHex, game)) {
            return [];
        }
        const targets = [];
        for (const hex of game.neighbors(fromHex)) {
            const leader = game.leaderAt(hex);
            if (leader && leader.side !== this.side && !game.unitAt(hex)) {
                targets.push(hex);
            }
        }
        return targets;
    }

    /**
     * Enemy leaders alone in a hex, in range and line of sight
     * @param {Hex} fromHex
     * @param {Game} game
     * @returns {Hex[]}
     */
    validRangedCombatLeaderTargets(fromHex, game) {
        if (!this.isRanged() || this.hasAdjacentEnemies(fromHex, game) || this.#movedTooFarToBattle(fromHex, game)) {
            return [];
        }
        const targets = [];
        const isBlocked = hex => game.unitAt(hex) || game.leaderAt(hex);
        game.foreachLeader((leader, toHex) => {
            if (leader.side !== this.side && !game.unitAt(toHex)) {
                const distance = fromHex.distance(toHex);
                if (distance >= 2 && distance <= this.range && hasLineOfSight(toHex, fromHex, isBlocked)) {
                    targets.push(toHex);
                }
            }
        });
        return targets;
    }

    hasAdjacentEnemies(fromHex, board) {
        return this.adjacentEnemyHexes(fromHex, board).length > 0;
    }

    isRanged() {
        return this.weight === dice.RESULT_LIGHT;
    }

    /**
     * @param {DiceResult[]} diceResults
     * @param {boolean} includeSwords
     * @param {boolean} includeLeaders true if leader symbols score hits (close combat with a leader)
     * @returns {number}
     */
    calculateDamage(diceResults, includeSwords = true, includeLeaders = false) {
        return diceResults.filter(
            r => r === this.weight
                || (includeSwords && r === dice.RESULT_SWORDS)
                || (includeLeaders && r === dice.RESULT_LEADER)
        ).length;
    }

    /** @returns {boolean} false for the units that Rally cannot restore (elephants and chariots) */
    get canBeRallied() {
        return true;
    }

    /** @returns {boolean} false for units that get no benefit from leaders (elephants) */
    get benefitsFromLeaders() {
        return true;
    }

    /**
     * @param {Unit} attackingUnit
     * @returns {boolean}
     */
    canEvade(attackingUnit) {
        return this.weight === RESULT_LIGHT;
    }

    /** @returns {boolean} */
    isFootUnit() {
        throw new Error("Abstract method");
    }

    /** @returns {boolean} */
    isMountedUnit() {
        return !this.isFootUnit();
    }
}

export class HeavyCavalry extends Unit {
    acronym = "HC";
    weight = dice.RESULT_HEAVY;
    diceCount = 4;
    initialStrength = 3;
    movement = 2;

    toString() {
        return `${this.side.name} heavy cavalry`;
    }

    isFootUnit() {
        return false;
    }

    canEvade(attackingUnit) {
        return attackingUnit.isFootUnit();
    }
}

export class MediumCavalry extends Unit {
    acronym = "MC";
    weight = dice.RESULT_MEDIUM;
    diceCount = 3;
    initialStrength = 3;
    movement = 3;

    toString() {
        return `${this.side.name} medium cavalry`;
    }

    canEvade(attackingUnit) {
        return attackingUnit.isFootUnit() || attackingUnit.weight === dice.RESULT_HEAVY;
    }

    isFootUnit() {
        return false;
    }
}

export class LightCavalry extends Unit {
    acronym = "LC";
    weight = dice.RESULT_LIGHT;
    diceCount = 2;
    initialStrength = 3;
    movement = 4;
    range = 2;

    toString() {
        return `${this.side.name} light cavalry`;
    }

    isFootUnit() {
        return false;
    }
}

export class HeavyChariot extends Unit {
    acronym = "HCH";
    weight = dice.RESULT_HEAVY;
    diceCount = 4;
    initialStrength = 2;
    movement = 2;

    toString() {
        return `${this.side.name} heavy chariot`;
    }

    get canBeRallied() {
        return false;
    }

    isFootUnit() {
        return false;
    }

    canEvade(attackingUnit) {
        return attackingUnit.isFootUnit();
    }
}

export class HeavyInfantry extends Unit {
    acronym = "H";
    weight = dice.RESULT_HEAVY;
    diceCount = 5;
    initialStrength = 4;
    movement = 1;

    toString() {
        return `${this.side.name} heavy infantry`;
    }

    isFootUnit() {
        return true;
    }
}

export class MediumInfantry extends Unit {
    acronym = "M";
    weight = dice.RESULT_MEDIUM;
    diceCount = 4;
    initialStrength = 4;
    movement = 1;

    toString() {
        return `${this.side.name} medium infantry`;
    }

    isFootUnit() {
        return true;
    }
}

export class AuxiliaInfantry extends Unit {
    acronym = "A";
    weight = dice.RESULT_LIGHT;
    diceCount = 3;
    initialStrength = 4;
    movement = 2;
    range = 2;

    get retreatHexes() {
        return 1;
    }


    toString() {
        return `${this.side.name} auxilia`;
    }

    /** Auxilia may move one hex and battle, or two hexes and not battle */
    get battleMovement() {
        return 1;
    }


    isFootUnit() {
        return true;
    }

    canEvade(attackingUnit) {
        return false;
    }
}

export class LightInfantry extends Unit {
    acronym = "L";
    weight = dice.RESULT_LIGHT;
    diceCount = 2;
    initialStrength = 4;
    movement = 2;
    range = 2;

    toString() {
        return `${this.side.name} light infantry`;
    }

    isFootUnit() {
        return true;
    }
}

export class LightBowsInfantry extends Unit {
    acronym = "LB";
    weight = dice.RESULT_LIGHT;
    diceCount = 2;
    initialStrength = 4;
    movement = 2;
    range = 3;

    toString() {
        return `${this.side.name} light infantry`;
    }

    isFootUnit() {
        return true;
    }
}
