import prisma from './prisma'
import { generateReference } from './utils'
import { createBalancedJournalEntry, JournalItemInput, TransactionClient } from './accounting'

export interface ReturnPolicyConfig {
  returnPolicyEnabled: boolean
  returnWindowDays: number
  returnRestockingFeePercent: number
  returnConditionText: string
  showroomName: string
  showroomAddress: string
  showroomPhone: string
}

export const DEFAULT_RETURN_POLICY: Omit<
  ReturnPolicyConfig,
  'showroomName' | 'showroomAddress' | 'showroomPhone'
> = {
  returnPolicyEnabled: true,
  returnWindowDays: 7,
  returnRestockingFeePercent: 0,
  returnConditionText:
    'পণ্য অক্ষত, অরিজিনাল প্যাকেজিং ও ক্যাশ মেমোসহ নির্ধারিত সময়ের মধ্যে রিটার্ন/এক্সচেঞ্জযোগ্য। ফিজিক্যাল ড্যামেজ বা ব্যবহৃত পণ্য ফেরত নেওয়া হয় না।',
}

export async function getReturnPolicyConfig(txClient?: TransactionClient): Promise<ReturnPolicyConfig> {
  const db = txClient || prisma
  const [settingsRows, mainBranch] = await Promise.all([
    db.setting.findMany({
      where: {
        key: {
          in: [
            'returnPolicyEnabled',
            'returnWindowDays',
            'returnRestockingFeePercent',
            'returnConditionText',
            'showroomName',
            'showroomAddress',
            'showroomPhone',
          ],
        },
      },
    }),
    db.branch.findFirst({ where: { isMain: true } }),
  ])

  const map: Record<string, string> = {}
  for (const r of settingsRows) {
    map[r.key] = r.value
  }

  return {
    returnPolicyEnabled:
      map.returnPolicyEnabled !== undefined ? map.returnPolicyEnabled === 'true' : true,
    returnWindowDays: Math.max(0, Number(map.returnWindowDays ?? DEFAULT_RETURN_POLICY.returnWindowDays)),
    returnRestockingFeePercent: Math.min(
      50,
      Math.max(0, Number(map.returnRestockingFeePercent ?? DEFAULT_RETURN_POLICY.returnRestockingFeePercent))
    ),
    returnConditionText: map.returnConditionText || DEFAULT_RETURN_POLICY.returnConditionText,
    showroomName: map.showroomName || mainBranch?.name || 'Sultan Showroom Manager',
    showroomAddress: map.showroomAddress || mainBranch?.address || 'Dhaka, Bangladesh',
    showroomPhone: map.showroomPhone || mainBranch?.phone || '01700-000000',
  }
}

function resolvePaymentAccountCode(method: string): string {
  switch (method.toUpperCase()) {
    case 'BANK':
      return '1020'
    case 'BKASH':
      return '1030'
    case 'NAGAD':
      return '1031'
    default:
      return '1010'
  }
}

export interface ReturnItemRequestInput {
  productId: string
  quantity: number
  serialNumbers?: string[]
}

async function validateSaleReturnItems(
  tx: TransactionClient,
  saleId: string,
  requestedItems: ReturnItemRequestInput[],
  excludeReturnId?: string
) {
  const sale = await tx.sale.findUnique({
    where: { id: saleId },
    include: {
      customer: true,
      items: {
        include: {
          product: true,
          serialNumbers: true,
        },
      },
      installmentPlan: {
        include: { installments: { orderBy: { installmentNo: 'asc' } } },
      },
      returnItems: {
        include: {
          saleReturn: true,
        },
      },
    },
  })

  if (!sale) throw new Error('বিক্রয় ইনভয়েসটি পাওয়া যায়নি')
  if (sale.status === 'CANCELLED') throw new Error('বাতিল ইনভয়েস রিটার্ন করা যাবে না')

  // Calculate already returned/pending quantities per product
  const alreadyReturnedMap: Record<string, number> = {}
  for (const ri of sale.returnItems) {
    if (ri.returnId === excludeReturnId) continue
    if (ri.saleReturn.status === 'REJECTED') continue
    alreadyReturnedMap[ri.productId] = (alreadyReturnedMap[ri.productId] || 0) + ri.quantity
  }

  const validatedItems: Array<{
    productId: string
    productName: string
    quantity: number
    unitPrice: number
    costPrice: number
    grossTotal: number
    serialNumbers: string[]
  }> = []

  let grossAmount = 0
  let totalCogsToReverse = 0

  for (const reqItem of requestedItems) {
    const qty = Number(reqItem.quantity || 0)
    if (qty <= 0) continue

    const saleItem = sale.items.find((si) => si.productId === reqItem.productId)
    if (!saleItem) {
      throw new Error('নির্বাচিত পণ্যটি এই ইনভয়েসে পাওয়া যায়নি')
    }

    const returnedAlready = alreadyReturnedMap[reqItem.productId] || 0
    const remainingReturnable = saleItem.quantity - returnedAlready

    if (qty > remainingReturnable) {
      throw new Error(
        `${saleItem.product.name}-এর সর্বোচ্চ ${remainingReturnable} পিস রিটার্ন করা যাবে`
      )
    }

    const soldSerials = saleItem.serialNumbers.map((s) => s.serial)
    const chosenSerials =
      reqItem.serialNumbers && reqItem.serialNumbers.length > 0
        ? reqItem.serialNumbers.slice(0, qty)
        : soldSerials.slice(0, qty)

    const effectiveUnitPrice =
      Number(saleItem.quantity) > 0
        ? Number(saleItem.totalPrice) / Number(saleItem.quantity)
        : Number(saleItem.unitPrice)
    const lineTotal = qty * effectiveUnitPrice
    const lineCogs = qty * Number(saleItem.costPrice || saleItem.product.purchasePrice || 0)

    grossAmount += lineTotal
    totalCogsToReverse += lineCogs

    validatedItems.push({
      productId: saleItem.productId,
      productName: saleItem.product.name,
      quantity: qty,
      unitPrice: effectiveUnitPrice,
      costPrice: Number(saleItem.costPrice || saleItem.product.purchasePrice || 0),
      grossTotal: lineTotal,
      serialNumbers: chosenSerials,
    })
  }

  if (validatedItems.length === 0) {
    throw new Error('রিটার্নের জন্য অন্তত একটি পণ্যের পরিমাণ দিন')
  }

  return { sale, validatedItems, grossAmount, totalCogsToReverse }
}

/**
 * Staff or Admin submits a Sales Return Request (PENDING)
 */
export async function submitSaleReturnRequest(params: {
  saleId: string
  userId: string
  items: ReturnItemRequestInput[]
  refundMethod: 'CASH' | 'CREDIT_NOTE' | 'ADJUSTMENT'
  reason: string
}) {
  return await prisma.$transaction(async (tx) => {
    const policy = await getReturnPolicyConfig(tx)
    if (!policy.returnPolicyEnabled) {
      throw new Error('বর্তমানে শোরুমের রিটার্ন পলিসি বন্ধ রয়েছে')
    }

    const { sale, validatedItems, grossAmount } = await validateSaleReturnItems(
      tx,
      params.saleId,
      params.items
    )

    const daysSinceSale = Math.floor(
      (Date.now() - new Date(sale.saleDate).getTime()) / (1000 * 60 * 60 * 24)
    )
    if (policy.returnWindowDays > 0 && daysSinceSale > policy.returnWindowDays) {
      throw new Error(
        `রিটার্ন পলিসি অনুযায়ী ${policy.returnWindowDays} দিনের মধ্যে রিটার্ন করতে হয় (এই মেমো ${daysSinceSale} দিন আগের)। ব্যতিক্রমী অনুমোদনের জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।`
      )
    }

    const restockingFee = Math.round((grossAmount * policy.returnRestockingFeePercent) / 100)
    const netAmount = Math.max(0, grossAmount - restockingFee)

    const reference = await generateReference('RET', tx)
    const saleReturn = await tx.saleReturn.create({
      data: {
        reference,
        saleId: sale.id,
        customerId: sale.customerId,
        totalAmount: netAmount,
        reason: params.reason || 'গ্রাহক কর্তৃক পণ্য ফেরত অনুরোধ',
        refundMethod: params.refundMethod || 'ADJUSTMENT',
        status: 'PENDING',
        items: {
          create: validatedItems.map((item) => ({
            saleId: sale.id,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.grossTotal,
            serialNumbers: item.serialNumbers.length > 0 ? item.serialNumbers.join(', ') : null,
          })),
        },
      },
      include: { items: true },
    })

    await tx.auditLog.create({
      data: {
        userId: params.userId,
        action: 'CREATE',
        entity: 'SaleReturn',
        entityId: saleReturn.id,
        newValues: JSON.stringify({
          reference,
          invoiceNumber: sale.invoiceNumber,
          grossAmount,
          netAmount,
          status: 'PENDING',
        }),
      },
    })

    return saleReturn
  })
}

/**
 * ADMIN-ONLY: Completes a Sales Return directly or approves an existing PENDING request.
 * Atomically updates Stock, SerialNumbers, Warranties, Sale/Installment Due, CashAccount & Double-Entry Journals.
 */
export async function executeSaleReturn(params: {
  adminUserId: string
  existingReturnId?: string
  saleId?: string
  items?: ReturnItemRequestInput[]
  refundMethod?: 'CASH' | 'CREDIT_NOTE' | 'ADJUSTMENT'
  paymentMethod?: string
  reason?: string
  restockingFeeOverride?: number
  overridePolicyWindow?: boolean
}) {
  return await prisma.$transaction(
    async (tx) => {
      const policy = await getReturnPolicyConfig(tx)

      let targetSaleId = params.saleId
      let targetItems = params.items || []
      let refundMethod = params.refundMethod || 'ADJUSTMENT'
      let reason = params.reason || 'গ্রাহক কর্তৃক পণ্য ফেরত'
      let existingReturn: any = null

      if (params.existingReturnId) {
        existingReturn = await tx.saleReturn.findUnique({
          where: { id: params.existingReturnId },
          include: { items: true },
        })
        if (!existingReturn) throw new Error('রিটার্ন রিকোয়েস্ট পাওয়া যায়নি')
        if (existingReturn.status === 'COMPLETED') {
          throw new Error('এই রিটার্নটি ইতিমধ্যেই সম্পন্ন হয়েছে')
        }
        if (existingReturn.status === 'REJECTED') {
          throw new Error('বাতিল হওয়া রিটার্ন অ্যাপ্রুভ করা যাবে না')
        }
        targetSaleId = existingReturn.saleId
        refundMethod = (existingReturn.refundMethod as any) || refundMethod
        reason = params.reason || existingReturn.reason || reason
        targetItems = existingReturn.items.map((i: any) => ({
          productId: i.productId,
          quantity: i.quantity,
          serialNumbers: i.serialNumbers
            ? String(i.serialNumbers)
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        }))
      }

      if (!targetSaleId) {
        throw new Error('ইনভয়েস আইডি আবশ্যক')
      }

      const { sale, validatedItems, grossAmount, totalCogsToReverse } =
        await validateSaleReturnItems(tx, targetSaleId, targetItems, params.existingReturnId)

      const daysSinceSale = Math.floor(
        (Date.now() - new Date(sale.saleDate).getTime()) / (1000 * 60 * 60 * 24)
      )
      if (
        !params.overridePolicyWindow &&
        policy.returnWindowDays > 0 &&
        daysSinceSale > policy.returnWindowDays
      ) {
        throw new Error(
          `রিটার্ন মেয়াদ (${policy.returnWindowDays} দিন) অতিক্রান্ত হয়েছে (${daysSinceSale} দিন)। অ্যাডমিন হিসেবে "নীতিমালা ব্যতিক্রম অনুমোদন" টিক দিয়ে প্রসেস করুন।`
        )
      }

      const restockingFee =
        params.restockingFeeOverride !== undefined
          ? Math.max(0, Math.min(grossAmount, Number(params.restockingFeeOverride)))
          : Math.round((grossAmount * policy.returnRestockingFeePercent) / 100)

      const netRefundValue = Math.max(0, grossAmount - restockingFee)

      // 1. Restore Stock, SerialNumbers & Void Warranty
      for (const item of validatedItems) {
        await tx.stock.upsert({
          where: {
            productId_branchId: {
              productId: item.productId,
              branchId: sale.branchId,
            },
          },
          update: {
            quantity: { increment: item.quantity },
          },
          create: {
            productId: item.productId,
            branchId: sale.branchId,
            quantity: item.quantity,
            avgCost: item.costPrice,
          },
        })

        if (item.serialNumbers.length > 0) {
          const serialRecords = await tx.serialNumber.findMany({
            where: { serial: { in: item.serialNumbers }, productId: item.productId },
          })
          const serialIds = serialRecords.map((s) => s.id)

          if (serialIds.length > 0) {
            await tx.serialNumber.updateMany({
              where: { id: { in: serialIds } },
              data: { status: 'IN_STOCK', saleItemId: null },
            })

            await tx.warranty.updateMany({
              where: { serialNumberId: { in: serialIds } },
              data: { status: 'VOID' },
            })
          }
        }
      }

      // 2. Allocate Net Refund Value across Due / Cash / Credit Note
      const currentDue = Number(sale.dueAmount || 0)
      let dueReduced = 0
      let cashRefunded = 0
      let creditNoteIssued = 0

      if (refundMethod === 'ADJUSTMENT' || currentDue > 0) {
        dueReduced = Math.min(currentDue, netRefundValue)
        const leftover = netRefundValue - dueReduced
        if (leftover > 0) {
          if (refundMethod === 'CASH') {
            cashRefunded = leftover
          } else {
            creditNoteIssued = leftover
          }
        }
      } else if (refundMethod === 'CASH') {
        cashRefunded = netRefundValue
      } else {
        creditNoteIssued = netRefundValue
      }

      // 3. Update Sale & Installment Plan if Due was reduced
      const totalReturnedQtyAfter =
        sale.returnItems
          .filter((ri) => ri.returnId !== params.existingReturnId && ri.saleReturn.status !== 'REJECTED')
          .reduce((sum, ri) => sum + ri.quantity, 0) +
        validatedItems.reduce((sum, i) => sum + i.quantity, 0)
      const totalSoldQty = sale.items.reduce((sum, i) => sum + i.quantity, 0)
      const isFullReturn = totalReturnedQtyAfter >= totalSoldQty

      const newDue = Math.max(0, currentDue - dueReduced)
      await tx.sale.update({
        where: { id: sale.id },
        data: {
          dueAmount: newDue,
          status: isFullReturn ? 'RETURNED' : newDue === 0 ? 'COMPLETED' : 'PARTIAL',
        },
      })

      if (dueReduced > 0 && sale.installmentPlan) {
        let remReduce = dueReduced
        const unpaidInstallments = [...sale.installmentPlan.installments]
          .filter((inst) => Number(inst.outstandingAmount) > 0)
          .reverse()

        for (const inst of unpaidInstallments) {
          if (remReduce <= 0) break
          const curOut = Number(inst.outstandingAmount)
          const cut = Math.min(curOut, remReduce)
          const nextOut = curOut - cut
          await tx.installment.update({
            where: { id: inst.id },
            data: {
              outstandingAmount: nextOut,
              status: nextOut === 0 ? 'WAIVED' : inst.status,
            },
          })
          remReduce -= cut
        }

        if (isFullReturn || newDue === 0) {
          await tx.installmentPlan.update({
            where: { id: sale.installmentPlan.id },
            data: { status: isFullReturn ? 'RESCHEDULED' : 'SETTLED_EARLY' },
          })
        }
      }

      // 4. Process Cash Refund Outflow if Cash Refunded
      const payMethod = String(params.paymentMethod || sale.paymentMethod || 'CASH').toUpperCase()
      const refNo = existingReturn ? existingReturn.reference : await generateReference('RET', tx)

      if (cashRefunded > 0) {
        const cashAcc = await tx.cashAccount.findFirst({
          where: {
            isActive: true,
            type:
              payMethod === 'BANK'
                ? 'BANK'
                : payMethod === 'BKASH'
                ? 'BKASH'
                : payMethod === 'NAGAD'
                ? 'NAGAD'
                : 'CASH',
          },
        }) || (await tx.cashAccount.findFirst({ where: { type: 'CASH', isActive: true } }))

        if (cashAcc) {
          if (Number(cashAcc.balance) < cashRefunded) {
            throw new Error(
              `${cashAcc.name}-এ পর্যাপ্ত ব্যালেন্স (৳${Number(cashAcc.balance).toLocaleString()}) নেই রিফান্ড দেওয়ার জন্য`
            )
          }

          const updatedAcc = await tx.cashAccount.update({
            where: { id: cashAcc.id },
            data: { balance: { decrement: cashRefunded } },
          })

          await tx.cashTransaction.create({
            data: {
              accountId: cashAcc.id,
              type: 'WITHDRAWAL',
              amount: cashRefunded,
              balanceAfter: updatedAcc.balance,
              reference: refNo,
              sourceType: 'SALE_RETURN',
              sourceId: sale.id,
              description: `বিক্রয় রিটার্ন রিফান্ড (${sale.invoiceNumber})`,
            },
          })
        }
      }

      // 5. Save or Complete SaleReturn Record
      let savedReturn: any
      if (existingReturn) {
        savedReturn = await tx.saleReturn.update({
          where: { id: existingReturn.id },
          data: {
            totalAmount: netRefundValue,
            refundMethod,
            reason,
            status: 'COMPLETED',
          },
          include: { items: true },
        })
      } else {
        savedReturn = await tx.saleReturn.create({
          data: {
            reference: refNo,
            saleId: sale.id,
            customerId: sale.customerId,
            totalAmount: netRefundValue,
            reason,
            refundMethod,
            status: 'COMPLETED',
            items: {
              create: validatedItems.map((item) => ({
                saleId: sale.id,
                productId: item.productId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                totalPrice: item.grossTotal,
                serialNumbers: item.serialNumbers.length > 0 ? item.serialNumbers.join(', ') : null,
              })),
            },
          },
          include: { items: true },
        })
      }

      // 6. Balanced Double-Entry Accounting Journals
      const journalItems: JournalItemInput[] = [
        {
          accountCode: '4010', // Reverse Sales Revenue
          debit: grossAmount,
          credit: 0,
          description: `Sales Return ${refNo} (${sale.invoiceNumber})`,
        },
      ]

      if (cashRefunded > 0) {
        journalItems.push({
          accountCode: resolvePaymentAccountCode(payMethod),
          debit: 0,
          credit: cashRefunded,
          description: `Cash refund for ${refNo}`,
        })
      }

      if (dueReduced > 0) {
        journalItems.push({
          accountCode: sale.saleType === 'INSTALLMENT' ? '1110' : '1100',
          debit: 0,
          credit: dueReduced,
          description: `Receivable adjustment for ${refNo}`,
        })
      }

      if (creditNoteIssued > 0) {
        journalItems.push({
          accountCode: '2020', // Customer Advances / Credit Note
          debit: 0,
          credit: creditNoteIssued,
          description: `Customer credit note issued for ${refNo}`,
        })
      }

      if (restockingFee > 0) {
        await tx.chartOfAccount.upsert({
          where: { code: '4040' },
          update: {},
          create: {
            code: '4040',
            name: 'Return Restocking Fee Income (রিটার্ন চার্জ আয়)',
            type: 'REVENUE',
            isSystem: false,
          },
        })
        journalItems.push({
          accountCode: '4040',
          debit: 0,
          credit: restockingFee,
          description: `Restocking fee deducted on ${refNo}`,
        })
      }

      await createBalancedJournalEntry(
        {
          description: `Sales Return ${refNo} against ${sale.invoiceNumber}`,
          type: 'ADJUSTMENT',
          sourceType: 'SALE_RETURN',
          sourceId: savedReturn.id,
          saleId: sale.id,
          userId: params.adminUserId,
          items: journalItems,
        },
        tx
      )

      if (totalCogsToReverse > 0) {
        await createBalancedJournalEntry(
          {
            description: `Inventory Restock & COGS Reversal for Return ${refNo}`,
            type: 'ADJUSTMENT',
            sourceType: 'SALE_RETURN_COGS',
            sourceId: savedReturn.id,
            saleId: sale.id,
            userId: params.adminUserId,
            items: [
              {
                accountCode: '1200',
                debit: totalCogsToReverse,
                credit: 0,
                description: `Inventory restored from ${refNo}`,
              },
              {
                accountCode: '5010',
                debit: 0,
                credit: totalCogsToReverse,
                description: `COGS reversed for ${refNo}`,
              },
            ],
          },
          tx
        )
      }

      await tx.auditLog.create({
        data: {
          userId: params.adminUserId,
          action: 'APPROVE',
          entity: 'SaleReturn',
          entityId: savedReturn.id,
          newValues: JSON.stringify({
            reference: refNo,
            invoiceNumber: sale.invoiceNumber,
            grossAmount,
            restockingFee,
            netRefundValue,
            cashRefunded,
            dueReduced,
            creditNoteIssued,
          }),
        },
      })

      return {
        saleReturn: savedReturn,
        breakdown: {
          grossAmount,
          restockingFee,
          netRefundValue,
          cashRefunded,
          dueReduced,
          creditNoteIssued,
        },
      }
    },
    { timeout: 30000, maxWait: 10000 }
  )
}

/**
 * ADMIN-ONLY: Process Supplier Purchase Return
 */
export async function executePurchaseReturn(params: {
  adminUserId: string
  purchaseId: string
  items: Array<{ productId: string; quantity: number; serialNumbers?: string[] }>
  reason: string
  refundMethod?: 'ADJUSTMENT' | 'CASH'
}) {
  return await prisma.$transaction(
    async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id: params.purchaseId },
        include: {
          supplier: true,
          items: { include: { product: true } },
          returnItems: true,
        },
      })

      if (!purchase) throw new Error('ক্রয় চালান পাওয়া যায়নি')

      const alreadyReturned: Record<string, number> = {}
      for (const ri of purchase.returnItems) {
        alreadyReturned[ri.productId] = (alreadyReturned[ri.productId] || 0) + ri.quantity
      }

      let totalReturnValue = 0
      const returnItemsData: Array<{
        productId: string
        quantity: number
        unitPrice: number
        totalPrice: number
        serialNumbers: string[]
      }> = []

      for (const reqItem of params.items) {
        const qty = Number(reqItem.quantity || 0)
        if (qty <= 0) continue

        const pItem = purchase.items.find((i) => i.productId === reqItem.productId)
        if (!pItem) throw new Error('নির্বাচিত পণ্যটি এই ক্রয় চালানে নেই')

        const rem = pItem.quantity - (alreadyReturned[reqItem.productId] || 0)
        if (qty > rem) {
          throw new Error(`${pItem.product.name}-এর সর্বোচ্চ ${rem} পিস সাপ্লায়ারকে ফেরত দেওয়া যাবে`)
        }

        const stock = await tx.stock.findUnique({
          where: {
            productId_branchId: {
              productId: reqItem.productId,
              branchId: purchase.branchId,
            },
          },
        })
        if (!stock || stock.quantity < qty) {
          throw new Error(`${pItem.product.name}-এর পর্যাপ্ত স্টক (প্রয়োজন: ${qty}) মজুদ নেই`)
        }

        await tx.stock.update({
          where: { id: stock.id },
          data: { quantity: { decrement: qty } },
        })

        // Mark matching IN_STOCK serials as RETURNED
        const targetSerials =
          reqItem.serialNumbers && reqItem.serialNumbers.length > 0
            ? reqItem.serialNumbers.slice(0, qty)
            : (
                await tx.serialNumber.findMany({
                  where: { productId: reqItem.productId, status: 'IN_STOCK' },
                  take: qty,
                  select: { serial: true },
                })
              ).map((s) => s.serial)

        if (targetSerials.length > 0) {
          await tx.serialNumber.updateMany({
            where: { serial: { in: targetSerials }, productId: reqItem.productId },
            data: { status: 'RETURNED' },
          })
        }

        const unitPrice = Number(pItem.unitPrice)
        const lineTotal = qty * unitPrice
        totalReturnValue += lineTotal

        returnItemsData.push({
          productId: reqItem.productId,
          quantity: qty,
          unitPrice,
          totalPrice: lineTotal,
          serialNumbers: targetSerials,
        })
      }

      if (returnItemsData.length === 0) {
        throw new Error('ফেরতের জন্য অন্তত একটি পণ্য ও পরিমাণ দিন')
      }

      const refNo = await generateReference('PRET', tx)
      const currentDue = Number(purchase.dueAmount || 0)
      const payableReduced = Math.min(currentDue, totalReturnValue)
      const cashReceived = totalReturnValue - payableReduced

      await tx.purchase.update({
        where: { id: purchase.id },
        data: {
          dueAmount: Math.max(0, currentDue - payableReduced),
          status:
            returnItemsData.reduce((s, i) => s + i.quantity, 0) >=
            purchase.items.reduce((s, i) => s + i.quantity, 0)
              ? 'RETURNED'
              : purchase.status,
        },
      })

      if (cashReceived > 0) {
        const cashAcc = await tx.cashAccount.findFirst({ where: { type: 'CASH', isActive: true } })
        if (cashAcc) {
          const updatedAcc = await tx.cashAccount.update({
            where: { id: cashAcc.id },
            data: { balance: { increment: cashReceived } },
          })
          await tx.cashTransaction.create({
            data: {
              accountId: cashAcc.id,
              type: 'DEPOSIT',
              amount: cashReceived,
              balanceAfter: updatedAcc.balance,
              reference: refNo,
              sourceType: 'PURCHASE_RETURN',
              sourceId: purchase.id,
              description: `সাপ্লায়ার ক্রয় রিটার্ন ক্যাশ ফেরত (${purchase.reference})`,
            },
          })
        }
      }

      const purchaseReturn = await tx.purchaseReturn.create({
        data: {
          reference: refNo,
          purchaseId: purchase.id,
          supplierId: purchase.supplierId,
          totalAmount: totalReturnValue,
          reason: params.reason || 'সাপ্লায়ারকে পণ্য ফেরত',
          status: 'COMPLETED',
          items: {
            create: returnItemsData.map((item) => ({
              purchaseId: purchase.id,
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              totalPrice: item.totalPrice,
              serialNumbers: item.serialNumbers.length > 0 ? item.serialNumbers.join(', ') : null,
            })),
          },
        },
        include: { items: true },
      })

      const journalItems: JournalItemInput[] = []
      if (payableReduced > 0) {
        journalItems.push({
          accountCode: '2010',
          debit: payableReduced,
          credit: 0,
          description: `Supplier payable reduced for ${refNo}`,
        })
      }
      if (cashReceived > 0) {
        journalItems.push({
          accountCode: '1010',
          debit: cashReceived,
          credit: 0,
          description: `Cash refund from supplier for ${refNo}`,
        })
      }
      journalItems.push({
        accountCode: '1200',
        debit: 0,
        credit: totalReturnValue,
        description: `Inventory returned to supplier (${refNo})`,
      })

      await createBalancedJournalEntry(
        {
          description: `Purchase Return ${refNo} (${purchase.reference})`,
          type: 'ADJUSTMENT',
          sourceType: 'PURCHASE_RETURN',
          sourceId: purchaseReturn.id,
          purchaseId: purchase.id,
          userId: params.adminUserId,
          items: journalItems,
        },
        tx
      )

      await tx.auditLog.create({
        data: {
          userId: params.adminUserId,
          action: 'CREATE',
          entity: 'PurchaseReturn',
          entityId: purchaseReturn.id,
          newValues: JSON.stringify({
            reference: refNo,
            purchaseRef: purchase.reference,
            totalReturnValue,
          }),
        },
      })

      return purchaseReturn
    },
    { timeout: 30000, maxWait: 10000 }
  )
}
