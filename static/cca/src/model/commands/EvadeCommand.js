import { Hex } from "../../lib/hexlib.js";
import { DamageEvent, DefenderEvasionEvent, EvasionMoveEvent, UnitKilledEvent } from "../events.js";
import { closeCombatDiceCount, Strike } from "./abstract_close_combat_command.js";
import { Command } from "./commands.js";
import { checkLeaderOfDamagedUnit, handleLeaderOfEliminatedUnit } from "../leader_combat.js";

class EvadeCommand extends Command {
    /**
     * @param {Hex} toHex
     * @param {Hex} fromHex
     * @param {Hex} attackerHex
     */
    constructor(toHex, fromHex, attackerHex) {
        super();
        this.toHex = toHex;
        this.fromHex = fromHex;
        this.attackerHex = attackerHex;
    }

    play(game) {
        const evadingUnit = game.unitAt(this.fromHex);
        const attackingUnit = game.unitAt(this.attackerHex);
        const diceResults = game.roll(closeCombatDiceCount(attackingUnit, game, Strike.ORDERED, evadingUnit));
        const damage = evadingUnit.calculateDamage(diceResults, false);
        /** @type {GameEvent[]} */
        const events = [
            new DefenderEvasionEvent(evadingUnit, game.unitStrength(evadingUnit), game.leaderAt(this.fromHex),
                this.toHex, this.fromHex),
            new DamageEvent(attackingUnit, evadingUnit, this.fromHex, damage, diceResults, this.attackerHex)];
        const eliminated = damage >= game.unitStrength(evadingUnit);
        if (damage > 0 && !eliminated) {
            events.push(...checkLeaderOfDamagedUnit(game, this.fromHex));
        }
        game.damageUnit(evadingUnit, damage);
        game.shiftPhase();
        game.markUnitSpent(attackingUnit);
        if (eliminated) {
            events.push(new UnitKilledEvent(this.fromHex, evadingUnit));
            events.push(...handleLeaderOfEliminatedUnit(game, this.fromHex));
        } else {
            game.moveUnit(this.toHex, this.fromHex);
            events.push(new EvasionMoveEvent(evadingUnit, this.toHex, this.fromHex));
        }
        return events;
    }

    /** @returns {boolean} false: it rolls the dice, the attacker strikes the evading unit */
    isDeterministic() {
        return false;
    }

    toString() {
        return `Evade from ${this.fromHex} to ${this.toHex} from attacker ${this.attackerHex}`
    }
}

/** @type {Map<Hex, Map<Hex, Map<Hex, EvadeCommand>>>} */
const COMMANDS = new Map();

/**
 * @param {Hex} toHex
 * @param {Hex} fromHex
 * @param {Hex} attackerHex
 * @returns {EvadeCommand}
 */
export function makeEvadeCommand(toHex, fromHex, attackerHex) {
    if (!COMMANDS.has(toHex)) {
        COMMANDS.set(toHex, new Map());
    }
    const toHexCommands = COMMANDS.get(toHex);
    if (!toHexCommands.has(fromHex)) {
        toHexCommands.set(fromHex, new Map());
    }
    const fromHexCommands = toHexCommands.get(fromHex);
    if (!fromHexCommands.has(attackerHex)) {
        fromHexCommands.set(attackerHex, new EvadeCommand(toHex, fromHex, attackerHex));
    }
    return fromHexCommands.get(attackerHex);
}
