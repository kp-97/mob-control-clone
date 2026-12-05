import type {
  BoostPad,
  Crate,
  DesertProp,
  Gate,
  LevelConfig,
  Obstacle,
  Tower,
} from './types';

export const ARENA_W = 420;
export const ARENA_H = 760;
export const LANE_LEFT = 58;
export const LANE_RIGHT = ARENA_W - 58;
export const LANE_W = LANE_RIGHT - LANE_LEFT;
export const CANNON_Y = ARENA_H - 72;
export const DANGER_Y = CANNON_Y - 30;

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildDesertProps(rng: () => number): DesertProp[] {
  const props: DesertProp[] = [];
  const kinds: DesertProp['kind'][] = ['cactus', 'rock', 'rock', 'bush'];
  for (let y = 30; y < ARENA_H - 10; y += 36) {
    // Left desert margin
    if (rng() > 0.22) {
      props.push({
        x: LANE_LEFT - 26 - rng() * 56,
        y: y + (rng() - 0.5) * 18,
        kind: kinds[Math.floor(rng() * kinds.length)],
        scale: 0.72 + rng() * 0.55,
        variant: Math.floor(rng() * 3),
      });
    }
    // Right desert margin
    if (rng() > 0.22) {
      props.push({
        x: LANE_RIGHT + 26 + rng() * 56,
        y: y + (rng() - 0.5) * 18,
        kind: kinds[Math.floor(rng() * kinds.length)],
        scale: 0.72 + rng() * 0.55,
        variant: Math.floor(rng() * 3),
      });
    }
  }
  return props;
}

export function buildLevel(levelNum: number, endless = false): LevelConfig {
  const rng = seededRandom(endless ? Date.now() % 99999 : levelNum * 7919 + 37);
  let nextId = 1;

  const towers: Omit<Tower, 'hitFlash'>[] = [];
  const gates: Omit<Gate, 'pulse'>[] = [];
  const obstacles: Obstacle[] = [];
  const crates: Omit<Crate, 'hitFlash'>[] = [];
  const boostPads: BoostPad[] = [];
  const initialRedClusters: LevelConfig['initialRedClusters'] = [];
  const props = buildDesertProps(rng);

  if (endless) {
    towers.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 86,
      width: 150,
      height: 64,
      hp: 999999,
      maxHp: 999999,
      spawnInterval: 2.5,
      spawnTimer: 1.2,
      waveSize: 6,
      giantChance: 0.14,
      isMain: true,
    });
    gates.push(
      {
        id: nextId++,
        x: 150,
        y: 485,
        width: 102,
        height: 28,
        op: 'mul',
        value: 3,
        style: 'purple',
        moveMinX: 118,
        moveMaxX: 302,
        moveSpeed: 74,
        moveDir: 1,
      },
      {
        id: nextId++,
        x: 270,
        y: 330,
        width: 104,
        height: 28,
        op: 'mul',
        value: 4,
        style: 'purple',
        moveMinX: 118,
        moveMaxX: 302,
        moveSpeed: 90,
        moveDir: -1,
      },
      {
        id: nextId++,
        x: ARENA_W / 2,
        y: 205,
        width: 168,
        height: 28,
        op: 'mul',
        value: 5,
        style: 'gold',
      }
    );
    crates.push({
      id: nextId++,
      x: 100,
      y: 420,
      width: 56,
      height: 46,
      hp: 12,
      maxHp: 12,
      kind: 'chest',
      rewardCoins: 35,
      rewardMobs: 8,
    });
    return {
      level: levelNum,
      name: 'ENDLESS DESERT',
      endless: true,
      towers,
      gates,
      obstacles,
      crates,
      boostPads,
      props,
      initialRedClusters: [
        { x: ARENA_W / 2, y: 150, w: 180, h: 48, count: 28, bossHp: 45 },
      ],
      rewardCoins: 0,
    };
  }

  const isBoss = levelNum % 5 === 0;
  const baseHp = Math.round(55 + levelNum * 26 + Math.pow(levelNum, 1.38) * 8);

  if (levelNum === 1) {
    // Iconic 3-lane desert layout inspired directly by the reference screenshot!
    towers.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 82,
      width: 196,
      height: 58,
      hp: 70,
      maxHp: 70,
      spawnInterval: 3.1,
      spawnTimer: 2.0,
      waveSize: 5,
      giantChance: 0.05,
      isMain: true,
    });

    // Golden mega-gate right before the red boss horde
    gates.push(
      {
        id: nextId++,
        x: ARENA_W / 2,
        y: 204,
        width: 190,
        height: 30,
        op: 'mul',
        value: 5,
        style: 'gold',
      },
      // Center lane purple x4 and x3 gates
      {
        id: nextId++,
        x: ARENA_W / 2,
        y: 318,
        width: 102,
        height: 28,
        op: 'mul',
        value: 4,
        style: 'purple',
      },
      {
        id: nextId++,
        x: ARENA_W / 2,
        y: 438,
        width: 102,
        height: 28,
        op: 'mul',
        value: 3,
        style: 'purple',
      },
      // Left lane blue +2 / +2 / +2 chain
      {
        id: nextId++,
        x: 106,
        y: 305,
        width: 72,
        height: 24,
        op: 'add',
        value: 2,
        style: 'blue',
      },
      {
        id: nextId++,
        x: 106,
        y: 368,
        width: 72,
        height: 24,
        op: 'add',
        value: 2,
        style: 'blue',
      },
      {
        id: nextId++,
        x: 106,
        y: 430,
        width: 72,
        height: 24,
        op: 'add',
        value: 2,
        style: 'blue',
      }
    );

    // Wooden fence lane dividers separating left / center / right lanes
    obstacles.push(
      { id: nextId++, x: 152, y: 360, width: 12, height: 220, kind: 'fence' },
      { id: nextId++, x: 268, y: 360, width: 12, height: 220, kind: 'fence' }
    );

    // Breakable crates/pedestals like the screenshot: left treasure chest (5), right silver turret (25) & golden golem (45)
    crates.push(
      {
        id: nextId++,
        x: 104,
        y: 492,
        width: 68,
        height: 46,
        hp: 5,
        maxHp: 5,
        kind: 'chest',
        rewardCoins: 30,
        rewardMobs: 6,
      },
      {
        id: nextId++,
        x: 316,
        y: 486,
        width: 68,
        height: 48,
        hp: 25,
        maxHp: 25,
        kind: 'turret',
        rewardCoins: 45,
        rewardMobs: 12,
      },
      {
        id: nextId++,
        x: 316,
        y: 378,
        width: 68,
        height: 54,
        hp: 45,
        maxHp: 45,
        kind: 'golem',
        rewardCoins: 75,
        rewardMobs: 10,
        spawnsChampion: true,
      }
    );

    // Dense red horde clusters waiting behind the gates + golden boss at the top!
    initialRedClusters.push(
      { x: ARENA_W / 2, y: 382, w: 86, h: 42, count: 16 },
      { x: ARENA_W / 2, y: 268, w: 86, h: 38, count: 18 },
      { x: ARENA_W / 2, y: 146, w: 185, h: 48, count: 30, bossHp: 35 }
    );
  } else if (levelNum === 2) {
    towers.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 84,
      width: 180,
      height: 60,
      hp: 105,
      maxHp: 105,
      spawnInterval: 2.8,
      spawnTimer: 1.5,
      waveSize: 5,
      giantChance: 0.08,
      isMain: true,
    });
    gates.push(
      {
        id: nextId++,
        x: ARENA_W / 2,
        y: 485,
        width: 110,
        height: 28,
        op: 'mul',
        value: 3,
        style: 'purple',
        moveMinX: 120,
        moveMaxX: 300,
        moveSpeed: 72,
        moveDir: 1,
      },
      {
        id: nextId++,
        x: 130,
        y: 332,
        width: 104,
        height: 28,
        op: 'mul',
        value: 2,
        style: 'purple',
      },
      {
        id: nextId++,
        x: 290,
        y: 332,
        width: 104,
        height: 28,
        op: 'add',
        value: 8,
        style: 'blue',
      },
      {
        id: nextId++,
        x: ARENA_W / 2,
        y: 210,
        width: 160,
        height: 28,
        op: 'mul',
        value: 4,
        style: 'gold',
      }
    );
    obstacles.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 408,
      width: 78,
      height: 22,
      kind: 'block',
    });
    crates.push(
      {
        id: nextId++,
        x: 104,
        y: 410,
        width: 62,
        height: 44,
        hp: 10,
        maxHp: 10,
        kind: 'chest',
        rewardCoins: 40,
        rewardMobs: 8,
      },
      {
        id: nextId++,
        x: 316,
        y: 410,
        width: 62,
        height: 44,
        hp: 35,
        maxHp: 35,
        kind: 'turret',
        rewardCoins: 60,
        rewardMobs: 14,
      }
    );
    initialRedClusters.push(
      { x: ARENA_W / 2, y: 274, w: 170, h: 36, count: 22 },
      { x: ARENA_W / 2, y: 148, w: 180, h: 44, count: 32, bossHp: 50 }
    );
  } else {
    // Procedural Desert Canyon Arenas for Level 3+
    const multiTower = !isBoss && (levelNum % 2 === 1 || rng() > 0.45);
    const waveSize = Math.min(12, 4 + Math.floor(levelNum / 2));
    const spawnInterval = Math.max(1.7, 3.0 - levelNum * 0.05);
    const giantChance = Math.min(0.28, 0.04 + (levelNum - 2) * 0.025);

    if (isBoss) {
      towers.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 84,
        width: 210,
        height: 66,
        hp: Math.round(baseHp * 1.45),
        maxHp: Math.round(baseHp * 1.45),
        spawnInterval: Math.max(1.6, spawnInterval * 0.85),
        spawnTimer: 1.2,
        waveSize: waveSize + 2,
        giantChance: Math.min(0.35, giantChance + 0.1),
        isMain: true,
      });
    } else if (multiTower) {
      const subHp = Math.round(baseHp * 0.56);
      towers.push(
        {
          id: nextId++,
          x: 136,
          y: 86,
          width: 112,
          height: 58,
          hp: subHp,
          maxHp: subHp,
          spawnInterval: spawnInterval + 0.35,
          spawnTimer: 1.1,
          waveSize: Math.max(3, Math.floor(waveSize * 0.65)),
          giantChance,
          isMain: false,
        },
        {
          id: nextId++,
          x: 284,
          y: 86,
          width: 112,
          height: 58,
          hp: subHp,
          maxHp: subHp,
          spawnInterval: spawnInterval + 0.35,
          spawnTimer: 2.1,
          waveSize: Math.max(3, Math.floor(waveSize * 0.65)),
          giantChance,
          isMain: true,
        }
      );
    } else {
      towers.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 84,
        width: 184,
        height: 62,
        hp: baseHp,
        maxHp: baseHp,
        spawnInterval,
        spawnTimer: 1.2,
        waveSize,
        giantChance,
        isMain: true,
      });
    }

    // Lower gate row
    const movingLower = rng() > 0.4;
    if (movingLower) {
      gates.push({
        id: nextId++,
        x: 140 + rng() * 140,
        y: 492,
        width: 108,
        height: 28,
        op: 'mul',
        value: rng() > 0.45 ? 3 : 2,
        style: 'purple',
        moveMinX: 118,
        moveMaxX: 302,
        moveSpeed: 64 + Math.min(70, levelNum * 4),
        moveDir: rng() > 0.5 ? 1 : -1,
      });
    } else {
      gates.push(
        {
          id: nextId++,
          x: 136,
          y: 492,
          width: 104,
          height: 28,
          op: 'mul',
          value: 2,
          style: 'purple',
        },
        {
          id: nextId++,
          x: 284,
          y: 492,
          width: 104,
          height: 28,
          op: 'add',
          value: 5 + Math.floor(levelNum / 2),
          style: 'blue',
        }
      );
    }

    // Mid gate row
    const hasHazard = levelNum >= 4 && rng() > 0.55;
    if (hasHazard) {
      const goodLeft = rng() > 0.5;
      gates.push(
        {
          id: nextId++,
          x: goodLeft ? 136 : 284,
          y: 342,
          width: 106,
          height: 28,
          op: 'mul',
          value: isBoss ? 4 : 3,
          style: 'purple',
        },
        {
          id: nextId++,
          x: goodLeft ? 284 : 136,
          y: 342,
          width: 98,
          height: 28,
          op: 'sub',
          value: Math.min(6, 2 + Math.floor(levelNum / 4)),
          style: 'red',
        }
      );
    } else {
      gates.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 342,
        width: 112,
        height: 28,
        op: 'mul',
        value: isBoss ? 4 : 3,
        style: 'purple',
        moveMinX: 120,
        moveMaxX: 300,
        moveSpeed: 74 + Math.min(80, levelNum * 4),
        moveDir: rng() > 0.5 ? 1 : -1,
      });
    }

    // Upper golden mega-gate
    gates.push({
      id: nextId++,
      x: ARENA_W / 2,
      y: 212,
      width: 168,
      height: 28,
      op: 'mul',
      value: isBoss ? 6 : 4,
      style: 'gold',
    });

    // Side crates / pedestals
    crates.push(
      {
        id: nextId++,
        x: 104,
        y: 416,
        width: 60,
        height: 44,
        hp: 8 + levelNum * 3,
        maxHp: 8 + levelNum * 3,
        kind: 'chest',
        rewardCoins: 30 + levelNum * 6,
        rewardMobs: 8,
      },
      {
        id: nextId++,
        x: 316,
        y: 416,
        width: 62,
        height: 48,
        hp: 25 + levelNum * 8,
        maxHp: 25 + levelNum * 8,
        kind: levelNum % 2 === 0 ? 'golem' : 'turret',
        rewardCoins: 55 + levelNum * 10,
        rewardMobs: 12,
        spawnsChampion: levelNum % 2 === 0,
      }
    );

    if (rng() > 0.4) {
      obstacles.push({
        id: nextId++,
        x: ARENA_W / 2,
        y: 418,
        width: 72,
        height: 22,
        kind: 'block',
        moveMinX: 145,
        moveMaxX: 275,
        moveSpeed: 54 + Math.min(50, levelNum * 3),
        moveDir: 1,
      });
    }

    initialRedClusters.push(
      { x: ARENA_W / 2, y: 278, w: 150, h: 36, count: 16 + Math.min(20, levelNum * 2) },
      {
        x: ARENA_W / 2,
        y: 148,
        w: 185,
        h: 46,
        count: 26 + Math.min(28, levelNum * 3),
        bossHp: Math.round(35 + levelNum * 14),
      }
    );
  }

  return {
    level: levelNum,
    name: isBoss ? `BOSS FORT ${levelNum}` : `CANYON ${levelNum}`,
    endless: false,
    towers,
    gates,
    obstacles,
    crates,
    boostPads,
    props,
    initialRedClusters,
    rewardCoins: Math.round((95 + levelNum * 30) * (isBoss ? 1.75 : 1)),
  };
}
