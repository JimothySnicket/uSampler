import React, { useEffect, useRef } from 'react';

export interface SoundToolsState {
    nrEnabled: boolean;
    nrStrength: number; // 0..100
    eqEnabled: boolean;
    eqLow: number; // -12..12 dB
    eqMid: number; // -12..12 dB
    eqHigh: number; // -12..12 dB
    stretchEnabled: boolean;
    speed: number; // 0.5..2.0 (1.0 = normal)
    reverseEnabled: boolean;
}

export const DEFAULT_SOUND_TOOLS: SoundToolsState = {
    nrEnabled: false,
    nrStrength: 40,
    eqEnabled: false,
    eqLow: 0,
    eqMid: 0,
    eqHigh: 0,
    stretchEnabled: false,
    speed: 1.0,
    reverseEnabled: false,
};

interface SoundToolsDrawerProps {
    state: SoundToolsState;
    isApplying: boolean;
    onChange: (next: SoundToolsState) => void;
    onReset: () => void;
    onApply: () => void;
}

export const SoundToolsDrawer: React.FC<SoundToolsDrawerProps> = ({
    state,
    isApplying,
    onChange,
    onReset,
    onApply,
}) => {
    const eqCanvasRef = useRef<HTMLCanvasElement>(null);

    const hasPending =
        state.nrEnabled ||
        (state.eqEnabled && (state.eqLow !== 0 || state.eqMid !== 0 || state.eqHigh !== 0)) ||
        (state.stretchEnabled && Math.abs(state.speed - 1.0) > 0.01) ||
        state.reverseEnabled;

    // Draw clean 3-band EQ response curve
    useEffect(() => {
        const canvas = eqCanvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, rect.width, rect.height);

        const h = rect.height;
        const w = rect.width;
        const midY = h / 2;

        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(w, midY);
        ctx.stroke();

        ctx.strokeStyle = state.eqEnabled ? '#f5c518' : '#6d7687';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
            const t = x / w;
            const gLow = state.eqLow * Math.exp(-Math.pow((t - 0.12) / 0.22, 2));
            const gMid = state.eqMid * Math.exp(-Math.pow((t - 0.5) / 0.24, 2));
            const gHigh = state.eqHigh * Math.exp(-Math.pow((t - 0.88) / 0.22, 2));
            const y = midY - ((gLow + gMid + gHigh) / 14) * (h * 0.42);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }, [state.eqEnabled, state.eqLow, state.eqMid, state.eqHigh]);

    const update = (patch: Partial<SoundToolsState>) => onChange({ ...state, ...patch });

    return (
        <div
            className="flex flex-col gap-2.5 rounded-[10px] p-3"
            style={{ background: '#13161c', border: '1px solid var(--border-strong)' }}
        >
            {/* 1. Noise Reduction */}
            <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Noise Reduction</span>
                    <button
                        type="button"
                        onClick={() => update({ nrEnabled: !state.nrEnabled })}
                        className={`us-switch ${state.nrEnabled ? 'on' : ''}`}
                        aria-label="Toggle Noise Reduction"
                    />
                </div>
                <div className="flex items-center gap-2.5 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    <span className="w-12 shrink-0">Strength</span>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        value={state.nrStrength}
                        onChange={(e) => update({ nrStrength: Number(e.target.value), nrEnabled: true })}
                        className="flex-1 h-1"
                    />
                    <span className="w-11 text-right font-mono text-[11px]" style={{ color: 'var(--text-primary)' }}>
                        {state.nrStrength}%
                    </span>
                </div>
            </div>

            {/* 2. 3-Band EQ */}
            <div className="flex flex-col gap-2 pt-2.5" style={{ borderTop: '1px solid var(--border)' }}>
                <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">3-Band EQ</span>
                    <button
                        type="button"
                        onClick={() => update({ eqEnabled: !state.eqEnabled })}
                        className={`us-switch ${state.eqEnabled ? 'on' : ''}`}
                        aria-label="Toggle 3-Band EQ"
                    />
                </div>
                <canvas
                    ref={eqCanvasRef}
                    className="w-full h-10 rounded-lg block"
                    style={{ background: '#0d0f14', border: '1px solid var(--border)' }}
                />
                {[
                    { label: 'Bass', key: 'eqLow' as const, value: state.eqLow },
                    { label: 'Mid', key: 'eqMid' as const, value: state.eqMid },
                    { label: 'Treble', key: 'eqHigh' as const, value: state.eqHigh },
                ].map((band) => (
                    <div key={band.key} className="flex items-center gap-2.5 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                        <span className="w-12 shrink-0">{band.label}</span>
                        <input
                            type="range"
                            min={-12}
                            max={12}
                            step={0.5}
                            value={band.value}
                            onChange={(e) => update({ [band.key]: Number(e.target.value), eqEnabled: true })}
                            className="flex-1 h-1"
                        />
                        <span className="w-11 text-right font-mono text-[11px]" style={{ color: 'var(--text-primary)' }}>
                            {band.value > 0 ? `+${band.value}` : band.value} dB
                        </span>
                    </div>
                ))}
            </div>

            {/* 3. Time Stretch */}
            <div className="flex flex-col gap-2 pt-2.5" style={{ borderTop: '1px solid var(--border)' }}>
                <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Time Stretch</span>
                    <button
                        type="button"
                        onClick={() => update({ stretchEnabled: !state.stretchEnabled })}
                        className={`us-switch ${state.stretchEnabled ? 'on' : ''}`}
                        aria-label="Toggle Time Stretch"
                    />
                </div>
                <div className="flex items-center gap-2.5 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    <span className="w-12 shrink-0">Speed</span>
                    <input
                        type="range"
                        min={0.5}
                        max={2.0}
                        step={0.05}
                        value={state.speed}
                        onChange={(e) => {
                            const v = Number(e.target.value);
                            update({ speed: v, stretchEnabled: Math.abs(v - 1.0) > 0.01 });
                        }}
                        className="flex-1 h-1"
                    />
                    <span className="w-11 text-right font-mono text-[11px]" style={{ color: 'var(--text-primary)' }}>
                        {state.speed.toFixed(2)}×
                    </span>
                </div>
            </div>

            {/* 4. Reverse Audio */}
            <div className="flex items-center justify-between pt-2.5" style={{ borderTop: '1px solid var(--border)' }}>
                <span className="text-xs font-semibold">Reverse Audio</span>
                <button
                    type="button"
                    onClick={() => update({ reverseEnabled: !state.reverseEnabled })}
                    className={`us-switch ${state.reverseEnabled ? 'on' : ''}`}
                    aria-label="Toggle Reverse Audio"
                />
            </div>

            {/* Footer actions */}
            <div className="flex items-center justify-between pt-1.5">
                <button
                    type="button"
                    onClick={onReset}
                    className="text-[11.5px] px-1.5 py-0.5 rounded cursor-pointer hover:bg-white/10 transition-colors"
                    style={{ color: 'var(--text-muted)' }}
                >
                    Reset all
                </button>
                <button
                    type="button"
                    disabled={!hasPending || isApplying}
                    onClick={onApply}
                    className="h-7 px-3 rounded-md text-[11.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ background: 'var(--brand)', color: '#111215' }}
                >
                    {isApplying ? 'Applying…' : 'Apply to Clip'}
                </button>
            </div>
        </div>
    );
};
