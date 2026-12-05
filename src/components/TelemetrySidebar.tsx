import { useState } from 'react';
import {
  Activity,
  Ambulance,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Radio,
  RotateCcw,
  ShieldAlert,
  Terminal,
  Trash2,
  Usb,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  EventLogEntry,
  IntersectionState,
  KpiStats,
  LightColor,
  SerialLogEntry,
  V2ICommand,
} from '../types/v2i';

interface TelemetrySidebarProps {
  state: IntersectionState;
  kpi: KpiStats;
  isConnected: boolean;
  isConnecting: boolean;
  serialSupported: boolean;
  connectionError: string | null;
  sirenEnabled: boolean;
  eventLogs: EventLogEntry[];
  serialLogs: SerialLogEntry[];
  onConnect: () => void;
  onDisconnect: () => void;
  onSendCommand: (cmd: V2ICommand) => void;
  onToggleSiren: () => void;
  onClearLogs: () => void;
}

function getPhaseDisplay(state: IntersectionState): {
  title: string;
  subtitle: string;
  badgeClass: string;
  barClass: string;
} {
  switch (state.mode) {
    case 'EMERGENCY':
      return {
        title: `YEŞİL KORİDOR — ŞERİT ${state.lane === 'B' ? 'B' : 'A'}`,
        subtitle:
          state.lane === 'B'
            ? 'Doğu-Batı acil geçiş önceliği aktif'
            : 'Kuzey-Güney acil geçiş önceliği aktif',
        badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
        barClass: 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.7)]',
      };
    case 'CLEARING':
      return {
        title: 'KAVŞAK TAHLİYESİ',
        subtitle:
          state.lane !== 'NONE'
            ? `Şerit ${state.lane} önceliği için sarı tahliye`
            : 'Diğer şerit sarı tahliye fazında',
        badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
        barClass: 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.7)]',
      };
    case 'ALL_RED':
      return {
        title: 'TÜM KAVŞAK KIRMIZI',
        subtitle:
          state.lane !== 'NONE'
            ? `Güvenlik payı — Şerit ${state.lane} açılıyor`
            : 'Kavşak içi güvenlik boşaltma payı',
        badgeClass: 'border-red-500/40 bg-red-500/15 text-red-300',
        barClass: 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.7)]',
      };
    case 'NORMAL':
    default:
      return {
        title: 'NORMAL TRAFİK',
        subtitle: 'Standart adaptif sinyalizasyon döngüsü',
        badgeClass: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
        barClass: 'bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.5)]',
      };
  }
}

function TrafficLightMini({ label, color }: { label: string; color: LightColor }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0b101b] px-3 py-2">
      <span className="font-mono-tech text-xs font-semibold text-slate-300">{label}</span>
      <div className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-[#070a11] px-2 py-1">
        <span
          className={`h-3 w-3 rounded-full transition-opacity duration-150 ${
            color === 'R'
              ? 'bg-red-500 shadow-[0_0_10px_#ef4444]'
              : 'bg-slate-800 opacity-50'
          }`}
          title="Kırmızı"
        />
        <span
          className={`h-3 w-3 rounded-full transition-opacity duration-150 ${
            color === 'Y'
              ? 'bg-amber-400 shadow-[0_0_10px_#f59e0b]'
              : 'bg-slate-800 opacity-50'
          }`}
          title="Sarı"
        />
        <span
          className={`h-3 w-3 rounded-full transition-opacity duration-150 ${
            color === 'G'
              ? 'bg-emerald-400 shadow-[0_0_10px_#22c55e]'
              : 'bg-slate-800 opacity-50'
          }`}
          title="Yeşil"
        />
      </div>
    </div>
  );
}

export function TelemetrySidebar({
  state,
  kpi,
  isConnected,
  isConnecting,
  serialSupported,
  connectionError,
  sirenEnabled,
  eventLogs,
  serialLogs,
  onConnect,
  onDisconnect,
  onSendCommand,
  onToggleSiren,
  onClearLogs,
}: TelemetrySidebarProps) {
  const [activeLogTab, setActiveLogTab] = useState<'events' | 'serial'>('events');
  const [serialPanelOpen, setSerialPanelOpen] = useState(true);

  const phase = getPhaseDisplay(state);
  const progressRatio =
    state.phaseTotalMs > 0
      ? Math.max(0, Math.min(1, state.remainingMs / state.phaseTotalMs))
      : 0;
  const remainingSec = (state.remainingMs / 1000).toFixed(1);

  return (
    <aside className="flex h-full w-full flex-col gap-3 overflow-y-auto pr-0.5 custom-scrollbar lg:w-[400px] lg:shrink-0 xl:w-[420px]">
      {/* 1. Bağlantı & Ses Kartı */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101622] p-3.5 shadow-lg">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              Donanım Bağlantısı
            </h2>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              isConnected
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isConnected
                  ? 'animate-pulse bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : 'bg-amber-400'
              }`}
            />
            {isConnected ? 'Canlı HIL — 9600 Baud' : 'Demo Modu'}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isConnected ? (
            <button
              type="button"
              onClick={onDisconnect}
              className="btn-tactile flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2.5 text-sm font-semibold text-red-200"
            >
              <Usb className="h-4 w-4" />
              Bağlantıyı Kes
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              disabled={!serialSupported || isConnecting}
              className="btn-tactile flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-500/45 bg-sky-500/20 px-3 py-2.5 text-sm font-semibold text-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Usb className="h-4 w-4 text-sky-300" />
              {isConnecting
                ? 'Port Açılıyor...'
                : "Arduino'ya Bağlan (USB Serial)"}
            </button>
          )}

          {/* Optional Browser Siren Toggle (Default OFF) */}
          <button
            type="button"
            onClick={onToggleSiren}
            title={
              sirenEnabled
                ? 'Tarayıcı siren sesini kapat'
                : 'Tarayıcı siren sesini aç (Arduino buzzer ile çakışmaması için varsayılan kapalı)'
            }
            aria-label="Tarayıcı siren sesi aç/kapat"
            className={`btn-tactile flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
              sirenEnabled
                ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700/80 bg-slate-800/70 text-slate-400'
            }`}
          >
            {sirenEnabled ? (
              <Volume2 className="h-4 w-4 text-emerald-300" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">{sirenEnabled ? 'Ses Açık' : 'Ses Kapalı'}</span>
          </button>
        </div>

        {!serialSupported && (
          <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200/90">
            Web Serial API bu tarayıcıda desteklenmiyor. Canlı Arduino bağlantısı için Chrome veya Edge (localhost) kullanın.
          </p>
        )}

        {connectionError && (
          <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200">
            {connectionError}
          </p>
        )}
      </section>

      {/* 2. Canlı Faz Kartı */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101622] p-3.5 shadow-lg">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              Canlı Faz Durumu
            </h2>
          </div>
          <span className="font-mono-tech text-lg font-bold text-slate-100 tabular-nums">
            {remainingSec} <span className="text-xs font-normal text-slate-400">sn</span>
          </span>
        </div>

        <div className={`rounded-xl border px-3 py-2.5 ${phase.badgeClass}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold tracking-wide">{phase.title}</span>
            {state.mode === 'EMERGENCY' && (
              <Ambulance className="h-4 w-4 shrink-0 animate-pulse" />
            )}
            {state.mode === 'ALL_RED' && (
              <ShieldAlert className="h-4 w-4 shrink-0 animate-pulse" />
            )}
          </div>
          <p className="mt-0.5 text-[11px] opacity-85">{phase.subtitle}</p>
        </div>

        {/* GPU-composited progress bar using scaleX */}
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
          <div
            className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-out ${phase.barClass}`}
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>

        {/* Şerit A / Şerit B Live Signal Indicators */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <TrafficLightMini label="ŞERİT A (K-G)" color={state.lightA} />
          <TrafficLightMini label="ŞERİT B (D-B)" color={state.lightB} />
        </div>
      </section>

      {/* 3. V2I Manuel Kontrol */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101622] p-3.5 shadow-lg">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-amber-400" />
            <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              V2I Manuel Kontrol
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">Kısayol: A / B / N</span>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onSendCommand('A')}
            className={`btn-tactile flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left ${
              state.lane === 'A' && state.mode !== 'NORMAL'
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                : 'border-slate-700/80 bg-[#141c2b] text-slate-200'
            }`}
          >
            <span className="flex items-center gap-2.5 text-xs font-bold tracking-wide sm:text-sm">
              <Ambulance className="h-4 w-4 text-emerald-400" />
              ŞERİT A AMBULANS (A)
            </span>
            <kbd className="font-mono-tech rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
              A
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => onSendCommand('B')}
            className={`btn-tactile flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left ${
              state.lane === 'B' && state.mode !== 'NORMAL'
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                : 'border-slate-700/80 bg-[#141c2b] text-slate-200'
            }`}
          >
            <span className="flex items-center gap-2.5 text-xs font-bold tracking-wide sm:text-sm">
              <Ambulance className="h-4 w-4 text-cyan-400" />
              ŞERİT B AMBULANS (B)
            </span>
            <kbd className="font-mono-tech rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
              B
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => onSendCommand('N')}
            className={`btn-tactile flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2 text-left ${
              state.mode === 'NORMAL'
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-100'
                : 'border-slate-700/80 bg-[#141c2b] text-slate-300'
            }`}
          >
            <span className="flex items-center gap-2.5 text-xs font-bold tracking-wide sm:text-sm">
              <RotateCcw className="h-4 w-4 text-sky-400" />
              NORMAL MOD (N)
            </span>
            <kbd className="font-mono-tech rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
              N
            </kbd>
          </button>
        </div>
      </section>

      {/* 4. Canlı İstatistikler (KPI) */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101622] p-3.5 shadow-lg">
        <div className="mb-2.5 flex items-center gap-2">
          <Activity className="h-4 w-4 text-sky-400" />
          <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
            Canlı Telemetri (KPI)
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-slate-800/90 bg-[#0b101b] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Geçen Ambulans</span>
              <Ambulance className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="font-mono-tech mt-1 text-xl font-bold text-emerald-300 tabular-nums">
              {kpi.passedAmbulances}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0b101b] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Kazanılan Süre</span>
              <Zap className="h-3.5 w-3.5 text-amber-400" />
            </div>
            <div className="font-mono-tech mt-1 text-xl font-bold text-amber-300 tabular-nums">
              {kpi.estimatedTimeSavedSec.toFixed(1)}
              <span className="ml-1 text-xs font-normal text-slate-400">sn</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0b101b] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Aktif Araç</span>
              <Car className="h-3.5 w-3.5 text-sky-400" />
            </div>
            <div className="font-mono-tech mt-1 text-xl font-bold text-slate-100 tabular-nums">
              {kpi.activeVehicles}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0b101b] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Ort. Bekleme</span>
              <Clock className="h-3.5 w-3.5 text-violet-400" />
            </div>
            <div className="font-mono-tech mt-1 text-xl font-bold text-slate-100 tabular-nums">
              {kpi.averageWaitSec.toFixed(1)}
              <span className="ml-1 text-xs font-normal text-slate-400">sn</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Canlı Olay Günlüğü + Açılıp Kapanabilir Ham Seri Akışı (TX/RX) */}
      <section className="flex min-h-[210px] flex-1 flex-col rounded-2xl border border-slate-800/90 bg-[#101622] p-3.5 shadow-lg">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0b101b] p-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveLogTab('events');
                setSerialPanelOpen(true);
              }}
              className={`btn-tactile cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                activeLogTab === 'events'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Olay Günlüğü
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveLogTab('serial');
                setSerialPanelOpen(true);
              }}
              className={`btn-tactile flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                activeLogTab === 'serial'
                  ? 'bg-slate-800 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="h-3 w-3" />
              Ham Serial Akışı (TX/RX)
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onClearLogs}
              title="Günlüğü temizle"
              className="btn-tactile cursor-pointer rounded-lg border border-slate-800 bg-[#0b101b] p-1.5 text-slate-400 hover:text-slate-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSerialPanelOpen((v) => !v)}
              title={serialPanelOpen ? 'Paneli daralt' : 'Paneli aç'}
              className="btn-tactile cursor-pointer rounded-lg border border-slate-800 bg-[#0b101b] p-1.5 text-slate-400 hover:text-slate-200"
            >
              {serialPanelOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {serialPanelOpen && (
          <div className="panel-reveal flex-1 overflow-y-auto rounded-xl border border-slate-800/80 bg-[#090d16] p-2.5 custom-scrollbar">
            {activeLogTab === 'events' ? (
              eventLogs.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Henüz V2I olayı kaydedilmedi.
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {eventLogs.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-start gap-2 border-b border-slate-800/50 pb-1.5 text-[11px] last:border-none last:pb-0"
                    >
                      <span className="font-mono-tech shrink-0 text-[10px] text-slate-500">
                        {entry.timestamp}
                      </span>
                      <span
                        className={`font-mono-tech shrink-0 rounded px-1.5 py-0.2 text-[10px] font-bold ${
                          entry.category === 'AMBULANCE'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : entry.category === 'TX'
                              ? 'bg-sky-500/20 text-sky-300'
                              : entry.category === 'ERROR'
                                ? 'bg-red-500/20 text-red-300'
                                : entry.category === 'PHASE'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {entry.category}
                      </span>
                      <span className="leading-snug text-slate-200">{entry.message}</span>
                    </li>
                  ))}
                </ul>
              )
            ) : serialLogs.length === 0 ? (
              <div className="py-6 text-center font-mono-tech text-xs text-slate-500">
                Seri port akışı bekleniyor...
              </div>
            ) : (
              <ul className="space-y-1 font-mono-tech text-[11px]">
                {serialLogs.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-2">
                    <span className="shrink-0 text-[10px] text-slate-600">
                      {entry.timestamp}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1 text-[10px] font-bold ${
                        entry.direction === 'TX'
                          ? 'bg-amber-500/20 text-amber-300'
                          : entry.direction === 'SYS'
                            ? 'bg-slate-800 text-slate-400'
                            : entry.simulated
                              ? 'bg-cyan-500/15 text-cyan-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {entry.simulated && entry.direction === 'RX'
                        ? 'SIM'
                        : entry.direction}
                    </span>
                    <span className="truncate text-slate-300">{entry.raw}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </aside>
  );
}
