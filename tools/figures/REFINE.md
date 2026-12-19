# Figure refinement pass (cloud)

End goal (set by the user 2026-12-17): accurate human figures whose muscles track the body as they
would move in real time. The target look (user's reference image, 2026-12-17) is a smooth, sculpted,
light grey, faceless mannequin with soft shading and no outlines, real hands and feet, dark fitted
shorts, and each worked muscle as one flat, anatomically shaped patch on the skin in the app's blue
(the user rejected orange).

Every figure is drawn as a 3D body with WebGL, posed from the same solved joints as the SVG manikin
(js/figure.js, now only the fallback for phones without WebGL: do not spend passes on its shape).

The app (since 2026-12-19) keeps the SVG figures: the user approves a 3D body before the app uses
one. Never change GL_APP in js/figure-view.js; `?body3d` in the app's address shows the 3D figures
there for checking.

The 3D bodies the passes refine:
- The sculpt (assets/body-sculpt.bin): a free sculpted mannequin with Mixamo's auto-rig on the body
  and tools/body/mannequin.mjs's rig on the hands. The user wants it more refined, more natural and
  more human-like. Its rigged rest mesh is tools/body/sculpt-src.bin.
- Mixamo's X Bot (male) and Y Bot (female): assets/body-male.bin and body-female.bin. Their rigged
  rest meshes are tools/body/male-src.bin and female-src.bin when those are in the repo (the user
  decides, because of Mixamo's terms); if they are not, work on the sculpt only and leave the bots'
  files alone. The FBX sources are never in the repo.

How the pieces fit:
- Motion: the joint solvers (js/figure-lifts.js key lifts, js/figure-side.js, js/figure-moves.js)
  are the source of every pose, and the tools/figures checks still apply to them. Do not change the
  form checks in js/figure-lifts.js unless a check breaks.
- Posing: js/body-pose.js poses any body from those joints (bone frames, grips, dual quaternion
  skinning). It serves all three bodies: a change there must keep the bots right too.
- Drawing: js/figure-gl.js (three.js renderer, skin shader with the muscle and clothes fields,
  simple gear, camera framing). js/figure-view.js picks 3D or SVG and makes the thumbnails.
- The build: `node tools/body/build.mjs sculpt` (and `male`, `female` when their -src.bin files
  are there). Without the local sources (always, in the cloud) each starts from its
  tools/body/<which>-src.bin, the rigged rest mesh (do not edit or regenerate those), and runs
  finishBody() in tools/body/bot.mjs (limbs to the app's lengths, head size) and the muscle fields
  in tools/body/muscles.mjs. Shape and weight work goes in finishBody() (or functions it calls, per
  body where it differs): rest positions, normals and weights can all be changed there. Rebuild
  every body you can after a change and commit the assets/body-*.bin files with it.
Read CLAUDE.md first: its rules apply (CRLF files, no emoji, plate look, sw.js VERSION).
Machines and gear stay as simple shapes for now (the user asked to focus on the body).

## Branch (read this first)
All work happens on the `figure-refine` branch. Never commit to, push to or merge into main, and
never deploy. The user reviews the branch and merges it.
1. `git fetch origin`. If origin/figure-refine exists, check it out and `git merge origin/main`
   (keep main's version of anything outside js/figure*.js, js/body-pose.js, tools/figures/,
   tools/body/, assets/body-sculpt.bin and sw.js if it conflicts; if one of those conflicts, prefer
   main and redo the pass's change on top). If it does not exist, create it from origin/main.
2. Do the pass below.
3. Commit with a short message naming the body area, the rotation lift and the main fixes, then
   `git push origin figure-refine`. If nothing changed, still commit and push the log entry.

## Tools (run from the repo root)
- `cd tools && npm install` once per run (acorn, for tools/undefs.mjs).
- 3D body:
  - `node tools/body/build.mjs sculpt` after any change to tools/body/*.mjs (it installs three.js
    and meshoptimizer in a temp folder the first time).
  - `bash tools/body/shot.sh NAME W H 'render.html?...#...'` screenshots the 3D render page to
    tools/figures/out/NAME.png. It starts `node tools/body/serve.mjs` (WebGL pages need http) and
    runs headless Chrome with SwiftShader (software WebGL). Page options:
    `render.html?w=400&h=300&b=sculpt#id:View:phase,id:yaw:pitch:phase,...` (any figure id; View is
    a name from the figure's views list). `b=male+sculpt+female` draws each item on every body
    listed, side by side: use it to compare the sculpt with the bots. `m=glutes+lats` and `m2=...`
    paint chosen muscles (main, also worked) to check their shapes; `zoom=6&at=s.1.hand` (or
    `at=hipC`, `at=shC`, `at=head`) for close-ups; `np=1` hides bar plates; `play` loops the figures
    as the app plays them. Look at what you render, at app size (about 320 by 240) as well as large.
  - `node tools/body/check.mjs [ids]`: poses 9 frames of every figure on every body and flags
    throws, NaN, and limbs stretched past 1.45 or squashed under 0.7 of the mesh's length.
- Motion checks (all in tools/figures/, unchanged): `node tools/figures/prep.mjs` first, then
  rom.mjs all, jump2, clear-check, flick all, limbs, side-check, lifts-check, nancheck, boxclip,
  forescan, cues, cues-side.
- `node tools/undefs.mjs` on every changed js file (typed arrays such as Float32Array show as
  unresolved: that is the checker, not the code).
- The browser tests in tests/ are not in the repo, so the cloud pass cannot run them. The user
  runs them (figv, overflow, v36) before merging.
- tools/figures/out/ is not committed. Look at the images you make; do not commit them.

## Each pass
1. Read tools/figures/refine-log.md to see what earlier passes did. Pick the next area in the
   sculpt queue below that the log has not finished, and the next lift in the rotation.
2. Render the sculpt next to X Bot (`b=male+sculpt`, when the bots' files are there) on every key lift at several phases, small and
   large, plus close-ups of the area you are working on. Write down what looks least human first.
3. Sculpt improvement (required every pass, this is the main work): a real, visible step on the
   queue area. Big areas are done gradually: one solid step per pass, and the log says what is left.
   Render before and after, and re-render every key lift small after the change
   (`render.html?w=320&h=240&b=sculpt#back-squat:Angle:0.99,...`): a fix must hold for all of them.
4. Rotation lift on the sculpt, judged against the target look: worked muscles (bank primary and
   secondary) clearly readable in at least one view, hands holding the gear the way the cues say,
   no skin through gear or through other skin, no tears or folds, head and gaze as the cues say.
5. Sweep: run check.mjs and the motion checks, and fix what they flag. A body-pose.js change must
   leave the bots as they were or better: render them too.
6. Run undefs and every check. If a change breaks something, revert it and log why.
7. Bump VERSION in sw.js only if js/ changed and `git diff origin/main -- sw.js` does not already
   show a bump.
8. Append a dated entry to tools/figures/refine-log.md: queue area, what looked wrong, what changed,
   what is left of the area, the rotation lift, check results (name any check not run and why),
   what is next. Then commit and push as above.

Motion rules the sweep keeps:
   - `node tools/figures/rom.mjs all`: range of motion per move (curl elbow about 140, pushdown and
     lying extension about 110, leg extension about 90, leg press knee to about 110, squats to
     parallel or below, raises to shoulder height, shrugs about 8 cm at the hands).
   - Alternating moves (ALT in figure-moves.js, matching bank.js ALTERNATING) work one side at a time;
     limbs never pass through each other.
   - Isolation moves move only the joints they should.
   - boxclip.mjs: body inside boxes or rods over about 5 cm that is not a seat or pad contact is a
     clip to fix.

Never touch main or deploy. Every pass ships at least one visible improvement to the sculpt (step
3, at minimum). A pass with no code change is a failed pass: it is only acceptable when every
attempted change broke a check and was reverted, and the log then says what was tried and why it
failed. Spend up to about 90 minutes per pass: the sculpt improvement first, then the rotation
lift, then the sweep. If time runs out, log which checks were skipped so the next pass runs them
first.

Sculpt queue (step 3), in order. The user's words: more refined, more natural, more human-like.
0. First, the problems the user saw on 2026-12-19, on the sculpt and the bots, until each is gone:
   - Grips that do not close round the bar (fingers open, bar outside the fist, thumb sticking out).
   - Strange shading where the body bends, worst at the shoulders: creases, faceting, dark streaks,
     torn skin (weights, normals turned by the skinning, folds).
   - The black of the shorts showing past the shorts' edges (shorts field and its edge in the skin
     shader in js/figure-gl.js; also where the field is wrong on the mesh).
   - Muscles not highlighted properly (wrong place, wrong shape, patchy, missing on a worked muscle).
   - Muscle highlights showing through the shorts (shorts must cover any highlight under them).
   - Bars clipping through the sculpt's body (head in pull-ups and presses, chest, back, thighs):
     sinking skin is a body problem unless the motion puts the bar inside where a real lifter would
     not; check both before changing the motion.
1. Shoulders with the arms up or back (ohp, pull-up, chin-up, back squat, front squat): the sides
   of the chest fold into a sheet and the skin round the shoulder tears. The app moves no
   collarbone, and Mixamo's weights expect one. Try a shoulder rise in body-pose.js (the chest
   bone's top, or a new clavicle bone per side, lifting and turning toward the arm as it goes
   overhead, with the deltoid and lat skin following), and smoother weights over the armpit, lats
   and upper chest in finishBody(). No flaps, no tears, delts that hold their shape.
2. Surface: the sculpt carries bodybuilder detail (veins, sharp ab ridges, deep cuts, grain) that
   reads as noise at phone size. Smooth it in finishBody() (Taubin or Laplacian smoothing on the
   rest mesh, weighted so the big forms stay: pecs, delts, quads, calves, the ab block as one soft
   shape), and smooth the normals to match. The reference is smooth and soft.
3. Proportions: slimmer and less bulky than a bodybuilder (traps, lats, delts, thighs), with the
   bots' natural proportions as the guide; keep the app's segment lengths. Head size and neck
   length in proportion (the head is already scaled; check it against the bots side by side).
4. Hands: natural rest shape, fingers that close round every kind of gear, thumb opposite the
   fingers. handsFor() and GRIPS in js/body-pose.js; the sculpt's wrap is SCULPT_WRAP in
   tools/body/build.mjs. Close-ups with zoom=8&at=s.1.hand&np=1.
5. Muscle highlights on the sculpt (tools/body/muscles.mjs): each patch should sit on the muscle
   form the sculpt shows (pecs, delts, lats, quads, glutes), with smooth curved edges.
6. Shorts: a clean band and hems, fitted, dark, no gaps at the crotch or waist in deep squats.
7. Deep bends: hips at the bottom of a squat or deadlift, knees past 120 degrees, no groin folds or
   ballooning.
8. Feet and ankles: soles flat on the floor or plate, toes bend at a heel raise, nothing below the
   floor.
9. Lighting and material: soft, even light that reads the body's form at thumbnail size, like the
   reference. figure-gl.js (shared with the bots: check them too).
After the last area, go back to the first and refine further.

Rotation: deadlift, back-squat, bench-press, rdl, ohp, bb-row, pullup, hip-thrust, front-squat,
goblet-squat, hack-squat, bulgarian-split-squat, incline-bench, close-grip-bench, decline-bench,
pushup, incline-pushup, decline-pushup, diamond-pushup.
