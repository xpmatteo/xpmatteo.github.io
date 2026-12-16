import { endPhaseCommand } from "../commands/EndPhaseCommand.js";
import { makePlayCardCommand } from "../commands/play_card_command.js";
import { Phase } from "./Phase.js";

export class PlayCardPhase extends Phase {
    constructor() {
        super("play one card");
    }

    /**
     * Cards that order no unit are skipped, unless no card in hand orders any unit:
     * then any card may be played, and it orders nothing.
     * Cards that order "1 unit of your choice" when you have none of their units
     * (see Card.usesFallbackOrder) always order something, so they are never skipped.
     * Reactive cards (First Strike) are never played here; a hand with only First Strike passes.
     * Copies of a card are the same object, so a hand holding two of them offers one command.
     */
    validCommands(game) {
        const hand = [...new Set(game.hand())].filter(card => card.canBePlayedInOwnTurn());
        if (hand.length === 0) {
            // only with tiny test hands: a real hand holds more cards than First Strike
            return [endPhaseCommand()];
        }
        const useful = hand.filter(card => card.eligibleUnits(game).length > 0);
        const playable = useful.length > 0 ? useful : hand;
        return playable.map(card => makePlayCardCommand(card));
    }

    logCommands(game) {
        game.validCommands().forEach((c, i) => console.log(i, c.toString()));
    }

    requiresDeepThought() {
        return true;
    }
}
