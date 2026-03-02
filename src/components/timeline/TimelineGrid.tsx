import { formatDate, formatMonthYear, isToday } from '../../lib/dateUtils'
import type { TimelineLayout } from '../../hooks/useTimelineLayout'

interface TimelineGridProps {
  layout: TimelineLayout
}

export function TimelineGrid({ layout }: TimelineGridProps) {
  const { dateColumns, totalWidth, totalHeight, dayWidth } = layout
  const headerHeight = 48

  // Group columns by month for headers
  const monthGroups: { month: string; startX: number; width: number }[] = []
  let currentMonth = ''
  for (let i = 0; i < dateColumns.length; i++) {
    const month = formatMonthYear(dateColumns[i])
    if (month !== currentMonth) {
      monthGroups.push({ month, startX: i * dayWidth, width: dayWidth })
      currentMonth = month
    } else {
      monthGroups[monthGroups.length - 1].width += dayWidth
    }
  }

  return (
    <svg width={totalWidth} height={totalHeight + headerHeight} className="block">
      {/* Month headers */}
      {monthGroups.map(({ month, startX }) => (
        <g key={`month-${month}-${startX}`}>
          <text
            x={startX + 6}
            y={16}
            fontSize={11}
            fontWeight={600}
            fill="var(--color-text-secondary)"
          >
            {month}
          </text>
          <line
            x1={startX}
            y1={0}
            x2={startX}
            y2={headerHeight}
            stroke="var(--color-border)"
            strokeOpacity={0.5}
          />
        </g>
      ))}

      {/* Day headers + vertical grid lines */}
      {dateColumns.map((date, i) => {
        const x = i * dayWidth
        const today = isToday(date)
        return (
          <g key={`col-${i}`}>
            {/* Day label (only show when wide enough) */}
            {dayWidth >= 20 && (
              <text
                x={x + dayWidth / 2}
                y={36}
                textAnchor="middle"
                fontSize={dayWidth >= 40 ? 10 : 8}
                fill={today ? 'var(--color-primary)' : 'var(--color-text-muted)'}
                fontWeight={today ? 700 : 400}
              >
                {formatDate(date, dayWidth >= 40 ? 'EEE d' : 'd')}
              </text>
            )}

            {/* Vertical grid line */}
            <line
              x1={x}
              y1={headerHeight}
              x2={x}
              y2={totalHeight + headerHeight}
              stroke="var(--color-border)"
              strokeOpacity={0.3}
            />
          </g>
        )
      })}

      {/* Header bottom border */}
      <line
        x1={0}
        y1={headerHeight}
        x2={totalWidth}
        y2={headerHeight}
        stroke="var(--color-border)"
        strokeOpacity={0.5}
      />

      {/* Horizontal row lines */}
      {Array.from({ length: Math.ceil(totalHeight / layout.rowHeight) + 1 }, (_, i) => (
        <line
          key={`row-${i}`}
          x1={0}
          y1={headerHeight + i * layout.rowHeight}
          x2={totalWidth}
          y2={headerHeight + i * layout.rowHeight}
          stroke="var(--color-border)"
          strokeOpacity={0.15}
        />
      ))}

      {/* Today marker */}
      {dateColumns.map((date, i) => {
        if (!isToday(date)) return null
        const x = i * dayWidth + dayWidth / 2
        return (
          <line
            key="today"
            x1={x}
            y1={0}
            x2={x}
            y2={totalHeight + headerHeight}
            stroke="var(--color-primary)"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )
      })}
    </svg>
  )
}
