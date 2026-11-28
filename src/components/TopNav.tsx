import { ScreenId } from '../domain/types.ts';
import { PriviScanLogo } from './PriviScanLogo.tsx';

interface TopNavProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onStartScan: () => void;
}

export function TopNav({ activeScreen, onNavigate, onStartScan }: TopNavProps) {
  const navItems: Array<{ id: ScreenId; label: string }> = [
    { id: 'home', label: 'Dashboard' },
    { id: 'select', label: 'Select Content' },
    { id: 'history', label: 'History' },
    { id: 'settings', label: 'Settings' },
  ];

  const isNavActive = (id: ScreenId) => {
    if (id === 'select') {
      return ['select', 'scanning', 'report', 'protect', 'review'].includes(activeScreen);
    }
    return activeScreen === id;
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#0B162C] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 rounded-md"
        >
          <PriviScanLogo size={28} />
          <span>PriviScan</span>
        </button>

        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-600 ${
                  active
                    ? 'text-[#0B162C] border-cyan-600'
                    : 'text-slate-600 border-transparent hover:text-[#0B162C] hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onStartScan}
            className="min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-[#0B162C] hover:bg-[#132445] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600"
          >
            Start Privacy Scan
          </button>
        </div>
      </div>
    </header>
  );
}
