
import { ChevronLeft, ChevronRight } from 'lucide-react'

function getVisiblePages(currentPage, totalPages) {
  const maxVisible = 5

  const start = Math.max(
    1,
    Math.min(
      currentPage - Math.floor(maxVisible / 2),
      totalPages - maxVisible + 1
    )
  )

  const end = Math.min(
    totalPages,
    start + maxVisible - 1
  )

  return Array.from(
    { length: end - start + 1 },
    (_, index) => start + index
  )
}

export default function ApplicationPagination({
  pagination,
  onPageChange,
}) {
  const {
    total,
    totalPages,
    currentPage,
    startRecord,
    endRecord,
  } = pagination

  const visiblePages = getVisiblePages(
    currentPage,
    totalPages
  )

  return (
    <div className="application-pagination">
      <p
        className="pagination-summary"
        aria-live="polite"
      >
        Showing {startRecord}–{endRecord} of{' '}
        {total} applications
      </p>

      {totalPages > 1 && (
        <nav
          className="pagination-controls"
          aria-label="Application pagination"
        >
          <button
            type="button"
            className="pagination-button"
            aria-label="Previous page"
            disabled={currentPage === 1}
            onClick={() =>
              onPageChange(currentPage - 1)
            }
          >
            <ChevronLeft
              size={18}
              aria-hidden="true"
            />
          </button>

          {visiblePages.map((page) => (
            <button
              key={page}
              type="button"
              className="pagination-button"
              aria-label={`Page ${page}`}
              aria-current={
                page === currentPage
                  ? 'page'
                  : undefined
              }
              onClick={() => onPageChange(page)}
            >
              {page}
            </button>
          ))}

          <button
            type="button"
            className="pagination-button"
            aria-label="Next page"
            disabled={currentPage === totalPages}
            onClick={() =>
              onPageChange(currentPage + 1)
            }
          >
            <ChevronRight
              size={18}
              aria-hidden="true"
            />
          </button>
        </nav>
      )}
    </div>
  )
}
