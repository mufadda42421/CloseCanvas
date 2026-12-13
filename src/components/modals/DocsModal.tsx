import React from 'react';
import { BookOpen, Shield, Wifi, Server, X } from 'lucide-react';

interface DocsModalProps {
  open: boolean;
  onClose: () => void;
}

export const DocsModal: React.FC<DocsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="OpenCanvas Documentation">
      <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#181D27] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#6D5CFF] dark:text-[#8B7CFF]" />
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F5F6FA]">Architecture & Privacy Guide</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close documentation modal"
            className="p-2 rounded-lg text-[#5B6476] dark:text-[#9299AA] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 text-sm text-[#5B6476] dark:text-[#9299AA] leading-relaxed">
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#111827] dark:text-[#F5F6FA] font-semibold">
              <Shield className="w-4 h-4 text-[#0D9488] dark:text-[#45D6C5]" />
              <h3>01. Local-First Privacy</h3>
            </div>
            <p>
              All solo documents, folders, and embedded images are stored exclusively in your browser&apos;s IndexedDB database.
              Solo canvases are never transmitted to any server. You can inspect, export (JSON, PNG, SVG, PDF), or delete your data at any time without an account.
            </p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#111827] dark:text-[#F5F6FA] font-semibold">
              <Wifi className="w-4 h-4 text-[#6D5CFF] dark:text-[#8B7CFF]" />
              <h3>02. Real-Time Collaboration & Local Rooms</h3>
            </div>
            <p>
              When you start or join a collaboration room, OpenCanvas uses Yjs CRDTs over WebRTC DataChannels for peer-to-peer state and cursor synchronization.
              Only participants inside that active room receive your drawing updates, cursor coordinates, and display name. Room metadata is ephemeral in memory and is not persisted to a cloud database.
            </p>
            <p>
              <strong>Local Wi-Fi Rooms:</strong> Browsers do not allow automatic mDNS/UDP service discovery from web pages. To collaborate on a local network without public cloud infrastructure, run OpenCanvas on one machine and enter its LAN signaling address (for example <code className="text-xs px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10">ws://192.168.1.42:3000/ws</code>) in the Join Room dialog. Note that browsers require HTTPS (or localhost) for certain WebRTC features when accessed from non-localhost LAN origins.
            </p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center gap-2 text-[#111827] dark:text-[#F5F6FA] font-semibold">
              <Server className="w-4 h-4 text-[#6D5CFF] dark:text-[#8B7CFF]" />
              <h3>03. Self-Hosted Signaling & TURN Relay</h3>
            </div>
            <p>
              WebRTC requires a lightweight WebSocket signaling server to exchange SDP offers/answers and ICE candidates, and restrictive symmetric NAT firewalls may require a TURN relay.
              If a direct peer-to-peer DataChannel cannot be established, OpenCanvas automatically falls back to relaying Yjs updates over the signaling WebSocket so sessions keep working seamlessly.
              For production deployments, use the included <code className="text-xs px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10">docker-compose.yml</code> with coturn.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
