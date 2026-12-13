import { useCallback, useEffect } from 'react';
import { DocsModal } from './components/modals/DocsModal';
import { JoinRoomModal } from './components/modals/JoinRoomModal';
import { TemplatesModal } from './components/modals/TemplatesModal';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { createNewDocument } from './storage/db';
import { useAppStore } from './stores/useAppStore';
import type { CanvasTemplate } from './templates/templates';

export default function App() {
  const {
    theme,
    setTheme,
    toggleTheme,
    view,
    setView,
    activeDocId,
    setActiveDocId,
    displayName,
    setDisplayName,
    setPendingRoomJoin,
    showTemplatesModal,
    showJoinModal,
    showDocsModal,
    setModal,
  } = useAppStore();

  // Sync initial theme class & URL params (?room=... or ?doc=...)
  useEffect(() => {
    setTheme(theme);
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const inviteParam = params.get('invite') || undefined;
    const signalParam = params.get('signal') || undefined;
    const docParam = params.get('doc');

    if (roomParam) {
      void createNewDocument(`Room ${roomParam}`).then((doc) => {
        setActiveDocId(doc.id);
        setPendingRoomJoin({
          roomId: roomParam,
          inviteToken: inviteParam,
          signalingUrl: signalParam,
        });
        setView('workspace');
      });
    } else if (docParam) {
      setActiveDocId(docParam);
      setView('workspace');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartDrawing = useCallback(async () => {
    const doc = await createNewDocument('Untitled Canvas');
    setActiveDocId(doc.id);
    setView('workspace');
  }, [setActiveDocId, setView]);

  const handleOpenDocument = useCallback((id: string) => {
    setActiveDocId(id);
    setView('workspace');
  }, [setActiveDocId, setView]);

  const handleBackToDashboard = useCallback(() => {
    setView('dashboard');
  }, [setView]);

  const handleOpenTemplate = useCallback(async (tpl: CanvasTemplate) => {
    const doc = await createNewDocument(tpl.title, null, tpl.buildObjects());
    setActiveDocId(doc.id);
    setView('workspace');
  }, [setActiveDocId, setView]);

  if (view === 'workspace') {
    return (
      <WorkspacePage
        docId={activeDocId}
        onBackToDashboard={handleBackToDashboard}
        onOpenDocument={handleOpenDocument}
      />
    );
  }

  return (
    <>
      {view === 'landing' ? (
        <LandingPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onStartDrawing={() => void handleStartDrawing()}
          onOpenDashboard={() => setView('dashboard')}
          onJoinRoom={() => setModal('join', true)}
          onOpenTemplate={(tpl) => void handleOpenTemplate(tpl)}
          onOpenDocs={() => setModal('docs', true)}
        />
      ) : (
        <DashboardPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onGoHome={() => setView('landing')}
          onOpenDocument={handleOpenDocument}
          onOpenTemplates={() => setModal('templates', true)}
          onJoinRoom={() => setModal('join', true)}
        />
      )}

      <TemplatesModal
        open={showTemplatesModal}
        onClose={() => setModal('templates', false)}
        onSelectTemplate={(tpl) => void handleOpenTemplate(tpl)}
      />

      <JoinRoomModal
        open={showJoinModal}
        onClose={() => setModal('join', false)}
        defaultName={displayName}
        onJoin={async (params) => {
          setDisplayName(params.name);
          const doc = await createNewDocument(`Room ${params.roomId}`);
          setActiveDocId(doc.id);
          setPendingRoomJoin({
            roomId: params.roomId,
            inviteToken: params.inviteToken,
            signalingUrl: params.signalingUrl,
            password: params.password,
          });
          setModal('join', false);
          setView('workspace');
        }}
      />

      <DocsModal open={showDocsModal} onClose={() => setModal('docs', false)} />
    </>
  );
}
