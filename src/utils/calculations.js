const CONSTANTS = {
  lbsPerTonne:  2204.62,
  // U.S. EIA Electric Power Annual 2025: residential sales 1,519,150,969 MWh
  // ÷ 144,800,940 residential customers (Tables 2.2 and 2.1).
  avgHomeKwhYr: 10491,
};

export const AVG_HOME_KWH_YR = CONSTANTS.avgHomeKwhYr;
export const AVG_HOME_NOTE = "U.S. EIA average annual residential electricity sales per customer, 2025 (10,491 kWh/yr)";

const roundup = (val, dec) => {
  const f = Math.pow(10, dec);
  return Math.ceil(val * f) / f;
};

export function computeCalc(p) {
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  // Edge-case guards — throw descriptive errors caught by useCalc
  if (!p.annualMwhHelioScope || p.annualMwhHelioScope <= 0)
    throw new Error('Annual generation (MWh) must be greater than 0.');

  // totalDCkW of 0 is legal: the report renders without sizing figures.
  const totalDCkW = (p.rooftopSizeDCkW || 0) + (p.carportSizeDCkW || 0);

  // annualSiteLoadMwh is optional — when absent, consumption/offset outputs are
  // null (meaning "not provided"), never arithmetic on zero.
  const hasSiteLoad = (p.annualSiteLoadMwh || 0) > 0;

  const annualMwh  = p.annualMwhHelioScope;
  const annualKwh  = annualMwh * 1000;
  const monthlyMwh = p.monthlyPct.map(pct => pct / 100 * annualMwh);
  const pct        = p.monthlyPct;
  const roofUtil   = p.rooftopTotalSqFt > 0 ? p.rooftopAreaUsedSqFt / p.rooftopTotalSqFt : 0;
  const gridImport  = hasSiteLoad ? Math.max(0, p.annualSiteLoadMwh - annualMwh) : null;
  const solarOffset = hasSiteLoad ? annualMwh / p.annualSiteLoadMwh : null;
  const energyIntensity = (hasSiteLoad && p.rooftopTotalSqFt > 0)
    ? (p.annualSiteLoadMwh * 1000) / p.rooftopTotalSqFt
    : 0;

  // PPA pricing
  const year1UtilityRate = p.year1AvoidedChargesUSD / annualKwh;
  const ppaRate          = year1UtilityRate * (1 - p.ppaDiscountRate);
  const yr1ElecSavings   = p.year1AvoidedChargesUSD * p.ppaDiscountRate;
  const yr1TotalUtilBillNoSolar   = hasSiteLoad ? p.annualSiteLoadMwh * 1000 * year1UtilityRate : null;
  const yr1TotalUtilBillWithSolar = hasSiteLoad
    ? (p.annualSiteLoadMwh - annualMwh) * 1000 * year1UtilityRate + annualKwh * ppaRate
    : null;

  const ppaRECPrice   = p.recEnabled   ? p.year1RECValue       * (1 - p.ppaDiscountRate) : 0;
  const ppaWAIREPrice = p.waireEnabled ? p.year1WAIREPointValue * (1 - p.ppaDiscountRate) : 0;

  // WAIRE
  let waireInstallPoints = 0, waireYear1GenPoints = 0, waireYear1TotalPoints = 0;
  let waireYear1ValueUSD = 0, waireYear1SavingsUSD = 0, waireRecurringPoints = 0, waireRecurringValueUSD = 0;
  let waire15YrOnlyPoints = 0, waire15YrTotalPoints = 0, waire15YrTotalValueUSD = 0, waireYrs2to15ValueUSD = 0;
  let waireYear1MktValueUSD = 0, waire15YrTotalMktValueUSD = 0, waireYrs2to15MktValueUSD = 0;

  if (p.waireEnabled) {
    const WAIRE_INSTALL_PTS_PER_MW = p.waireInstallPtsPerMW;
    // Guard the divisor: a zero/blank MWh-per-point input must yield 0 points, not Infinity.
    const WAIRE_GEN_PTS_PER_MWH   = p.waireGenMwhPerPt > 0 ? 1 / p.waireGenMwhPerPt : 0;
    const systemMW                 = totalDCkW / 1000;
    waireInstallPoints      = roundup(systemMW * WAIRE_INSTALL_PTS_PER_MW, 1);
    waireYear1GenPoints     = roundup(p.annualMwhHelioScope * WAIRE_GEN_PTS_PER_MWH, 1);
    waireYear1TotalPoints   = waireInstallPoints + waireYear1GenPoints;
    waireYear1ValueUSD      = waireYear1TotalPoints * ppaWAIREPrice;
    waireYear1SavingsUSD    = waireYear1TotalPoints * p.year1WAIREPointValue * p.ppaDiscountRate;
    waireRecurringPoints    = waireYear1GenPoints;
    waireRecurringValueUSD  = waireRecurringPoints * ppaWAIREPrice;
    waire15YrOnlyPoints     = waireYear1GenPoints * (p.ppaTerm - 1);
    waire15YrTotalPoints    = waireYear1TotalPoints + waire15YrOnlyPoints;
    waire15YrTotalValueUSD  = waire15YrTotalPoints * ppaWAIREPrice;
    waireYrs2to15ValueUSD   = waire15YrOnlyPoints * ppaWAIREPrice;
    waireYear1MktValueUSD     = waireYear1TotalPoints * p.year1WAIREPointValue;
    waire15YrTotalMktValueUSD = waire15YrTotalPoints * p.year1WAIREPointValue;
    waireYrs2to15MktValueUSD  = waire15YrOnlyPoints * p.year1WAIREPointValue;
  }

  // Emissions
  const annualCO2e   = (annualKwh / 1000) * p.gridEmissionsIntensity / CONSTANTS.lbsPerTonne;
  const lifetimeCO2e = Array.from({ length: p.ppaTerm }, (_, i) =>
    (annualKwh * Math.pow(1 - p.degradationRate, i) / 1000) * p.gridEmissionsIntensity / CONSTANTS.lbsPerTonne
  ).reduce((a, b) => a + b, 0);
  // Same term and degradation as lifetimeCO2e, so the two columns describe one series.
  const lifetimeMwh  = Array.from({ length: p.ppaTerm || 0 }, (_, i) =>
    annualKwh * Math.pow(1 - p.degradationRate, i) / 1000
  ).reduce((a, b) => a + b, 0);
  const equivHomes   = Math.round(annualKwh / (p.avgHomeKwhYr || CONSTANTS.avgHomeKwhYr));

  // Cumulative savings scenarios
  function annualSavings(y, utilEsc) {
    const genKwh    = annualKwh * Math.pow(1 - p.degradationRate, y - 1);
    const utilRateY = year1UtilityRate * Math.pow(1 + utilEsc, y - 1);
    const ppaRateY  = ppaRate * Math.pow(1 + (p.ppaEscalationRate || 0), y - 1);
    return genKwh * (utilRateY - ppaRateY);
  }

  const savingsLabels = [];
  for (let y = 1; y <= p.ppaTerm; y++) savingsLabels.push(`Yr ${y}`);

  const scenarios = p.utilityEscalationRates.map(rate => {
    const cumSavings = [];
    let cum = 0;
    for (let y = 1; y <= p.ppaTerm; y++) {
      cum += annualSavings(y, rate);
      cumSavings.push(Math.round(cum));
    }
    return { rate, cumSavings };
  });

  const yr1RECSavings = p.recEnabled ? annualMwh * (p.year1RECValue - ppaRECPrice) : 0;
  const yr1SubTotal   = yr1ElecSavings + yr1RECSavings + waireYear1SavingsUSD;

  const yr1BillReduction       = hasSiteLoad ? yr1TotalUtilBillNoSolar - yr1TotalUtilBillWithSolar : null;
  const yr1BillReductionPerMwh = hasSiteLoad ? yr1BillReduction / annualMwh : null;

  const waireYear1PpaMwhRate = p.waireEnabled ? waireYear1TotalPoints * ppaWAIREPrice / annualMwh : 0;
  const waireYear1MktMwhRate = p.waireEnabled ? waireYear1MktValueUSD / annualMwh : 0;

  return {
    months, annualMwh, annualKwh, monthlyMwh, pct, totalDCkW, roofUtil,
    hasSiteLoad, gridImport, solarOffset, energyIntensity,
    year1UtilityRate, ppaRate, yr1ElecSavings, yr1TotalUtilBillNoSolar, yr1TotalUtilBillWithSolar,
    yr1BillReduction, yr1BillReductionPerMwh,
    ppaRECPrice, ppaWAIREPrice,
    waireYear1PpaMwhRate, waireYear1MktMwhRate,
    yr1RECSavings, yr1SubTotal,
    waireInstallPoints, waireYear1GenPoints, waireYear1TotalPoints,
    waireYear1ValueUSD, waireYear1SavingsUSD, waireRecurringPoints, waireRecurringValueUSD,
    waire15YrOnlyPoints, waire15YrTotalPoints, waire15YrTotalValueUSD, waireYrs2to15ValueUSD,
    waireYear1MktValueUSD, waire15YrTotalMktValueUSD, waireYrs2to15MktValueUSD,
    annualCO2e, lifetimeCO2e, lifetimeMwh, equivHomes,
    savingsLabels, scenarios,
  };
}
