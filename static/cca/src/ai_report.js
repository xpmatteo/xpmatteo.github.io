import { evidenceFileName, makeEvidence } from "./ai_evidence.js";
import { describeGame } from "./debug_console.js";
import { replayGame } from "./game_record.js";
import { isTurnStart, savePosition } from "./model/position.js";
import { boardPicture } from "./view/graphics.js";
import { askForNote, downloadJson } from "./view/report_dialog.js";

/**
 * Asks the human what looks wrong with the AI's move, then downloads an evidence package
 * (see ai_evidence.js)
 * @param {Object} args
 * @param {HTMLDialogElement} args.dialog
 * @param {Object} args.record the game record, with every action so far
 * @param {InteractiveGame} args.game the game on screen
 * @param {number} args.atAction where the AI's turn began
 * @param {number|null} args.flaggedAction in a review, the AI command on screen
 * @param {import("./ai_evidence.js").AiDecision[]} args.decisions
 * @param {string} args.source "game" or "review"
 * @param {string} args.what the words for what the file will hold
 * @returns {Promise<{atAction: number, note: string, createdAt: string}|null>} the report, or null if cancelled
 */
export async function reportAiMove({ dialog, record, game, atAction, flaggedAction, decisions, source, what }) {
    const note = await askForNote(dialog, what);
    if (note === null) return null;
    let focusGame = null;
    let replayError = null;
    try {
        focusGame = replayGame(record, atAction);
    } catch (error) {
        replayError = error.message;
    }
    const evidence = makeEvidence({
        record, atAction, flaggedAction, note, decisions, source,
        position: focusGame && isTurnStart(focusGame.toGame()) ? savePosition(focusGame.toGame(), record.scenario) : null,
        stateAtFocus: focusGame ? describeGame(focusGame) : null,
        stateNow: describeGame(game),
        logText: game.log.toText(),
        images: {
            before: focusGame ? boardPicture(focusGame) : null,
            after: boardPicture(game),
        },
    });
    if (replayError) evidence.replayError = replayError;
    downloadJson(evidenceFileName(evidence), evidence);
    return { atAction, note, createdAt: evidence.createdAt };
}
