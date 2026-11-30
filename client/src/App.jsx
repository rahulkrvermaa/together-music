import React, { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { MusicProvider } from './context/MusicContext.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { TopBar } from './components/TopBar.jsx';
import { RightPanel } from './components/RightPanel.jsx';
import { MusicPlayer } from './components/MusicPlayer.jsx';
import { MobileNav } from './components/MobileNav.jsx';
import { QueueDrawer } from './components/QueueDrawer.jsx';
import { CreateRoomModal, JoinRoomModal, SettingsModal } from './components/Modals.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { SearchExplorePage } from './pages/SearchExplorePage.jsx';
import { ListeningRoomPage } from './pages/ListeningRoomPage.jsx';
import { RoomsDirectoryPage } from './pages/RoomsDirectoryPage.jsx';
import { LibraryPage } from './pages/LibraryPage.jsx';

function AppShell() {
  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialTrack, setCreateInitialTrack] = useState(null);
  const [joinOpen, setJoinOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [roomContext, setRoomContext] = useState(null);

  const openCreateWithTrack = (track = null) => {
    setCreateInitialTrack(track);
    setCreateOpen(true);
  };

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col bg-[#090A0A] text-[#F5F6F2]">
      <div className="flex-1 flex min-h-0 pb-[128px] lg:pb-[80px]">
        <Sidebar onOpenSettings={() => setSettingsOpen(true)} />

        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <TopBar
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenCreateRoom={() => openCreateWithTrack(null)}
            onOpenJoinRoom={() => setJoinOpen(true)}
          />

          <main className="flex-1 overflow-y-auto">
            <Routes>
              <Route
                path="/"
                element={<HomePage onStartRoomWithTrack={(t) => openCreateWithTrack(t)} />}
              />
              <Route
                path="/explore"
                element={<SearchExplorePage onStartRoomWithTrack={(t) => openCreateWithTrack(t)} />}
              />
              <Route
                path="/search"
                element={<SearchExplorePage onStartRoomWithTrack={(t) => openCreateWithTrack(t)} />}
              />
              <Route
                path="/library"
                element={<LibraryPage onStartRoomWithTrack={(t) => openCreateWithTrack(t)} />}
              />
              <Route
                path="/rooms"
                element={
                  <RoomsDirectoryPage
                    onOpenCreateRoom={() => openCreateWithTrack(null)}
                    onOpenJoinRoom={() => setJoinOpen(true)}
                  />
                }
              />
              <Route
                path="/room/:roomId"
                element={<ListeningRoomPage onRoomContextChange={setRoomContext} />}
              />
            </Routes>
          </main>
        </div>

        <RightPanel
          onOpenCreateRoom={() => openCreateWithTrack(null)}
          roomContext={roomContext}
        />
      </div>

      <MusicPlayer
        onToggleQueue={() => setQueueOpen((o) => !o)}
        roomControls={
          roomContext
            ? {
                currentTrack: roomContext.roomState?.currentTrack,
                playbackStatus: roomContext.roomState?.room?.playback?.status,
                isHost: roomContext.isHost,
                hostPlay: roomContext.hostPlay,
                hostPause: roomContext.hostPause,
                hostSeek: roomContext.hostSeek,
                hostNext: roomContext.hostNext,
                hostPrev: roomContext.hostPrev,
              }
            : null
        }
      />
      <MobileNav />

      <QueueDrawer
        open={queueOpen}
        onClose={() => setQueueOpen(false)}
        roomContext={roomContext}
      />
      <CreateRoomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        initialTrack={createInitialTrack}
      />
      <JoinRoomModal open={joinOpen} onClose={() => setJoinOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <MusicProvider>
        <AppShell />
      </MusicProvider>
    </BrowserRouter>
  );
}
