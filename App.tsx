import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { ExternalLink, AudioWaveform } from 'lucide-react';
import { useAudio } from './src/context/AudioContext';
import { AudioState } from './src/core/AudioEngine';
import { Logo } from './components/Logo';
import { CaptureCard } from './components/CaptureCard';
import { ClipEditor } from './components/ClipEditor';
import { ClipList, SavePreset } from './components/ClipList';
import { DEFAULT_SOUND_TOOLS, SoundToolsState } from './components/SoundToolsDrawer';
import { audioBufferToFormat, audioBufferToWav, formatDuration } from './src/utils/audioUtils';
import { downloadBlobWithPreference } from './src/utils/downloadUtils';
import { loadAutosession, saveAutosession } from './src/utils/storageUtils';
import { timeStretch } from './src/utils/timeStretcher';
import { debugError } from './src/utils/logger';
import { Region, Sample } from './types';

function formatByteSize(bytes: number): string {
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeFilename(name: string): string {
    const cleaned = name
        .replace(/\.(wav|mp3)$/i, '')
        .replace(/[<>:"/\\|?*]+/g, '')
        .trim();
    return cleaned || 'uSampler-clip';
}

function makeClipName(sourceTitle: string, count: number): string {
    const cleanSource = sourceTitle
        .replace(/\s*[-–—|]\s*YouTube$/i, '')
        .replace(/^\(\d+\)\s*/, '')
        .trim();
    if (
        cleanSource &&
        !cleanSource.startsWith('No tab') &&
        !cleanSource.startsWith('Open a tab') &&
        !cleanSource.startsWith('Shared Tab') &&
        !cleanSource.startsWith('Current Tab') &&
        !cleanSource.startsWith('Tab closed')
    ) {
        const short = cleanSource.length > 32 ? `${cleanSource.slice(0, 32).trim()}…` : cleanSource;
        return `${short} — Take ${count + 1}`;
    }
    const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/:/g, '-');
    return `Sample ${stamp}`;
}

export default function App() {
    const {
        engine,
        state,
        isReady,
        connectionStatus,
        sourceTitle,
        isTabCapture,
        monitorMuted,
        connectCurrentTab,
        selectSource,
        toggleMonitorMute,
        startRecording,
        stopRecording,
        stopPlayback,
        setRecordingCallback,
    } = useAudio();

    const isRecording = state === AudioState.RECORDING;
    const isFullTabMode = useMemo(() => {
        if (typeof window === 'undefined') return false;
        return new URLSearchParams(window.location.search).get('mode') === 'tab';
    }, []);

    const [samples, setSamples] = useState<Sample[]>([]);
    const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
    const [regions, setRegions] = useState<Record<string, Region>>({});

    const [isPlaying, setIsPlaying] = useState(false);
    const [isLooping, setIsLooping] = useState(false);
    const [playheadFraction, setPlayheadFraction] = useState(0);
    const [currentSeconds, setCurrentSeconds] = useState(0);
    const [recordingSeconds, setRecordingSeconds] = useState(0);

    const [savePreset, setSavePreset] = useState<SavePreset>('wav16');
    const [isSaving, setIsSaving] = useState(false);
    const [isPreparingDrag, setIsPreparingDrag] = useState(false);
    const [isExportingAll, setIsExportingAll] = useState(false);
    const [isNormalizing, setIsNormalizing] = useState(false);

    const [isToolsOpen, setIsToolsOpen] = useState(false);
    const [soundTools, setSoundTools] = useState<SoundToolsState>(DEFAULT_SOUND_TOOLS);
    const [isApplyingTools, setIsApplyingTools] = useState(false);

    const [toast, setToast] = useState<string | null>(null);
    const toastTimerRef = useRef<number | null>(null);
    const autosaveReadyRef = useRef(false);
    const sourceTitleRef = useRef(sourceTitle);
    const samplesCountRef = useRef(0);
    const dragUrlCacheRef = useRef<
        Map<string, { buffer: AudioBuffer; preset: SavePreset; mime: string; ext: string; url: string }>
    >(new Map());
    const dragPrepInFlightRef = useRef<Set<string>>(new Set());

    // Revoke any cached drag blob URLs on unmount
    useEffect(() => {
        const cache = dragUrlCacheRef.current;
        return () => {
            cache.forEach((entry) => URL.revokeObjectURL(entry.url));
            cache.clear();
        };
    }, []);

    useEffect(() => {
        sourceTitleRef.current = sourceTitle;
    }, [sourceTitle]);

    useEffect(() => {
        samplesCountRef.current = samples.length;
    }, [samples.length]);

    const showToast = useCallback((message: string) => {
        setToast(message);
        if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
    }, []);

    const activeSample = useMemo(
        () => samples.find((s) => s.id === activeSampleId) || null,
        [samples, activeSampleId]
    );

    const activeRegion: Region = useMemo(() => {
        if (!activeSampleId) return { start: 0, end: 1 };
        return regions[activeSampleId] || { start: 0, end: 1 };
    }, [activeSampleId, regions]);

    // Load saved export preset from chrome.storage.local
    useEffect(() => {
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
            chrome.storage.local.get(['uSampler-savePreset'], (res) => {
                const saved = res?.['uSampler-savePreset'] as SavePreset | undefined;
                if (saved && ['wav16', 'wav24', 'wav32', 'mp3_320', 'mp3_192', 'mp3_128'].includes(saved)) {
                    setSavePreset(saved);
                }
            });
        }
    }, []);

    // Auto-connect to active tab on Side Panel open + restore auto-saved clips
    useEffect(() => {
        if (!isReady) return;
        let cancelled = false;

        const boot = async () => {
            if (!isFullTabMode) {
                await connectCurrentTab();
            }

            if (engine.context) {
                const restored = await loadAutosession(engine.context);
                if (!cancelled && restored && restored.length > 0) {
                    setSamples(restored);
                    setActiveSampleId(restored[0].id);
                }
            }

            if (!cancelled) {
                autosaveReadyRef.current = true;
            }
        };

        boot();
        return () => {
            cancelled = true;
        };
    }, [isReady, isFullTabMode, connectCurrentTab, engine]);

    // Auto-save clips to IndexedDB (debounced)
    useEffect(() => {
        if (!autosaveReadyRef.current) return;
        const timer = window.setTimeout(() => {
            saveAutosession(samples).catch((err) => debugError('[App] Autosave failed:', err));
        }, 1200);
        return () => window.clearTimeout(timer);
    }, [samples]);

    // Register recording completion handler
    useEffect(() => {
        setRecordingCallback((blob: Blob, audioBuffer: AudioBuffer | null) => {
            if (!audioBuffer) {
                showToast('No audio was captured — make sure the tab is playing');
                return;
            }

            const newSample: Sample = {
                id: `clip_${Date.now()}`,
                name: makeClipName(sourceTitleRef.current, samplesCountRef.current),
                duration: formatDuration(audioBuffer.duration),
                size: formatByteSize(blob.size),
                waveform: [],
                tags: [],
                buffer: audioBuffer,
                blob,
                trimStart: 0,
                trimEnd: 1,
                normalized: false,
            };

            setSamples((prev) => [newSample, ...prev]);
            setActiveSampleId(newSample.id);
            setSoundTools(DEFAULT_SOUND_TOOLS);
            showToast(`Captured ${formatDuration(audioBuffer.duration)} clip`);
        });
    }, [setRecordingCallback, showToast]);

    // Recording duration timer
    useEffect(() => {
        if (!isRecording) {
            setRecordingSeconds(0);
            return;
        }
        const startedAt = performance.now();
        const interval = window.setInterval(() => {
            setRecordingSeconds((performance.now() - startedAt) / 1000);
        }, 100);
        return () => window.clearInterval(interval);
    }, [isRecording]);

    // Sync live Sound Tools (Noise Reduction, 3-Band EQ, Playback Speed) to AudioEngine
    useEffect(() => {
        engine.setEQ({
            enabled: soundTools.eqEnabled,
            lowGain: soundTools.eqLow,
            midGain: soundTools.eqMid,
            highGain: soundTools.eqHigh,
        });

        const strength = soundTools.nrStrength / 100;
        const sensitivity = 0.06 + strength * 0.34;
        const amount = 0.35 + strength * 0.65;
        engine.setNoiseGate(soundTools.nrEnabled, sensitivity, amount);

        if (engine.activeSource && engine.context) {
            const targetRate = soundTools.stretchEnabled ? soundTools.speed : 1.0;
            try {
                engine.activeSource.playbackRate.setTargetAtTime(targetRate, engine.context.currentTime, 0.02);
                engine.currentPlaybackRate = targetRate;
            } catch {
                // ignore if source already ended
            }
        }
    }, [engine, soundTools]);

    // Playback end listener + playhead animation
    useEffect(() => {
        engine.onPlaybackEnded = () => {
            setIsPlaying(false);
            setCurrentSeconds(0);
            setPlayheadFraction(activeRegion.start);
        };
    }, [engine, activeRegion.start]);

    useEffect(() => {
        if (!isPlaying || !engine.context || !activeSample?.buffer) {
            setCurrentSeconds(0);
            setPlayheadFraction(activeRegion.start);
            return;
        }

        const totalDur = activeSample.buffer.duration;
        const regionSpan = Math.max(0.001, activeRegion.end - activeRegion.start);
        let rafId: number;

        const update = () => {
            if (!engine.context) return;
            const rate = engine.currentPlaybackRate || 1.0;
            const elapsedReal = Math.max(0, engine.context.currentTime - engine.playbackStartTime);
            const regionDurReal = (totalDur * regionSpan) / rate;

            if (isLooping && regionDurReal > 0) {
                const posInLoop = elapsedReal % regionDurReal;
                setCurrentSeconds(posInLoop);
                setPlayheadFraction(activeRegion.start + (posInLoop / regionDurReal) * regionSpan);
            } else {
                const clamped = Math.min(elapsedReal, regionDurReal);
                setCurrentSeconds(clamped);
                setPlayheadFraction(activeRegion.start + (regionDurReal > 0 ? (clamped / regionDurReal) * regionSpan : 0));
            }
            rafId = requestAnimationFrame(update);
        };

        rafId = requestAnimationFrame(update);
        return () => cancelAnimationFrame(rafId);
    }, [isPlaying, isLooping, engine, activeSample?.buffer, activeRegion.start, activeRegion.end]);

    // Core transport handlers
    const startClipPlayback = useCallback(
        (clip: Sample, regionOverride?: Region, loopOverride?: boolean) => {
            if (!clip.buffer) return;
            const reg = regionOverride || regions[clip.id] || { start: 0, end: 1 };
            const loop = loopOverride ?? isLooping;
            const rate = soundTools.stretchEnabled ? soundTools.speed : 1.0;
            engine.play(clip.buffer, reg.start, reg.end, loop, rate);
            setIsPlaying(true);
        },
        [engine, regions, isLooping, soundTools.stretchEnabled, soundTools.speed]
    );

    const handleStopPlayback = useCallback(() => {
        stopPlayback();
        setIsPlaying(false);
        setCurrentSeconds(0);
    }, [stopPlayback]);

    const handleTogglePlay = useCallback(() => {
        if (!activeSample?.buffer) return;
        if (isPlaying) {
            handleStopPlayback();
        } else {
            startClipPlayback(activeSample, activeRegion);
        }
    }, [activeSample, activeRegion, isPlaying, handleStopPlayback, startClipPlayback]);

    const handleToggleLoop = useCallback(() => {
        const next = !isLooping;
        setIsLooping(next);
        engine.isLooping = next;
        if (isPlaying && activeSample?.buffer) {
            startClipPlayback(activeSample, activeRegion, next);
        }
    }, [isLooping, isPlaying, activeSample, activeRegion, engine, startClipPlayback]);

    // Spacebar to play/pause when not typing in an input
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.code !== 'Space' || isRecording) return;
            const tag = (e.target as HTMLElement)?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
            if (!activeSample?.buffer) return;
            e.preventDefault();
            handleTogglePlay();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isRecording, activeSample?.buffer, handleTogglePlay]);

    // Capture button: auto-connects if needed, then starts/stops recording
    const handleToggleRecord = useCallback(async () => {
        if (isRecording) {
            stopRecording();
            return;
        }

        handleStopPlayback();

        let connected = connectionStatus === 'connected' && Boolean(engine.sourceNode);
        if (!connected) {
            connected = await connectCurrentTab();
        }
        if (!connected) {
            connected = await selectSource();
        }
        if (!connected) {
            showToast('Pick a tab playing audio to record');
            return;
        }

        const started = startRecording();
        if (!started) {
            showToast('Could not start recording — try switching tabs');
        }
    }, [
        isRecording,
        connectionStatus,
        engine,
        stopRecording,
        handleStopPlayback,
        connectCurrentTab,
        selectSource,
        startRecording,
        showToast,
    ]);

    const handleSwitchTab = useCallback(async () => {
        const ok = await selectSource();
        if (ok) {
            showToast('Switched audio source');
        }
    }, [selectSource, showToast]);

    // Clip editing actions
    const updateActiveSample = useCallback((updater: (s: Sample) => Sample) => {
        setSamples((prev) =>
            prev.map((s) => (s.id === activeSampleId ? updater(s) : s))
        );
    }, [activeSampleId]);

    const handleRename = useCallback((name: string) => {
        updateActiveSample((s) => ({ ...s, name }));
    }, [updateActiveSample]);

    const handleRegionChange = useCallback((next: Region) => {
        if (!activeSampleId) return;
        setRegions((prev) => ({ ...prev, [activeSampleId]: next }));
    }, [activeSampleId]);

    const handleResetRegion = useCallback(() => {
        if (!activeSampleId) return;
        setRegions((prev) => ({ ...prev, [activeSampleId]: { start: 0, end: 1 } }));
    }, [activeSampleId]);

    const handleApplyTrim = useCallback(async (declick = true) => {
        if (!activeSample?.buffer) return;
        handleStopPlayback();
        const cropped = await engine.crop(
            {
                buffer: activeSample.buffer,
                trimStart: activeRegion.start,
                trimEnd: activeRegion.end,
            },
            { declick }
        );
        if (!cropped) return;

        const blob = audioBufferToWav(cropped, 16);
        updateActiveSample((s) => ({
            ...s,
            buffer: cropped,
            blob,
            duration: formatDuration(cropped.duration),
            size: formatByteSize(blob.size),
        }));
        handleResetRegion();
        showToast(`Cropped to ${formatDuration(cropped.duration)}${declick ? ' (de-clicked)' : ''}`);
    }, [activeSample, activeRegion, engine, handleStopPlayback, updateActiveSample, handleResetRegion, showToast]);

    const handleNormalize = useCallback(async () => {
        if (!activeSample?.buffer) return;
        setIsNormalizing(true);
        try {
            handleStopPlayback();
            const normalized = await engine.normalize(activeSample.buffer);
            const blob = audioBufferToWav(normalized, 16);
            updateActiveSample((s) => ({
                ...s,
                buffer: normalized,
                blob,
                size: formatByteSize(blob.size),
                normalized: true,
            }));
            showToast('Volume normalized');
        } catch (err) {
            debugError('[App] Normalize failed:', err);
            showToast('Normalization failed');
        } finally {
            setIsNormalizing(false);
        }
    }, [activeSample, engine, handleStopPlayback, updateActiveSample, showToast]);

    const handleResetSoundTools = useCallback(() => {
        setSoundTools(DEFAULT_SOUND_TOOLS);
    }, []);

    const handleApplySoundTools = useCallback(async () => {
        if (!activeSample?.buffer) return;
        setIsApplyingTools(true);
        handleStopPlayback();

        try {
            let buf: AudioBuffer = activeSample.buffer;

            // 1. Noise Reduction
            if (soundTools.nrEnabled) {
                const strength = soundTools.nrStrength / 100;
                const sensitivity = 0.06 + strength * 0.34;
                const amount = 0.35 + strength * 0.65;
                buf = engine.applyNoiseGateOffline(buf, sensitivity, amount);
            }

            // 2. 3-Band EQ
            const eqHasGain = soundTools.eqLow !== 0 || soundTools.eqMid !== 0 || soundTools.eqHigh !== 0;
            if (soundTools.eqEnabled && eqHasGain) {
                engine.setEQ({
                    enabled: true,
                    lowGain: soundTools.eqLow,
                    midGain: soundTools.eqMid,
                    highGain: soundTools.eqHigh,
                });
                buf = await engine.applyEffectsAndResample(buf);
            }

            // 3. Time Stretch (speed 0.5x = 2.0x stretchRatio)
            if (soundTools.stretchEnabled && Math.abs(soundTools.speed - 1.0) > 0.01) {
                buf = await timeStretch(buf, { stretchRatio: 1 / soundTools.speed });
            }

            // 4. Reverse
            if (soundTools.reverseEnabled) {
                buf = await engine.reverse(buf);
            }

            const blob = audioBufferToWav(buf, 16);
            updateActiveSample((s) => ({
                ...s,
                buffer: buf,
                blob,
                duration: formatDuration(buf.duration),
                size: formatByteSize(blob.size),
            }));
            setSoundTools(DEFAULT_SOUND_TOOLS);
            setIsToolsOpen(false);
            showToast('Sound adjustments applied');
        } catch (err) {
            debugError('[App] Apply sound tools failed:', err);
            showToast('Could not apply sound tools');
        } finally {
            setIsApplyingTools(false);
        }
    }, [activeSample, soundTools, engine, handleStopPlayback, updateActiveSample, showToast]);

    // Export / Save helpers
    const encodeClip = useCallback(async (buffer: AudioBuffer, preset: SavePreset) => {
        if (preset === 'wav32') {
            return { blob: await audioBufferToFormat(buffer, 'wav', { bitDepth: 32 }), ext: 'wav' };
        }
        if (preset === 'wav24') {
            return { blob: await audioBufferToFormat(buffer, 'wav', { bitDepth: 24 }), ext: 'wav' };
        }
        if (preset === 'mp3_320') {
            return { blob: await audioBufferToFormat(buffer, 'mp3', { bitrate: 320 }), ext: 'mp3' };
        }
        if (preset === 'mp3_192') {
            return { blob: await audioBufferToFormat(buffer, 'mp3', { bitrate: 192 }), ext: 'mp3' };
        }
        if (preset === 'mp3_128') {
            return { blob: await audioBufferToFormat(buffer, 'mp3', { bitrate: 128 }), ext: 'mp3' };
        }
        return { blob: await audioBufferToFormat(buffer, 'wav', { bitDepth: 16 }), ext: 'wav' };
    }, []);

    const saveClip = useCallback(
        async (clip: Sample, presetOverride?: SavePreset) => {
            if (!clip.buffer) return;
            const preset = presetOverride || savePreset;
            setIsSaving(true);
            try {
                const { blob, ext } = await encodeClip(clip.buffer, preset);
                const filename = `${sanitizeFilename(clip.name)}.${ext}`;
                await downloadBlobWithPreference(blob, filename);
                showToast(`Saved ${filename}`);
            } catch (err) {
                debugError('[App] Save failed:', err);
                showToast('Export failed — try WAV');
            } finally {
                setIsSaving(false);
            }
        },
        [savePreset, encodeClip, showToast]
    );

    const handleSelectSavePreset = useCallback((preset: SavePreset) => {
        setSavePreset(preset);
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
            chrome.storage.local.set({ 'uSampler-savePreset': preset });
        }
    }, []);

    // Pre-prepare drag blob URL in the currently selected format (WAV or MP3)
    const prepareDragClip = useCallback(
        async (clip: Sample, isActiveClip = false) => {
            if (!clip.buffer) return;
            const cache = dragUrlCacheRef.current;
            const existing = cache.get(clip.id);
            if (existing && existing.buffer === clip.buffer && existing.preset === savePreset) {
                return;
            }

            const key = `${clip.id}:${savePreset}`;
            if (dragPrepInFlightRef.current.has(key)) return;

            // WAV encodes synchronously in <5ms
            if (!savePreset.startsWith('mp3')) {
                if (existing) URL.revokeObjectURL(existing.url);
                const bitDepth = savePreset === 'wav24' ? 24 : savePreset === 'wav32' ? 32 : 16;
                const wavBlob = audioBufferToWav(clip.buffer, bitDepth);
                cache.set(clip.id, {
                    buffer: clip.buffer,
                    preset: savePreset,
                    mime: 'audio/wav',
                    ext: 'wav',
                    url: URL.createObjectURL(wavBlob),
                });
                return;
            }

            // MP3 encodes asynchronously in background so dragstart is instant
            dragPrepInFlightRef.current.add(key);
            if (isActiveClip) setIsPreparingDrag(true);
            const targetBuffer = clip.buffer;
            const targetPreset = savePreset;
            try {
                const { blob, ext } = await encodeClip(targetBuffer, targetPreset);
                const prev = cache.get(clip.id);
                if (prev) URL.revokeObjectURL(prev.url);
                cache.set(clip.id, {
                    buffer: targetBuffer,
                    preset: targetPreset,
                    mime: 'audio/mpeg',
                    ext,
                    url: URL.createObjectURL(blob),
                });
            } catch (err) {
                debugError('[App] Background MP3 drag prep failed:', err);
            } finally {
                dragPrepInFlightRef.current.delete(key);
                if (isActiveClip) setIsPreparingDrag(false);
            }
        },
        [savePreset, encodeClip]
    );

    // Keep the active clip's drag payload pre-encoded whenever clip or format changes
    useEffect(() => {
        if (!activeSample?.buffer) {
            setIsPreparingDrag(false);
            return;
        }
        prepareDragClip(activeSample, true);
    }, [activeSample?.id, activeSample?.buffer, savePreset, prepareDragClip]);

    // Drag-to-Desktop / Drag-to-DAW using Chrome's DownloadURL payload in active format
    const handleDragStartClip = useCallback((e: DragEvent, clip: Sample) => {
        if (!clip.buffer) {
            e.preventDefault();
            return;
        }
        const cache = dragUrlCacheRef.current;
        let entry = cache.get(clip.id);

        // If WAV and not cached yet for this buffer/preset, encode synchronously right now
        if ((!entry || entry.buffer !== clip.buffer || entry.preset !== savePreset) && !savePreset.startsWith('mp3')) {
            if (entry) URL.revokeObjectURL(entry.url);
            const bitDepth = savePreset === 'wav24' ? 24 : savePreset === 'wav32' ? 32 : 16;
            const wavBlob = audioBufferToWav(clip.buffer, bitDepth);
            entry = {
                buffer: clip.buffer,
                preset: savePreset,
                mime: 'audio/wav',
                ext: 'wav',
                url: URL.createObjectURL(wavBlob),
            };
            cache.set(clip.id, entry);
        }

        // If MP3 isn't finished encoding yet, kick off prep and notify rather than dropping wrong format
        if (!entry || entry.buffer !== clip.buffer || entry.preset !== savePreset) {
            e.preventDefault();
            prepareDragClip(clip, clip.id === activeSampleId);
            showToast('Preparing MP3 — drag again in a moment');
            return;
        }

        const filename = `${sanitizeFilename(clip.name)}.${entry.ext}`;
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('DownloadURL', `${entry.mime}:${filename}:${entry.url}`);
    }, [savePreset, activeSampleId, prepareDragClip, showToast]);

    const handleExportAll = useCallback(async () => {
        if (samples.length === 0) return;
        setIsExportingAll(true);
        try {
            const zip = new JSZip();
            const usedNames = new Set<string>();
            for (const clip of samples) {
                if (!clip.buffer) continue;
                const { blob, ext } = await encodeClip(clip.buffer, savePreset);
                let base = sanitizeFilename(clip.name);
                let candidate = `${base}.${ext}`;
                let n = 2;
                while (usedNames.has(candidate)) {
                    candidate = `${base} (${n++}).${ext}`;
                }
                usedNames.add(candidate);
                zip.file(candidate, blob);
            }
            const zipBlob = await zip.generateAsync({ type: 'blob' });
            const date = new Date().toISOString().slice(0, 10);
            await downloadBlobWithPreference(zipBlob, `uSampler-clips-${date}.zip`);
            showToast(`Exported ${samples.length} clips`);
        } catch (err) {
            debugError('[App] Export all failed:', err);
            showToast('Could not create ZIP export');
        } finally {
            setIsExportingAll(false);
        }
    }, [samples, savePreset, encodeClip, showToast]);

    // Clip list actions
    const handleSelectClip = useCallback(
        (id: string, autoPlay = false) => {
            handleStopPlayback();
            setActiveSampleId(id);
            setSoundTools(DEFAULT_SOUND_TOOLS);
            if (autoPlay) {
                const target = samples.find((s) => s.id === id);
                if (target?.buffer) {
                    setTimeout(() => startClipPlayback(target), 20);
                }
            }
        },
        [handleStopPlayback, samples, startClipPlayback]
    );

    const handleDuplicateClip = useCallback((id: string) => {
        const src = samples.find((s) => s.id === id);
        if (!src) return;
        const copy: Sample = {
            ...src,
            id: `clip_${Date.now()}`,
            name: `${src.name.replace(/\.(wav|mp3)$/i, '')} (Copy)`,
        };
        setSamples((prev) => [copy, ...prev]);
        setActiveSampleId(copy.id);
        showToast('Duplicated clip');
    }, [samples, showToast]);

    const handleDeleteClip = useCallback((id: string) => {
        if (id === activeSampleId) {
            handleStopPlayback();
        }
        const cached = dragUrlCacheRef.current.get(id);
        if (cached) {
            URL.revokeObjectURL(cached.url);
            dragUrlCacheRef.current.delete(id);
        }
        setSamples((prev) => {
            const next = prev.filter((s) => s.id !== id);
            if (id === activeSampleId) {
                setActiveSampleId(next[0]?.id || null);
            }
            return next;
        });
        showToast('Clip removed');
    }, [activeSampleId, handleStopPlayback, showToast]);

    const handleOpenFullTab = useCallback(() => {
        if (typeof chrome !== 'undefined' && chrome.tabs?.create && chrome.runtime?.getURL) {
            chrome.tabs.create({ url: chrome.runtime.getURL('index.html?mode=tab') });
        }
    }, []);

    return (
        <div className="h-full w-full flex flex-col overflow-hidden relative" style={{ background: 'var(--bg-panel)' }}>
            {/* Header */}
            <header
                className="h-12 px-3.5 flex items-center justify-between shrink-0"
                style={{ borderBottom: '1px solid var(--border)' }}
            >
                <div className="flex items-center gap-2.5">
                    <Logo size={22} />
                    <span className="text-sm font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                        uSampler
                    </span>
                </div>

                {!isFullTabMode && (
                    <button
                        type="button"
                        onClick={handleOpenFullTab}
                        className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-white/10"
                        style={{ color: 'var(--text-secondary)' }}
                        title="Open in full browser tab"
                    >
                        <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                )}
            </header>

            {/* Main Scroll Body — single column in Side Panel, 2-column in wide/full tab */}
            <main className="flex-1 overflow-y-auto min-h-0">
                <div className="w-full max-w-[960px] mx-auto p-3.5 grid grid-cols-1 md:grid-cols-[1.45fr_1fr] gap-3.5 md:gap-5 items-start">
                    {/* Primary Column: Capture + Active Clip Editor */}
                    <div className="flex flex-col gap-3.5 min-w-0">
                        <CaptureCard
                            engine={engine}
                            connectionStatus={connectionStatus}
                            sourceTitle={sourceTitle}
                            isTabCapture={isTabCapture}
                            monitorMuted={monitorMuted}
                            isRecording={isRecording}
                            recordingSeconds={recordingSeconds}
                            onSwitchTab={handleSwitchTab}
                            onToggleMonitorMute={toggleMonitorMute}
                            onToggleRecord={handleToggleRecord}
                        />

                        {/* Empty state when no clips exist and not recording */}
                        {samples.length === 0 && !isRecording && (
                            <section
                                className="rounded-xl px-4 py-7 text-center flex flex-col items-center gap-2.5"
                                style={{ border: '1px dashed var(--border-strong)' }}
                            >
                                <div
                                    className="w-11 h-11 rounded-xl flex items-center justify-center"
                                    style={{ background: 'var(--bg-elevated)', color: 'var(--brand)' }}
                                >
                                    <AudioWaveform className="w-5 h-5" />
                                </div>
                                <h3 className="text-sm font-semibold">Ready to grab a sample</h3>
                                <p className="text-xs leading-relaxed max-w-[260px]" style={{ color: 'var(--text-secondary)' }}>
                                    Play audio in your tab, hit Record above, then trim and save as WAV or MP3.
                                </p>
                                <div className="flex items-center gap-2 mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                    {['1. Record', '2. Trim', '3. Save'].map((step) => (
                                        <span
                                            key={step}
                                            className="px-2.5 py-1 rounded-full"
                                            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
                                        >
                                            {step}
                                        </span>
                                    ))}
                                </div>
                            </section>
                        )}

                        <ClipEditor
                            sample={activeSample}
                            region={activeRegion}
                            isPlaying={isPlaying}
                            isLooping={isLooping}
                            isRecording={isRecording}
                            playheadFraction={playheadFraction}
                            currentSeconds={currentSeconds}
                            savePreset={savePreset}
                            isSaving={isSaving}
                            isPreparingDrag={isPreparingDrag}
                            isNormalizing={isNormalizing}
                            soundTools={soundTools}
                            isToolsOpen={isToolsOpen}
                            isApplyingTools={isApplyingTools}
                            engine={engine}
                            onRename={handleRename}
                            onSave={() => activeSample && saveClip(activeSample)}
                            onSelectSavePreset={handleSelectSavePreset}
                            onDragStartClip={handleDragStartClip}
                            onRegionChange={handleRegionChange}
                            onResetRegion={handleResetRegion}
                            onApplyTrim={handleApplyTrim}
                            onTogglePlay={handleTogglePlay}
                            onToggleLoop={handleToggleLoop}
                            onNormalize={handleNormalize}
                            onToggleTools={() => setIsToolsOpen((o) => !o)}
                            onChangeSoundTools={setSoundTools}
                            onResetSoundTools={handleResetSoundTools}
                            onApplySoundTools={handleApplySoundTools}
                        />
                    </div>

                    {/* Secondary Column: Saved Clips List */}
                    <div className="flex flex-col gap-3.5 min-w-0">
                        <ClipList
                            samples={samples}
                            activeSampleId={activeSampleId}
                            savePreset={savePreset}
                            isExportingAll={isExportingAll}
                            onSelect={handleSelectClip}
                            onDownload={(clip) => saveClip(clip)}
                            onDuplicate={handleDuplicateClip}
                            onDelete={handleDeleteClip}
                            onExportAll={handleExportAll}
                            onDragStartClip={handleDragStartClip}
                            onPrepareDragClip={(clip) => prepareDragClip(clip, clip.id === activeSampleId)}
                        />
                    </div>
                </div>
            </main>

            {/* Minimal Footer */}
            <footer
                className="px-3.5 py-2 flex items-center justify-between text-[11px] shrink-0"
                style={{
                    background: '#101217',
                    borderTop: '1px solid var(--border)',
                    color: 'var(--text-muted)',
                }}
            >
                <span className="truncate">
                    Auto-saved locally ·{' '}
                    <a
                        href="https://lame.sourceforge.net"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                        style={{ color: 'var(--text-secondary)' }}
                    >
                        LAME MP3
                    </a>
                </span>
                <a
                    href="https://ko-fi.com/W7W51UG11V"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 ml-2 transition-colors hover:text-[var(--brand)]"
                    style={{ color: 'var(--text-secondary)' }}
                >
                    Support ♥
                </a>
            </footer>

            {/* Toast Notification */}
            {toast && (
                <div
                    className="absolute bottom-11 left-3.5 right-3.5 max-w-sm mx-auto px-3 py-2 rounded-[10px] text-xs font-medium shadow-2xl z-40"
                    style={{
                        background: '#1f2430',
                        border: '1px solid var(--border-strong)',
                        color: 'var(--text-primary)',
                    }}
                >
                    {toast}
                </div>
            )}
        </div>
    );
}
