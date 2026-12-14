import React from 'react';
import { Copy, Download, GripVertical, Play, Trash2 } from 'lucide-react';
import { Sample } from '../types';

export type SavePreset = 'wav16' | 'wav24' | 'wav32' | 'mp3_320' | 'mp3_192' | 'mp3_128';

interface ClipListProps {
    samples: Sample[];
    activeSampleId: string | null;
    savePreset: SavePreset;
    isExportingAll: boolean;
    onSelect: (id: string, autoPlay?: boolean) => void;
    onDownload: (sample: Sample) => void;
    onDuplicate: (id: string) => void;
    onDelete: (id: string) => void;
    onExportAll: () => void;
    onDragStartClip: (e: React.DragEvent, sample: Sample) => void;
    onPrepareDragClip: (sample: Sample) => void;
}

export const ClipList: React.FC<ClipListProps> = ({
    samples,
    activeSampleId,
    savePreset,
    isExportingAll,
    onSelect,
    onDownload,
    onDuplicate,
    onDelete,
    onExportAll,
    onDragStartClip,
    onPrepareDragClip,
}) => {
    if (samples.length === 0) return null;

    const extLabel = savePreset.startsWith('mp3') ? 'MP3' : 'WAV';

    return (
        <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-0.5">
                <h4
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                >
                    Clips ({samples.length})
                </h4>
                {samples.length > 1 && (
                    <button
                        type="button"
                        disabled={isExportingAll}
                        onClick={onExportAll}
                        className="text-[11.5px] px-1.5 py-0.5 rounded cursor-pointer hover:bg-white/10 transition-colors disabled:opacity-40"
                        style={{ color: 'var(--text-secondary)' }}
                    >
                        {isExportingAll ? 'Zipping…' : `Export all ${extLabel} (.zip)`}
                    </button>
                )}
            </div>

            <div className="flex flex-col gap-1.5">
                {samples.map((sample) => {
                    const isActive = sample.id === activeSampleId;
                    const displayName = sample.name.replace(/\.(wav|mp3)$/i, '');

                    return (
                        <div
                            key={sample.id}
                            draggable={Boolean(sample.buffer)}
                            onMouseEnter={() => onPrepareDragClip(sample)}
                            onDragStart={(e) => onDragStartClip(e, sample)}
                            onClick={() => onSelect(sample.id, false)}
                            className="group flex items-center gap-2 px-2 py-2 rounded-[10px] cursor-pointer transition-all"
                            style={{
                                background: isActive ? 'var(--bg-elevated)' : 'var(--bg-card)',
                                border: isActive ? '1px solid var(--brand-border)' : '1px solid var(--border)',
                            }}
                            title={`Click to edit, or drag out as ${extLabel}`}
                        >
                            <span
                                className="cursor-grab active:cursor-grabbing opacity-35 group-hover:opacity-80 shrink-0 -mr-0.5"
                                style={{ color: 'var(--text-muted)' }}
                                title="Drag WAV to desktop or DAW"
                            >
                                <GripVertical className="w-3.5 h-3.5" />
                            </span>

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onSelect(sample.id, true);
                                }}
                                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                style={{
                                    background: isActive ? 'var(--brand)' : 'rgba(255,255,255,0.07)',
                                    color: isActive ? '#111215' : 'var(--text-primary)',
                                }}
                                title="Play clip"
                            >
                                <Play className="w-3 h-3 fill-current ml-0.5" />
                            </button>

                            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-[12.5px] font-medium truncate">
                                        {displayName}
                                    </span>
                                    {sample.stemTag === 'vocals' && (
                                        <span
                                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                                            style={{ background: 'var(--vocal-soft)', color: 'var(--vocal)' }}
                                        >
                                            Vocals
                                        </span>
                                    )}
                                    {sample.stemTag === 'instrumental' && (
                                        <span
                                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                                            style={{ background: 'var(--inst-soft)', color: 'var(--inst)' }}
                                        >
                                            Instrumental
                                        </span>
                                    )}
                                </div>
                                <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                                    {sample.duration} · {sample.size}
                                </span>
                            </div>

                            <div className="flex items-center gap-0.5 opacity-75 group-hover:opacity-100 transition-opacity shrink-0">
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onDownload(sample);
                                    }}
                                    className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                    title={`Save ${extLabel}`}
                                >
                                    <Download className="w-3.5 h-3.5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onDuplicate(sample.id);
                                    }}
                                    className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                    title="Duplicate clip"
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onDelete(sample.id);
                                    }}
                                    className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                    title="Delete clip"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
};
