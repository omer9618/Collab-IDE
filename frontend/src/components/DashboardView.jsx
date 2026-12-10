/**
 * @fileoverview Workspaces Dashboard Component (DashboardView.jsx).
 *
 * Collide 2.0 Swiss-grid workspace manager featuring live presence polling (FR-14),
 * instant search/filtering, quick-join by code or invite link, workspace creation,
 * theme toggle, room status controls, and profile drawer access.
 *
 * @module components/DashboardView
 */

import React, { useState, useEffect } from 'react';
import {
  createRoom,
  joinRoom,
  logoutUser,
  logoutAllDevices,
  getRooms,
  getRoomsPresence,
  closeRoom,
  openRoom,
  deleteRoom,
  updateProfile,
} from '../services/api';
import ProfileDrawer from './ProfileDrawer';
import CollideLogo from './CollideLogo';
import {
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  FolderOpen,
  Users,
  Settings,
  LogOut,
  Sun,
  Moon,
  X,
  Link2,
} from 'lucide-react';

const PRESENCE_POLL_MS = 15000;
const RANDOM_ADJECTIVES = ['orbital', 'kinetic', 'velvet', 'nova', 'atlas', 'prism', 'cobalt', 'apex'];
const RANDOM_NOUNS = ['studio', 'engine', 'runtime', 'core', 'service', 'portal', 'stack', 'lab'];

const getRelativeTime = (dateStr) => {
  if (!dateStr) return 'Recently';
  const parsed = new Date(dateStr).getTime();
  if (Number.isNaN(parsed)) return 'Recently';
  const diff = Date.now() - parsed;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(parsed).toLocaleDateString();
};

const getRoomLang = (files) => {
  if (!files || files.length === 0) return { label: 'TXT', dot: '#677294' };
  const first = files[0].toLowerCase();
  if (first.endsWith('.js') || first.endsWith('.jsx')) return { label: 'JS', dot: '#E6FF55' };
  if (first.endsWith('.ts') || first.endsWith('.tsx')) return { label: 'TS', dot: '#38BDF8' };
  if (first.endsWith('.py')) return { label: 'PY', dot: '#38BDF8' };
  if (first.endsWith('.html')) return { label: 'HTML', dot: '#FB923C' };
  if (first.endsWith('.css')) return { label: 'CSS', dot: '#A78BFA' };
  if (first.endsWith('.cpp') || first.endsWith('.c')) return { label: 'C++', dot: '#A78BFA' };
  if (first.endsWith('.java')) return { label: 'JAVA', dot: '#FB923C' };
  return { label: 'CODE', dot: '#7B5CFF' };
};

const formatFilesText = (files) => {
  if (!files || files.length === 0) return 'Empty';
  if (files.length === 1) return files[0];
  if (files.length === 2) return `${files[0]}, ${files[1]}`;
  return `${files[0]}, ${files[1]} +${files.length - 2}`;
};

export default function DashboardView({ user, onRoomSelect, onLogout, onUserUpdate }) {
  const [roomName, setRoomName] = useState('');
  const [joinUuid, setJoinUuid] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetchingRooms, setFetchingRooms] = useState(true);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSignoutConfirm, setShowSignoutConfirm] = useState(false);
  const [showSignoutAllConfirm, setShowSignoutAllConfirm] = useState(false);
  const [deleteConfirmRoom, setDeleteConfirmRoom] = useState(null);
  const [activeMenuRoom, setActiveMenuRoom] = useState(null);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [activeTab, setActiveTab] = useState('my-rooms');
  const [allRooms, setAllRooms] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const [isLight, setIsLight] = useState(
    () => document.documentElement.classList.contains('light') || localStorage.getItem('collabide_theme') === 'light'
  );

  useEffect(() => {
    const sync = () => setIsLight(document.documentElement.classList.contains('light'));
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const toggleTheme = async () => {
    document.documentElement.classList.add('theme-transition');
    setTimeout(() => document.documentElement.classList.remove('theme-transition'), 260);
    const nextLight = !isLight;
    const nextStr = nextLight ? 'light' : 'vs-dark';
    setIsLight(nextLight);
    document.documentElement.classList.toggle('light', nextLight);
    document.documentElement.classList.toggle('dark', !nextLight);
    document.documentElement.setAttribute('data-theme', nextLight ? 'light' : 'dark');
    localStorage.setItem('collabide_theme', nextStr);
    try {
      const updated = await updateProfile({ theme: nextStr });
      onUserUpdate?.(updated);
    } catch {
      // ignore offline preference sync
    }
  };

  useEffect(() => {
    let mounted = true;
    const loadRooms = async () => {
      try {
        const data = await getRooms();
        if (mounted) setAllRooms(data);
      } catch (err) {
        if (mounted) setError(err.message);
      } finally {
        if (mounted) setFetchingRooms(false);
      }
    };
    loadRooms();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    let timerId = null;

    const applyPresence = async () => {
      if (document.hidden) return;
      try {
        const presence = await getRoomsPresence();
        if (!mounted) return;
        setAllRooms((prev) =>
          prev.map((room) => {
            const live = presence[room.uuid];
            if (!live) return { ...room, onlineCount: 0 };
            return {
              ...room,
              onlineCount: live.onlineCount,
              lastActiveAt: live.lastActiveAt || room.lastActiveAt,
            };
          })
        );
      } catch {
        // non-critical presence poll
      }
    };

    const startPolling = () => {
      if (!timerId) timerId = setInterval(applyPresence, PRESENCE_POLL_MS);
    };
    const stopPolling = () => {
      if (timerId) clearInterval(timerId);
      timerId = null;
    };
    const handleVisibility = () => {
      if (document.hidden) stopPolling();
      else {
        applyPresence();
        startPolling();
      }
    };

    startPolling();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      mounted = false;
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      const data = await getRooms();
      setAllRooms(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleRoomStatus = async (e, room) => {
    e.stopPropagation();
    setActiveMenuRoom(null);
    try {
      if (room.isClosed) await openRoom(room.uuid);
      else await closeRoom(room.uuid);
      handleRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRoom = (e, roomUuid) => {
    e.stopPropagation();
    setActiveMenuRoom(null);
    setDeleteConfirmRoom(roomUuid);
  };

  const executeDeleteRoom = async () => {
    try {
      await deleteRoom(deleteConfirmRoom);
      handleRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteConfirmRoom(null);
    }
  };

  const generateRandomName = () => {
    const adj = RANDOM_ADJECTIVES[Math.floor(Math.random() * RANDOM_ADJECTIVES.length)];
    const noun = RANDOM_NOUNS[Math.floor(Math.random() * RANDOM_NOUNS.length)];
    const num = Math.floor(Math.random() * 900 + 100);
    setRoomName(`${adj}-${noun}-${num}`);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setError('');
    setLoading(true);
    try {
      const room = await createRoom(roomName.trim());
      onRoomSelect(room.uuid);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickTemplate = async (prefix) => {
    setError('');
    setLoading(true);
    try {
      const r = await createRoom(`${prefix}-${Math.floor(Math.random() * 900 + 100)}`);
      onRoomSelect(r.uuid);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    let target = joinUuid.trim();
    if (!target) return;
    if (target.includes('room=')) {
      const match = target.match(/[?&]room=([a-zA-Z0-9-]+)/);
      if (match && match[1]) target = match[1];
    }
    setError('');
    setLoading(true);
    try {
      await joinRoom(target);
      onRoomSelect(target);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmLogout = async () => {
    setShowSignoutConfirm(false);
    try {
      await logoutUser();
    } finally {
      onLogout();
    }
  };

  const handleConfirmLogoutAll = async () => {
    setShowSignoutAllConfirm(false);
    try {
      await logoutAllDevices();
    } finally {
      onLogout();
    }
  };

  const userInitials = (user.displayName || 'U')
    .split(' ')
    .map((n) => n.charAt(0))
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const ownedRooms = allRooms.filter((r) => r.myRole === 'Owner');
  const joinedRooms = allRooms.filter((r) => r.myRole !== 'Owner');
  const visibleRooms = (activeTab === 'my-rooms' ? ownedRooms : joinedRooms).filter((room) =>
    !searchQuery.trim()
      ? true
      : room.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="h-screen w-full flex flex-col bg-surface text-on-surface font-ui overflow-hidden">
      {/* Hairline Top Bar */}
      <header className="h-[52px] shrink-0 bg-surface-panel border-b border-outline-subtle flex items-center justify-between px-4 sm:px-6 z-40">
        <div className="flex items-center gap-4">
          <CollideLogo size={17} />
          <span className="hidden sm:inline text-outline">/</span>
          <span className="hidden sm:inline text-xs text-on-surface-muted">Workspaces</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              generateRandomName();
              setShowCreateModal(true);
            }}
            className="btn-cta px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} strokeWidth={2.5} />
            <span>New workspace</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 rounded-lg border border-outline-subtle bg-surface-elevated text-on-surface-variant hover:text-on-surface hover:bg-surface-hover transition-colors flex items-center justify-center cursor-pointer"
            title={`Switch to ${isLight ? 'Dark' : 'Light'} theme`}
            aria-label={`Switch to ${isLight ? 'Dark' : 'Light'} theme`}
          >
            {isLight ? <Moon size={14} /> : <Sun size={14} />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsDrawer(true)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold cursor-pointer border border-outline-subtle transition-transform hover:scale-105"
            style={{ backgroundColor: user.avatarColor || '#38BDF8', color: '#050608' }}
            title="Profile & Settings"
          >
            {userInitials}
          </button>
        </div>
      </header>

      {/* Main Split Shell */}
      <div className="flex flex-1 overflow-hidden">
        {/* Clean Left Navigation Sidebar */}
        <aside className="hidden md:flex w-[240px] shrink-0 bg-surface-panel border-r border-outline-subtle flex-col justify-between p-3">
          <div className="space-y-4">
            {/* Compact Identity Trigger */}
            <button
              type="button"
              onClick={() => setShowSettingsDrawer(true)}
              className="w-full p-2.5 rounded-lg hover:bg-surface-hover transition-colors flex items-center gap-3 text-left cursor-pointer"
            >
              <div
                className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold"
                style={{ backgroundColor: user.avatarColor || '#38BDF8', color: '#050608' }}
              >
                {userInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-on-surface truncate">{user.displayName}</div>
                <div className="text-[11px] text-on-surface-muted truncate">{user.email}</div>
              </div>
            </button>

            {/* Primary Nav */}
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveTab('my-rooms')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                  activeTab === 'my-rooms'
                    ? 'bg-surface-active text-on-surface font-medium'
                    : 'text-on-surface-variant hover:bg-surface-hover hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FolderOpen size={15} />
                  <span>My workspaces</span>
                </span>
                <span className="font-code text-[11px] text-on-surface-muted">{ownedRooms.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('joined-rooms')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                  activeTab === 'joined-rooms'
                    ? 'bg-surface-active text-on-surface font-medium'
                    : 'text-on-surface-variant hover:bg-surface-hover hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Users size={15} />
                  <span>Shared with me</span>
                </span>
                <span className="font-code text-[11px] text-on-surface-muted">{joinedRooms.length}</span>
              </button>
            </nav>
          </div>

          <div className="pt-3 border-t border-outline-subtle space-y-1">
            <button
              type="button"
              onClick={() => setShowSettingsDrawer(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-on-surface-variant hover:bg-surface-hover hover:text-on-surface transition-colors cursor-pointer"
            >
              <Settings size={15} />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSignoutConfirm(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-on-surface-variant hover:bg-red-500/10 hover:text-accent-red transition-colors cursor-pointer"
            >
              <LogOut size={15} />
              <span>Sign out</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Directory */}
        <main className="flex-1 overflow-y-auto bg-surface">
          <div className="max-w-5xl mx-auto px-5 sm:px-10 py-8 space-y-6">
            {/* Title + Mobile Tabs + Actions */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-outline-subtle">
              <div>
                <h1 className="display-editorial text-2xl sm:text-3xl text-on-surface">
                  {activeTab === 'my-rooms' ? 'My workspaces' : 'Shared with me'}
                </h1>
                <p className="text-xs text-on-surface-muted mt-1">
                  Open a project in your browser or join a teammate with a workspace link.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {/* Mobile tab toggle */}
                <div className="flex md:hidden rounded-lg border border-outline-subtle bg-surface-panel p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab('my-rooms')}
                    className={`px-2.5 py-1 rounded-md ${activeTab === 'my-rooms' ? 'bg-surface-active text-on-surface font-medium' : 'text-on-surface-muted'}`}
                  >
                    Mine ({ownedRooms.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('joined-rooms')}
                    className={`px-2.5 py-1 rounded-md ${activeTab === 'joined-rooms' ? 'bg-surface-active text-on-surface font-medium' : 'text-on-surface-muted'}`}
                  >
                    Shared ({joinedRooms.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="h-9 px-3 rounded-lg border border-outline-subtle bg-surface-panel hover:bg-surface-hover text-xs text-on-surface-variant hover:text-on-surface inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Utility Strip: Filter Workspaces + Quick Join by Link/Code */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-muted pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter workspaces..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg bg-surface-panel border border-outline-subtle text-xs text-on-surface placeholder:text-on-surface-muted focus:border-accent-nebula outline-none transition-colors"
                />
              </div>

              <form onSubmit={handleJoinSubmit} className="md:col-span-6 flex items-center gap-2">
                <div className="relative flex-1">
                  <Link2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-muted pointer-events-none" />
                  <input
                    type="text"
                    value={joinUuid}
                    onChange={(e) => setJoinUuid(e.target.value)}
                    placeholder="Paste invite link or workspace code..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg bg-surface-panel border border-outline-subtle text-xs text-on-surface placeholder:text-on-surface-muted focus:border-accent-nebula outline-none transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || !joinUuid.trim()}
                  className="h-9 px-4 rounded-lg border border-outline bg-surface-elevated hover:bg-surface-hover text-xs font-medium text-on-surface transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  {loading ? 'Joining...' : 'Join'}
                </button>
              </form>
            </div>

            {error ? (
              <div className="px-3.5 py-2.5 bg-red-500/10 border border-accent-red/35 rounded-lg text-accent-red text-xs">
                {error}
              </div>
            ) : null}

            {/* Hairline Swiss Workspace List (zero clunky boxed cards) */}
            {fetchingRooms ? (
              <div className="flex items-center justify-center py-20">
                <div className="w-6 h-6 border-2 border-accent-nebula border-t-transparent rounded-full animate-spin" />
              </div>
            ) : visibleRooms.length > 0 ? (
              <div className="border-t border-outline-subtle divide-y divide-outline-subtle">
                {visibleRooms.map((room) => {
                  const lang = getRoomLang(room.files);
                  const timeStr = getRelativeTime(room.lastActiveAt || room.updatedAt);
                  const filesStr = formatFilesText(room.files);
                  const onlineCount = room.onlineCount || 0;
                  const sortedParticipants = [...(room.participants || [])].sort(
                    (a, b) => (b.isOnline === true) - (a.isOnline === true)
                  );

                  return (
                    <div
                      key={room.uuid}
                      onClick={() => onRoomSelect(room.uuid)}
                      className="py-3.5 px-2 -mx-2 rounded-lg hover:bg-surface-panel transition-colors flex items-center justify-between gap-4 group cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: lang.dot }}
                          title={lang.label}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2.5">
                            <span className="text-[14px] font-medium text-on-surface truncate">
                              {room.name}
                            </span>
                            <span className="font-code text-[10px] px-1.5 py-0.5 rounded bg-surface-elevated border border-outline-subtle text-on-surface-muted shrink-0">
                              {lang.label}
                            </span>
                            {room.isClosed ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/10 border border-accent-red/30 text-accent-red font-medium shrink-0">
                                Closed
                              </span>
                            ) : null}
                          </div>
                          <div className="text-xs text-on-surface-muted mt-0.5 flex items-center gap-3 truncate">
                            <span className="truncate font-code text-[11px]">{filesStr}</span>
                            <span className="text-outline">/</span>
                            <span className="shrink-0">{room.myRole}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5 shrink-0">
                        {onlineCount > 0 ? (
                          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-accent-green font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-accent-green" />
                            <span>{onlineCount} active</span>
                          </span>
                        ) : null}

                        <div className="hidden sm:flex -space-x-1.5">
                          {sortedParticipants.slice(0, 4).map((p, idx) => (
                            <div
                              key={p.userId || idx}
                              className={`w-6 h-6 rounded-full border border-surface flex items-center justify-center text-[10px] font-semibold ${
                                p.isOnline ? 'opacity-100' : 'opacity-45'
                              }`}
                              style={{ backgroundColor: p.avatarColor || '#38BDF8', color: '#050608' }}
                              title={`${p.displayName} (${p.role})`}
                            >
                              {p.displayName.charAt(0).toUpperCase()}
                            </div>
                          ))}
                          {sortedParticipants.length > 4 ? (
                            <div className="w-6 h-6 rounded-full border border-surface bg-surface-elevated flex items-center justify-center text-[10px] text-on-surface-muted">
                              +{sortedParticipants.length - 4}
                            </div>
                          ) : null}
                        </div>

                        <span className="hidden md:inline font-code text-[11px] text-on-surface-muted w-16 text-right">
                          {timeStr}
                        </span>

                        <span className="px-3 py-1 rounded-md border border-outline-subtle bg-surface-elevated text-xs font-medium text-on-surface opacity-80 group-hover:opacity-100 group-hover:border-accent-nebula transition-all">
                          Open
                        </span>

                        {room.myRole === 'Owner' ? (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuRoom(activeMenuRoom === room.uuid ? null : room.uuid);
                              }}
                              className="p-1 rounded-md text-on-surface-muted hover:text-on-surface hover:bg-surface-hover transition-colors cursor-pointer"
                              title="Workspace options"
                            >
                              <MoreVertical size={15} />
                            </button>
                            {activeMenuRoom === room.uuid ? (
                              <>
                                <div
                                  className="fixed inset-0 z-40"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveMenuRoom(null);
                                  }}
                                />
                                <div className="absolute right-0 top-8 w-40 bg-surface-elevated border border-outline rounded-lg shadow-2xl py-1 z-50">
                                  <button
                                    type="button"
                                    onClick={(e) => handleToggleRoomStatus(e, room)}
                                    className="w-full text-left px-3 py-1.5 text-xs text-on-surface hover:bg-surface-hover transition-colors cursor-pointer"
                                  >
                                    {room.isClosed ? 'Re-open workspace' : 'Close workspace'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleDeleteRoom(e, room.uuid)}
                                    className="w-full text-left px-3 py-1.5 text-xs text-accent-red hover:bg-red-500/10 transition-colors cursor-pointer"
                                  >
                                    Delete workspace
                                  </button>
                                </div>
                              </>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-16 px-6 border border-dashed border-outline-subtle rounded-xl text-center space-y-5">
                {activeTab === 'my-rooms' ? (
                  <>
                    <div className="space-y-1.5">
                      <h2 className="display-editorial text-xl text-on-surface">
                        {searchQuery ? 'No matching workspaces' : 'Start your first workspace'}
                      </h2>
                      <p className="text-xs text-on-surface-muted max-w-md mx-auto">
                        {searchQuery
                          ? 'Try a different search term or create a new workspace.'
                          : 'Create a blank project or jump straight into a starter environment.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          generateRandomName();
                          setShowCreateModal(true);
                        }}
                        className="btn-cta px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        New workspace
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickTemplate('js-app')}
                        className="px-4 py-2 rounded-lg border border-outline bg-surface-panel hover:bg-surface-hover text-xs text-on-surface transition-colors cursor-pointer"
                      >
                        JavaScript starter
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickTemplate('python-project')}
                        className="px-4 py-2 rounded-lg border border-outline bg-surface-panel hover:bg-surface-hover text-xs text-on-surface transition-colors cursor-pointer"
                      >
                        Python starter
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickTemplate('web-app')}
                        className="px-4 py-2 rounded-lg border border-outline bg-surface-panel hover:bg-surface-hover text-xs text-on-surface transition-colors cursor-pointer"
                      >
                        Web starter
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <h2 className="display-editorial text-xl text-on-surface">No shared workspaces yet</h2>
                    <p className="text-xs text-on-surface-muted max-w-sm mx-auto">
                      Paste an invite link or code in the bar above to jump straight into a teammate&apos;s workspace.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Calm Hairline Status Strip */}
      <footer className="h-[24px] shrink-0 bg-surface-panel border-t border-outline-subtle px-4 flex items-center justify-between text-[11px] font-code text-on-surface-muted">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-green" />
            <span>Connected</span>
          </span>
          <span>{allRooms.length} {allRooms.length === 1 ? 'workspace' : 'workspaces'}</span>
        </div>
        <span>Collide Web IDE</span>
      </footer>

      {/* Create Workspace Modal */}
      {showCreateModal ? (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-[420px] bg-surface-panel border border-outline rounded-xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-outline-subtle">
              <h3 className="text-sm font-semibold text-on-surface">Create a workspace</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-md text-on-surface-muted hover:text-on-surface hover:bg-surface-hover cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-on-surface-variant">Workspace name</label>
                <input
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="checkout-service"
                  className="w-full h-10 px-3 bg-surface-elevated border border-outline rounded-lg text-sm text-on-surface placeholder:text-on-surface-muted focus:border-accent-nebula outline-none"
                />
                <button
                  type="button"
                  onClick={generateRandomName}
                  className="text-xs text-accent-nebula hover:underline inline-flex items-center gap-1 pt-0.5 cursor-pointer"
                >
                  <RefreshCw size={11} />
                  <span>Suggest name</span>
                </button>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-outline-subtle">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg border border-outline text-xs text-on-surface-variant hover:bg-surface-hover cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-cta px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Creating...' : 'Create workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Workspace Confirmation */}
      {deleteConfirmRoom ? (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-surface-panel border border-outline rounded-xl p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-semibold text-on-surface">Delete workspace</h3>
            <p className="text-xs text-on-surface-muted leading-relaxed">
              This permanently removes the workspace and all saved code history. This cannot be undone.
            </p>
            <div className="flex justify-end gap-2.5 pt-3 border-t border-outline-subtle">
              <button
                type="button"
                onClick={() => setDeleteConfirmRoom(null)}
                className="px-4 py-2 rounded-lg border border-outline text-xs text-on-surface-variant hover:bg-surface-hover cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDeleteRoom}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium cursor-pointer"
              >
                Delete workspace
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Sign Out Confirmation */}
      {showSignoutConfirm ? (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-surface-panel border border-outline rounded-xl p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-semibold text-on-surface">Sign out</h3>
            <p className="text-xs text-on-surface-muted leading-relaxed">
              Are you sure you want to sign out of Collide on this browser?
            </p>
            <div className="flex justify-end gap-2.5 pt-3 border-t border-outline-subtle">
              <button
                type="button"
                onClick={() => setShowSignoutConfirm(false)}
                className="px-4 py-2 rounded-lg border border-outline text-xs text-on-surface-variant hover:bg-surface-hover cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Sign Out All Devices Confirmation */}
      {showSignoutAllConfirm ? (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-surface-panel border border-outline rounded-xl p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-semibold text-accent-red">Sign out everywhere</h3>
            <p className="text-xs text-on-surface-muted leading-relaxed">
              This signs you out of every active device and disconnects any open editor or voice sessions.
            </p>
            <div className="flex justify-end gap-2.5 pt-3 border-t border-outline-subtle">
              <button
                type="button"
                onClick={() => setShowSignoutAllConfirm(false)}
                className="px-4 py-2 rounded-lg border border-outline text-xs text-on-surface-variant hover:bg-surface-hover cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogoutAll}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium cursor-pointer"
              >
                Sign out all devices
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ProfileDrawer
        isOpen={showSettingsDrawer}
        onClose={() => setShowSettingsDrawer(false)}
        user={user}
        allRooms={allRooms}
        onUserUpdate={onUserUpdate}
        onRoomSelect={onRoomSelect}
        onLogoutClick={() => setShowSignoutConfirm(true)}
        onLogoutAllClick={() => setShowSignoutAllConfirm(true)}
      />
    </div>
  );
}
