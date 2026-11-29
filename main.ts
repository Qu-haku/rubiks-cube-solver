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

// If P · cube · A · B is solved, then A · B · P solves the
// original cube. Pre-moves are carried as a suffix in translate().
function product(a, b) {
  return {
    cp: b.cp.map((p) => a.cp[p]),
    co: b.cp.map((p, i) => (a.co[p] + b.co[i]) % 3),
    ep: b.ep.map((p) => a.ep[p]),
    eo: b.ep.map((p, i) => a.eo[p] ^ b.eo[i]),
  };
}

function translate(path, view) {
  const result = path.concat(view.pre).map((m) => view.toOriginal[Math.floor(m / 3)] * 3 + m % 3);
  if (view.inverse) return result.reverse().map((m) => m - m % 3 + 2 - m % 3);
  return result;
}

const phase2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const allMoves = Array.from({ length: 18 }, (_, i) => i);
const nextMoves = (moves) => Array.from({ length: 7 }, (_, last) =>
  moves.map((move, index) => ({ move, index })).filter(({ move }) => {
    const face = Math.floor(move / 3);
    return face !== last && (last === 6 || face !== last - 3);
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
function descendingMoves(a, b, dist, width = 18) {
  const bSize = b.length / width;
  const masks = width <= 16 ? new Uint16Array(dist.length) : new Uint32Array(dist.length);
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

const phase2Masks = next2.map((moves) => moves.reduce((mask, m) => mask | (1 << m), 0));
const phase2Faces = phase2.map((move) => moveFaces[move]);

const downCorners = descendingMoves(cornerPerm, slicePerm, cornersSlice, 10);
const downEdges = descendingMoves(edgePerm, slicePerm, edgesSlice, 10);

// Reflections and rotations that preserve the U/D axis also preserve
// the phase-two subgroup. Canonicalize its projected edge coordinates
// first, and break ties using the corner orientation.
const axisSymmetries = [];
for (const x of [normals[1], normals[2], normals[4], normals[5]]) {
  for (const y of [normals[0], normals[3]]) {
    for (const sign of [1, -1]) {
      const z = cross(x, y).map((v) => v * sign);
      const names = [...faces].map((_, face) => {
        const [a, b, c] = normals[face];
        return faces[faceOf(x.map((v, i) => a * v + b * y[i] + c * z[i]))];
      });
      const name = (piece) => [...piece].map((f) => names[faces.indexOf(f)]).join('');
      const cp = corners.map((piece) => corners.findIndex((p) => [...p].every((f) => name(piece).includes(f))));
      const ep = edges.map((piece) => edges.findIndex((p) => [...p].every((f) => name(piece).includes(f))));
      // Relabeling can reverse an edge at its location and at its home.
      const swapped = edges.map((piece, i) => +(name(piece)[0] !== edges[ep[i]][0]));
      const co = Uint16Array.from({length: 2187}, (_, rank) => {
        const before = orientationOf(rank, 8, 3);
        const after = new Uint8Array(8);
        cp.forEach((p, i) => { after[p] = (3 + sign * before[i]) % 3; });
        return orientationRank(after, 3);
      });
      const eo = Uint16Array.from({length: 2048}, (_, rank) => {
        const before = orientationOf(rank, 12, 2);
        const after = new Uint8Array(12);
        ep.forEach((p, i) => { after[p] = before[i] ^ swapped[i]; });
        return orientationRank(after, 2);
      });
      const sl = Uint32Array.from(sliceMasks, (mask) => {
        let next = 0;
        let correction = 0;
        ep.forEach((p, i) => {
          if (!(mask & (1 << i))) return;
          next |= 1 << p;
          if (swapped[8] && p < 11) correction |= 1 << (10 - p);
        });
        return (sliceIndex[next] << 11) | correction;
      });
      axisSymmetries.push({co, eo, sl});
    }
  }
}
const canonicalEdge = new Uint32Array(2048 * 495);
const edgeTies = new Uint16Array(canonicalEdge.length);
const symmetricTwist = new Uint16Array(16 * 2187);
axisSymmetries.forEach(({co}, i) => symmetricTwist.set(co, i * 2187));
for (let eo = 0; eo < 2048; eo++) for (let sl = 0; sl < 495; sl++) {
  let best = 2048 * 495;
  let mask = 0;
  for (let sym = 0; sym < 16; sym++) {
    const t = axisSymmetries[sym];
    const v = t.sl[sl];
    const next = (t.eo[eo] ^ (v & 2047)) * 495 + (v >>> 11);
    if (next < best) {
      best = next;
      mask = 0;
    }
    if (next === best) mask |= 1 << sym;
  }
  const i = eo * 495 + sl;
  canonicalEdge[i] = best * 16 + 31 - Math.clz32(mask & -mask);
  edgeTies[i] = mask & (mask - 1);
}

// Map the canonical edge ranks to consecutive rows.
const subgroupEdgeRanks = [];
const subgroupEdgeRows = new Uint32Array(canonicalEdge.length);
for (let edge = 0; edge < canonicalEdge.length; edge++) {
  if ((canonicalEdge[edge] >>> 4) !== edge) continue;
  subgroupEdgeRows[edge] = subgroupEdgeRanks.length;
  subgroupEdgeRanks.push(edge);
}
for (let edge = 0; edge < canonicalEdge.length; edge++) {
  const code = canonicalEdge[edge];
  canonicalEdge[edge] = subgroupEdgeRows[code >>> 4] * 16 + (code & 15);
}

function subgroupKey(co, eoSl) {
  const edge = canonicalEdge[eoSl];
  let ct = symmetricTwist[(edge & 15) * 2187 + co];
  let ties = edgeTies[eoSl];
  while (ties) {
    const bit = ties & -ties;
    ties ^= bit;
    const alt = symmetricTwist[(31 - Math.clz32(bit)) * 2187 + co];
    if (alt < ct) ct = alt;
  }
  return (edge >>> 4) * 2187 + ct;
}

const SUBGROUP_RADIUS = 8;
// Each nibble is the distance plus one. Zero marks states outside the table.
const subgroupDistances = new Uint8Array(Math.ceil(subgroupEdgeRanks.length * 2187 / 2));
function subgroupDistance(key) {
  return (subgroupDistances[key >>> 1] >>> ((key & 1) * 4)) & 15;
}
function markSubgroupDistance(key, depth) {
  subgroupDistances[key >>> 1] |= depth << ((key & 1) * 4);
}

function buildSubgroupDistances() {
  const queue = new Uint32Array(1_500_000);
  const root = subgroupKey(0, solvedSlice);
  markSubgroupDistance(root, 1);
  queue[0] = root;
  let head = 0;
  let end = 1;
  for (let depth = 1; depth <= SUBGROUP_RADIUS; depth++) {
    const layerEnd = end;
    while (head < layerEnd) {
      const state = queue[head++];
      const edge = subgroupEdgeRanks[Math.floor(state / 2187)];
      const co = (state % 2187) * 18;
      const eo = Math.floor(edge / 495) * 18;
      const sl = (edge % 495) * 18;
      for (let m = 0; m < 18; m++) {
        const key = subgroupKey(twist[co + m], flip[eo + m] * 495 + slice[sl + m]);
        if (subgroupDistance(key)) continue;
        markSubgroupDistance(key, depth + 1);
        if (depth < SUBGROUP_RADIUS) {
          if (end === queue.length) throw new Error('Subgroup queue capacity exceeded');
          queue[end++] = key;
        }
      }
    }
  }
}
buildSubgroupDistances();

const BASE_WORK = 900_000;
const PRE_WORK = 75_000;
const PRE_DEPTH = 3;
const MAX_SPLIT = 14;
const SET_BUDGET = 284_000_000;
const FIRST_SOLUTION_RESERVE = 8_000_000;

function phase1Lower(co, eo, sl) {
  return Math.max(twistSlice[co * 495 + sl], flipSlice[eo * 495 + sl], twistFlip[co * 2048 + eo]);
}

function createSearch(facelets) {
  const path = new Uint8Array(32);
  let best = [];
  let bestLength = 31;
  let work = 0;
  let split = 0;
  let view;
  let workLimit = BASE_WORK;
  let cubeWork = 0;
  let cachedDepth = 0;
  // Only materialize permutations on branches that reach phase two.
  const cornerPath = Array.from({ length: MAX_SPLIT + 1 }, () => new Uint8Array(8));
  const edgePath = Array.from({ length: MAX_SPLIT + 1 }, () => new Uint8Array(12));

  function search2(cp, ep, sp, remaining, last, depth) {
    if (work === workLimit) return false;
    work++;
    const c = cp * 24 + sp;
    const e = ep * 24 + sp;
    const dc = cornersSlice[c];
    const de = edgesSlice[e];
    if (dc > remaining || de > remaining) return false;
    if (remaining === 0) return true;
    let choices = phase2Masks[last];
    if (dc === remaining) choices &= downCorners[c];
    if (de === remaining) choices &= downEdges[e];
    const cornerRow = cp * 10;
    const edgeRow = ep * 10;
    const sliceRow = sp * 10;
    while (choices !== 0) {
      const bit = choices & -choices;
      choices ^= bit;
      const column = 31 - Math.clz32(bit);
      if (search2(cornerPerm[cornerRow + column], edgePerm[edgeRow + column],
        slicePerm[sliceRow + column], remaining - 1, phase2Faces[column], depth + 1)) {
        path[depth] = phase2[column];
        return true;
      }
      if (work === workLimit) break;
    }
    return false;
  }

  function completePhase1(last) {
    const limit = bestLength - view.pre.length - split;
    if (limit <= 0) return;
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
    for (let length = lower; length < limit; length++) {
      if (search2(cp, ep, sp, length, last, split)) {
        best = translate(Array.from(path.subarray(0, split + length)), view);
        bestLength = best.length;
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
    if (remaining === SUBGROUP_RADIUS) {
      if (!subgroupDistance(subgroupKey(co, fs))) return;
    }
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

  function project(item, cube, pre) {
    const co = orientationRank(cube.co, 3);
    const eo = orientationRank(cube.eo, 2);
    const sl = sliceRank(cube.ep);
    const distance = subgroupDistance(subgroupKey(co, eo * 495 + sl));
    const lower = distance ? distance - 1 : Math.max(SUBGROUP_RADIUS + 1, phase1Lower(co, eo, sl));
    return { ...item, cube, pre, co, eo, sl, lower };
  }
  const views = viewsOf(facelets).map((item) => project(item, item.cube, []));
  const preViews = [];
  for (const item of views) {
    function add(cube, pre, last) {
      if (pre.length > 0 && !(subgroupMask & (1 << pre[0]))) preViews.push(project(item, cube, pre));
      if (pre.length === PRE_DEPTH) return;
      for (const move of next1[last]) {
        add(product(turns[move], cube), [move, ...pre], moveFaces[move]);
      }
    }
    add(item.cube, [], 6);
  }
  function visit(item) {
    view = item;
    work = 0;
    cachedDepth = 0;
    cornerPath[0].set(view.cube.cp);
    edgePath[0].set(view.cube.ep);
    search1(view.co, view.eo, view.sl, split, 6, 0);
    cubeWork += work;
  }

  const firstSplit = Math.min(...views.map((item) => item.lower));
  for (split = firstSplit; split <= 11; split++) {
    for (const item of views) {
      if (item.lower > split) continue;
      workLimit = BASE_WORK;
      visit(item);
    }
  }
  // Extra pre-moves are cheap when they put the cube close to the
  // subgroup. Probe those views before the longer two-pre-move jobs.
  const shortPreLimit = cubeWork + 1_600_000;
  const shortViews = preViews.filter((item) => item.pre.length === 3 && item.lower <= 9);
  for (split = Math.min(firstSplit, 7); split <= 9; split++) {
    for (const item of shortViews) {
      if (item.lower > split || cubeWork >= shortPreLimit || bestLength <= 15) continue;
      workLimit = Math.min(30_000, shortPreLimit - cubeWork);
      visit(item);
    }
  }
  const schedule = [];
  for (const item of [...views, ...preViews]) {
    if (item.pre.length === 3) continue;
    const lastSplit = item.pre.length === 0 ? MAX_SPLIT : 14 - item.pre.length;
    for (let depth = item.lower; depth <= lastSplit; depth++) {
      if (item.pre.length === 0 && depth <= 11) continue;
      const priority = depth + item.pre.length * 1.25 + (depth - item.lower) * 0.35;
      schedule.push({ item, depth, priority });
    }
  }
  // The continuation only needs the candidates retained by its jobs.
  preViews.length = 0;
  schedule.sort((a, b) => a.priority - b.priority);
  let nextJob = 0;
  function advance(credit) {
    const target = cubeWork + credit;
    while (nextJob < schedule.length && cubeWork < target && bestLength > 15) {
      const job = schedule[nextJob++];
      split = job.depth;
      if (split + job.item.pre.length >= bestLength) continue;
      workLimit = Math.min(job.item.pre.length === 0 ? BASE_WORK : PRE_WORK,
        target - cubeWork);
      visit(job.item);
    }
  }
  advance(Math.max(0, 14_000_000 - cubeWork));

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
  return {
    advance,
    get moves() { return best; },
    get work() { return cubeWork; },
    get active() { return nextJob < schedule.length && bestLength > 15 && cubeWork < 48_000_000; },
  };
}

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const searches = Array.from({length: 10}, (_, i) => {
  const id = 'i' + String(i + 1).padStart(3, '0');
  const facelets = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim();
  return { id, search: createSearch(facelets) };
});
// Let long incumbents borrow work from cubes that solved cheaply.
let total = searches.reduce((sum, {search}) => sum + search.work, 0);
while (total < SET_BUDGET) {
  let selected;
  let highest = -Infinity;
  for (const {search} of searches) {
    if (!search.active) continue;
    const priority = search.moves.length * 8_000_000 - search.work;
    if (priority <= highest) continue;
    highest = priority;
    selected = search;
  }
  if (!selected) break;
  const before = selected.work;
  selected.advance(Math.min(3_000_000, SET_BUDGET - total));
  total += selected.work - before;
}
for (const {id, search} of searches) {
  const moves = search.moves.map((m) => faces[moveFaces[m]] + ['', '2', "'"][m % 3]);
  mkdirSync(join(outputDir, id), { recursive: true });
  writeFileSync(join(outputDir, id, 'solution.txt'), moves.join(' ') + '\n');
}
