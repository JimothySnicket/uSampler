import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { AudioEngine } from '../src/core/AudioEngine';

interface CaptureCardProps {
    engine: AudioEngine;
    connectionStatus: 'disconnected' | 'connecting' | 'connected';
    sourceTitle: string;
    isTabCapture: boolean;
    monitorMuted: boolean;
    isRecording: boolean;
    recordingSeconds: number;
    onSwitchTab: () => void;
    onToggleMonitorMute: () => void;
    onToggleRecord: () => void;
}

function formatTimer(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec % 1) * 10);
    return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

export const CaptureCard: React.FC<CaptureCardProps> = ({
    engine,
    connectionStatus,
    sourceTitle,
    isTabCapture,
    monitorMuted,
    isRecording,
    recordingSeconds,
    onSwitchTab,
    onToggleMonitorMute,
    onToggleRecord,
}) => {
    const [levelPct, setLevelPct] = useState(0);
    const smoothedRef = useRef(0);

    useEffect(() => {
        if (connectionStatus !== 'connected') {
            smoothedRef.current = 0;
            setLevelPct(0);
            return;
        }

        let rafId: number;
        const update = () => {
            const raw = engine.getInputLevel();
            // Gentle attack / decay for readable meter
            const target = Math.min(1, raw * 1.35);
            smoothedRef.current = target > smoothedRef.current
                ? smoothedRef.current * 0.45 + target * 0.55
                : smoothedRef.current * 0.84 + target * 0.16;
            setLevelPct(Math.round(smoothedRef.current * 100));
            rafId = requestAnimationFrame(update);
        };
        rafId = requestAnimationFrame(update);

        return () => cancelAnimationFrame(rafId);
    }, [engine, connectionStatus]);

    const isConnected = connectionStatus === 'connected';
    const isConnecting = connectionStatus === 'connecting';

    return (
        <section
            className="rounded-xl p-3.5 flex flex-col gap-3 transition-all"
            style={{
                background: 'var(--bg-card)',
                border: isRecording
                    ? '1px solid rgba(239, 68, 68, 0.55)'
                    : '1px solid var(--border)',
                boxShadow: isRecording
                    ? '0 0 0 1px rgba(239, 68, 68, 0.18), 0 8px 24px rgba(239, 68, 68, 0.08)'
                    : 'none',
            }}
        >
            {/* Source status row */}
            <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                            background: isConnected
                                ? 'var(--live)'
                                : isConnecting
                                    ? 'var(--brand)'
                                    : 'var(--text-muted)',
                            boxShadow: isConnected ? '0 0 8px rgba(34, 197, 94, 0.7)' : 'none',
                        }}
                    />
                    <span
                        className="text-xs font-medium truncate"
                        style={{ color: isConnected ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                        title={sourceTitle}
                    >
                        {isConnecting ? 'Connecting to tab…' : sourceTitle}
                    </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                    {isConnected && isTabCapture && (
                        <button
                            type="button"
                            onClick={onToggleMonitorMute}
                            className="w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer hover:bg-white/10"
                            style={{ color: monitorMuted ? 'var(--record)' : 'var(--text-muted)' }}
                            title={monitorMuted ? 'Unmute captured tab audio' : 'Mute captured tab audio'}
                        >
                            {monitorMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onSwitchTab}
                        disabled={isRecording}
                        className="text-[11.5px] px-1.5 py-0.5 rounded transition-colors cursor-pointer hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ color: 'var(--text-secondary)' }}
                    >
                        {isConnected ? 'Switch tab' : 'Choose tab'}
                    </button>
                </div>
            </div>

            {/* Live horizontal level meter */}
            <div
                className="h-1.5 rounded-full overflow-hidden p-[1px]"
                style={{ background: '#101217' }}
                title="Live tab audio level"
            >
                <div
                    className="h-full rounded-full transition-[width] duration-75 ease-linear"
                    style={{
                        width: `${levelPct}%`,
                        background: 'linear-gradient(90deg, #22c55e 0%, #22c55e 65%, #f5c518 85%, #ef4444 100%)',
                    }}
                />
            </div>

            {/* Primary Record / Stop button */}
            <button
                type="button"
                onClick={onToggleRecord}
                className="w-full h-11 rounded-[10px] font-semibold text-[13.5px] tracking-[-0.01em] flex items-center justify-center gap-2.5 cursor-pointer transition-all active:scale-[0.99]"
                style={{
                    background: isRecording ? 'var(--record)' : 'var(--text-primary)',
                    color: isRecording ? '#ffffff' : '#0d0e11',
                }}
            >
                {isRecording ? (
                    <>
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-white shrink-0" />
                        <span>Stop Recording</span>
                        <span
                            className="font-mono text-[12.5px] px-1.5 py-0.5 rounded-md ml-1"
                            style={{ background: 'rgba(0,0,0,0.22)' }}
                        >
                            {formatTimer(recordingSeconds)}
                        </span>
                    </>
                ) : (
                    <>
                        <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ background: 'var(--record)' }}
                        />
                        <span>Record Tab Audio</span>
                    </>
                )}
            </button>
        </section>
    );
};
