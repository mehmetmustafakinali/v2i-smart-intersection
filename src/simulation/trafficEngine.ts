import type { IntersectionState, LightColor } from '../types/v2i';
import {
  BOX_ENTER_S,
  BOX_EXIT_S,
  CENTER,
  DESPAWN_S,
  INNER_LANE_OFFSET,
  OUTER_LANE_OFFSET,
  SPAWN_S,
  STOP_LINE_S,
  VEHICLE_PALETTE,
  VEHICLE_SPECS,
  type Direction,
  type VehicleType,
} from './constants';

export interface Vehicle {
  id: number;
  type: VehicleType;
  dir: Direction;
  laneIdx: 0 | 1; // 0 = inner lane, 1 = outer lane
  s: number; // progress along lane [SPAWN_S .. DESPAWN_S]
  speed: number;
  lateralOffset: number; // positive = shift toward right curb
  targetLateralOffset: number;
  length: number;
  width: number;
  maxSpeed: number;
  accel: number;
  decel: number;
  bodyColor: string;
  roofColor: string;
  braking: boolean;
  waitTimeSec: number;
  countedPassed: boolean;
  yieldedToAmbulance: boolean;
}

export interface AmbulancePassedEvent {
  lane: 'A' | 'B';
  estimatedSavedSec: number;
}

export interface TrafficTickResult {
  activeVehicles: number;
  averageWaitSec: number;
  ambulancePassed?: AmbulancePassedEvent;
}

const DIRECTIONS: Direction[] = ['N', 'S', 'E', 'W'];

export class TrafficEngine {
  vehicles: Vehicle[] = [];
  private nextId = 1;
  private spawnCooldown: Record<string, number> = {};
  private completedWaitSamples: number[] = [];
  private prevMode: IntersectionState['mode'] = 'NORMAL';
  private prevEmergencyLane: IntersectionState['lane'] = 'NONE';
  private ambulanceDispatchedForPhase = false;
  private queuedCarsOnDispatch = 0;

  constructor() {
    this.seedInitialTraffic();
  }

  private seedInitialTraffic(): void {
    // Seed a natural starting flow without collisions
    const initialPlacements: Array<{ dir: Direction; laneIdx: 0 | 1; s: number; type: VehicleType }> = [
      { dir: 'N', laneIdx: 0, s: 120, type: 'sedan' },
      { dir: 'N', laneIdx: 1, s: 210, type: 'suv' },
      { dir: 'S', laneIdx: 0, s: 170, type: 'sedan' },
      { dir: 'S', laneIdx: 1, s: 85, type: 'bus' },
      { dir: 'E', laneIdx: 0, s: 250, type: 'suv' },
      { dir: 'E', laneIdx: 1, s: 165, type: 'sedan' },
      { dir: 'W', laneIdx: 0, s: 235, type: 'sedan' },
      { dir: 'W', laneIdx: 1, s: 120, type: 'sedan' },
    ];

    for (const p of initialPlacements) {
      this.vehicles.push(this.createVehicle(p.type, p.dir, p.laneIdx, p.s, 75));
    }

    for (const dir of DIRECTIONS) {
      for (const laneIdx of [0, 1] as const) {
        this.spawnCooldown[`${dir}_${laneIdx}`] = 1.0 + Math.random() * 1.8;
      }
    }
  }

  private createVehicle(
    type: VehicleType,
    dir: Direction,
    laneIdx: 0 | 1,
    s: number,
    initialSpeed: number
  ): Vehicle {
    const spec = VEHICLE_SPECS[type];
    const palette =
      type === 'bus'
        ? { body: '#0284c7', roof: '#38bdf8' }
        : type === 'ambulance'
          ? { body: '#f8fafc', roof: '#ffffff' }
          : VEHICLE_PALETTE[Math.floor(Math.random() * VEHICLE_PALETTE.length)];

    return {
      id: this.nextId++,
      type,
      dir,
      laneIdx,
      s,
      speed: initialSpeed,
      lateralOffset: type === 'ambulance' ? -5 : 0,
      targetLateralOffset: type === 'ambulance' ? -5 : 0,
      length: spec.length,
      width: spec.width,
      maxSpeed: spec.maxSpeed * (type === 'ambulance' ? 1 : 0.92 + Math.random() * 0.14),
      accel: spec.accel,
      decel: spec.decel,
      bodyColor: palette.body,
      roofColor: palette.roof,
      braking: false,
      waitTimeSec: 0,
      countedPassed: false,
      yieldedToAmbulance: false,
    };
  }

  getLightForDirection(dir: Direction, state: IntersectionState): LightColor {
    return dir === 'N' || dir === 'S' ? state.lightA : state.lightB;
  }

  getWorldPosition(v: Vehicle): { x: number; y: number; angleRad: number } {
    const laneCenter = v.laneIdx === 0 ? INNER_LANE_OFFSET : OUTER_LANE_OFFSET;
    const offset = laneCenter + v.lateralOffset;

    switch (v.dir) {
      case 'N':
        return {
          x: CENTER + offset,
          y: 900 - v.s,
          angleRad: -Math.PI / 2,
        };
      case 'S':
        return {
          x: CENTER - offset,
          y: v.s,
          angleRad: Math.PI / 2,
        };
      case 'E':
        return {
          x: v.s,
          y: CENTER + offset,
          angleRad: 0,
        };
      case 'W':
        return {
          x: 900 - v.s,
          y: CENTER - offset,
          angleRad: Math.PI,
        };
    }
  }

  tick(dtRaw: number, state: IntersectionState): TrafficTickResult {
    const dt = Math.min(dtRaw, 0.05); // Cap delta for tab-switch safety

    // Detect transition into EMERGENCY to dispatch ambulance cleanly
    if (
      state.mode === 'EMERGENCY' &&
      (this.prevMode !== 'EMERGENCY' || this.prevEmergencyLane !== state.lane)
    ) {
      this.ambulanceDispatchedForPhase = false;
    }
    if (state.mode !== 'EMERGENCY') {
      this.ambulanceDispatchedForPhase = false;
    }

    if (state.mode === 'EMERGENCY' && !this.ambulanceDispatchedForPhase && state.lane !== 'NONE') {
      this.dispatchAmbulance(state.lane);
      this.ambulanceDispatchedForPhase = true;
    }

    this.prevMode = state.mode;
    this.prevEmergencyLane = state.lane;

    // Periodic normal traffic spawning
    this.handleSpawning(dt, state);

    // Track whether any perpendicular vehicle is inside the intersection box
    const nsInBox = this.vehicles.some(
      (v) => (v.dir === 'N' || v.dir === 'S') && v.s + v.length / 2 > BOX_ENTER_S && v.s - v.length / 2 < BOX_EXIT_S
    );
    const ewInBox = this.vehicles.some(
      (v) => (v.dir === 'E' || v.dir === 'W') && v.s + v.length / 2 > BOX_ENTER_S && v.s - v.length / 2 < BOX_EXIT_S
    );

    // Identify active ambulances so corridor cars can yield ("Rettungsgasse")
    const activeAmbulances = this.vehicles.filter((v) => v.type === 'ambulance');

    let ambulancePassedEvent: AmbulancePassedEvent | undefined;

    // Group vehicles by (dir, laneIdx) and sort front-to-back (descending s)
    for (const dir of DIRECTIONS) {
      const light = this.getLightForDirection(dir, state);
      const isEmergencyDir =
        state.mode === 'EMERGENCY' &&
        ((state.lane === 'A' && dir === 'N') || (state.lane === 'B' && dir === 'E'));
      const perpendicularInBox = dir === 'N' || dir === 'S' ? ewInBox : nsInBox;
      const ambInDir = activeAmbulances.find((a) => a.dir === dir);

      for (const laneIdx of [0, 1] as const) {
        const laneVehicles = this.vehicles
          .filter((v) => v.dir === dir && v.laneIdx === laneIdx)
          .sort((a, b) => b.s - a.s);

        for (let i = 0; i < laneVehicles.length; i++) {
          const v = laneVehicles[i];

          // Yielding logic when emergency corridor or ambulance is present
          if (v.type !== 'ambulance') {
            if (isEmergencyDir || (ambInDir && ambInDir.s < v.s + 140)) {
              v.yieldedToAmbulance = true;
              v.targetLateralOffset = laneIdx === 0 ? 17 : 12;
            } else {
              v.yieldedToAmbulance = false;
              v.targetLateralOffset = 0;
            }
          }

          // Smooth lateral shift
          const latDiff = v.targetLateralOffset - v.lateralOffset;
          if (Math.abs(latDiff) > 0.2) {
            v.lateralOffset += latDiff * Math.min(1, dt * 6.5);
          } else {
            v.lateralOffset = v.targetLateralOffset;
          }

          // Determine effective leader ahead in this lane
          let leader: Vehicle | null = null;
          for (let j = i - 1; j >= 0; j--) {
            const candidate = laneVehicles[j];
            // Ambulance passes right by cars in lane 0 that have shifted aside
            if (v.type === 'ambulance' && candidate.lateralOffset > 11) {
              continue;
            }
            leader = candidate;
            break;
          }

          const frontS = v.s + v.length / 2;
          let targetSpeed = v.maxSpeed;

          // Green corridor boost for non-ambulance vehicles clearing ahead
          if (v.type !== 'ambulance' && isEmergencyDir && light === 'G') {
            targetSpeed = v.maxSpeed * 1.35;
          }

          let mustBrakeHard = false;

          // 1. Traffic light stop-line constraint
          if (v.type !== 'ambulance' || light === 'R') {
            if (frontS <= STOP_LINE_S + 2) {
              const distToStop = STOP_LINE_S - frontS;
              if (light === 'R') {
                const safeDecelSpeed = Math.sqrt(Math.max(0, 2 * v.decel * 0.72 * Math.max(0, distToStop - 2)));
                if (distToStop < 165) {
                  targetSpeed = Math.min(targetSpeed, safeDecelSpeed);
                  if (distToStop < 45 && v.speed > 12) mustBrakeHard = true;
                }
                if (distToStop <= 2.5) {
                  targetSpeed = 0;
                }
              } else if (light === 'Y') {
                const stoppingDist = (v.speed * v.speed) / (2 * v.decel * 0.85);
                // Commit through yellow only if too close to stop safely
                const committed = distToStop < 24 && stoppingDist > distToStop + 6;
                if (!committed && distToStop < 165) {
                  const safeDecelSpeed = Math.sqrt(Math.max(0, 2 * v.decel * 0.75 * Math.max(0, distToStop - 2)));
                  targetSpeed = Math.min(targetSpeed, safeDecelSpeed);
                  if (distToStop < 50 && v.speed > 15) mustBrakeHard = true;
                }
              }
            }
          }

          // 2. Box conflict guard (prevent entering intersection if cross traffic is still clearing)
          if (frontS <= BOX_ENTER_S + 2 && frontS >= STOP_LINE_S - 6 && perpendicularInBox && v.type !== 'ambulance') {
            const distToBox = BOX_ENTER_S - 4 - frontS;
            if (distToBox <= 22) {
              targetSpeed = Math.min(targetSpeed, Math.max(0, distToBox * 2.5));
              mustBrakeHard = true;
            }
          }

          // 3. Leader car-following constraint
          if (leader) {
            const gap = leader.s - leader.length / 2 - frontS;
            const minGap = v.type === 'ambulance' ? 24 : 16;
            const desiredGap = minGap + v.speed * (v.type === 'ambulance' ? 0.35 : 0.75);

            if (gap <= minGap) {
              targetSpeed = 0;
              mustBrakeHard = true;
            } else if (gap < desiredGap + 40) {
              const ratio = Math.max(0, (gap - minGap) / (desiredGap + 40 - minGap));
              const followSpeed = leader.speed + (v.maxSpeed - leader.speed) * Math.pow(ratio, 0.85);
              targetSpeed = Math.min(targetSpeed, Math.max(0, followSpeed));
              if (gap < desiredGap * 0.85 && v.speed > leader.speed + 8) {
                mustBrakeHard = true;
              }
            }
          }

          // Integrate velocity
          const speedDiff = targetSpeed - v.speed;
          if (speedDiff >= 0) {
            v.speed = Math.min(targetSpeed, v.speed + v.accel * dt);
            v.braking = false;
          } else {
            const decelRate = mustBrakeHard ? v.decel * 1.25 : v.decel;
            v.speed = Math.max(targetSpeed, v.speed - decelRate * dt);
            v.braking = v.speed > 4 && speedDiff < -8;
          }

          if (v.speed < 2 && targetSpeed < 2) {
            v.speed = 0;
            v.braking = true;
          }

          // Track queued wait time
          if (v.type !== 'ambulance' && v.speed < 8 && frontS < BOX_ENTER_S) {
            v.waitTimeSec += dt;
          }

          // Integrate position
          v.s += v.speed * dt;

          // Check if ambulance cleared the intersection box
          if (v.type === 'ambulance' && !v.countedPassed && v.s - v.length / 2 > BOX_EXIT_S + 30) {
            v.countedPassed = true;
            const saved = Number((11.8 + this.queuedCarsOnDispatch * 1.6).toFixed(1));
            ambulancePassedEvent = {
              lane: v.dir === 'N' || v.dir === 'S' ? 'A' : 'B',
              estimatedSavedSec: saved,
            };
          }
        }
      }
    }

    // Despawn vehicles past far edge & record wait sample
    const remaining: Vehicle[] = [];
    for (const v of this.vehicles) {
      if (v.s > DESPAWN_S) {
        if (v.type !== 'ambulance') {
          this.completedWaitSamples.push(v.waitTimeSec);
          if (this.completedWaitSamples.length > 40) {
            this.completedWaitSamples.shift();
          }
        }
      } else {
        remaining.push(v);
      }
    }
    this.vehicles = remaining;

    // Compute live average wait time
    const regularVehicles = this.vehicles.filter((v) => v.type !== 'ambulance');
    const allSamples = [
      ...this.completedWaitSamples,
      ...regularVehicles.map((v) => v.waitTimeSec),
    ];
    const averageWaitSec =
      allSamples.length > 0
        ? allSamples.reduce((acc, val) => acc + val, 0) / allSamples.length
        : 0;

    return {
      activeVehicles: this.vehicles.length,
      averageWaitSec,
      ambulancePassed: ambulancePassedEvent,
    };
  }

  private dispatchAmbulance(lane: 'A' | 'B'): void {
    const dir: Direction = lane === 'A' ? 'N' : 'E';

    // Prevent duplicate ambulance in same direction if one hasn't crossed box yet
    const alreadyInBound = this.vehicles.some(
      (v) => v.type === 'ambulance' && v.dir === dir && v.s < BOX_EXIT_S
    );
    if (alreadyInBound) return;

    // Count queued cars ahead on that road to compute realistic time saved
    this.queuedCarsOnDispatch = this.vehicles.filter(
      (v) => v.dir === dir && v.s < BOX_ENTER_S
    ).length;

    // Ensure safe spawn spacing behind rearmost car in lane 0
    const rearmost = this.vehicles
      .filter((v) => v.dir === dir && v.laneIdx === 0)
      .reduce<number>((minS, v) => Math.min(minS, v.s - v.length / 2), 999);

    const spawnS = Math.min(SPAWN_S, rearmost - 48);
    const amb = this.createVehicle('ambulance', dir, 0, spawnS, 210);
    this.vehicles.push(amb);
  }

  private handleSpawning(dt: number, state: IntersectionState): void {
    for (const dir of DIRECTIONS) {
      for (const laneIdx of [0, 1] as const) {
        const key = `${dir}_${laneIdx}`;
        this.spawnCooldown[key] -= dt;
        if (this.spawnCooldown[key] > 0) continue;

        // Avoid crowding spawn zone & avoid spawning in front of an approaching ambulance spawn
        const isEmergencyDir =
          state.mode === 'EMERGENCY' &&
          ((state.lane === 'A' && dir === 'N') || (state.lane === 'B' && dir === 'E'));
        if (isEmergencyDir && laneIdx === 0) {
          this.spawnCooldown[key] = 1.8;
          continue;
        }

        const laneCars = this.vehicles.filter((v) => v.dir === dir && v.laneIdx === laneIdx);
        if (laneCars.length >= 5) {
          this.spawnCooldown[key] = 1.4;
          continue;
        }

        const rearmostEdge = laneCars.reduce<number>(
          (minEdge, v) => Math.min(minEdge, v.s - v.length / 2),
          999
        );

        if (rearmostEdge < SPAWN_S + 68) {
          this.spawnCooldown[key] = 0.9;
          continue;
        }

        const roll = Math.random();
        const type: VehicleType =
          laneIdx === 1 && roll < 0.16
            ? 'bus'
            : roll < 0.48
              ? 'suv'
              : 'sedan';

        this.vehicles.push(this.createVehicle(type, dir, laneIdx, SPAWN_S, 110));
        this.spawnCooldown[key] = 2.0 + Math.random() * 2.4;
      }
    }
  }
}
