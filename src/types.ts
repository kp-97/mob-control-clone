export type Team = 'blue' | 'red';

export type CannonId = 'standard' | 'rapid' | 'twin' | 'heavy';
export type MobUnitId = 'soldier' | 'ninja' | 'knight';

export interface CannonDef {
  id: CannonId;
  name: string;
  desc: string;
  cost: number;
  fireRateMult: number;
  projectiles: number;
  spread: number;
  champGainMult: number;
  color: string;
}

export interface MobUnitDef {
  id: MobUnitId;
  name: string;
  desc: string;
  cost: number;
  hpMult: number;
  speedMult: number;
  damageMult: number;
  radius: number;
  color: string;
  accent: string;
}

export interface SaveState {
  level: number;
  coins: number;
  stars: number;
  endlessBest: number;
  muted: boolean;
  upgrades: {
    fireRate: number;
    mobPower: number;
    champCharge: number;
  };
  unlockedCannons: CannonId[];
  selectedCannon: CannonId;
  unlockedMobs: MobUnitId[];
  selectedMob: MobUnitId;
}

export interface Mob {
  id: number;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  radius: number;
  isChampion: boolean;
  isBoss?: boolean;
  passedGates: Set<number>;
  animPhase: number;
  hitFlash: number;
  boostTimer: number;
  color: string;
  accent: string;
}

export type GateOp = 'mul' | 'add' | 'sub';
export type GateStyle = 'purple' | 'blue' | 'gold' | 'red';

export interface Gate {
  id: number;
  x: number; // center x
  y: number;
  width: number;
  height: number;
  op: GateOp;
  value: number;
  style: GateStyle;
  moveMinX?: number;
  moveMaxX?: number;
  moveSpeed?: number;
  moveDir?: number;
  pulse: number;
}

export interface Obstacle {
  id: number;
  x: number; // center x
  y: number;
  width: number;
  height: number;
  kind: 'fence' | 'block';
  moveMinX?: number;
  moveMaxX?: number;
  moveSpeed?: number;
  moveDir?: number;
}

export type CrateKind = 'chest' | 'turret' | 'golem';

export interface Crate {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  kind: CrateKind;
  rewardCoins: number;
  rewardMobs: number;
  spawnsChampion?: boolean;
  hitFlash: number;
}

export interface BoostPad {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Tower {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  spawnInterval: number;
  spawnTimer: number;
  waveSize: number;
  giantChance: number;
  isMain: boolean;
  hitFlash: number;
}

export interface DesertProp {
  x: number; // arena-relative x (can be outside LANE_LEFT / LANE_RIGHT)
  y: number;
  kind: 'cactus' | 'rock' | 'bush';
  scale: number;
  variant: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface LevelConfig {
  level: number;
  name: string;
  endless: boolean;
  towers: Omit<Tower, 'hitFlash'>[];
  gates: Omit<Gate, 'pulse'>[];
  obstacles: Obstacle[];
  crates: Omit<Crate, 'hitFlash'>[];
  boostPads: BoostPad[];
  props: DesertProp[];
  initialRedClusters: { x: number; y: number; w: number; h: number; count: number; bossHp?: number }[];
  rewardCoins: number;
}

export interface GameResult {
  won: boolean;
  endless: boolean;
  level: number;
  coinsEarned: number;
  mobsDeployed: number;
  peakMobs: number;
  score: number;
}
