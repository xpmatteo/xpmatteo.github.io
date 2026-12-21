import { Point } from "../lib/hexlib.js";
import { roundedRect } from "./combat_feedback.js";

/*
    The dice the selected unit would roll against a target, before it attacks: a small row of
    blank dice at the bottom of the target's hex, under the strength number.  They are cubes
    without symbols, so that they do not look like the result of a roll.
 */

const CUBE_RADIUS = 13;
const CUBE_STEP = 25;
const ROW_STEP = 28;
const PADDING = 5;
/** a longer row would run into the dice of the next hex */
const MAX_PER_ROW = 5;
/** from the center of the hex to the center of the first row */
const ROW_OFFSET = 65;

/**
 * @param {number} diceCount
 * @returns {number[]} the dice in each row, from the top: one row, or more if they do not fit
 */
export function diceRows(diceCount) {
    const rowCount = Math.ceil(diceCount / MAX_PER_ROW);
    return Array.from({ length: rowCount }, (_, i) => Math.ceil((diceCount - i) / rowCount));
}

/**
 * @param {GraphicalContext} graphics
 * @param {Point} hexCenter the center of the target's hex
 * @param {number} diceCount
 */
export function drawExpectedDice(graphics, hexCenter, diceCount) {
    const rows = diceRows(diceCount);
    if (rows.length === 0) return;
    const ctx = graphics.ctx;
    const width = rows[0] * CUBE_STEP + 2 * PADDING;
    const height = rows.length * ROW_STEP + 2 * PADDING;
    const top = hexCenter.y + ROW_OFFSET - ROW_STEP / 2 - PADDING;

    ctx.save();
    roundedRect(ctx, hexCenter.x - width / 2, top, width, height, 7);
    ctx.fillStyle = 'rgba(40, 30, 20, 0.75)';
    ctx.fill();
    rows.forEach((count, row) => {
        const y = hexCenter.y + ROW_OFFSET + row * ROW_STEP;
        for (let i = 0; i < count; i++) {
            drawCube(ctx, new Point(hexCenter.x + (i - (count - 1) / 2) * CUBE_STEP, y));
        }
    });
    ctx.restore();
}

/** A cube seen from a corner: a hexagon split in a top, a left and a right face */
function drawCube(ctx, center) {
    const r = CUBE_RADIUS;
    const w = r * Math.sqrt(3) / 2;
    const faces = [
        ['#ffffff', [[0, -r], [w, -r / 2], [0, 0], [-w, -r / 2]]],
        ['#ddd5c0', [[-w, -r / 2], [0, 0], [0, r], [-w, r / 2]]],
        ['#b5ab92', [[w, -r / 2], [w, r / 2], [0, r], [0, 0]]],
    ];
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#333';
    for (const [color, corners] of faces) {
        ctx.beginPath();
        corners.forEach(([x, y]) => ctx.lineTo(center.x + x, center.y + y));
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.stroke();
    }
}
