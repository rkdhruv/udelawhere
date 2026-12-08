import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { formatDay, formatPoints, roundsLabel } from '../format';
import { MAX_POINTS } from '../scoring';
import type { TrendPoint } from '../stats';
import './TrendChart.css';

/** Plot height in pixels; the width follows the container. */
const HEIGHT = 200;
/** Room around the plot: the y-axis labels on the left, the latest value on the right. */
const MARGIN = { top: 12, right: 52, bottom: 28, left: 44 };
const TICKS = [0, 1000, 2000, 3000, 4000, 5000];

/** The width of `ref`'s element, kept current as it resizes. 0 until it has been measured. */
function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/** What the tooltip and screen readers say about one game. */
function describePoint(point: TrendPoint): string {
  return (
    `${formatPoints(point.perRound)} points per round. ` +
    `${formatDay(point.playedAt)}, ${roundsLabel(point.rounds)}, ${formatPoints(point.total)} total.`
  );
}

interface TrendChartProps {
  /** Games to plot, oldest first. */
  points: readonly TrendPoint[];
  /** The chart's accessible name, such as "Points per round, last 20 games". */
  label: string;
}

/**
 * A line of points per round across recent games, on a fixed 0 to 5,000 scale. Hover, tap, or
 * focus it and use the arrow keys to read any game; the page also gives every value as a table.
 */
export default function TrendChart({ points, label }: TrendChartProps) {
  const frame = useRef<HTMLDivElement>(null);
  const width = useWidth(frame);
  const [active, setActive] = useState<number>();

  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const step = points.length > 1 ? plotWidth / (points.length - 1) : 0;
  const x = (i: number) => MARGIN.left + (points.length > 1 ? i * step : plotWidth / 2);
  const y = (value: number) => MARGIN.top + plotHeight * (1 - value / MAX_POINTS);

  const last = points.length - 1;
  const clamp = (i: number) => Math.min(last, Math.max(0, i));

  const pointAt = (event: PointerEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    const left = event.currentTarget.getBoundingClientRect().left;
    const offset = event.clientX - left - MARGIN.left;
    setActive(step > 0 ? clamp(Math.round(offset / step)) : 0);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = active ?? last;
    const next = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(clamp(next));
  };

  const line = points.map((point, i) => `${x(i)},${y(point.perRound)}`).join(' ');
  const area = points.length > 1 ? `${x(0)},${y(0)} ${line} ${x(last)},${y(0)}` : undefined;
  const shown = active === undefined ? undefined : points[active];

  return (
    <div
      ref={frame}
      className="trend-chart"
      style={{ height: HEIGHT }}
      tabIndex={0}
      role="group"
      aria-label={`${label}. Use the left and right arrow keys to read each game.`}
      onKeyDown={onKeyDown}
      onFocus={() => setActive((current) => current ?? last)}
      onBlur={() => setActive(undefined)}
    >
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          aria-hidden="true"
          onPointerMove={pointAt}
          onPointerDown={pointAt}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') setActive(undefined);
          }}
        >
          {TICKS.map((tick) => (
            <g key={tick}>
              <line
                className="trend-chart-grid"
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={y(tick)}
                y2={y(tick)}
              />
              <text
                className="trend-chart-tick trend-chart-tick-y"
                x={MARGIN.left - 8}
                y={y(tick)}
                dy="0.32em"
              >
                {formatPoints(tick)}
              </text>
            </g>
          ))}

          {points.length > 1 && (
            <>
              <text className="trend-chart-tick" x={x(0)} y={HEIGHT - 6} textAnchor="start">
                {formatDay(points[0].playedAt)}
              </text>
              <text className="trend-chart-tick" x={x(last)} y={HEIGHT - 6} textAnchor="end">
                {formatDay(points[last].playedAt)}
              </text>
            </>
          )}

          {area && <polygon className="trend-chart-area" points={area} />}
          <polyline className="trend-chart-line" points={line} />

          {shown && (
            <line
              className="trend-chart-crosshair"
              x1={x(active!)}
              x2={x(active!)}
              y1={MARGIN.top}
              y2={MARGIN.top + plotHeight}
            />
          )}

          {points.map((point, i) => (
            <circle
              key={`${point.playedAt}-${i}`}
              className={
                i === active ? 'trend-chart-dot trend-chart-dot-active' : 'trend-chart-dot'
              }
              cx={x(i)}
              cy={y(point.perRound)}
              r={i === active ? 6 : 4}
            />
          ))}

          {/* The latest value, labeled at the line's end. */}
          {points.length > 0 && (
            <text
              className="trend-chart-end"
              x={x(last) + 10}
              y={y(points[last].perRound)}
              dy="0.32em"
            >
              {formatPoints(points[last].perRound)}
            </text>
          )}
        </svg>
      )}

      {shown && (
        <div
          className="trend-chart-tooltip"
          style={{
            left: Math.min(Math.max(x(active!), 80), width - 80),
            top: y(shown.perRound),
            transform:
              y(shown.perRound) < 80
                ? 'translate(-50%, 16px)'
                : 'translate(-50%, calc(-100% - 16px))',
          }}
        >
          <span>
            <strong>{formatPoints(shown.perRound)}</strong> per round
          </span>
          <span>
            {formatDay(shown.playedAt)} · {roundsLabel(shown.rounds)} · {formatPoints(shown.total)}
          </span>
        </div>
      )}

      <p className="visually-hidden" aria-live="polite">
        {shown && describePoint(shown)}
      </p>
    </div>
  );
}
