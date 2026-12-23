import { hex_to_pixel } from "../lib/hexlib.js";
import { findHexFromPixel, layout } from "./map.js";
import { unitHelp } from "./unit_help.js";

/*
    The help on the unit under the mouse, in a box beside it.  A click hides it until the mouse
    goes to another hex, so that it does not cover the moves and targets of the unit just chosen.
 */

/** from the center of the hex to the box, in canvas pixels: just outside the hex */
const DISTANCE = 75;

/** @type {HTMLCanvasElement} */
let canvas;
/** @type {HTMLElement} */
let box;
/** @type {InteractiveGame} the game on the page, from the last redraw */
let game;
/** @type {Hex|undefined} the hex under the mouse */
let hoveredHex;
let hiddenByClick = false;
/** what the box shows now */
let shownUnit;
let shownHex;

/**
 * @param {HTMLCanvasElement} mapCanvas
 * @param {HTMLElement} helpBox an element positioned over the map
 */
export function showUnitHelpOnHover(mapCanvas, helpBox) {
    canvas = mapCanvas;
    box = helpBox;
    canvas.addEventListener("mousemove", event => {
        const hex = findHexFromPixel(canvas, event.clientX, event.clientY);
        if (hex === hoveredHex) return;
        hoveredHex = hex;
        hiddenByClick = false;
        update();
    });
    canvas.addEventListener("mouseleave", () => {
        hoveredHex = undefined;
        update();
    });
    canvas.addEventListener("click", () => {
        hiddenByClick = true;
        update();
    });
}

/**
 * Call it when the board may have changed: a unit may come or go under a mouse that is still
 * @param {InteractiveGame} currentGame
 */
export function updateUnitHelp(currentGame) {
    game = currentGame;
    if (box) update();
}

function update() {
    const unit = game && hoveredHex && !hiddenByClick ? game.unitAt(hoveredHex) : undefined;
    if (unit === shownUnit && (!unit || hoveredHex === shownHex)) return;
    shownUnit = unit;
    shownHex = hoveredHex;
    box.hidden = true;
    if (!unit) return;
    fill(unitHelp(unit));
    // measuring the hidden box makes the browser start its delay again for each unit
    void box.offsetHeight;
    box.hidden = false;
    placeBeside(hoveredHex);
}

/** @param {import("./unit_help.js").UnitHelp} help */
function fill({ title, facts, specialRules }) {
    const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    const list = document.createElement("dl");
    for (const [label, value] of facts) {
        list.append(element("dt", label), element("dd", value));
    }
    const rules = document.createElement("ul");
    rules.append(...specialRules.map(rule => element("li", rule)));
    box.replaceChildren(element("h2", title), list, rules);
}

/**
 * At the right of the hex, or at its left in the right half of the map; never above the map or
 * past its left edge.  In a small window a long help goes over the cards under the map.
 */
function placeBeside(hex) {
    const scale = canvas.clientHeight / canvas.height;
    const center = hex_to_pixel(layout, hex);
    const left = center.x < canvas.width / 2
        ? (center.x + DISTANCE) * scale
        : (center.x - DISTANCE) * scale - box.offsetWidth;
    const top = center.y * scale - box.offsetHeight / 2;
    box.style.left = `${Math.max(0, left)}px`;
    box.style.top = `${Math.max(0, Math.min(top, canvas.clientHeight - box.offsetHeight))}px`;
}
