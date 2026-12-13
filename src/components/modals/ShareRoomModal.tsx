import React, { useState } from 'react';
import { Check, Copy, Lock, ShieldAlert, Users, X } from 'lucide-react';
import type {
  PendingJoinRequest,
  RoomAccessMode,
  ParticipantPermission,
} from '../../collaboration/WebRTCYjsProvider';

interface ShareRoomModalProps {
  open: boolean;
  onClose: () => void;
  isConnected: boolean;
  isHost: boolean;
  roomId: string | null;
  inviteToken?: string;
  accessMode: RoomAccessMode;
  defaultPermission: ParticipantPermission;
  hasPassword: boolean;
  pendingRequests: PendingJoinRequest[];
  onStartRoom: (opts: {
    accessMode: RoomAccessMode;
    defaultPermission: ParticipantPermission;
    password: string;
  }) => void;
  onUpdateSettings: (opts: {
    accessMode?: RoomAccessMode;
    defaultPermission?: ParticipantPermission;
    password?: string;
  }) => void;
  onApproveJoin: (peerId: string) => void;
  onRejectJoin: (peerId: string) => void;
  onEndRoom: () => void;
}

export const ShareRoomModal: React.FC<ShareRoomModalProps> = ({
  open,
  onClose,
  isConnected,
  isHost,
  roomId,
  inviteToken,
  accessMode,
  defaultPermission,
  hasPassword,
  pendingRequests,
  onStartRoom,
  onUpdateSettings,
  onApproveJoin,
  onRejectJoin,
  onEndRoom,
}) => {
  const [draftAccess, setDraftAccess] = useState<RoomAccessMode>(accessMode);
  const [draftPerm, setDraftPerm] = useState<ParticipantPermission>(defaultPermission);
  const [password, setPassword] = useState('');
  const [copiedField, setCopiedField] = useState<'link' | 'code' | null>(null);

  if (!open) return null;

  const inviteUrl =
    typeof window !== 'undefined' && roomId
      ? `${window.location.origin}/?room=${encodeURIComponent(roomId)}${
          accessMode === 'invite' && inviteToken ? `&invite=${encodeURIComponent(inviteToken)}` : ''
        }`
      : '';

  const copyValue = async (text: string, field: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Share Collaboration Room">
      <div className="w-full max-w-lg rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#6D5CFF] dark:text-[#8B7CFF]" />
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F5F6FA]">
              {isConnected ? 'Collaboration Room' : 'Start Live Collaboration'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isConnected ? (
          <div className="space-y-4">
            <p className="text-sm text-[#5B6476] dark:text-[#9299AA]">
              Create a peer-to-peer room using Yjs and WebRTC DataChannels. Only active room participants receive canvas updates.
            </p>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">Room Access</label>
              <div className="grid grid-cols-2 gap-2">
                {(['anyone', 'invite'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setDraftAccess(mode)}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      draftAccess === mode
                        ? 'border-[#6D5CFF] dark:border-[#8B7CFF] bg-[#6D5CFF]/10 text-[#6D5CFF] dark:text-[#8B7CFF]'
                        : 'border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA]'
                    }`}
                  >
                    {mode === 'anyone' ? 'Anyone with link' : 'Invite-only (approval)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">Default Participant Permission</label>
              <div className="grid grid-cols-2 gap-2">
                {(['edit', 'view'] as const).map((perm) => (
                  <button
                    key={perm}
                    onClick={() => setDraftPerm(perm)}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      draftPerm === perm
                        ? 'border-[#6D5CFF] dark:border-[#8B7CFF] bg-[#6D5CFF]/10 text-[#6D5CFF] dark:text-[#8B7CFF]'
                        : 'border-black/10 dark:border-white/10 text-[#5B6476] dark:text-[#9299AA]'
                    }`}
                  >
                    {perm === 'edit' ? 'Can edit' : 'View only'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="create-room-password" className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">
                Optional Room Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6476] dark:text-[#9299AA]" />
                <input
                  id="create-room-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank for open room"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]"
                />
              </div>
              <p className="text-[11px] text-[#5B6476] dark:text-[#9299AA]">
                Passwords are verified on the signaling server with scrypt hashing to gate room entry. DataChannel payloads are DTLS-encrypted by WebRTC, not end-to-end encrypted with this password.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-black/10 dark:border-white/10">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-sm font-medium text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  onStartRoom({
                    accessMode: draftAccess,
                    defaultPermission: draftPerm,
                    password,
                  })
                }
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white hover:opacity-95"
              >
                Create Room
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">Room Code</label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={roomId || ''}
                  aria-label="Room Code"
                  className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA]"
                />
                <button
                  onClick={() => roomId && void copyValue(roomId, 'code')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-black/10 dark:border-white/10 text-xs font-medium text-[#111827] dark:text-[#F5F6FA] hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
                >
                  {copiedField === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedField === 'code' ? 'Copied' : 'Copy Code'}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA]">Invitation Link</label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={inviteUrl}
                  aria-label="Invitation Link"
                  className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA]"
                />
                <button
                  onClick={() => void copyValue(inviteUrl, 'link')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white text-xs font-medium hover:opacity-95 whitespace-nowrap shrink-0"
                >
                  {copiedField === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedField === 'link' ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>

            {isHost && (
              <div className="pt-3 border-t border-black/10 dark:border-white/10 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA] mb-1">Access Mode</label>
                    <select
                      value={accessMode}
                      onChange={(e) => onUpdateSettings({ accessMode: e.target.value as RoomAccessMode })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA]"
                    >
                      <option value="anyone">Anyone with link</option>
                      <option value="invite">Invite-only</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5B6476] dark:text-[#9299AA] mb-1">Default Role</label>
                    <select
                      value={defaultPermission}
                      onChange={(e) => onUpdateSettings({ defaultPermission: e.target.value as ParticipantPermission })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA]"
                    >
                      <option value="edit">Can edit</option>
                      <option value="view">View only</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={hasPassword ? 'Update password (or clear)' : 'Set room password'}
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA]"
                  />
                  <button
                    onClick={() => {
                      onUpdateSettings({ password });
                      setPassword('');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-medium text-[#111827] dark:text-[#F5F6FA] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    {hasPassword && !password ? 'Remove Password' : 'Apply Password'}
                  </button>
                </div>

                {pendingRequests.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <div className="text-xs font-medium text-amber-500 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Pending Join Requests ({pendingRequests.length})
                    </div>
                    {pendingRequests.map((req) => (
                      <div
                        key={req.peerId}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F7F8FB] dark:bg-[#12151D] border border-black/5 dark:border-white/5"
                      >
                        <span className="text-xs font-medium text-[#111827] dark:text-[#F5F6FA]">{req.name}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => onApproveJoin(req.peerId)}
                            className="px-2.5 py-1 rounded text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => onRejectJoin(req.peerId)}
                            className="px-2.5 py-1 rounded text-xs font-medium bg-rose-600/15 text-rose-500 hover:bg-rose-600/25"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-black/10 dark:border-white/10">
                  <button
                    onClick={() => {
                      onEndRoom();
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                  >
                    End Room for All
                  </button>
                  <button
                    onClick={onClose}
                    className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[#6D5CFF] dark:bg-[#8B7CFF] text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
