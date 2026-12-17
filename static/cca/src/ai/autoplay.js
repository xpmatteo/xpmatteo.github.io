import { Game } from "../model/game.js";
import { MacroCommand } from "../model/commands/macro_command.js";
import { redraw } from "../view/graphics.js";
import { endPhaseCommand } from "../model/commands/EndPhaseCommand.js";
import { messageLines } from "../view/messages.js";
import { GreedyPlayer } from "./greedy_player.js";

export function displayEvents(events) {
    const textBox = document.getElementById("messages");
    messageLines(events).forEach(line => {
        textBox.innerHTML += `${line}<br/>`;
        textBox.scrollTop = textBox.scrollHeight;
    });
}

export class RandomPlayer {
    decideMove(game) {
        let commands = game.validCommands();
        if (commands.length === 0) {
            throw new Error("No valid commands");
        }
        const chosen = commands[Math.floor(Math.random() * commands.length)];
        return [chosen];
    }
}

function paused() {
    return document.getElementById("pause")["checked"];
}

function delay() {
    return Number(document.getElementById("delay")["value"]);
}

export class Autoplay {
    /**
     * @param {Game} game
     * @param aiPlayer
     */
    constructor(game, aiPlayer) {
        this.game = game;
        this.aiPlayer = aiPlayer;
        /** true while the AI is thinking or moving, so that clicks do not start a second run */
        this.busy = false;
        /**
         * Every decision of a player in this game, with what its search saw, for an evidence package
         * @type {import("../ai_evidence.js").AiDecision[]}
         */
        this.decisions = [];
    }

    /**
     * @param player
     * @returns {Promise<Command[]>}
     */
    async decide(player) {
        const game = this.game.toGame();
        const decision = {
            atAction: this.game.actionCount,
            turn: game.turnCount,
            side: game.currentSide.name,
            phase: game.describeCurrentPhase(),
            player: player.constructor.name,
        };
        const commands = player.decideMoveAsync
            ? await player.decideMoveAsync(this.game)
            : player.decideMove(this.game);
        this.decisions.push({ ...decision, chosen: commands.map(c => c.toString()), search: player.lastSearch || null });
        return commands;
    }

    /** The AI plays South against a greedy player playing North */
    async playout(graphics) {
        if (this.busy) return;
        this.busy = true;
        try {
            const game = this.game.toGame();
            const sideNorth = game.scenario.sideNorth;
            const northPlayer = new GreedyPlayer();
            const southPlayer = this.aiPlayer;
            while (!this.game.isTerminal() && !paused()) {
                const side = this.game.currentSide;
                const player = side === sideNorth ? northPlayer : southPlayer;
                const commands = await this.decide(player);
                await this.executeOneAtATime(commands, side, graphics, player);
            }
        } finally {
            this.busy = false;
        }
    }

    async play(graphics) {
        if (this.busy) return;
        this.busy = true;
        try {
            const aiSide = this.game.toGame().scenario.sideNorth;
            while (this.game.currentSide === aiSide && !this.game.isTerminal()) {
                const commands = await this.decide(this.aiPlayer);
                if (commands.length === 0) {
                    console.error("AI returned no commands");
                    return;
                }
                await this.executeOneAtATime(commands, aiSide, graphics, this.aiPlayer);
            }
        } finally {
            this.busy = false;
        }
    }

    /**
     * Plays the commands of a decision, unpacking a macro-move so that its units move one at a time,
     * with a delay after each, and stopping when the side to move changes
     * @param {Command[]} commands
     * @param {Side} side
     */
    async executeOneAtATime(commands, side, graphics, player) {
        const steps = commands.flatMap(command => command instanceof MacroCommand ? command.steps() : [command]);
        for (const step of steps) {
            if (this.game.isTerminal() || this.game.currentSide !== side) break;
            await this.doExecuteCommand(step, graphics, player);
        }
    }

    async doExecuteCommand(command, graphics, player) {
        try {
            const side = this.game.currentSide;
            const description = command.describe(this.game.toGame());
            const events = this.game.executeCommand(command, player.constructor.name);
            if (command !== endPhaseCommand()) {
                displayEvents([`AI (${side.name}) ${description}`]);
            }
            displayEvents(events);
            redraw(graphics, this.game);
            // with a delay, let the player watch the attack and its dice before the next move
            const wait = delay() > 0 ? Math.max(delay(), this.game.animationMsLeft) : 0;
            await new Promise(resolve => setTimeout(resolve, wait));
        } catch (error) {
            console.error(`Error executing ${command}`, error);
        }
    }
}
