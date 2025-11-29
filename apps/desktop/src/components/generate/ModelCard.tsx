'use client';

import { motion } from 'framer-motion';
import { Heart, Image, Video, Music, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassBadge } from '@/components/ui';
import type { GenerationModel, GenerationType } from '@/stores/generateStore';

interface ModelCardProps {
  model: GenerationModel;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onSelect: () => void;
  isSelected?: boolean;
}

const typeIcons: Record<GenerationType, React.ComponentType<{ className?: string }>> = {
  image: Image,
  video: Video,
  audio: Music,
};

const typeColors: Record<GenerationType, string> = {
  image: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  video: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  audio: 'bg-green-500/10 text-green-400 border-green-500/20',
};

export function ModelCard({
  model,
  isFavorite,
  onToggleFavorite,
  onSelect,
  isSelected,
}: ModelCardProps) {
  const TypeIcon = typeIcons[model.type];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      className={cn(
        'group relative rounded-xl overflow-hidden cursor-pointer',
        'bg-white/[0.02] border border-white/[0.06]',
        'hover:bg-white/[0.04] hover:border-white/[0.1]',
        'transition-all duration-200',
        isSelected && 'ring-2 ring-blue-500 border-blue-500/30'
      )}
      onClick={onSelect}
    >
      {/* Thumbnail / Preview */}
      <div className="relative aspect-video bg-gradient-to-br from-gray-900 to-gray-800 overflow-hidden">
        {model.thumbnailUrl ? (
          <img
            src={model.thumbnailUrl}
            alt={model.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/20 to-purple-500/20 blur-2xl" />
              <TypeIcon className="w-12 h-12 text-white/20 relative" />
            </div>
          </div>
        )}

        {/* New badge */}
        {model.isNew && (
          <div className="absolute top-2 left-2">
            <span className="px-2 py-0.5 text-[10px] font-medium bg-emerald-500 text-white rounded">
              new
            </span>
          </div>
        )}

        {/* Favorite button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          className={cn(
            'absolute top-2 right-2 p-1.5 rounded-lg',
            'bg-black/40 backdrop-blur-sm',
            'opacity-0 group-hover:opacity-100 transition-opacity',
            isFavorite && 'opacity-100'
          )}
        >
          <Heart
            className={cn(
              'w-4 h-4 transition-colors',
              isFavorite ? 'fill-red-500 text-red-500' : 'text-white/70 hover:text-white'
            )}
          />
        </button>

        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
      </div>

      {/* Content */}
      <div className="p-3 space-y-2">
        {/* Model name */}
        <h3 className="font-medium text-sm text-white/90 truncate">
          {model.name}
        </h3>

        {/* Type badges */}
        <div className="flex flex-wrap gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1 px-1.5 py-0.5',
              'text-[10px] font-medium rounded border',
              typeColors[model.type]
            )}
          >
            <TypeIcon className="w-3 h-3" />
            {model.inputType === 'text' ? 'text-to-' : model.inputType === 'image' ? 'image-to-' : ''}
            {model.type}
          </span>
          {model.inputType === 'text-and-image' && (
            <span
              className={cn(
                'inline-flex items-center gap-1 px-1.5 py-0.5',
                'text-[10px] font-medium rounded border',
                'bg-white/[0.05] text-white/60 border-white/[0.08]'
              )}
            >
              <ExternalLink className="w-3 h-3" />
            </span>
          )}
        </div>

        {/* Description */}
        <p className="text-xs text-white/50 line-clamp-2">
          {model.description}
        </p>

        {/* Tags */}
        <div className="flex flex-wrap gap-1">
          {model.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 text-[10px] bg-white/[0.04] text-white/40 rounded"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
