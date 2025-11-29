'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MoreHorizontal, Play, Calendar, Copy, Trash2, Edit2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton } from '@/components/ui';
import type { AgentDefinition } from '@carbon/shared/types';
import { AGENT_PROVIDER_LABELS } from '@carbon/shared/types';

interface AgentCardProps {
  agent: AgentDefinition;
  isSelected: boolean;
  onSelect: () => void;
  onRun: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSchedule: () => void;
}

export function AgentCard({
  agent,
  isSelected,
  onSelect,
  onRun,
  onEdit,
  onDuplicate,
  onDelete,
  onSchedule,
}: AgentCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const menuItems = [
    { label: 'Run Now', icon: Play, onClick: onRun },
    { label: 'Edit', icon: Edit2, onClick: onEdit },
    { label: 'Schedule', icon: Calendar, onClick: onSchedule },
    { label: 'Duplicate', icon: Copy, onClick: onDuplicate },
    ...(agent.isTemplate
      ? []
      : [{ label: 'Delete', icon: Trash2, onClick: onDelete, danger: true }]),
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className={cn(
        'group relative p-4 rounded-xl cursor-pointer',
        'border transition-all duration-200',
        isSelected
          ? 'bg-white/[0.08] border-white/[0.15]'
          : 'bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04] hover:border-white/[0.1]'
      )}
      onClick={onSelect}
    >
      {/* Template badge */}
      {agent.isTemplate && (
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 text-[10px] font-medium">
          Template
        </div>
      )}

      {/* Header */}
      <div className="flex items-start gap-3 mb-3">
        {/* Icon */}
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center text-xl"
          style={{ backgroundColor: `${agent.color}20` }}
        >
          {agent.icon || '🤖'}
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-white/90 truncate">{agent.name}</h3>
          <p className="text-xs text-white/40 truncate">
            {AGENT_PROVIDER_LABELS[agent.provider]}
          </p>
        </div>

        {/* Menu */}
        <div className="relative opacity-0 group-hover:opacity-100 transition-opacity" ref={menuRef}>
          <GlassButton
            variant="ghost"
            size="sm"
            className="!p-1.5"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(!menuOpen);
            }}
          >
            <MoreHorizontal className="w-4 h-4" />
          </GlassButton>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: -5 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -5 }}
                className="absolute right-0 top-full mt-1 z-50 min-w-[160px] py-1 rounded-lg bg-gray-900 border border-white/[0.1] shadow-xl"
              >
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      onClick={(e) => {
                        e.stopPropagation();
                        item.onClick();
                        setMenuOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center gap-2 px-3 py-2 text-sm',
                        'hover:bg-white/[0.05] transition-colors',
                        'danger' in item && item.danger
                          ? 'text-red-400 hover:text-red-300'
                          : 'text-white/70 hover:text-white'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Description */}
      {agent.description && (
        <p className="text-sm text-white/50 line-clamp-2 mb-3">
          {agent.description}
        </p>
      )}

      {/* Tools count */}
      <div className="flex items-center gap-2">
        <div className="px-2 py-1 rounded-md bg-white/[0.04] text-xs text-white/50">
          {(agent.enabledTools || []).length} tools
        </div>
        {agent.modelName && (
          <div className="px-2 py-1 rounded-md bg-white/[0.04] text-xs text-white/50 truncate max-w-[120px]">
            {agent.modelName}
          </div>
        )}
      </div>

      {/* Quick run button on hover */}
      <motion.div
        initial={{ opacity: 0, y: 5 }}
        animate={{
          opacity: isSelected ? 1 : 0,
          y: isSelected ? 0 : 5,
        }}
        className="absolute bottom-4 right-4"
      >
        <GlassButton
          variant="primary"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            onRun();
          }}
        >
          <Play className="w-3.5 h-3.5" />
          Run
        </GlassButton>
      </motion.div>
    </motion.div>
  );
}
