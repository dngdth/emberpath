import React from 'react';
import { Thermometer, Flame } from 'lucide-react';
import { SensorDevice } from '../../types/sensor';

interface SensorListItemProps {
  sensor: SensorDevice;
  isDark: boolean;
  onSelect: (sensor: SensorDevice) => void;
}

export const SensorListItem = React.memo(function SensorListItem({
  sensor,
  isDark,
  onSelect,
}: SensorListItemProps) {
  const isTemp = sensor.sensor_type === 'temp';
  
  const getStatus = (): 'danger' | 'warning' | 'safe' => {
    if (sensor.latest_status === 'danger') return 'danger';
    if (sensor.latest_value >= sensor.threshold * 0.8) return 'warning';
    return 'safe';
  };

  const status = getStatus();

  let statusBg = '';
  let statusText = '';
  let borderClass = '';
  let badgeBg = '';

  if (status === 'danger') {
    statusBg = 'bg-red-500/10 hover:bg-red-500/15 border-red-500/30';
    statusText = 'text-red-500';
    borderClass = 'shadow-[0_0_12px_rgba(239,68,68,0.15)] ring-1 ring-red-500/20';
    badgeBg = 'bg-red-500 text-white';
  } else if (status === 'warning') {
    statusBg = 'bg-amber-500/10 hover:bg-amber-500/15 border-amber-500/30';
    statusText = 'text-amber-500';
    badgeBg = 'bg-amber-500 text-white';
  } else {
    statusBg = isDark
      ? 'bg-slate-900/60 hover:bg-slate-800/80 border-slate-800/80'
      : 'bg-white hover:bg-slate-50 border-slate-200';
    statusText = isDark ? 'text-emerald-400' : 'text-emerald-600';
    badgeBg = isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-500/10 text-emerald-600';
  }

  return (
    <button
      onClick={() => onSelect(sensor)}
      className={`w-full text-left flex items-center justify-between p-2.5 rounded-xl border text-xs font-semibold transition-all duration-200 ${statusBg} ${borderClass}`}
    >
      <div className="flex items-center gap-2 truncate">
        <div className={`p-1.5 rounded-lg ${isDark ? 'bg-slate-950' : 'bg-slate-100'} ${statusText}`}>
          {isTemp ? <Thermometer size={14} /> : <Flame size={14} />}
        </div>
        <div className="truncate">
          <span className={`block font-bold text-xs truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            {sensor.name || sensor.device_id}
          </span>
          <span className={`block text-[10px] font-medium opacity-60 truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            📍 {sensor.room_name || 'Hành lang/Sảnh'}
          </span>
        </div>
      </div>

      <div className="flex flex-col items-end flex-shrink-0 ml-2">
        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${badgeBg} tracking-wide`}>
          {sensor.latest_value} {sensor.unit}
        </span>
        <span className="text-[9px] font-medium opacity-50 block mt-0.5">
          Ngưỡng: {sensor.threshold}
        </span>
      </div>
    </button>
  );
});
