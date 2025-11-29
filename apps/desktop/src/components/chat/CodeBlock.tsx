'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, Check, FileCode } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton, GlassTooltip } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';

export interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  showLineNumbers?: boolean;
  startLine?: number;
  maxHeight?: number;
}

export function CodeBlock({
  code,
  language = 'text',
  filename,
  showLineNumbers = true,
  startLine = 1,
  maxHeight = 400,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const { fontSize, fontFamily } = useSettingsStore();

  const lines = code.split('\n');

  const fontFamilyMap = {
    mono: 'JetBrains Mono, monospace',
    sans: 'Inter, sans-serif',
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="group relative mt-3 rounded-xl overflow-hidden border border-black/[0.06] dark:border-white/[0.06] bg-black/5 dark:bg-black/40">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-black/[0.02] dark:bg-white/[0.02] border-b border-black/[0.06] dark:border-white/[0.06]">
        <div className="flex items-center gap-2">
          <FileCode className="w-4 h-4 text-black/40 dark:text-white/40" />
          <span className="text-xs text-black/60 dark:text-white/60 font-mono">
            {filename || language}
          </span>
        </div>
        <GlassTooltip content={copied ? 'Copied!' : 'Copy code'} side="left">
          <GlassButton
            variant="ghost"
            size="icon"
            className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={handleCopy}
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </GlassButton>
        </GlassTooltip>
      </div>

      {/* Code content */}
      <div
        className="overflow-auto"
        style={{ maxHeight }}
      >
        <pre
          className="p-4 font-mono leading-relaxed"
          style={{
            fontSize: `${fontSize}px`,
            fontFamily: fontFamilyMap[fontFamily]
          }}
        >
          <code>
            {lines.map((line, index) => (
              <div key={index} className="flex">
                {showLineNumbers && (
                  <span className="w-10 pr-4 text-right text-black/20 dark:text-white/20 select-none flex-shrink-0">
                    {startLine + index}
                  </span>
                )}
                <span className="text-black/80 dark:text-white/80 whitespace-pre-wrap break-all">
                  {line || ' '}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
