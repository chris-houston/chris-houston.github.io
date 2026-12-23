/**
 * How the hero is composed for the window it is in (stage.css asks the same questions of the same sizes).
 * From 1100px wide it is the desktop's board. Narrower, it is one of two compositions: upright (a phone, a tablet held
 * upright) it stacks, and on its side (a phone turned, a small wide window) it is the desktop's composition in the room
 * there is. In both the dock is a row to touch that scrolls sideways when it does not fit.
 */
export const NARROW = '(max-width: 1099px)';
export const STACKED = '(max-width: 1099px) and (max-aspect-ratio: 1249/1000), (max-width: 480px)';
/** On its side and too low for the desktop's composition: the name is at the top of its column, as upright, beside the phones. */
export const LOW = '(min-width: 481px) and (max-width: 1099px) and (max-height: 500px) and (min-aspect-ratio: 5/4)';
