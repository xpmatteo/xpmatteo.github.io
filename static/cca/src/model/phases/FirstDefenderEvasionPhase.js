import { Hex } from "../../lib/hexlib.js";
import { makeEvadeCommand } from "../commands/EvadeCommand.js";
import { FirstDefenderDoesNotEvadeCommand } from "../commands/FirstDefenderDoesNotEvadeCommand.js";
import { makeFirstStrikeCommand } from "../commands/FirstStrikeCommand.js";
import { Side } from "../side.js";
import { Phase } from "./Phase.js";


export class FirstDefenderEvasionPhase extends Phase {
    /**
     * @param {Side} temporarySide
     * @param {Hex[]} toHexes
     * @param {Hex} fromHex
     * @param {Hex} attackerHex
     */
    constructor(temporarySide, toHexes, fromHex, attackerHex) {
        super("evasion");
        this.temporarySide = temporarySide;
        this.toHexes = toHexes;
        this.fromHex = fromHex;
        this.attackerHex = attackerHex;
    }

    /**
     * @param {Game} game
     * @returns {Command[]}
     */
    validCommands(game) {
        /** @type {Command[]} */
        const seed = [new FirstDefenderDoesNotEvadeCommand(this.fromHex, this.attackerHex)];
        const commands = seed.concat(
            this.toHexes.map(h => makeEvadeCommand(h, this.fromHex, this.attackerHex))
        );
        // First Strike is an alternative to evading: the defender stays and battles first
        if (game.holdsFirstStrike(this.temporarySide)) {
            commands.push(makeFirstStrikeCommand(this.fromHex, this.attackerHex));
        }
        return commands;
    }
}
