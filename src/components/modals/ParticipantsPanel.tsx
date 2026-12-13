import React from 'react';
import { Eye, EyeOff, Navigation, Shield, UserMinus, X } from 'lucide-react';
import type { ParticipantPermission, RoomParticipant } from '../../collaboration/WebRTCYjsProvider';

interface ParticipantsPanelProps {
  open: boolean;
  onClose: () => void;
  participants: RoomParticipant[];
  selfPeerId: string;
  isHost: boolean;
  showRemoteCursors: boolean;
  followingPeerId: string | null;
  onToggleShowCursors: () => void;
  onToggleFollow: (peerId: string) => void;
  onChangePermission: (peerId: string, permission: ParticipantPermission) => void;
  onKickParticipant: (peerId: string) => void;
}

export const ParticipantsPanel: React.FC<ParticipantsPanelProps> = ({
  open,
  onClose,
  participants,
  selfPeerId,
  isHost,
  showRemoteCursors,
  followingPeerId,
  onToggleShowCursors,
  onToggleFollow,
  onChangePermission,
  onKickParticipant,
}) => {
  if (!open) return null;

  return (
    <div className="fixed top-16 right-4 z-40 w-80 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] shadow-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-black/10 dark:border-white/10">
        <span className="text-sm font-semibold text-[#111827] dark:text-[#F5F6FA]">
          Participants ({participants.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleShowCursors}
            title={showRemoteCursors ? 'Hide remote cursors' : 'Show remote cursors'}
            className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
          >
            {showRemoteCursors ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
          <button
            onClick={onClose}
            aria-label="Close participants panel"
            className="p-1.5 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="max-h-80 overflow-y-auto divide-y divide-black/5 dark:divide-white/5">
        {participants.map((p) => {
          const isSelf = p.peerId === selfPeerId;
          const isFollowing = followingPeerId === p.peerId;
          return (
            <div key={p.peerId} className="px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                  style={{ backgroundColor: p.color }}
                >
                  {p.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#111827] dark:text-[#F5F6FA] truncate flex items-center gap-1">
                    {p.name}
                    {isSelf && <span className="text-[#5B6476] dark:text-[#9299AA]">(You)</span>}
                    {p.role === 'host' && <Shield className="w-3 h-3 text-[#8B7CFF] shrink-0" />}
                  </div>
                  <div className="text-[11px] text-[#5B6476] dark:text-[#9299AA]">
                    {p.permission === 'edit' ? 'Can edit' : 'View only'} ·{' '}
                    {p.transport === 'p2p' ? 'WebRTC P2P' : 'WS Relay'}
                  </div>
                </div>
              </div>

              {!isSelf && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => onToggleFollow(p.peerId)}
                    title={isFollowing ? 'Stop following' : 'Follow viewport'}
                    className={`p-1.5 rounded-lg text-xs ${
                      isFollowing
                        ? 'bg-[#8B7CFF]/20 text-[#8B7CFF]'
                        : 'text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <Navigation className="w-3.5 h-3.5" />
                  </button>

                  {isHost && (
                    <>
                      <select
                        value={p.permission}
                        aria-label={`Permission for ${p.name}`}
                        onChange={(e) => onChangePermission(p.peerId, e.target.value as ParticipantPermission)}
                        className="text-[11px] px-1.5 py-1 rounded border border-black/10 dark:border-white/10 bg-[#F7F8FB] dark:bg-[#12151D] text-[#111827] dark:text-[#F5F6FA]"
                      >
                        <option value="edit">Edit</option>
                        <option value="view">View</option>
                      </select>
                      <button
                        onClick={() => onKickParticipant(p.peerId)}
                        title="Remove participant"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
