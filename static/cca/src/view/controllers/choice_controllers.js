import { expectedDiceCount } from "../../model/attack_dice.js";
import { FirstDefenderDoesNotEvadeCommand } from "../../model/commands/FirstDefenderDoesNotEvadeCommand.js";
import { makeEvadeCommand } from "../../model/commands/EvadeCommand.js";
import { makeDeclineFirstStrikeCommand, makeFirstStrikeCommand } from "../../model/commands/FirstStrikeCommand.js";
import { LeaderMoveCommand } from "../../model/commands/leader_move_command.js";
import { makePlayCardCommand } from "../../model/commands/play_card_command.js";

/*
    Controllers for the phases where the human picks one command: a card, a hex to retreat
    to, a unit and its target.  See index.js.
 */

const EMPTY_SET = new Set();

/**
 * @param {Command} command
 * @returns {Hex|undefined} the hex to click to choose the command
 */
function targetHex(command) {
    return command.toHex !== undefined ? command.toHex : command.battleBackHex;
}

/**
 * @param {Game} game
 * @param {Hex} fromHex the attacker's hex
 * @param {Command[]} attacks the attacks the unit may make
 * @returns {ExpectedAttack[]}
 */
function expectedAttacks(game, fromHex, attacks) {
    return attacks.map(({ toHex }) => ({ toHex, diceCount: expectedDiceCount(game, fromHex, toHex) }));
}

/**
 * Click one hex to choose a command: the hexes are the destinations of the valid commands
 * (retreat, evade, advance after combat, bonus close combat)
 */
export class ChooseHexController {
    constructor(phase) {
        this.phase = phase;
    }

    hilightedHexes(interactiveGame) {
        return new Set(this.phase.validCommands(interactiveGame.toGame()).map(targetHex).filter(hex => hex !== undefined));
    }

    onClick(hex, interactiveGame) {
        return this.phase.validCommands(interactiveGame.toGame()).find(command => targetHex(command) === hex);
    }
}

/** Click an enemy to battle it once more, or the unit itself to skip the bonus close combat */
export class BonusCloseCombatController extends ChooseHexController {
    expectedAttacks(interactiveGame) {
        const game = interactiveGame.toGame();
        const fromHex = this.phase.fromHex;
        return expectedAttacks(game, fromHex,
            this.phase.validCommands(game).filter(command => command.fromHex === fromHex));
    }
}

/**
 * Click a unit to select it, then a hilighted hex to choose the command from the unit to
 * the hex (battle, fire)
 */
export class SelectAndTargetController {
    constructor(phase) {
        this.phase = phase;
    }

    hilightedHexes(interactiveGame) {
        const commands = interactiveGame.validCommands();
        if (interactiveGame.selectedUnit()) {
            const toHexes = commands
                .filter(command => command.fromHex === interactiveGame.selectedHex())
                .map(command => command.toHex)
                .filter(hex => hex !== undefined);
            return new Set(toHexes);
        }
        return new Set(commands.map(command => command.fromHex).filter(hex => hex !== undefined));
    }

    expectedAttacks(interactiveGame) {
        const fromHex = interactiveGame.selectedHex();
        if (fromHex === undefined) return [];
        return expectedAttacks(interactiveGame.toGame(), fromHex,
            interactiveGame.validCommands().filter(command => command.fromHex === fromHex));
    }

    onClick(hex, interactiveGame) {
        const hilighted = this.hilightedHexes(interactiveGame);
        if (interactiveGame.selectedUnit() && hilighted.has(hex)) {
            const command = interactiveGame.validCommands()
                .find(command => command.toHex === hex && command.fromHex === interactiveGame.selectedHex());
            interactiveGame.deselectUnit();
            return command;
        }
        if (!interactiveGame.selectedUnit() && hilighted.has(hex)) {
            interactiveGame.selectUnit(interactiveGame.unitAt(hex));
        } else {
            interactiveGame.deselectUnit();
        }
        return undefined;
    }
}

/**
 * Units and leaders moving by themselves may share a hex: the selection says which one moves.
 * Click a unit to select it, click again on its hex to select its leader instead (if he
 * may move by himself), click a hilighted hex to move the selection there.
 */
export class MovementController {
    /**
     * @param {MovementPhase} phase
     */
    constructor(phase) {
        this.phase = phase;
    }

    hilightedHexes(interactiveGame) {
        const commands = interactiveGame.validCommands();
        if (interactiveGame.selectedLeader()) {
            const from = interactiveGame.selectedLeaderHex();
            return new Set(commands.filter(c => c instanceof LeaderMoveCommand && c.fromHex === from).map(c => c.toHex));
        }
        if (interactiveGame.selectedUnit()) {
            const from = interactiveGame.selectedHex();
            return new Set(commands.filter(c => !(c instanceof LeaderMoveCommand) && c.fromHex === from).map(c => c.toHex));
        }
        return new Set(commands.map(c => c.fromHex).filter(hex => hex !== undefined));
    }

    onClick(hex, interactiveGame) {
        const game = interactiveGame.toGame();
        const leaderSelected = interactiveGame.selectedLeader() !== undefined;
        const selectedHex = leaderSelected ? interactiveGame.selectedLeaderHex() : interactiveGame.selectedHex();
        if (selectedHex !== undefined) {
            if (hex === selectedHex) {
                if (!leaderSelected && this.phase.validMovesOfLeaderAt(game, hex).length > 0) {
                    interactiveGame.selectLeader(game.leaderAt(hex));
                } else {
                    interactiveGame.deselectUnit();
                }
                return undefined;
            }
            const moves = leaderSelected
                ? this.phase.validMovesOfLeaderAt(game, selectedHex)
                : this.phase.validMovesOfUnitAt(game, selectedHex);
            interactiveGame.deselectUnit();
            return moves.find(command => command.toHex === hex);
        }
        if (this.phase.validMovesOfUnitAt(game, hex).length > 0) {
            interactiveGame.selectUnit(game.unitAt(hex));
        } else if (this.phase.validMovesOfLeaderAt(game, hex).length > 0) {
            interactiveGame.selectLeader(game.leaderAt(hex));
        }
        return undefined;
    }
}

/** Click a card of the hand to play it */
export class PlayCardController {
    constructor(phase) {
        this.phase = phase;
    }

    hilightedHexes(interactiveGame) {
        return EMPTY_SET;
    }

    onClick(hex, interactiveGame) {
        return undefined;
    }

    /**
     * @param {InteractiveGame} interactiveGame
     * @returns {Card[]} the cards of the human's hand they may play now
     */
    clickableCards(interactiveGame) {
        const game = interactiveGame.toGame();
        if (game.currentSide !== game.scenario.sideSouth) return [];
        return [...game.handSouth].filter(card => card.canBePlayedInOwnTurn());
    }

    onCardClick(card, interactiveGame) {
        return this.clickableCards(interactiveGame).includes(card) ? makePlayCardCommand(card) : undefined;
    }
}

/**
 * @param {InteractiveGame} interactiveGame
 * @param {Side} defender the side that may play First Strike
 * @returns {Card[]} the First Strike card, if the human defends and holds it
 */
function firstStrikeInHand(interactiveGame, defender) {
    const game = interactiveGame.toGame();
    if (defender !== game.scenario.sideSouth) return [];
    return [...game.handSouth].filter(card => !card.canBePlayedInOwnTurn());
}

/** Click the First Strike card to play it, or the attacked unit to decline */
export class FirstStrikeController {
    /**
     * @param {FirstStrikePhase} phase
     */
    constructor(phase) {
        this.phase = phase;
    }

    hilightedHexes(interactiveGame) {
        return new Set([this.phase.defenderHex, this.phase.attackerHex]);
    }

    clickableCards(interactiveGame) {
        return firstStrikeInHand(interactiveGame, this.phase.temporarySide);
    }

    onCardClick(card, interactiveGame) {
        if (this.clickableCards(interactiveGame).includes(card)) {
            return makeFirstStrikeCommand(this.phase.defenderHex, this.phase.attackerHex);
        }
        return undefined;
    }

    onClick(hex, interactiveGame) {
        if (hex === this.phase.defenderHex) {
            return makeDeclineFirstStrikeCommand(this.phase.defenderHex, this.phase.attackerHex);
        }
        return undefined;
    }
}

/**
 * Click a hex to evade to, or the attacked unit to stay; or the First Strike card, if the
 * defender holds it, to stay and battle first
 */
export class EvasionController {
    /**
     * @param {FirstDefenderEvasionPhase} phase
     */
    constructor(phase) {
        this.phase = phase;
    }

    hilightedHexes(interactiveGame) {
        return new Set([this.phase.fromHex].concat(this.phase.toHexes));
    }

    clickableCards(interactiveGame) {
        return firstStrikeInHand(interactiveGame, this.phase.temporarySide);
    }

    onCardClick(card, interactiveGame) {
        if (this.clickableCards(interactiveGame).includes(card)) {
            return makeFirstStrikeCommand(this.phase.fromHex, this.phase.attackerHex);
        }
        return undefined;
    }

    onClick(hex, interactiveGame) {
        const phase = this.phase;
        if (hex === phase.fromHex) {
            return new FirstDefenderDoesNotEvadeCommand(phase.fromHex, phase.attackerHex);
        }
        if (phase.toHexes.includes(hex)) {
            return makeEvadeCommand(hex, phase.fromHex, phase.attackerHex);
        }
        return undefined;
    }
}
