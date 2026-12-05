import { ARENA_H, ARENA_W, CANNON_Y, DANGER_Y, LANE_LEFT, LANE_RIGHT } from './levels';
import { getCannonDef } from './storage';
import type {
  BoostPad,
  CannonId,
  Crate,
  DesertProp,
  FloatingText,
  Gate,
  Mob,
  Obstacle,
  Particle,
  Tower,
} from './types';

export interface ProjectedPoint {
  x: number;
  y: number;
  s: number;
}

/**
 * 2.5D Perspective projection: road narrows slightly toward the top
 * and widens toward the bottom cannon, matching the Mob Control camera angle.
 */
export function project(wx: number, wy: number): ProjectedPoint {
  const t = Math.max(-0.1, Math.min(1.15, wy / ARENA_H));
  const s = 0.72 + t * 0.42;
  const x = ARENA_W * 0.5 + (wx - ARENA_W * 0.5) * s;
  return { x, y: wy, s };
}

/**
 * Inverse X projection for accurate touch/drag aiming at CANNON_Y.
 */
export function unprojectX(sx: number, wy: number): number {
  const t = Math.max(0, Math.min(1.1, wy / ARENA_H));
  const s = 0.72 + t * 0.42;
  return ARENA_W * 0.5 + (sx - ARENA_W * 0.5) / s;
}

interface RenderState {
  elapsed: number;
  screenShake: number;
  cannonX: number;
  cannonRecoil: number;
  cannonId: CannonId;
  champCharge: number;
  endless: boolean;
  towers: Tower[];
  gates: Gate[];
  obstacles: Obstacle[];
  crates: Crate[];
  boostPads: BoostPad[];
  props: DesertProp[];
  mobs: Mob[];
  particles: Particle[];
  floats: FloatingText[];
}

export class DesertRenderer {
  private blueSprite: HTMLCanvasElement;
  private redSprite: HTMLCanvasElement;
  private champBlueSprite: HTMLCanvasElement;
  private bossRedSprite: HTMLCanvasElement;

  constructor() {
    this.blueSprite = this.makeMobSprite('#0ea5e9', '#0284c7', '#7dd3fc', '#0369a1');
    this.redSprite = this.makeMobSprite('#ef4444', '#dc2626', '#fca5a5', '#991b1b');
    this.champBlueSprite = this.makeBossSprite('#facc15', '#d97706', '#fef08a', '#0284c7');
    this.bossRedSprite = this.makeBossSprite('#facc15', '#ca8a04', '#fef9c3', '#dc2626');
  }

  private makeMobSprite(
    headColor: string,
    bodyColor: string,
    highlight: string,
    dark: string
  ): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 56;
    const ctx = c.getContext('2d')!;
    const cx = 24;

    // Ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx, 48, 12, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Feet
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(cx - 5, 45, 4, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 5, 45, 4, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torso (3D pill)
    const bodyGrad = ctx.createRadialGradient(cx - 4, 28, 2, cx, 33, 14);
    bodyGrad.addColorStop(0, headColor);
    bodyGrad.addColorStop(0.65, bodyColor);
    bodyGrad.addColorStop(1, dark);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 10, 23, 20, 20, 8);
    ctx.fill();

    // Arms
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(cx - 12, 31, 4, 7, 0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 12, 31, 4, 7, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Head (3D glossy sphere)
    const headGrad = ctx.createRadialGradient(cx - 4, 12, 2, cx, 16, 12);
    headGrad.addColorStop(0, highlight);
    headGrad.addColorStop(0.45, headColor);
    headGrad.addColorStop(1, dark);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(cx, 16, 11.5, 0, Math.PI * 2);
    ctx.fill();

    // Glossy specular dot
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath();
    ctx.ellipse(cx - 4, 11, 3.8, 2.4, -0.5, 0, Math.PI * 2);
    ctx.fill();

    return c;
  }

  private makeBossSprite(
    mainGold: string,
    shadeGold: string,
    brightGold: string,
    emblemColor: string
  ): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    const cx = 48;

    // Ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, 82, 30, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Muscular arms
    const armGrad = ctx.createLinearGradient(12, 34, 84, 74);
    armGrad.addColorStop(0, brightGold);
    armGrad.addColorStop(0.5, mainGold);
    armGrad.addColorStop(1, shadeGold);
    ctx.fillStyle = armGrad;
    ctx.beginPath();
    ctx.ellipse(22, 54, 12, 20, 0.3, 0, Math.PI * 2);
    ctx.ellipse(74, 54, 12, 20, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Wrist bands
    ctx.fillStyle = emblemColor;
    ctx.fillRect(11, 61, 16, 6);
    ctx.fillRect(69, 61, 16, 6);

    // Broad muscular torso
    const torsoGrad = ctx.createRadialGradient(cx - 8, 36, 4, cx, 48, 30);
    torsoGrad.addColorStop(0, brightGold);
    torsoGrad.addColorStop(0.55, mainGold);
    torsoGrad.addColorStop(1, shadeGold);
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 24, 30, 48, 42, 16);
    ctx.fill();

    // Emblem star on chest (matches the golden boss with red star in reference!)
    ctx.fillStyle = emblemColor;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const a2 = a1 + Math.PI / 5;
      const r1 = 9;
      const r2 = 4;
      if (i === 0) ctx.moveTo(cx + Math.cos(a1) * r1, 49 + Math.sin(a1) * r1);
      else ctx.lineTo(cx + Math.cos(a1) * r1, 49 + Math.sin(a1) * r1);
      ctx.lineTo(cx + Math.cos(a2) * r2, 49 + Math.sin(a2) * r2);
    }
    ctx.closePath();
    ctx.fill();

    // Head
    const headGrad = ctx.createRadialGradient(cx - 4, 18, 2, cx, 24, 16);
    headGrad.addColorStop(0, brightGold);
    headGrad.addColorStop(0.5, mainGold);
    headGrad.addColorStop(1, shadeGold);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(cx, 24, 15, 0, Math.PI * 2);
    ctx.fill();

    // Brow & eyes
    ctx.fillStyle = '#78350f';
    ctx.fillRect(cx - 8, 21, 5, 3);
    ctx.fillRect(cx + 3, 21, 5, 3);

    return c;
  }

  renderIdle(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const sand = ctx.createLinearGradient(0, 0, 0, h);
    sand.addColorStop(0, '#f5c767');
    sand.addColorStop(0.5, '#eab652');
    sand.addColorStop(1, '#e0a541');
    ctx.fillStyle = sand;
    ctx.fillRect(0, 0, w, h);
  }

  render(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scale: number,
    offsetX: number,
    offsetY: number,
    state: RenderState
  ): void {
    // 1. Warm sunlit desert sand backdrop across entire viewport
    const sand = ctx.createLinearGradient(0, 0, 0, h);
    sand.addColorStop(0, '#f7cf78');
    sand.addColorStop(0.45, '#f0be59');
    sand.addColorStop(1, '#e5ab42');
    ctx.fillStyle = sand;
    ctx.fillRect(0, 0, w, h);

    // Subtle desert sand dune stripes
    ctx.fillStyle = 'rgba(217, 145, 42, 0.14)';
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath();
      ctx.ellipse(w * 0.15, y, w * 0.35, 16, 0.08, 0, Math.PI * 2);
      ctx.ellipse(w * 0.85, y + 32, w * 0.35, 16, -0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    const shakeX = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake : 0;
    const shakeY = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake : 0;
    ctx.translate(offsetX + shakeX, offsetY + shakeY);
    ctx.scale(scale, scale);

    // 2. Perspective asphalt highway road
    this.drawPerspectiveRoad(ctx);

    // 3. Boost pads on road surface
    for (const b of state.boostPads) {
      this.drawBoostPad(ctx, b, state.elapsed);
    }

    // 4. Outer desert props (cacti, faceted rocks, bushes)
    for (const p of state.props) {
      this.drawDesertProp(ctx, p);
    }

    // 5. Perimeter wooden canyon fences on left & right of road
    this.drawPerimeterFences(ctx);

    // 6. Depth-sorted draw list (towers, obstacles, crates, gates, mobs)
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];

    for (const t of state.towers) {
      items.push({ y: t.y, draw: () => this.drawTower(ctx, t, state.endless) });
    }
    for (const o of state.obstacles) {
      items.push({ y: o.y, draw: () => this.drawObstacle(ctx, o) });
    }
    for (const c of state.crates) {
      if (c.hp > 0) {
        items.push({ y: c.y, draw: () => this.drawCrate(ctx, c) });
      }
    }
    for (const g of state.gates) {
      items.push({ y: g.y, draw: () => this.drawGate(ctx, g) });
    }
    for (const m of state.mobs) {
      items.push({ y: m.y, draw: () => this.drawMob(ctx, m) });
    }

    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      it.draw();
    }

    // 7. 3D Wheeled Blue Cannon
    this.drawCannon(ctx, state);

    // 8. Particles
    for (const p of state.particles) {
      const proj = project(p.x, p.y);
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, p.size * proj.s * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 9. Floating text
    for (const f of state.floats) {
      const proj = project(f.x, f.y);
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(17 * f.scale * proj.s)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, proj.x, proj.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, proj.x, proj.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPerspectiveRoad(ctx: CanvasRenderingContext2D): void {
    const tl = project(LANE_LEFT, 0);
    const tr = project(LANE_RIGHT, 0);
    const br = project(LANE_RIGHT, ARENA_H);
    const bl = project(LANE_LEFT, ARENA_H);

    // Soft sand-shoulder shadow around road
    ctx.fillStyle = 'rgba(120, 68, 18, 0.25)';
    ctx.beginPath();
    ctx.moveTo(tl.x - 10, tl.y);
    ctx.lineTo(tr.x + 10, tr.y);
    ctx.lineTo(br.x + 16, br.y);
    ctx.lineTo(bl.x - 16, bl.y);
    ctx.closePath();
    ctx.fill();

    // Cool gray asphalt road surface
    const roadGrad = ctx.createLinearGradient(0, 0, 0, ARENA_H);
    roadGrad.addColorStop(0, '#788394');
    roadGrad.addColorStop(0.5, '#8b95a6');
    roadGrad.addColorStop(1, '#7c8798');
    ctx.fillStyle = roadGrad;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill();

    // Two crisp white highway lane stripes (matching reference image!)
    const leftStripeX = LANE_LEFT + (LANE_RIGHT - LANE_LEFT) * 0.28;
    const rightStripeX = LANE_LEFT + (LANE_RIGHT - LANE_LEFT) * 0.72;
    for (const sx of [leftStripeX, rightStripeX]) {
      const top = project(sx, 0);
      const bot = project(sx, ARENA_H);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.stroke();
    }

    // Subtle danger line near cannon
    const dl = project(LANE_LEFT + 6, DANGER_Y);
    const dr = project(LANE_RIGHT - 6, DANGER_Y);
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(dl.x, dl.y);
    ctx.lineTo(dr.x, dr.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawPerimeterFences(ctx: CanvasRenderingContext2D): void {
    const sides = [LANE_LEFT - 3, LANE_RIGHT + 3];
    for (const wx of sides) {
      const top = project(wx, 0);
      const bot = project(wx, ARENA_H);

      // Horizontal fence rail beam
      ctx.strokeStyle = '#7c4a21';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.stroke();

      ctx.strokeStyle = '#b0723b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y - 2);
      ctx.lineTo(bot.x, bot.y - 2);
      ctx.stroke();

      // Fence posts spaced along depth
      for (let y = 18; y < ARENA_H; y += 34) {
        const p = project(wx, y);
        const pw = 8 * p.s;
        const ph = 14 * p.s;
        // Post shadow
        ctx.fillStyle = 'rgba(66, 32, 6, 0.35)';
        ctx.fillRect(p.x - pw * 0.5 + 3, p.y - ph + 4, pw, ph);
        // Post body
        ctx.fillStyle = '#6b3b18';
        ctx.fillRect(p.x - pw * 0.5, p.y - ph, pw, ph);
        // Sunlit top cap
        ctx.fillStyle = '#c4864b';
        ctx.fillRect(p.x - pw * 0.5, p.y - ph, pw, 4 * p.s);
      }
    }
  }

  private drawDesertProp(ctx: CanvasRenderingContext2D, prop: DesertProp): void {
    const p = project(prop.x, prop.y);
    const sc = p.s * prop.scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(sc, sc);

    if (prop.kind === 'cactus') {
      // Shadow
      ctx.fillStyle = 'rgba(120, 68, 18, 0.28)';
      ctx.beginPath();
      ctx.ellipse(5, 4, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Main trunk
      ctx.fillStyle = '#4d9b2a';
      ctx.beginPath();
      ctx.roundRect(-6, -26, 12, 30, 6);
      ctx.fill();
      // Left arm
      ctx.beginPath();
      ctx.roundRect(-14, -18, 8, 12, 4);
      ctx.roundRect(-14, -10, 12, 6, 3);
      ctx.fill();
      // Right arm
      ctx.beginPath();
      ctx.roundRect(6, -22, 8, 13, 4);
      ctx.roundRect(2, -13, 12, 6, 3);
      ctx.fill();
      // Sunlit highlight stripe
      ctx.fillStyle = '#7ad142';
      ctx.beginPath();
      ctx.roundRect(-3, -24, 4, 24, 2);
      ctx.fill();
    } else if (prop.kind === 'rock') {
      // Shadow
      ctx.fillStyle = 'rgba(120, 68, 18, 0.28)';
      ctx.beginPath();
      ctx.ellipse(4, 5, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Faceted sandstone rock
      const baseColor = prop.variant === 0 ? '#a88972' : '#c6874a';
      const topColor = prop.variant === 0 ? '#c9b19e' : '#dfa76c';
      const darkColor = prop.variant === 0 ? '#785e4c' : '#945d2a';

      ctx.fillStyle = darkColor;
      ctx.beginPath();
      ctx.moveTo(-14, 4);
      ctx.lineTo(-9, -12);
      ctx.lineTo(6, -15);
      ctx.lineTo(15, 2);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = baseColor;
      ctx.beginPath();
      ctx.moveTo(-14, 4);
      ctx.lineTo(-9, -12);
      ctx.lineTo(3, -4);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = topColor;
      ctx.beginPath();
      ctx.moveTo(-9, -12);
      ctx.lineTo(6, -15);
      ctx.lineTo(3, -4);
      ctx.closePath();
      ctx.fill();
    } else {
      // Desert bush
      ctx.fillStyle = 'rgba(120, 68, 18, 0.22)';
      ctx.beginPath();
      ctx.ellipse(3, 3, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#65a30d';
      ctx.beginPath();
      ctx.arc(-5, -2, 6, 0, Math.PI * 2);
      ctx.arc(5, -2, 6, 0, Math.PI * 2);
      ctx.arc(0, -6, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#84cc16';
      ctx.beginPath();
      ctx.arc(-2, -7, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawBoostPad(ctx: CanvasRenderingContext2D, b: BoostPad, elapsed: number): void {
    const p = project(b.x, b.y);
    const w = b.width * p.s;
    const h = b.height * p.s;
    ctx.save();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y - h / 2, w, h, 8);
    ctx.fill();
    ctx.stroke();

    const shift = (elapsed * 24) % 10;
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      const cy = p.y + i * 7 - shift * 0.4;
      ctx.beginPath();
      ctx.moveTo(p.x - 14 * p.s, cy + 4);
      ctx.lineTo(p.x, cy - 4);
      ctx.lineTo(p.x + 14 * p.s, cy + 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    if (o.kind === 'fence') {
      // 3D wooden lane divider running vertically in perspective
      const top = project(o.x, o.y - o.height / 2);
      const bot = project(o.x, o.y + o.height / 2);

      ctx.strokeStyle = '#5c3114';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.stroke();

      ctx.strokeStyle = '#a96c37';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y - 2);
      ctx.lineTo(bot.x, bot.y - 2);
      ctx.stroke();

      for (let wy = o.y - o.height / 2; wy <= o.y + o.height / 2; wy += 34) {
        const p = project(o.x, wy);
        ctx.fillStyle = '#6b3b18';
        ctx.fillRect(p.x - 5 * p.s, p.y - 12 * p.s, 10 * p.s, 14 * p.s);
        ctx.fillStyle = '#d19254';
        ctx.fillRect(p.x - 5 * p.s, p.y - 12 * p.s, 10 * p.s, 4 * p.s);
      }
      return;
    }

    // Horizontal stone/wood barrier block
    const p = project(o.x, o.y);
    const w = o.width * p.s;
    const h = o.height * p.s;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y - h / 2 + 6, w, h, 6);
    ctx.fill();

    const grad = ctx.createLinearGradient(0, p.y - h / 2, 0, p.y + h / 2);
    grad.addColorStop(0, '#c08457');
    grad.addColorStop(1, '#784421');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y - h / 2, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawCrate(ctx: CanvasRenderingContext2D, c: Crate): void {
    const p = project(c.x, c.y);
    const w = c.width * p.s;
    const h = c.height * p.s;

    ctx.save();
    ctx.translate(p.x, p.y);

    // 3D Pedestal base
    const baseColors =
      c.kind === 'chest'
        ? { top: '#b08968', side: '#7f5539', border: '#ddb892' }
        : c.kind === 'turret'
        ? { top: '#e2e8f0', side: '#94a3b8', border: '#ffffff' }
        : { top: '#facc15', side: '#ca8a04', border: '#fef08a' };

    // Drop shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 2, -h / 2 + 9, w, h, 8);
    ctx.fill();

    // Pedestal 3D side extrusion
    ctx.fillStyle = c.hitFlash > 0.2 ? '#ffffff' : baseColors.side;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2 + 4, w, h, 8);
    ctx.fill();

    // Pedestal top plate
    ctx.fillStyle = c.hitFlash > 0.2 ? '#fef9c3' : baseColors.top;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2 - 4, w, h - 4, 8);
    ctx.fill();
    ctx.strokeStyle = baseColors.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top 3D icon/statue
    if (c.kind === 'chest') {
      // Wooden treasure chest / barrels
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.roundRect(-w * 0.28, -h * 0.56, w * 0.56, h * 0.44, 5);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-4, -h * 0.38, 8, 6);
    } else if (c.kind === 'turret') {
      // Silver armored statue/turret
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(0, -h * 0.36, w * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(-2, -h * 0.44, w * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.fillRect(-3, -h * 0.26, 6, 12);
    } else {
      // Golden Golem statue
      ctx.drawImage(
        this.champBlueSprite,
        -w * 0.48,
        -h * 1.05,
        w * 0.96,
        h * 0.96
      );
    }

    // Bold HP badge on front face of pedestal
    ctx.font = `900 ${Math.round(16 * p.s)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeText(`${c.hp}`, 0, h * 0.14);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${c.hp}`, 0, h * 0.14);

    ctx.restore();
  }

  private drawGate(ctx: CanvasRenderingContext2D, g: Gate): void {
    const p = project(g.x, g.y);
    const scaleBoost = 1 + g.pulse * 0.08;
    const w = g.width * p.s * scaleBoost;
    const h = (g.height + 10) * p.s * scaleBoost;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Palette matching the reference screenshot: Purple x3/x4, Blue +1, Gold x100, Red hazard
    const palettes = {
      purple: { top: '#e879f9', bot: '#9333ea', rim: '#f5d0fe', pillar: '#1d4ed8' },
      blue: { top: '#38bdf8', bot: '#0284c7', rim: '#bae6fd', pillar: '#1e40af' },
      gold: { top: '#fde047', bot: '#f59e0b', rim: '#fef9c3', pillar: '#1e3a8a' },
      red: { top: '#f87171', bot: '#b91c1c', rim: '#fecaca', pillar: '#7f1d1d' },
    };
    const pal = palettes[g.style];

    // Soft ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2 + 8, w, h, 8);
    ctx.fill();

    // Glossy 3D barrier body
    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(1, pal.bot);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 8);
    ctx.fill();

    // Bright glossy curved bottom highlight (signature Mob Control gate look!)
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 7);
    ctx.stroke();

    // 3D Navy Side Pillars
    const pw = 9 * p.s;
    const ph = h + 10 * p.s;
    ctx.fillStyle = pal.pillar;
    ctx.beginPath();
    ctx.roundRect(-w / 2 - pw * 0.65, -ph / 2, pw, ph, 4);
    ctx.roundRect(w / 2 - pw * 0.35, -ph / 2, pw, ph, 4);
    ctx.fill();

    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(-w / 2 - pw * 0.55, -ph / 2 + 2, pw * 0.75, 4);
    ctx.fillRect(w / 2 - pw * 0.25, -ph / 2 + 2, pw * 0.75, 4);

    // Bold white outlined label
    const label =
      g.op === 'mul' ? `×${g.value}` : g.op === 'add' ? `+${g.value}` : `-${g.value}`;
    ctx.font = `950 ${Math.round(21 * p.s)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.lineWidth = 4.5;
    ctx.strokeText(label, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 0, 1);

    ctx.restore();
  }

  private drawTower(ctx: CanvasRenderingContext2D, t: Tower, endless: boolean): void {
    const p = project(t.x, t.y);
    const w = t.width * p.s;
    const h = t.height * p.s;
    const x = p.x - w / 2;
    const y = p.y - h / 2;

    ctx.save();
    if (t.hp <= 0) {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.5)';
      ctx.beginPath();
      ctx.roundRect(x + 8, y + 10, w - 16, h - 14, 10);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.beginPath();
    ctx.roundRect(x, y + 8, w, h, 12);
    ctx.fill();

    // Crimson enemy fortress wall
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    if (t.hitFlash > 0.2) {
      grad.addColorStop(0, '#fecaca');
      grad.addColorStop(1, '#ef4444');
    } else {
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(1, '#991b1b');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Battlements
    ctx.fillStyle = '#b91c1c';
    const crenels = 5;
    const cw = w / (crenels * 2 - 1);
    for (let i = 0; i < crenels; i++) {
      ctx.fillRect(x + i * cw * 2, y - 6, cw, 9);
    }

    // HP text
    ctx.font = `950 ${Math.round(20 * p.s)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 4;
    const text = endless ? '∞' : `${t.hp}`;
    ctx.strokeText(text, p.x, p.y + 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, p.x, p.y + 3);

    // HP Bar
    if (!endless) {
      const bw = w - 22;
      const bh = 6;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.roundRect(p.x - bw / 2, y + 7, bw, bh, 3);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.roundRect(p.x - bw / 2, y + 7, bw * Math.max(0, t.hp / t.maxHp), bh, 3);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawMob(ctx: CanvasRenderingContext2D, m: Mob): void {
    const p = project(m.x, m.y);
    const bob = Math.sin(m.animPhase) * 2.1 * p.s;

    if (m.isChampion) {
      const sz = (m.isBoss ? 58 : 44) * p.s;
      const spr = m.team === 'blue' ? this.champBlueSprite : this.bossRedSprite;
      ctx.drawImage(spr, p.x - sz / 2, p.y - sz * 0.78 + bob, sz, sz);

      // Bold HP number floating above Boss/Champion (like "500" in reference!)
      ctx.font = `950 ${Math.round(14 * p.s)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      const hpText = `${Math.ceil(m.hp)}`;
      ctx.strokeText(hpText, p.x, p.y - sz * 0.8 + bob);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(hpText, p.x, p.y - sz * 0.8 + bob);
      return;
    }

    const sz = m.radius * 3.15 * p.s;
    const spr = m.team === 'blue' ? this.blueSprite : this.redSprite;
    ctx.drawImage(spr, p.x - sz / 2, p.y - sz * 0.78 + bob, sz, sz * 1.12);
  }

  private drawCannon(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const cannon = getCannonDef(state.cannonId);
    const p = project(state.cannonX, CANNON_Y + state.cannonRecoil * 0.55);

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.s, p.s);

    // Golden Champion-ready ring
    if (state.champCharge >= 100) {
      const pulse = 0.65 + Math.sin(state.elapsed * 10) * 0.25;
      ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rubber wheels (matching wheeled blue cannon in reference!)
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-26, -6, 10, 24, 4);
    ctx.roundRect(16, -6, 10, 24, 4);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-24, 3, 6, 6);
    ctx.fillRect(18, 3, 6, 6);

    // Cannon barrel(s) with 3D cylindrical gradient
    const barrelGrad = ctx.createLinearGradient(-16, 0, 16, 0);
    barrelGrad.addColorStop(0, '#1d4ed8');
    barrelGrad.addColorStop(0.42, '#60a5fa');
    barrelGrad.addColorStop(0.6, '#38bdf8');
    barrelGrad.addColorStop(1, '#1e3a8a');

    ctx.fillStyle = barrelGrad;
    if (cannon.projectiles === 2) {
      ctx.beginPath();
      ctx.roundRect(-18, -36, 14, 42, 6);
      ctx.roundRect(4, -36, 14, 42, 6);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(-14, -40, 28, 48, 9);
      ctx.fill();
      // Muzzle rim ring
      ctx.fillStyle = '#1e40af';
      ctx.beginPath();
      ctx.roundRect(-16, -40, 32, 9, 4);
      ctx.fill();
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(-10, -38, 10, 4);
    }

    // Rear cannon cap / accent stripe
    ctx.fillStyle = cannon.color;
    ctx.beginPath();
    ctx.roundRect(-18, 2, 36, 16, 7);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }
}
