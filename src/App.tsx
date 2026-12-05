import { useCallback, useEffect, useRef, useState } from 'react';
import { RadioTower } from 'lucide-react';
import { IntersectionCanvas } from './components/IntersectionCanvas';
import { TelemetrySidebar } from './components/TelemetrySidebar';
import { DemoStateMachine } from './services/demoStateMachine';
import {
  ArduinoSerialClient,
  formatStateLine,
  isWebSerialSupported,
  type ParsedStatePacket,
} from './services/serialProtocol';
import { SirenAudioController } from './services/sirenAudio';
import type { AmbulancePassedEvent } from './simulation/trafficEngine';
import type {
  EventLogEntry,
  IntersectionState,
  KpiStats,
  SerialLogEntry,
  V2ICommand,
} from './types/v2i';

function formatTime(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  const ms = String(now.getMilliseconds()).padStart(3, '0');
  return `${h}:${m}:${s}.${ms}`;
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function App() {
  const demoMachineRef = useRef<DemoStateMachine>(new DemoStateMachine());
  const serialClientRef = useRef<ArduinoSerialClient | null>(null);
  const sirenRef = useRef<SirenAudioController>(new SirenAudioController());

  const [intersectionState, setIntersectionState] = useState<IntersectionState>(() =>
    demoMachineRef.current.getState()
  );

  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [sirenEnabled, setSirenEnabled] = useState(false);

  const [kpi, setKpi] = useState<KpiStats>({
    passedAmbulances: 0,
    estimatedTimeSavedSec: 0,
    activeVehicles: 8,
    averageWaitSec: 0,
  });

  const [eventLogs, setEventLogs] = useState<EventLogEntry[]>(() => [
    {
      id: makeId(),
      timestamp: formatTime(),
      category: 'SYSTEM',
      message: 'V2I Dijital İkiz başlatıldı (Çevrimdışı Demo Modu aktif).',
    },
  ]);

  const [serialLogs, setSerialLogs] = useState<SerialLogEntry[]>([]);

  const serialSupported = isWebSerialSupported();

  // Track hardware phase max duration dynamically for smooth progress bar
  const hwPhaseTrackerRef = useRef<{
    signature: string;
    maxMs: number;
  }>({ signature: '', maxMs: 8000 });

  const prevPhaseSignatureRef = useRef<string>(
    `${intersectionState.mode}:${intersectionState.lane}:${intersectionState.lightA}:${intersectionState.lightB}`
  );

  const pushEventLog = useCallback(
    (category: EventLogEntry['category'], message: string) => {
      setEventLogs((prev) => [
        { id: makeId(), timestamp: formatTime(), category, message },
        ...prev.slice(0, 79),
      ]);
    },
    []
  );

  const pushSerialLog = useCallback(
    (direction: SerialLogEntry['direction'], raw: string, simulated = false) => {
      setSerialLogs((prev) => [
        { id: makeId(), timestamp: formatTime(), direction, raw, simulated },
        ...prev.slice(0, 89),
      ]);
    },
    []
  );

  // Log phase changes cleanly
  const checkAndLogPhaseChange = useCallback(
    (next: IntersectionState) => {
      const sig = `${next.mode}:${next.lane}:${next.lightA}:${next.lightB}`;
      if (sig === prevPhaseSignatureRef.current) return;
      prevPhaseSignatureRef.current = sig;

      if (next.mode === 'EMERGENCY') {
        pushEventLog(
          'PHASE',
          `YEŞİL KORİDOR AKTİF → Şerit ${next.lane} (A:${next.lightA} B:${next.lightB})`
        );
      } else if (next.mode === 'CLEARING') {
        pushEventLog(
          'PHASE',
          `KAVŞAK TAHLİYESİ → Şerit ${next.lane} öncesi sarı tahliye (A:${next.lightA} B:${next.lightB})`
        );
      } else if (next.mode === 'ALL_RED') {
        pushEventLog(
          'PHASE',
          `TÜM KAVŞAK KIRMIZI → Güvenlik boşaltma payı${next.lane !== 'NONE' ? ` (Hedef: Şerit ${next.lane})` : ''}`
        );
      } else {
        pushEventLog(
          'PHASE',
          `NORMAL TRAFİK → Şerit A:${next.lightA} | Şerit B:${next.lightB}`
        );
      }
    },
    [pushEventLog]
  );

  // Sync siren audio with EMERGENCY state
  useEffect(() => {
    sirenRef.current.setEmergencyActive(intersectionState.mode === 'EMERGENCY');
  }, [intersectionState.mode]);

  useEffect(() => {
    const siren = sirenRef.current;
    return () => {
      siren.dispose();
    };
  }, []);

  // Offline Demo Mode 150ms timer (mirrors Arduino hardware 150ms telemetry cycle)
  useEffect(() => {
    if (isConnected) return;

    const timer = window.setInterval(() => {
      const snapshot = demoMachineRef.current.tick(150);
      setIntersectionState(snapshot);
      if (snapshot.phaseChanged) {
        checkAndLogPhaseChange(snapshot);
      }
      pushSerialLog('RX', formatStateLine(snapshot), true);
    }, 150);

    return () => window.clearInterval(timer);
  }, [isConnected, checkAndLogPhaseChange, pushSerialLog]);

  const handlePacketFromArduino = useCallback(
    (packet: ParsedStatePacket) => {
      const sig = `${packet.mode}:${packet.lane}:${packet.lightA}:${packet.lightB}`;
      const tracker = hwPhaseTrackerRef.current;
      if (sig !== tracker.signature || packet.remainingMs > tracker.maxMs) {
        tracker.signature = sig;
        tracker.maxMs = Math.max(packet.remainingMs, 1000);
      }

      const nextState: IntersectionState = {
        ...packet,
        phaseTotalMs: tracker.maxMs,
        source: 'hardware',
        updatedAt: Date.now(),
      };

      setIntersectionState(nextState);
      checkAndLogPhaseChange(nextState);
    },
    [checkAndLogPhaseChange]
  );

  const handleConnect = useCallback(async () => {
    setConnectionError(null);
    setIsConnecting(true);

    const client = new ArduinoSerialClient({
      onPacket: (packet) => {
        handlePacketFromArduino(packet);
      },
      onRawLine: (rawLine) => {
        pushSerialLog('RX', rawLine, false);
      },
      onDisconnect: (reason) => {
        setIsConnected(false);
        serialClientRef.current = null;
        const resetDemo = demoMachineRef.current.reset();
        setIntersectionState(resetDemo);
        pushSerialLog('SYS', reason ?? 'Bağlantı sonlandı; Demo Modu devrede.');
        pushEventLog(
          'SYSTEM',
          `${reason ?? 'Seri port bağlantısı kesildi.'} Çevrimdışı Demo Modu devraldı.`
        );
      },
      onError: (msg) => {
        setConnectionError(msg);
        pushEventLog('ERROR', msg);
      },
    });

    try {
      await client.connect(9600);
      serialClientRef.current = client;
      setIsConnected(true);
      hwPhaseTrackerRef.current = { signature: '', maxMs: 8000 };
      pushSerialLog('SYS', 'USB Serial bağlı (9600 baud). Arduino STATE paketleri bekleniyor...');
      pushEventLog(
        'SYSTEM',
        'Arduino HIL bağlantısı kuruldu (9600 Baud). Kontrol donanıma devredildi.'
      );
    } catch (err) {
      const isUserCancel =
        err instanceof DOMException && err.name === 'NotFoundError';
      if (!isUserCancel) {
        const msg =
          err instanceof Error ? err.message : 'Seri port açılamadı.';
        setConnectionError(msg);
        pushEventLog('ERROR', `Bağlantı hatası: ${msg}`);
      }
    } finally {
      setIsConnecting(false);
    }
  }, [handlePacketFromArduino, pushEventLog, pushSerialLog]);

  const handleDisconnect = useCallback(async () => {
    if (serialClientRef.current) {
      await serialClientRef.current.disconnect();
    }
  }, []);

  const handleSendCommand = useCallback(
    async (cmd: V2ICommand) => {
      const cmdDesc =
        cmd === 'A'
          ? 'Şerit A Ambulans Yeşil Koridoru'
          : cmd === 'B'
            ? 'Şerit B Ambulans Yeşil Koridoru'
            : 'Normal Trafik Döngüsü';

      if (isConnected && serialClientRef.current) {
        try {
          await serialClientRef.current.sendCommand(cmd);
          pushSerialLog('TX', cmd, false);
          pushEventLog('TX', `Arduino'ya '${cmd}' komutu gönderildi (${cmdDesc}).`);
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Komut gönderilemedi.';
          setConnectionError(msg);
          pushEventLog('ERROR', `TX hatası ('${cmd}'): ${msg}`);
        }
      } else {
        const next = demoMachineRef.current.applyCommand(cmd);
        setIntersectionState(next);
        pushSerialLog('TX', cmd, true);
        pushEventLog('TX', `Demo komut '${cmd}' uygulandı (${cmdDesc}).`);
        if (next.phaseChanged) {
          checkAndLogPhaseChange(next);
        }
      }
    },
    [isConnected, checkAndLogPhaseChange, pushEventLog, pushSerialLog]
  );

  // Global keyboard shortcuts: A, B, N
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toUpperCase();
      if (key === 'A' || key === 'B' || key === 'N') {
        e.preventDefault();
        void handleSendCommand(key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSendCommand]);

  const handleToggleSiren = useCallback(() => {
    setSirenEnabled((prev) => {
      const next = !prev;
      sirenRef.current.setEnabled(next);
      pushEventLog(
        'SYSTEM',
        next
          ? 'Tarayıcı siren sesi etkinleştirildi.'
          : 'Tarayıcı siren sesi kapatıldı.'
      );
      return next;
    });
  }, [pushEventLog]);

  const handleStatsUpdate = useCallback(
    (stats: { activeVehicles: number; averageWaitSec: number }) => {
      setKpi((prev) => ({
        ...prev,
        activeVehicles: stats.activeVehicles,
        averageWaitSec: stats.averageWaitSec,
      }));
    },
    []
  );

  const handleAmbulancePassed = useCallback(
    (event: AmbulancePassedEvent) => {
      setKpi((prev) => ({
        ...prev,
        passedAmbulances: prev.passedAmbulances + 1,
        estimatedTimeSavedSec: Number(
          (prev.estimatedTimeSavedSec + event.estimatedSavedSec).toFixed(1)
        ),
      }));
      pushEventLog(
        'AMBULANCE',
        `Şerit ${event.lane} ambulansı kavşağı geçti (+${event.estimatedSavedSec.toFixed(1)} sn tasarruf).`
      );
    },
    [pushEventLog]
  );

  const handleClearLogs = useCallback(() => {
    setEventLogs([]);
    setSerialLogs([]);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0f17] text-slate-100 lg:h-screen lg:overflow-hidden">
      {/* Top Control Center Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0d131f]/90 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.18)]">
            <RadioTower className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-100 sm:text-base">
              Akıllı Kavşak Yönetimi — V2I Dijital İkiz (HIL) Kontrol Merkezi
            </h1>
            <p className="text-[11px] text-slate-400">
              Arduino UNO • Web Serial 9600 Baud • Gerçek Zamanlı Acil Geçiş Önceliği
            </p>
          </div>
        </div>

        <div className="hidden items-center gap-2 font-mono-tech text-[11px] text-slate-400 sm:flex">
          <span className="rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-1">
            RX: STATE,&lt;A&gt;,&lt;B&gt;,&lt;MODE&gt;,&lt;LANE&gt;,&lt;MS&gt;
          </span>
        </div>
      </header>

      {/* Main Split View: 2D Canvas Stage + Right Telemetry Sidebar */}
      <main className="flex flex-1 flex-col gap-3 p-3 lg:min-h-0 lg:flex-row">
        <div className="h-[460px] shrink-0 lg:h-full lg:flex-1 lg:min-w-0">
          <IntersectionCanvas
            intersectionState={intersectionState}
            onStatsUpdate={handleStatsUpdate}
            onAmbulancePassed={handleAmbulancePassed}
          />
        </div>

        <TelemetrySidebar
          state={intersectionState}
          kpi={kpi}
          isConnected={isConnected}
          isConnecting={isConnecting}
          serialSupported={serialSupported}
          connectionError={connectionError}
          sirenEnabled={sirenEnabled}
          eventLogs={eventLogs}
          serialLogs={serialLogs}
          onConnect={() => void handleConnect()}
          onDisconnect={() => void handleDisconnect()}
          onSendCommand={(cmd) => void handleSendCommand(cmd)}
          onToggleSiren={handleToggleSiren}
          onClearLogs={handleClearLogs}
        />
      </main>
    </div>
  );
}

export default App;
