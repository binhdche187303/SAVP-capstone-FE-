import { act, fireEvent, render, screen } from '@testing-library/react';
import i18n from '../../i18n';
import auto from '../../i18n/en.auto.json';
import { createDomTranslator, createTranslator } from '../../i18n/domTranslator';
import SearchSelect from './SearchSelect';

test('danh sách dài: câu báo số kết quả còn lại dịch trọn câu', async () => {
    render(<SearchSelect options={Array.from({ length: 134 }, (_, i) => ({ value: i, label: `R${i}` }))} />);
    fireEvent.focus(screen.getByRole('combobox'));
    expect(screen.getByText('Còn 34 kết quả — gõ thêm để thu hẹp.')).toBeInTheDocument();
    await act(async () => { await i18n.changeLanguage('en'); });
    const dom = createDomTranslator(createTranslator(auto), document.body);
    dom.start();
    expect(screen.getByText('34 more results. Type to narrow the list.')).toBeInTheDocument();
    dom.stop();
    await act(async () => { await i18n.changeLanguage('vi'); });
});
