import { Download } from 'lucide-react';
import ReportExportAction from '../common/ReportExportAction';
import { getMeetingAttendance } from '../../service/managerServices';
import { downloadReport } from '../../utils/exportExcel';
import { buildMeetingAttendanceReport, loadAllItems } from '../../utils/attendanceExport';

/** Tải điểm danh của mọi người trong cuộc họp (API trả tối đa 100 người mỗi trang). */
export const loadMeetingAttendance = async (meetingId) => {
    let meeting;
    const items = await loadAllItems(async ({ page, limit }) => {
        const res = await getMeetingAttendance(meetingId, { page, pageSize: limit });
        meeting = meeting || res?.data?.meeting;
        return res;
    });
    return { meeting, items };
};

/** Xuất Excel danh sách điểm danh của một cuộc họp; `presence` là dữ liệu thời lượng có mặt nếu màn hình đang có. */
const MeetingAttendanceExportButton = ({ meetingId, roomName, presence, disabled }) => {
    const exportMeeting = async () => {
        const { meeting, items } = await loadMeetingAttendance(meetingId);
        await downloadReport(buildMeetingAttendanceReport({ meeting: { ...meeting, roomName }, attendance: items, presence }));
    };
    return <ReportExportAction forceStandard format="xlsx" label="Xuất Excel" onClick={exportMeeting} disabled={disabled}
        filterSummary={['Toàn bộ người tham dự của cuộc họp này.']}>
        <Download className="w-3.5 h-3.5" /> Xuất Excel
    </ReportExportAction>;
};

export default MeetingAttendanceExportButton;
