import React, { useState, useRef } from 'react';
import { X, LogOut, ShieldCheck, Heart, Sparkles, Check, Settings, Camera, Upload, Users, Eye, MessageSquare, Trash2 } from 'lucide-react';
import { useAuth, useChat } from '../hooks';
import { Avatar } from './common/Avatar';
import { Button } from './common/Button';
import { ProfilePhotoViewerModal } from './common/ProfilePhotoViewerModal';
import { ProfilePhotoEditorModal } from './common/ProfilePhotoEditorModal';
import { storageService, SEED_USERS } from '../services';
import { formatLastSeen } from '../utils/presence';
import { UserPresence, User } from '../types';

export const ProfilePanel: React.FC = () => {
  const { user, logout, updateProfile, switchAccount, theme } = useAuth();
  const { isProfilePanelOpen, toggleProfilePanel, activeConversation, setActiveTab, startDirectChat } = useChat();

  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioText, setBioText] = useState(user?.bio || '');
  const [statusMsg, setStatusMsg] = useState(user?.statusMessage || '');

  React.useEffect(() => {
    if (user) {
      setBioText(user.bio || '');
      setStatusMsg(user.statusMessage || '');
    }
  }, [user]);
  const [mindfulNotifications, setMindfulNotifications] = useState(true);
  const [activeTabState, setActiveTabState] = useState<'profile' | 'thread'>('profile');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  // Instagram / WhatsApp Full Screen Profile Photo Viewer and Editor states
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [viewerTarget, setViewerTarget] = useState<{
    name: string;
    username?: string;
    avatar?: string;
    statusMessage?: string;
    bio?: string;
    presence?: UserPresence;
    lastSeen?: string;
    isCurrentUser?: boolean;
  } | null>(null);

  const openMyPhotoViewer = () => {
    if (!user) return;
    setViewerTarget({
      name: user.name,
      username: user.username,
      avatar: user.avatar,
      statusMessage: user.statusMessage,
      bio: user.bio,
      presence: user.presence,
      lastSeen: user.lastSeen,
      isCurrentUser: true,
    });
    setIsViewerOpen(true);
  };

  const openContactPhotoViewer = (contact: {
    name: string;
    username?: string;
    avatar?: string;
    statusMessage?: string;
    bio?: string;
    presence?: UserPresence;
    lastSeen?: string;
  }) => {
    setViewerTarget({
      ...contact,
      isCurrentUser: false,
    });
    setIsViewerOpen(true);
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setIsUploadingPhoto(true);
    try {
      const downloadUrl = await storageService.uploadAvatar(file, user.id);
      await updateProfile({ avatar: downloadUrl });
    } catch (err) {
      console.error('Failed to update avatar from drawer:', err);
    } finally {
      setIsUploadingPhoto(false);
      if (avatarFileRef.current) avatarFileRef.current.value = '';
    }
  };

  if (!isProfilePanelOpen || !user) return null;

  const handlePresenceChange = async (presence: UserPresence) => {
    await updateProfile({ presence });
  };

  const handleSaveBio = async () => {
    await updateProfile({ bio: bioText, statusMessage: statusMsg });
    setIsEditingBio(false);
  };

  const handleOpenSettings = () => {
    toggleProfilePanel();
    setActiveTab('settings');
  };

  const PRESENCE_OPTIONS: { id: UserPresence; label: string; dot: string; desc: string }[] = [
    { id: 'online', label: 'Online', dot: 'bg-emerald-500', desc: 'Available for deep dialogue' },
    { id: 'focus', label: 'Deep Focus', dot: 'bg-cyan-500', desc: 'Silently reflecting' },
    { id: 'away', label: 'Away', dot: 'bg-amber-500', desc: 'Stepped away from screen' },
    { id: 'offline', label: 'Invisible', dot: 'bg-slate-400', desc: 'Hidden presence' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs flex justify-end"
      onClick={toggleProfilePanel}
    >
      <aside
        className={`w-full max-w-sm h-full shadow-2xl flex flex-col z-50 animate-in slide-in-from-right duration-200 select-none overflow-y-auto ${
          theme === 'light'
            ? 'bg-white border-l border-slate-200 text-slate-900'
            : theme === 'dark'
            ? 'bg-black border-l border-zinc-900 text-white'
            : 'bg-slate-900 dark:bg-zinc-950 border-l border-slate-800/80 text-slate-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Panel Header */}
        <div className={`p-4 border-b flex items-center justify-between ${
          theme === 'light' ? 'border-slate-200' : 'border-slate-800/80'
        }`}>
          <div className="flex items-center gap-2">
            {activeConversation && (
              <div className={`flex p-0.5 rounded-lg border text-xs ${
                theme === 'light'
                  ? 'bg-slate-100 border-slate-200'
                  : theme === 'dark'
                  ? 'bg-zinc-900 border-zinc-800'
                  : 'bg-slate-950 border-slate-800'
              }`}>
                <button
                  onClick={() => setActiveTabState('profile')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    activeTabState === 'profile'
                      ? theme === 'light'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'bg-slate-800 text-white'
                      : 'text-slate-400'
                  }`}
                >
                  My Profile
                </button>
                <button
                  onClick={() => setActiveTabState('thread')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    activeTabState === 'thread'
                      ? theme === 'light'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'bg-slate-800 text-white'
                      : 'text-slate-400'
                  }`}
                >
                  Thread Info
                </button>
              </div>
            )}
            {!activeConversation && (
              <h3 className={`text-base font-semibold ${theme === 'light' ? 'text-slate-900' : 'text-white'}`}>
                MINDO Profile
              </h3>
            )}
          </div>

          <button
            onClick={toggleProfilePanel}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              theme === 'light'
                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            aria-label="Close profile panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* THREAD DETAILS VIEW */}
        {activeTabState === 'thread' && activeConversation ? (
          <div className="p-5 flex-1 flex flex-col gap-6">
            <div className="flex flex-col items-center text-center gap-3">
              <Avatar
                src={activeConversation.avatar}
                name={activeConversation.title}
                size="xl"
                onClick={() =>
                  openContactPhotoViewer({
                    name: activeConversation.title,
                    avatar: activeConversation.avatar,
                    statusMessage: activeConversation.topic,
                  })
                }
                title="Click to view full photo"
              />
              <div>
                <h4 className="text-base font-bold text-white">{activeConversation.title}</h4>
                <p className="text-xs text-cyan-400 mt-0.5">{activeConversation.topic || 'Mindful Space'}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1">
                <span className="text-xs font-semibold text-slate-300">Space Principles</span>
                <p className="text-xs text-slate-400 leading-relaxed">
                  "Understand Minds, Connect Hearts." All discussions in this space follow principles of psychological safety and non-violent communication.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                {(() => {
                  const otherParticipants = activeConversation.participants.filter(
                    (p) => p.id !== user.id && (!user.email || p.email?.toLowerCase() !== user.email.toLowerCase())
                  );
                  return (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-300">Participants</span>
                        <span className="text-slate-500 tabular-nums">
                          {otherParticipants.length + 1}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-xs">
                          <Avatar
                            src={user.avatar}
                            name={user.name}
                            size="xs"
                            onClick={openMyPhotoViewer}
                            title="Click to view full photo"
                          />
                          <span className="text-slate-200 font-medium">{user.name} (You)</span>
                        </div>
                        {otherParticipants.map((p) => (
                          <div key={p.id} className="flex items-center justify-between gap-2 text-xs p-1.5 rounded-xl bg-slate-900/60 border border-slate-800/60">
                            <div className="flex items-center gap-2 min-w-0">
                              <Avatar
                                src={p.avatar}
                                name={p.name}
                                size="xs"
                                presence={p.presence}
                                onClick={() => openContactPhotoViewer(p)}
                                title="Click to view full photo"
                              />
                              <div className="flex flex-col min-w-0">
                                <span className="text-slate-200 font-medium truncate">{p.name}</span>
                                <span className="text-[10px] text-cyan-400/90 truncate">
                                  {formatLastSeen(p.lastSeen, p.presence, false)}
                                </span>
                              </div>
                            </div>

                            {/* Direct Message Button in Thread Info */}
                            <button
                              type="button"
                              onClick={() => {
                                startDirectChat(p);
                                toggleProfilePanel();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-400 text-[11px] font-semibold flex items-center gap-1 transition-colors shrink-0"
                              title={`Direct message with ${p.name}`}
                            >
                              <MessageSquare className="w-3 h-3 text-cyan-400" />
                              <span>Message</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        ) : (
          /* USER PROFILE VIEW */
          <div className="p-5 flex-1 flex flex-col gap-6">
            {/* User Identity Banner */}
            <input
              type="file"
              ref={avatarFileRef}
              onChange={handleAvatarFile}
              accept="image/*"
              className="hidden"
            />

            <div className="flex flex-col items-center text-center gap-3">
              <div className="relative group">
                <Avatar
                  src={user.avatar}
                  name={user.name}
                  size="xl"
                  presence={user.presence}
                  onClick={openMyPhotoViewer}
                  title="Click to view full screen photo"
                />
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(true)}
                  disabled={isUploadingPhoto}
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-110 border-2 border-slate-900"
                  title="Edit profile photo (Instagram & WhatsApp style)"
                  aria-label="Edit profile photo"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>

              <div>
                <h4 className="text-base font-bold text-white">{user.name}</h4>
                <p className="text-xs text-cyan-400 font-mono">@{user.username}</p>
                <p className="text-xs text-slate-400 mt-1">{user.email}</p>
                {isUploadingPhoto && (
                  <p className="text-[10px] text-cyan-400 animate-pulse mt-1">Uploading new photo...</p>
                )}
              </div>

              {/* Photo Action Buttons (Instagram & WhatsApp style) */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-semibold transition-all active:scale-95"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Change Photo</span>
                </button>

                <button
                  type="button"
                  onClick={openMyPhotoViewer}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-300 text-xs font-medium transition-all active:scale-95"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>View Full Photo</span>
                </button>

                {user.avatar && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateProfile({ avatar: '' });
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium transition-all active:scale-95"
                    title="Remove profile picture to display clean white background"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    <span>Remove Photo</span>
                  </button>
                )}
              </div>
            </div>

            {/* Jump to Full Settings & Themes */}
            <button
              onClick={handleOpenSettings}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 transition-all text-xs font-semibold"
            >
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-cyan-400" />
                <span>Open Full Settings & Themes</span>
              </div>
              <span className="text-[10px] bg-cyan-500/20 px-2 py-0.5 rounded text-cyan-300">
                3 Themes
              </span>
            </button>

            {/* Presence Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">Presence State</label>
              <div className="grid grid-cols-2 gap-2">
                {PRESENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => handlePresenceChange(opt.id)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition-all ${
                      user.presence === opt.id
                        ? 'border-cyan-500/80 bg-cyan-950/40 text-white'
                        : 'border-slate-800/80 bg-slate-950/40 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${opt.dot} shrink-0`} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{opt.label}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Mindful Bio */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-300">Mindful Bio</label>
                {!isEditingBio ? (
                  <button
                    onClick={() => setIsEditingBio(true)}
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-medium"
                  >
                    Edit
                  </button>
                ) : (
                  <button
                    onClick={handleSaveBio}
                    className="text-xs text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" /> Save
                  </button>
                )}
              </div>

              {isEditingBio ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={statusMsg}
                    onChange={(e) => setStatusMsg(e.target.value)}
                    placeholder="Status note (e.g. Reflecting 🌿)"
                    className="w-full text-xs p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 outline-none focus:border-cyan-500"
                  />
                  <textarea
                    value={bioText}
                    onChange={(e) => setBioText(e.target.value)}
                    rows={3}
                    placeholder="Tell your circles about your current focus..."
                    className="w-full text-xs p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 outline-none focus:border-cyan-500 resize-none"
                  />
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-950/50 border border-slate-800/80 text-xs text-slate-300 leading-relaxed">
                  <p className="italic text-slate-400 mb-1">"{user.statusMessage || 'Present on MINDO'}"</p>
                  <p>{user.bio || 'Exploring how technology can build deeper emotional resonance.'}</p>
                </div>
              )}
            </div>

            {/* Mindful Settings Toggles */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">Pacing & Privacy</label>
              <div className="p-3 rounded-xl bg-slate-950/50 border border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    <div>
                      <p className="text-xs font-medium text-slate-200">Mindful Notification Pacing</p>
                      <p className="text-[10px] text-slate-500">Batches alerts into calm intervals</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={mindfulNotifications}
                    onChange={(e) => setMindfulNotifications(e.target.checked)}
                    className="accent-cyan-500 rounded cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <div>
                      <p className="text-xs font-medium text-slate-200">Zero Secret Exposure</p>
                      <p className="text-[10px] text-slate-500">Client-safe in-memory security</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold text-emerald-400">ACTIVE</span>
                </div>
              </div>
            </div>

            {/* Multi-Account Real-Time Switcher */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Switch Account (Real-Time Testing)</span>
                </label>
                <span className="text-[10px] text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/20 font-medium">
                  Instant
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Switch profiles to test live cross-account messaging and WhatsApp-style ticks in real time.
              </p>
              <div className="grid grid-cols-1 gap-1.5 pt-1">
                {Object.values(SEED_USERS).map((demoUser) => {
                  const isCurrent = demoUser.id === user.id;
                  return (
                    <button
                      key={demoUser.id}
                      type="button"
                      onClick={() => switchAccount(demoUser)}
                      className={`flex items-center justify-between p-2 rounded-xl text-left transition-all cursor-pointer ${
                        isCurrent
                          ? 'bg-cyan-500/15 border border-cyan-500/40 text-white shadow-xs'
                          : 'bg-slate-950/60 hover:bg-slate-800/60 border border-slate-800/80 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          src={demoUser.avatar}
                          name={demoUser.name}
                          size="xs"
                          presence={demoUser.presence}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{demoUser.name}</p>
                          <p className="text-[10px] text-slate-400 truncate">@{demoUser.username}</p>
                        </div>
                      </div>
                      {isCurrent ? (
                        <span className="text-[10px] font-semibold text-cyan-300 px-2 py-0.5 rounded-full bg-cyan-500/20">
                          Active
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 hover:text-white">
                          Switch
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Logout Action */}
            <div className="mt-auto pt-4 border-t border-slate-800">
              <Button
                variant="ghost"
                onClick={logout}
                leftIcon={<LogOut className="w-4 h-4 text-rose-400" />}
                className="w-full text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 justify-start"
              >
                Sign Out from MINDO
              </Button>
            </div>
          </div>
        )}
      </aside>

      {/* Instagram & WhatsApp Full-Screen Profile Photo Lightbox Modal */}
      {isViewerOpen && viewerTarget && (
        <ProfilePhotoViewerModal
          isOpen={isViewerOpen}
          onClose={() => setIsViewerOpen(false)}
          photoUrl={
            viewerTarget.avatar ||
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80'
          }
          user={viewerTarget}
          isCurrentUser={Boolean(viewerTarget.isCurrentUser)}
          onChangePhoto={() => setIsEditorOpen(true)}
          onRemovePhoto={async () => {
            await updateProfile({ avatar: '' });
            if (viewerTarget && viewerTarget.isCurrentUser) {
              setViewerTarget((prev) => (prev ? { ...prev, avatar: '' } : null));
            }
          }}
        />
      )}

      {/* Instagram & WhatsApp Profile Photo Uploader, Camera & Cropper Modal */}
      {isEditorOpen && (
        <ProfilePhotoEditorModal
          isOpen={isEditorOpen}
          onClose={() => setIsEditorOpen(false)}
          onSuccess={(newAvatarUrl) => {
            if (viewerTarget && viewerTarget.isCurrentUser) {
              setViewerTarget((prev) => (prev ? { ...prev, avatar: newAvatarUrl } : null));
            }
          }}
        />
      )}
    </div>
  );
};
