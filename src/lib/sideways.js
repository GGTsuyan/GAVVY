// Is a finger dragging a slider, or scrolling the page past it? dx, dy: how far it is from where it landed.
export const SLACK = 5 // px a finger may wobble before it means anything

// null while it isn't clearly going sideways. Else how far the slider has to follow already: only the wobble is left out,
// so a quick first move isn't lost. It can still become a drag after going up or down a bit.
export function sideways(dx, dy) {
  const far = Math.abs(dx)
  return far < SLACK || far <= Math.abs(dy) ? null : dx - Math.sign(dx) * SLACK
}
