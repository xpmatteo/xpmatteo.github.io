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
     */
    constructor(attackingUnit, defendingUnit, hex, damage, diceResults, attackerHex = undefined) {
        super();
        this.attackingUnit = attackingUnit;
        this.defendingUnit = defendingUnit;
        this.hex = hex;
        this.damage = damage;
        this.diceResults = diceResults.slice();
        this.attackerHex = attackerHex;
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
        return `${this.attackingUnit} ${verb} ${this.defendingUnit} at ${this.hex}: ` +
            `rolls ${this.diceResults.join(", ")}; ${result}`;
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
