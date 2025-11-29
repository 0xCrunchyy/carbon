'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Check,
  Folder,
  Brain,
  Shield,
  Zap,
  Users,
  Code,
  Terminal,
  Key,
  FolderOpen,
  ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton, GlassPanel, GlassInput } from '@/components/ui';
import {
  useOnboardingStore,
  getNextStep,
  getPreviousStep,
  getStepIndex,
  getTotalSteps,
  type OnboardingStep,
} from '@/stores/onboardingStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useProjectStore } from '@/stores/projectStore';
import { smoothTransition, staggerContainer, staggerItem } from '@/lib/animations';

interface OnboardingProps {
  onComplete: () => void;
}

export function Onboarding({ onComplete }: OnboardingProps) {
  const {
    currentStep,
    setCurrentStep,
    userName,
    setUserName,
    selectedFeatures,
    toggleFeature,
    completeOnboarding,
  } = useOnboardingStore();

  const handleNext = () => {
    const next = getNextStep(currentStep);
    if (next === 'complete') {
      completeOnboarding();
      onComplete();
    } else if (next) {
      setCurrentStep(next);
    }
  };

  const handlePrevious = () => {
    const prev = getPreviousStep(currentStep);
    if (prev) {
      setCurrentStep(prev);
    }
  };

  const handleSkip = () => {
    completeOnboarding();
    onComplete();
  };

  const stepIndex = getStepIndex(currentStep);
  const totalSteps = getTotalSteps();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden">
      {/* Drag region for window movement */}
      <div
        data-tauri-drag-region
        className="absolute top-0 left-0 right-0 h-12 z-50"
      />

      {/* Animated background */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#0a0a0f] via-[#0f0f18] to-[#0a0a0f]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.15),transparent_50%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(14,165,233,0.1),transparent_50%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(99,102,241,0.1),transparent_50%)]" />

        {/* Floating particles */}
        <div className="absolute inset-0 overflow-hidden">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 bg-blue-500/30 rounded-full"
              initial={{
                x: Math.random() * (typeof window !== 'undefined' ? window.innerWidth : 1000),
                y: Math.random() * (typeof window !== 'undefined' ? window.innerHeight : 800),
              }}
              animate={{
                y: [null, Math.random() * -200 - 100],
                opacity: [0, 1, 0],
              }}
              transition={{
                duration: Math.random() * 5 + 5,
                repeat: Infinity,
                delay: Math.random() * 5,
              }}
            />
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 w-full max-w-2xl mx-auto px-6">
        {/* Progress indicator */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {[...Array(totalSteps)].map((_, i) => (
            <motion.div
              key={i}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                i < stepIndex
                  ? 'w-8 bg-blue-500'
                  : i === stepIndex
                  ? 'w-8 bg-blue-500'
                  : 'w-3 bg-white/20'
              )}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i * 0.05 }}
            />
          ))}
        </div>

        {/* Step content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={smoothTransition}
          >
            {currentStep === 'welcome' && (
              <WelcomeStep
                userName={userName}
                onUserNameChange={setUserName}
                onNext={handleNext}
                onSkip={handleSkip}
              />
            )}
            {currentStep === 'features' && (
              <FeaturesStep
                userName={userName}
                selectedFeatures={selectedFeatures}
                onToggleFeature={toggleFeature}
                onNext={handleNext}
                onPrevious={handlePrevious}
              />
            )}
            {currentStep === 'project' && (
              <ProjectStep
                onNext={handleNext}
                onPrevious={handlePrevious}
              />
            )}
            {currentStep === 'api-keys' && (
              <ApiKeysStep
                onNext={handleNext}
                onPrevious={handlePrevious}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

// Welcome Step
interface WelcomeStepProps {
  userName: string;
  onUserNameChange: (name: string) => void;
  onNext: () => void;
  onSkip: () => void;
}

function WelcomeStep({ userName, onUserNameChange, onNext, onSkip }: WelcomeStepProps) {
  return (
    <div className="text-center">
      {/* Logo */}
      <motion.div
        className="mb-8 inline-flex"
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 15 }}
      >
        <div className="relative">
          <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-blue-500 to-sky-500 flex items-center justify-center shadow-glow-intense">
            <Sparkles className="w-12 h-12 text-white" />
          </div>
          <motion.div
            className="absolute -inset-4 rounded-[32px] border border-blue-500/30"
            animate={{ scale: [1, 1.1, 1], opacity: [0.5, 0, 0.5] }}
            transition={{ duration: 2, repeat: Infinity }}
          />
        </div>
      </motion.div>

      {/* Title */}
      <motion.h1
        className="text-4xl font-bold mb-3 bg-gradient-to-r from-white via-blue-100 to-white bg-clip-text text-transparent"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        Welcome to Carbon
      </motion.h1>

      <motion.p
        className="text-lg text-white/60 mb-8 max-w-md mx-auto"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        Your privacy-first AI coding assistant. Let&apos;s get you set up in just a few steps.
      </motion.p>

      {/* Name input */}
      <motion.div
        className="max-w-sm mx-auto mb-8"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <GlassInput
          placeholder="What should we call you?"
          value={userName}
          onChange={(e) => onUserNameChange(e.target.value)}
          className="text-center"
        />
      </motion.div>

      {/* Buttons */}
      <motion.div
        className="flex items-center justify-center gap-4"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <GlassButton variant="ghost" onClick={onSkip}>
          Skip setup
        </GlassButton>
        <GlassButton variant="primary" glow onClick={onNext}>
          Get Started
          <ArrowRight className="w-4 h-4 ml-1" />
        </GlassButton>
      </motion.div>
    </div>
  );
}

// Features Step
interface FeaturesStepProps {
  userName: string;
  selectedFeatures: string[];
  onToggleFeature: (feature: string) => void;
  onNext: () => void;
  onPrevious: () => void;
}

const features = [
  {
    id: 'agent',
    icon: Brain,
    title: 'Agentic Execution',
    description: 'Autonomous task handling with tool orchestration',
  },
  {
    id: 'privacy',
    icon: Shield,
    title: 'Privacy First',
    description: 'Local storage, encryption, and air-gapped mode',
  },
  {
    id: 'multimodel',
    icon: Zap,
    title: 'Multi-Model',
    description: 'Claude, GPT, Gemini, Ollama, and more',
  },
  {
    id: 'collab',
    icon: Users,
    title: 'Multiplayer',
    description: 'Real-time pair programming with AI',
  },
  {
    id: 'code',
    icon: Code,
    title: 'Code Actions',
    description: 'Read, write, and diff files intelligently',
  },
  {
    id: 'terminal',
    icon: Terminal,
    title: 'Terminal',
    description: 'Run commands directly from the chat',
  },
];

function FeaturesStep({ userName, selectedFeatures, onToggleFeature, onNext, onPrevious }: FeaturesStepProps) {
  return (
    <div>
      <div className="text-center mb-8">
        <motion.h2
          className="text-3xl font-bold mb-3 text-white"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {userName ? `Great to meet you, ${userName}!` : 'Powerful Features'}
        </motion.h2>
        <motion.p
          className="text-white/60 max-w-md mx-auto"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          Carbon comes packed with everything you need for AI-assisted development.
          Select the features you&apos;re most interested in exploring.
        </motion.p>
      </div>

      <motion.div
        className="grid grid-cols-2 gap-3 mb-8"
        variants={staggerContainer}
        initial="initial"
        animate="animate"
      >
        {features.map((feature) => (
          <motion.div key={feature.id} variants={staggerItem}>
            <FeatureCard
              icon={feature.icon}
              title={feature.title}
              description={feature.description}
              selected={selectedFeatures.includes(feature.id)}
              onClick={() => onToggleFeature(feature.id)}
            />
          </motion.div>
        ))}
      </motion.div>

      <div className="flex items-center justify-between">
        <GlassButton variant="ghost" onClick={onPrevious}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back
        </GlassButton>
        <GlassButton variant="primary" glow onClick={onNext}>
          Continue
          <ArrowRight className="w-4 h-4 ml-1" />
        </GlassButton>
      </div>
    </div>
  );
}

interface FeatureCardProps {
  icon: typeof Brain;
  title: string;
  description: string;
  selected: boolean;
  onClick: () => void;
}

function FeatureCard({ icon: Icon, title, description, selected, onClick }: FeatureCardProps) {
  return (
    <motion.button
      className={cn(
        'w-full p-4 rounded-xl text-left transition-all duration-200',
        'border backdrop-blur-sm',
        selected
          ? 'bg-blue-500/15 border-blue-500/40 shadow-glow'
          : 'bg-white/[0.03] border-white/[0.08] hover:bg-white/[0.06] hover:border-white/[0.12]'
      )}
      onClick={onClick}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0',
            selected ? 'bg-blue-500/20' : 'bg-white/[0.05]'
          )}
        >
          <Icon className={cn('w-5 h-5', selected ? 'text-blue-400' : 'text-white/60')} />
        </div>
        <div className="flex-1 min-w-0">
          <p className={cn('text-sm font-medium', selected ? 'text-blue-300' : 'text-white/90')}>
            {title}
          </p>
          <p className="text-xs text-white/50 mt-0.5 line-clamp-2">{description}</p>
        </div>
        {selected && (
          <Check className="w-4 h-4 text-blue-400 flex-shrink-0" />
        )}
      </div>
    </motion.button>
  );
}

// Project Step
interface ProjectStepProps {
  onNext: () => void;
  onPrevious: () => void;
}

function ProjectStep({ onNext, onPrevious }: ProjectStepProps) {
  const { addProject } = useProjectStore();
  const [projectPath, setProjectPath] = useState('');

  const handleSelectFolder = async () => {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        directory: true,
        multiple: false,
        title: 'Select Project Folder',
      });
      if (selected && typeof selected === 'string') {
        setProjectPath(selected);
        const name = selected.split('/').pop() || 'My Project';
        addProject(name, selected);
      }
    } catch (error) {
      // Non-Tauri environment - silently fail
    }
  };

  return (
    <div>
      <div className="text-center mb-8">
        <motion.div
          className="w-16 h-16 rounded-2xl bg-gradient-to-br from-green-500/20 to-emerald-500/20 border border-green-500/30 flex items-center justify-center mx-auto mb-6"
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          <Folder className="w-8 h-8 text-green-400" />
        </motion.div>

        <motion.h2
          className="text-3xl font-bold mb-3 text-white"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          Open a Project
        </motion.h2>
        <motion.p
          className="text-white/60 max-w-md mx-auto"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          Point Carbon to your codebase to enable file operations, context awareness, and intelligent assistance.
        </motion.p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <GlassPanel className="p-6 mb-6" hover={false}>
          {projectPath ? (
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-green-500/20 flex items-center justify-center">
                <FolderOpen className="w-6 h-6 text-green-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white/90 truncate">
                  {projectPath.split('/').pop()}
                </p>
                <p className="text-xs text-white/50 truncate">{projectPath}</p>
              </div>
              <GlassButton variant="ghost" size="sm" onClick={handleSelectFolder}>
                Change
              </GlassButton>
            </div>
          ) : (
            <button
              onClick={handleSelectFolder}
              className="w-full py-8 border-2 border-dashed border-white/20 rounded-xl hover:border-blue-500/40 hover:bg-blue-500/5 transition-all duration-200 group"
            >
              <FolderOpen className="w-10 h-10 text-white/40 group-hover:text-blue-400 mx-auto mb-3 transition-colors" />
              <p className="text-sm font-medium text-white/70 group-hover:text-white/90 transition-colors">
                Click to select a folder
              </p>
              <p className="text-xs text-white/40 mt-1">
                Or drag and drop a folder here
              </p>
            </button>
          )}
        </GlassPanel>

        <p className="text-xs text-white/40 text-center mb-8">
          You can always add or change projects later from the sidebar.
        </p>
      </motion.div>

      <div className="flex items-center justify-between">
        <GlassButton variant="ghost" onClick={onPrevious}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back
        </GlassButton>
        <GlassButton variant="primary" glow onClick={onNext}>
          {projectPath ? 'Continue' : 'Skip for now'}
          <ArrowRight className="w-4 h-4 ml-1" />
        </GlassButton>
      </div>
    </div>
  );
}

// API Keys Step
interface ApiKeysStepProps {
  onNext: () => void;
  onPrevious: () => void;
}

const providers = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude models',
    placeholder: 'sk-ant-...',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT models',
    placeholder: 'sk-...',
  },
  {
    id: 'google',
    name: 'Google',
    description: 'Gemini models',
    placeholder: 'AIza...',
  },
];

function ApiKeysStep({ onNext, onPrevious }: ApiKeysStepProps) {
  const { setProvider } = useSettingsStore();
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({});
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});

  const handleKeyChange = (provider: string, value: string) => {
    setApiKeys((prev) => ({ ...prev, [provider]: value }));
    if (value) {
      setProvider(provider as 'anthropic' | 'openai' | 'google', { isActive: true });
    }
  };

  const hasAnyKey = Object.values(apiKeys).some((key) => key.length > 0);

  return (
    <div>
      <div className="text-center mb-8">
        <motion.div
          className="w-16 h-16 rounded-2xl bg-gradient-to-br from-yellow-500/20 to-orange-500/20 border border-yellow-500/30 flex items-center justify-center mx-auto mb-6"
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          <Key className="w-8 h-8 text-yellow-400" />
        </motion.div>

        <motion.h2
          className="text-3xl font-bold mb-3 text-white"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          Connect AI Providers
        </motion.h2>
        <motion.p
          className="text-white/60 max-w-md mx-auto"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          Add your API keys to start using AI models. Your keys are stored securely on your device.
        </motion.p>
      </div>

      <motion.div
        className="space-y-3 mb-8"
        variants={staggerContainer}
        initial="initial"
        animate="animate"
      >
        {providers.map((provider) => (
          <motion.div key={provider.id} variants={staggerItem}>
            <GlassPanel className="p-4" hover={false}>
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-white/[0.05] flex items-center justify-center flex-shrink-0">
                  <span className="text-lg font-bold text-white/60">
                    {provider.name.charAt(0)}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-sm font-medium text-white/90">{provider.name}</p>
                    <span className="text-xs text-white/40">{provider.description}</span>
                  </div>
                  <div className="relative">
                    <input
                      type={showKeys[provider.id] ? 'text' : 'password'}
                      placeholder={provider.placeholder}
                      value={apiKeys[provider.id] || ''}
                      onChange={(e) => handleKeyChange(provider.id, e.target.value)}
                      className={cn(
                        'w-full h-9 px-3 pr-16',
                        'bg-black/20 rounded-lg',
                        'border border-white/[0.08]',
                        'text-sm text-white/90 placeholder:text-white/30',
                        'focus:outline-none focus:border-blue-500/50',
                        'transition-colors'
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeys((prev) => ({ ...prev, [provider.id]: !prev[provider.id] }))}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-white/40 hover:text-white/70 transition-colors"
                    >
                      {showKeys[provider.id] ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
                {apiKeys[provider.id] && (
                  <Check className="w-5 h-5 text-green-400 flex-shrink-0" />
                )}
              </div>
            </GlassPanel>
          </motion.div>
        ))}
      </motion.div>

      <motion.div
        className="flex items-center gap-2 justify-center text-xs text-white/40 mb-8"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
      >
        <Shield className="w-3.5 h-3.5" />
        <span>Keys are encrypted and stored locally. Never sent to our servers.</span>
      </motion.div>

      <div className="flex items-center justify-between">
        <GlassButton variant="ghost" onClick={onPrevious}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back
        </GlassButton>
        <GlassButton variant="primary" glow onClick={onNext}>
          {hasAnyKey ? 'Finish Setup' : 'Skip for now'}
          <ChevronRight className="w-4 h-4 ml-1" />
        </GlassButton>
      </div>
    </div>
  );
}

export default Onboarding;
