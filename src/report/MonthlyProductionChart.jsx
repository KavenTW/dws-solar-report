import { useEffect, useRef } from 'react';
import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';
import { CHART_INK, CHART_GRID, SERIES_ROOFTOP } from './chartTheme';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, ChartDataLabels);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Print: Chart.js draws the bitmap at the on-screen width (~870px) and the
// print rules then squeeze it into the ~662px page column at the same height,
// so the chart printed condensed and soft. Before printing, redraw every chart
// at its printed width; restore the responsive size afterwards. 662px is the
// measured printed width of both the portfolio and the asset charts (496-498pt).
const PRINT_WIDTH_PX = 662;
const live = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeprint', () => {
    live.forEach(c => c.resize(PRINT_WIDTH_PX, c.canvas.parentElement?.clientHeight || c.height));
  });
  window.addEventListener('afterprint', () => { live.forEach(c => c.resize()); });
}

/**
 * Monthly generation, one bar per month.
 *
 * One series, so one colour. The chart previously ramped each bar across five
 * hues by its share of the maximum, which encoded bar height a second time in
 * colour and put two bars reading the same percentage in different colours —
 * March and August both printed 9%, one yellow and one orange. Height carries
 * magnitude; colour carries nothing here, so it stays constant.
 *
 * Only the peak month is labelled. A value above all twelve bars is noise on
 * paper, and the axis already carries the rest.
 */
export default function MonthlyProductionChart({ monthlyMwh }) {
  const canvasRef = useRef(null);
  const chartRef  = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) chartRef.current.destroy();

    const values = monthlyMwh.map(v => Math.round(v));
    const total  = values.reduce((s, v) => s + v, 0);
    // The first month at the maximum, not every month matching it: on a small
    // site the rounded values tie (100 Hamilton peaks at 6 MWh in four months)
    // and testing the value would label all of them.
    const peakIndex = values.indexOf(Math.max(...values));

    const chart = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels: MONTHS,
        datasets: [{
          data: values,
          backgroundColor: SERIES_ROOFTOP,
          borderRadius: 4,
          borderSkipped: false,
          categoryPercentage: 0.82, // ~2px of surface between adjacent bars
          barPercentage: 0.9,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        // Draw at 3x so text and bar edges stay sharp on paper.
        devicePixelRatio: Math.max(3, window.devicePixelRatio || 1),
        plugins: {
          legend: { display: false }, // one series — the section title names it
          tooltip: {
            callbacks: {
              label: ctx => ` ${ctx.parsed.y.toLocaleString()} MWh (${total ? Math.round(ctx.parsed.y / total * 100) : 0}%)`,
            },
          },
          datalabels: {
            anchor: 'end',
            align: 'top',
            offset: 0,
            font: { size: 11, weight: '600' },
            color: CHART_INK,
            // the extreme only
            display: ctx => ctx.dataIndex === peakIndex,
            formatter: v => `${v.toLocaleString()} MWh`,
          },
        },
        layout: { padding: { top: 20 } },
        scales: {
          x: {
            grid: { display: false },
            border: { color: CHART_GRID },
            ticks: { font: { size: 12 }, color: CHART_INK },
          },
          y: {
            grid: { color: CHART_GRID, drawTicks: false },
            border: { display: false },
            // unit named once on the axis, not repeated on every tick
            title: { display: true, text: 'MWh', font: { size: 11 }, color: CHART_INK },
            ticks: {
              font: { size: 12 },
              color: CHART_INK,
              maxTicksLimit: 5,
              callback: v => Math.round(v).toLocaleString(),
            },
            beginAtZero: true,
          },
        },
      },
    });

    chartRef.current = chart;
    live.add(chart);
    return () => { live.delete(chart); chart.destroy(); if (chartRef.current === chart) chartRef.current = null; };
  }, [monthlyMwh]);

  // Fills its wrapper rather than asserting 200px: print shrinks the wrapper to
  // 150px, and a fixed canvas height spilled the bars below the card outline.
  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />;
}
