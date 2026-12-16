import { CARD_IMAGE_SIZE } from "../config.js";

import { Layout, Point, LAYOUT_POINTY, pixel_to_hex } from "../lib/hexlib.js";

const hexWidth = 76.4;
const hexHeight = 77.4;

export const MAP_WIDTH = 1800;
export const MAP_HEIGHT = 1200;

export const layout = new Layout(LAYOUT_POINTY, new Point(hexWidth, hexHeight), new Point(110, 140));

/**
 * Scale the map so that the map and the hand under it fit the window height; the cards are
 * scaled the same through the CSS variable --card-height.
 * @param {HTMLCanvasElement} canvas
 */
export function resizeCanvas(canvas) {
    const scale = (window.innerHeight - 100) / (MAP_HEIGHT + CARD_IMAGE_SIZE.y);
    canvas.style.height = `${MAP_HEIGHT * scale}px`;
    document.documentElement.style.setProperty('--card-height', `${CARD_IMAGE_SIZE.y * scale}px`);
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {number} clientX
 * @param {number} clientY
 * @returns {Hex}
 */
export function findHexFromPixel(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = rect.height / canvas.height;
    return pixel_to_hex(layout, new Point((clientX - rect.left) / scale, (clientY - rect.top) / scale));
}
