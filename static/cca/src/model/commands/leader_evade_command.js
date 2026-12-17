import { Hex } from "../../lib/hexlib.js";
import { LeaderKilledEvent, LeaderLeftMapEvent } from "../events.js";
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

/** The leader has nowhere left to evade: he leaves the map on his own side if he can, else he dies */
class LeaderCannotEvadeCommand extends Command {
    /** @param {Hex} fromHex */
    constructor(fromHex) {
        super();
        this.fromHex = fromHex;
        this.toHex = fromHex;
    }

    toString() {
        return `Leader at ${this.fromHex} cannot evade`;
    }

    play(game) {
        game.shiftPhase();
        const leader = game.leaderAt(this.fromHex);
        if (leader.evadeDestinations(this.fromHex, game).canLeaveMap) {
            game.removeLeaderFromMap(this.fromHex);
            return [new LeaderLeftMapEvent(this.fromHex, leader)];
        }
        game.killLeader(this.fromHex);
        return [new LeaderKilledEvent(this.fromHex, leader)];
    }
}

/** @type {Map<Hex, LeaderCannotEvadeCommand>} */
const CANNOT_EVADE_COMMANDS = new Map();

/**
 * @param {Hex} fromHex
 * @returns {LeaderCannotEvadeCommand}
 */
export function makeLeaderCannotEvadeCommand(fromHex) {
    if (!CANNOT_EVADE_COMMANDS.has(fromHex)) {
        CANNOT_EVADE_COMMANDS.set(fromHex, new LeaderCannotEvadeCommand(fromHex));
    }
    return CANNOT_EVADE_COMMANDS.get(fromHex);
}
