import { useLayoutEffect, useRef } from 'react';
import { useInRouterContext, useLocation } from 'react-router-dom';
import './ResponsiveTable.css';

const AREAS = new Set(['system-admin', 'business-admin', 'manager', 'employee', 'guard']);

const Table = ({ standard, children, className = '', minTableWidth, ...props }) => {
    const ref = useRef(null);
    useLayoutEffect(() => {
        if (!standard) return undefined;
        const table = ref.current;
        const container = table.parentElement;
        const update = () => {
            const heading = table.tHead?.rows[table.tHead.rows.length - 1];
            const headers = [...(heading?.cells || [])].flatMap(cell =>
                Array(cell.colSpan || 1).fill(cell.textContent.replace(/\s+/g, ' ').trim() ||
                    (cell.querySelector('input[type="checkbox"]') ? 'Chọn' : cell.querySelector('[aria-label]')?.getAttribute('aria-label') || ''))
            );
            const columns = headers.length || Math.max(1, ...[...table.tBodies].flatMap(body => [...body.rows].map(row => row.cells.length)));
            const layout = container.clientWidth < (minTableWidth ?? Math.max(560, columns * 132)) ? 'cards' : 'table';
            if (container.dataset.tableLayout !== layout) container.dataset.tableLayout = layout;
            table.setAttribute('role', props.role || 'table');
            [...table.tBodies, ...(table.tFoot ? [table.tFoot] : [])].forEach(body => {
                body.setAttribute('role', 'rowgroup');
                [...body.rows].forEach(row => {
                    row.setAttribute('role', 'row');
                    let column = 0;
                    [...row.cells].forEach(cell => {
                        cell.setAttribute('role', cell.tagName === 'TH' ? 'rowheader' : 'cell');
                        const emptyTotal = body.tagName === 'TFOOT' && !cell.textContent.trim() && !cell.children.length;
                        if (emptyTotal) cell.dataset.tableEmpty = 'true';
                        else delete cell.dataset.tableEmpty;
                        if (cell.colSpan > 1) {
                            cell.dataset.tableSpan = 'true';
                            delete cell.dataset.tableLabel;
                        } else if (!emptyTotal) {
                            delete cell.dataset.tableSpan;
                            cell.dataset.tableLabel = headers[column] || (column === columns - 1 ? 'Thao tác' : 'Thông tin');
                        } else delete cell.dataset.tableLabel;
                        // Gợi ý bố cục thẻ trên màn hẹp: ô đầu (tên bản ghi) và ô nội dung dài chiếm trọn hàng,
                        // cột thao tác cuối (chỉ có nút) gom thành một hàng; các ô ngắn còn lại xếp 2 cột.
                        const text = cell.textContent.replace(/\s+/g, ' ').trim();
                        const isActions = column === columns - 1 && columns > 1 && cell.querySelector('button, a[href]') && text.length <= 40;
                        // Ô cuối chỉ có mũi tên (cả hàng bấm được): đưa lên góc phải thẻ thay vì chiếm nửa hàng.
                        const isChevron = !isActions && column === columns - 1 && columns > 1 && !text && cell.children.length === 1 && cell.firstElementChild.tagName.toLowerCase() === 'svg';
                        if (isChevron) cell.dataset.tableChevron = 'true'; else delete cell.dataset.tableChevron;
                        const isWide = !isActions && !isChevron && (column === 0 || text.length > 32 || !!cell.querySelector('table, textarea, canvas, video, ul, ol'));
                        if (isActions) cell.dataset.tableActions = 'true'; else delete cell.dataset.tableActions;
                        if (isWide) cell.dataset.tableWide = 'true'; else delete cell.dataset.tableWide;
                        column += cell.colSpan || 1;
                    });
                    // Hàng có nhiều ô số/chữ ngắn (vd bảng điểm: số buổi, có mặt, đi trễ…) → thẻ 3 cột cho đỡ cao.
                    const shortCells = [...row.cells].filter(c => !c.dataset.tableWide && !c.dataset.tableActions && !c.dataset.tableChevron
                        && c.textContent.replace(/\s+/g, ' ').trim().length <= 12 && !c.querySelector('img, button, a[href], select, input'));
                    if (shortCells.length >= 5) row.dataset.tableDense = shortCells.length >= 7 ? '4' : '3'; else delete row.dataset.tableDense;
                });
            });
        };
        update();
        let resizeFrame;
        // Changing table/card layout inside an observer delivery can resize the
        // observed container again. Apply it in the next frame instead.
        const onResize = () => {
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(update);
        };
        const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize);
        resize?.observe(container);
        if (!resize) window.addEventListener('resize', update);
        // Descendant components can fetch rows or change columns independently.
        const mutations = new MutationObserver(update);
        mutations.observe(table, { childList: true, subtree: true, characterData: true });
        return () => { cancelAnimationFrame(resizeFrame); resize?.disconnect(); window.removeEventListener('resize', update); mutations.disconnect(); };
    }, [standard, children, props.role, minTableWidth]);

    const table = <table {...props} ref={ref} className={`${className}${standard ? ' camai-responsive-table' : ''}`}>{children}</table>;
    return standard ? <div className="camai-table-container">{table}</div> : table;
};

const Routed = ({ forceStandard, ...props }) => {
    const { pathname } = useLocation();
    return <Table {...props} standard={forceStandard || AREAS.has(pathname.split('/')[1])} />;
};
// forceStandard: màn dùng chung mở từ khu Giảng viên/Sinh viên vẫn chuyển sang thẻ trên màn hẹp (giống PageHeading).
const ResponsiveTable = ({ forceStandard = false, ...props }) => useInRouterContext() ? <Routed {...props} forceStandard={forceStandard} /> : <Table {...props} standard />;
export default ResponsiveTable;
