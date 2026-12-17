import { Hex } from "../../lib/hexlib.js";
import { blockRetreat } from "../elephant_combat.js";
import { BattleBackEvent } from "../events.js";
import { AttackerRetreatPhase } from "../phases/attacker_retreat_phase.js";
import { ElephantRetreatPhase } from "../phases/ElephantRetreatPhase.js";
import { MomentumAdvancePhase } from "../phases/MomentumAdvancePhase.js";
import { AbstractCloseCombatCommand, closeCombatDiceCount, Strike } from "./abstract_close_combat_command.js";
import { makeCloseCombatCommand } from "./close_combat_command.js";
import { Command } from "./commands.js";

/** What follows when an elephant cannot retreat at all and stays in its hex */
export const WhenElephantHolds = Object.freeze({
    NOTHING: "nothing",
    /** it was the defender: it battles back */
    BATTLE_BACK: "battle back",
    /** it was the attacker hit by a First Strike: it attacks as ordered */
    ATTACK: "attack",
});

/**
 * @param {Game} game
 * @param {Hex|null} hex
 * @param {Unit} elephant
 * @returns {boolean} true if an enemy of the elephant is (still) in hex
 */
function enemyIn(game, hex, elephant) {
    const unit = hex && game.unitAt(hex);
    return unit !== undefined && unit !== null && unit.side !== elephant.side;
}

/**
 * The opponent advances into the hex the elephant left, if it survived the rampage
 * @param {Game} game
 * @param {Hex} elephantHex
 * @param {Hex|null} advanceFromHex
 * @param {Unit} elephant
 */
function pushMomentumAdvance(game, elephantHex, advanceFromHex, elephant) {
    if (advanceFromHex && enemyIn(game, advanceFromHex, elephant)) {
        game.unshiftPhase(new MomentumAdvancePhase(elephantHex, advanceFromHex));
    }
}

/** The elephant retreats to toHex; if it could not retreat all the way, the units in its way pay */
class ElephantRetreatCommand extends Command {
    /**
     * @param {Hex} toHex
     * @param {Hex} fromHex
     * @param {number} blocked the hexes it could not retreat
     * @param {Hex|null} advanceFromHex the opponent that may advance into fromHex, if any
     */
    constructor(toHex, fromHex, blocked, advanceFromHex) {
        super();
        this.toHex = toHex;
        this.fromHex = fromHex;
        this.blocked = blocked;
        this.advanceFromHex = advanceFromHex;
    }

    toString() {
        return `Retreat ${this.fromHex} to ${this.toHex}`;
    }

    /** a blocked retreat may make leader casualty checks */
    isDeterministic() {
        return this.blocked === 0;
    }

    play(game) {
        const elephant = game.unitAt(this.fromHex);
        game.shiftPhase();
        game.moveUnit(this.toHex, this.fromHex);
        game.addMovementTrail(this.toHex, this.fromHex);
        pushMomentumAdvance(game, this.fromHex, this.advanceFromHex, elephant);
        return this.blocked > 0 ? blockRetreat(game, this.toHex, this.blocked) : [];
    }
}

/** The elephant cannot move at all: it stays, and the combat goes on */
class ElephantHoldsCommand extends AbstractCloseCombatCommand {
    /**
     * @param {Hex} elephantHex
     * @param {number} blocked
     * @param {Hex|null} opponentHex
     * @param {boolean} momentumAdvance true if the opponent may advance, should the elephant die
     * @param {string} whenHolds one of the WhenElephantHolds values
     */
    constructor(elephantHex, blocked, opponentHex, momentumAdvance, whenHolds) {
        super();
        this.toHex = elephantHex;
        this.fromHex = elephantHex;
        this.blocked = blocked;
        this.opponentHex = opponentHex;
        this.momentumAdvance = momentumAdvance;
        this.whenHolds = whenHolds;
    }

    toString() {
        return `Elephant at ${this.fromHex} cannot retreat`;
    }

    play(game) {
        const elephant = game.unitAt(this.fromHex);
        game.shiftPhase();
        const events = blockRetreat(game, this.fromHex, this.blocked, () =>
            pushMomentumAdvance(game, this.fromHex, this.momentumAdvance ? this.opponentHex : null, elephant));
        if (game.isTerminal() || game.unitAt(this.fromHex) !== elephant || !enemyIn(game, this.opponentHex, elephant)) {
            return events;
        }
        if (this.whenHolds === WhenElephantHolds.BATTLE_BACK) {
            const opponentHex = this.opponentHex;
            events.push(new BattleBackEvent(opponentHex, this.fromHex,
                closeCombatDiceCount(elephant, game, Strike.BATTLE_BACK, game.unitAt(opponentHex))));
            const battleBack = this.strike(game, this.fromHex, opponentHex, Strike.BATTLE_BACK, {
                retreat: retreatHexes => new AttackerRetreatPhase(opponentHex, retreatHexes),
                elephantRetreat: distance =>
                    new ElephantRetreatPhase(opponentHex, game.unitAt(opponentHex).side, distance),
            });
            events.push(...battleBack.events);
        } else if (this.whenHolds === WhenElephantHolds.ATTACK) {
            events.push(...makeCloseCombatCommand(this.opponentHex, this.fromHex).resolve(game, false));
        }
        return events;
    }
}

/** @type {Map<string, ElephantRetreatCommand>} */
const RETREAT_COMMANDS = new Map();

/**
 * @param {Hex} toHex
 * @param {Hex} fromHex
 * @param {number} blocked
 * @param {Hex|null} advanceFromHex
 * @returns {ElephantRetreatCommand}
 */
export function makeElephantRetreatCommand(toHex, fromHex, blocked, advanceFromHex) {
    const key = `${toHex} ${fromHex} ${blocked} ${advanceFromHex}`;
    if (!RETREAT_COMMANDS.has(key)) {
        RETREAT_COMMANDS.set(key, new ElephantRetreatCommand(toHex, fromHex, blocked, advanceFromHex));
    }
    return RETREAT_COMMANDS.get(key);
}

/** @type {Map<string, ElephantHoldsCommand>} */
const HOLDS_COMMANDS = new Map();

/**
 * @param {Hex} elephantHex
 * @param {number} blocked
 * @param {Hex|null} opponentHex
 * @param {boolean} momentumAdvance
 * @param {string} whenHolds
 * @returns {ElephantHoldsCommand}
 */
export function makeElephantHoldsCommand(elephantHex, blocked, opponentHex, momentumAdvance, whenHolds) {
    const key = `${elephantHex} ${blocked} ${opponentHex} ${momentumAdvance} ${whenHolds}`;
    if (!HOLDS_COMMANDS.has(key)) {
        HOLDS_COMMANDS.set(key, new ElephantHoldsCommand(elephantHex, blocked, opponentHex, momentumAdvance, whenHolds));
    }
    return HOLDS_COMMANDS.get(key);
}
