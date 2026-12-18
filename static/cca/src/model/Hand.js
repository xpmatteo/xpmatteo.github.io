import { CardPile } from "./card_pile.js";

/** The cards of a player, always sorted */
export class Hand extends CardPile {
    /** @param {Card[]} cards */
    constructor(cards) {
        super(cards);
        this._sortCards();
    }

    /** @param {Card} card */
    add(card) {
        super.add(card);
        this._sortCards();
    }

    _sortCards() {
        this.cards.sort((a, b) => a.order - b.order);
    }

    clone() {
        return new Hand(this.cards);
    }

    at(index) {
        return this.cards[index];
    }
}
