import { Plus, Layers, Clock, MessagesSquare, Award } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'

import {
  listApplications,
  updateApplication,
} from '../services/applicationService'

import ApplicationBoard from '../components/ApplicationBoard'
import ApplicationFormDialog from '../components/ApplicationFormDialog'
import ApplicationTable from '../components/ApplicationTable'
import DeleteApplicationDialog from '../components/DeleteApplicationDialog'
import ApplicationFilterBar from '../components/ApplicationFilterBar'
import ApplicationPagination from '../components/ApplicationPagination'

import { applicationToday, awaitingApplications } from '../utils/applicationInactivity'
import { syncInactivityWarnings } from '../hooks/useInactivityWarnings'
import { useInactivityThreshold } from '../../../shared/settings/useInactivityThreshold'

import {
  INITIAL_FILTERS,
  filtersFromSearch,
  normalizeKeyword,
  hasActiveFilters,
  validateFilters,
  paginateApplications,
} from '../utils/applicationFilters'

import '../styles/applications.css'

const SEARCH_DELAY = 300

function ApplicationSummary({ applications }) {
  const cards = [
    { label: 'Total applications', value: applications.length, Icon: Layers, kind: 'total' },
    { label: 'In progress', value: applications.filter((item) => item.status === 'IN_PROGRESS').length, Icon: Clock, kind: 'progress' },
    { label: 'Interviews', value: applications.filter((item) => item.status === 'INTERVIEW').length, Icon: MessagesSquare, kind: 'interview' },
    { label: 'Offers', value: applications.filter((item) => item.status === 'OFFER').length, Icon: Award, kind: 'offer' },
  ]

  return (
    <section className="application-summary" aria-label="Application summary">
      {cards.map(({ label, value, Icon, kind }) => (
        <div className="card summary-card" key={kind}>
          <div className="summary-card-head">
            <p className="subtitle">{label}</p>
            <span className="summary-icon" data-kind={kind}>
              <Icon size={18} aria-hidden="true" />
            </span>
          </div>
          <h2>{value}</h2>
        </div>
      ))}
    </section>
  )
}

export default function ApplicationsPage({ board = false }) {
  const { showToast, notificationScope } = useOutletContext()

  // GET/PATCH /api/settings/notifications is agreed but not built yet
  // (docs/api.md, Sprint 3), so the threshold is the frontend's own stored
  // preference, written on the Settings page this board links to.
  const [thresholdDays] = useInactivityThreshold(notificationScope)

  // Application data.
  const [applications, setApplications] = useState(null)
  const [searchResult, setSearchResult] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  // Existing CRUD dialogs.
  const [form, setForm] = useState(null)
  const [deleting, setDeleting] = useState(null)

  // Search, filter and pagination state. The Insights page links here with the
  // cohort a bar stood for (AC-INS-13), so the URL seeds the filters once; from
  // then on they are the user's, and clearing one is not undone by the address
  // it was opened with.
  const [params] = useSearchParams()
  const [filters, setFilters] = useState(() => filtersFromSearch(params))

  const [page, setPage] = useState(1)

  // Kanban only: show every card, or just the ones awaiting an update.
  // ?awaiting=1 is how the Insights page links in (AC-INS-14, 15), so the board
  // opens on that filter instead of making the reader find it. Read once, as
  // the starting state: switching back to All is the user's call, and the URL
  // must not undo it.
  const [awaitingOnly, setAwaitingOnly] = useState(() => board && params.get('awaiting') === '1')

  // Derived values.
  const errors = validateFilters(filters)
  const hasErrors = Object.keys(errors).length > 0

  const keyword = board
    ? ''
    : normalizeKeyword(filters.keyword)

  const status = board ? '' : filters.status
  const platform = board ? '' : filters.platform

  const appliedFrom = board ? '' : filters.appliedFrom
  const appliedTo = board ? '' : filters.appliedTo
  const hasServerFilters = Boolean(keyword || status || platform || appliedFrom || appliedTo)

  // Load the complete application list.
  // Used by the unfiltered list and the Kanban board.
  useEffect(() => {
    let active = true

    listApplications().then(
      (records) => {
        if (!active) return

        setApplications(records)
        setLoadFailed(false)
      },
      () => {
        if (active) setLoadFailed(true)
      }
    )

    return () => {
      active = false
    }
  }, [reloadKey])

  // AC-NT-15: the bell has to agree with the board. `applications` is always
  // the complete list -- filtering goes through searchResult -- so a warning
  // retires here the moment its application stops awaiting an update, whether
  // the status was changed (the optimistic record lands in this list at once)
  // or the record was deleted (the reload drops it).
  useEffect(() => {
    if (!notificationScope || !applications) return
    syncInactivityWarnings(notificationScope, applications, thresholdDays)
  }, [notificationScope, applications, thresholdDays])

  // Search, status and date filtering through the API.
  useEffect(() => {
    if (board || !hasServerFilters || hasErrors) {
      return
    }

    let active = true

    const timer = setTimeout(async () => {
      try {
        const records = await listApplications({
          keyword,
          status,
          platform,
          appliedFrom,
          appliedTo,
        })

        if (!active) return

        setSearchResult({
          keyword,
          status,
          platform,
          appliedFrom,
          appliedTo,
          reloadKey,
          records,
          failed: false,
        })
      } catch {
        if (!active) return

        setSearchResult({
          keyword,
          status,
          platform,
          appliedFrom,
          appliedTo,
          reloadKey,
          records: [],
          failed: true,
        })
      }
    }, SEARCH_DELAY)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [
    board,
    keyword,
    status,
    platform,
    hasServerFilters,
    appliedFrom,
    appliedTo,
    hasErrors,
    reloadKey,
  ])

  // Only use results matching the current query.
  const isCurrentResult =
    searchResult !== null &&
    searchResult.keyword === keyword &&
    searchResult.status === status &&
    searchResult.platform === platform &&
    searchResult.appliedFrom === appliedFrom &&
    searchResult.appliedTo === appliedTo &&
    searchResult.reloadKey === reloadKey

  const isSearching =
    hasServerFilters && !isCurrentResult

  const searchFailed =
    hasServerFilters &&
    isCurrentResult &&
    searchResult.failed

  const sourceRecords = hasServerFilters
    ? isCurrentResult
      ? searchResult.records
      : []
    : applications ?? []

  const filteredApplications = hasErrors ? [] : sourceRecords

  // TODO(CDK-42): use API page/pageSize for table pagination instead of fetching all matching pages.
  const pagination = paginateApplications(
    filteredApplications,
    page
  )

  function load() {
    setLoadFailed(false)
    setReloadKey((current) => current + 1)
  }

  function changeFilter(field, value) {
    setFilters((current) => ({
      ...current,
      [field]: value,
    }))

    setPage(1)
  }

  function resetFilters() {
    setFilters({ ...INITIAL_FILTERS })
    setPage(1)
  }

  // Reload after successful CRUD operations.
  function finish(message, { resetPage = false } = {}) {
    setForm(null)
    setDeleting(null)
    if (resetPage) setPage(1)
    showToast(message)
    load()
  }

  async function changeStatus(application, nextStatus) {
    // The optimistic record carries the new statusUpdatedAt as well, because
    // that is what the server sets on a status change. Without it the card
    // would keep its awaiting mark until the reload answered, which reads as
    // "I moved this and nothing happened".
    const movedAt = new Date().toISOString()

    const updateRecords = (records) =>
      records.map((record) =>
        record.id === application.id
          ? { ...record, status: nextStatus, statusUpdatedAt: movedAt }
          : record
      )

    // Preserve existing optimistic UI behavior.
    setApplications((current) =>
      current ? updateRecords(current) : current
    )

    setSearchResult((current) => {
      if (!current) return current

      const records = updateRecords(current.records)

      return {
        ...current,
        records: current.status
          ? records.filter(
              (record) =>
                record.status === current.status
            )
          : records,
      }
    })

    try {
      await updateApplication(application.id, {
        status: nextStatus,
      })

      finish('Application status updated.')
    } catch {
      showToast(
        'We could not update the status. Please try again.'
      )

      load()
    }
  }

  const viewProps = {
    onStatusChange: changeStatus,
    onEdit: (application) => setForm({ application }),
    onDelete: setDeleting,
  }

  // Awaiting is derived on every render, never stored: moving a card out of its
  // stale state has to clear the mark in the same interaction that moved it.
  const boardToday = applicationToday()

  const awaiting = board
    ? awaitingApplications(applications ?? [], thresholdDays, boardToday)
    : []

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">
            Your career workspace
          </p>

          <h1>
            {board
              ? 'Kanban board'
              : 'Application tracker'}
          </h1>

          <p className="subtitle">
            {board
              ? 'Drag a card to another column to change its status.'
              : "One clear view of every opportunity you're pursuing."}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setForm({})}
        >
          <Plus size={18} aria-hidden="true" />
          Add application
        </button>
      </div>

      {loadFailed ? (
        <div className="card state" role="alert">
          <h2>We could not load your applications</h2>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={load}
          >
            Try again
          </button>
        </div>
      ) : applications === null ? (
        <p className="card state" role="status">
          Loading...
        </p>
      ) : board ? (
        applications.length === 0 ? (
          <div className="card state">
            <h2>No applications yet</h2>

            <p>
              Start by adding the first opportunity
              you&apos;re pursuing.
            </p>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setForm({})}
            >
              Add your first application
            </button>
          </div>
        ) : (
          <>
            <div
              className="board-review"
              role="group"
              aria-label="Board review filter"
            >
              <button
                type="button"
                className="btn btn-secondary"
                aria-pressed={!awaitingOnly}
                onClick={() => setAwaitingOnly(false)}
              >
                All applications · {applications.length}
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                aria-pressed={awaitingOnly}
                onClick={() => setAwaitingOnly(true)}
              >
                Awaiting · {awaiting.length}
              </button>

              <p className="board-review-copy">
                {awaitingOnly
                  ? `Open applications with no recorded status change for ${thresholdDays}+ days, longest wait first.`
                  : `Awaiting is a review filter, not a status. Threshold: ${thresholdDays} days.`}
              </p>

              {/* AC-KANB-02: the number above is a choice, so the board says
                * where it is made rather than reading as a fixed rule. */}
              <Link className="inline-link board-review-settings" to="/settings">
                Configure threshold
              </Link>
            </div>

            {awaitingOnly && awaiting.length === 0 ? (
              <div className="card state">
                <h2>Nothing is waiting on you</h2>

                <p>
                  No open application has gone {thresholdDays} days
                  without a recorded status change.
                </p>
              </div>
            ) : (
              <ApplicationBoard
                applications={awaitingOnly ? awaiting : applications}
                thresholdDays={thresholdDays}
                {...viewProps}
              />
            )}
          </>
        )
      ) : (
        <>
          <ApplicationSummary applications={applications} />

          <section className="card application-list" aria-labelledby="application-list-title">
            <div className="application-list-head">
              <div>
                <h2 id="application-list-title">All applications</h2>
                <p className="subtitle">Manage your opportunities and keep each next step visible.</p>
              </div>
              {!hasErrors && !isSearching && !searchFailed && (
                <span className="subtitle" aria-live="polite">
                  {pagination.total} {pagination.total === 1 ? 'record' : 'records'}
                </span>
              )}
            </div>
            <ApplicationFilterBar
              filters={filters}
              errors={errors}
              onChange={changeFilter}
              onReset={resetFilters}
            />

            {hasErrors ? (
              <div className="card state">
                <p>
                  Please correct the filters to continue.
                </p>
              </div>
            ) : isSearching ? (
              <div className="card state" role="status">
                Searching applications...
              </div>
            ) : searchFailed ? (
              <div className="card state" role="alert">
                <h2>
                  We could not search your applications
                </h2>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={load}
                >
                  Try again
                </button>
              </div>
            ) : pagination.total === 0 ? (
              <div className="card state">
                {hasActiveFilters(filters) ? (
                  <>
                    <h2>No applications found</h2>

                    <p>
                      Try changing your search or filters.
                    </p>

                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={resetFilters}
                    >
                      Reset filters
                    </button>
                  </>
                ) : (
                  <>
                    <h2>No applications yet</h2>

                    <p>
                      Start by adding the first opportunity
                      you&apos;re pursuing.
                    </p>

                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setForm({})}
                    >
                      Add your first application
                    </button>
                  </>
                )}
              </div>
            ) : (
              <ApplicationTable
                applications={pagination.items}
                {...viewProps}
              />
            )}

            {!hasErrors &&
              !isSearching &&
              !searchFailed && (
                <ApplicationPagination
                  pagination={pagination}
                  onPageChange={setPage}
                />
              )}
          </section>
        </>
      )}

      {form && (
        <ApplicationFormDialog
          application={form.application}
          onClose={() => setForm(null)}
          onSaved={() =>
            finish(
              form.application
                ? 'Application updated.'
                : 'Application created.',
              { resetPage: !form.application }
            )
          }
        />
      )}

      {deleting && (
        <DeleteApplicationDialog
          application={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() =>
            finish('Application deleted.')
          }
        />
      )}
    </>
  )
}
