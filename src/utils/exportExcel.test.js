import ExcelJS from 'exceljs';
import { downloadReport, DATE_TIME_FMT, toDate } from './exportExcel';

test('giờ trong file Excel là giờ Việt Nam, không lệch 7 tiếng', async () => {
    let parts;
    const RealBlob = global.Blob;
    global.Blob = function FakeBlob(content) { parts = content; };
    URL.createObjectURL = jest.fn(() => 'blob:x');
    URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
        await downloadReport({
            fileName: 'thu', title: 'Báo cáo', info: [['Bắt đầu', toDate('2026-12-24T02:00:00Z'), { numFmt: DATE_TIME_FMT }]],
            sheets: [{ name: 'Dữ liệu', columns: [{ header: 'Giờ', key: 'time' }, { header: 'Số', key: 'n' }], rows: [{ time: toDate('2026-12-24T02:00:00Z'), n: 3 }] }],
        });
    } finally { global.Blob = RealBlob; click.mockRestore(); }
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(parts[0]);
    // Excel không có múi giờ: 02:00 UTC phải ghi thành 09:00.
    expect(book.getWorksheet('Dữ liệu').getCell('A2').value.toISOString()).toBe('2026-12-24T09:00:00.000Z');
    expect(book.getWorksheet('Dữ liệu').getCell('B2').value).toBe(3);
    const info = book.getWorksheet('Thông tin báo cáo');
    let value;
    info.eachRow(row => { if (row.getCell(1).value === 'Bắt đầu') value = row.getCell(2).value; });
    expect(value.toISOString()).toBe('2026-12-24T09:00:00.000Z');
});
