import { Search, X } from 'lucide-react'
import { PLATFORMS, STATUSES } from '../constants'
import {
  MAX_KEYWORD_LENGTH,
  hasActiveFilters,
  todayInVietnam,
} from '../utils/applicationFilters'

export default function ApplicationFilterBar({
  filters,
  errors = {},
  onChange,
  onReset,
}) {
  const canReset =
    hasActiveFilters(filters) ||
    Boolean(filters.keyword)

  return (
    <section
      className="application-filters"
      aria-label="Search and filter applications"
    >
      <div className="filter-controls">
        {/* Search */}
        <div className="field filter-search">
          <label htmlFor="application-keyword">
            Search
          </label>

          <div className="filter-search-input">
            <Search size={16} aria-hidden="true" />

            <input
              id="application-keyword"
              type="search"
              value={filters.keyword}
              maxLength={MAX_KEYWORD_LENGTH}
              placeholder="Search company or job title..."
              onChange={(event) =>
                onChange('keyword', event.target.value)
              }
              aria-invalid={Boolean(errors.keyword)}
              aria-describedby={
                errors.keyword
                  ? 'application-keyword-error'
                  : undefined
              }
            />
          </div>

          {errors.keyword && (
            <span
              id="application-keyword-error"
              className="field-error"
              role="alert"
            >
              {errors.keyword}
            </span>
          )}
        </div>

        {/* Status */}
        <div className="field">
          <label htmlFor="application-status">
            Status
          </label>

          <select
            id="application-status"
            value={filters.status}
            onChange={(event) =>
              onChange('status', event.target.value)
            }
          >
            <option value="">All statuses</option>

            {STATUSES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Platform (CDK-111). PLATFORMS, not PLATFORM_CHOICES: the API takes
            one of the four enum values, and OTHER already returns every custom
            platform. Offering "VietnamWorks" here would promise a filter the
            API cannot run. */}
        <div className="field">
          <label htmlFor="application-platform">
            Platform
          </label>

          <select
            id="application-platform"
            value={filters.platform}
            onChange={(event) =>
              onChange('platform', event.target.value)
            }
          >
            <option value="">All platforms</option>

            {PLATFORMS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Start date */}
        <div className="field">
          <label htmlFor="application-applied-from">
            Applied from
          </label>

          <input
            id="application-applied-from"
            type="date"
            max={todayInVietnam()}
            value={filters.appliedFrom}
            onChange={(event) => onChange('appliedFrom', event.target.value)}
            aria-invalid={Boolean(errors.appliedFrom)}
            aria-describedby={errors.appliedFrom ? 'application-from-error' : undefined}
          />
          {errors.appliedFrom && (
            <span id="application-from-error" className="field-error" role="alert">
              {errors.appliedFrom}
            </span>
          )}
        </div>

        {/* End date */}
        <div className="field">
          <label htmlFor="application-applied-to">
            Applied to
          </label>

          <input
            id="application-applied-to"
            type="date"
            max={todayInVietnam()}
            value={filters.appliedTo}
            onChange={(event) =>
              onChange('appliedTo', event.target.value)
            }
            aria-invalid={Boolean(errors.appliedTo)}
            aria-describedby={
              errors.appliedTo
                ? 'application-date-error'
                : undefined
            }
          />

          {errors.appliedTo && (
            <span
              id="application-date-error"
              className="field-error"
              role="alert"
            >
              {errors.appliedTo}
            </span>
          )}
        </div>

        {/* Reset filters */}
        {canReset && (
          <div className="filter-reset-wrap">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onReset}
            >
              <X size={14} aria-hidden="true" />
              Reset filters
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
