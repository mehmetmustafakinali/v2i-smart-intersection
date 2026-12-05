import type {
  EmergencyLane,
  IntersectionMode,
  IntersectionState,
  LightColor,
  V2ICommand,
} from '../types/v2i';
import type { WebSerialPort } from '../types/webSerial';

export interface ParsedStatePacket {
  lightA: LightColor;
  lightB: LightColor;
  mode: IntersectionMode;
  lane: EmergencyLane;
  remainingMs: number;
}

const VALID_LIGHTS = new Set<LightColor>(['R', 'Y', 'G']);
const VALID_MODES = new Set<IntersectionMode>([
  'NORMAL',
  'CLEARING',
  'ALL_RED',
  'EMERGENCY',
]);
const VALID_LANES = new Set<EmergencyLane>(['NONE', 'A', 'B']);

/**
 * Parses a single serial line matching:
 * STATE,<lightA>,<lightB>,<mode>,<lane>,<remainingMs>
 */
export function parseStateLine(rawLine: string): ParsedStatePacket | null {
  const trimmed = rawLine.trim();
  if (!trimmed.startsWith('STATE,')) {
    return null;
  }

  const parts = trimmed.split(',');
  if (parts.length !== 6) {
    return null;
  }

  const [, rawA, rawB, rawMode, rawLane, rawMs] = parts;
  const lightA = rawA.trim() as LightColor;
  const lightB = rawB.trim() as LightColor;
  const mode = rawMode.trim() as IntersectionMode;
  const lane = rawLane.trim() as EmergencyLane;
  const remainingMs = Number.parseInt(rawMs.trim(), 10);

  if (
    !VALID_LIGHTS.has(lightA) ||
    !VALID_LIGHTS.has(lightB) ||
    !VALID_MODES.has(mode) ||
    !VALID_LANES.has(lane) ||
    !Number.isFinite(remainingMs) ||
    remainingMs < 0
  ) {
    return null;
  }

  return {
    lightA,
    lightB,
    mode,
    lane,
    remainingMs,
  };
}

export function formatStateLine(state: Pick<IntersectionState, 'lightA' | 'lightB' | 'mode' | 'lane' | 'remainingMs'>): string {
  return `STATE,${state.lightA},${state.lightB},${state.mode},${state.lane},${Math.max(0, Math.round(state.remainingMs))}`;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator && Boolean(navigator.serial);
}

export interface SerialConnectionCallbacks {
  onPacket: (packet: ParsedStatePacket, rawLine: string) => void;
  onRawLine: (rawLine: string) => void;
  onDisconnect: (reason?: string) => void;
  onError: (message: string) => void;
}

export class ArduinoSerialClient {
  private port: WebSerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private readLoopActive = false;
  private decoder = new TextDecoder('utf-8');
  private encoder = new TextEncoder();
  private lineBuffer = '';
  private callbacks: SerialConnectionCallbacks;
  private disconnectHandler: (() => void) | null = null;

  constructor(callbacks: SerialConnectionCallbacks) {
    this.callbacks = callbacks;
  }

  get isConnected(): boolean {
    return this.port !== null && this.readLoopActive;
  }

  async connect(baudRate = 9600): Promise<void> {
    if (!navigator.serial) {
      throw new Error('Tarayıcınız Web Serial API desteklemiyor (Chrome/Edge localhost gerekli).');
    }

    const selectedPort = await navigator.serial.requestPort();
    await selectedPort.open({ baudRate });

    this.port = selectedPort;
    this.lineBuffer = '';
    this.readLoopActive = true;

    this.disconnectHandler = () => {
      void this.cleanup('USB seri port bağlantısı fiziksel olarak kesildi.');
    };
    selectedPort.addEventListener('disconnect', this.disconnectHandler);

    void this.startReadLoop(selectedPort);
  }

  private async startReadLoop(port: WebSerialPort): Promise<void> {
    if (!port.readable) {
      await this.cleanup('Seri port okuma akışı açılamadı.');
      return;
    }

    try {
      const reader = port.readable.getReader();
      this.reader = reader;
      while (this.readLoopActive) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        if (value) {
          const chunk = this.decoder.decode(value, { stream: true });
          this.processChunk(chunk);
        }
      }
    } catch (err) {
      if (this.readLoopActive) {
        const msg = err instanceof Error ? err.message : 'Bilinmeyen okuma hatası';
        this.callbacks.onError(`Seri port okuma hatası: ${msg}`);
      }
    } finally {
      await this.cleanup();
    }
  }

  private processChunk(chunk: string): void {
    this.lineBuffer += chunk;
    let newlineIndex = this.lineBuffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const rawLine = this.lineBuffer.slice(0, newlineIndex).replace(/\r$/, '');
      this.lineBuffer = this.lineBuffer.slice(newlineIndex + 1);
      if (rawLine.trim().length > 0) {
        this.callbacks.onRawLine(rawLine);
        const packet = parseStateLine(rawLine);
        if (packet) {
          this.callbacks.onPacket(packet, rawLine);
        }
      }
      newlineIndex = this.lineBuffer.indexOf('\n');
    }
  }

  async sendCommand(cmd: V2ICommand): Promise<void> {
    if (!this.port || !this.port.writable) {
      throw new Error('Aktif seri port bağlantısı yok.');
    }

    const writer = this.port.writable.getWriter();
    try {
      const bytes = this.encoder.encode(cmd);
      await writer.write(bytes);
    } finally {
      writer.releaseLock();
    }
  }

  async disconnect(): Promise<void> {
    await this.cleanup('Kullanıcı tarafından bağlantı kesildi.');
  }

  private async cleanup(reason?: string): Promise<void> {
    const wasConnected = this.port !== null || this.readLoopActive;
    this.readLoopActive = false;

    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
        // Ignore cancel errors during shutdown
      }
      try {
        this.reader.releaseLock();
      } catch {
        // Ignore lock release errors
      }
      this.reader = null;
    }

    if (this.port) {
      if (this.disconnectHandler) {
        this.port.removeEventListener('disconnect', this.disconnectHandler);
        this.disconnectHandler = null;
      }
      try {
        await this.port.close();
      } catch {
        // Ignore close errors if already closed
      }
      this.port = null;
    }

    this.lineBuffer = '';
    if (wasConnected) {
      this.callbacks.onDisconnect(reason);
    }
  }
}
