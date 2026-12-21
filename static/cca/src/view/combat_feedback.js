import { Point } from "../lib/hexlib.js";
import {
    RESULT_FLAG,
    RESULT_HEAVY,
    RESULT_LEADER,
    RESULT_LIGHT,
    RESULT_MEDIUM,
    RESULT_SWORDS,
} from "../model/dice.js";

/*
    The picture of one attack: an arrow from the attacker to its target, then the dice it
    rolled, sorted, appearing one at a time in a row beyond the target.  The drawing depends on
    the time since the attack was shown, so that redrawing it over and over animates it.
 */

export const ARROW_MS = 300;
export const DIE_INTERVAL_MS = 120;
export const DIE_POP_MS = 220;

const DIE_SIZE = 44;
const DIE_GAP = 6;
const PANEL_PADDING = 6;

/**
 * @param {number} diceCount
 * @returns {number} the milliseconds from the start of the arrow to the last die in place
 */
export function attackAnimationMs(diceCount) {
    return ARROW_MS + Math.max(0, diceCount - 1) * DIE_INTERVAL_MS + DIE_POP_MS;
}

/**
 * @param {GraphicalContext} graphics
 * @param {Point} from the center of the attacker's hex
 * @param {Point} to the center of the target's hex
 * @param {DiceResult[]} diceResults
 * @param {boolean} ranged a ranged attack is drawn with a dashed arrow
 * @param {number} elapsedMs since the attack was shown
 */
export function drawAttack(graphics, from, to, diceResults, ranged, elapsedMs) {
    if (elapsedMs < 0) return;
    drawArrow(graphics.ctx, from, to, ranged, clamp(elapsedMs / ARROW_MS));
    const dice = sortedDice(diceResults);
    const center = diceRowCenter(from, to, dice.length);
    drawDiceRow(graphics.ctx, center, dice, elapsedMs - ARROW_MS);
}

/**
 * @param {DiceResult[]} diceResults
 * @returns {DiceResult[]} heavy, medium, light, swords, leader, flag
 */
export function sortedDice(diceResults) {
    return diceResults.slice().sort((a, b) => a.value - b.value);
}

function clamp(x) {
    return Math.max(0, Math.min(1, x));
}

function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}

/** grows past 1 and comes back, for a small bounce */
function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function rowWidth(diceCount) {
    return diceCount * DIE_SIZE + (diceCount - 1) * DIE_GAP + 2 * PANEL_PADDING;
}

/**
 * The row of dice goes beyond the target, on the side away from the attacker, so that it
 * covers neither of them.
 */
function diceRowCenter(from, to, diceCount) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    return new Point(
        to.x + ux * (rowWidth(diceCount) / 2 + 40),
        to.y + uy * 70);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Point} from
 * @param {Point} to
 * @param {boolean} dashed
 * @param {number} progress from 0 (nothing) to 1 (the whole arrow)
 */
function drawArrow(ctx, from, to, dashed, progress) {
    if (progress <= 0) return;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return;
    const ux = dx / length;
    const uy = dy / length;
    // start and end a little inside the two hexes, so the arrow does not hide the units, and
    // keep a little to the right, so that the arrow of a battle back runs beside the attack's
    const margin = 22;
    const side = 9;
    const start = new Point(from.x + ux * margin - uy * side, from.y + uy * margin + ux * side);
    const fullLength = length - 2 * margin;
    const tipLength = fullLength * easeOutCubic(progress);
    const tip = new Point(start.x + ux * tipLength, start.y + uy * tipLength);
    const headLength = 22;
    const headWidth = 14;
    const headBase = new Point(tip.x - ux * headLength, tip.y - uy * headLength);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash(dashed ? [14, 10] : []);
    for (const [color, width] of [['rgba(0, 0, 0, 0.6)', 11], ['#ffcc33', 6]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(headBase.x, headBase.y);
        ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(headBase.x - uy * headWidth, headBase.y + ux * headWidth);
    ctx.lineTo(headBase.x + uy * headWidth, headBase.y - ux * headWidth);
    ctx.closePath();
    ctx.fillStyle = '#ffcc33';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 2.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Point} center
 * @param {DiceResult[]} dice
 * @param {number} elapsedMs since the first die started to appear
 */
function drawDiceRow(ctx, center, dice, elapsedMs) {
    if (elapsedMs < 0 || dice.length === 0) return;
    const width = rowWidth(dice.length);
    const height = DIE_SIZE + 2 * PANEL_PADDING;
    const left = center.x - width / 2;
    const top = center.y - height / 2;

    ctx.save();
    ctx.globalAlpha = clamp(elapsedMs / 100);
    roundedRect(ctx, left, top, width, height, 8);
    ctx.fillStyle = 'rgba(40, 30, 20, 0.75)';
    ctx.fill();
    ctx.restore();

    dice.forEach((result, i) => {
        const t = clamp((elapsedMs - i * DIE_INTERVAL_MS) / DIE_POP_MS);
        if (t <= 0) return;
        const x = left + PANEL_PADDING + i * (DIE_SIZE + DIE_GAP) + DIE_SIZE / 2;
        drawDie(ctx, new Point(x, center.y), result, easeOutBack(t), t);
    });
}

export function roundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
}

/**
 * A die: a white rounded square with the symbol of its result.  It is drawn around (0, 0) in
 * a unit of DIE_SIZE, then scaled, so that it can pop in.
 */
function drawDie(ctx, center, result, scale, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(center.x, center.y);
    ctx.scale(scale, scale);
    // tilted while it lands
    ctx.rotate((1 - Math.min(1, scale)) * 0.6);
    const half = DIE_SIZE / 2;
    roundedRect(ctx, -half, -half, DIE_SIZE, DIE_SIZE, 7);
    ctx.fillStyle = '#fbf8ef';
    ctx.fill();
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // the symbols are drawn for a die of 38 pixels
    ctx.scale(DIE_SIZE / 38, DIE_SIZE / 38);
    drawSymbol(ctx, result);
    ctx.restore();
}

/** The symbols of the game: green circle, blue triangle, red square, swords, helmet, flag */
function drawSymbol(ctx, result) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (result === RESULT_LIGHT) {
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, 2 * Math.PI);
        fillAndOutline(ctx, '#2e9e3e');
    } else if (result === RESULT_MEDIUM) {
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(12, 9);
        ctx.lineTo(-12, 9);
        ctx.closePath();
        fillAndOutline(ctx, '#2a5fc4');
    } else if (result === RESULT_HEAVY) {
        ctx.beginPath();
        ctx.rect(-10, -10, 20, 20);
        fillAndOutline(ctx, '#c8312b');
    } else if (result === RESULT_SWORDS) {
        drawSword(ctx, 1);
        drawSword(ctx, -1);
    } else if (result === RESULT_LEADER) {
        drawHelmet(ctx);
    } else if (result === RESULT_FLAG) {
        drawFlag(ctx);
    }
}

function fillAndOutline(ctx, color) {
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.2;
    ctx.stroke();
}

/** @param {number} direction 1 for the blade going up to the right, -1 for up to the left */
function drawSword(ctx, direction) {
    ctx.save();
    ctx.scale(direction, 1);
    ctx.strokeStyle = '#444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, 9);
    ctx.lineTo(10, -10);
    ctx.stroke();
    // the guard and the hilt
    ctx.strokeStyle = '#7a4a1a';
    ctx.beginPath();
    ctx.moveTo(-9, 3);
    ctx.lineTo(-3, 9);
    ctx.moveTo(-8, 8);
    ctx.lineTo(-12, 12);
    ctx.stroke();
    ctx.restore();
}

function drawHelmet(ctx) {
    // the dome
    ctx.beginPath();
    ctx.moveTo(-11, 9);
    ctx.lineTo(-11, 0);
    ctx.arc(0, 0, 11, Math.PI, 0);
    ctx.lineTo(11, 9);
    ctx.lineTo(5, 9);
    ctx.lineTo(5, 2);
    ctx.lineTo(-5, 2);
    ctx.lineTo(-5, 9);
    ctx.closePath();
    fillAndOutline(ctx, '#c9a227');
    // the crest
    ctx.beginPath();
    ctx.moveTo(-9, -12);
    ctx.quadraticCurveTo(0, -18, 9, -12);
    ctx.strokeStyle = '#c8312b';
    ctx.lineWidth = 4;
    ctx.stroke();
}

function drawFlag(ctx) {
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8, 13);
    ctx.lineTo(-8, -13);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, -12);
    ctx.lineTo(12, -6);
    ctx.lineTo(-8, 1);
    ctx.closePath();
    fillAndOutline(ctx, '#222');
}
