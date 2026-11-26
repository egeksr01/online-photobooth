import { useEffect, useRef, useState, useCallback } from 'react';
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { FaceLandmark } from '../utils/faceEffects';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export function useHandLandmarker(enabled: boolean) {
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const lastTimestampRef = useRef<number>(-1);

  useEffect(() => {
    if (!enabled) return;
    if (landmarkerRef.current) return;

    let cancelled = false;

    const init = async () => {
      try {
        setIsModelLoading(true);
        setModelError(null);

        const vision = await FilesetResolver.forVisionTasks(WASM_URL);
        if (cancelled) return;

        let instance: HandLandmarker;
        try {
          instance = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.35,
            minHandPresenceConfidence: 0.35,
            minTrackingConfidence: 0.35,
          });
        } catch {
          instance = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.35,
            minHandPresenceConfidence: 0.35,
            minTrackingConfidence: 0.35,
          });
        }

        if (cancelled) {
          instance.close();
          return;
        }

        landmarkerRef.current = instance;
      } catch (err) {
        console.error('HandLandmarker init error:', err);
        if (!cancelled) {
          setModelError('El takip modeli yüklenemedi.');
        }
      } finally {
        if (!cancelled) {
          setIsModelLoading(false);
        }
      }
    };

    init();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    return () => {
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, []);

  const detectForVideo = useCallback((video: HTMLVideoElement): FaceLandmark[][] | null => {
    const landmarker = landmarkerRef.current;
    if (!landmarker || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const now = performance.now();
    const timestamp = now > lastTimestampRef.current ? now : lastTimestampRef.current + 1;
    lastTimestampRef.current = timestamp;

    try {
      const result = landmarker.detectForVideo(video, timestamp);
      return result.landmarks || [];
    } catch {
      return null;
    }
  }, []);

  return {
    isModelLoading,
    modelError,
    isReady: Boolean(landmarkerRef.current) && !isModelLoading,
    detectForVideo,
  };
}