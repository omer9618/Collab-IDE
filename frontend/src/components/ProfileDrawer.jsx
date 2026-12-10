/**
 * @fileoverview User Profile & Settings Drawer (ProfileDrawer.jsx).
 *
 * Slide-out panel for display name, multiplayer cursor color, Event Horizon Dark /
 * Mineral Studio Light theme toggle, editor font size, email change verification,
 * workspace quick-jump, and active session management.
 *
 * @module components/ProfileDrawer
 */

import React, { useState, useEffect } from 'react';
import {
  updateProfile,
  requestEmailChange,
  cancelEmailChange,
  getSessions,
  revokeSession,
  revokeAllOtherSessions,
  formatErrorMessage,
} from '../services/api';
import { X, Check, Sun, Moon, Minus, Plus, LogOut } from 'lucide-react';

const CURATED_COLORS = [
  { hex: '#38BDF8', name: 'Cryo Blue' },
  { hex: '#A78BFA', name: 'Violet' },
  { hex: '#34D399', name: 'Emerald' },
  { hex: '#FB923C', name: 'Amber' },
  { hex: '#F472B6', name: 'Rose' },
  { hex: '#7B5CFF', name: 'Nebula' },
  { hex: '#2DD4BF', name: 'Teal' },
  { hex: '#E6FF55', name: 'Signal' },
];

const getRelativeTime = (dateStr) => {
  if (!dateStr) return 'Recently';
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
};

export default function ProfileDrawer({
  isOpen,
  onClose,
  user,
  allRooms = [],
  onUserUpdate,
  onRoomSelect,
  onLogoutClick,
  onLogoutAllClick,
}) {
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameError, setNameError] = useState('');

  const [colorSaving, setColorSaving] = useState(false);
  const [colorSuccess, setColorSuccess] = useState(false);

  const [themeSaving, setThemeSaving] = useState(false);
  const [themeSuccess, setThemeSuccess] = useState(false);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [emailSuccessMsg, setEmailSuccessMsg] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);

  const [roomsTab, setRoomsTab] = useState('owned');
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [viewAllSessions, setViewAllSessions] = useState(false);

  const [fontSizeSaving, setFontSizeSaving] = useState(false);
  const currentFontSize = user?.preferences?.fontSize || 14;

  const handleSelectTheme = async (newTheme) => {
    if (newTheme === (user.theme || 'vs-dark') || themeSaving) return;
    try {
      setThemeSaving(true);
      localStorage.setItem('collabide_theme', newTheme);
      const updated = await updateProfile({ theme: newTheme });
      onUserUpdate?.(updated);
      setThemeSuccess(true);
      setTimeout(() => setThemeSuccess(false), 1800);
    } catch (err) {
      console.error('Failed to update theme:', err);
    } finally {
      setThemeSaving(false);
    }
  };

  const handleFontSizeChange = async (newSize) => {
    const clamped = Math.max(10, Math.min(28, Math.round(newSize)));
    localStorage.setItem('collabide_editor_font_size', clamped.toString());
    try {
      setFontSizeSaving(true);
      const updated = await updateProfile({ preferences: { fontSize: clamped } });
      onUserUpdate?.(updated);
    } catch (err) {
      console.error('Failed to update font size:', err);
    } finally {
      setFontSizeSaving(false);
    }
  };

  useEffect(() => {
    if (user) setDisplayName(user.displayName || '');
  }, [user]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) loadSessions();
  }, [isOpen]);

  const loadSessions = async () => {
    try {
      setLoadingSessions(true);
      const data = await getSessions();
      setSessions(data || []);
    } catch (error) {
      console.error('Failed to load sessions', error);
    } finally {
      setLoadingSessions(false);
    }
  };

  const handleRevoke = async (id) => {
    try {
      setRevokingId(id);
      await revokeSession(id);
      setSessions((prev) => prev.filter((s) => s._id !== id));
    } catch (err) {
      console.error('Failed to revoke session:', err);
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeAllOther = async () => {
    try {
      setRevokingId('ALL_OTHER');
      await revokeAllOtherSessions();
      setSessions((prev) => prev.filter((s) => s.isCurrent));
    } catch (err) {
      console.error('Failed to revoke other sessions:', err);
    } finally {
      setRevokingId(null);
    }
  };

  if (!user) return null;

  const initials = (user.displayName || 'U')
    .split(' ')
    .map((n) => n.charAt(0))
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const ownedRooms = allRooms.filter((r) => r.myRole === 'Owner');
  const joinedRooms = allRooms.filter((r) => r.myRole !== 'Owner');

  const handleSaveDisplayName = async (e) => {
    if (e) e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setNameError('Display name cannot be empty.');
      return;
    }
    if (trimmed.length > 50) {
      setNameError('Display name must be 50 characters or fewer.');
      return;
    }
    if (trimmed === user.displayName) {
      setIsEditingName(false);
      setNameError('');
      return;
    }
    try {
      setNameSaving(true);
      setNameError('');
      const updated = await updateProfile({ displayName: trimmed });
      onUserUpdate?.(updated);
      setIsEditingName(false);
    } catch (err) {
      setNameError(formatErrorMessage(err, 'Could not update display name.'));
    } finally {
      setNameSaving(false);
    }
  };

  const handleSelectColor = async (hex) => {
    if (hex === user.avatarColor || colorSaving) return;
    try {
      setColorSaving(true);
      const updated = await updateProfile({ avatarColor: hex });
      onUserUpdate?.(updated);
      setColorSuccess(true);
      setTimeout(() => setColorSuccess(false), 1800);
    } catch (err) {
      console.error('Failed to update avatar color:', err);
    } finally {
      setColorSaving(false);
    }
  };

  const handleRequestEmailChange = async (e) => {
    e.preventDefault();
    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed) {
      setEmailError('Please enter a new email address.');
      return;
    }
    if (trimmed === user.email.toLowerCase()) {
      setEmailError('New email must differ from your current email.');
      return;
    }
    try {
      setEmailLoading(true);
      setEmailError('');
      setEmailSuccessMsg('');
      const res = await requestEmailChange(trimmed);
      setEmailSuccessMsg(res.message || 'Verification link sent to your new email.');
      onUserUpdate?.({ ...user, pendingEmail: trimmed });
      setNewEmail('');
      setShowEmailForm(false);
    } catch (err) {
      setEmailError(formatErrorMessage(err, 'Could not request email change.'));
    } finally {
      setEmailLoading(false);
    }
  };

  const handleCancelEmailChange = async () => {
    try {
      setCancelLoading(true);
      setEmailError('');
      const updated = await cancelEmailChange();
      onUserUpdate?.(updated);
      setEmailSuccessMsg('Pending email change cancelled.');
      setTimeout(() => setEmailSuccessMsg(''), 3500);
    } catch (err) {
      setEmailError(formatErrorMessage(err, 'Could not cancel email change.'));
    } finally {
      setCancelLoading(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end transition-all duration-200 ${
        isOpen ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
      }`}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div
        className={`relative w-full max-w-[420px] h-full bg-surface-panel border-l border-outline shadow-2xl flex flex-col z-10 transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-subtle">
          <h2 className="text-sm font-semibold text-on-surface">Profile &amp; Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-hover transition-colors cursor-pointer"
            aria-label="Close settings"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-on-surface text-sm">
          {/* Identity Summary */}
          <div className="flex items-center gap-4 pb-5 border-b border-outline-subtle">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center font-semibold text-base shrink-0"
              style={{ backgroundColor: user.avatarColor || '#38BDF8', color: '#050608' }}
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-base font-medium text-on-surface truncate">{user.displayName}</div>
              <div className="text-xs text-on-surface-muted truncate mt-0.5">{user.email}</div>
            </div>
          </div>

          {/* Display Name */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-on-surface-variant">Display name</label>
              {!isEditingName ? (
                <button
                  type="button"
                  onClick={() => setIsEditingName(true)}
                  className="text-xs text-accent-nebula hover:underline cursor-pointer"
                >
                  Edit
                </button>
              ) : null}
            </div>

            {isEditingName ? (
              <form onSubmit={handleSaveDisplayName} className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    autoFocus
                    maxLength={50}
                    className="flex-1 px-3 py-1.5 bg-surface-elevated border border-outline focus:border-accent-nebula rounded-lg text-xs text-on-surface outline-none"
                  />
                  <button
                    type="submit"
                    disabled={nameSaving}
                    className="btn-cta px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {nameSaving ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingName(false);
                      setDisplayName(user.displayName);
                      setNameError('');
                    }}
                    className="px-2.5 py-1.5 border border-outline rounded-lg text-xs text-on-surface-muted hover:text-on-surface cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                {nameError ? <p className="text-xs text-accent-red">{nameError}</p> : null}
              </form>
            ) : (
              <div className="px-3 py-2 bg-surface-elevated border border-outline-subtle rounded-lg text-xs text-on-surface">
                {user.displayName}
              </div>
            )}
          </div>

          {/* Cursor & Avatar Color */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-on-surface-variant">Cursor &amp; presence color</span>
              {colorSuccess ? <span className="text-[11px] text-accent-green">Saved</span> : null}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {CURATED_COLORS.map((color) => {
                const isSelected = user.avatarColor?.toLowerCase() === color.hex.toLowerCase();
                return (
                  <button
                    key={color.hex}
                    type="button"
                    disabled={colorSaving}
                    onClick={() => handleSelectColor(color.hex)}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-surface-active border-accent-nebula'
                        : 'bg-surface-elevated border-outline-subtle hover:border-outline'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center"
                      style={{ backgroundColor: color.hex }}
                    >
                      {isSelected ? <Check size={11} className="text-[#050608]" strokeWidth={3} /> : null}
                    </span>
                    <span className="text-[10px] text-on-surface-muted truncate w-full text-center">
                      {color.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Appearance: Theme + Font Size */}
          <div className="space-y-3 pt-4 border-t border-outline-subtle">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-on-surface-variant">Appearance</span>
              {themeSuccess ? <span className="text-[11px] text-accent-green">Saved</span> : null}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={themeSaving}
                onClick={() => handleSelectTheme('vs-dark')}
                className={`p-3 rounded-lg border text-left transition-all flex flex-col gap-2 cursor-pointer ${
                  (user.theme || 'vs-dark') !== 'light'
                    ? 'border-accent-nebula bg-surface-active'
                    : 'border-outline-subtle bg-surface-elevated hover:border-outline'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Moon size={13} className="text-[#a78bfa]" />
                    <span>Event Horizon</span>
                  </span>
                  {(user.theme || 'vs-dark') !== 'light' ? <Check size={13} className="text-accent-nebula" /> : null}
                </div>
                <div className="h-7 w-full bg-[#06070d] border border-white/10 rounded px-2 flex items-center gap-1.5 font-code text-[10px] overflow-hidden">
                  <span className="text-[#a78bfa]">const</span>
                  <span className="text-[#38bdf8]">mode</span>
                  <span className="text-[#e6ff55]">&quot;dark&quot;</span>
                </div>
              </button>

              <button
                type="button"
                disabled={themeSaving}
                onClick={() => handleSelectTheme('light')}
                className={`p-3 rounded-lg border text-left transition-all flex flex-col gap-2 cursor-pointer ${
                  user.theme === 'light'
                    ? 'border-accent-nebula bg-surface-active'
                    : 'border-outline-subtle bg-surface-elevated hover:border-outline'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Sun size={13} className="text-amber-500" />
                    <span>Mineral Studio</span>
                  </span>
                  {user.theme === 'light' ? <Check size={13} className="text-accent-nebula" /> : null}
                </div>
                <div className="h-7 w-full bg-[#f8f9fb] border border-black/10 rounded px-2 flex items-center gap-1.5 font-code text-[10px] overflow-hidden">
                  <span className="text-[#4f46e5]">const</span>
                  <span className="text-[#14161d]">mode</span>
                  <span className="text-[#0284c7]">&quot;light&quot;</span>
                </div>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-on-surface-muted">Editor font size</span>
              <div className="inline-flex items-center gap-2 bg-surface-elevated border border-outline-subtle rounded-lg px-2 py-1">
                <button
                  type="button"
                  disabled={currentFontSize <= 10 || fontSizeSaving}
                  onClick={() => handleFontSizeChange(currentFontSize - 1)}
                  className="p-0.5 text-on-surface-muted hover:text-on-surface disabled:opacity-35 cursor-pointer"
                  aria-label="Decrease font size"
                >
                  <Minus size={13} />
                </button>
                <span className="font-code text-xs w-9 text-center">{currentFontSize}px</span>
                <button
                  type="button"
                  disabled={currentFontSize >= 28 || fontSizeSaving}
                  onClick={() => handleFontSizeChange(currentFontSize + 1)}
                  className="p-0.5 text-on-surface-muted hover:text-on-surface disabled:opacity-35 cursor-pointer"
                  aria-label="Increase font size"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
          </div>

          {/* Email */}
          <div className="space-y-2.5 pt-4 border-t border-outline-subtle">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-on-surface-variant">Email address</span>
              {!showEmailForm && !user.pendingEmail ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowEmailForm(true);
                    setEmailError('');
                    setEmailSuccessMsg('');
                  }}
                  className="text-xs text-accent-nebula hover:underline cursor-pointer"
                >
                  Change
                </button>
              ) : null}
            </div>

            <div className="flex items-center justify-between px-3 py-2 bg-surface-elevated border border-outline-subtle rounded-lg">
              <span className="text-xs font-code text-on-surface truncate">{user.email}</span>
              <span className="text-[11px] text-accent-green shrink-0">Verified</span>
            </div>

            {user.pendingEmail ? (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                <p className="text-on-surface leading-relaxed">
                  Confirmation sent to <span className="font-code">{user.pendingEmail}</span>.
                </p>
                <button
                  type="button"
                  disabled={cancelLoading}
                  onClick={handleCancelEmailChange}
                  className="text-accent-red hover:underline text-xs cursor-pointer"
                >
                  {cancelLoading ? 'Cancelling...' : 'Cancel change'}
                </button>
              </div>
            ) : null}

            {showEmailForm ? (
              <form onSubmit={handleRequestEmailChange} className="p-3 bg-surface-elevated border border-outline rounded-lg space-y-2.5">
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="New email address"
                  className="w-full px-3 py-1.5 bg-surface border border-outline focus:border-accent-nebula rounded-lg text-xs text-on-surface outline-none"
                />
                {emailError ? <p className="text-xs text-accent-red">{emailError}</p> : null}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowEmailForm(false);
                      setNewEmail('');
                      setEmailError('');
                    }}
                    className="px-3 py-1 text-xs text-on-surface-muted hover:text-on-surface cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={emailLoading}
                    className="btn-cta px-3 py-1 rounded-md text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {emailLoading ? 'Sending...' : 'Send link'}
                  </button>
                </div>
              </form>
            ) : null}

            {emailSuccessMsg ? (
              <div className="p-2.5 bg-emerald-500/10 border border-accent-green/30 rounded-lg text-xs text-accent-green">
                {emailSuccessMsg}
              </div>
            ) : null}
          </div>

          {/* Quick Jump Workspaces */}
          <div className="space-y-2.5 pt-4 border-t border-outline-subtle">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-on-surface-variant">Workspaces</span>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setRoomsTab('owned')}
                  className={`cursor-pointer ${roomsTab === 'owned' ? 'text-on-surface font-medium' : 'text-on-surface-muted'}`}
                >
                  Mine ({ownedRooms.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRoomsTab('joined')}
                  className={`cursor-pointer ${roomsTab === 'joined' ? 'text-on-surface font-medium' : 'text-on-surface-muted'}`}
                >
                  Shared ({joinedRooms.length})
                </button>
              </div>
            </div>

            <div className="divide-y divide-outline-subtle border-y border-outline-subtle max-h-[180px] overflow-y-auto">
              {(roomsTab === 'owned' ? ownedRooms : joinedRooms).length === 0 ? (
                <div className="py-5 text-center text-xs text-on-surface-muted">No workspaces here yet.</div>
              ) : (
                (roomsTab === 'owned' ? ownedRooms : joinedRooms).map((room) => (
                  <div key={room.uuid || room.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-on-surface truncate">{room.name}</div>
                      <div className="text-[11px] text-on-surface-muted">{getRelativeTime(room.updatedAt)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onRoomSelect?.(room.uuid);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded-md border border-outline-subtle bg-surface-elevated hover:border-accent-nebula text-xs text-on-surface transition-colors cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Active Sessions */}
          <div className="space-y-2.5 pt-4 border-t border-outline-subtle">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-on-surface-variant">Active sessions</span>
              <button
                type="button"
                onClick={handleRevokeAllOther}
                disabled={revokingId === 'ALL_OTHER' || sessions.length <= 1}
                className="text-[11px] text-accent-red hover:underline disabled:opacity-40 cursor-pointer"
              >
                {revokingId === 'ALL_OTHER' ? 'Revoking...' : 'Revoke others'}
              </button>
            </div>

            <div className="space-y-1.5">
              {loadingSessions ? (
                <div className="py-3 text-center text-xs text-on-surface-muted">Loading sessions...</div>
              ) : (
                (viewAllSessions ? sessions : sessions.slice(0, 3)).map((session) => (
                  <div
                    key={session._id}
                    className="px-3 py-2 rounded-lg bg-surface-elevated border border-outline-subtle flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-on-surface">{session.deviceInfo}</span>
                        {session.isCurrent ? (
                          <span className="text-[10px] text-accent-green shrink-0">Current</span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-on-surface-muted">{getRelativeTime(session.lastActive)}</div>
                    </div>
                    {!session.isCurrent ? (
                      <button
                        type="button"
                        onClick={() => handleRevoke(session._id)}
                        disabled={revokingId === session._id}
                        className="p-1 text-on-surface-muted hover:text-accent-red cursor-pointer disabled:opacity-40"
                        title="Revoke session"
                      >
                        <X size={13} />
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            {!loadingSessions && sessions.length > 3 ? (
              <button
                type="button"
                onClick={() => setViewAllSessions((v) => !v)}
                className="text-xs text-on-surface-muted hover:text-on-surface cursor-pointer"
              >
                {viewAllSessions ? 'Show fewer' : `Show all (${sessions.length})`}
              </button>
            ) : null}
          </div>
        </div>

        {/* Footer Sign Out Actions */}
        <div className="p-4 border-t border-outline-subtle flex gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogoutClick?.();
            }}
            className="flex-1 py-2 rounded-lg border border-outline hover:bg-surface-hover text-xs font-medium text-on-surface inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut size={13} />
            <span>Sign out</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogoutAllClick?.();
            }}
            className="px-3 py-2 rounded-lg border border-accent-red/30 bg-red-500/10 hover:bg-red-500/20 text-xs font-medium text-accent-red cursor-pointer"
          >
            All devices
          </button>
        </div>
      </div>
    </div>
  );
}
