/*
 * A node of a single-observer Information Set MCTS tree (Cowling, Powley, Whitehouse 2012).
 *
 * The tree is "open loop": a node stands for the sequence of commands that leads to it,
 * not for a game state.  The game state is re-created in every iteration by replaying
 * the commands on a fresh determinization, so dice rolls and hidden cards can differ
 * from one visit to the next.  Two consequences:
 *
 *  - The side to move at a node is not fixed: after a combat, the dice decide whether
 *    the defender gets a retreat decision.  Children are therefore keyed by the side to
 *    move *and* the command, and each child knows which side chose it.
 *
 *  - A command is not always available when its parent is visited.  Each child counts
 *    how many times it was available ("availability"); UCB uses that count in place of
 *    the parent's visit count, so rarely-available commands are not over-explored.
 */

// before it has seen many rewards, a search supposes that they are this far apart
const PRIOR_SPREAD = 0.5;
const PRIOR_REWARDS = 10;

/**
 * @param {Side} side
 * @param {Command} command
 * @returns {string}
 */
export function childKey(side, command) {
    return `${side.name}|${command.key()}`;
}

export class IsmctsNode {
    /** @type {Map<string, IsmctsNode>} */
    children = new Map();
    visits = 0;
    availability = 0;
    /** Sum of rewards, from the point of view of the side that chose this node */
    score = 0;
    /** Only at the root, from the point of view of one side: the sums of the rewards and of their squares */
    rewardSum = 0;
    rewardSquares = 0;

    /**
     * @param {IsmctsNode|null} parent
     * @param {Command|null} command the command that leads from the parent to this node
     * @param {Side|null} side the side that chose the command
     */
    constructor(parent = null, command = null, side = null) {
        this.parent = parent;
        this.command = command;
        this.side = side;
    }

    /** @returns {number} */
    value() {
        return this.visits === 0 ? 0 : this.score / this.visits;
    }

    /**
     * @param {Side} side
     * @param {Command} command
     * @returns {IsmctsNode|undefined}
     */
    child(side, command) {
        return this.children.get(childKey(side, command));
    }

    /**
     * Chooses the command to play from this node, given the commands that are valid in
     * this iteration's game state.  Expands one untried command if there is any,
     * otherwise follows UCB over availability counts.
     * @param {Side} side the side to move in this iteration
     * @param {Command[]} validCommands
     * @param {number} explorationFactor
     * @param {() => number} random
     * @returns {[IsmctsNode, Command, boolean]} the chosen child; the command to play, taken from
     *   validCommands and not from the child, since in open loop the child was created in another
     *   game state; and whether the child was just created
     */
    select(side, validCommands, explorationFactor, random = Math.random) {
        const untried = [];
        let best = undefined;
        let bestCommand = undefined;
        let bestUcb = -Infinity;
        const available = [];
        for (const command of validCommands) {
            const child = this.child(side, command);
            if (child === undefined) {
                untried.push(command);
            } else {
                available.push([child, command]);
            }
        }
        for (const [child] of available) {
            child.availability++;
        }
        if (untried.length > 0) {
            const command = untried[Math.floor(random() * untried.length)];
            const child = new IsmctsNode(this, command, side);
            child.availability = 1;
            this.children.set(childKey(side, command), child);
            return [child, command, true];
        }
        for (const [child, command] of available) {
            const ucb = child.value() + explorationFactor * Math.sqrt(Math.log(child.availability) / child.visits);
            if (ucb > bestUcb) {
                bestUcb = ucb;
                best = child;
                bestCommand = command;
            }
        }
        return [best, bestCommand, false];
    }

    /**
     * @param {number} reward from the point of view of rewardSide, in [-1, 1]
     * @param {Side} rewardSide
     */
    backPropagate(reward, rewardSide) {
        let node = this;
        while (node !== null) {
            node.visits++;
            if (node.side !== null) {
                node.score += node.side === rewardSide ? reward : -reward;
            }
            if (node.parent === null) {
                node.rewardSum += reward;
                node.rewardSquares += reward * reward;
            }
            node = node.parent;
        }
    }

    /** @returns {number} at the root: the standard deviation of the rewards of the search so far */
    rewardSpread() {
        const squares = this.visits === 0 ? 0 : this.rewardSquares - this.rewardSum * this.rewardSum / this.visits;
        return Math.sqrt((squares + PRIOR_REWARDS * PRIOR_SPREAD * PRIOR_SPREAD) / (this.visits + PRIOR_REWARDS));
    }

    /**
     * The most visited child for one of the given commands
     * @param {Side} side
     * @param {Command[]} validCommands
     * @returns {[IsmctsNode, Command]|undefined} the child and the matching command from validCommands
     */
    mostVisitedChild(side, validCommands) {
        let best = undefined;
        for (const command of validCommands) {
            const child = this.child(side, command);
            if (child !== undefined && (best === undefined || child.visits > best[0].visits)) {
                best = [child, command];
            }
        }
        return best;
    }

    /** @returns {number} */
    size() {
        let result = 1;
        for (const child of this.children.values()) {
            result += child.size();
        }
        return result;
    }

    /**
     * @param {number} maxDepth
     * @param {number} minVisits
     * @returns {string}
     */
    toString(maxDepth = 1, minVisits = 0) {
        const lines = [];
        function traverse(node, depth) {
            if (depth > maxDepth || node.visits < minVisits) return;
            const label = node.command === null ? "root" : `${node.side.name}: ${node.command}`;
            lines.push(`${"  ".repeat(depth)}${label} ` +
                `v=${node.value().toFixed(3)} n=${node.visits} a=${node.availability}`);
            const sorted = [...node.children.values()].sort((a, b) => b.visits - a.visits);
            for (const child of sorted) {
                traverse(child, depth + 1);
            }
        }
        traverse(this, 0);
        return lines.join("\n");
    }
}
