import MonthlyProductionChart from './MonthlyProductionChart';
import { AVG_HOME_NOTE } from '../utils/calculations';

export default function ReportSectionGeneration({ p, calc, titleSuffix }) {
  // eGRID total output rates are CO₂e, and the label names the source rather
  // than a year: eGRID publishes data years in arrears, and the calendar year
  // that used to sit here read as a 2026 data vintage.
  const lbsMwhStr = `${Math.round(p.gridEmissionsIntensity).toLocaleString()} lbs CO₂e/MWh (${Math.round(p.gridEmissionsIntensity / (2204.62 / 1000))} kg CO₂e/MWh)`;

  return (
    <div className="section">
      <div className="section-title">Annual Generation &amp; Emissions{titleSuffix ? ` — ${titleSuffix}` : ''}</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {p.showGenerationSection && (
          <div className="card">
            <div className="card-title">Monthly Production Distribution</div>
            <div style={{ marginBottom: '10px', fontSize: '14px', color: 'var(--muted)' }}>
              Annual Total: <strong style={{ color: 'var(--primary-dark)' }}>{Math.round(calc.annualMwh).toLocaleString()} MWh</strong>
              &nbsp;&bull;&nbsp; HelioScope / PVsyst simulation basis
            </div>
            <div className="production-chart-wrap" style={{ height: '200px' }}>
              <MonthlyProductionChart monthlyMwh={calc.monthlyMwh} />
            </div>
          </div>
        )}

        {p.showEmissionsSection && (
          <div className="card">
            <div className="card-title">Avoided Grid Emissions</div>
            <table className="fin-table">
              <tbody>
                {p.gridEmissionsRegion && <tr><td>Jurisdiction</td><td>{p.gridEmissionsRegion}</td></tr>}
                <tr><td>Grid Emissions Factor (EPA eGRID)*</td><td>{lbsMwhStr}</td></tr>
                <tr><td>Annual Generation</td><td>{Math.round(calc.annualMwh).toLocaleString()} MWh</td></tr>
                <tr><td>{p.ppaTerm}-Year Generation</td><td>{(Math.round((calc.lifetimeMwh || 0) / 100) * 100).toLocaleString()} MWh</td></tr>
                <tr><td>Annual Avoided CO₂e</td><td><strong>{Math.round(calc.annualCO2e).toLocaleString()} tonnes</strong></td></tr>
                <tr><td>{p.ppaTerm}-Year Avoided CO₂e</td><td><strong>{(Math.round(calc.lifetimeCO2e / 100) * 100).toLocaleString()} tonnes</strong></td></tr>
                <tr><td>Equiv. {p.equivHomesLabel} Homes / Year**</td><td>~{Math.round(calc.equivHomes).toLocaleString()} homes</td></tr>
              </tbody>
            </table>
            {p.gridEmissionsSource && (
              <div className="info-box" style={{ marginTop: '12px' }}>
                <strong>Source:</strong> {p.gridEmissionsSource}
              </div>
            )}
            <div className="footnote" style={{ marginTop: '10px' }}>
              * CO₂e avoidance estimates are based on the applicable regional grid emissions factor from {p.gridEmissionsSource || 'U.S. EPA eGRID / applicable grid authority'}. Figures assume full displacement of grid electricity by solar generation and include module degradation over the {p.ppaTerm}-year term. Actual avoided emissions may vary with changes to grid fuel mix, system output, and site consumption patterns.
            </div>
            <div className="footnote" style={{ marginTop: '6px' }}>
              ** Equivalent homes calculation based on {AVG_HOME_NOTE}.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
