import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  Pause,
  Play,
  RefreshCw,
  Save,
  AlertCircle,
  CheckCircle2,
  Loader2,
  VideoOff,
} from 'lucide-react';
import { diagnosisApi } from '../services/api';
import { Button } from './ui/Button';
import { Alert } from './ui/Alert';

interface LiveCameraScannerProps {
  cropId?: number;
  cropName?: string;
  isSaving?: boolean;
  onCaptureAndSave: (file: File) => void;
}

type LiveResult = Awaited<ReturnType<typeof diagnosisApi.predictLive>>;

export const LiveCameraScanner: React.FC<LiveCameraScannerProps> = ({
  cropId,
  cropName,
  isSaving = false,
  onCaptureAndSave,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef<boolean>(false);
  const inFlightRef = useRef<boolean>(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [liveResult, setLiveResult] = useState<LiveResult | null>(null);

  const stopStream = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setCameraError(null);
      setLiveResult(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Browser atau perangkat ini tidak mendukung akses kamera langsung.');
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: mode }, width: { ideal: 960 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (!activeRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch (err: any) {
        setCameraError(
          err?.name === 'NotAllowedError'
            ? 'Izin kamera ditolak. Silakan izinkan akses kamera pada browser/HP Anda.'
            : 'Gagal mengakses kamera. Pastikan kamera tidak sedang dipakai aplikasi lain.'
        );
      }
    },
    [stopStream]
  );

  useEffect(() => {
    activeRef.current = true;
    startCamera(facingMode);
    return () => {
      activeRef.current = false;
      stopStream();
    };
  }, [facingMode, startCamera, stopStream]);

  // Sequential live detection loop (never overlaps requests)
  useEffect(() => {
    if (!cameraReady || isPaused || isSaving) {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    let cancelled = false;

    const runTick = async () => {
      if (cancelled || !activeRef.current || inFlightRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) {
        timerRef.current = window.setTimeout(runTick, 500);
        return;
      }

      inFlightRef.current = true;
      try {
        // Resize to max 640px wide for fast upload & YOLO inference
        const scale = Math.min(1, 640 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.78)
          );
          if (blob && !cancelled) {
            const res = await diagnosisApi.predictLive(blob, cropId, cropName);
            if (!cancelled) {
              setLiveResult(res);
            }
          }
        }
      } catch {
        // Keep scanning on transient network blip
      } finally {
        inFlightRef.current = false;
        if (!cancelled && activeRef.current) {
          timerRef.current = window.setTimeout(runTick, 700);
        }
      }
    };

    timerRef.current = window.setTimeout(runTick, 400);
    return () => {
      cancelled = true;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [cameraReady, isPaused, isSaving, cropId, cropName]);

  const handleSaveCurrentFrame = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (blob) {
      const file = new File([blob], `live_scan_${Date.now()}.jpg`, { type: 'image/jpeg' });
      onCaptureAndSave(file);
    }
  };

  const isDetected = liveResult?.status === 'detected';
  const isHealthy = liveResult?.class_name === 'rice_healthy';

  return (
    <div className="space-y-4">
      {cameraError && (
        <Alert type="error">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{cameraError}</span>
            <Button size="sm" variant="outline" onClick={() => startCamera(facingMode)} className="bg-white shrink-0">
              Coba Lagi
            </Button>
          </div>
        </Alert>
      )}

      {/* Live Video + Bounding Box Overlay */}
      <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center min-h-[280px]">
        <div className="relative w-full max-w-2xl mx-auto">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-auto block ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
          />

          {/* Live YOLO Bounding Boxes */}
          {cameraReady &&
            liveResult?.detections?.map((box, idx) => (
              <div
                key={`${box.class_name}-${idx}`}
                style={{
                  top: box.top,
                  left: box.left,
                  width: box.width,
                  height: box.height,
                }}
                className={`absolute pointer-events-none rounded-md border-2 transition-all duration-200 ${
                  box.class_name === 'rice_healthy'
                    ? 'border-emerald-400 bg-emerald-400/10'
                    : idx === 0
                      ? 'border-rose-500 bg-rose-500/10'
                      : 'border-amber-400 bg-amber-400/10'
                }`}
              >
                <span
                  className={`absolute -top-6 left-0 px-2 py-0.5 rounded text-[11px] font-bold text-white whitespace-nowrap shadow-sm ${
                    box.class_name === 'rice_healthy'
                      ? 'bg-emerald-600'
                      : idx === 0
                        ? 'bg-rose-600'
                        : 'bg-amber-600'
                  }`}
                >
                  {box.label}
                </span>
              </div>
            ))}
        </div>

        {/* Loading / Camera Off Placeholder */}
        {!cameraReady && !cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
            <p className="text-xs font-medium text-slate-300">Menyalakan kamera...</p>
          </div>
        )}
        {!cameraReady && cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-2">
            <VideoOff className="w-10 h-10" />
            <p className="text-xs">Kamera tidak aktif</p>
          </div>
        )}

        {/* Top HUD */}
        {cameraReady && (
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/65 backdrop-blur-xs text-white text-xs font-bold">
              <span className={`w-2 h-2 rounded-full ${isPaused ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'}`} />
              <span>{isPaused ? 'JEDA' : 'LIVE YOLO'}</span>
              {liveResult?.latency_ms ? (
                <span className="text-[10px] text-slate-300 font-normal">{liveResult.latency_ms} ms</span>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                className="p-2 rounded-xl bg-black/65 hover:bg-black/80 text-white transition-colors cursor-pointer"
                title={isPaused ? 'Lanjutkan Deteksi' : 'Jeda Deteksi'}
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                className="p-2 rounded-xl bg-black/65 hover:bg-black/80 text-white transition-colors cursor-pointer"
                title="Ganti Kamera Depan / Belakang"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <canvas ref={canvasRef} className="hidden" />
      </div>

      {/* Live Status Bar & Save Button */}
      <div
        className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          isDetected
            ? isHealthy
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-rose-50/70 border-rose-200'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          {isDetected ? (
            <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${isHealthy ? 'text-emerald-600' : 'text-rose-600'}`} />
          ) : (
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-gray-900">
              {liveResult?.message || 'Arahkan kamera ke helai daun padi (jarak 15–25 cm)...'}
            </p>
            {liveResult?.latin_name && (
              <p className="text-xs italic text-slate-600">{liveResult.latin_name}</p>
            )}
            {liveResult?.gate_reason && (
              <p className="text-xs text-slate-600 mt-0.5">{liveResult.gate_reason}</p>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={!cameraReady || isSaving}
          isLoading={isSaving}
          onClick={handleSaveCurrentFrame}
          leftIcon={isSaving ? undefined : <Save className="w-4 h-4" />}
          className="shrink-0"
        >
          {isSaving ? 'Menyimpan...' : 'Simpan & Detail Penanganan'}
        </Button>
      </div>
    </div>
  );
};

export default LiveCameraScanner;
