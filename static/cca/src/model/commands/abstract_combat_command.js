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
     *
     * The units decide their special rules: how the attacker rolls in close combat, and which
     * hits and flags the defender ignores and how far it retreats.  A unit that rampages on
     * retreat (an elephant, see elephant_combat.js) does not retreat here: the caller makes it
     * rampage, then retreat elephantRetreat hexes.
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
        /** @type {Combat} */
        const combat = {
            game, attacker: attackingUnit, attackerHex: attackingHex, defender: defendingUnit, defenderHex: defendingHex,
            isCloseCombat: this.isCloseCombat(),
            swordsHit: this.doesSwordsResultInflictDamage(attackingUnit, defendingUnit),
        };
        const { diceResults, rerollRounds } = combat.isCloseCombat
            ? attackingUnit.rollCloseCombat(combat, diceCount)
            : { diceResults: game.roll(diceCount), rerollRounds: [] };

        const leaderSymbolsHit = this.leaderSymbolsScoreHits() &&
            (attackingUnit.hitsWithLeaderSymbols || game.hasLeaderBenefitInCloseCombat(attackingUnit, attackingHex));
        const hits = defendingUnit.calculateDamage(diceResults, combat.swordsHit, leaderSymbolsHit) -
            defendingUnit.ignoredHits(combat, diceResults);
        const strength = game.unitStrength(defendingUnit);
        const leaderEvents = [];
        let leaderChecked = false;
        if (hits > 0 && hits < strength && game.leaderAt(defendingHex)) {
            leaderChecked = true;
            leaderEvents.push(...checkLeaderOfDamagedUnit(game, defendingHex));
        }

        const numberOfFlags = diceResults.filter(r => r === dice.RESULT_FLAG).length;
        let ignorableFlags = game.isSupported(defendingHex) ? 1 : 0;
        ignorableFlags += defendingUnit.ignorableFlags(combat);
        if (game.leaderAt(defendingHex) && defendingUnit.benefitsFromLeaders) {
            ignorableFlags++;
        }
        const retreatHexesPerFlag = defendingUnit.retreatHexesPerFlag(combat);
        if (defendingUnit.rampagesOnRetreat) {
            const elephantRetreat = Math.max(0, numberOfFlags - ignorableFlags) * retreatHexesPerFlag;
            return { damage: hits, retreatHexes: [], diceResults, rerollRounds, leaderEvents, leaderChecked, elephantRetreat };
        }
        const maxDistanceRequired = numberOfFlags * retreatHexesPerFlag;
        const retreatPaths = game.retreatPaths(defendingHex, maxDistanceRequired, defendingUnit.side);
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
