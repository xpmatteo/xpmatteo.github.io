import { GreedyPlayer } from "./ai/greedy_player.js";
import { turnSteps } from "./ai/turn_steps.js";
import { endPhaseCommand } from "./model/commands/EndPhaseCommand.js";
import { Game } from "./model/game.js";
import { toldAt } from "./view/decorations.js";
import { redraw } from "./view/graphics.js";
import { messageLines } from "./view/messages.js";

/**
 * The lines that wait for their dice to be shown on the map, oldest first
 * @type {{text: string, at: number}[]}
 */
let waitingLines = [];

/**
 * Writes the events in the log panel, each when the map shows it (at once if the delay is 0).
 * The lines still waiting from the previous events are written before.
 * @param {(GameEvent|string)[]} events
 * @param {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} decorations those on the map
 */
export function displayEvents(events, decorations = []) {
    writeLinesUntil(Infinity);
    const now = performance.now();
    let at = 0;
    waitingLines = messageLines(events).map(({ text, event, roll }) => {
        // what is not animated, such as a unit killed, is told with the roll before it
        at = Math.max(at, delay() > 0 ? toldAt(decorations, event, roll) : 0);
        return { text, at };
    });
    writeLinesUntil(now);
    waitingLines.forEach(line => setTimeout(() => writeLinesUntil(line.at), line.at - now));
}

/** @param {number} time in milliseconds, as performance.now() */
function writeLinesUntil(time) {
    const textBox = document.getElementById("messages");
    while (waitingLines.length > 0 && waitingLines[0].at <= time) {
        textBox.innerHTML += `${waitingLines.shift().text}<br/>`;
        textBox.scrollTop = textBox.scrollHeight;
    }
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function paused() {
    return document.getElementById("pause")["checked"];
}

function delay() {
    return Number(document.getElementById("delay")["value"]);
}

/**
 * @template T
 * @param {function(): Promise<T>} think
 * @returns {Promise<T>}
 */
async function whileShowingSpinner(think) {
    const spinner = document.getElementById("ai-thinking");
    spinner.hidden = false;
    try {
        return await think();
    } finally {
        spinner.hidden = true;
    }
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
         * @type {import("./ai_evidence.js").AiDecision[]}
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
            ? await whileShowingSpinner(() => player.decideMoveAsync(this.game))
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
                // the AI thinks in the meantime.  Checked at every decision, since the human may answer
                // a question while this loop still waits after the AI's last command
                const humanActionShown = this.#humanActionShown();
                const commands = await this.decide(this.aiPlayer);
                if (commands.length === 0) {
                    console.error("AI returned no commands");
                    return;
                }
                await humanActionShown;
                await this.executeOneAtATime(commands, aiSide, graphics, this.aiPlayer);
            }
        } finally {
            this.busy = false;
        }
    }

    /**
     * Plays the commands of a decision one step at a time (see turnSteps), with a delay after each
     * @param {Command[]} commands
     * @param {Side} side
     */
    async executeOneAtATime(commands, side, graphics, player) {
        for (const step of turnSteps(this.game, side, commands)) {
            await this.doExecuteCommand(step, graphics, player);
        }
    }

    /**
     * The human's last action may still be animating, e.g. a unit that evades: wait until it ends,
     * then for the usual delay.  Without a delay, do not wait.
     */
    async #humanActionShown() {
        const left = this.game.animationMsLeft;
        if (delay() > 0 && left > 0) {
            await sleep(left + delay());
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
            displayEvents(events, this.game.decorations);
            redraw(graphics, this.game);
            // with a delay, let the player watch the attack and its dice before the next move
            const wait = delay() > 0 ? Math.max(delay(), Math.ceil(this.game.animationMsLeft)) : 0;
            await sleep(wait);
        } catch (error) {
            console.error(`Error executing ${command}`, error);
        }
    }
}
