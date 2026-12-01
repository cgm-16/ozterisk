export type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type Language = "en" | "ko";
export type GameMode = "endless" | "classic" | "riichi";
export type GamePhase =
  | "title"
  | "answering"
  | "feedback"
  | "overflow"
  | "gameOver";

export type FaceKind = "wild" | "odd" | "even" | "low" | "high";

// A digit tile, or a face tile standing for a set of digits (product.md §1.4a).
// Face tiles exist in Classic only.
export type FaceSet = { face: FaceKind } | { face: "nbr"; centre: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 };
// What a tile shows and stands for, apart from its identity.
export type TileValue = { digit: Digit } | FaceSet;
export type Tile = { id: string; isNew: boolean } & TileValue;

export interface Equation {
  left: number;
  right: number;
  product: number;
}

export interface RoundResult {
  kind: "correct" | "incorrect";
  /** The product on a correct answer; the spelled number on an incorrect all-digit answer; null when an incorrect answer holds a face tile. */
  submittedValue: number | null;
  correctValue: number;
  submittedTiles: Tile[];
  rewardTileIds: string[];
  /** Set when this round's overflow discard completed; the round then advances on its own (§1.7). */
  discarded?: boolean;
  /** Set when this feedback banked a ride, by Tsumo or the ride limit. */
  banked?: { pot: number; byLimit: boolean };
  /** Set when this answer busted a ride: the pot it lost (0 if no answers yet). */
  bust?: { pot: number };
  /** The rail tile the Riichi lock dropped instead of opening an overflow. */
  lockedDiscard?: Tile;
}

export interface RiichiRide {
  /** Correct answers in this ride. */
  answers: number;
  pot: number;
}

export interface RiichiState {
  points: number;
  bestTsumo: number;
  ride: RiichiRide | null;
}

export interface GameState {
  phase: GamePhase;
  mode: GameMode;
  equation: Equation | null;
  inventory: Tile[];
  selectedTiles: Tile[];
  pendingDiscards: string[];
  score: number;
  round: number;
  totalRounds: number;
  currentStreak: number;
  longestStreak: number;
  lastResult: RoundResult | null;
  /** Set exactly when mode is "riichi". */
  riichi?: RiichiState;
}

export type GameAction =
  | { type: "START_RUN"; mode: GameMode; equation: Equation; inventory: Tile[] }
  | { type: "SELECT_TILE"; tileId: string }
  | { type: "RETURN_TILE"; tileId: string }
  | { type: "SUBMIT_CORRECT"; rewardTiles: Tile[] }
  | { type: "SUBMIT_INCORRECT" }
  | { type: "TOGGLE_DISCARD"; tileId: string }
  | { type: "NEXT_ROUND"; equation: Equation }
  | { type: "RESTART_RUN"; equation: Equation; inventory: Tile[] } // keeps state.mode
  | { type: "CLEAR_SELECTION" }
  | { type: "DECLARE_RIICHI" }
  | { type: "CALL_TSUMO" };

export type RandomSource = () => number; // Contract: 0 <= value < 1
export type TileIdFactory = () => string;
