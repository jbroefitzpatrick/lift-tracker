# Figure refinement pass (cloud)

End goal (set by the user 2026-12-17): accurate human figures whose muscles track the body as they
would move in real time. Every pass moves toward that: better human form (proportions, smooth
limbs and joints, natural head and hand poses), motion that follows the app's cues and steps, and
muscles that stay attached to the limb they belong to, change shape with the joint (a biceps
shortens and bulges as the elbow bends), and never pop in or out.

The body comes first (the user, 2026-12-27): every pass must leave the figure looking more like a
human body, not a set of capsules. Forms flow into each other the way flesh does (the buttock into
the lower back and the back of the thigh, the shoulder into the chest and arm), keep their volume
as joints move (stretched long and flat, gathered short and full), and have no lumps, pills,
corners or stuck-on pads. Judge it at app size and up close (kb.html z=2 to 3), and from behind
and three-quarter views (y270, y300), not only the set views. A pass that only fixes motion or
checks has not met the goal: also make one visible improvement to the body's shape.

Scope: every figure (key lifts in js/figure-lifts.js, side figures in js/figure-side.js, simple
moves in js/figure-moves.js) and the drawing code in js/figure.js. Do not change the form checks in
js/figure-lifts.js unless a check breaks. Read CLAUDE.md first: its rules apply (CRLF files, no
emoji, plate look, sw.js VERSION).

The figures are SVG only (js/figure.js draws them). The 3D body work (sculpt, X and Y Bot, WebGL)
was scrapped by the user on 2026-12-23: do not bring back figure-gl.js, body-pose.js, three.js or
tools/body/, and ignore the 3D entries in refine-log.md.

Issues the user has seen in the figures (check these first and keep them fixed):
- Half reps: every rep shows the full range, top to bottom.
- Bars and handles going into the body (chest, neck, thighs, head).
- Pull-ups and chin-ups: both hands use the same grip (overhand for pull-ups, underhand for
  chin-ups), never one of each.
- Hands do not close round the bar or handle.
- Worked muscles not tinted where the bank says they work, or tints spilling past the muscle.
- Motion that looks too slow for the lift.
- Wrong overlaps: a part drawn on the wrong side of another, such as the neck in front of the head,
  the far arm over the chest seen from an angle, a near arm or leg hidden behind the body, or crossed
  limbs in the wrong order. Run `node tools/figures/overlap.mjs` (below) and turn the camera all
  round in gd.html renders.
- Features stuck on rather than part of the body (balls, caps, lumps with their own outline). Body
  shape belongs in the surfaces: the female breast is a smooth rise in the trunk's surface under the
  pec, not a separate form, and must stay that way.

How the body is built (body rework, merged 2026-12-25): the trunk is one surface lofted from oval
rings (`TR`, `trunkS`); the head is a featureless skull lofted the same way, with the neck its own
part drawn under both the trunk and the head; joints are flush fills; muscles are patches drawn on
the surface of their part (`patch` with [t, deg] outlines, `limbS`, `seam` for grooves such as the
abs' tendon lines); `opts.tint` colours muscles one by one and every muscle shape carries
`data-m`, so the figure can stand in for the recovery map with tappable muscles. Each arm is drawn
on the near or far side of the trunk by a line-of-sight test, not by depth alone.

## Branch (read this first)
All work happens on the `figure-refine` branch. Never commit to, push to or merge into main, and
never deploy. The user reviews the branch and merges it.
1. `git fetch origin`. If origin/figure-refine exists, check it out and `git merge origin/main`
   (keep main's version of anything outside js/figure*.js, tools/figures/ and sw.js if it conflicts;
   if a figure file conflicts, prefer main and redo the pass's change on top). If it does not exist,
   create it from origin/main.
2. Do the pass below.
3. Commit with a short message naming the rotation lift and the main fixes, then
   `git push origin figure-refine`. If nothing changed, still commit and push the log entry.

## Tools (all in tools/figures/, run from the repo root)
- `cd tools && npm install` once per run (acorn, for tools/undefs.mjs).
- `node tools/figures/prep.mjs` builds out/fig-bundle.js and out/muscles.js for the render pages.
  Rerun after every change to js/figure*.js.
- `tools/figures/shot.sh NAME W H 'PAGE'` screenshots a page to tools/figures/out/NAME.png
  (headless Chrome; set CHROME if it is not found; if no Chrome can be installed, rely on the
  numeric checks and say so in the log). Pages:
  - `kb.html?w=640&b=female#id:View:phase,...` big poses, 2 per row (W 1300, H rows*484+10).
    View can be a yaw, y0 to y359 (0 side, 90 front, 270 behind); z=2 zooms, cy=-10 moves down.
  - `strip2.html?n=16#id:View,...` frames of a rep, 8 per row (W 1420, H ids*2*152+10)
  - `kl.html#id,...` all key lifts small; `gd.html?p=0.5#id,...` 7 camera angles per move
  - `fr2.html?w=280#id:View:a-b` frames a to b
  Views are the names in each figure's `views` list (Front, Side, Angle, Back).
- `node tools/figures/viewer.mjs` builds out/viewer.html, the full viewer of every figure.
- `node tools/undefs.mjs js/figure.js js/figure-side.js js/figure-moves.js js/figure-lifts.js js/figure-view.js`
- The browser tests in tests/ are not in the repo, so the cloud pass cannot run them. The user
  runs them (figv, overflow, v36) before merging.
- tools/figures/out/ is not committed. Look at the images you make; do not commit them.

## Each pass
1. Read tools/figures/refine-log.md to see what earlier passes did. Pick the next lift in the
   rotation below that the log has not covered most recently.
2. Run prep.mjs, then render the rotation lift in every view, both builds (kb.html and strip2.html).
3. Make focused fixes to the rotation lift, judged against these goals:
   - Muscles look like part of the body: smooth, inside the limb outline unless they are a body
     form (glutes, calves, chest, upper traps, shoulder cap), no lumps or stuck-on capsules.
   - Nothing pops in or out between neighbouring frames; tints fade smoothly.
   - Worked muscles (bank primary and secondary) are clearly readable in at least one view.
   - The manikin reads as human: proportions, joints, head direction.
   - Both builds look right: male (flat pectoral plate, narrower hips) and female (a smooth rise in
     the chest with the pec over it, narrower waist, wider hips). Check both with kb.html?b=female.
   - Smooth features: no balls, caps or lumps stuck on with their own outline. Shape the surface
     (trunk rings, limb profiles) instead of adding forms on top.
   - Plate look: chalk body, #1f5fbf main, #9fb6d6 supporting, dark outlines.
   A fix must hold for every key lift, so re-render all of them small (kl.html) after a change.
4. Do the sweep below.
5. Run undefs and every numeric check. If a change breaks something, revert it and log why.
6. Bump VERSION in sw.js only if `git diff origin/main -- sw.js` does not already show a bump.
7. Append a dated entry to tools/figures/refine-log.md: lift, what looked wrong, what changed,
   check results, what is next. Then commit and push as above.

Every pass also sweeps every exercise (key lifts, side figures and simple moves), not just the
rotation lift. Run these and fix what they flag:
   - `node tools/figures/pose-check.mjs all`: joint angles of each figure against a recorded-style motion
     clip of the same exercise (TalkToFit 3D Exercises, MIT; reference in pose-ref.json, matches in
     clip-map.json). It lists gaps of 20 degrees or more in the joints that move, and in trunk lean, at the
     start and far end of the rep and over its range. Each pass, take the rotation lift plus the three
     highest gap scores that earlier passes have not handled, and move their poses toward the clip.
     The app's cues and steps win where they disagree (a squat to parallel, a full curl), and gear can
     change a pose: log a gap you leave on purpose, with the reason, so later passes skip it. The middle
     of the rep is rougher (the clip is timed differently), so weigh the start, far end and range most.
     Do not rerun pose-ref.mjs: it downloads the clips, and pose-ref.json only changes with clip-map.json.
   - `node tools/figures/rom.mjs all`: range of motion per move. Compare each move's main joint with a
     full rep (curl elbow about 140, pushdown and lying extension about 110, leg extension about 90,
     leg press knee to about 110, squats to parallel or below, raises to shoulder height, shrugs
     about 8 cm at the hands). Joint angles miss sideways and turning motion (flyes, abduction,
     rotation, twists): check those in strip2.html renders at both ends of the rep.
   - Gear depth: pads, benches, seats and boxes must sit in front of the body where they are nearer the
     camera (a preacher pad from the front, a seat back from behind) and behind it otherwise, at every
     angle. Boxes are placed by figure.js hides(); look at Front, Side, Angle and Back strips of every
     move with a box.
   - Alternating moves (ALT in figure-moves.js, matching bank.js ALTERNATING, and any move whose arms or
     legs would cross) work one side at a time; limbs never pass through each other.
   - Isolation moves move only the joints they should: a shrug lifts the shoulders, not the trunk,
     neck or head; a calf raise moves the ankles, not the knees.
   All checks are node scripts in tools/figures/:
   - jump2.mjs, clear-check.mjs, flick.mjs all (repeating flips only), limbs.mjs.
   - side-check.mjs, lifts-check.mjs, nancheck.mjs (must stay 0 NaN).
   - overlap.mjs: parts drawn on the wrong side of each other, found by line of sight from each part's
     bone to the camera. Run `overlap.mjs keys male 30` and `overlap.mjs keys female 30` (key lifts,
     camera turned all round, must stay 0) and `overlap.mjs all male` (every move; slow, about 5
     minutes). Fix anything new; the known cases are crossed limbs in a few stretches, where one
     depth per part cannot be right for the whole limb.
   - boxclip.mjs: body inside boxes or rods. Anything over about 5 cm that is not a seat or pad
     contact is a clip to fix. Equipment must never vanish behind the body.
   - forescan.mjs: forearms tilted sideways over 25 degrees in presses.
   - muscvis.mjs all (slow, about 7 minutes): worked-muscle area per frame. A "dip" that
     is not natural occlusion (a limb in front) means a muscle disappears: fix it in figure.js.
   - Every pass, pick one area of the figure itself to make more lifelike (for example hands,
     feet, neck and traps, shoulder joint, knee shape, muscle shape changing with joint angle), do
     it for both builds, and check it on every key lift.

Keep each pass thorough but lean: the user watches their usage. Never touch main or deploy. If nothing clearly needs fixing, log "no change", commit and push the log, and stop. Spend up to about
60 minutes per pass: the rotation lift in detail, then the sweep.

Rotation: deadlift, back-squat, bench-press, rdl, ohp, bb-row, pullup, hip-thrust, front-squat,
goblet-squat, hack-squat, bulgarian-split-squat, incline-bench, close-grip-bench, decline-bench,
pushup, incline-pushup, decline-pushup, diamond-pushup.

Also run cues-side.mjs and cues.mjs every pass: motion must match the app cues and steps
(bar to the chest, lockout at the top, full range). Check the apparatus (frames, levers, cables)
sits where the real machine would, not just the pads.
