'use client';

import { useEffect, useState } from 'react';

export function HydrationBoundary({ children }: { children: React.ReactNode }) {
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  if (!isHydrated) {
    // Return a loading state that matches SSR
    return (
      <div className="h-screen flex items-center justify-center bg-carbon-bg-primary">
        <div className="text-white/50">Loading...</div>
      </div>
    );
  }

  return <>{children}</>;
}
