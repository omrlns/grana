import { describe, expect, it } from 'vitest'
import { availableCredit, invoiceStatus, invoiceToPay, remainingToPay, summarizeInvoice } from './invoices'

// Nubank January/2027 invoice: purchases 19/12–18/01, due 25/01.
const jan = { periodStart: '2026-12-19', closingDate: '2027-01-18', dueDate: '2027-01-25' }

describe('invoiceStatus', () => {
  it('future before the period starts', () => {
    expect(invoiceStatus({ ...jan, total: 5000, paid: 0, today: '2026-12-09' })).toBe('future')
  })

  it('open while taking purchases (closing day included)', () => {
    expect(invoiceStatus({ ...jan, total: 5000, paid: 0, today: '2026-12-19' })).toBe('open')
    expect(invoiceStatus({ ...jan, total: 5000, paid: 0, today: '2027-01-18' })).toBe('open')
  })

  it('closed after closing until the due date (due day included)', () => {
    expect(invoiceStatus({ ...jan, total: 5000, paid: 0, today: '2027-01-19' })).toBe('closed')
    expect(invoiceStatus({ ...jan, total: 5000, paid: 2000, today: '2027-01-25' })).toBe('closed')
  })

  it('overdue after the due date when not fully paid', () => {
    expect(invoiceStatus({ ...jan, total: 5000, paid: 4999, today: '2027-01-26' })).toBe('overdue')
  })

  it('paid once payments cover the total, even before closing', () => {
    expect(invoiceStatus({ ...jan, total: 5000, paid: 5000, today: '2027-01-26' })).toBe('paid')
    expect(invoiceStatus({ ...jan, total: 5000, paid: 6000, today: '2027-01-10' })).toBe('paid')
  })

  it('a closed invoice with nothing to pay counts as paid', () => {
    expect(invoiceStatus({ ...jan, total: 0, paid: 0, today: '2027-01-20' })).toBe('paid')
  })
})

describe('invoiceToPay', () => {
  const nubank = [{ closingDay: 18, dueDay: 25, startsAt: { year: 1900, month: 1 } }]
  const c6 = [{ closingDay: 28, dueDay: 5, startsAt: { year: 1900, month: 1 } }]

  it('before closing: the open invoice (due this month)', () => {
    expect(invoiceToPay(nubank, '2026-12-09')).toEqual({ year: 2026, month: 12 })
  })

  it('between closing and due date: the invoice that just closed', () => {
    expect(invoiceToPay(nubank, '2026-12-20')).toEqual({ year: 2026, month: 12 })
    expect(invoiceToPay(nubank, '2026-12-25')).toEqual({ year: 2026, month: 12 })
  })

  it('after the due date: the next one', () => {
    expect(invoiceToPay(nubank, '2026-12-26')).toEqual({ year: 2027, month: 1 })
  })

  it('handles due dates in the month after closing', () => {
    // C6 December invoice closes 28/12 and is due 05/01.
    expect(invoiceToPay(c6, '2027-01-03')).toEqual({ year: 2026, month: 12 })
    expect(invoiceToPay(c6, '2027-01-06')).toEqual({ year: 2027, month: 1 })
  })
})

describe('summarizeInvoice', () => {
  it('combines dates, totals and status', () => {
    const nubank = [{ closingDay: 18, dueDay: 25, startsAt: { year: 1900, month: 1 } }]
    expect(summarizeInvoice(nubank, { year: 2027, month: 1 }, { total: 5000, paid: 1000 }, '2027-01-20')).toEqual({
      month: { year: 2027, month: 1 },
      periodStart: '2026-12-19',
      closingDate: '2027-01-18',
      dueDate: '2027-01-25',
      total: 5000,
      paid: 1000,
      remaining: 4000,
      status: 'closed',
    })
  })
})

describe('remainingToPay', () => {
  it('never goes negative', () => {
    expect(remainingToPay(5000, 2000)).toBe(3000)
    expect(remainingToPay(5000, 7000)).toBe(0)
  })
})

describe('availableCredit (rule 9)', () => {
  it('limit minus unpaid purchases, future installments included', () => {
    // 3x R$ 1.000 purchase: balance −3.000 → available 7.000 of 10.000
    expect(availableCredit(1000000, -300000)).toBe(700000)
  })

  it('paying the invoice frees up the limit', () => {
    expect(availableCredit(1000000, -300000 + 100000)).toBe(800000)
  })
})
