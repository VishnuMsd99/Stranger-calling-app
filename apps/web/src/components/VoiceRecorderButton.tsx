'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Trash2, Upload } from 'lucide-react';
import { VoiceWave } from '@/components/AvatarArt';

interface VoiceRecorderButtonProps {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  maxSeconds?: number;
  label?: string;
}

export function VoiceRecorderButton({
  value,
  onChange,
  maxSeconds = 8,
  label = 'Record 8s voice clip',
}: VoiceRecorderButtonProps) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioRef.current?.pause();
    };
  }, []);

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  }

  async function startRecording() {
    setError(null);
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || !('MediaRecorder' in window)) {
      setError('Microphone recording is not supported on this browser. You can upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 24000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 240 * 1024) {
          setError('Clip exceeded 240KB. Please record a shorter greeting (5-8s).');
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            onChange(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setSeconds(0);

      let elapsed = 0;
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= maxSeconds) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setError('Allow microphone permission to record your voice sample.');
    }
  }

  function handleAudioUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setError('Select an audio file (MP3, WAV, M4A, or WebM).');
      return;
    }
    if (file.size > 240 * 1024) {
      setError('Audio file must be under 240KB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        onChange(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function togglePlayback() {
    if (!value) return;
    if (playing && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
      return;
    }
    const audio = new Audio(value);
    audioRef.current = audio;
    audio.onended = () => setPlaying(false);
    audio.onerror = () => {
      setPlaying(false);
      setError('Could not play audio clip.');
    };
    setPlaying(true);
    audio.play().catch(() => setPlaying(false));
  }

  const hasValidAudio = Boolean(value && (value.startsWith('data:audio/') || value.startsWith('https://')));

  return (
    <div className="space-y-2 rounded-2xl border border-[#e7e4ed] bg-[#fbfaf8] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {recording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#d63647] px-3 py-2 text-xs font-bold text-white"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop ({seconds}s / {maxSeconds}s)
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#6845d7] px-3 py-2 text-xs font-bold text-white"
            >
              <Mic className="h-3.5 w-3.5" />
              {hasValidAudio ? 'Re-record' : label}
            </button>
          )}

          <label className="btn-press inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#e7e4ed] bg-white px-2.5 py-2 text-[11px] font-bold text-[#242035] hover:bg-[#f0edff]">
            <Upload className="h-3.5 w-3.5 text-[#6845d7]" />
            File
            <input type="file" accept="audio/*" onChange={handleAudioUpload} className="hidden" />
          </label>
        </div>

        {hasValidAudio && !recording && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlayback}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#ecf8f1] px-3 py-2 text-xs font-bold text-[#107758]"
            >
              {playing ? <VoiceWave active /> : <Play className="h-3.5 w-3.5 fill-current" />}
              {playing ? 'Stop' : 'Preview'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (audioRef.current) audioRef.current.pause();
                setPlaying(false);
                onChange(null);
              }}
              title="Clear recording"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e7e4ed] bg-white text-[#706b80] hover:text-[#b62f3d]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {error && <p className="text-[11px] font-bold text-[#b62f3d]">{error}</p>}
    </div>
  );
}
