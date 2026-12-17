import { Hex } from "../../lib/hexlib.js";
import { FIRST_STRIKE_CARD } from "../cards.js";
import { FirstStrikeEvent, FlagIgnoredEvent } from "../events.js";
import { ElephantRetreatPhase, WhenElephantHolds } from "../phases/ElephantRetreatPhase.js";
import { AttackerRetreatAfterFirstStrikePhase } from "../phases/FirstStrikePhase.js";
import { AbstractCloseCombatCommand, Strike, StrikeOutcome } from "./abstract_close_combat_command.js";
import { makeCloseCombatCommand } from "./close_combat_command.js";
import { Command } from "./commands.js";

/*
    First Strike: after the attacker declares a close combat and before the dice roll, the
    defender plays the card.  The defending unit battles first; if the attacking unit is
    neither eliminated nor retreats, it battles as ordered; the defender does not battle back.
    The defender is not eligible for momentum advance; the attacker is.
 */

class FirstStrikeCommand extends AbstractCloseCombatCommand {
    /**
     * @param {Hex} defenderHex
     * @param {Hex} attackerHex
     */
    constructor(defenderHex, attackerHex) {
        super();
        this.defenderHex = defenderHex;
        this.attackerHex = attackerHex;
    }

    toString() {
        return `First Strike from ${this.defenderHex} to ${this.attackerHex}`;
    }

    play(game) {
        const defendingUnit = game.unitAt(this.defenderHex);
        const attackingUnit = game.unitAt(this.attackerHex);
        this.validateCombat(defendingUnit, this.defenderHex, attackingUnit, this.attackerHex);
        game.shiftPhase();
        game.playReactiveCard(FIRST_STRIKE_CARD, defendingUnit.side);
        game.markUnitSpent(attackingUnit);

        const events = [new FirstStrikeEvent(defendingUnit.side, this.defenderHex, this.attackerHex)];
        const firstStrike = this.strike(game, this.defenderHex, this.attackerHex, Strike.FIRST_STRIKE, {
            retreat: retreatHexes =>
                new AttackerRetreatAfterFirstStrikePhase(this.attackerHex, this.defenderHex, retreatHexes),
            elephantRetreat: distance => new ElephantRetreatPhase(this.attackerHex, attackingUnit.side, distance, {
                opponentHex: this.defenderHex,
                whenHolds: WhenElephantHolds.ATTACK,
            }),
        });
        events.push(...firstStrike.events);
        if (firstStrike.outcome !== StrikeOutcome.HOLDS) {
            return events;
        }
        return events.concat(makeCloseCombatCommand(this.defenderHex, this.attackerHex).resolve(game, false));
    }
}

class DeclineFirstStrikeCommand extends Command {
    /**
     * @param {Hex} defenderHex
     * @param {Hex} attackerHex
     */
    constructor(defenderHex, attackerHex) {
        super();
        this.defenderHex = defenderHex;
        this.attackerHex = attackerHex;
    }

    toString() {
        return `No First Strike from ${this.defenderHex} to ${this.attackerHex}`;
    }

    play(game) {
        game.shiftPhase();
        return makeCloseCombatCommand(this.defenderHex, this.attackerHex).resolve(game);
    }

    isDeterministic() {
        return false;
    }
}

/** The attacker hit by a flag in a First Strike ignores it and battles as ordered */
class AttackAfterFirstStrikeCommand extends Command {
    /**
     * @param {Hex} defenderHex
     * @param {Hex} attackerHex
     */
    constructor(defenderHex, attackerHex) {
        super();
        this.defenderHex = defenderHex;
        this.attackerHex = attackerHex;
        // so that the UI and the retreat phase find it by its destination, like a retreat
        this.toHex = attackerHex;
        this.fromHex = attackerHex;
    }

    toString() {
        return `Ignore flag in ${this.attackerHex} and attack ${this.defenderHex}`;
    }

    play(game) {
        game.shiftPhase();
        const events = [new FlagIgnoredEvent(game.unitAt(this.attackerHex), this.attackerHex)];
        return events.concat(makeCloseCombatCommand(this.defenderHex, this.attackerHex).resolve(game, false));
    }

    isDeterministic() {
        return false;
    }
}

function memoize(constructor) {
    /** @type {Map<Hex, Map<Hex, Command>>} */
    const cache = new Map();
    return (defenderHex, attackerHex) => {
        if (!cache.has(defenderHex)) {
            cache.set(defenderHex, new Map());
        }
        const byAttacker = cache.get(defenderHex);
        if (!byAttacker.has(attackerHex)) {
            byAttacker.set(attackerHex, new constructor(defenderHex, attackerHex));
        }
        return byAttacker.get(attackerHex);
    };
}

/** @type {(defenderHex: Hex, attackerHex: Hex) => FirstStrikeCommand} */
export const makeFirstStrikeCommand = memoize(FirstStrikeCommand);
/** @type {(defenderHex: Hex, attackerHex: Hex) => DeclineFirstStrikeCommand} */
export const makeDeclineFirstStrikeCommand = memoize(DeclineFirstStrikeCommand);
/** @type {(defenderHex: Hex, attackerHex: Hex) => AttackAfterFirstStrikeCommand} */
export const makeAttackAfterFirstStrikeCommand = memoize(AttackAfterFirstStrikeCommand);
