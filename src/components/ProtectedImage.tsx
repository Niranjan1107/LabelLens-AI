import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { fetchAuthenticatedBlobUrl } from '../lib/api';

interface ProtectedImageProps {
  src: string;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}

export const ProtectedImage: React.FC<ProtectedImageProps> = ({
  src,
  alt,
  className = '',
  fallback,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);

    if (!src) {
      setBlobUrl(null);
      setFailed(true);
      return;
    }

    if (!src.startsWith('/api/')) {
      setBlobUrl(src);
      return;
    }

    fetchAuthenticatedBlobUrl(src)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src]);

  if (failed || !blobUrl) {
    if (fallback) {
      return <>{fallback}</>;
    }
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EEF4EE] to-[#E3EDE5] text-[#52635B] p-4 ${className}`}
      >
        <ImageOff className="w-7 h-7 opacity-60 mb-2" />
        <span className="text-xs text-center font-medium line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={blobUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
