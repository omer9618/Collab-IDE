import React, { useEffect, useState } from 'react';
import { Mic, Volume2, Check } from 'lucide-react';

export default function VoiceDeviceMenu({
  isOpen,
  onClose,
  selectedMicId,
  selectedSpeakerId,
  onUpdateDevices,
}) {
  const [devices, setDevices] = useState([]);
  const [micId, setMicId] = useState(selectedMicId || '');
  const [speakerId, setSpeakerId] = useState(selectedSpeakerId || '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const fetchDevices = async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ audio: true });
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        if (isMounted) {
          setDevices(allDevices);
          if (!micId) {
            const defaultMic =
              allDevices.find((d) => d.kind === 'audioinput' && d.deviceId === 'default') ||
              allDevices.find((d) => d.kind === 'audioinput');
            if (defaultMic) setMicId(defaultMic.deviceId);
          }
          if (!speakerId) {
            const defaultSpeaker =
              allDevices.find((d) => d.kind === 'audiooutput' && d.deviceId === 'default') ||
              allDevices.find((d) => d.kind === 'audiooutput');
            if (defaultSpeaker) setSpeakerId(defaultSpeaker.deviceId);
          }
        }
      } catch {
        if (isMounted) setError('Could not access audio devices.');
      }
    };

    fetchDevices();
    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  const handleSelectMic = (id) => {
    setMicId(id);
    onUpdateDevices(id, speakerId);
  };

  const handleSelectSpeaker = (id) => {
    setSpeakerId(id);
    onUpdateDevices(micId, id);
  };

  if (!isOpen) return null;

  const audioInputs = devices.filter((d) => d.kind === 'audioinput');
  const audioOutputs = devices.filter((d) => d.kind === 'audiooutput');

  return (
    <>
      <div className="fixed inset-0 z-[60]" onClick={onClose} />
      <div className="absolute bottom-[58px] left-0 w-[280px] bg-surface-elevated border border-outline shadow-2xl rounded-xl p-2 z-[70]">
        {error ? (
          <div className="p-3 text-accent-red text-xs">{error}</div>
        ) : (
          <div className="flex flex-col gap-1 max-h-[300px] overflow-y-auto">
            <div className="text-[10px] font-semibold text-on-surface-muted uppercase px-3 pt-2 pb-1 tracking-wider">
              Microphone
            </div>
            {audioInputs.length === 0 ? (
              <div className="text-xs text-on-surface-muted px-3 py-1">No microphones found</div>
            ) : null}
            {audioInputs.map((d) => (
              <button
                key={d.deviceId}
                type="button"
                onClick={() => handleSelectMic(d.deviceId)}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-left text-xs text-on-surface hover:bg-surface-hover rounded-lg transition-colors cursor-pointer"
              >
                <Mic
                  size={14}
                  className={micId === d.deviceId ? 'text-accent-nebula shrink-0' : 'text-on-surface-muted shrink-0'}
                />
                <span className="truncate flex-1">{d.label || 'Microphone'}</span>
                {micId === d.deviceId ? <Check size={14} className="text-accent-nebula shrink-0" /> : null}
              </button>
            ))}

            <div className="w-full h-px bg-outline-subtle my-1" />

            <div className="text-[10px] font-semibold text-on-surface-muted uppercase px-3 pt-2 pb-1 tracking-wider">
              Speakers
            </div>
            {audioOutputs.length === 0 ? (
              <div className="text-[11px] text-on-surface-muted px-3 py-1">
                System default output
              </div>
            ) : null}
            {audioOutputs.map((d) => (
              <button
                key={d.deviceId}
                type="button"
                onClick={() => handleSelectSpeaker(d.deviceId)}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-left text-xs text-on-surface hover:bg-surface-hover rounded-lg transition-colors cursor-pointer"
              >
                <Volume2
                  size={14}
                  className={speakerId === d.deviceId ? 'text-accent-nebula shrink-0' : 'text-on-surface-muted shrink-0'}
                />
                <span className="truncate flex-1">{d.label || 'Speaker'}</span>
                {speakerId === d.deviceId ? <Check size={14} className="text-accent-nebula shrink-0" /> : null}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
