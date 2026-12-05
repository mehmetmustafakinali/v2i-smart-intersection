import type {
  EmergencyLane,
  IntersectionMode,
  IntersectionState,
  LightColor,
  V2ICommand,
} from '../types/v2i';

type InternalPhase =
  | 'NORMAL_A_GREEN'
  | 'NORMAL_A_YELLOW'
  | 'NORMAL_ALL_RED_TO_B'
  | 'NORMAL_B_GREEN'
  | 'NORMAL_B_YELLOW'
  | 'NORMAL_ALL_RED_TO_A'
  | 'EMG_CLEARING'
  | 'EMG_ALL_RED'
  | 'EMG_ACTIVE';

const DURATIONS = {
  GREEN: 8000,
  YELLOW: 2200,
  ALL_RED_NORMAL: 1200,
  CLEARING: 2200,
  ALL_RED_EMG: 1500,
  EMERGENCY: 10000,
} as const;

export interface DemoSnapshot extends IntersectionState {
  phaseChanged: boolean;
}

export class DemoStateMachine {
  private phase: InternalPhase = 'NORMAL_A_GREEN';
  private lightA: LightColor = 'G';
  private lightB: LightColor = 'R';
  private mode: IntersectionMode = 'NORMAL';
  private lane: EmergencyLane = 'NONE';
  private remainingMs: number = DURATIONS.GREEN;
  private phaseTotalMs: number = DURATIONS.GREEN;
  private targetEmergencyLane: 'A' | 'B' | null = null;
  private lastNormalCycle: 'A' | 'B' = 'A';

  reset(): IntersectionState {
    this.phase = 'NORMAL_A_GREEN';
    this.lightA = 'G';
    this.lightB = 'R';
    this.mode = 'NORMAL';
    this.lane = 'NONE';
    this.remainingMs = DURATIONS.GREEN;
    this.phaseTotalMs = DURATIONS.GREEN;
    this.targetEmergencyLane = null;
    this.lastNormalCycle = 'A';
    return this.getState();
  }

  getState(): IntersectionState {
    return {
      lightA: this.lightA,
      lightB: this.lightB,
      mode: this.mode,
      lane: this.lane,
      remainingMs: Math.max(0, Math.round(this.remainingMs)),
      phaseTotalMs: this.phaseTotalMs,
      source: 'demo',
      updatedAt: Date.now(),
    };
  }

  applyCommand(cmd: V2ICommand): DemoSnapshot {
    if (cmd === 'N') {
      if (this.mode === 'NORMAL' && this.targetEmergencyLane === null) {
        return { ...this.getState(), phaseChanged: false };
      }

      this.targetEmergencyLane = null;
      this.lane = 'NONE';

      if (this.phase === 'EMG_ACTIVE') {
        if (this.lightA === 'G') {
          this.phase = 'NORMAL_A_GREEN';
          this.lastNormalCycle = 'A';
          this.mode = 'NORMAL';
          this.remainingMs = 5000;
          this.phaseTotalMs = DURATIONS.GREEN;
        } else {
          this.phase = 'NORMAL_B_GREEN';
          this.lastNormalCycle = 'B';
          this.mode = 'NORMAL';
          this.remainingMs = 5000;
          this.phaseTotalMs = DURATIONS.GREEN;
        }
        return { ...this.getState(), phaseChanged: true };
      }

      if (this.phase === 'EMG_CLEARING') {
        if (this.lightA === 'Y') {
          this.phase = 'NORMAL_A_YELLOW';
          this.lastNormalCycle = 'A';
        } else {
          this.phase = 'NORMAL_B_YELLOW';
          this.lastNormalCycle = 'B';
        }
        this.mode = 'NORMAL';
        return { ...this.getState(), phaseChanged: true };
      }

      if (this.phase === 'EMG_ALL_RED') {
        this.phase =
          this.lastNormalCycle === 'A'
            ? 'NORMAL_ALL_RED_TO_B'
            : 'NORMAL_ALL_RED_TO_A';
        this.mode = 'ALL_RED';
        return { ...this.getState(), phaseChanged: true };
      }

      return { ...this.getState(), phaseChanged: true };
    }

    // Command is 'A' or 'B'
    const target: 'A' | 'B' = cmd;

    // Already in EMERGENCY for the requested lane: extend/refresh corridor
    if (this.phase === 'EMG_ACTIVE' && this.lane === target) {
      this.remainingMs = DURATIONS.EMERGENCY;
      this.phaseTotalMs = DURATIONS.EMERGENCY;
      return { ...this.getState(), phaseChanged: false };
    }

    // Already transitioning to the requested lane
    if (
      (this.phase === 'EMG_CLEARING' || this.phase === 'EMG_ALL_RED') &&
      this.targetEmergencyLane === target
    ) {
      return { ...this.getState(), phaseChanged: false };
    }

    this.targetEmergencyLane = target;
    this.lane = target;

    const targetLight = target === 'A' ? this.lightA : this.lightB;
    const otherLight = target === 'A' ? this.lightB : this.lightA;

    // If requested lane already has green, activate emergency corridor immediately
    if (targetLight === 'G') {
      this.enterEmergencyActive(target);
      return { ...this.getState(), phaseChanged: true };
    }

    // If both are already Red (in ALL_RED), preserve safety buffer and enter EMERGENCY next
    if (this.lightA === 'R' && this.lightB === 'R') {
      this.phase = 'EMG_ALL_RED';
      this.mode = 'ALL_RED';
      this.remainingMs = Math.max(this.remainingMs, 800);
      this.phaseTotalMs = Math.max(this.remainingMs, DURATIONS.ALL_RED_EMG);
      return { ...this.getState(), phaseChanged: true };
    }

    // Otherwise, the opposing lane is Green or Yellow -> enter CLEARING first
    this.phase = 'EMG_CLEARING';
    this.mode = 'CLEARING';
    if (target === 'A') {
      this.lightA = 'R';
      this.lightB = 'Y';
    } else {
      this.lightA = 'Y';
      this.lightB = 'R';
    }
    const clearingDuration =
      otherLight === 'Y' ? Math.max(900, Math.min(this.remainingMs, DURATIONS.CLEARING)) : DURATIONS.CLEARING;
    this.remainingMs = clearingDuration;
    this.phaseTotalMs = DURATIONS.CLEARING;

    return { ...this.getState(), phaseChanged: true };
  }

  tick(deltaMs: number): DemoSnapshot {
    this.remainingMs -= deltaMs;
    if (this.remainingMs > 0) {
      return { ...this.getState(), phaseChanged: false };
    }

    // Phase transition
    switch (this.phase) {
      case 'NORMAL_A_GREEN':
        this.phase = 'NORMAL_A_YELLOW';
        this.lightA = 'Y';
        this.lightB = 'R';
        this.mode = 'NORMAL';
        this.lane = 'NONE';
        this.remainingMs = DURATIONS.YELLOW;
        this.phaseTotalMs = DURATIONS.YELLOW;
        break;

      case 'NORMAL_A_YELLOW':
        this.phase = 'NORMAL_ALL_RED_TO_B';
        this.lightA = 'R';
        this.lightB = 'R';
        this.mode = 'ALL_RED';
        this.lane = 'NONE';
        this.remainingMs = DURATIONS.ALL_RED_NORMAL;
        this.phaseTotalMs = DURATIONS.ALL_RED_NORMAL;
        break;

      case 'NORMAL_ALL_RED_TO_B':
        this.phase = 'NORMAL_B_GREEN';
        this.lastNormalCycle = 'B';
        this.lightA = 'R';
        this.lightB = 'G';
        this.mode = 'NORMAL';
        this.lane = 'NONE';
        this.remainingMs = DURATIONS.GREEN;
        this.phaseTotalMs = DURATIONS.GREEN;
        break;

      case 'NORMAL_B_GREEN':
        this.phase = 'NORMAL_B_YELLOW';
        this.lightA = 'R';
        this.lightB = 'Y';
        this.mode = 'NORMAL';
        this.lane = 'NONE';
        this.remainingMs = DURATIONS.YELLOW;
        this.phaseTotalMs = DURATIONS.YELLOW;
        break;

      case 'NORMAL_B_YELLOW':
        this.phase = 'NORMAL_ALL_RED_TO_A';
        this.lightA = 'R';
        this.lightB = 'R';
        this.mode = 'ALL_RED';
        this.lane = 'NONE';
        this.remainingMs = DURATIONS.ALL_RED_NORMAL;
        this.phaseTotalMs = DURATIONS.ALL_RED_NORMAL;
        break;

      case 'NORMAL_ALL_RED_TO_A':
        this.phase = 'NORMAL_A_GREEN';
        this.lastNormalCycle = 'A';
        this.lightA = 'G';
        this.lightB = 'R';
        this.mode = 'NORMAL';
        this.lane = 'NONE';
        this.remainingMs = DURATIONS.GREEN;
        this.phaseTotalMs = DURATIONS.GREEN;
        break;

      case 'EMG_CLEARING':
        this.phase = 'EMG_ALL_RED';
        this.lightA = 'R';
        this.lightB = 'R';
        this.mode = 'ALL_RED';
        this.lane = this.targetEmergencyLane ?? 'A';
        this.remainingMs = DURATIONS.ALL_RED_EMG;
        this.phaseTotalMs = DURATIONS.ALL_RED_EMG;
        break;

      case 'EMG_ALL_RED': {
        const target = this.targetEmergencyLane ?? 'A';
        this.enterEmergencyActive(target);
        break;
      }

      case 'EMG_ACTIVE': {
        // Emergency corridor finishes cleanly into yellow on the active lane -> normal opposite cycle
        const activeWasA = this.lightA === 'G';
        this.targetEmergencyLane = null;
        this.lane = 'NONE';
        this.mode = 'NORMAL';
        if (activeWasA) {
          this.phase = 'NORMAL_A_YELLOW';
          this.lastNormalCycle = 'A';
          this.lightA = 'Y';
          this.lightB = 'R';
        } else {
          this.phase = 'NORMAL_B_YELLOW';
          this.lastNormalCycle = 'B';
          this.lightA = 'R';
          this.lightB = 'Y';
        }
        this.remainingMs = DURATIONS.YELLOW;
        this.phaseTotalMs = DURATIONS.YELLOW;
        break;
      }
    }

    return { ...this.getState(), phaseChanged: true };
  }

  private enterEmergencyActive(target: 'A' | 'B'): void {
    this.phase = 'EMG_ACTIVE';
    this.mode = 'EMERGENCY';
    this.lane = target;
    this.lastNormalCycle = target;
    if (target === 'A') {
      this.lightA = 'G';
      this.lightB = 'R';
    } else {
      this.lightA = 'R';
      this.lightB = 'G';
    }
    this.remainingMs = DURATIONS.EMERGENCY;
    this.phaseTotalMs = DURATIONS.EMERGENCY;
  }
}
