import { reviewedAiTurn } from "./ai_evidence.js";
import { reportAiMove } from "./ai_report.js";
import { installDebugConsole } from "./debug_console.js";
import { replayGame, replayTimeline } from "./game_record.js";
import { renderAiHand } from "./view/cards_view.js";
import { redraw } from "./view/graphics.js";
import loadAllImagesThen from "./view/load_all_images.js";
import { resizeCanvas } from "./view/map.js";
import { isReportKey } from "./view/report_dialog.js";

/*
 * Review of a past game: the board after any number of its actions, rebuilt by replaying them.
 * A game recorded with older rules may replay only up to some action: the review stops there,
 * and shows the log as it was written when the game was played.  The review also shows the hand of
 * the AI, to judge the cards it plays.
 */

/**
 * @param {string} id
 * @param {import("./game_history.js").GameHistory} history
 * @param {() => {canvas: HTMLCanvasElement, graphics: GraphicalContext}} makeCanvas
 */
export function startReview(id, history, makeCanvas) {
    const saved = history.load(id);
    const controls = document.getElementById("review-controls");
    controls.hidden = false;
    const title = document.getElementById("review-title");
    if (!saved) {
        title.textContent = "This game is not in the history of this browser.";
        listenToButtons(() => {}, () => {});
        return;
    }
    const { canvas, graphics } = makeCanvas();
    const { steps, error } = replayTimeline(saved);
    const lastStep = steps.length - 1;
    const total = saved.actions.length;
    const summary = saved.summary;
    title.textContent = `${summary.scenario}, ${new Date(saved.startedAt).toLocaleString()}: ` +
        `you played ${summary.played} against the AI (${summary.opponent}). ` +
        (summary.outcome === "unfinished" ? "Not finished." : `${summary.outcome}.`);
    if (error) {
        title.textContent += ` The rules changed since this game: the board replays only ${lastStep} of its ${total} actions.`;
    }

    let shown = lastStep;
    let game = replayGame(saved, shown);
    installDebugConsole(() => game);
    document.getElementById("ai-hand-area").hidden = false;
    document.getElementById("ai-hand-heading").textContent = `The AI's hand (${summary.opponent})`;

    function show(step) {
        shown = Math.max(0, Math.min(lastStep, step));
        game = replayGame(saved, shown);
        redraw(graphics, game);
        renderAiHand(game, document.getElementById("ai-hand"));
        const lines = game.log.toText().split("\n");
        const last = [...lines].reverse().find(line => line.startsWith("#"));
        document.getElementById("review-step").textContent =
            `Action ${shown} of ${total}` + (last ? `: ${last.replace(/^#\d+ /, "")}` : "");
        const messages = document.getElementById("review-messages");
        const stored = error && shown === lastStep ? `\n\n--- the log as it was played ---\n${saved.log}` : "";
        messages.textContent = game.log.toText() + stored;
        messages.scrollTop = error && shown === lastStep ? 0 : messages.scrollHeight;
    }

    const turnStart = step => {
        let i = step;
        while (i > 0 && steps[i - 1].turn === steps[step].turn) i--;
        return i;
    };
    const moves = {
        first: () => 0,
        last: () => lastStep,
        prev: () => shown - 1,
        next: () => shown + 1,
        prevTurn: () => turnStart(shown) < shown ? turnStart(shown) : turnStart(Math.max(0, shown - 1)),
        nextTurn: () => {
            let i = shown;
            while (i < lastStep && steps[i].turn === steps[shown].turn) i++;
            return i;
        },
    };

    async function report() {
        const dialog = /** @type {HTMLDialogElement} */ (document.getElementById("report-dialog"));
        if (dialog.open) return;
        const aiSide = game.toGame().scenario.sideNorth.name;
        const turn = reviewedAiTurn(saved.actions, steps, shown, aiSide);
        const what = turn
            ? `The AI's turn ${steps[turn.atAction].turn} (${aiSide}): ${turn.decisions.length} commands, ` +
              `looking at action ${turn.flaggedAction + 1}: ${saved.actions[turn.flaggedAction].command}.`
            : "The AI has not moved yet at this point: the file holds the game up to here.";
        const result = await reportAiMove({
            dialog, game, what,
            record: saved,
            atAction: turn ? turn.atAction : shown,
            flaggedAction: turn ? turn.flaggedAction : null,
            decisions: turn ? turn.decisions : [],
            source: "review",
        });
        if (result) {
            saved.reports = [...(saved.reports || []), result];
            saved.summary.reports = saved.reports.length;
            history.save(saved);
        }
    }

    loadAllImagesThen(() => {
        show(shown);
        resizeCanvas(canvas);
        listenToButtons(move => show(moves[move]()), report);
    });
}

/**
 * @param {(move: string) => void} go
 * @param {() => void} report
 */
function listenToButtons(go, report) {
    const buttons = {
        "review-first": "first", "review-prev-turn": "prevTurn", "review-prev": "prev",
        "review-next": "next", "review-next-turn": "nextTurn", "review-last": "last",
    };
    for (const [id, move] of Object.entries(buttons)) {
        document.getElementById(id).addEventListener("click", () => go(move));
    }
    document.getElementById("review-report").addEventListener("click", report);
    document.getElementById("review-back").addEventListener("click", () => {
        document.location.search = "";
    });
    const keys = { ArrowLeft: "prev", ArrowRight: "next", PageUp: "prevTurn", PageDown: "nextTurn", Home: "first", End: "last" };
    document.addEventListener("keydown", event => {
        if (document.getElementById("report-dialog")["open"]) return;
        if (isReportKey(event)) {
            event.preventDefault();
            report();
        } else if (keys[event.key]) {
            event.preventDefault();
            go(keys[event.key]);
        }
    });
}
