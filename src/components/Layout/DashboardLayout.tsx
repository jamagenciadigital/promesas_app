import React, { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Building2, ChevronLeft, X, Shield } from 'lucide-react';
import { Button } from '../ui/Button';
import { backend } from '../../lib/backendClient';
import { ClubTheme } from '../../types';

const DEFAULT_THEME_COLORS = {
  '--club-primary-color': '#daff01',
  '--club-sidebar-bg': '#1a1a1a',
  '--club-sidebar-text': 'rgba(255, 255, 255, 0.8)',
  '--club-sidebar-hover-bg': 'rgba(255, 255, 255, 0.1)',
  '--club-sidebar-active-bg': '#daff01',
  '--club-sidebar-active-text': '#111827',
  '--club-button-bg': '#182332',
  '--club-button-text': '#ffffff',
  '--club-button-hover': '#202f43',
  '--club-login-bg': '#000000',
};

function applyTheme(theme: ClubTheme) {
  const root = document.documentElement;
  root.style.setProperty('--club-primary-color', theme.primary_color || DEFAULT_THEME_COLORS['--club-primary-color']);
  root.style.setProperty('--club-sidebar-bg', theme.sidebar_bg || DEFAULT_THEME_COLORS['--club-sidebar-bg']);
  root.style.setProperty('--club-sidebar-text', theme.sidebar_text || DEFAULT_THEME_COLORS['--club-sidebar-text']);
  root.style.setProperty('--club-sidebar-hover-bg', theme.sidebar_hover_bg || DEFAULT_THEME_COLORS['--club-sidebar-hover-bg']);
  root.style.setProperty('--club-sidebar-active-bg', theme.sidebar_active_bg || DEFAULT_THEME_COLORS['--club-sidebar-active-bg']);
  root.style.setProperty('--club-sidebar-active-text', theme.sidebar_active_text || DEFAULT_THEME_COLORS['--club-sidebar-active-text']);
  root.style.setProperty('--club-button-bg', theme.button_bg || DEFAULT_THEME_COLORS['--club-button-bg']);
  root.style.setProperty('--club-button-text', theme.button_text || DEFAULT_THEME_COLORS['--club-button-text']);
  root.style.setProperty('--club-button-hover', theme.button_hover || DEFAULT_THEME_COLORS['--club-button-hover']);
  root.style.setProperty('--club-login-bg', theme.login_bg || DEFAULT_THEME_COLORS['--club-login-bg']);
}

function resetTheme() {
  const root = document.documentElement;
  Object.entries(DEFAULT_THEME_COLORS).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { profile, activeClubId, setActiveClubId, isViewOnly, setIsViewOnly } = useAuth();
  const navigate = useNavigate();

  const clubId = activeClubId || profile?.club_id;

  useEffect(() => {
    async function loadTheme() {
      try {
        let base: ClubTheme = {};

        if (clubId) {
          const { data } = await backend
            .from('clubes')
            .select('theme')
            .eq('id', clubId)
            .single();
          if (data?.theme && typeof data.theme === 'object') {
            base = data.theme as ClubTheme;
          }
        } else {
          const { data } = await backend
            .from('configuracion_sistema')
            .select('theme')
            .limit(1)
            .single();
          if (data?.theme && typeof data.theme === 'object') {
            base = data.theme as ClubTheme;
          }
        }

        // Per-user theme overrides everything
        if (profile?.id) {
          const { data: per } = await backend
            .from('perfiles')
            .select('theme')
            .eq('id', profile.id)
            .single();
          const userTheme = per?.theme as ClubTheme | undefined;
          if (userTheme && Object.keys(userTheme).length > 0) {
            applyTheme({ ...base, ...userTheme });
          } else {
            applyTheme(base);
          }
        } else {
          applyTheme(base);
        }
      } catch {
        resetTheme();
      }
    }

    loadTheme();

    const handleThemeUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<ClubTheme>;
      if (customEvent.detail) {
        applyTheme(customEvent.detail);
      }
    };

    const handleSystemThemeUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<ClubTheme>;
      if (customEvent.detail) {
        applyTheme(customEvent.detail);
      }
    };

    window.addEventListener('club-theme-updated', handleThemeUpdate);
    window.addEventListener('system-theme-updated', handleSystemThemeUpdate);
    return () => {
      window.removeEventListener('club-theme-updated', handleThemeUpdate);
      window.removeEventListener('system-theme-updated', handleSystemThemeUpdate);
    };
  }, [clubId, profile?.id]);

  const showViewOnlyBanner = isViewOnly && profile?.rol === 'superadmin';

  const stopImpersonation = () => {
    setActiveClubId(null);
    setIsViewOnly(false);
    navigate('/superadmin/clubes');
  };

  return (
    <div className="flex h-screen bg-[#f8f9fb] dark:bg-[#0f1014] text-gray-900 dark:text-white overflow-hidden transition-colors duration-300">
      {/* Sidebar for Desktop */}
      <div className="hidden md:flex">
        <Sidebar />
      </div>

      {/* Sidebar for Mobile */}
      <Sidebar 
        isMobileOpen={isMobileMenuOpen} 
        onClose={() => setIsMobileMenuOpen(false)} 
        isMobile 
      />
      
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden relative">
        {showViewOnlyBanner && (
          <div className="bg-red-600 text-white px-4 py-2 flex items-center justify-between border-b border-red-500 animate-in slide-in-from-top duration-500 relative z-[40] shadow-lg">
             <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center text-white">
                   <Shield size={16} className="animate-pulse" />
                </div>
                <div>
                   <p className="text-[10px] font-black uppercase tracking-widest text-white">Modo Lectura / Solo Consulta</p>
                   <p className="text-xs font-medium text-white/80">Estás visualizando este club como Super Administrador. Las modificaciones están deshabilitadas.</p>
                </div>
             </div>
             <Button 
                onClick={stopImpersonation}
                className="bg-white text-red-600 hover:bg-gray-100 border-none h-8 px-4 rounded-full text-[10px] font-black uppercase italic tracking-widest gap-2"
             >
                <ChevronLeft size={14} /> Salir del Panel
             </Button>
          </div>
        )}
        <Header onMenuClick={() => setIsMobileMenuOpen(true)} isMobileMenuOpen={isMobileMenuOpen} />
        
        {/* Backdrop for mobile menu */}
        {isMobileMenuOpen && (
          <div 
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-30 md:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 scroll-smooth">
          <div className="max-w-7xl mx-auto animate-fade-in">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

