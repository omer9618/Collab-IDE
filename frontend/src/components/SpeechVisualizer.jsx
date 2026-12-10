/**
 * @fileoverview Speech Visualizer Component (SpeechVisualizer.jsx).
 *
 * Renders an animated visual speaking ring indicator using Web Audio API volume
 * analysis when an audio stream is active, or fallback CSS pulse animations.
 *
 * @module components/SpeechVisualizer
 */

import React, { useEffect, useRef } from 'react';

export default function SpeechVisualizer({ stream, isSpeaking, size = 32, avatarText, color }) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);

  useEffect(() => {
    if (!stream || !canvasRef.current) return;

    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const audioContext = new AudioContextClass();

      if (audioContext.state === 'suspended') {
        const resumeCtx = () => {
          if (audioContext.state === 'suspended') {
            audioContext.resume().catch(() => {});
          }
          window.removeEventListener('click', resumeCtx);
          window.removeEventListener('keydown', resumeCtx);
        };
        window.addEventListener('click', resumeCtx, { once: true });
        window.addEventListener('keydown', resumeCtx, { once: true });
        audioContext.resume().catch(() => {});
      }

      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      const draw = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) sum += dataArray[i];
        const average = sum / bufferLength;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const baseRadius = canvas.width / 2 - 8;
        const currentRadius = baseRadius + average * 0.12;

        if (average > 15) {
          ctx.beginPath();
          ctx.arc(centerX, centerY, currentRadius, 0, 2 * Math.PI);
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.7)';
          ctx.lineWidth = 2.5;
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#34d399';
          ctx.stroke();
        }

        animationRef.current = requestAnimationFrame(draw);
      };

      draw();
    } catch (e) {
      console.warn('SpeechVisualizer audio initialization failed:', e.message);
    }

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      if (audioContextRef.current) audioContextRef.current.close();
    };
  }, [stream]);

  return (
    <div
      style={{
        position: 'relative',
        width: `${size + 16}px`,
        height: `${size + 16}px`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {stream ? (
        <canvas
          ref={canvasRef}
          width={size + 16}
          height={size + 16}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        />
      ) : isSpeaking ? (
        <div
          style={{
            position: 'absolute',
            inset: 2,
            borderRadius: '50%',
            animation: 'voice-pulse 1.4s infinite ease-in-out',
          }}
        />
      ) : null}

      <div
        className="rounded-full flex items-center justify-center font-semibold"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          backgroundColor: color || '#38bdf8',
          color: '#050608',
          fontSize: `${size * 0.4}px`,
          zIndex: 2,
        }}
      >
        {avatarText}
      </div>
    </div>
  );
}
