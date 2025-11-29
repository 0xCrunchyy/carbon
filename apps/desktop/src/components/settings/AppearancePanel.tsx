'use client';

import { Sun, Moon, Monitor } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassDropdown } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';

type Theme = 'dark' | 'light' | 'system';

const fontSizes = [12, 13, 14, 15, 16];
const fontFamilies = [
  { value: 'mono', label: 'JetBrains Mono', preview: 'font-mono' },
  { value: 'fira', label: 'Fira Code', preview: 'font-mono' },
  { value: 'sf', label: 'SF Mono', preview: 'font-mono' },
];

export function AppearancePanel() {
  const { theme, fontSize, fontFamily, setTheme, updateSettings } = useSettingsStore();

  const handleFontSizeChange = (size: number) => {
    updateSettings({ fontSize: size });
  };

  const handleFontFamilyChange = (family: 'mono' | 'sans') => {
    updateSettings({ fontFamily: family });
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-medium text-gray-900 dark:text-white/90 mb-1">Appearance</h3>
        <p className="text-sm text-gray-600 dark:text-white/50 mb-4">
          Customize how Carbon looks.
        </p>
      </div>

      {/* Theme */}
      <div>
        <h4 className="text-sm font-medium text-gray-900 dark:text-white/90 mb-3">Theme</h4>
        <div className="flex items-center gap-2">
          <ThemeOption
            theme="dark"
            icon={Moon}
            label="Dark"
            selected={theme === 'dark'}
            onClick={() => setTheme('dark')}
          />
          <ThemeOption
            theme="light"
            icon={Sun}
            label="Light"
            selected={theme === 'light'}
            onClick={() => setTheme('light')}
          />
          <ThemeOption
            theme="system"
            icon={Monitor}
            label="System"
            selected={theme === 'system'}
            onClick={() => setTheme('system')}
          />
        </div>
      </div>

      {/* Font size */}
      <div className="pt-4 border-t border-gray-200 dark:border-white/[0.06]">
        <h4 className="text-sm font-medium text-gray-900 dark:text-white/90 mb-3">Editor Font Size</h4>
        <div className="flex items-center gap-2">
          {fontSizes.map((size) => (
            <button
              key={size}
              onClick={() => handleFontSizeChange(size)}
              className={cn(
                'w-10 h-10 rounded-lg border text-sm font-mono transition-colors',
                fontSize === size
                  ? 'bg-blue-500/20 border-blue-500/30 text-blue-600 dark:text-blue-400'
                  : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/[0.08] text-gray-700 dark:text-white/60 hover:bg-gray-100 dark:hover:bg-white/[0.05]'
              )}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      {/* Font family */}
      <div className="pt-4 border-t border-gray-200 dark:border-white/[0.06]">
        <h4 className="text-sm font-medium text-gray-900 dark:text-white/90 mb-3">Code Font</h4>
        <GlassDropdown
          options={fontFamilies.map((f) => ({
            value: f.value,
            label: f.label,
          }))}
          value={fontFamily}
          onChange={(value) => handleFontFamilyChange(value as 'mono' | 'sans')}
        />

        {/* Preview */}
        <div className="mt-4 p-4 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-white/[0.06]">
          <pre
            className="text-gray-800 dark:text-white/80"
            style={{ fontSize: `${fontSize}px`, fontFamily: 'JetBrains Mono, monospace' }}
          >
{`function greet(name: string) {
  console.log(\`Hello, \${name}!\`);
}

greet("Carbon");`}
          </pre>
        </div>
      </div>

      {/* Accent color preview (future feature) */}
      <div className="pt-4 border-t border-gray-200 dark:border-white/[0.06] opacity-50">
        <h4 className="text-sm font-medium text-gray-900 dark:text-white/90 mb-3">Accent Color (Coming Soon)</h4>
        <div className="flex items-center gap-2">
          {['#3b82f6', '#0ea5e9', '#06b6d4', '#10b981', '#f59e0b'].map((color) => (
            <button
              key={color}
              disabled
              className="w-8 h-8 rounded-full border-2 border-transparent"
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function ThemeOption({
  theme,
  icon: Icon,
  label,
  selected,
  onClick,
}: {
  theme: Theme;
  icon: typeof Moon;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex-1 flex flex-col items-center gap-2 p-4 rounded-xl border transition-colors',
        selected
          ? 'bg-blue-500/20 border-blue-500/30'
          : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/[0.08] hover:bg-gray-100 dark:hover:bg-white/[0.05]'
      )}
    >
      <Icon
        className={cn('w-5 h-5', selected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-white/50')}
      />
      <span
        className={cn('text-xs', selected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-700 dark:text-white/60')}
      >
        {label}
      </span>
    </button>
  );
}
