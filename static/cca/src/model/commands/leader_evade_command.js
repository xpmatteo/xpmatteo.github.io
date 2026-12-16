import { Hex } from "../../lib/hexlib.js";
import { Command } from "./commands.js";

export class LeaderEvadeCommand extends Command {
    constructor(toHex, fromHex) {
        super();
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    toString() {
        return `Leader evades from ${this.fromHex} to ${this.toHex}`;
    }

    play(game) {
        game.moveLeader(this.toHex, this.fromHex);
        game.shiftPhase();
        return [];
    }

    isDeterministic() {
        return true;
    }
}

/** @type {Map<Hex, Map<Hex, LeaderEvadeCommand>>} */
const COMMANDS = new Map();

/**
 * @param {Hex} toHex
 * @param {Hex} fromHex
 * @returns {LeaderEvadeCommand}
 */
export function makeLeaderEvadeCommand(toHex, fromHex) {
    let byFrom = COMMANDS.get(toHex);
    if (!byFrom) {
        byFrom = new Map();
        COMMANDS.set(toHex, byFrom);
    }
    if (!byFrom.has(fromHex)) {
        byFrom.set(fromHex, new LeaderEvadeCommand(toHex, fromHex));
    }
    return byFrom.get(fromHex);
}
