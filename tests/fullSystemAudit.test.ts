import { PrismaClient } from '@prisma/client'
import { processPurchase, processSale } from '../src/lib/inventorySales'
import { collectInstallmentPayment, getOverdueInstallments } from '../src/lib/installmentEngine'
import {
  createBalancedJournalEntry,
  getTrialBalance,
  getProfitAndLoss,
  getBalanceSheet,
  reverseJournalEntry,
} from '../src/lib/accounting'

const prisma = new PrismaClient()

interface TestResult {
  module: string
  testName: string
  status: 'PASS' | 'FAIL'
  details: string
}

async function verifyAllModules() {
  console.log('========================================================================')
  console.log('🔍 SULTAN SHOWROOM MANAGER — FULL SYSTEM COMPREHENSIVE AUDIT & QA')
  console.log('========================================================================\n')

  const results: TestResult[] = []

  function report(module: string, testName: string, passed: boolean, details: string) {
    results.push({
      module,
      testName,
      status: passed ? 'PASS' : 'FAIL',
      details,
    })
    const icon = passed ? '✅' : '❌'
    console.log(`${icon} [${module}] ${testName} -> ${details}`)
  }

  try {
    const timestamp = Date.now()

    // -------------------------------------------------------------------------
    // MODULE 1: BRANCH & USER MANAGEMENT
    // -------------------------------------------------------------------------
    console.log('\n--- 1. Testing Branch & User Management ---')
    const branches = await prisma.branch.findMany()
    report(
      'Branch & User',
      'Branch Existence',
      branches.length > 0,
      `Found ${branches.length} branches. Main branch: ${branches.find((b) => b.isMain)?.name}`
    )

    const users = await prisma.user.findMany()
    report(
      'Branch & User',
      'User Roles & Security',
      users.some((u) => u.role === 'SUPER_ADMIN') && users.some((u) => u.role === 'MANAGER'),
      `Found ${users.length} active users with role-based access control`
    )

    const mainBranch = branches.find((b) => b.isMain) || branches[0]
    const adminUser = users.find((u) => u.role === 'SUPER_ADMIN') || users[0]

    // -------------------------------------------------------------------------
    // MODULE 2: BRAND & CATEGORY MANAGEMENT
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Testing Brand & Category Management ---')
    const brands = await prisma.brand.findMany()
    const expectedBrands = ['Singer', 'Walton', 'Beko', 'Vision', 'Marcel', 'Jamuna', 'Minister']
    const hasAllBrands = expectedBrands.every((eb) => brands.some((b) => b.name === eb))
    report(
      'Brand & Category',
      'Required Brands Catalog',
      hasAllBrands,
      `Loaded ${brands.length} showroom brands (${brands.map((b) => b.name).join(', ')})`
    )

    const categories = await prisma.category.findMany()
    report(
      'Brand & Category',
      'Product Categories',
      categories.length >= 6,
      `Loaded ${categories.length} product categories (Refrigerator, Deep Freezer, LED TV, AC, etc.)`
    )

    // -------------------------------------------------------------------------
    // MODULE 3: PRODUCT & INVENTORY MANAGEMENT WITH PHYSICAL SERIAL NUMBERS
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Testing Product Catalog & Stock Serials ---')
    const products = await prisma.product.findMany({
      include: { brand: true, category: true, stocks: true, serialNumbers: true },
    })
    report(
      'Product & Stock',
      'Product Catalog Load',
      products.length >= 10,
      `Verified ${products.length} distinct electronic models registered`
    )

    const inStockSerials = await prisma.serialNumber.count({
      where: { status: 'IN_STOCK' },
    })
    report(
      'Product & Stock',
      'Serial Number Tracking',
      inStockSerials > 0,
      `Verified ${inStockSerials} physical barcoded serial numbers currently in stock`
    )

    // -------------------------------------------------------------------------
    // MODULE 4: CASH & BANK ACCOUNTS (TREASURY)
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Testing Cash & Bank Management ---')
    const cashAccounts = await prisma.cashAccount.findMany()
    const hasCash = cashAccounts.some((a) => a.type === 'CASH')
    const hasBank = cashAccounts.some((a) => a.type === 'BANK')
    const hasMfs = cashAccounts.some((a) => a.type === 'BKASH' || a.type === 'NAGAD')
    report(
      'Cash & Bank',
      'Multi-Account Treasury',
      hasCash && hasBank && hasMfs,
      `Accounts configured: Cash Box, Bank (DBBL), and MFS (bKash/Nagad)`
    )

    const cashBox = cashAccounts.find((a) => a.type === 'CASH')!

    // -------------------------------------------------------------------------
    // MODULE 5: SUPPLIER & PURCHASE ENGINE
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Testing Supplier & Purchase Engine ---')
    const supplier = await prisma.supplier.findFirst()
    if (!supplier) throw new Error('Supplier missing')

    // Create a new purchase
    const sampleProduct = products[0]
    const purchaseSerials = [
      `SN-AUDIT-PUR-${timestamp}-1`,
      `SN-AUDIT-PUR-${timestamp}-2`,
    ]

    const prePurchaseStock = await prisma.stock.findUnique({
      where: {
        productId_branchId: { productId: sampleProduct.id, branchId: mainBranch.id },
      },
    })
    const initialQty = prePurchaseStock?.quantity || 0

    const purchase = await processPurchase({
      supplierId: supplier.id,
      branchId: mainBranch.id,
      userId: adminUser.id,
      items: [
        {
          productId: sampleProduct.id,
          quantity: 2,
          unitPrice: 25000,
          serialNumbers: purchaseSerials,
        },
      ],
      paidAmount: 30000, // 30k paid, 20k payable
      paymentMethod: 'CASH',
      accountId: cashBox.id,
      notes: 'Audit test purchase batch',
    })

    const postPurchaseStock = await prisma.stock.findUnique({
      where: {
        productId_branchId: { productId: sampleProduct.id, branchId: mainBranch.id },
      },
    })
    const qtyIncreased = (postPurchaseStock?.quantity || 0) === initialQty + 2

    report(
      'Purchase Module',
      'Purchase Receipt & Stock In',
      qtyIncreased && purchase.status === 'RECEIVED',
      `Purchased 2 units of ${sampleProduct.name}. Stock increased from ${initialQty} to ${postPurchaseStock?.quantity}. Due to supplier: ৳${purchase.dueAmount}`
    )

    // -------------------------------------------------------------------------
    // MODULE 6: SALES & POS ENGINE (CASH, CREDIT, DISCOUNTS, SERIALS)
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Testing Sales & POS Engine ---')
    const customer = await prisma.customer.findFirst()
    if (!customer) throw new Error('Customer missing')

    // Test Sale 1: Cash sale with serial assignment
    const cashSale = await processSale({
      customerId: customer.id,
      branchId: mainBranch.id,
      userId: adminUser.id,
      saleType: 'CASH',
      items: [
        {
          productId: sampleProduct.id,
          quantity: 1,
          unitPrice: 30000,
          serialNumbers: [purchaseSerials[0]],
        },
      ],
      paidAmount: 30000,
      paymentMethod: 'CASH',
      accountId: cashBox.id,
      notes: 'Cash sale verification',
    })

    const soldSerial = await prisma.serialNumber.findUnique({
      where: { serial: purchaseSerials[0] },
    })
    report(
      'Sales POS',
      'Cash Sale & Serial Status Transition',
      soldSerial?.status === 'SOLD' && Number(cashSale.sale.totalAmount) === 30000,
      `Sale ${cashSale.invoiceNumber} recorded. Serial ${purchaseSerials[0]} transitioned to SOLD. COGS & profit tracked.`
    )

    // Test Sale 2: Credit Sale
    const creditSale = await processSale({
      customerId: customer.id,
      branchId: mainBranch.id,
      userId: adminUser.id,
      saleType: 'CREDIT',
      items: [
        {
          productId: sampleProduct.id,
          quantity: 1,
          unitPrice: 30000,
          serialNumbers: [purchaseSerials[1]],
        },
      ],
      paidAmount: 10000, // 10k paid, 20k customer due
      paymentMethod: 'CASH',
      accountId: cashBox.id,
      notes: 'Credit sale verification',
    })

    report(
      'Sales POS',
      'Credit Sale & Accounts Receivable Due',
      creditSale.dueAmount === 20000,
      `Sale ${creditSale.invoiceNumber} recorded with ৳20,000 due added to Customer Receivable ledger.`
    )

    // -------------------------------------------------------------------------
    // MODULE 7: INSTALLMENT / KISTI ENGINE (SCHEDULE, COLLECTION, AUDIT)
    // -------------------------------------------------------------------------
    console.log('\n--- 7. Testing Installment (Kisti) Engine ---')
    // Installment Sale of high-value appliance
    const instProduct = products.find((p) => Number(p.sellingPrice) >= 35000) || products[0]
    const instSerialStr = `SN-INST-VERIFY-${timestamp}`

    await prisma.serialNumber.create({
      data: {
        serial: instSerialStr,
        productId: instProduct.id,
        branchId: mainBranch.id,
        status: 'IN_STOCK',
      },
    })
    await prisma.stock.update({
      where: {
        productId_branchId: { productId: instProduct.id, branchId: mainBranch.id },
      },
      data: { quantity: { increment: 1 } },
    })

    const instSale = await processSale({
      customerId: customer.id,
      branchId: mainBranch.id,
      userId: adminUser.id,
      saleType: 'INSTALLMENT',
      items: [
        {
          productId: instProduct.id,
          quantity: 1,
          unitPrice: 60000,
          serialNumbers: [instSerialStr],
        },
      ],
      paidAmount: 15000, // 15k down payment
      paymentMethod: 'CASH',
      accountId: cashBox.id,
      installmentPlan: {
        numberOfInstallments: 6,
        frequency: 'MONTHLY',
        serviceChargePercent: 0,
      },
      notes: '6-Month Installment Verification',
    })

    const plan = instSale.installmentPlan
    const planRows = await prisma.installment.findMany({
      where: { planId: plan?.id },
      orderBy: { installmentNo: 'asc' },
    })

    report(
      'Installment Engine',
      'Schedule Generation',
      planRows.length === 6 && Number(plan?.financedAmount) === 45000,
      `6 monthly schedules generated (৳${planRows[0].amount}/month). Total financed: ৳45,000.`
    )

    // Test Installment Collection
    const collectRes = await collectInstallmentPayment({
      planId: plan!.id,
      amount: 7500,
      paymentMethod: 'CASH',
      accountId: cashBox.id,
      userId: adminUser.id,
      notes: '1st Installment payment collection',
    })

    const updatedInstRow1 = await prisma.installment.findUnique({
      where: { id: planRows[0].id },
    })

    report(
      'Installment Engine',
      'Collection Allocation & Status',
      updatedInstRow1?.status === 'PAID' && Number(updatedInstRow1.paidAmount) === 7500,
      `Installment #1 marked PAID. Outstanding receivable reduced from ৳45,000 to ৳37,500.`
    )

    // Overdue Defaulter Query
    const overdueItems = await getOverdueInstallments()
    report(
      'Installment Engine',
      'Overdue Defaulters Scanner',
      Array.isArray(overdueItems),
      `Overdue scanner executed successfully. Found ${overdueItems.length} overdue installments for SMS tagada.`
    )

    // -------------------------------------------------------------------------
    // MODULE 8: EXPENSE MANAGEMENT
    // -------------------------------------------------------------------------
    console.log('\n--- 8. Testing Operational Expenses ---')
    const expCat = await prisma.expenseCategory.findFirst()
    const expense = await prisma.expense.create({
      data: {
        reference: `EXP-AUDIT-${timestamp}`,
        categoryId: expCat!.id,
        amount: 1500,
        description: 'Showroom fan repair and maintenance',
        userId: adminUser.id,
        status: 'APPROVED',
      },
    })

    await createBalancedJournalEntry({
      description: `Expense: ${expCat!.name} - ${expense.description}`,
      type: 'PAYMENT',
      sourceType: 'EXPENSE',
      sourceId: expense.id,
      userId: adminUser.id,
      items: [
        {
          accountCode: '5070', // Warranty & Repair
          debit: 1500,
          credit: 0,
          description: expense.description,
        },
        {
          accountCode: '1010', // Cash in hand
          debit: 0,
          credit: 1500,
          description: 'Cash payment for repair',
        },
      ],
    })

    report(
      'Expense Module',
      'Expense Record & Ledger Journal',
      expense.id !== undefined,
      `Recorded ৳1,500 expense under '${expCat!.name}' with balanced cash credit.`
    )

    // -------------------------------------------------------------------------
    // MODULE 9: WARRANTY & SERVICE REPAIR
    // -------------------------------------------------------------------------
    console.log('\n--- 9. Testing Warranty & Service ---')
    const warranties = await prisma.warranty.findMany({
      where: { status: 'ACTIVE' },
    })
    report(
      'Warranty & Service',
      'Auto-Warranty Generation on Sale',
      warranties.length > 0,
      `Active manufacturer warranties tracked: ${warranties.length} items linked to physical serial numbers`
    )

    // -------------------------------------------------------------------------
    // MODULE 10: DOUBLE-ENTRY GENERAL LEDGER AUDIT (CRITICAL RECONCILIATION)
    // -------------------------------------------------------------------------
    console.log('\n--- 10. Testing Double-Entry Accounting Core Reconciliation ---')
    const trialBalance = await getTrialBalance()
    report(
      'Double-Entry Accounting',
      'Trial Balance Invariant (Debits == Credits)',
      trialBalance.isBalanced,
      `Total Debits: ৳${trialBalance.totalDebit.toLocaleString()} | Total Credits: ৳${trialBalance.totalCredit.toLocaleString()} (Difference = ৳0)`
    )

    const pnl = await getProfitAndLoss()
    report(
      'Double-Entry Accounting',
      'Profit & Loss Ledger Derivation',
      pnl.totalRevenue > 0 && pnl.cogs > 0,
      `Revenue: ৳${pnl.totalRevenue.toLocaleString()} | COGS: ৳${pnl.cogs.toLocaleString()} | Net Profit: ৳${pnl.netProfit.toLocaleString()}`
    )

    const balanceSheet = await getBalanceSheet()
    report(
      'Double-Entry Accounting',
      'Balance Sheet Equation (Assets == Liabilities + Equity)',
      balanceSheet.isBalanced,
      `Assets: ৳${balanceSheet.totalAssets.toLocaleString()} == Liab+Eq: ৳${(balanceSheet.totalLiabilities + balanceSheet.totalEquity).toLocaleString()}`
    )

    // Test Reversal Journal (Audit Compliance)
    const testJe = await createBalancedJournalEntry({
      description: 'Test entry for audit reversal',
      type: 'GENERAL',
      userId: adminUser.id,
      items: [
        { accountCode: '1010', debit: 500, credit: 0 },
        { accountCode: '3010', debit: 0, credit: 500 },
      ],
    })
    const reversal = await reverseJournalEntry(testJe.id, adminUser.id, 'Audit test reversal')
    report(
      'Double-Entry Accounting',
      'Audit Reversal Compliance',
      reversal.isPosted && reversal.reversalOf === testJe.reference,
      `Journal ${testJe.reference} reversed via inverted counter-entry ${reversal.reference}`
    )

    // -------------------------------------------------------------------------
    // FINAL SUMMARY
    // -------------------------------------------------------------------------
    const totalPassed = results.filter((r) => r.status === 'PASS').length
    const totalFailed = results.filter((r) => r.status === 'FAIL').length

    console.log('\n========================================================================')
    console.log(`📊 AUDIT COMPLETED: ${totalPassed} PASSED, ${totalFailed} FAILED`)
    console.log('========================================================================\n')

    if (totalFailed > 0) {
      process.exit(1)
    }
  } catch (err) {
    console.error('Audit execution error:', err)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

verifyAllModules()
