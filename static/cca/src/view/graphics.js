import { hex_to_pixel, hexOf, Point } from "../lib/hexlib.js";
import { romanNumeral } from "../lib/roman_numerals.js";
import { Game } from "../model/game.js";
import { animationsEndAt, drawDecoration, evasionInProgress, isDrawnUnderUnits, visibleDecorations } from "./decorations.js";
import { GraphicalContext } from "./graphical_context.js";
import { renderCards } from "./cards_view.js";
import { drawExpectedDice } from "./expected_dice.js";
import { layout, MAP_HEIGHT, MAP_WIDTH } from "./map.js";
import { drawTerrain } from "./terrain.js";
import { pieceImageUrl } from "./piece_images.js";
import { orderedPiecesLine } from "./messages.js";
import { updateUnitHelp } from "./unit_help_overlay.js";

/** a golden frame, for the marker that the rules put next to a special unit */
const SPECIAL_UNIT_COLOR = '#ffc400';

export function drawUnit(graphics, pixelCoordinate, unit, unitStrength, isSelected, isOrdered) {
    function displayStrength() {
        if (unitStrength <= 0) return 'X';
        return unitStrength.toString();
    }

    if (isOrdered) {
        graphics.drawEllipse(pixelCoordinate.add(new Point(0, 25)), 65, 30, '#777777');
    }

    const size = graphics.drawImageCentered(pieceImageUrl(unit), pixelCoordinate);

    const pixelTopLeft = pixelCoordinate.add(new Point(-size.x / 2, -size.y / 2));
    if (unit.isSpecial) {
        graphics.drawRect(pixelTopLeft, size.x, size.y, 5, SPECIAL_UNIT_COLOR);
    }

    const pixelStrength = pixelCoordinate.add(new Point(size.x / 2 - 16, size.y / 2 - 16));
    graphics.writeTextInCircle(displayStrength(), pixelStrength, 14, "bold 18pt Arial");

    const pixelAcronym = pixelCoordinate.add(new Point(- size.x / 2 + 6, - size.y / 2 + 32));
    graphics.writeText(unit.acronym, pixelAcronym, "14pt Arial", "black");

    if (isSelected) {
        graphics.drawRect(pixelTopLeft, size.x, size.y, 5, 'red');
    }
}

/**
 * A leader alone in a hex is drawn in the middle of it; an attached leader overlaps the lower
 * left corner of his unit, as in the Vassal module, clear of the strength number on the right.
 */
export function drawLeader(graphics, pixelCoordinate, leader, isAttached, isSelected, isOrdered) {
    const center = isAttached ? pixelCoordinate.add(new Point(-30, 30)) : pixelCoordinate;
    const size = graphics.drawImageCentered(pieceImageUrl(leader), center);
    const topLeft = center.add(new Point(-size.x / 2, -size.y / 2));
    if (isSelected) {
        graphics.drawRect(topLeft, size.x, size.y, 4, 'red');
    } else if (isOrdered) {
        graphics.drawRect(topLeft, size.x, size.y, 4, '#777777');
    }
}

function drawMovementTrails(graphics, layout, game) {
    game.movementTrails.forEach(trail => {
        drawMovementTrail(graphics, layout, trail.from, trail.to);
    });
}

function drawMovementTrail(graphics, layout, hexFrom, hexTo) {
    const TRAIL_COLOR = 'darkgray';
    let pixelFrom = hex_to_pixel(layout, hexFrom);
    let pixelTo = hex_to_pixel(layout, hexTo);

    graphics.drawCircle(pixelFrom, 10, TRAIL_COLOR);

    // draw thick gray line from hexFrom to hexTo
    graphics.drawLine(pixelFrom, pixelTo, 10, TRAIL_COLOR);
}

function enableButtons(game) {
    let endPhaseButton = document.getElementById("end-phase");
    endPhaseButton["disabled"] = !game.canEndPhase();
    // the button names the action it undoes
    const undoButton = document.getElementById("undo");
    undoButton["disabled"] = !game.undoLabel;
    undoButton.textContent = game.undoLabel || "Undo";
}

/**
 * @param {Game} game
 */
function updateInfoMessage(game) {
    let info = document.getElementById("info");
    info.innerHTML = game.describeCurrentPhase();
    const ordered = document.getElementById("ordered");
    ordered.textContent = orderedPiecesLine(game) || "\u00a0";
    ordered.title = ordered.textContent;
}

function drawCoordinates(graphics, hex) {
    let pixelCoordinate = hex_to_pixel(layout, hex).add(new Point(-12, -50));
    const text = `${hex.q}, ${hex.r}`;
    graphics.writeText(text, pixelCoordinate);
}


function drawGraveyardHex(graphics, game, index, hex, unit) {
    const pixel = hex_to_pixel(layout, hex);
    graphics.drawCircle(pixel, layout.size.x * 0.7, 'darkgray');
    graphics.writeCenteredText(romanNumeral(index + 1), pixel.add(new Point(0, 10)), "30pt Times", "white");
    if (unit && unit.isLeader) {
        drawLeader(graphics, pixel, unit, false, false, false);
    } else if (unit) {
        drawUnit(graphics, pixel, unit, 0, false);
    }
}

function drawGraveyardHexSouth(graphics, game, index, unit) {
    const hex = hexOf(-4 + index, 9)
    drawGraveyardHex(graphics, game, index, hex, unit);
}

function drawGraveyardHexNorth(graphics, game, index, unit) {
    const hex = hexOf(12 - index, -1)
    drawGraveyardHex(graphics, game, index, hex, unit);
}

function drawGraveyard(graphics, game, evasion, now) {
    const graveyardSize = game.pointsToWin;
    // killed leaders are victory banners too
    const isShown = piece => !evasion || !evasion.hidesDeathOf(piece, now);
    const deadNorth = game.deadUnitsNorth.concat(game.deadLeadersNorth).filter(isShown);
    const deadSouth = game.deadUnitsSouth.concat(game.deadLeadersSouth).filter(isShown);
    for (let i = 0; i < graveyardSize; i++) {
        drawGraveyardHexSouth(graphics, game, i, deadNorth[i]);
        drawGraveyardHexNorth(graphics, game, i, deadSouth[i]);
    }
}

function drawDecorationsOnTopOfUnits(graphics, game, now) {
    visibleDecorations(game.decorations, now).forEach(decoration => {
        if (!isDrawnUnderUnits(decoration))
            drawDecoration(graphics, game, decoration, now);
    });
}

function drawDecorationsUnderUnits(graphics, game, now) {
    visibleDecorations(game.decorations, now).forEach(decoration => {
        if (isDrawnUnderUnits(decoration))
            drawDecoration(graphics, game, decoration, now);
    });
}

/** true while a redraw is already asked for the next frame, so that there is one animation loop */
let animationFrameRequested = false;
/** @type {InteractiveGame} the game on the page: the review shows another one at each step */
let gameShown;

/**
 * While an attack is being animated, draw the page again at the next frame
 * @param {GraphicalContext} graphics
 * @param {InteractiveGame} game
 * @param {number} now
 */
function keepAnimating(graphics, game, now) {
    if (animationFrameRequested || now >= animationsEndAt(game.decorations)) return;
    animationFrameRequested = true;
    requestAnimationFrame(() => {
        animationFrameRequested = false;
        redraw(graphics, gameShown);
    });
}

/**
 * @param {GraphicalContext} graphics
 * @param {InteractiveGame} game
 */
export function redraw(graphics, game) {
    gameShown = game;
    const now = performance.now();
    drawBoard(graphics, game, now);
    updateInfoMessage(game.toGame());
    renderCards(game, document.getElementById("hand"), document.getElementById("current-card"));
    enableButtons(game);
    updateUnitHelp(game);
    keepAnimating(graphics, game, now);
}

/**
 * The map with its units, leaders, graveyard and the decorations of recent attacks
 * @param {GraphicalContext} graphics
 * @param {InteractiveGame} game
 * @param {number} now the time of the animations
 */
export function drawBoard(graphics, game, now) {
    graphics.drawImage('images/cca_map_hq.jpg', new Point(0, 0));
    drawTerrain(graphics, game.terrain);

    drawMovementTrails(graphics, layout, game);

    game.hilightedHexes.forEach(hex => {
        let pixelCoordinate = hex_to_pixel(layout, hex);
        graphics.hilightHex(layout.size, pixelCoordinate);
    });
    game.foreachHex(hex => drawCoordinates(graphics, hex));

    drawDecorationsUnderUnits(graphics, game, now);

    // a unit that is evading, and its leader, are drawn where the animation says
    const evasion = evasionInProgress(game.decorations, now);
    const evadingUnit = evasion && evasion.event.unit;
    const evadingLeader = evasion && evasion.event.leader;

    game.foreachUnit((unit, hex) => {
        if (unit === evadingUnit) return;
        let pixelCoordinate = hex_to_pixel(layout, hex);
        drawUnit(graphics, pixelCoordinate, unit,
            game.unitStrength(unit), unit === game.selectedUnit(), game.isOrdered(unit));
    });
    game.foreachLeader((leader, hex) => {
        if (leader === evadingLeader) return;
        const unit = game.unitAt(hex);
        drawLeader(graphics, hex_to_pixel(layout, hex), leader, unit !== undefined && unit !== evadingUnit,
            leader === game.selectedLeader(), game.isLeaderOrdered(leader));
    });

    drawGraveyard(graphics, game, evasion, now);
    if (evasion) {
        const pixel = evasion.pixelAt(now);
        drawUnit(graphics, pixel, evadingUnit, evasion.strengthAt(now), false, false);
        const leader = evasion.leaderAt(now);
        if (leader) drawLeader(graphics, pixel, leader, true, false, false);
    }
    drawDecorationsOnTopOfUnits(graphics, game, now);
    game.expectedAttacks.forEach(({ toHex, diceCount }) =>
        drawExpectedDice(graphics, hex_to_pixel(layout, toHex), diceCount));
}

/**
 * A picture of the board, off the page, with the attacks already animated
 * @param {InteractiveGame} game
 * @param {number} width the width of the picture; the map is scaled to it
 * @returns {string|null} a data URL of a JPEG image; null when the page was opened from a file, as in
 *   the zip of script/package.sh: there the browser does not let a page read back its images
 */
export function boardPicture(game, width = 1200) {
    const full = document.createElement("canvas");
    full.width = MAP_WIDTH;
    full.height = MAP_HEIGHT;
    drawBoard(new GraphicalContext(full.getContext("2d")), game, Infinity);
    const small = document.createElement("canvas");
    small.width = width;
    small.height = Math.round(MAP_HEIGHT * width / MAP_WIDTH);
    small.getContext("2d").drawImage(full, 0, 0, small.width, small.height);
    try {
        return small.toDataURL("image/jpeg", 0.85);
    } catch (error) {
        if (error.name === "SecurityError") return null;
        throw error;
    }
}

