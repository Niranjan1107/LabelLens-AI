import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, FileText, ShieldAlert, Sparkles, TrendingUp } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { NotificationItem, NotificationsResponse } from '../types';

export const NotificationCenter: React.FC = () => {
  const { language, user } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<NotificationsResponse>('/api/notifications');
      setItems(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // keep silent on network hiccup
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const handleOpenToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadNotifications();
    }
  };

  const handleMarkRead = async (notif: NotificationItem) => {
    if (!notif.is_read) {
      try {
        await apiRequest(`/api/notifications/${notif.notification_id}/read`, { method: 'PATCH' });
        setItems((prev) =>
          prev.map((n) => (n.notification_id === notif.notification_id ? { ...n, is_read: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setOpen(false);
    if (notif.link_path) {
      navigate(notif.link_path);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const renderIcon = (type: string) => {
    if (type === 'allergen_alert') return <ShieldAlert className="w-4 h-4 text-[#DC2626] shrink-0" />;
    if (type === 'weekly_summary') return <TrendingUp className="w-4 h-4 text-[#176B45] shrink-0" />;
    if (type === 'report_available') return <FileText className="w-4 h-4 text-[#28A66A] shrink-0" />;
    return <Sparkles className="w-4 h-4 text-[#176B45] shrink-0" />;
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleOpenToggle}
        aria-label="Notifications"
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-[#17251E] transition-colors"
      >
        <Bell className="w-4 h-4 text-[#176B45]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-[#DCE6DE] shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EEF2EE] flex items-center justify-between gap-2 bg-[#F8FAF5]">
            <div>
              <p className="font-display text-sm font-bold text-[#17251E]">
                {language === 'ta' ? 'அறிவிப்புகள்' : 'Notifications'}
              </p>
              <p className="text-[11px] text-[#52635B] tabular-nums">
                {unreadCount > 0
                  ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}`
                  : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B45] hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#EEF2EE]">
            {loading && items.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#52635B]">Loading notifications...</div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center space-y-1">
                <p className="text-xs font-semibold text-[#17251E]">No notifications yet</p>
                <p className="text-[11px] text-[#52635B]">
                  Scan a packaged food label to receive allergen warnings, report alerts, and weekly summaries.
                </p>
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.notification_id}
                  type="button"
                  onClick={() => void handleMarkRead(n)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors hover:bg-[#F8FAF5] ${
                    !n.is_read ? 'bg-[#F2F8F4]' : 'bg-white'
                  }`}
                >
                  <div className="mt-0.5">{renderIcon(n.type)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#17251E] truncate">
                        {language === 'ta' ? n.title_ta : n.title_en}
                      </p>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-[#28A66A] shrink-0" aria-label="Unread" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#52635B] mt-0.5 line-clamp-2 leading-relaxed">
                      {language === 'ta' ? n.message_ta : n.message_en}
                    </p>
                    <p className="text-[10px] text-[#788880] mt-1 tabular-nums">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
