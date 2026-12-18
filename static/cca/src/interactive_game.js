import { GameLog, snapshotBefore } from "./game_log.js";
import { Hex } from "./lib/hexlib.js";
import { endPhaseCommand } from "./model/commands/EndPhaseCommand.js";
import { makeMoveCommand } from "./model/commands/move_command.js";
import { Game } from "./model/game.js";
import { controllerFor } from "./view/controllers/index.js";
import { addDecoration, animationsEndAt } from "./view/decorations.js";

/**
 * One action in a game, as game_record.js replays it: a click of the human on a hex or a card,
 * a command by anyone (by its key), or the human's undo.
 * @typedef {{hex: string}|{card: string}|{command: string, who: string}|{undo: true}} GameAction
 */

/*
    Decorator for Game that adds interactive features.
*/
export class InteractiveGame {
    #game;
    #selectedUnit = undefined;
    /** a leader selected to move by himself; never selected together with a unit */
    #selectedLeader = undefined;
    /** @type {(GameEvent|AttackDecoration|MutualDamageDecoration)[]} */
    #decorations = [];
    /** @type {GameLog} */
    #log;
    /**
     * The games before each action of the human, newest last, with the words for the action.
     * A roll of the dice, or the AI taking over, makes every action so far final.
     * @type {{label: string, game: Game}[]}
     */
    #undoStack = [];
    /**
     * Every action of either player, in order, in a form that can be replayed: see game_record.js
     * @type {GameAction[]}
     */
    #actions = [];
    /** @type {(action: GameAction) => void} */
    #onAction;

    /**
     * @param {Game} game
     * @param {GameLog} log records the clicks and commands of this game
     * @param {(action: GameAction) => void} onAction called after each action, e.g. to save the game
     */
    constructor(game, log = new GameLog(), onAction = () => {}) {
        this.#game = game;
        this.#log = log;
        this.#onAction = onAction;
    }

    /** @returns {GameLog} */
    get log() {
        return this.#log;
    }

    /** @returns {GameAction[]} a copy of the actions so far, oldest first */
    get actions() {
        return this.#actions.slice();
    }

    /** @returns {number} how many actions so far */
    get actionCount() {
        return this.#actions.length;
    }

    /** @param {GameAction} action */
    #recordAction(action) {
        this.#actions.push(action);
        this.#onAction(action);
    }

    /**
     * @returns {Game}
     */
    toGame() {
        return this.#game;
    }

    /**
     * @param {Hex} hex
     * @returns {GameEvent[]}
     */
    onClick(hex) {
        return this.#onHumanClick({ hex: `${hex.q},${hex.r}` }, { hex: `${hex.q},${hex.r}` },
            controller => controller.onClick(hex, this));
    }

    /**
     * @param {Card} card a card of the human's hand, or the card just played
     * @returns {GameEvent[]}
     */
    onCardClick(card) {
        return this.#onHumanClick({ card: card.name }, { card: card.name },
            controller => controller.onCardClick ? controller.onCardClick(card, this) : undefined);
    }

    /** @returns {Card[]} the cards that do something when clicked now */
    get clickableCards() {
        if (this.#game.isTerminal() || !this.#game.currentPhase) return [];
        const controller = controllerFor(this.#game.currentPhase);
        return controller.clickableCards ? controller.clickableCards(this) : [];
    }

    /**
     * @param {{hex?: string, card?: string}} where what the human clicked, for the log
     * @param {GameAction} action the click, for a replay
     * @param {(controller: Controller) => Command|undefined} click
     * @returns {GameEvent[]}
     */
    #onHumanClick(where, action, click) {
        if (this.#game.isTerminal())
            return [];
        const before = snapshotBefore(this.#game);
        const undoPoint = this.#undoPoint();
        const command = click(controllerFor(this.#game.currentPhase));
        // the order controllers change the orders without a command
        const label = command ? imperative(command.describe(this.#game)) : describeOrderChange(undoPoint.game, this.#game);
        const events = command ? this.#execute(command) : [];
        this.#rememberUndo(undoPoint, label);
        this.#log.record({
            kind: "click",
            who: "human",
            ...where,
            command: command && command.toString(),
            events: events.map(e => e.toString()),
        }, this.#game, before);
        this.#recordAction(action);
        return events;
    }

    /**
     * @returns {Set<Hex>}
     */
    get hilightedHexes() {
        if (this.#game.currentPhase)
            return controllerFor(this.#game.currentPhase).hilightedHexes(this);
        else {
            console.log(' *** no current phase');
            return new Set();
        }
    }

    selectedHex() {
        return this.#game.hexOfUnit(this.selectedUnit());
    }

    selectedUnit() {
        return this.#selectedUnit || this.implicitSelectedUnit();
    }

    implicitSelectedUnit() {
        if (this.currentPhaseName && this.currentPhaseName.includes('retreat')) {
            return this.#game.unitAt(this.validCommands()[0].fromHex);
        }
        return undefined;
    }

    selectUnit(unit) {
        this.#selectedUnit = unit;
        this.#selectedLeader = undefined;
    }

    selectedLeader() {
        return this.#selectedLeader;
    }

    selectLeader(leader) {
        this.#selectedLeader = leader;
        this.#selectedUnit = undefined;
    }

    selectedLeaderHex() {
        return this.#selectedLeader && this.#game.hexOfLeader(this.#selectedLeader);
    }

    get currentSide() {
        return this.#game.currentSide;
    }

    get movementTrails() {
        return this.#game.movementTrails;
    }

    // --- delegate to game ---

    unitStrength(unit) {
        return this.#game.unitStrength(unit);
    }

    unshiftPhase(phase) {
        this.#game.unshiftPhase(phase);
    }

    opposingSide(side) {
        return this.#game.opposingSide(side);
    }

    get pointsToWin() {
        return this.#game.pointsToWin;
    }

    killedUnitsOfSide(side) {
        return this.#game.killedUnitsOfSide(side);
    }

    get deadUnitsNorth() {
        return this.#game.deadUnitsNorth;
    }

    get deadUnitsSouth() {
        return this.#game.deadUnitsSouth;
    }

    markUnitSpent(unit) {
        this.#game.markUnitSpent(unit);
    }

    isSpent(unit) {
        return this.#game.isSpent(unit);
    }

    validCommands() {
        return this.#game.validCommands();
    }

    /**
     * Sub-phases such as advance after combat or retreat have their own way to finish:
     * ending them with End phase would also forget which units already battled.
     * @returns {boolean} true if End phase is a legal command now
     */
    canEndPhase() {
        return !this.isTerminal() && this.validCommands().includes(endPhaseCommand());
    }

    get currentPhaseName() {
        return this.#game.currentPhaseName;
    }

    foreachUnit(f) {
        this.#game.foreachUnit(f);
    }

    foreachHex(f) {
        this.#game.foreachHex(f);
    }

    unitAt(hex) {
        return this.#game.unitAt(hex);
    }

    get units() {
        return this.#game.units;
    }

    placeUnit(hex, unit) {
        this.#game.placeUnit(hex, unit);
    }

    get gameStatus() {
        return this.#game.gameStatus;
    }

    /**
     * @param {Command} command
     * @param {string} who who decided it, for the log: "human" or the name of the AI player
     * @returns {GameEvent[]}
     */
    executeCommand(command, who = "human") {
        const before = snapshotBefore(this.#game);
        const undoPoint = this.#undoPoint();
        const label = imperative(command.describe(this.#game));
        const events = this.#execute(command);
        if (who === "human") {
            this.#rememberUndo(undoPoint, label);
        } else {
            this.#undoStack = [];
        }
        this.#log.record({
            kind: "command",
            who,
            command: command.toString(),
            events: events.map(e => e.toString()),
        }, this.#game, before);
        this.#recordAction({ command: command.key(), who });
        return events;
    }

    /** @returns {string|undefined} the words on the undo button, e.g. "Undo play Out Flanked" */
    get undoLabel() {
        const last = this.#undoStack.at(-1);
        return last && `Undo ${last.label}`;
    }

    /** Puts the game back as it was before the last action of the human */
    undo() {
        const last = this.#undoStack.pop();
        if (!last) return;
        const before = snapshotBefore(this.#game);
        this.#game = last.game;
        this.deselectUnit();
        this.#log.record({ kind: "command", who: "human", command: `Undo ${last.label}`, events: [] }, this.#game, before);
        this.#recordAction({ undo: true });
    }

    #undoPoint() {
        const game = this.#game.clone();
        // the copy keeps the real dice: clone() gives random dice to the copies the AI plays with
        game.dice = this.#game.dice;
        return { game, diceRolls: this.#game.diceRolls };
    }

    /**
     * @param {{game: Game, diceRolls: number}} undoPoint the game before the action
     * @param {string|undefined} label the action, or undefined if nothing changed
     */
    #rememberUndo(undoPoint, label) {
        const final = this.#game.diceRolls !== undoPoint.diceRolls
            || this.#game.isTerminal()
            || this.#game.currentSide !== this.#game.scenario.sideSouth;
        if (final) {
            this.#undoStack = [];
        } else if (label) {
            this.#undoStack.push({ label, game: undoPoint.game });
        }
    }

    #execute(command) {
        const events = this.#game.executeCommand(command);
        // the selected unit may not act, or even be alive, the next time the human selects
        this.deselectUnit();
        this.visualizeEvents(events);
        return events;
    }

    visualizeEvents(events) {
        const now = performance.now();
        events.forEach(event => addDecoration(this.#decorations, event, now));
        return events;
    }

    /** @returns {number} the milliseconds until the attacks on the map are done animating */
    get animationMsLeft() {
        return Math.max(0, animationsEndAt(this.#decorations) - performance.now());
    }

    moveUnit(hex, fromHex) {
        this.#game.executeCommand(makeMoveCommand(hex, fromHex));
    }

    isTerminal() {
        return this.#game.isTerminal();
    }

    subtractOffMap(hexes) {
        return this.#game.subtractOffMap(hexes);
    }

    subtractOccupiedHexes(hexes) {
        return this.#game.subtractOccupiedHexes(hexes);
    }

    endPhase() {
        console.log('END PHASE');
        this.deselectUnit();
        return this.#game.endPhase();
    }

    deselectUnit() {
        this.#selectedUnit = undefined;
        this.#selectedLeader = undefined;
    }

    clone() {
        return new InteractiveGame(this.#game.clone());
    }

    makeKey() {
        return this.#game.makeKey();
    }

    get currentSideRaw() {
        return this.#game.currentSideRaw;
    }

    isOrdered(unit) {
        return this.#game.isOrdered(unit);
    }

    orderUnit(hex) {
        this.#game.orderUnit(hex);
    }

    unorderUnit(hex) {
        this.#game.unorderUnit(hex);
    }

    get numberOfOrderedUnits() {
        return this.#game.numberOfOrderedUnits;
    }

    get sideSouth() {
        return this.#game.scenario.sideSouth;
    }

    get handSouth() {
        return this.#game.handSouth;
    }

    commandSize(side) {
        return this.#game.commandSize(side);
    }

    hand(side) {
        return this.#game.hand(side);
    }

    playCard(card) {
        return this.#game.playCard(card);
    }

    get currentPhase() {
        return this.#game.currentPhase;
    }

    get currentCard() {
        return this.#game.currentCard;
    }

    undoPlayCard() {
        return this.#game.undoPlayCard();
    }

    get decorations() {
        return this.#decorations;
    }

    hexOfUnit(unit) {
        return this.#game.hexOfUnit(unit);
    }

    // --- leaders ---

    placeLeader(hex, leader) {
        this.#game.placeLeader(hex, leader);
    }

    leaderAt(hex) {
        return this.#game.leaderAt(hex);
    }

    hexOfLeader(leader) {
        return this.#game.hexOfLeader(leader);
    }

    foreachLeader(f) {
        this.#game.foreachLeader(f);
    }

    isLeaderOrdered(leader) {
        return this.#game.isLeaderOrdered(leader);
    }

    orderLeader(hex) {
        this.#game.orderLeader(hex);
    }

    unorderLeader(hex) {
        this.#game.unorderLeader(hex);
    }

    get deadLeadersNorth() {
        return this.#game.killedLeadersOfSide(this.#game.scenario.sideNorth);
    }

    get deadLeadersSouth() {
        return this.#game.killedLeadersOfSide(this.#game.scenario.sideSouth);
    }
}

/**
 * "plays Out Flanked" becomes "play Out Flanked"; "End phase" stays as it is
 * @param {string} description
 * @returns {string}
 */
export function imperative(description) {
    return description.replace(/^([a-z]+)s\b/, "$1");
}

/**
 * The words for a click in an order phase, which changes the game without a command
 * @param {Game} before
 * @param {Game} after
 * @returns {string|undefined} undefined if the click changed nothing
 */
function describeOrderChange(before, after) {
    if (before.playedCard && !after.playedCard) {
        return `take back ${before.playedCard.name}`;
    }
    const leaderHex = game => (game.currentCard && game.currentCard.designatedLeaderHex) || null;
    if (leaderHex(after) && !leaderHex(before)) {
        return `choose the leader at ${leaderHex(after)}`;
    }
    if (leaderHex(before) && !leaderHex(after)) {
        return `drop the leader at ${leaderHex(before)}`;
    }
    const added = (list, other) => list.filter(x => !other.includes(x));
    const unitAt = (game, unit) => `${unit} at ${game.hexOfUnit(unit)}`;
    const leaderAt = (game, leader) => `leader at ${game.hexOfLeader(leader)}`;
    const changes = [
        ...added(after.orderedUnits, before.orderedUnits).map(u => `order ${unitAt(after, u)}`),
        ...added(after.orderedLeaders, before.orderedLeaders).map(l => `order ${leaderAt(after, l)}`),
        ...added(before.orderedUnits, after.orderedUnits).map(u => `unorder ${unitAt(after, u)}`),
        ...added(before.orderedLeaders, after.orderedLeaders).map(l => `unorder ${leaderAt(after, l)}`),
    ];
    return changes.length > 0 ? changes.join(", ") : undefined;
}
