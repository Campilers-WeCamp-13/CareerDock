import { useRef, useState } from 'react'
import Dialog from '../../../shared/components/ui/Dialog'
import { interviewApplicationLabel } from '../utils/interviewRecords'

export default function DeleteInterviewDialog({ interview, application, onDelete, onClose }) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const pendingRef = useRef(false)

  function closeDialog() {
    if (!pendingRef.current) onClose()
  }

  async function handleDelete() {
    if (pendingRef.current) return
    pendingRef.current = true
    setDeleting(true)
    setError('')

    try {
      await onDelete(interview.id)
    } catch (err) {
      setError(err?.status === 404
        ? 'This interview no longer exists. Close this dialog and reload the schedule.'
        : 'We could not delete this interview. Please try again.')
      return
    } finally {
      pendingRef.current = false
      setDeleting(false)
    }

    onClose()
  }

  return (
    <Dialog title="Delete interview?" size="dialog-small" onClose={closeDialog}>
      <div className="dialog-body">
        {error && <p className="banner-error" role="alert">{error}</p>}
        <p>
          You are about to permanently delete{' '}
          <strong>{interview.round} — {interviewApplicationLabel(application)}</strong>.
          {' '}This action cannot be undone.
        </p>
      </div>
      <footer className="dialog-foot">
        <button
          type="button"
          className="btn btn-secondary"
          data-autofocus
          disabled={deleting}
          onClick={closeDialog}
        >
          Cancel
        </button>
        <button type="button" className="btn btn-danger" disabled={deleting} onClick={handleDelete}>
          {deleting ? 'Deleting…' : 'Delete interview'}
        </button>
      </footer>
    </Dialog>
  )
}
