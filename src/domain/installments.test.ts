import { describe, expect, it } from 'vitest'
import { buildInstallments, splitInstallments } from './installments'

describe('splitInstallments (rule 4)', () => {
  it('splits evenly when possible', () => {
    expect(splitInstallments(30000, 3)).toEqual([10000, 10000, 10000])
  })

  it('puts the rounding remainder in the first installment', () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333])
    expect(splitInstallments(100, 7)).toEqual([16, 14, 14, 14, 14, 14, 14])
  })

  it('always sums back to the total', () => {
    for (const [total, count] of [[99999, 12], [1, 1], [123457, 10], [5, 5]]) {
      expect(splitInstallments(total, count).reduce((a, b) => a + b, 0)).toBe(total)
    }
  })

  it('rejects invalid input', () => {
    expect(() => splitInstallments(0, 2)).toThrow()
    expect(() => splitInstallments(100, 0)).toThrow()
    expect(() => splitInstallments(100, 49)).toThrow()
    expect(() => splitInstallments(10.5, 2)).toThrow()
  })
})

describe('buildInstallments', () => {
  it('one installment per consecutive invoice, competence date shifted month by month', () => {
    const result = buildInstallments({
      purchaseDate: '2026-12-20',
      total: 100000,
      count: 3,
      invoiceMonth: { year: 2027, month: 1 },
    })
    expect(result).toEqual([
      { number: 1, amount: 33334, date: '2026-12-20', invoiceMonth: { year: 2027, month: 1 } },
      { number: 2, amount: 33333, date: '2027-01-20', invoiceMonth: { year: 2027, month: 2 } },
      { number: 3, amount: 33333, date: '2027-02-20', invoiceMonth: { year: 2027, month: 3 } },
    ])
  })

  it('clamps competence dates at month end', () => {
    const dates = buildInstallments({ purchaseDate: '2027-01-31', total: 300, count: 3, invoiceMonth: { year: 2027, month: 2 } }).map(
      (i) => i.date,
    )
    expect(dates).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
  })

  it('à vista is a single installment', () => {
    expect(buildInstallments({ purchaseDate: '2026-12-09', total: 4590, count: 1, invoiceMonth: { year: 2026, month: 12 } })).toHaveLength(1)
  })

  it('skips installments paid before using GRANA', () => {
    const result = buildInstallments({
      purchaseDate: '2026-09-10',
      total: 120000,
      count: 10,
      invoiceMonth: { year: 2026, month: 9 },
      firstNumber: 4,
    })
    expect(result.map((i) => i.number)).toEqual([4, 5, 6, 7, 8, 9, 10])
    expect(result[0]).toMatchObject({ amount: 12000, date: '2026-12-10', invoiceMonth: { year: 2026, month: 12 } })
  })

  it('rejects a first installment outside 1..count', () => {
    expect(() =>
      buildInstallments({ purchaseDate: '2026-12-09', total: 100, count: 2, invoiceMonth: { year: 2026, month: 12 }, firstNumber: 3 }),
    ).toThrow()
  })
})
