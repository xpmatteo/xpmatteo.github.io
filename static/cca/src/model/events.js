import { Hex } from "../lib/hexlib.js";

/*
    What happened when a command was played: plain data, for the log and for the view to
    show (see src/view/decorations.js).
 */
export class GameEvent {
}

export class DamageEvent extends GameEvent {
    /**
     * @param {Unit} attackingUnit
     * @param {Unit} defendingUnit
     * @param {Hex} hex
     * @param {number} damage
     * @param {DiceResult[]} diceResults
     * @param {Hex} [attackerHex] where the attacking unit strikes from, for the arrow on the map
     * @param {number[]} [rerollRounds] the re-rolls of an elephant's swords, at the end of
     *   diceResults: how many dice each round rolled, e.g. [2, 1] for 2 swords re-rolled, of
     *   which 1 rolled a sword again and was re-rolled once more
     */
    constructor(attackingUnit, defendingUnit, hex, damage, diceResults, attackerHex = undefined, rerollRounds = []) {
        super();
        this.attackingUnit = attackingUnit;
        this.defendingUnit = defendingUnit;
        this.hex = hex;
        this.damage = damage;
        this.diceResults = diceResults.slice();
        this.attackerHex = attackerHex;
        this.rerollRounds = rerollRounds.slice();
    }

    toString() {
        return this.describe("attacks");
    }

    /** @returns {DiceResult[][]} the dice of the first roll, then those of each round of re-rolls */
    get rolls() {
        const rerolled = this.rerollRounds.reduce((sum, n) => sum + n, 0);
        let start = this.diceResults.length - rerolled;
        const rolls = [this.diceResults.slice(0, start)];
        for (const n of this.rerollRounds) {
            rolls.push(this.diceResults.slice(start, start + n));
            start += n;
        }
        return rolls;
    }

    /**
     * @param {string} verb what the attacking unit does, e.g. "battles back against"
     * @returns {string}
     */
    describe(verb) {
        return `${this.#describeAttack(verb)}: ${[...this.#describeDice(), this.#describeResult()].join("; ")}`;
    }

    /**
     * Like describe(), in one line for each roll; the damage is in the last one
     * @param {string} verb
     * @returns {string[]}
     */
    describeRolls(verb) {
        const [first, ...rerolls] = this.#describeDice();
        const lines = [`${this.#describeAttack(verb)}: ${first}`, ...rerolls.map(r => `${this.attackingUnit} ${r}`)];
        lines[lines.length - 1] += `; ${this.#describeResult()}`;
        return lines;
    }

    #describeAttack(verb) {
        return `${this.attackingUnit} ${verb} ${this.defendingUnit} at ${this.hex}`;
    }

    #describeDice() {
        return this.rolls.map((roll, i) => i === 0
            ? `rolls ${roll.join(", ")}`
            : `re-rolls ${roll.length} ${roll.length === 1 ? "sword" : "swords"}: ${roll.join(", ")}`);
    }

    #describeResult() {
        return this.damage === 0 ? "no damage" : `${this.damage} damage`;
    }
}

/** An elephant that must retreat goes on a rampage over the units and lone leaders next to it, if any */
export class RampageStartEvent extends GameEvent {
    /**
     * @param {Unit} elephant
     * @param {Hex} hex
     */
    constructor(elephant, hex) {
        super();
        this.elephant = elephant;
        this.hex = hex;
    }

    toString() {
        return `${this.elephant} at ${this.hex} goes on a rampage`;
    }
}

/** An elephant that must retreat rolls 2 dice for a unit or a lone leader next to it */
export class RampageEvent extends GameEvent {
    /**
     * @param {Unit} elephant
     * @param {Hex} elephantHex
     * @param {Unit|Leader} target
     * @param {Hex} hex the target's hex
     * @param {DiceResult[]} diceResults
     * @param {number} damage the blocks the unit loses (0 for a leader)
     */
    constructor(elephant, elephantHex, target, hex, diceResults, damage) {
        super();
        this.elephant = elephant;
        this.elephantHex = elephantHex;
        this.target = target;
        this.hex = hex;
        this.diceResults = diceResults.slice();
        this.damage = damage;
    }

    toString() {
        const result = this.target.isLeader ? "" : this.damage === 0 ? "; no damage" : `; ${this.damage} damage`;
        return `${this.elephant} at ${this.elephantHex} rampages over ${this.target} at ${this.hex}: ` +
            `rolls ${this.diceResults.join(", ")}${result}`;
    }
}

/** A unit in the way of an elephant's retreat loses a block for each hex the elephant could not retreat */
export class BlockedRetreatEvent extends GameEvent {
    /**
     * @param {Unit} unit the blocking unit
     * @param {Hex} hex its hex
     * @param {Unit} elephant
     * @param {number} damage
     */
    constructor(unit, hex, elephant, damage) {
        super();
        this.unit = unit;
        this.hex = hex;
        this.elephant = elephant;
        this.damage = damage;
    }

    toString() {
        return `${this.unit} at ${this.hex} blocks the retreat of ${this.elephant}: ${this.damage} damage`;
    }
}

/** A unit that cannot retreat loses a block for each hex it could not retreat */
export class RetreatLossEvent extends GameEvent {
    /**
     * @param {Unit} unit
     * @param {Hex} hex
     * @param {number} damage
     */
    constructor(unit, hex, damage) {
        super();
        this.unit = unit;
        this.hex = hex;
        this.damage = damage;
    }

    toString() {
        return `${this.unit} at ${this.hex} cannot retreat: ${this.damage} damage`;
    }
}

export class BattleBackEvent extends GameEvent {
    constructor(hexTo, hexFrom, diceCount) {
        super();
        this.hexTo = hexTo;
        this.hexFrom = hexFrom;
        this.diceCount = diceCount;
    }

    toString() {
        return `Battle back from ${this.hexFrom} to ${this.hexTo} with ${this.diceCount} dice`;
    }
}

export class UnitKilledEvent extends GameEvent {
    constructor(hex, unit) {
        super();
        this.unit = unit;
        this.hex = hex;
    }

    toString() {
        return `${this.unit} killed at ${this.hex}`;
    }
}

export class FlagIgnoredEvent extends GameEvent {
    constructor(unit, hex) {
        super();
        this.unit = unit;
        this.hex = hex;
    }

    toString() {
        return `Flags ignored by ${this.unit} at ${this.hex}`;
    }
}

export class SideSwitchedTo extends GameEvent {
    constructor(currentSide) {
        super();
        this.currentSide = currentSide;
    }

    toString() {
        return `Now it's the ${this.currentSide.name} turn`;
    }
}

/** A unit attacked in close combat evades: the attacker rolls its dice before the unit moves */
export class DefenderEvasionEvent extends GameEvent {
    /**
     * @param {Unit} unit
     * @param {number} strength the blocks of the unit before the attacker rolls
     * @param {Leader|undefined} leader the leader attached to the unit
     * @param {Hex} toHex where the unit goes if it survives
     * @param {Hex} fromHex
     */
    constructor(unit, strength, leader, toHex, fromHex) {
        super();
        this.unit = unit;
        this.strength = strength;
        this.leader = leader;
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    toString() {
        return `${this.unit} at ${this.fromHex} evades`;
    }
}

/** The evading unit survived the attacker's dice, and moves */
export class EvasionMoveEvent extends GameEvent {
    /**
     * @param {Unit} unit
     * @param {Hex} toHex
     * @param {Hex} fromHex
     */
    constructor(unit, toHex, fromHex) {
        super();
        this.unit = unit;
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    toString() {
        return `${this.unit} moves from ${this.fromHex} to ${this.toHex}`;
    }
}

export class FirstStrikeEvent extends GameEvent {
    constructor(side, defenderHex, attackerHex) {
        super();
        this.side = side;
        this.defenderHex = defenderHex;
        this.attackerHex = attackerHex;
    }

    toString() {
        return `${this.side.name} plays First Strike: ${this.defenderHex} battles first against ${this.attackerHex}`;
    }
}

export function eventNames(events) {
    return events.map(e => e.constructor.name);
}

export class LeaderKilledEvent extends GameEvent {
    /**
     * @param {Hex} hex
     * @param {Leader} leader
     */
    constructor(hex, leader) {
        super();
        this.hex = hex;
        this.leader = leader;
    }

    toString() {
        return `${this.leader} killed at ${this.hex}`;
    }
}

export class LeaderCasualtyCheckEvent extends GameEvent {
    /**
     * @param {Hex} hex
     * @param {Leader} leader
     * @param {DiceResult[]} diceResults
     * @param {boolean} hit
     */
    constructor(hex, leader, diceResults, hit) {
        super();
        this.hex = hex;
        this.leader = leader;
        this.diceResults = diceResults.slice();
        this.hit = hit;
    }

    toString() {
        return `Casualty check for ${this.leader} at ${this.hex}: ${this.diceResults}, ${this.hit ? "hit" : "missed"}`;
    }
}

export class LeaderLeftMapEvent extends GameEvent {
    constructor(hex, leader) {
        super();
        this.hex = hex;
        this.leader = leader;
    }

    toString() {
        return `${this.leader} evades off the battlefield from ${this.hex}`;
    }
}
