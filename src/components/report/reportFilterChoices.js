import { matchesFilter } from '../../utils/filterSelection';
export const changeReportFilters = (definition, value, patch) => {
    const next = { ...value, ...patch };
    // Đổi đơn vị → bỏ cán bộ đã chọn nếu không thuộc đơn vị mới (danh sách cán bộ lọc theo đơn vị).
    if ('departmentId' in patch && !('staffId' in patch) && next.staffId) next.staffId = '';
    // Đổi tòa nhà → bỏ phòng đã chọn (danh sách phòng lọc theo tòa nhà).
    if ('building' in patch && !('roomId' in patch) && next.roomId) next.roomId = '';
    if (definition.type === 'student-attendance') {
        if ('semesterId' in patch) { next.subjectId = ''; next.classSectionId = ''; }
        else if ('subjectId' in patch) next.classSectionId = '';
    }
    return next;
};

export const reportFilterChoices = (definition, filter, lookups, value) => {
    if (filter.options) return filter.options.map(item => ({ value: item.value, label: item.label }));
    let items = lookups[filter.lookup] || [];
    if (filter.lookup === 'staff' && value?.departmentId) {
        items = items.filter(item => matchesFilter(value.departmentId, item.departmentId));
    }
    if (filter.lookup === 'rooms' && value?.building) {
        items = items.filter(item => item.building === undefined || matchesFilter(value.building, item.building));
    }
    if (definition.type === 'student-attendance') {
        const sections = lookups.classSections || [];
        if (filter.lookup === 'classSections') {
            items = items.filter(item => (matchesFilter(value.semesterId, item.semesterId)) && (matchesFilter(value.subjectId, item.subjectId)));
        }
        if (filter.lookup === 'subjects' && value.semesterId) {
            const subjectIds = new Set(sections.filter(item => matchesFilter(value.semesterId, item.semesterId)).map(item => item.subjectId));
            items = items.filter(item => subjectIds.has(item.id));
        }
    }
    return items.map(item => ({ value: item.id, label: item.name }));
};
