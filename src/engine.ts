import { sfx } from './audio';
import {
  ARENA_H,
  ARENA_W,
  buildLevel,
  CANNON_Y,
  DANGER_Y,
  LANE_LEFT,
  LANE_RIGHT,
} from './levels';
import { DesertRenderer, unprojectX } from './renderer';
import { getCannonDef, getMobUnitDef } from './storage';
import type {
  BoostPad,
  Crate,
  DesertProp,
  FloatingText,
  GameResult,
  Gate,
  LevelConfig,
  Mob,
  Obstacle,
  Particle,
  SaveState,
  Tower,
} from './types';

export interface HudSnapshot {
  level: number;
  stageLabel: string;
  towerPct: number;
  coins: number;
  champPct: number;
  champReady: boolean;
}

const MAX_BLUE_MOBS = 420;
const MAX_RED_MOBS = 320;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new DesertRenderer();
  private save: SaveState;
  private onHud: (hud: HudSnapshot) => void;
  private onResult: (res: GameResult) => void;

  private running = false;
  private paused = false;
  private rafId = 0;
  private lastTime = 0;

  private config!: LevelConfig;
  private towers: Tower[] = [];
  private gates: Gate[] = [];
  private obstacles: Obstacle[] = [];
  private crates: Crate[] = [];
  private boostPads: BoostPad[] = [];
  private props: DesertProp[] = [];
  private mobs: Mob[] = [];
  private particles: Particle[] = [];
  private floats: FloatingText[] = [];

  private nextMobId = 1;
  private cannonX = ARENA_W / 2;
  private targetCannonX = ARENA_W / 2;
  private cannonRecoil = 0;
  private isFiring = false;
  private fireCooldown = 0;
  private champCharge = 0;

  private pointerActive = false;
  private keys = new Set<string>();

  private screenShake = 0;
  private elapsed = 0;
  private endlessScore = 0;
  private mobsDeployed = 0;
  private peakBlueMobs = 0;
  private bonusCrateCoins = 0;
  private liveCoins = 0;
  private hudTimer = 0;

  // Rendering transform
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;

  constructor(
    canvas: HTMLCanvasElement,
    save: SaveState,
    onHud: (hud: HudSnapshot) => void,
    onResult: (res: GameResult) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.save = save;
    this.onHud = onHud;
    this.onResult = onResult;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindInput();
    this.renderer.renderIdle(this.ctx, window.innerWidth, window.innerHeight);
  }

  setSave(save: SaveState): void {
    this.save = save;
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    this.scale = Math.min(w / ARENA_W, h / ARENA_H);
    this.offsetX = (w - ARENA_W * this.scale) / 2;
    this.offsetY = (h - ARENA_H * this.scale) / 2;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!this.running) {
      this.renderer.renderIdle(this.ctx, w, h);
    }
  }

  private clientToArenaX(clientX: number): number {
    const rect = this.canvas.getBoundingClientRect();
    const sx = (clientX - rect.left - this.offsetX) / this.scale;
    const wx = unprojectX(sx, CANNON_Y);
    return Math.max(LANE_LEFT + 26, Math.min(LANE_RIGHT - 26, wx));
  }

  private bindInput(): void {
    const onDown = (e: PointerEvent) => {
      if (!this.running || this.paused) return;
      this.pointerActive = true;
      this.isFiring = true;
      this.targetCannonX = this.clientToArenaX(e.clientX);
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!this.pointerActive || !this.running || this.paused) return;
      this.targetCannonX = this.clientToArenaX(e.clientX);
    };

    const onUp = () => {
      if (!this.pointerActive) return;
      this.pointerActive = false;
      this.isFiring = false;
      if (this.running && !this.paused && this.champCharge >= 100) {
        this.launchChampion();
      }
    };

    this.canvas.addEventListener('pointerdown', onDown);
    this.canvas.addEventListener('pointermove', onMove);
    this.canvas.addEventListener('pointerup', onUp);
    this.canvas.addEventListener('pointercancel', onUp);

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (this.running && !this.paused && this.champCharge >= 100) {
          this.launchChampion();
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  startLevel(levelNum: number, endless = false): void {
    this.config = buildLevel(levelNum, endless);
    this.towers = this.config.towers.map((t) => ({ ...t, hitFlash: 0 }));
    this.gates = this.config.gates.map((g) => ({ ...g, pulse: 0 }));
    this.obstacles = this.config.obstacles.map((o) => ({ ...o }));
    this.crates = this.config.crates.map((c) => ({ ...c, hitFlash: 0 }));
    this.boostPads = this.config.boostPads.map((b) => ({ ...b }));
    this.props = this.config.props;
    this.mobs = [];
    this.particles = [];
    this.floats = [];

    this.cannonX = ARENA_W / 2;
    this.targetCannonX = ARENA_W / 2;
    this.cannonRecoil = 0;
    this.isFiring = false;
    this.pointerActive = false;
    this.fireCooldown = 0;
    this.champCharge = 0;
    this.screenShake = 0;
    this.elapsed = 0;
    this.endlessScore = 0;
    this.mobsDeployed = 0;
    this.peakBlueMobs = 0;
    this.bonusCrateCoins = 0;
    this.liveCoins = this.save.coins;
    this.paused = false;
    this.running = true;

    // Populate initial dense red clusters & top boss
    this.spawnInitialRedClusters();

    this.pushHud();
    cancelAnimationFrame(this.rafId);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private spawnInitialRedClusters(): void {
    const lvlScale = this.config.endless ? 1 : 1 + (this.config.level - 1) * 0.1;
    for (const cluster of this.config.initialRedClusters) {
      for (let i = 0; i < cluster.count; i++) {
        this.mobs.push({
          id: this.nextMobId++,
          team: 'red',
          x: cluster.x + (Math.random() - 0.5) * cluster.w,
          y: cluster.y + (Math.random() - 0.5) * cluster.h,
          vx: 0,
          vy: 28,
          hp: Math.max(1, Math.round(1 * lvlScale)),
          maxHp: Math.max(1, Math.round(1 * lvlScale)),
          damage: 1 * lvlScale,
          speed: 52 + Math.random() * 14,
          radius: 7.4,
          isChampion: false,
          passedGates: new Set<number>(),
          animPhase: Math.random() * Math.PI * 2,
          hitFlash: 0,
          boostTimer: 0,
          color: '#ef4444',
          accent: '#fca5a5',
        });
      }

      if (cluster.bossHp) {
        this.mobs.push({
          id: this.nextMobId++,
          team: 'red',
          x: cluster.x,
          y: cluster.y - 10,
          vx: 0,
          vy: 22,
          hp: cluster.bossHp,
          maxHp: cluster.bossHp,
          damage: 3.5 * lvlScale,
          speed: 38,
          radius: 17,
          isChampion: true,
          isBoss: true,
          passedGates: new Set<number>(),
          animPhase: 0,
          hitFlash: 0,
          boostTimer: 0,
          color: '#facc15',
          accent: '#fef08a',
        });
      }
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && this.running) {
      this.lastTime = performance.now();
    }
  }

  stop(): void {
    this.running = false;
    this.paused = false;
    cancelAnimationFrame(this.rafId);
    this.renderer.renderIdle(this.ctx, window.innerWidth, window.innerHeight);
  }

  launchChampion(spawnX?: number, spawnY?: number, free = false): void {
    if (!this.running || this.paused) return;
    if (!free && this.champCharge < 100) return;
    if (!free) this.champCharge = 0;

    const mobDef = getMobUnitDef(this.save.selectedMob);
    const powerMult = 1 + (this.save.upgrades.mobPower - 1) * 0.16;
    const hp = Math.round(16 * mobDef.hpMult * powerMult);
    const cx = spawnX ?? this.cannonX;
    const cy = spawnY ?? CANNON_Y - 28;

    this.mobs.push({
      id: this.nextMobId++,
      team: 'blue',
      x: cx,
      y: cy,
      vx: 0,
      vy: -128,
      hp,
      maxHp: hp,
      damage: Math.max(4, Math.round(4.5 * mobDef.damageMult * powerMult)),
      speed: 112 * mobDef.speedMult,
      radius: 15.5,
      isChampion: true,
      passedGates: new Set<number>(),
      animPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      boostTimer: 0,
      color: '#f59e0b',
      accent: '#fef08a',
    });

    this.mobsDeployed++;
    if (!free) this.cannonRecoil = 14;
    this.screenShake = Math.max(this.screenShake, 7);
    sfx.champion();
    this.spawnParticles(cx, cy, '#fbbf24', 18, 160);
    this.floats.push({
      x: cx,
      y: cy - 22,
      text: 'CHAMPION!',
      color: '#fde047',
      life: 0.95,
      maxLife: 0.95,
      scale: 1.25,
    });
    this.pushHud();
  }

  private loop(now: number): void {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused) {
      this.update(dt);
    }
    this.renderer.render(
      this.ctx,
      window.innerWidth,
      window.innerHeight,
      this.scale,
      this.offsetX,
      this.offsetY,
      {
        elapsed: this.elapsed,
        screenShake: this.screenShake,
        cannonX: this.cannonX,
        cannonRecoil: this.cannonRecoil,
        cannonId: this.save.selectedCannon,
        champCharge: this.champCharge,
        endless: this.config.endless,
        towers: this.towers,
        gates: this.gates,
        obstacles: this.obstacles,
        crates: this.crates,
        boostPads: this.boostPads,
        props: this.props,
        mobs: this.mobs,
        particles: this.particles,
        floats: this.floats,
      }
    );
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 28);
    this.cannonRecoil = Math.max(0, this.cannonRecoil - dt * 55);

    const moveSpeed = 300;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) {
      this.targetCannonX = Math.max(LANE_LEFT + 26, this.targetCannonX - moveSpeed * dt);
    }
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) {
      this.targetCannonX = Math.min(LANE_RIGHT - 26, this.targetCannonX + moveSpeed * dt);
    }
    const keyFire =
      this.keys.has('Space') || this.keys.has('ArrowUp') || this.keys.has('KeyW');

    this.cannonX += (this.targetCannonX - this.cannonX) * Math.min(1, dt * 20);

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if ((this.isFiring || keyFire) && this.fireCooldown <= 0) {
      this.fireCannon();
    }

    // Move gates
    for (const g of this.gates) {
      g.pulse = Math.max(0, g.pulse - dt * 4);
      if (g.moveSpeed && g.moveMinX !== undefined && g.moveMaxX !== undefined) {
        const dir = g.moveDir ?? 1;
        g.x += g.moveSpeed * dir * dt;
        if (g.x >= g.moveMaxX) {
          g.x = g.moveMaxX;
          g.moveDir = -1;
        } else if (g.x <= g.moveMinX) {
          g.x = g.moveMinX;
          g.moveDir = 1;
        }
      }
    }

    // Move obstacles
    for (const o of this.obstacles) {
      if (o.moveSpeed && o.moveMinX !== undefined && o.moveMaxX !== undefined) {
        const dir = o.moveDir ?? 1;
        o.x += o.moveSpeed * dir * dt;
        if (o.x >= o.moveMaxX) {
          o.x = o.moveMaxX;
          o.moveDir = -1;
        } else if (o.x <= o.moveMinX) {
          o.x = o.moveMinX;
          o.moveDir = 1;
        }
      }
    }

    for (const c of this.crates) {
      c.hitFlash = Math.max(0, c.hitFlash - dt * 6);
    }

    // Towers spawn enemy waves
    for (const t of this.towers) {
      if (t.hp <= 0) continue;
      t.hitFlash = Math.max(0, t.hitFlash - dt * 6);
      t.spawnTimer -= dt;
      if (t.spawnTimer <= 0) {
        const endlessScale = this.config.endless ? 1 + this.elapsed / 38 : 1;
        t.spawnTimer = Math.max(1.2, t.spawnInterval / endlessScale);
        const count = Math.min(16, Math.round(t.waveSize * endlessScale));
        this.spawnEnemyWave(t, count);
      }
    }

    let blueCount = 0;
    for (const m of this.mobs) {
      if (m.team === 'blue') blueCount++;
    }
    if (blueCount > this.peakBlueMobs) this.peakBlueMobs = blueCount;

    const spawned: Mob[] = [];
    let defeated = false;

    for (let i = 0; i < this.mobs.length; i++) {
      const m = this.mobs[i];
      if (m.hp <= 0) continue;

      m.animPhase += dt * (m.boostTimer > 0 ? 18 : 13);
      m.hitFlash = Math.max(0, m.hitFlash - dt * 8);
      m.boostTimer = Math.max(0, m.boostTimer - dt);

      const speedMult = m.boostTimer > 0 ? 1.55 : 1.0;

      if (m.team === 'blue') {
        let steerX = 0;
        if (m.y < 240) {
          const target = this.nearestAliveTower(m.x, m.y);
          if (target) {
            const dx = target.x - m.x;
            steerX = Math.max(-1, Math.min(1, dx / 85)) * 105;
          }
        }
        m.vx += (steerX - m.vx) * Math.min(1, dt * 6);
        m.vy = -m.speed * speedMult;
      } else {
        const dx = this.cannonX - m.x;
        const steerX = m.y > 460 ? Math.max(-1, Math.min(1, dx / 120)) * 55 : 0;
        m.vx += (steerX - m.vx) * Math.min(1, dt * 4);
        m.vy = m.speed * speedMult;
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      // Lane boundaries
      const minX = LANE_LEFT + m.radius + 2;
      const maxX = LANE_RIGHT - m.radius - 2;
      if (m.x < minX) {
        m.x = minX;
        m.vx = Math.abs(m.vx) * 0.4;
      } else if (m.x > maxX) {
        m.x = maxX;
        m.vx = -Math.abs(m.vx) * 0.4;
      }

      // Obstacle collisions (fences & barrier blocks)
      for (const o of this.obstacles) {
        const halfW = o.width / 2 + m.radius;
        const halfH = o.height / 2 + m.radius;
        const dx = m.x - o.x;
        const dy = m.y - o.y;
        if (Math.abs(dx) < halfW && Math.abs(dy) < halfH) {
          const overlapX = halfW - Math.abs(dx);
          const overlapY = halfH - Math.abs(dy);
          if (overlapX < overlapY) {
            m.x += dx >= 0 ? overlapX : -overlapX;
            m.vx = (dx >= 0 ? 1 : -1) * 55;
          } else {
            m.y += dy >= 0 ? overlapY : -overlapY;
            m.vx += (dx >= 0 ? 1 : -1) * 125;
          }
        }
      }

      // Breakable Crates / Pedestals (blue mobs smash them!)
      if (m.team === 'blue' && m.hp > 0) {
        for (const c of this.crates) {
          if (c.hp <= 0) continue;
          if (
            Math.abs(m.x - c.x) <= c.width / 2 + m.radius &&
            Math.abs(m.y - c.y) <= c.height / 2 + m.radius
          ) {
            const dmg = Math.max(1, Math.round(m.damage));
            c.hp = Math.max(0, c.hp - dmg);
            c.hitFlash = 1;
            m.hp -= 1;
            sfx.towerHit();
            this.spawnParticles(m.x, m.y, '#fbbf24', 4, 85);

            if (c.hp <= 0) {
              this.bonusCrateCoins += c.rewardCoins;
              this.liveCoins += c.rewardCoins;
              this.screenShake = Math.max(this.screenShake, 8);
              this.spawnParticles(c.x, c.y, '#fde047', 24, 180);
              this.floats.push({
                x: c.x,
                y: c.y - 12,
                text: `+${c.rewardCoins} COINS!`,
                color: '#fde047',
                life: 1.0,
                maxLife: 1.0,
                scale: 1.15,
              });

              // Spawn bonus blue mob burst
              const mobDef = getMobUnitDef(this.save.selectedMob);
              const powerMult = 1 + (this.save.upgrades.mobPower - 1) * 0.16;
              for (let k = 0; k < c.rewardMobs; k++) {
                if (blueCount + spawned.length >= MAX_BLUE_MOBS) break;
                const hp = Math.max(1, Math.round(1 * mobDef.hpMult * powerMult));
                spawned.push({
                  id: this.nextMobId++,
                  team: 'blue',
                  x: c.x + (Math.random() - 0.5) * 32,
                  y: c.y + (Math.random() - 0.5) * 20,
                  vx: (Math.random() - 0.5) * 80,
                  vy: -160 * mobDef.speedMult,
                  hp,
                  maxHp: hp,
                  damage: Math.max(1, mobDef.damageMult * powerMult),
                  speed: 158 * mobDef.speedMult,
                  radius: mobDef.radius,
                  isChampion: false,
                  passedGates: new Set<number>(),
                  animPhase: Math.random() * Math.PI * 2,
                  hitFlash: 0,
                  boostTimer: 0.4,
                  color: mobDef.color,
                  accent: mobDef.accent,
                });
                this.mobsDeployed++;
              }

              if (c.spawnsChampion) {
                this.launchChampion(c.x, c.y, true);
              }
            }
            break;
          }
        }
      }

      // Boost pads
      if (m.team === 'blue' && m.hp > 0) {
        for (const b of this.boostPads) {
          if (
            Math.abs(m.x - b.x) < b.width / 2 &&
            Math.abs(m.y - b.y) < b.height / 2
          ) {
            m.boostTimer = 1.1;
          }
        }
      }

      // Multiplier Gates
      if (m.team === 'blue' && m.hp > 0) {
        for (const g of this.gates) {
          if (m.passedGates.has(g.id)) continue;
          if (
            Math.abs(m.x - g.x) <= g.width / 2 &&
            Math.abs(m.y - g.y) <= g.height / 2 + m.radius
          ) {
            m.passedGates.add(g.id);
            g.pulse = 1;

            if (g.op === 'sub') {
              m.hp -= g.value;
              sfx.gateMultiply(false);
              this.spawnParticles(m.x, m.y, '#ef4444', 5, 80);
            } else {
              const extra = g.op === 'mul' ? g.value - 1 : g.value;
              sfx.gateMultiply(true);
              this.spawnParticles(
                m.x,
                m.y,
                g.style === 'purple' ? '#e879f9' : g.style === 'gold' ? '#facc15' : '#38bdf8',
                4,
                90
              );

              for (let c = 0; c < extra; c++) {
                if (blueCount + spawned.length < MAX_BLUE_MOBS) {
                  const angle = (Math.random() - 0.5) * 1.45;
                  const clonePassed = new Set<number>(m.passedGates);
                  spawned.push({
                    ...m,
                    id: this.nextMobId++,
                    x: Math.max(minX, Math.min(maxX, m.x + (Math.random() - 0.5) * 28)),
                    y: m.y + (Math.random() - 0.5) * 14,
                    vx: Math.sin(angle) * 75,
                    passedGates: clonePassed,
                    animPhase: Math.random() * Math.PI * 2,
                  });
                  this.mobsDeployed++;
                } else {
                  m.hp += Math.max(1, Math.round(m.maxHp * 0.5));
                  m.maxHp = Math.max(m.maxHp, m.hp);
                  m.damage += 0.5;
                }
              }
            }
          }
        }
      }

      // Blue mob vs enemy towers
      if (m.team === 'blue' && m.hp > 0) {
        for (const t of this.towers) {
          if (t.hp <= 0) continue;
          if (
            Math.abs(m.x - t.x) <= t.width / 2 + m.radius &&
            Math.abs(m.y - t.y) <= t.height / 2 + m.radius
          ) {
            const dmg = Math.max(1, Math.round(m.damage));
            t.hp = Math.max(0, t.hp - dmg);
            t.hitFlash = 1;
            m.hp = 0;
            sfx.towerHit();
            this.spawnParticles(m.x, m.y, '#38bdf8', 6, 110);

            if (this.config.endless) {
              this.endlessScore += dmg;
              if (this.endlessScore % 4 === 0) this.liveCoins += 1;
            }

            if (t.hp <= 0) {
              this.screenShake = 11;
              this.spawnParticles(t.x, t.y, '#f97316', 34, 210);
              this.spawnParticles(t.x, t.y, '#fde047', 22, 180);
              this.floats.push({
                x: t.x,
                y: t.y,
                text: 'BASE CRUSHED!',
                color: '#fde047',
                life: 1.1,
                maxLife: 1.1,
                scale: 1.3,
              });
            }
            break;
          }
        }
      }

      if (m.team === 'red' && m.hp > 0 && m.y >= DANGER_Y) {
        defeated = true;
      }

      if (m.y < -40 || m.y > ARENA_H + 40) {
        m.hp = 0;
      }
    }

    if (spawned.length > 0) {
      for (const s of spawned) this.mobs.push(s);
    }

    this.resolveMobInteractions(dt);
    this.mobs = this.mobs.filter((m) => m.hp > 0);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.y -= 36 * dt;
      f.life -= dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }

    if (defeated) {
      this.finishGame(false);
      return;
    }

    if (!this.config.endless && this.towers.every((t) => t.hp <= 0)) {
      this.finishGame(true);
      return;
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.pushHud();
    }
  }

  private resolveMobInteractions(dt: number): void {
    const cellSize = 24;
    const grid = new Map<number, Mob[]>();
    const keyOf = (cx: number, cy: number) => (cx + 100) * 1000 + (cy + 100);

    for (const m of this.mobs) {
      if (m.hp <= 0) continue;
      const cx = Math.floor(m.x / cellSize);
      const cy = Math.floor(m.y / cellSize);
      const k = keyOf(cx, cy);
      let bucket = grid.get(k);
      if (!bucket) {
        bucket = [];
        grid.set(k, bucket);
      }
      bucket.push(m);
    }

    for (const m of this.mobs) {
      if (m.hp <= 0) continue;
      const cx = Math.floor(m.x / cellSize);
      const cy = Math.floor(m.y / cellSize);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const bucket = grid.get(keyOf(cx + ox, cy + oy));
          if (!bucket) continue;

          for (const other of bucket) {
            if (other.id <= m.id || other.hp <= 0 || m.hp <= 0) continue;
            const dx = other.x - m.x;
            const dy = other.y - m.y;
            const minDist = m.radius + other.radius;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist) {
              if (m.team !== other.team) {
                const mDmg = m.damage;
                const oDmg = other.damage;
                m.hp -= oDmg;
                other.hp -= mDmg;
                m.hitFlash = 1;
                other.hitFlash = 1;
                sfx.clash();
                if (this.particles.length < 150) {
                  this.spawnParticles(
                    (m.x + other.x) * 0.5,
                    (m.y + other.y) * 0.5,
                    '#ffffff',
                    3,
                    75
                  );
                }
              } else {
                const dist = Math.sqrt(distSq) || 0.01;
                const push = (minDist - dist) * 0.45 * Math.min(1, dt * 18);
                const nx = dx / dist;
                const ny = dy / dist;
                m.x -= nx * push;
                m.y -= ny * push * 0.35;
                other.x += nx * push;
                other.y += ny * push * 0.35;
              }
            }
          }
        }
      }
    }
  }

  private fireCannon(): void {
    const cannon = getCannonDef(this.save.selectedCannon);
    const mobDef = getMobUnitDef(this.save.selectedMob);

    const rateBonus = 1 + (this.save.upgrades.fireRate - 1) * 0.14;
    const baseRate = 5.8 * cannon.fireRateMult * rateBonus;
    this.fireCooldown = 1 / baseRate;

    const powerMult = 1 + (this.save.upgrades.mobPower - 1) * 0.16;
    const champBonus = 1 + (this.save.upgrades.champCharge - 1) * 0.15;

    let blueCount = 0;
    for (const m of this.mobs) if (m.team === 'blue') blueCount++;

    for (let i = 0; i < cannon.projectiles; i++) {
      if (blueCount >= MAX_BLUE_MOBS) break;
      const offset =
        cannon.projectiles === 1
          ? (Math.random() - 0.5) * cannon.spread
          : (i === 0 ? -0.5 : 0.5) * cannon.spread;

      const hp = Math.max(1, Math.round(1 * mobDef.hpMult * powerMult));
      this.mobs.push({
        id: this.nextMobId++,
        team: 'blue',
        x: Math.max(LANE_LEFT + 12, Math.min(LANE_RIGHT - 12, this.cannonX + offset)),
        y: CANNON_Y - 26,
        vx: (Math.random() - 0.5) * 20,
        vy: -165 * mobDef.speedMult,
        hp,
        maxHp: hp,
        damage: Math.max(1, mobDef.damageMult * powerMult),
        speed: 162 * mobDef.speedMult,
        radius: mobDef.radius,
        isChampion: false,
        passedGates: new Set<number>(),
        animPhase: Math.random() * Math.PI * 2,
        hitFlash: 0,
        boostTimer: 0,
        color: mobDef.color,
        accent: mobDef.accent,
      });
      blueCount++;
      this.mobsDeployed++;
    }

    this.cannonRecoil = 7;
    this.champCharge = Math.min(
      100,
      this.champCharge + 3.4 * cannon.champGainMult * champBonus
    );
    sfx.shoot();
  }

  private spawnEnemyWave(tower: Tower, count: number): void {
    let redCount = 0;
    for (const m of this.mobs) if (m.team === 'red') redCount++;

    const lvlScale = this.config.endless
      ? 1 + this.elapsed / 45
      : 1 + (this.config.level - 1) * 0.11;

    for (let i = 0; i < count; i++) {
      if (redCount >= MAX_RED_MOBS) break;
      const isGiant = Math.random() < tower.giantChance;
      const hp = isGiant ? Math.round(9 * lvlScale) : Math.max(1, Math.round(1 * lvlScale));
      this.mobs.push({
        id: this.nextMobId++,
        team: 'red',
        x: tower.x + (Math.random() - 0.5) * (tower.width * 0.72),
        y: tower.y + tower.height / 2 + 8 + Math.random() * 14,
        vx: (Math.random() - 0.5) * 28,
        vy: isGiant ? 74 : 98,
        hp,
        maxHp: hp,
        damage: isGiant ? 3 * lvlScale : 1 * lvlScale,
        speed: isGiant ? 72 : 96 + Math.min(35, this.config.level * 1.4),
        radius: isGiant ? 14 : 7.4,
        isChampion: isGiant,
        isBoss: isGiant,
        passedGates: new Set<number>(),
        animPhase: Math.random() * Math.PI * 2,
        hitFlash: 0,
        boostTimer: 0,
        color: isGiant ? '#facc15' : '#ef4444',
        accent: isGiant ? '#fef08a' : '#fca5a5',
      });
      redCount++;
    }
  }

  private nearestAliveTower(x: number, y: number): Tower | null {
    let best: Tower | null = null;
    let bestDist = Infinity;
    for (const t of this.towers) {
      if (t.hp <= 0) continue;
      const d = (t.x - x) ** 2 + (t.y - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  private spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    speed: number
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.28 + Math.random() * 0.24,
        maxLife: 0.52,
        size: 2.5 + Math.random() * 3.5,
        color,
      });
    }
  }

  private finishGame(won: boolean): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);

    const baseCoins = this.config.endless
      ? Math.max(15, Math.round(this.endlessScore * 0.6))
      : won
      ? this.config.rewardCoins
      : Math.max(15, Math.round(this.config.rewardCoins * 0.25));
    const coinsEarned = baseCoins + this.bonusCrateCoins;

    if (won) {
      sfx.victory();
      this.spawnParticles(ARENA_W / 2, 220, '#38bdf8', 35, 220);
      this.spawnParticles(ARENA_W / 2, 220, '#fbbf24', 35, 220);
    } else {
      sfx.defeat();
    }

    this.onResult({
      won,
      endless: this.config.endless,
      level: this.config.level,
      coinsEarned,
      mobsDeployed: this.mobsDeployed,
      peakMobs: this.peakBlueMobs,
      score: this.endlessScore,
    });
  }

  private pushHud(): void {
    const totalMax = this.towers.reduce((acc, t) => acc + t.maxHp, 0) || 1;
    const totalHp = this.towers.reduce((acc, t) => acc + Math.max(0, t.hp), 0);
    const towerPct = this.config.endless
      ? 100
      : Math.max(0, Math.min(100, (totalHp / totalMax) * 100));

    this.onHud({
      level: this.config.level,
      stageLabel: this.config.endless
        ? `SCORE ${this.endlessScore}`
        : `${this.config.name} • ${totalHp} HP`,
      towerPct,
      coins: this.liveCoins,
      champPct: Math.floor(this.champCharge),
      champReady: this.champCharge >= 100,
    });
  }
}
