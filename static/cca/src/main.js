import { ISMCTS_ITERATIONS, ISMCTS_TIME_LIMIT_MS } from "./config.js";
import { IsmctsPlayer } from "./ai/IsmctsPlayer.js";
import { Autoplay, displayEvents, RandomPlayer } from "./ai/autoplay.js";
import { installDebugConsole } from "./debug_console.js";
import { InteractiveGame } from "./interactive_game.js";
import getQueryParameter from "./lib/query_string.js";
import { endPhaseCommand } from "./model/commands/EndPhaseCommand.js";
import makeGame from "./model/game.js";
import { makeScenario } from "./model/scenario_registry.js";
import { GraphicalContext } from "./view/graphical_context.js";
import { redraw } from "./view/graphics.js";
import loadAllImagesThen from "./view/load_all_images.js";
import { findHexFromPixel, MAP_HEIGHT, MAP_WIDTH, resizeCanvas } from "./view/map.js";
import { showStartScreen } from "./view/start_screen.js";

let canvas;
let graphics;
let scenario;
let aiPlayer;
let game;
let autoplay;
let showAiThinking = false;

// without a scenario in the URL, the page asks which scenario and which side to play
if (getQueryParameter("scenario") === null) {
    showStartScreen(document.getElementById("start-screen"));
} else {
    startGame();
}

function startGame() {
    document.getElementById("game-controls").hidden = false;
    document.getElementById("board").hidden = false;
    canvas = document.createElement('canvas');
    canvas.width = MAP_WIDTH;
    canvas.height = MAP_HEIGHT;
    canvas.setAttribute('aria-label', 'Battle map');
    document.getElementById('map').appendChild(canvas);
    graphics = new GraphicalContext(canvas.getContext('2d'));

    // the human always plays South: to play the other side, the board is turned around
    scenario = makeScenario(getQueryParameter("scenario"), getQueryParameter("side"));
    aiPlayer = new IsmctsPlayer({
        iterations: ISMCTS_ITERATIONS,
        timeLimitMs: ISMCTS_TIME_LIMIT_MS,
        // the search tree of every decision: turn it on in the browser console with cca.aiThinking(true)
        logfunction: message => { if (showAiThinking) console.log(message); },
    });

    reset();
    showScenarioOverlay(scenario);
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
    // a rule scenario brings its own scripted dice, which roll randomly once the script runs out
    game = new InteractiveGame(makeGame(scenario));
    autoplay = new Autoplay(game, aiPlayer);
}

function listenToUserInput() {
    // track mouse clicks
    canvas.addEventListener('click', function (event) {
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

    // the AI may have the first move
    aiPlaysIfItsTurn();
}

function afterHumanClick(events) {
    displayEvents(events);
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

/** A rule scenario explains, over the map, what it sets out to show */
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
