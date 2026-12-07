// Example of an object module (template for every new object, workshop/ACCEPTANCE.md).
// default (ctx) => ({ hero, anim(tl), duration }). anim sets the whole state from tl, nothing remembers anything.
import * as HD from '/workshop/engine/heroes.js';

export default function (ctx) {
  const clock = HD.wallclock();
  clock.g.position.y = 1.2;
  ctx.g.add(clock.g);
  return {
    hero: clock.g,
    duration: 3,
    anim(tl) { clock.set(4 + tl * 0.4, tl * 20); },   // motion: the hands move
  };
}
