import { Hex } from "../../lib/hexlib.js";
import { DamageEvent, UnitKilledEvent } from "../events.js";
import { rampage } from "../elephant_combat.js";
import { handleLeaderOfEliminatedUnit } from "../leader_combat.js";
import { AbstractCombatCommand } from "./abstract_combat_command.js";

/** Why a unit rolls dice in close combat; the reason decides how many dice it rolls */
export const Strike = Object.freeze({
    /** a unit ordered by the card attacks */
    ORDERED: "ordered",
    /** the defender battles back */
    BATTLE_BACK: "battle back",
    /** the defender strikes first with the First Strike card */
    FIRST_STRIKE: "first strike",
});

/** How a close combat strike ended for the unit that was hit */
export const StrikeOutcome = Object.freeze({
    ELIMINATED: "eliminated",
    RETREATS: "retreats",
    HOLDS: "holds",
});

/**
 * The number of dice a unit rolls in close combat (also against an evading unit or a lone
 * leader).  An ordered attacker rolls its own dice plus those the card adds for the units it
 * ordered; a unit battling back or striking first rolls only its own dice, which may be fewer
 * (a heavy chariot).  The unit's own dice may depend on its target (an elephant rolls the dice of
 * the unit it battles) and on its strength when the combat began (a full-strength warrior rolls
 * one more die).  The terrain limits its own dice, not those of the card.
 * @param {Unit} unit
 * @param {Game} game
 * @param {string} strike one of the Strike values
 * @param {Unit|Leader} [target] the unit or leader it battles
 * @returns {number}
 */
export function closeCombatDiceCount(unit, game, strike = Strike.ORDERED, target = undefined) {
    const isOrdered = strike === Strike.ORDERED;
    const normal = isOrdered ? unit.closeCombatDiceAgainst(target, game) : unit.battleBackDiceAgainst(target, game);
    const own = Math.min(normal, game.maxCloseCombatDice(unit, target));
    const card = game.currentCard;
    if (isOrdered && card && game.isOrdered(unit)) {
        return own + card.closeCombatBonusDice(unit, game, game.hasMadeBonusCloseCombat(unit));
    }
    return own;
}

/**
 * The commands that resolve a close combat: the ordered attack and its battle back, the battle
 * back after ignoring a flag, and First Strike.  They share the close combat rules (swords hit
 * unless the striker is light and not auxilia, leader symbols score hits) and the sequence of one strike.
 */
export class AbstractCloseCombatCommand extends AbstractCombatCommand {
    constructor() {
        super();
        if (this.constructor === AbstractCloseCombatCommand) {
            throw new Error("AbstractCloseCombatCommand is abstract");
        }
    }

    /**
     * One unit strikes another in close combat: it rolls the dice, damages the target, and
     * handles the target's elimination (with its leader) or retreat.  Events come in this
     * order: damage, leader casualty check, unit killed, leader of the eliminated unit.
     * @param {Game} game
     * @param {Hex} strikerHex
     * @param {Hex} targetHex
     * @param {string} strike one of the Strike values
     * @param {Object} phases
     * @param {function(Hex[]): Phase} phases.retreat the phase in which the target retreats
     *   along these hexes
     * @param {function(): Phase} [phases.afterElimination] a phase that follows the target's
     *   elimination; a surviving leader of the target evades before it
     * @param {function(number): Phase} phases.elephantRetreat the phase in which the target, if an
     *   elephant, retreats this many hexes after its rampage
     * @returns {{events: GameEvent[], outcome: string}} outcome is one of the StrikeOutcome values
     */
    strike(game, strikerHex, targetHex, strike, phases) {
        const striker = game.unitAt(strikerHex);
        const target = game.unitAt(targetHex);
        const diceCount = closeCombatDiceCount(striker, game, strike, target);
        const { damage, retreatHexes, diceResults, rerollRounds, leaderEvents, leaderChecked, elephantRetreat } =
            this.simpleAttack(striker, targetHex, target, game, strikerHex, diceCount);
        const events = [
            new DamageEvent(striker, target, targetHex, damage, diceResults, strikerHex, rerollRounds), ...leaderEvents];
        game.damageUnit(target, damage);
        if (game.isUnitDead(target)) {
            events.push(new UnitKilledEvent(targetHex, target));
            if (phases.afterElimination) {
                game.unshiftPhase(phases.afterElimination());
            }
            events.push(...handleLeaderOfEliminatedUnit(game, targetHex, leaderChecked));
            return { events, outcome: StrikeOutcome.ELIMINATED };
        }
        if (elephantRetreat > 0) {
            // the retreat phase first, so that the leaders hit by the rampage evade before it
            game.unshiftPhase(phases.elephantRetreat(elephantRetreat));
            events.push(...rampage(game, targetHex));
            return { events, outcome: StrikeOutcome.RETREATS };
        }
        if (retreatHexes.length > 0) {
            game.unshiftPhase(phases.retreat(retreatHexes));
            return { events, outcome: StrikeOutcome.RETREATS };
        }
        return { events, outcome: StrikeOutcome.HOLDS };
    }

    isCloseCombat() {
        return true;
    }

    /** Light units other than auxilia score no hits with swords, and some units (elephants) ignore sword hits */
    doesSwordsResultInflictDamage(attackingUnit, defendingUnit) {
        return attackingUnit.hitsWithSwords && defendingUnit.takesSwordHits(attackingUnit);
    }
}
