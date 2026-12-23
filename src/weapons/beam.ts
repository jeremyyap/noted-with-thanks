import { applySpec } from '../bullets/bullet';
import { SHOTS, type BeamSpec } from '../bullets/shots';
import { SYNERGY_DAMAGE, type Enemy } from '../enemies/enemy';
import { beamHit, reflectSpeed, SHIELDS, type HitResult, type ShieldCtx } from '../shields/shields';

/** What the beam did to the shield it is on, this tick. */
export interface BeamHit {
  enemy: Enemy;
  result: HitResult;
  damage: number;
}

/**
 * The laser: while firing it, a beam runs straight up to the first shield in its
 * path and drains it every tick. On the first tick of contact the shield is sent a
 * lance and treats it like any other shot; while the beam stays on, the lance keeps
 * growing with its tail at the shield. It breaks off when contact ends or it reaches
 * full length, and a new one starts.
 */
export class Beam {
  on = false;
  /** Where the beam ends: the shield it hits, or past the top of the screen. */
  top = 0;

  /** @param onLance called when a shield has been sent a lance, before the lances that came out are counted */
  constructor(private onLance: (e: Enemy, reflected: boolean) => void) {}

  /**
   * One tick of the beam from the ship at `p` (`spec` is null while it isn't firing).
   * `power` is the damage multiplier against an enemy. Returns what it hit, if anything.
   */
  step(spec: BeamSpec | null, p: { x: number; y: number }, enemies: readonly Enemy[], ctx: ShieldCtx, power: (e: Enemy) => number): BeamHit | null {
    this.on = !!spec;
    const target = spec && this.aim(p, enemies, spec.halfWidth * (ctx.shotSize ?? 1));
    for (const e of enemies) if (e.beamTicks > 0 && e !== target) this.release(e);
    if (!spec || !target) return null;

    const s = target.shield;
    const before = s.value;
    const dmg = spec.damagePerTick * power(target);
    const result = beamHit(s, target.tethered ? dmg * SYNERGY_DAMAGE : dmg, target.x, target.y, ctx);
    if (result !== 'locked') {
      if (target.beamTicks === 0) this.startLance(target, ctx);
      else this.growLances(target, spec, ctx);
      target.beamTicks++;
      // A boss that has just changed shield: its lances are gone, so contact starts afresh once it can be hit.
    } else this.release(target);
    return { enemy: target, result, damage: before - s.value };
  }

  /** Contact has ended: the growing lances fly on at their current length, once they reach the shortest allowed. */
  release(e: Enemy): void {
    const { echoMin } = SHOTS.stream.beam!;
    for (const l of e.lances) if (l.alive && l.shot === 'stream' && l.faction === 'enemy' && l.length < echoMin) l.growTo = echoMin;
    e.lances = [];
    e.beamTicks = 0;
  }

  /** Finds the first shield above the ship, and ends the beam there. */
  private aim(p: { x: number; y: number }, enemies: readonly Enemy[], halfWidth: number): Enemy | null {
    let target: Enemy | null = null;
    for (const e of enemies) {
      if (!e.alive || e.y >= p.y || (target && e.y <= target.y)) continue;
      if (Math.abs(e.x - p.x) <= e.shield.radius + halfWidth) target = e;
    }
    if (target) {
      const dx = Math.min(target.shield.radius, Math.abs(target.x - p.x));
      this.top = target.y + Math.sqrt(target.shield.radius ** 2 - dx * dx);
    } else {
      this.top = -20;
    }
    return target;
  }

  /**
   * Contact has just begun: sends the shield a short lance, which it reflects like any
   * shot (Granularity makes several, Disruption sends it upward…). Whatever
   * lances come out are remembered so they can keep growing.
   */
  private startLance(e: Enemy, ctx: ShieldCtx): void {
    const { pool } = ctx;
    const first = pool.count;
    const b = pool.alloc();
    if (!b) return;
    applySpec(b, SHOTS.stream.spec, -Math.PI / 2);
    b.x = e.x;
    b.y = e.y;
    b.faction = 'player';
    b.shot = 'stream';
    b.radius *= ctx.shotSize ?? 1;
    b.length = 1;
    if (ctx.echoes) ctx.echoes.length = 0;
    const result = SHIELDS[e.shield.type].onHit(e.shield, b, e.x, e.y, ctx);
    this.onLance(e, result === 'reflect');
    e.lances = pool.active.slice(first, pool.count).filter((l) => l.shot === 'stream' && l.length > 0 && l.faction === 'enemy');
  }

  /** Lengthens each growing lance by its own speed, so its tail stays at the shield. */
  private growLances(e: Enemy, { echoMax }: BeamSpec, ctx: ShieldCtx): void {
    let full = false;
    for (const l of e.lances) {
      if (!l.alive || l.length <= 0 || l.faction !== 'enemy') continue;
      l.length = Math.min(echoMax, l.length + l.speed());
      if (l.length >= echoMax) full = true;
    }
    // A full-length lance breaks off and flies on; a new one starts at once, since
    // the beam is still on.
    // So it does if the Spam filter stopped them all, once they would have broken off.
    const life = Math.ceil(echoMax / (reflectSpeed(SHOTS.stream.spec.speed) * (ctx.echoScale ?? 1)));
    const stopped = !e.lances.length && !!ctx.filtered && e.shield.type !== 'blitz' && e.beamTicks % life === 0;
    if (full || stopped) this.startLance(e, ctx);
  }
}
