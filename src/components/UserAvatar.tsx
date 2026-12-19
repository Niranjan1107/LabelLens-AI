import React from 'react';
import { ProtectedImage } from './ProtectedImage';

interface UserAvatarProps {
  avatarUrl?: string;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarUrl,
  name = 'User',
  size = 'md',
  className = '',
}) => {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

  const fallbackNode = (
    <div
      className={`${SIZE_MAP[size]} rounded-full bg-gradient-to-br from-[#176B45] to-[#28A66A] text-white font-display font-bold flex items-center justify-center shrink-0 select-none ${className}`}
      aria-label={name}
    >
      {initials}
    </div>
  );

  if (!avatarUrl) {
    return fallbackNode;
  }

  return (
    <ProtectedImage
      src={avatarUrl}
      alt={name}
      className={`${SIZE_MAP[size]} rounded-full object-cover border border-[#DCE6DE] shrink-0 ${className}`}
      fallback={fallbackNode}
    />
  );
};
