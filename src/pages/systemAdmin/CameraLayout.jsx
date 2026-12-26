import LoadingState from '../../components/common/LoadingState';
import useConfirm from '../../hooks/useConfirm';
import {
  Activity,
  PlayCircle,
  Camera,
  ImagePlus,
  Layers3,
  LayoutGrid,
  Move,
  RotateCcw,
  Save,
  Trash2,
  Wifi,
  WifiOff,

} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import DeviceConnectionHistoryPanel from "../../components/devices/DeviceConnectionHistoryPanel";
import PageHeading from "../../components/common/PageHeading";
import KpiTiles from "../../components/report/KpiTiles";
import { CAMERA_TYPES } from "../../mocks/cameraMock";
import { getCampusMap } from "../../service/campusService";
import {
  deleteFloorPlan,
  getDevices,
  getFloorPlanImage,
  getFloorPlans,
  getRooms,
  getZones,
  saveCameraLayout,
  uploadFloorPlan,
} from "../../service/sysAdminServices";
import {
  BLOCK_STYLE,
  PLAN_W as W,
  buildPlan,
  placeCameras,
  savedLayout,
  zoneFloorKey,
} from "../../utils/floorPlan";
import { floorKeyLabel } from "../../utils/zoneGroups";
import { btnGhost, btnPrimary, errorBoxCls, pageCls } from "../../components/common/uiClasses";
import "./CameraLayout.css";

// 2.2.4 Sơ đồ lắp đặt camera theo tầng.
// Thật (BE): zone (building/floor), phòng (areaName), camera theo zone (campus map), trạng thái camera.
// Vị trí + hướng camera lưu BE (PUT /iot-devices/layout → metadata_json.layout theo floor_key).
// Mặt bằng: ảnh bản vẽ của tầng nếu đã tải lên (PUT /iot-devices/layout/floor-plan), không thì
// FE tự vẽ từ danh sách zone/phòng.

// Ảnh bản vẽ Final KTL (public/floor-plans) — dùng khi tầng chưa có ảnh tải lên. Ảnh tải lên ưu tiên.
const GATE_FLOOR_KEY = "Khuôn viên - Cổng";
const fp = (file, width, height, note) => ({
  url: `${process.env.PUBLIC_URL || ""}/floor-plans/${file}`,
  width,
  height,
  note,
  isDefault: true,
});
export const DEFAULT_FLOOR_PLANS = {
  "A1 - Tầng G": fp("A1-G.png", 2356, 785),
  "A1 - Tầng 1": fp("A1-1.png", 2356, 597),
  "A1 - Tầng 2": fp("A1-1.png", 2356, 597, "Chưa có bản vẽ lầu 2 — tạm dùng mặt bằng lầu 1"),
  "A2 - Tầng 1": fp("A2-1.png", 1686, 884),
  "B1 - Tầng G": fp("B1-G.png", 2978, 1178),
  [GATE_FLOOR_KEY]: fp("campus-gates.png", 1980, 1530),
};
/**
 * Khoá tầng: mọi zone cổng → tầng ảo "Khuôn viên - Cổng"; tòa bỏ tiền tố "KTL." để zone cũ
 * (KTL.A1) và zone import (A1) cùng 1 tầng, khớp ảnh bản vẽ.
 */
const floorKeyOf = (z) => {
  if (z.zone_type === "gate") return GATE_FLOOR_KEY;
  if (!z.building || !z.floor) return null;
  const b = String(z.building).trim().replace(/^KTL[.\s-]*/i, "").toUpperCase();
  return zoneFloorKey({ building: b, floor: String(z.floor).toUpperCase() });
};

const PLAN_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PLAN_MAX_BYTES = 10 * 1024 * 1024;

/** Đọc kích thước thật (px) của ảnh để BE lưu tỉ lệ khung. */
const readImageSize = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không đọc được ảnh mặt bằng."));
    };
    img.src = url;
  });

const STATUS_COLOR = {
  online: "#22c55e",
  offline: "#ef4444",
  maintenance: "#f59e0b",
  disabled: "#94a3b8",
};
const STATUS_LABEL = {
  online: "Online",
  offline: "Offline",
  maintenance: "Bảo trì",
  disabled: "Vô hiệu",
};
const TYPE_LABEL = {
  ip_camera: "Camera AI",
  door_camera: "Camera vào/ra",
  room_camera: "Camera phòng",
  anpr_camera: "Camera biển số",
};

/** Hình quạt góc nhìn 60°, bán kính r, hướng angle (độ). */
const fovPath = (angle, r = 80, spread = 30) => {
  const rad = (d) => (d * Math.PI) / 180;
  const a1 = rad(angle - spread);
  const a2 = rad(angle + spread);
  return `M0,0 L${r * Math.cos(a1)},${r * Math.sin(a1)} A${r},${r} 0 0,1 ${r * Math.cos(a2)},${r * Math.sin(a2)} Z`;
};

// BE giới hạn limit tối đa 100/trang → tải đủ mọi trang, không thì camera/zone/phòng sau trang 1 bị mất khỏi sơ đồ.
const fetchAllPages = async (fn) => {
  const first = await fn({ limit: 100, page: 1 });
  const totalPages = Number(first?.meta?.totalPages) || 1;
  if (totalPages <= 1) return first;
  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, i) => fn({ limit: 100, page: i + 2 })),
  );
  const items = (r) => (Array.isArray(r?.data) ? r.data : r?.data?.items || []);
  return { ...first, data: [first, ...rest].flatMap(items) };
};

/** readOnly: bản chỉ xem cho bảo vệ — ẩn chỉnh vị trí/ảnh mặt bằng và link sang trang quản trị. */
const CameraLayout = ({ readOnly = false }) => {
  const [confirm, confirmDialog] = useConfirm();
  const [zones, setZones] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [devices, setDevices] = useState([]);
  const [zoneCameras, setZoneCameras] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [floor, setFloor] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [positions, setPositions] = useState({});
  const [dirty, setDirty] = useState(false);
  const [dragId, setDragId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [historyDevice, setHistoryDevice] = useState(null);
  const [floorPlans, setFloorPlans] = useState({});
  const [planImageUrl, setPlanImageUrl] = useState(null);
  const [showBlocks, setShowBlocks] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  // Lọc theo chú thích: null = tất cả; 'anpr' = camera biển số; còn lại = mã trạng thái.
  const [legendFilter, setLegendFilter] = useState(null);
  const toggleLegend = (k) => setLegendFilter((cur) => (cur === k ? null : k));
  const matchLegend = (d) =>
    !legendFilter ||
    (legendFilter === "anpr"
      ? d.device_type === "anpr_camera"
      : d.status === legendFilter);
  const svgRef = useRef(null);
  const planInputRef = useRef(null);

  const loadFloorPlans = useCallback(async () => {
    try {
      const res = await getFloorPlans();
      setFloorPlans(
        Object.fromEntries((res?.data || []).map((p) => [p.floorKey, p])),
      );
    } catch {
      // Không có ảnh mặt bằng thì vẫn dùng mặt bằng tự vẽ.
      setFloorPlans({});
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    loadFloorPlans();
    try {
      const [zRes, rRes, dRes, mRes] = await Promise.all([
        fetchAllPages(getZones),
        fetchAllPages(getRooms),
        fetchAllPages(getDevices),
        getCampusMap(),
      ]);
      const list = (res) =>
        Array.isArray(res?.data) ? res.data : res?.data?.items || [];
      setZones(list(zRes).filter((z) => z.status !== "inactive"));
      setRooms(list(rRes));
      setDevices(list(dRes));
      const byZone = {};
      (mRes?.data?.zones || []).forEach((z) => {
        byZone[z.zoneId] = (z.cameras || []).map((c) => c.deviceId);
      });
      setZoneCameras(byZone);
    } catch (err) {
      setError(
        err?.error?.message || err?.message || "Không tải được dữ liệu sơ đồ.",
      );
    } finally {
      setLoading(false);
    }
  }, [loadFloorPlans]);

  useEffect(() => {
    load();
  }, [load]);

  const deviceById = useMemo(
    () => Object.fromEntries(devices.map((d) => [d.id, d])),
    [devices],
  );

  // Danh sách tầng: từ zone (Tòa + tầng) và phòng (areaName cùng dạng "Tòa A - Tầng 1").
  const floors = useMemo(() => {
    const map = new Map();
    const ensure = (key) => {
      if (!map.has(key)) map.set(key, { key, zones: [], rooms: [] });
      return map.get(key);
    };
    zones.forEach((z) => {
      const key = floorKeyOf(z);
      if (key) ensure(key).zones.push(z);
    });
    rooms.forEach((r) => {
      if (r.areaName && map.has(r.areaName)) ensure(r.areaName).rooms.push(r);
    });
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key, "vi"));
  }, [zones, rooms]);

  const current = floors.find((f) => f.key === floor) || floors[0];
  const uploadedPlan = current ? floorPlans[current.key] : null;
  const currentPlan =
    uploadedPlan || (current ? DEFAULT_FLOOR_PLANS[current.key] : null) || null;

  // Ảnh mặt bằng cần token → tải qua request thành blob URL; thu hồi khi đổi tầng/ảnh.
  useEffect(() => {
    if (!currentPlan) {
      setPlanImageUrl(null);
      return undefined;
    }
    if (currentPlan.isDefault) {
      setPlanImageUrl(currentPlan.url);
      return undefined;
    }
    let url = null;
    let cancelled = false;
    getFloorPlanImage(currentPlan.floorKey)
      .then((res) => {
        if (cancelled || !res?.isBlob) return;
        url = URL.createObjectURL(res.data);
        setPlanImageUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPlanImageUrl(null);
      });
    return () => {
      cancelled = true;
      setPlanImageUrl(null);
      if (url) URL.revokeObjectURL(url);
    };
  }, [currentPlan]);

  const handlePlanFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !current) return;
    if (!PLAN_TYPES.includes(file.type)) {
      setError("Ảnh mặt bằng phải là JPG, PNG hoặc WEBP.");
      return;
    }
    if (file.size > PLAN_MAX_BYTES) {
      setError("Ảnh mặt bằng tối đa 10MB.");
      return;
    }
    setPlanBusy(true);
    setError(null);
    try {
      const { width, height } = await readImageSize(file);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("floor_key", current.key);
      fd.append("width", String(width));
      fd.append("height", String(height));
      const res = await uploadFloorPlan(fd);
      if (!res?.success) throw new Error(res?.error?.message || res?.message);
      await loadFloorPlans();
    } catch (err) {
      setError(
        err?.error?.message || err?.message || "Không tải được ảnh mặt bằng.",
      );
    } finally {
      setPlanBusy(false);
    }
  };

  const handleRemovePlan = async () => {
    if (
      !current ||
      !(await confirm({ message: `Xóa ảnh mặt bằng của "${floorKeyLabel(current.key)}"?`, confirmLabel: 'Xóa' }))
    )
      return;
    setPlanBusy(true);
    setError(null);
    try {
      const res = await deleteFloorPlan(current.key);
      if (!res?.success) throw new Error(res?.error?.message || res?.message);
      await loadFloorPlans();
    } catch (err) {
      setError(
        err?.error?.message || err?.message || "Không xóa được ảnh mặt bằng.",
      );
    } finally {
      setPlanBusy(false);
    }
  };

  // Vị trí đã lưu của tầng hiện tại (metadata_json.layout của từng camera).
  const savedPositions = useMemo(() => {
    return current ? savedLayout(devices, current.key) : {};
  }, [devices, current]);

  useEffect(() => {
    setPositions(savedPositions);
    setDirty(false);
  }, [savedPositions]);

  useEffect(() => {
    setSelectedId(null);
  }, [current]);

  // Ghi lại layout vào danh sách thiết bị cục bộ sau khi BE lưu thành công.
  const applyLayout = (layoutById) =>
    setDevices((list) =>
      list.map((d) => {
        if (!(d.id in layoutById)) return d;
        const meta = { ...(d.metadata_json || {}) };
        if (layoutById[d.id]) meta.layout = layoutById[d.id];
        else delete meta.layout;
        return { ...d, metadata_json: meta };
      }),
    );

  const handleReset = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await saveCameraLayout({
        floor_key: current.key,
        reset: true,
      });
      if (!res?.success) throw new Error(res?.error?.message || res?.message);
      applyLayout(
        Object.fromEntries(Object.keys(savedPositions).map((id) => [id, null])),
      );
    } catch (err) {
      setError(
        err?.error?.message || err?.message || "Không thể đặt lại vị trí.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const list = Object.entries(positions).map(([id, p]) => ({
        device_id: id,
        x: Math.round(p.x),
        y: Math.round(p.y),
        angle: ((Math.round(p.angle) % 360) + 360) % 360,
      }));
      const res = await saveCameraLayout({
        floor_key: current.key,
        positions: list,
      });
      if (!res?.success) throw new Error(res?.error?.message || res?.message);
      applyLayout(
        Object.fromEntries(
          list.map((p) => [
            p.device_id,
            { floor_key: current.key, x: p.x, y: p.y, angle: p.angle },
          ]),
        ),
      );
      setEditMode(false);
    } catch (err) {
      setError(err?.error?.message || err?.message || "Không thể lưu vị trí.");
    } finally {
      setSaving(false);
    }
  };

  // Có ảnh mặt bằng: khung vẽ rộng W, cao theo đúng tỉ lệ ảnh; khối khu vực chỉ còn để tham chiếu.
  const plan = useMemo(() => {
    const base = current
      ? buildPlan(current.zones, current.rooms)
      : { blocks: [], height: 300 };
    if (!currentPlan) return base;
    return {
      ...base,
      height: Math.round((W * currentPlan.height) / currentPlan.width),
    };
  }, [current, currentPlan]);

  // Camera của tầng: camera theo zone (campus map) + camera gán phòng (room_id).
  const placed = useMemo(() => {
    // Khung ảnh mặt bằng có thể thấp hơn mặt bằng tự vẽ: giữ camera trong khung để còn kéo được.
    return placeCameras(plan, zoneCameras, devices, positions).map((c) => ({
      ...c,
      y: Math.min(c.y, plan.height - 12),
    }));
  }, [plan, zoneCameras, devices, positions]);

  const toSvg = (e) => {
    const pt = svgRef.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svgRef.current.getScreenCTM().inverse());
    return {
      x: Math.round(Math.min(W, Math.max(0, p.x))),
      y: Math.round(Math.min(plan.height, Math.max(0, p.y))),
    };
  };

  const updatePos = (id, patch) => {
    const cam = placed.find((c) => c.device.id === id);
    setPositions((p) => ({
      ...p,
      [id]: { x: cam.x, y: cam.y, angle: cam.angle, ...p[id], ...patch },
    }));
    setDirty(true);
  };

  const selected = placed.find((c) => c.device.id === selectedId);
  const floorStats = (f) => {
    const ids = new Set();
    f.zones.forEach((z) =>
      (zoneCameras[z.id] || []).forEach((id) => ids.add(id)),
    );
    f.rooms.forEach((r) =>
      devices
        .filter(
          (d) => d.room_id === r.roomId && CAMERA_TYPES.includes(d.device_type),
        )
        .forEach((d) => ids.add(d.id)),
    );
    const cams = [...ids].map((id) => deviceById[id]).filter(Boolean);
    return {
      total: cams.length,
      offline: cams.filter((d) => d.status === "offline").length,
    };
  };

  const cameraDevices = useMemo(
    () => devices.filter((device) => CAMERA_TYPES.includes(device.device_type)),
    [devices],
  );
  const cameraStatusItems = [
    {
      key: "total",
      label: "Tổng camera",
      value: cameraDevices.length,
      icon: Camera,
      tone: "blue",
    },
    {
      key: "online",
      label: "Đang trực tuyến",
      value: cameraDevices.filter((device) => device.status === "online").length,
      icon: Wifi,
      tone: "green",
    },
    {
      key: "offline",
      label: "Ngoại tuyến",
      value: cameraDevices.filter((device) => device.status === "offline").length,
      icon: WifiOff,
      tone: "red",
    },
    {
      key: "floors",
      label: "Tầng đã khai báo",
      value: floors.length,
      icon: Layers3,
      tone: "slate",
    },
  ];

  return (
    <div data-page-surface="wide" className={`${pageCls} camera-layout-page animate-fade-in-up`}>
      <div className={`camera-layout-heading border-b border-platinum-tint ${readOnly ? "pb-3" : "pb-5"} flex flex-col md:flex-row md:items-end md:justify-between gap-4`}>
        <div>
          <PageHeading badge="Camera AI" icon={<LayoutGrid className="w-6 h-6 text-action-blue" />} data-page-title className="text-xl font-bold text-midnight-indigo flex items-center gap-2.5">
            Sơ đồ lắp đặt camera
          </PageHeading>
          <p data-page-description className="text-xs text-slate-blue mt-1">
            Vị trí, hướng nhìn và trạng thái camera theo từng tầng.
          </p>
        </div>
        {!readOnly && <div className="camera-layout-actions flex flex-wrap items-center gap-2">
          {editMode ? (
            <>
              <input
                ref={planInputRef}
                type="file"
                accept={PLAN_TYPES.join(",")}
                className="hidden"
                onChange={handlePlanFile}
              />
              <button
                type="button"
                onClick={() => planInputRef.current?.click()}
                disabled={planBusy}
                className={btnGhost}
              >
                <ImagePlus className="w-3.5 h-3.5" />{" "}
                {planBusy
                  ? "Đang xử lý..."
                  : uploadedPlan
                    ? "Thay ảnh mặt bằng"
                    : "Tải ảnh mặt bằng"}
              </button>
              {uploadedPlan && (
                <button
                  type="button"
                  onClick={handleRemovePlan}
                  disabled={planBusy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa ảnh
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
                className={btnGhost}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Về mặc định
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className={btnPrimary}
              >
                <Save className="w-3.5 h-3.5" /> Lưu vị trí{dirty ? " *" : ""}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setEditMode(true)}
              // Vẫn cho vào khi tầng chưa có camera: để tải ảnh mặt bằng trước.
              disabled={!current}
              className={btnGhost}
            >
              <Move className="w-3.5 h-3.5" /> Chỉnh vị trí
            </button>
          )}
        </div>}
      </div>

      <KpiTiles items={cameraStatusItems} maxVisible={4} ariaLabel="Thống kê camera theo trạng thái" />

      {error && (
        <div role="alert" className={errorBoxCls}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20 bg-white rounded-2xl border border-platinum-tint shadow-sm">
          <LoadingState compact />
        </div>
      ) : floors.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-platinum-tint text-sm text-steel-gray">
          Chưa có khu vực nào khai báo Tòa nhà + Tầng.
        </div>
      ) : (
        <div className="camera-layout-workspace">
          <div className="camera-layout-floor-card">
            <div className="camera-layout-card-heading">
              <div>
                <p data-ui-text="label">Tầng</p>
                <span>{floors.length} tầng đã khai báo</span>
              </div>
            </div>
            <div className="camera-layout-floor-list">
            {floors.map((f) => {
              const s = floorStats(f);
              const active = f.key === current.key;
              return (
                <button
                  key={f.key}
                  onClick={() => {
                    setFloor(f.key);
                    setEditMode(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-sm ${active ? "bg-blue-50 text-action-blue font-bold" : "text-midnight-indigo hover:bg-cloud-mist"}`}
                >
                  <span className="truncate">{floorKeyLabel(f.key)}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span data-ui-text="action" className="text-[11px] text-slate-blue tabular-nums">
                      {s.total}
                    </span>
                    {s.offline > 0 && (
                      <span data-ui-text="action" className="px-1.5 rounded bg-red-100 text-red-600 text-[10px] font-bold">
                        {s.offline}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
            </div>
          </div>

          <div className="camera-layout-map-card">
            <div className="camera-layout-card-heading camera-layout-map-heading">
              <div>
                <p data-ui-text="label">Mặt bằng đang xem</p>
                <h2>{floorKeyLabel(current.key)}</h2>
              </div>
              <span className="camera-layout-count">{placed.length} camera</span>
            </div>
            <div className="camera-layout-canvas">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${plan.height}`}
              className={`w-full h-auto select-none ${editMode ? "cursor-crosshair" : ""}`}
              onPointerMove={(e) => dragId && updatePos(dragId, toSvg(e))}
              onPointerUp={() => setDragId(null)}
              onPointerLeave={() => setDragId(null)}
            >
              <rect
                x={1}
                y={1}
                width={W - 2}
                height={plan.height - 2}
                rx={16}
                fill="#fff"
                stroke="#e2e8f0"
                strokeWidth={2}
              />
              {planImageUrl && (
                <image
                  href={planImageUrl}
                  x={0}
                  y={0}
                  width={W}
                  height={plan.height}
                  preserveAspectRatio="none"
                />
              )}
              {(!currentPlan || showBlocks) && plan.blocks.map((b) => {
                const st = BLOCK_STYLE[b.kind];
                return (
                  <g key={b.key} opacity={currentPlan ? 0.55 : 1}>
                    <rect
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx={10}
                      fill={st.fill}
                      stroke={st.stroke}
                      strokeWidth={2}
                    />
                    {/* Tên nằm sát góc dưới-trái; có dòng phụ (mã phòng) thì đẩy tên lên 1 dòng */}
                    <text
                      x={b.x + 10}
                      y={b.y + b.h - (b.sub ? 24 : 10)}
                      fontSize={13}
                      fontWeight={700}
                      fill="#1e1b4b"
                    >
                      {b.label}
                    </text>
                    {b.sub && (
                      <text
                        x={b.x + 10}
                        y={b.y + b.h - 9}
                        fontSize={10}
                        fill="#64748b"
                        fontFamily="monospace"
                      >
                        {b.sub}
                      </text>
                    )}
                  </g>
                );
              })}
              {placed.map((c) => {
                const color =
                  STATUS_COLOR[c.device.status] || STATUS_COLOR.disabled;
                const isSel = c.device.id === selectedId;
                const dimmed = !matchLegend(c.device);
                return (
                  <g
                    key={c.device.id}
                    transform={`translate(${c.x},${c.y})`}
                    opacity={dimmed ? 0.12 : 1}
                    className={editMode ? "cursor-move" : "cursor-pointer"}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(c.device.id);
                      if (editMode) setDragId(c.device.id);
                    }}
                  >
                    <path
                      d={fovPath(c.angle)}
                      fill={color}
                      fillOpacity={isSel ? 0.28 : 0.14}
                      stroke={color}
                      strokeOpacity={0.4}
                    />
                    {c.device.status === "offline" && (
                      <circle r={16} fill="none" stroke={color} strokeWidth={2}>
                        <animate
                          attributeName="r"
                          values="12;20;12"
                          dur="1.6s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="stroke-opacity"
                          values="0.8;0;0.8"
                          dur="1.6s"
                          repeatCount="indefinite"
                        />
                      </circle>
                    )}
                    <circle
                      r={11}
                      fill={color}
                      stroke={
                        c.device.device_type === "anpr_camera"
                          ? "#ea580c"
                          : isSel
                            ? "#1e1b4b"
                            : "#fff"
                      }
                      strokeWidth={3}
                    />
                    <circle r={4} fill="#fff" />
                    {(isSel || editMode) && (
                      <text
                        y={-17}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={700}
                        fill="#1e1b4b"
                        stroke="#fff"
                        strokeWidth={3}
                        paintOrder="stroke"
                      >
                        {c.device.device_code.replace("DEMO-", "")}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            </div>
            <div data-ui-text="secondary" className="camera-layout-legend flex flex-wrap gap-4 text-[11px] text-slate-blue">
              {currentPlan?.note && (
                <span className="text-amber-700 font-semibold">{currentPlan.note}</span>
              )}
              {Object.entries(STATUS_LABEL).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => toggleLegend(k)}
                  aria-pressed={legendFilter === k}
                  title={legendFilter === k ? "Bỏ lọc" : `Chỉ hiện camera ${label.toLowerCase()}`}
                  className={`flex items-center gap-1.5 px-2 py-0.5 -mx-2 rounded-full transition-colors hover:bg-cloud-mist ${legendFilter === k ? "bg-cloud-mist ring-1 ring-action-blue text-midnight-indigo font-semibold" : legendFilter ? "opacity-50" : ""}`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: STATUS_COLOR[k] }}
                  />{" "}
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => toggleLegend("anpr")}
                aria-pressed={legendFilter === "anpr"}
                title={legendFilter === "anpr" ? "Bỏ lọc" : "Chỉ hiện camera biển số"}
                className={`flex items-center gap-1.5 px-2 py-0.5 -mx-2 rounded-full transition-colors hover:bg-cloud-mist ${legendFilter === "anpr" ? "bg-cloud-mist ring-1 ring-action-blue text-midnight-indigo font-semibold" : legendFilter ? "opacity-50" : ""}`}
              >
                <span className="w-2.5 h-2.5 rounded-full border-2 border-orange-600" />{" "}
                Camera biển số
              </button>
              {currentPlan && (
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBlocks}
                    onChange={(e) => setShowBlocks(e.target.checked)}
                    className="w-3.5 h-3.5 accent-action-blue"
                  />
                  Hiện khối khu vực
                </label>
              )}
              <span className="ml-auto text-steel-gray">
                {placed.length === 0
                  ? "Chưa có camera trên tầng này."
                  : editMode
                    ? "Kéo camera để đổi vị trí, chỉnh hướng ở khung bên phải."
                    : "Bấm vào camera để xem chi tiết."}
              </span>
            </div>
          </div>

          <div className="camera-layout-detail-card">
            <div className="camera-layout-card-heading">
              <div>
                <p data-ui-text="label">Chi tiết camera</p>
                <span>{selected ? "Thiết bị đang chọn" : "Chọn camera trên sơ đồ"}</span>
              </div>
            </div>
            {placed.length === 0 ? (
              // Camera chỉ lên sơ đồ khi được gán vào khu vực (campus map) hoặc phòng của tầng.
              <div className="space-y-3">
                <p className="text-sm font-bold text-midnight-indigo">
                  Tầng này chưa có camera
                </p>
                <p className="text-xs text-steel-gray">
                  Camera sẽ hiện trên sơ đồ khi được gán vào một khu vực hoặc
                  phòng thuộc tầng này. Sau đó bấm "Chỉnh vị trí" để đặt đúng
                  vị trí và hướng nhìn.
                </p>
                {!readOnly && <div className="flex flex-col gap-1.5">
                  <Link
                    to="/system-admin/zones"
                    className="text-center px-3 py-2 rounded-xl text-xs font-semibold text-action-blue border border-action-blue/30 hover:bg-blue-50"
                  >
                    Gán camera vào khu vực
                  </Link>
                  <Link
                    to="/system-admin/devices"
                    className="text-center px-3 py-2 rounded-xl text-xs font-semibold text-slate-blue hover:bg-cloud-mist"
                  >
                    Gán camera vào phòng
                  </Link>
                </div>}
              </div>
            ) : !selected ? (
              <p className="text-xs text-steel-gray">
                {placed.length} camera trên tầng này. Chọn 1 camera trên sơ đồ
                để xem trạng thái.
              </p>
            ) : (
              <div className="space-y-3">
                <div>
                  <p data-ui-text="label" className="text-[10px] font-bold uppercase text-slate-blue">
                    {TYPE_LABEL[selected.device.device_type] ||
                      selected.device.device_type}
                  </p>
                  <p data-ui-text="primary" className="text-sm font-bold text-midnight-indigo">
                    {selected.device.device_name}
                  </p>
                  <p data-ui-text="code" className="text-[10px] font-mono text-steel-gray">
                    {selected.device.device_code}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-cloud-mist rounded-lg p-2">
                    <p data-ui-text="secondary" className="text-[10px] text-slate-blue">Trạng thái</p>
                    <p
                      className="font-bold"
                      style={{ color: STATUS_COLOR[selected.device.status] }}
                    >
                      {STATUS_LABEL[selected.device.status] ||
                        selected.device.status}
                    </p>
                  </div>
                  <div className="bg-cloud-mist rounded-lg p-2">
                    <p data-ui-text="secondary" className="text-[10px] text-slate-blue">Vị trí</p>
                    <p className="font-bold text-midnight-indigo truncate">
                      {selected.block.label}
                    </p>
                  </div>
                </div>
                <p data-ui-text="secondary" className="text-[11px] text-slate-blue">
                  IP:{" "}
                  <span className="font-mono text-midnight-indigo">
                    {selected.device.ip_address || "Chưa cung cấp"}
                  </span>
                </p>
                {editMode && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-midnight-indigo">
                        Hướng nhìn
                      </label>
                      <span data-ui-text="primary" className="text-xs font-bold text-action-blue tabular-nums">
                        {selected.angle}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={355}
                      step={5}
                      value={selected.angle}
                      onChange={(e) =>
                        updatePos(selected.device.id, {
                          angle: Number(e.target.value),
                        })
                      }
                      className="w-full accent-action-blue"
                    />
                  </div>
                )}
                <div className="flex flex-col gap-1.5">
                  {<Link
                    to={`${readOnly ? '/guard/live' : '/system-admin/camera-live'}?camera=${encodeURIComponent(selected.device.device_name || "")}&code=${encodeURIComponent(selected.device.device_code || "")}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-action-blue hover:bg-blue-700 no-underline"
                  >
                    <PlayCircle className="w-3.5 h-3.5" /> Xem trực tiếp
                  </Link>}
                  <button
                    onClick={() => setHistoryDevice(selected.device)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-action-blue border border-action-blue/30 hover:bg-blue-50"
                  >
                    <Activity className="w-3.5 h-3.5" /> Lịch sử kết nối
                  </button>
                  {!readOnly && <Link
                    to={`/system-admin/devices?focus=${selected.device.id}`}
                    className="text-center px-3 py-2 rounded-xl text-xs font-semibold text-slate-blue hover:bg-cloud-mist"
                  >
                    Mở trang thiết bị
                  </Link>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {historyDevice && (
        <DeviceConnectionHistoryPanel
          device={historyDevice}
          onClose={() => setHistoryDevice(null)}
        />
      )}
    {confirmDialog}
    </div>
  );
};

export default CameraLayout;
