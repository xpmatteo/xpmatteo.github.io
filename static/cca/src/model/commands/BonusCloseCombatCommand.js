import { Hex } from "../../lib/hexlib.js";
import { Command } from "./commands.js";

/*
    Wraps the close combat command (with or without evasion) of a bonus close combat:
    it closes the bonus close combat phase and records that the unit made its bonus
    close combat, so that it does not get another one, and so that cards can tell
    a bonus close combat from the first one (e.g. Clash of Shields' extra dice).
 */
class BonusCloseCombatCommand extends Command {
    /**
     * @param {Command} closeCombatCommand
     */
    constructor(closeCombatCommand) {
        super();
        this.closeCombatCommand = closeCombatCommand;
        this.toHex = closeCombatCommand.toHex;
        this.fromHex = closeCombatCommand.fromHex;
    }

    toString() {
        return `Bonus ${this.closeCombatCommand}`;
    }

    play(game) {
        game.shiftPhase();
        game.markBonusCloseCombat(game.unitAt(this.fromHex));
        return this.closeCombatCommand.play(game);
    }

    isDeterministic() {
        return this.closeCombatCommand.isDeterministic();
    }
}

/**
 * @param {Command} closeCombatCommand
 * @returns {BonusCloseCombatCommand}
 */
export function makeBonusCloseCombatCommand(closeCombatCommand) {
    return new BonusCloseCombatCommand(closeCombatCommand);
}

class SkipBonusCloseCombatCommand extends Command {
    /**
     * @param {Hex} inHex
     */
    constructor(inHex) {
        super();
        this.inHex = inHex;
    }

    play(game) {
        game.shiftPhase();
        return [];
    }

    toString() {
        return `Skip bonus close combat in ${this.inHex}`;
    }

    get toHex() {
        return this.inHex;
    }
}

/** @type {Map<Hex, SkipBonusCloseCombatCommand>} */
const SKIP_COMMANDS = new Map();

/**
 * @param {Hex} inHex
 * @returns {SkipBonusCloseCombatCommand}
 */
export function makeSkipBonusCloseCombatCommand(inHex) {
    if (!SKIP_COMMANDS.has(inHex)) {
        SKIP_COMMANDS.set(inHex, new SkipBonusCloseCombatCommand(inHex));
    }
    return SKIP_COMMANDS.get(inHex);
}
