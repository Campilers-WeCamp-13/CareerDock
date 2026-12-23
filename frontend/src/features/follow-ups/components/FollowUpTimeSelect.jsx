import { FOLLOW_UP_MINUTE_STEP } from '../followUpConstants'

// Dropdowns instead of <input type="time">: the native picker's shape and its
// 12h/24h reading follow the browser and the operating system's locale, which
// is not what the rest of the app shows. Times are written 14:30 everywhere
// here, so the field is read and picked on a 24-hour clock in GMT+7.

const pad = value => String(value).padStart(2, '0')
const HOURS = Array.from({ length: 24 }, (_, hour) => pad(hour))
const MINUTES = Array.from({ length: 60 / FOLLOW_UP_MINUTE_STEP }, (_, step) =>
  pad(step * FOLLOW_UP_MINUTE_STEP),
)

// A stored time need not sit on the grid: keep it on offer rather than drop it
// silently, which would turn an edit of the title into an edit of the time.
function minuteOptions(minute) {
  return minute && !MINUTES.includes(minute) ? [...MINUTES, minute].sort() : MINUTES
}

export default function FollowUpTimeSelect({ value = '', onChange, ...field }) {
  const [hour = '', minute = ''] = value.split(':')

  // Either half can be picked first; the other then starts at the top of the
  // hour, so a half-made choice is kept rather than thrown away.
  function emit(nextHour, nextMinute) {
    onChange(nextHour || nextMinute ? `${nextHour || '00'}:${nextMinute || '00'}` : '')
  }

  return (
    <div className="time-select">
      <select {...field} value={hour} onChange={event => emit(event.target.value, minute)}>
        <option value="">--</option>
        {HOURS.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
      <span aria-hidden="true">:</span>
      <select
        aria-label="Minutes"
        aria-invalid={field['aria-invalid']}
        value={minute}
        onChange={event => emit(hour, event.target.value)}
      >
        <option value="">--</option>
        {minuteOptions(minute).map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </div>
  )
}
