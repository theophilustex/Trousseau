import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ImageLightboxProps {
  src: string | null;
  alt?: string;
  caption?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  src,
  alt = 'Clothing item',
  caption,
  onClose
}) => {
  useEffect(() => {
    if (!src) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 !mt-0 z-[100] bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close enlarged image"
        className="fixed top-4 right-4 z-[101] p-2.5 rounded-full bg-stone-900/90 hover:bg-stone-800 text-white border border-white/15 shadow-lg transition-colors"
      >
        <X className="w-6 h-6" />
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-4xl max-h-[90vh] flex flex-col items-center justify-center"
      >
        <img
          src={src}
          alt={alt}
          className="max-w-full max-h-[80vh] object-contain rounded-2xl shadow-2xl bg-white/5"
        />
        {(caption || alt) && (
          <p className="mt-3 text-sm font-medium text-stone-200 text-center px-4 py-1.5 rounded-full bg-stone-900/70 border border-white/10">
            {caption || alt}
          </p>
        )}
      </div>
    </div>
  );
};
