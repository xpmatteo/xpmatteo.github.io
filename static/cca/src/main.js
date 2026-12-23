import { AI_SETTINGS, DEFAULT_AI, ISMCTS_TIME_LIMIT_MS } from "./config.js";
import { IsmctsPlayer } from "./ai/IsmctsPlayer.js";
import { lastAiTurn } from "./ai_evidence.js";
import { reportAiMove } from "./ai_report.js";
import { Autoplay, displayEvents } from "./autoplay.js";
import { installDebugConsole } from "./debug_console.js";
import { EVAL_CASE_KIND } from "./ai/eval_cases.js";
import { GameHistory, savedGame } from "./game_history.js";
import { loadPosition } from "./model/position.js";
import { newGameRecord, startGame } from "./game_record.js";
import getQueryParameter from "./lib/query_string.js";
import { newSeed } from "./lib/random.js";
import { endPhaseCommand } from "./model/commands/EndPhaseCommand.js";
import { DEFAULT_SCENARIO_NAME, SCENARIO_NAMES } from "./model/scenario_registry.js";
import { startReview } from "./review.js";
import { GraphicalContext } from "./view/graphical_context.js";
import { redraw } from "./view/graphics.js";
import { showHistory } from "./view/history_view.js";
import loadAllImagesThen from "./view/load_all_images.js";
import { findHexFromPixel, MAP_HEIGHT, MAP_WIDTH, resizeCanvas } from "./view/map.js";
import { isReportKey } from "./view/report_dialog.js";
import { showStartScreen } from "./view/start_screen.js";
import { showUnitHelpOnHover } from "./view/unit_help_overlay.js";

let canvas;
let graphics;
let aiPlayer;
let game;
let autoplay;
let showAiThinking = false;
/** the game as it can be replayed: see game_record.js */
let record;
/** the AI moves the human reported in this game */
let reports = [];
/** the position the game starts from, with ?position=<file>; null for the scenario's setup */
let startPosition = null;
const history = new GameHistory(window.localStorage);

// ?review=<id> steps through a past game; ?position=<file> plays from a position or an eval case
// (see model/position.js and ai/eval_cases.js); without a scenario in the URL, the page asks which
// scenario and which side to play, and lists the games played before
if (getQueryParameter("review") !== null) {
    startReview(getQueryParameter("review"), history, makeCanvas);
} else if (getQueryParameter("position") !== null) {
    startFromPosition(getQueryParameter("position"));
} else if (getQueryParameter("scenario") === null) {
    showStartScreen(document.getElementById("start-screen"));
    showHistory(document.getElementById("history"), history);
} else {
    startPlaying();
}

/**
 * @returns {{canvas: HTMLCanvasElement, graphics: GraphicalContext}} the map, on the page
 */
function makeCanvas() {
    document.getElementById("board").hidden = false;
    const canvas = document.createElement('canvas');
    canvas.width = MAP_WIDTH;
    canvas.height = MAP_HEIGHT;
    canvas.setAttribute('aria-label', 'Battle map');
    document.getElementById('map').appendChild(canvas);
    showUnitHelpOnHover(canvas, document.getElementById('unit-help'));
    return { canvas, graphics: new GraphicalContext(canvas.getContext('2d')) };
}

/**
 * Plays from a position: the AI waits, paused, until the human has looked at it
 * @param {string} url a position, or an eval case, as JSON
 */
async function startFromPosition(url) {
    let file;
    try {
        file = await (await fetch(url)).json();
        startPosition = file.kind === EVAL_CASE_KIND ? file.position : file;
        loadPosition(startPosition);
    } catch (error) {
        const screen = document.getElementById("start-screen");
        screen.replaceChildren(Object.assign(document.createElement("p"), { textContent: `Cannot open ${url}: ${error.message}` }));
        screen.hidden = false;
        return;
    }
    document.getElementById("pause")["checked"] = true;
    startPlaying({
        title: file.kind === EVAL_CASE_KIND ? `Eval case: ${file.name}` : `Position: ${url}`,
        description: [
            ...(file.description ? [file.description] : []),
            ...(file.expect ? [`Expected of the AI's turn: ${JSON.stringify(file.expect)}`] : []),
            "Untick Pause to let the side to move play its turn.",
        ],
    });
}

/**
 * @param {{title: string, description: string[]}} [overlay] what to show over the map; by default,
 *   what a rule scenario sets out to show
 */
function startPlaying(overlay = undefined) {
    document.getElementById("game-controls").hidden = false;
    ({ canvas, graphics } = makeCanvas());

    aiPlayer = new IsmctsPlayer({
        ...(AI_SETTINGS[getQueryParameter("ai")] ?? AI_SETTINGS[DEFAULT_AI]),
        timeLimitMs: ISMCTS_TIME_LIMIT_MS,
        // the search tree of every decision: turn it on in the browser console with cca.aiThinking(true)
        logfunction: message => { if (showAiThinking) console.log(message); },
    });

    reset();
    showScenarioOverlay(overlay || game.toGame().scenario);
    // in the browser console: cca.help()
    installDebugConsole(() => game, on => { showAiThinking = on; });

    // start the game only when every image has loaded: if one fails, the page shows an error instead
    loadAllImagesThen(() => {
        redraw(graphics, game);
        resizeCanvas(canvas);
        listenToUserInput();
    });
}

function reset() {
    const name = startPosition ? startPosition.scenario : getQueryParameter("scenario");
    // the human always plays South: to play the other side, the board is turned around
    record = newGameRecord({
        scenario: SCENARIO_NAMES.includes(name) ? name : DEFAULT_SCENARIO_NAME,
        side: startPosition ? startPosition.south : getQueryParameter("side"),
        position: startPosition || undefined,
        seed: newSeed(),
        ai: { player: aiPlayer.toString(), iterations: aiPlayer.args.iterations, timeLimitMs: ISMCTS_TIME_LIMIT_MS },
    });
    reports = [];
    // a rule scenario brings its own scripted dice, which roll randomly once the script runs out
    game = startGame(record, scheduleSave);
    autoplay = new Autoplay(game, aiPlayer);
}

let saveTimer = null;

/** Saves the game in the history soon: many actions in a row make a single save */
function scheduleSave() {
    if (saveTimer === null) saveTimer = setTimeout(saveNow, 300);
}

function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (game.actionCount === 0) return;
    if (!history.save(savedGame(record, game, reports))) {
        console.warn("The game is too big for the browser's storage: it is not in the history");
    }
}

/** The human thinks the AI played badly: save the AI's last turn as an evidence package */
async function reportFromGame() {
    const dialog = /** @type {HTMLDialogElement} */ (document.getElementById("report-dialog"));
    if (dialog.open) return;
    const aiSide = game.toGame().scenario.sideNorth.name;
    const decisions = lastAiTurn(autoplay.decisions, aiSide);
    const what = decisions.length > 0
        ? `The AI's last turn (turn ${decisions[0].turn}, ${aiSide}): ${decisions.length} ` +
          `decision${decisions.length === 1 ? "" : "s"}, ` +
          `from "${decisions[0].phase}".`
        : "The AI has not decided anything yet: the file holds the game as it is now.";
    const report = await reportAiMove({
        dialog, game, decisions, what,
        record: { ...record, actions: game.actions },
        atAction: decisions.length > 0 ? decisions[0].atAction : game.actionCount,
        flaggedAction: null,
        source: "game",
    });
    if (report) {
        reports.push(report);
        saveNow();
    }
}

function listenToUserInput() {
    // track mouse clicks
    canvas.addEventListener('click', function (event) {
        // the AI is about to play: this click would choose for it, e.g. where its elephant retreats
        if (autoplay.busy && game.currentSide === game.toGame().scenario.sideNorth) return;
        let hex = findHexFromPixel(canvas, event.clientX, event.clientY);
        afterHumanClick(game.onClick(hex));
    });

    // the cards are buttons: the hand under the map, the card in play at its right
    document.getElementById('board').addEventListener('click', function (event) {
        const button = event.target.closest('button[data-card]');
        if (!button) return;
        const where = button.dataset.card;
        const card = where === 'current' ? game.currentCard : game.toGame().handSouth.at(Number(where));
        if (card) afterHumanClick(game.onCardClick(card));
    });

    document.getElementById('end-phase').addEventListener('click', function (event) {
        if (!game.canEndPhase()) return;
        game.executeCommand(endPhaseCommand());
        redraw(graphics, game);
        aiPlaysIfItsTurn();
    });

    document.getElementById('undo').addEventListener('click', function () {
        if (autoplay.busy) return;
        game.undo();
        redraw(graphics, game);
    });

    document.getElementById('playout').addEventListener('click', async function (event) {
        if (game.isTerminal()) {
            reset();
        }
        await autoplay.playout(graphics);
        aiPlaysIfItsTurn();
    });

    // back to the start screen, to pick another scenario or side
    document.getElementById('new-game').addEventListener('click', function () {
        document.location.search = '';
    });

    // unticking Pause after a playout lets the AI finish its turn
    document.getElementById('pause').addEventListener('change', aiPlaysIfItsTurn);

    document.getElementById('report-ai').addEventListener('click', reportFromGame);
    document.addEventListener('keydown', event => {
        if (isReportKey(event)) {
            event.preventDefault();
            reportFromGame();
        }
    });
    window.addEventListener('pagehide', saveNow);

    // the AI may have the first move
    aiPlaysIfItsTurn();
}

function afterHumanClick(events) {
    displayEvents(events, game.decorations);
    redraw(graphics, game);
    // the human answered a question in the AI's turn (First Strike, evasion, retreat)
    aiPlaysIfItsTurn();
}

/** The AI plays on its own whenever it is its turn: there is no button to start it */
function aiPlaysIfItsTurn() {
    if (game.isTerminal() || document.getElementById('pause')['checked']) return;
    if (game.currentSide === game.toGame().scenario.sideNorth) {
        autoplay.play(graphics);
    }
}

/**
 * A rule scenario explains, over the map, what it sets out to show; a position or an eval case
 * says what it is
 * @param {{title: string, description?: string[]}} scenario
 */
function showScenarioOverlay(scenario) {
    if (!scenario.description) return;
    const overlay = document.getElementById('scenario-overlay');
    overlay.querySelector('h2').textContent = scenario.title;
    const body = overlay.querySelector('.scenario-description');
    for (const paragraph of scenario.description) {
        const p = document.createElement('p');
        p.textContent = paragraph;
        body.appendChild(p);
    }
    overlay.querySelector('button').addEventListener('click', () => overlay.hidden = true);
    overlay.hidden = false;
}
