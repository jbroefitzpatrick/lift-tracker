# Figure refinement log

## 2026-12-16 (manual, lift-v110)
All key lifts. Muscles popped out of view mid-rep (a hard layer switch) and looked stuck on.
Now: body forms (glutes, calves, chest, upper traps, shoulder cap) are always part of the shape and
coloured when worked; other muscles sit inside their limb; tints fade with the angle to the camera;
smoother outlines. Glutes flattened, lats moved inside the torso. Tests: figv, overflow, v36 pass.
Images: strip1.png, KB3.png.

## 2026-12-16 (manual, lift-v111)
Male and female builds (opts.build), chosen from the sex in About, male when not given. Male pecs are a flat plate high on the chest. Female breast is a body form and a worked chest tints the pectoral above it. Tests: figv (13), overflow, v36 pass. Images: B-male.png, B-female.png.

## 2026-12-16 (scheduled detailed pass, lift-v112, not committed)

### Part 1: key lifts (all 19, every view, both builds)
Problems found, ranked by how much they hurt the look. All six were fixed.
1. The body forms were invisible inside the silhouette, so the male and female builds looked the same.
   Fix: forms get a soft contour stroke (`contour: true`, shade f-0.2, width 0.55w). The female build is stronger: wider pelvis, narrower rib ring, breast moved out and reshaped.
2. Plates seen face on drew bright double rings over the lifter.
   Fix: the rim stroke opacity fades as the plate turns to face the camera (`so`).
3. The head was too big and round. Fix: a slimmer head spindle set lower and forward.
4. The waist joint stuck out as a grey ball. Fix: smaller (7.4 female, 8 male) and moved forward.
5. Plates and bar ran off the frame (deadlift Side and Angle bottom, bench Above top).
   Fix: per-view framing in figure-view.js, taken from the bounds over the rep. It centres the figure and shrinks it only when it would overflow. The pullup "cut off" was the corner label, not the figure.
6. In the rear view the back muscles looked striped, like fingers.
   Fix: upper back and lats reshaped into a V, with softer tint edges.
Form solving, checks, limbCaps and the simple moves were not touched.
Backups: figure-v111.js (before), figure-p1.js (after part 1).
Images:
- Before: P1-male-1..3.png, P1-female-1..3.png, P1-big-*.png, P1-front-*.png
- Fix steps: F1-male.png, F1-female.png, F2.png, F3.png, F6.png
- After, as a regression check over all 19 lifts: A1-male-1..3.png, A1-female-1..3.png

### Part 2: side-view simple figures (js/figure-side.js, new)
How it works:
- Keyframes of segment angles in the side plane, like the handstand push-up model, drawn with the manikin through drawPose.
- Planted hands and feet are solved with two-bone IK.
- Every segment keeps its length: `seg()` leans sideways without stretching, and a target out of reach leaves the limb short, never stretched.
- Keys are interpolated with a monotone cubic, so there is no overshoot.

The check (side-check.mjs) tests limb lengths, NaN, the floor (and names the joint that dips), horizontal slide of planted feet and hands, and the body entering a box. All 32 exercises pass. The first run failed 27 of 32.

Converted: 32 exercises, 29 movements, with a Side and an Angle view each.
- Arms: db-curl, bb-curl, hammer-curl (neutral grip), cable-curl, cable-pushdown, rope-pushdown, db-overhead-ext.
- Presses: db-shoulder-press, machine-shoulder-press (handles), db-bench, db-incline-bench.
- Pulls and dip: lat-pulldown, chinup, cable-row, dip.
- Legs: leg-extension, seated-ham-curl, lying-ham-curl, standing-calf, seated-calf, leg-press, single-leg-press (the other leg rests), walking-lunge.
- Core: plank (still, no Play button), crunch (arms crossed), cable-crunch, hanging-leg-raise.
- Loops: squat-jump, tuck-jump, box-jump, broad-jump, burpee, inchworm, walkout-pushup (with a push-up).

Main fixes on the way:
- Seats lowered so the hip joint sits about 9 cm above them.
- Hanging moves raised off the floor.
- Jumps rebuilt around toe targets with toe-off keys.
- The burpee plank now reaches the floor.
- The inchworm hinge has the knees bending forward, straight legs and straight arms, so it no longer reads as kneeling.
- The prop extents are now part of the fit.

Wiring:
- In figure-view.js, specOf prefers key lift, then side figure, then the old move. hasFigure includes hasSide.
- Still figures get no Play button and no animation.
- sw.js: SHELL gets figure-side.js, VERSION is lift-v112.
- copy.csv re-exported: rows added, the 7 user edits kept.

Left, and why:
- The broad jump loops by snapping back to the start. A walk-back would double its length.
- The other ~280 exercises still use the older simple moves. Next batches: lateral raise, face pull, cable fly, step-up, hip thrust machine, back extension, Russian twist, mountain climber, jumping jack and other conditioning.
- The fit in the strip tool is tight for the chin-up bar. The app's framing gives it margin.

Images:
- Strips:
  - Male, Side view: S1.png, S2.png, S3.png, S4.png, S5.png
  - Angle view: S6.png (female), S7.png (male)
- Player size: K1.png, K2.png (inchworm fix), K3.png (single-leg press, walkout push-up)
- Before and after (old move on a red background, new beside it): BA1.png, BA2.png
- Canvas: a new "Side-view figures" board. Boards were rebuilt, and the old simple-figure boards now leave out what side figures cover.

### Tests
- undefs: figure.js, figure-view.js and figure-side.js resolve.
- node tests/run.mjs figv overflow v36: figv 13 passed, v36 20 passed, overflow passed.

## 2026-12-16 (scheduled rotation pass: deadlift)
Lift: deadlift (first in the rotation; no earlier pass had picked a single lift).

What looked wrong: the glutes were tied to the pelvis only. When the hips flexed, they swung out behind the hips. In the hinge (Side 0, Back 0, Back 0.5) they showed as a dark, stuck-on capsule. Standing looked fine.

Change (js/figure.js, the glutes in drawPose): the lower end is now anchored on the back of the thigh, 6 cm down from the hip joint. The upper end stays on the pelvis. The glute now wraps the hip as it flexes. Standing is almost unchanged. The tint faces between the back of the pelvis and the back of the thigh. Male and female sizes are kept.

Checks: re-rendered all 19 key lifts in both builds (R1-male-1..3, R1-female-1..3). There were no regressions; the hip thrust, deep squats and the split squat look right.

Tests:
- undefs figure.js: ok.
- figv: 13 passed. v36: 20 passed. overflow: passed.
- VERSION was already lift-v112 since the last commit, so it was not bumped.
- Canvas boards rebuilt and updated.

Backup: figure-v112.js.
Images:
- Before: DLkb-male.png, DLkb-female.png, DL-m-Back.png
- After: DLkb2-male.png, DL2-m-Back.png
Next in the rotation: back-squat.

## 2026-12-16 evening, user request: gear clearance on all exercises, plate flicker, drag to turn (still v112)
- New check: clear-check.mjs (bar, plate, dumbbell, held rod against legs, trunk, head, upper arms; every figure and frame). Before: 64 exercises over 1 cm. After: 0 real ones; what's left is the grip end of the forearm on a held dumbbell (pullover, overhead extension, sit-ups), the kettlebell between the thighs at the bottom of a swing, bars resting on the traps, delts or chest (back squat, front squat, OHP rack), and a plate hugged to the chest.
- figure.js: gripAxis() (dumbbell handle always square to the forearm); clearFrames() moves the hands out of the body along one fixed direction per piece for the whole rep, smoothed, elbows re-solved (moves and side figures). jump-check.mjs confirms no new hand pops.
- figure-lifts.js: hip-thrust bar sits in the hip crease clear of the thighs; db hip thrust dumbbell rides on top of the thighs; split-squat dumbbells hang 3 cm wider; db deadlift and RDL hold dumbbells neutral. All form checks pass.
- figure-moves.js: upright row uses a full bar (plates past the elbows), weighted and neutral chin-up finish behind the bar. figure-side.js: walking lunge holds neutral dumbbells, dip bars shortened behind the hands.
- Plate flicker (bb-row Front): the face drawn was picked by depth, which ties when the plate is edge on. It's now picked from the camera position (pr.eye). Bar pieces sort just behind plates at the same depth.
- figure-view.js: drag sideways (or arrow keys) turns the player to any yaw; view buttons return to set views. figv test covers it. "Drag the figure to turn it" line added, copy re-exported.
- Tests: undefs clean, figv 15, v36 20, overflow pass, side-check all good, lifts-check no fails.
- Images: C1.png, FL1.png, R2-male-1/2, R2-female-1.

## 2026-12-17 rotation pass: back-squat (v112, no bump)
- Looked wrong: at the bottom, seen from the side, the glutes (a main muscle) were covered by the light lower-back tint, so the back of the hips read pale instead of main-muscle blue.
- Changed (js/figure.js): the lower-back muscle now starts at T(0.17, 3.2, -7.6) instead of T(0.08, 3.2, -7.4), above the glutes, so its tint never covers them. Backup: figure-v112b.js.
- All 19 key lifts re-rendered in both builds (R3-male-1/2, R3-female-1/2): no regressions, and the deadlift, RDL and row lower back still reads.
- Tests: undefs clean, figv 15, v36 20, overflow pass. Canvas updated (1797486598-f04f).
- Images: before BSkb-male.png, BSkb-female.png, BSbig.png, bs1.png. After: bs2.png.
- Next in the rotation: bench-press.

## 2026-12-17 2 AM detailed pass (user request, v112, no bump)
New checks in this folder: jump2.mjs (limb pops relative to the hips, every figure, loops wrap correctly), flick.mjs (pairs of drawn pieces whose order flips and flips back; `all`, `keys`, build, yaw step), limbs.mjs (limb lengths in simple moves), fitcmp.mjs (turn framing against a full draw). App test: tests/turn-body.mjs (every 5 degrees: no clipping, redraw time, framing steps), 24 checks.

1. Pops and clearance
- figure.js moveHands: a straight arm nudged out of the body had no bend direction, so the elbow flipped frame to frame (sumo deadlift elbows alternated 14 cm, kettlebell swing popped 40 cm). It now bends the natural way, elbow back and a little out.
- figure-moves.js params: keys that pose a limb differently (planted foot vs leg angles, hand target vs arm angles, root vs sh, both sides alike vs each side) held one pose and then snapped. blendLimbs blends those limbs in the world from both keys' bodies (skater jump, lateral bound, 90/90 and others). body() takes poleW for world elbow poles.
- Plank shoulder taps: the hand teleported between the floor and the shoulder; it now travels, eased. 90/90 switch: a knees-up middle key, so the legs swing over instead of folding through each other. Mountain climbers: the foot went 22 cm below the floor at the top of the drive and popped 27 cm off the floor; it now leaves the floor eased, lifts a little and stops under the hips. Side burpee: knee pole set, so the knee no longer swings across the midline in the kick back.
- body(): 44 simple moves had a stretched forearm or shin (up to 25 cm) reaching an out-of-reach target; limbs now keep their length and stop at full reach. 0 left.
- Missing gear: barbell lunge, barbell and Smith split squat, barbell walking lunge (new lunge-bar move), barbell and Smith calf raise (calf-bar) now hold a bar on the back; barbell and dumbbell glute bridge hold a bar or dumbbell on the hips; cable kickback, cable leg curl and cable hip abduction have an ankle cuff on a low cable ('cuff' gear).
- Left as is: the arm swing in the side broad, box, tuck and squat jumps (about 200 degrees in 4 frames, a real explosive swing), the burpee kick back and the inchworm turnaround (fast but continuous). clear-check: 22 over 1 cm, all the known intended contacts.

2. Flicker (figure.js)
- Two plates on one end seen edge on tied in depth and swapped every frame (RDL, OHP, front squat, bb-row Front): the plates on each end are now one group drawn far to near along the bar; plate() returns its shapes.
- Neighbouring bar pieces, trap-bar rods and dumbbell parts tied the same way: every prop piece gets a small nearer-the-eye tie-break, bar pieces one along the bar, and the dumbbell handle sits under the fist like a bar.
- Mirrored left and right limbs tied exactly (front squat arms, sit-up forearms): the right side wins exact ties.
- flick.mjs keys: 161 pairs before, 0 repeating after (male and female, every 30 and 45 degrees); what is left on all figures is single crossings.

3. Drag to turn (figure-view.js)
- A new angle's framing drew about 11 full poses (25 to 55 ms, a hitch every 20 degrees on a first turn). fitBox now projects joints and gear ends (with their sizes) for every frame and fully draws only the frames that reach furthest each way: about 2.5 ms per angle in node, at most 18 ms first time in the app, within 4 px of a full draw (inside the 10 px margin). Set views use the same rule, so starting a drag doesn't shift the framing.
- turnTo() now sets the pitch itself when leaving a set view (it was NaN if called without a pointer down first).
- turn test: no clipping at any of 72 angles for deadlift, bench, split squat, farmer's carry, curl, burpee; framing moves at most 6 px per 5 degrees. Screenshots at 135 and 250 in %TEMP%/lift-turn.

4. Rotation: bench-press (back squat was done earlier tonight)
- Looked wrong: from the feet end and above, the male chest (main muscle) read as a thin band or a small oval, not a pectoral.
- Changed (figure.js): the male chest is a fan, the clavicular part plus a lower sternal part from the breastbone up toward the shoulder (both form muscles). Female unchanged. Backup before: figure-v112d.js (figure-v112c.js before the whole pass; figure-moves-v112c.js, figure-side-v112c.js, figure-view-v112c.js).
- All 19 key lifts in both builds: R4-male-1/2, R4-female-1/2. No regressions; pecs read in bench variants, push-ups and dips views, subtle where unworked.
- Images: before BPkb-male.png, BPkb-female.png; after BPkb2-male.png, PC1.png. Gear: G-Front-1/2, G-Side-1/2, BL1/2, BR1, LM1.

Tests: undefs clean on figure, figure-moves, figure-side, figure-view. figv 15, v36 20, overflow pass, turn 24. side-check all good, lifts-check no fails. Copy re-exported (line numbers only). Canvas updated (1797492633-19b1).
Next in the rotation: rdl.

## 2026-12-17 rotation pass: rdl (v112, no bump)
- Looked wrong: from behind, the grey waist ball was drawn over the lower-back tint at some phases and under it at others. Between phases 0.3 and 0.4 it popped out over the lower back and the top of the glutes. Its group depth flipped against the rib cage and pelvis groups as the trunk tilted.
- Changed (js/figure.js): the waist ball is its own group, drawn just behind both the pelvis and the rib cage (`waistG.d = min(pelvis, ribs) - 0.05`). It still shows in the gap between them. Abs and obliques stay in their own group. Backup: figure-v112e.js.
- All 19 key lifts re-rendered in both builds (R5-male-1/2, R5-female-1/2): no regressions. flick keys: 16 single crossings (14 before; the 2 new ones are deadlift thigh/waist, a real one-time crossing), none repeating.
- Tests: undefs clean, figv 15, v36 20, overflow pass, turn 24. Canvas updated (1797504692-1505).
- Images: before RDLkb-male.png, RDLkb-female.png, RDLbig.png, RDLback.png. After: RDLback2.png.
- Next in the rotation: ohp.

## 2026-12-17 user-requested sweep: gear depth, alternating curls, shrugs, range of motion (v113)
User reported: preacher pad behind the body at every angle, cross-body hammer curls done with both arms at once (arms through each other), shrugs stretching the trunk and lifting the head, many moves short of full range.
- Gear depth (figure.js): every box had a fixed -400 bias, so pads, seats, benches and boxes were always drawn behind the body. Now each part keeps points along it (p3), and a box goes just in front of the nearest part it hides (hides(): line of sight through the box, box taken up to 2 cm smaller so resting hands and feet don't count, grazing lines under 3 cm ignored), or behind everything when it hides nothing. Preacher and triceps machine pads read in front of the chest from the front, seat backs over the back from behind, benches over the far arm and plate.
- Alternating (figure-moves.js): ALT set matching bank.js ALTERNATING (db curl, incline curl, hammer curl, cross-body hammer curl, incline hammer, zottman) and cross-curl alt: right arm then left in one loop. Thumbnails use p 0.25 (stillAt) so they show a curled arm.
- Shrug: body() lifts the shoulder joints only; trunk, neck and head stay. About 8 cm at the hands.
- Range of motion: new rom.mjs (joint ranges per move). Fixed pushdown (elbow 84 to 111), lying extension (94 to 115), leg extension (74 to 90), leg press (knee 25 to 113, was 48 to 113), sumo squat to parallel, leg press calf raise (knees bent and ankles still; now legs straight, ankles move, foot plate added).
- Bike and air bike: pedals went 7 cm below the floor through the base; seat, bars and pedal circle raised 16 cm.
- REFINE.md: every pass now sweeps every exercise (rom, gear depth, alternation, isolation joints, jump2, clear-check, flick all, limbs). Cron prompt updated to match.
- Key lifts R6 (male 1/2, female 2): no regressions. flick keys 16, all single crossings.
- Next in the rotation: ohp, with the full sweep.

## 2026-12-17 rotation pass: ohp, with the full sweep (v114)
Backups: figure-v113a.js, figure-moves-v113a.js.
Rotation (ohp): bar path, lockout, rack position and delts read well in both builds; no flicker (flick ohp 0 pairs, male and female). What looked wrong: the abs tint (secondary for ohp, front squat, push-ups, goblet) was a narrow 9 cm pill stuck on the belly in every view.
- Changed (figure.js): the abs are two flat columns either side of the midline, narrow at the pubis and widest under the ribs. Images: before OHPbig.png, OHPkb-male/female.png; after ABS1.png, ABS1f.png, OHPs-*.png strips.
Sweep:
- Bug (figure.js, from the rdl pass): the abs and obliques group has no solid parts, so with tints on its depth was NaN, which broke the sort and every box placement on ab-tinted moves (cable crunch stack drawn over the lifter from behind). Tint-only groups now take their pieces' mean depth. A bar with no plates (chest-supported T-bar handle) pushed empty plate groups with depth 0/0: skipped. Box placement ignores non-finite depths. nancheck.mjs: 0 NaN depths over every figure.
- Gear depth (figure.js): gear that would hide a large share of the body (cable stacks, ski erg, walls seen from behind) fades to see-through (opacity down to 0.3, ramped on hidden share 20 to 45%), as plates seen face on do. Fixes the cable pushdown, row, crunch preset Front view, which showed only the stack after last pass's change. Seat backs and benches stay solid. gd.html / gdshot.sh: 7 yaws per move, GD1-8.png, all 90 gear families checked.
- Range of motion (figure-moves.js): knee push-up started with elbows bent 56 (now 18, locked out) and sank lower than the key push-up with elbows flared straight out; bottom raised to match, arm pole now in the trunk frame toward the feet, elbows about 45 from the body. Images KP.png (before), KP4.png (after). Other families checked in rom output (romall2.txt) and ROMa.png: dumbbell presses stop at about 30 degrees elbow bend, which reads as near lockout; left.
- Alternation: ALT matches bank.js ALTERNATING. Isolation: shrugs move only the shoulder girdle (7 to 12 cm at the hands, trunk and head 0); calf raises keep knees straight. hack-calf, donkey-calf, seated-db-calf, calf-shrug, tibialis-raise and wrist-curl have no figure.
- jump2: unchanged from HEAD (inchworm and walkout turnaround at frame 0, same on the last commit, left as before). clear-check 22 over 1 cm (unchanged). limbs 0. flick all male 45: 154 pairs (216 before), only cable-y-raise repeats (known). flick keys male 16, female 12, all single.
- Key lifts R7-male-1/2, R7-female-1/2: no regressions. Draw time unchanged (perf.mjs, 0.8 to 0.9 ms per pose, same as HEAD).
Tests: undefs clean on figure, figure-moves. figv 15, v36 20, overflow pass. lifts-check 0 fails, side-check all good. sw.js lift-v114. Canvas updated (1797523919-33a9).
Next in the rotation: bb-row, with the full sweep.

## 2026-12-17 user-requested pass: hip thrust, presses, walkouts, clipping, muscles (v115, commit b49e2f4)
- Hip thrust bar stays on the hip crease. DB bench, incline DB and seated presses: hands wide at the bottom, forearms upright (tilt 3 to 5 degrees); simple presses have a mid key.
- Inchworm and walkout rebuilt from the app's steps with planted hands and feet, 11 s per rep (def.n, def.ms). Inchworm toe slips 1.7 cm in one frame (left).
- Cable crunch kneels further back, rope as a V. Air bike pedals forward, handles opposite the legs. Ab wheel to a full rollout.
- New boxclip.mjs; deep clips fixed (machine row, step-up, calf press, decline sit-up, back extension, bike saddle, cable anchors). Left: under 8 cm seat and pad contacts.
- Plates seen edge-on stay half opaque with a solid rim. Arm muscle reference turns with the arm (phi): muscvis dips 63 to a handful; the chin-up Front dip at the bottom is the biceps turning away (natural).
- The tools moved from a temp folder to tools/figures/ so cloud passes can run them; passes now push to the figure-refine branch.
Next in the rotation: bb-row, with the full sweep.

## 2026-12-17 scheduled pass: bb-row, no change
- Rotation (bb-row): rendered Side, Back and Angle at phases 0 and 0.5 plus a Side strip, male and female (BBm, BBf, BBfb, BBs). Bar path from shin to lower ribs, hinge angle, lats and rhomboid tints and the rear delt all read well, equipment is never hidden, no flicker (flick bb-row: 0 pairs). Only a cosmetic note: from behind, the glute shape is a bit lumpy next to the lower-back tint. Left for a later pass (glute and hip form).
- Sweep: nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check one flag (inchworm planted toe slides 1.7 cm, known, unchanged), cues and cues-side ran with no new differences, boxclip 52 over 2.5 cm (seat, pad and head-in-box contacts, no new deep clips). Not run this pass: muscvis, jump2, clear-check, forescan, flick all. Browser tests are not available in the cloud.
- No code changes, no sw.js bump.
- Next in the rotation: pullup. Suggested lifelike area: glute and hip shape from behind.

## 2026-12-17 scheduled pass: pullup, body queue area 1 (glutes and hips), with the full sweep (v116)
Body area 1, glutes and hips from behind (started this pass):
- Looked wrong: each glute was a narrow capsule (radius about 5 cm) standing on the pelvis, so from behind the back of the hips read as two pills on a box, with the bare pelvis flank showing beside them. Same in both builds.
- Changed (js/figure.js): new blob() helper (spindle() now calls it) wraps any set of circles in one outline, and formBlob() draws a form or tint muscle from it. Each glute is now a rounded quadrant of five circles: sacrum, back of the iliac crest (upper outer), the bulk, the outer thigh and the gluteal fold. Upper circles ride the pelvis, lower ones the thigh, so it still wraps the hip in a hinge. It keeps its volume: radii scale with the square root of rest length over current length (0.86 to 1.1), plus up to 6% extra squeeze as the hip reaches full extension. Female glutes are wider and fuller (outer circle 10 cm out, 5.4 to 6.9 cm radii). The two sides meet at a contour line that reads as the cleft.
- Left of area 1: the pelvis loft outline is still a little angular at the hip corners from behind; the glute's upper edge still meets the lower-back tint with a small step at about T 0.13 to 0.17; the female pelvis does not yet read much wider than the male from behind (the glutes are, the hip flank is not). Next pass: round the pelvis loft corners and blend the glute top into the lower back, then mark area 1 finished.
- Images: before G0m, G0f, Z0m (zoomed back views, deadlift 0, 0.4 and 1, back squat, rdl); after Z1m, Z1f, Z2f, Z1s (side and angle).
Rotation (pullup):
- Looked wrong: the lats (main muscle) were two narrow pills beside the spine, fixed to the trunk, so they never reached the arm and did not change as the arm pulled down.
- Changed (js/figure.js): the lat is a fan (formBlob tint) from the lumbar spine, the lower ribs and the side of the ribs up to a point just below the armpit that moves with the upper arm. Long and narrow with the arms overhead, shorter and fuller (radii scale 0.85 to 1.12 with length) at the top of the pull. From straight behind it reads as a V. Applies to every move that works the lats (rows, pulldowns, deadlifts).
- Checked: bar is in front of the neck and face at the top from the front; chin over the bar; no clipping; equipment never hidden. Pullup Front at the bottom shows no worked muscle (lats face away; biceps turned away), unchanged and natural.
- Images: PU0m, PU0f, PU1 (before); PU2, PU3, GD1, GD2 (after, 7 yaws at bottom and top).
- Tools: kb.html takes z (zoom) and cy (camera height offset, cm) for close-ups.
Sweep:
- undefs clean on all five figure files. nancheck 0 NaN. limbs 0. lifts-check 0 fails. side-check: only the known inchworm toe slide 1.7 cm.
- flick all 41 pairs, identical to the commit before this pass (diffed); flick keys 0. clear-check 19 over 1 cm and boxclip 52 over 2.5 cm, both the same as before (pullup-family rod near the head at 1.1 cm, seat and pad contacts). jump2, forescan, cues, cues-side, rom all ran with the same top entries as before (no figure motion changed).
- muscvis all: 103 entries (98 before). The new ones are the wider glutes now peeking past the hips in front views (rdl family Front "low", hip-hinge-drill and band-good-morning Front dip 8 to 2 to 4 px of a 20 px max) and going out of sight in the hinge: natural occlusion, not a pop. good-morning Angle dip is gone.
- Key lifts re-rendered small in both builds (K1m, K2m, K1f, K2f): no regressions.
- Not run: browser tests (figv, overflow, v36) are not in the cloud repo; the user runs them before merging.
- sw.js lift-v116.
- Next: body queue area 1 continued (pelvis corners, glute top into the lower back, female hip flank), then area 2. Next in the rotation: hip-thrust.

## 2026-12-18 scheduled pass: hip-thrust, body queue area 1 (glutes and hips) finished, with the full sweep (v116, no bump)
Body area 1, glutes and hips (finished this pass):
- Looked wrong: the pelvis was lofted from three rings, so from behind and in front its outline had corners at the widest ring. The female pelvis read no wider than the male from behind (only the glutes were). Each glute's upper outer circle made a square top corner, so from behind the glutes read as two blocks. The hip flank stepped in from the pelvis to the top of the thigh.
- Changed (js/figure.js): the pelvis is lofted from seven rings on a rounded profile: narrow at the crotch, widest at the hip bones, tapering into the waist. Female 17.4 cm half width (male 14.6). The glute's upper outer circle sits lower and further out, so its top edge slopes from the sacrum down to the side of the hip. A new hip-side form (gluteus medius over the hip bone and trochanter) fills the step between pelvis and thigh. Its lower circle rides the thigh, so it follows the leg. It is drawn as part of the pelvis outline with no seam, wider on the female build. loft() takes optional depth rings, and the pelvis keeps its old three-ring depth so the new shape does not move it in the draw order. A first try had a one-frame thigh/pelvis pop on elliptical-interval Angle frame 20 (an exact depth tie); this fixed it.
- Tried and dropped: the hip-side form as an outlined contour blob, then flush with the pelvis but sticking out 2.4 cm from the thigh (read as stuck-on lumps and saddlebags). The first seven-ring profile had a flat-sided, boxy female pelvis from the front; it was rounded off.
- Left of area 1, minor: the lower-back tint still meets the glute top with a small step from behind. The female pelvis is still a little square at the lower corners from straight in front. Area 1 counts as finished; these can be revisited on the next lap of the queue.
- Images (tools/figures/out, not committed): before B0male, B0female, F0male, F0female; after B5male, B5female, F7male, F7female, FCfemale (front before and after), STf (deadlift Back and hip-thrust Angle strips, female).
Rotation (hip-thrust):
- Looked wrong: at lockout the head tipped back off the bench (the neck bend stayed at 37 degrees as the torso came level), against the app cue "Chin tucked, ribs down". From the feet end at the top the head was hidden behind the bar.
- Changed (js/figure-lifts.js): the neck bend grows from 37 degrees at the bottom to 60 at the top, so the head pivots on the bench and the eyes stay forward. Form checks unchanged and all pass (torso 0 from level, shins 1 degree, hips 168).
- Checked: bar on the hip crease through the rep, no clipping, equipment never hidden, glutes read clearly in Angle (under the thigh) and between the thighs from the Front at the top. In Side view the two face-on plates cover the hips, so the glute tint is dim there (plates left as they are, since the Angle view reads). flick hip-thrust 0 pairs, both builds.
Sweep:
- undefs clean on all five figure files. nancheck 0 NaN. limbs 0. lifts-check 0 fails. side-check: only the known inchworm toe slide 1.7 cm.
- flick all 40 pairs (41 before; the stair-climber pair is gone, the others the same, some with a bigger overlap area because the pelvis outline is larger). flick keys 0 (male and female).
- boxclip 52 over 2.5 cm and clear-check 19 over 1 cm, both unchanged (sl-hip-thrust upper back on the bench 3.9 cm is a contact). jump2, forescan, cues, cues-side and rom ran with the same top entries as before (no motion changed except the hip-thrust head).
- muscvis all: 102 dips (103 before), no new entries for the glute or hip moves.
- Key lifts re-rendered small in both builds (KLmale, KL2male, KL3male and the female set): no regressions.
- Not run: the browser tests (figv, overflow, v36) are not in the cloud repo; the user runs them before merging.
- sw.js already at lift-v116 on this branch against main, so no bump.
- Next: body queue area 2 (muscle shape with joint angle: biceps and triceps, quads and hamstrings, calves shorten and bulge as the joint closes). Next in the rotation: front-squat.

## 2026-12-18 scheduled pass: front-squat, body queue area 2 (muscle shape with joint angle) started, with the full sweep (v116, no bump)
Body area 2, muscle shape with joint angle (started this pass):
- Looked wrong: every arm and leg muscle kept one shape through the rep. The upper arm and thigh outlines were plain spindles, so a curl, a leg curl or a calf raise changed only the joint angle, never the limb's shape; the biceps tint was the same thin pill straight or fully bent.
- Changed (js/figure.js): spindle() profile entries can sit off the bone ([t, r, dir, off]) and blob() takes a core count, so belly circles change the outline without moving the part in the draw order.
  - Upper arm: a biceps belly that rises toward the shoulder and stands up to about 3 cm off the bone as the elbow bends, and a triceps belly that is fullest with the elbow straight. The biceps tint shortens and peaks (five circles, smooth), the triceps tint flattens as the elbow bends. Female arms are 10% slimmer with a smaller peak.
  - Thigh: a quad belly that fills out at the front as the knee straightens and lengthens as it bends; a hamstring belly that bulges with knee bend (leg curl) and lies long and flat with hip bend (RDL hinge), since the hamstrings cross both joints. Tints follow the same rules.
  - Calf: follows the ankle. Up on the toes it shortens, rises and bulges (up to 20%); with the shin forward over the foot (deep squat) it lengthens and thins. Female calves a little slimmer.
- Left of area 2: the forearm (brachioradialis swelling near the elbow as it bends), the shin front (tibialis), and a stronger quad shape in the female build (the female thigh still uses the male profile apart from the calf). Next pass: forearm and shin, then the female thigh, then mark area 2 finished.
- Images (tools/figures/out, not committed): before A0m (curl, leg curl, calf raise side); after A1m, A3m, A4m, A4f (curl zoomed, both builds), L1f (female legs), S1m, S1f (curl strips).
Rotation (front-squat):
- Looked wrong: in the front rack the elbows crossed the midline (right elbow 9 cm left of centre and the reverse), so the arms passed through each other and from the front read as crossed arms. Cause: with the hand 11 cm from the shoulder, a 33 cm forearm can only fold sideways, and the elbow-at-shoulder-height solve picked the crossing side.
- Changed (js/figure-lifts.js): the rack elbow is solved with a shorter elbow to bar span (0.78 of the forearm, as the wrist bends back under the bar) 4.5 cm under shoulder height, then the grip is placed along the forearm at full length, so the fingers rest on the shoulders under the bar and limb lengths stay exact. Grip 23 to 25. Elbows now point forward, 28 to 30 cm ahead of the shoulders, 10 to 15 cm out from the midline, matching the cue "Elbows high". Form checks unchanged and all pass (Elbows up: -4.5 cm, limit -6).
- Checked: strips in Front, Angle and Side (FSs) show no pops; bar stays on the shoulders; plates never hidden. The upper back (secondary) does not read in any view (front squat has no Back view; the Side view is covered by face-on plates), left as is. Images FS0m, FS0f, FS1m (before), FS2m, FS3f, FSs (after).
Sweep (compared against the previous commit in a worktree):
- undefs clean on all five figure files. nancheck 0 NaN. limbs 0. lifts-check 0 fails (only the front squat elbow and balance lines changed). side-check: only the known inchworm toe slide 1.7 cm.
- clear-check unchanged except front squat: bar in the upper arm 4.7 cm (was 6.2), the bar resting on the front delts. boxclip, jump2, forescan, cues, cues-side and rom identical to before.
- flick all 40 pairs, the same pairs as before. flick keys 0 male and female.
- Key lifts re-rendered small in both builds (K1m, K2m, K1f, K2f): no regressions.
- muscvis all: 102 entries, the same count as before. heel-touch Side low is gone; stretch-9090 Angle low is new (lowest share 0.30, on a held stretch, so a threshold crossing, not a pop). No new dips.
- Not run: the browser tests (figv, overflow, v36) are not in the cloud repo; the user runs them before merging.
- sw.js already at lift-v116 on this branch against main, so no bump.
- Next: body queue area 2 continued (forearm, shin, female thigh). Next in the rotation: goblet-squat.

## 2026-12-18 scheduled pass: goblet-squat, body queue area 2 (muscle shape with joint angle) continued, with the full sweep (v116, no bump)
Body area 2, muscle shape with joint angle (continued this pass):
- Looked wrong: the forearm was a plain tube that kept one shape through a curl; the shin front was flat; the female thigh used the male profile (straight sides, no fuller upper outer thigh).
- Changed (js/figure.js):
  - Forearm: a flexor belly (brachioradialis and flexors) on the face toward the upper arm once the elbow bends (blended from the arm's front when straight, so it never jumps round the arm). It swells and rides up toward the elbow as the elbow closes (radius 3.8 to 4.4 cm, 1.4 to 2.5 cm off the bone), plus a flatter extensor belly on the back. The forearm now tapers from a full top to a slim wrist and fills out at the top of a curl. Female forearms are 10% slimmer, like the upper arm. The forearm tint keeps its old place on the back of the forearm.
  - Shin: a tibialis belly at the front that shortens and stands out a little below the knee as the shin comes forward over the foot (deep squat, heels down on a step) and lies flat up on the toes. Female shins 5% slimmer.
  - Female thigh: fuller at the top (8.1 cm), slimmer above the knee (4.7 cm), with an outer upper belly and an inner upper belly, so from the front the outer line curves out from the hip; the quad belly and tint are 8 to 20% softer.
- Tried and dropped: moving the forearm tint to the flexor face, then to the thumb side. Both made the tint turn away at the top of a curl (muscvis lows on 10 curls, a dead-hang dip), so the tint stays on the back of the forearm.
- Left of area 2: the upper-arm and forearm shapes do not yet change with forearm turn (palm up against hammer grip), the female upper arm has no shape of its own beyond the 10% scale, and the hamstring and calf tints still use capsules. Next pass: finish those, then mark area 2 finished and start area 3 (shoulder joint and deltoid cap).
- Images (tools/figures/out, not committed): before A0m (curl close-up), B0m, B0f, L0f (legs); after A3m, A1m, A1f, L3f, cmp (female thigh before and after), cmp2 (curl forearm before and after), S1 (curl, goblet, calf strips).
Rotation (goblet-squat):
- Looked wrong: the hands held the dumbbell low and far out, so the IK swung the elbows behind the trunk at the top (10 cm behind the shoulders) and out to shoulder height from the front, like chicken wings. forescan flagged the forearms at 55 degrees from upright. The app cue is "Dumbbell at the chest, elbows inside the knees".
- Changed (js/figure-lifts.js): the dumbbell sits higher (up -14, was -24) so the hands cup the top bell at the upper chest, and the elbow pole points down and a little forward and in. Elbows now hang along the ribs at the top, forearms upright, and sit inside the knees at the bottom (gap 2.5 cm, check passes). Form checks all pass.
- Checked: strips in Side, Front and Angle (GSs before; GS1m, GS1f, GS2f after) show no pops; the dumbbell is never hidden or clipped. flick goblet-squat 0 pairs, both builds.
Sweep (compared against the previous commit):
- undefs clean on all five figure files. nancheck 0 NaN. limbs 0. lifts-check 0 fails. side-check: only the known inchworm toe slide 1.7 cm.
- forescan: the goblet-squat 55 degree entry is gone; nothing else changed. boxclip (52 over 2.5 cm), clear-check (19 over 1 cm), jump2, cues, cues-side and rom identical to before.
- flick all 40 pairs, the same pairs as before (four with a slightly bigger overlap area). flick keys 0 male and female.
- muscvis all: 110 entries (102 before), no new dips. The 8 new entries are lows: five curls from the front at full flexion (lowest share 0.28, the fuller forearm in front of the biceps), and standing-calf, smith-calf and bb-calf-raise Angle at the heels-down frame (0.22 to 0.27, the near shin covering the far calf). Both are occlusion by a limb in front, not a pop.
- Key lifts re-rendered small in both builds (KLm, KLf): no regressions.
- Not run: the browser tests (figv, overflow, v36) are not in the cloud repo; the user runs them before merging.
- sw.js already at lift-v116 on this branch against main, so no bump.
- Next: body queue area 2 continued (forearm turn, female upper arm, hamstring and calf tints), then area 3. Next in the rotation: hack-squat.
## 2026-12-17 user-requested change: 3D body for every figure (v117)
- Every figure is now drawn as a 3D body with WebGL: MakeHuman's CC0 base mesh (tools/body/), posed from the same solved joints by js/body-pose.js, drawn by js/figure-gl.js (three.js r187, parts bundled in js/vendor/three.js). The SVG manikin stays as the fallback without WebGL. The target look is the user's reference: smooth light grey body, dark shorts (and a sports top on the female build), worked muscles as flat orange patches (#f06a1d main, #f4b183 also worked).
- Bones: pelvis follows the hip line and chest the shoulder line (twists), neck and head turn from the figure's head point, arms and legs stretch to the app's segment lengths, hands take a grip from the gear (bar or rod wrapped with the bar placed by search, dumbbell, flat on the floor, otherwise relaxed), fingers curled per grip.
- Muscles and clothes are signed per-vertex fields in body.bin (tools/body/muscles.mjs), drawn with a sharp edge in the shader.
- Thumbnails are 3D too: one shared renderer draws every figure, and strips are drawn into images.
- tools/body/check.mjs: 474 figures, no throws or NaN; 14 just past the stretch limits (push-ups 1.35, the arm's 1.23 plus the flat hand; seated calf 0.71).
- Known: hips balloon a little at the bottom of deep squats (linear blend skinning); upper arm stretches 1.23 everywhere; cable handles use a relaxed hand.
- REFINE.md rewritten for the 3D body: the SVG body queue is retired, the new queue starts with grips.

## 2026-12-18 user feedback: "terrifying", too gangly, should have no face, muscles track poorly
- tools/body/sculpt.mjs (new, run by build.mjs): mannequin head (the inward skin of mouth, eye sockets and ears dropped, openings closed, head moved onto a skull-and-jaw surface, smooth head normals stored in body.bin as hnMale/hnFemale/hw and used by figure-gl.js), nipples and navel smoothed flat, light skin smoothing, upper arm lengthened to 31 cm (was 26: posing stretched it 1.23 and made the arms thin), limbs and trunk bulked round their bones. MakeHuman shape moved to muscle 1, weight 0.5 (female 0.85, 0.5).
- Muscles: fields smoothed over the skin (clean edges), chest as one slab sternum to armpit, lats as a wing from the low spine to the armpit. Tried a skin gap between neighbouring muscles: jagged where fields overlap, reverted.
- Skin drawn double-sided (hairline gaps in the head no longer show the background).
- Still to do: the male chest still reads a little rounded from the front; shorts show in small patches between worked hip muscles; muscles that overlap (upper back, traps, lats) need cleaner borders between them.

## 2026-12-18 user-requested change: mannequin body for the male build (v118)
- The male build is now a free AI-generated sculpted mannequin the user supplied (base.usdz, 1M triangles, no rig), kept in tools/body/src (git-ignored, 68 MB). tools/body/mannequin.mjs reads it (mannequin-src.mjs), cuts it to 36k triangles (meshoptimizer, hands kept finer), takes smooth normals from the full mesh, rigs it automatically (parts from cross-sections, joints from section centroids, fingertips found on the full-detail hand), sets weights (hard labels, then smoothing, arm kept off the chest), lengthens and slims the limbs to the app's lengths, straightens the fingers flat and marks the shorts from the mesh's own waistband and hems.
- One body file per build: assets/body-male.bin, assets/body-female.bin (format v2, tools/body/pack.mjs). The female build is still MakeHuman.
- Skinning is now dual quaternion (body-pose.js): no more candy-wrapper arms or ballooning hips. The male bar grip is fitted to the mesh (body.grips in the file) and holds bars of radius 1.4 to 2 in both hands.
- Muscles stay in the app's blue (the user rejected orange); fields use the sculpt's normals and more smoothing, so edges are curves.
- check.mjs: 474 figures, 0 flagged, both builds. Tests: quick suite (known evt fails only), figv, v36, overflow.
- Left: the neck is a little long (the mannequin's head sits about 29 cm above the shoulder line, the figure's 24); a small fold at the rear delt in some poses; hip thrust armpit. A female mannequin is wanted to match (the user is looking for one).

## 2026-12-19 user-requested change: Mixamo bots for the app, the sculpt for the passes
- The first mannequin build looked terrible to the user (big head, bodybuilder bulk, messy hands). The app now uses Mixamo's X Bot and Y Bot (tools/body/bot.mjs), rigged and weighted by hand: arms lowered out of the T-pose with the collarbone's outer weight moved to the arm, palm directions stored, wrap fitted per body (male curl 65, female 80, wrapMax 4 so rods sit in the palm), heads 14 to 16 percent smaller and 2 to 3.5 cm back (bars passed through the face).
- js/body-pose.js: body.palm, body.wrapMax; rod grips measured from the bar's middle (one end gave a mixed grip on pull-ups); `sup` rods (chin-ups) give palms toward the lifter.
- Weight bytes no longer overflow (a last weight of 255 minus the rest could wrap to 255 and throw a vertex far out).
- The sculpt (assets/body-sculpt.bin): the user rigged tools/body/sculpt-obj.mjs's export in Mixamo (one finger chain), so the body takes Mixamo's weights and the hands mannequin.mjs's. Its rigged mesh is tools/body/sculpt-src.bin, so passes can rebuild it. Left: shoulders fold and tear with the arms up or back, bodybuilder detail and bulk.
- REFINE.md rewritten: passes refine the sculpt (queue starts with the shoulders), the bots are not rebuilt in the cloud.
- render.html: b=male+sculpt+female (any list), play (loops as the app plays them). check.mjs checks every built body: 474 figures, 0 flagged.

## 2026-12-22 scheduled pass: hack-squat, sculpt queue item 0 (shorts edge and highlights through the shorts), with the full sweep (v120)
Queue item 0, the shorts and the highlights on them (worked on this pass; the other item-0 problems are untouched):
- Looked wrong (sculpt, renders Z1, Z2): the shorts field ran 1 to 6 cm above the sculpted waistband (about 108 cm at the front against a band top near 102), so a strip of skin above the band was drawn black, with a ragged top edge. The muscle colours were mixed in after the cloth, so any field reaching under the shorts painted over them: the abs ran down to the crotch in the ohp, and the lats and lower back ran onto the band in pull-ups. The glute edge was stair-stepped.
- Changed:
  - tools/body/bot.mjs trimShorts() (run by finishBody on the sculpt, the only body with its own shorts field): finds the band's top ledge (skin facing up) in 10 degree steps round the waist (about 101.6 at the front, rising to 105.5 at the back, hip ledges lower than the step before ignored), cuts the field 0.2 cm above it, and smooths it over the skin (4 passes), so the waist edge sits on the band and the hems are clean.
  - tools/body/build.mjs: the sculpt's muscle fields get 12 smoothing passes (the bots keep 6): its mesh is denser, so edges were jagged.
  - js/body-pose.js muscleValues(): the shorts cover the skin under them. Muscles outside the shorts (abs, obliques, lats, lower back, quads, hamstrings, everything except the hip muscles) are cut at the shorts' edge. The four that sit under them (UNDER_SHORTS: glutes, abductors, hip flexors, adductors) stay, so a hip thrust still shows its main muscle. New shortsValues().
  - js/figure-gl.js: a shorts-only attribute (mS), and the shader lays the shorts over those hip muscles as a muted blue (60% colour, 40% cloth), so they read as worked muscles under the cloth instead of bright skin patches. The female sports top is unchanged (muscles still drawn over it).
- Tried and dropped: deciding which muscles stay under the shorts from how much of each field lies inside them. The male bot's abs are 67% inside its shorts and would have stayed painted on, so a fixed list is used. Also tried twice the smoothing on the bots' clothes fields (muscles.mjs): no visible change, because their ragged shorts edges come from large triangles at the waist and hems, not from the field. Reverted, bots not rebuilt.
- Checked: sculpt waist from the front, sides and back (Z3, Z4), ohp and pull-up waist (Z8), squat and hip-thrust hips on all three bodies (Z5, Z6, Z7), key lifts at 320 by 240 before and after (S0, S1), bots at app size (K2, S2). Abs and lats now stop at the band on every key lift; quads stop at the hems.
- Left of this part of item 0: the bots' shorts edges are still ragged with white flecks at the waist and hems (coarse triangles: needs a finer mesh there, or a field evaluated per pixel); the male bot's shorts have a V notch at the front where the abs show. The muted glutes are a little weak at thumbnail size on the bots' hip thrust (the bar and plates cover most of them). The user should judge whether glutes on the cloth is the look they want (the alternative, hiding them, leaves hip thrusts with no visible main muscle). Other item-0 problems not started: grips (sculpt), shoulder shading and tears, wrong muscle shapes, bars clipping the sculpt.
Rotation (hack-squat):
- Looked wrong: the hands floated open in front of the shoulders, holding nothing (the machine had no handles), and on the sculpt they sank into its thick chest.
- Changed (js/figure-lifts.js): two handles, a short grip along the sled through each hand on an arm from its shoulder pad (rods, so handsFor() wraps the hand round them, index finger up the grip), and the hands 19 cm ahead of the shoulders (was 14) so they clear the chest. The SVG figure draws the same handles (SV1). Form checks unchanged and all pass.
- Checked (H1 before, H2, H3, H4 after): both bots make a closed fist round the grips, clear of the chest. The sculpt's hand clears the chest now, but its fingers only half close and the grip passes the side of its palm (the sculpt's wrap, SCULPT_WRAP, on a grip running along the forearm). Left for queue item 4 or the item-0 grips work. Quads read in all views; glutes and adductors (secondary) show muted on the shorts.
Sweep:
- check.mjs: 474 figures, 0 to look at.
- Motion checks (rom all, jump2, clear-check, flick all, limbs, side-check, lifts-check, nancheck, boxclip, forescan, cues, cues-side) run before and after: identical output apart from timings.
- undefs: body-pose.js and figure-gl.js only the typed arrays; figure-lifts.js all names resolved.
- Not run: the browser tests (figv, overflow, v36) are not in the cloud repo; the user runs them before merging.
- Merge: origin/main merged in; sw.js conflicted (main v119, branch v118), took main's, then bumped to lift-v120 for this pass's js changes.
- Next: queue item 0 continued: grips on the sculpt (fingers round rods and handles, thumb opposite), then the shoulder shading and tears. Next in the rotation: bulgarian-split-squat.

## 2026-12-23 scheduled pass: bulgarian-split-squat, sculpt queue item 0 (grips; shoulder tears measured), with the full sweep (v120, no bump)
Queue item 0, grips on the sculpt (worked on this pass):
- Looked wrong (G0, G1): the sculpt's fingers stayed nearly straight past the bar (deadlift side view: bar outside the fist), and the thumb swung into the space the bar should take. A cross-section of the closed hand (scratch tool, not committed) showed why: with SCULPT_WRAP the fingers went out from the palm and back at fingertip height, leaving a 1.2 cm gap under the palm that the thumb filled, so wrapPoint() put the bar beside the hand. Measured as the share of the bar's circle with skin within 1 cm (both hands, bar radius 1.4 and 1.6): 0.22 to 0.39 before; the male bot gets 0.92.
- Changed:
  - tools/body/build.mjs SCULPT_WRAP: searched over finger curl, thumb swing and thumb turn for the most skin round the bar in both hands and both radii, with no skin inside it. Fingers now bend most at the knuckles (80, 60, 60 degrees) and the thumb swings less (40, turn 15), so it closes round the far side of the bar. Coverage 0.69 to 0.81, no skin inside the bar.
  - Thick handles (radius 1.8 cm and more: hack squat handles, dip bars) failed with that grip (bar placed in the fingers). New SCULPT_THICK, a more open ring from the same search (coverage 0.50 to 0.64, nothing inside), stored as body.grips['wrap.thick'].
  - js/body-pose.js gripOf(): a body may carry a name.thick hand shape, used for rb 1.8 and more. Only the sculpt has one, so the bots are unchanged (their bins are not rebuilt and do not change).
  - tools/body/render.html: grip=name:JSON now also overrides the body's own grips (it only reached GRIPS before, which the sculpt and bots never use).
- Checked (G3, G4, G4L, G5a, G5b, G5c, after): fingers close round the bar in deadlift, rdl, bb-row, ohp, pull-up, back squat, bench (from above), hip thrust; the thumb wraps under the bar on the far side (deadlift from inside, pull-up from behind); fists round the dumbbells (bulgarian) and round the thick hack squat handles. Key lifts at 320 by 240 (K1, K2): no regressions.
- Left of grips: the front squat rack hand is open (relax grip, the fingertips rest under the bar by design). The sculpt's knuckles still show a small dark crease on the back of the hand in bb-row. A real grip has the bar a little deeper in the fingers; coverage 0.69 is good, not the bots' 0.92.
Queue item 0, shoulder shading and tears (tried, reverted):
- Looked wrong (S0): back squat and pull-up have a white sheet from the shoulder tip down to the chest and torn edges at the armpit; ohp has a two-tone delt patch and folds at the armpit.
- Tried: smoothing the sculpt's weights round each shoulder joint (12 passes, full inside 11 cm, none past 17, in finishBody). No visible change (S1), and the measured stretch got worse: shoulder triangles stretched over 6 times their rest area went from 112 to 146 (back squat), 71 to 96 (pull-up), 199 to 218 (ohp). Reverted, the sculpt rebuilt without it.
- Measured cause for the next pass: the upper arm's turn against the chest bone (scratch tool): back squat 156 to 159 degrees of which only 10 to 30 is swing, so the arm is rolled about 130 to 150 degrees about its own axis; ohp top 177; pull-up bottom 178; front squat 163. The bots show the same (male back squat 125 to 129). Skin weighted to both chest and arm blends across that roll and tears. The roll comes from elbowBack() (the olecranon direction) in js/body-pose.js. Ideas: give part of the roll to the forearm (forearm1/forearm2 already split it), or a twist-free upper arm frame for the shoulder skin (a second, roll-free upper arm bone the skin near the shoulder takes), or the clavicle rise in queue item 1.
- Not started: highlights wrong in places (ohp delt two-tone patch, triceps light patch), bars clipping the sculpt.
Rotation (bulgarian-split-squat):
- Checked (B0, B1, B2) on all three bodies: quads and glutes read in Angle and Side, adductors show muted on the shorts; both hands make fists round the dumbbell handles (after the grip change); rear foot lies laces-down on the bench top, nothing through the bench; head neutral. Looked wrong on the sculpt only: the rear ankle, fully pointed, folds into a hard crease across the instep and the foot reads blocky (queue item 8). No change to the motion.
Sweep:
- check.mjs: 474 figures, 0 to look at.
- Motion checks (prep, rom all, jump2, clear-check 19 over 1 cm, flick all 40 pairs, limbs 0, side-check 1 (the known inchworm), lifts-check 0 fails, nancheck 0, boxclip 52 over 2.5 cm, forescan, cues, cues-side): the same as the last pass (no motion changed).
- undefs: body-pose.js only the typed arrays.
- Not run: the browser tests (figv, overflow, v36) are not in the cloud repo; the user runs them before merging.
- sw.js already at lift-v120 on this branch against main, so no bump.
- Next: queue item 0, shoulders: the upper arm roll (above) first, then the muscle highlights and bars clipping the sculpt. Next in the rotation: incline-bench.

## 2026-12-23 scheduled pass (2): incline-bench, sculpt queue item 0 (shoulder tears, shading at bends, bars in the body, highlights, shorts edges), items 2 and 3 begun, with the full sweep (v120, no bump)
Measures (scratch tools, not committed; key lifts, 9 frames each, all three bodies). Sheets: shoulder-area edges grown by more than 2.5 cm. Folds: shoulder-area triangles facing more than 100 degrees from the shading normals. Bar depth: how far the bar's axis sits inside the skin. Start of pass to end:
- Sheets: sculpt 26222 to 3885, male 5686 to 1212, female 5516 to 918.
- Folds: sculpt 23930 to 4194, male 2760 to 172, female 2131 to 143.
- Bar depth on the sculpt: bench 5.0 to 2.2 cm, incline 5.9 to 1.5, close-grip 5.4 to 2.6, decline 5.6 to 2.4, bb-row 5.1 to 2.1, deadlift 4.2 to 2.6, rdl 4.1 to 2.3, front squat 5.1 to 1.9, ohp rack 5.9 to 3.6 (under the jaw), hip thrust 2.3 to 1.0. The bots: the same or better, except front squat (male 2.1 to 3.4, female 2.6 to 3.3 at the delts; see below).
Queue item 0, shoulder tears (the upper arm roll the last pass measured):
- Looked wrong (A0, A1): back squat, pull-up and ohp tore at the armpit and stood a white sheet from the shoulder tip to the chest; the shoulder top stood up in horns in the front squat.
- Changed:
  - js/body-pose.js: the skin round the shoulder takes only the upper arm's swing away from the chest; the arm's roll about its length fades in down the arm (from 20% of its length to past the elbow), as the humerus turns under the deltoid. Overhead (arm 100 to 140 degrees from hanging) the full roll comes back to the shoulder: tried without it, and ohp and pull-up got worse. New: alignQ(), smooth(), up(), ua.sw (swing-only frame), ua.tw. Each vertex now blends the short way from its own first bone (it took the first bone's unrolled frame before).
  - js/body-pose.js: shoulder rise. An arm raised past about 85 degrees turns the shoulder girdle up (up to 18 degrees about the chest's front axis, pivot near the breastbone), so the shoulder joint rises about 4 to 5 cm overhead, and the chest skin round the shoulder follows by a fixed per-vertex falloff (restOf R.gw). The male bot's ohp sheets went from 266 to 2 with it.
  - tools/body/bot.mjs finishBody, sculpt only: armpits() smooths torso, chest and arm weights over the skin round the armpit's deepest point (150 passes, radius 13 cm). shoulderCap() fades the arm's weight above the shoulder joint to the chest: Mixamo's auto-rig gave the arm 20 to 60% of the skin up to 12 cm above the joint and onto the trap. The bots' armpits have hard weights, so armpits() finds nothing there and their bins are unchanged by it.
- Tried and dropped: a tighter radius on the arm's side of the armpit (rArm 6 to 20): sharper change again, more sheets. Reverted.
- Checked (A2, A5, G1 to G4, F3, F4, R1, RP1 at 5 phases of ohp, pull-up and front squat, OC1 at the end): no tears or sheets at the armpit or shoulder top on any key lift. Left: one faint line on the side of the chest at the top of the ohp; the front squat's front delt is pressed in under the bar (the bots' bar depth there went up 1 to 1.3 cm because the front of the shoulder no longer rolls; full roll gave more sheets, so it stays).
Queue item 0, shading at bends:
- js/body-pose.js bendNormals(), used by figure-gl.js: where the skinned normal and the posed surface differ by more than about 30 degrees, the posed surface's normal takes over (fully past about 70). The dark underside of a raised arm, the streaks at the armpit and the wrong shadows at the front squat's shoulder are gone; flat areas keep the smooth skinned shading. It halved the folds on all three bodies (NN0 to NN3). render.html: bend=hi:lo, roll=, girdle= for tuning.
Queue item 0, bars in the body (the sculpt's bulk, checked against the bots, not the motion):
- tools/body/bot.mjs finishBody, sculpt only (SLIM): chest and belly brought in toward the joint line (front 0.82: they stood 19 to 21 cm ahead of it, the bots 14 to 18), thighs 14% slimmer round the femur (25 cm deep against 18), traps and shoulder tops lowered (skin 12.7 cm above the shoulder joints against the bots' 7.4 to 8.8) and thinned, the throat and upper chest brought in (13.9 cm ahead of the joints at the collarbones against 9.1), the neck 2.5 cm shorter and the head 7 cm back over it (HEADS: it sat 4.5 cm ahead of the bots' and the ohp bar went through the face). This is also a first step on queue item 3: less bodybuilder (T1 to T7, N1 to N7).
- A first try at the traps (fading out past the shoulder tip) left pointed delt tips: changed to fade only toward the neck.
Queue item 0, muscle highlights:
- Hamstrings (main in deadlift and rdl) showed only as a thin band under the hem from the side: the field now reaches round the outside of the thigh to the quads' edge (H5, H6), all bodies.
- Lower back showed as two thin strips on the sculpt: the erectors are now columns from the sacrum to the lower ribs, and every field is clamped to -1..1 before smoothing (a far-off bound of -10 dragged edges inward as the passes averaged it in) (LB to LB3), all bodies.
- Triceps on the sculpt looked short: measured, the field reaches 90% of the way to the elbow, as on the male bot. No change.
Queue item 0, shorts edge:
- Sculpt: the waistband cut ramps over 1.5 cm and is smoothed 8 passes: the jagged teeth along the band are gone (WB1, WB2).
- Bots: the clothes fields (shorts, female top) ramp over 6 to 8 cm and skip the smoothing, so the edge falls inside the large triangles where the plane does: straight waist and hem edges, no white flecks, no V notch on the male (WB3 to WB6). The female top's neckline and straps were a hard step in the field (blocky teeth across the shoulder blades): now a ramp, so its edges are straight (FT1, FT2, KF2).
Queue item 2 (surface) begun: the sculpt's normals averaged over the skin (8 passes) and its shape smoothed (6 Taubin passes), hands and head kept, the shorts' normals kept so the band still shades. The bodybuilder grain and sharp cuts no longer read as noise (SF0, SF8b, SP01), and it cut the folds again (13551 to 4194).
Queue item 0, grips: the front squat rack hand. All three bodies held the bar across the heel of an open hand with the fingers pointing up (FS1). Tried first: a cupped hand for a bar 6 to 9 cm from the hand point: barely changed (FS2), reverted. Then (js/body-pose.js handsFor, poseBody): a `rack` hand for a bar 4 to 9 cm from the hand point. figure-lifts.js puts the rack's hand point a forearm from the elbow, so it is the wrist: the wrist goes there, the hand points from it at the bar (the wrist bent back), palm up, the cupped fingers curling up past the bar (FS4, FS6, FS7, FS8). Bars are now wrapped within 4 cm of the hand (rods still 6): the front squat's hand comes to 5.96 cm late in the rep and snapped to a fist there; now it keeps the rack hand through the whole rep. Only the front squat uses it (scanned every figure). The first try put the palm's middle on the hand point and stretched the forearm to 1.6 (check.mjs flagged it): fixed as above, check.mjs back to 0. Pointing the hand straight at the bar bent the wrist back about 90 degrees and tore the sculpt's wrist (WR1): the hand now points halfway between the forearm's line and the bar (WRb, WR2), and the wrist barely creases. Smaller bends (rack=0.35, 0.6 in render.html) turned the palm down and tore more. Left: a gap at the top of the female's far upper arm in the front squat (WR3, WR45: the same with the old wrist bend, with the shoulder rise off and with the old full roll, so it is in the female mesh or its weights there; next pass).
Rotation (incline-bench), on all three bodies (IB1 to IB5):
- Chest and front delts read as main, triceps as also worked, in all three views; fists close round the bar; the bar sits over the chest at the bottom, nothing through the body (1.5 cm into the sculpt's chest, was 5.9); head neutral on the bench. At the top the sculpt's front delt patch is small from the feet end (the arm covers it), and its shoulder skin is clean (the start of the pass showed a fold sheet at the armpit there). No change to the motion.
Sweep:
- check.mjs: 474 figures, 0 to look at, after every change.
- Motion checks (prep, rom all, jump2, clear-check 19 over 1 cm, flick all 40 pairs, limbs 0, side-check 1 (the known inchworm), lifts-check 0 fails, nancheck 0, boxclip 52 over 2.5 cm, forescan, cues, cues-side): the same as the last pass (no motion changed).
- undefs: body-pose.js, figure-gl.js, bot.mjs, muscles.mjs only the typed arrays and process.
- Key lifts at 320 by 240 on all three bodies (K2, K3, K4ab, KF, W2, W2m): no regressions. Note: render.html loses the first canvases' WebGL contexts past about 16 canvases on one page; render in groups.
- Not run: the browser tests (figv, overflow, v36) are not in the cloud repo; the user runs them before merging.
- sw.js already at lift-v120 on this branch against main, so no bump.
- Also tried: a 30% share of the arm's roll at the shoulder at every angle (roll=0.2:1.1:0.3): fewer sheets on the sculpt (3626 to 2935) and the bots' front squat bar depth back by 0.6 cm, but more sheets on the bots (male 1220 to 1404, female 939 to 1201) and a small crease on the male's shoulder (R03). Not kept.
- Time: about 66 minutes (17:09 to 18:15 UTC).
- Next: the knuckle crease on the sculpt's hand in bb-row, the hip thrust's glutes on the shorts (weak at app size: the user should say if glutes on the cloth is the look they want); then queue item 1 (the shoulders are now mostly done by this pass: check pull-up, chin-up and front squat from every side) and item 3 (proportions: delts and lats). Next in the rotation: close-grip-bench.

## 2026-12-23 3D work scrapped
The user scrapped the 3D bodies (sculpt, X Bot, Y Bot, WebGL). Removed from this branch: js/figure-gl.js, js/body-pose.js, js/vendor/three.js, assets/body-*.bin, tools/body/. Kept: the SVG figure fixes (pull-up lats, rounded glutes, hip-thrust chin tuck, front-squat rack, goblet squat elbows, joint-shaped muscles, hack squat handles, chin-up grips). Checks after the cleanup match main: nancheck 0, lifts-check 0 fails, side-check 1 (inchworm), limbs 0, boxclip 52 over 2.5 cm. Passes from here refine the SVG figures only (REFINE.md). The SVG figures have no shorts: no shorts checks. Next in the rotation: close-grip-bench.

## 2026-12-24 scheduled pass: close-grip-bench, lifelike area: glutes from behind, with the full sweep (v122)
Rotation (close-grip-bench), Side, Feet end and Above at phases 0, 0.5 and 1, both builds, and a 16-frame strip (CG0 to CG2, CGs):
- Full range from lockout over the shoulders to the bar on the lower chest; forearms upright at the bottom; elbows tucked; triceps (main) read in the Feet end view through the press, chest and front delts as also worked; fists on the bar; nothing through the body. Rep time 2.6 s with an eased turnaround: not slow. No change.
User issues rechecked: pull-up and chin-up both hands overhand or underhand alike (PU), hands closed on the bar at app size, no bar in the body on the key lifts. No change.
Lifelike area: glutes and hips from behind (suggested on 12-17). Looked wrong (GL0, GL1, DB0): in deadlift, RDL and hinge views from behind the glutes (main) were two lumpy shapes: a pale patch inside each one, and a chalk band of bare pelvis under them.
- The pale patches were the pelvis highlight (always drawn over the pelvis group's fills) and the hip-side form (gluteus medius) drawn over the glute, both showing through the glute's tint.
- Changed (js/figure.js):
  - loft() takes `under`: for the pelvis the highlight sorts by depth with its forms, so it lies under the glutes and never shows through the tint. The rib cage keeps its highlight on top: with it under, the male pectoral outlines crossed in an X at the breastbone (pull-up and OHP Front, PUa). Reverted there.
  - The hip-side form sorts 3 cm back, so the glute and its tint lie over it.
  - Each glute has a low circle on the back of the pelvis (male T(-0.14, 5.4, -7.2) r 5, female T(-0.14, 6, -7.8) r 5.4), so the lower buttock is glute. Lower (-0.16) or larger put rounded lumps between the thighs in the bench Feet end view; -0.14 leaves a soft seat on the bench (TRY2).
- After (GL4, TRY, TRYf, UW, UWf): glutes are solid, even forms in both builds, the cleft reads, unworked glutes look clean from behind (pull-up, bb-row), deep squat from the side has a rounded rear. Left: a thin chalk strip still shows under the near glute at the bottom of the RDL from behind; the female waist ball shows as a round joint at the side of the trunk in a hinge from behind (existing).
- All 19 key lifts at app size, both builds (KLa3, KLb3, KLa3f, KLb3f): no regressions.
Sweep (start of pass and end):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check 1 (the known inchworm), boxclip 52 over 2.5 cm, clear-check 19 over 1 cm, jump2, forescan, rom all, cues, cues-side: identical outputs before and after. flick all 40 pairs, identical.
- muscvis all, before and after: no new dips; the kettlebell swing Angle dip (0.58) is gone.
- undefs: figure.js all names resolved.
- Not run: the browser tests (figv, overflow, v36), which are not in the cloud repo; the user runs them before merging.
- sw.js lift-v121 to lift-v122 (it matched main).
- Time: about 25 minutes (07:20 to 07:45 UTC).
- Next: the chalk strip under the glute in a deep hinge (the pelvis's lower back), hip thrust glutes from the Angle view (the tint is mostly hidden at the top). Next in the rotation: decline-bench.

## 2026-12-25 scheduled pass: decline-bench, lifelike area: the lat flare from the front
Rotation (decline-bench), Side, Feet end and Above at phases 0 and 1, both builds, and a 16-frame strip (DB0, DB0f, DBs):
- Full range from lockout to the bar on the lower chest, fists on the bar, nothing through the body, chest main and triceps and front delts as also worked, smooth descent. The female pectoral tint is small from the Side view (by design, above the breast). No change.
User issues rechecked on the key lifts at app size (KLa, KLb, KLaf, KLbf): pull-up grips match, no bars in the body, hands closed, no half reps. No change.
Looked into and left alone:
- The hip thrust's glutes from the Angle view at the top: only a sliver shows under the thigh. That is natural occlusion (the glutes are under the pelvis at lockout). No change.
- A lighter patch on the RDL's far glute from behind is the far glute's depth shading, not the lower-back tint over it. Raising the lower-back start (0.17 to 0.24) changed nothing visible, so it was reverted.
- The round shape at the side of the female trunk in a hinge from behind (the 12-24 entry called it the waist ball) is the far breast form below the trunk's silhouette, with its outline merged into the trunk's. Replacing the waist ball with a waist loft made a flatter, boxier waist from the front and did not touch that shape, so it was reverted.
Lifelike area: lats. Looked wrong (F_male, F_female): the pull-up's main muscle did not show at all from the front, and the bb-row from the front showed only faint patches. The lat tint faces back and sideways, so it faded to nothing from in front, although a real lat shows from the front as the flare down the side of the ribs under the armpit.
- Changed (js/figure.js): a worked lat also gets a tint on its outer edge: from the armpit point on the arm (so it follows the arm overhead or pulled down), widest just below the armpit and tapering to the waist, at the side of the ribs (female 0.87 as wide, so it stays inside her narrower trunk). It faces sideways (side plus a quarter back) and fades on its own, so it never shows through the chest.
- After (L2_male, L2_female, GD, GD2, KLa2, KLaf2, KLb2): pull-up and chin-up from the front show the lat flare at both sides, top and bottom of the rep; bb-row from the front has dark lat edges down the sides of the back; straight-arm pulldown from the side reads as a lat band; deadlift (lats also worked) shows faint flares. Back views unchanged.
- tools/figures/kb.html: optional pm= and sm= (muscle names split by ;) override the main and also worked muscles, to isolate one tint.
Checks (after the final change):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check 1 (the known inchworm), boxclip 52 over 2.5 cm, clear-check 19 over 1 cm, flick all 40 pairs, jump2, forescan, rom all, cues, cues-side: the same as the last pass (no motion changed).
- muscvis on pullup, chinup, lat-pulldown, straight-arm-pulldown, bb-row, db-row, cable-row, deadlift, inverted-row: 4 dips before, 2 after (the straight-arm pulldown Front dip is gone; left: lat-pulldown Side 0.23 and straight-arm-pulldown Angle 0.01, both there before). Female pullup, bb-row, lat-pulldown: 1 dip (lat-pulldown Side). muscvis all was not run (only the lat moves changed).
- undefs: figure.js all names resolved.
- Not run: the browser tests (figv, overflow, v36), which are not in the cloud repo; the user runs them before merging.
- sw.js already at lift-v122 on this branch against main, so no bump.
- Time: about 45 minutes (the container clock was unreliable this run).
- Next: the lat-pulldown Side dip (the lat fades as the arm comes down in front of it), the female breast form in a hinge from behind (it could flatten toward the trunk when the chest faces the floor). Next in the rotation: pushup.

## 2026-12-26 scheduled pass: pushup, lifelike area: the waist (one smooth trunk) and the female breast as a rise
Note on the stored prompt: it describes a reworked body on this branch since 12-25 (a one-piece trunk lofted from rings, a skull head, the neck as its own part, tappable data-m muscles), tools/figures/overlap.mjs and body.html. None of that is on origin/figure-refine or origin/main (the branch head was the 12-25 lat pass). This pass worked on the body as it is, and could not run overlap.mjs or render body.html. If that rework lives on another machine, push it and the next pass will build on it.
Branch: fetched; origin/main was already merged (no new commits).
Rotation (pushup), Side, Front and Angle at phases 0 and 1, both builds, a 16-frame strip (Side, Angle) and 7 camera angles (PU0, PU0f, PU1, PUs, GD):
- Full range from lockout to the chest near the floor, smooth descent, hands planted, chest main with triceps and front delts as also worked, elbows about 45 degrees. No overlaps out of place with the camera turned all round. Motion: no change.
- Looked wrong (PU1, PU0f): from the side the trunk was three pieces: a boxy rib cage with a hard bottom edge, a gap with the waist ball and a belly tint showing in it, then the pelvis. The female breast was a ball with its own contour circle under the arm.
User issues rechecked on all key lifts at app size (KLa, KLb, KLaf, KLbf): pull-up grips match, no bars in the body, hands closed, no half reps, tints on the right parts. No change.
Lifelike area: the waist and the breast. Changed (js/figure.js):
- The pelvis has a top ring at the waist (male t 0.24, female 0.23) and the rib cage starts lower (t 0.29, a little narrower than the pelvis's top ring, so its corner tucks inside). The rib cage takes its depth from its old rings, so the draw order is unchanged.
- loft() also draws a fill across the join (between t 0.235 and 0.315, just inside both outlines), so whichever of the pelvis and rib cage is drawn second shows no outline seam across the other. Without it a dark line like a belt crossed the waist from the front (W1); with it the waist is one smooth pinch in every view (W2 to W4, FIN).
- The belly tints (abs, obliques) now draw just over the pelvis and rib cage, since the longer rib cage hid them at the waist in side views (muscvis: 12 new dips, mostly woodchops, side bends and crunches). Not when the head end points at the camera and the belly does not face it (a pushup seen from the head end, where the chest hides the belly: abs showed through the chest, FIN). Toward that switch the tints fade, so they never pop (a hard switch made crunch dips).
- The female breast ('rise' form) has no contour or highlight: a lit face over a slightly darker one leaves a soft shadow under it, so it reads as a smooth rise in the trunk, not a ball (B1f to B5f). From the front it is subtler than before; the waist and hips still read female.
Checks (final code against the start of the pass):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check 1 (the known inchworm), boxclip 52 over 2.5 cm, clear-check 19 over 1 cm, jump2, forescan, rom all, cues, cues-side: identical outputs.
- flick all: 40 to 44 pairs. The new ones (walkout-pushup Side pelvis/ribs, hill-sprint Front thigh/ribs, cable-pushdown Angle upper/pelvis) are old near-tie depth flips whose boxes now overlap because the rib cage reaches lower. Rendered frame by frame (FL): nothing visibly changes.
- muscvis all: see the line below.
- undefs: all five figure files resolve.
- Not run: overlap.mjs and body.html (not in the repo), the browser tests (figv, overflow, v36; not in the cloud repo, the user runs them before merging).
- sw.js already at lift-v122 against main, so no bump.
- muscvis all, run today before and after: 92 dips before, 93 after. Gone: heel-touch Side, incline-walk Front. New in the list: leg-swing Angle (the hip-flexor tint fades as the leg swings back; frames 20 to 24 render the same as before, only the measured area crossed the line) and single-leg-rdl Front (listed as "low" before, at the same frames). No dip on the belly moves.
- Time: about 60 minutes (the container clock was unreliable again).
- Next: the female breast from the front could take a touch more shading if it reads too flat in the app; the far breast's outline still shows as a round shape at the side of the trunk in a hinge from behind; the lat-pulldown Side dip. Next in the rotation: incline-pushup.

## 2026-12-27 scheduled pass: incline-pushup, lifelike area: the female breast seen from behind
Note on the stored prompt: it again describes a reworked body (one-piece lofted trunk, skull head, separate neck, data-m muscles), tools/figures/overlap.mjs and body.html. None of it is on origin/figure-refine or origin/main, so this pass worked on the body as it is and could not run overlap.mjs or render body.html. If that rework lives on another machine, it needs pushing.
Branch: fetched; origin/main already merged (no new commits).
Rotation (incline-pushup), Side, Angle and Front at phases 0 and 1, both builds, a 16-frame strip (Side, Angle) and 7 camera angles at the bottom (IP0, IP0f, IPs, IPg2):
- Full range from lockout to the chest at the bench edge, hands planted on the box top, chest main with triceps and front delts as also worked, smooth descent, the box behind the body from the feet end and beside it from the head end. No overlaps out of place with the camera turned all round. No change.
User issues rechecked on all key lifts at app size, female (KLaf, KLbf): pull-up grips match, no bars in the body, hands closed, no half reps, tints on the right parts. No change.
Lifelike area: the female breast in a hinge from behind (named as next on 12-25 and 12-26). Looked wrong (HB): in rdl, deadlift and bb-row from behind, the far breast poked past the back's outline as a round lump at the side of the trunk, with its own outline merged into the trunk's: a feature stuck on, not part of the body.
- Changed (js/figure.js): the breast settles into the trunk as the chest turns away from the camera (bIn = 1 - smooth(-0.6, 0.1, dot(chest direction, view))): its circles move up to 3.4 cm in toward the ribs and shrink by up to a fifth. Side on and from the front (dot above about 0) it keeps its full rise, and the change is smooth, so nothing pops as the camera turns or the trunk tilts. Male unchanged.
- After (HB4, KLaf, KLbf): no lump at the side of the trunk in rdl, deadlift or bb-row from behind; the bb-row Angle view (chest partly toward the camera) keeps the breast; front, side and bench views unchanged.
- tools/figures/shot.sh now clears its Chrome profile each run: one render (HB2) showed the old fig-bundle.js from the browser cache and looked like the change did nothing.
Checks (after the change against the start of the pass):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check 1 (the known inchworm), boxclip 52 over 2.5 cm, clear-check 19 over 1 cm, flick all 44 pairs, jump2, forescan, rom all, cues, cues-side: identical outputs.
- muscvis, female, on the chest, hinge and pull moves (bench-press, incline-bench, decline-bench, close-grip-bench, the four pushups, deadlift, rdl, bb-row, db-row, pullup, ohp, hip-thrust): identical before and after (7 dips, all old). muscvis all was not run (male figures are unchanged).
- undefs: all five figure files resolve.
- Not run: overlap.mjs and body.html (not in the repo), the browser tests (figv, overflow, v36; not in the cloud repo, the user runs them before merging).
- sw.js already at lift-v122 against main, so no bump.
- Time: about 10 minutes (07:20 to 07:30 UTC).
- Next: the lat-pulldown Side dip (the lat fades as the arm comes down in front of it); the far upper arm showing above the back at the bottom of a pushup from the side could be checked against a photo. Next in the rotation: decline-pushup.
## 2026-12-27 body rework merged (local session, not a scheduled pass)
The reworked body replaces the old figure on this branch. The nightly changes to the pelvis loft, waist ball, rib cage, breast form, lat flare forms and belly tints (12-24 to 12-27) were to code the rework removed; the rework covers each of them (one-piece trunk, lat patch wrapping under the armpit, breast as a rise in the trunk). The glute's low circle was kept.
- Body: trunk lofted from rings (TR, trunkS), featureless skull head shaped from the mannequin mesh, thicker neck as its own part drawn under trunk and head, sloped traps, flush joints.
- Muscles: patches on each part's surface (patch, limbS), pecs fanning to the armpit, abs with tendon seams (seam), lats as a V, quads with the teardrop, two-headed calves. opts.tint and data-m make every muscle tappable.
- Female chest: a smooth rise in the trunk's surface (r.bump in trunkS), the pec patch over it and a soft fold under it. No breast form.
- Overlaps: each arm and crossed limb is drawn on the side of the trunk or other limb its line of sight says (thresholds: arm vs trunk 2 of 5 bone points with a margin of 2, limb vs limb 3 with a margin of 3, so near-even cases do not flicker). The trunk's top rings have no outline (no collar on the neck); its bottom rings have a thin one; a form facing well away has no outline (no hem line across the far thigh).
- New check: tools/figures/overlap.mjs (see REFINE.md). Key lifts 0 in both builds with the camera turned all round; all moves, male: 3 (decline-crunch, weighted-situp).
- Checks: lifts-check 0 fails, side-check 1 (known), boxclip 52, nancheck 0, flick keys 4 (diamond-pushup, one frame); flick all was 64 at the looser thresholds and was not rerun at the final ones.
- Not run: muscvis, rom, cues, the browser tests (figv, overflow, v36).
- Next: the 3 overlaps left, flicker in box-jump and inchworm, the recovery screen swap to this figure.

## 2026-12-27 manual pass (asked by the user): glutes and buttocks
The user: "The butts look weird and lumpy and the glutes are just pills that don't follow the motion there well at all." Rendered every key lift with the hips close up, both builds, from the side, behind (y270) and three-quarter (y300): the glute was one convex blob of six circles, so in a squat or deadlift setup it stuck out behind the hips as a pill, and from behind it sat between the thigh tops like small briefs.
Changed (js/figure.js):
- New chain(): a bent form, drawn as hulls of neighbouring slices (one circle or a row), so it can curve round a joint. Tints are mixed into the colour, so overlapping pieces don't band.
- The glute is a chain of 10 slices that curves round the back of each hip joint, from the sacrum to the fold on the back of the thigh (a quadratic curve in direction and distance from the hip). Each slice has a medial and a lateral circle, so it is wide and only moderately deep. It keeps its volume (longer and flatter when stretched round a flexed hip, fuller at lockout), flattens and draws in from the outer hip in deep flexion (no ball on the side of the hip), and has no outline over its first slices, so it grows out of the lower back.
- It is drawn in its thigh's group (without changing the thigh's depth), so the buttock and thigh outlines merge. Seen from behind (the back of the pelvis toward the camera) a glute turned toward the camera puts its thigh over the trunk (q.overTrunk; overlap.mjs skips those pairs). Turned well away (from in front) it isn't drawn, so its tint can't show through.
- The trunk's axis below the hip joints bends toward the thighs as the hips flex, so the crotch sits between the thighs in a squat instead of trailing behind as a pointed flap.
- A glutes patch on the trunk's own buttock, so the colour reads where the trunk covers the far glute.
- formBlob removed (unused).
- kb.html: a view can be a yaw (y0 to y359, 270 behind).
Checks against the start of the pass: nancheck 0, overlap 0 (both builds), clear-check 19, boxclip 52, side-check 1, limbs 0, lifts-check same. flick all: 72 to 78 pairs. Gone: band-good-morning, band-pull-through, cable-pull-through, iso-row. New: burpee Angle (shin and thigh, shin and forearm), crunch Angle (thigh and trunk), incline-db-curl Side and stair-climber Angle (thigh and gear), near ties where the thigh outline now includes the buttock. Rendered frame by frame (flk, flk2): nothing visibly changes. A frame has 382 shapes against 332 before (about 15% more SVG); a pose takes about 10% longer to draw.
REFINE.md: the body comes first. Every pass must make one visible improvement to the body's shape, judged up close and from behind as well as in the set views.
Next: the back of the hip is slightly faceted up close in a deep squat side view (the trunk's bottom rings); the top of the thigh is a round end seen from a back three-quarter view in a squat.

## 2026-12-28 scheduled pass: decline-pushup, lifelike area: the buttock in a hinge and squat seen from behind
Branch: fetched; origin/main was already merged (no new commits).
Rotation (decline-pushup), Side and Angle at phases 0 and 1, both builds, plus Front, y300 and y250 close up (DP0, DP0f, DPz):
- Full range from lockout to the chest near the floor, hands planted, feet on the box, the box beside or behind the body, upper chest main with triceps and front delts as also worked. No change to the motion.
- From the head end (Front 1) the hips show as two round shapes with outlines past the trunk. That is the buttock seen from above with the hips raised, so it was left alone. The y250 view (behind) shows a reasonable buttock.
User issues rechecked on the key lifts at app size and close up: grips, bars, hands, half reps, overlaps. Nothing new.
Lifelike area: the buttock from behind. Looked wrong (GB, DBG, DBG2, DBG5): seen from behind or a back three-quarter view in a deadlift setup, an RDL or a squat bottom, the worked glute was a blue patch on the upper half of the buttock, with two bare chalk balls under and round it. Colour-coded renders (glute chain red, thigh green) showed why: the thigh's fill was drawn over the glute chain. Both are in the thigh's group at layer 1 and sort by mean depth, and the chain's mean includes its first slices inside the lower back, so the thigh top won. The flexed glute was also small (pulled in 30% and shrunk 15% in deep flexion) and its foot sank inside the thigh.
Changed (js/figure.js):
- The glute chain's fill is at layer 1.1 when it faces the camera (g.face > 0.05), so it lies over its thigh's fill. Turned away it keeps layer 1 and depth sorting. Outlines are unchanged (layer 0, under every fill).
- In flexion the glute keeps more of its size: distance round the hip shrinks 18% (was 30%), depth 8% (was 15%), the outer hip pulls in 40% (was 80%). Its foot reaches further down and back over the top of the hamstrings (R1 10 + 3 flex, tback 0.5 + 0.7 flex), and the foot tapers less.
- The thigh's top circle shrinks up to 10% with hip bend. Shifting it toward the front was tried and pushed it up into view from behind, so it was not kept.
- The glute tint covers its whole form (radius 0.99, was 0.9). The base glute showed as a chalk notch inside the tint at the bottom of the RDL (it was there before).
- A glutes patch on the top back of the thigh (t 0.02 to 0.27, drawn under the buttock's tint with z -5, so their join shows no line) joins the glute and hamstring colour in the RDL. It is faint where the back of the thigh faces down.
After (A6, FIN, G1, KFab, Rcmp): from behind and the back three-quarter view the glutes are solid and fill the buttock in the deadlift setup, RDL and squats, both builds. The RDL's glute colour runs into the hamstrings, and the notch is mostly gone. Side views are unchanged. All key lifts at app size, both builds (KL, KLf): no regressions.
Checks (before and after on the same run):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check all good, boxclip 52 over 2.5 cm, clear-check 19 over 1 cm, jump2, forescan, rom all, cues, cues-side: identical.
- overlap keys male 30 and female 30: 2 in both before and after (bulgarian-split-squat y300, thigh1 over fore1, 4 of 8 frames). This is not from this pass. overlap all male was not run (it takes about 5 minutes and only the glute's draw order changed).
- flick all: 78 pairs before and after.
- muscvis on 15 glute and hinge moves (deadlift, rdl, the squats, hip-thrust, decline-pushup, glute-bridge, kb-swing, good-morning, lunge, step-up, leg-press): male 12 dips before and 12 after, female 13 before and 11 after. Gone: the kb-swing Front dip, back-squat Front low. New: rdl Front low 0.28 (male), the only new entry. Worked-glute area is up across these moves. muscvis all was not run.
- undefs: figure.js all names resolved.
- Not run: pose-check (no motion changed), the browser tests (figv, overflow, v36; not in the cloud repo, the user runs them before merging).
- sw.js already bumped against main, so no bump.
- Time: about 35 minutes (07:20 to 07:55 UTC).
- Next: in a deadlift setup seen from behind, a chalk band of thigh still shows under the glutes. The back of the thigh faces down there, so the thigh's glute patch is faint. In a deep squat from a back three-quarter view the near glute still has its own full outline against the lower back. The bulgarian-split-squat y300 overlap. Next in the rotation: diamond-pushup.

## 2026-12-29 scheduled pass: diamond-pushup, lifelike area: the buttock in a hinge seen from behind
Branch: fetched; origin/main was already merged (no new commits).
Rotation (diamond-pushup), Side, Front, Angle, y300, y250 and y60 at phases 0, 0.5 and 1, both builds, and a 16-frame strip (DP, DPf, DPF, DPs):
- Looked wrong: the hands were 16 cm apart and right under the shoulders, the same place as a plain pushup with the hands a little closer. The app's steps say "hands together under your chest, index fingers and thumbs touching" and "lower your chest to your hands".
- Changed (js/figure-lifts.js): pushup() takes o.handBack, the hands' distance behind the shoulders. The diamond pushup has the hands 11 cm behind the shoulders and 5.5 cm either side of the middle (HZ 5.5, was 8), and the bottom stops with the chest about 7 cm over the hands (it lowers onto them). The "Hands under the shoulders" check would fail by design for this move, so for it that line is now an info line, "Hands under the chest" (11 cm behind the shoulders).
- After (DP2): from the front the arms make a V meeting at the hands under the chest; from the side the arms slope back from the shoulders and the elbows stay by the ribs at the bottom. Full range, triceps main, chest and front delts also worked. pose-check gap score for this move: 120 to 110.
User issues rechecked on all key lifts at app size, both builds (KLa, KLaf, KLbf): grips, bars, hands, half reps, tints. Nothing new.
Lifelike area: the buttock in a hinge from behind (named next on 12-28). Looked wrong (G0, G0f): in a deadlift setup, the bottom of an RDL and a squat seen from behind, each worked glute was a blue patch over the top half of the buttock with a bare chalk lobe, outlined, under it. A render with the glute chain in red and no tint (G3) showed two causes:
- The glute's foot used tback (the pelvis's back direction made square to the thigh), which turns toward the top of the thigh once the hip is flexed past about 60 degrees. So in a hinge the glute curled up over the hip instead of running down the back of the thigh, and the thigh's top showed under it.
- The glute chain's fill was at layer 1.1, under the thigh's highlight rings (1.5 and 1.6), so the highlights showed through an untinted glute as chalk patches.
Changed (js/figure.js):
- The foot runs along the thigh's own back (tpost = cross(tdir, sideH)), weight 0.3 + 0.4 flex, at a fixed 10 cm from the hip (was 10 + 3 flex). The middle of the curve uses the mean of tback and tpost. Standing the two directions are the same, so the upright glute is unchanged.
- In flexion each slice gets a third circle, pulled halfway toward the inner side of the hip, so the bent chain has no chalk notch inside its curve at the cleft. Its weight grows from zero with flex, so nothing pops.
- The chain's fill is at layer 1.7 when it faces the camera, over the thigh's highlights.
After (HB, HE, HF, ST): from behind, both builds, the glutes fill the whole buttock in a deadlift setup and down into the hamstrings at the bottom of the RDL. No bare lobes, and the notch the RDL had is mostly gone. From the side the glute stays inside the body's outline and runs a short way down the back of the thigh (deadlift setup, RDL bottom, squat bottom). The 16-frame Back strips of deadlift and RDL change smoothly. Key lifts at app size: no regressions.
Checks (after against the start of the pass, same run):
- nancheck 0 NaN, limbs 0, side-check, boxclip 52 over 2.5 cm, clear-check 19 over 1 cm, jump2, rom all, cues, cues-side: identical.
- lifts-check: 0 fails. Only the diamond-pushup lines changed (the info line above, elbows 58 degrees at the bottom).
- forescan: one new line, diamond-pushup 26 degrees at the bottom (just over 25). With the hands together and the elbows by the ribs the forearms have to slope in, and the other pushups are listed at 30 to 33. Left on purpose.
- overlap keys male 30 and female 30: 2 before and after (the bulgarian-split-squat y300 one from 12-28). overlap all male was not run (about 5 minutes; only the glute shape and one key lift changed).
- flick all: 78 to 76 pairs. Gone: diamond-pushup Front forearm and trunk or neck (4 lines), inchworm Angle (it moved to a 2-frame entry). New: diamond-pushup Front arm and forearm (1 frame), iso-row Side forearm and gear, cable-pull-through Angle arm and forearm. The last two are 1-frame near ties in parts this pass did not change.
- pose-check all: only diamond-pushup changed (above).
- undefs: figure.js and figure-lifts.js resolve.
- Not run: muscvis (slow; the worked-glute area only grew in the renders), the browser tests (figv, overflow, v36; not in the cloud repo, the user runs them before merging).
- sw.js: main now has the earlier figure work merged, so the branch had no bump of its own. Bumped to lift-v133.
- Time: about 30 minutes (07:21 to 07:50 UTC). The baseline run of all checks took about 10 minutes of it.
- Next: in a deadlift setup seen from the side, a small chalk crescent is still left inside the glute's curve under the hip. The near glute's outline against the lower back in a deep squat from y300. The bulgarian-split-squat y300 overlap. Rotation starts again: deadlift.

## 2026-12-30 scheduled pass: deadlift, lifelike area: the back of the hip in a hinge and squat
Branch: fetched; origin/main was already merged (no new commits).
Rotation (deadlift), Side, Front, Angle, Back, y300, y270, y240 and y60 at phases 0, 0.5 and 1, both builds, close up (z 2.5) and 16-frame Side, Front and Back strips (DL, DLf, DLz, DLs):
- Motion: full range from the floor to lockout, the bar in front of the shins and over the midfoot, hands closed on the bar, glutes and hamstrings main, back and quads also worked. No change to the motion.
- Looked wrong: in the setup seen from the side the back of the hip was a box with two corners, a straight edge standing out behind the buttock. A render with the trunk coloured (DLd) showed it was the trunk's bottom rings: below the hip joint they keep their full depth behind, so in deep hip flexion they stick out past the glute. From behind (y270, y300) a chalk rim of the thigh's top showed outside and under each worked glute, and the trunk's bottom hung between and under the buttocks.
Changed (js/figure.js):
- The trunk's rings below t 0.16 give up depth from behind as the hips flex (up to 30% at full flexion, the front of the ring stays put, so the groin doesn't move). Standing nothing changes. In a hinge or squat the buttock's own round curve is now the outline from the lower back to the thigh.
- The flexed glute spreads over the outer hip (outer circle 2.2 + 1.2 flex cm out, female 2.6 + 1.2; it used to pull in 40%), so from behind no bare thigh top shows beside it.
- Its last four slices thin by up to 24% in flexion, so the foot doesn't hang under the thigh as a knob now that the trunk no longer hides it. Pushing the foot further down the back of the thigh (tpost 0.3 + 0.8 flex, then 0.6) covered the chalk band under the buttock from behind but made a knob from the side, so it stays at 0.3 + 0.4.
After (DLz2 to DLz6, C1, C2, E1, E1f against C0, E0 from a copy of the unchanged branch): the deadlift setup, RDL bottom, goblet and back squat bottoms and the bb-row setup have a smooth round buttock from the side in both builds; from behind the glutes fill each lobe to its outline. Hip thrust, hack squat and split squat are unchanged. Strips of deadlift Back, back-squat Side, rdl Back, deadlift Side and goblet-squat Back (female) change smoothly. All key lifts at app size, both builds (KL1, KL1f, KL2): no regressions.
User issues rechecked on the key lifts at app size: grips (pull-up overhand both hands), bars, hands, half reps, tints. Nothing new.
Checks (after against a clean copy of the branch, same run):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails (identical apart from timings), side-check 1 need a look (bench-tspine, known), boxclip 52 over 2.5 cm, clear-check 19 over 1 cm, jump2, forescan, rom all, cues, cues-side, pose-check all: identical.
- overlap keys male 30 and female 30: 2 before and after (the bulgarian-split-squat y300 one). overlap all male was not run (about 5 minutes; only the hip's shape changed, not draw order).
- flick all: 76 to 74 pairs. Gone: crunch Angle thigh and trunk. New: band-pull-through Angle arm and forearm, a 1-frame near tie in parts this pass did not change.
- muscvis on 15 glute and hinge moves, both builds: the same entries before and after (bb-row Side low 0.15 to 0.14, good-morning Angle dip 0.08 to 0.06). muscvis all was not run.
- undefs: figure.js resolves.
- Not run: the browser tests (figv, overflow, v36; not in the cloud repo, the user runs them before merging).
- pose-check: the top gaps (db-thruster 357, wall-ball 329, squat-jump 315) look like a phase offset rather than a wrong pose: each clip starts in the squat or rack, ours standing or at lockout. Not changed; the next pass should confirm the phase against the app's steps before moving any pose.
- sw.js already bumped against main (lift-v133), so no bump.
- Time: about 25 minutes by the clock (07:21 to 07:45 UTC); the before and after checks ran side by side.
- Next: from behind in a deadlift setup a thin chalk band still shows under each glute (the thigh's top cap, beyond the thigh's glute patch). In a deep squat seen from the side, the glute's tint and the thigh's glute patch leave a chalk gap that reads as a boot shape (the shape untinted is smooth). The far glute's own outline in a deep squat from y300. The bulgarian-split-squat y300 overlap. Next in the rotation: back-squat.

## 2026-12-31 scheduled pass: back-squat, lifelike area: the glute's tint at the bottom of a squat
Branch: fetched; merged origin/main (one new commit, the exercise page; fast-forward, no conflicts).
Rotation (back-squat), Side, Front, Angle and y0, y60, y75, y80, y85, y90, y120, y240, y270, y300 and y330 at the bottom, both builds, close up (z 2 to 4.5), with no tint and with the glutes alone tinted, plus 16-frame strips (Side, Front, Angle, y60, y300):
- Motion: full range to parallel, bar on the upper back over the midfoot, hands closed on the bar, quads and glutes main, adductors supporting. No change to the motion.
- From the front at the bottom the quads show only as a band at the hip crease. That is right for a thigh pointing at the camera (its top is edge on), so it was left alone.
- Looked wrong, both builds: from the side at the bottom the glute's tint and the thigh's glute patch left a chalk gap that read as a boot shape, with a dark seam line across it. From y300 and y330 the near glute's tint ended in a straight edge and a spike, with a chalk band under it. From y60 and y120 the outer hip was a pale grey-blue lump with its own outline (the glute's tint at about 40% where it turns edge on). Untinted, the buttock's shape was already smooth: the fault was in the tint.
- Cause (found by drawing the thigh red): in deep hip flexion the thigh's first circle, a ball round the top of the femur, stands out behind the hip under the buttock. The thigh's glute patch starts at the hip (t 0.02), so it never reached that ball, and its outline drew seams where it met the buttock's tint.
Changed (js/figure.js):
- The thigh's glute patch runs onto the thigh's top ball in hip flexion: its surface gets rings that shrink to the ball's pole, and its top edge moves from t 0.02 up to near the pole, and 50 degrees further round the outer side, as flexion grows (smooth(0.9, -0.4), the same flexion measure as the buttock). Upright nothing changes.
- patch() takes noLine. The glute patch uses it, so no outline runs where it meets the buttock's tint (this also removed stray dark lines under the adductors from the front).
- The buttock's tint fades over face -0.25 to 0.2 (it was -0.2 to 0.3), so edge on it reads as blue rather than a grey lump. Turned away (face 0.05 or less) the tint shares the fill's layer, just above the fill by depth (bias 0.002), so the thigh or pelvis in front hides it. At layer 2 a fuller tint painted over the far thigh in hip-thrust y60. A steeper fade (-0.35 to -0.22) made good-morning and cable-pull-through Front tints pop in and out (muscvis), so it was backed off to this one.
- Tried and dropped: keeping hidden points in place on rings that face the camera (it lit the far thigh's inner side at y60), and taking the patch's inner edge 18 degrees further round (a small arrowhead at the groin from y85).
After (BS8 to BS12, HA to HA8, FA against base renders): from the side the squat-bottom glute is one smooth blue shape in both builds. From y300 and y330 the near glute covers the buttock to its outline, with no spike or seam. From y60 the outer hip is a clear mid blue, and at y75 it is chalk with no grey rim. The deadlift setup from the side lost the chalk crescent inside the glute's curve that the 12-30 entry noted, and the RDL bottom from behind lost its two chalk notches. Hip thrust, front squat and bb-row look as before. Strips change smoothly. All key lifts at app size, both builds: no regressions.
Left on purpose: straight from behind (y270) a thin chalk sliver under each glute is the back of the thigh (hamstrings, not worked in a squat). A patch wrapped all the way round showed it can't be the glute's. From y80 the untinted buttock is still a grey hood at the near knee, as before.
User issues rechecked on the key lifts at app size: grips, bars, hands, half reps, tints. Nothing new.
Checks (after against a clean copy of the branch, same run):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check 1 need a look (bench-tspine, known), boxclip 52 over 2.5 cm, clear-check 19 over 1 cm, jump2, forescan, rom all, cues, cues-side, pose-check all, flick all (74 pairs): identical.
- overlap keys male 30 and female 30: 2 before and after (the bulgarian-split-squat y300 one). overlap all male was not run (about 5 minutes; draw order only changed for the glute's tint when it faces away).
- muscvis on 15 glute and hinge moves, both builds: 8 to 10 lines (male) and 7 to 10 (female). New: back-squat Front low 0.29 and cable-pull-through Angle low. These are wider ranges, not drops: the tint is now fuller at the bottom and in the hinge. Also new, female only: cable-pull-through Angle dip 0.59. Its strip shows the glute narrowing smoothly as she stands and it goes behind the near leg, which is natural occlusion. good-morning Angle dip: as before. muscvis all was not run.
- undefs: figure.js resolves.
- Not run: the browser tests (figv, overflow, v36; not in the cloud repo, the user runs them before merging).
- pose-check sweep: the top three gaps (db-thruster 357, wall-ball 329, squat-jump 315) are all looping moves. pose-check takes the far end as the last frame (p 1), which for a loop is back at the start, and the middle as p 0.5. So a squat jump reads as 1 degree of hip range, though its strip goes to a deep squat at frames 8 to 10. Wall-ball reaches parallel. No poses changed. A later pass could teach pose-check to take a loop move's far end from its middle key; until then later passes should skip these three.
- sw.js: main had no figure bump of its own, so bumped to lift-v137.
- Time: about 32 minutes by the clock (07:21 to 07:53 UTC), with the before and after checks run side by side.
- Next: the grey hood of the untinted buttock at the near knee from y80 (the fill shows a little longer than its tint before it is hidden at face -0.35). The bulgarian-split-squat y300 overlap. pose-check far end for loop moves. Next in the rotation: bench-press.

## 2027-01-01 scheduled pass: bench-press, lifelike area: the pec over the chest seen from the feet and low angles
Branch: fetched; origin/main was already merged (no new commits).
Rotation (bench-press), Side, Feet end, Above, y60, y120, y150, y240 and y300 at phases 0, 0.5 and 1, both builds, close up (z 2.5 to 4) with all tints and with the chest tinted alone, plus 16-frame strips (Feet end, Above) of bench-press, incline-bench and pushup Front:
- Motion: full range, bar from lockout to the lower chest, hands closed on the bar, pec main, triceps and front delts supporting. No change to the motion.
- Looked wrong, female: from the feet end, y120 and above, the pec showed as two stray blue lines with almost no fill. The lines were the fold under the breast (seam, t 0.585 to 0.64), drawn in the chest's colour but lying below the pec patch, whose lower edge stopped partway up the breast rise (t 0.62 to 0.66). From above the fold showed as a blue curve outside the pec fill: tint spilling past the muscle.
- Looked wrong, male: from the feet end the pec was a pale band at the chest's horizon that read as a supporting muscle, not the main one. The male chest is flat past t 0.64, so the pec faces away from the feet, and the patch fade (smooth(0.15, 0.45) of how much it faces the camera) left it at about half strength.
Changed (js/figure.js):
- The female pec's lower edge follows the fold under the breast (t 0.615 at the sternum, 0.57 at the breast's middle, 0.625 at the outer side), so the pec covers the breast rise and the fold is its lower edge. Nothing blue lies outside the fill.
- The male trunk has a low pectoral rise (ring bump, 1.7 cm at most, centred at deg 56 and 124, width 30): it starts at the pec's lower border (t 0.7, falloff 0.05 below) and flattens toward the collarbone (0.13 above). The lower chest has a soft ledge and the pec faces a little down the body. Standing, the chest's outline from the side barely changes.
- The patch fade runs over 0.15 to 0.32 (was 0.15 to 0.45), so a worked muscle seen at a glancing angle keeps its full colour. The cut-off stays at 0.15, so nothing new pops in.
After (C2, C4m, STm, STf, against BP2, C1, C1m): from the feet end the pec reads as main blue in both builds, and in the female it covers the breast rise down to the fold. Above and y120 are clean. Strips change smoothly. All key lifts at app size, both builds, pixel-compared with a clean copy: only bench-press, close-grip-bench, decline-bench Feet end and Above and pushup Front changed, and every change is a stronger pec or triceps tint. ohp and pullup close up: no visible change.
Looked at and left: from y60, y120 and y150 the round form at the front of the bench is the near knee seen end on, not a lump. From the feet end the crotch still shows the trunk's bottom outline as a dark Y with a chalk slit under it.
User issues rechecked on the key lifts at app size: grips, bars, hands, half reps, tints. Nothing new.
Checks (after against a clean copy of the branch, same run):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check (bench-tspine, known), boxclip, clear-check, jump2, forescan, rom all, cues, cues-side, pose-check all: identical.
- overlap keys male 30 and female 30: 2 before and after (the bulgarian-split-squat y300 one). overlap all male was not run (about 5 minutes; draw order did not change).
- flick all: 74 pairs before and after. Only the pixel figures of two existing lines (burpee Angle, inchworm Side) changed.
- muscvis on 16 chest and press moves, both builds: 16 to 16 lines (male), 14 to 13 (female). The female bench-press Feet end dip is gone, and the male one eased (0.40 to 0.46). Two new "low" lines (male decline-pushup Side 0.28, female pushup Side 0.28) come from a larger area at the visible end of the rep, not from a drop. muscvis all was not run.
- undefs: figure.js resolves.
- Not run: the browser tests (figv, overflow, v36; not in the cloud repo, the user runs them before merging).
- pose-check sweep: the top three gaps are still the loop moves (db-thruster, wall-ball, squat-jump) that the 12-31 entry explains. Skipped.
- sw.js already bumped against main (lift-v137), so no bump.
- Time: about 15 minutes by the clock (07:21 to 07:35 UTC), with the before and after checks run side by side.
- Next: the dark Y and chalk slit at the crotch seen from the feet end on a bench. The grey hood of the untinted buttock at the near knee from y80. The bulgarian-split-squat y300 overlap. pose-check far end for loop moves. Next in the rotation: rdl.

## 2027-01-02 scheduled pass: rdl, lifelike area: the hamstrings and erectors (the back of the thigh and the lower back)
Branch: fetched; origin/main was already merged (no new commits).
Rotation (rdl), Side, Front, Back, y0, y180, y210, y240, y270, y300 and y330 at phases 0, 0.5 and 1, both builds, close up (z 2.2 to 2.5), plus 16-frame strips (rdl Back, good-morning Angle):
- Motion: full range from lockout to just below the knees, knees soft, bar close to the legs over the midfoot, hands closed on the bar, hamstrings and glutes main, lower back and forearms supporting. No change to the motion.
- Looked wrong, both builds: the hamstrings were a pointed lens on the back of the thigh (t 0.1 to 0.95), an outlined pill that read as stuck on, and its rounded top with a dark outline sat over the bottom of the glute. The erectors were two short pointed leaves (t 0.02 to 0.48) in the lower back.
Changed (js/figure.js):
- Hamstrings: a new outline. Narrow under the buttock, broad over the back of the thigh (deg -20 to -160, leaving the outer side for the iliotibial band), and split at the knee into the outer tendon (biceps femoris) and the inner ones (semitendinosus, semimembranosus), with the hollow behind the knee between them. Knee bend moves the widest point and the top of the hollow up the thigh (0.5 to 0.43, 0.7 to 0.65 at full bend).
- Its top follows the glute's lower border (t 0.2 to 0.25, a soft dome). patch() takes a number for noLine: no outline above that t. The hamstrings use 0.3, so the fold under the buttock is their top edge. Where the glutes are main and the hamstrings supporting (back-extension), the supporting tint no longer lies over the glute's blue. Tried and dropped: drawing the patch under the buttock (layer 1.6) put the buttock's chalk foot over the far hamstring at y300 and y240. A flat top edge read as a hard cut under the female buttock, and a top dipping at the middle read as an M.
- Erectors: a column each side of the spine (t 0.01 to 0.6), narrow on the sacrum, thickest over the lumbar spine, thinning up under the lats. Not a leaf any more.
- Sweep fix (overlap): an arm in front of a thigh now needs 2 bone points in front, not 3, to be drawn over it. A forearm hanging beside the hip often crosses only part of the thigh's tube. The thigh keeps the stricter test (moving it back put the trunk's buttock over its glute as an outlined oval), and so does the shin (a hand holding the shin in seated-forward-fold, stretch-hamstring and stretch-pigeon made 1-frame flips at 2). This fixes the bulgarian-split-squat y300 overlap that earlier passes carried: the dumbbell hand now goes over the front thigh at the bottom.
After (R3 to R8, A1 to A5, A3f to A5f, BSS4, against base renders B1, B2 from a clean copy of the branch): the back of the thigh reads as hamstrings with a forked lower end, from behind the glute flows into them with no cap, and the good-morning, back-extension, standing-ham-curl and deadlift setup views improved in both builds. Strips change smoothly. All key lifts at app size, both builds (KL, KLf, KL2, KL2f): no regressions. Every cell differs by pixels because the untinted hamstring and erector outlines draw faintly on every figure.
Left as is: from the side (lying-ham-curl, rdl Side) the hamstrings are a thin band at the thigh's back edge, which is right for that angle. In the standing female, the trunk's bottom edge cuts the hamstring's top flat, with a chalk band (lower glute, untinted) above it.
User issues rechecked on the key lifts at app size: grips, bars, hands, half reps, tints. Nothing new.
Checks (after against a clean copy of the branch, same run):
- nancheck 0 NaN, limbs 0, lifts-check 0 fails, side-check (bench-tspine, known), boxclip, clear-check, jump2, forescan, rom all, cues, cues-side, pose-check all: identical.
- overlap keys male 30 and female 30: 2 to 1 (one bulgarian-split-squat y300 frame left: thigh1 over fore1, 1 of 8).
- overlap all male: 23 to 21. Gone: seated-calf Angle fore-1 over thigh-1, and stretch-spinal-twist Angle arm-1 under thigh1. Nothing new.
- flick all: 74 pairs before and after, identical lists (rerun after the last overlap tweak; an arm-against-leg threshold of 2 had added 3 one-frame hand-on-shin flips in stretches, so shins keep 3).
- muscvis on 16 hamstring, hinge and glute moves, both builds: 12 to 11 lines (male) and 12 to 10 (female). Gone: standing-ham-curl Angle low (both) and the female cable-pull-through Angle dip 0.60. good-morning Angle dip eased (0.09 to 0.14 male, 0.05 to 0.12 female). This was run before the overlap change, which only reorders arms against thighs. muscvis all was not run.
- undefs: figure.js resolves.
- Not run: the browser tests (figv, overflow, v36; not in the cloud repo, the user runs them before merging).
- pose-check sweep: the top gaps are still the loop moves (db-thruster, wall-ball, squat-jump) explained in the 12-31 entry. Skipped.
- sw.js already bumped against main (lift-v137), so no bump.
- Time: about 55 minutes by the container clock (07:21 to 08:16 UTC), much of it waiting on the full flick and overlap runs, repeated after the last overlap tweak.
- Next: the grey hood of the untinted buttock at the near knee from y80. The dark Y at the crotch from the feet end on a bench. The last bulgarian-split-squat y300 frame. The erectors' pointed top where the lats aren't drawn over them. pose-check far end for loop moves. Next in the rotation: ohp.
