import { Hex } from "../../lib/hexlib.js";
import { BattleBackEvent } from "../events.js";
import { MomentumAdvancePhase } from "../phases/MomentumAdvancePhase.js";
import { AttackerRetreatPhase } from "../phases/attacker_retreat_phase.js";
import { ElephantRetreatPhase, WhenElephantHolds } from "../phases/ElephantRetreatPhase.js";
import { FirstDefenderRetreatPhase } from "../phases/FirstDefenderRetreatPhase.js";
import { FirstStrikePhase } from "../phases/FirstStrikePhase.js";
import { AbstractCloseCombatCommand, closeCombatDiceCount, Strike, StrikeOutcome } from "./abstract_close_combat_command.js";

class CloseCombatCommand extends AbstractCloseCombatCommand {
    constructor(toHex, fromHex) {
        super();
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    toString() {
        return `Close Combat from ${this.fromHex} to ${this.toHex}`;
    }

    describe(game) {
        return `attacks ${game.unitAt(this.toHex)} at ${this.toHex} in close combat ` +
            `with ${game.unitAt(this.fromHex)} at ${this.fromHex}`;
    }

    /**
     * Declares the close combat: a defender holding First Strike may play it before the
     * dice roll, otherwise the combat is resolved at once.
     */
    play(game) {
        game.beginCombat(this.fromHex, this.toHex);
        const defendingUnit = game.unitAt(this.toHex);
        if (defendingUnit && game.holdsFirstStrike(defendingUnit.side)) {
            game.unshiftPhase(new FirstStrikePhase(defendingUnit.side, this.toHex, this.fromHex));
            return [];
        }
        return this.resolve(game);
    }

    /**
     * @param {Game} game
     * @param {boolean} battleBackAllowed false after a First Strike
     * @returns {GameEvent[]}
     */
    resolve(game, battleBackAllowed = true) {
        const defendingHex = this.toHex;
        const attackingHex = this.fromHex;
        const attackingUnit = game.unitAt(attackingHex);
        const defendingUnit = game.unitAt(defendingHex);
        this.validateCombat(attackingUnit, attackingHex, defendingUnit, defendingHex);
        if (defendingHex.distance(attackingHex) > 1) {
            throw new Error(`Cannot Close Combat with unit at ${defendingHex} from ${attackingHex} (too far)`);
        }

        const attack = this.strike(game, attackingHex, defendingHex, Strike.ORDERED, {
            afterElimination: () => new MomentumAdvancePhase(defendingHex, attackingHex),
            retreat: retreatHexes => new FirstDefenderRetreatPhase(
                attackingHex, defendingUnit.side, defendingHex, retreatHexes, battleBackAllowed),
            elephantRetreat: distance => new ElephantRetreatPhase(defendingHex, defendingUnit.side, distance, {
                opponentHex: attackingHex,
                momentumAdvance: true,
                whenHolds: battleBackAllowed ? WhenElephantHolds.BATTLE_BACK : WhenElephantHolds.NOTHING,
            }),
        });
        const events = attack.events;
        if (attack.outcome === StrikeOutcome.HOLDS && battleBackAllowed) {
            events.push(new BattleBackEvent(attackingHex, defendingHex,
                closeCombatDiceCount(defendingUnit, game, Strike.BATTLE_BACK, attackingUnit)));
            const battleBack = this.strike(game, defendingHex, attackingHex, Strike.BATTLE_BACK, {
                retreat: retreatHexes => new AttackerRetreatPhase(attackingHex, retreatHexes),
                elephantRetreat: distance => new ElephantRetreatPhase(attackingHex, attackingUnit.side, distance),
            });
            events.push(...battleBack.events);
        }
        game.markUnitSpent(attackingUnit);
        return events;
    }

    static make(toHex, fromHex) {
        if (!CLOSE_COMBAT_COMMANDS.has(toHex)) {
            CLOSE_COMBAT_COMMANDS.set(toHex, new Map());
        }
        if (!CLOSE_COMBAT_COMMANDS.get(toHex).has(fromHex)) {
            CLOSE_COMBAT_COMMANDS.get(toHex).set(fromHex, new CloseCombatCommand(toHex, fromHex));
        }
        return CLOSE_COMBAT_COMMANDS.get(toHex).get(fromHex);
    }
}

/** @type {Map<Hex, Map<Hex, CloseCombatCommand>>} */
const CLOSE_COMBAT_COMMANDS = new Map();

export function makeCloseCombatCommand(toHex, fromHex) {
    return CloseCombatCommand.make(toHex, fromHex);
}
