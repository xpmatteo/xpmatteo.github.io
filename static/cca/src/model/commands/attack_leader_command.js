import { Hex } from "../../lib/hexlib.js";
import { resolveAttackOnLoneLeader } from "../leader_combat.js";
import { Command } from "./commands.js";
import { closeCombatDiceCount, Strike } from "./abstract_close_combat_command.js";
import { rangedCombatDiceCount } from "./ranged_combat_command.js";

/**
 * A unit attacks a lone enemy leader, in close combat if adjacent, else in ranged combat.
 * The attacker rolls its normal dice: one leader symbol kills the leader, otherwise he evades.
 * No battle back and no momentum advance.
 */
class AttackLeaderCommand extends Command {
    constructor(toHex, fromHex) {
        super();
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    toString() {
        return `Attack leader at ${this.toHex} from ${this.fromHex}`;
    }

    isDeterministic() {
        return false;
    }

    play(game) {
        const attackingUnit = game.unitAt(this.fromHex);
        const leader = game.leaderAt(this.toHex);
        if (!attackingUnit || !leader || game.unitAt(this.toHex) || leader.side === attackingUnit.side) {
            throw new Error(`Cannot attack leader at ${this.toHex} from ${this.fromHex}`);
        }
        game.beginCombat(this.fromHex);
        const isCloseCombat = this.toHex.distance(this.fromHex) === 1;
        const diceCount = isCloseCombat ? closeCombatDiceCount(attackingUnit, game, Strike.ORDERED, leader) : rangedCombatDiceCount(attackingUnit, this.fromHex, game);
        game.markUnitSpent(attackingUnit);
        return resolveAttackOnLoneLeader(game, this.toHex, game.roll(diceCount));
    }
}

/** @type {Map<Hex, Map<Hex, AttackLeaderCommand>>} */
const COMMANDS = new Map();

/**
 * @param {Hex} toHex the lone leader's hex
 * @param {Hex} fromHex the attacking unit's hex
 * @returns {AttackLeaderCommand}
 */
export function makeAttackLeaderCommand(toHex, fromHex) {
    let byFrom = COMMANDS.get(toHex);
    if (!byFrom) {
        byFrom = new Map();
        COMMANDS.set(toHex, byFrom);
    }
    if (!byFrom.has(fromHex)) {
        byFrom.set(fromHex, new AttackLeaderCommand(toHex, fromHex));
    }
    return byFrom.get(fromHex);
}
