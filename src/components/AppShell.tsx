import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Camera,
  ChevronDown,
  Compass,
  GitCompareArrows,
  Heart,
  History,
  Languages,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { t } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';
import { NotificationCenter } from './NotificationCenter';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallPrompt';
import { UserAvatar } from './UserAvatar';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, language, setLanguage, logout } = useAuth();
  const { slotA, slotB } = useCompare();
  const navigate = useNavigate();
  const location = useLocation();
  const copy = t(language);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const queuedCompareCount = (slotA ? 1 : 0) + (slotB ? 1 : 0);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    if (profileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileMenuOpen]);

  const navGroups: Array<{
    title: string;
    items: Array<{
      to: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
    }>;
  }> = [
    {
      title: language === 'ta' ? 'முதன்மை' : 'Workspace',
      items: [
        { to: '/dashboard', label: copy.nav.dashboard, icon: LayoutDashboard },
        { to: '/scan', label: copy.nav.scan, icon: Camera },
        { to: '/history', label: copy.nav.history, icon: History },
      ],
    },
    {
      title: language === 'ta' ? 'ஆய்வு மற்றும் அறிக்கை' : 'Discover & Analyze',
      items: [
        { to: '/explorer', label: copy.nav.explorer, icon: Compass },
        {
          to: '/compare',
          label: copy.nav.compare,
          icon: GitCompareArrows,
          badge: queuedCompareCount > 0 ? queuedCompareCount : undefined,
        },
        { to: '/recommendations', label: copy.nav.recommendations, icon: Sparkles },
        { to: '/favorites', label: copy.nav.favorites, icon: Heart },
        { to: '/insights', label: copy.nav.insights, icon: LineChart },
      ],
    },
    {
      title: language === 'ta' ? 'சுயவிவரம் & கணக்கு' : 'Personal & Account',
      items: [
        { to: '/profile', label: copy.nav.profile, icon: UserCheck },
        { to: '/account', label: copy.nav.account, icon: UserCog },
        { to: '/settings', label: copy.nav.settings, icon: Settings },
        ...(user?.role === 'admin'
          ? [{ to: '/admin', label: copy.nav.admin, icon: ShieldCheck }]
          : []),
      ],
    },
  ];

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F8FAF5] text-[#17251E] flex flex-col lg:flex-row">
      {/* Collapsible Desktop Left Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 bg-white border-r border-[#E3EAE4] sticky top-0 h-screen transition-all duration-200 ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`h-14 flex items-center border-b border-[#E3EAE4] ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!collapsed && (
            <NavLink
              to="/dashboard"
              className="focus-visible:outline-2 focus-visible:outline-[#176B45] rounded-lg"
            >
              <BrandLogo />
            </NavLink>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-2 rounded-lg text-[#52635B] hover:text-[#17251E] hover:bg-[#F1F6F1] transition-colors"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-3">
          <NavLink
            to="/scan"
            title={copy.nav.quickScan}
            className={`w-full flex items-center justify-center gap-2 rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-sm py-2.5 transition-colors shadow-xs ${
              collapsed ? 'px-2' : 'px-4'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="whitespace-nowrap">{copy.nav.quickScan}</span>}
          </NavLink>
        </div>

        <nav className="flex-1 px-2.5 pb-4 space-y-4 overflow-y-auto" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#788880]">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center ${
                        collapsed ? 'justify-center px-2' : 'justify-between px-3'
                      } py-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#EEF5F0] text-[#176B45] font-semibold'
                          : 'text-[#52635B] hover:bg-[#F5F8F4] hover:text-[#17251E]'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!collapsed && item.badge && (
                      <span className="ml-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#176B45] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E3EAE4]">
          <NavLink
            to="/account"
            className={`flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-[#F5F8F4] transition-colors ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <UserAvatar avatarUrl={user?.avatarUrl} name={user?.name} size="sm" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#17251E] truncate">{user?.name}</p>
                <p className="text-[11px] text-[#52635B] truncate">{user?.email}</p>
              </div>
            )}
          </NavLink>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#17251E]/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E3EAE4]">
              <BrandLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-[#52635B] hover:bg-[#F1F6F1]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {navGroups.map((group) => (
                <div key={group.title} className="space-y-1">
                  <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#788880]">
                    {group.title}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-[#EEF5F0] text-[#176B45] font-semibold'
                              : 'text-[#52635B] hover:bg-[#F5F8F4]'
                          }`
                        }
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </span>
                        {item.badge && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#176B45] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-[#E3EAE4]">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] font-semibold text-xs py-2.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{copy.nav.logout}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Sticky, 56px) */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#E3EAE4] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#17251E] hover:bg-[#F1F6F1]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <NavLink to="/dashboard" className="lg:hidden">
              <BrandLogo size="sm" />
            </NavLink>
            <span className="hidden lg:inline text-xs text-[#52635B]">{copy.disclaimerShort}</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PWAInstallButton variant="compact" />

            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ta' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DFD7] bg-white px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#17251E] hover:bg-[#F1F6F1] transition-colors min-h-[36px] whitespace-nowrap shrink-0"
              aria-label="Switch language"
            >
              <Languages className="w-3.5 h-3.5 text-[#176B45]" />
              <span>{language === 'en' ? 'தமிழ்' : 'English'}</span>
            </button>

            <NotificationCenter />

            {/* Top-Right User Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                className="inline-flex items-center gap-2 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] pl-1.5 pr-2.5 py-1 transition-colors min-h-[36px]"
              >
                <UserAvatar avatarUrl={user?.avatarUrl} name={user?.name} size="sm" className="w-7 h-7" />
                <span className="hidden sm:inline text-xs font-semibold text-[#17251E] max-w-[120px] truncate">
                  {user?.name?.split(' ')[0] || 'Account'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#52635B]" />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-[#DCE6DE] shadow-xl z-50 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#EEF2EE] bg-[#F8FAF5] flex items-center gap-3">
                    <UserAvatar avatarUrl={user?.avatarUrl} name={user?.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#17251E] truncate">{user?.name}</p>
                      <p className="text-[11px] text-[#52635B] truncate">{user?.email}</p>
                    </div>
                  </div>

                  <div className="p-1.5 space-y-0.5 text-xs">
                    <NavLink
                      to="/account"
                      role="menuitem"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#17251E] hover:bg-[#F1F6F1] font-medium"
                    >
                      <UserCog className="w-4 h-4 text-[#176B45]" />
                      <span>My Profile</span>
                    </NavLink>
                    <NavLink
                      to="/settings"
                      role="menuitem"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#17251E] hover:bg-[#F1F6F1] font-medium"
                    >
                      <Settings className="w-4 h-4 text-[#176B45]" />
                      <span>Account Settings</span>
                    </NavLink>
                    <NavLink
                      to="/profile"
                      role="menuitem"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#17251E] hover:bg-[#F1F6F1] font-medium"
                    >
                      <UserCheck className="w-4 h-4 text-[#176B45]" />
                      <span>Health Profile</span>
                    </NavLink>
                    <NavLink
                      to="/history"
                      role="menuitem"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#17251E] hover:bg-[#F1F6F1] font-medium"
                    >
                      <History className="w-4 h-4 text-[#176B45]" />
                      <span>Scan History</span>
                    </NavLink>
                  </div>

                  <div className="p-1.5 border-t border-[#EEF2EE]">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleLogout()}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{copy.nav.logout}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Quiet Footer */}
        <footer className="hidden lg:block border-t border-[#E3EAE4] bg-white/60 px-8 py-4 text-xs text-[#52635B]">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <span>LabelLens · Packaged Food Transparency & Ingredient Awareness</span>
            <span>{copy.disclaimerShort}</span>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Tab Bar (56px height, <15% viewport cap) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E3EAE4] pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {[
            { to: '/dashboard', label: copy.nav.dashboard, icon: LayoutDashboard },
            { to: '/scan', label: copy.nav.scan, icon: Camera },
            { to: '/explorer', label: copy.nav.explorer, icon: Compass },
            { to: '/insights', label: copy.nav.insights, icon: LineChart },
            { to: '/account', label: copy.nav.account, icon: UserCog },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center min-h-[44px] px-1 transition-colors ${
                    isActive ? 'text-[#176B45] font-semibold' : 'text-[#52635B]'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-0.5 truncate max-w-full">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};
