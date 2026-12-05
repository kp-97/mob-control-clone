import type { BoostPad, Gate, LevelConfig, Obstacle, Tower } from './types';

export const ARENA_W = 420;
export const ARENA_H = 760;
export const LANE_LEFT = 24;
export const LANE_RIGHT = ARENA_W - 24;
export const LANE_W = LANE_RIGHT - LANE_LEFT;
export const CANNON_Y = ARENA_H - 96;
export const DANGER_Y = CANNON_Y - 26;

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildLevel(levelNum: number, endless = false): LevelConfig {
  const rng = seededRandom(endless ? Date.now() % 99999 : levelNum * 7919 + 31);
  let nextId = 1;

  const towers: Omit<Tower, 'hitFlash'>[] = [];
  const gates: Omit<Gate, 'pulse'>[] = [];
  const obstacles: Obstacle[] = [];
  const boostPads: BoostPad[] = [];

  if (endless) {
    towers.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 112,
      width: 116,
      height: 76,
      hp: 999999,
      maxHp: 999999,
      spawnInterval: 2.8,
      spawnTimer: 1.5,
      waveSize: 5,
      giantChance: 0.12,
      isMain: true,
    });
    gates.push(
      {
        id: nextId++,
        x: 135,
        y: 500,
        width: 118,
        height: 30,
        op: 'mul',
        value: 2,
        moveMinX: 90,
        moveMaxX: 330,
        moveSpeed: 72,
        moveDir: 1,
      },
      {
        id: nextId++,
        x: 285,
        y: 340,
        width: 112,
        height: 30,
        op: 'mul',
        value: 3,
        moveMinX: 95,
        moveMaxX: 325,
        moveSpeed: 88,
        moveDir: -1,
      }
    );
    boostPads.push({ x: ARENA_W / 2, y: 420, width: 76, height: 34 });
    return {
      level: levelNum,
      name: 'ENDLESS RUSH',
      endless: true,
      towers,
      gates,
      obstacles,
      boostPads,
      rewardCoins: 0,
    };
  }

  // Handcrafted early levels for instant fun, then escalating procedural arenas
  const isBoss = levelNum % 5 === 0;
  const baseHp = Math.round(45 + levelNum * 22 + Math.pow(levelNum, 1.38) * 7);

  if (levelNum === 1) {
    towers.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 118,
      width: 114,
      height: 74,
      hp: 55,
      maxHp: 55,
      spawnInterval: 3.4,
      spawnTimer: 1.4,
      waveSize: 3,
      giantChance: 0,
      isMain: true,
    });
    gates.push(
      {
        id: nextId++,
        x: 130,
        y: 470,
        width: 120,
        height: 30,
        op: 'mul',
        value: 2,
      },
      {
        id: nextId++,
        x: 290,
        y: 470,
        width: 120,
        height: 30,
        op: 'add',
        value: 4,
      },
      {
        id: nextId++,
        x: ARENA_W / 2,
        y: 320,
        width: 126,
        height: 30,
        op: 'mul',
        value: 3,
        moveMinX: 110,
        moveMaxX: 310,
        moveSpeed: 55,
        moveDir: 1,
      }
    );
  } else if (levelNum === 2) {
    towers.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 114,
      width: 116,
      height: 74,
      hp: 85,
      maxHp: 85,
      spawnInterval: 3.1,
      spawnTimer: 1.2,
      waveSize: 4,
      giantChance: 0,
      isMain: true,
    });
    gates.push(
      {
        id: nextId++,
        x: 130,
        y: 500,
        width: 120,
        height: 30,
        op: 'mul',
        value: 3,
        moveMinX: 96,
        moveMaxX: 324,
        moveSpeed: 68,
        moveDir: 1,
      },
      {
        id: nextId++,
        x: 120,
        y: 335,
        width: 110,
        height: 30,
        op: 'mul',
        value: 2,
      },
      {
        id: nextId++,
        x: 300,
        y: 335,
        width: 110,
        height: 30,
        op: 'add',
        value: 6,
      }
    );
    obstacles.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 418,
      width: 78,
      height: 22,
    });
    boostPads.push({ x: 120, y: 255, width: 64, height: 28 });
  } else if (levelNum === 3) {
    // Dual towers
    towers.push(
      {
        id: nextId++,
        x: 128,
        y: 120,
        width: 96,
        height: 68,
        hp: 65,
        maxHp: 65,
        spawnInterval: 3.4,
        spawnTimer: 1.1,
        waveSize: 3,
        giantChance: 0,
        isMain: false,
      },
      {
        id: nextId++,
        x: 292,
        y: 120,
        width: 96,
        height: 68,
        hp: 65,
        maxHp: 65,
        spawnInterval: 3.4,
        spawnTimer: 2.3,
        waveSize: 3,
        giantChance: 0.05,
        isMain: true,
      }
    );
    gates.push(
      {
        id: nextId++,
        x: 125,
        y: 490,
        width: 116,
        height: 30,
        op: 'mul',
        value: 2,
      },
      {
        id: nextId++,
        x: 295,
        y: 490,
        width: 116,
        height: 30,
        op: 'mul',
        value: 2,
      },
      {
        id: nextId++,
        x: ARENA_W / 2,
        y: 335,
        width: 126,
        height: 30,
        op: 'mul',
        value: 3,
        moveMinX: 100,
        moveMaxX: 320,
        moveSpeed: 84,
        moveDir: -1,
      }
    );
    obstacles.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 235,
      width: 28,
      height: 68,
    });
  } else {
    // Procedural arenas for Level 4+
    const multiTower = !isBoss && (levelNum % 2 === 1 || rng() > 0.45);
    const waveSize = Math.min(12, 3 + Math.floor(levelNum / 2));
    const spawnInterval = Math.max(1.7, 3.2 - levelNum * 0.06);
    const giantChance = Math.min(0.28, Math.max(0, (levelNum - 3) * 0.025));

    if (isBoss) {
      towers.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 118,
        width: 144,
        height: 86,
        hp: Math.round(baseHp * 1.45),
        maxHp: Math.round(baseHp * 1.45),
        spawnInterval: Math.max(1.6, spawnInterval * 0.85),
        spawnTimer: 1.0,
        waveSize: waveSize + 2,
        giantChance: Math.min(0.35, giantChance + 0.1),
        isMain: true,
      });
    } else if (multiTower) {
      const subHp = Math.round(baseHp * 0.56);
      towers.push(
        {
          id: nextId++,
          x: 122,
          y: 122,
          width: 96,
          height: 68,
          hp: subHp,
          maxHp: subHp,
          spawnInterval: spawnInterval + 0.4,
          spawnTimer: 1.0,
          waveSize: Math.max(2, Math.floor(waveSize * 0.65)),
          giantChance,
          isMain: false,
        },
        {
          id: nextId++,
          x: 298,
          y: 122,
          width: 96,
          height: 68,
          hp: subHp,
          maxHp: subHp,
          spawnInterval: spawnInterval + 0.4,
          spawnTimer: 2.2,
          waveSize: Math.max(2, Math.floor(waveSize * 0.65)),
          giantChance,
          isMain: true,
        }
      );
    } else {
      towers.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 116,
        width: 120,
        height: 76,
        hp: baseHp,
        maxHp: baseHp,
        spawnInterval,
        spawnTimer: 1.2,
        waveSize,
        giantChance,
        isMain: true,
      });
    }

    // Row 1 (lower gate row)
    const row1Moving = rng() > 0.45;
    if (row1Moving) {
      gates.push({
        id: nextId++,
        x: 120 + rng() * 180,
        y: 510,
        width: 118,
        height: 30,
        op: 'mul',
        value: rng() > 0.4 ? 3 : 2,
        moveMinX: 94,
        moveMaxX: 326,
        moveSpeed: 65 + Math.min(75, levelNum * 4),
        moveDir: rng() > 0.5 ? 1 : -1,
      });
    } else {
      const leftMul = rng() > 0.35;
      gates.push(
        {
          id: nextId++,
          x: 124,
          y: 510,
          width: 116,
          height: 30,
          op: leftMul ? 'mul' : 'add',
          value: leftMul ? 2 : 5 + Math.floor(levelNum / 2),
        },
        {
          id: nextId++,
          x: 296,
          y: 510,
          width: 116,
          height: 30,
          op: leftMul ? 'add' : 'mul',
          value: leftMul ? 5 + Math.floor(levelNum / 2) : 3,
        }
      );
    }

    // Row 2 (mid/upper gate row)
    const includeHazard = levelNum >= 5 && rng() > 0.52;
    if (includeHazard) {
      const goodOnLeft = rng() > 0.5;
      gates.push(
        {
          id: nextId++,
          x: goodOnLeft ? 124 : 296,
          y: 345,
          width: 118,
          height: 30,
          op: 'mul',
          value: isBoss ? 4 : 3,
        },
        {
          id: nextId++,
          x: goodOnLeft ? 296 : 124,
          y: 345,
          width: 110,
          height: 30,
          op: 'sub',
          value: Math.min(6, 2 + Math.floor(levelNum / 4)),
        }
      );
    } else {
      gates.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 345,
        width: 122,
        height: 30,
        op: 'mul',
        value: rng() > 0.55 || isBoss ? 4 : 3,
        moveMinX: 98,
        moveMaxX: 322,
        moveSpeed: 76 + Math.min(80, levelNum * 4.5),
        moveDir: rng() > 0.5 ? 1 : -1,
      });
    }

    // Obstacles
    const obsType = Math.floor(rng() * 3);
    if (obsType === 0) {
      obstacles.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 428,
        width: 90,
        height: 22,
        moveMinX: 100,
        moveMaxX: 320,
        moveSpeed: 58 + Math.min(60, levelNum * 3),
        moveDir: 1,
      });
    } else if (obsType === 1) {
      obstacles.push(
        { id: nextId++, x: 94, y: 425, width: 74, height: 22 },
        { id: nextId++, x: 326, y: 425, width: 74, height: 22 }
      );
    } else {
      obstacles.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 252,
        width: 30,
        height: 64,
      });
    }

    // Boost pad
    if (rng() > 0.35) {
      boostPads.push({
        x: 110 + rng() * 200,
        y: 268,
        width: 72,
        height: 30,
      });
    }
  }

  return {
    level: levelNum,
    name: isBoss ? `BOSS FORT ${levelNum}` : `ENEMY BASE ${levelNum}`,
    endless: false,
    towers,
    gates,
    obstacles,
    boostPads,
    rewardCoins: Math.round((85 + levelNum * 28) * (isBoss ? 1.75 : 1)),
  };
}
