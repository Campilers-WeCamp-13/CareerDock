import { FOLLOW_UP_STATUSES, OVERDUE_FILTER_VALUE } from '../followUpConstants'
import {
  DEFAULT_FOLLOW_UP_FILTERS,
  followUpRangeError,
  hasActiveFollowUpFilters,
} from '../utils/followUpFilters'
import { followUpApplicationLabel } from '../utils/followUpRecords'

export default function FollowUpFilters({ filters, applications, onChange }) {
  const rangeError = followUpRangeError(filters)
  const update = (field, value) => onChange({ ...filters, [field]: value })

  return (
    <div className="follow-up-filters" role="region" aria-label="Search and filter follow-ups">
      <label className="field">
        <span>Search tasks</span>
        <input
          type="search"
          placeholder="Search task or application..."
          value={filters.keyword}
          onChange={event => update('keyword', event.target.value)}
        />
      </label>

      <label className="field">
        <span>Task status</span>
        <select value={filters.status} onChange={event => update('status', event.target.value)}>
          <option value="ALL">All statuses</option>
          {FOLLOW_UP_STATUSES.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
          <option value={OVERDUE_FILTER_VALUE}>Overdue</option>
        </select>
      </label>

      <label className="field">
        <span>Application</span>
        <select
          value={filters.applicationId}
          onChange={event => update('applicationId', event.target.value)}
        >
          <option value="ALL">All applications</option>
          {applications.map(application => (
            <option key={application.id} value={String(application.id)}>
              {followUpApplicationLabel(application)}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Due from</span>
        <input
          type="date"
          value={filters.dueFrom}
          aria-invalid={rangeError ? true : undefined}
          onChange={event => update('dueFrom', event.target.value)}
        />
      </label>

      <label className="field">
        <span>Due to</span>
        <input
          type="date"
          value={filters.dueTo}
          aria-invalid={rangeError ? true : undefined}
          onChange={event => update('dueTo', event.target.value)}
        />
      </label>

      {hasActiveFollowUpFilters(filters) && (
        <button
          type="button"
          className="btn btn-secondary follow-up-filters-reset"
          onClick={() => onChange(DEFAULT_FOLLOW_UP_FILTERS)}
        >
          Reset filters
        </button>
      )}

      {rangeError && (
        <p className="field-error follow-up-filters-error" role="alert">{rangeError}</p>
      )}
    </div>
  )
}
