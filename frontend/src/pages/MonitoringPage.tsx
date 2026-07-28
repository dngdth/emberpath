import { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';
import { FloorItem, FloorPlanObject, SafePathResult } from '../types/editor';
import { SensorDevice } from '../types/sensor';
import { physicalSensorNodeId, sensorDeviceMatchesNode } from '../utils/sensorIdentity';
import { floorsApi } from '../services/backend';
import { useRealtimeSensors } from '../hooks/useRealtimeSensors';

import { MonitoringHeader } from '../components/Monitoring/MonitoringHeader';
import { MonitoringSidebar } from '../components/Monitoring/MonitoringSidebar';
import { MonitoringAlertBanner } from '../components/Monitoring/MonitoringAlertBanner';
import { FloorPlanViewer } from '../components/Dashboard/FloorPlanViewer';

import { Menu, X, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export function MonitoringPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { darkMode } = useThemeStore();
  const isDark = darkMode;

  // Sidebar toggle state
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Floors state
  const [floors, setFloors] = useState<FloorItem[]>([]);
  const [selectedFloor, setSelectedFloor] = useState<number | null>(null);

  // Canvas details
  const [objects, setObjects] = useState<FloorPlanObject[]>([]);
  const [canvasWidth, setCanvasWidth] = useState<number>(1600);
  const [canvasHeight, setCanvasHeight] = useState<number>(1000);
  const [loadingPlan, setLoadingPlan] = useState(false);

  // Pathfinding / selection
  const [selectedStartRoomId, setSelectedStartRoomId] = useState<string | null>(null);
  const [safePath, setSafePath] = useState<SafePathResult | null>(null);
  const [evacuationActive, setEvacuationActive] = useState(false);

  // WebSocket realtime sensors hook
  const { dangerSensors, allBuildingSensors, loading, refresh } = useRealtimeSensors(
    selectedFloor,
    ''
  );

  const [pendingFocusSensorId, setPendingFocusSensorId] = useState<string | null>(null);

  // Combine sensors for the current floor to send to FloorPlanViewer
  const currentFloorSensors = useMemo(() => {
    return allBuildingSensors.filter((s) => s.floor_id === selectedFloor);
  }, [allBuildingSensors, selectedFloor]);

  // Fetch all floors
  useEffect(() => {
    floorsApi.list().then((data) => {
      setFloors(data);
      if (data.length > 0 && selectedFloor === null) {
        setSelectedFloor(data[0].id);
      }
    });
  }, []);

  // Fetch floor plan objects when floor switches
  useEffect(() => {
    if (selectedFloor) {
      setLoadingPlan(true);
      floorsApi
        .getPlan(selectedFloor)
        .then((plan) => {
          setObjects(plan.objects);
          setCanvasWidth(plan.canvas_width ?? 1600);
          setCanvasHeight(plan.canvas_height ?? 1000);
          setSelectedStartRoomId(null);
        })
        .finally(() => {
          setLoadingPlan(false);
        });
    } else {
      setObjects([]);
    }
  }, [selectedFloor]);

  // Reactive danger updates matching DashboardPage
  const dangerStateKey = useMemo(() => {
    const physicalNodes = new Set(
      dangerSensors
        .filter((sensor) => sensor.floor_id !== null)
        .map((sensor) => `${sensor.floor_id}:${physicalSensorNodeId(sensor.device_id)}`)
    );
    return [...physicalNodes].sort().join('|');
  }, [dangerSensors]);

  const primaryDangerSensor = useMemo(() => {
    return (
      dangerSensors.find((sensor) => sensor.floor_id === selectedFloor) ??
      dangerSensors.find((sensor) => sensor.floor_id !== null) ??
      null
    );
  }, [dangerSensors, selectedFloor]);

  const primaryDangerFloorId = primaryDangerSensor?.floor_id ?? null;
  const primaryDangerDeviceId = primaryDangerSensor?.device_id ?? null;

  useEffect(() => {
    if (!dangerStateKey || primaryDangerFloorId === null || !primaryDangerDeviceId) {
      setEvacuationActive(false);
      setSafePath(null);
      return;
    }

    let cancelled = false;
    setEvacuationActive(true);

    floorsApi
      .findPath(primaryDangerFloorId, primaryDangerDeviceId)
      .then((path) => {
        if (!cancelled) setSafePath(path);
      })
      .catch(() => {
        if (!cancelled) setSafePath(null);
      });

    return () => {
      cancelled = true;
    };
  }, [dangerStateKey, primaryDangerFloorId, primaryDangerDeviceId]);

  // Navigate & zoom onto selected sensor
  const handleSelectSensor = useCallback((sensor: SensorDevice) => {
    if (sensor.floor_id === null) return;

    if (sensor.floor_id !== selectedFloor) {
      setPendingFocusSensorId(sensor.device_id);
      setSelectedFloor(sensor.floor_id);
    } else {
      const sensorObj = objects.find((o) => sensorDeviceMatchesNode(sensor.device_id, o.id));
      if (sensorObj) {
        setSelectedStartRoomId(sensorObj.id);
        setEvacuationActive(false);
        setSafePath(null);
      }
    }
  }, [selectedFloor, objects]);

  // Center when plan is loaded and pending sensor is active
  useEffect(() => {
    if (objects.length > 0 && pendingFocusSensorId) {
      const sensorObj = objects.find((o) => sensorDeviceMatchesNode(pendingFocusSensorId, o.id));
      if (sensorObj) {
        setSelectedStartRoomId(sensorObj.id);
        setEvacuationActive(false);
        setSafePath(null);
      }
      setPendingFocusSensorId(null);
    }
  }, [objects, pendingFocusSensorId]);

  // Dynamic document title update
  useEffect(() => {
    document.title = `Giám sát sơ đồ – ${user?.building.name || 'Building A'}`;
  }, [user]);

  return (
    <div
      className={`h-screen flex flex-col overflow-hidden font-sans antialiased transition-colors duration-300 ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'
      }`}
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {/* 1. Header component */}
      <MonitoringHeader
        isDark={isDark}
        floors={floors}
        selectedFloor={selectedFloor}
        onSelectFloor={setSelectedFloor}
        dangerSensorsCount={dangerSensors.length}
        onBackClick={() => navigate('/dashboard')}
        buildingName={user?.building.name}
      />

      {/* 2. Global Danger Notification Banner */}
      <MonitoringAlertBanner
        isDark={isDark}
        dangerSensors={dangerSensors}
        floors={floors}
        onFocusSensor={handleSelectSensor}
      />

      {/* 3. Main Split View Layout */}
      <div className="flex-1 flex flex-row overflow-hidden relative">
        {/* Toggle Sidebar Button for Desktop/Mobile */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className={`absolute top-4 z-30 p-2.5 rounded-xl shadow-lg border transition-all duration-300 ease-in-out hover:scale-105 active:scale-95 ${
            sidebarOpen ? 'hidden md:flex left-[400px]' : 'left-4'
          } ${
            isDark
              ? 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
          }`}
          title={sidebarOpen ? 'Ẩn danh sách' : 'Hiện danh sách'}
        >
          {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
        </button>

        {/* Sidebar displaying building nodes */}
        <AnimatePresence initial={false}>
          {sidebarOpen && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{
                width: isMobile ? 320 : 384,
                opacity: 1,
              }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: 'tween', duration: 0.3, ease: 'easeInOut' }}
              className="absolute md:relative inset-y-0 left-0 z-20 flex flex-shrink-0 overflow-hidden border-r border-slate-800"
            >
              <MonitoringSidebar
                isDark={isDark}
                sensors={allBuildingSensors}
                floors={floors}
                selectedFloorId={selectedFloor}
                onSelectSensor={handleSelectSensor}
                onClose={() => setSidebarOpen(false)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Floor Plan Map View */}
        <div className="flex-1 h-full overflow-hidden relative">
          {loadingPlan ? (
            <div className="h-full w-full flex flex-col items-center justify-center gap-2">
              <RefreshCw className="animate-spin text-blue-500" size={30} />
              <span className="text-xs text-slate-400">Đang nạp sơ đồ tầng...</span>
            </div>
          ) : (
            <div className="h-full w-full relative">
              <FloorPlanViewer
                floorId={selectedFloor}
                objects={objects}
                sensors={currentFloorSensors}
                safePath={safePath}
                onRoomSelect={setSelectedStartRoomId}
                selectedStartRoomId={selectedStartRoomId}
                evacuationActive={evacuationActive}
                isDark={isDark}
                canvasWidth={canvasWidth}
                canvasHeight={canvasHeight}
                dangerSensors={dangerSensors}
                floors={floors}
                onSelectDangerSensor={handleSelectSensor}
                isFullscreen={true}
                onFullscreenClick={() => navigate('/dashboard')}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
