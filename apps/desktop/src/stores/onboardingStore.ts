import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type OnboardingStep = 'welcome' | 'features' | 'project' | 'api-keys' | 'complete';

interface OnboardingState {
  // Whether onboarding has been completed
  hasCompletedOnboarding: boolean;

  // Current step in the onboarding flow
  currentStep: OnboardingStep;

  // User selections during onboarding
  userName: string;
  selectedFeatures: string[];

  // Actions
  setCurrentStep: (step: OnboardingStep) => void;
  setUserName: (name: string) => void;
  toggleFeature: (feature: string) => void;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
}

const steps: OnboardingStep[] = ['welcome', 'features', 'project', 'api-keys', 'complete'];

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set, get) => ({
      hasCompletedOnboarding: false,
      currentStep: 'welcome',
      userName: '',
      selectedFeatures: [],

      setCurrentStep: (step) => {
        set({ currentStep: step });
      },

      setUserName: (name) => {
        set({ userName: name });
      },

      toggleFeature: (feature) => {
        const { selectedFeatures } = get();
        if (selectedFeatures.includes(feature)) {
          set({ selectedFeatures: selectedFeatures.filter((f) => f !== feature) });
        } else {
          set({ selectedFeatures: [...selectedFeatures, feature] });
        }
      },

      completeOnboarding: () => {
        set({ hasCompletedOnboarding: true, currentStep: 'complete' });
      },

      resetOnboarding: () => {
        set({
          hasCompletedOnboarding: false,
          currentStep: 'welcome',
          userName: '',
          selectedFeatures: [],
        });
      },
    }),
    {
      name: 'carbon-onboarding',
      partialize: (state) => ({
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        userName: state.userName,
        selectedFeatures: state.selectedFeatures,
      }),
    }
  )
);

export function getNextStep(current: OnboardingStep): OnboardingStep | null {
  const currentIndex = steps.indexOf(current);
  if (currentIndex < steps.length - 1) {
    return steps[currentIndex + 1];
  }
  return null;
}

export function getPreviousStep(current: OnboardingStep): OnboardingStep | null {
  const currentIndex = steps.indexOf(current);
  if (currentIndex > 0) {
    return steps[currentIndex - 1];
  }
  return null;
}

export function getStepIndex(step: OnboardingStep): number {
  return steps.indexOf(step);
}

export function getTotalSteps(): number {
  return steps.length - 1; // Exclude 'complete' from count
}
