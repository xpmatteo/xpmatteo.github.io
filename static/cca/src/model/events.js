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

    /**
     * @param {string} verb what the attacking unit does, e.g. "battles back against"
     * @returns {string}
     */
    describe(verb) {
        const result = this.damage === 0 ? "no damage" : `${this.damage} damage`;
        const rerolled = this.rerollRounds.reduce((sum, n) => sum + n, 0);
        let start = this.diceResults.length - rerolled;
        const parts = [`rolls ${this.diceResults.slice(0, start).join(", ")}`];
        for (const n of this.rerollRounds) {
            parts.push(`re-rolls ${n} ${n === 1 ? "sword" : "swords"}: ` +
                this.diceResults.slice(start, start + n).join(", "));
            start += n;
        }
        parts.push(result);
        return `${this.attackingUnit} ${verb} ${this.defendingUnit} at ${this.hex}: ${parts.join("; ")}`;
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

export class DefenderEvasionEvent extends GameEvent {
    constructor(toHex, fromHex) {
        super();
        this.fromHex = fromHex;
        this.toHex = toHex;
    }

    toString() {
        return `Defender evades to ${this.toHex}`;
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
