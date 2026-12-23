import { clamp, easeOutBack } from "./combat_feedback.js";

/*
    The mark of a unit that evades: a disc with an arrow that turns back, on the upper right
    corner of the unit, the only one free of the acronym, the strength and the leader.
 */

const RADIUS = 20;
const OFFSET = 36;
const POP_MS = 250;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Point} unitCenter
 * @param {number} elapsedMs since the icon was shown
 */
export function drawEvadeIcon(ctx, unitCenter, elapsedMs) {
    const t = clamp(elapsedMs / POP_MS);
    if (t <= 0) return;
    ctx.save();
    ctx.translate(unitCenter.x + OFFSET, unitCenter.y - OFFSET);
    ctx.scale(easeOutBack(t), easeOutBack(t));
    ctx.beginPath();
    ctx.arc(0, 0, RADIUS, 0, 2 * Math.PI);
    ctx.fillStyle = '#f28c1e';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#333';
    ctx.stroke();

    // up, around, and back down to the arrow head
    ctx.strokeStyle = 'white';
    ctx.fillStyle = 'white';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, 10);
    ctx.lineTo(8, -3);
    ctx.arc(1, -3, 7, 0, Math.PI, true);
    ctx.lineTo(-6, 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, 13);
    ctx.lineTo(-14, 2);
    ctx.lineTo(2, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}
