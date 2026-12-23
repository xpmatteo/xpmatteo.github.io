import { Hex, hasLineOfSight } from "../lib/hexlib.js";
import * as dice from "./dice.js";
import { DiceResult, RESULT_LIGHT } from "./dice.js";
import { destinations, movementFooting, unitFooting, walk } from "./paths.js";

/**
 * One unit attacking another, as the combat rules see it: what the units' combat hooks are
 * told.  The hooks may read any field, so that a new rule (of a unit, and later of terrain)
 * needs no new parameter.
 * @typedef {Object} Combat
 * @property {Game} game
 * @property {Unit} attacker
 * @property {Hex} attackerHex
 * @property {Unit} defender
 * @property {Hex} defenderHex
 * @property {boolean} isCloseCombat
 * @property {boolean} swordsHit true if the swords rolled score hits against the defender
 */

/**
 * Frightened units (rules, Elephant Combat): in close combat an elephant frightens the
 * cavalry or chariot it battles, whoever attacks.  The frightened unit retreats one more hex
 * for each flag; the elephant ignores one red square hit and one flag rolled by it.
 * @param {Combat} combat
 * @returns {Unit|undefined} the frightened unit of the combat, if any
 */
export function frightenedUnit(combat) {
    if (!combat.isCloseCombat) {
        return undefined;
    }
    const frightens = (unit, other) => unit.frightensMounted && other.isMountedUnit() && !other.frightensMounted;
    if (frightens(combat.attacker, combat.defender)) {
        return combat.defender;
    }
    if (frightens(combat.defender, combat.attacker)) {
        return combat.attacker;
    }
    return undefined;
}

/**
 * @param {DiceResult[]} diceResults
 * @returns {number}
 */
function countSwords(diceResults) {
    return diceResults.filter(r => r === dice.RESULT_SWORDS).length;
}

/**
 * Rolls the dice, then rolls again each sword that hits, while it keeps rolling swords (an
 * elephant in close combat, rules, Elephant Combat)
 * @param {Game} game
 * @param {number} diceCount
 * @param {number} ignoredSwords the first swords, that the target ignores: they are not rolled again
 * @returns {{diceResults: DiceResult[], rerollRounds: number[]}} all the dice, the re-rolls at
 *   the end, and how many dice each round of re-rolls rolled
 */
export function rollWithSwordRerolls(game, diceCount, ignoredSwords = 0) {
    const diceResults = game.roll(diceCount);
    const rerollRounds = [];
    let swords = countSwords(diceResults) - ignoredSwords;
    while (swords > 0) {
        const again = game.roll(swords);
        diceResults.push(...again);
        rerollRounds.push(again.length);
        swords = countSwords(again);
    }
    return { diceResults, rerollRounds };
}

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
     * Hexes the unit may add to its movement when the last one takes it adjacent to an enemy
     * unit, to charge into close combat (warriors)
     * @type {number}
     */
    chargeMovement = 0;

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
     * @returns {number} the hexes the unit may add to its movement allowance to charge
     */
    chargeAllowance(game) {
        const card = this.#ruling(game);
        return card ? card.chargeAllowance(this, game) : this.chargeMovement;
    }

    /**
     * @param {Hex} hex where the unit is
     * @param {Game} game
     * @returns {boolean} true if the unit can charge, and moved this turn further than its normal
     *   movement: its close combat is then compulsory.  With Double Time this holds for warriors
     *   after 2 hexes as well as 3 (rules, Double Time)
     */
    hasCharged(hex, game) {
        return this.chargeMovement > 0 && game.unitDistanceMoved(hex) > this.movement;
    }

    /**
     * A unit that charged may battle: the charge adds to the distance it may move and battle
     * @param {Game} game
     * @returns {number} the maximum number of hexes the unit may have moved this turn and still battle
     */
    battleMovementAllowance(game) {
        const card = this.#ruling(game);
        const battleMovement = card ? card.battleMovementAllowance(this, game) : this.battleMovement;
        return battleMovement + this.chargeAllowance(game);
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

    /**
     * Where the unit may move: within its allowance, and by charging to a hex adjacent to an
     * enemy unit.  A unit that entered a ford this turn moves no further (Move Fire Move moves twice).
     * @param {Hex} fromHex
     * @param {Game} game
     * @returns {Hex[]}
     */
    validDestinations(fromHex, game) {
        if (game.wasStoppedByTerrain(fromHex)) {
            return [];
        }
        const allowance = this.movementAllowance(game);
        const neighbors = hex => game.neighbors(hex);
        if (game.currentCard && game.currentCard.allowsLightFootMovementThroughFriendlies && this.isLightFootUnit) {
            const crossing = movementFooting(game, unitFooting(game, this.side, fromHex, true));
            return destinations(walk(fromHex, allowance, neighbors, crossing));
        }
        const charge = this.chargeAllowance(game);
        const footing = movementFooting(game, unitFooting(game, this.side, fromHex));
        const walked = walk(fromHex, allowance + charge, neighbors, footing);
        if (charge === 0) {
            return destinations(walked);
        }
        const chargeDestinations = destinations(walked, allowance + 1)
            .filter(hex => this.hasAdjacentEnemies(hex, game));
        return destinations(walked, 1, allowance).concat(chargeDestinations);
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
        board.foreachUnit((otherUnit, toHex) => {
            const isBlocked = hex => board.blocksLineOfSight(hex, fromHex, toHex);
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
        game.foreachLeader((leader, toHex) => {
            const isBlocked = hex => game.blocksLineOfSight(hex, fromHex, toHex);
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

    /**
     * The number of dice the unit rolls in close combat against the target, before any card
     * adds its bonus dice
     * @param {Unit|Leader} [target]
     * @param {Game} [game]
     * @returns {number}
     */
    closeCombatDiceAgainst(target, game) {
        return this.diceCount;
    }

    /**
     * The same, when the unit battles back or strikes first
     * @param {Unit|Leader} [target]
     * @param {Game} [game]
     * @returns {number}
     */
    battleBackDiceAgainst(target, game) {
        return this.closeCombatDiceAgainst(target, game);
    }

    /*
     * The combat hooks: the shared combat code (AbstractCombatCommand.simpleAttack) asks the
     * units for their special rules here.  An override that adds to a rule should add to
     * super's answer, so that the rules of the base class still apply.
     */

    /**
     * Rolls the unit's dice in close combat, as the attacker
     * @param {Combat} combat
     * @param {number} diceCount
     * @returns {{diceResults: DiceResult[], rerollRounds: number[]}} the dice, and how many dice
     *   each round of re-rolls rolled
     */
    rollCloseCombat(combat, diceCount) {
        return { diceResults: combat.game.roll(diceCount), rerollRounds: [] };
    }

    /** @returns {boolean} true if the swords the unit rolls in close combat may score hits */
    get hitsWithSwords() {
        return this.weight !== RESULT_LIGHT;
    }

    /**
     * Decides Combat.swordsHit, together with the attacker's hitsWithSwords
     * @param {Unit} attackingUnit
     * @returns {boolean} true if the swords rolled against the unit may score hits
     */
    takesSwordHits(attackingUnit) {
        return true;
    }

    /** @returns {number} how many of the sword hits of each close combat roll the unit ignores (chariots) */
    get ignoredSwordHits() {
        return 0;
    }

    /**
     * @param {Combat} combat the unit is the defender
     * @param {DiceResult[]} diceResults
     * @returns {number} the hits rolled against the unit that it ignores
     */
    ignoredHits(combat, diceResults) {
        return combat.swordsHit ? Math.min(this.ignoredSwordHits, countSwords(diceResults)) : 0;
    }

    /**
     * @param {Combat} combat the unit is the defender
     * @returns {number} the flags rolled against the unit that it may ignore by itself, without
     *   support or leaders
     */
    ignorableFlags(combat) {
        return 0;
    }

    /**
     * @param {Combat} combat the unit is the defender
     * @returns {number} the hexes the unit retreats for each flag it does not ignore
     */
    retreatHexesPerFlag(combat) {
        return this.retreatHexes + (frightenedUnit(combat) === this ? 1 : 0);
    }

    /**
     * @returns {boolean} true for units that do not retreat after combat, but rampage and then
     *   take an Elephant Retreat (see elephant_combat.js)
     */
    get rampagesOnRetreat() {
        return false;
    }

    /** @returns {boolean} false for units that adjacent friends never support (elephants) */
    get canBeSupported() {
        return true;
    }

    /**
     * An elephant rolls in close combat the dice of the unit it battles (rules, Elephant Combat)
     * @returns {number}
     */
    get diceAgainstElephant() {
        return this.diceCount;
    }

    /** @returns {boolean} true for units that frighten cavalry and chariots: see frightenedUnit */
    get frightensMounted() {
        return false;
    }

    /** @returns {boolean} false for the units that Rally cannot restore (elephants and chariots) */
    get canBeRallied() {
        return true;
    }

    /** @returns {boolean} true for units whose leader symbols score hits in close combat even without a leader */
    get hitsWithLeaderSymbols() {
        return false;
    }

    /** @returns {boolean} true for the elite units that some scenarios give special abilities (rules, Special Units) */
    get isSpecial() {
        return false;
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
        return attackingUnit.isFootUnit() || attackingUnit instanceof Elephant;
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

/** Heavy chariots battle back with fewer dice, and ignore a sword hit (rules, Heavy Chariot Combat) */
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

    battleBackDiceAgainst(target, game) {
        return 3;
    }

    get ignoredSwordHits() {
        return 1;
    }

    get diceAgainstElephant() {
        return 3;
    }

    isFootUnit() {
        return false;
    }

    canEvade(attackingUnit) {
        return attackingUnit.isFootUnit() || attackingUnit instanceof Elephant;
    }
}

/*
    Elephants (rules, Elephant Combat and Elephant Retreat): heavy mounted units that roll in
    close combat the dice of the unit they battle, re-roll the swords that hit, ignore sword
    hits, frighten cavalry and chariots, rampage when they retreat, and get nothing from
    leaders or support.  The combat commands read these properties.
 */
export class Elephant extends Unit {
    acronym = "E";
    weight = dice.RESULT_HEAVY;
    /** a nominal value for the AI's heuristics: in combat an elephant rolls its target's dice */
    diceCount = 4;
    initialStrength = 2;
    movement = 2;

    toString() {
        return `${this.side.name} elephant`;
    }

    get retreatHexes() {
        return 1;
    }

    closeCombatDiceAgainst(target) {
        return target ? target.diceAgainstElephant : this.diceCount;
    }

    get diceAgainstElephant() {
        return 3;
    }

    /** The elephant re-rolls the swords that hit */
    rollCloseCombat(combat, diceCount) {
        return combat.swordsHit
            ? rollWithSwordRerolls(combat.game, diceCount, combat.defender.ignoredSwordHits)
            : super.rollCloseCombat(combat, diceCount);
    }

    takesSwordHits(attackingUnit) {
        return false;
    }

    /** The elephant ignores one red square hit rolled by the unit it frightens */
    ignoredHits(combat, diceResults) {
        const frightened = frightenedUnit(combat) === combat.attacker && diceResults.includes(dice.RESULT_HEAVY);
        return super.ignoredHits(combat, diceResults) + (frightened ? 1 : 0);
    }

    /** The elephant may ignore one flag rolled by the unit it frightens (it always does) */
    ignorableFlags(combat) {
        return super.ignorableFlags(combat) + (frightenedUnit(combat) === combat.attacker ? 1 : 0);
    }

    get rampagesOnRetreat() {
        return true;
    }

    get canBeSupported() {
        return false;
    }

    get frightensMounted() {
        return true;
    }

    get canBeRallied() {
        return false;
    }

    get benefitsFromLeaders() {
        return false;
    }

    isFootUnit() {
        return false;
    }

    canEvade(attackingUnit) {
        return false;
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

/**
 * The Carthaginian Sacred Band, elite heavy infantry (rules, Special Units).  It keeps its abilities until its last
 * block: its leader symbols score hits in close combat without a leader, and it may ignore one flag.
 */
export class SacredBand extends HeavyInfantry {
    acronym = "SB";

    toString() {
        return `${this.side.name} Sacred Band`;
    }

    get hitsWithLeaderSymbols() {
        return true;
    }

    get isSpecial() {
        return true;
    }

    ignorableFlags(combat) {
        return super.ignorableFlags(combat) + 1;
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

    /** Unlike the other light units */
    get hitsWithSwords() {
        return true;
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

/** Light sling infantry: the rules treat it as light bow infantry (range 3); only the picture differs */
export class LightSlingInfantry extends LightBowsInfantry {
    acronym = "LS";
}

/*
    Warriors: medium foot for ordering and taking hits.  They move 1 hex and battle, or charge:
    move 2 hexes to a hex adjacent to an enemy unit, and then close combat is compulsory
    (see BattlePhase).
    At full strength they roll 1 more die in close combat and may ignore one flag; they lose
    these bonuses with their first block, but only from the next combat: what counts is the
    strength at the start of the combat (Game.strengthAtCombatStart).
 */
export class WarriorInfantry extends Unit {
    acronym = "W";
    weight = dice.RESULT_MEDIUM;
    diceCount = 3;
    initialStrength = 4;
    movement = 1;
    chargeMovement = 1;

    get retreatHexes() {
        return 2;
    }

    toString() {
        return `${this.side.name} warrior infantry`;
    }

    isFootUnit() {
        return true;
    }

    canEvade(attackingUnit) {
        return false;
    }

    /** @param {Game} game */
    #startedCombatAtFullStrength(game) {
        return game.strengthAtCombatStart(this) === this.initialStrength;
    }

    closeCombatDiceAgainst(target, game) {
        return this.diceCount + (this.#startedCombatAtFullStrength(game) ? 1 : 0);
    }

    /** An elephant battling a warrior rolls 3 dice (rules, Elephant Combat) */
    get diceAgainstElephant() {
        return 3;
    }

    ignorableFlags(combat) {
        return super.ignorableFlags(combat) + (this.#startedCombatAtFullStrength(combat.game) ? 1 : 0);
    }
}
