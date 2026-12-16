import { Hex } from "../../lib/hexlib.js";
import {
    makeAttackAfterFirstStrikeCommand,
    makeDeclineFirstStrikeCommand,
    makeFirstStrikeCommand,
} from "../commands/FirstStrikeCommand.js";
import { makeRetreatCommand } from "../commands/retreatCommand.js";
import { Side } from "../side.js";
import { Phase } from "./Phase.js";

/*
    The defender decides whether to play First Strike, in the middle of the attacker's turn.
    The close combat command opens this phase only if the defender holds the card, so the
    search tree gets no extra node otherwise; the attacker's own command is the same either
    way, so it reveals nothing about the defender's hand.
 */
export class FirstStrikePhase extends Phase {
    /**
     * @param {Side} temporarySide the defender
     * @param {Hex} defenderHex
     * @param {Hex} attackerHex
     */
    constructor(temporarySide, defenderHex, attackerHex) {
        super("first strike? (click the First Strike card to play it, or the attacked unit to decline)");
        this.temporarySide = temporarySide;
        this.defenderHex = defenderHex;
        this.attackerHex = attackerHex;
    }

    validCommands(game) {
        return [
            makeFirstStrikeCommand(this.defenderHex, this.attackerHex),
            makeDeclineFirstStrikeCommand(this.defenderHex, this.attackerHex),
        ];
    }
}

/**
 * The attacker received a flag from a First Strike: it retreats and does not attack, or,
 * when a flag can be ignored, it stays and attacks as ordered.
 */
export class AttackerRetreatAfterFirstStrikePhase extends Phase {
    /**
     * @param {Hex} attackerHex
     * @param {Hex} defenderHex
     * @param {Hex[]} retreatHexes
     */
    constructor(attackerHex, defenderHex, retreatHexes) {
        super("attacker retreat");
        this.fromHex = attackerHex;
        this.defenderHex = defenderHex;
        this.retreatHexes = retreatHexes;
    }

    validCommands(game) {
        return this.retreatHexes.map(toHex => toHex === this.fromHex
            ? makeAttackAfterFirstStrikeCommand(this.defenderHex, this.fromHex)
            : makeRetreatCommand(toHex, this.fromHex));
    }
}
