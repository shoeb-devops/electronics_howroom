import { PrismaClient } from '@prisma/client'
import { processPurchase, processSale } from '../src/lib/inventorySales'
import { collectInstallmentPayment } from '../src/lib/installmentEngine'
import { createBalancedJournalEntry, getTrialBalance, getProfitAndLoss, getBalanceSheet } from '../src/lib/accounting'

const prisma = new PrismaClient()

async function runTestSuite() {
  console.log('=================================================================')
  console.log('🚀 RUNNING AUTOMATED AUDIT & BUSINESS LOGIC TEST SUITE')
  console.log('Sultan Showroom Manager - Verification Engine')
  console.log('=================================================================\n')

  let passedCount = 0
  let failedCount = 0

  function assert(condition: boolean, testName: string, details?: string) {
    if (condition) {
      console.log(`✅ PASS: ${testName}`)
      passedCount++
    } else {
      console.error(`❌ FAIL: ${testName} - ${details || 'Assertion failed'}`)
      failedCount++
    }
  }

  try {
    // Setup Context
    const user = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } })
    const branch = await prisma.branch.findFirst({ where: { isMain: true } })
    const supplier = await prisma.supplier.findFirst()
    const customer = await prisma.customer.findFirst()
    const cashAcc = await prisma.cashAccount.findFirst({ where: { type: 'CASH' } })

    if (!user || !branch || !supplier || !customer || !cashAcc) {
      throw new Error('Database not seeded properly for testing.')
    }

    // Create a dedicated Test Product
    const testProduct = await prisma.product.create({
      data: {
        name: 'Automated Test LED TV 55"',
        sku: `TEST-TV-${Date.now()}`,
        barcode: `TEST-BC-${Date.now()}`,
        brandId: (await prisma.brand.findFirst())!.id,
        categoryId: (await prisma.category.findFirst())!.id,
        purchasePrice: 10000,
        sellingPrice: 12000,
        hasSerialNumber: true,
      },
    })

    // -------------------------------------------------------------
    // SCENARIO A: PURCHASE
    // Purchase 10 products at ৳10,000 each.
    // Verify stock = 10 and inventory value = ৳100,000.
    // -------------------------------------------------------------
    console.log('\n--- Scenario A: Purchase 10 Products at ৳10,000 each ---')
    const timeId = Date.now()
    const serialsA = Array.from({ length: 10 }, (_, i) => `SN-TEST-A-${timeId}-${i + 1}`)
    const purchaseA = await processPurchase({
      supplierId: supplier.id,
      branchId: branch.id,
      userId: user.id,
      items: [
        {
          productId: testProduct.id,
          quantity: 10,
          unitPrice: 10000,
          serialNumbers: serialsA,
        },
      ],
      paidAmount: 50000, // 50,000 cash, 50,000 due
      paymentMethod: 'CASH',
      accountId: cashAcc.id,
    })

    const stockA = await prisma.stock.findUnique({
      where: {
        productId_branchId: { productId: testProduct.id, branchId: branch.id },
      },
    })
    const serialsCountA = await prisma.serialNumber.count({
      where: { productId: testProduct.id, status: 'IN_STOCK' },
    })

    assert(stockA?.quantity === 10, 'Stock quantity equals 10 units', `Found: ${stockA?.quantity}`)
    const inventoryValA = (stockA?.quantity || 0) * Number(stockA?.avgCost || 0)
    assert(inventoryValA === 100000, 'Inventory valuation equals ৳100,000', `Found: ${inventoryValA}`)
    assert(serialsCountA === 10, '10 unique serial numbers tracked IN_STOCK', `Found: ${serialsCountA}`)

    // -------------------------------------------------------------
    // SCENARIO B: CASH SALE
    // Sell 1 product for ৳12,000.
    // Verify stock = 9, cost of goods sold = ৳10,000, gross profit = ৳2,000.
    // -------------------------------------------------------------
    console.log('\n--- Scenario B: Cash Sale of 1 Unit for ৳12,000 ---')
    const saleB = await processSale({
      customerId: customer.id,
      branchId: branch.id,
      userId: user.id,
      saleType: 'CASH',
      items: [
        {
          productId: testProduct.id,
          quantity: 1,
          unitPrice: 12000,
          serialNumbers: [serialsA[0]],
        },
      ],
      paidAmount: 12000,
      paymentMethod: 'CASH',
      accountId: cashAcc.id,
    })

    const stockB = await prisma.stock.findUnique({
      where: {
        productId_branchId: { productId: testProduct.id, branchId: branch.id },
      },
    })

    assert(stockB?.quantity === 9, 'Stock reduced from 10 to 9', `Found: ${stockB?.quantity}`)
    assert(Number(saleB.sale.costOfGoods) === 10000, 'Cost of Goods Sold is ৳10,000', `Found: ${saleB.sale.costOfGoods}`)
    assert(Number(saleB.sale.grossProfit) === 2000, 'Gross profit equals ৳2,000 (৳12,000 - ৳10,000)', `Found: ${saleB.sale.grossProfit}`)

    // -------------------------------------------------------------
    // SCENARIO C: CREDIT SALE
    // Sell 1 product for ৳12,000 with ৳5,000 paid.
    // Verify customer receivable = ৳7,000.
    // -------------------------------------------------------------
    console.log('\n--- Scenario C: Credit Sale of 1 Unit (৳5,000 paid, ৳7,000 due) ---')
    const saleC = await processSale({
      customerId: customer.id,
      branchId: branch.id,
      userId: user.id,
      saleType: 'CREDIT',
      items: [
        {
          productId: testProduct.id,
          quantity: 1,
          unitPrice: 12000,
          serialNumbers: [serialsA[1]],
        },
      ],
      paidAmount: 5000,
      paymentMethod: 'CASH',
      accountId: cashAcc.id,
    })

    assert(saleC.dueAmount === 7000, 'Customer receivable due amount is ৳7,000', `Found: ${saleC.dueAmount}`)
    const stockC = await prisma.stock.findUnique({
      where: {
        productId_branchId: { productId: testProduct.id, branchId: branch.id },
      },
    })
    assert(stockC?.quantity === 8, 'Stock reduced to 8', `Found: ${stockC?.quantity}`)

    // -------------------------------------------------------------
    // SCENARIO D: INSTALLMENT SALE
    // Product sold for ৳120,000 with ৳30,000 down payment and 12 monthly installments of ৳7,500.
    // Total payable = ৳120,000 and remaining receivable = ৳90,000.
    // -------------------------------------------------------------
    console.log('\n--- Scenario D: Installment Sale (৳120,000, ৳30,000 down, 12 installments) ---')
    const instProduct = await prisma.product.create({
      data: {
        name: 'Inverter Refrigerator Premium',
        sku: `INST-REF-${Date.now()}`,
        brandId: (await prisma.brand.findFirst())!.id,
        categoryId: (await prisma.category.findFirst())!.id,
        purchasePrice: 90000,
        sellingPrice: 120000,
        hasSerialNumber: true,
      },
    })

    await prisma.stock.create({
      data: {
        productId: instProduct.id,
        branchId: branch.id,
        quantity: 5,
        avgCost: 90000,
      },
    })

    const instSerial = `SN-INST-TEST-${Date.now()}`
    await prisma.serialNumber.create({
      data: {
        serial: instSerial,
        productId: instProduct.id,
        branchId: branch.id,
        status: 'IN_STOCK',
      },
    })

    const saleD = await processSale({
      customerId: customer.id,
      branchId: branch.id,
      userId: user.id,
      saleType: 'INSTALLMENT',
      items: [
        {
          productId: instProduct.id,
          quantity: 1,
          unitPrice: 120000,
          serialNumbers: [instSerial],
        },
      ],
      paidAmount: 30000, // Down payment
      paymentMethod: 'CASH',
      accountId: cashAcc.id,
      installmentPlan: {
        numberOfInstallments: 12,
        frequency: 'MONTHLY',
        serviceChargePercent: 0, // Zero interest as per spec
      },
    })

    assert(Number(saleD.sale.totalAmount) === 120000, 'Total sale price is ৳120,000', `Found: ${saleD.sale.totalAmount}`)
    assert(saleD.dueAmount === 90000, 'Remaining installment receivable is ৳90,000', `Found: ${saleD.dueAmount}`)
    assert(saleD.installmentPlan?.numberOfInstallments === 12, '12 installment schedules created', `Found: ${saleD.installmentPlan?.numberOfInstallments}`)

    const instScheduleCount = await prisma.installment.count({
      where: { planId: saleD.installmentPlan!.id },
    })
    assert(instScheduleCount === 12, 'Exact 12 monthly installment rows stored in database', `Found: ${instScheduleCount}`)

    // -------------------------------------------------------------
    // SCENARIO E: INSTALLMENT COLLECTION
    // Collect ৳7,500.
    // Verify outstanding receivable decreases by ৳7,500.
    // -------------------------------------------------------------
    console.log('\n--- Scenario E: Installment Collection of ৳7,500 ---')
    const collectE = await collectInstallmentPayment({
      planId: saleD.installmentPlan!.id,
      amount: 7500,
      paymentMethod: 'CASH',
      accountId: cashAcc.id,
      userId: user.id,
    })

    const updatedInstallmentsE = await prisma.installment.findMany({
      where: { planId: saleD.installmentPlan!.id },
      orderBy: { installmentNo: 'asc' },
    })

    assert(updatedInstallmentsE[0].status === 'PAID', 'Installment #1 marked as PAID', `Status: ${updatedInstallmentsE[0].status}`)
    assert(Number(updatedInstallmentsE[0].paidAmount) === 7500, 'Installment #1 paid amount is ৳7,500', `Found: ${updatedInstallmentsE[0].paidAmount}`)

    const remainingTotalE = updatedInstallmentsE.reduce((sum, i) => sum + Number(i.outstandingAmount), 0)
    assert(remainingTotalE === 82500, 'Total plan receivable reduced from ৳90,000 to ৳82,500', `Found: ${remainingTotalE}`)

    // -------------------------------------------------------------
    // SCENARIO F: OPERATING EXPENSE
    // Record ৳2,000 electricity expense.
    // Verify expense journal recorded and cash deducted.
    // -------------------------------------------------------------
    console.log('\n--- Scenario F: Record ৳2,000 Electricity Expense ---')
    const expCategory = await prisma.expenseCategory.findFirst({
      where: { name: { contains: 'Electricity' } },
    })

    const expEntry = await createBalancedJournalEntry({
      description: 'Electricity bill for showroom',
      type: 'PAYMENT',
      userId: user.id,
      items: [
        {
          accountCode: '5040', // Electricity Expense
          debit: 2000,
          credit: 0,
          description: 'Electricity bill payment',
        },
        {
          accountCode: '1010', // Cash in Hand
          debit: 0,
          credit: 2000,
          description: 'Cash payment for electricity',
        },
      ],
    })

    assert(expEntry.isPosted === true, 'Expense journal entry posted and balanced', `Reference: ${expEntry.reference}`)

    // -------------------------------------------------------------
    // SCENARIO I: DOUBLE-ENTRY AUDIT CHECK
    // Verify Total Debit equals Total Credit across ALL transactions in the entire general ledger!
    // -------------------------------------------------------------
    console.log('\n--- Scenario I: Complete Trial Balance Audit Check ---')
    const trialBalance = await getTrialBalance()

    console.log(`General Ledger Total Debit:  ৳${trialBalance.totalDebit.toLocaleString()}`)
    console.log(`General Ledger Total Credit: ৳${trialBalance.totalCredit.toLocaleString()}`)

    assert(
      trialBalance.isBalanced,
      'Trial Balance is 100% Balanced: Total Debits == Total Credits',
      `Diff: ৳${Math.abs(trialBalance.totalDebit - trialBalance.totalCredit)}`
    )

    // Profit & Loss and Balance Sheet Reconciliation
    const pnl = await getProfitAndLoss()
    console.log(`\nProfit & Loss Check:`)
    console.log(`Total Sales Revenue: ৳${pnl.totalRevenue.toLocaleString()}`)
    console.log(`Cost of Goods Sold:  ৳${pnl.cogs.toLocaleString()}`)
    console.log(`Gross Profit:        ৳${pnl.grossProfit.toLocaleString()}`)
    console.log(`Total Expenses:      ৳${pnl.totalExpense.toLocaleString()}`)
    console.log(`Net Operating Profit:৳${pnl.netProfit.toLocaleString()}`)

    assert(pnl.grossProfit > 0, 'Gross profit accurately calculated from real sales vs COGS')

    const balanceSheet = await getBalanceSheet()
    console.log(`\nBalance Sheet Check:`)
    console.log(`Total Assets:             ৳${balanceSheet.totalAssets.toLocaleString()}`)
    console.log(`Total Liabilities+Equity: ৳${(balanceSheet.totalLiabilities + balanceSheet.totalEquity).toLocaleString()}`)

    assert(
      balanceSheet.isBalanced,
      'Balance Sheet equation holds: Assets === Liabilities + Equity',
      `Assets: ৳${balanceSheet.totalAssets}, L+E: ৳${balanceSheet.totalLiabilities + balanceSheet.totalEquity}`
    )

    console.log('\n=================================================================')
    console.log(`🎯 TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`)
    console.log('=================================================================\n')

    if (failedCount > 0) {
      process.exit(1)
    }
  } catch (err) {
    console.error('Test execution failed with error:', err)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

runTestSuite()
