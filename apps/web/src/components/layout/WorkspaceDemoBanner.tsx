import { BadgeCheck, X } from 'lucide-react';
import { useState } from 'react';

export function WorkspaceDemoBanner() {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  return (
    <div className="workspace-demo-banner relative flex h-9 shrink-0 items-center justify-center px-12 text-[13px] leading-none text-white">
      <div className="flex min-w-0 items-center gap-2">
        <BadgeCheck size={16} className="shrink-0" aria-hidden="true" />
        <span className="truncate">You’re exploring Nexora with simulated workspace data.</span>
      </div>
      <button
        type="button"
        aria-label="Dismiss simulated data banner"
        onClick={() => setVisible(false)}
        className="absolute end-3 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-[6px] bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <X size={14} aria-hidden="true" />
      </button>
      <style>{`
        .workspace-demo-banner {
          font-family: var(--font-data);
          background-color: #b77fe8;
          background-image: url('${import.meta.env.BASE_URL}accordee/banner.jpg');
          background-position: 0% 50%;
          background-repeat: no-repeat;
          background-size: 125% 100%;
          animation: workspace-demo-banner-pan 14s ease-in-out infinite alternate;
        }

        @keyframes workspace-demo-banner-pan {
          from { background-position: 0% 50%; }
          to { background-position: 100% 50%; }
        }

        @media (prefers-reduced-motion: reduce) {
          .workspace-demo-banner { animation: none; }
        }
      `}</style>
    </div>
  );
}
