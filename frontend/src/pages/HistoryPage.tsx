import { useEffect, useState, useMemo, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';
import { useRealtimeSensors } from '../hooks/useRealtimeSensors';
import { DashboardSidebar } from '../components/Dashboard/DashboardSidebar';
import { SwitchTheme } from '../components/UI/SwitchTheme';
import { floorsApi, sensorsApi } from '../services/backend';
import { FloorItem, FloorPlanObject, SafePathResult } from '../types/editor';
import { SensorDevice, SensorReading } from '../types/sensor';
import { FloorPlanViewer } from '../components/Dashboard/FloorPlanViewer';
import { formatVietnamDateTime, parseApiDate } from '../utils/dateTime';
import { physicalSensorNodeId, sensorDeviceMatchesNode } from '../utils/sensorIdentity';
import {
  Layers,
  LogOut,
  RefreshCw,
  FileSpreadsheet,
  Menu,
  Flame,
  Thermometer,
  Calendar,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Map as MapIcon,
  Activity,
  ShieldCheck,
  Search,
  Zap,
  Radio,
  Clock,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

export interface IncidentRecord {
  id: string;
  roomName: string;
  floorId: number | null;
  floorName: string;
  createdAt: string;
  tempVal?: number;
  tempStatus?: 'safe' | 'danger';
  mq2Val?: number;
  mq2Status?: 'safe' | 'danger';
  isDanger: boolean;
  deviceId?: string;
}

function safeParseDate(value?: string | null): Date {
  if (!value) return new Date();
  try {
    const parsed = parseApiDate(value);
    if (isNaN(parsed.getTime())) return new Date();
    return parsed;
  } catch {
    return new Date();
  }
}

export function HistoryPage() {
  const { user, logout } = useAuthStore();
  const { darkMode } = useThemeStore();
  const isDark = darkMode;

  // Sidebar status
  const [sidebarOpen, setSidebarOpen] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  // Floors and layout objects state
  const [floors, setFloors] = useState<FloorItem[]>([]);
  const [selectedFloor, setSelectedFloor] = useState<number | null>(null);
  const [objects, setObjects] = useState<FloorPlanObject[]>([]);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState<number>(1600);
  const [canvasHeight, setCanvasHeight] = useState<number>(1000);

  // Raw readings & loading
  const [readings, setReadings] = useState<SensorReading[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Left Incident List Filters & Selection
  const [leftSearch, setLeftSearch] = useState('');
  const [leftFloorFilter, setLeftFloorFilter] = useState<string>('all');
  const [leftStatusFilter, setLeftStatusFilter] = useState<'danger' | 'all'>('all');
  const [selectedIncident, setSelectedIncident] = useState<IncidentRecord | null>(null);

  // Pagination for Left Table
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  // Safe path & LED wire evacuation state
  const [safePath, setSafePath] = useState<SafePathResult | null>(null);
  const [evacuationActive, setEvacuationActive] = useState(false);

  // Chart state
  const [chartTimeRange, setChartTimeRange] = useState<'1h' | '6h' | '12h' | '24h' | 'all'>('24h');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Realtime hook fallback for sensors
  const { mq2: liveMq2, temperature: liveTemp } = useRealtimeSensors(selectedFloor);
  const allLiveSensors = useMemo(() => [...(liveMq2 || []), ...(liveTemp || [])], [liveMq2, liveTemp]);

  // Load floors on mount
  useEffect(() => {
    floorsApi.list().then((data) => {
      setFloors(data || []);
      if (data && data.length > 0 && selectedFloor === null) {
        setSelectedFloor(data[0].id);
      }
    }).catch(console.error);
    document.title = `Emberpath – Lịch sử đo đạc & Sự cố cháy`;
  }, []);

  // Fetch history readings across all floors
  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const data = await sensorsApi.historyReadings({
        limit: 1000,
      });
      setReadings(data || []);
    } catch (e) {
      console.error('Error fetching history:', e);
      setReadings([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  // Map floor ID to readable name
  const getFloorName = (floorId: number | null) => {
    if (!floorId) return 'Chưa phân tầng';
    const found = floors.find((f) => f.id === floorId);
    return found ? found.name : `Tầng ${floorId}`;
  };

  // Build Incident Logs by grouping sensor readings by Room/Node and Timestamp
  const incidentLogs = useMemo(() => {
    if (!Array.isArray(readings)) return [];
    const groups: Record<string, IncidentRecord> = {};

    readings.forEach((r) => {
      if (!r) return;
      const date = safeParseDate(r.created_at);
      const timeSecs = Math.floor(date.getTime() / 1000);
      const room = r.room_name || r.name || 'Node chưa đặt tên';
      const key = `${room}_${r.floor_id || 0}_${timeSecs}`;

      if (!groups[key]) {
        groups[key] = {
          id: key,
          roomName: room,
          floorId: r.floor_id,
          floorName: getFloorName(r.floor_id),
          createdAt: r.created_at || new Date().toISOString(),
          isDanger: false,
          deviceId: r.device_id,
        };
      }

      if (r.sensor_type === 'temp') {
        groups[key].tempVal = r.value;
        groups[key].tempStatus = r.status as 'safe' | 'danger';
        if (r.status === 'danger' || r.value >= 50) groups[key].isDanger = true;
      } else if (r.sensor_type === 'mq2') {
        groups[key].mq2Val = r.value;
        groups[key].mq2Status = r.status as 'safe' | 'danger';
        if (r.status === 'danger' || r.value >= 600) groups[key].isDanger = true;
      }

      if (r.device_id && !groups[key].deviceId) {
        groups[key].deviceId = r.device_id;
      }
    });

    return Object.values(groups).sort(
      (a, b) => safeParseDate(b.createdAt).getTime() - safeParseDate(a.createdAt).getTime()
    );
  }, [readings, floors]);

  // Filtered Incident Logs for Left Table
  const filteredIncidents = useMemo(() => {
    return incidentLogs.filter((inc) => {
      if (leftStatusFilter === 'danger' && !inc.isDanger) return false;
      if (leftFloorFilter !== 'all' && inc.floorId !== Number(leftFloorFilter)) return false;

      if (leftSearch.trim()) {
        const q = leftSearch.toLowerCase();
        const matchRoom = (inc.roomName || '').toLowerCase().includes(q);
        const matchFloor = (inc.floorName || '').toLowerCase().includes(q);
        if (!matchRoom && !matchFloor) return false;
      }

      return true;
    });
  }, [incidentLogs, leftStatusFilter, leftFloorFilter, leftSearch]);

  // Default view shows current live sensors (matching Dashboard 100%).
  // Only when user clicks a past incident in the left list does selectedIncident set.

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [leftSearch, leftFloorFilter, leftStatusFilter]);

  // Fetch floor plan layout objects when selectedFloor changes
  useEffect(() => {
    if (selectedFloor) {
      setLoadingPlan(true);
      floorsApi.getPlan(selectedFloor)
        .then((plan) => {
          setObjects(plan?.objects || []);
          setCanvasWidth(plan?.canvas_width ?? 1600);
          setCanvasHeight(plan?.canvas_height ?? 1000);
        })
        .catch(console.error)
        .finally(() => {
          setLoadingPlan(false);
        });
    } else {
      setObjects([]);
    }
  }, [selectedFloor]);

  // Calculate & Fetch Safe Path (LED Wire Evacuation Route) for active floor / selected incident
  useEffect(() => {
    if (!selectedFloor || objects.length === 0) return;

    let cancelled = false;

    // Determine target start ID for guidance calculation:
    // 1. Explicitly selected incident node (if danger)
    // 2. Or canvas object with nodeStatus == "danger"
    // 3. Or fallback to first routable node on the selected floor
    let targetFloorId = selectedFloor;
    let targetStartId: string | null = null;

    if (selectedIncident && selectedIncident.isDanger) {
      if (selectedIncident.floorId) targetFloorId = selectedIncident.floorId;
      const matchedObj = objects.find(
        (o) =>
          o &&
          ['sensor', 'mq2', 'temp'].includes(o.type) &&
          (o.id === selectedIncident.roomName ||
            o.name === selectedIncident.roomName ||
            sensorDeviceMatchesNode(selectedIncident.deviceId || '', o.id) ||
            sensorDeviceMatchesNode(selectedIncident.roomName, o.id))
      );
      targetStartId = matchedObj ? matchedObj.id : (selectedIncident.deviceId || selectedIncident.roomName);
    }

    if (!targetStartId) {
      const dangerObj = objects.find((o) => o.nodeStatus === 'danger');
      if (dangerObj) targetStartId = dangerObj.id;
    }

    if (!targetStartId) {
      const normalStart = objects.find((o) => ['sensor', 'mq2', 'temp'].includes(o.type)) || objects.find((o) => ['exit', 'refuge', 'stairs'].includes(o.type));
      if (normalStart) targetStartId = normalStart.id;
    }

    if (targetStartId && targetFloorId) {
      floorsApi.findPath(targetFloorId, targetStartId)
        .then((path) => {
          if (!cancelled) {
            setSafePath(path);
            setEvacuationActive(true);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSafePath(null);
            setEvacuationActive(false);
          }
        });
    } else {
      setSafePath(null);
      setEvacuationActive(false);
    }

    return () => {
      cancelled = true;
    };
  }, [selectedFloor, selectedIncident, objects]);

  // Compute Historical Snapshot of ALL Nodes on the selected floor AT THAT EXACT MOMENT IN TIME
  const snapshotSensors = useMemo(() => {
    if (!selectedFloor) return [];

    const baseDevicesMap = new Map<string, SensorDevice>();

    // 1. Gather devices from allLiveSensors
    (allLiveSensors || []).forEach((s) => {
      if (s && s.floor_id === selectedFloor) {
        baseDevicesMap.set(s.device_id, { ...s });
      }
    });

    // 2. Gather sensor objects from plan
    (objects || []).forEach((obj) => {
      if (obj && ['sensor', 'mq2', 'temp'].includes(obj.type)) {
        const objIdStr = String(obj.id || '');
        const cleanNodeId = physicalSensorNodeId(objIdStr);
        const tempId = objIdStr.startsWith('temp-') ? objIdStr : `temp-${cleanNodeId}`;
        const mq2Id = objIdStr.startsWith('mq2-') ? objIdStr : `mq2-${cleanNodeId}`;
        const safeHash = Math.abs(objIdStr.split('').reduce((a, b) => (a << 5) - a + b.charCodeAt(0), 0));

        if (!baseDevicesMap.has(tempId)) {
          baseDevicesMap.set(tempId, {
            id: safeHash,
            building_id: user?.building?.id || user?.building_id || 1,
            floor_id: selectedFloor,
            room_name: obj.name || objIdStr,
            device_id: tempId,
            name: obj.name || objIdStr,
            sensor_type: 'temp',
            threshold: 50.0,
            latest_value: 25.0,
            latest_status: 'safe',
            unit: '°C',
            last_seen_at: null,
          });
        }

        if (!baseDevicesMap.has(mq2Id)) {
          baseDevicesMap.set(mq2Id, {
            id: safeHash + 9999,
            building_id: user?.building?.id || user?.building_id || 1,
            floor_id: selectedFloor,
            room_name: obj.name || objIdStr,
            device_id: mq2Id,
            name: obj.name || objIdStr,
            sensor_type: 'mq2',
            threshold: 600.0,
            latest_value: 180.0,
            latest_status: 'safe',
            unit: 'ppm',
            last_seen_at: null,
          });
        }
      }
    });

    // When no past incident is explicitly selected, return live sensors state (matching Dashboard 100%!)
    if (!selectedIncident) {
      return Array.from(baseDevicesMap.values());
    }

    const targetTimeMs = safeParseDate(selectedIncident.createdAt).getTime();

    const SNAPSHOT_WINDOW_MS = 3 * 60 * 1000; // 3-minute window around selected incident

    const floorReadings = (readings || []).filter((r) => r && r.floor_id === selectedFloor);
    const snapshotList: SensorDevice[] = [];

    baseDevicesMap.forEach((device) => {
      const devReadings = floorReadings.filter((r) =>
        sensorDeviceMatchesNode(r.device_id, device.device_id) ||
        (r.room_name && device.room_name && r.room_name === device.room_name && r.sensor_type === device.sensor_type)
      );

      let closestReading: SensorReading | null = null;
      let minDiff = Infinity;

      devReadings.forEach((r) => {
        const diff = Math.abs(safeParseDate(r.created_at).getTime() - targetTimeMs);
        if (diff < minDiff) {
          minDiff = diff;
          closestReading = r;
        }
      });

      const snapDevice = { ...device };

      // ONLY use historical reading if it occurred within the 3-minute incident window
      if (closestReading && minDiff <= SNAPSHOT_WINDOW_MS) {
        snapDevice.latest_value = (closestReading as SensorReading).value;
        snapDevice.latest_status = (closestReading as SensorReading).status as 'safe' | 'danger';
        snapDevice.last_seen_at = (closestReading as SensorReading).created_at;
      } else {
        // Fallback to normal safe baseline values for nodes not involved in this incident
        snapDevice.latest_value = device.sensor_type === 'temp' ? 25.0 : 180.0;
        snapDevice.latest_status = 'safe';
      }

      // Single Source of Truth: Check if node object on canvas has manual nodeStatus == 'danger'
      const matchedPlanObj = (objects || []).find((o) => o && sensorDeviceMatchesNode(device.device_id, o.id));
      const hasCanvasDanger = matchedPlanObj?.nodeStatus === 'danger';

      // Explicitly mark node as danger if it's the selected incident node OR has canvas danger OR live danger
      if (
        hasCanvasDanger ||
        (selectedIncident &&
        selectedIncident.isDanger &&
        (selectedIncident.roomName === device.room_name ||
          sensorDeviceMatchesNode(selectedIncident.deviceId || '', device.device_id) ||
          sensorDeviceMatchesNode(selectedIncident.roomName, device.device_id)))
      ) {
        snapDevice.latest_status = 'danger';
        if (device.sensor_type === 'temp') {
          snapDevice.latest_value = selectedIncident?.tempVal ?? 55.0;
        } else if (device.sensor_type === 'mq2') {
          snapDevice.latest_value = selectedIncident?.mq2Val ?? 650;
        }
      }

      snapshotList.push(snapDevice);
    });

    return snapshotList;
  }, [selectedFloor, objects, allLiveSensors, readings, selectedIncident, user]);

  // Node Object ID to pass to FloorPlanViewer for auto center/zoom
  const selectedNodeObjectId = useMemo(() => {
    if (!selectedIncident || !Array.isArray(objects)) return null;
    const matchObj = objects.find(
      (o) =>
        o &&
        (String(o.id) === String(selectedIncident.roomName) ||
          o.name === selectedIncident.roomName ||
          sensorDeviceMatchesNode(selectedIncident.deviceId || '', String(o.id)))
    );
    return matchObj ? matchObj.id : null;
  }, [selectedIncident, objects]);

  // Overall KPI statistics
  const stats = useMemo(() => {
    const dangers = incidentLogs.filter((i) => i.isDanger).length;
    const totalLogs = incidentLogs.length;
    const temps = (readings || []).filter((r) => r && r.sensor_type === 'temp').map((r) => r.value);
    const mq2s = (readings || []).filter((r) => r && r.sensor_type === 'mq2').map((r) => r.value);
    const avgTemp = temps.length > 0 ? (temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1) : '-';
    const avgMq2 = mq2s.length > 0 ? Math.round(mq2s.reduce((a, b) => a + b, 0) / mq2s.length) : '-';

    return { totalLogs, dangers, avgTemp, avgMq2 };
  }, [incidentLogs, readings]);

  // Left Table Pagination
  const pageCount = Math.ceil(filteredIncidents.length / itemsPerPage);
  const paginatedIncidents = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredIncidents.slice(start, start + itemsPerPage);
  }, [filteredIncidents, currentPage, itemsPerPage]);

  // Chart Data preparation
  const activeChartRoom = selectedIncident?.roomName || (snapshotSensors.length > 0 ? snapshotSensors[0].room_name || '' : '');

  const chartData = useMemo(() => {
    if (!activeChartRoom || !Array.isArray(readings)) return [];

    const nodeReadings = readings.filter((r) => r && r.room_name === activeChartRoom);
    if (nodeReadings.length === 0) return [];

    const latestTs = Math.max(...nodeReadings.map((r) => safeParseDate(r.created_at).getTime()));
    const cutoffTime = (() => {
      switch (chartTimeRange) {
        case '1h': return latestTs - 1 * 3600 * 1000;
        case '6h': return latestTs - 6 * 3600 * 1000;
        case '12h': return latestTs - 12 * 3600 * 1000;
        case '24h': return latestTs - 24 * 3600 * 1000;
        case 'all': default: return 0;
      }
    })();

    const filtered = nodeReadings.filter((r) => safeParseDate(r.created_at).getTime() >= cutoffTime);
    const groups: Record<string, { time: string; mq2?: number; temp?: number }> = {};

    filtered.forEach((r) => {
      const t = r.created_at || new Date().toISOString();
      if (!groups[t]) groups[t] = { time: t };
      if (r.sensor_type === 'mq2') groups[t].mq2 = r.value;
      else if (r.sensor_type === 'temp') groups[t].temp = r.value;
    });

    const sorted = Object.values(groups).sort(
      (a, b) => safeParseDate(a.time).getTime() - safeParseDate(b.time).getTime()
    );

    if (sorted.length <= 60) return sorted;
    const step = Math.ceil(sorted.length / 60);
    return sorted.filter((_, idx) => idx % step === 0 || idx === sorted.length - 1);
  }, [readings, activeChartRoom, chartTimeRange]);

  // CSV Exporter
  const exportToCSV = () => {
    if (incidentLogs.length === 0) {
      alert('Không có dữ liệu sự cố để xuất!');
      return;
    }

    let csvContent = 'data:text/csv;charset=utf-8,\uFEFF';
    csvContent += 'Thời gian,Vị trí Node (Phòng),Tầng,Nhiệt độ (°C),Trạng thái Nhiệt,Khói MQ2 (ppm),Trạng thái Khói,Cảnh báo cháy\n';

    incidentLogs.forEach((row) => {
      const timeStr = formatVietnamDateTime(row.createdAt).replace(',', '');
      const room = row.roomName;
      const floor = row.floorName;
      const temp = row.tempVal !== undefined ? `${row.tempVal}` : '-';
      const tempSt = row.tempStatus || '-';
      const mq2 = row.mq2Val !== undefined ? `${row.mq2Val}` : '-';
      const mq2St = row.mq2Status || '-';
      const warning = row.isDanger ? 'DẤU HIỆU CHÁY (DANGER)' : 'AN TOÀN';

      csvContent += `"${timeStr}","${room}","${floor}",${temp},"${tempSt}",${mq2},"${mq2St}","${warning}"\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const dateLabel = new Date().toISOString().slice(0, 10);
    link.setAttribute('download', `Emberpath_Bao_Cao_Su_Co_Chay_${dateLabel}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // SVG Chart Sizing
  const width = 800;
  const height = 240;
  const paddingLeft = 55;
  const paddingRight = 55;
  const paddingTop = 25;
  const paddingBottom = 35;
  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;

  const maxMq2 = Math.max(1000, ...chartData.map((d) => d.mq2 || 0), 650);
  const maxTemp = Math.max(80, ...chartData.map((d) => d.temp || 0), 55);

  const getX = (index: number) => {
    if (chartData.length <= 1) return paddingLeft + chartWidth / 2;
    return paddingLeft + (index / (chartData.length - 1)) * chartWidth;
  };

  const getYMq2 = (val: number) => {
    const v = isNaN(val) ? 0 : val;
    return height - paddingBottom - (v / maxMq2) * chartHeight;
  };

  const getYTemp = (val: number) => {
    const v = isNaN(val) ? 0 : val;
    return height - paddingBottom - (v / maxTemp) * chartHeight;
  };

  const mq2Path = useMemo(() => {
    const pts = chartData
      .map((d, i) => (d.mq2 !== undefined ? `${getX(i)},${getYMq2(d.mq2)}` : null))
      .filter((p) => p !== null);
    return pts.length > 0 ? `M ${pts.join(' L ')}` : '';
  }, [chartData, maxMq2]);

  const mq2AreaPath = useMemo(() => {
    const pts = chartData
      .map((d, i) => (d.mq2 !== undefined ? `${getX(i)},${getYMq2(d.mq2)}` : null))
      .filter((p) => p !== null);
    if (pts.length === 0) return '';
    const bottomY = height - paddingBottom;
    return `M ${getX(0)},${bottomY} L ${pts.join(' L ')} L ${getX(chartData.length - 1)},${bottomY} Z`;
  }, [chartData, maxMq2]);

  const tempPath = useMemo(() => {
    const pts = chartData
      .map((d, i) => (d.temp !== undefined ? `${getX(i)},${getYTemp(d.temp)}` : null))
      .filter((p) => p !== null);
    return pts.length > 0 ? `M ${pts.join(' L ')}` : '';
  }, [chartData, maxTemp]);

  const tempAreaPath = useMemo(() => {
    const pts = chartData
      .map((d, i) => (d.temp !== undefined ? `${getX(i)},${getYTemp(d.temp)}` : null))
      .filter((p) => p !== null);
    if (pts.length === 0) return '';
    const bottomY = height - paddingBottom;
    return `M ${getX(0)},${bottomY} L ${pts.join(' L ')} L ${getX(chartData.length - 1)},${bottomY} Z`;
  }, [chartData, maxTemp]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement, MouseEvent>) => {
    if (chartData.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    const xRatio = (mouseX - paddingLeft) / chartWidth;
    let index = Math.round(xRatio * (chartData.length - 1));
    if (index < 0) index = 0;
    if (index >= chartData.length) index = chartData.length - 1;

    setHoveredIndex(index);
  };

  const hoveredDataPoint = hoveredIndex !== null ? chartData[hoveredIndex] : null;

  return (
    <div
      className={`min-h-screen font-sans antialiased transition-colors duration-300 ${
        isDark ? 'bg-[#0F172A] text-slate-100' : 'bg-slate-50 text-slate-800'
      }`}
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {/* Sidebar Toggle Button */}
      {!sidebarOpen && (
        <button
          onClick={() => setSidebarOpen(true)}
          className={`fixed bottom-6 left-6 z-40 p-3.5 rounded-full shadow-2xl border transition-all duration-300 hover:scale-110 active:scale-95 hover:shadow-blue-500/25 ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-blue-400 hover:bg-slate-700 hover:text-blue-300 shadow-slate-950/80'
              : 'bg-white border-slate-200 text-blue-600 hover:bg-slate-50 hover:text-blue-500'
          }`}
          title="Mở menu điều hướng"
        >
          <Menu size={22} />
        </button>
      )}

      {/* Navigation Sidebar */}
      <DashboardSidebar
        activeTab="history"
        isDark={isDark}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onOpen={() => setSidebarOpen(true)}
      />

      {/* Main Container */}
      <div
        className={`pl-0 ${
          sidebarOpen ? 'md:pl-64' : 'md:pl-0'
        } min-h-screen flex flex-col transition-[padding-left] duration-300 ease-in-out`}
      >
        {/* Header Bar */}
        <header
          className={`h-16 flex items-center justify-between px-4 md:px-8 border-b transition-colors duration-300 ${
            isDark ? 'bg-[#1E293B] border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <Layers className={isDark ? 'text-blue-500' : 'text-blue-600'} size={20} />
            <h1
              className={`text-sm md:text-lg font-bold uppercase tracking-wide truncate max-w-[220px] sm:max-w-none ${
                isDark ? 'text-slate-100' : 'text-slate-800'
              }`}
            >
              Lịch sử sự cố & Trạng thái thời điểm – {user?.building?.name || 'Building A'}
            </h1>
          </div>

          <div className="flex items-center gap-4 md:gap-6">
            <SwitchTheme />

            <div
              className={`flex items-center gap-3 px-3 py-1.5 rounded-xl border ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="h-7 w-7 rounded-lg flex items-center justify-center text-xs font-bold text-white bg-blue-600">
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="text-left leading-none hidden sm:block">
                <span className="block text-xs font-bold">{user?.name || 'User'}</span>
                <span className="text-[9px] uppercase tracking-wider opacity-75">
                  {user?.role || 'Operator'}
                </span>
              </div>
            </div>

            <button
              onClick={logout}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                isDark
                  ? 'border-slate-800 hover:bg-rose-950/20 hover:text-rose-400 hover:border-rose-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Đăng xuất"
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </header>

        {/* Dashboard Workspace */}
        <main className="flex-1 p-4 md:p-6 space-y-6">

          {/* KPI Stat Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`p-4 rounded-2xl border shadow-soft transition-all duration-300 ${
              isDark ? 'bg-[#1E293B] border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold opacity-75">Tổng Lượt Sự Cố / Đo</span>
                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                  <Activity size={16} />
                </div>
              </div>
              <p className="text-xl md:text-2xl font-extrabold mt-2">{stats.totalLogs}</p>
              <p className="text-[10px] opacity-60 mt-1">Từ các bản ghi đã gom nhóm</p>
            </div>

            <div className={`p-4 rounded-2xl border shadow-soft transition-all duration-300 ${
              isDark ? 'bg-[#1E293B] border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold opacity-75">Dấu Hiệu Cháy (Danger)</span>
                <div className={`p-2 rounded-lg ${stats.dangers > 0 ? 'bg-rose-500/10 text-rose-500 animate-pulse' : 'bg-emerald-500/10 text-emerald-500'}`}>
                  <AlertTriangle size={16} />
                </div>
              </div>
              <p className={`text-xl md:text-2xl font-extrabold mt-2 ${stats.dangers > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>{stats.dangers}</p>
              <p className="text-[10px] opacity-60 mt-1">Lượt ghi nhận cảnh báo cháy</p>
            </div>

            <div className={`p-4 rounded-2xl border shadow-soft transition-all duration-300 ${
              isDark ? 'bg-[#1E293B] border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold opacity-75">Nhiệt Độ Trung Bình</span>
                <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500">
                  <Thermometer size={16} />
                </div>
              </div>
              <p className="text-xl md:text-2xl font-extrabold mt-2 text-cyan-500">{stats.avgTemp} °C</p>
              <p className="text-[10px] opacity-60 mt-1">Ngưỡng nguy hiểm: 50 °C</p>
            </div>

            <div className={`p-4 rounded-2xl border shadow-soft transition-all duration-300 ${
              isDark ? 'bg-[#1E293B] border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold opacity-75">Mức Khói MQ2 Trung Bình</span>
                <div className="p-2 rounded-lg bg-orange-500/10 text-orange-500">
                  <Flame size={16} />
                </div>
              </div>
              <p className="text-xl md:text-2xl font-extrabold mt-2 text-orange-500">{stats.avgMq2} ppm</p>
              <p className="text-[10px] opacity-60 mt-1">Ngưỡng nguy hiểm: 600 ppm</p>
            </div>
          </div>

          {/* Split Screen Core Layout: LEFT (Incident Log Table) & RIGHT (Map + Node Info + Chart) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* LEFT COLUMN: Incident Log Table */}
            <div className={`lg:col-span-4 xl:col-span-4 p-5 rounded-3xl border shadow-soft flex flex-col space-y-4 transition-colors duration-300 ${
              isDark ? 'bg-[#1E293B] border-slate-800' : 'bg-white border-slate-200'
            }`}>
              {/* Header */}
              <div className="flex items-center justify-between border-b pb-3 border-inherit">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span>
                  </span>
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                    <span>Sự cố / Dấu hiệu cháy</span>
                  </h2>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-rose-500/15 text-rose-500 border border-rose-500/30">
                  {filteredIncidents.length} bản ghi
                </span>
              </div>

              {/* Left Filters */}
              <div className="space-y-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={leftSearch}
                    onChange={(e) => setLeftSearch(e.target.value)}
                    placeholder="Tìm tên Node / Phòng..."
                    className={`w-full pl-9 pr-3 py-1.5 rounded-xl border text-xs font-semibold focus:outline-none transition-all ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-rose-500'
                        : 'bg-slate-50 border-slate-200 text-slate-700 focus:border-rose-500'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={leftStatusFilter}
                    onChange={(e) => setLeftStatusFilter(e.target.value as 'danger' | 'all')}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold focus:outline-none transition-all ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500'
                        : 'bg-slate-50 border-slate-200 text-slate-700 focus:border-blue-600'
                    }`}
                  >
                    <option value="danger">🔥 Dấu hiệu cháy (Danger)</option>
                    <option value="all">Tất cả bản ghi</option>
                  </select>

                  <select
                    value={leftFloorFilter}
                    onChange={(e) => setLeftFloorFilter(e.target.value)}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold focus:outline-none transition-all ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500'
                        : 'bg-slate-50 border-slate-200 text-slate-700 focus:border-blue-600'
                    }`}
                  >
                    <option value="all">Tất cả các Tầng</option>
                    {floors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  onClick={() => fetchHistory()}
                  disabled={loadingHistory}
                  className={`flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-xl border transition-all ${
                    isDark
                      ? 'border-slate-800 hover:bg-slate-800 text-slate-300'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <RefreshCw size={12} className={loadingHistory ? 'animate-spin' : ''} />
                  <span>Tải lại</span>
                </button>

                <button
                  onClick={exportToCSV}
                  className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold text-white rounded-xl bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                >
                  <FileSpreadsheet size={12} />
                  <span>Xuất CSV</span>
                </button>
              </div>

              {/* Incident Items List */}
              <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                {loadingHistory ? (
                  <div className="py-12 text-center text-xs opacity-60">
                    <RefreshCw size={20} className="animate-spin inline-block mb-2 text-rose-500" />
                    <p>Đang quét lịch sử sự cố...</p>
                  </div>
                ) : paginatedIncidents.length === 0 ? (
                  <div className="py-12 text-center text-xs opacity-60 border border-dashed rounded-2xl p-4">
                    <ShieldCheck size={28} className="inline-block mb-1 text-emerald-500" />
                    <p className="font-semibold">Không tìm thấy bản ghi sự cố khớp bộ lọc</p>
                  </div>
                ) : (
                  paginatedIncidents.map((incident) => {
                    const isSelected = selectedIncident?.id === incident.id;

                    return (
                      <div
                        key={incident.id}
                        onClick={() => {
                          setSelectedIncident(incident);
                          if (incident.floorId) {
                            setSelectedFloor(incident.floorId);
                          }
                        }}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer select-none group relative ${
                          isSelected
                            ? isDark
                              ? 'bg-rose-950/40 border-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.3)] ring-1 ring-rose-500'
                              : 'bg-rose-50 border-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.2)] ring-1 ring-rose-500'
                            : incident.isDanger
                            ? isDark
                              ? 'bg-slate-900/80 border-rose-900/60 hover:border-rose-500/80 hover:bg-rose-950/20'
                              : 'bg-white border-rose-200 hover:border-rose-400 hover:bg-rose-50/50'
                            : isDark
                            ? 'bg-slate-900/50 border-slate-800 hover:border-slate-700 hover:bg-slate-800/50'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`p-1 rounded-lg shrink-0 ${
                                incident.isDanger
                                  ? 'bg-rose-500/20 text-rose-500 animate-pulse'
                                  : 'bg-emerald-500/20 text-emerald-500'
                              }`}
                            >
                              {incident.isDanger ? <Flame size={14} /> : <ShieldCheck size={14} />}
                            </span>
                            <h3 className="text-xs font-extrabold truncate group-hover:text-rose-500 transition-colors">
                              {incident.roomName}
                            </h3>
                          </div>
                          <span
                            className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                              incident.isDanger
                                ? 'bg-rose-500 text-white font-mono shadow-sm'
                                : 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30'
                            }`}
                          >
                            {incident.isDanger ? 'DẤU HIỆU CHÁY' : 'AN TOÀN'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[10px] opacity-75 mt-2 pt-1 border-t border-slate-500/10">
                          <span className="font-semibold">{incident.floorName}</span>
                          <span className="font-mono flex items-center gap-1">
                            <Clock size={10} />
                            {formatVietnamDateTime(incident.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between mt-2 text-[11px] font-mono">
                          <div className="flex items-center gap-3">
                            {incident.tempVal !== undefined && (
                              <span
                                className={`flex items-center gap-1 font-bold ${
                                  incident.tempStatus === 'danger' || incident.tempVal >= 50
                                    ? 'text-rose-500'
                                    : 'text-cyan-500'
                                }`}
                              >
                                <Thermometer size={11} />
                                {incident.tempVal} °C
                              </span>
                            )}

                            {incident.mq2Val !== undefined && (
                              <span
                                className={`flex items-center gap-1 font-bold ${
                                  incident.mq2Status === 'danger' || incident.mq2Val >= 600
                                    ? 'text-rose-500'
                                    : 'text-orange-500'
                                }`}
                              >
                                <Flame size={11} />
                                {incident.mq2Val} ppm
                              </span>
                            )}
                          </div>

                          <span className="text-[10px] font-bold text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                            Xem vị trí <ArrowRight size={10} />
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Left Pagination */}
              {pageCount > 1 && (
                <div className="flex items-center justify-between border-t pt-3 border-inherit text-xs">
                  <span className="text-[10px] opacity-60">
                    Trang {currentPage} / {pageCount}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className={`p-1 rounded-lg border text-xs disabled:opacity-30 ${
                        isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
                      disabled={currentPage === pageCount}
                      className={`p-1 rounded-lg border text-xs disabled:opacity-30 ${
                        isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Map View + Snapshot Info Table + Trend Graph */}
            <div className="lg:col-span-8 xl:col-span-8 space-y-6">

              {/* 1. Selected Incident Detail Header Banner */}
              {selectedIncident ? (
                <div
                  className={`p-4 rounded-3xl border shadow-soft flex flex-wrap items-center justify-between gap-4 transition-all duration-300 ${
                    selectedIncident.isDanger
                      ? isDark
                        ? 'bg-rose-950/30 border-rose-800/80 text-rose-100'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                      : isDark
                      ? 'bg-slate-900/90 border-slate-800'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-rose-500 text-white font-mono shadow-sm animate-pulse">
                        {selectedIncident.isDanger ? '🔥 DẤU HIỆU CHÁY' : 'BẢN GHI ĐO'}
                      </span>
                      <h2 className="text-sm font-black uppercase tracking-wider">
                        Vị Trí: {selectedIncident.roomName} – {selectedIncident.floorName}
                      </h2>
                    </div>
                    <p className="text-xs opacity-80 flex items-center gap-2">
                      <Clock size={12} className="shrink-0" />
                      <span>Thời điểm sự cố: <strong className="font-mono font-bold">{formatVietnamDateTime(selectedIncident.createdAt)}</strong></span>
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono font-extrabold">
                    {selectedIncident.tempVal !== undefined && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-500">
                        <Thermometer size={14} />
                        <span>Nhiệt độ: {selectedIncident.tempVal} °C</span>
                      </div>
                    )}

                    {selectedIncident.mq2Val !== undefined && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-500">
                        <Flame size={14} />
                        <span>Khói: {selectedIncident.mq2Val} ppm</span>
                      </div>
                    )}

                    <button
                      onClick={() => setSelectedIncident(null)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold font-sans bg-blue-600 hover:bg-blue-700 text-white transition shadow-sm"
                      title="Xem dữ liệu thời gian thực hiện tại"
                    >
                      🔄 Về thời gian thực
                    </button>
                  </div>
                </div>
              ) : null}

              {/* 2. Interactive Floor Map + LED Wire Evacuation Route */}
              <div
                className={`p-4 rounded-3xl border shadow-soft transition-all duration-300 ${
                  isDark ? 'bg-[#1E293B] border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <MapIcon size={16} className="text-blue-500" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-500">
                      Sơ đồ tầng {getFloorName(selectedFloor)} – Thời điểm sự cố
                    </h3>
                  </div>

                  {evacuationActive && safePath && (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-500 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30 animate-pulse">
                      <Zap size={12} />
                      <span>Dây đèn LED chỉ dẫn đường thoát nạn đang phát sáng</span>
                    </div>
                  )}
                </div>

                <div className="h-[460px] w-full rounded-2xl overflow-hidden relative">
                  {loadingPlan ? (
                    <div className="h-full w-full flex items-center justify-center">
                      <RefreshCw size={24} className="animate-spin text-blue-500" />
                    </div>
                  ) : (
                    <FloorPlanViewer
                      floorId={selectedFloor}
                      objects={objects}
                      sensors={snapshotSensors}
                      safePath={safePath}
                      onRoomSelect={(sensorId) => {
                        const clicked = snapshotSensors.find((s) => s.device_id === sensorId || sensorDeviceMatchesNode(s.device_id, sensorId));
                        if (clicked && clicked.room_name) {
                          const matchingInc = incidentLogs.find((i) => i.roomName === clicked.room_name);
                          if (matchingInc) setSelectedIncident(matchingInc);
                        }
                      }}
                      selectedStartRoomId={selectedNodeObjectId}
                      evacuationActive={evacuationActive}
                      isDark={isDark}
                      canvasWidth={canvasWidth}
                      canvasHeight={canvasHeight}
                      dangerSensors={snapshotSensors.filter((s) => s.latest_status === 'danger')}
                      floors={floors}
                    />
                  )}
                </div>
              </div>



              {/* 4. Dual-Axis Historical Trend Chart */}
              {activeChartRoom && (
                <div
                  className={`p-6 rounded-3xl border shadow-soft transition-colors duration-300 relative ${
                    isDark ? 'bg-[#1E293B] border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4 mb-4 border-inherit">
                    <div>
                      <h3 className="text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                        <Activity size={16} className="text-blue-500" />
                        <span>Đồ Thị Diễn Biến Đo Đạc: {activeChartRoom}</span>
                      </h3>
                      <p className="text-[10px] opacity-60">
                        Vẽ sự tương quan giữa nồng độ khói (MQ2) và nhiệt độ của node cảm biến được chọn
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <div
                        className={`flex items-center gap-1 p-1 rounded-xl border ${
                          isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
                        }`}
                      >
                        <Clock size={12} className="ml-1.5 mr-0.5 opacity-60" />
                        {(['1h', '6h', '12h', '24h', 'all'] as const).map((range) => (
                          <button
                            key={range}
                            type="button"
                            onClick={() => setChartTimeRange(range)}
                            className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                              chartTimeRange === range
                                ? 'bg-blue-600 text-white shadow-sm'
                                : isDark
                                ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                            }`}
                          >
                            {range === '1h'
                              ? '1h'
                              : range === '6h'
                              ? '6h'
                              : range === '12h'
                              ? '12h'
                              : range === '24h'
                              ? '24h'
                              : 'Tất cả'}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-4 text-[10px] font-semibold">
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-0.5 bg-orange-500 inline-block rounded-full"></span>
                          <span className="text-orange-500">Khói MQ2 (ppm)</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-0.5 bg-cyan-500 inline-block rounded-full"></span>
                          <span className="text-cyan-500">Nhiệt độ (°C)</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {chartData.length === 0 ? (
                    <div className="h-56 w-full flex flex-col items-center justify-center border border-dashed rounded-2xl opacity-60">
                      <Flame size={32} className="text-slate-400 mb-2 animate-pulse" />
                      <span className="text-xs font-semibold">Chưa có đủ dữ liệu lịch sử để vẽ biểu đồ</span>
                    </div>
                  ) : (
                    <div className="relative w-full overflow-hidden">
                      <svg
                        ref={svgRef}
                        viewBox={`0 0 ${width} ${height}`}
                        className="w-full h-auto overflow-visible select-none"
                        onMouseMove={handleMouseMove}
                        onMouseLeave={() => setHoveredIndex(null)}
                      >
                        <defs>
                          <linearGradient id="mq2Grad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#f97316" stopOpacity="0.25" />
                            <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
                          </linearGradient>
                          <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.25" />
                            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>

                        {/* Gridlines */}
                        {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
                          const y = height - paddingBottom - pct * chartHeight;
                          return (
                            <g key={i}>
                              <line
                                x1={paddingLeft}
                                y1={y}
                                x2={width - paddingRight}
                                y2={y}
                                stroke={isDark ? '#334155' : '#e2e8f0'}
                                strokeWidth={1}
                                strokeDasharray="4,4"
                                opacity={0.6}
                              />
                              <text x={paddingLeft - 8} y={y + 3} textAnchor="end" fontSize={9} fill="#f97316">
                                {Math.round(pct * maxMq2)}
                              </text>
                              <text x={width - paddingRight + 8} y={y + 3} textAnchor="start" fontSize={9} fill="#06b6d4">
                                {Math.round(pct * maxTemp)}
                              </text>
                            </g>
                          );
                        })}

                        {/* Paths */}
                        {mq2AreaPath && <path d={mq2AreaPath} fill="url(#mq2Grad)" />}
                        {tempAreaPath && <path d={tempAreaPath} fill="url(#tempGrad)" />}
                        {mq2Path && <path d={mq2Path} fill="none" stroke="#f97316" strokeWidth={2.5} />}
                        {tempPath && <path d={tempPath} fill="none" stroke="#06b6d4" strokeWidth={2.5} />}

                        {/* Selected Incident Marker Line */}
                        {selectedIncident && (
                          (() => {
                            const targetTs = safeParseDate(selectedIncident.createdAt).getTime();
                            let closestIdx = 0;
                            let minDiff = Infinity;
                            chartData.forEach((d, idx) => {
                              const diff = Math.abs(safeParseDate(d.time).getTime() - targetTs);
                              if (diff < minDiff) {
                                minDiff = diff;
                                closestIdx = idx;
                              }
                            });

                            const markerX = getX(closestIdx);
                            return (
                              <g>
                                <line
                                  x1={markerX}
                                  y1={paddingTop}
                                  x2={markerX}
                                  y2={height - paddingBottom}
                                  stroke="#ef4444"
                                  strokeWidth={2}
                                  strokeDasharray="3,3"
                                />
                                <circle cx={markerX} cy={paddingTop + 5} r={4} fill="#ef4444" />
                              </g>
                            );
                          })()
                        )}

                        {/* Hover vertical line */}
                        {hoveredIndex !== null && (
                          <line
                            x1={getX(hoveredIndex)}
                            y1={paddingTop}
                            x2={getX(hoveredIndex)}
                            y2={height - paddingBottom}
                            stroke={isDark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)'}
                            strokeWidth={1.5}
                          />
                        )}
                      </svg>

                      {/* Tooltip */}
                      {hoveredIndex !== null && hoveredDataPoint && (
                        <div
                          className={`absolute pointer-events-none p-3 rounded-2xl border shadow-2xl backdrop-blur-md transition-all duration-150 z-30 ${
                            isDark ? 'bg-slate-900/95 border-slate-800 text-slate-100' : 'bg-white/95 border-slate-200 text-slate-800'
                          }`}
                          style={{
                            left: `${Math.min(Math.max(10, (getX(hoveredIndex) / width) * 100), 82)}%`,
                            top: '10%',
                            transform: 'translateX(-50%)',
                          }}
                        >
                          <p className="text-[10px] font-bold opacity-60 flex items-center gap-1">
                            <Calendar size={10} />
                            <span>{formatVietnamDateTime(hoveredDataPoint.time)}</span>
                          </p>
                          <p className="text-xs font-extrabold mt-0.5 text-blue-500">{activeChartRoom}</p>
                          <div className="mt-1 space-y-1 text-xs font-semibold">
                            {hoveredDataPoint.mq2 !== undefined && (
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-orange-500">Khói MQ2:</span>
                                <span className="font-mono">{hoveredDataPoint.mq2} ppm</span>
                              </div>
                            )}
                            {hoveredDataPoint.temp !== undefined && (
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-cyan-500">Nhiệt độ:</span>
                                <span className="font-mono">{hoveredDataPoint.temp} °C</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
