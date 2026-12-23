import { hex_to_pixel, hexOf, Point } from "../lib/hexlib.js";
import { isOnMap } from "../model/board.js";
import { FORDABLE_RIVER, HILL, RIVER } from "../model/terrain.js";
import { layout } from "./map.js";

const BANK_WIDTH = 60;
const WATER_WIDTH = 50;
const BANK_COLOR = '#5b7a55';
/** the water where a river can be forded is lighter: it is shallow */
const WATER_COLORS = new Map([[RIVER, '#0e6e86'], [FORDABLE_RIVER, '#4fb0cf']]);

const HILL_COLOR = '#c3a03a';
const HILL_RADIUS = 48;
const HACHURE_COLOR = '#6b5210';
const HACHURES = 32;

const isRiver = kind => WATER_COLORS.has(kind);

/** the hex on the other side of `hex` from `neighbor` */
const opposite = (hex, neighbor) => hexOf(2 * hex.q - neighbor.q, 2 * hex.r - neighbor.r);

const middle = (a, b) => new Point((a.x + b.x) / 2, (a.y + b.y) / 2);

/** Where a river goes after its last hex: straight on, or else to where it leaves the map */
function mouth(hex, neighbor) {
    const straight = opposite(hex, neighbor);
    if (!isOnMap(straight)) return straight;
    return hex.neighbors().find(next => !isOnMap(next)) || straight;
}

/**
 * The course of the rivers: in each river hex, a curve between the two sides where the river
 * enters and leaves it.  At its first and last hex, a river leaves the map.  Forks and
 * single-hex rivers have no curve: no scenario has them yet.
 * @param {ReadonlyMap<Hex, Terrain>} terrain
 * @param {Terrain} [onlyKind] the curves of the hexes of this kind only; of all the river hexes if missing
 * @returns {Point[][]} for each river hex, where the curve starts, the center of the hex, and where it ends
 */
export function riverCurves(terrain, onlyKind) {
    const curves = [];
    terrain.forEach((kind, hex) => {
        if (!isRiver(kind) || (onlyKind && kind !== onlyKind)) return;
        const ends = hex.neighbors().filter(next => isRiver(terrain.get(next)));
        if (ends.length === 1) ends.push(mouth(hex, ends[0]));
        if (ends.length !== 2) return;
        const center = hex_to_pixel(layout, hex);
        const [from, to] = ends.map(next => middle(center, hex_to_pixel(layout, next)));
        curves.push([from, center, to]);
    });
    return curves;
}

/** A hill seen from above, with short lines down its slopes as on old maps */
function drawHill(graphics, center) {
    graphics.drawCircle(center, HILL_RADIUS, HILL_COLOR);
    for (let i = 0; i < HACHURES; i++) {
        const angle = 2 * Math.PI * i / HACHURES;
        const at = radius => center.add(new Point(radius * Math.cos(angle), radius * Math.sin(angle)));
        graphics.drawLine(at(i % 2 === 0 ? 24 : 34), at(60), 2, HACHURE_COLOR);
    }
}

/**
 * @param {GraphicalContext} graphics
 * @param {ReadonlyMap<Hex, Terrain>} terrain
 */
export function drawTerrain(graphics, terrain) {
    terrain.forEach((kind, hex) => {
        if (kind === HILL) drawHill(graphics, hex_to_pixel(layout, hex));
    });
    // all the banks first, so that they do not cross the water of the next hex
    riverCurves(terrain).forEach(curve => graphics.drawCurve(curve, BANK_WIDTH, BANK_COLOR));
    WATER_COLORS.forEach((color, kind) =>
        riverCurves(terrain, kind).forEach(curve => graphics.drawCurve(curve, WATER_WIDTH, color)));
}
