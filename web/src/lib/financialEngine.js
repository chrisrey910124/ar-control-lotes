// ============================================================================
// AR CONTROL LOTES — MOTOR FINANCIERO COMPARTIDO (PRECISIÓN DECIMAL EXACTA)
// ============================================================================

export const PAYMENT_FREQUENCIES = {
  MENSUAL: { code: 'MENSUAL', label: 'Mensual', periodsPerYear: 12, daysInterval: 30 },
  QUINCENAL: { code: 'QUINCENAL', label: 'Quincenal', periodsPerYear: 24, daysInterval: 15 },
  SEMANAL: { code: 'SEMANAL', label: 'Semanal', periodsPerYear: 52, daysInterval: 7 }
};

/**
 * Redondeo financiero exacto a 2 decimales (evita drift de punto flotante)
 */
export function round2(value) {
  const num = Number(value) || 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatMXN(value) {
  return round2(value).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Precio Lista = Superficie (m²) * Precio por m²
 */
export function calculateListPrice(areaM2, pricePerM2) {
  const area = Math.max(0, Number(areaM2) || 0);
  const priceM2 = Math.max(0, Number(pricePerM2) || 0);
  return round2(area * priceM2);
}

/**
 * Precio Final = Precio Lista - Descuento Autorizado
 * Valida que nunca sea menor a minAuthorizedPrice salvo permiso canAuthorize
 */
export function calculateFinalPrice({
  listPrice,
  discountAmount = 0,
  minAuthorizedPrice = null,
  canAuthorize = false
}) {
  const safeList = Math.max(0, round2(listPrice));
  const safeDiscount = Math.max(0, round2(discountAmount));
  const proposedFinal = round2(Math.max(0, safeList - safeDiscount));
  const floorPrice = minAuthorizedPrice != null && Number(minAuthorizedPrice) > 0
    ? round2(minAuthorizedPrice)
    : round2(safeList * 0.85); // 15% máx descuento estándar si no hay floor explícito

  const belowMinimum = proposedFinal < floorPrice;
  const authorizedValid = !belowMinimum || Boolean(canAuthorize);
  const effectiveFinal = authorizedValid ? proposedFinal : floorPrice;

  return {
    listPrice: safeList,
    discountApplied: round2(safeList - effectiveFinal),
    finalPrice: effectiveFinal,
    minAuthorizedPrice: floorPrice,
    belowMinimum,
    authorizedValid,
    warning: belowMinimum && !canAuthorize
      ? `El precio con descuento ($${formatMXN(proposedFinal)}) es menor al mínimo autorizado ($${formatMXN(floorPrice)}). Requiere permiso de Autorización.`
      : null
  };
}

/**
 * Suma días o meses exactos a una fecha base ISO/Date para generar vencimientos
 */
export function computeDueDate(startDate, periodIndex, frequency = 'MENSUAL') {
  const base = startDate ? new Date(startDate) : new Date();
  const d = new Date(base.getTime());
  if (frequency === 'MENSUAL') {
    d.setMonth(d.getMonth() + periodIndex);
  } else if (frequency === 'QUINCENAL') {
    d.setDate(d.getDate() + periodIndex * 15);
  } else {
    d.setDate(d.getDate() + periodIndex * 7);
  }
  return d.toISOString().slice(0, 10);
}

/**
 * Amortización Francesa Exacta (saldos insolutos) para Mensual, Quincenal o Semanal.
 * Si tasa = 0, divide exacto ajustando centavos en la última cuota para que
 * la suma de capital sea exactamente igual al saldo financiado.
 */
export function calculateAmortization({
  areaM2 = 0,
  pricePerM2 = 0,
  listPrice = null,
  discountAmount = 0,
  minAuthorizedPrice = null,
  canAuthorize = false,
  downPaymentAmount = null,
  downPaymentPercent = 20,
  priorDeposits = 0,
  termCount = 36,
  annualRate = 12,
  frequency = 'MENSUAL',
  startDate = new Date().toISOString().slice(0, 10)
}) {
  const computedList = listPrice != null && Number(listPrice) > 0
    ? round2(listPrice)
    : calculateListPrice(areaM2, pricePerM2);

  const pricing = calculateFinalPrice({
    listPrice: computedList,
    discountAmount,
    minAuthorizedPrice,
    canAuthorize
  });

  const safeFinalPrice = pricing.finalPrice;
  const safeDown = downPaymentAmount != null
    ? Math.min(safeFinalPrice, Math.max(0, round2(downPaymentAmount)))
    : round2(safeFinalPrice * (Math.min(100, Math.max(0, Number(downPaymentPercent) || 0)) / 100));

  const safePriorDeposits = Math.min(round2(Math.max(0, safeFinalPrice - safeDown)), Math.max(0, round2(priorDeposits)));
  const effectiveDownPct = safeFinalPrice > 0 ? round2((safeDown / safeFinalPrice) * 100) : 0;
  const financedBalance = round2(Math.max(0, safeFinalPrice - safeDown - safePriorDeposits));

  const freqMeta = PAYMENT_FREQUENCIES[frequency] || PAYMENT_FREQUENCIES.MENSUAL;
  const n = Math.max(1, Math.round(Number(termCount) || 1));
  const safeAnnualRate = Math.max(0, Number(annualRate) || 0);
  const periodRate = (safeAnnualRate / 100) / freqMeta.periodsPerYear;

  let baseInstallment = 0;
  if (financedBalance <= 0) {
    baseInstallment = 0;
  } else if (periodRate === 0) {
    baseInstallment = round2(financedBalance / n);
  } else {
    const factor = Math.pow(1 + periodRate, n);
    baseInstallment = round2((financedBalance * periodRate * factor) / (factor - 1));
  }

  const schedule = [];
  let currentBalance = financedBalance;
  let totalInterest = 0;
  let totalPrincipal = 0;

  for (let idx = 1; idx <= n; idx++) {
    const dueDate = computeDueDate(startDate, idx, freqMeta.code);
    let interestAmount = 0;
    let principalAmount = 0;
    let paymentAmount = 0;
    let nextBalance = 0;

    if (financedBalance <= 0) {
      interestAmount = 0;
      principalAmount = 0;
      paymentAmount = 0;
      nextBalance = 0;
    } else if (periodRate === 0) {
      interestAmount = 0;
      if (idx === n) {
        // Ajuste exacto de centavos en la última cuota
        principalAmount = round2(currentBalance);
        paymentAmount = principalAmount;
        nextBalance = 0;
      } else {
        principalAmount = Math.min(baseInstallment, currentBalance);
        paymentAmount = principalAmount;
        nextBalance = round2(currentBalance - principalAmount);
      }
    } else {
      interestAmount = round2(currentBalance * periodRate);
      if (idx === n) {
        principalAmount = round2(currentBalance);
        paymentAmount = round2(principalAmount + interestAmount);
        nextBalance = 0;
      } else {
        principalAmount = round2(Math.min(currentBalance, Math.max(0, baseInstallment - interestAmount)));
        paymentAmount = round2(principalAmount + interestAmount);
        nextBalance = round2(Math.max(0, currentBalance - principalAmount));
      }
    }

    totalInterest = round2(totalInterest + interestAmount);
    totalPrincipal = round2(totalPrincipal + principalAmount);

    schedule.push({
      installment_number: idx,
      due_date: dueDate,
      initial_balance: round2(currentBalance),
      payment_amount: paymentAmount,
      principal_amount: principalAmount,
      interest_amount: interestAmount,
      final_balance: nextBalance
    });

    currentBalance = nextBalance;
  }

  const totalToPay = round2(safeDown + safePriorDeposits + totalPrincipal + totalInterest);

  return {
    ...pricing,
    downPaymentAmount: safeDown,
    downPaymentPercent: effectiveDownPct,
    priorDeposits: safePriorDeposits,
    financedBalance,
    frequency: freqMeta.code,
    frequencyLabel: freqMeta.label,
    termCount: n,
    annualRate: safeAnnualRate,
    periodRatePercent: round2(periodRate * 100),
    installmentPayment: baseInstallment,
    totalPrincipal,
    totalInterest,
    totalToPay,
    schedule
  };
}

/**
 * Cálculo automático de intereses moratorios cuando hoy > due_date (respetando días de gracia)
 * @param {Object} params
 * @param {number} params.overdueBalance - Saldo vencido pendiente de la cuota
 * @param {string|Date} params.dueDate - Fecha de vencimiento
 * @param {string|Date} params.referenceDate - Fecha actual o fecha de pago
 * @param {number} params.monthlyMoratoryRatePct - Tasa moratoria mensual (ej. 3.0 = 3% mensual)
 * @param {number} params.graceDays - Días de gracia tolerados antes de marcar mora (default 0 para compatibilidad)
 */
export function calculateMoratoryInterest({
  overdueBalance,
  dueDate,
  referenceDate = new Date(),
  monthlyMoratoryRatePct = 3.0,
  graceDays = 0
}) {
  const balance = Math.max(0, round2(overdueBalance));
  const safeGrace = Math.max(0, Math.round(Number(graceDays) || 0));
  if (balance <= 0 || !dueDate) {
    return { daysLate: 0, graceDays: safeGrace, withinGracePeriod: false, moratoryInterest: 0, isOverdue: false };
  }

  const due = new Date(dueDate);
  const ref = new Date(referenceDate);
  // Comparar por día calendario (medianoche UTC)
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const refUtc = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());

  const diffDays = Math.floor((refUtc - dueUtc) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return { daysLate: 0, graceDays: safeGrace, withinGracePeriod: false, moratoryInterest: 0, isOverdue: false };
  }

  if (safeGrace > 0 && diffDays <= safeGrace) {
    return {
      daysLate: diffDays,
      graceDays: safeGrace,
      withinGracePeriod: true,
      moratoryInterest: 0,
      isOverdue: false
    };
  }

  const dailyRate = (Math.max(0, Number(monthlyMoratoryRatePct) || 0) / 100) / 30;
  const moratoryInterest = round2(balance * dailyRate * diffDays);

  return {
    daysLate: diffDays,
    graceDays: safeGrace,
    withinGracePeriod: false,
    moratoryInterest,
    isOverdue: true
  };
}

/**
 * Simulador de Reestructura de Deuda y Abonos a Capital:
 * Permite recalcular mensualidades por:
 * - 'REDUCE_PAYMENT': mantiene o ajusta el plazo restante y reduce el importe de la cuota periódica.
 * - 'REDUCE_TERM': mantiene (o eleva) el importe de la cuota actual y recorta el número de mensualidades.
 */
export function calculateDebtRestructuring({
  principalBalance = 0,
  overdueMoratory = 0,
  capitalPrepayment = 0,
  currentInstallment = 0,
  remainingTermCount = 24,
  annualRate = 12,
  frequency = 'MENSUAL',
  mode = 'REDUCE_PAYMENT',
  startDate = new Date().toISOString().slice(0, 10)
}) {
  const safePrincipal = Math.max(0, round2(principalBalance));
  const safeMoratory = Math.max(0, round2(overdueMoratory));
  const safePrepayment = Math.max(0, round2(capitalPrepayment));
  const grossDebt = round2(safePrincipal + safeMoratory);
  const newBalance = round2(Math.max(0, grossDebt - safePrepayment));

  const freqMeta = PAYMENT_FREQUENCIES[frequency] || PAYMENT_FREQUENCIES.MENSUAL;
  const safeAnnualRate = Math.max(0, Number(annualRate) || 0);
  const periodRate = (safeAnnualRate / 100) / freqMeta.periodsPerYear;
  const origTerm = Math.max(1, Math.round(Number(remainingTermCount) || 1));

  let targetTerm = origTerm;
  let targetPayment = Math.max(0, round2(currentInstallment));

  if (newBalance <= 0) {
    return {
      mode,
      previousDebt: grossDebt,
      capitalPrepayment: safePrepayment,
      newFinancedBalance: 0,
      previousTermCount: origTerm,
      newTermCount: 0,
      previousInstallment: targetPayment,
      newInstallment: 0,
      totalInterest: 0,
      totalToPay: 0,
      frequency: freqMeta.code,
      frequencyLabel: freqMeta.label,
      annualRate: safeAnnualRate,
      schedule: []
    };
  }

  if (mode === 'REDUCE_TERM') {
    const minNeededInterest = periodRate > 0 ? round2(newBalance * periodRate) + 1 : 1;
    const effectivePmt = targetPayment > minNeededInterest
      ? targetPayment
      : round2(Math.max(minNeededInterest, newBalance / Math.max(1, Math.floor(origTerm / 2))));
    if (periodRate === 0) {
      targetTerm = Math.max(1, Math.ceil(newBalance / effectivePmt));
    } else {
      const ratio = 1 - (newBalance * periodRate) / effectivePmt;
      if (ratio <= 0) {
        targetTerm = origTerm;
      } else {
        targetTerm = Math.max(1, Math.min(origTerm * 2, Math.ceil(-Math.log(ratio) / Math.log(1 + periodRate))));
      }
    }
    targetPayment = effectivePmt;
  } else {
    targetTerm = origTerm;
    if (periodRate === 0) {
      targetPayment = round2(newBalance / targetTerm);
    } else {
      const factor = Math.pow(1 + periodRate, targetTerm);
      targetPayment = round2((newBalance * periodRate * factor) / (factor - 1));
    }
  }

  const schedule = [];
  let running = newBalance;
  let totalInterest = 0;

  for (let idx = 1; idx <= targetTerm; idx++) {
    const dueDate = computeDueDate(startDate, idx, freqMeta.code);
    const interest = periodRate === 0 ? 0 : round2(running * periodRate);
    let principal = 0;
    let pmt = 0;
    let nextBal = 0;

    if (idx === targetTerm) {
      principal = round2(running);
      pmt = round2(principal + interest);
      nextBal = 0;
    } else {
      principal = round2(Math.min(running, Math.max(0, targetPayment - interest)));
      pmt = round2(principal + interest);
      nextBal = round2(Math.max(0, running - principal));
    }
    totalInterest = round2(totalInterest + interest);
    schedule.push({
      installment_number: idx,
      due_date: dueDate,
      initial_balance: round2(running),
      payment_amount: pmt,
      principal_amount: principal,
      interest_amount: interest,
      final_balance: nextBal
    });
    running = nextBal;
    if (running <= 0 && idx < targetTerm) {
      targetTerm = idx;
      break;
    }
  }

  const firstPayment = schedule[0]?.payment_amount ?? targetPayment;
  return {
    mode,
    previousDebt: grossDebt,
    overdueMoratory: safeMoratory,
    capitalPrepayment: safePrepayment,
    newFinancedBalance: newBalance,
    previousTermCount: origTerm,
    newTermCount: schedule.length,
    previousInstallment: round2(currentInstallment),
    newInstallment: firstPayment,
    termSaved: Math.max(0, origTerm - schedule.length),
    paymentDelta: round2((Number(currentInstallment) || 0) - firstPayment),
    totalInterest,
    totalToPay: round2(newBalance + totalInterest),
    frequency: freqMeta.code,
    frequencyLabel: freqMeta.label,
    annualRate: safeAnnualRate,
    schedule
  };
}

