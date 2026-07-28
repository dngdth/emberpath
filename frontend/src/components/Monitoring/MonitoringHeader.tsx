import { ChevronLeft, Layers, ShieldAlert, ShieldCheck } from 'lucide-react';
import { FloorItem } from '../../types/editor';
import { SwitchTheme } from '../UI/SwitchTheme';

interface MonitoringHeaderProps {
  isDark: boolean;
  floors: FloorItem[];
  selectedFloor: number | null;
  onSelectFloor: (id: number) => void;
  dangerSensorsCount: number;
  onBackClick: () => void;
  buildingName?: string;
}

export function MonitoringHeader({
  isDark,
  floors,
  selectedFloor,
  onSelectFloor,
  dangerSensorsCount,
  onBackClick,
  buildingName = 'Tòa nhà',
}: MonitoringHeaderProps) {
  const hasDanger = dangerSensorsCount > 0;

  return (
    <header
      className={`h-16 flex items-center justify-between px-4 md:px-6 border-b transition-colors duration-300 z-30 ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* Back Button */}
        <button
          onClick={onBackClick}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
            isDark
              ? 'border-slate-800 bg-slate-950/40 text-slate-300 hover:bg-slate-800'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
          title="Quay lại Dashboard"
        >
          <ChevronLeft size={16} />
          <span className="hidden sm:inline">Quay lại</span>
        </button>

        {/* Separator */}
        <div className={`h-6 w-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

        {/* Brand/Title */}
        <div className="flex items-center gap-2">
          <Layers className={isDark ? 'text-blue-500 animate-pulse' : 'text-blue-600'} size={18} />
          <div>
            <h1 className={`text-xs md:text-sm font-black uppercase tracking-wider ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              Hệ thống Giám sát Sơ đồ
            </h1>
            <span className={`text-[10px] block opacity-75 font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {buildingName}
            </span>
          </div>
        </div>
      </div>

      {/* Floor Quick Selector - Inline tabs on desktop */}
      <div className="hidden lg:flex items-center gap-1 bg-slate-950/20 dark:bg-slate-950/40 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
        {floors.map((floor) => {
          const isSelected = floor.id === selectedFloor;
          return (
            <button
              key={floor.id}
              onClick={() => onSelectFloor(floor.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                isSelected
                  ? isDark
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'bg-slate-900 text-white shadow-md'
                  : isDark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {floor.name}
            </button>
          );
        })}
      </div>

      {/* Right controls: status, theme, profile/status */}
      <div className="flex items-center gap-4">
        {/* Status Indicator Badges */}
        <div className="flex items-center">
          {hasDanger ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-red-500/10 text-red-500 border border-red-500/20 animate-pulse">
              <ShieldAlert size={14} className="text-red-500" />
              <span>CẢNH BÁO ({dangerSensorsCount})</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <ShieldCheck size={14} className="text-emerald-500" />
              <span className="hidden sm:inline">Hệ thống an toàn</span>
              <span className="sm:hidden">An toàn</span>
            </div>
          )}
        </div>

        {/* Theme toggle */}
        <SwitchTheme />
      </div>
    </header>
  );
}
