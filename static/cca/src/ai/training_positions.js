import { loadPosition, POSITION_FORMAT, POSITION_KIND, savePieces } from "../model/position.js";

/*
 * The positions that the learned evaluation is trained on: the board at any moment of a game, also
 * in the middle of a turn, since the search scores those too.  Unlike a position of the golden set
 * (src/model/position.js), it does not hold the cards or the phase: the game rebuilt from it is
 * good for scoring, not for playing on.  It is kept small, because we save tens of thousands.
 *
 * {
 *   "scenario": "akragas", "south": "Syracusan",
 *   "turn": 7, "toMove": "Carthaginian",      whose turn it is, even while the other side reacts
 *   "units": {"Carthaginian": ["3,4 MediumInfantry 3", ...], "Syracusan": [...]},
 *   "leaders": {"Carthaginian": ["3,4"], "Syracusan": [...]},
 *   "lost": {"Carthaginian": ["LightInfantry", "Leader"], "Syracusan": []}
 * }
 */

const LEADER = "Leader";

/**
 * @param {Game} game not over
 * @param {string} scenarioName the name of the scenario in the URL, e.g. "akragas"
 * @returns {Object} the board as JSON
 */
export function saveTrainingPosition(game, scenarioName) {
    const { units, leaders, graveyard } = savePieces(game);
    const sides = [game.scenario.sideNorth, game.scenario.sideSouth].map(side => side.name);
    const perSide = f => Object.fromEntries(sides.map(side => [side, f(side)]));
    return {
        scenario: scenarioName,
        south: game.scenario.sideSouth.name,
        turn: game.turnCount,
        toMove: game.currentSideRaw.name,
        units: perSide(side => units.filter(u => u.side === side).map(u => `${u.hex} ${u.type} ${u.strength}`)),
        leaders: perSide(side => leaders.filter(l => l.side === side).map(l => l.hex)),
        lost: perSide(side => [...graveyard[side].units, ...Array(graveyard[side].leaders).fill(LEADER)]),
    };
}

/**
 * @param {Object} saved see the top of this file
 * @returns {Game} a game with the same board, banners and side to move, at the start of the turn and
 *   with no cards: for scoring only
 */
export function loadTrainingPosition(saved) {
    return loadPosition({
        kind: POSITION_KIND,
        format: POSITION_FORMAT,
        scenario: saved.scenario,
        south: saved.south,
        turn: saved.turn,
        toMove: saved.toMove,
        units: Object.entries(saved.units).flatMap(([side, units]) => units.map(text => {
            const [hex, type, strength] = text.split(" ");
            return { hex, side, type, strength: Number(strength) };
        })),
        leaders: Object.entries(saved.leaders).flatMap(([side, hexes]) => hexes.map(hex => ({ hex, side }))),
        graveyard: Object.fromEntries(Object.entries(saved.lost).map(([side, lost]) => [side, {
            units: lost.filter(type => type !== LEADER),
            leaders: lost.filter(type => type === LEADER).length,
        }])),
        hands: {},
    });
}
