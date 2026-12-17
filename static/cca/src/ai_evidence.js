/*
 * An evidence package for an AI move that looks wrong to the human: everything an agent needs
 * to see what the AI chose and why, and try to make it choose better.  It holds the position at
 * the start of the AI's turn (see model/position.js), which may become a case of the golden set,
 * and the whole game so far, which replays exactly, for the decisions in the middle of the turn.
 * The page downloads it as a JSON file; script/ai_evidence.js reads it.
 */

export const EVIDENCE_KIND = "auto-cca AI evidence";
export const EVIDENCE_FORMAT = 1;

/**
 * @typedef {Object} AiDecision
 * @property {number} atAction how many actions of the game came before the decision
 * @property {number} turn
 * @property {string} side
 * @property {string} phase
 * @property {string} player
 * @property {string[]} chosen
 * @property {import("./ai/IsmctsPlayer.js").SearchSummary|null} search
 */

/**
 * The decisions the AI made in its last turn: those of the last turn in which it decided anything.
 * A turn of the human may include AI decisions too (First Strike, retreats): those count as the
 * AI's last turn only if it made no later decision.
 * @param {AiDecision[]} decisions oldest first
 * @param {string} aiSide the name of the AI's side
 * @returns {AiDecision[]}
 */
export function lastAiTurn(decisions, aiSide) {
    const own = decisions.filter(d => d.side === aiSide);
    if (own.length === 0) return [];
    const turn = own.at(-1).turn;
    return own.filter(d => d.turn === turn);
}

/**
 * In a review, the AI's turn the human is looking at: the one with the last AI command among the
 * actions on screen.  A review does not have the AI's searches: each command is a decision.
 * @param {Object[]} actions the actions of the game
 * @param {import("./game_record.js").TimelineStep[]} steps the game before each action
 * @param {number} shown how many actions are replayed on screen
 * @param {string} aiSide the name of the AI's side
 * @returns {{atAction: number, flaggedAction: number, decisions: AiDecision[]}|null} null if the AI
 *   has not moved yet
 */
export function reviewedAiTurn(actions, steps, shown, aiSide) {
    const isAiCommand = i => actions[i].command !== undefined && actions[i].who !== "human" && steps[i].side === aiSide;
    let flaggedAction = Math.min(shown, actions.length, steps.length) - 1;
    while (flaggedAction >= 0 && !isAiCommand(flaggedAction)) flaggedAction--;
    if (flaggedAction < 0) return null;
    const turn = steps[flaggedAction].turn;
    const inTurn = i => i < actions.length && i < steps.length && steps[i].turn === turn;
    let atAction = flaggedAction;
    while (atAction > 0 && inTurn(atAction - 1) && steps[atAction - 1].side === aiSide) atAction--;
    const decisions = [];
    for (let i = atAction; inTurn(i); i++) {
        if (!isAiCommand(i)) continue;
        decisions.push({
            atAction: i, turn, side: aiSide, phase: steps[i].phase, player: actions[i].who,
            chosen: [actions[i].command], search: null,
        });
    }
    return { atAction, flaggedAction, decisions };
}

/**
 * @param {Object} args
 * @param {Object} args.record the game record: scenario, side, seed, ai, actions (see game_record.js)
 * @param {number} args.atAction the position the agent should look at first: the start of the AI's turn
 * @param {string} args.note what the human thinks is wrong
 * @param {AiDecision[]} args.decisions the AI's decisions to look at, with their searches if known
 * @param {Object|null} args.position the position at the start of the AI's turn (see model/position.js),
 *   or null if atAction is not the start of a turn
 * @param {Object|null} args.stateAtFocus the game at atAction (see describeGame); null if the replay failed
 * @param {Object} args.stateNow the game when the human asked for the package
 * @param {string} args.logText the game log so far
 * @param {{before?: string, after?: string}} args.images data URLs of the board at atAction and now
 * @param {string} args.source "game" if the human was playing, "review" if reviewing a past game
 * @param {number|null} [args.flaggedAction] in a review, the AI command the human was looking at
 * @param {Date} [args.now]
 * @returns {Object}
 */
export function makeEvidence({
    record, atAction, note, decisions, position = null, stateAtFocus, stateNow, logText, images, source,
    flaggedAction = null, now = new Date(),
}) {
    return {
        kind: EVIDENCE_KIND,
        format: EVIDENCE_FORMAT,
        createdAt: now.toISOString(),
        source,
        note,
        howToUse: "node script/ai_evidence.js <this file>: shows the position at the start of the AI's turn " +
            "and plays that turn again. See .claude/skills/analyze-ai-move/SKILL.md",
        game: {
            id: record.id,
            scenario: record.scenario,
            side: record.side,
            seed: record.seed,
            ai: record.ai,
            actions: record.actions,
        },
        focus: {
            atAction,
            flaggedAction,
            turn: stateAtFocus ? stateAtFocus.turn : stateNow.turn,
            side: stateAtFocus ? stateAtFocus.side : null,
            phase: stateAtFocus ? stateAtFocus.info : null,
        },
        position,
        decisions,
        stateAtFocus,
        stateNow,
        logText,
        images,
    };
}

/**
 * @param {Object} evidence
 * @returns {string} e.g. "cca-ai-evidence-akragas-turn-7-2026-12-17T12-30-05.json"
 */
export function evidenceFileName(evidence) {
    const time = evidence.createdAt.replace(/[:.]/g, "-").replace(/-\d+Z$/, "");
    return `cca-ai-evidence-${evidence.game.scenario}-turn-${evidence.focus.turn}-${time}.json`;
}
