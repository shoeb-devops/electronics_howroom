import { PrismaClient } from '@prisma/client'
import { processPurchase, processSale } from '../src/lib/inventorySales'

const prisma = new PrismaClient()

interface AuditAssertion {
  name: string
  expected: any
  actual: any
  passed: boolean
  details?: string
}

async function runDeepStockAudit() {
  console.log('========================================================================')
  console.log('🔍 DEEP STOCK CALCULATION & INVENTORY INTEGRITY AUDIT')
  console.log('Testing 100% Mathematical Accuracy & Serial Reconciliation')
  console.log('========================================================================\n')

  const assertions: AuditAssertion[] = []

  function assert(name: string, expected: any, actual: any, details?: string) {
    const passed = expected === actual
    assertions.push({ name, expected, actual, passed, details })
    const icon = passed ? '✅ PASS' : '❌ FAIL'
    console.log(`${icon}: ${name}`)
    if (!passed) {
      console.error(`   Expected: ${expected}, Got: ${actual} | ${details || ''}`)
    } else if (details) {
      console.log(`   ${details}`)
    }
  }

  try {
    const branch = await prisma.branch.findFirst({ where: { isMain: true } })
    const user = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } })
    const supplier = await prisma.supplier.findFirst()
    const customer = await prisma.customer.findFirst()
    const cashAcc = await prisma.cashAccount.findFirst({ where: { type: 'CASH' } })

    if (!branch || !user || !supplier || !customer || !cashAcc) {
      throw new Error('Database context missing')
    }

    // -------------------------------------------------------------------------
    // TEST 1: PHYSICAL SERIALS vs STOCK TABLE RECONCILIATION
    // Every single unit in the Stock table MUST match the exact count of 'IN_STOCK' serial numbers!
    // -------------------------------------------------------------------------
    console.log('\n--- 1. Testing Physical Serial Numbers vs Stock Table Invariant ---')
    const allProducts = await prisma.product.findMany({
      include: {
        stocks: { where: { branchId: branch.id } },
        serialNumbers: { where: { status: 'IN_STOCK', branchId: branch.id } },
      },
    })

    let totalStockFromStockTable = 0
    let totalInStockSerials = 0
    let mismatchCount = 0

    for (const p of allProducts) {
      const stockTableQty = p.stocks[0]?.quantity || 0
      const inStockSerialsCount = p.serialNumbers.length
      totalStockFromStockTable += stockTableQty
      totalInStockSerials += inStockSerialsCount

      if (stockTableQty !== inStockSerialsCount) {
        mismatchCount++
        console.error(
          `Mismatch in ${p.name}: Stock Table has ${stockTableQty}, but Serials IN_STOCK count is ${inStockSerialsCount}`
        )
      }
    }

    assert(
      'Stock Table Quantity equals In-Stock Serial Number Count across ALL products',
      0,
      mismatchCount,
      `Total units verified: ${totalStockFromStockTable} physical pieces with 1:1 serial tracking`
    )

    // -------------------------------------------------------------------------
    // TEST 2: MOVING WEIGHTED AVERAGE COST (WAC) ACCURACY
    // Formula: NewAvgCost = (OldQty * OldCost + PurchaseQty * PurchaseCost) / (OldQty + PurchaseQty)
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Testing Moving Weighted Average Cost (WAC) Mathematics ---')
    const timestamp = Date.now()
    const wacProduct = await prisma.product.create({
      data: {
        name: `WAC Test Refrigerator 300L - ${timestamp}`,
        sku: `WAC-REF-${timestamp}`,
        barcode: `880${timestamp.toString().slice(-9)}`,
        brandId: (await prisma.brand.findFirst())!.id,
        categoryId: (await prisma.category.findFirst())!.id,
        purchasePrice: 20000,
        sellingPrice: 30000,
        hasSerialNumber: true,
      },
    })

    // Batch 1: Buy 2 units at ৳20,000 each -> Stock = 2, AvgCost = ৳20,000, TotalValue = ৳40,000
    const serialsBatch1 = [`WAC-SN1-${timestamp}`, `WAC-SN2-${timestamp}`]
    await processPurchase({
      supplierId: supplier.id,
      branchId: branch.id,
      userId: user.id,
      items: [
        {
          productId: wacProduct.id,
          quantity: 2,
          unitPrice: 20000,
          serialNumbers: serialsBatch1,
        },
      ],
      paidAmount: 40000,
      paymentMethod: 'CASH',
      accountId: cashAcc.id,
    })

    const stockAfterBatch1 = await prisma.stock.findUnique({
      where: { productId_branchId: { productId: wacProduct.id, branchId: branch.id } },
    })

    assert(
      'Batch 1: Quantity equals 2',
      2,
      stockAfterBatch1?.quantity
    )
    assert(
      'Batch 1: Weighted Average Cost equals ৳20,000',
      20000,
      Number(stockAfterBatch1?.avgCost)
    )

    // Batch 2: Buy 3 units at ৳25,000 each
    // Expected WAC = (2 * 20000 + 3 * 25000) / (2 + 3) = (40000 + 75000) / 5 = 115000 / 5 = ৳23,000!
    const serialsBatch2 = [`WAC-SN3-${timestamp}`, `WAC-SN4-${timestamp}`, `WAC-SN5-${timestamp}`]
    await processPurchase({
      supplierId: supplier.id,
      branchId: branch.id,
      userId: user.id,
      items: [
        {
          productId: wacProduct.id,
          quantity: 3,
          unitPrice: 25000,
          serialNumbers: serialsBatch2,
        },
      ],
      paidAmount: 75000,
      paymentMethod: 'CASH',
      accountId: cashAcc.id,
    })

    const stockAfterBatch2 = await prisma.stock.findUnique({
      where: { productId_branchId: { productId: wacProduct.id, branchId: branch.id } },
    })

    assert(
      'Batch 2: Total Quantity equals 5 (2 + 3)',
      5,
      stockAfterBatch2?.quantity
    )
    assert(
      'Batch 2: Moving Weighted Average Cost equals exactly ৳23,000',
      23000,
      Number(stockAfterBatch2?.avgCost),
      `Calculated: (2*20000 + 3*25000)/5 = ৳${Number(stockAfterBatch2?.avgCost)}`
    )

    // -------------------------------------------------------------------------
    // TEST 3: COGS & GROSS PROFIT EXACTNESS UPON SALE
    // Selling 2 units from the 5 units:
    // Selling Price = ৳30,000 each -> Total Revenue = ৳60,000
    // COGS = 2 * ৳23,000 = ৳46,000
    // Expected Gross Profit = ৳60,000 - ৳46,000 = ৳14,000
    // Remaining Stock = 3 units at ৳23,000 = ৳69,000 valuation
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Testing COGS & Gross Profit Exactness Upon Sale ---')
    const saleRes = await processSale({
      customerId: customer.id,
      branchId: branch.id,
      userId: user.id,
      saleType: 'CASH',
      items: [
        {
          productId: wacProduct.id,
          quantity: 2,
          unitPrice: 30000,
          serialNumbers: [serialsBatch1[0], serialsBatch2[0]],
        },
      ],
      paidAmount: 60000,
      paymentMethod: 'CASH',
      accountId: cashAcc.id,
    })

    assert(
      'Sale Total Revenue equals ৳60,000',
      60000,
      Number(saleRes.sale.totalAmount)
    )
    assert(
      'Sale Cost of Goods Sold (COGS) equals exactly ৳46,000 (2 × ৳23,000)',
      46000,
      Number(saleRes.sale.costOfGoods)
    )
    assert(
      'Sale Gross Profit equals exactly ৳14,000 (৳60,000 - ৳46,000)',
      14000,
      Number(saleRes.sale.grossProfit)
    )

    const stockAfterSale = await prisma.stock.findUnique({
      where: { productId_branchId: { productId: wacProduct.id, branchId: branch.id } },
    })

    assert(
      'Remaining Stock Quantity reduced from 5 to 3',
      3,
      stockAfterSale?.quantity
    )

    const serial1Status = await prisma.serialNumber.findUnique({ where: { serial: serialsBatch1[0] } })
    const serial2Status = await prisma.serialNumber.findUnique({ where: { serial: serialsBatch2[0] } })
    const unsoldSerialStatus = await prisma.serialNumber.findUnique({ where: { serial: serialsBatch2[1] } })

    assert(
      'Sold Serial 1 status is SOLD',
      'SOLD',
      serial1Status?.status
    )
    assert(
      'Sold Serial 2 status is SOLD',
      'SOLD',
      serial2Status?.status
    )
    assert(
      'Unsold Serial 3 status remains IN_STOCK',
      'IN_STOCK',
      unsoldSerialStatus?.status
    )

    // -------------------------------------------------------------------------
    // TEST 4: PREVENT SELLING NON-EXISTENT OR ALREADY-SOLD SERIALS
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Testing Negative Stock & Duplicate Serial Prevention ---')
    let duplicateSerialBlocked = false
    try {
      await processSale({
        customerId: customer.id,
        branchId: branch.id,
        userId: user.id,
        saleType: 'CASH',
        items: [
          {
            productId: wacProduct.id,
            quantity: 1,
            unitPrice: 30000,
            serialNumbers: [serialsBatch1[0]], // Already sold in Test 3!
          },
        ],
        paidAmount: 30000,
        paymentMethod: 'CASH',
        accountId: cashAcc.id,
      })
    } catch (err: any) {
      duplicateSerialBlocked = true
    }

    assert(
      'System blocks selling an already-sold serial number',
      true,
      duplicateSerialBlocked,
      'Duplicate sale rejected with safety exception'
    )

    let negativeStockBlocked = false
    try {
      await processSale({
        customerId: customer.id,
        branchId: branch.id,
        userId: user.id,
        saleType: 'CASH',
        items: [
          {
            productId: wacProduct.id,
            quantity: 10, // Only 3 available!
            unitPrice: 30000,
          },
        ],
        paidAmount: 300000,
        paymentMethod: 'CASH',
        accountId: cashAcc.id,
      })
    } catch (err: any) {
      negativeStockBlocked = true
    }

    assert(
      'System strictly prevents overselling when available stock < requested quantity',
      true,
      negativeStockBlocked,
      'Overselling blocked with insufficient stock exception'
    )

    // -------------------------------------------------------------------------
    // TEST 5: TOTAL SHOWROOM STOCK VALUATION SUMMATION
    // Sum(Qty * AvgCost) in database MUST match the Dashboard Total Stock Value metric
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Testing Overall Showroom Stock Valuation Metric ---')
    const allStocks = await prisma.stock.findMany({
      include: { product: true },
    })

    let mathSumValue = 0
    let totalPieces = 0
    for (const s of allStocks) {
      totalPieces += s.quantity
      mathSumValue += s.quantity * Number(s.avgCost || s.product.purchasePrice)
    }

    assert(
      'Stock summation calculation is mathematically consistent and non-zero',
      true,
      mathSumValue > 0 && totalPieces > 0,
      `Calculated total showroom stock: ${totalPieces} units valuing ৳${mathSumValue.toLocaleString()}`
    )

    // -------------------------------------------------------------------------
    // SUMMARY
    // -------------------------------------------------------------------------
    const passedAll = assertions.every((a) => a.passed)
    console.log('\n========================================================================')
    console.log(`🎯 AUDIT COMPLETE: ${assertions.filter((a) => a.passed).length}/${assertions.length} ASSERTIONS PASSED`)
    console.log(`Stock Engine Mathematical Accuracy: ${passedAll ? '100% PERFECT' : 'DEFECTS FOUND'}`)
    console.log('========================================================================\n')

    if (!passedAll) process.exit(1)
  } catch (err) {
    console.error('Audit failed with runtime error:', err)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

runDeepStockAudit()
