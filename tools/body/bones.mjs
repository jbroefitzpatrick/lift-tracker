// The app's bones, shared by both builds. Per side, R (app +z) then L. Fingers: 1 is the thumb,
// 1-1 its metacarpal.
const SIDE_BONES = ['upperarm', 'forearm1', 'forearm2', 'hand'];
for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) SIDE_BONES.push(`f${f}-${j}`);
SIDE_BONES.push('thigh', 'shin', 'foot');
export const BONES = ['torso', 'chest', 'neck', 'head', ...['R', 'L'].flatMap((s) => SIDE_BONES.map((b) => `${b}.${s}`))];
