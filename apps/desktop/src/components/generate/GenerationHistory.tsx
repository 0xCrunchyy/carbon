'use client';

import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Download,
  Trash2,
  Image as ImageIcon,
  Video,
  Music,
  Loader2,
  AlertCircle,
  CheckCircle,
  ExternalLink,
  FolderOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton } from '@/components/ui';
import { useGenerateStore, type GenerationJob, type GenerationType } from '@/stores/generateStore';

interface GenerationHistoryProps {
  onOpenFile?: (path: string) => void;
  onRevealInFinder?: (path: string) => void;
}

const typeIcons: Record<GenerationType, React.ComponentType<{ className?: string }>> = {
  image: ImageIcon,
  video: Video,
  audio: Music,
};

const statusConfig: Record<string, { icon: typeof Clock; color: string; bgColor: string; animate?: boolean }> = {
  pending: {
    icon: Clock,
    color: 'text-yellow-400',
    bgColor: 'bg-yellow-500/10',
  },
  processing: {
    icon: Loader2,
    color: 'text-blue-400',
    bgColor: 'bg-blue-500/10',
    animate: true,
  },
  completed: {
    icon: CheckCircle,
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/10',
  },
  failed: {
    icon: AlertCircle,
    color: 'text-red-400',
    bgColor: 'bg-red-500/10',
  },
};

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return date.toLocaleDateString();
}

function JobCard({
  job,
  onRemove,
  onOpenFile,
  onRevealInFinder,
}: {
  job: GenerationJob;
  onRemove: () => void;
  onOpenFile?: (path: string) => void;
  onRevealInFinder?: (path: string) => void;
}) {
  const TypeIcon = typeIcons[job.type];
  const status = statusConfig[job.status];
  const StatusIcon = status.icon;

  const handleDownload = async () => {
    if (job.outputUrl) {
      const link = document.createElement('a');
      link.href = job.outputUrl;
      link.download = `generation-${job.id}.${job.type === 'image' ? 'png' : job.type === 'video' ? 'mp4' : 'mp3'}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className={cn(
        'group p-3 rounded-lg',
        'bg-white/[0.02] border border-white/[0.06]',
        'hover:bg-white/[0.04] transition-colors'
      )}
    >
      <div className="flex gap-3">
        {/* Preview */}
        <div
          className={cn(
            'w-16 h-16 rounded-lg flex-shrink-0 overflow-hidden',
            'flex items-center justify-center',
            status.bgColor
          )}
        >
          {job.status === 'completed' && job.outputUrl && job.type === 'image' ? (
            <img
              src={job.outputUrl}
              alt="Generation result"
              className="w-full h-full object-cover"
            />
          ) : (
            <TypeIcon className={cn('w-6 h-6', status.color)} />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <StatusIcon
              className={cn(
                'w-4 h-4',
                status.color,
                status.animate && 'animate-spin'
              )}
            />
            <span className="text-xs text-white/50 capitalize">{job.status}</span>
            <span className="text-xs text-white/30">
              {formatTime(job.createdAt)}
            </span>
          </div>

          <p className="text-sm text-white/70 truncate">{job.prompt}</p>

          {job.error && (
            <p className="text-xs text-red-400 mt-1 truncate">{job.error}</p>
          )}

          {/* Actions */}
          {job.status === 'completed' && (
            <div className="flex gap-2 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
              {job.outputUrl && (
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1 text-xs text-white/50 hover:text-white/70 transition-colors"
                >
                  <Download className="w-3 h-3" />
                  Download
                </button>
              )}
              {job.outputPath && onRevealInFinder && (
                <button
                  onClick={() => onRevealInFinder(job.outputPath!)}
                  className="flex items-center gap-1 text-xs text-white/50 hover:text-white/70 transition-colors"
                >
                  <FolderOpen className="w-3 h-3" />
                  Reveal
                </button>
              )}
            </div>
          )}
        </div>

        {/* Delete button */}
        <button
          onClick={onRemove}
          className="p-1.5 rounded-lg hover:bg-white/[0.05] opacity-0 group-hover:opacity-100 transition-all self-start"
        >
          <Trash2 className="w-4 h-4 text-white/40 hover:text-red-400" />
        </button>
      </div>
    </motion.div>
  );
}

export function GenerationHistory({ onOpenFile, onRevealInFinder }: GenerationHistoryProps) {
  const { jobs, removeJob, clearJobs } = useGenerateStore();

  if (jobs.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center">
          <Clock className="w-10 h-10 text-white/20 mx-auto mb-3" />
          <p className="text-sm text-white/50">No generations yet</p>
          <p className="text-xs text-white/30 mt-1">
            Select a model and start generating
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-white/[0.06]">
        <h3 className="text-sm font-medium text-white/70">History</h3>
        <button
          onClick={clearJobs}
          className="text-xs text-white/40 hover:text-white/60 transition-colors"
        >
          Clear all
        </button>
      </div>

      {/* Job list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <AnimatePresence mode="popLayout">
          {jobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              onRemove={() => removeJob(job.id)}
              onOpenFile={onOpenFile}
              onRevealInFinder={onRevealInFinder}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
