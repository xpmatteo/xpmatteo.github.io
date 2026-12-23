import { Hex } from "../../lib/hexlib.js";
import { DamageEvent, UnitKilledEvent } from "../events.js";
import { RangedCombatRetreatPhase } from "../phases/RangedCombatRetreatPhase.js";
import { AbstractCombatCommand } from "./abstract_combat_command.js";
import { handleLeaderOfEliminatedUnit } from "../leader_combat.js";
import { rampage } from "../elephant_combat.js";
import { ElephantRetreatPhase } from "../phases/ElephantRetreatPhase.js";

/**
 * The number of dice a unit rolls in ranged combat: 2, or 1 if it moved, plus those the card
 * adds for the units it ordered.  The terrain limits the dice of the unit, not those of the card.
 * @param {Unit} unit
 * @param {Hex} fromHex the unit's hex
 * @param {Game} game
 * @returns {number}
 */
export function rangedCombatDiceCount(unit, fromHex, game) {
    const dice = Math.min(game.unitHasMoved(fromHex) ? 1 : 2, game.maxRangedCombatDice(fromHex));
    const card = game.currentCard;
    if (card && game.isOrdered(unit)) {
        return dice + card.rangedCombatBonusDice(unit, game);
    }
    return dice;
}

class RangedCombatCommand extends AbstractCombatCommand {
    constructor(toHex, fromHex) {
        super();
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    toString() {
        return `Ranged Combat from ${this.fromHex} to ${this.toHex}`;
    }

    describe(game) {
        return `fires at ${game.unitAt(this.toHex)} at ${this.toHex} ` +
            `with ${game.unitAt(this.fromHex)} at ${this.fromHex}`;
    }

    play(game) {
        const defendingHex = this.toHex;
        const attackingHex = this.fromHex;
        const attackingUnit = game.unitAt(attackingHex);
        const defendingUnit = game.unitAt(defendingHex);
        this.validateCombat(attackingUnit, attackingHex, defendingUnit, defendingHex);
        const distance = defendingHex.distance(attackingHex);
        if (distance < 2 || distance > attackingUnit.range) {
            throw new Error(`Cannot Ranged Combat with unit at ${defendingHex} from ${attackingHex}`);
        }
        game.markUnitSpent(attackingUnit);
        game.beginCombat(attackingHex, defendingHex);

        const { damage: totalDamage, retreatHexes, diceResults, leaderEvents, leaderChecked, elephantRetreat } =
            this.simpleAttack(attackingUnit, defendingHex, defendingUnit, game, attackingHex,
                rangedCombatDiceCount(attackingUnit, attackingHex, game));
        let events = [];
        game.damageUnit(defendingUnit, totalDamage);
        events.push(new DamageEvent(attackingUnit, defendingUnit, defendingHex, totalDamage, diceResults, attackingHex));
        events.push(...leaderEvents);
        if (game.isUnitDead(defendingUnit)) {
            events.push(new UnitKilledEvent(defendingHex, defendingUnit));
            events.push(...handleLeaderOfEliminatedUnit(game, defendingHex, leaderChecked));
        } else if (elephantRetreat > 0) {
            // the retreat phase first, so that the leaders hit by the rampage evade before it
            game.unshiftPhase(new ElephantRetreatPhase(defendingHex, defendingUnit.side, elephantRetreat));
            events.push(...rampage(game, defendingHex));
        } else if (retreatHexes.length > 0) {
            game.unshiftPhase(new RangedCombatRetreatPhase(defendingHex, retreatHexes, defendingUnit.side));
        }
        return events;
    }

    doesSwordsResultInflictDamage(attackingUnit, defendingUnit) {
        return false;
    }

    static make(toHex, fromHex) {
        if (!RANGED_COMBAT_COMMANDS.has(toHex)) {
            RANGED_COMBAT_COMMANDS.set(toHex, new Map());
        }
        if (!RANGED_COMBAT_COMMANDS.get(toHex).has(fromHex)) {
            RANGED_COMBAT_COMMANDS.get(toHex).set(fromHex, new RangedCombatCommand(toHex, fromHex));
        }
        return RANGED_COMBAT_COMMANDS.get(toHex).get(fromHex);
    }
}

/** @type {Map<Hex, Map<Hex, RangedCombatCommand>>} */
const RANGED_COMBAT_COMMANDS = new Map();

export function makeRangedCombatCommand(toHex, fromHex) {
    return RangedCombatCommand.make(toHex, fromHex);
}
