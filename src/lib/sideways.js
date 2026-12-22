// Is a finger dragging a slider, or scrolling the page past it? dx, dy: how far it is from where it landed.
export const SLACK = 4 // px a finger may wobble before it means anything
export const GRAB = 26 // px around the thumb that hold on to it: landing there never scrolls

// null while it isn't clearly going sideways. Else how far the slider has to follow already: only the wobble is left out,
// so a quick first move isn't lost. It can still become a drag after going up or down a bit.
// A thumb moves in a curve, so a drag may go fairly steep, and steeper when it holds the slider's own thumb.
export function sideways(dx, dy, held = false) {
  const far = Math.abs(dx)
  return far < SLACK || far <= Math.abs(dy) * (held ? 0.5 : 0.8) ? null : dx - Math.sign(dx) * SLACK
}
