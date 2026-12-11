import { hasMultiplePages } from './paginationVisibility';

test.each([0, 1, 4, 10])('hides pagination for %i items at page size ten', totalItems => {
    expect(hasMultiplePages({ totalItems, pageSize: 10 })).toBe(false);
});
test.each([11, 20, 21])('shows pagination for %i items at page size ten', totalItems => {
    expect(hasMultiplePages({ totalItems, pageSize: 10 })).toBe(true);
});
test('uses the total number of pages rather than the size of a partial last page', () => {
    expect(hasMultiplePages({ totalPages: 2, currentPage: 2, visibleCount: 2 })).toBe(true);
    expect(hasMultiplePages({ totalPages: 1, totalItems: 10, pageSize: 10 })).toBe(false);
});
test('cursor APIs can navigate forward and return from the final page without a known total', () => {
    expect(hasMultiplePages({ hasNextPage: true, currentPage: 1 })).toBe(true);
    expect(hasMultiplePages({ hasNextPage: false, currentPage: 1 })).toBe(false);
    expect(hasMultiplePages({ hasNextPage: false, currentPage: 2 })).toBe(true);
    expect(hasMultiplePages({})).toBe(false);
});
