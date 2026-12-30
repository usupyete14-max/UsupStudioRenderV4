import { Eye, FileText, FolderKanban, Sparkles } from 'lucide-react';
import type { MobileNavTab } from '../utils/projectStorage';

interface MobileBottomNavProps {
  activeTab: MobileNavTab;
  onSelectTab: (tab: MobileNavTab) => void;
}

const TABS: readonly { id: MobileNavTab; label: string; Icon: typeof Sparkles }[] = [
  { id: 'prompt', label: 'Prompt', Icon: Sparkles },
  { id: 'naskah', label: 'Naskah', Icon: FileText },
  { id: 'pratinjau', label: 'Pratinjau', Icon: Eye },
  { id: 'proyek', label: 'Proyek', Icon: FolderKanban },
];

export function MobileBottomNav({ activeTab, onSelectTab }: MobileBottomNavProps) {
  return (
    <nav
      data-testid="mobile-bottom-nav"
      aria-label="Navigasi Mode HP"
      className="fixed bottom-0 inset-x-0 z-40 bg-[#111315]/95 backdrop-blur border-t border-[#262b31] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4 max-w-lg mx-auto">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`mobile-tab-${id}`}
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[56px] flex flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#ffd23f]'
                  : 'text-[#9aa3ad] hover:text-[#e5e7eb]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="leading-none truncate">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
