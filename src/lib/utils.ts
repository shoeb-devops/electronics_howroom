import prisma from './prisma'

/**
 * Generate sequential reference numbers like INV-2026-0001
 */
export async function generateReference(prefix: string, txClient?: any): Promise<string> {
  const year = new Date().getFullYear()
  const db = txClient || prisma
  
  // Use upsert to atomically increment
  const sequence = await db.sequence.upsert({
    where: {
      prefix_year: { prefix, year }
    },
    update: {
      currentValue: { increment: 1 }
    },
    create: {
      prefix,
      year,
      currentValue: 1,
    },
  })

  const paddedNumber = String(sequence.currentValue).padStart(4, '0')
  return `${prefix}-${year}-${paddedNumber}`
}

/**
 * Format currency in BDT
 */
export function formatCurrency(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount
  return `৳${num.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}

/**
 * Format date in DD-MM-YYYY
 */
export function formatDate(date: Date | string): string {
  const d = new Date(date)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}-${month}-${year}`
}

/**
 * Format date with time
 */
export function formatDateTime(date: Date | string): string {
  const d = new Date(date)
  return `${formatDate(d)} ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
}

/**
 * Calculate installment schedule
 */
export function calculateInstallments(params: {
  totalAmount: number
  downPayment: number
  numberOfInstallments: number
  serviceChargeRate: number // percentage
  frequency: 'WEEKLY' | 'MONTHLY'
  startDate: Date
}): {
  financedAmount: number
  serviceCharge: number
  totalPayable: number
  installmentAmount: number
  schedule: Array<{
    installmentNo: number
    dueDate: Date
    amount: number
  }>
} {
  const financedAmount = params.totalAmount - params.downPayment
  const serviceCharge = financedAmount * (params.serviceChargeRate / 100)
  const totalPayable = financedAmount + serviceCharge
  const installmentAmount = Math.ceil(totalPayable / params.numberOfInstallments)
  
  const schedule = []
  let remainingAmount = totalPayable
  
  for (let i = 1; i <= params.numberOfInstallments; i++) {
    const dueDate = new Date(params.startDate)
    if (params.frequency === 'MONTHLY') {
      dueDate.setMonth(dueDate.getMonth() + i)
    } else {
      dueDate.setDate(dueDate.getDate() + (i * 7))
    }
    
    const amount = i === params.numberOfInstallments 
      ? remainingAmount // Last installment gets the remainder
      : installmentAmount
    
    remainingAmount -= installmentAmount
    
    schedule.push({
      installmentNo: i,
      dueDate,
      amount: Math.max(0, amount),
    })
  }

  return {
    financedAmount,
    serviceCharge,
    totalPayable,
    installmentAmount,
    schedule,
  }
}

/**
 * Generate SKU from brand and product info
 */
export function generateSku(brandCode: string, categoryCode: string, sequence: number): string {
  return `${brandCode.substring(0, 3).toUpperCase()}-${categoryCode.substring(0, 3).toUpperCase()}-${String(sequence).padStart(4, '0')}`
}

/**
 * Decimal-safe arithmetic helpers
 */
export function safeAdd(...nums: (number | string)[]): number {
  return nums.reduce((sum: number, n) => {
    const val = typeof n === 'string' ? parseFloat(n) : n
    return Math.round((sum + val) * 100) / 100
  }, 0)
}

export function safeSubtract(a: number | string, b: number | string): number {
  const numA = typeof a === 'string' ? parseFloat(a) : a
  const numB = typeof b === 'string' ? parseFloat(b) : b
  return Math.round((numA - numB) * 100) / 100
}

export function safeMultiply(a: number | string, b: number | string): number {
  const numA = typeof a === 'string' ? parseFloat(a) : a
  const numB = typeof b === 'string' ? parseFloat(b) : b
  return Math.round((numA * numB) * 100) / 100
}

/**
 * API response helpers
 */
export function successResponse(data: unknown, message?: string) {
  return Response.json({ success: true, data, message }, { status: 200 })
}

export function errorResponse(message: string, status = 400) {
  return Response.json({ success: false, error: message }, { status })
}

export function paginatedResponse(data: unknown[], total: number, page: number, limit: number) {
  return Response.json({
    success: true,
    data,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  })
}

/**
 * Parse pagination from request
 */
export function parsePagination(searchParams: URLSearchParams) {
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'))
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20')))
  const skip = (page - 1) * limit
  return { page, limit, skip }
}

/**
 * Parse date range from request
 */
export function parseDateRange(searchParams: URLSearchParams) {
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  return {
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to + 'T23:59:59') : undefined,
  }
}
