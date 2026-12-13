import React, { useEffect, useState } from 'react';
import { Globe, Lock, Wifi, X } from 'lucide-react';

interface JoinRoomModalProps {
  open: boolean;
  onClose: () => void;
  defaultName: string;
  initialRoomCode?: string;
  initialError?: string | null;
  onJoin: (params: {
    roomId: string;
    name: string;
    password: string;
    signalingUrl?: string;
    inviteToken?: string;
  }) => void;
}

export const JoinRoomModal: React.FC<JoinRoomModalProps> = ({
  open,
  onClose,
  defaultName,
  initialRoomCode = '',
  initialError = null,
  onJoin,
}) => {
  const [roomInput, setRoomInput] = useState(initialRoomCode);
  const [name, setName] = useState(defaultName);
  const [password, setPassword] = useState('');
  const [useLocalMode, setUseLocalMode] = useState(false);
  const [customSignalingUrl, setCustomSignalingUrl] = useState('');
  const [lanAddresses, setLanAddresses] = useState<string[]>([]);
  const [localPort, setLocalPort] = useState<number>(3000);
  const [error, setError] = useState<string | null>(initialError);

  useEffect(() => {
    setRoomInput(initialRoomCode);
  }, [initialRoomCode]);

  useEffect(() => {
    setError(initialError);
  }, [initialError]);

  useEffect(() => {
    if (!open) return;
    fetch('/api/local-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { addresses?: string[]; port?: number } | null) => {
        if (data?.addresses) setLanAddresses(data.addresses);
        if (data?.port) setLocalPort(data.port);
      })
      .catch(() => {
        // Offline
      });
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let roomId = roomInput.trim();
    let inviteToken = '';
    let signalingUrl = useLocalMode ? customSignalingUrl.trim() : '';

    if (roomId.includes('http://') || roomId.includes('https://') || roomId.includes('room=')) {
      try {
        const url = new URL(roomId.startsWith('http') ? roomId : `http://localhost/${roomId}`);
        roomId = url.searchParams.get('room') || roomId;
        inviteToken = url.searchParams.get('invite') || '';
        const sigParam = url.searchParams.get('signal');
        if (sigParam) signalingUrl = sigParam;
      } catch {
        // Use raw string
      }
    }

    if (!/^[A-Za-z0-9_-]{4,64}$/.test(roomId)) {
      setError('Enter a valid room code (4–64 letters, numbers, dashes, or underscores).');
      return;
    }

    onJoin({
      roomId,
      name: name.trim() || 'Guest',
      password,
      signalingUrl: signalingUrl || undefined,
      inviteToken: inviteToken || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Join Collaboration Room">
      <div className="w-full max-w-md rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F5F6FA]">Join a Room</h2>
          <button
            onClick={onClose}
            aria-label="Close join dialog"
            className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="join-room-code" className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">
              Room Code or Invitation Link
            </label>
            <input
              id="join-room-code"
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="e.g. OC-8A2F-91K or full invite URL"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="join-display-name" className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">
              Your Display Name
            </label>
            <input
              id="join-display-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              maxLength={40}
              className="w-full px-3 py-2 text-sm rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="join-room-password" className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">
              Room Password (if protected)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6476] dark:text-[#9299AA]" />
              <input
                id="join-room-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Optional"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-black/10 dark:border-white/10">
            <button
              type="button"
              onClick={() => setUseLocalMode(!useLocalMode)}
              className="flex items-center gap-2 text-xs font-medium text-[#6D5CFF] dark:text-[#8B7CFF] hover:underline"
            >
              {useLocalMode ? <Globe className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              {useLocalMode ? 'Use default signaling server' : 'Local Wi-Fi Room / Custom Signaling Host'}
            </button>

            {useLocalMode && (
              <div className="mt-3 space-y-2 p-3 rounded-xl bg-[#F7F8FB] dark:bg-[#12151D] border border-black/10 dark:border-white/10">
                <label htmlFor="local-signal-url" className="block text-xs font-medium text-[#111827] dark:text-[#F5F6FA]">
                  Signaling WebSocket URL
                </label>
                <input
                  id="local-signal-url"
                  type="text"
                  value={customSignalingUrl}
                  onChange={(e) => setCustomSignalingUrl(e.target.value)}
                  placeholder={`ws://${lanAddresses[0] || '192.168.1.50'}:${localPort}/ws`}
                  className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] text-[#111827] dark:text-[#F5F6FA]"
                />
                {lanAddresses.length > 0 && (
                  <div className="text-[11px] text-[#5B6476] dark:text-[#9299AA]">
                    Detected host LAN IP: <span className="font-mono">{lanAddresses.join(', ')}</span> (port {localPort})
                  </div>
                )}
                <p className="text-[11px] text-[#5B6476] dark:text-[#9299AA] leading-relaxed">
                  Browsers restrict automatic LAN discovery. Share your local host URL and room code directly on the same Wi-Fi. Note: connecting over plain <code className="text-[10px]">http://</code> on non-localhost LAN IPs may disable some browser WebRTC APIs; OpenCanvas automatically falls back to WebSocket Yjs sync when needed.
                </p>
              </div>
            )}
          </div>

          {error && (
            <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-black/10 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white hover:opacity-95"
            >
              Join Room
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
