import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export type CameraStatus =
  | 'initializing'
  | 'active'
  | 'permission_denied'
  | 'no_camera'
  | 'error';

export interface UseBarcodeScannerOptions {
  enabled: boolean;
  paused: boolean;
  /** Minimum ms a barcode must leave the frame before the same code can be intentionally rescanned */
  sameCodeAbsenceMs?: number;
  onBarcodeDetected: (barcode: string) => void;
}

export interface UseBarcodeScannerResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  errorMessage: string | null;
  torchSupported: boolean;
  torchOn: boolean;
  toggleTorch: () => Promise<{ ok: boolean; message?: string }>;
  zoomSupported: boolean;
  zoomLevel: number;
  zoomRange: { min: number; max: number; step: number };
  cycleZoom: () => Promise<{ ok: boolean; level: number; message?: string }>;
  engineLabel: 'native' | 'zxing';
  retryCamera: () => void;
}

interface NativeBarcodeDetector {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => NativeBarcodeDetector;
  }
}

export function useBarcodeScanner({
  enabled,
  paused,
  sameCodeAbsenceMs = 1150,
  onBarcodeDetected,
}: UseBarcodeScannerOptions): UseBarcodeScannerResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const onDetectRef = useRef(onBarcodeDetected);
  const pausedRef = useRef(paused);

  onDetectRef.current = onBarcodeDetected;
  pausedRef.current = paused;

  const [status, setStatus] = useState<CameraStatus>('initializing');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomSupported, setZoomSupported] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [zoomRange, setZoomRange] = useState({ min: 1, max: 3, step: 0.5 });
  const [engineLabel, setEngineLabel] = useState<'native' | 'zxing'>('zxing');
  const [retryCounter, setRetryCounter] = useState(0);

  // Presence tracker: prevents continuous duplicate scans while the same barcode stays in view,
  // while permitting an intentional rescan once the barcode leaves the frame briefly.
  const activeCodeRef = useRef<{ code: string; lastSeenAt: number } | null>(null);

  const handleRawDetection = useCallback(
    (rawValue: string) => {
      if (pausedRef.current) return;
      const code = rawValue.trim();
      if (!code) return;

      const now = Date.now();
      const current = activeCodeRef.current;

      if (current && current.code === code) {
        const gap = now - current.lastSeenAt;
        // Update lastSeenAt while it remains in view
        current.lastSeenAt = now;
        if (gap < sameCodeAbsenceMs) {
          // Still continuously in frame -> suppress duplicate addition
          return;
        }
        // Left the frame long enough -> allow intentional rescan to increment qty
        onDetectRef.current(code);
        return;
      }

      // Different barcode -> register immediately
      activeCodeRef.current = { code, lastSeenAt: now };
      onDetectRef.current(code);
    },
    [sameCodeAbsenceMs]
  );

  // Clear active code lock if no frame sees it for sameCodeAbsenceMs
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (
        activeCodeRef.current &&
        Date.now() - activeCodeRef.current.lastSeenAt > sameCodeAbsenceMs
      ) {
        activeCodeRef.current = null;
      }
    }, 350);
    return () => window.clearInterval(timer);
  }, [sameCodeAbsenceMs]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    trackRef.current = null;
    setTorchOn(false);
  }, []);

  useEffect(() => {
    if (!enabled) {
      stopCamera();
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let zxingTimer = 0;

    async function start() {
      setStatus('initializing');
      setErrorMessage(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('no_camera');
        setErrorMessage('Camera API is unavailable in this browser context. Use Type code below.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0] ?? null;
        trackRef.current = videoTrack;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        // Inspect real hardware capabilities (torch & zoom)
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
            zoom?: { min: number; max: number; step?: number };
          };
          setTorchSupported(Boolean(caps.torch));
          if (caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > caps.zoom.min) {
            setZoomSupported(true);
            setZoomRange({
              min: caps.zoom.min || 1,
              max: caps.zoom.max,
              step: caps.zoom.step || 0.5,
            });
            setZoomLevel(caps.zoom.min || 1);
          } else {
            setZoomSupported(false);
          }
        }

        setStatus('active');

        // Prefer native BarcodeDetector on Android Chrome / supported Chromium builds
        if (typeof window.BarcodeDetector === 'function') {
          try {
            const detector = new window.BarcodeDetector({
              formats: [
                'ean_13',
                'ean_8',
                'upc_a',
                'upc_e',
                'code_128',
                'code_39',
                'itf',
                'qr_code',
              ],
            });
            setEngineLabel('native');
            let lastDetectAt = 0;

            const loop = async (ts: number) => {
              if (cancelled) return;
              if (!pausedRef.current && ts - lastDetectAt >= 130) {
                lastDetectAt = ts;
                const video = videoRef.current;
                if (video && video.readyState >= 2) {
                  try {
                    const results = await detector.detect(video);
                    if (results.length > 0 && results[0].rawValue) {
                      handleRawDetection(results[0].rawValue);
                    }
                  } catch {
                    // Ignore transient frame errors
                  }
                }
              }
              rafId = requestAnimationFrame(loop);
            };
            rafId = requestAnimationFrame(loop);
            return;
          } catch {
            // Fall through to ZXing fallback
          }
        }

        // Cross-browser ZXing fallback (Safari, Firefox, Desktop)
        setEngineLabel('zxing');
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.ITF,
          BarcodeFormat.QR_CODE,
        ]);
        const reader = new BrowserMultiFormatReader(hints);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const tick = () => {
          if (cancelled) return;
          const video = videoRef.current;
          if (!pausedRef.current && video && video.readyState >= 2 && video.videoWidth > 0 && ctx) {
            const targetW = Math.min(640, video.videoWidth);
            const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW);
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }
            ctx.drawImage(video, 0, 0, targetW, targetH);
            try {
              const decoded = reader.decodeFromCanvas(canvas);
              if (decoded?.getText()) {
                handleRawDetection(decoded.getText());
              }
            } catch {
              // No barcode in this frame
            }
          }
          zxingTimer = window.setTimeout(tick, 220);
        };
        tick();
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('permission_denied');
          setErrorMessage('Camera permission denied. Allow camera access or use Type code.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatus('no_camera');
          setErrorMessage('No rear camera detected on this device. Use Type code or test barcodes.');
        } else {
          setStatus('error');
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to start camera preview.'
          );
        }
      }
    }

    start();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (zxingTimer) clearTimeout(zxingTimer);
      stopCamera();
    };
  }, [enabled, retryCounter, handleRawDetection, stopCamera]);

  const toggleTorch = useCallback(async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) {
      return { ok: false, message: 'Flashlight is not supported on this camera.' };
    }
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
      return { ok: true };
    } catch {
      return { ok: false, message: 'Could not toggle device flashlight.' };
    }
  }, [torchOn, torchSupported]);

  const cycleZoom = useCallback(async () => {
    const track = trackRef.current;
    if (!track || !zoomSupported) {
      return {
        ok: false,
        level: zoomLevel,
        message: 'Camera optical/digital zoom is unavailable on this device.',
      };
    }

    const candidates = [1, 1.5, 2, 3].filter(
      (z) => z >= zoomRange.min && z <= zoomRange.max
    );
    const stops = candidates.length >= 2 ? candidates : [zoomRange.min, zoomRange.max];
    const currentIdx = stops.findIndex((z) => Math.abs(z - zoomLevel) < 0.15);
    const nextZoom = stops[(currentIdx + 1) % stops.length];

    try {
      await track.applyConstraints({
        advanced: [{ zoom: nextZoom } as MediaTrackConstraintSet],
      });
      setZoomLevel(nextZoom);
      return { ok: true, level: nextZoom };
    } catch {
      return { ok: false, level: zoomLevel, message: 'Could not adjust camera zoom.' };
    }
  }, [zoomLevel, zoomRange, zoomSupported]);

  const retryCamera = useCallback(() => {
    setRetryCounter((c) => c + 1);
  }, []);

  return {
    videoRef,
    status,
    errorMessage,
    torchSupported,
    torchOn,
    toggleTorch,
    zoomSupported,
    zoomLevel,
    zoomRange,
    cycleZoom,
    engineLabel,
    retryCamera,
  };
}
