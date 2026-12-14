import { useEffect } from 'react';
import {
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { TabId, UserRole } from '../types';

interface NavItem {
  id: TabId;
  label: string;
  icon: typeof Users;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'siswa', label: 'Siswa', icon: Users },
  { id: 'catat', label: 'Catat Iuran', icon: ClipboardCheck },
  { id: 'mingguan', label: 'Rekap Mingguan', icon: CalendarDays },
  { id: 'bulanan', label: 'Rekap Bulanan', icon: BarChart3 },
  { id: 'cashflow', label: 'Cashflow', icon: Wallet },
];

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onOpenSettings: () => void;
  userRole: UserRole;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSwitchAccount: () => void;
  namaKelas: string;
  namaBendahara: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  onOpenSettings,
  userRole,
  theme,
  onToggleTheme,
  onSwitchAccount,
  namaKelas,
  namaBendahara,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const isAdmin = userRole === 'admin';

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <>
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between gap-2 bg-purple-950 dark:bg-slate-950 border-b border-purple-700/60 dark:border-purple-800/80 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectTab('ringkasan');
            if (isMobileDrawer) onCloseMobile();
          }}
          className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-md"
        >
          <span className="block text-lg font-bold tracking-tight text-white leading-tight whitespace-nowrap">
            KasKelas
          </span>
          {(isAdmin || namaKelas.trim()) && (
            <span className="block text-xs font-medium text-amber-300 truncate mt-0.5">
              {isAdmin ? 'Administration' : namaKelas}
            </span>
          )}
        </button>

        {isMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu"
            className="min-w-[40px] min-h-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-purple-200 hover:bg-purple-900/80 dark:hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Primary Navigation */}
      <nav
        aria-label="Navigasi utama"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-purple-300">
          Menu Utama
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                if (isMobileDrawer) onCloseMobile();
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm transition-colors text-left whitespace-nowrap ${
                active
                  ? 'bg-white/15 dark:bg-purple-800/80 text-white font-semibold'
                  : 'text-purple-100 hover:bg-purple-700/60 dark:hover:bg-purple-900/70 hover:text-white font-medium'
              }`}
            >
              <Icon
                className={`w-5 h-5 shrink-0 ${
                  active ? 'text-white' : 'text-purple-300'
                }`}
                strokeWidth={active ? 2.25 : 1.75}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Utility: Role Info, Pengaturan (Admin-only), Tema & Ganti Akun */}
      <div className="px-3 py-3 border-t border-purple-700/70 dark:border-purple-800/80 space-y-1.5 shrink-0">
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              if (isMobileDrawer) onCloseMobile();
              onOpenSettings();
            }}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-purple-100 hover:bg-purple-700/60 dark:hover:bg-purple-900/70 hover:text-white transition-colors text-left whitespace-nowrap"
          >
            <Settings className="w-4 h-4 shrink-0 text-purple-200" />
            <span>Pengaturan</span>
          </button>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
            title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl flex items-center justify-center text-purple-200 hover:bg-purple-700/60 dark:hover:bg-purple-900/70 hover:text-white transition-colors shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isMobileDrawer) onCloseMobile();
              onSwitchAccount();
            }}
            className="flex-1 min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-medium text-purple-100 hover:bg-purple-700/60 dark:hover:bg-purple-900/70 hover:text-white transition-colors text-left whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0 text-purple-200" />
            <span className="truncate">Ganti Akun / Kunci</span>
          </button>
        </div>

        <div className="px-3 pt-1.5 pb-0.5 border-t border-purple-700/50 dark:border-purple-800/70">
          <p className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5 truncate">
            {isAdmin ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{isAdmin ? 'Role: Admin' : 'Role: Operator (Bendahara)'}</span>
          </p>
          {!isAdmin && namaBendahara.trim() && (
            <p className="mt-0.5 text-xs text-purple-200/90 truncate">
              {namaBendahara}
            </p>
          )}
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="no-print hidden md:flex md:flex-col md:w-60 lg:w-64 shrink-0 sticky top-0 h-screen bg-purple-800 dark:bg-purple-950 text-white border-r border-purple-700/70 dark:border-purple-900">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-purple-800 dark:bg-purple-950 text-white border-r border-purple-700/70 dark:border-purple-900 flex flex-col shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}

interface MobileMenuBarProps {
  activeTab: TabId;
  onOpenMenu: () => void;
  onGoHome: () => void;
}

export function MobileMenuBar({
  activeTab,
  onOpenMenu,
  onGoHome,
}: MobileMenuBarProps) {
  const activeLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? 'KasKelas';

  return (
    <div className="no-print md:hidden sticky top-0 z-30 h-14 bg-purple-800 dark:bg-purple-950 text-white border-b border-purple-700/70 dark:border-purple-900 px-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Buka menu navigasi"
          className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl text-white hover:bg-purple-700/60 dark:hover:bg-purple-900/70 transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onGoHome}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300 rounded-md"
        >
          KasKelas
        </button>
      </div>
      <span className="text-xs font-medium text-purple-200 truncate">
        {activeLabel}
      </span>
    </div>
  );
}
