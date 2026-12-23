import { Leader } from "../model/leaders.js";
import { Side } from "../model/side.js";
import {
    AuxiliaInfantry, Elephant, HeavyCavalry, HeavyChariot, HeavyInfantry, LightBowsInfantry, LightCavalry,
    LightInfantry, LightSlingInfantry, MediumCavalry, MediumInfantry, SacredBand, WarriorInfantry
} from "../model/units.js";

/*
    Which artwork shows a piece: the side chooses the set of images, the unit type (or leader)
    chooses the image in the set.  This is the one place that knows which nation borrows
    which artwork: the Syracusans have none of their own, and use the Roman one.
*/

const ARTWORK_OF_SIDE = new Map([
    [Side.ROMAN, "rom"],
    [Side.CARTHAGINIAN, "car"],
    [Side.SYRACUSAN, "rom"],
]);

const IMAGE_OF_TYPE = new Map([
    [HeavyCavalry, "cav_hv"],
    [MediumCavalry, "cav_md"],
    [LightCavalry, "cav_lt"],
    [HeavyChariot, "char"],
    [Elephant, "elephant"],
    [HeavyInfantry, "inf_hv"],
    [SacredBand, "inf_hv"],
    [MediumInfantry, "inf_md"],
    [WarriorInfantry, "inf_war"],
    [AuxiliaInfantry, "aux"],
    [LightInfantry, "inf_lt"],
    [LightBowsInfantry, "inf_lt_bow"],
    [LightSlingInfantry, "inf_lt_sling"],
    [Leader, "leader"],
]);

/**
 * @param {Unit|Leader} piece
 * @returns {string} the url of the image of the piece
 */
export function pieceImageUrl(piece) {
    const artwork = ARTWORK_OF_SIDE.get(piece.side);
    const image = IMAGE_OF_TYPE.get(piece.constructor);
    if (!artwork || !image) {
        throw new Error(`No image for ${piece}`);
    }
    return `images/units/${artwork}_${image}.png`;
}

/** Every piece the view knows how to draw, one per side and type */
export function allPieces() {
    const result = [];
    for (const side of ARTWORK_OF_SIDE.keys()) {
        for (const type of IMAGE_OF_TYPE.keys()) {
            result.push(new type(side));
        }
    }
    return result;
}
