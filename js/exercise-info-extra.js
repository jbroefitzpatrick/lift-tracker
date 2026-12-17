// Form cues and steps for the exercises the public-domain set doesn't cover (mostly ones added
// for imports from other apps), written for this app. Merged into EX_INFO when the app loads.
// Also: suggested cues for the big lifts, for adding your own cues to an exercise.

import { EX_INFO } from './exercise-info.js';

const X = {
  'db-deadlift': ['Dumbbells at your sides or in front of the shins · Hinge, flat back · Stand tall, squeeze the glutes', ['Stand with a dumbbell in each hand, feet hip-width.', 'Push the hips back and bend the knees to lower the dumbbells along the legs, back flat.', 'Drive through the floor to stand tall, squeezing the glutes at the top.', 'Lower with the same hinge.']],
  'wide-pullup': ['Hands wider than the shoulders · Pull the elbows down to the ribs · Full hang at the bottom', ['Hang from the bar with an overhand grip a little wider than the shoulders.', 'Set the shoulders down, then pull until the chin clears the bar.', 'Lower all the way to straight arms under control.']],
  'knee-pushup': ['Knees down, body straight from knees to head · Hands under the shoulders · Chest to the floor', ['Kneel and place the hands just wider than the shoulders.', 'Keep a straight line from knees to head and lower the chest to the floor.', 'Press back up, keeping the hips in line.']],
  'db-floor-press': ['Lie on the floor, knees bent · Upper arms touch the floor lightly · Press straight up over the chest', ['Lie on your back with a dumbbell in each hand, knees bent.', 'Lower until the upper arms touch the floor, elbows about 45° from the body.', 'Pause briefly, then press the dumbbells up over the chest.']],
  'smith-close-bench': ['Hands shoulder-width · Elbows tucked close · Bar to lower chest', ['Set the bench so the bar lines up with the lower chest.', 'Grip shoulder-width, unrack by turning the bar.', 'Lower to the lower chest with the elbows close to the body, then press up.']],
  'gorilla-row': ['Wide stance, hinge forward · Row one bell while the other stays planted · Flat back throughout', ['Stand wide with two kettlebells between the feet and hinge forward, back flat.', 'Row one bell to the hip while pressing the other into the floor.', 'Lower it and row the other side. Alternate.']],
  'bb-step-up': ['Whole foot on the box · Drive through the front heel · Control the step down', ['Hold a barbell on the upper back and stand facing a box or bench.', 'Place one whole foot on top and drive through that heel to stand up.', 'Step down under control and repeat, then switch legs.']],
  'pulse-squat': ['Squat to depth · Small bounce in the bottom range · Stay braced the whole set', ['Squat down with the bar on your back to your normal depth.', 'Rise a few inches and sink back down; that is one pulse.', 'Keep tension and brace through every rep, then stand to finish.']],
  'kb-front-squat': ['Bells in the rack, elbows in · Sit straight down between the hips · Chest stays tall', ['Clean two kettlebells to the rack position, wrists straight.', 'Squat down between the hips, keeping the chest up and elbows in.', 'Drive up through the whole foot.']],
  'overhead-lunge': ['Weight locked out overhead · Ribs down, core tight · Back knee lowers straight down', ['Press a weight overhead and lock the arm or arms.', 'Step into a lunge, lowering the back knee toward the floor.', 'Push back up through the front foot, keeping the weight stacked over the shoulder.']],
  'db-lunge-twist': ['Lunge first, then rotate · Turn from the upper back over the front leg · Front knee stays steady', ['Hold one dumbbell at the chest with both hands.', 'Step into a lunge, then rotate the torso toward the front leg.', 'Turn back to center and push back to standing. Alternate sides.']],
  'db-snatch': ['Hinge and jump the bell up · Pull it close to the body · Punch through to lockout', ['Start with a dumbbell between the feet, hips back, one hand on the handle.', 'Drive through the legs and pull the bell up close to the body.', 'Punch the arm straight overhead and stand tall, then lower with control.']],
  'db-clean': ['Hinge, then snap the hips · Keep the bells close · Catch softly at the shoulders', ['Hold the dumbbells in front of the thighs and hinge slightly.', 'Extend the hips hard and pull the bells up close to the body.', 'Rotate the elbows under and catch the bells at the shoulders with soft knees.']],
  'landmine-thruster': ['Bar end at the chest · Squat, then drive straight into the press · One smooth motion', ['Hold the end of a landmine bar at the chest with both hands.', 'Squat down, keeping the chest up.', 'Drive up and use that momentum to press the bar forward and up.']],
  'turkish-getup': ['Eyes on the bell the whole time · Arm locked straight · Move slowly, one position at a time', ['Lie on your back holding a kettlebell straight up in one hand, same-side knee bent.', 'Roll to the opposite elbow, then hand, then lift the hips.', 'Sweep the straight leg under to a kneel, then stand up.', 'Reverse every step to return to the floor.']],
  'band-chest-press': ['Band anchored behind you at chest height · Press straight forward · Control the return', ['Anchor a band behind you at chest height and hold the handles.', 'Stagger the feet and press the hands forward until the arms are straight.', 'Let the band pull the hands back slowly.']],
  'band-press': ['Stand on the band · Press straight overhead · Ribs down, no arching', ['Stand on the middle of a band with the handles at the shoulders.', 'Press both hands overhead to straight arms.', 'Lower back to the shoulders under control.']],
  'kneeling-squat': ['Kneel tall with the weight on the back · Sit the hips to the heels · Squeeze the glutes to rise', ['Kneel on a pad with a bar or weight on the upper back.', 'Sit the hips back toward the heels.', 'Drive the hips forward to kneel tall, squeezing the glutes.']],
  'ball-hip-bridge': ['Upper back on the ball, feet flat · Lift the hips to a straight line · Keep the ball still', ['Sit against a stability ball and lean back until it supports the upper back, feet flat and hip-width apart.', 'Drive through the heels and lift the hips until the body is straight from shoulders to knees.', 'Squeeze the glutes, then lower slowly. For time, hold the top position.']],
  'single-leg-ball-bridge': ['Upper back on the ball, one foot down · Hips stay level · Slow on the way down', ['Lean back with the upper back on a stability ball, one foot flat and the other leg raised.', 'Drive through the heel and lift the hips, keeping them level.', 'Lower slowly and repeat, then switch legs.']],
  'elevated-hip-bridge': ['Feet on a bench or step · Drive the hips straight up · Squeeze at the top', ['Lie on your back with the feet on a bench, knees bent.', 'Push through the heels to lift the hips.', 'Pause and squeeze the glutes, then lower.']],
  'donkey-kick': ['On hands and knees, back flat · Drive one heel toward the ceiling · Don\'t arch the lower back', ['Start on hands and knees.', 'Keeping the knee bent, lift one foot toward the ceiling.', 'Squeeze the glute at the top, lower, and repeat. Switch sides.']],
  'ball-back-ext': ['Hips on the ball, feet against a wall · Lift to a straight line · Don\'t over-arch', ['Lie face down over a stability ball with the feet braced.', 'Lower the chest over the ball.', 'Lift the chest until the body is straight, then lower.']],
  'pulse-lunge': ['Hold the bottom of the lunge · Small up-and-down pulses · Front knee steady', ['Step into a split stance and lower into a lunge.', 'Rise a few inches and sink back down for each rep.', 'Finish the set, then switch legs.']],
  'close-ez-curl': ['Hands on the inner grips · Elbows pinned at the sides · Lower all the way', ['Hold an EZ bar on the inner, narrow grips.', 'Curl it up without moving the elbows forward.', 'Lower slowly to straight arms.']],
  'incline-ez-curl': ['Lie back on an incline bench · Arms hang straight down · Curl without lifting the elbows', ['Sit back on an incline bench with an EZ bar, arms hanging.', 'Curl the bar up, keeping the upper arms still.', 'Lower all the way down.']],
  'waiter-curl': ['Hold one dumbbell by the end like a tray · Elbows tight · Squeeze at the top', ['Cup the top end of one dumbbell with both palms.', 'Curl it up, keeping the elbows at the sides.', 'Lower under control.']],
  'incline-hammer-curl': ['Lie back on an incline · Palms face each other · Upper arms stay still', ['Sit back on an incline bench with dumbbells hanging, palms facing in.', 'Curl both up without moving the upper arms.', 'Lower to full stretch.']],
  'reverse-db-curl': ['Palms face down · Wrists straight · Elbows at the sides', ['Hold dumbbells with an overhand grip.', 'Curl them up, keeping the wrists in line with the forearms.', 'Lower slowly.']],
  'one-arm-cable-ext': ['Elbow pinned · Straighten the arm fully · Slow on the way back', ['Hold a single cable handle with the upper arm at your side or overhead.', 'Extend the elbow until the arm is straight.', 'Return slowly. Finish the set, then switch arms.']],
  'iron-cross': ['Light dumbbells · Arms out to the sides like a T · Control, no swinging', ['Stand with light dumbbells at the thighs.', 'Raise the arms straight out to the front, then open them out to the sides.', 'Bring them back to the front and lower.']],
  'calf-shrug': ['Rise onto the toes · Shrug at the top · Lower both slowly', ['Stand holding dumbbells at your sides.', 'Rise onto the toes, then shrug the shoulders up.', 'Lower the shoulders, then the heels.']],
  'kb-windmill': ['Bell locked overhead, eyes on it · Push the hip out and hinge sideways · Slide the free hand down the leg', ['Press a kettlebell overhead with the feet turned slightly away from it.', 'Push the hip out on the bell side and hinge to lower the free hand down the leg.', 'Keep the top arm straight and rise back up.']],
  'kb-situp-press': ['Bell at the chest · Sit up, then press · Lower in reverse', ['Lie on your back holding a kettlebell at the chest.', 'Sit all the way up.', 'Press the bell overhead, lower it to the chest, then roll back down.']],
  'band-fly': ['Band anchored behind at chest height · Slight bend in the elbows · Bring the hands together in front', ['Anchor the band behind you and hold a handle in each hand, arms out.', 'Sweep the hands together in front of the chest.', 'Open back slowly.']],
  'band-rear-fly': ['Arms straight out in front · Pull the band apart to the sides · Squeeze the shoulder blades', ['Hold a band in front of the chest with straight arms.', 'Pull the hands apart until the band reaches the chest.', 'Return slowly.']],
  'band-front-raise': ['Stand on the band · Raise straight arms to shoulder height · No swinging', ['Stand on a band holding the ends in front of the thighs.', 'Raise the arms forward to shoulder height.', 'Lower slowly.']],
  'band-upright-row': ['Stand on the band · Lead with the elbows · Stop at chest height', ['Stand on a band holding the ends in front.', 'Pull up toward the chest, elbows leading and higher than the hands.', 'Lower slowly.']],
  'band-straight-arm': ['Band anchored high · Arms stay straight · Pull down to the thighs', ['Hold a band anchored above you with straight arms.', 'Hinge slightly and pull the hands down to the thighs.', 'Let the arms rise back slowly.']],
  'band-crunch': ['Kneel facing a high anchor · Curl the ribs toward the hips · Hips stay still', ['Kneel holding a band anchored above you beside your head.', 'Crunch down by curling the spine.', 'Return slowly.']],
  'toe-touch-crunch': ['Legs straight up · Reach toward the toes · Lift the shoulder blades, not the neck', ['Lie on your back with the legs straight up.', 'Reach the hands toward the toes, lifting the shoulders.', 'Lower slowly.']],
  'oblique-crunch': ['Lie on one side or knees dropped · Curl the ribs toward the hip · Short, controlled reps', ['Lie on your back with the knees dropped to one side.', 'Crunch up, bringing the shoulders toward the ceiling.', 'Lower, finish the set, then switch sides.']],
  'heel-touch': ['Shoulders slightly lifted · Reach side to side to the heels · Low back stays down', ['Lie on your back with the knees bent and the feet flat.', 'Lift the shoulders slightly and reach one hand toward that heel.', 'Alternate sides.']],
  'scissor-kick': ['Low back pressed down · Legs straight and low · Cross them over and under', ['Lie on your back with the hands under the hips.', 'Lift the legs a little off the floor.', 'Cross one leg over the other, then switch, without the low back arching.']],
  'flutter-kick': ['Low back pressed down · Small, quick kicks · Legs just off the floor', ['Lie on your back with the hands under the hips.', 'Lift both legs a few inches.', 'Kick up and down in small alternating movements.']],
  'leg-pull-in': ['Sit and lean back on the hands · Pull the knees to the chest · Extend without touching down', ['Sit on the edge of a bench or floor, leaning back on the hands.', 'Pull the knees toward the chest.', 'Extend the legs out without letting the feet touch down.']],
  'bosu-plank': ['Forearms or hands on the dome · Straight line, head to heels · Keep the ball still', ['Place the forearms or hands on a balance trainer.', 'Walk the feet back into a plank.', 'Hold, keeping the hips level and the ball steady.']],
  'bosu-squat': ['Feet on the platform, hip-width · Sit back slowly · Balance before each rep', ['Stand on a balance trainer with the feet hip-width.', 'Squat down, keeping the knees over the toes.', 'Stand back up with control.']],
  'bosu-lunge': ['Front foot in the center of the dome · Lower straight down · Push back to standing', ['Step one foot onto the center of a balance trainer.', 'Lower into a lunge.', 'Push back to the start. Alternate legs.']],
  'bosu-pushup': ['Hands on the platform edges · Body straight · Chest to the ball', ['Hold the edges of a flipped balance trainer and set up in a pushup.', 'Lower the chest toward it.', 'Press back up, keeping the ball level.']],
  'bosu-glute-raise': ['Feet on the dome · Drive the hips up · Keep the ball steady', ['Lie on your back with the feet on a balance trainer.', 'Push through the heels to lift the hips.', 'Lower slowly.']],
  'handstand-hold': ['Hands shoulder-width, fingers spread · Push the floor away · Squeeze the legs together', ['Kick up to a handstand against a wall, hands shoulder-width.', 'Push tall through the shoulders and keep the body tight.', 'Hold, then come down one foot at a time.']],
  'stomach-vacuum': ['Exhale fully · Draw the belly button toward the spine · Breathe shallowly while holding', ['Stand or kneel and breathe all the air out.', 'Pull the stomach in as far as it goes.', 'Hold, then relax and breathe.']],
  'jump-lunge': ['Start in a lunge · Jump and switch legs in the air · Land softly', ['Start in a lunge position.', 'Jump up and switch the legs mid-air.', 'Land softly in a lunge on the other side and repeat.']],
  'chest-expansion': ['Arms open wide · Squeeze the shoulder blades · Breathe in as you open', ['Stand tall with the arms in front.', 'Open them wide behind you, squeezing the shoulder blades.', 'Return to the front.']],
  'scap-squeeze': ['Arms relaxed · Pull the shoulder blades back and together · Shoulders stay down', ['Stand or sit tall.', 'Squeeze the shoulder blades together without shrugging.', 'Hold briefly, then release.']],
  'walkout-pushup': ['Hinge and walk the hands out · One pushup at the plank · Walk back and stand', ['Stand tall, hinge forward and place the hands on the floor.', 'Walk the hands out to a plank and do one pushup.', 'Walk the hands back and stand up.']],
  'squat-rotation': ['Squat down · Rotate and reach one arm up at the bottom · Switch sides each rep', ['Squat down with the hands together.', 'At the bottom, rotate and reach one arm toward the ceiling.', 'Return and stand. Alternate sides.']],
  'lunge-twist': ['Step into a lunge · Turn the torso over the front leg · Front knee stays steady', ['Step into a lunge.', 'Rotate the torso toward the front leg.', 'Turn back to center and step back. Alternate.']],
  'hip-hinge-drill': ['Dowel on the back: head, upper back, tailbone · Push the hips back · Keep all three contacts', ['Hold a dowel along the spine, touching the head, upper back and tailbone.', 'Push the hips back and hinge, knees soft.', 'Return to standing without losing contact.']],
  'prone-hip-circle': ['Lie face down · Lift one leg slightly · Draw slow circles from the hip', ['Lie face down with the head on the hands.', 'Lift one leg slightly off the floor.', 'Draw slow circles, then reverse. Switch legs.']],
  'heel-press': ['Lie face down, knees bent · Press the heels together · Lift the knees slightly', ['Lie face down with the knees bent to 90°.', 'Press the heels together and lift the knees off the floor.', 'Hold briefly and lower.']],
  'butt-scoot': ['Sit with the legs straight · Walk forward on the glutes · Arms swing with each step', ['Sit tall on the floor with the legs straight.', 'Move forward by lifting one hip and reaching that leg forward.', 'Alternate sides, then go backward.']],
  'duck-walk': ['Stay in a deep squat · Small steps forward · Chest up', ['Sit into a deep squat.', 'Walk forward with small steps, staying low.', 'Keep the chest tall throughout.']],
  'neck-iso': ['Hand against the head · Push gently into the hand · Head doesn\'t move', ['Place a hand on the side, front or back of the head.', 'Press the head into the hand without letting it move.', 'Hold, then switch directions.']],
  'bench-tspine': ['Elbows on a bench, hands together · Sit the hips back · Let the chest sink', ['Kneel in front of a bench with the elbows on it.', 'Sit the hips back toward the heels.', 'Let the chest sink toward the floor and hold.']],
  'standing-forward-fold': ['Soft knees · Hinge from the hips · Let the head hang', ['Stand with the feet hip-width.', 'Hinge forward and let the upper body hang.', 'Breathe and relax deeper.']],
  'lunge-ankle-grab': ['Deep lunge · Same-side hand to the back ankle · Hips forward', ['Step into a deep lunge.', 'Reach back and hold the back ankle.', 'Push the hips forward and hold, then switch.']],
  'crab-pose': ['Hands behind, fingers back · Lift the hips · Open the chest and shoulders', ['Sit with the knees bent and the hands behind you.', 'Lift the hips off the floor.', 'Hold, opening the chest.']],
  'stretch-fan': ['Legs wide apart · Hinge from the hips · Walk the hands forward', ['Sit with the legs wide apart.', 'Hinge forward from the hips with a flat back.', 'Walk the hands forward and hold.']],
  'leg-crossover': ['Lie on your back · Bring one leg across the body · Shoulders stay down', ['Lie on your back with the arms out.', 'Cross one leg over the body toward the floor.', 'Hold, then switch sides.']],
  'roll-chest': ['Roller or ball under the chest near the shoulder · Small slow movements · Pause on tender spots', ['Lie face down with a ball or roller under one side of the chest.', 'Move slowly side to side.', 'Pause on tight spots and breathe.']],
  'roll-calves': ['Roller under the calves · Lift the hips · Turn the feet in and out', ['Sit with the calves on a foam roller.', 'Lift the hips and roll from ankle to knee.', 'Turn the feet to reach the sides.']],
  'roll-hip-flexors': ['Face down, roller below the hip bone · Small movements · Breathe and relax', ['Lie face down with a roller under the front of one hip.', 'Roll slowly a few inches up and down.', 'Pause on tight spots.']],
  'roll-abductors': ['Lie on your side over the roller · Outer hip, not the knee · Slow rolls', ['Lie on your side with the roller under the outer hip.', 'Roll slowly between the hip and mid-thigh.', 'Switch sides.']],
  'roll-lower-back': ['Roll the muscles beside the spine · Small movements · Stop if it pinches', ['Sit with the roller under the lower back, knees bent.', 'Lean slightly to one side and roll slowly.', 'Switch sides.']],
};

// Weighted and bodyweight versions of the same move share photos; the cues say where the weight goes.
const SAME_PHOTOS = {
  'weighted-situp': ['situp', 'Hold a plate or dumbbell on the chest · Feet anchored, knees bent · Curl up, lower with control'],
  'weighted-decline-situp': ['decline-situp', 'Feet secured on a decline bench · Hold a plate on the chest · Lower slowly'],
  'weighted-russian-twist': ['russian-twist', 'Hold a plate, dumbbell or kettlebell at the chest · Lean back, chest up · Rotate from the ribs'],
};
for (const [id, [from, cues]] of Object.entries(SAME_PHOTOS)) if (EX_INFO[from]) EX_INFO[id] = { ...EX_INFO[from], cues };
if (EX_INFO['decline-situp']) EX_INFO['decline-situp'] = { ...EX_INFO['decline-situp'], cues: 'Feet secured on a decline bench · Arms crossed on the chest · Curl up, lower slowly' };

export const EXTRA_STEPS = {};
for (const [id, [cues, steps]] of Object.entries(X)) {
  EX_INFO[id] = { ...(EX_INFO[id] || {}), cues: EX_INFO[id]?.cues || cues };
  EXTRA_STEPS[id] = steps;
}

// Cues coaches use for the big lifts, offered when you add your own.
export const CUE_PRESETS = {
  'back-squat': ['Big breath, brace', 'Spread the floor', 'Knees track over the toes', 'Chest and hips rise together', 'Sit between the hips'],
  'front-squat': ['Elbows high', 'Big breath, brace', 'Sit straight down', 'Drive the elbows up out of the hole'],
  'bench-press': ['Shoulder blades back and down', 'Leg drive', 'Bend the bar', 'Tuck the elbows on the way down', 'Press back toward the face'],
  'incline-bench': ['Shoulder blades back and down', 'Touch the upper chest', 'Leg drive', 'Elbows slightly tucked'],
  deadlift: ['Bar over midfoot', 'Pull the slack out', 'Lats tight, bar against the legs', 'Push the floor away', 'Finish with the glutes'],
  rdl: ['Hips back, not down', 'Soft knees', 'Bar slides down the thighs', 'Stop when the hips stop'],
  ohp: ['Squeeze the glutes', 'Ribs down', 'Head through at the top', 'Bar over midfoot'],
  'bb-row': ['Flat back, hinge', 'Pull to the belly button', 'Elbows back, not out', 'No body swing'],
  pullup: ['Shoulders down first', 'Elbows to the back pockets', 'Chest to the bar', 'Full hang at the bottom'],
  'lat-pulldown': ['Shoulders down first', 'Elbows to the ribs', 'Chest up to the bar', 'Slow on the way up'],
  'hip-thrust': ['Chin tucked, ribs down', 'Shins vertical at the top', 'Squeeze and pause'],
  'leg-press': ['Lower back stays on the pad', 'Knees track over the toes', 'Don\'t lock out hard'],
  'db-bench': ['Shoulder blades back', 'Elbows at 45°', 'Deep stretch at the bottom'],
  'db-shoulder-press': ['Ribs down', 'Press up and slightly in', 'Forearms vertical'],
};
export const GENERAL_CUES = ['Slow on the way down', 'Full range of motion', 'Brace before each rep', 'Pause at the bottom', 'Squeeze at the top', 'Breathe out on the way up'];
