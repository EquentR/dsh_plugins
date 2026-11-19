/**
 * Deadline normalization for extracted todos.
 *
 * Chinese business mail writes deadlines the way people speak — "今天 18:00 前",
 * "本周五", "11-25 18:00". This turns those into one ISO instant, and returns
 * null for anything it is not sure about. A wrong deadline is worse than none.
 *
 * Times are interpreted in the supplied timezone offset (default: UTC), because
 * "今天 18:00" means the reader's local evening, not the server's.
 */

const WEEKDAYS = Object.freeze({
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0,
})

const DAY_MS = 24 * 60 * 60 * 1000

const FULL_ISO = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:?\d{2})?$/u
const MONTH_DAY = /(\d{1,2})\s*[-/月]\s*(\d{1,2})\s*日?\s*(?:(上午|下午|晚上)?\s*(\d{1,2})\s*[:：时]\s*(\d{1,2})?)?/u
const TODAY = /今天|今日/u
const TOMORROW = /明天|明日/u
const DAY_AFTER = /后天/u
const WEEK = /(本|这|下|上)?\s*(?:周|星期|礼拜)\s*([一二三四五六日天])/u
const DAYS_LATER = /(\d+)\s*天(?:后|内|之后)/u

function pad(value) {
  return String(value).padStart(2, '0')
}

/** Midnight (well, 23:59:59) of the given local day, as an instant. */
function endOfLocalDay(year, monthIndex, day, offsetMinutes) {
  return new Date(Date.UTC(year, monthIndex, day, 23, 59, 59) - offsetMinutes * 60 * 1000)
}

function localParts(now, offsetMinutes) {
  const shifted = new Date(now.getTime() + offsetMinutes * 60 * 1000)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  }
}

function buildLocal(year, monthIndex, day, hour, minute, offsetMinutes) {
  return new Date(Date.UTC(year, monthIndex, day, hour, minute, 0) - offsetMinutes * 60 * 1000)
}

/** Monday-based week start for the local day. */
function startOfWeek(year, monthIndex, day, weekday) {
  const shifted = new Date(Date.UTC(year, monthIndex, day) - ((weekday + 6) % 7) * DAY_MS)
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth(), day: shifted.getUTCDate() }
}

/**
 * @param {string} text the human phrase lifted out of the mail
 * @param {{ now?: Date, timezoneOffsetMinutes?: number }} options
 * @returns {string|null} an ISO instant, or null when the phrase has no deadline
 */
export function normalizeDeadline(text, { now = new Date(), timezoneOffsetMinutes = 0 } = {}) {
  if (typeof text !== 'string') return null
  const phrase = text.trim()
  if (phrase === '') return null

  const offset = Number(timezoneOffsetMinutes) || 0
  const local = localParts(now, offset)

  const iso = FULL_ISO.exec(phrase)
  if (iso !== null) {
    const [, year, month, day, hour, minute, second = '00', zone] = iso
    if (zone === undefined || zone === 'Z') {
      return `${year}-${month}-${day}T${hour}:${minute}:${second}.000Z`
    }
    const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}${zone}`)
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }

  const monthDay = MONTH_DAY.exec(phrase)
  if (monthDay !== null) {
    const month = Number(monthDay[1])
    const day = Number(monthDay[2])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const afternoon = monthDay[3] === '下午' || monthDay[3] === '晚上'
      let hour = monthDay[4] === undefined ? null : Number(monthDay[4])
      const minute = monthDay[5] === undefined ? 0 : Number(monthDay[5])
      if (hour !== null && afternoon && hour < 12) hour += 12

      let year = local.year
      const candidate = hour === null
        ? endOfLocalDay(year, month - 1, day, offset)
        : buildLocal(year, month - 1, day, hour, minute, offset)
      if (candidate.getTime() < now.getTime()) {
        year += 1
        return (hour === null
          ? endOfLocalDay(year, month - 1, day, offset)
          : buildLocal(year, month - 1, day, hour, minute, offset)).toISOString()
      }
      return candidate.toISOString()
    }
  }

  const week = WEEK.exec(phrase)
  if (week !== null) {
    const qualifier = week[1] ?? '本'
    const target = WEEKDAYS[week[2]]
    if (target !== undefined) {
      const monday = startOfWeek(local.year, local.month, local.day, local.weekday)
      const mondayDate = new Date(Date.UTC(monday.year, monday.month, monday.day))
      const shift = qualifier === '下' ? 7 : qualifier === '上' ? -7 : 0
      const targetDate = new Date(mondayDate.getTime() + (shift + ((target + 6) % 7)) * DAY_MS)
      return endOfLocalDay(
        targetDate.getUTCFullYear(),
        targetDate.getUTCMonth(),
        targetDate.getUTCDate(),
        offset,
      ).toISOString()
    }
  }

  const daysLater = DAYS_LATER.exec(phrase)
  if (daysLater !== null) {
    const count = Number(daysLater[1])
    if (Number.isInteger(count) && count > 0 && count <= 3650) {
      return endOfLocalDay(local.year, local.month, local.day + count, offset).toISOString()
    }
  }

  if (DAY_AFTER.test(phrase)) {
    return endOfLocalDay(local.year, local.month, local.day + 2, offset).toISOString()
  }
  if (TOMORROW.test(phrase)) {
    const hour = hourIn(phrase)
    return (hour === null
      ? endOfLocalDay(local.year, local.month, local.day + 1, offset)
      : buildLocal(local.year, local.month, local.day + 1, hour, minuteIn(phrase), offset)).toISOString()
  }
  if (TODAY.test(phrase)) {
    const hour = hourIn(phrase)
    return (hour === null
      ? endOfLocalDay(local.year, local.month, local.day, offset)
      : buildLocal(local.year, local.month, local.day, hour, minuteIn(phrase), offset)).toISOString()
  }

  return null
}

const CLOCK = /(\d{1,2})\s*[:：时]\s*(\d{1,2})?/u

function hourIn(phrase) {
  const match = CLOCK.exec(phrase)
  if (match === null) return null
  const hour = Number(match[1])
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null
  if ((/下午|晚上/u.test(phrase)) && hour < 12) return hour + 12
  return hour
}

function minuteIn(phrase) {
  const match = CLOCK.exec(phrase)
  if (match === null || match[2] === undefined) return 0
  const minute = Number(match[2])
  return Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : 0
}

/** Is this deadline in the past relative to `now`? */
export function isOverdue(dueIso, now = new Date()) {
  if (typeof dueIso !== 'string') return false
  const due = new Date(dueIso)
  return !Number.isNaN(due.getTime()) && due.getTime() < now.getTime()
}
