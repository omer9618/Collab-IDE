import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import * as Y from 'yjs';
import { useVoiceRoom } from '../hooks/useVoiceRoom';
import VoiceDeviceMenu from './VoiceDeviceMenu';
import CollideLogo from './CollideLogo';
import { WebsocketProvider } from 'y-websocket';
import { io } from 'socket.io-client';
import { VscNewFile, VscNewFolder, VscRefresh, VscCollapseAll, VscDesktopDownload, VscWarning, VscAdd, VscChevronDown, VscSplitHorizontal, VscTrash, VscEllipsis, VscChromeMaximize, VscClose } from 'react-icons/vsc';
import {
  getRoomDetails,
  getVoiceCredentials,
  runCode as apiRunCode,
  getExecutionHistory,
  joinRoom,
  promoteMember,
  getRooms,
  closeRoom,
  openRoom,
  deleteRoom,
  updateProfile,
  forceRoomSnapshot,
  getRoomSnapshots,
  restoreRoomSnapshot,
  requestRoomTicket,
} from '../services/api';
import { createTicketWebSocketClass } from '../services/realtimeClient';
import {
  MONOSPACE_FONT_STACK,
  formatShortcut,
  safeCopyToClipboard,
  detectPlatform,
} from '../utils/browserSupport';
import {
  Folder,
  Users,
  MessageSquare,
  Settings,
  LogOut,
  Play,
  VolumeX,
  Lock,
  Unlock,
  Volume2,
  Mic,
  MicOff,
  PhoneOff,
  MoreHorizontal,
  ChevronDown,
  FileCode,
  Share2,
  Copy,
  Trash2,
  X,
  PanelRightClose,
  PanelRightOpen,
  Minus,
  Plus,
  Type,
  RotateCcw,
  Loader2,
  Download,
  PanelLeft,
  PanelBottom,
  PanelRight,
  Sun,
  Moon,
  ArrowUp,
} from 'lucide-react';

// WhatsApp strategy color palette for distinguishable user colors in group chat (contrasty in dark mode)
const WHATSAPP_CHAT_COLORS = [
  '#4ade80', // Green
  '#2dd4bf', // Teal
  '#38bdf8', // Light Blue
  '#c084fc', // Lavender/Purple
  '#f472b6', // Pink
  '#fb923c', // Orange
  '#fbbf24', // Amber/Yellow
  '#a3e635', // Lime
  '#fda4af', // Rose
  '#60a5fa', // Blue
];

const getUserColor = (userId, displayName) => {
  const identifier = userId || displayName || '';
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = identifier.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % WHATSAPP_CHAT_COLORS.length;
  return WHATSAPP_CHAT_COLORS[index];
};

const DEFAULT_CODE = {
  'main.js': `// CollabIDE — Real-time collaborative editor
function greet(name) {
  return \`Hello, \${name}! Welcome to CollabIDE.\`;
}
console.log(greet("World"));`,
  'utils.js': `// utils.js — shared utilities
function formatDate(date) {
  return new Intl.DateTimeFormat('en-GB').format(date);
}
module.exports = { formatDate };`,
  'README.md': `# CollabIDE Room\nCollaborate and execute code live!`,
  'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>CollabIDE Live HTML/CSS</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      margin: 0;
      padding: 30px;
      background: linear-gradient(135deg, #1e3a8a, #0d9488);
      color: white;
      text-align: center;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .card {
      background: rgba(255, 255, 255, 0.15);
      backdrop-filter: blur(10px);
      padding: 30px 40px;
      border-radius: 16px;
      border: 1px solid rgba(255, 255, 255, 0.25);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
      max-width: 460px;
    }
    h1 {
      margin-top: 0;
      font-size: 24px;
      letter-spacing: -0.5px;
    }
    p {
      color: rgba(255, 255, 255, 0.9);
      font-size: 14px;
      line-height: 1.6;
    }
    button {
      background: #38bdf8;
      color: #0f172a;
      border: none;
      padding: 10px 24px;
      border-radius: 8px;
      font-weight: 700;
      cursor: pointer;
      font-size: 14px;
      transition: transform 0.2s, background 0.2s;
    }
    button:hover {
      background: #7dd3fc;
      transform: scale(1.05);
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>🚀 Hello from HTML &amp; CSS!</h1>
    <p>This is a live preview rendered directly inside CollabIDE.</p>
    <button onclick="alert('Interactive HTML/CSS works!')">Click Me</button>
  </div>
</body>
</html>`,
};

/**
 * Boilerplate templates for new files by extension.
 * Used when creating a new file to pre-fill it with starter code.
 */
const BOILERPLATE_TEMPLATES = {
  '.js': `// JavaScript — CollabIDE
console.log('Hello, World!');`,
  '.py': `# Python — CollabIDE
print('Hello, World!')`,
  '.cpp': `// C++ — CollabIDE
#include <iostream>
using namespace std;

int main() {
    cout << "Hello, World!" << endl;
    return 0;
}`,
  '.c': `// C — CollabIDE
#include <stdio.h>

int main() {
    printf("Hello, World!\\n");
    return 0;
}`,
  '.java': `// Java — CollabIDE
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}`,
  '.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>CollabIDE Page</title>
  <style>
    body { font-family: sans-serif; padding: 2rem; }
  </style>
</head>
<body>
  <h1>Hello from CollabIDE!</h1>
</body>
</html>`,
  '.css': `/* CSS — CollabIDE */
body {
  margin: 0;
  font-family: sans-serif;
}`,
  '.md': `# New Document\n\nStart writing here.`,
};

const getBoilerplate = (filename) => {
  const lower = filename.toLowerCase();
  for (const [ext, template] of Object.entries(BOILERPLATE_TEMPLATES)) {
    if (lower.endsWith(ext)) return template;
  }
  return `// ${filename}\n`;
};

/**
 * Supported Languages and Judge0 mapping (FR-23)
 * Languages: JavaScript, Python, C++, C, Java, HTML/CSS
 */
const SUPPORTED_LANGUAGES = [
  { id: 'javascript', name: 'JavaScript', monaco: 'javascript', judge0Id: 63, version: 'Node.js 12.14.0' },
  { id: 'python',     name: 'Python',     monaco: 'python',     judge0Id: 71, version: 'Python 3.8.1' },
  { id: 'cpp',        name: 'C++',        monaco: 'cpp',        judge0Id: 54, version: 'GCC 9.2.0' },
  { id: 'c',          name: 'C',          monaco: 'c',          judge0Id: 50, version: 'GCC 9.2.0' },
  { id: 'java',       name: 'Java',       monaco: 'java',       judge0Id: 62, version: 'OpenJDK 13.0.1' },
  { id: 'html',       name: 'HTML/CSS',   monaco: 'html',       judge0Id: null, version: 'Browser Preview' },
];

const getDefaultLanguage = (filename = '') => {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.py') || lower.endsWith('.pyw')) return 'python';
  if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.cxx') || lower.endsWith('.hpp')) return 'cpp';
  if (lower.endsWith('.c') || lower.endsWith('.h')) return 'c';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.css')) return 'html';
  return 'javascript';
};

/**
 * Converts a flat array of file path strings into a nested tree structure.
 * e.g. ['src/main.js', 'README.md'] ->
 *   [ { type:'folder', name:'src', path:'src', children:[{type:'file',name:'main.js',path:'src/main.js'}] },
 *     { type:'file', name:'README.md', path:'README.md' } ]
 */
function buildFileTree(files) {
  const root = [];
  files.forEach(file => {
    const fullPath = file.name || file;
    const parts = fullPath.split('/');
    if (parts.length === 1) {
      root.push({ type: 'file', name: parts[0], path: parts[0] });
    } else {
      let current = root;
      let currentPath = '';
      for (let i = 0; i < parts.length - 1; i++) {
        const folderName = parts[i];
        currentPath = currentPath ? `${currentPath}/${folderName}` : folderName;
        let folder = current.find(n => n.type === 'folder' && n.name === folderName);
        if (!folder) {
          folder = { type: 'folder', name: folderName, path: currentPath, children: [] };
          current.push(folder);
        }
        current = folder.children;
      }
      const fileName = parts[parts.length - 1];
      if (fileName !== '.gitkeep') {
        current.push({ type: 'file', name: fileName, path: fullPath });
      }
    }
  });
  return root;
}

const FileIcon = ({ name }) => {
  if (!name) return <FileCode size={12} className="text-gray-400 shrink-0" />;
  if (name.endsWith('.js') || name.endsWith('.jsx')) return <span className="text-[#eab308] font-bold text-[9px] w-3.5 text-center shrink-0">JS</span>;
  if (name.endsWith('.ts') || name.endsWith('.tsx')) return <span className="text-[#3b82f6] font-bold text-[9px] w-3.5 text-center shrink-0">TS</span>;
  if (name.endsWith('.py')) return <span className="text-[#3b82f6] font-bold text-[9px] w-3.5 text-center shrink-0">PY</span>;
  if (name.endsWith('.java')) return <span className="text-[#ef4444] font-bold text-[9px] w-3.5 text-center shrink-0">J</span>;
  if (name.endsWith('.cpp') || name.endsWith('.cc')) return <span className="text-[#a855f7] font-bold text-[9px] w-3.5 text-center shrink-0">C++</span>;
  if (name.endsWith('.html')) return <span className="text-[#f97316] font-bold text-[9px] w-3.5 text-center shrink-0"><>&lt;/&gt;</></span>;
  if (name.endsWith('.css')) return <span className="text-[#ec4899] font-bold text-[9px] w-3.5 text-center shrink-0">#</span>;
  if (name.endsWith('.md')) return <span className="text-[#60a5fa] font-bold text-[9px] w-3.5 text-center shrink-0">M&#8595;</span>;
  if (name.endsWith('.json')) return <span className="text-[#fef08a] font-bold text-[9px] w-3.5 text-center shrink-0">&#123;&#125;</span>;
  if (name === '.env') return <Settings size={12} className="text-gray-400 shrink-0" />;
  return <FileCode size={12} className="text-gray-400 shrink-0" />;
};

export default function WorkspaceView({ roomUuid, user, onBack, onRoomSelect, onUserUpdate }) {
  const [room, setRoom] = useState(null);
  const [joinedRooms, setJoinedRooms] = useState([]);
  const [showRoomDropdown, setShowRoomDropdown] = useState(false);
  
  // FR-38: Snapshots
  const [leftPanelTab, setLeftPanelTab] = useState('explorer');
  const [snapshots, setSnapshots] = useState([]);
  const [isSnapshotsLoading, setIsSnapshotsLoading] = useState(false);
  const [restoreSnapshotId, setRestoreSnapshotId] = useState(null);

  useEffect(() => {
    getRooms().then(rooms => setJoinedRooms(rooms)).catch(console.error);
  }, []);
  const [role, setRole] = useState('Viewer');
  const [files, setFiles] = useState([]);
  const [openedFiles, setOpenedFiles] = useState([]);
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [newFileNameInput, setNewFileNameInput] = useState('');
  const [renamingFileName, setRenamingFileName] = useState(null);
  const [renameInputVal, setRenameInputVal] = useState('');
  const [activeFileMenu, setActiveFileMenu] = useState(null);
  const [deleteConfirmFile, setDeleteConfirmFile] = useState(null);
  const [isLastFileWarning, setIsLastFileWarning] = useState(false);
  const [toastMessage, setToastMessage] = useState(null); // { text, type: 'success'|'error'|'warning'|'info' }
  const toastTimerRef = useRef(null);

  const showToast = (text, type = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage({ text, type });
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2500);
  };
  const [activeFile, setActiveFile] = useState('main.js');
  
  // FR-23 Language states
  const [fileLanguages, setFileLanguages] = useState({});
  const [showLangDropdown, setShowLangDropdown] = useState(false);
  const langDropdownRef = useRef(null);

  const currentLanguageId = activeFile ? (fileLanguages[activeFile] || getDefaultLanguage(activeFile)) : 'javascript';
  const currentLangConfig = SUPPORTED_LANGUAGES.find((l) => l.id === currentLanguageId) || SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    function handleClickOutside(event) {
      if (langDropdownRef.current && !langDropdownRef.current.contains(event.target)) {
        setShowLangDropdown(false);
      }
    }
    if (showLangDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showLangDropdown]);

  const handleSelectLanguage = (langId) => {
    if (!activeFile) return;
    setFileLanguages((prev) => ({
      ...prev,
      [activeFile]: langId,
    }));
    setShowLangDropdown(false);

    const langConfig = SUPPORTED_LANGUAGES.find((l) => l.id === langId);
    if (langConfig && editorRef.current && monacoRef.current) {
      const model = editorRef.current.getModel();
      if (model) {
        monacoRef.current.editor.setModelLanguage(model, langConfig.monaco);
      }
    }
    showToast(`Language set to ${langConfig?.name || langId}`, 'info');
  };
  const [isSyncing, setIsSyncing] = useState(true);
  const [syncStatus, setSyncStatus] = useState('Connecting…');
  const [onlineCount, setOnlineCount] = useState(0);

  // Panels visibility
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState('participants'); // participants, chat
  const [isOnlineListOpen, setIsOnlineListOpen] = useState(true);
  const [isFilesTreeOpen, setIsFilesTreeOpen] = useState(true);
  const [activeMenuDropdown, setActiveMenuDropdown] = useState(null);

  // Theme state — the <html> class (managed by App.jsx from localStorage) is the single
  // source of truth, so the Monaco editor always matches the rest of the UI.
  const readIsLightFromDocument = () =>
    document.documentElement.classList.contains('light') ||
    (!document.documentElement.classList.contains('dark') && localStorage.getItem('collabide_theme') === 'light');
  const [isLight, setIsLight] = useState(readIsLightFromDocument);

  useEffect(() => {
    setIsLight(readIsLightFromDocument());
    const observer = new MutationObserver(() => setIsLight(readIsLightFromDocument()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    return () => observer.disconnect();
  }, []);

  const toggleTheme = async () => {
    document.documentElement.classList.add('theme-transition');
    setTimeout(() => {
      document.documentElement.classList.remove('theme-transition');
    }, 300);

    const nextIsLight = !isLight;
    setIsLight(nextIsLight);
    const themeStr = nextIsLight ? 'light' : 'vs-dark';
    if (nextIsLight) {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('collabide_theme', 'light');
    } else {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('collabide_theme', 'vs-dark');
    }
    if (user && onUserUpdate) {
      try {
        const updatedUser = await updateProfile({ theme: themeStr });
        onUserUpdate(updatedUser);
      } catch (err) {
        console.error('Failed to update theme profile:', err);
      }
    }
  };

  // Folder support state
  const [expandedFolders, setExpandedFolders] = useState(new Set());
  const [deletingPaths, setDeletingPaths] = useState(new Set());
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderNameInput, setNewFolderNameInput] = useState('');
  const [createInsideFolder, setCreateInsideFolder] = useState('');
  const [folderMenuTarget, setFolderMenuTarget] = useState(null); // { path, x, y }
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [consoleHeight, setConsoleHeight] = useState(200);
  const [leftPanelWidth, setLeftPanelWidth] = useState(200);
  const [rightPanelWidth, setRightPanelWidth] = useState(280);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState('editor'); // 'editor' | 'room'
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showRoomDeletedModal, setShowRoomDeletedModal] = useState(false);
  const [showCapacityModal, setShowCapacityModal] = useState(false);
  const [capacityErrorMessage, setCapacityErrorMessage] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [roomActionLoading, setRoomActionLoading] = useState(false);
  const [consoleTab, setConsoleTab] = useState('output'); // output, terminal, problems
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showOnboardingBanner, setShowOnboardingBanner] = useState(() => !localStorage.getItem('collabide_seen_onboarding'));

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  // Editor font size state and persistence (FR-26)
  const [editorFontSize, setEditorFontSize] = useState(() => {
    const saved = localStorage.getItem('collabide_editor_font_size');
    if (saved && !isNaN(Number(saved))) {
      return Number(saved);
    }
    return user?.preferences?.fontSize || 14;
  });
  const [fontSizeSaving, setFontSizeSaving] = useState(false);
  const [fontSizeSuccess, setFontSizeSuccess] = useState(false);

  // Sync if user.preferences.fontSize changes externally
  useEffect(() => {
    if (user?.preferences?.fontSize && user.preferences.fontSize !== editorFontSize) {
      const dbSize = user.preferences.fontSize;
      setEditorFontSize(dbSize);
      localStorage.setItem('collabide_editor_font_size', dbSize.toString());
      editorRef.current?.updateOptions({ fontSize: dbSize });
    }
  }, [user?.preferences?.fontSize]);

  const handleFontSizeChange = async (newSize) => {
    const clampedSize = Math.max(10, Math.min(32, Math.round(newSize)));
    setEditorFontSize(clampedSize);
    localStorage.setItem('collabide_editor_font_size', clampedSize.toString());
    editorRef.current?.updateOptions({ fontSize: clampedSize });

    try {
      setFontSizeSaving(true);
      const updatedUser = await updateProfile({
        preferences: { fontSize: clampedSize }
      });
      if (onUserUpdate) {
        onUserUpdate(updatedUser);
      }
      setFontSizeSuccess(true);
      setTimeout(() => setFontSizeSuccess(false), 2000);
    } catch (err) {
      console.error('Failed to persist editor font size:', err);
    } finally {
      setFontSizeSaving(false);
    }
  };

  // Code run/output
  const [outputLines, setOutputLines] = useState([]);
  const [stdinVal, setStdinVal] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');

  // Refs for Yjs and peer connections
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const [ydoc, setYdoc] = useState(null);
  const [provider, setProvider] = useState(null);
  const fileModelsRef = useRef({});
  const voiceSocketRef = useRef(null);
  const peerConnectionsRef = useRef(new Map()); // socketId -> RTCPeerConnection
  const roomRef = useRef(null);
  const isCommittingFileRef = useRef(false);
  const audioElementsRef = useRef(new Map()); // socketId -> HTMLAudioElement

  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [activeWorkspaceUsers, setActiveWorkspaceUsers] = useState([]);

  const voice = useVoiceRoom({ roomUuid, showToast });
  const {
    inVoice,
    isConnectingVoice,
    localStream,
    voiceParticipants,
    isMuted,
    mutedByLeaderMsg,
    editorOnlyMode,
    activeSpeakerSocketId,
    joinVoice,
    leaveVoice,
    toggleMuteSelf,
    toggleEditorOnlyVoice,
    handleMuteAll,
    handleHardMuteParticipant,
    selectedMicId,
    selectedSpeakerId,
    updateDevices
  } = voice;

  // REST details refresh
  useEffect(() => {
    setIsAuthReady(false);
    async function loadDetails() {
      try {
        let details;
        try {
          details = await getRoomDetails(roomUuid);
        } catch (err) {
          if (err.message.includes('Access denied') || err.message.includes('not a member')) {
            // Attempt to join first (self-healing for direct link workspace entries)
            await joinRoom(roomUuid);
            details = await getRoomDetails(roomUuid);
          } else {
            throw err;
          }
        }
        setRoom(details.room);
        roomRef.current = details.room;
        setRole(details.myRole);
        setFiles(details.room.files || []);

        // Preload execution log history
        const history = await getExecutionHistory(roomUuid);
        if (history && history.length > 0) {
          const lines = [];
          history.forEach((h) => {
            lines.push({ text: `[${h.language}] Run triggered by ${h.triggeredBy}`, type: 'info' });
            if (h.stdout) lines.push({ text: h.stdout, type: 'success' });
            if (h.stderr) lines.push({ text: h.stderr, type: 'err' });
            lines.push({ text: `Status: ${h.status} | Time: ${h.time || '?'}s | Memory: ${h.memory || '?'} KB`, type: 'info' });
            lines.push({ text: '----------------------------------------', type: 'info' });
          });
          setOutputLines(lines);
        }
        setIsAuthReady(true);
      } catch (err) {
        console.error('Failed to load room details:', err.message);
      }
    }
    loadDetails();
  }, [roomUuid]);

  // Connect Yjs WebSocket Sync
  useEffect(() => {
    if (!isAuthReady) return;
    const yDocInstance = new Y.Doc();
    setYdoc(yDocInstance);

    // Connect to backend for WebSocket (support Vite dev on :5173, Nginx reverse proxy on :80/:443, or cloud deployment)
    const isViteDev = window.location.port === '5173';
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const wsUrl = isViteDev 
      ? `ws://${window.location.hostname}:3000` 
      : (isLocal 
          ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws` 
          : (import.meta.env.VITE_WS_BACKEND_URL ? import.meta.env.VITE_WS_BACKEND_URL : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`));

    // SDR-01: Negotiate short-lived 60s EdDSA/RS256 ticket via Control Plane and transmit
    // through Sec-WebSocket-Protocol (`collabide.v3, ticket.<JWT>`) — zero JWTs in URL logs.
    // Query carries only `?roomId=` for deterministic Envoy ring-hash affinity (SDR-02).
    const TicketWebSocket = createTicketWebSocketClass({
      roomUuid,
      fetchTicket: requestRoomTicket,
    });

    const providerInstance = new WebsocketProvider(wsUrl, roomUuid, yDocInstance, {
      params: { roomId: roomUuid },
      WebSocketPolyfill: TicketWebSocket,
      maxBackoffTime: 30000, // NFR-07: max 30s backoff for CRDT sync
    });
    setProvider(providerInstance);

    const yfilesInstance = yDocInstance.getArray(`${roomUuid}:files`);
    const updateFilesFromYjs = () => {
      // Keep the REST-loaded list until the server document state has arrived,
      // otherwise a partially-synced (empty) Yjs array would wipe the sidebar.
      if (!providerInstance.synced) return;
      const currentNames = yfilesInstance.toArray();
      // Deduplicate file names to prevent concurrent client initialization race conditions
      const uniqueNames = Array.from(new Set(currentNames));
      setFiles(uniqueNames.map(name => ({ name })));
    };
    yfilesInstance.observe(updateFilesFromYjs);
    providerInstance.on('sync', (isSynced) => {
      if (isSynced) updateFilesFromYjs();
    });

    providerInstance.on('status', ({ status }) => {
      setIsSyncing(status !== 'connected');
      setSyncStatus(status === 'connected' ? 'Synced' : 'Connecting…');
      if (status === 'connected' && providerInstance.ws) {
        providerInstance.ws.addEventListener('message', (event) => {
          try {
            if (typeof event.data === 'string') {
              const data = JSON.parse(event.data);
              if (data.type === 'error' && (data.code === 'ROOM_CAPACITY_EXCEEDED' || (typeof data.message === 'string' && data.message.includes('capacity')))) {
                console.warn('[WS] Room capacity exceeded:', data.message);
                providerInstance.shouldConnect = false;
                providerInstance.disconnect();
                setCapacityErrorMessage(data.message || 'Room capacity exceeded (maximum 20 connections per room).');
                setShowCapacityModal(true);
              } else if (data.type === 'role_update') {
                console.log('[WS] Received role_update:', data.role);
                setRole(data.role);
              } else if (data.type === 'room_closed') {
                console.log('[WS] Room closed by owner');
                setRoom((prev) => prev ? { ...prev, isClosed: true } : prev);
                leaveVoice(); // kick out of voice
              } else if (data.type === 'room_opened') {
                console.log('[WS] Room opened by owner');
                setRoom((prev) => prev ? { ...prev, isClosed: false } : prev);
              } else if (data.type === 'room_deleted') {
                console.log('[WS] Room deleted by owner');
                setShowRoomDeletedModal(true);
              }
            }
          } catch (e) {
            // ignore
          }
        });
      }
    });

    const handleConnectionClose = (event, ws) => {
      if (event && (event.code === 1008 || (typeof event.reason === 'string' && (event.reason.includes('capacity') || event.reason.includes('limit'))))) {
        console.warn('[WS] Connection closed due to room capacity:', event.reason);
        providerInstance.shouldConnect = false;
        providerInstance.disconnect();
        setCapacityErrorMessage(event.reason || 'Room capacity exceeded (maximum 20 connections per room).');
        setShowCapacityModal(true);
      }
    };
    providerInstance.on('connection-close', handleConnectionClose);

    let lastUsersJson = '';
    providerInstance.awareness.on('change', () => {
      const states = providerInstance.awareness.getStates();
      setOnlineCount(states.size);

      const usersMap = new Map();
      states.forEach((state) => {
        if (state.user && state.user.id) {
          usersMap.set(state.user.id, state.user);
        }
      });
      
      const nextUsers = Array.from(usersMap.values());
      const nextUsersJson = JSON.stringify(nextUsers);
      
      // Prevent React re-render storms on remote cursor movements (NFR-04)
      if (nextUsersJson !== lastUsersJson) {
        lastUsersJson = nextUsersJson;
        setActiveWorkspaceUsers(nextUsers);
      }
    });

    const ychat = yDocInstance.getArray(`${roomUuid}:chat`);
    ychat.observe(() => {
      setChatMessages(ychat.toArray());
      const box = document.getElementById('chat-msg-container');
      if (box) box.scrollTop = box.scrollHeight;
    });

    return () => {
      if (fileModelsRef.current) {
        Object.values(fileModelsRef.current).forEach(data => {
          if (data.binding) {
            if (data.isReadOnlyBinding) data.ytext?.unobserve(data.binding);
            else if (typeof data.binding.destroy === 'function') data.binding.destroy();
          }
          if (data.model) data.model.dispose();
        });
        fileModelsRef.current = {};
      }
      yfilesInstance.unobserve(updateFilesFromYjs);
      providerInstance.off('connection-close', handleConnectionClose);
      providerInstance.destroy();
      yDocInstance.destroy();
      setYdoc(null);
      setProvider(null);
    };
  }, [roomUuid, user, isAuthReady]);

  // Update Yjs awareness user info and role dynamically without reconnecting WebSocket
  useEffect(() => {
    if (provider && role) {
      provider.awareness.setLocalStateField('user', {
        name: user.displayName,
        color: getUserColor(user.id || user._id, user.displayName),
        id: user.id || user._id,
        role: role,
      });
    }
  }, [provider, role, user]);

  // Open first file by default on initial workspace load
  useEffect(() => {
    if (files.length > 0 && openedFiles.length === 0) {
      const firstFile = files[0].name;
      setOpenedFiles([firstFile]);
      setActiveFile(firstFile);
    }
  }, [files]);

  // Cleanup Monaco models on unmount to prevent state-reuse conflicts when re-joining room
  useEffect(() => {
    return () => {
      if (monacoRef.current) {
        const models = monacoRef.current.editor.getModels();
        if (models) {
          models.forEach((model) => model.dispose());
        }
      }
    };
  }, []);

  // Register bespoke Collide 2.0 Event Horizon & Mineral Studio Monaco themes
  const handleEditorBeforeMount = (monaco) => {
    monaco.editor.defineTheme('collide-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '677294', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'A78BFA' },
        { token: 'string', foreground: '38BDF8' },
        { token: 'number', foreground: 'E6FF55' },
        { token: 'type', foreground: '7DD3FC' },
        { token: 'function', foreground: 'C4B5FD' },
      ],
      colors: {
        'editor.background': '#06070d',
        'editor.foreground': '#f1f4ff',
        'editorLineNumber.foreground': '#47506d',
        'editorLineNumber.activeForeground': '#a6b0ce',
        'editor.lineHighlightBackground': '#0f1221',
        'editor.selectionBackground': '#282254',
        'editor.inactiveSelectionBackground': '#1a1838',
        'editorCursor.foreground': '#e6ff55',
        'editorIndentGuide.background': '#171b2d',
        'editorIndentGuide.activeBackground': '#2d3454',
        'editorGutter.background': '#06070d',
      },
    });

    monaco.editor.defineTheme('collide-light', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6C7486', fontStyle: 'italic' },
        { token: 'keyword', foreground: '4F46E5' },
        { token: 'string', foreground: '0284C7' },
        { token: 'number', foreground: 'B45309' },
        { token: 'type', foreground: '0369A1' },
      ],
      colors: {
        'editor.background': '#f8f9fb',
        'editor.foreground': '#14161d',
        'editorLineNumber.foreground': '#949cad',
        'editorLineNumber.activeForeground': '#14161d',
        'editor.lineHighlightBackground': '#eef0f5',
        'editor.selectionBackground': '#dbe2fb',
        'editorCursor.foreground': '#4f46e5',
        'editorGutter.background': '#f8f9fb',
      },
    });
  };

  // Monaco Editor Binding
  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // ─────────────────────────────────────────────────────────────────────────────
    // FR-25: Toggle Comment helper (supports HTML block comments)
    // ─────────────────────────────────────────────────────────────────────────────
    const toggleComment = () => {
      const model = editor.getModel();
      if (!model) return;
      const langId = model.getLanguageId();

      // HTML utilizes block comment syntax
      if (langId === 'html') {
        const selection = editor.getSelection();
        if (selection && !selection.isEmpty()) {
          const blockCommentAction = editor.getAction('editor.action.blockComment');
          if (blockCommentAction) {
            blockCommentAction.run();
            return;
          }
        }

        // Single cursor line comment toggling for HTML
        const lineNum = selection ? selection.startLineNumber : editor.getPosition()?.lineNumber || 1;
        const lineContent = model.getLineContent(lineNum);
        const trimmed = lineContent.trim();

        if (trimmed.startsWith('<' + '!--') && trimmed.endsWith('--' + '>')) {
          // Uncomment line: remove leading and trailing markers
          const startIdx = lineContent.indexOf('<' + '!--');
          const endIdx = lineContent.lastIndexOf('--' + '>') + 3;
          const innerText = trimmed.slice(4, -3).trim();
          editor.executeEdits('toggleComment', [{
            range: new monaco.Range(lineNum, startIdx + 1, lineNum, endIdx + 1),
            text: innerText
          }]);
        } else if (trimmed.length > 0) {
          // Comment line
          const firstNonWs = lineContent.search(/\S/);
          const leadingWs = lineContent.slice(0, firstNonWs === -1 ? 0 : firstNonWs);
          editor.executeEdits('toggleComment', [{
            range: new monaco.Range(lineNum, 1, lineNum, lineContent.length + 1),
            text: `${leadingWs}<` + `!-- ${trimmed} --` + `>`
          }]);
        }
      } else {
        // JavaScript, Python, C, C++, Java, CSS
        const lineCommentAction = editor.getAction('editor.action.commentLine');
        if (lineCommentAction) {
          lineCommentAction.run();
        }
      }
    };

    /**
     * ─────────────────────────────────────────────────────────────────────────────
     * ROLE ENFORCEMENT & CLIENT-SIDE READ-ONLY KEYBOARD SHIELD (NFR-50)
     * AND STANDARD EDITOR KEYBINDINGS (FR-25)
     * ─────────────────────────────────────────────────────────────────────────────
     * Standard Keybindings (FR-25):
     * - Undo: Ctrl+Z / Cmd+Z
     * - Redo: Ctrl+Y / Cmd+Y and Ctrl+Shift+Z / Cmd+Shift+Z
     * - Find: Ctrl+F / Cmd+F
     * - Select All: Ctrl+A / Cmd+A
     * - Toggle Comment: Ctrl+/ / Cmd+/
     *
     * Keystrokes are intercepted directly to prevent browser default shortcut
     * collisions (e.g., Ctrl+Y browser history, Ctrl+F browser search bar).
     * Mutating shortcuts are strictly checked against `window._collabIdeReadOnly`
     * to preserve role security.
     * ─────────────────────────────────────────────────────────────────────────────
     */

    // Cross-platform Monaco keybindings (NFR-54: Windows/Linux Ctrl vs macOS Cmd)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      handleRunCode();
    });

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      if (window._collabIdeRole === 'Owner') {
        handleManualSnapshot();
      } else {
        showToast('Workspace changes are saved automatically.', 'info');
      }
    });

    // Enforce read-only behavior by intercepting keyboard events, bypassing y-monaco readOnly lock issues
    editor.onKeyDown((e) => {
      // FR-25: Direct keydown overrides for standard editor keybindings
      if (e.ctrlKey || e.metaKey) {
        // Redo: Ctrl+Y / Cmd+Y
        if (e.keyCode === monaco.KeyCode.KeyY) {
          e.preventDefault();
          e.stopPropagation();
          if (!window._collabIdeReadOnly) {
            editor.trigger('keyboard', 'redo', null);
          }
          return;
        }

        // Redo: Ctrl+Shift+Z / Cmd+Shift+Z
        if (e.shiftKey && e.keyCode === monaco.KeyCode.KeyZ) {
          e.preventDefault();
          e.stopPropagation();
          if (!window._collabIdeReadOnly) {
            editor.trigger('keyboard', 'redo', null);
          }
          return;
        }

        // Undo: Ctrl+Z / Cmd+Z
        if (!e.shiftKey && e.keyCode === monaco.KeyCode.KeyZ) {
          e.preventDefault();
          e.stopPropagation();
          if (!window._collabIdeReadOnly) {
            editor.trigger('keyboard', 'undo', null);
          }
          return;
        }

        // Comment/Uncomment: Ctrl+/ / Cmd+/
        if (e.keyCode === monaco.KeyCode.Slash) {
          e.preventDefault();
          e.stopPropagation();
          if (!window._collabIdeReadOnly) {
            toggleComment();
          }
          return;
        }

        // Find: Ctrl+F / Cmd+F
        if (e.keyCode === monaco.KeyCode.KeyF) {
          e.preventDefault();
          e.stopPropagation();
          editor.getAction('actions.find')?.run();
          return;
        }

        // Select All: Ctrl+A / Cmd+A
        if (e.keyCode === monaco.KeyCode.KeyA) {
          e.preventDefault();
          e.stopPropagation();
          editor.trigger('keyboard', 'editor.action.selectAll', null);
          return;
        }
      }

      if (window._collabIdeReadOnly) {
        // Allow navigation keys
        const allowedKeys = [
          monaco.KeyCode.UpArrow, monaco.KeyCode.DownArrow,
          monaco.KeyCode.LeftArrow, monaco.KeyCode.RightArrow,
          monaco.KeyCode.PageUp, monaco.KeyCode.PageDown,
          monaco.KeyCode.Home, monaco.KeyCode.End,
          monaco.KeyCode.Escape
        ];
        
        // Allow Ctrl+C, Ctrl+A, Ctrl+F in read-only mode
        if (e.ctrlKey || e.metaKey) {
          if (
            e.keyCode === monaco.KeyCode.KeyC || 
            e.keyCode === monaco.KeyCode.KeyA || 
            e.keyCode === monaco.KeyCode.KeyF
          ) {
            return;
          }
        }
        
        if (!allowedKeys.includes(e.keyCode)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    });

    // ─────────────────────────────────────────────────────────────────────────────
    // FR-25: Register explicit Monaco editor commands for the command manager
    // ─────────────────────────────────────────────────────────────────────────────
    // 1. Undo: Ctrl+Z / Cmd+Z
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyZ, () => {
      if (!window._collabIdeReadOnly) editor.trigger('keyboard', 'undo', null);
    });

    // 2. Redo: Ctrl+Y / Cmd+Y and Ctrl+Shift+Z / Cmd+Shift+Z
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyY, () => {
      if (!window._collabIdeReadOnly) editor.trigger('keyboard', 'redo', null);
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyZ, () => {
      if (!window._collabIdeReadOnly) editor.trigger('keyboard', 'redo', null);
    });

    // 3. Find: Ctrl+F / Cmd+F
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF, () => {
      editor.getAction('actions.find')?.run();
    });

    // 4. Select All: Ctrl+A / Cmd+A
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyA, () => {
      editor.trigger('keyboard', 'editor.action.selectAll', null);
    });

    // 5. Toggle Comment: Ctrl+/ / Cmd+/
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Slash, () => {
      if (!window._collabIdeReadOnly) toggleComment();
    });

    bindEditorModel(activeFile);
  };

  const bindEditorModel = (fileName) => {
    if (!editorRef.current || !ydoc || !provider || !monacoRef.current) return;

    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const ytext = ydoc.getText(`${roomUuid}:${fileName}`);
    const isReadOnly = room?.isClosed || role === 'Viewer' || (editorOnlyMode && role === 'Editor' && !inVoice);

    if (!fileModelsRef.current[fileName]) {
      const activeLangId = fileLanguages[fileName] || getDefaultLanguage(fileName);
      const langConfig = SUPPORTED_LANGUAGES.find((l) => l.id === activeLangId) || SUPPORTED_LANGUAGES[0];
      
      const uri = monaco.Uri.parse(`file:///${fileName}`);
      let model = monaco.editor.getModel(uri);
      if (!model) {
        model = monaco.editor.createModel(ytext.toString(), langConfig.monaco, uri);
      }
      model.setEOL(0); // Enforce LF line endings

      let binding = null;
      if (isReadOnly) {
        binding = () => {
          const text = ytext.toString();
          if (model.getValue() !== text) {
            model.setValue(text);
          }
        };
        binding();
        ytext.observe(binding);
      } else {
        import('y-monaco').then(({ MonacoBinding }) => {
          if (!fileModelsRef.current[fileName]) return;
          binding = new MonacoBinding(
            ytext,
            model,
            new Set([editor]),
            provider.awareness
          );
          fileModelsRef.current[fileName].binding = binding;
        });
      }
      fileModelsRef.current[fileName] = { model, binding, isReadOnlyBinding: isReadOnly, ytext };
    } else {
      // Re-evaluate binding if role changed
      const fileData = fileModelsRef.current[fileName];
      if (fileData.isReadOnlyBinding !== isReadOnly) {
        if (fileData.binding) {
          if (fileData.isReadOnlyBinding) fileData.ytext.unobserve(fileData.binding);
          else if (typeof fileData.binding.destroy === 'function') fileData.binding.destroy();
        }
        let binding = null;
        if (isReadOnly) {
          binding = () => {
            const text = ytext.toString();
            if (fileData.model.getValue() !== text) {
              fileData.model.setValue(text);
            }
          };
          binding();
          ytext.observe(binding);
          fileData.binding = binding;
        } else {
          import('y-monaco').then(({ MonacoBinding }) => {
            if (!fileModelsRef.current[fileName]) return;
            binding = new MonacoBinding(
              ytext,
              fileData.model,
              new Set([editor]),
              provider.awareness
            );
            fileModelsRef.current[fileName].binding = binding;
          });
        }
        fileData.isReadOnlyBinding = isReadOnly;
      }
    }

    const fileData = fileModelsRef.current[fileName];
    if (fileData && fileData.model) {
      editor.setModel(fileData.model);
      const activeLangId = fileLanguages[fileName] || getDefaultLanguage(fileName);
      const langConfig = SUPPORTED_LANGUAGES.find((l) => l.id === activeLangId) || SUPPORTED_LANGUAGES[0];
      monaco.editor.setModelLanguage(fileData.model, langConfig.monaco);
    }
  };

  useEffect(() => {
    if (editorRef.current && ydoc && provider) {
      bindEditorModel(activeFile);
    }
  }, [activeFile, ydoc, provider, role, editorOnlyMode, inVoice]);

  // Run code handler (FR-23)
  const handleRunCode = async () => {
    if (!editorRef.current || isRunning || !activeFile) return;
    setIsRunning(true);
    setConsoleOpen(true);

    const activeLangId = fileLanguages[activeFile] || getDefaultLanguage(activeFile);
    const langConfig = SUPPORTED_LANGUAGES.find((l) => l.id === activeLangId) || SUPPORTED_LANGUAGES[0];

    if (langConfig.id === 'html') {
      setConsoleTab('preview');
    } else {
      setConsoleTab('output');
    }

    setOutputLines((prev) => [
      ...prev,
      {
        text: `> Running ${activeFile} (${langConfig.name} · Judge0 ID: ${langConfig.judge0Id ?? 'Browser Preview'})...`,
        type: 'info',
      },
    ]);

    try {
      const code = editorRef.current.getValue();
      const result = await apiRunCode(roomUuid, { code, language: langConfig.id, stdin: stdinVal });

      const newLines = [];
      if (result.stdout) newLines.push({ text: result.stdout, type: 'success' });
      if (result.stderr) newLines.push({ text: result.stderr, type: 'err' });
      newLines.push({
        text: `Status: ${result.status} | Language: ${result.language || langConfig.name} (ID: ${result.languageId ?? langConfig.judge0Id ?? 'Client'}) | Time: ${result.time || '?'}s | Memory: ${result.memory || '?'} KB`,
        type: 'info',
      });
      newLines.push({ text: '----------------------------------------', type: 'info' });

      setOutputLines((prev) => [...prev, ...newLines]);
    } catch (err) {
      setOutputLines((prev) => [...prev, { text: `Error: ${err.message}`, type: 'err' }]);
    } finally {
      setIsRunning(false);
    }
  };

  // Copy console output to clipboard (NFR-54: cross-browser with fallback)
  const handleCopyOutput = async () => {
    const textToCopy = outputLines.map(line => line.text).join('\n');
    if (textToCopy) {
      const success = await safeCopyToClipboard(textToCopy);
      if (success) {
        showToast('Console output copied!', 'success');
      } else {
        showToast('Failed to copy output', 'error');
      }
    }
  };

  // Clear console output
  const handleClearOutput = () => {
    setOutputLines([]);
  };

  // Resize console height via mouse drag

  // NFR-55: Responsive panel resize clamping ensuring minimum screen resolution (1280x720) compliance
  const handleLeftPanelResize = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = leftPanelWidth;
    const doResize = (moveEvent) => {
      const winW = window.innerWidth || 1280;
      const currentRightW = rightPanelOpen ? rightPanelWidth : 0;
      // Reserve 40px for activity bar and at least 380px for Monaco editor
      const maxAllowed = Math.max(160, Math.min(300, winW - currentRightW - 40 - 380));
      const nextWidth = Math.max(160, Math.min(startWidth + (moveEvent.clientX - startX), maxAllowed));
      setLeftPanelWidth(nextWidth);
    };
    const stopResize = () => {
      window.removeEventListener('mousemove', doResize);
      window.removeEventListener('mouseup', stopResize);
    };
    window.addEventListener('mousemove', doResize);
    window.addEventListener('mouseup', stopResize);
  };

  const handleRightPanelResize = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = rightPanelWidth;
    const doResize = (moveEvent) => {
      setRightPanelWidth(Math.max(250, Math.min(startWidth - (moveEvent.clientX - startX), 600)));
    };
    const stopResize = () => {
      window.removeEventListener('mousemove', doResize);
      window.removeEventListener('mouseup', stopResize);
    };
    window.addEventListener('mousemove', doResize);
    window.addEventListener('mouseup', stopResize);
  };

  const handleConsoleResize = (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = consoleHeight;

    const doResize = (moveEvent) => {
      const deltaY = startY - moveEvent.clientY;
      const winH = window.innerHeight || 720;
      // Ensure console cannot exceed 45% of vertical viewport (max 300px on 720p)
      const maxAllowedHeight = Math.max(120, Math.min(300, Math.floor(winH * 0.45)));
      const newHeight = Math.max(100, Math.min(maxAllowedHeight, startHeight + deltaY));
      setConsoleHeight(newHeight);
    };

    const stopResize = () => {
      window.removeEventListener('mousemove', doResize);
      window.removeEventListener('mouseup', stopResize);
    };

    window.addEventListener('mousemove', doResize);
    window.addEventListener('mouseup', stopResize);
  };

  // NFR-55: Responsive clamping when window itself is resized down to 1280x720 or lower
  useEffect(() => {
    const handleViewportResize = () => {
      const winW = window.innerWidth || 1280;
      const winH = window.innerHeight || 720;

      setLeftPanelWidth((prev) => {
        const maxLeft = Math.max(160, Math.min(300, Math.floor(winW * 0.25)));
        return Math.max(160, Math.min(prev, maxLeft));
      });

      setRightPanelWidth((prev) => {
        const maxRight = Math.max(180, Math.min(340, Math.floor(winW * 0.30)));
        return Math.max(180, Math.min(prev, maxRight));
      });

      setConsoleHeight((prev) => {
        const maxConsole = Math.max(100, Math.min(300, Math.floor(winH * 0.45)));
        return Math.max(100, Math.min(prev, maxConsole));
      });

      // Force Monaco layout recalculation on viewport resize across Chrome, Firefox, Edge
      if (editorRef.current) {
        editorRef.current.layout();
      }
    };

    window.addEventListener('resize', handleViewportResize);
    return () => window.removeEventListener('resize', handleViewportResize);
  }, []);

  // Create new file dynamically (VS Code style inline creation)
  const handleCreateFile = (parentFolderPath = '') => {
    if (role === 'Viewer') {
      showToast('Viewers cannot create files. Ask the Room Leader to promote you.', 'warning');
      return;
    }
    if (!ydoc) return;
    setCreateInsideFolder(parentFolderPath);
    setIsCreatingFile(true);
    setNewFileNameInput('');
    isCommittingFileRef.current = false;
    // Auto-expand the target folder
    if (parentFolderPath) {
      setExpandedFolders(prev => new Set([...prev, parentFolderPath]));
    }
  };

  // Global Cross-Platform Keyboard Shortcuts (NFR-54: Windows/Linux Ctrl vs macOS Cmd)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const isMac = detectPlatform().isMac;
      const isPrimaryMod = isMac ? e.metaKey : e.ctrlKey;

      // Primary + Enter: Run code
      if (isPrimaryMod && e.key === 'Enter') {
        e.preventDefault();
        handleRunCode();
      }
      // Primary + S: Intercept browser Save Page dialog & trigger snapshot or inform
      else if (isPrimaryMod && e.key && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (role === 'Owner') {
          handleManualSnapshot();
        } else {
          showToast('Workspace changes are saved automatically.', 'info');
        }
      }
      // Alt + N: New File
      else if (e.altKey && e.key && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleCreateFile();
      }
      // Primary + B: Toggle left file explorer
      else if (isPrimaryMod && e.key && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setLeftPanelOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleRunCode, handleCreateFile, showToast]);

  // Create new folder (inserts a .gitkeep placeholder to represent it)
  const handleCreateFolder = (parentFolderPath = '') => {
    if (role === 'Viewer') {
      showToast('Viewers cannot create folders.', 'warning');
      return;
    }
    if (!ydoc) return;
    setCreateInsideFolder(parentFolderPath);
    setIsCreatingFolder(true);
    setNewFolderNameInput('');
    if (parentFolderPath) {
      setExpandedFolders(prev => new Set([...prev, parentFolderPath]));
    }
  };

  const handleCommitNewFolder = () => {
    const trimmed = newFolderNameInput.trim();
    if (!trimmed) {
      setIsCreatingFolder(false);
      return;
    }
    if (!/^[a-zA-Z0-9_\-]+$/.test(trimmed)) {
      showToast('Invalid folder name. Only letters, numbers, dashes, and underscores allowed.', 'error');
      setTimeout(() => document.getElementById('new-folder-input')?.focus(), 50);
      return;
    }
    const folderPath = createInsideFolder ? `${createInsideFolder}/${trimmed}` : trimmed;
    const placeholderPath = `${folderPath}/.gitkeep`;
    const yfiles = ydoc.getArray(`${roomUuid}:files`);
    if (yfiles.toArray().some(f => f === placeholderPath || f.startsWith(`${folderPath}/`))) {
      showToast('A folder with this name already exists.', 'warning');
      setTimeout(() => document.getElementById('new-folder-input')?.focus(), 50);
      return;
    }
    yfiles.push([placeholderPath]);
    setExpandedFolders(prev => new Set([...prev, folderPath]));
    setIsCreatingFolder(false);
    setNewFolderNameInput('');
  };

  const handleNewFolderKeyDown = (e) => {
    if (e.key === 'Enter') handleCommitNewFolder();
    else if (e.key === 'Escape') { setIsCreatingFolder(false); setNewFolderNameInput(''); }
  };

  const handleDeleteFolder = (folderPath) => {
    if (role === 'Viewer') return;
    const yfiles = ydoc.getArray(`${roomUuid}:files`);
    const fileNames = yfiles.toArray();
    const indices = fileNames
      .map((name, idx) => ({ name, idx }))
      .filter(({ name }) => name === `${folderPath}/.gitkeep` || name.startsWith(`${folderPath}/`))
      .map(({ idx }) => idx);
      
    const filesToDelete = indices.map(idx => fileNames[idx]);
    setDeletingPaths(prev => new Set([...prev, folderPath, ...filesToDelete]));

    setTimeout(() => {
      ydoc.transact(() => {
        [...indices].sort((a, b) => b - a).forEach(idx => {
          const currentFileNames = yfiles.toArray();
          const freshIdx = currentFileNames.indexOf(fileNames[idx]);
          if (freshIdx !== -1) yfiles.delete(freshIdx, 1);
        });
      });
      setOpenedFiles(prev => prev.filter(f => !f.startsWith(`${folderPath}/`)));
      if (activeFile.startsWith(`${folderPath}/`)) {
        const remaining = fileNames.filter(f => !f.startsWith(`${folderPath}/`) && f !== `${folderPath}/.gitkeep`);
        setActiveFile(remaining[0] || '');
      }
      setExpandedFolders(prev => { const s = new Set(prev); s.delete(folderPath); return s; });
      setDeletingPaths(prev => {
        const next = new Set(prev);
        next.delete(folderPath);
        filesToDelete.forEach(f => next.delete(f));
        return next;
      });
      showToast(`Folder "${folderPath.split('/').pop()}" deleted`, 'success');
    }, 200);
  };

  const handleCommitNewFile = () => {
    if (isCommittingFileRef.current) return;
    isCommittingFileRef.current = true;

    const trimmed = newFileNameInput.trim();
    if (!trimmed) {
      setIsCreatingFile(false);
      isCommittingFileRef.current = false;
      return;
    }

    // Basic filename safety validation
    if (!/^[a-zA-Z0-9_\-\.]+$/.test(trimmed)) {
      showToast('Invalid file name. Only alphanumeric, dashes, underscores, and dots allowed.', 'error');
      isCommittingFileRef.current = false;
      setTimeout(() => {
        document.getElementById('new-file-input')?.focus();
      }, 50);
      return;
    }

    const yfiles = ydoc.getArray(`${roomUuid}:files`);
    // Build full path (prefix with parent folder if creating inside one)
    const fullPath = createInsideFolder ? `${createInsideFolder}/${trimmed}` : trimmed;
    if (yfiles.toArray().includes(fullPath)) {
      showToast('A file with this name already exists.', 'warning');
      isCommittingFileRef.current = false;
      setTimeout(() => {
        document.getElementById('new-file-input')?.focus();
      }, 50);
      return;
    }

    // Write boilerplate content into the Yjs text document for this new file
    const ytext = ydoc.getText(`${roomUuid}:${fullPath}`);
    const boilerplate = DEFAULT_CODE[fullPath] || getBoilerplate(fullPath);
    
    ydoc.transact(() => {
      yfiles.push([fullPath]);
      if (ytext.toString().length === 0) {
        ytext.insert(0, boilerplate);
      }
    });

    setActiveFile(fullPath);
    setOpenedFiles(prev => prev.includes(fullPath) ? prev : [...prev, fullPath]);
    setIsCreatingFile(false);
    setNewFileNameInput('');
    setCreateInsideFolder('');
    isCommittingFileRef.current = false;
  };

  const handleNewFileKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleCommitNewFile();
    } else if (e.key === 'Escape') {
      setIsCreatingFile(false);
      setNewFileNameInput('');
      isCommittingFileRef.current = false;
    }
  };

  const handleFileDoubleClick = (e, fileName) => {
    e.preventDefault();
    if (role === 'Viewer') return; // Viewers can't modify files
    setActiveFileMenu({
      fileName,
      x: e.clientX,
      y: e.clientY,
    });
  };

  const handleRenameFile = (oldName) => {
    if (role === 'Viewer') return;
    setRenamingFileName(oldName);
    setRenameInputVal(oldName);
    isCommittingFileRef.current = false;
  };

  const handleCommitRename = (oldName) => {
    if (isCommittingFileRef.current) return;
    isCommittingFileRef.current = true;

    const trimmed = renameInputVal.trim();
    if (!trimmed || trimmed === oldName) {
      setRenamingFileName(null);
      isCommittingFileRef.current = false;
      return;
    }

    // Basic safety validation
    if (!/^[a-zA-Z0-9_\-\.]+$/.test(trimmed)) {
      showToast('Invalid file name. Only alphanumeric, dashes, underscores, and dots allowed.', 'error');
      isCommittingFileRef.current = false;
      setTimeout(() => {
        document.getElementById('rename-file-input')?.focus();
      }, 50);
      return;
    }

    const yfiles = ydoc.getArray(`${roomUuid}:files`);
    if (yfiles.toArray().includes(trimmed)) {
      showToast('A file with this name already exists.', 'warning');
      isCommittingFileRef.current = false;
      setTimeout(() => {
        document.getElementById('rename-file-input')?.focus();
      }, 50);
      return;
    }

    // Collaborative Yjs Rename logic: copy content, then swap entries
    const oldYText = ydoc.getText(`${roomUuid}:${oldName}`);
    const newYText = ydoc.getText(`${roomUuid}:${trimmed}`);
    
    ydoc.transact(() => {
      newYText.insert(0, oldYText.toString());
      
      const fileNames = yfiles.toArray();
      const idx = fileNames.indexOf(oldName);
      if (idx !== -1) {
        yfiles.delete(idx, 1);
        yfiles.insert(idx, [trimmed]);
      }
    });

    if (activeFile === oldName) {
      setActiveFile(trimmed);
    }

    // Rename inside opened tabs list if present
    setOpenedFiles(prev => prev.map(name => name === oldName ? trimmed : name));

    setRenamingFileName(null);
    setRenameInputVal('');
    isCommittingFileRef.current = false;
  };

  const handleRenameKeyDown = (e, oldName) => {
    if (e.key === 'Enter') {
      handleCommitRename(oldName);
    } else if (e.key === 'Escape') {
      setRenamingFileName(null);
      setRenameInputVal('');
      isCommittingFileRef.current = false;
    }
  };

  const handleDeleteFile = (fileName) => {
    if (role === 'Viewer') return;
    // Don't delete the last file to ensure stability
    // Use `files` state (what the explorer shows) rather than yfiles.length which may lag behind REST-loaded data
    if (files.length <= 1) {
      setDeleteConfirmFile(fileName);
      setIsLastFileWarning(true);
      return;
    }

    // Show custom confirmation modal
    setIsLastFileWarning(false);
    setDeleteConfirmFile(fileName);
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirmFile || !ydoc) return;
    const yfiles = ydoc.getArray(`${roomUuid}:files`);
    const fileNames = yfiles.toArray();
    const idx = fileNames.indexOf(deleteConfirmFile);
    if (idx !== -1) {
      const fileToDelete = deleteConfirmFile;
      setDeletingPaths(prev => new Set([...prev, fileToDelete]));
      setDeleteConfirmFile(null);
      
      setTimeout(() => {
        ydoc.transact(() => {
          const currentFileNames = yfiles.toArray();
          const freshIdx = currentFileNames.indexOf(fileToDelete);
          if (freshIdx !== -1) yfiles.delete(freshIdx, 1);
        });

        if (activeFile === fileToDelete) {
          const remaining = fileNames.filter(name => name !== fileToDelete);
          setActiveFile(remaining[0]);
        }

        // Remove from opened tabs list if present
        setOpenedFiles(prev => prev.filter(name => name !== fileToDelete));
        
        setDeletingPaths(prev => {
          const next = new Set(prev);
          next.delete(fileToDelete);
          return next;
        });
      }, 200);
    }
  };

  // Close an opened tab
  const handleCloseFile = (fileName) => {
    const updated = openedFiles.filter((name) => name !== fileName);
    setOpenedFiles(updated);

    if (activeFile === fileName) {
      if (updated.length > 0) {
        setActiveFile(updated[updated.length - 1]);
      } else {
        setActiveFile('');
      }
    }
  };

  // FR-57: Export single active file
  const handleExportFile = () => {
    if (!activeFile || !ydoc) return;
    const ytext = ydoc.getText(`${roomUuid}:${activeFile}`);
    const content = ytext.toString();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.split('/').pop() || 'export.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${a.download}`, 'success');
  };

  // FR-57: Export whole workspace as ZIP
  const handleExportWorkspace = async () => {
    if (!ydoc) return;
    try {
      showToast('Preparing workspace export...', 'info');
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      
      const yfiles = ydoc.getArray(`${roomUuid}:files`);
      const filePaths = yfiles.toArray();
      
      filePaths.forEach(path => {
        const ytext = ydoc.getText(`${roomUuid}:${path}`);
        zip.file(path, ytext.toString());
      });
      
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(room?.name || 'Workspace').replace(/[^a-zA-Z0-9]/g, '_')}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Workspace exported successfully!', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to export workspace', 'error');
    }
  };

  // FR-37: Manual Snapshot Trigger
  async function handleManualSnapshot() {
    try {
      showToast('Saving workspace...', 'info');
      await forceRoomSnapshot(roomUuid);
      showToast('Workspace saved.', 'success');
      if (leftPanelTab === 'snapshots') loadSnapshots();
    } catch (err) {
      console.error(err);
      showToast('Failed to save workspace', 'error');
    }
  }

  const loadSnapshots = async () => {
    setIsSnapshotsLoading(true);
    try {
      const data = await getRoomSnapshots(roomUuid);
      setSnapshots(data || []);
    } catch (err) {
      console.error(err);
      showToast('Failed to load snapshots', 'error');
    } finally {
      setIsSnapshotsLoading(false);
    }
  };

  useEffect(() => {
    if (leftPanelTab === 'snapshots' && role === 'Owner') {
      loadSnapshots();
    }
  }, [leftPanelTab, role, roomUuid]);

  const handleRestoreSnapshot = async () => {
    if (!restoreSnapshotId) return;
    try {
      showToast('Restoring snapshot...', 'info');
      if (provider) {
        provider.disconnect();
      }
      await restoreRoomSnapshot(roomUuid, restoreSnapshotId);
      showToast('Snapshot restored! Reloading...', 'success');
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      console.error(err);
      showToast('Failed to restore snapshot', 'error');
      if (provider && !provider.shouldConnect) {
        provider.connect();
      }
    } finally {
      setRestoreSnapshotId(null);
    }
  };

  // Chat message sender
  const handleSendChat = () => {
    if (!chatInput.trim() || !ydoc) return;
    const ychat = ydoc.getArray(`${roomUuid}:chat`);
    ychat.push([
      {
        userId: user.id || user._id,
        displayName: user.displayName,
        avatarColor: user.avatarColor,
        text: chatInput.trim(),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setChatInput('');
  };

  const handleRoleChange = async (targetUserId, newRole) => {
    try {
      await promoteMember(roomUuid, targetUserId, newRole);
      const details = await getRoomDetails(roomUuid);
      setRoom(details.room);
    } catch (err) {
      console.error('Failed to change role:', err.message);
      showToast(`Failed to change role: ${err.message}`, 'error');
    }
  };

  const isUserLeader = role === 'Owner' || role === 'Room Leader';

  return (
    <div className="bg-surface text-on-surface font-ui overflow-hidden h-screen flex flex-col select-none">
      {/* Top Bar */}
      <header className="h-[46px] shrink-0 bg-surface-panel border-b border-outline-subtle flex items-center justify-between px-3.5 z-40">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              leaveVoice();
              onBack();
            }}
            className="flex items-center px-1 text-on-surface hover:opacity-80 transition-opacity cursor-pointer shrink-0"
            title="Back to Workspaces"
          >
            <CollideLogo size={16} />
          </button>

          <span className="text-outline shrink-0">/</span>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowRoomDropdown(!showRoomDropdown)}
              className="text-[13px] font-medium text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <span className="max-w-[140px] truncate">{room?.name || 'Loading...'}</span>
              <ChevronDown
                size={12}
                className={`transition-transform duration-150 ${showRoomDropdown ? 'rotate-180' : ''}`}
              />
            </button>

            {showRoomDropdown && (
              <div className="absolute top-full left-0 mt-2 w-60 bg-surface-elevated border border-outline rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="px-3 py-2 border-b border-outline-subtle flex justify-between items-center">
                  <span className="text-[10px] font-semibold text-on-surface-muted uppercase tracking-wider">
                    Switch workspace
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowRoomDropdown(false);
                    }}
                    className="p-0.5 text-on-surface-muted hover:text-on-surface hover:bg-surface-hover rounded cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto py-1">
                  {joinedRooms.map((r) => (
                    <button
                      type="button"
                      key={r.uuid}
                      className={`w-full text-left px-3 py-1.5 text-xs font-medium hover:bg-surface-hover transition-colors cursor-pointer ${
                        r.uuid === roomUuid
                          ? 'text-accent-nebula bg-surface-active'
                          : 'text-on-surface'
                      }`}
                      onClick={() => {
                        setShowRoomDropdown(false);
                        if (r.uuid !== roomUuid && onRoomSelect) {
                          onRoomSelect(r.uuid);
                        }
                      }}
                    >
                      {r.name}
                    </button>
                  ))}
                  {joinedRooms.length === 0 && (
                    <div className="px-3 py-2 text-xs text-on-surface-muted">No other workspaces</div>
                  )}
                </div>
                <div className="p-1.5 border-t border-outline-subtle">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await safeCopyToClipboard(window.location.href);
                      if (ok) showToast('Invite link copied!', 'success');
                      setShowRoomDropdown(false);
                    }}
                    className="w-full text-left text-xs font-medium text-accent-nebula hover:bg-surface-hover px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy size={13} /> Copy invite link
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* File Tabs */}
          <div className="flex items-end h-[46px] ml-2 overflow-x-auto no-scrollbar min-w-0 flex-1">
            {openedFiles.map((fileName) => (
              <div
                key={fileName}
                className={`px-3 h-full text-xs font-code flex items-center border-r border-outline-subtle gap-2 cursor-pointer select-none transition-colors group/tab shrink-0 ${
                  activeFile === fileName
                    ? 'bg-surface text-on-surface border-b-2 border-b-accent-nebula'
                    : 'bg-transparent text-on-surface-muted hover:bg-surface-hover hover:text-on-surface border-b-2 border-b-transparent'
                }`}
                onClick={() => setActiveFile(fileName)}
              >
                <div className="flex items-center gap-1.5 h-full">
                  <FileIcon name={fileName.split('/').pop()} />
                  <span title={fileName}>{fileName.split('/').pop()}</span>
                </div>
                <button
                  type="button"
                  className="text-on-surface-muted hover:text-on-surface hover:bg-surface-hover rounded p-0.5 flex items-center justify-center opacity-0 group-hover/tab:opacity-100 transition-opacity cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseFile(fileName);
                  }}
                  title="Close tab"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-2">
          <button
            type="button"
            onClick={() => handleExportFile()}
            disabled={!activeFile}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-medium rounded-lg transition-colors ${
              !activeFile
                ? 'opacity-45 cursor-not-allowed border-outline-subtle text-on-surface-muted bg-surface-elevated'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-hover border-outline-subtle bg-surface-elevated cursor-pointer'
            }`}
            title="Download active file"
          >
            <Download size={13} />
            <span className="hidden xl:inline">Download</span>
          </button>

          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-on-surface bg-surface-elevated hover:bg-surface-hover border border-outline-subtle text-xs font-medium rounded-lg transition-colors cursor-pointer"
            title="Share workspace link or code"
          >
            <Share2 size={13} className="text-accent-nebula" />
            <span>Share</span>
          </button>

          {/* Language Selector */}
          <div className="relative" ref={langDropdownRef}>
            <button
              type="button"
              onClick={() => setShowLangDropdown((prev) => !prev)}
              disabled={!activeFile}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                showLangDropdown
                  ? 'bg-surface-active border-accent-nebula text-on-surface'
                  : 'bg-surface-elevated hover:bg-surface-hover border-outline-subtle text-on-surface-variant hover:text-on-surface'
              } ${!activeFile ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}`}
              title="Select language"
            >
              <FileCode size={13} className="text-accent-cryo shrink-0" />
              <span>{currentLangConfig.name}</span>
              <ChevronDown
                size={12}
                className={`transition-transform duration-150 ${showLangDropdown ? 'rotate-180' : ''}`}
              />
            </button>

            {showLangDropdown && (
              <div className="absolute right-0 mt-1.5 w-56 bg-surface-elevated border border-outline rounded-xl shadow-2xl py-1.5 z-50">
                <div className="px-3 py-1.5 text-[10px] font-semibold text-on-surface-muted tracking-wider uppercase border-b border-outline-subtle mb-1">
                  Runtime language
                </div>
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const isSelected = currentLangConfig.id === lang.id;
                  return (
                    <button
                      type="button"
                      key={lang.id}
                      onClick={() => handleSelectLanguage(lang.id)}
                      className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-surface-active text-on-surface font-medium'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-hover'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-accent-nebula' : 'bg-on-surface-muted/40'
                          }`}
                        />
                        <div className="flex flex-col">
                          <span>{lang.name}</span>
                          <span className="text-[10px] text-on-surface-muted">{lang.version}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleRunCode}
            disabled={isRunning || role === 'Viewer' || !activeFile}
            title={`Run code (${formatShortcut('Enter', { ctrlOrCmd: true })})`}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
              isRunning || role === 'Viewer' || !activeFile
                ? 'bg-surface-hover text-on-surface-muted cursor-not-allowed'
                : 'btn-cta cursor-pointer'
            }`}
          >
            {isRunning ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                <span>Running</span>
              </>
            ) : (
              <>
                <Play size={12} fill="currentColor" />
                <span>Run</span>
              </>
            )}
          </button>

          {/* Layout Toggles */}
          <div className="flex items-center bg-surface-base border border-outline-subtle rounded-lg p-0.5 ml-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className={`p-1 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                sidebarOpen
                  ? 'bg-surface-active text-on-surface'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
              title="Toggle Explorer"
            >
              <PanelLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => setConsoleOpen(!consoleOpen)}
              className={`p-1 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                consoleOpen
                  ? 'bg-surface-active text-on-surface'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
              title="Toggle Console"
            >
              <PanelBottom size={14} />
            </button>
            <button
              type="button"
              onClick={() => setRightPanelOpen(!rightPanelOpen)}
              className={`p-1 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                rightPanelOpen
                  ? 'bg-surface-active text-on-surface'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
              title="Toggle Collaboration Panel"
            >
              <PanelRight size={14} />
            </button>
          </div>

          <button
            onClick={toggleFullscreen}
            type="button"
            className="p-1.5 rounded-lg text-on-surface-muted hover:text-on-surface hover:bg-surface-hover transition-colors flex items-center justify-center cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            <span className="material-symbols-outlined text-[17px]">
              {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
            </span>
          </button>

          <button
            onClick={toggleTheme}
            type="button"
            className="p-1.5 rounded-lg text-on-surface-muted hover:text-on-surface hover:bg-surface-hover transition-colors flex items-center justify-center cursor-pointer"
            title={`Switch to ${isLight ? 'Dark' : 'Light'} theme`}
          >
            {isLight ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsTab('editor');
              setShowSettingsModal(true);
            }}
            className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold border border-outline-subtle cursor-pointer"
            style={{ backgroundColor: getUserColor(user.id || user._id, user.displayName), color: '#050608' }}
            title={user.displayName}
          >
            {user.displayName.charAt(0).toUpperCase()}
          </button>
        </div>
      </header>

      {/* Main container */}
      <div className="flex flex-1 overflow-hidden">
        {/* Activity Bar (48px) */}
        <aside className="w-activity-bar-width h-full flex flex-col items-center py-2.5 bg-surface-base border-r border-outline-subtle shrink-0">
          <div className="flex flex-col gap-2 w-full items-center">
            <button
              type="button"
              className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                sidebarOpen && leftPanelTab === 'explorer'
                  ? 'bg-surface-active text-accent-nebula'
                  : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-hover'
              }`}
              onClick={() => {
                if (sidebarOpen && leftPanelTab === 'explorer') setSidebarOpen(false);
                else {
                  setSidebarOpen(true);
                  setLeftPanelTab('explorer');
                }
              }}
              title="Explorer"
            >
              <Folder size={17} />
            </button>
            {role === 'Owner' && (
              <button
                type="button"
                className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  sidebarOpen && leftPanelTab === 'snapshots'
                    ? 'bg-surface-active text-accent-nebula'
                    : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-hover'
                }`}
                onClick={() => {
                  if (sidebarOpen && leftPanelTab === 'snapshots') setSidebarOpen(false);
                  else {
                    setSidebarOpen(true);
                    setLeftPanelTab('snapshots');
                  }
                }}
                title="Snapshots (Version History)"
              >
                <RotateCcw size={17} />
              </button>
            )}
          </div>

          <div className="mt-auto flex flex-col gap-2 w-full items-center">
            <button
              type="button"
              className="w-9 h-9 flex items-center justify-center rounded-lg text-on-surface-muted hover:text-on-surface hover:bg-surface-hover transition-colors cursor-pointer"
              title="Settings"
              onClick={() => {
                setSettingsTab('editor');
                setShowSettingsModal(true);
              }}
            >
              <Settings size={17} />
            </button>
            <button
              type="button"
              className="w-9 h-9 flex items-center justify-center rounded-lg text-on-surface-muted hover:text-accent-red hover:bg-red-500/10 transition-colors cursor-pointer"
              onClick={() => {
                leaveVoice();
                onBack();
              }}
              title="Exit workspace"
            >
              <LogOut size={17} />
            </button>
          </div>
        </aside>

        {/* Sidebar explorer panel */}
          <nav 
            style={{ width: sidebarOpen ? `${leftPanelWidth}px` : '0px' }} 
            className={`h-full bg-surface-panel border-r border-outline-subtle flex flex-col shrink-0 select-none relative transition-all duration-300 ease-in-out overflow-hidden ${!sidebarOpen ? 'border-r-0 opacity-0' : ''}`}
          >
              <div className="absolute top-0 right-0 w-[4px] h-full bg-transparent hover:bg-accent-blue cursor-col-resize transition-colors z-50 translate-x-1/2" onMouseDown={handleLeftPanelResize} />
              
              {leftPanelTab === 'explorer' && (
                <>
                  {/* Explorer Top Header */}
                  <div className="px-5 py-2.5 flex items-center justify-between text-on-surface-muted">
                    <span className="text-[11px] text-on-surface uppercase tracking-wide">Explorer</span>
                  </div>

              <div className="flex-1 overflow-y-auto outline-none custom-scrollbar pb-4" tabIndex={0}>
                {/* Workspace Root Row */}
                <div 
                  className="px-2 py-1.5 flex items-center justify-between group/root cursor-pointer hover:bg-surface-hover transition-colors"
                  onClick={() => setIsFilesTreeOpen(!isFilesTreeOpen)}
                >
                  <div className="flex items-center gap-0.5 min-w-0 flex-1">
                    <span
                      className="material-symbols-outlined text-[16px] text-on-surface-muted transition-transform duration-150 shrink-0"
                      style={{ transform: isFilesTreeOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}
                    >
                      chevron_right
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface truncate">{room?.name || 'Workspace'}</span>
                  </div>

                  {/* Root Action Icons */}
                  {role !== 'Viewer' && (
                    <div className="flex items-center gap-1 opacity-0 group-hover/root:opacity-100 transition-opacity mr-2 shrink-0">
                      <button
                        className="p-0.5 text-on-surface-muted hover:text-on-surface rounded"
                        onClick={(e) => { e.stopPropagation(); handleCreateFile(''); }}
                        title="New File"
                      >
                        <VscNewFile size={15} />
                      </button>
                      <button
                        className="p-0.5 text-on-surface-muted hover:text-on-surface rounded"
                        onClick={(e) => { e.stopPropagation(); handleCreateFolder(''); }}
                        title="New Folder"
                      >
                        <VscNewFolder size={15} />
                      </button>
                      <button
                        className="p-0.5 text-on-surface-muted hover:text-on-surface rounded"
                        onClick={(e) => { e.stopPropagation(); showToast('Explorer synced', 'info'); }}
                        title="Refresh Explorer"
                      >
                        <VscRefresh size={15} />
                      </button>
                      <button
                        className="p-0.5 text-on-surface-muted hover:text-on-surface rounded"
                        onClick={(e) => { e.stopPropagation(); setExpandedFolders(new Set()); }}
                        title="Collapse All"
                      >
                        <VscCollapseAll size={15} />
                      </button>
                      <button
                        className="p-0.5 text-on-surface-muted hover:text-on-surface rounded"
                        onClick={(e) => { e.stopPropagation(); handleExportWorkspace(); }}
                        title="Download Workspace (ZIP)"
                      >
                        <VscDesktopDownload size={15} />
                      </button>
                    </div>
                  )}
                </div>

                {/* File/Folder Tree */}
              {isFilesTreeOpen && (() => {


                const renderTree = (nodes, depth = 0) => (
                    <div className="flex flex-col">
                      {nodes.map((node) => {
                        const indent = depth * 12 + 16;
                        if (node.type === 'folder') {
                          const isOpen = expandedFolders.has(node.path);
                          return (
                            <div key={node.path}>
                              {/* Folder Row */}
                              <div
                                className={`flex items-center py-1 cursor-pointer text-on-surface-variant hover:text-on-surface hover:bg-surface-hover group/folder transition-colors ${deletingPaths.has(node.path) ? 'scale-90 opacity-0' : ''}`}
                                style={{ paddingLeft: `${indent}px`, paddingRight: '8px' }}
                                onClick={() => setExpandedFolders(prev => {
                                  const s = new Set(prev);
                                  if (s.has(node.path)) s.delete(node.path); else s.add(node.path);
                                  return s;
                                })}
                              >
                                <span
                                  className="material-symbols-outlined text-[13px] text-on-surface-muted transition-transform duration-100 shrink-0 mr-1"
                                  style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}
                                >
                                  chevron_right
                                </span>
                                <span className="material-symbols-outlined text-[13px] text-on-surface-muted shrink-0 mr-1.5">
                                  {isOpen ? 'folder_open' : 'folder'}
                                </span>
                                <span className="text-[12px] truncate flex-1">{node.name}</span>

                                {/* Folder hover actions */}
                                {role !== 'Viewer' && (
                                  <div className="flex items-center gap-0.5 opacity-0 group-hover/folder:opacity-100 transition-opacity ml-auto shrink-0">
                                    <button
                                      className="p-0.5 hover:bg-surface-active rounded text-on-surface-muted hover:text-on-surface cursor-pointer"
                                      onClick={(e) => { e.stopPropagation(); handleCreateFile(node.path); }}
                                      title="New File"
                                    >
                                      <VscNewFile size={14} />
                                    </button>
                                    <button
                                      className="p-0.5 hover:bg-surface-active rounded text-on-surface-muted hover:text-on-surface cursor-pointer"
                                      onClick={(e) => { e.stopPropagation(); handleCreateFolder(node.path); }}
                                      title="New Folder"
                                    >
                                      <VscNewFolder size={14} />
                                    </button>
                                    <button
                                      className="p-0.5 hover:bg-red-500/20 rounded text-on-surface-muted hover:text-accent-red cursor-pointer"
                                      onClick={(e) => { e.stopPropagation(); handleDeleteFolder(node.path); }}
                                      title="Delete Folder"
                                    >
                                      <span className="material-symbols-outlined text-[13px]">delete</span>
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Inline folder/file creation input shown inside this folder */}
                              {isOpen && isCreatingFolder && createInsideFolder === node.path && (
                                <div
                                  className="flex items-center py-0.5 bg-surface-hover"
                                  style={{ paddingLeft: `${indent + 28}px`, paddingRight: '8px' }}
                                >
                                  <span className="material-symbols-outlined text-[13px] text-on-surface-muted shrink-0 mr-1.5">folder</span>
                                  <input
                                    id="new-folder-input"
                                    type="text"
                                    className="bg-surface-elevated border border-accent-nebula rounded text-[12px] px-1.5 py-0.5 text-on-surface outline-none w-full"
                                    value={newFolderNameInput}
                                    onChange={(e) => setNewFolderNameInput(e.target.value)}
                                    onKeyDown={handleNewFolderKeyDown}
                                    onBlur={handleCommitNewFolder}
                                    autoFocus
                                  />
                                </div>
                              )}
                              {isOpen && isCreatingFile && createInsideFolder === node.path && (
                                <div
                                  className="flex items-center py-0.5 bg-surface-hover"
                                  style={{ paddingLeft: `${indent + 28}px`, paddingRight: '8px' }}
                                >
                                  <FileIcon name={newFileNameInput || 'new'} />
                                  <input
                                    id="new-file-input"
                                    type="text"
                                    className="bg-surface-elevated border border-accent-nebula rounded text-[12px] px-1.5 py-0.5 text-on-surface outline-none w-full ml-1.5"
                                    value={newFileNameInput}
                                    onChange={(e) => setNewFileNameInput(e.target.value)}
                                    onKeyDown={handleNewFileKeyDown}
                                    onBlur={handleCommitNewFile}
                                    autoFocus
                                  />
                                </div>
                              )}

                              {/* Children */}
                              {isOpen && renderTree(node.children, depth + 1)}
                            </div>
                          );
                        }

                        // File Row
                        return (
                          <div
                            key={node.path}
                            className={`flex items-center py-1 cursor-pointer transition-colors group/file ${
                              activeFile === node.path
                                ? 'bg-surface-active text-on-surface font-medium border-l-2 border-accent-nebula'
                                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-hover border-l-2 border-transparent'
                            } ${deletingPaths.has(node.path) ? 'scale-90 opacity-0' : ''}`}
                            style={{ paddingLeft: `${indent + 18}px`, paddingRight: '8px' }}
                            onClick={() => {
                              setActiveFile(node.path);
                              if (!openedFiles.includes(node.path)) {
                                setOpenedFiles([...openedFiles, node.path]);
                              }
                            }}
                            onDoubleClick={(e) => handleFileDoubleClick(e, node.path)}
                            onContextMenu={(e) => handleFileDoubleClick(e, node.path)}
                          >
                            <FileIcon name={node.name} />
                            {renamingFileName === node.path ? (
                              <input
                                id="rename-file-input"
                                type="text"
                                className="bg-surface-elevated border border-accent-nebula rounded text-[12px] px-1.5 py-0.5 text-on-surface outline-none w-full ml-1.5"
                                value={renameInputVal}
                                onChange={(e) => setRenameInputVal(e.target.value)}
                                onKeyDown={(e) => handleRenameKeyDown(e, node.path)}
                                onBlur={() => handleCommitRename(node.path)}
                                autoFocus
                                onClick={(e) => e.stopPropagation()}
                              />
                            ) : (
                              <span className="text-[12px] font-code truncate flex-1 ml-1.5">{node.name}</span>
                            )}
                            {role !== 'Viewer' && renamingFileName !== node.path && (
                              <button
                                className="ml-auto shrink-0 text-on-surface-muted hover:text-on-surface opacity-0 group-hover/file:opacity-100 transition-opacity p-0.5 rounded hover:bg-surface-active cursor-pointer"
                                onClick={(e) => { e.stopPropagation(); handleFileDoubleClick(e, node.path); }}
                                title="File options"
                              >
                                <span className="material-symbols-outlined text-[13px]">more_horiz</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                  
                  const tree = buildFileTree(files);
                return (
                  <div className="pt-0.5">
                    {/* Root-level inline creation inputs */}
                    {isCreatingFolder && createInsideFolder === '' && (
                        <div className="flex items-center py-0.5 bg-surface-hover" style={{ paddingLeft: '32px', paddingRight: '8px' }}>
                          <span className="material-symbols-outlined text-[14px] text-on-surface-muted shrink-0 mr-1.5">folder</span>
                          <input
                            id="new-folder-input"
                            type="text"
                            className="bg-surface-elevated border border-accent-nebula rounded text-[12px] px-1.5 py-0.5 text-on-surface outline-none w-full"
                            value={newFolderNameInput}
                            onChange={(e) => setNewFolderNameInput(e.target.value)}
                            onKeyDown={handleNewFolderKeyDown}
                            onBlur={handleCommitNewFolder}
                            autoFocus
                          />
                        </div>
                      )}
                      {isCreatingFile && createInsideFolder === '' && (
                        <div className="flex items-center py-0.5 bg-surface-hover" style={{ paddingLeft: '32px', paddingRight: '8px' }}>
                          <FileIcon name={newFileNameInput || 'new'} />
                          <input
                            id="new-file-input"
                            type="text"
                            className="bg-surface-elevated border border-accent-nebula rounded text-[12px] px-1.5 py-0.5 text-on-surface outline-none w-full ml-1.5"
                            value={newFileNameInput}
                            onChange={(e) => setNewFileNameInput(e.target.value)}
                            onKeyDown={handleNewFileKeyDown}
                            onBlur={handleCommitNewFile}
                            autoFocus
                          />
                        </div>
                      )}
                      {renderTree(tree)}
                  </div>
                );
              })()}
            </div>

            <div className="p-4 border-t border-outline-subtle mt-auto">
              <button
                className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-md border border-accent-blue/30 text-[9px] font-medium text-accent-blue hover:bg-accent-blue/10 transition-colors"
                onClick={async () => {
                  const ok = await safeCopyToClipboard(window.location.href);
                  if (ok) showToast('Share link copied!', 'success');
                }}
              >
                <Share2 size={13} /> Share invite link
              </button>
            </div>
            </>
          )}

          {leftPanelTab === 'snapshots' && (
            <>
              <div className="px-5 py-2.5 flex items-center justify-between text-on-surface-muted border-b border-outline/30">
                <span className="text-[11px] text-on-surface uppercase tracking-wide">Snapshots</span>
              </div>
              <div className="flex-1 overflow-y-auto outline-none custom-scrollbar p-3 flex flex-col gap-2">
                {isSnapshotsLoading ? (
                  <div className="flex items-center justify-center py-4 text-on-surface-muted text-[11px]">
                    <Loader2 className="animate-spin mr-2" size={14} /> Loading...
                  </div>
                ) : snapshots.length === 0 ? (
                  <div className="text-[11px] text-on-surface-muted p-2 text-center mt-4 border border-dashed border-outline/50 rounded p-4 bg-surface-elevated/30">
                    No snapshots available.<br/><br/>Trigger a manual save with Ctrl+S.
                  </div>
                ) : (
                  [...snapshots].reverse().map(snap => (
                    <div key={snap._id} className="bg-surface-elevated p-3 rounded flex flex-col gap-2 border border-outline/30 hover:border-accent-blue/30 transition-colors">
                      <div className="text-[10px] text-on-surface font-semibold flex items-center gap-1.5 text-accent-blue overflow-hidden whitespace-nowrap text-ellipsis">
                        <RotateCcw size={11} className="shrink-0" /> <span className="truncate">{new Date(snap.createdAt).toLocaleString()}</span>
                      </div>
                      <button
                        onClick={() => setRestoreSnapshotId(snap._id)}
                        className="bg-accent-blue/10 hover:bg-accent-blue/20 text-accent-blue border border-accent-blue/30 text-[10px] py-1 px-2 rounded font-medium flex items-center justify-center w-full mt-1 transition-colors shadow-sm whitespace-nowrap"
                      >
                        Restore Version
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
          </nav>

        {/* Editor center workspace */}
        <main className="flex-1 flex flex-col min-w-[380px] bg-surface relative overflow-hidden">
          {showOnboardingBanner && (
            <div className="bg-surface-panel border-b border-outline-subtle px-4 py-2 flex items-center justify-between text-on-surface text-xs gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-on-surface-variant text-xs">
                <span className="font-medium text-on-surface">Workspace ready</span>
                <span>Edit live with teammates</span>
                <span>Click <strong className="text-on-surface">Share</strong> to invite</span>
                <span>Click <strong className="text-on-surface">Run</strong> to execute</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowOnboardingBanner(false);
                  localStorage.setItem('collabide_seen_onboarding', 'true');
                }}
                className="px-2.5 py-1 border border-outline bg-surface-elevated hover:bg-surface-hover text-on-surface rounded-md text-[11px] font-medium transition-colors shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          <div className="flex-1 min-h-[200px] relative overflow-hidden">
            {!activeFile ? (
              <div className="w-full h-full flex flex-col items-center justify-center bg-surface select-none">
                <div className="mb-6 opacity-35">
                  <CollideLogo size={26} />
                </div>
                <h2 className="display-editorial text-xl text-on-surface mb-1.5">No file open</h2>
                <p className="text-xs text-on-surface-muted max-w-xs text-center mb-5">
                  Choose a file from the explorer or create a new one to start editing.
                </p>
                <button
                  type="button"
                  onClick={() => handleCreateFile('')}
                  className="flex items-center gap-4 px-4 py-2 bg-surface-elevated hover:bg-surface-hover border border-outline rounded-lg text-xs text-on-surface transition-colors cursor-pointer"
                >
                  <span>New file</span>
                  <span className="text-[11px] font-code text-on-surface-muted">{formatShortcut('N', { altOrOpt: true })}</span>
                </button>
              </div>
            ) : (
              <Editor
                height="100%"
                path={activeFile}
                language={currentLangConfig.monaco}
                theme={isLight ? 'collide-light' : 'collide-dark'}
                beforeMount={handleEditorBeforeMount}
                loading="Loading editor..."
                onMount={handleEditorDidMount}
                options={{
                  fontSize: editorFontSize,
                  fontFamily: MONOSPACE_FONT_STACK,
                  minimap: { enabled: false },
                  smoothScrolling: true,
                  automaticLayout: true,
                  lineNumbersMinChars: 3,
                  cursorBlinking: 'smooth',
                  cursorSmoothCaretAnimation: 'on',
                  padding: { top: 14 },
                  readOnly: room?.isClosed || role === 'Viewer' || (editorOnlyMode && role === 'Editor' && !inVoice),
                  contextmenu: (() => {
                    const isReadOnly = room?.isClosed || role === 'Viewer' || (editorOnlyMode && role === 'Editor' && !inVoice);
                    window._collabIdeReadOnly = isReadOnly;
                    return !isReadOnly;
                  })(),
                }}
              />
            )}

            {role === 'Viewer' && (
              <div className="absolute bottom-4 left-6 pointer-events-none select-none text-on-surface-muted opacity-40 font-code tracking-widest text-[10px]">
                VIEW ONLY
              </div>
            )}

            <div className="absolute bottom-4 right-5 glass-panel px-3 py-1 rounded-full flex items-center gap-2 border border-outline-subtle z-10">
              <span className="w-1.5 h-1.5 rounded-full bg-accent-green" />
              <span className="text-[11px] font-medium text-on-surface-variant">{onlineCount} in room</span>
            </div>
          </div>

          {/* Integrated Console */}
             <section 
               className={`border-t border-outline-subtle flex flex-col bg-surface-panel relative shrink-0 transition-all duration-200 overflow-hidden ${!consoleOpen ? 'border-t-0 opacity-0' : ''}`}
               style={{ height: consoleOpen ? `${consoleHeight}px` : '0px' }}
             >
               <div 
                 className="absolute top-0 left-0 w-full h-[4px] bg-transparent hover:bg-accent-nebula cursor-row-resize transition-colors z-20" 
                 onMouseDown={handleConsoleResize}
               />
              <div className="flex items-center justify-between px-3 h-9 border-b border-outline-subtle">
                <div className="flex h-full items-center gap-1">
                  <button
                    type="button"
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                      consoleTab === 'output' ? 'bg-surface-active text-on-surface font-medium' : 'text-on-surface-muted hover:text-on-surface'
                    }`}
                    onClick={() => setConsoleTab('output')}
                  >
                    Output
                  </button>
                  <button
                    type="button"
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                      consoleTab === 'terminal' ? 'bg-surface-active text-on-surface font-medium' : 'text-on-surface-muted hover:text-on-surface'
                    }`}
                    onClick={() => setConsoleTab('terminal')}
                  >
                    Terminal
                  </button>
                  <button
                    type="button"
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                      consoleTab === 'problems' ? 'bg-surface-active text-on-surface font-medium' : 'text-on-surface-muted hover:text-on-surface'
                    }`}
                    onClick={() => setConsoleTab('problems')}
                  >
                    Problems
                  </button>
                  {(currentLangConfig.id === 'html' || activeFile?.endsWith('.html') || activeFile?.endsWith('.htm')) && (
                    <button
                      type="button"
                      className={`px-2.5 py-1 text-xs rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                        consoleTab === 'preview' ? 'bg-surface-active text-on-surface font-medium' : 'text-on-surface-muted hover:text-on-surface'
                      }`}
                      onClick={() => setConsoleTab('preview')}
                    >
                      <span>Web Preview</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-accent-green" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="p-1.5 text-on-surface-muted hover:text-accent-red hover:bg-red-500/10 rounded-md transition-colors cursor-pointer"
                    onClick={handleClearOutput}
                    title="Clear output"
                  >
                    <VscTrash size={14} />
                  </button>
                  <button
                    type="button"
                    className="p-1.5 text-on-surface-muted hover:text-on-surface hover:bg-surface-hover rounded-md transition-colors cursor-pointer"
                    onClick={() => setConsoleHeight(consoleHeight > 300 ? 220 : window.innerHeight - 160)}
                    title="Toggle console height"
                  >
                    <VscChromeMaximize size={13} />
                  </button>
                  <button
                    type="button"
                    className="p-1.5 text-on-surface-muted hover:text-on-surface hover:bg-surface-hover rounded-md transition-colors cursor-pointer"
                    onClick={() => setConsoleOpen(false)}
                    title="Close console"
                  >
                    <VscClose size={14} />
                  </button>
                </div>
              </div>

              <div className="flex-1 p-3 font-code text-xs overflow-hidden bg-surface flex flex-col">
                {consoleTab === 'output' && (
                  <div className="flex flex-col flex-1 h-full gap-2">
                    <div className="flex-1 overflow-y-auto text-on-surface">
                      {outputLines.length === 0 ? (
                        <div className="text-on-surface-muted">Press Run to execute the active file.</div>
                      ) : (
                        outputLines.map((line, idx) => (
                          <div
                            key={idx}
                            className={`output-line ${
                              line.type === 'success'
                                ? 'text-accent-green'
                                : line.type === 'err'
                                ? 'text-accent-red font-medium'
                                : 'text-on-surface-muted'
                            } mt-1 whitespace-pre-wrap`}
                          >
                            {line.text}
                          </div>
                        ))
                      )}
                    </div>
                    <div className="shrink-0 pt-2 border-t border-outline-subtle">
                      <div className="text-[10px] text-on-surface-muted font-ui font-medium mb-1 uppercase tracking-wider">Standard Input</div>
                      <textarea
                        className="w-full h-14 bg-surface-elevated border border-outline-subtle rounded-lg text-xs text-on-surface p-2 focus:border-accent-nebula outline-none resize-none font-code"
                        placeholder="Provide program input here..."
                        value={stdinVal}
                        onChange={(e) => setStdinVal(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {consoleTab === 'terminal' && (
                  <div className="text-on-surface-variant overflow-y-auto flex-1 space-y-1.5">
                    <div className="text-accent-green">Collide console ready.</div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-on-surface">{room?.name || 'workspace'} %</span>
                      <span className="w-1.5 h-4 bg-accent-nebula/80" />
                    </div>
                  </div>
                )}

                {consoleTab === 'problems' && (
                  <div className="text-on-surface-muted overflow-y-auto flex-1">No problems detected.</div>
                )}

                {consoleTab === 'preview' && (
                  <div className="w-full h-full bg-white rounded-lg overflow-hidden flex flex-col border border-outline-subtle">
                    <div className="bg-[#eceef2] border-b border-black/10 px-3 py-1.5 text-[11px] text-[#474e5e] font-code flex items-center justify-between select-none shrink-0">
                      <span>Browser preview</span>
                      <span className="opacity-60">HTML / CSS</span>
                    </div>
                    <iframe
                      title="HTML CSS Live Preview"
                      srcDoc={editorRef.current ? editorRef.current.getValue() : ''}
                      className="w-full flex-1 border-0 bg-white"
                      sandbox="allow-scripts allow-modals"
                    />
                  </div>
                )}
              </div>
            </section>
        </main>

        {/* Right side tab panels (Participants / Chat) */}
          <aside 
            style={{ width: rightPanelOpen ? `${rightPanelWidth}px` : '0px' }} 
            className={`h-full bg-surface-panel border-l border-outline-subtle flex flex-col shrink-0 relative transition-all duration-200 overflow-hidden ${!rightPanelOpen ? 'border-l-0 opacity-0' : ''}`}
          >
            <div className="absolute top-0 left-0 w-[4px] h-full bg-transparent hover:bg-accent-nebula cursor-col-resize transition-colors z-50 -translate-x-1/2" onMouseDown={handleRightPanelResize} />
            <div className="flex items-center justify-between border-b border-outline-subtle pr-2 bg-surface-panel h-10 shrink-0">
              <div className="flex flex-1 h-full">
                <button
                  type="button"
                  className={`flex-1 h-full text-xs font-medium transition-colors cursor-pointer ${
                    rightPanelTab === 'participants'
                      ? 'text-on-surface border-b-2 border-accent-nebula bg-transparent'
                      : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-hover'
                  }`}
                  onClick={() => setRightPanelTab('participants')}
                >
                  People ({onlineCount})
                </button>
                <button
                  type="button"
                  className={`flex-1 h-full text-xs font-medium transition-colors cursor-pointer ${
                    rightPanelTab === 'chat'
                      ? 'text-on-surface border-b-2 border-accent-nebula bg-transparent'
                      : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-hover'
                  }`}
                  onClick={() => setRightPanelTab('chat')}
                >
                  Chat
                </button>
              </div>
              <button
                type="button"
                onClick={() => setRightPanelOpen(false)}
                className="p-1 text-on-surface-muted hover:text-on-surface rounded hover:bg-surface-hover transition-colors ml-1 cursor-pointer"
                title="Collapse panel"
              >
                <span className="material-symbols-outlined text-[14px]">chevron_right</span>
              </button>
            </div>

            {rightPanelTab === 'participants' && (
              <div className="p-3 flex flex-col gap-2 overflow-y-auto flex-1 select-none">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setIsOnlineListOpen(!isOnlineListOpen)}
                    className="flex items-center gap-1 text-[10px] font-semibold text-on-surface-muted uppercase tracking-wider hover:text-on-surface transition-colors cursor-pointer"
                  >
                    <span
                      className="material-symbols-outlined text-[13px] transition-transform duration-150"
                      style={{ transform: isOnlineListOpen ? 'rotate(0deg)' : 'rotate(-90deg)' }}
                    >
                      expand_more
                    </span>
                    <span>Online ({onlineCount})</span>
                  </button>
                  {isUserLeader && (
                    <div className="flex gap-1.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={handleMuteAll}
                        className="px-2 py-0.5 rounded-md border border-outline-subtle bg-surface-elevated hover:border-accent-red/40 hover:text-accent-red text-on-surface-variant transition-colors cursor-pointer"
                      >
                        Mute all
                      </button>
                      <button
                        type="button"
                        onClick={toggleEditorOnlyVoice}
                        className="px-2 py-0.5 rounded-md border border-outline-subtle bg-surface-elevated hover:border-accent-nebula text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                      >
                        {editorOnlyMode ? 'Unlock' : 'Lock'}
                      </button>
                    </div>
                  )}
                </div>

                {isOnlineListOpen && (
                  <div className="flex flex-col gap-1">
                    {/* Local user entry */}
                    <div className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-surface-hover transition-colors">
                      <div className="relative">
                        <div
                          className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold"
                          style={{ backgroundColor: getUserColor(user.id || user._id, user.displayName), color: '#050608' }}
                        >
                          {user.displayName.charAt(0).toUpperCase()}
                        </div>
                        {inVoice && !isMuted && (
                          <div className="absolute inset-0 rounded-full border border-accent-green speaking-pulse" />
                        )}
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-accent-green border-2 border-surface-panel rounded-full" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-medium text-on-surface truncate">{user.displayName} (You)</span>
                          <span className="text-[10px] px-1.5 py-0.5 bg-surface-elevated border border-outline-subtle text-on-surface-variant rounded font-medium">
                            {role}
                          </span>
                        </div>
                        <span className={`text-[11px] ${inVoice && !isMuted ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                          {inVoice ? (isMuted ? 'Muted' : 'In voice') : 'Not in voice'}
                        </span>
                      </div>
                    </div>

                    {/* Remote workspace participants */}
                    {activeWorkspaceUsers
                      .filter((p) => p.id !== (user.id || user._id))
                      .map((p) => {
                        const voiceP = voiceParticipants.find((vp) => vp.userId === p.id);
                        return (
                          <div key={p.id} className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-surface-hover group transition-colors">
                            <div className="relative">
                              <div
                                className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold"
                                style={{ backgroundColor: p.color || '#38bdf8', color: '#050608' }}
                              >
                                {(p.name || 'U').charAt(0).toUpperCase()}
                              </div>
                              {voiceP && activeSpeakerSocketId === voiceP.socketId && (
                                <div className="absolute inset-0 rounded-full border border-accent-green speaking-pulse" />
                              )}
                              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-accent-green border-2 border-surface-panel rounded-full" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-medium text-on-surface truncate">{p.name}</span>
                                {isUserLeader ? (
                                  <select
                                    value={p.role || 'Viewer'}
                                    onChange={(e) => handleRoleChange(p.id, e.target.value)}
                                    className="bg-surface-elevated border border-outline-subtle rounded-md text-[10px] text-on-surface px-1.5 py-0.5 outline-none cursor-pointer focus:border-accent-nebula"
                                  >
                                    <option value="Viewer">Viewer</option>
                                    <option value="Editor">Editor</option>
                                    {role === 'Owner' && <option value="Room Leader">Leader</option>}
                                  </select>
                                ) : (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-elevated border border-outline-subtle text-on-surface-muted font-medium">
                                    {p.role || 'Viewer'}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 text-[11px] text-on-surface-muted">
                                {voiceP ? (
                                  voiceP.isMuted ? (
                                    <>
                                      <MicOff size={11} className="text-accent-red" />
                                      <span>Muted</span>
                                    </>
                                  ) : (
                                    <span className="text-accent-green">In voice</span>
                                  )
                                ) : (
                                  <span>Not in voice</span>
                                )}
                              </div>
                            </div>

                            {isUserLeader && voiceP && (
                              <button
                                type="button"
                                onClick={() => handleHardMuteParticipant(voiceP.socketId, voiceP.isHardMuted)}
                                className="opacity-0 group-hover:opacity-100 p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
                                title={voiceP.isHardMuted ? 'Release hard mute' : 'Hard mute member'}
                              >
                                <MoreHorizontal size={15} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {rightPanelTab === 'chat' && (
              <div className="flex flex-col flex-1 overflow-hidden bg-surface">
                <div
                  id="chat-msg-container"
                  className="flex-1 p-3.5 overflow-y-auto flex flex-col gap-3.5"
                >
                  {chatMessages.length === 0 ? (
                    <div className="my-auto text-center text-xs text-on-surface-muted px-4">
                      No messages yet. Say hello to everyone in the workspace.
                    </div>
                  ) : (
                    chatMessages.map((msg, idx) => {
                      const isMine = msg.userId === (user.id || user._id);
                      const msgColor = getUserColor(msg.userId, msg.displayName);
                      return (
                        <div key={idx} className={`flex flex-col w-full group ${isMine ? 'items-end' : 'items-start'}`}>
                          <div className="bg-surface-elevated border border-outline-subtle rounded-xl px-3 py-2 text-xs text-on-surface max-w-[92%]">
                            <div className="flex items-center justify-between gap-3 mb-1">
                              <span className="font-semibold text-[11px]" style={{ color: msgColor }}>
                                {msg.displayName}
                              </span>
                              <span className="text-[10px] text-on-surface-muted font-code">{msg.time}</span>
                            </div>
                            <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="p-3 border-t border-outline-subtle bg-surface-panel shrink-0">
                  <div className="flex items-center gap-2 bg-surface-elevated border border-outline rounded-xl px-3 py-1.5 focus-within:border-accent-nebula transition-colors">
                    <input
                      type="text"
                      className="flex-1 bg-transparent border-none focus:ring-0 text-xs text-on-surface placeholder:text-on-surface-muted outline-none py-1"
                      placeholder="Message room..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                    />
                    <button
                      type="button"
                      onClick={handleSendChat}
                      disabled={!chatInput.trim()}
                      aria-label="Send message"
                      className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                        chatInput.trim()
                          ? 'btn-cta'
                          : 'text-on-surface-muted bg-transparent cursor-not-allowed'
                      }`}
                    >
                      <ArrowUp size={14} strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>
      </div>

      {/* Calm Hairline Status Bar */}
      <footer className="h-[24px] bg-surface-panel border-t border-outline-subtle text-on-surface-muted px-3.5 flex items-center justify-between text-[11px] font-code shrink-0 z-40">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-on-surface-variant">
            <span className={`w-1.5 h-1.5 rounded-full ${isSyncing ? 'bg-amber-400' : 'bg-accent-green'}`} />
            <span>{syncStatus}</span>
          </div>
          <span className="text-outline">|</span>
          <span>{onlineCount} online</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowLangDropdown((prev) => !prev)}
            className="hover:text-on-surface cursor-pointer transition-colors"
            title="Switch language"
          >
            {currentLangConfig.name}
          </button>
          <span className="text-outline">|</span>
          <button
            type="button"
            className="hover:text-on-surface cursor-pointer transition-colors"
            onClick={async () => {
              const ok = await safeCopyToClipboard(roomUuid);
              if (ok) showToast('Workspace code copied!', 'success');
            }}
            title="Click to copy full workspace code"
          >
            {roomUuid.slice(0, 8)}
          </button>
          <span className="text-outline hidden sm:inline">|</span>
          <span className="hidden sm:inline">UTF-8</span>
        </div>
      </footer>

      {/* Signature Unified Liquid-Glass Voice Dock */}
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2 flex items-center glass-panel h-[50px] rounded-full border z-50 px-2.5">
        {inVoice ? (
          <>
            <div className="relative flex items-center">
              <button
                type="button"
                onClick={toggleMuteSelf}
                className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors border cursor-pointer ${
                  isMuted
                    ? 'bg-red-600 text-white border-transparent hover:bg-red-500'
                    : 'bg-surface-elevated text-on-surface hover:bg-surface-hover border-outline-subtle'
                }`}
                title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {isMuted ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
              <button
                type="button"
                onClick={() => setShowVoiceSettings(!showVoiceSettings)}
                className="w-6 h-9 flex items-center justify-center text-on-surface-muted hover:text-on-surface transition-colors cursor-pointer"
                title="Audio devices"
              >
                <span className="material-symbols-outlined text-[18px]">expand_less</span>
              </button>

              <VoiceDeviceMenu
                isOpen={showVoiceSettings}
                onClose={() => setShowVoiceSettings(false)}
                selectedMicId={selectedMicId}
                selectedSpeakerId={selectedSpeakerId}
                onUpdateDevices={updateDevices}
              />
            </div>

            {isUserLeader && (
              <>
                <div className="w-px h-5 bg-outline mx-1.5" />
                <div className="flex items-center gap-1.5 mr-1.5">
                  <button
                    type="button"
                    onClick={handleMuteAll}
                    className="px-2.5 h-8 text-[11px] font-medium text-on-surface-variant bg-surface-elevated hover:text-accent-red rounded-full border border-outline-subtle transition-colors cursor-pointer"
                  >
                    Mute all
                  </button>
                  <button
                    type="button"
                    onClick={toggleEditorOnlyVoice}
                    className="px-2.5 h-8 text-[11px] font-medium text-on-surface-variant bg-surface-elevated hover:text-on-surface rounded-full border border-outline-subtle transition-colors cursor-pointer"
                  >
                    {editorOnlyMode ? 'Unlock' : 'Lock'}
                  </button>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={leaveVoice}
              className="px-4 h-9 flex items-center justify-center rounded-full bg-red-600 text-white text-xs font-semibold hover:bg-red-500 transition-colors gap-1.5 ml-1 cursor-pointer whitespace-nowrap"
            >
              <PhoneOff size={14} />
              <span>Leave</span>
            </button>
          </>
        ) : (
          <div className="relative flex items-center h-9">
            <button
              type="button"
              onClick={joinVoice}
              disabled={isConnectingVoice}
              className="btn-cta px-4 h-9 flex items-center justify-center rounded-full text-xs font-semibold gap-2 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              title="Join room voice"
            >
              {isConnectingVoice ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Connecting...</span>
                </>
              ) : (
                <>
                  <Mic size={14} />
                  <span>Join voice</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowVoiceSettings(!showVoiceSettings)}
              className="w-7 h-9 ml-1 flex items-center justify-center text-on-surface-muted hover:text-on-surface transition-colors cursor-pointer"
              title="Audio devices"
            >
              <span className="material-symbols-outlined text-[18px]">expand_less</span>
            </button>

            <VoiceDeviceMenu
              isOpen={showVoiceSettings}
              onClose={() => setShowVoiceSettings(false)}
              selectedMicId={selectedMicId}
              selectedSpeakerId={selectedSpeakerId}
              onUpdateDevices={updateDevices}
            />
          </div>
        )}
      </div>

      {/* Admin lock overlay notifications */}
      {mutedByLeaderMsg && (
        <div className="fixed bottom-24 left-6 z-50 bg-surface-panel border border-accent-red/40 px-3.5 py-2.5 rounded-xl shadow-2xl max-w-sm">
          <div className="flex items-center gap-1.5 text-accent-red font-semibold text-xs">
            <MicOff size={14} /> Muted by Room Leader
          </div>
          <div className="text-[11px] text-on-surface-muted mt-1">{mutedByLeaderMsg}</div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[100]"
          style={{ animation: 'slideUpToast 0.22s ease-out' }}
        >
          <div className={`flex items-center gap-2 px-3.5 py-2 rounded-xl shadow-2xl border text-xs font-medium glass-panel ${
            toastMessage.type === 'success'
              ? 'border-accent-green/40 text-accent-green'
              : toastMessage.type === 'error'
              ? 'border-accent-red/40 text-accent-red'
              : toastMessage.type === 'warning'
              ? 'border-accent-orange/40 text-accent-orange'
              : 'border-accent-nebula/40 text-on-surface'
          }`}>
            <span>{toastMessage.text}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="ml-1 opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Restore Snapshot Modal */}
      {restoreSnapshotId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface-panel w-[400px] rounded-lg shadow-2xl border border-outline flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-outline/50 bg-surface-base">
              <h2 className="text-[15px] font-bold text-on-surface flex items-center gap-2">
                <RotateCcw size={16} className="text-accent-blue" />
                Restore Workspace
              </h2>
              <button 
                onClick={() => setRestoreSnapshotId(null)}
                className="text-on-surface-muted hover:text-on-surface hover:bg-surface-hover p-1 rounded transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            
            <div className="p-5 flex flex-col gap-3">
              <p className="text-sm text-on-surface font-medium">
                Are you sure you want to restore this snapshot?
              </p>
              <div className="bg-red-950/20 border border-red-500/20 rounded p-3 text-red-500 dark:text-red-400 text-[12px] mt-1 leading-relaxed">
                <strong className="text-red-600 dark:text-red-300">Warning:</strong> All current unsaved changes will be permanently lost, and all connected users will be forced to reload to sync the restored state.
              </div>
            </div>

            <div className="px-5 py-4 border-t border-outline/50 bg-surface-base flex justify-end gap-2">
              <button
                className="px-4 py-2 rounded-md font-medium text-xs text-on-surface-variant hover:bg-surface-hover hover:text-on-surface transition-colors"
                onClick={() => setRestoreSnapshotId(null)}
              >
                Cancel
              </button>
              <button
                className="px-4 py-2 bg-accent-blue hover:bg-blue-600 text-white rounded-md font-medium text-xs shadow transition-colors flex items-center gap-1.5"
                onClick={handleRestoreSnapshot}
              >
                <RotateCcw size={14} /> Restore Snapshot
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal (FR-26 & Room Management) */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-surface-panel border border-outline-subtle w-full max-w-md max-h-[85vh] rounded-xl overflow-hidden shadow-2xl flex flex-col">
            <div className="px-5 py-3.5 border-b border-outline-subtle flex items-center justify-between bg-surface-base">
              <div className="flex items-center gap-2">
                <Settings size={16} className="text-accent-nebula" />
                <h2 className="text-sm font-semibold text-on-surface">Settings</h2>
              </div>
              <button 
                className="p-1 rounded-md text-on-surface-muted hover:bg-surface-hover hover:text-on-surface transition-colors cursor-pointer"
                onClick={() => setShowSettingsModal(false)}
                title="Close (Esc)"
              >
                <X size={16} />
              </button>
            </div>

            {/* Tabs for Room Owner */}
            {role === 'Owner' && (
              <div className="flex border-b border-outline-subtle bg-surface-panel px-5 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsTab('editor')}
                  className={`pb-2 px-3 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                    settingsTab === 'editor'
                      ? 'border-accent-nebula text-on-surface'
                      : 'border-transparent text-on-surface-muted hover:text-on-surface'
                  }`}
                >
                  <Type size={13} /> Editor
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab('room')}
                  className={`pb-2 px-3 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                    settingsTab === 'room'
                      ? 'border-accent-nebula text-on-surface'
                      : 'border-transparent text-on-surface-muted hover:text-on-surface'
                  }`}
                >
                  <Lock size={13} /> Workspace
                </button>
              </div>
            )}
            
            <div className="p-5 flex flex-col gap-4 overflow-y-auto">
              {/* Tab 1: Editor Preferences */}
              {(settingsTab === 'editor' || role !== 'Owner') && (
                <div className="flex flex-col gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-on-surface flex items-center gap-1.5">
                        <Type size={14} className="text-accent-nebula" />
                        Editor font size
                      </label>
                      <div className="flex items-center gap-2">
                        {fontSizeSuccess && (
                          <span className="text-[11px] text-accent-green font-medium">
                            Saved
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-surface-elevated border border-outline-subtle text-on-surface font-code text-xs">
                          {editorFontSize}px
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-on-surface-muted mb-3">
                      Adjust code editor font size. Saved automatically to your account.
                    </p>

                    <div className="flex items-center gap-3 bg-surface-elevated p-3 rounded-lg border border-outline-subtle">
                      <button
                        type="button"
                        onClick={() => handleFontSizeChange(editorFontSize - 1)}
                        disabled={editorFontSize <= 10 || fontSizeSaving}
                        className="w-8 h-8 rounded-md bg-surface-hover hover:bg-surface-active disabled:opacity-30 text-on-surface flex items-center justify-center transition-colors cursor-pointer"
                        title="Decrease font size"
                      >
                        <Minus size={14} />
                      </button>

                      <input
                        type="range"
                        min={10}
                        max={32}
                        step={1}
                        value={editorFontSize}
                        onChange={(e) => handleFontSizeChange(Number(e.target.value))}
                        className="flex-1 accent-accent-nebula cursor-pointer h-1.5 bg-surface-hover rounded-lg"
                      />

                      <button
                        type="button"
                        onClick={() => handleFontSizeChange(editorFontSize + 1)}
                        disabled={editorFontSize >= 32 || fontSizeSaving}
                        className="w-8 h-8 rounded-md bg-surface-hover hover:bg-surface-active disabled:opacity-30 text-on-surface flex items-center justify-center transition-colors cursor-pointer"
                        title="Increase font size"
                      >
                        <Plus size={14} />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                      {[12, 14, 16, 18, 20, 24].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handleFontSizeChange(val)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            editorFontSize === val
                              ? 'btn-cta'
                              : 'bg-surface-elevated hover:bg-surface-hover text-on-surface-muted hover:text-on-surface border border-outline-subtle'
                          }`}
                        >
                          {val}px
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 p-3 rounded-lg bg-surface-elevated border border-outline-subtle overflow-hidden">
                      <div className="text-[10px] uppercase font-medium text-on-surface-muted mb-1.5 flex items-center justify-between">
                        <span>Preview</span>
                        <span className="font-code">{editorFontSize}px</span>
                      </div>
                      <pre
                        className="font-code text-on-surface leading-relaxed select-none overflow-x-auto p-2.5 rounded-md bg-surface"
                        style={{ fontSize: `${editorFontSize}px`, fontFamily: MONOSPACE_FONT_STACK }}
                      >
                        <span className="text-[#a78bfa]">function</span> <span className="text-[#38bdf8]">calculate</span>(<span>items</span>) &#123;{'\n'}
                        {'  '}<span className="text-[#a78bfa]">return</span> items.<span className="text-[#38bdf8]">map</span>(<span>x</span> =&gt; x * <span className="text-accent-green">2</span>);{'\n'}
                        &#125;
                      </pre>
                    </div>

                    {/* Reset Button */}
                    {editorFontSize !== 14 && (
                      <div className="flex justify-end mt-3">
                        <button
                          type="button"
                          onClick={() => handleFontSizeChange(14)}
                          className="text-xs text-on-surface-muted hover:text-accent-blue flex items-center gap-1 transition-colors"
                        >
                          <RotateCcw size={12} /> Reset to Default (14px)
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 2: Room Management (Owner Only) */}
              {role === 'Owner' && settingsTab === 'room' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <h3 className="text-text-sm font-semibold text-on-surface">{room?.isClosed ? 'Re-open Room' : 'Close Room'}</h3>
                    <p className="text-[11px] text-on-surface-muted">
                      {room?.isClosed 
                        ? 'Re-opening the room will restore write access to editors and allow voice collaboration.' 
                        : 'Closing the room will lock the editor for all participants and disconnect active voice sessions.'}
                    </p>
                    <button
                      disabled={roomActionLoading}
                      className="mt-2 px-4 py-2 bg-surface-elevated border border-outline hover:border-accent-blue rounded-md text-text-sm font-medium text-on-surface transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                      onClick={async () => {
                        setRoomActionLoading(true);
                        try {
                          if (room?.isClosed) {
                            await openRoom(roomUuid);
                          } else {
                            await closeRoom(roomUuid);
                          }
                          setShowSettingsModal(false);
                        } catch (err) {
                          setSettingsError(err.message);
                        } finally {
                          setRoomActionLoading(false);
                        }
                      }}
                    >
                      {roomActionLoading ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Updating status...</span>
                        </>
                      ) : (
                        room?.isClosed ? 'Re-open Room' : 'Close Room'
                      )}
                    </button>
                  </div>

                  {settingsError && (
                    <div className="bg-red-900/50 border border-red-500/50 text-red-200 px-3 py-2 rounded-md mb-2 flex items-center justify-between text-[11px]">
                      <span>{settingsError}</span>
                      <button onClick={() => setSettingsError('')} className="text-red-300 hover:text-white">✕</button>
                    </div>
                  )}

                  {!showDeleteConfirm ? (
                    <>
                      <div className="h-px w-full bg-outline-subtle my-1" />

                      <div className="flex flex-col gap-1">
                        <h3 className="text-text-sm font-semibold text-red-500">Danger Zone</h3>
                        <p className="text-[11px] text-on-surface-muted">
                          Permanently delete this room, its code, and execution history.
                        </p>
                        <button
                          className="mt-2 px-4 py-2 bg-red-950/30 border border-red-900/50 hover:bg-red-900/40 rounded-md text-text-sm font-medium text-red-400 transition-colors flex items-center justify-center gap-2"
                          onClick={() => setShowDeleteConfirm(true)}
                        >
                          <Trash2 size={16} /> Delete Room
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-2 text-red-500 mb-1">
                        <Trash2 size={20} />
                        <h3 className="text-text-base font-bold">Are you absolutely sure?</h3>
                      </div>
                      <p className="text-[12px] text-on-surface-muted leading-relaxed">
                        This will permanently delete the room, disconnecting all participants and wiping all code history. This action cannot be undone.
                      </p>
                      <div className="flex justify-end gap-2 mt-2">
                        <button
                          className="px-4 py-2 rounded-md text-text-sm font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-elevated transition-colors"
                          onClick={() => { setShowDeleteConfirm(false); setSettingsError(''); }}
                        >
                          Cancel
                        </button>
                        <button
                          className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-md text-text-sm font-medium transition-colors"
                          onClick={async () => {
                            try {
                              await deleteRoom(roomUuid);
                              setShowSettingsModal(false);
                            } catch (err) {
                              setSettingsError(err.message);
                            }
                          }}
                        >
                          Yes, delete it
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Room Deleted Modal */}
      {showRoomDeletedModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in duration-200">
          <div className="bg-surface-panel border border-outline w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-xl shadow-2xl flex flex-col text-center p-6">
            <div className="w-12 h-12 rounded-full bg-red-950/30 flex items-center justify-center text-red-500 mx-auto mb-4">
              <span className="material-symbols-outlined text-[24px]">warning</span>
            </div>
            <h2 className="text-text-lg font-bold text-on-surface mb-2">Room Deleted</h2>
            <p className="text-text-sm text-text-muted leading-relaxed mb-6">
              This room has been permanently deleted by the owner. You will now be redirected to the dashboard.
            </p>
            <button
              className="w-full px-4 py-2 bg-accent-blue hover:bg-blue-600 text-white rounded-md text-text-sm font-medium transition-colors"
              onClick={() => {
                setShowRoomDeletedModal(false);
                onBack();
              }}
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      )}

      {/* Invite / Share Modal (NFR-45) */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-surface-panel border border-outline-subtle w-full max-w-md rounded-xl overflow-hidden shadow-2xl flex flex-col">
            <div className="px-5 py-3.5 border-b border-outline-subtle flex items-center justify-between bg-surface-base rounded-t-xl">
              <div className="flex items-center gap-2">
                <Share2 size={18} className="text-accent-blue" />
                <h2 className="text-text-base font-bold text-on-surface">Invite Collaborators</h2>
              </div>
              <button 
                className="p-1 rounded-md text-on-surface-muted hover:bg-surface-elevated hover:text-on-surface transition-colors"
                onClick={() => setShowInviteModal(false)}
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Invite friends and teammates to this room. Anyone with the link can join directly in their browser with zero plugins or installation required.
              </p>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold text-on-surface-muted tracking-wider">
                  Invite Link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={window.location.href}
                    className="flex-1 bg-surface border border-outline-subtle rounded-md px-3 py-1.5 text-xs text-on-surface select-all outline-none focus:border-accent-blue"
                  />
                  <button
                    onClick={async () => {
                      const ok = await safeCopyToClipboard(window.location.href);
                      if (ok) showToast('Invite link copied to clipboard!', 'success');
                    }}
                    className="px-3 py-1.5 bg-accent-blue text-white rounded-md text-xs font-semibold hover:bg-blue-600 transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <Copy size={13} />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold text-on-surface-muted tracking-wider">
                  Room Code
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={roomUuid}
                    className="flex-1 bg-surface border border-outline-subtle rounded-md px-3 py-1.5 text-xs text-on-surface font-mono select-all outline-none focus:border-accent-blue"
                  />
                  <button
                    onClick={async () => {
                      const ok = await safeCopyToClipboard(roomUuid);
                      if (ok) showToast('Room code copied to clipboard!', 'success');
                    }}
                    className="px-3 py-1.5 bg-surface-elevated border border-outline-subtle text-on-surface hover:text-on-surface hover:bg-surface-hover rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <Copy size={13} />
                    <span>Copy Code</span>
                  </button>
                </div>
              </div>

              <div className="p-3 bg-accent-blue/10 border border-accent-blue/20 rounded-lg text-[11px] text-accent-blue flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px]">info</span>
                <span>Teammates can paste this code or link into their Dashboard to join instantly.</span>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-outline-subtle bg-surface-base flex justify-end rounded-b-xl">
              <button
                onClick={() => setShowInviteModal(false)}
                className="px-4 py-1.5 bg-surface-elevated border border-outline-subtle text-on-surface hover:bg-surface-hover text-xs font-medium rounded-md transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Room Capacity Exceeded Modal (NFR-36) */}
      {showCapacityModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in duration-200">
          <div className="bg-surface-panel border border-amber-500/40 w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-xl shadow-2xl flex flex-col text-center p-6">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-500 mx-auto mb-4 border border-amber-500/20">
              <Users size={24} />
            </div>
            <h2 className="text-text-lg font-bold text-on-surface mb-2">Room Capacity Exceeded</h2>
            <p className="text-text-sm text-text-muted leading-relaxed mb-6">
              {capacityErrorMessage || 'This room has reached its maximum limit of 20 simultaneous connections. Please try again later or contact the room owner.'}
            </p>
            <div className="flex flex-col gap-2">
              <button
                className="w-full px-4 py-2 bg-accent-blue hover:bg-blue-600 text-white rounded-md text-text-sm font-medium transition-colors"
                onClick={() => {
                  setShowCapacityModal(false);
                  onBack();
                }}
              >
                Return to Dashboard
              </button>
              <button
                className="w-full px-4 py-2 bg-surface-elevated hover:bg-surface-hover border border-outline text-on-surface rounded-lg text-xs font-medium transition-colors cursor-pointer"
                onClick={() => {
                  setShowCapacityModal(false);
                  window.location.reload();
                }}
              >
                Retry connection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* File Options Menu */}
      {activeFileMenu && (
        <>
          <div
            className="fixed inset-0 z-[100]"
            onClick={() => setActiveFileMenu(null)}
            onContextMenu={(e) => { e.preventDefault(); setActiveFileMenu(null); }}
          />
          <div
            className="fixed z-[101] bg-surface-panel border border-outline rounded-md shadow-2xl py-1 min-w-[140px] flex flex-col"
            style={{ top: activeFileMenu.y, left: activeFileMenu.x }}
          >
            <button
              className="w-full text-left px-3 py-1.5 text-[12.5px] text-on-surface hover:bg-surface-hover transition-colors"
              onClick={() => {
                handleRenameFile(activeFileMenu.fileName);
                setActiveFileMenu(null);
              }}
            >
              Rename
            </button>
            <div className="h-px w-full bg-outline my-1" />
            <button
              className="w-full text-left px-3 py-1.5 text-[12.5px] text-red-400 hover:bg-surface-hover transition-colors"
              onClick={() => {
                handleDeleteFile(activeFileMenu.fileName);
                setActiveFileMenu(null);
              }}
            >
              Delete
            </button>
          </div>
        </>
      )}

      {/* Delete File Confirmation Modal */}
      {deleteConfirmFile && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-panel border border-outline rounded-xl shadow-2xl w-[340px] p-5">
            {isLastFileWarning ? (
              <>
                <h3 className="text-sm font-bold text-on-surface mb-2">Cannot Delete Last File</h3>
                <p className="text-[11px] text-on-surface-muted mb-4">
                  You must have at least one file in the workspace. Create a new file first before deleting
                  <span className="font-semibold text-on-surface"> "{deleteConfirmFile.split('/').pop()}"</span>.
                </p>
                <div className="flex justify-end">
                  <button
                    onClick={() => { setDeleteConfirmFile(null); setIsLastFileWarning(false); }}
                    className="px-4 py-1.5 text-[11px] font-medium bg-surface-elevated hover:bg-surface-hover border border-outline rounded-md text-on-surface transition-colors"
                  >
                    OK
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-sm font-bold text-on-surface mb-2">Delete File</h3>
                <p className="text-[11px] text-on-surface-muted mb-4">
                  Are you sure you want to permanently delete
                  <span className="font-semibold text-red-400"> "{deleteConfirmFile.split('/').pop()}"</span>?
                  This action cannot be undone.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => { setDeleteConfirmFile(null); setIsLastFileWarning(false); }}
                    className="px-4 py-1.5 text-[11px] font-medium bg-surface-elevated hover:bg-surface-hover border border-outline rounded-md text-on-surface transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmDelete}
                    className="px-4 py-1.5 text-[11px] font-medium bg-red-500 hover:bg-red-600 text-white rounded-md transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

