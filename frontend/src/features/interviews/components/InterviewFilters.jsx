import { Search, X } from 'lucide-react'
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from '../interviewConstants'
import {
  DEFAULT_INTERVIEW_FILTERS,
  INTERVIEW_DATE_RANGES,
  getInterviewDateRangeError,
  hasActiveInterviewFilters,
} from '../utils/interviewFilters'
import { findInterviewApplication, interviewApplicationLabel } from '../utils/interviewRecords'

const optionLabel = (options, value) => options.find(option => option.value === value)?.label ?? value

export default function InterviewFilters({ filters, applications, records, matchingCount, onFiltersChange }) {
  const hasFilters = hasActiveInterviewFilters(filters)
  const rangeError = getInterviewDateRangeError(filters)
  const linkedIds = new Set(records.map(record => String(record.applicationId)))
  const sortedApplications = applications.filter(application => linkedIds.has(String(application.id)))
    .sort((a, b) => interviewApplicationLabel(a).localeCompare(interviewApplicationLabel(b)))
  const update = (key, value) => onFiltersChange({ ...filters, [key]: value })
  const updateRange = value => onFiltersChange({
    ...filters, dateRange: value, dateFrom: '', dateTo: '',
  })
  const chips = []
  if (filters.keyword.trim()) chips.push({
    key: 'keyword', label: `Search: "${filters.keyword.trim()}"`, clear: () => update('keyword', ''),
  })
  if (filters.status !== 'ALL') chips.push({
    key: 'status', label: `Status: ${optionLabel(INTERVIEW_STATUSES, filters.status)}`, clear: () => update('status', 'ALL'),
  })
  if (filters.type !== 'ALL') chips.push({
    key: 'type', label: `Format: ${optionLabel(INTERVIEW_TYPES, filters.type)}`, clear: () => update('type', 'ALL'),
  })
  if (filters.dateRange !== 'ALL') {
    const bounds = filters.dateRange === 'CUSTOM' && (filters.dateFrom || filters.dateTo)
      ? ` (${filters.dateFrom || 'Any date'} – ${filters.dateTo || 'Any date'})` : ''
    chips.push({
      key: 'dateRange', label: `Date: ${optionLabel(INTERVIEW_DATE_RANGES, filters.dateRange)}${bounds}`, clear: () => updateRange('ALL'),
    })
  }
  if (filters.applicationId !== 'ALL') chips.push({
    key: 'applicationId',
    label: `App: ${interviewApplicationLabel(findInterviewApplication(applications, filters.applicationId))}`,
    clear: () => update('applicationId', 'ALL'),
  })

  return (
    <div className="card interview-filters" role="region" aria-label="Search and filter interviews">
      <div className="field interview-filter-search">
        <label htmlFor="interview-filter-keyword">Search</label>
        <div className="interview-search-control">
          <Search size={16} aria-hidden="true" />
          <input
            id="interview-filter-keyword"
            type="search"
            aria-label="Search interviews"
            placeholder="Search round, company, or skill..."
            value={filters.keyword}
            onChange={event => update('keyword', event.target.value)}
          />
          {filters.keyword && (
            <button type="button" className="interview-filter-clear" aria-label="Clear search" onClick={() => update('keyword', '')}>
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <label className="field">
        <span>Status</span>
        <select aria-label="Interview status" value={filters.status} onChange={event => update('status', event.target.value)}>
          <option value="ALL">All statuses</option>
          {INTERVIEW_STATUSES.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Format</span>
        <select aria-label="Interview format" value={filters.type} onChange={event => update('type', event.target.value)}>
          <option value="ALL">All formats</option>
          {INTERVIEW_TYPES.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Date range</span>
        <select value={filters.dateRange} onChange={event => updateRange(event.target.value)}>
          {INTERVIEW_DATE_RANGES.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Application</span>
        <select value={filters.applicationId} onChange={event => update('applicationId', event.target.value)}>
          <option value="ALL">All applications</option>
          {filters.applicationId !== 'ALL' && !sortedApplications.some(application => String(application.id) === filters.applicationId) && (
            <option value={filters.applicationId}>{interviewApplicationLabel(findInterviewApplication(applications, filters.applicationId))}</option>
          )}
          {sortedApplications.map(application => (
            <option key={application.id} value={String(application.id)}>{interviewApplicationLabel(application)}</option>
          ))}
        </select>
      </label>
      {filters.dateRange === 'CUSTOM' && (
        <div className="interview-filter-custom-dates">
          <label className="field">
            <span>From date</span>
            <input type="date" value={filters.dateFrom} aria-invalid={Boolean(rangeError)} aria-describedby={rangeError ? 'interview-range-error' : undefined} onChange={event => update('dateFrom', event.target.value)} />
          </label>
          <label className="field">
            <span>To date</span>
            <input type="date" value={filters.dateTo} aria-invalid={Boolean(rangeError)} aria-describedby={rangeError ? 'interview-range-error' : undefined} onChange={event => update('dateTo', event.target.value)} />
          </label>
          {rangeError && <p id="interview-range-error" className="field-error interview-date-error" role="alert">{rangeError}</p>}
        </div>
      )}
      {hasFilters && (
        <div className="interview-filter-meta">
          <div className="interview-filter-chips">
            <span className="interview-filter-count" role="status">Showing <strong>{matchingCount}</strong> of {records.length} interviews</span>
            {chips.map(chip => (
              <span className="interview-filter-chip" key={chip.key}>
                <span>{chip.label}</span>
                <button type="button" className="interview-filter-clear" aria-label={`Remove ${chip.label}`} onClick={chip.clear}>
                  <X size={13} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => onFiltersChange(DEFAULT_INTERVIEW_FILTERS)}>Reset filters</button>
        </div>
      )}
    </div>
  )
}
