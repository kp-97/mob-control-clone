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
import { getCannonDef, getMobUnitDef } from './storage';
import type {
  BoostPad,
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

const MAX_BLUE_MOBS = 380;
const MAX_RED_MOBS = 260;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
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
  private boostPads: BoostPad[] = [];
  private mobs: Mob[] = [];
  private particles: Particle[] = [];
  private floats: FloatingText[] = [];

  private nextMobId = 1;
  private cannonX = ARENA_W / 2;
  private targetCannonX = ARENA_W / 2;
  private cannonRecoil = 0;
  private isFiring = false;
  private fireCooldown = 0;
  private champCharge = 0; // 0..100

  private pointerActive = false;
  private keys = new Set<string>();

  private screenShake = 0;
  private elapsed = 0;
  private endlessScore = 0;
  private mobsDeployed = 0;
  private peakBlueMobs = 0;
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
    this.renderBackdropIdle();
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
      this.renderBackdropIdle();
    }
  }

  private clientToArenaX(clientX: number): number {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left - this.offsetX) / this.scale;
    return Math.max(LANE_LEFT + 28, Math.min(LANE_RIGHT - 28, x));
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
      // Release champion automatically on finger lift when fully charged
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
    this.boostPads = this.config.boostPads.map((b) => ({ ...b }));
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
    this.liveCoins = this.save.coins;
    this.paused = false;
    this.running = true;

    this.pushHud();
    cancelAnimationFrame(this.rafId);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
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
    this.renderBackdropIdle();
  }

  launchChampion(): void {
    if (!this.running || this.paused || this.champCharge < 100) return;
    this.champCharge = 0;
    const mobDef = getMobUnitDef(this.save.selectedMob);
    const powerMult = 1 + (this.save.upgrades.mobPower - 1) * 0.16;
    const hp = Math.round(14 * mobDef.hpMult * powerMult);

    this.mobs.push({
      id: this.nextMobId++,
      team: 'blue',
      x: this.cannonX,
      y: CANNON_Y - 28,
      vx: 0,
      vy: -130,
      hp,
      maxHp: hp,
      damage: Math.max(4, Math.round(4 * mobDef.damageMult * powerMult)),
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
    this.cannonRecoil = 14;
    this.screenShake = Math.max(this.screenShake, 7);
    sfx.champion();
    this.spawnParticles(this.cannonX, CANNON_Y - 26, '#fbbf24', 18, 160);
    this.floats.push({
      x: this.cannonX,
      y: CANNON_Y - 46,
      text: 'CHAMPION!',
      color: '#fde047',
      life: 0.9,
      maxLife: 0.9,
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
    this.render();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 28);
    this.cannonRecoil = Math.max(0, this.cannonRecoil - dt * 55);

    // Keyboard controls support
    const moveSpeed = 300;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) {
      this.targetCannonX = Math.max(LANE_LEFT + 28, this.targetCannonX - moveSpeed * dt);
    }
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) {
      this.targetCannonX = Math.min(LANE_RIGHT - 28, this.targetCannonX + moveSpeed * dt);
    }
    const keyFire = this.keys.has('Space') || this.keys.has('ArrowUp') || this.keys.has('KeyW');

    // Smooth cannon follow
    this.cannonX += (this.targetCannonX - this.cannonX) * Math.min(1, dt * 20);

    // Firing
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

    // Enemy towers spawn waves
    for (const t of this.towers) {
      if (t.hp <= 0) continue;
      t.hitFlash = Math.max(0, t.hitFlash - dt * 6);
      t.spawnTimer -= dt;
      if (t.spawnTimer <= 0) {
        // Endless mode escalates over time
        const endlessScale = this.config.endless ? 1 + this.elapsed / 38 : 1;
        t.spawnTimer = Math.max(1.15, t.spawnInterval / endlessScale);
        const count = Math.min(16, Math.round(t.waveSize * endlessScale));
        this.spawnEnemyWave(t, count);
      }
    }

    // Update mobs movement, gates, obstacles, boost pads, and tower hits
    let blueCount = 0;
    let redCount = 0;
    for (const m of this.mobs) {
      if (m.team === 'blue') blueCount++;
      else redCount++;
    }
    if (blueCount > this.peakBlueMobs) this.peakBlueMobs = blueCount;

    const spawned: Mob[] = [];
    let defeated = false;

    for (let i = 0; i < this.mobs.length; i++) {
      const m = this.mobs[i];
      if (m.hp <= 0) continue;

      m.animPhase += dt * (m.boostTimer > 0 ? 18 : 12);
      m.hitFlash = Math.max(0, m.hitFlash - dt * 8);
      m.boostTimer = Math.max(0, m.boostTimer - dt);

      const speedMult = m.boostTimer > 0 ? 1.55 : 1.0;

      if (m.team === 'blue') {
        // Aim gently toward nearest alive tower once in upper half
        let steerX = 0;
        if (m.y < 320) {
          const target = this.nearestAliveTower(m.x, m.y);
          if (target) {
            const dx = target.x - m.x;
            steerX = Math.max(-1, Math.min(1, dx / 90)) * 95;
          }
        }
        m.vx += (steerX - m.vx) * Math.min(1, dt * 6);
        m.vy = -m.speed * speedMult;
      } else {
        // Red mobs march downward and slightly spread/track cannon
        const dx = this.cannonX - m.x;
        const steerX = m.y > 460 ? Math.max(-1, Math.min(1, dx / 120)) * 55 : 0;
        m.vx += (steerX - m.vx) * Math.min(1, dt * 4);
        m.vy = m.speed * speedMult;
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      // Lane boundaries
      const minX = LANE_LEFT + m.radius;
      const maxX = LANE_RIGHT - m.radius;
      if (m.x < minX) {
        m.x = minX;
        m.vx = Math.abs(m.vx) * 0.4;
      } else if (m.x > maxX) {
        m.x = maxX;
        m.vx = -Math.abs(m.vx) * 0.4;
      }

      // Obstacle collisions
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
            m.vx = (dx >= 0 ? 1 : -1) * 70;
          } else {
            // Slide around horizontal obstacle rather than getting stuck
            m.y += dy >= 0 ? overlapY : -overlapY;
            m.vx += (dx >= 0 ? 1 : -1) * 140;
          }
        }
      }

      // Boost pads (blue mobs)
      if (m.team === 'blue') {
        for (const b of this.boostPads) {
          if (
            Math.abs(m.x - b.x) < b.width / 2 &&
            Math.abs(m.y - b.y) < b.height / 2
          ) {
            m.boostTimer = 1.1;
          }
        }
      }

      // Multiplier gates (blue mobs only)
      if (m.team === 'blue') {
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
              this.spawnParticles(m.x, m.y, '#38bdf8', 4, 90);

              for (let c = 0; c < extra; c++) {
                if (blueCount + spawned.length < MAX_BLUE_MOBS) {
                  const angle = (Math.random() - 0.5) * 1.4;
                  const clonePassed = new Set<number>(m.passedGates);
                  spawned.push({
                    ...m,
                    id: this.nextMobId++,
                    x: Math.max(minX, Math.min(maxX, m.x + (Math.random() - 0.5) * 26)),
                    y: m.y + (Math.random() - 0.5) * 14,
                    vx: Math.sin(angle) * 75,
                    passedGates: clonePassed,
                    animPhase: Math.random() * Math.PI * 2,
                  });
                  this.mobsDeployed++;
                } else {
                  // Performance cap reached: fold extra multiplier into stronger HP & damage!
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
            this.spawnParticles(m.x, m.y, '#60a5fa', 6, 110);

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
                text: 'TOWER DOWN!',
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

      // Red mob crosses danger line -> Defeat!
      if (m.team === 'red' && m.hp > 0 && m.y >= DANGER_Y) {
        defeated = true;
      }

      // Cleanup out-of-bounds
      if (m.y < -40 || m.y > ARENA_H + 40) {
        m.hp = 0;
      }
    }

    if (spawned.length > 0) {
      for (const s of spawned) this.mobs.push(s);
    }

    // Spatial hash grid for mob-vs-mob separation & combat
    this.resolveMobInteractions(dt);

    // Prune dead mobs
    this.mobs = this.mobs.filter((m) => m.hp > 0);

    // Update particles & floating text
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

    // Check win/loss
    if (defeated) {
      this.finishGame(false);
      return;
    }

    if (!this.config.endless && this.towers.every((t) => t.hp <= 0)) {
      this.finishGame(true);
      return;
    }

    // Throttle HUD DOM updates
    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.pushHud();
    }
  }

  private resolveMobInteractions(dt: number): void {
    const cellSize = 26;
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
                // Combat clash!
                const mDmg = m.damage;
                const oDmg = other.damage;
                m.hp -= oDmg;
                other.hp -= mDmg;
                m.hitFlash = 1;
                other.hitFlash = 1;
                sfx.clash();
                if (this.particles.length < 140) {
                  this.spawnParticles(
                    (m.x + other.x) * 0.5,
                    (m.y + other.y) * 0.5,
                    '#f8fafc',
                    3,
                    75
                  );
                }
              } else {
                // Soft same-team separation for satisfying swarm width
                const dist = Math.sqrt(distSq) || 0.01;
                const push = ((minDist - dist) * 0.45) * Math.min(1, dt * 18);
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
    const baseRate = 5.2 * cannon.fireRateMult * rateBonus;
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
        y: CANNON_Y - 24,
        vx: (Math.random() - 0.5) * 18,
        vy: -165 * mobDef.speedMult,
        hp,
        maxHp: hp,
        damage: Math.max(1, mobDef.damageMult * powerMult),
        speed: 158 * mobDef.speedMult,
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
      const hp = isGiant ? Math.round(8 * lvlScale) : Math.max(1, Math.round(1 * lvlScale));
      this.mobs.push({
        id: this.nextMobId++,
        team: 'red',
        x: tower.x + (Math.random() - 0.5) * (tower.width * 0.72),
        y: tower.y + tower.height / 2 + 8 + Math.random() * 14,
        vx: (Math.random() - 0.5) * 28,
        vy: isGiant ? 88 : 112,
        hp,
        maxHp: hp,
        damage: isGiant ? 3 * lvlScale : 1 * lvlScale,
        speed: isGiant ? 84 : 108 + Math.min(35, this.config.level * 1.5),
        radius: isGiant ? 13.5 : 7.5,
        isChampion: isGiant,
        passedGates: new Set<number>(),
        animPhase: Math.random() * Math.PI * 2,
        hitFlash: 0,
        boostTimer: 0,
        color: isGiant ? '#be123c' : '#ef4444',
        accent: isGiant ? '#fda4af' : '#fca5a5',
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

    const coinsEarned = this.config.endless
      ? Math.max(15, Math.round(this.endlessScore * 0.6))
      : won
      ? this.config.rewardCoins
      : Math.max(15, Math.round(this.config.rewardCoins * 0.25));

    if (won) {
      sfx.victory();
      this.spawnParticles(ARENA_W / 2, 220, '#38bdf8', 35, 220);
      this.spawnParticles(ARENA_W / 2, 220, '#fbbf24', 35, 220);
    } else {
      sfx.defeat();
    }

    this.render();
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

  private renderBackdropIdle(): void {
    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.5, '#1e293b');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  private render(): void {
    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;

    // Outer background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0b1120');
    bg.addColorStop(1, '#172554');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    ctx.translate(this.offsetX + shakeX, this.offsetY + shakeY);
    ctx.scale(this.scale, this.scale);

    // Arena lane floor
    this.drawArenaFloor(ctx);

    // Boost pads
    for (const b of this.boostPads) {
      this.drawBoostPad(ctx, b);
    }

    // Obstacles
    for (const o of this.obstacles) {
      this.drawObstacle(ctx, o);
    }

    // Gates
    for (const g of this.gates) {
      this.drawGate(ctx, g);
    }

    // Towers
    for (const t of this.towers) {
      this.drawTower(ctx, t);
    }

    // Mobs (sorted slightly by y for 2.5D overlap)
    const sortedMobs = [...this.mobs].sort((a, b) => a.y - b.y);
    for (const m of sortedMobs) {
      this.drawMob(ctx, m);
    }

    // Cannon
    this.drawCannon(ctx);

    // Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating text
    for (const f of this.floats) {
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(16 * f.scale)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawArenaFloor(ctx: CanvasRenderingContext2D): void {
    // Lane base
    const laneGrad = ctx.createLinearGradient(0, 60, 0, ARENA_H - 40);
    laneGrad.addColorStop(0, '#1e293b');
    laneGrad.addColorStop(0.5, '#26354d');
    laneGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = laneGrad;
    this.roundRect(ctx, LANE_LEFT, 54, LANE_RIGHT - LANE_LEFT, ARENA_H - 96, 18);
    ctx.fill();

    // Side rails
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    this.roundRect(ctx, LANE_LEFT, 54, LANE_RIGHT - LANE_LEFT, ARENA_H - 96, 18);
    ctx.stroke();

    // Subtle grid stripes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1.5;
    for (let y = 120; y < CANNON_Y - 20; y += 52) {
      ctx.beginPath();
      ctx.moveTo(LANE_LEFT + 8, y);
      ctx.lineTo(LANE_RIGHT - 8, y);
      ctx.stroke();
    }

    // Danger line
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(LANE_LEFT + 8, DANGER_Y);
    ctx.lineTo(LANE_RIGHT - 8, DANGER_Y);
    ctx.stroke();
    ctx.restore();

    // Cannon rail track
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    this.roundRect(ctx, LANE_LEFT + 14, CANNON_Y - 8, LANE_RIGHT - LANE_LEFT - 28, 16, 8);
    ctx.fill();
  }

  private drawBoostPad(ctx: CanvasRenderingContext2D, b: BoostPad): void {
    ctx.save();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    this.roundRect(ctx, b.x - b.width / 2, b.y - b.height / 2, b.width, b.height, 8);
    ctx.fill();
    ctx.stroke();

    // Animated chevrons
    const shift = (this.elapsed * 26) % 10;
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      const cy = b.y + i * 7 - shift * 0.4;
      ctx.beginPath();
      ctx.moveTo(b.x - 14, cy + 4);
      ctx.lineTo(b.x, cy - 4);
      ctx.lineTo(b.x + 14, cy + 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
    this.roundRect(ctx, o.x - o.width / 2, o.y - o.height / 2 + 5, o.width, o.height, 8);
    ctx.fill();

    // Metallic block
    const grad = ctx.createLinearGradient(0, o.y - o.height / 2, 0, o.y + o.height / 2);
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(1, '#475569');
    ctx.fillStyle = grad;
    this.roundRect(ctx, o.x - o.width / 2, o.y - o.height / 2, o.width, o.height, 8);
    ctx.fill();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    this.roundRect(ctx, o.x - o.width / 2, o.y - o.height / 2, o.width, o.height, 8);
    ctx.stroke();
    ctx.restore();
  }

  private drawGate(ctx: CanvasRenderingContext2D, g: Gate): void {
    ctx.save();
    const isHazard = g.op === 'sub';
    const scaleBoost = 1 + g.pulse * 0.08;
    ctx.translate(g.x, g.y);
    ctx.scale(scaleBoost, scaleBoost);

    const w = g.width;
    const h = g.height;

    // Glass fill
    ctx.fillStyle = isHazard
      ? 'rgba(239, 68, 68, 0.34)'
      : g.op === 'mul'
      ? 'rgba(56, 189, 248, 0.34)'
      : 'rgba(59, 130, 246, 0.34)';
    this.roundRect(ctx, -w / 2, -h / 2, w, h, 9);
    ctx.fill();

    // Glowing frame
    ctx.strokeStyle = isHazard ? '#f87171' : g.op === 'mul' ? '#38bdf8' : '#60a5fa';
    ctx.lineWidth = 3;
    this.roundRect(ctx, -w / 2, -h / 2, w, h, 9);
    ctx.stroke();

    // Side posts
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-w / 2 - 4, -h / 2 - 3, 7, h + 6);
    ctx.fillRect(w / 2 - 3, -h / 2 - 3, 7, h + 6);

    // Label
    const label = g.op === 'mul' ? `×${g.value}` : g.op === 'add' ? `+${g.value}` : `-${g.value}`;
    ctx.font = '900 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 0, 1);

    ctx.restore();
  }

  private drawTower(ctx: CanvasRenderingContext2D, t: Tower): void {
    ctx.save();
    const x = t.x - t.width / 2;
    const y = t.y - t.height / 2;

    if (t.hp <= 0) {
      // Rubble
      ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
      this.roundRect(ctx, x + 8, y + 14, t.width - 16, t.height - 20, 12);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
    this.roundRect(ctx, x, y + 8, t.width, t.height, 14);
    ctx.fill();

    // Main fortress body
    const bodyGrad = ctx.createLinearGradient(0, y, 0, y + t.height);
    if (t.hitFlash > 0.2) {
      bodyGrad.addColorStop(0, '#fca5a5');
      bodyGrad.addColorStop(1, '#ef4444');
    } else {
      bodyGrad.addColorStop(0, '#dc2626');
      bodyGrad.addColorStop(1, '#7f1d1d');
    }
    ctx.fillStyle = bodyGrad;
    this.roundRect(ctx, x, y, t.width, t.height, 14);
    ctx.fill();

    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, x, y, t.width, t.height, 14);
    ctx.stroke();

    // Battlements
    ctx.fillStyle = '#991b1b';
    const crenels = 4;
    const cw = t.width / (crenels * 2 - 1);
    for (let i = 0; i < crenels; i++) {
      ctx.fillRect(x + i * cw * 2, y - 6, cw, 10);
    }

    // Gate arch
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(t.x, y + t.height - 2, 16, Math.PI, 0);
    ctx.fill();

    // HP number badge
    ctx.font = '900 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(this.config.endless ? '∞' : `${t.hp}`, t.x, t.y - 2);

    // Mini HP bar
    if (!this.config.endless) {
      const bw = t.width - 20;
      const bh = 6;
      const bx = t.x - bw / 2;
      const by = y + 10;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
      this.roundRect(ctx, bx, by, bw, bh, 3);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      this.roundRect(ctx, bx, by, bw * Math.max(0, t.hp / t.maxHp), bh, 3);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawMob(ctx: CanvasRenderingContext2D, m: Mob): void {
    const bob = Math.sin(m.animPhase) * 1.8;
    const r = m.radius;

    // Ground shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
    ctx.beginPath();
    ctx.ellipse(m.x, m.y + r * 0.72, r * 0.85, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = m.hitFlash > 0.2 ? '#ffffff' : m.color;
    ctx.beginPath();
    ctx.arc(m.x, m.y + bob, r, 0, Math.PI * 2);
    ctx.fill();

    // Highlight / helmet
    ctx.fillStyle = m.accent;
    ctx.beginPath();
    ctx.arc(m.x - r * 0.24, m.y + bob - r * 0.28, r * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Champion crown/ring & HP tag
    if (m.isChampion) {
      ctx.strokeStyle = m.team === 'blue' ? '#fef08a' : '#fecdd3';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(m.x, m.y + bob, r + 2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '800 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(`${Math.ceil(m.hp)}`, m.x, m.y + bob + 1);
    }
  }

  private drawCannon(ctx: CanvasRenderingContext2D): void {
    const cannon = getCannonDef(this.save.selectedCannon);
    const x = this.cannonX;
    const y = CANNON_Y + this.cannonRecoil * 0.6;

    ctx.save();
    ctx.translate(x, y);

    // Charged Champion aura
    if (this.champCharge >= 100) {
      const pulse = 0.6 + Math.sin(this.elapsed * 10) * 0.25;
      ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wheels / base shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    this.roundRect(ctx, -28, -4, 56, 26, 10);
    ctx.fill();

    // Barrel(s)
    ctx.fillStyle = '#cbd5e1';
    if (cannon.projectiles === 2) {
      this.roundRect(ctx, -18, -36, 13, 30, 5);
      ctx.fill();
      this.roundRect(ctx, 5, -36, 13, 30, 5);
      ctx.fill();
    } else {
      this.roundRect(ctx, -11, -38, 22, 32, 6);
      ctx.fill();
    }

    // Cannon body
    ctx.fillStyle = cannon.color;
    this.roundRect(ctx, -24, -14, 48, 30, 12);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, -24, -14, 48, 30, 12);
    ctx.stroke();

    // Center core
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 1, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
