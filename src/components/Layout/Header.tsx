import React, { useState, useRef, useEffect } from 'react';
import { Bell, ChevronDown, LogOut, Menu, Monitor, Moon, Settings2, Shield, Sun, Globe, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ThemeMode, useTheme } from '../../context/ThemeContext';
import { Link } from 'react-router-dom';
import NotificationPopover from '../Notifications/NotificationPopover';

interface HeaderProps {
  onMenuClick?: () => void;
  isMobileMenuOpen?: boolean;
}

export default function Header({ onMenuClick, isMobileMenuOpen = false }: HeaderProps) {
  const { profile, user, signOut } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const { themeMode, resolvedTheme, setThemeMode } = useTheme();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const [isMobileActionsOpen, setIsMobileActionsOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState<'language' | 'theme' | 'notifications' | 'account' | null>('language');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const langRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
      if (langRef.current && !langRef.current.contains(event.target as Node)) {
        setIsLangOpen(false);
      }
      if (themeRef.current && !themeRef.current.contains(event.target as Node)) {
        setIsThemeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const languages = [
    { code: 'es', name: 'Español', flag: '🇪🇸' },
    { code: 'en', name: 'English', flag: '🇺🇸' },
    { code: 'fr', name: 'Français', flag: '🇫🇷' },
  ];

  const currentLang = languages.find(l => l.code === language) || languages[0];
  const themeOptions: { mode: ThemeMode; label: string; description: string; icon: React.ElementType }[] = [
    { mode: 'system', label: 'Sistema', description: 'Usar preferencia del equipo', icon: Monitor },
    { mode: 'light', label: 'Claro', description: 'Forzar tema claro', icon: Sun },
    { mode: 'dark', label: 'Oscuro', description: 'Forzar tema oscuro', icon: Moon },
  ];
  const CurrentThemeIcon = themeMode === 'dark' ? Moon : themeMode === 'light' ? Sun : Monitor;

  const getInitial = () => {
    if (profile?.nombre) return profile.nombre.charAt(0).toUpperCase();
    if (profile?.email) return profile.email.charAt(0).toUpperCase();
    if (user?.email) return user.email.charAt(0).toUpperCase();
    return 'U';
  };

  const getDisplayName = () => {
    if (profile?.nombre) return profile.nombre;
    const emailStr = profile?.email || user?.email || 'Usuario';
    return emailStr.split('@')[0];
  };

  const formatRole = (role?: string) => {
    if (!role) return 'Usuario';
    return role.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const getDirectImageUrl = (url: string) => {
    if (!url) return '';
    const trimmed = url.trim();
    if (trimmed.includes('drive.google.com')) {
      const id = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] || trimmed.match(/id=([a-zA-Z0-9_-]+)/)?.[1];
      if (id) return `https://drive.google.com/thumbnail?id=${id}&sz=w1000`;
    }
    if (trimmed.includes('dropbox.com')) {
      return trimmed.replace('www.dropbox.com', 'dl.dropboxusercontent.com').replace(/\?dl=\d/, '');
    }
    return trimmed;
  };

  const toggleMobileSection = (section: typeof mobileSection) => {
    setMobileSection(current => current === section ? null : section);
  };

  return (
    <header className="h-16 bg-white dark:bg-[#16171b] border-b border-gray-100 dark:border-white/5 flex items-center justify-between px-6 sticky top-0 z-30 transition-colors duration-300 relative">
      <div className="flex items-center flex-1">
        <button 
          onClick={onMenuClick}
          className="text-gray-400 hover:text-[#182332] dark:hover:text-white md:hidden transition-colors"
        >
          <Menu className="h-6 w-6" />
        </button>
        <div className="absolute left-1/2 -translate-x-1/2 md:static md:left-auto md:translate-x-0 md:flex-1 flex items-center justify-center md:justify-start gap-3 pointer-events-none md:pointer-events-auto">
          <img
               src="/assets/LogoVertical.png"
               alt="Fichaje"
               className={`h-11 object-contain md:hidden transition-opacity ${isMobileMenuOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
               onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          <img src="/assets/LogoHorizontal.png" alt="Fichaje" className="h-7 object-contain hidden md:block"
               onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        </div>
      </div>

      <div className="hidden md:flex items-center gap-1.5">
        {/* Language Selector */}
        <div className="relative" ref={langRef}>
          <button 
            onClick={() => setIsLangOpen(!isLangOpen)}
            className="flex items-center gap-2 p-2 text-gray-400 hover:text-[#182332] dark:hover:text-white transition-all rounded-xl hover:bg-gray-50 dark:hover:bg-white/5 px-3 h-10"
            title={t('header.lang')}
          >
            <Globe className="h-4 w-4" />
            <span className="text-[11px] font-semibold uppercase tracking-wide hidden sm:block">{currentLang.code}</span>
          </button>

          {isLangOpen && (
            <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-[#1e1f24] border border-gray-100 dark:border-white/5 rounded-2xl shadow-xl py-2 z-[9999] overflow-hidden">
              <p className="px-4 py-2 text-[10px] font-semibold text-gray-400 uppercase tracking-widest border-b border-gray-50 dark:border-white/5 mb-1">
                Language / Idioma
              </p>
              <button
                onClick={() => { setLanguage('es'); setIsLangOpen(false); }}
                className={`w-full text-left px-4 py-3 text-sm transition-colors ${language === 'es' ? 'bg-[#182332] text-white font-semibold' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5'}`}
              >
                ES - Español
              </button>
              <button
                onClick={() => { setLanguage('en'); setIsLangOpen(false); }}
                className={`w-full text-left px-4 py-3 text-sm transition-colors ${language === 'en' ? 'bg-[#182332] text-white font-semibold' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5'}`}
              >
                EN - English
              </button>
              <button
                onClick={() => { setLanguage('fr'); setIsLangOpen(false); }}
                className={`w-full text-left px-4 py-3 text-sm transition-colors ${language === 'fr' ? 'bg-[#182332] text-white font-semibold' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5'}`}
              >
                FR - Français
              </button>
            </div>
          )}
        </div>

        {/* Theme Selector */}
        <div className="relative" ref={themeRef}>
          <button
            onClick={() => setIsThemeOpen(!isThemeOpen)}
            className="flex items-center gap-2 p-2 text-gray-400 hover:text-[#182332] dark:hover:text-white transition-all rounded-xl hover:bg-gray-50 dark:hover:bg-white/5 px-3 h-10"
            title="Tema"
          >
            <CurrentThemeIcon className="h-4 w-4" />
            <span className="text-[11px] font-semibold uppercase tracking-wide hidden sm:block">
              {themeMode === 'system' ? resolvedTheme : themeMode}
            </span>
          </button>

          {isThemeOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-[#1e1f24] border border-gray-100 dark:border-white/5 rounded-2xl shadow-xl py-2 z-[9999] overflow-hidden">
              <p className="px-4 py-2 text-[10px] font-semibold text-gray-400 uppercase tracking-widest border-b border-gray-50 dark:border-white/5 mb-1">
                Apariencia
              </p>
              {themeOptions.map((option) => {
                const Icon = option.icon;
                const active = themeMode === option.mode;
                return (
                  <button
                    key={option.mode}
                    onClick={() => { setThemeMode(option.mode); setIsThemeOpen(false); }}
                    className={`w-full text-left px-4 py-3 text-sm transition-colors flex items-center gap-3 ${
                      active
                        ? 'bg-[#182332] text-white font-semibold'
                        : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    <span className="min-w-0">
                      <span className="block leading-tight">{option.label}</span>
                      <span className={`block text-[10px] mt-0.5 ${active ? 'text-white/70' : 'text-gray-400 dark:text-gray-500'}`}>
                        {option.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Notificaciones */}
        <NotificationPopover />

        {/* Perfil de Usuario */}
        <div className="relative" ref={dropdownRef}>
          <button 
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className="flex items-center gap-3 p-1.5 rounded-full hover:bg-gray-50 dark:hover:bg-white/5 transition-colors focus:outline-none pr-3"
          >
            <div className="w-8 h-8 rounded-full bg-[#182332] flex items-center justify-center overflow-hidden shadow-sm">
              {profile?.foto_url ? (
                  <img 
                    src={getDirectImageUrl(profile.foto_url)} 
                    alt={getDisplayName()} 
                    className="w-full h-full object-cover"
                    onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
              ) : (
                  <span className="font-bold text-sm text-white">{getInitial()}</span>
              )}
            </div>
            <div className="hidden md:flex flex-col items-start">
              <span className="text-sm font-semibold text-gray-800 dark:text-white leading-tight">
                {getDisplayName()}
              </span>
            </div>
            <svg className="w-4 h-4 text-gray-400 hidden md:block" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {/* Menú Desplegable */}
          {isProfileOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-[#1e1f24] border border-gray-100 dark:border-white/5 rounded-2xl shadow-xl py-2 animate-in fade-in slide-in-from-top-2 z-[9999]">
              <div className="px-4 py-3 border-b border-gray-50 dark:border-white/5">
                <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{getDisplayName()}</p>
                <p className="text-xs text-gray-400 truncate mt-0.5">{profile?.email || user?.email}</p>
                
                <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#182332]/10 dark:border-white/10 bg-[#182332]/5 dark:bg-white/5 text-[#182332] dark:text-white">
                  <Shield className="w-3.5 h-3.5" />
                  <span className="text-xs font-semibold">{formatRole(profile?.rol)}</span>
                </div>
              </div>

              <div className="py-2">
                <Link 
                  to="/profile"
                  onClick={() => setIsProfileOpen(false)}
                  className="block w-full text-left px-4 py-2.5 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors rounded-lg mx-1"
                >
                  {t('header.profile')}
                </Link>
                {(profile?.rol === 'superadmin' || profile?.rol === 'admin_club') && (
                  <Link 
                    to={profile.rol === 'superadmin' ? '/superadmin/settings' : '/club/settings'}
                    onClick={() => setIsProfileOpen(false)}
                    className="block w-full text-left px-4 py-2.5 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors rounded-lg mx-1"
                  >
                    {t('nav.settings')}
                  </Link>
                )}
              </div>

              <div className="border-t border-gray-50 dark:border-white/5 pt-2">
                <button 
                  onClick={signOut}
                  className="w-full text-left px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 flex items-center gap-2 transition-colors font-medium cursor-pointer rounded-lg mx-1"
                >
                  <LogOut className="w-4 h-4" />
                  {t('header.logout')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="relative md:hidden">
        <button
          onClick={() => setIsMobileActionsOpen(true)}
          className="w-10 h-10 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 text-gray-500 dark:text-gray-300 flex items-center justify-center shadow-sm active:scale-95 transition-all"
          title="Acciones"
        >
          <Settings2 className="h-5 w-5" />
        </button>
      </div>

      {isMobileActionsOpen && (
        <div className="fixed inset-0 z-[9998] md:hidden">
          <button
            aria-label="Cerrar acciones"
            className="mobile-actions-backdrop absolute inset-0 w-full h-full backdrop-blur-md"
            onClick={() => setIsMobileActionsOpen(false)}
          />

          <div className="absolute inset-x-0 bottom-0 max-h-[86vh] overflow-y-auto rounded-t-[28px] bg-white dark:bg-[#16171b] border-t border-gray-100 dark:border-white/10 shadow-2xl p-4 animate-in slide-in-from-bottom-4">
            <div className="flex items-center justify-between px-1 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Centro de acciones</p>
                <p className="text-sm font-bold text-gray-900 dark:text-white">{getDisplayName()}</p>
              </div>
              <button
                onClick={() => setIsMobileActionsOpen(false)}
                className="w-10 h-10 rounded-2xl bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-300 flex items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <section className="rounded-2xl border border-gray-100 dark:border-white/10 overflow-hidden bg-gray-50/50 dark:bg-white/5">
                <button
                  onClick={() => toggleMobileSection('language')}
                  className="w-full flex items-center justify-between p-4 text-left"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-white dark:bg-black/20 flex items-center justify-center text-gray-500 dark:text-gray-300">
                      <Globe className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-black text-gray-900 dark:text-white">Idioma</span>
                      <span className="block text-[10px] font-bold uppercase text-gray-400">{currentLang.code}</span>
                    </span>
                  </span>
                  <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform ${mobileSection === 'language' ? 'rotate-180' : ''}`} />
                </button>
                {mobileSection === 'language' && (
                  <div className="px-3 pb-3 grid grid-cols-1 gap-2">
                    {languages.map((item) => (
                      <button
                        key={item.code}
                        onClick={() => { setLanguage(item.code as 'es' | 'en' | 'fr'); }}
                        className={`h-12 rounded-xl px-4 text-left text-sm font-bold transition-colors ${
                          language === item.code
                            ? 'bg-[#182332] text-white'
                            : 'bg-white dark:bg-black/20 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        {item.code.toUpperCase()} - {item.name}
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-gray-100 dark:border-white/10 overflow-hidden bg-gray-50/50 dark:bg-white/5">
                <button
                  onClick={() => toggleMobileSection('theme')}
                  className="w-full flex items-center justify-between p-4 text-left"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-white dark:bg-black/20 flex items-center justify-center text-gray-500 dark:text-gray-300">
                      <CurrentThemeIcon className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-black text-gray-900 dark:text-white">Apariencia</span>
                      <span className="block text-[10px] font-bold uppercase text-gray-400">{themeMode === 'system' ? `Sistema: ${resolvedTheme}` : themeMode}</span>
                    </span>
                  </span>
                  <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform ${mobileSection === 'theme' ? 'rotate-180' : ''}`} />
                </button>
                {mobileSection === 'theme' && (
                  <div className="px-3 pb-3 grid grid-cols-1 gap-2">
                    {themeOptions.map((option) => {
                      const Icon = option.icon;
                      return (
                        <button
                          key={option.mode}
                          onClick={() => setThemeMode(option.mode)}
                          className={`min-h-12 rounded-xl px-4 py-3 text-left text-sm font-bold transition-colors flex items-center gap-3 ${
                            themeMode === option.mode
                              ? 'bg-[#182332] text-white'
                              : 'bg-white dark:bg-black/20 text-gray-600 dark:text-gray-300'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span>
                            <span className="block">{option.label}</span>
                            <span className={`block text-[10px] font-semibold ${themeMode === option.mode ? 'text-white/70' : 'text-gray-400'}`}>{option.description}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-gray-100 dark:border-white/10 overflow-visible bg-gray-50/50 dark:bg-white/5">
                <button
                  onClick={() => toggleMobileSection('notifications')}
                  className="w-full flex items-center justify-between p-4 text-left"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-white dark:bg-black/20 flex items-center justify-center text-gray-500 dark:text-gray-300">
                      <Bell className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-black text-gray-900 dark:text-white">Notificaciones</span>
                      <span className="block text-[10px] font-bold uppercase text-gray-400">Abrir centro de avisos</span>
                    </span>
                  </span>
                  <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform ${mobileSection === 'notifications' ? 'rotate-180' : ''}`} />
                </button>
                {mobileSection === 'notifications' && (
                  <div className="px-3 pb-4 flex items-center justify-between gap-3">
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">Toca la campana para ver tus avisos.</p>
                    <div className="relative">
                      <NotificationPopover />
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-gray-100 dark:border-white/10 overflow-hidden bg-gray-50/50 dark:bg-white/5">
                <button
                  onClick={() => toggleMobileSection('account')}
                  className="w-full flex items-center justify-between p-4 text-left"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#182332] text-white flex items-center justify-center font-black flex-shrink-0">
                      {getInitial()}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-black text-gray-900 dark:text-white truncate">{getDisplayName()}</span>
                      <span className="block text-[10px] font-bold uppercase text-gray-400">{formatRole(profile?.rol)}</span>
                    </span>
                  </span>
                  <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform ${mobileSection === 'account' ? 'rotate-180' : ''}`} />
                </button>
                {mobileSection === 'account' && (
                  <div className="px-3 pb-3 space-y-2">
                    <Link
                      to="/profile"
                      onClick={() => setIsMobileActionsOpen(false)}
                      className="block h-12 rounded-xl px-4 leading-[3rem] text-sm font-bold bg-white dark:bg-black/20 text-gray-600 dark:text-gray-300"
                    >
                      {t('header.profile')}
                    </Link>
                    {(profile?.rol === 'superadmin' || profile?.rol === 'admin_club') && (
                      <Link
                        to={profile.rol === 'superadmin' ? '/superadmin/settings' : '/club/settings'}
                        onClick={() => setIsMobileActionsOpen(false)}
                        className="block h-12 rounded-xl px-4 leading-[3rem] text-sm font-bold bg-white dark:bg-black/20 text-gray-600 dark:text-gray-300"
                      >
                        {t('nav.settings')}
                      </Link>
                    )}
                    <button
                      onClick={signOut}
                      className="w-full h-12 rounded-xl px-4 text-left text-sm font-bold bg-red-50 dark:bg-red-500/10 text-red-500 flex items-center gap-2"
                    >
                      <LogOut className="h-4 w-4" />
                      {t('header.logout')}
                    </button>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
