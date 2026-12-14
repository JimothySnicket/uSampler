import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Scissors, ZoomIn, ZoomOut } from 'lucide-react';
import { AudioEngine } from '../src/core/AudioEngine';
import { Region, Sample } from '../types';

interface WaveformTrimProps {
    sample: Sample | null;
    region: Region;
    isPlaying: boolean;
    isRecording: boolean;
    playheadFraction: number; // 0..1 across full buffer
    dragFormatLabel: string;
    engine: AudioEngine;
    onRegionChange: (region: Region) => void;
    onResetRegion: () => void;
    onApplyTrim: (declick: boolean) => void;
    onDragStartClip: (e: React.DragEvent, sample: Sample) => void;
}

function formatSec(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec % 1) * 10);
    return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

export const WaveformTrim: React.FC<WaveformTrimProps> = ({
    sample,
    region,
    isPlaying,
    isRecording,
    playheadFraction,
    dragFormatLabel,
    engine,
    onRegionChange,
    onResetRegion,
    onApplyTrim,
    onDragStartClip,
}) => {
    const trackRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const livePeaksRef = useRef<number[]>([]);

    const [zoom, setZoom] = useState(1);
    const [scrollStart, setScrollStart] = useState(0); // 0 .. (1 - 1/zoom)
    const [declick, setDeclick] = useState(true);

    // Reset zoom/scroll when switching clip or buffer length changes
    useEffect(() => {
        setZoom(1);
        setScrollStart(0);
    }, [sample?.id, sample?.buffer]);

    const visibleSpan = 1 / zoom;
    const clampedScroll = Math.max(0, Math.min(1 - visibleSpan, scrollStart));
    const visibleEnd = clampedScroll + visibleSpan;

    // Convert normalized audio position (0..1) to % inside current viewport
    const toViewPct = useCallback(
        (norm: number) => ((norm - clampedScroll) / visibleSpan) * 100,
        [clampedScroll, visibleSpan]
    );

    // Compute high-resolution peaks strictly for the visible zoomed slice
    const peaks = useMemo(() => {
        const buffer = sample?.buffer;
        if (!buffer) return [];
        const barCount = 220;
        const channel = buffer.getChannelData(0);
        const startIdx = Math.floor(clampedScroll * channel.length);
        const endIdx = Math.min(channel.length, Math.ceil(visibleEnd * channel.length));
        const sliceLen = Math.max(1, endIdx - startIdx);
        const step = sliceLen / barCount;
        const out: number[] = new Array(barCount);

        for (let i = 0; i < barCount; i++) {
            const s = startIdx + Math.floor(i * step);
            const e = Math.min(channel.length, startIdx + Math.max(s - startIdx + 1, Math.floor((i + 1) * step)));
            let max = 0;
            const stride = Math.max(1, Math.floor((e - s) / 48));
            for (let j = s; j < e; j += stride) {
                const v = Math.abs(channel[j]);
                if (v > max) max = v;
            }
            out[i] = max;
        }
        return out;
    }, [sample?.buffer, clampedScroll, visibleEnd]);

    useEffect(() => {
        if (isRecording) {
            livePeaksRef.current = [];
        }
    }, [isRecording]);

    // Live rolling waveform while recording
    useEffect(() => {
        if (!isRecording) return;
        let rafId: number;
        const drawLive = () => {
            const box = trackRef.current;
            const canvas = canvasRef.current;
            if (!box || !canvas) return;

            const level = engine.getInputLevel();
            livePeaksRef.current.push(Math.min(1, level * 1.4));
            if (livePeaksRef.current.length > 160) {
                livePeaksRef.current.shift();
            }

            const rect = box.getBoundingClientRect();
            const dpr = window.devicePixelRatio || 1;
            canvas.width = Math.max(1, Math.floor(rect.width * dpr));
            canvas.height = Math.max(1, Math.floor(rect.height * dpr));
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            ctx.scale(dpr, dpr);
            ctx.clearRect(0, 0, rect.width, rect.height);

            const midY = rect.height / 2;
            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.beginPath();
            ctx.moveTo(0, midY);
            ctx.lineTo(rect.width, midY);
            ctx.stroke();

            const arr = livePeaksRef.current;
            const barStep = rect.width / 160;
            ctx.fillStyle = '#ef4444';
            for (let i = 0; i < arr.length; i++) {
                const h = Math.max(3, arr[i] * (rect.height * 0.8));
                const x = rect.width - (arr.length - i) * barStep;
                ctx.beginPath();
                ctx.roundRect(x, midY - h / 2, Math.max(1.5, barStep * 0.62), h, 1.5);
                ctx.fill();
            }

            rafId = requestAnimationFrame(drawLive);
        };
        rafId = requestAnimationFrame(drawLive);
        return () => cancelAnimationFrame(rafId);
    }, [isRecording, engine]);

    // Static clip waveform (zoom-aware)
    useEffect(() => {
        if (isRecording || !sample?.buffer) return;

        const renderStatic = () => {
            const box = trackRef.current;
            const canvas = canvasRef.current;
            if (!box || !canvas) return;

            const rect = box.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return;
            const dpr = window.devicePixelRatio || 1;
            canvas.width = Math.floor(rect.width * dpr);
            canvas.height = Math.floor(rect.height * dpr);
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            ctx.scale(dpr, dpr);
            ctx.clearRect(0, 0, rect.width, rect.height);

            // Subtle waveform area sits slightly below top grip strip
            const topPad = 18;
            const bottomPad = 6;
            const drawH = rect.height - topPad - bottomPad;
            const midY = topPad + drawH / 2;

            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.beginPath();
            ctx.moveTo(0, midY);
            ctx.lineTo(rect.width, midY);
            ctx.stroke();

            const count = peaks.length;
            if (count === 0) return;

            const barStep = rect.width / count;
            const barWidth = Math.max(1.3, barStep * 0.65);

            const activeColor = sample.stemTag === 'vocals'
                ? '#a78bfa'
                : sample.stemTag === 'instrumental'
                    ? '#38bdf8'
                    : '#f5c518';
            const dimColor = sample.stemTag === 'vocals'
                ? 'rgba(167, 139, 250, 0.22)'
                : sample.stemTag === 'instrumental'
                    ? 'rgba(56, 189, 248, 0.22)'
                    : 'rgba(245, 197, 24, 0.2)';

            for (let i = 0; i < count; i++) {
                const normPos = clampedScroll + (i / count) * visibleSpan;
                const inSelection = normPos >= region.start && normPos <= region.end;
                const amp = Math.max(0.03, peaks[i]);
                const h = Math.max(2.5, amp * (drawH * 0.88));
                ctx.fillStyle = inSelection ? activeColor : dimColor;
                ctx.beginPath();
                ctx.roundRect(i * barStep + (barStep - barWidth) / 2, midY - h / 2, barWidth, h, 1);
                ctx.fill();
            }
        };

        renderStatic();
        const observer = new ResizeObserver(renderStatic);
        if (trackRef.current) observer.observe(trackRef.current);
        return () => observer.disconnect();
    }, [isRecording, sample?.buffer, sample?.stemTag, peaks, region.start, region.end, clampedScroll, visibleSpan]);

    // Scroll-wheel zoom toward mouse cursor (Shift+wheel or horizontal wheel pans)
    const handleWheel = useCallback(
        (e: React.WheelEvent) => {
            if (isRecording || !sample?.buffer) return;
            const box = trackRef.current;
            if (!box) return;

            // Pan horizontally if Shift held or trackpad horizontal swipe
            if (zoom > 1 && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
                e.preventDefault();
                const delta = (e.deltaX || e.deltaY) * 0.0008 * visibleSpan;
                setScrollStart((prev) => Math.max(0, Math.min(1 - visibleSpan, prev + delta)));
                return;
            }

            e.preventDefault();
            const rect = box.getBoundingClientRect();
            const mouseFrac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const anchorAudio = clampedScroll + mouseFrac * visibleSpan;

            const factor = e.deltaY < 0 ? 1.35 : 1 / 1.35;
            const nextZoom = Math.max(1, Math.min(20, zoom * factor));
            const nextSpan = 1 / nextZoom;
            const nextScroll = Math.max(0, Math.min(1 - nextSpan, anchorAudio - mouseFrac * nextSpan));

            setZoom(nextZoom);
            setScrollStart(nextScroll);
        },
        [isRecording, sample?.buffer, zoom, clampedScroll, visibleSpan]
    );

    const stepZoom = (factor: number) => {
        const centerAudio = clampedScroll + visibleSpan / 2;
        const nextZoom = Math.max(1, Math.min(20, zoom * factor));
        const nextSpan = 1 / nextZoom;
        setZoom(nextZoom);
        setScrollStart(Math.max(0, Math.min(1 - nextSpan, centerAudio - nextSpan / 2)));
    };

    const startHandleDrag = (side: 'start' | 'end') => (e: React.PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const box = trackRef.current;
        if (!box) return;

        const minGap = Math.max(0.002, 0.015 / zoom);

        const onMove = (ev: PointerEvent) => {
            const rect = box.getBoundingClientRect();
            const viewFrac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
            const audioPos = Math.max(0, Math.min(1, clampedScroll + viewFrac * visibleSpan));
            if (side === 'start') {
                onRegionChange({ start: Math.min(audioPos, region.end - minGap), end: region.end });
            } else {
                onRegionChange({ start: region.start, end: Math.max(audioPos, region.start + minGap) });
            }
        };

        const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    const isTrimmed = !isRecording && (region.start > 0.002 || region.end < 0.998);
    const totalDuration = sample?.buffer?.duration || 0;
    const selStart = totalDuration * region.start;
    const selEnd = totalDuration * region.end;

    const leftPct = toViewPct(region.start);
    const rightPct = toViewPct(region.end);
    const playheadPct = toViewPct(playheadFraction);

    const shadeLeftPct = Math.max(0, Math.min(100, leftPct));
    const shadeRightPct = Math.max(0, Math.min(100, 100 - rightPct));

    return (
        <div className="flex flex-col gap-2">
            {/* Taller waveform box with top header rail for surgical cut tabs + zoom */}
            <div
                onWheel={handleWheel}
                className="relative h-[156px] rounded-[10px] select-none overflow-hidden"
                style={{ background: '#101217', border: '1px solid var(--border)' }}
            >
                <div ref={trackRef} className="relative w-full h-full">
                    <canvas
                        ref={canvasRef}
                        draggable={Boolean(!isRecording && sample?.buffer)}
                        onDragStart={(e) => {
                            if (sample && !isRecording) onDragStartClip(e, sample);
                        }}
                        title={!isRecording && sample?.buffer ? `Drag waveform out as ${dragFormatLabel} · Scroll to zoom` : undefined}
                        className={`w-full h-full block ${!isRecording && sample?.buffer ? 'cursor-grab active:cursor-grabbing' : ''}`}
                    />

                    {isRecording && (
                        <div
                            className="absolute top-2.5 left-2.5 flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full"
                            style={{ background: 'rgba(239, 68, 68, 0.2)', color: '#fca5a5' }}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                            Recording live…
                        </div>
                    )}

                    {!isRecording && sample?.buffer && (
                        <>
                            {/* Subtle top rail where the slim handle tabs sit */}
                            <div
                                className="absolute top-0 left-0 right-0 h-[18px] pointer-events-none"
                                style={{ background: 'rgba(255,255,255,0.025)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}
                            />

                            {/* Dimmed outer areas */}
                            {shadeLeftPct > 0 && (
                                <div
                                    className="absolute top-0 bottom-0 left-0 pointer-events-none"
                                    style={{ width: `${shadeLeftPct}%`, background: 'rgba(8, 9, 12, 0.68)' }}
                                />
                            )}
                            {shadeRightPct > 0 && (
                                <div
                                    className="absolute top-0 bottom-0 right-0 pointer-events-none"
                                    style={{ width: `${shadeRightPct}%`, background: 'rgba(8, 9, 12, 0.68)' }}
                                />
                            )}

                            {/* Playhead */}
                            {isPlaying && playheadPct >= 0 && playheadPct <= 100 && (
                                <div
                                    className="absolute top-[18px] bottom-0 w-[1.5px] pointer-events-none z-20"
                                    style={{
                                        left: `${playheadPct}%`,
                                        background: '#ffffff',
                                        boxShadow: '0 0 8px rgba(255,255,255,0.85)',
                                    }}
                                />
                            )}

                            {/* Left Surgical Cut Line + Compact Top Grab Tab */}
                            {leftPct >= -2 && leftPct <= 102 && (
                                <div
                                    onPointerDown={startHandleDrag('start')}
                                    className="group absolute top-0 bottom-0 w-4 -translate-x-1/2 cursor-ew-resize z-30 touch-none"
                                    style={{ left: `${leftPct}%` }}
                                    title="Drag to crop start"
                                >
                                    {/* Crisp 2px cut line — never obscures the waveform behind it */}
                                    <div
                                        className="absolute top-[16px] bottom-0 left-1/2 -translate-x-1/2 w-[2px]"
                                        style={{ background: 'var(--brand)', boxShadow: '0 0 6px rgba(245, 197, 24, 0.5)' }}
                                    />
                                    {/* Neat top flag tab facing inward (right) */}
                                    <div
                                        className="absolute top-0 left-1/2 h-[18px] w-[15px] rounded-br-[6px] flex items-center justify-center shadow"
                                        style={{ background: 'var(--brand)', color: '#111215' }}
                                    >
                                        <span className="text-[10px] font-bold leading-none">›</span>
                                    </div>
                                </div>
                            )}

                            {/* Right Surgical Cut Line + Compact Top Grab Tab */}
                            {rightPct >= -2 && rightPct <= 102 && (
                                <div
                                    onPointerDown={startHandleDrag('end')}
                                    className="group absolute top-0 bottom-0 w-4 -translate-x-1/2 cursor-ew-resize z-30 touch-none"
                                    style={{ left: `${rightPct}%` }}
                                    title="Drag to crop end"
                                >
                                    <div
                                        className="absolute top-[16px] bottom-0 left-1/2 -translate-x-1/2 w-[2px]"
                                        style={{ background: 'var(--brand)', boxShadow: '0 0 6px rgba(245, 197, 24, 0.5)' }}
                                    />
                                    {/* Neat top flag tab facing inward (left) */}
                                    <div
                                        className="absolute top-0 right-1/2 h-[18px] w-[15px] rounded-bl-[6px] flex items-center justify-center shadow"
                                        style={{ background: 'var(--brand)', color: '#111215' }}
                                    >
                                        <span className="text-[10px] font-bold leading-none">‹</span>
                                    </div>
                                </div>
                            )}

                            {/* Compact Zoom Controls (bottom-left) */}
                            <div
                                className="absolute bottom-2 left-2 flex items-center gap-0.5 rounded-md px-1 py-0.5 z-20"
                                style={{ background: 'rgba(16, 18, 23, 0.88)', border: '1px solid var(--border)' }}
                            >
                                <button
                                    type="button"
                                    disabled={zoom <= 1}
                                    onClick={() => stepZoom(1 / 1.6)}
                                    className="w-5 h-5 flex items-center justify-center rounded hover:bg-white/10 cursor-pointer disabled:opacity-30 disabled:cursor-default"
                                    style={{ color: 'var(--text-secondary)' }}
                                    title="Zoom out"
                                >
                                    <ZoomOut className="w-3 h-3" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { setZoom(1); setScrollStart(0); }}
                                    className="px-1 font-mono text-[10px] cursor-pointer hover:text-white"
                                    style={{ color: zoom > 1 ? 'var(--brand)' : 'var(--text-muted)' }}
                                    title="Reset zoom"
                                >
                                    {zoom.toFixed(zoom >= 10 ? 0 : 1)}×
                                </button>
                                <button
                                    type="button"
                                    disabled={zoom >= 20}
                                    onClick={() => stepZoom(1.6)}
                                    className="w-5 h-5 flex items-center justify-center rounded hover:bg-white/10 cursor-pointer disabled:opacity-30 disabled:cursor-default"
                                    style={{ color: 'var(--text-secondary)' }}
                                    title="Zoom in (or scroll wheel)"
                                >
                                    <ZoomIn className="w-3 h-3" />
                                </button>
                            </div>

                            {!isTrimmed && (
                                <div
                                    className="absolute bottom-2 right-2 flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full pointer-events-none z-10"
                                    style={{ background: 'rgba(16, 18, 23, 0.88)', color: 'var(--text-muted)' }}
                                >
                                    Scroll to zoom · Wave drags {dragFormatLabel}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Clean horizontal pan slider — only shown when zoomed in */}
            {!isRecording && sample?.buffer && zoom > 1 && (
                <div className="flex items-center gap-2 px-0.5">
                    <span className="text-[10px] font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>
                        Pan
                    </span>
                    <input
                        type="range"
                        min={0}
                        max={Math.max(0.0001, 1 - visibleSpan)}
                        step={0.001}
                        value={clampedScroll}
                        onChange={(e) => setScrollStart(Number(e.target.value))}
                        aria-label="Pan zoomed waveform"
                        className="flex-1 h-1"
                    />
                </div>
            )}

            {/* Inline Crop Confirmation Bar with Zero-Crossing + 3ms De-click */}
            {isTrimmed && (
                <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 text-xs"
                    style={{
                        background: 'var(--brand-soft)',
                        border: '1px solid var(--brand-border)',
                    }}
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="truncate font-mono text-[11px]" style={{ color: 'var(--text-primary)' }}>
                            {formatSec(selStart)} – {formatSec(selEnd)} ({formatSec(selEnd - selStart)})
                        </span>
                        <label
                            className="inline-flex items-center gap-1 text-[11px] cursor-pointer select-none shrink-0"
                            style={{ color: 'var(--text-secondary)' }}
                            title="Snap to zero-crossing and apply a 3 ms micro-fade to prevent pops"
                        >
                            <input
                                type="checkbox"
                                checked={declick}
                                onChange={(e) => setDeclick(e.target.checked)}
                                className="accent-[var(--brand)] cursor-pointer"
                            />
                            <span>De-click</span>
                        </label>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                        <button
                            type="button"
                            onClick={onResetRegion}
                            className="h-6 px-2.5 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors"
                            style={{
                                background: 'var(--bg-elevated)',
                                border: '1px solid var(--border-strong)',
                                color: 'var(--text-primary)',
                            }}
                        >
                            Reset
                        </button>
                        <button
                            type="button"
                            onClick={() => onApplyTrim(declick)}
                            className="h-6 px-2.5 rounded-md text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90"
                            style={{
                                background: 'var(--brand)',
                                color: '#111215',
                            }}
                        >
                            <Scissors className="w-3 h-3" />
                            Crop Clip
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};
