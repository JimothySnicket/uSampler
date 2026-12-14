import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { AudioEngine, AudioState } from '../core/AudioEngine.js';
import { debug, debugError } from '../utils/logger';

interface AudioContextType {
    engine: AudioEngine;
    state: string;
    isReady: boolean;
    connectionStatus: 'disconnected' | 'connecting' | 'connected';
    sourceTitle: string;
    isTabCapture: boolean;
    monitorMuted: boolean;
    connectCurrentTab: () => Promise<boolean>;
    selectSource: () => Promise<boolean>;
    toggleMonitorMute: () => void;
    startRecording: () => boolean;
    stopRecording: () => void;
    stopPlayback: () => void;
    setRecordingCallback: (callback: (blob: Blob, audioBuffer: AudioBuffer | null) => void) => void;
}

const AudioContext = createContext<AudioContextType | null>(null);

export const useAudio = () => {
    const context = useContext(AudioContext);
    if (!context) throw new Error('useAudio must be used within an AudioProvider');
    return context;
};

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const engineRef = useRef<AudioEngine>(new AudioEngine());
    const [state, setState] = useState<string>(AudioState.IDLE);
    const [isReady, setIsReady] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
    const [sourceTitle, setSourceTitle] = useState<string>('No tab connected');
    const [isTabCapture, setIsTabCapture] = useState(false);
    const [monitorMuted, setMonitorMuted] = useState(false);

    useEffect(() => {
        const engine = engineRef.current;
        let cancelled = false;

        engine.onSourceDisconnected = () => {
            if (cancelled) return;
            setConnectionStatus('disconnected');
            setIsTabCapture(false);
            setSourceTitle('Tab closed — switch tab');
            setState(AudioState.IDLE);
        };

        engine.initContext()
            .then(() => {
                if (!cancelled) setIsReady(true);
            })
            .catch((err) => debugError('[AudioContext] initContext failed:', err));

        return () => {
            cancelled = true;
            engine.disconnectStream();
        };
    }, []);

    const setRecordingCallback = useCallback((callback: (blob: Blob, audioBuffer: AudioBuffer | null) => void) => {
        engineRef.current.onRecordingStopped = (blob: Blob, audioBuffer: AudioBuffer | null) => {
            debug('[AudioContext] Recording stopped');
            setState(AudioState.IDLE);
            callback(blob, audioBuffer);
        };
    }, []);

    const connectCurrentTab = useCallback(async (): Promise<boolean> => {
        const engine = engineRef.current;
        if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabCapture) {
            return false;
        }

        setConnectionStatus('connecting');
        try {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            const tab = tabs?.[0];
            if (!tab?.id) {
                setConnectionStatus('disconnected');
                return false;
            }

            // Skip restricted browser pages cleanly
            if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://'))) {
                setConnectionStatus('disconnected');
                setSourceTitle('Open a tab with audio');
                return false;
            }

            const streamId = await new Promise<string | null>((resolve) => {
                chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (id: string) => {
                    if (chrome.runtime.lastError || !id) {
                        debug('[AudioContext] tabCapture unavailable:', chrome.runtime.lastError?.message);
                        resolve(null);
                        return;
                    }
                    resolve(id);
                });
            });

            if (!streamId) {
                setConnectionStatus('disconnected');
                return false;
            }

            const ok = await engine.connectStream(streamId);
            if (ok) {
                setConnectionStatus('connected');
                setIsTabCapture(true);
                setSourceTitle(tab.title || 'Current Tab');
                return true;
            }

            setConnectionStatus('disconnected');
            return false;
        } catch (err) {
            debugError('[AudioContext] connectCurrentTab failed:', err);
            setConnectionStatus('disconnected');
            return false;
        }
    }, []);

    const selectSource = useCallback(async (): Promise<boolean> => {
        const engine = engineRef.current;
        setConnectionStatus('connecting');
        try {
            const ok = await engine.connectDisplayMedia();
            if (ok) {
                const trackLabel = engine.activeStream?.getAudioTracks?.()[0]?.label;
                setConnectionStatus('connected');
                setIsTabCapture(false);
                setSourceTitle(trackLabel && !trackLabel.startsWith('tab:') ? trackLabel : 'Shared Tab Audio');
                return true;
            }
            setConnectionStatus(engine.sourceNode ? 'connected' : 'disconnected');
            return false;
        } catch (err) {
            debugError('[AudioContext] selectSource failed:', err);
            setConnectionStatus(engine.sourceNode ? 'connected' : 'disconnected');
            return false;
        }
    }, []);

    const toggleMonitorMute = useCallback(() => {
        setMonitorMuted((prev) => {
            const next = !prev;
            engineRef.current.setMonitorMuted(next);
            return next;
        });
    }, []);

    const startRecording = useCallback((): boolean => {
        const started = engineRef.current.startRecording();
        if (started) {
            setState(AudioState.RECORDING);
            return true;
        }
        setState(AudioState.IDLE);
        return false;
    }, []);

    const stopRecording = useCallback(() => {
        if (state === AudioState.RECORDING) {
            engineRef.current.stopRecording();
            setState(AudioState.IDLE);
        }
    }, [state]);

    const stopPlayback = useCallback(() => {
        engineRef.current.stop();
    }, []);

    return (
        <AudioContext.Provider
            value={{
                engine: engineRef.current,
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
            }}
        >
            {children}
        </AudioContext.Provider>
    );
};
