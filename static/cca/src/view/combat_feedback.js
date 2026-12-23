import { Point } from "../lib/hexlib.js";
import {
    RESULT_FLAG,
    RESULT_HEAVY,
    RESULT_LEADER,
    RESULT_LIGHT,
    RESULT_MEDIUM,
    RESULT_SWORDS,
} from "../model/dice.js";
import { MAP_HEIGHT, MAP_WIDTH } from "./map.js";

/*
    The picture of one attack: an arrow from the attacker to its target, then the dice it
    rolled, sorted, appearing one at a time in a row beyond the target.  The swords an elephant
    re-rolls get a gold border, then the new dice appear in a row of their own.  The drawing
    depends on the time since the attack was shown, so that redrawing it over and over animates it.
 */

export const ARROW_MS = 300;
export const DIE_INTERVAL_MS = 120;
export const DIE_POP_MS = 220;
/** the time to read a roll before the next one of the same sequence: a re-roll, or a rampage */
export const ROLL_PAUSE_MS = 400;
export const RAMPAGE_ICON_MS = 700;

const DIE_SIZE = 44;
const DIE_GAP = 6;
const PANEL_PADDING = 6;
const ROW_HEIGHT = DIE_SIZE + 2 * PANEL_PADDING;
const ROW_GAP = 4;

/**
 * @param {number} diceCount
 * @returns {number} the milliseconds from the start of the arrow to the last die in place
 */
export function attackAnimationMs(diceCount) {
    return ARROW_MS + diceAnimationMs(diceCount);
}

function diceAnimationMs(diceCount) {
    return Math.max(0, diceCount - 1) * DIE_INTERVAL_MS + DIE_POP_MS;
}

/**
 * @param {DiceResult[][]} rolls the first roll of an attack, then its re-rolls
 * @returns {number[]} for each roll, the milliseconds from the start of the arrow to its last die in place
 */
export function rollLandingTimes(rolls) {
    const times = [attackAnimationMs(rolls[0].length)];
    for (const roll of rolls.slice(1)) {
        times.push(times.at(-1) + ROLL_PAUSE_MS + diceAnimationMs(roll.length));
    }
    return times;
}

/**
 * @param {GraphicalContext} graphics
 * @param {Point} from the center of the attacker's hex
 * @param {Point} to the center of the target's hex
 * @param {DiceResult[][]} rolls the first roll, then the re-rolls
 * @param {boolean} ranged a ranged attack is drawn with a dashed arrow
 * @param {number} elapsedMs since the attack was shown
 * @param {function(Point, Point, number[]): Point[]} [rowCenters] where the rows of dice go
 */
export function drawAttack(graphics, from, to, rolls, ranged, elapsedMs, rowCenters = diceRowCenters) {
    if (elapsedMs < 0) return;
    drawArrow(graphics.ctx, from, to, ranged, clamp(elapsedMs / ARROW_MS));
    const centers = rowCenters(from, to, rolls.map(roll => roll.length));
    rollLandingTimes(rolls).forEach((landsAt, i) => {
        const dice = sortedDice(rolls[i]);
        const startsAt = landsAt - diceAnimationMs(dice.length);
        const rerolled = elapsedMs >= landsAt ? rerolledDice(dice, rolls[i + 1]) : new Set();
        drawDiceRow(graphics.ctx, centers[i], dice, elapsedMs - startsAt, rerolled);
    });
}

/**
 * @param {DiceResult[]} dice
 * @param {DiceResult[]} [nextRoll] the swords rolled again: all, or fewer if the target ignores the first
 * @returns {Set<number>} the indexes of the dice that are rolled again
 */
export function rerolledDice(dice, nextRoll = []) {
    const swords = dice.flatMap((result, i) => result === RESULT_SWORDS ? [i] : []);
    return new Set(swords.slice(swords.length - nextRoll.length));
}

/**
 * The icon of an elephant on a rampage: a burst with an exclamation mark, that pops up and shakes for a while.
 * @param {GraphicalContext} graphics
 * @param {Point} center the center of the elephant's hex
 * @param {number} elapsedMs since the icon was shown
 */
export function drawRampageIcon(graphics, center, elapsedMs) {
    if (elapsedMs < 0) return;
    const ctx = graphics.ctx;
    const progress = clamp(elapsedMs / RAMPAGE_ICON_MS);
    const scale = easeOutBack(clamp(elapsedMs / DIE_POP_MS));
    ctx.save();
    // over the elephant's head, between the arrows of the rampage
    ctx.translate(center.x, center.y - 46);
    ctx.scale(scale, scale);
    if (progress < 1) ctx.rotate(Math.sin(elapsedMs / 30) * 0.3 * (1 - progress));
    ctx.beginPath();
    const points = 11;
    for (let i = 0; i < 2 * points; i++) {
        const radius = i % 2 === 0 ? 29 : 19;
        const angle = -Math.PI / 2 + i * Math.PI / points;
        ctx.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#ffd21f';
    ctx.fill();
    ctx.strokeStyle = '#b3160c';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#b3160c';
    ctx.font = 'bold 32px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
}

/**
 * @param {DiceResult[]} diceResults
 * @returns {DiceResult[]} heavy, medium, light, swords, leader, flag
 */
export function sortedDice(diceResults) {
    return diceResults.slice().sort((a, b) => a.value - b.value);
}

export function clamp(x) {
    return Math.max(0, Math.min(1, x));
}

function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}

/** grows past 1 and comes back, for a small bounce */
export function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function rowWidth(diceCount) {
    return diceCount * DIE_SIZE + (diceCount - 1) * DIE_GAP + 2 * PANEL_PADDING;
}

/**
 * The row of dice goes beyond the target, on the side away from the attacker, so that it
 * covers neither of them.  The rows of the re-rolls follow it, farther away; all of them stay
 * inside the map, even if then they cover the target.
 * @param {Point} from
 * @param {Point} to
 * @param {number[]} diceCounts the dice of each row; the first row is the longest
 * @returns {Point[]} the center of each row
 */
export function diceRowCenters(from, to, diceCounts) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const width = rowWidth(diceCounts[0]);
    const x = within(MAP_WIDTH, width, to.x + ux * (width / 2 + 40));
    const step = (uy < 0 ? -1 : 1) * (ROW_HEIGHT + ROW_GAP);
    const span = step * (diceCounts.length - 1);
    // the middle of all the rows, moved if some would be out of the map, then back to the first one
    const first = within(MAP_HEIGHT, Math.abs(span) + ROW_HEIGHT, to.y + uy * 70 + span / 2) - span / 2;
    return diceCounts.map((_, i) => new Point(x, first + i * step));
}

/** @returns {number} the center closest to the wanted one of a segment that lies between 0 and max */
function within(max, length, center) {
    return Math.max(length / 2, Math.min(max - length / 2, center));
}

/**
 * The row of dice for a target that evades goes beside it, since the target moves through the
 * place beyond it.  It goes away from the attacker, unless it would not fit on the map.  There is
 * a single row: nobody re-rolls dice against a unit that evades.
 * @param {Point} from
 * @param {Point} to
 * @param {number[]} diceCounts
 * @returns {Point[]}
 */
export function diceRowBesideTarget(from, to, [diceCount]) {
    const width = rowWidth(diceCount);
    const offset = width / 2 + 60;
    const fits = side => to.x + side * offset - width / 2 >= 0 && to.x + side * offset + width / 2 <= MAP_WIDTH;
    const away = to.x < from.x ? -1 : 1;
    return [new Point(to.x + (fits(away) ? away : -away) * offset, to.y)];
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
 * @param {Set<number>} rerolled the indexes of the dice to mark as re-rolled
 */
function drawDiceRow(ctx, center, dice, elapsedMs, rerolled) {
    if (elapsedMs < 0 || dice.length === 0) return;
    const width = rowWidth(dice.length);
    const left = center.x - width / 2;
    const top = center.y - ROW_HEIGHT / 2;

    ctx.save();
    ctx.globalAlpha = clamp(elapsedMs / 100);
    roundedRect(ctx, left, top, width, ROW_HEIGHT, 8);
    ctx.fillStyle = 'rgba(40, 30, 20, 0.75)';
    ctx.fill();
    ctx.restore();

    dice.forEach((result, i) => {
        const t = clamp((elapsedMs - i * DIE_INTERVAL_MS) / DIE_POP_MS);
        if (t <= 0) return;
        const x = left + PANEL_PADDING + i * (DIE_SIZE + DIE_GAP) + DIE_SIZE / 2;
        drawDie(ctx, new Point(x, center.y), result, easeOutBack(t), t, rerolled.has(i));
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
function drawDie(ctx, center, result, scale, alpha, marked) {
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
    ctx.strokeStyle = marked ? '#ff9d00' : '#333';
    ctx.lineWidth = marked ? 6 : 1.5;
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
