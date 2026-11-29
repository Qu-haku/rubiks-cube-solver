import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const faces = 'URFDLB';
const corners = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const edges = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const normals = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const right = [normals[1], normals[5], normals[1], normals[1], normals[2], normals[4]];
const down = [normals[2], normals[3], normals[3], normals[5], normals[3], normals[3]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const clockwise = (a, axis) => cross(a, axis).map((v, i) => v + axis[i] * dot(a, axis));
const faceOf = (normal) => normals.findIndex((other) => dot(normal, other) === 1);
const stickerIndex = (pos, face) => face * 9 + (1 + dot(pos, down[face])) * 3 + 1 + dot(pos, right[face]);
const stickers = normals.flatMap((normal, face) => Array.from({ length: 9 }, (_, index) => ({
  normal,
  pos: normal.map((value, i) => value + right[face][i] * (index % 3 - 1)
    + down[face][i] * (Math.floor(index / 3) - 1)),
})));
const solved = [...faces].map((face) => face.repeat(9)).join('');

function decoder(names) {
  const locations = names.map((name) => {
    const sides = [...name].map((face) => faces.indexOf(face));
    const pos = [0, 1, 2].map((i) => sides.reduce((sum, side) => sum + normals[side][i], 0));
    return sides.map((side) => stickerIndex(pos, side));
  });
  const pieces = new Map();
  names.forEach((name, piece) => {
    for (let orientation = 0; orientation < name.length; orientation++) {
      const split = name.length - orientation;
      pieces.set(name.slice(split) + name.slice(0, split), [piece, orientation]);
    }
  });
  return (facelets) => {
    const permutation = new Uint8Array(names.length);
    const orientation = new Uint8Array(names.length);
    locations.forEach((indices, i) => {
      const code = indices.map((index) => facelets[index]).join('');
      const piece = pieces.get(code);
      if (!piece) throw new Error('Invalid cubie: ' + code);
      [permutation[i], orientation[i]] = piece;
    });
    return [permutation, orientation];
  };
}

const decodeCorners = decoder(corners);
const decodeEdges = decoder(edges);
function decode(facelets) {
  const [cp, co] = decodeCorners(facelets);
  const [ep, eo] = decodeEdges(facelets);
  return { cp, co, ep, eo };
}

const turns = normals.flatMap((axis) => [1, 2, 3].map((power) => {
  const moved = [...solved];
  stickers.forEach(({ pos, normal }, source) => {
    if (dot(pos, axis) !== 1) return;
    for (let i = 0; i < power; i++) {
      pos = clockwise(pos, axis);
      normal = clockwise(normal, axis);
    }
    moved[stickerIndex(pos, faceOf(normal))] = solved[source];
  });
  return decode(moved);
}));

function invert(cube) {
  const inverse = decode(solved);
  cube.cp.forEach((piece, i) => {
    inverse.cp[piece] = i;
    inverse.co[piece] = (3 - cube.co[i]) % 3;
  });
  cube.ep.forEach((piece, i) => {
    inverse.ep[piece] = i;
    inverse.eo[piece] = cube.eo[i];
  });
  return inverse;
}

const rotate = ([x, y, z]) => [z, x, y];
const rotationFaces = normals.map((n) => faceOf(rotate(n)));
const rotationStickers = stickers.map(({pos, normal}) =>
  stickerIndex(rotate(pos), faceOf(rotate(normal))));
const undoRotation = faces.split('').map((_, i) => rotationFaces.indexOf(i));

function viewsOf(facelets) {
  const views = [];
  let toOriginal = [0, 1, 2, 3, 4, 5];
  for (let i = 0; i < 3; i++) {
    const cube = decode(facelets);
    views.push({ cube, toOriginal, inverse: false });
    views.push({ cube: invert(cube), toOriginal, inverse: true });
    const rotated = [];
    rotationStickers.forEach((dest, source) => {
      rotated[dest] = faces[rotationFaces[faces.indexOf(facelets[source])]];
    });
    facelets = rotated.join('');
    toOriginal = undoRotation.map((face) => toOriginal[face]);
  }
  return views;
}

function translate(path, view) {
  const result = path.map((m) => view.toOriginal[Math.floor(m / 3)] * 3 + m % 3);
  if (view.inverse) return result.reverse().map((m) => m - m % 3 + 2 - m % 3);
  return result;
}

const phase2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const allMoves = Array.from({ length: 18 }, (_, i) => i);
const nextMoves = (moves) => Array.from({ length: 7 }, (_, last) =>
  moves.map((move, index) => ({ move, index })).filter(({ move }) => {
    const face = Math.floor(move / 3);
    return face !== last && face !== last - 3;
  }).map(({ index }) => index));
const next1 = nextMoves(allMoves);
const next2 = nextMoves(phase2);

function orientationRank(values, base) {
  let rank = 0;
  for (let i = 0; i < values.length - 1; i++) rank = rank * base + values[i];
  return rank;
}

function orientationOf(rank, size, base) {
  const values = new Uint8Array(size);
  let sum = 0;
  for (let i = size - 2; i >= 0; i--) {
    values[i] = rank % base;
    sum += values[i];
    rank = Math.floor(rank / base);
  }
  values[size - 1] = (base - sum % base) % base;
  return values;
}

const bitCount = new Uint8Array(256);
for (let i = 1; i < bitCount.length; i++) bitCount[i] = bitCount[i >>> 1] + (i & 1);

function permutationRank(values, start, size) {
  let rank = 0;
  let available = (1 << size) - 1;
  for (let i = start; i < start + size - 1; i++) {
    // The slice's piece numbers start at eight.
    const bit = 1 << (values[i] & 7);
    rank = rank * (start + size - i) + bitCount[available & (bit - 1)];
    available ^= bit;
  }
  return rank;
}

function permutationOf(rank, size) {
  const digits = new Uint8Array(size);
  for (let radix = 1; radix <= size; radix++) {
    digits[size - radix] = rank % radix;
    rank = Math.floor(rank / radix);
  }
  const available = Array.from({ length: size }, (_, i) => i);
  return digits.map((digit) => available.splice(digit, 1)[0]);
}

const sliceMasks = [];
const sliceIndex = new Int16Array(4096);
for (let a = 0; a < 9; a++) {
  for (let b = a + 1; b < 10; b++) {
    for (let c = b + 1; c < 11; c++) {
      for (let d = c + 1; d < 12; d++) {
        const mask = (1 << a) | (1 << b) | (1 << c) | (1 << d);
        sliceIndex[mask] = sliceMasks.length;
        sliceMasks.push(mask);
      }
    }
  }
}
const solvedSlice = sliceIndex[0xf00];

function sliceRank(ep) {
  let mask = 0;
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) mask |= 1 << i;
  return sliceIndex[mask];
}

function transitions(size, moves, representative, step) {
  const table = new Uint16Array(size * moves.length);
  for (let i = 0; i < size; i++) {
    const state = representative(i);
    moves.forEach((m, column) => { table[i * moves.length + column] = step(state, turns[m]); });
  }
  return table;
}

// Reverse breadth-first distances in the product of two projected coordinates.
function pruning(a, b, width, goalB = 0) {
  const bSize = b.length / width;
  const count = (a.length / width) * bSize;
  const dist = new Uint8Array(count).fill(255);
  const queue = new Uint32Array(count);
  queue[0] = goalB;
  dist[goalB] = 0;
  let end = 1;
  for (let head = 0; head < end; head++) {
    const state = queue[head];
    const aRow = Math.floor(state / bSize) * width;
    const bRow = (state % bSize) * width;
    const depth = dist[state] + 1;
    for (let m = 0; m < width; m++) {
      const next = a[aRow + m] * bSize + b[bRow + m];
      if (dist[next] !== 255) continue;
      dist[next] = depth;
      queue[end++] = next;
    }
  }
  return dist;
}

const twist = transitions(2187, allMoves, (i) => orientationOf(i, 8, 3),
  (s, t) => orientationRank(t.cp.map((src, dest) => (s[src] + t.co[dest]) % 3), 3));
const flip = transitions(2048, allMoves, (i) => orientationOf(i, 12, 2),
  (s, t) => orientationRank(t.ep.map((src, dest) => s[src] ^ t.eo[dest]), 2));
const slice = transitions(495, allMoves, (i) => sliceMasks[i], (mask, t) => {
  let next = 0;
  for (let dest = 0; dest < 12; dest++) next |= ((mask >>> t.ep[dest]) & 1) << dest;
  return sliceIndex[next];
});
const cornerPerm = transitions(40320, phase2, (i) => permutationOf(i, 8),
  (s, t) => permutationRank(t.cp.map((src) => s[src]), 0, 8));
const edgePerm = transitions(40320, phase2, (i) => permutationOf(i, 8),
  (s, t) => permutationRank(t.ep.subarray(0, 8).map((src) => s[src]), 0, 8));
const slicePerm = transitions(24, phase2, (i) => permutationOf(i, 4),
  (s, t) => permutationRank(t.ep.subarray(8).map((src) => s[src - 8]), 0, 4));

const twistSlice = pruning(twist, slice, 18, solvedSlice);
const flipSlice = pruning(flip, slice, 18, solvedSlice);
const cornersSlice = pruning(cornerPerm, slicePerm, 10);
const edgesSlice = pruning(edgePerm, slicePerm, 10);

const twistFlip = pruning(twist, flip, 18);
// When a projected distance uses all remaining moves, only descending
// transitions can lead to a solution. Cache those transitions as bit masks.
function descendingMoves(a, b, dist) {
  const width = 18;
  const bSize = b.length / width;
  const masks = new Uint32Array(dist.length);
  for (let state = 0; state < dist.length; state++) {
    const depth = dist[state];
    if (depth === 0 || depth === 255) continue;
    const aRow = Math.floor(state / bSize) * width;
    const bRow = (state % bSize) * width;
    let mask = 0;
    for (let m = 0; m < width; m++) {
      if (dist[a[aRow + m] * bSize + b[bRow + m]] < depth) mask |= 1 << m;
    }
    masks[state] = mask;
  }
  return masks;
}

const descendTwistSlice = descendingMoves(twist, slice, twistSlice);
const descendFlipSlice = descendingMoves(flip, slice, flipSlice);
const descendTwistFlip = descendingMoves(twist, flip, twistFlip);
const phase1Masks = next1.map((moves) => moves.reduce((mask, move) => mask | (1 << move), 0));
const subgroupMask = phase2.reduce((mask, move) => mask | (1 << move), 0);
const moveFaces = Uint8Array.from(allMoves, (move) => Math.floor(move / 3));

const WORK_PER_VIEW_DEPTH = 1_150_000;
const MAX_SPLIT = 14;
const IMPROVEMENT_BUDGET = 30_000_000;
const FIRST_SOLUTION_RESERVE = 8_000_000;

function phase1Lower(co, eo, sl) {
  return Math.max(twistSlice[co * 495 + sl], flipSlice[eo * 495 + sl], twistFlip[co * 2048 + eo]);
}

function solve(facelets) {
  const path = new Uint8Array(32);
  let best = [];
  let bestLength = 31;
  let work = 0;
  let split = 0;
  let view;
  let workLimit = WORK_PER_VIEW_DEPTH;
  let cubeWork = 0;
  let cachedDepth = 0;
  // Only materialize permutations on branches that reach phase two.
  const cornerPath = Array.from({ length: MAX_SPLIT + 1 }, () => new Uint8Array(8));
  const edgePath = Array.from({ length: MAX_SPLIT + 1 }, () => new Uint8Array(12));

  function search2(cp, ep, sp, remaining, last, depth) {
    if (work === workLimit) return false;
    work++;
    if (cornersSlice[cp * 24 + sp] > remaining || edgesSlice[ep * 24 + sp] > remaining) return false;
    if (remaining === 0) return true;
    for (const column of next2[last]) {
      const move = phase2[column];
      path[depth] = move;
      if (search2(cornerPerm[cp * 10 + column], edgePerm[ep * 10 + column],
        slicePerm[sp * 10 + column], remaining - 1, Math.floor(move / 3), depth + 1)) return true;
      if (work === workLimit) break;
    }
    return false;
  }

  function completePhase1(last) {
    for (; cachedDepth < split; cachedDepth++) {
      const turn = turns[path[cachedDepth]];
      const cp = cornerPath[cachedDepth];
      const ep = edgePath[cachedDepth];
      const nextCP = cornerPath[cachedDepth + 1];
      const nextEP = edgePath[cachedDepth + 1];
      for (let i = 0; i < 8; i++) nextCP[i] = cp[turn.cp[i]];
      for (let i = 0; i < 12; i++) nextEP[i] = ep[turn.ep[i]];
    }
    const cp = permutationRank(cornerPath[split], 0, 8);
    const ep = permutationRank(edgePath[split], 0, 8);
    const sp = permutationRank(edgePath[split], 8, 4);
    const lower = Math.max(cornersSlice[cp * 24 + sp], edgesSlice[ep * 24 + sp]);
    for (let length = lower; length < bestLength - split; length++) {
      if (search2(cp, ep, sp, length, last, split)) {
        bestLength = split + length;
        best = translate(Array.from(path.subarray(0, bestLength)), view);
        return;
      }
      if (work === workLimit) return;
    }
  }

  function search1(co, eo, sl, remaining, last, depth) {
    if (work === workLimit) return;
    work++;
    const ts = co * 495 + sl;
    const fs = eo * 495 + sl;
    const tf = co * 2048 + eo;
    const dt = twistSlice[ts];
    const df = flipSlice[fs];
    const dx = twistFlip[tf];
    if (dt > remaining || df > remaining || dx > remaining) return;
    if (remaining === 0) {
      completePhase1(last);
      return;
    }
    let choices = phase1Masks[last];
    if (dt === remaining) choices &= descendTwistSlice[ts];
    if (df === remaining) choices &= descendFlipSlice[fs];
    if (dx === remaining) choices &= descendTwistFlip[tf];
    // If the final turn stays in the subgroup, use a shorter split.
    if (remaining === 1) choices &= ~subgroupMask;
    while (choices !== 0) {
      const bit = choices & -choices;
      choices ^= bit;
      const move = 31 - Math.clz32(bit);
      cachedDepth = Math.min(cachedDepth, depth);
      path[depth] = move;
      search1(twist[co * 18 + move], flip[eo * 18 + move], slice[sl * 18 + move],
        remaining - 1, moveFaces[move], depth + 1);
      if (work === workLimit) break;
    }
  }

  const views = viewsOf(facelets).map((item) => {
    const { cube } = item;
    const co = orientationRank(cube.co, 3);
    const eo = orientationRank(cube.eo, 2);
    const sl = sliceRank(cube.ep);
    return { ...item, co, eo, sl, lower: phase1Lower(co, eo, sl) };
  });
  function visit(item) {
    view = item;
    work = 0;
    cachedDepth = 0;
    cornerPath[0].set(view.cube.cp);
    edgePath[0].set(view.cube.ep);
    search1(view.co, view.eo, view.sl, split, 6, 0);
    cubeWork += work;
  }

  for (split = Math.min(...views.map((item) => item.lower)); split <= MAX_SPLIT && split < bestLength; split++) {
    for (const item of views) {
      if (item.lower > split || cubeWork >= IMPROVEMENT_BUDGET) continue;
      workLimit = Math.min(WORK_PER_VIEW_DEPTH, IMPROVEMENT_BUDGET - cubeWork);
      visit(item);
    }
  }

  // A separate bounded reserve gives the original view a longer first-solution
  // search if every improvement pass reaches its cap without an answer.
  if (bestLength === 31) {
    const reserveLimit = cubeWork + FIRST_SOLUTION_RESERVE;
    for (split = views[0].lower; split <= MAX_SPLIT && bestLength === 31 && cubeWork < reserveLimit; split++) {
      workLimit = reserveLimit - cubeWork;
      visit(views[0]);
    }
  }
  if (bestLength === 31) throw new Error('No solution found');
  return best;
}

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (let i = 1; i <= 10; i++) {
  const id = 'i' + String(i).padStart(3, '0');
  const facelets = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim();
  const solution = solve(facelets);
  const moves = solution.map((m) => faces[Math.floor(m / 3)] + ['', '2', "'"][m % 3]);
  mkdirSync(join(outputDir, id), { recursive: true });
  writeFileSync(join(outputDir, id, 'solution.txt'), moves.join(' ') + '\n');
}
