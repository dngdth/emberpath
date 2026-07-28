import { useState, useMemo, useEffect, useCallback } from 'react';
import { Search, X } from 'lucide-react';
import { FloorItem } from '../../types/editor';
import { SensorDevice } from '../../types/sensor';
import { FloorAccordionSection } from './FloorAccordionSection';

interface MonitoringSidebarProps {
  isDark: boolean;
  sensors: SensorDevice[];
  floors: FloorItem[];
  selectedFloorId: number | null;
  onSelectSensor: (sensor: SensorDevice) => void;
  onClose?: () => void;
}

type FilterStatus = 'all' | 'danger' | 'warning' | 'safe';

export function MonitoringSidebar({
  isDark,
  sensors,
  floors,
  selectedFloorId,
  onSelectSensor,
  onClose,
}: MonitoringSidebarProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [expandedFloors, setExpandedFloors] = useState<Record<number, boolean>>({});

  const getSensorStatus = useCallback((sensor: SensorDevice): 'danger' | 'warning' | 'safe' => {
    if (sensor.latest_status === 'danger') return 'danger';
    if (sensor.latest_value >= sensor.threshold * 0.8) return 'warning';
    return 'safe';
  }, []);

  // Automatically expand a floor section when it is selected or contains a danger sensor
  useEffect(() => {
    const updated = { ...expandedFloors };
    let changed = false;

    floors.forEach((floor) => {
      const floorSensors = sensors.filter((s) => s.floor_id === floor.id);
      const hasDanger = floorSensors.some((s) => getSensorStatus(s) === 'danger');
      const isCurrent = floor.id === selectedFloorId;

      if ((isCurrent || hasDanger) && !expandedFloors[floor.id]) {
        updated[floor.id] = true;
        changed = true;
      }
    });

    if (changed) {
      setExpandedFloors(updated);
    }
  }, [selectedFloorId, sensors, floors, getSensorStatus]);

  const toggleFloor = useCallback((floorId: number) => {
    setExpandedFloors((prev) => ({
      ...prev,
      [floorId]: !prev[floorId],
    }));
  }, []);

  const filteredSensors = useMemo(() => {
    return sensors.filter((sensor) => {
      const status = getSensorStatus(sensor);
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (search.trim()) {
        const query = search.toLowerCase();
        const nameMatch = sensor.name?.toLowerCase().includes(query);
        const idMatch = sensor.device_id.toLowerCase().includes(query);
        const roomMatch = sensor.room_name?.toLowerCase().includes(query);
        return nameMatch || idMatch || roomMatch;
      }
      return true;
    });
  }, [sensors, statusFilter, search, getSensorStatus]);

  const counts = useMemo(() => {
    let danger = 0;
    let warning = 0;
    let safe = 0;
    sensors.forEach((s) => {
      const status = getSensorStatus(s);
      if (status === 'danger') danger++;
      else if (status === 'warning') warning++;
      else safe++;
    });
    return { all: sensors.length, danger, warning, safe };
  }, [sensors, getSensorStatus]);

  return (
    <div
      className={`w-full md:w-96 flex-shrink-0 flex flex-col border-r transition-colors duration-300 ${
        isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
      }`}
    >
      <div className={`p-4 border-b ${isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200 bg-slate-50/50'}`}>
        {onClose && (
          <div className="flex items-center justify-between mb-3 md:hidden">
            <span className="text-xs font-black uppercase tracking-wider text-slate-400">Danh sách thiết bị</span>
            <button
              onClick={onClose}
              className={`p-1.5 rounded-lg border transition-all ${
                isDark
                  ? 'border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-slate-200'
                  : 'border-slate-200 hover:bg-slate-100 text-slate-500 hover:text-slate-700'
              }`}
            >
              <X size={14} />
            </button>
          </div>
        )}
        <div className="relative mb-3">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
            <Search size={14} />
          </span>
          <input
            type="text"
            placeholder="Tìm kiếm cảm biến, vị trí..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full pl-9 pr-4 py-2 text-xs font-semibold rounded-xl border outline-none transition duration-200 ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-200 placeholder-slate-500 focus:border-blue-500'
                : 'bg-white border-slate-200 text-slate-800 placeholder-slate-400 focus:border-blue-600'
            }`}
          />
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-950/20 dark:bg-slate-950/40 border border-slate-200/50 dark:border-slate-800">
          {(['all', 'danger', 'warning', 'safe'] as const).map((tab) => {
            const count = counts[tab];
            const isSelected = statusFilter === tab;
            let activeClass = '';
            let label = '';
            if (tab === 'all') {
              label = 'Tất cả';
              activeClass = isDark ? 'bg-blue-600/90 text-white' : 'bg-slate-900 text-white';
            } else if (tab === 'danger') {
              label = 'C.Báo';
              activeClass = 'bg-red-500 text-white';
            } else if (tab === 'warning') {
              label = 'Cảnh Sát';
              activeClass = 'bg-amber-500 text-white';
            } else {
              label = 'An toàn';
              activeClass = 'bg-emerald-500 text-white';
            }
            return (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`py-1.5 px-1 rounded-lg text-[10px] font-black transition-all flex flex-col items-center justify-center relative ${
                  isSelected
                    ? activeClass
                    : isDark
                      ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{label}</span>
                <span className={`text-[9px] opacity-80 font-bold`}>({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-3">
        {floors.map((floor) => {
          const floorSensors = filteredSensors.filter((s) => s.floor_id === floor.id);
          if (floorSensors.length === 0 && search.trim()) return null;
          const isExpanded = !!expandedFloors[floor.id];
          return (
            <FloorAccordionSection
              key={floor.id}
              floor={floor}
              floorSensors={floorSensors}
              isExpanded={isExpanded}
              isDark={isDark}
              onToggle={toggleFloor}
              onSelectSensor={onSelectSensor}
            />
          );
        })}
      </div>
    </div>
  );
}
