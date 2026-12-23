import { features, weightVector } from "./features.js";
import { withoutGivingUpAttacks } from "./good_attacks.js";
import { GreedyPlayer } from "./greedy_player.js";
import { IsmctsNode } from "./IsmctsNode.js";
import { LEARNED_WEIGHTS } from "./learned_weights.js";
import { makePlans, offersMoves, PlanCommand } from "./movement_plans.js";
import { likelyOrders } from "./order_choice.js";
import {
    eagernessToAdvance, needToOpenTheBattle, scoreFormation, scoreMcts, shareOfUnitsNotEngaged,
} from "./score.js";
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
 * @typedef {Object} FormationValues see scoreFormation
 * @property {number} support
 * @property {Map<Side, number>} advance
 * @property {Map<Side, number>} looseAdvance
 * @property {number} banner for each banner won, less those lost: see bannerInRows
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
        /** learned evaluation: what each row a unit advances adds to the logit, if its side must open the
         *  battle (see needToOpenTheBattle).  The weights alone leave the stronger side in its line */
        learnedAdvanceValue: 0.1,
        /** learned evaluation: while a side must open the battle, each banner adds as much as this many rows of
         *  advance, for both sides.  Without it the AI marches past an easy kill */
        bannerInRows: 4,
        /** the search does not end a battle phase while there is a good attack: see withoutGivingUpAttacks */
        takeGoodAttacks: false,
        /** handmade evaluation: material score that maps to a reward of tanh(1) ~ 0.76 */
        evaluationScale: 300,
        /** material score of each supported unit (a lost block is 10): see scoreFormation */
        supportValue: 5,
        /** material score of each row a unit advances, up to the middle of the board; less for
         *  the weaker side: see eagernessToAdvance */
        advanceValue: 5,
        /** material score of each row for a unit that is not supported, if its side must open the battle:
         *  see needToOpenTheBattle.  With 0 the stronger side wastes its turns behind its line */
        looseAdvanceValue: 5,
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
        /** progressive widening of the orders below the root: a node visited n times offers the
         *  (n+1)^orderWideningAlpha most likely ones (see likelyOrders).  1: all, always */
        orderWideningAlpha: 1,
        /** this share of a search for the card to play is divided equally among the cards in hand.  A card starts
         *  low until the search finds good orders and moves for it: without this, a card that allows a kill
         *  may be dropped after a dozen visits, before the attack is found */
        fairCardShare: 0,
        /** probability that a plan > 0 deviates from the heuristic for each unit;
         *  0.6 won 62/100 against greedy on twoOnTwoMelee, against 44/100 without plans */
        planDeviation: 0.6,
        /** plans do not move a unit away from the enemy without a reason: see mayFallBack */
        holdGround: true,
        /** a plan that moves nobody, when nobody can attack, plays plan 0 instead: see playPlan */
        moveSomeone: false,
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
        this.plans = makePlans(this.args.maxPlans, this.args.planDeviation, this.args.holdGround,
            this.args.moveSomeone);
    }

    /**
     * The commands the search chooses from at a node: plans instead of single moves in
     * movement phases, and the most likely orders, as many as progressive widening allows
     * @param {Game} game
     * @param {IsmctsNode} node
     * @returns {Command[]}
     */
    candidateCommands(game, node) {
        let commands = withoutWastedCards(game, game.validCommands());
        if (this.args.takeGoodAttacks) commands = withoutGivingUpAttacks(game, commands);
        if (!this.args.usePlans || !offersMoves(game, commands)) {
            // the root decides the real orders: there all of them get a chance
            return this.args.orderWideningAlpha >= 1 || node.parent === null ? commands :
                likelyOrders(game, commands, Math.ceil(Math.pow(node.visits + 1, this.args.orderWideningAlpha)));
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
     * @returns {FormationValues} in points of material for the handmade evaluation, in logits for the
     *   learned one, which has its own weight for support
     */
    #formationValues(game) {
        const weight = this.args.formationFades ? shareOfUnitsNotEngaged(game) : 1;
        const sides = [game.currentSide, game.opposingSide(game.currentSide)];
        if (this.#weights) {
            const advance = new Map(sides.map(side =>
                [side, this.args.learnedAdvanceValue * weight * needToOpenTheBattle(game, side)]));
            // at most one side must open the battle
            const banner = this.args.bannerInRows * Math.max(...advance.values());
            return { support: 0, advance, looseAdvance: advance, banner };
        }
        return {
            support: this.args.supportValue * weight,
            banner: 0, // scoreMcts counts the banners
            advance: new Map(sides.map(side =>
                [side, this.args.advanceValue * weight * eagernessToAdvance(game, side)])),
            looseAdvance: new Map(sides.map(side =>
                [side, this.args.looseAdvanceValue * weight * needToOpenTheBattle(game, side)])),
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
     * @param {FormationValues} formationValues see #formationValues
     */
    iterate(game, root, observer, formationValues) {
        let node = root;
        const exploration = this.args.explorationFactor * (this.args.explorationBySpread ? root.rewardSpread() : 1);
        while (!game.isTerminal()) {
            const side = game.currentSide;
            let candidates = this.candidateCommands(game, node);
            if (node === root) candidates = this.#neglectedCard(root, side, candidates) ?? candidates;
            const [child, command, isNew] = node.select(side, candidates, exploration);
            game.executeCommand(command);
            node = child;
            if (isNew) break;
        }
        // before the rollout, whose random moves break any formation
        const formation = scoreFormation(game, observer, formationValues.support, formationValues.advance,
            formationValues.looseAdvance);
        this.rollout(game);
        const banners = formationValues.banner *
            (game.bannersLostBy(game.opposingSide(observer)) - game.bannersLostBy(observer));
        node.backPropagate(this.evaluate(game, observer, formation + banners), observer);
    }

    /**
     * @param {IsmctsNode} root
     * @param {Side} side
     * @param {Command[]} commands
     * @returns {Command[]|undefined} the least visited card, alone, if it had less than its part of
     *   fairCardShare; undefined if there is none, or if the choice is not among cards
     */
    #neglectedCard(root, side, commands) {
        if (this.args.fairCardShare === 0 || !commands.every(command => command.card)) return undefined;
        const visits = commands.map(command => root.child(side, command)?.visits ?? 0);
        const least = Math.min(...visits);
        return least < root.visits * this.args.fairCardShare / commands.length ?
            [commands[visits.indexOf(least)]] : undefined;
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
     * @param {number} formation score to add for the formation of the two sides, and for the banners
     * @returns {number} the reward for side, in [-1, 1]
     */
    evaluate(game, side, formation = 0) {
        if (game.isTerminal()) {
            return game.gameStatus.side === side ? 1 : -1;
        }
        if (this.#weights) {
            return this.#learnedReward(game, side, formation);
        }
        return Math.tanh((scoreMcts(game, side) + formation) / this.args.evaluationScale);
    }

    /**
     * @param {Game} game
     * @param {Side} side
     * @param {number} formation
     * @returns {number} 2p - 1, where p is the probability that side wins
     */
    #learnedReward(game, side, formation) {
        const values = features(game, side);
        let logit = formation;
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
        const evaluation = a.evaluation === "learned" ? `evaluation=learned, advance=${a.learnedAdvanceValue}` :
            `evaluation=handmade, formation=${a.supportValue}/${a.advanceValue}/${a.looseAdvanceValue}` +
            (a.formationFades ? " fading" : "");
        return `IsmctsPlayer(${a.iterations}, c=${a.explorationFactor}${a.explorationBySpread ? "*spread" : ""}, rollout=${a.rollout}/${a.rolloutLength}, ${evaluation}, ${plans}${a.note ? ", " + a.note : ""})`;
    }
}
