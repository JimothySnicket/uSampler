import React, { useEffect, useRef, useState } from 'react';
import {
    Activity,
    Check,
    ChevronDown,
    Download,
    GripVertical,
    Pause,
    Play,
    Repeat,
    Sliders,
} from 'lucide-react';
import { AudioEngine } from '../src/core/AudioEngine';
import { Region, Sample } from '../types';
import { WaveformTrim } from './WaveformTrim';
import { SoundToolsDrawer, SoundToolsState } from './SoundToolsDrawer';
import { SavePreset } from './ClipList';

interface ClipEditorProps {
    sample: Sample | null;
    region: Region;
    isPlaying: boolean;
    isLooping: boolean;
    isRecording: boolean;
    playheadFraction: number;
    currentSeconds: number;
    savePreset: SavePreset;
    isSaving: boolean;
    isPreparingDrag: boolean;
    isNormalizing: boolean;
    soundTools: SoundToolsState;
    isToolsOpen: boolean;
    isApplyingTools: boolean;
    engine: AudioEngine;
    onRename: (name: string) => void;
    onSave: () => void;
    onSelectSavePreset: (preset: SavePreset) => void;
    onDragStartClip: (e: React.DragEvent, sample: Sample) => void;
    onRegionChange: (region: Region) => void;
    onResetRegion: () => void;
    onApplyTrim: (declick: boolean) => void;
    onTogglePlay: () => void;
    onToggleLoop: () => void;
    onNormalize: () => void;
    onToggleTools: () => void;
    onChangeSoundTools: (next: SoundToolsState) => void;
    onResetSoundTools: () => void;
    onApplySoundTools: () => void;
}

const SAVE_PRESETS: Array<{ id: SavePreset; pill: string; label: string; short: string; detail: string }> = [
    { id: 'wav16', pill: 'WAV 16-bit', label: 'WAV · 16-bit', short: 'Save WAV', detail: 'Standard lossless' },
    { id: 'wav24', pill: 'WAV 24-bit', label: 'WAV · 24-bit', short: 'Save WAV', detail: 'Studio / DAW' },
    { id: 'wav32', pill: 'WAV 32-bit', label: 'WAV · 32-bit float', short: 'Save WAV', detail: 'Max headroom' },
    { id: 'mp3_320', pill: 'MP3 320k', label: 'MP3 · 320 kbps', short: 'Save MP3', detail: 'Best MP3' },
    { id: 'mp3_192', pill: 'MP3 192k', label: 'MP3 · 192 kbps', short: 'Save MP3', detail: 'Balanced' },
    { id: 'mp3_128', pill: 'MP3 128k', label: 'MP3 · 128 kbps', short: 'Save MP3', detail: 'Compact' },
];

function formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec % 1) * 10);
    return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

export const ClipEditor: React.FC<ClipEditorProps> = ({
    sample,
    region,
    isPlaying,
    isLooping,
    isRecording,
    playheadFraction,
    currentSeconds,
    savePreset,
    isSaving,
    isPreparingDrag,
    isNormalizing,
    soundTools,
    isToolsOpen,
    isApplyingTools,
    engine,
    onRename,
    onSave,
    onSelectSavePreset,
    onDragStartClip,
    onRegionChange,
    onResetRegion,
    onApplyTrim,
    onTogglePlay,
    onToggleLoop,
    onNormalize,
    onToggleTools,
    onChangeSoundTools,
    onResetSoundTools,
    onApplySoundTools,
}) => {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!menuOpen) return;
        const onDocClick = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, [menuOpen]);

    const activePreset = SAVE_PRESETS.find((p) => p.id === savePreset) || SAVE_PRESETS[0];
    const dragFormatLabel = savePreset.startsWith('mp3') ? 'MP3' : 'WAV';
    const displayName = (sample?.name || '').replace(/\.(wav|mp3)$/i, '');

    const totalBufferDur = sample?.buffer?.duration || 0;
    const speed = soundTools.stretchEnabled ? soundTools.speed : 1.0;
    const selectionDur = (totalBufferDur * (region.end - region.start)) / speed;

    const hasActiveTools =
        soundTools.nrEnabled ||
        (soundTools.eqEnabled && (soundTools.eqLow !== 0 || soundTools.eqMid !== 0 || soundTools.eqHigh !== 0)) ||
        (soundTools.stretchEnabled && Math.abs(soundTools.speed - 1.0) > 0.01) ||
        soundTools.reverseEnabled;

    if (!sample && isRecording) {
        return (
            <section
                className="rounded-xl p-3.5 flex flex-col gap-3"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
            >
                <WaveformTrim
                    sample={null}
                    region={{ start: 0, end: 1 }}
                    isPlaying={false}
                    isRecording={true}
                    playheadFraction={0}
                    dragFormatLabel={dragFormatLabel}
                    engine={engine}
                    onRegionChange={() => {}}
                    onResetRegion={() => {}}
                    onApplyTrim={() => {}}
                    onDragStartClip={() => {}}
                />
            </section>
        );
    }

    if (!sample) return null;

    return (
        <section
            className="rounded-xl p-3.5 flex flex-col gap-3"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
        >
            {/* Top row: Clean editable clip title + optional tag */}
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <input
                        type="text"
                        value={displayName}
                        onChange={(e) => onRename(e.target.value)}
                        aria-label="Clip name"
                        className="w-full min-w-0 bg-transparent text-[13.5px] font-semibold px-1.5 py-0.5 -ml-1.5 rounded-md border border-transparent hover:border-white/10 focus:outline-none focus:bg-[#101217] focus:border-[var(--brand-border)] truncate"
                        style={{ color: 'var(--text-primary)' }}
                    />
                    {sample.stemTag === 'vocals' && (
                        <span
                            className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                            style={{ background: 'var(--vocal-soft)', color: 'var(--vocal)' }}
                        >
                            Vocals
                        </span>
                    )}
                    {sample.stemTag === 'instrumental' && (
                        <span
                            className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                            style={{ background: 'var(--inst-soft)', color: 'var(--inst)' }}
                        >
                            Instrumental
                        </span>
                    )}
                </div>

                <span className="font-mono text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {sample.size}
                </span>
            </div>

            {/* Waveform & Crop Handles */}
            <WaveformTrim
                sample={sample}
                region={region}
                isPlaying={isPlaying}
                isRecording={isRecording}
                playheadFraction={playheadFraction}
                dragFormatLabel={dragFormatLabel}
                engine={engine}
                onRegionChange={onRegionChange}
                onResetRegion={onResetRegion}
                onApplyTrim={onApplyTrim}
                onDragStartClip={onDragStartClip}
            />

            {/* Transport Row — unmistakable Play & Loop controls */}
            {!isRecording && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onTogglePlay}
                            className="h-9 px-4 rounded-[9px] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
                            style={{
                                background: isPlaying ? '#22c55e' : 'rgba(34, 197, 94, 0.16)',
                                border: `1px solid ${isPlaying ? '#22c55e' : 'rgba(34, 197, 94, 0.45)'}`,
                                color: isPlaying ? '#08120b' : '#86efac',
                                boxShadow: isPlaying ? '0 0 14px rgba(34, 197, 94, 0.28)' : 'none',
                            }}
                            title="Play or pause clip (Space)"
                        >
                            {isPlaying ? (
                                <>
                                    <Pause className="w-3.5 h-3.5 fill-current" />
                                    <span>Pause</span>
                                </>
                            ) : (
                                <>
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    <span>Play</span>
                                </>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={onToggleLoop}
                            className="h-9 px-3 rounded-[9px] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all"
                            style={{
                                background: isLooping ? 'rgba(56, 189, 248, 0.18)' : 'var(--bg-elevated)',
                                border: `1px solid ${isLooping ? 'rgba(56, 189, 248, 0.55)' : 'var(--border)'}`,
                                color: isLooping ? '#7dd3fc' : 'var(--text-secondary)',
                            }}
                            title={isLooping ? 'Loop is on' : 'Toggle loop playback'}
                        >
                            <Repeat className="w-3.5 h-3.5" />
                            <span>Loop</span>
                        </button>
                    </div>

                    <span className="font-mono text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                        {formatTime(currentSeconds)} / {formatTime(selectionDur)}
                    </span>
                </div>
            )}

            {/* Quick Edit Row — slightly slimmer secondary controls */}
            {!isRecording && (
                <div className="grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        disabled={isNormalizing}
                        onClick={onNormalize}
                        className="h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 px-2.5 cursor-pointer transition-colors"
                        style={{
                            background: sample.normalized ? 'var(--live-soft)' : 'var(--bg-elevated)',
                            border: `1px solid ${sample.normalized ? 'rgba(34, 197, 94, 0.38)' : 'var(--border)'}`,
                            color: sample.normalized ? '#86efac' : 'var(--text-secondary)',
                        }}
                        title="Boost quiet recordings to a clean maximum volume"
                    >
                        {sample.normalized ? (
                            <Check className="w-3.5 h-3.5" />
                        ) : (
                            <Activity className="w-3.5 h-3.5" />
                        )}
                        <span>{isNormalizing ? 'Normalizing…' : sample.normalized ? 'Normalized' : 'Normalize'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={onToggleTools}
                        className="h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 px-2.5 cursor-pointer transition-colors"
                        style={{
                            background: isToolsOpen ? 'var(--brand-soft)' : 'var(--bg-elevated)',
                            border: `1px solid ${isToolsOpen ? 'var(--brand-border)' : 'var(--border)'}`,
                            color: isToolsOpen ? 'var(--brand)' : 'var(--text-secondary)',
                        }}
                        title="Noise reduction, 3-band EQ, time stretch, and reverse"
                    >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Sound</span>
                        {hasActiveTools && !isToolsOpen && (
                            <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--brand)' }} />
                        )}
                        <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${isToolsOpen ? 'rotate-180' : ''}`}
                        />
                    </button>
                </div>
            )}

            {/* Collapsible Sound Tools Drawer */}
            {!isRecording && isToolsOpen && (
                <SoundToolsDrawer
                    state={soundTools}
                    isApplying={isApplyingTools}
                    onChange={onChangeSoundTools}
                    onReset={onResetSoundTools}
                    onApply={onApplySoundTools}
                />
            )}

            {/* Bottom Export Bar: Format Selector + Primary Save + Drag-to-DAW handle */}
            {!isRecording && (
                <div
                    className="flex items-center gap-2 pt-3 mt-0.5"
                    style={{ borderTop: '1px solid var(--border)' }}
                >
                    {/* Format & Quality Picker (clearly labeled, opens upward) */}
                    <div className="relative shrink-0" ref={menuRef}>
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => setMenuOpen((o) => !o)}
                            className="h-9 px-2.5 rounded-[9px] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-white/10 disabled:opacity-45"
                            style={{
                                background: 'var(--bg-elevated)',
                                border: '1px solid var(--border-strong)',
                                color: 'var(--text-primary)',
                            }}
                            title="Choose export file format and quality"
                        >
                            <span>{activePreset.pill}</span>
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} style={{ color: 'var(--text-muted)' }} />
                        </button>

                        {menuOpen && (
                            <div
                                className="absolute bottom-11 left-0 w-52 rounded-[10px] p-1.5 shadow-2xl z-30 flex flex-col gap-0.5"
                                style={{ background: '#1f232d', border: '1px solid var(--border-strong)' }}
                            >
                                {SAVE_PRESETS.map((preset) => (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => {
                                            setMenuOpen(false);
                                            onSelectSavePreset(preset.id);
                                        }}
                                        className="w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between cursor-pointer transition-colors hover:bg-white/10"
                                        style={{
                                            color: preset.id === savePreset ? 'var(--brand)' : 'var(--text-primary)',
                                            background: preset.id === savePreset ? 'var(--brand-soft)' : 'transparent',
                                        }}
                                    >
                                        <span className="font-medium">{preset.label}</span>
                                        <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                            {preset.detail}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Primary Save Button */}
                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={onSave}
                        className="flex-1 h-9 px-3 rounded-[9px] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-95 disabled:opacity-45"
                        style={{
                            background: 'var(--brand)',
                            color: '#111215',
                        }}
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isSaving ? 'Saving…' : activePreset.short}</span>
                    </button>

                    {/* Draggable Pill (matches active format WAV/MP3) */}
                    <div
                        draggable={Boolean(sample.buffer) && !isPreparingDrag}
                        onDragStart={(e) => onDragStartClip(e, sample)}
                        className={`h-9 px-2.5 rounded-[9px] text-[11.5px] font-medium inline-flex items-center gap-1 select-none transition-colors shrink-0 ${
                            isPreparingDrag ? 'opacity-55 cursor-wait' : 'cursor-grab active:cursor-grabbing hover:bg-white/10'
                        }`}
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '1px dashed var(--border-strong)',
                            color: 'var(--text-secondary)',
                        }}
                        title={`Drag ${activePreset.pill} directly to your desktop or DAW`}
                    >
                        <GripVertical className="w-3.5 h-3.5" />
                        <span>{isPreparingDrag ? 'Prep…' : `Drag ${dragFormatLabel}`}</span>
                    </div>
                </div>
            )}
        </section>
    );
};
