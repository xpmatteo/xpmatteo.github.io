import { Hex } from "../lib/hexlib.js";
import { mapToString, stringify } from "../lib/to_string.js";
import { Board } from "./board.js";
import { FIRST_STRIKE_CARD } from "./cards.js";
import { Deck, THE_DECK } from "./deck.js";
import { Dice, DiceResult, ScriptedDice } from "./dice.js";
import { SideSwitchedTo } from "./events.js";
import GameStatus from "./game_status.js";
import { Graveyard } from "./graveyard.js";
import { Hand } from "./Hand.js";
import { randomShuffleArray, seededRandom } from "../lib/random.js";
import { PlayCardPhase } from "./phases/play_card_phase.js";
import { Unit } from "./units.js";

/**
 * @param {Scenario} scenario
 * @param {{roll(a: number):DiceResult[]}} dice
 * @returns {Game}
 */
export default function makeGame(scenario, dice = scenario.dice ? new ScriptedDice(scenario.dice) : new Dice()) {
    let game = new Game(scenario, dice);
    game.initialize();
    return game;
}

/**
 * A game whose dice and deck shuffles all come from the seed: replaying the same actions on a
 * game made with the same seed gives the same game.  A rule scenario's scripted dice come first.
 * @param {Scenario} scenario
 * @param {number} seed
 * @returns {Game}
 */
export function makeSeededGame(scenario, seed) {
    const dice = new Dice(seededRandom(seed));
    return makeGame(scenario, scenario.dice ? new ScriptedDice(scenario.dice, dice) : dice);
}

const DEFAULT_PHASES = [new PlayCardPhase()];

export class Game {
    board = new Board();
    phases = DEFAULT_PHASES.slice();
    currentSideRaw;
    spentUnits = [];
    movementTrails = [];
    unitStrengths = new Map();
    graveyard = new Graveyard();
    orderedUnits = [];
    /** @type {Leader[]} leaders ordered to move by themselves (or detach) this turn */
    orderedLeaders = [];
    /** @type {Leader[]} leaders that have moved this turn, alone or with their unit */
    spentLeaders = [];
    /** units that made a bonus close combat this turn: they may not battle a third time */
    bonusCloseCombatUnits = [];
    /**
     * The strengths of the units of the current (or last) combat when it was declared: a
     * warrior's full-strength bonuses hold for the whole combat in which it loses its first block
     * @type {Map<Unit, number>}
     */
    combatStartStrengths = new Map();
    /** @type {Hand} */
    handNorth;
    /** @type {Hand} */
    handSouth;
    /** The card whose order is executed this turn: for Counter Attack, the countered card */
    currentCard = null;
    /** The card taken from the hand this turn: differs from currentCard for Counter Attack */
    playedCard = null;
    /** @type {Map<Side, Card>} the currentCard of each side's last turn, for Counter Attack */
    lastCards = new Map();
    /** @type {Side|null} the side that played First Strike this turn, so it draws first */
    firstStrikeSide = null;
    turnCount = 0;
    /** how many times dice were rolled: the human may undo his actions until the next roll */
    diceRolls = 0;
    deck = THE_DECK.clone();

    /**
     * @param {Scenario} scenario
     * @param {{roll(number):DiceResult[]}} dice
     */
    constructor(scenario, dice) {
        this.scenario = scenario;
        this.dice = dice;
    }

    initialize() {
        this.currentSideRaw = this.scenario.firstSide;
        this.scenario.placeUnitsOn(this);
        if (this.scenario.hands) {
            this.#dealFixedHands(this.scenario.hands, this.scenario.talon || []);
            return;
        }
        this.deck = this.scenario.makeDeck ? this.scenario.makeDeck() : this.deck;
        this.deck.shuffle(this.#shuffle);
        this.handSouth = new Hand(this.deck.deal(this.scenario.commandSouth, this.#shuffle));
        this.handNorth = new Hand(this.deck.deal(this.scenario.commandNorth, this.#shuffle));
    }

    /**
     * A rule scenario fixes the starting hands and the first cards drawn; the rest of the deck
     * is shuffled under them.
     * @param {{north: Card[], south: Card[]}} hands
     * @param {Card[]} talon the cards drawn first, in order
     */
    #dealFixedHands(hands, talon) {
        const rest = (this.scenario.makeDeck ? this.scenario.makeDeck() : this.deck).talon();
        for (const card of [...hands.north, ...hands.south, ...talon]) {
            const index = rest.indexOf(card);
            if (index === -1) {
                throw new Error(`The deck has no card ${card.name} left for the scenario`);
            }
            rest.splice(index, 1);
        }
        this.deck = new Deck(talon.concat(this.#shuffle(rest)));
        this.handNorth = new Hand(hands.north);
        this.handSouth = new Hand(hands.south);
    }

    toString() {
        return stringify([
            this.board,
            this.phases,
            this.currentSideRaw,
            this.spentUnits,
            mapToString(this.unitStrengths),
            this.graveyard,
            this.orderedUnits,
            this.orderedLeaders,
            this.spentLeaders,
            this.bonusCloseCombatUnits,
            this.handNorth,
            this.handSouth,
        ])
    }

    get sideNorth() {
        return this.scenario.sideNorth;
    }

    describeCurrentPhase() {
        if (this.isTerminal()) {
            return `Game over. ${this.gameStatus}`;
        } else {
            return this.currentPhaseName;
        }
    }

    /**
     * @returns {Game}
     */
    toGame() {
        return this;
    }

    /** @returns {Phase} */
    get currentPhase() {
        return this.phases[0]
    }

    /** @returns {Command[]} */
    validCommands() {
        if (this.isTerminal()) return [];
        return this.currentPhase.validCommands(this);
    }

    /**
     * @param {Command} command
     * @returns {GameEvent[]}
     */
    executeCommand(command) {
        if (this.isTerminal())
            throw new Error("Cannot execute commands: game is over");
        return command.play(this);
    }

    isTerminal() {
        return this.gameStatus !== GameStatus.ONGOING;
    }

    endPhase() {
        if (this.phases.length === 1) {
            this.switchSide();
            return [new SideSwitchedTo(this.currentSide)];
        } else {
            this.phases.shift();
            this.spentUnits = [];
            return [];
        }
    }

    switchSide() {
        const side = this.currentSideRaw;
        if (this.currentCard) {
            this.lastCards.set(side, this.currentCard);
            // I Am Spartacus: the deck and the discards are reshuffled before drawing
            if (this.currentCard.reshufflesDeck) {
                this.deck.shuffle(this.#shuffle);
            }
        }
        // a defender who used First Strike draws its replacement before the active player
        if (this.firstStrikeSide) {
            this.drawCard(this.firstStrikeSide);
            this.firstStrikeSide = null;
        }
        this.drawCard(side);
        this.phases = DEFAULT_PHASES.slice();
        this.currentSideRaw = this.scenario.opposingSide(this.currentSideRaw);
        this.spentUnits = [];
        this.movementTrails = [];
        this.orderedUnits = [];
        this.orderedLeaders = [];
        this.spentLeaders = [];
        this.bonusCloseCombatUnits = [];
        this.combatStartStrengths = new Map();
        this.currentCard = null;
        this.playedCard = null;
        this.turnCount++;
    }

    /**
     * @param {Side} side
     * @returns {Card|undefined} the card whose order the side executed in its last turn
     */
    lastCardPlayedBy(side) {
        return this.lastCards.get(side);
    }

    get deadUnitsNorth() {
        return this.graveyard.unitsOf(this.scenario.sideNorth);
    }

    get deadUnitsSouth() {
        return this.graveyard.unitsOf(this.scenario.sideSouth);
    }

    killedUnitsOfSide(side) {
        return this.graveyard.unitsOf(side);
    }

    /*
        Return the paths that a unit can retreat along, given a maximum distance.
        The paths are returned as a map from distance to list of hexes that can be retreated to.
        If there is no retreat path, the set is empty
        Examples
        --------
        If the unit is at 4,4 and retreats north and can retreat 1 hex, the result is:
        { 1: [hexOf(4,3), hexOf(5,3)] }
        If it can retreat 2 hexes, the result is:
        { 1: [hexOf(4,3), hexOf(5,3)], 2: [hexOf(4,2), hexOf(5,2), hexOf(6,2)] }
     */
    retreatPaths(hex, maxDistance, side) {
        let neighborFunction;
        if (side === this.scenario.sideNorth) {
            neighborFunction = hex => hex.northernNeighbors;
        } else if (side === this.scenario.sideSouth) {
            neighborFunction = hex => hex.southernNeighbors;
        } else {
            throw new Error(`Invalid side ${side}`);
        }

        let seed = [hex];
        let result = {"0": [hex]};
        let distance = 0;
        if (!this.board.hasLeaders) {
            for (let i = 0; i < maxDistance; i++) {
                seed = this.subtractOccupiedHexes(this.subtractOffMap(Array.from(new Set(seed.flatMap(neighborFunction)))));
                result[i+1] = seed;
                if (seed.length > 0) {
                    distance++;
                }
            }
            result['maxDistance'] = distance;
            return result;
        }
        // With leaders: a lone enemy leader blocks the retreat; a lone friendly leader stops
        // it, if the unit has no attached leader (then the leader attaches to the unit).
        // leaderStops lists those hexes with the distance at which they are reached; it is
        // present only when there are leaders on the board.
        const hasLeader = this.leaderAt(hex) !== undefined;
        const leaderStops = [];
        for (let i = 0; i < maxDistance; i++) {
            const next = [];
            for (const h of this.subtractOccupiedHexes(this.subtractOffMap(Array.from(new Set(seed.flatMap(neighborFunction)))))) {
                const leader = this.leaderAt(h);
                if (!leader) {
                    next.push(h);
                } else if (leader.side === side && !hasLeader && !leaderStops.some(([stop]) => stop === h)) {
                    leaderStops.push([h, i + 1]);
                }
            }
            seed = next;
            result[i+1] = seed;
            if (seed.length > 0) {
                distance++;
            }
        }
        result['maxDistance'] = distance;
        result['leaderStops'] = leaderStops;
        return result;
    }

    evasionPaths(hex) {
        const retreatPaths = this.retreatPaths(hex, 2, this.unitAt(hex).side);
        // if the first hex a unit evades to holds a lone friendly leader, the unit stops there
        const stops = (retreatPaths.leaderStops || []).filter(([, distance]) => distance === 1).map(([h]) => h);
        if (retreatPaths[2].length > 0) {
            return retreatPaths[2].concat(stops);
        }
        return retreatPaths[1].concat(stops);
    }

    clone() {
        // the copies are AI simulations: scripted dice give them random dice instead
        const game = new Game(this.scenario, this.dice.forSimulation ? this.dice.forSimulation() : this.dice);
        game.board = this.board.clone();
        game.phases = this.phases.slice();
        game.currentSideRaw = this.currentSideRaw;
        game.spentUnits = this.spentUnits.slice();
        game.movementTrails = this.movementTrails.slice();
        game.unitStrengths = new Map(this.unitStrengths);
        game.graveyard = this.graveyard.clone();
        game.orderedUnits = this.orderedUnits.slice();
        game.orderedLeaders = this.orderedLeaders.slice();
        game.spentLeaders = this.spentLeaders.slice();
        game.bonusCloseCombatUnits = this.bonusCloseCombatUnits.slice();
        game.combatStartStrengths = new Map(this.combatStartStrengths);
        game.currentCard = this.currentCard;
        game.playedCard = this.playedCard;
        game.lastCards = new Map(this.lastCards);
        game.firstStrikeSide = this.firstStrikeSide;
        game.turnCount = this.turnCount;
        game.diceRolls = this.diceRolls;
        game.deck = this.deck.clone();
        game.handNorth = this.handNorth.clone();
        game.handSouth = this.handSouth.clone();
        return game;
    }

    /**
     * Returns a copy of this game where the information hidden from the observer is
     * randomized consistently with what the observer knows: the opponent's hand and the
     * order of the talon are re-dealt from the cards the observer cannot see.
     * The observer's hand and the discards are unchanged.
     * @param {Side} observer
     * @returns {Game}
     */
    determinize(observer) {
        const game = this.clone();
        const opponentIsNorth = observer !== this.scenario.sideNorth;
        const opponentHand = opponentIsNorth ? game.handNorth : game.handSouth;
        const unseen = randomShuffleArray([...opponentHand].concat(game.deck.talon()));
        const newOpponentHand = new Hand(unseen.slice(0, opponentHand.length));
        if (opponentIsNorth) {
            game.handNorth = newOpponentHand;
        } else {
            game.handSouth = newOpponentHand;
        }
        game.deck = new Deck(unseen.slice(opponentHand.length), game.deck.discards());
        return game;
    }

    /** Moves the unit and its attached leader, if any */
    moveUnit(hexTo, hexFrom) {
        this.board.moveUnit(hexTo, hexFrom);
        if (hexTo !== hexFrom && this.board.leaderAt(hexFrom)) {
            this.board.moveLeader(hexTo, hexFrom);
        }
    }

    get currentSide() {
        return this.currentPhase.temporarySide || this.currentSideRaw;
    }

    get currentPhaseName() {
        return `${this.currentSide.name} ${this.currentPhase}`;
    }

    isSpent(unit) {
        return this.spentUnits.includes(unit);
    }

    markUnitSpent(unit) {
        this.spentUnits.push(unit);
    }

    /**
     * @param {Unit} unit
     * @returns {boolean} true if the unit made (or is making) a bonus close combat this turn
     */
    hasMadeBonusCloseCombat(unit) {
        return this.bonusCloseCombatUnits.includes(unit);
    }

    /** @param {Unit} unit */
    markBonusCloseCombat(unit) {
        this.bonusCloseCombatUnits.push(unit);
    }

    unshiftPhase(phase) {
        this.phases.unshift(phase);
    }

    shiftPhase() {
        this.phases.shift();
    }

    // ---- delegate to dice ----

    /**
     * The deck is shuffled with the dice, so that a seeded game deals the same cards again
     * @param {Card[]} cards shuffled in place
     * @returns {Card[]}
     */
    #shuffle = cards => this.dice.shuffle ? this.dice.shuffle(cards) : randomShuffleArray(cards);

    /**
     * @param {number} diceCount
     * @returns {DiceResult[]}
     */
    roll(diceCount) {
        this.diceRolls++;
        return this.dice.roll(diceCount);
    }

    // ---- delegate to scenario ----

    get pointsToWin() {
        return this.scenario.pointsToWin;
    }

    get gameStatus() {
        return this.scenario.gameStatus(this);
    }

    opposingSide(side) {
        return this.scenario.opposingSide(side);
    }

    // ---- delegate to board ----

    foreachHex(f) {
        return this.board.foreachHex(f);
    }

    foreachUnit(f) {
        return this.board.foreachUnit(f);
    }

    foreachUnitOfSide(side, f) {
        return this.board.foreachUnit( (unit, hex) => {if (unit.side === side) f(unit, hex)});
    }

    /**
     * @param {Hex} hex
     * @returns {Unit|undefined}
     */
    unitAt(hex) {
        return this.board.unitAt(hex);
    }

    /**
     * @param {Unit} unit
     * @returns {Hex|undefined}
     */
    hexOfUnit(unit) {
        return this.board.hexOfUnit(unit);
    }

    subtractOffMap(hexes) {
        return this.board.subtractOffMap(hexes);
    }

    subtractOccupiedHexes(hexes) {
        return this.board.subtractOccupiedHexes(hexes);
    }

    subtractEnemyOccupiedHexes(hexes, mySide) {
        return this.board.subtractEnemyOccupiedHexes(hexes, mySide);
    }

    placeUnit(hex, unit) {
        this.board.placeUnit(hex, unit);
        this.unitStrengths.set(unit, unit.initialStrength);
    }

    // ---- leaders ----

    placeLeader(hex, leader) {
        this.board.placeLeader(hex, leader);
    }

    /**
     * @param {Hex} hex
     * @returns {Leader|undefined}
     */
    leaderAt(hex) {
        return this.board.leaderAt(hex);
    }

    /**
     * @param {Leader} leader
     * @returns {Hex|undefined}
     */
    hexOfLeader(leader) {
        return this.board.hexOfLeader(leader);
    }

    /** @param {function(Leader, Hex)} f */
    foreachLeader(f) {
        this.board.foreachLeader(f);
    }

    /** Moves the leader alone; the unit in hexFrom, if any, stays */
    moveLeader(hexTo, hexFrom) {
        this.board.moveLeader(hexTo, hexFrom);
    }

    /** @returns {boolean} true if there is a leader in hex together with a (friendly) unit */
    isLeaderAttached(hex) {
        return this.board.leaderAt(hex) !== undefined && this.board.unitAt(hex) !== undefined;
    }

    /** @returns {Leader|undefined} the leader attached to the unit in hex */
    attachedLeader(hex) {
        return this.board.unitAt(hex) ? this.board.leaderAt(hex) : undefined;
    }

    /** @returns {Leader|undefined} the leader alone in hex */
    loneLeaderAt(hex) {
        return this.board.unitAt(hex) ? undefined : this.board.leaderAt(hex);
    }

    /** The leader is eliminated: a victory banner for the opponent */
    killLeader(hex) {
        const leader = this.board.leaderAt(hex);
        this.board.removeLeader(hex);
        this.graveyard.buryLeader(leader);
        return leader;
    }

    /** The leader leaves the battlefield on his own side: not a victory banner */
    removeLeaderFromMap(hex) {
        this.board.removeLeader(hex);
    }

    isLeaderOrdered(leader) {
        return this.orderedLeaders.includes(leader);
    }

    orderLeader(hex) {
        const leader = this.leaderAt(hex);
        if (!leader) {
            throw new Error(`No leader at ${hex}`);
        }
        if (this.isLeaderOrdered(leader)) {
            throw new Error("Leader already ordered");
        }
        this.orderedLeaders.push(leader);
    }

    unorderLeader(hex) {
        const leader = this.leaderAt(hex);
        if (!leader || !this.isLeaderOrdered(leader)) {
            throw new Error(`No ordered leader at ${hex}`);
        }
        this.orderedLeaders = this.orderedLeaders.filter(l => l !== leader);
    }

    isLeaderSpent(leader) {
        return this.spentLeaders.includes(leader);
    }

    markLeaderSpent(leader) {
        if (!this.spentLeaders.includes(leader)) {
            this.spentLeaders.push(leader);
        }
    }

    killedLeadersOfSide(side) {
        return this.graveyard.leadersOf(side);
    }

    /** @returns {number} the victory banners the opponent of side has gained */
    bannersLostBy(side) {
        return this.graveyard.bannersLostBy(side);
    }

    unitStrength(unit) {
        if (!unit.movement) {
            throw new Error(`Not an unit ${unit}`);
        }
        if (!this.unitStrengths.has(unit)) {
            throw new Error(`No unit ${unit} in game`);
        }
        return this.unitStrengths.get(unit);
    }

    damageUnit(unit, damage) {
        this.unitStrengths.set(unit, this.unitStrengths.get(unit) - damage);
        if (this.isUnitDead(unit)) {
            this.graveyard.bury(unit);
            this.board.removeUnit(this.hexOfUnit(unit));
        }
        return damage;
    }

    /**
     * Rally restores one block, never above the unit's initial strength
     * @param {Unit} unit
     */
    rallyUnit(unit) {
        this.unitStrengths.set(unit, Math.min(unit.initialStrength, this.unitStrength(unit) + 1));
    }

    /**
     * A combat is declared: remember the strengths of the units in these hexes, which hold
     * until the next combat is declared.  Every combat must call this before rolling dice.
     * @param {...Hex} hexes the attacker's and the defender's
     */
    beginCombat(...hexes) {
        this.combatStartStrengths = new Map();
        for (const hex of hexes) {
            const unit = this.unitAt(hex);
            if (unit) {
                this.combatStartStrengths.set(unit, this.unitStrength(unit));
            }
        }
    }

    /**
     * @param {Unit} unit
     * @returns {number} the strength of the unit when the current combat was declared; its
     *   current strength if it is not in that combat
     */
    strengthAtCombatStart(unit) {
        return this.combatStartStrengths.has(unit) ? this.combatStartStrengths.get(unit) : this.unitStrength(unit);
    }

    isUnitDead(unit) {
        return this.unitStrength(unit) <= 0;
    }

    addMovementTrail(hexTo, hexFrom) {
        this.movementTrails.push(new MovementTrail(hexTo, hexFrom));
    }

    // Return the total number of strength points removed from the units of the given side.
    // It only counts the units on the board; units in graveyard are not counted
    inflictedDamage(side) {
        return this.board.unitsOfSide(side).reduce((acc, unit) => acc + this.inflictedDamageOnUnit(unit), 0);
    }

    inflictedDamageOnUnit(unit) {
        return unit.initialStrength - this.unitStrength(unit);
    }

    // Return a string that can be used to compare two states for "equivalence"
    // when evaluating chance nodes
    makeKey() {
        const result = [
            Array.from(this.unitStrengths.values()),
            this.graveyard.units,
            this.graveyard.leaders,
        ];
        return result.toString();
    }

    unitHasMoved(currentHex) {
        return this.movementTrails.some(trail => trail.to === currentHex);
    }

    unitDistanceMoved(currentHex) {
        const trail = this.movementTrails.find(trail => trail.to === currentHex);
        return trail ? trail.distance : 0;
    }

    /**
     * Two adjacent friendly units bolster morale; a lone friendly leader counts as a unit.
     * Elephants support other units, but are never supported.
     * @param {Hex} hex
     * @returns {boolean}
     */
    isSupported(hex) {
        const unit = this.unitAt(hex);
        if (!unit) {
            throw new Error(`No unit at ${hex}`);
        }
        if (unit.isElephant) {
            return false;
        }
        let supportingUnits = 0;
        let hexes = this.neighbors(hex);
        hexes.forEach(h => {
            let neighboringUnit = this.unitAt(h);
            if (neighboringUnit) {
                if (neighboringUnit.side === unit.side) supportingUnits++;
            } else {
                const leader = this.leaderAt(h);
                if (leader && leader.side === unit.side) supportingUnits++;
            }
        });
        return supportingUnits >= 2;
    }

    /**
     * In close combat, leader symbols score hits for a unit with a friendly leader attached
     * or adjacent (not for elephants)
     * @param {Unit} unit
     * @param {Hex} hex the unit's hex
     * @returns {boolean}
     */
    hasLeaderBenefitInCloseCombat(unit, hex) {
        if (!this.board.hasLeaders || !unit.benefitsFromLeaders) {
            return false;
        }
        const isFriendlyLeader = h => {
            const leader = this.leaderAt(h);
            return leader !== undefined && leader.side === unit.side;
        };
        return isFriendlyLeader(hex) || this.neighbors(hex).some(isFriendlyLeader);
    }

    /**
     * @param {Unit} unit
     * @returns {boolean}
     */
    isOrdered(unit) {
        return this.orderedUnits.includes(unit);
    }

    /**
     * @param {Hex} hex
     */
    orderUnit(hex) {
        let unit = this.unitAt(hex);
        if (!unit) {
            throw new Error(`No unit at ${hex}`);
        }
        if (this.isOrdered(unit)) {
            throw new Error("Unit already ordered");
        }
        this.orderedUnits.push(unit);
    }

    /**
     * @param {Hex} hex
     */
    unorderUnit(hex) {
        let unit = this.unitAt(hex);
        if (!unit) {
            throw new Error(`No unit at ${hex}`);
        }
        if (!this.isOrdered(unit)) {
            throw new Error("Unit is not ordered");
        }
        this.orderedUnits = this.orderedUnits.filter(u => u !== unit);
    }

    get numberOfOrderedUnits() {
        return this.orderedUnits.length;
    }

    commandSize(side) {
        if (!side) {
            side = this.currentSide;
        }
        if (side === this.scenario.sideNorth) {
            return this.scenario.commandNorth;
        } else {
            return this.scenario.commandSouth;
        }
    }

    /**
     * @param {Side} side
     * @returns {Hand}
     */
    hand(side) {
        if (!side) {
            side = this.currentSide;
        }
        if (side === this.scenario.sideNorth) {
            return this.handNorth;
        } else {
            return this.handSouth;
        }
    }

    playCard(card) {
        const resolved = card.resolvedCard(this);
        this.__removeCardFromHand(card);
        this.playedCard = card;
        this.currentCard = resolved;
        this.phases = [resolved.orderPhase(this)].concat(resolved.phases(this));
        this.phases[0].executePreliminaryOperations(this);
        return [];
    }

    /**
     * The defending side plays First Strike in the attacker's turn
     * @param {Card} card
     * @param {Side} side
     */
    playReactiveCard(card, side) {
        this.__removeCardFromHand(card, side);
        this.firstStrikeSide = side;
    }

    /**
     * @param {Side} side
     * @returns {boolean}
     */
    holdsFirstStrike(side) {
        return this.hand(side).cards.includes(FIRST_STRIKE_CARD);
    }

    undoPlayCard() {
        this.__addCardToHand(this.playedCard);
        this.currentCard = null;
        this.playedCard = null;
        this.phases = DEFAULT_PHASES.slice();
        this.orderedUnits = [];
        this.orderedLeaders = [];
        return [];
    }

    __addCardToHand(card, side) {
        if (!side) {
            side = this.currentSide;
        }
        if (side === this.scenario.sideNorth) {
            this.handNorth.add(card);
        } else {
            this.handSouth.add(card);
        }
    }

    __removeCardFromHand(card, side) {
        if (!side) {
            side = this.currentSide;
        }
        if (side === this.scenario.sideNorth) {
            this.handNorth.play(card);
        } else {
            this.handSouth.play(card);
        }
        this.deck.discard(card);
    }

    drawCard(side) {
        this.__addCardToHand(this.deck.deal(1, this.#shuffle)[0], side);
    }

    neighbors(hex) {
        return this.board.neighbors(hex);
    }
}

export class MovementTrail {
    constructor(to, from) {
        this.from = from;
        this.to = to;
    }

    toString() {
        return `MovementTrail(${this.from}, ${this.to})`;
    }

    get distance() {
        return this.from.distance(this.to);
    }
}
