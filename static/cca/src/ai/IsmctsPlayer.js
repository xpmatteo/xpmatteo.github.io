import { features, weightVector } from "./features.js";
import { GreedyPlayer } from "./greedy_player.js";
import { IsmctsNode } from "./IsmctsNode.js";
import { LEARNED_WEIGHTS } from "./learned_weights.js";
import { makePlans, offersMoves, PlanCommand } from "./movement_plans.js";
import { eagernessToAdvance, scoreFormation, scoreMcts, shareOfUnitsNotEngaged } from "./score.js";
import { withoutWastedCards } from "./wasted_cards.js";

/**
 * @typedef {Object} SearchSummary
 * @property {boolean} forced true if there was a single valid command, and no search
 * @property {string[]} chosen
 * @property {number} [iterations]
 * @property {number} [millis]
 * @property {number} [treeSize]
 * @property {Object} [settings]
 * @property {{command: string, side: string, visits: number, value: number, availability: number}[]} [children]
 * @property {string} [tree] two levels of the tree, as text
 */

/**
 * Single-observer Information Set MCTS player.
 *
 * Each iteration:
 *  1. determinize: copy the real game, re-dealing the cards this player cannot see;
 *  2. select/expand: walk down the tree playing commands on that copy (one copy per
 *     iteration, no cloning per step), expanding one untried command;
 *  3. evaluate: optionally roll out a few commands, then score the position;
 *  4. back-propagate the reward along the path.
 */
export class IsmctsPlayer {
    static DEFAULTS = {
        iterations: 3000,
        /** iterations for phases that do not require deep thought, e.g. retreats */
        shallowIterations: 500,
        explorationFactor: 0.7,
        /** true: the exploration factor multiplies the standard deviation of the rewards seen in this
         *  search, so that a quiet position, where they are close, is explored less than the end of a game */
        explorationBySpread: false,
        /** "none", "random" or "greedy"; random measured best against the greedy player */
        rollout: "random",
        /** number of commands played in the rollout */
        rolloutLength: 20,
        /** "handmade": scoreMcts plus scoreFormation; or "learned": the features with `weights` */
        evaluation: "handmade",
        /** of the learned evaluation, by feature name */
        weights: LEARNED_WEIGHTS,
        /** handmade evaluation: material score that maps to a reward of tanh(1) ~ 0.76 */
        evaluationScale: 300,
        /** material score of each supported unit (a lost block is 10): see scoreFormation */
        supportValue: 5,
        /** material score of each row a unit advances, up to the middle of the board; less for
         *  the weaker side: see eagernessToAdvance */
        advanceValue: 5,
        /** the formation counts less as the two lines meet: see shareOfUnitsNotEngaged.  With it,
         *  5/5 won 51.5% of 2240 games against the AI without formation; without it, 48% of 1032 */
        formationFades: true,
        /** a follow-up command is returned in the same decision only if visited this often */
        minChainVisits: 50,
        /** in movement phases, choose among whole-group plans instead of single moves */
        usePlans: true,
        /** progressive widening: a node visited n times offers ceil(C * (n+1)^alpha) plans */
        wideningC: 1,
        wideningAlpha: 0.5,
        maxPlans: 64,
        /** probability that a plan > 0 deviates from the heuristic for each unit;
         *  0.6 won 62/100 against greedy on twoOnTwoMelee, against 44/100 without plans */
        planDeviation: 0.6,
        /** plans do not move a unit away from the enemy without a reason: see mayFallBack */
        holdGround: true,
        /** if set, a search also stops after this many milliseconds */
        timeLimitMs: undefined,
        /** the same in phases that do not require deep thought; timeLimitMs if undefined */
        shallowTimeLimitMs: undefined,
        /** decideMoveAsync yields to the event loop after searching this long */
        sliceMs: 30,
        logfunction: () => {},
        note: "",
    };

    /**
     * What the last decision was based on: see summarizeSearch.  An evidence package for a
     * move that looks wrong copies it.
     * @type {SearchSummary|null}
     */
    lastSearch = null;

    /** @type {number[]|null} the weights of the learned evaluation; null for the handmade one */
    #weights = null;

    constructor(args = {}) {
        this.args = Object.assign({}, IsmctsPlayer.DEFAULTS, args);
        if (!["handmade", "learned"].includes(this.args.evaluation)) {
            throw new Error(`Unknown evaluation ${this.args.evaluation}`);
        }
        if (this.args.evaluation === "learned") {
            this.#weights = weightVector(this.args.weights);
        }
        this.greedy = new GreedyPlayer();
        this.plans = makePlans(this.args.maxPlans, this.args.planDeviation, this.args.holdGround);
    }

    /**
     * The commands the search chooses from at a node: plans instead of single moves in
     * movement phases, as many as progressive widening allows
     * @param {Game} game
     * @param {IsmctsNode} node
     * @returns {Command[]}
     */
    candidateCommands(game, node) {
        const commands = withoutWastedCards(game, game.validCommands());
        if (!this.args.usePlans || !offersMoves(game, commands)) {
            return commands;
        }
        const allowed = Math.ceil(this.args.wideningC * Math.pow(node.visits + 1, this.args.wideningAlpha));
        return this.plans.slice(0, Math.min(this.args.maxPlans, allowed));
    }

    /**
     * @param {Game|InteractiveGame} interactiveGame
     * @returns {Command[]}
     */
    decideMove(interactiveGame) {
        const game = interactiveGame.toGame();
        const validCommands = game.validCommands();
        if (validCommands.length === 1) {
            this.lastSearch = { forced: true, chosen: [validCommands[0].toString()] };
            return [validCommands[0]];
        }
        const startTime = Date.now();
        const root = this.search(game, this.#iterationsFor(game));
        return this.#finishDecision(root, game, startTime);
    }

    /**
     * Same as decideMove, but searches in slices of sliceMs and yields to the event loop
     * between them, so that a browser page stays responsive while the AI thinks.
     * @param {Game|InteractiveGame} interactiveGame
     * @returns {Promise<Command[]>}
     */
    async decideMoveAsync(interactiveGame) {
        const game = interactiveGame.toGame();
        const validCommands = game.validCommands();
        if (validCommands.length === 1) {
            this.lastSearch = { forced: true, chosen: [validCommands[0].toString()] };
            return [validCommands[0]];
        }
        const startTime = Date.now();
        const deadline = this.#deadline(game, startTime);
        const iterations = this.#iterationsFor(game);
        const observer = game.currentSide;
        const formationValues = this.#formationValues(game);
        const root = new IsmctsNode();
        let done = 0;
        while (done < iterations && Date.now() < deadline) {
            const sliceEnd = Math.min(deadline, Date.now() + this.args.sliceMs);
            while (done < iterations && Date.now() < sliceEnd) {
                this.iterate(game.determinize(observer), root, observer, formationValues);
                done++;
            }
            await new Promise(resolve => setTimeout(resolve, 0));
        }
        return this.#finishDecision(root, game, startTime);
    }

    /**
     * @param {Game} game
     * @param {number} iterations
     * @returns {IsmctsNode}
     */
    search(game, iterations = this.args.iterations) {
        const observer = game.currentSide;
        const formationValues = this.#formationValues(game);
        const root = new IsmctsNode();
        const deadline = this.#deadline(game, Date.now());
        for (let i = 0; i < iterations; i++) {
            this.iterate(game.determinize(observer), root, observer, formationValues);
            // checking the clock is cheap compared to an iteration, but do it every few anyway
            if (i % 16 === 15 && Date.now() >= deadline) break;
        }
        return root;
    }

    /**
     * Judged once, on the real position: a kill imagined by the search must not change the plan
     * @param {Game} game
     * @returns {{support: number, advance: Map<Side, number>}|null} see scoreFormation; null with
     *   the learned evaluation, which does not use it
     */
    #formationValues(game) {
        if (this.#weights) return null;
        const weight = this.args.formationFades ? shareOfUnitsNotEngaged(game) : 1;
        const sides = [game.currentSide, game.opposingSide(game.currentSide)];
        return {
            support: this.args.supportValue * weight,
            advance: new Map(sides.map(side =>
                [side, this.args.advanceValue * weight * eagernessToAdvance(game, side)])),
        };
    }

    #iterationsFor(game) {
        return game.currentPhase.requiresDeepThought() ? this.args.iterations : this.args.shallowIterations;
    }

    #deadline(game, startTime) {
        const { timeLimitMs, shallowTimeLimitMs } = this.args;
        const limit = game.currentPhase.requiresDeepThought() ? timeLimitMs : shallowTimeLimitMs ?? timeLimitMs;
        return limit === undefined ? Infinity : startTime + limit;
    }

    #finishDecision(root, game, startTime) {
        const commands = this.bestCommands(root, game);
        const millis = Date.now() - startTime;
        this.lastSearch = this.summarizeSearch(root, game, commands, millis);
        this.args.logfunction(root.toString(1));
        this.args.logfunction(`Best commands: ${commands.join(", ")}; iterations ${root.visits}; ` +
            `time ${millis / 1000}s; tree size ${root.size()}`);
        return commands;
    }

    /**
     * The choices at the root of the search, most visited first, with the value the search gave
     * each, from the point of view of the side that chose it: in [-1, 1], where 1 is a sure win.
     * A movement plan is shown with the moves it makes in this position.
     * @param {IsmctsNode} root
     * @param {Game} game the position searched
     * @param {Command[]} chosen
     * @param {number} millis
     * @returns {SearchSummary}
     */
    summarizeSearch(root, game, chosen, millis) {
        const describe = command => command instanceof PlanCommand
            ? `${command}: ${command.toMacroCommand(game).describe(game)}`
            : command.toString();
        const children = [...root.children.values()]
            .sort((a, b) => b.visits - a.visits)
            .map(child => ({
                command: describe(child.command),
                side: child.side.name,
                visits: child.visits,
                value: Number(child.value().toFixed(3)) + 0, // + 0 turns -0 into 0
                availability: child.availability,
            }));
        return {
            forced: false,
            chosen: chosen.map(c => c.toString()),
            iterations: root.visits,
            millis,
            treeSize: root.size(),
            settings: { ...this.args, logfunction: undefined, weights: this.#weights ? this.args.weights : undefined },
            children,
            tree: root.toString(2, Math.max(5, Math.floor(root.visits / 100))),
        };
    }

    /**
     * @param {Game} game a determinization, which will be modified
     * @param {IsmctsNode} root
     * @param {Side} observer
     * @param {{support: number, advance: Map<Side, number>}|null} formationValues see #formationValues
     */
    iterate(game, root, observer, formationValues) {
        let node = root;
        const exploration = this.args.explorationFactor * (this.args.explorationBySpread ? root.rewardSpread() : 1);
        while (!game.isTerminal()) {
            const side = game.currentSide;
            const [child, command, isNew] = node.select(side, this.candidateCommands(game, node), exploration);
            game.executeCommand(command);
            node = child;
            if (isNew) break;
        }
        // before the rollout, whose random moves break any formation
        const formation = formationValues === null ? 0 :
            scoreFormation(game, observer, formationValues.support, formationValues.advance);
        this.rollout(game);
        node.backPropagate(this.evaluate(game, observer, formation), observer);
    }

    /** @param {Game} game */
    rollout(game) {
        if (this.args.rollout === "none") return;
        for (let i = 0; i < this.args.rolloutLength && !game.isTerminal(); i++) {
            let command;
            if (this.args.rollout === "greedy") {
                command = this.greedy.decideMove(game)[0];
            } else {
                const commands = game.validCommands();
                command = commands[Math.floor(Math.random() * commands.length)];
            }
            game.executeCommand(command);
        }
    }

    /**
     * @param {Game} game
     * @param {Side} side
     * @param {number} formation score to add for the formation of the two sides (handmade evaluation)
     * @returns {number} the reward for side, in [-1, 1]
     */
    evaluate(game, side, formation = 0) {
        if (game.isTerminal()) {
            return game.gameStatus.side === side ? 1 : -1;
        }
        if (this.#weights) {
            return this.#learnedReward(game, side);
        }
        return Math.tanh((scoreMcts(game, side) + formation) / this.args.evaluationScale);
    }

    /**
     * @param {Game} game
     * @param {Side} side
     * @returns {number} 2p - 1, where p is the probability that side wins
     */
    #learnedReward(game, side) {
        const values = features(game, side);
        let logit = 0;
        for (let i = 0; i < values.length; i++) {
            logit += this.#weights[i] * values[i];
        }
        return Math.tanh(logit / 2);
    }

    /**
     * The sequence of commands to play in the real game: the most visited line, stopping
     * after a command whose outcome is random, before the side to move changes, and when
     * the line is no longer well explored.
     * @param {IsmctsNode} root
     * @param {Game} realGame
     * @returns {Command[]}
     */
    bestCommands(root, realGame) {
        const side = realGame.currentSide;
        const game = realGame.clone();
        const result = [];
        let node = root;
        while (true) {
            const commands = this.args.usePlans && offersMoves(game) ? this.plans : game.validCommands();
            const best = node.mostVisitedChild(side, commands);
            if (best === undefined) break;
            const [child, chosen] = best;
            if (result.length > 0 && child.visits < this.args.minChainVisits) break;
            const command = chosen instanceof PlanCommand ? chosen.toMacroCommand(game) : chosen;
            result.push(command);
            if (!command.isDeterministic()) break;
            game.executeCommand(command);
            if (game.isTerminal() || game.currentSide !== side) break;
            node = child;
        }
        if (result.length === 0) {
            throw new Error("The search produced no command");
        }
        return result;
    }

    toString() {
        const a = this.args;
        const plans = a.usePlans ? `plans=${a.wideningC}*n^${a.wideningAlpha} dev=${a.planDeviation}` : "no plans";
        const evaluation = a.evaluation === "learned" ? "evaluation=learned" :
            `evaluation=handmade, formation=${a.supportValue}/${a.advanceValue}${a.formationFades ? " fading" : ""}`;
        return `IsmctsPlayer(${a.iterations}, c=${a.explorationFactor}${a.explorationBySpread ? "*spread" : ""}, rollout=${a.rollout}/${a.rolloutLength}, ${evaluation}, ${plans}${a.note ? ", " + a.note : ""})`;
    }
}
