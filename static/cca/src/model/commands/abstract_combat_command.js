import { Hex } from "../../lib/hexlib.js";
import * as dice from "../dice.js";
import { Command, handleFlags } from "./commands.js";
import { checkLeaderOfDamagedUnit } from "../leader_combat.js";

export class AbstractCombatCommand extends Command {
    constructor() {
        super();
        if (this.constructor === AbstractCombatCommand) {
            throw new Error("AbstractCombatCommand is abstract");
        }
    }

    isDeterministic() {
        return false;
    }

    validateCombat(attackingUnit, attackingHex, defendingUnit, defendingHex) {
        if (!attackingUnit) {
            throw new Error(`No unit at ${attackingHex}`);
        }
        if (!defendingUnit) {
            throw new Error(`No unit at ${defendingHex}`);
        }
        if (attackingUnit.side === defendingUnit.side) {
            throw new Error(`Cannot attack own unit at ${defendingHex}`);
        }
        if (defendingHex === attackingHex) {
            throw new Error(`Cannot attack self at ${defendingHex}`);
        }
    }

    /**
     * Rolls the dice and computes hits and flags.  When the defending unit has an attached
     * leader and loses blocks without being eliminated, the leader casualty check is made here
     * (it decides whether the leader can bolster morale); the caller applies the damage.
     * @param {Unit} attackingUnit
     * @param {Hex} defendingHex
     * @param {Unit} defendingUnit
     * @param {Game} game
     * @param {Hex} attackingHex
     * @param {number} diceCount
     * @returns {[number, Hex[], DiceResult[], GameEvent[], boolean]} total damage, retreat hexes,
     *   dice, the events of the leader casualty check, and whether that check was made
     */
    simpleAttack(attackingUnit, defendingHex, defendingUnit, game, attackingHex, diceCount) {
        let diceResults = game.roll(diceCount);

        const leaderSymbolsHit = this.leaderSymbolsScoreHits() &&
            game.hasLeaderBenefitInCloseCombat(attackingUnit, attackingHex);
        const hits = defendingUnit.calculateDamage(diceResults,
            this.doesSwordsResultInflictDamage(attackingUnit, defendingUnit), leaderSymbolsHit);
        const strength = game.unitStrength(defendingUnit);
        const leaderEvents = [];
        let leaderChecked = false;
        if (hits > 0 && hits < strength && game.leaderAt(defendingHex)) {
            leaderChecked = true;
            leaderEvents.push(...checkLeaderOfDamagedUnit(game, defendingHex));
        }

        let numberOfFlags = diceResults.filter(r => r === dice.RESULT_FLAG).length;
        let ignorableFlags = game.isSupported(defendingHex) ? 1 : 0;
        if (game.leaderAt(defendingHex) && defendingUnit.benefitsFromLeaders) {
            ignorableFlags++;
        }
        let maxDistanceRequired = numberOfFlags * defendingUnit.retreatHexes;
        let retreatPaths = game.retreatPaths(defendingHex, maxDistanceRequired, defendingUnit.side);
        const flagResult = handleFlags(numberOfFlags, defendingUnit.retreatHexes, ignorableFlags, retreatPaths);
        const totalDamage = flagResult.damage + hits;
        if (!leaderChecked && flagResult.damage > 0 && totalDamage < strength && game.leaderAt(defendingHex)) {
            leaderChecked = true;
            leaderEvents.push(...checkLeaderOfDamagedUnit(game, defendingHex));
        }

        return [totalDamage, flagResult.retreats, diceResults, leaderEvents, leaderChecked];
    }

    /** @returns {boolean} true in close combat: leader symbols may score hits */
    leaderSymbolsScoreHits() {
        return false;
    }

    /**
     * @param {Unit} attackingUnit
     * @param {Unit} defendingUnit
     * @returns {boolean}
     */
    doesSwordsResultInflictDamage(attackingUnit, defendingUnit) {
        throw new Error("Abstract method");
    }
}
