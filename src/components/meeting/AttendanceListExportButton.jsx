import { Download } from 'lucide-react';
import ReportExportAction from '../common/ReportExportAction';
import { getPenaltyRecords } from '../../service/managerServices';
import { downloadReport } from '../../utils/exportExcel';
import { buildAttendanceListReport } from '../../utils/attendanceExport';

const dayText = day => (day ? day.split('-').reverse().join('/') : '');

/** Xuất Excel danh sách điểm danh của mọi cuộc họp trong khoảng ngày đang chọn (kèm bảng tổng hợp theo cuộc họp, theo nhân sự). */
const AttendanceListExportButton = ({ from, to, departmentId, departmentLabel, search = '' }) => {
    const keyword = search.trim();
    const exportList = async () => {
        if (!from || !to || from > to) throw new Error('Vui lòng chọn đủ Từ ngày và Đến ngày, ngày bắt đầu không sau ngày kết thúc');
        const res = await getPenaltyRecords({ from, to, departmentId: departmentId || undefined, search: keyword || undefined });
        if (!res?.success) throw new Error(res?.message || 'Không tải được danh sách điểm danh');
        await downloadReport(buildAttendanceListReport({ records: res.data, from, to, departmentLabel, search: keyword }));
    };
    return <ReportExportAction forceStandard format="xlsx" label="Xuất Excel" onClick={exportList}
        filterSummary={[
            from && to ? `Thời gian: ${dayText(from)} đến ${dayText(to)}` : 'Chưa chọn khoảng ngày',
            departmentLabel ? `Phòng ban: ${departmentLabel}` : '',
            keyword ? `Tìm kiếm: ${keyword}` : '',
            'Gồm mọi cuộc họp có điểm danh trong khoảng ngày, không phân biệt trạng thái.',
        ]}>
        <Download className="w-3.5 h-3.5" /> Xuất Excel
    </ReportExportAction>;
};

export default AttendanceListExportButton;
