// Nhãn và mô tả cho lịch gửi báo cáo (BR-S1, BR-S2).

export const WEEKDAYS = [
    [1, 'thứ Hai'], [2, 'thứ Ba'], [3, 'thứ Tư'], [4, 'thứ Năm'], [5, 'thứ Sáu'], [6, 'thứ Bảy'], [0, 'Chủ nhật'],
];
export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const PERIOD_LABELS = {
    yesterday: 'Hôm qua',
    last_week: 'Tuần trước',
    last_month: 'Tháng trước',
    month_to_date: 'Từ đầu tháng đến hôm qua',
    last_quarter: 'Quý trước',
    last_semester: 'Học kỳ vừa kết thúc',
    semester_to_date: 'Học kỳ hiện tại (đến hôm qua)',
    last_school_year: 'Năm học trước',
    school_year_to_date: 'Năm học hiện tại (đến hôm qua)',
};
export const FREQUENCY_LABELS = {
    daily: 'Hằng ngày',
    weekly: 'Hằng tuần',
    monthly: 'Hằng tháng',
    quarterly: 'Hằng quý',
    semiannual: 'Mỗi học kỳ (2 lần/năm)',
    yearly: 'Hằng năm',
};
// Tần suất gợi ý khi chọn kỳ dữ liệu.
export const FREQUENCY_FOR_PERIOD = {
    yesterday: 'daily',
    last_week: 'weekly',
    last_month: 'monthly',
    month_to_date: 'weekly',
    last_quarter: 'quarterly',
    last_semester: 'semiannual',
    semester_to_date: 'monthly',
    last_school_year: 'yearly',
    school_year_to_date: 'monthly',
};
export const FREQUENCY_HINTS = {
    quarterly: 'Gửi vào tháng đầu mỗi quý (tháng 1, 4, 7, 10).',
    semiannual: 'Gửi tháng 2 (sau học kỳ 1) và tháng 8 (sau học kỳ 2); kỳ dữ liệu lấy theo học kỳ đồng bộ từ UEL.',
    yearly: 'Năm học tính từ 01/09 đến 31/08 (hoặc theo học kỳ đồng bộ từ UEL).',
};
const SEMIANNUAL_MONTHS = [2, 8];
export const FORMAT_LABELS = { pdf: 'PDF', xlsx: 'Excel', docx: 'Word' };
export const FORMAT_EXTENSIONS = { pdf: 'pdf', xlsx: 'xlsx', docx: 'doc' };

// "Hằng tuần, thứ Hai 07:30"
export const describeFrequency = (schedule) => {
    if (schedule.frequency === 'weekly') {
        const day = WEEKDAYS.find(([value]) => value === schedule.dayOfWeek)?.[1] || '';
        return `Hằng tuần, ${day} ${schedule.time}`;
    }
    const day = schedule.dayOfMonth === 'last' ? 'cuối tháng' : schedule.dayOfMonth;
    if (schedule.frequency === 'monthly') {
        return `Hằng tháng, ngày ${schedule.dayOfMonth === 'last' ? 'cuối' : schedule.dayOfMonth} ${schedule.time}`;
    }
    if (schedule.frequency === 'quarterly') return `Hằng quý, ngày ${day} tháng 1/4/7/10 ${schedule.time}`;
    if (schedule.frequency === 'semiannual') return `Mỗi học kỳ, ngày ${day} tháng ${SEMIANNUAL_MONTHS.join('/')} ${schedule.time}`;
    if (schedule.frequency === 'yearly') return `Hằng năm, ngày ${day} tháng ${schedule.monthOfYear ?? 9} ${schedule.time}`;
    return `Hằng ngày ${schedule.time}`;
};

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Kỳ dữ liệu mẫu để xem trước tên file đính kèm trong form (máy chủ mới là nơi tính kỳ thật).
export const samplePeriod = (period, now = new Date()) => {
    const day = (offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    if (period === 'last_week') {
        const sinceMonday = (now.getDay() + 6) % 7;
        return { from: ymd(day(-sinceMonday - 7)), to: ymd(day(-sinceMonday - 1)) };
    }
    if (period === 'last_month') {
        return { from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
    }
    const y = now.getFullYear(), m = now.getMonth();
    if (period === 'month_to_date') return { from: ymd(new Date(y, m, 1)), to: ymd(day(-1)) };
    if (period === 'last_quarter') {
        const q = Math.floor(m / 3);
        return { from: ymd(new Date(y, q * 3 - 3, 1)), to: ymd(new Date(y, q * 3, 0)) };
    }
    // Năm học 01/09 → 31/08; học kỳ ước lượng HK1 09–01, HK2 02–08 (máy chủ dùng học kỳ đồng bộ thật).
    const syStart = m >= 8 ? y : y - 1;
    if (period === 'school_year_to_date') return { from: ymd(new Date(syStart, 8, 1)), to: ymd(day(-1)) };
    if (period === 'last_school_year') return { from: ymd(new Date(syStart - 1, 8, 1)), to: ymd(new Date(syStart, 7, 31)) };
    const inHk1 = m >= 8 || m === 0;
    if (period === 'semester_to_date') return { from: ymd(inHk1 ? new Date(syStart, 8, 1) : new Date(y, 1, 1)), to: ymd(day(-1)) };
    if (period === 'last_semester') {
        return inHk1
            ? { from: ymd(new Date(syStart, 1, 1)), to: ymd(new Date(syStart, 7, 31)) }
            : { from: ymd(new Date(y - 1, 8, 1)), to: ymd(new Date(y, 0, 31)) };
    }
    return { from: ymd(day(-1)), to: ymd(day(-1)) };
};
