// How the two scenes of a transition look in the fast engine (the browser engine uses
// @remotion/transitions for the same types).
/** How the leaving and arriving scenes look at progress p (0 to 1) of a transition. */
export function transitionStyles(type, p) {
  switch (type) {
    case 'slide-left': return [{ transform: `translateX(${-100 * p}%)` }, { transform: `translateX(${100 * (1 - p)}%)` }];
    case 'slide-right': return [{ transform: `translateX(${100 * p}%)` }, { transform: `translateX(${-100 * (1 - p)}%)` }];
    case 'slide-up': return [{ transform: `translateY(${-100 * p}%)` }, { transform: `translateY(${100 * (1 - p)}%)` }];
    case 'slide-down': return [{ transform: `translateY(${100 * p}%)` }, { transform: `translateY(${-100 * (1 - p)}%)` }];
    case 'wipe': return [{}, { clipPath: `inset(0 ${(100 * (1 - p)).toFixed(3)}% 0 0)` }];
    case 'zoom': return [{ transform: `scale(${1 + 0.25 * p})`, opacity: 1 - p }, { transform: `scale(${0.85 + 0.15 * p})`, opacity: p }];
    default: return [{}, { opacity: p }];
  }
}
