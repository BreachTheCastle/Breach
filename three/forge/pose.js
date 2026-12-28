/* The still pose for pictures.  A recipe's pose is one moment of one clip
   ({ clip, at }).  The live figure on the stage is moved by its own actor; this
   is a second actor over the same bones that only ever holds still.  It knows
   every clip the live one knows, the made ones too, and closes the fingers and
   turns the head the same way.

     const P = createPoser(F)
     P.hold(pose, gear, look)      puts the bones into that pose
     P.momentOf(act, gear)         { clip, at }: the telling moment of an entry of ACTS
     P.ready(gear)                 the clip a figure with these things stands in
     P.length(clip)                seconds                                       */

import { createActor } from "../engine/acts.js";

const PLAIN = "Idle_Loop";

export function createPoser(F) {
  let P = null;
  const actor = () => P || (P = createActor(F, { fidget: false, random: () => 0 }));

  /* back to standing, with nothing going on */
  function clear(gear) {
    const A = actor(), S = A.state;
    A.move(0);
    if (A.stanceNow !== "stand") A.stance("stand", { now: true });
    S.acts = []; S.queue = []; S.timers = []; S.plan = [];
    S.carry.clear();
    S.turns = { slash: 0, punch: 0, hurt: 0 };
    S.base.list = []; S.baseName = "";
    S.look = S.glance = null; S.lookYaw = S.lookPitch = 0;
    A.gear(gear);
    return A;
  }

  const N = {
    has: clip => actor().lib.has(clip),
    length: clip => actor().lib.has(clip) ? actor().lib.baked(clip).dur : 1,

    hold(pose, gear, look) {
      const A = clear(gear), S = A.state, clip = A.lib.has(pose.clip) ? pose.clip : PLAIN, b = A.lib.baked(clip);
      /* a move that is "still on the way" but never gets there: the actor leaves it alone */
      S.base.add({ b, t: Math.min(pose.at || 0, b.dur), from: 0, end: b.dur + 10, rate: 0, loop: false }, 0);
      S.baseName = "~held";
      A.look(look || null);
      for (let i = 0; i < 9; i++) A.update(0.1);
      F.root.updateMatrixWorld(true);
    },

    ready(gear) {
      const A = clear(gear);
      A.update(0.01);
      const n = A.state.baseName;
      return n && A.lib.has(n) ? n : PLAIN;
    },

    /* Runs the move on the quiet actor and reads which clip carries its moment
       of contact.  Stances and walks give the loop they settle into. */
    momentOf(act, gear) {
      const A = clear(gear), S = A.state;
      A.update(0.01);
      let out = null;
      try {
        act.run(A);
        const a = S.acts[S.acts.length - 1];
        if (a && a.list) {
          const hit = a.hits[0];
          let seg = a.list[0];
          for (const s of a.list) if (s.start <= hit) seg = s;
          out = { clip: seg.e.b.name, at: Math.max(0, Math.min(seg.e.b.dur, seg.e.from + (hit - seg.start) * seg.e.rate)) };
        } else {
          for (let i = 0; i < 160 && (i < 4 || S.baseName[0] === "~" || S.timers.length); i++) A.update(0.1);
          const top = S.base.top;
          if (top && top.g) { const b = (top.g.u > 0.5 ? top.g.b : top.g.a); out = { clip: b.name, at: b.dur * 0.25 }; }
          else if (top) out = { clip: top.b.name, at: top.loop ? 0 : top.t };
        }
      } catch (e) { console.warn("The Forge could not read the pose of " + act.id, e); }
      clear(gear);
      if (!out || !out.clip || !A.lib.has(out.clip)) return null;
      return { clip: out.clip, at: Math.round(out.at * 100) / 100 };
    },
  };
  return N;
}
