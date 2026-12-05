import type { CannonDef, CannonId, MobUnitDef, MobUnitId, SaveState } from './types';

const STORAGE_KEY = 'mob_rush_save_v1';

export const CANNONS: CannonDef[] = [
  {
    id: 'standard',
    name: 'Classic',
    desc: 'Balanced fire rate & charge',
    cost: 0,
    fireRateMult: 1.0,
    projectiles: 1,
    spread: 0,
    champGainMult: 1.0,
    color: '#38bdf8',
  },
  {
    id: 'rapid',
    name: 'Gatling',
    desc: '+45% fire rate',
    cost: 250,
    fireRateMult: 1.45,
    projectiles: 1,
    spread: 14,
    champGainMult: 0.9,
    color: '#f59e0b',
  },
  {
    id: 'twin',
    name: 'Twin Barrel',
    desc: 'Fires 2 mobs per shot',
    cost: 650,
    fireRateMult: 0.85,
    projectiles: 2,
    spread: 24,
    champGainMult: 1.15,
    color: '#a855f7',
  },
  {
    id: 'heavy',
    name: 'Titan',
    desc: '+65% Champion charge',
    cost: 1200,
    fireRateMult: 1.15,
    projectiles: 2,
    spread: 18,
    champGainMult: 1.65,
    color: '#10b981',
  },
];

export const MOB_UNITS: MobUnitDef[] = [
  {
    id: 'soldier',
    name: 'Trooper',
    desc: 'All-round fighter',
    cost: 0,
    hpMult: 1.0,
    speedMult: 1.0,
    damageMult: 1.0,
    radius: 7.5,
    color: '#3b82f6',
    accent: '#93c5fd',
  },
  {
    id: 'ninja',
    name: 'Sprinter',
    desc: '+35% speed, agile',
    cost: 300,
    hpMult: 0.85,
    speedMult: 1.35,
    damageMult: 1.05,
    radius: 6.8,
    color: '#06b6d4',
    accent: '#a5f3fc',
  },
  {
    id: 'knight',
    name: 'Vanguard',
    desc: '+60% HP & +30% dmg',
    cost: 800,
    hpMult: 1.6,
    speedMult: 0.92,
    damageMult: 1.3,
    radius: 8.6,
    color: '#6366f1',
    accent: '#c7d2fe',
  },
];

export function defaultSave(): SaveState {
  return {
    level: 1,
    coins: 120,
    stars: 0,
    endlessBest: 0,
    muted: false,
    upgrades: {
      fireRate: 1,
      mobPower: 1,
      champCharge: 1,
    },
    unlockedCannons: ['standard'],
    selectedCannon: 'standard',
    unlockedMobs: ['soldier'],
    selectedMob: 'soldier',
  };
}

export function loadSave(): SaveState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const def = defaultSave();
    return {
      ...def,
      ...parsed,
      upgrades: {
        ...def.upgrades,
        ...(parsed.upgrades ?? {}),
      },
      unlockedCannons: parsed.unlockedCannons?.length ? parsed.unlockedCannons : def.unlockedCannons,
      unlockedMobs: parsed.unlockedMobs?.length ? parsed.unlockedMobs : def.unlockedMobs,
    };
  } catch {
    return defaultSave();
  }
}

export function persistSave(state: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function upgradeCost(level: number): number {
  return Math.round(60 * Math.pow(1.42, level - 1));
}

export function getCannonDef(id: CannonId): CannonDef {
  return CANNONS.find((c) => c.id === id) ?? CANNONS[0];
}

export function getMobUnitDef(id: MobUnitId): MobUnitDef {
  return MOB_UNITS.find((m) => m.id === id) ?? MOB_UNITS[0];
}
