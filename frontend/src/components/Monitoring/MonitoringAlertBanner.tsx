import { AlertTriangle, Focus, ShieldAlert } from 'lucide-react';
import { SensorDevice } from '../../types/sensor';
import { FloorItem } from '../../types/editor';
import { motion, AnimatePresence } from 'framer-motion';

interface MonitoringAlertBannerProps {
  isDark: boolean;
  dangerSensors: SensorDevice[];
  floors: FloorItem[];
  onFocusSensor: (sensor: SensorDevice) => void;
}

export function MonitoringAlertBanner({
  isDark,
  dangerSensors,
  floors,
  onFocusSensor,
}: MonitoringAlertBannerProps) {
  if (dangerSensors.length === 0) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="w-full px-4 py-3 bg-red-600 dark:bg-red-950/80 border-b border-red-500/30 text-white flex flex-wrap items-center justify-between gap-3 shadow-[0_4px_20px_rgba(239,68,68,0.2)] z-20 backdrop-blur-sm"
      >
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-red-500/20 flex items-center justify-center flex-shrink-0 animate-pulse border border-red-400/40">
            <ShieldAlert size={20} className="text-red-300 animate-bounce" />
          </div>
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-red-200">
              PHÁT HIỆN SỰ CỐ NGUY HIỂM CHÁY / KHÓI
            </h4>
            <p className="text-[11px] opacity-90 font-bold">
              Có {dangerSensors.length} cảm biến phát hiện vượt ngưỡng nguy hiểm. Lối thoát hiểm đã được kích hoạt.
            </p>
          </div>
        </div>

        {/* List of dangerous sensors for quick focus */}
        <div className="flex flex-wrap gap-2 items-center max-w-full">
          <span className="text-[10px] uppercase font-black tracking-wider opacity-75">
            Xem vị trí:
          </span>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-0.5">
            {dangerSensors.map((sensor) => {
              const floor = floors.find((f) => f.id === sensor.floor_id);
              return (
                <button
                  key={sensor.id}
                  onClick={() => onFocusSensor(sensor)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-white text-red-600 dark:bg-red-500 dark:text-white dark:hover:bg-red-400 hover:bg-slate-100 transition-all border border-transparent dark:border-red-400"
                >
                  <Focus size={10} />
                  <span>
                    {floor ? `${floor.name} - ` : ''}
                    {sensor.room_name || sensor.name || sensor.device_id}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
