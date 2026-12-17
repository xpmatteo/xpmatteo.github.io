import { Hex } from "../../lib/hexlib.js";
import * as dice from "../dice.js";
import { Command, handleFlags } from "./commands.js";
import { checkLeaderOfDamagedUnit } from "../leader_combat.js";
import { rollWithSwordRerolls } from "../elephant_combat.js";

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
     *
     * Elephants (see elephant_combat.js): an elephant in close combat re-rolls its swords that
     * hit; an elephant ignores sword hits, and in close combat with cavalry or chariots it
     * ignores one red square hit and may ignore one flag (it always does), while the cavalry or
     * chariot retreats one more hex for each flag.  An elephant does not retreat here: the
     * caller makes it rampage, then retreat elephantRetreat hexes.
     * @param {Unit} attackingUnit
     * @param {Hex} defendingHex
     * @param {Unit} defendingUnit
     * @param {Game} game
     * @param {Hex} attackingHex
     * @param {number} diceCount
     * @returns {{damage: number, retreatHexes: Hex[], diceResults: DiceResult[], rerollRounds: number[],
     *   leaderEvents: GameEvent[], leaderChecked: boolean, elephantRetreat: number}} the total damage,
     *   the hexes the defender may retreat to, the dice (with the re-rolls at the end), the dice of
     *   each round of re-rolls, the events
     *   of the leader casualty check, whether that check was made, and the hexes an elephant must retreat
     */
    simpleAttack(attackingUnit, defendingHex, defendingUnit, game, attackingHex, diceCount) {
        const isCloseCombat = this.isCloseCombat();
        const swordsHit = this.doesSwordsResultInflictDamage(attackingUnit, defendingUnit);
        let diceResults, rerollRounds = [];
        if (isCloseCombat && attackingUnit.isElephant && swordsHit) {
            ({ diceResults, rerollRounds } = rollWithSwordRerolls(game, diceCount));
        } else {
            diceResults = game.roll(diceCount);
        }
        const frightened = isCloseCombat && (
            (attackingUnit.isElephant && defendingUnit.isCavalryOrChariot) ||
            (defendingUnit.isElephant && attackingUnit.isCavalryOrChariot));

        const leaderSymbolsHit = this.leaderSymbolsScoreHits() &&
            game.hasLeaderBenefitInCloseCombat(attackingUnit, attackingHex);
        let hits = defendingUnit.calculateDamage(diceResults, swordsHit, leaderSymbolsHit);
        if (frightened && defendingUnit.isElephant && diceResults.includes(dice.RESULT_HEAVY)) {
            hits--;
        }
        const strength = game.unitStrength(defendingUnit);
        const leaderEvents = [];
        let leaderChecked = false;
        if (hits > 0 && hits < strength && game.leaderAt(defendingHex)) {
            leaderChecked = true;
            leaderEvents.push(...checkLeaderOfDamagedUnit(game, defendingHex));
        }

        let numberOfFlags = diceResults.filter(r => r === dice.RESULT_FLAG).length;
        let ignorableFlags = game.isSupported(defendingHex) ? 1 : 0;
        ignorableFlags += defendingUnit.ignorableFlags(game);
        if (game.leaderAt(defendingHex) && defendingUnit.benefitsFromLeaders) {
            ignorableFlags++;
        }
        if (defendingUnit.isElephant) {
            if (frightened) ignorableFlags++;
            const elephantRetreat = Math.max(0, numberOfFlags - ignorableFlags) * defendingUnit.retreatHexes;
            return { damage: hits, retreatHexes: [], diceResults, rerollRounds, leaderEvents, leaderChecked, elephantRetreat };
        }
        const retreatHexesPerFlag = defendingUnit.retreatHexes + (frightened ? 1 : 0);
        let maxDistanceRequired = numberOfFlags * retreatHexesPerFlag;
        let retreatPaths = game.retreatPaths(defendingHex, maxDistanceRequired, defendingUnit.side);
        const flagResult = handleFlags(numberOfFlags, retreatHexesPerFlag, ignorableFlags, retreatPaths);
        const totalDamage = flagResult.damage + hits;
        if (!leaderChecked && flagResult.damage > 0 && totalDamage < strength && game.leaderAt(defendingHex)) {
            leaderChecked = true;
            leaderEvents.push(...checkLeaderOfDamagedUnit(game, defendingHex));
        }

        return {
            damage: totalDamage, retreatHexes: flagResult.retreats, diceResults, rerollRounds, leaderEvents,
            leaderChecked, elephantRetreat: 0,
        };
    }

    /** @returns {boolean} true for close combat, false for ranged combat */
    isCloseCombat() {
        return false;
    }

    /** @returns {boolean} true in close combat: leader symbols may score hits */
    leaderSymbolsScoreHits() {
        return this.isCloseCombat();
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
