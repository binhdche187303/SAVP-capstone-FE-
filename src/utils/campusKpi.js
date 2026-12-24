// Số liệu các thẻ khuôn viên trên bảng điều khiển (quản trị hệ thống và quản trị nghiệp vụ dùng chung)
// lấy từ GET /campus-dashboard/business-admin-summary.

export const fmtCount = (n) => Number(n || 0).toLocaleString('vi-VN');

export const campusKpi = (summary) => {
    const gate = summary?.gateTrafficToday ?? {};
    const control = summary?.vehicleControlToday ?? {};
    const vehiclesIn = gate.vehicleEntriesToday ?? 0;
    const vehiclesOut = gate.vehicleExitsToday ?? 0;
    return {
        vehiclesIn,
        vehiclesOut,
        gateVehicles: vehiclesIn + vehiclesOut,
        zonesActive: summary?.zoneOccupancy?.zonesWithDataCount ?? 0,
        zonesTotal: summary?.zoneOccupancy?.totalZoneCount ?? 0,
        alertsToday: Object.values(summary?.securityAlertsBySeverity ?? {}).reduce((s, n) => s + (n || 0), 0),
        controlCars: control.cars ?? 0,
        controlBlocked: control.blocklist ?? 0,
        controlWatched: control.watchlist ?? 0,
        controlListed: control.listed ?? 0,
    };
};

export const gateVehicleSub = (kpi) => `Vào ${fmtCount(kpi.vehiclesIn)} · Ra ${fmtCount(kpi.vehiclesOut)}`;

export const alertsSub = (kpi) => `Mới hôm nay: ${fmtCount(kpi.alertsToday)}`;

export const vehicleControlSub = (kpi) => {
    if (kpi.controlCars > 0) return `Chặn: ${fmtCount(kpi.controlBlocked)} · Theo dõi: ${fmtCount(kpi.controlWatched)}`;
    return kpi.controlListed > 0 ? `Chưa thấy xe nào trong ${fmtCount(kpi.controlListed)} biển` : 'Danh sách đang trống';
};

// Camera vạch đếm chỉ biết lượt đi qua, không biết còn bao nhiêu người ở lại.
export const zoneFlowText = ({ occupancy, lineFlow }) => {
    if (occupancy?.status === 'ok') return `Đang có mặt: ${fmtCount(occupancy.count)} người`;
    if (lineFlow) return `Qua vạch hôm nay: ${fmtCount(lineFlow.inToday)} vào / ${fmtCount(lineFlow.outToday)} ra`;
    return 'Hôm nay chưa có số liệu';
};
