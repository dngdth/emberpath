import React, { useMemo } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { FloorItem } from '../../types/editor';
import { SensorDevice } from '../../types/sensor';
import { motion, AnimatePresence } from 'framer-motion';
import { SensorListItem } from './SensorListItem';

interface FloorAccordionSectionProps {
  floor: FloorItem;
  floorSensors: SensorDevice[];
  isExpanded: boolean;
  isDark: boolean;
  onToggle: (floorId: number) => void;
  onSelectSensor: (sensor: SensorDevice) => void;
}

export const FloorAccordionSection = React.memo(function FloorAccordionSection({
  floor,
  floorSensors,
  isExpanded,
  isDark,
  onToggle,
  onSelectSensor,
}: FloorAccordionSectionProps) {
  const getSensorStatus = (sensor: SensorDevice): 'danger' | 'warning' | 'safe' => {
    if (sensor.latest_status === 'danger') return 'danger';
    if (sensor.latest_value >= sensor.threshold * 0.8) return 'warning';
    return 'safe';
  };

  const { dangers, warnings } = useMemo(() => {
    let dangers = 0;
    let warnings = 0;
    floorSensors.forEach((s) => {
      const status = getSensorStatus(s);
      if (status === 'danger') dangers++;
      else if (status === 'warning') warnings++;
    });
    return { dangers, warnings };
  }, [floorSensors]);

  return (
    <div
      className={`rounded-xl border overflow-hidden transition-all duration-300 ${
        isDark ? 'bg-slate-950/20 border-slate-800/80' : 'bg-slate-50/50 border-slate-200'
      }`}
    >
      {/* Floor Accordion Header */}
      <button
        onClick={() => onToggle(floor.id)}
        className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors font-bold text-xs uppercase tracking-wider ${
          isDark ? 'hover:bg-slate-800/40 text-slate-300' : 'hover:bg-slate-100/60 text-slate-700'
        }`}
      >
        <div className="flex items-center gap-2">
          <span>{floor.name}</span>
          <span className={`text-[10px] lowercase font-normal opacity-60`}>
            ({floorSensors.length} node)
          </span>

          {/* High priority danger badge on floor header */}
          {dangers > 0 && (
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Danger count pill */}
          {dangers > 0 && (
            <span className="px-1.5 py-0.5 rounded text-[8px] font-black bg-red-500 text-white animate-pulse">
              {dangers} Đ
            </span>
          )}
          {/* Warning count pill */}
          {warnings > 0 && (
            <span className="px-1.5 py-0.5 rounded text-[8px] font-black bg-amber-500 text-white">
              {warnings} C
            </span>
          )}
          
          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </div>
      </button>

      {/* Floor Accordion Body */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden border-t border-inherit"
          >
            <div className="p-2 space-y-1 bg-slate-950/10 dark:bg-slate-950/20">
              {floorSensors.length === 0 ? (
                <div className="py-4 text-center text-[10px] text-slate-400">
                  Không có cảm biến phù hợp bộ lọc
                </div>
              ) : (
                floorSensors.map((sensor) => (
                  <SensorListItem
                    key={sensor.id}
                    sensor={sensor}
                    isDark={isDark}
                    onSelect={onSelectSensor}
                  />
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
