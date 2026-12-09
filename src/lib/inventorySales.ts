import prisma from './prisma'
import { generateReference } from './utils'
import { createBalancedJournalEntry, JournalItemInput, resolvePaymentAccountCode } from './accounting'

export interface SaleItemInput {
  productId: string
  quantity: number
  unitPrice: number
  serialNumbers?: string[]
}

export interface ProcessSaleParams {
  customerId?: string
  branchId: string
  userId: string
  saleType: 'CASH' | 'CREDIT' | 'INSTALLMENT'
  items: SaleItemInput[]
  discount?: number
  paidAmount: number
  paymentMethod?: string
  accountId?: string // e.g. Cash box or Bank account
  installmentPlan?: {
    numberOfInstallments: number
    frequency: 'WEEKLY' | 'MONTHLY'
    serviceChargePercent?: number
    startDate?: Date
    guarantor?: {
      name: string
      phone: string
      nid?: string
      relation?: string
    }
  }
  notes?: string
}

/**
 * INTEGRATED SALES ENGINE
 * Atomically updates:
 * 1. Stock quantity & serial statuses
 * 2. Sale & SaleItem records
 * 3. Payment collection (if down payment or full cash)
 * 4. Installment plan & schedule generation (if installment)
 * 5. Double-entry general ledger balanced journal entries
 * 6. Cash account balance update
 */
export async function processSale(params: ProcessSaleParams) {
  return await prisma.$transaction(
    async (tx) => {
    // 1. Calculate totals and verify stock
    let subtotal = 0
    let totalCogs = 0

    const processedItems: Array<{
      productId: string
      quantity: number
      unitPrice: number
      costPrice: number
      totalPrice: number
      serialNumbers: string[]
    }> = []

    for (const item of params.items) {
      const product = await tx.product.findUnique({
        where: { id: item.productId },
        include: {
          stocks: { where: { branchId: params.branchId } },
        },
      })

      if (!product) {
        throw new Error(`Product not found: ${item.productId}`)
      }

      const currentStock = product.stocks[0]?.quantity || 0
      if (currentStock < item.quantity) {
        throw new Error(
          `Insufficient stock for '${product.name}'. Available: ${currentStock}, Requested: ${item.quantity}`
        )
      }

      const costPrice = Number(product.stocks[0]?.avgCost || product.purchasePrice || 0)
      const lineTotal = item.quantity * item.unitPrice
      const lineCogs = item.quantity * costPrice

      subtotal += lineTotal
      totalCogs += lineCogs

      // Validate serial numbers if product tracks them
      if (product.hasSerialNumber && item.serialNumbers && item.serialNumbers.length > 0) {
        if (item.serialNumbers.length !== item.quantity) {
          throw new Error(
            `Serial number mismatch for ${product.name}. Selected: ${item.serialNumbers.length}, Quantity: ${item.quantity}`
          )
        }

        const validSerials = await tx.serialNumber.findMany({
          where: {
            serial: { in: item.serialNumbers },
            productId: item.productId,
            status: 'IN_STOCK',
          },
        })

        if (validSerials.length !== item.serialNumbers.length) {
          throw new Error(`One or more serial numbers are invalid or already sold for ${product.name}`)
        }
      }

      processedItems.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        costPrice,
        totalPrice: lineTotal,
        serialNumbers: item.serialNumbers || [],
      })
    }

    const discount = Math.min(subtotal, Math.max(0, Number(params.discount || 0)))
    const netTotal = subtotal - discount
    const paidAmount = Math.min(netTotal, Math.max(0, Number(params.paidAmount || 0)))
    const baseDueAmount = Math.max(0, netTotal - paidAmount)
    const servicePercent =
      params.saleType === 'INSTALLMENT' && params.installmentPlan
        ? Math.max(0, Number(params.installmentPlan.serviceChargePercent || 0))
        : 0
    const serviceCharge =
      params.saleType === 'INSTALLMENT' && params.installmentPlan && baseDueAmount > 0
        ? Math.round(((baseDueAmount * servicePercent) / 100) * 100) / 100
        : 0
    const dueAmount = baseDueAmount + serviceCharge

    // 2. Generate Invoice Number
    const invoiceNumber = await generateReference('INV', tx)

    // 3. Create Sale record
    const sale = await tx.sale.create({
      data: {
        invoiceNumber,
        customerId: params.customerId,
        branchId: params.branchId,
        userId: params.userId,
        saleType: params.saleType,
        subtotal,
        discount,
        totalAmount: netTotal,
        paidAmount,
        dueAmount,
        costOfGoods: totalCogs,
        grossProfit: netTotal - totalCogs,
        paymentMethod: params.paymentMethod || 'CASH',
        notes: params.notes,
        status: dueAmount === 0 ? 'COMPLETED' : 'PARTIAL',
      },
    })

    // 4. Create Sale Items & Deduct Stock & Update Serial Numbers
    for (const item of processedItems) {
      const saleItem = await tx.saleItem.create({
        data: {
          saleId: sale.id,
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          totalPrice: item.totalPrice,
        },
      })

      // Deduct inventory stock
      await tx.stock.update({
        where: {
          productId_branchId: {
            productId: item.productId,
            branchId: params.branchId,
          },
        },
        data: {
          quantity: { decrement: item.quantity },
        },
      })

      // Mark serial numbers as SOLD and link to saleItem
      if (item.serialNumbers.length > 0) {
        await tx.serialNumber.updateMany({
          where: { serial: { in: item.serialNumbers } },
          data: {
            status: 'SOLD',
            saleItemId: saleItem.id,
          },
        })

        // Also create warranty record automatically
        const product = await tx.product.findUnique({ where: { id: item.productId } })
        if (product && product.warrantyMonths > 0) {
          const serialObjs = await tx.serialNumber.findMany({
            where: { serial: { in: item.serialNumbers } },
          })
          for (const s of serialObjs) {
            const endDate = new Date()
            endDate.setMonth(endDate.getMonth() + product.warrantyMonths)
            await tx.warranty.create({
              data: {
                serialNumberId: s.id,
                customerId: params.customerId,
                startDate: new Date(),
                endDate,
                warrantyMonths: product.warrantyMonths,
                status: 'ACTIVE',
              },
            })
          }
        }
      }
    }

    // 5. Handle Installment Plan if applicable
    let installmentPlanRecord = null
    if (params.saleType === 'INSTALLMENT' && params.installmentPlan) {
      const ip = params.installmentPlan
      const financed = baseDueAmount
      const totalPayable = financed + serviceCharge
      const count = ip.numberOfInstallments
      const perInstallment = Math.ceil(totalPayable / count)

      const planRef = await generateReference('INST', tx)
      const startDate = ip.startDate || new Date()
      const endDate = new Date(startDate)
      if (ip.frequency === 'MONTHLY') {
        endDate.setMonth(endDate.getMonth() + count)
      } else {
        endDate.setDate(endDate.getDate() + count * 7)
      }

      installmentPlanRecord = await tx.installmentPlan.create({
        data: {
          reference: planRef,
          saleId: sale.id,
          customerId: params.customerId!,
          totalAmount: netTotal,
          downPayment: paidAmount,
          financedAmount: financed,
          serviceCharge,
          totalPayable,
          numberOfInstallments: count,
          installmentAmount: perInstallment,
          frequency: ip.frequency,
          startDate,
          endDate,
          status: 'ACTIVE',
        },
      })

      // Create each installment schedule line
      let runningTotal = totalPayable
      for (let i = 1; i <= count; i++) {
        const dueDate = new Date(startDate)
        if (ip.frequency === 'MONTHLY') {
          dueDate.setMonth(dueDate.getMonth() + i)
        } else {
          dueDate.setDate(dueDate.getDate() + i * 7)
        }

        const scheduledAmount = i === count ? runningTotal : Math.min(perInstallment, runningTotal)
        runningTotal = Math.max(0, runningTotal - scheduledAmount)

        await tx.installment.create({
          data: {
            planId: installmentPlanRecord.id,
            installmentNo: i,
            dueDate,
            amount: scheduledAmount,
            paidAmount: 0,
            outstandingAmount: scheduledAmount,
            status: 'PENDING',
          },
        })
      }
    }

    // 6. Record Payment if money received
    if (paidAmount > 0) {
      const payRef = await generateReference('PAY', tx)
      await tx.payment.create({
        data: {
          reference: payRef,
          customerId: params.customerId,
          saleId: sale.id,
          amount: paidAmount,
          paymentMethod: params.paymentMethod || 'CASH',
          accountId: params.accountId,
          receivedBy: params.userId,
          status: 'COMPLETED',
        },
      })

      // Update cash/bank account balance
      if (params.accountId) {
        const updatedAcc = await tx.cashAccount.update({
          where: { id: params.accountId },
          data: { balance: { increment: paidAmount } },
        })

        await tx.cashTransaction.create({
          data: {
            accountId: params.accountId,
            type: 'DEPOSIT',
            amount: paidAmount,
            balanceAfter: updatedAcc.balance,
            reference: invoiceNumber,
            sourceType: 'SALE',
            sourceId: sale.id,
            description: `Payment for Invoice ${invoiceNumber}`,
          },
        })
      }
    }

    // 7. DOUBLE ENTRY JOURNAL GENERATION
    // Entry A: Sales Recognition
    // Debits:
    //   - Cash in Hand / Bank / bKash / Nagad (1010/1020/1030/1031) = paidAmount
    //   - Accounts Receivable / Installment Rec (1100/1110) = dueAmount
    //   - Sales Discount (5060) = discount (if any)
    // Credits:
    //   - Sales Revenue (4010) = subtotal
    //   - Installment Service Charge Income (4020) = serviceCharge (if any)
    const journalItems: JournalItemInput[] = []
    const collectionAccountCode = resolvePaymentAccountCode(params.paymentMethod)

    if (paidAmount > 0) {
      journalItems.push({
        accountCode: collectionAccountCode,
        debit: paidAmount,
        credit: 0,
        description: `Collection from Sale ${invoiceNumber}`,
      })
    }

    if (dueAmount > 0) {
      const recAccount = params.saleType === 'INSTALLMENT' ? '1110' : '1100'
      journalItems.push({
        accountCode: recAccount,
        debit: dueAmount,
        credit: 0,
        description: `Receivable from Sale ${invoiceNumber}`,
      })
    }

    if (discount > 0) {
      journalItems.push({
        accountCode: '5060',
        debit: discount,
        credit: 0,
        description: `Discount on Sale ${invoiceNumber}`,
      })
    }

    journalItems.push({
      accountCode: '4010',
      debit: 0,
      credit: subtotal,
      description: `Revenue from Sale ${invoiceNumber}`,
    })

    if (serviceCharge > 0) {
      await tx.chartOfAccount.upsert({
        where: { code: '4020' },
        update: {},
        create: {
          code: '4020',
          name: 'Installment Service Charge Income (কিস্তি সার্ভিস চার্জ আয়)',
          type: 'INCOME',
          isSystem: false,
        },
      })
      journalItems.push({
        accountCode: '4020',
        debit: 0,
        credit: serviceCharge,
        description: `Installment service charge on Sale ${invoiceNumber}`,
      })
    }

    await createBalancedJournalEntry(
      {
        description: `Sales Invoice ${invoiceNumber} (${params.saleType})`,
        type: 'SALES',
        sourceType: 'SALE',
        sourceId: sale.id,
        saleId: sale.id,
        userId: params.userId,
        items: journalItems,
      },
      tx
    )

    // Entry B: Inventory & COGS Recognition
    // Debit: COGS (5010) = totalCogs
    // Credit: Merchandise Inventory (1200) = totalCogs
    if (totalCogs > 0) {
      await createBalancedJournalEntry(
        {
          description: `COGS & Inventory relief for Sale ${invoiceNumber}`,
          type: 'SALES',
          sourceType: 'SALE_COGS',
          sourceId: sale.id,
          saleId: sale.id,
          userId: params.userId,
          items: [
            {
              accountCode: '5010', // COGS
              debit: totalCogs,
              credit: 0,
              description: `Cost of goods sold for ${invoiceNumber}`,
            },
            {
              accountCode: '1200', // Inventory
              debit: 0,
              credit: totalCogs,
              description: `Inventory reduction for ${invoiceNumber}`,
            },
          ],
        },
        tx
      )
    }

    return {
      sale,
      invoiceNumber,
      totalAmount: netTotal,
      paidAmount,
      dueAmount,
      installmentPlan: installmentPlanRecord,
    }
  }, {
    timeout: 30000,
    maxWait: 10000,
  })
}

/**
 * PURCHASE INVENTORY ENGINE
 * Increases physical stock and creates balanced accounting journal
 */
export async function processPurchase(params: {
  supplierId: string
  branchId: string
  userId: string
  items: Array<{
    productId: string
    quantity: number
    unitPrice: number
    serialNumbers?: string[]
  }>
  paidAmount: number
  paymentMethod?: string
  accountId?: string
  notes?: string
}) {
  return await prisma.$transaction(
    async (tx) => {
    let subtotal = 0
    const processedItems = []

    for (const item of params.items) {
      const lineTotal = item.quantity * item.unitPrice
      subtotal += lineTotal
      processedItems.push({
        ...item,
        totalPrice: lineTotal,
      })
    }

    const paidAmount = Number(params.paidAmount || 0)
    const dueAmount = Math.max(0, subtotal - paidAmount)
    const reference = await generateReference('PUR', tx)

    // 1. Create Purchase record
    const purchase = await tx.purchase.create({
      data: {
        reference,
        supplierId: params.supplierId,
        branchId: params.branchId,
        subtotal,
        totalAmount: subtotal,
        paidAmount,
        dueAmount,
        notes: params.notes,
        status: 'RECEIVED',
      },
    })

    // 2. Add Stock & Serials
    for (const item of processedItems) {
      await tx.purchaseItem.create({
        data: {
          purchaseId: purchase.id,
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
          serialNumbers: item.serialNumbers ? JSON.stringify(item.serialNumbers) : null,
        },
      })

      // Update Stock (Weighted Average Cost calculation)
      const existingStock = await tx.stock.findUnique({
        where: {
          productId_branchId: {
            productId: item.productId,
            branchId: params.branchId,
          },
        },
      })

      const oldQty = existingStock?.quantity || 0
      const oldCost = Number(existingStock?.avgCost || 0)
      const newQty = oldQty + item.quantity
      const newAvgCost = (oldQty * oldCost + item.quantity * item.unitPrice) / newQty

      await tx.stock.upsert({
        where: {
          productId_branchId: {
            productId: item.productId,
            branchId: params.branchId,
          },
        },
        update: {
          quantity: { increment: item.quantity },
          avgCost: newAvgCost,
        },
        create: {
          productId: item.productId,
          branchId: params.branchId,
          quantity: item.quantity,
          avgCost: item.unitPrice,
        },
      })

      // Insert serial numbers if provided
      if (item.serialNumbers && item.serialNumbers.length > 0) {
        for (const s of item.serialNumbers) {
          await tx.serialNumber.upsert({
            where: { serial: s },
            update: {
              status: 'IN_STOCK',
              branchId: params.branchId,
            },
            create: {
              serial: s,
              productId: item.productId,
              branchId: params.branchId,
              status: 'IN_STOCK',
            },
          })
        }
      }
    }

    // 3. Record Supplier Payment if paid
    if (paidAmount > 0) {
      const payRef = await generateReference('SUP-PAY', tx)
      await tx.supplierPayment.create({
        data: {
          reference: payRef,
          supplierId: params.supplierId,
          purchaseId: purchase.id,
          amount: paidAmount,
          paymentMethod: params.paymentMethod || 'CASH',
          accountId: params.accountId,
        },
      })

      if (params.accountId) {
        const updatedAcc = await tx.cashAccount.update({
          where: { id: params.accountId },
          data: { balance: { decrement: paidAmount } },
        })

        await tx.cashTransaction.create({
          data: {
            accountId: params.accountId,
            type: 'WITHDRAWAL',
            amount: paidAmount,
            balanceAfter: updatedAcc.balance,
            reference: payRef,
            sourceType: 'PURCHASE',
            sourceId: purchase.id,
            description: `Supplier Purchase Payment - ${reference}`,
          },
        })
      }
    }

    // 4. BALANCED JOURNAL ENTRY FOR PURCHASE
    // Debit: Merchandise Inventory (1200) = subtotal
    // Credit:
    //   - Cash/Bank/bKash/Nagad (1010/1020/1030/1031) = paidAmount
    //   - Accounts Payable (2010) = dueAmount
    const jItems: JournalItemInput[] = [
      {
        accountCode: '1200', // Inventory
        debit: subtotal,
        credit: 0,
        description: `Inventory received from Purchase ${reference}`,
      },
    ]

    if (paidAmount > 0) {
      jItems.push({
        accountCode: resolvePaymentAccountCode(params.paymentMethod),
        debit: 0,
        credit: paidAmount,
        description: `Payment for Purchase ${reference}`,
      })
    }

    if (dueAmount > 0) {
      jItems.push({
        accountCode: '2010', // Accounts Payable
        debit: 0,
        credit: dueAmount,
        description: `Payable to supplier for Purchase ${reference}`,
      })
    }

    await createBalancedJournalEntry(
      {
        description: `Purchase Invoice ${reference}`,
        type: 'PURCHASE',
        sourceType: 'PURCHASE',
        sourceId: purchase.id,
        purchaseId: purchase.id,
        userId: params.userId,
        items: jItems,
      },
      tx
    )

    return purchase
  }, {
    timeout: 30000,
    maxWait: 10000,
  })
}
