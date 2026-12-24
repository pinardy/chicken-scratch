/** Kept apart from the workshop itself, because the app needs this much before it is loaded. */
export interface Place {
  view:
    | 'list'
    | 'edit'
    /** Trying out a level from inside the editor. */
    | 'try'
    /** Playing one from the list. */
    | 'play'
    /** Someone else's level, from a link. */
    | 'link'
    | 'link-play';
  /** Which of the player's own levels. */
  id?: string;
  tab?: 'share';
  /** The level in the link. It lives in the address, not in the history entry. */
  code?: string;
  /** This was opened from the screen before it, so the browser's own "back" leads there. */
  up?: boolean;
}

/** What a level link has after the address of the game. */
export const LINK_PREFIX = '#l=';
