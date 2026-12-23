import React, { useState, useRef, useEffect } from 'react';
import {
  Shirt,
  Sparkles,
  WashingMachine,
  Layers,
  Calendar,
  Luggage,
  LogOut,
  Sun,
  CloudRain,
  Shield,
  Settings,
  ChevronDown
} from 'lucide-react';
import type { User, WeatherForecast, TemperatureUnit } from '@trousseau/shared';
import { formatTemp } from '@trousseau/shared';

interface NavbarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  user: User | null;
  weather: WeatherForecast | null;
  laundryCount: number;
  tempUnit: TemperatureUnit;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onTabChange,
  user,
  weather,
  laundryCount,
  tempUnit,
  onLogout
}) => {
  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsPlanMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const primaryTabs = [
    { id: 'today', label: "Today's Outfit", icon: Sparkles },
    { id: 'wardrobe', label: 'Wardrobe', icon: Shirt },
    { id: 'outfits', label: 'Outfits', icon: Layers },
    {
      id: 'laundry',
      label: 'Laundry Bin',
      icon: WashingMachine,
      badge: laundryCount > 0 ? laundryCount : undefined
    }
  ];

  const submenuTabs = [
    { id: 'calendar', label: 'Calendar & OOTD', icon: Calendar, desc: 'Monthly wear history & mirror selfies' },
    { id: 'packing', label: 'Packing & Trips', icon: Luggage, desc: 'Smart capsule & luggage checklists' },
    ...(user?.isAdmin ? [{ id: 'admin', label: 'Admin', icon: Shield, desc: 'User management & server logs' }] : [])
  ];

  const isSubmenuActive = submenuTabs.some((t) => t.id === currentTab);
  const activeSubmenuItem = submenuTabs.find((t) => t.id === currentTab);

  return (
    <header className="bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 sticky top-0 z-30 shadow-sm transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Brand */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => onTabChange('today')}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-700 via-amber-600 to-amber-500 flex items-center justify-center text-white shadow-md shadow-amber-600/20">
              <Shirt className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100 font-serif">Trousseau</span>
            </div>
          </div>

          {/* Primary Navigation Tabs + Plan Submenu */}
          <nav className="hidden md:flex items-center space-x-1">
            {primaryTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`relative flex items-center space-x-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 shadow-sm'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span className={`text-xs px-1.5 py-0.2 rounded-full font-bold ${
                      isActive ? 'bg-amber-500 text-stone-950' : 'bg-red-500 text-white'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Submenu for Calendar, Packing & Trips, and Admin */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIsPlanMenuOpen((prev) => !prev)}
                className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
                  isSubmenuActive
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 shadow-sm'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <span>{activeSubmenuItem ? activeSubmenuItem.label : 'Plan & More'}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${isPlanMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isPlanMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-stone-900 rounded-2xl shadow-xl border border-stone-200 dark:border-stone-800 py-2 z-50">
                  {submenuTabs.map((sub) => {
                    const SubIcon = sub.icon;
                    const active = currentTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          onTabChange(sub.id);
                          setIsPlanMenuOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2.5 flex items-start space-x-3 transition-colors ${
                          active
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300'
                            : 'text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
                        }`}
                      >
                        <SubIcon className="w-4 h-4 mt-0.5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                        <div>
                          <div className="text-sm font-semibold">{sub.label}</div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400">{sub.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right Action Bar: Weather + Settings Gear + User/Sign Out */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            {weather && (
              <div className="hidden lg:flex items-center space-x-2 px-3 py-1.5 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 rounded-full text-xs font-medium text-stone-700 dark:text-stone-300">
                {weather.isRaining ? (
                  <CloudRain className="w-4 h-4 text-blue-500" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
                <span className="font-mono font-bold">{formatTemp(weather.tempCurrentC, tempUnit)}</span>
                <span className="text-stone-300 dark:text-stone-600">|</span>
                <span className="truncate max-w-[110px]">{weather.description}</span>
              </div>
            )}

            {/* Settings Gear Button */}
            <button
              type="button"
              onClick={() => onTabChange('settings')}
              title="Settings"
              className={`p-2 rounded-lg transition-colors border ${
                currentTab === 'settings'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 border-stone-900 dark:border-stone-100'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 border-stone-200 dark:border-stone-700'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* User & Sign Out */}
            {user && (
              <div className="flex items-center space-x-1.5 pl-2 border-l border-stone-200 dark:border-stone-700">
                <span className="hidden sm:inline text-xs font-medium text-stone-700 dark:text-stone-300 mr-0.5">
                  {user.displayName}
                </span>
                <button
                  onClick={onLogout}
                  title="Sign Out"
                  className="p-1.5 text-stone-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Navigation bar */}
        <div className="flex md:hidden justify-around py-2 border-t border-stone-100 dark:border-stone-800">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`flex flex-col items-center py-1 px-2 rounded-lg text-[11px] font-medium transition-colors ${
                  isActive ? 'text-amber-800 dark:text-amber-400' : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5 mb-0.5" />
                  {tab.badge !== undefined && (
                    <span className="absolute -top-1 -right-2 text-[10px] bg-red-500 text-white px-1 rounded-full font-bold">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span>{tab.label.split(' ')[0]}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onTabChange(currentTab === 'calendar' ? 'packing' : 'calendar')}
            className={`flex flex-col items-center py-1 px-2 rounded-lg text-[11px] font-medium transition-colors ${
              isSubmenuActive ? 'text-amber-800 dark:text-amber-400' : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <Calendar className="w-5 h-5 mb-0.5" />
            <span>Plan</span>
          </button>
        </div>
      </div>
    </header>
  );
};
