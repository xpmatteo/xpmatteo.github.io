import { hexOf } from "../lib/hexlib.js";
import { Dice } from "./dice.js";
import { Game } from "./game.js";
import { Hand } from "./Hand.js";
import { THE_DECK, Deck } from "./deck.js";
import { Leader } from "./leaders.js";
import { PlayCardPhase } from "./phases/play_card_phase.js";
import { makeScenario } from "./scenario_registry.js";
import * as units from "./units.js";

/*
 * A position: the game at the start of a side's turn, before it plays a card, as plain JSON that
 * a person or an agent can read and edit.  The golden set of AI positions (evals/ai/) is made of
 * these.  At the start of a turn nothing is ordered, moved or in combat, so the units, leaders,
 * hands, discards, graveyard and the last card of each side say everything; the talon is the rest
 * of the deck, in random order.
 *
 * {
 *   "kind": "auto-cca position", "format": 1,
 *   "scenario": "akragas",            the scenario: sides, banners to win, command, deck
 *   "south": "Syracusan",              the side at the bottom of the map
 *   "turn": 7, "toMove": "Carthaginian",
 *   "units": [{"hex": "3,4", "side": "Carthaginian", "type": "MediumInfantry", "strength": 3}],
 *   "leaders": [{"hex": "3,4", "side": "Carthaginian"}],
 *   "hands": {"Carthaginian": ["Line Command", ...], "Syracusan": [...]},
 *   "discards": ["Order Light Troops", ...],
 *   "graveyard": {"Carthaginian": {"units": ["LightInfantry"], "leaders": 0}, "Syracusan": {...}},
 *   "lastCards": {"Syracusan": {"card": "Leadership Any Section", "leaderHex": "4,7"}}
 * }
 *
 * Hexes are those printed on the map.  Unit types are the class names in units.js.
 */

export const POSITION_KIND = "auto-cca position";
export const POSITION_FORMAT = 1;

const UNIT_TYPES = new Map(Object.values(units)
    .filter(type => typeof type === "function" && type.prototype instanceof units.Unit)
    .map(type => [type.name, type]));

const CARDS = new Map(THE_DECK.talon().map(card => [card.name, card]));

const hexName = hex => `${hex.q},${hex.r}`;

function parseHex(text) {
    const [q, r] = text.split(",").map(Number);
    if (!Number.isInteger(q) || !Number.isInteger(r)) throw new Error(`Not a hex: ${text}`);
    return hexOf(q, r);
}

function cardNamed(name) {
    const card = CARDS.get(name);
    if (!card) throw new Error(`No card named ${name}`);
    return card;
}

/**
 * @param {Game} game
 * @returns {boolean} true if the side to move has not played its card yet
 */
export function isTurnStart(game) {
    return !game.isTerminal() && game.phases.length === 1 && game.currentPhase instanceof PlayCardPhase
        && game.currentSide === game.currentSideRaw;
}

/**
 * The pieces on the board and in the graveyard, at any moment of the game
 * @param {Game} game
 * @returns {{units: Object[], leaders: Object[], graveyard: Object}} these fields of a position
 */
export function savePieces(game) {
    const sides = [game.scenario.sideNorth, game.scenario.sideSouth];
    const unitList = [];
    game.foreachUnit((unit, hex) => unitList.push({
        hex: hexName(hex), side: unit.side.name, type: unit.constructor.name, strength: game.unitStrength(unit),
    }));
    const leaderList = [];
    game.foreachLeader((leader, hex) => leaderList.push({ hex: hexName(hex), side: leader.side.name }));
    return {
        units: unitList,
        leaders: leaderList,
        graveyard: Object.fromEntries(sides.map(side => [side.name, {
            units: game.killedUnitsOfSide(side).map(u => u.constructor.name),
            leaders: game.killedLeadersOfSide(side).length,
        }])),
    };
}

/**
 * @param {Game} game at the start of a turn (see isTurnStart)
 * @param {string} scenarioName the name of the scenario in the URL, e.g. "akragas"
 * @returns {Object} the position as JSON
 */
export function savePosition(game, scenarioName) {
    if (!isTurnStart(game)) {
        throw new Error(`A position is saved at the start of a turn, not in ${game.describeCurrentPhase()}`);
    }
    const sides = [game.scenario.sideNorth, game.scenario.sideSouth];
    const lastCards = {};
    for (const side of sides) {
        const card = game.lastCardPlayedBy(side);
        if (!card) continue;
        lastCards[side.name] = card.designatedLeaderHex
            ? { card: card.name, leaderHex: hexName(card.designatedLeaderHex) }
            : { card: card.name };
    }
    return {
        kind: POSITION_KIND,
        format: POSITION_FORMAT,
        scenario: scenarioName,
        south: game.scenario.sideSouth.name,
        turn: game.turnCount,
        toMove: game.currentSide.name,
        ...savePieces(game),
        hands: Object.fromEntries(sides.map(side => [side.name, [...game.hand(side)].map(c => c.name)])),
        discards: game.deck.discards().map(c => c.name),
        lastCards,
    };
}

/**
 * @param {Object} position see the top of this file
 * @param {{roll(number): DiceResult[], shuffle?(array): Array}} dice
 * @returns {Game} the game at the position, with the talon shuffled by the dice
 * @throws {Error} if the position is not valid
 */
export function loadPosition(position, dice = new Dice()) {
    if (position.kind !== POSITION_KIND) throw new Error(`Not a position: kind is ${position.kind}`);
    const scenario = makeScenario(position.scenario, position.south);
    if (scenario.sideSouth.name !== position.south) {
        throw new Error(`${position.south} cannot play South in ${position.scenario}`);
    }
    const sides = new Map([scenario.sideNorth, scenario.sideSouth].map(side => [side.name, side]));
    const sideNamed = name => {
        if (!sides.has(name)) throw new Error(`No side ${name} in ${position.scenario}`);
        return sides.get(name);
    };

    const game = new Game(scenario, dice);
    game.currentSideRaw = sideNamed(position.toMove);
    game.turnCount = position.turn;
    for (const u of position.units) {
        const type = UNIT_TYPES.get(u.type);
        if (!type) throw new Error(`No unit type ${u.type}; the types are ${[...UNIT_TYPES.keys()].join(", ")}`);
        const unit = new type(sideNamed(u.side));
        const hex = parseHex(u.hex);
        if (game.unitAt(hex)) throw new Error(`Two units on ${u.hex}`);
        game.placeUnit(hex, unit);
        if (!(u.strength >= 1 && u.strength <= unit.initialStrength)) {
            throw new Error(`Strength ${u.strength} of ${u.type} on ${u.hex} is not in 1..${unit.initialStrength}`);
        }
        game.unitStrengths.set(unit, u.strength);
    }
    for (const l of position.leaders) {
        game.placeLeader(parseHex(l.hex), new Leader(sideNamed(l.side)));
    }
    for (const [name, lost] of Object.entries(position.graveyard || {})) {
        const side = sideNamed(name);
        for (const type of lost.units) {
            if (!UNIT_TYPES.has(type)) throw new Error(`No unit type ${type}`);
            game.graveyard.bury(new (UNIT_TYPES.get(type))(side));
        }
        for (let i = 0; i < lost.leaders; i++) game.graveyard.buryLeader(new Leader(side));
    }

    // the talon is what the hands and the discards leave of the deck
    const talon = (scenario.makeDeck ? scenario.makeDeck() : THE_DECK).talon();
    const take = name => {
        const index = talon.findIndex(card => card.name === name);
        if (index === -1) throw new Error(`The deck has no ${name} left for the position`);
        return talon.splice(index, 1)[0];
    };
    game.handNorth = new Hand((position.hands[scenario.sideNorth.name] || []).map(take));
    game.handSouth = new Hand((position.hands[scenario.sideSouth.name] || []).map(take));
    const discards = (position.discards || []).map(take);
    game.deck = new Deck(dice.shuffle ? dice.shuffle(talon) : talon, discards);

    for (const [name, last] of Object.entries(position.lastCards || {})) {
        const card = cardNamed(last.card);
        game.lastCards.set(sideNamed(name), last.leaderHex ? card.withLeader(parseHex(last.leaderHex), game) : card);
    }
    if (game.isTerminal()) throw new Error("The game is over in this position");
    return game;
}
