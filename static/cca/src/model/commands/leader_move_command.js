import { Hex } from "../../lib/hexlib.js";
import { Command } from "./commands.js";

/**
 * A leader moving by himself: either a lone leader, or an attached leader detaching from his unit.
 * If the leader ends on a friendly unit, he attaches to it, and that unit can move no further
 * this turn (it can still battle).
 */
export class LeaderMoveCommand extends Command {
    static #constructionAllowed = false;

    constructor(toHex, fromHex) {
        super();
        if (!LeaderMoveCommand.#constructionAllowed) {
            throw new Error("Must use factory method makeLeaderMoveCommand");
        }
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    toString() {
        return `Move leader ${this.fromHex} to ${this.toHex}`;
    }

    describe(game) {
        return `moves leader from ${this.fromHex} to ${this.toHex}`;
    }

    play(game) {
        const leader = game.leaderAt(this.fromHex);
        game.moveLeader(this.toHex, this.fromHex);
        game.markLeaderSpent(leader);
        const unit = game.unitAt(this.toHex);
        if (unit && !game.isSpent(unit)) {
            game.markUnitSpent(unit);
        }
        return [];
    }

    isDeterministic() {
        return true;
    }

    static make(toHex, fromHex) {
        let byFrom = COMMANDS.get(toHex);
        if (!byFrom) {
            byFrom = new Map();
            COMMANDS.set(toHex, byFrom);
        }
        if (!byFrom.has(fromHex)) {
            LeaderMoveCommand.#constructionAllowed = true;
            byFrom.set(fromHex, new LeaderMoveCommand(toHex, fromHex));
            LeaderMoveCommand.#constructionAllowed = false;
        }
        return byFrom.get(fromHex);
    }
}

/** @type {Map<Hex, Map<Hex, LeaderMoveCommand>>} */
const COMMANDS = new Map();

/**
 * @param {Hex} toHex
 * @param {Hex} fromHex
 * @returns {LeaderMoveCommand}
 */
export function makeLeaderMoveCommand(toHex, fromHex) {
    return LeaderMoveCommand.make(toHex, fromHex);
}
