import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { generateReference } from '@/lib/utils'
import { createBalancedJournalEntry } from '@/lib/accounting'
import { extractRequestIp, recordAuditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ anyModule: ['customers', 'pos', 'installments'] })
    if (!auth.ok) return auth.response

    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')

    const where: any = { isActive: true }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { nid: { contains: search, mode: 'insensitive' } },
      ]
    }

    const customers = await prisma.customer.findMany({
      where,
      include: {
        guarantors: true,
        sales: {
          include: {
            items: {
              include: {
                product: true,
                serialNumbers: true,
              },
            },
          },
          orderBy: { saleDate: 'desc' },
        },
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
        installmentPlans: {
          include: {
            installments: {
              where: { status: { in: ['PENDING', 'PARTIAL'] } },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    })

    const formatted = customers.map((c) => {
      let totalDue = 0
      for (const s of c.sales) {
        totalDue += Number(s.dueAmount)
      }

      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        nid: c.nid,
        address: c.address,
        area: c.area,
        totalSalesCount: c.sales.length,
        totalDue,
        activeInstallments: c.installmentPlans.filter((p) => p.status === 'ACTIVE').length,
        guarantor: c.guarantors[0]
          ? {
              id: c.guarantors[0].id,
              name: c.guarantors[0].name,
              phone: c.guarantors[0].phone,
              nid: c.guarantors[0].nid,
              address: c.guarantors[0].address,
              relation: c.guarantors[0].relation,
            }
          : null,
        sales: c.sales.map((s) => ({
          id: s.id,
          invoiceNumber: s.invoiceNumber,
          saleDate: s.saleDate,
          totalAmount: Number(s.totalAmount),
          paidAmount: Number(s.paidAmount),
          dueAmount: Number(s.dueAmount),
          saleType: s.saleType,
          items: s.items.map((i) => ({
            productName: i.product.name,
            quantity: i.quantity,
            unitPrice: Number(i.unitPrice),
            serialNumbers: i.serialNumbers?.map((sn: any) => sn.serial).join(', ') || '',
          })),
        })),
        payments: c.payments.map((p) => ({
          id: p.id,
          reference: p.reference,
          amount: Number(p.amount),
          paymentMethod: p.paymentMethod,
          paymentDate: p.paymentDate,
          notes: p.notes,
        })),
      }
    })

    return NextResponse.json({ success: true, data: formatted })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ anyModule: ['customers', 'pos'], requireCreate: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const cleanPhone = String(body.phone || '').trim()
    if (!body.name || !cleanPhone) {
      return NextResponse.json({ error: 'গ্রাহকের নাম ও মোবাইল নম্বর দিন' }, { status: 400 })
    }

    const existing = await prisma.customer.findUnique({ where: { phone: cleanPhone } })
    if (existing) {
      return NextResponse.json(
        { error: `এই মোবাইল নম্বর (${cleanPhone}) দিয়ে ইতিমধ্যেই গ্রাহক (${existing.name}) নিবন্ধিত আছেন` },
        { status: 400 }
      )
    }

    const customer = await prisma.customer.create({
      data: {
        name: String(body.name).trim(),
        phone: cleanPhone,
        nid: body.nid || undefined,
        address: body.address || undefined,
        area: body.area || undefined,
        guarantors: body.guarantor && body.guarantor.name
          ? {
              create: {
                name: body.guarantor.name,
                phone: body.guarantor.phone,
                nid: body.guarantor.nid || undefined,
                address: body.guarantor.address || undefined,
                relation: body.guarantor.relation || 'জামিনদার',
              },
            }
          : undefined,
      },
      include: { guarantors: true },
    })

    await recordAuditLog({
      userId: auth.user.id,
      action: 'CREATE',
      entity: 'Customer',
      entityId: customer.id,
      ipAddress: extractRequestIp(req),
      newValues: {
        name: customer.name,
        phone: customer.phone,
        area: customer.area,
        hasGuarantor: Boolean(customer.guarantors?.length),
      },
    })

    return NextResponse.json(
      {
        success: true,
        data: {
          ...customer,
          totalDue: 0,
          totalSpent: 0,
          activeInstallments: 0,
          guarantor: customer.guarantors?.[0] || null,
          sales: [],
          payments: [],
        },
      },
      { status: 201 }
    )
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { action, customerId } = body

    if (!customerId) {
      return NextResponse.json({ error: 'Customer ID is required' }, { status: 400 })
    }

    // Action 1: Collect Due Payment and/or Post-Sale Discount/Waiver from Customer
    if (action === 'COLLECT_DUE' || action === 'APPLY_DISCOUNT') {
      const payAmount = Math.max(0, Number(body.amount || 0))
      const discountAmount = Math.max(0, Number(body.discountAmount || 0))

      const auth = await requireAuthorized({
        module: 'customers',
        requireCreate: true,
        requireDiscount: discountAmount > 0,
      })
      if (!auth.ok) return auth.response

      if (payAmount + discountAmount <= 0) {
        return NextResponse.json(
          { error: 'টাকা আদায় অথবা ডিসকাউন্টের পরিমাণ ০-এর বেশি হতে হবে' },
          { status: 400 }
        )
      }

      const user = auth.user
      const methodUpper = String(body.paymentMethod || 'CASH').toUpperCase()
      const cashAcc = await prisma.cashAccount.findFirst({
        where: {
          isActive: true,
          type:
            methodUpper === 'BANK'
              ? 'BANK'
              : methodUpper === 'BKASH'
              ? 'BKASH'
              : methodUpper === 'NAGAD'
              ? 'NAGAD'
              : 'CASH',
        },
      }) || (await prisma.cashAccount.findFirst({ where: { type: 'CASH' } }))

      const result = await prisma.$transaction(async (tx) => {
        const customer = await tx.customer.findUnique({
          where: { id: customerId },
          include: {
            sales: {
              where: { dueAmount: { gt: 0 } },
              include: {
                installmentPlan: {
                  include: { installments: { orderBy: { installmentNo: 'asc' } } },
                },
              },
              orderBy: { saleDate: 'asc' },
            },
          },
        })

        if (!customer) throw new Error('Customer not found')

        const totalCustomerDue = customer.sales.reduce((sum, s) => sum + Number(s.dueAmount), 0)
        if (payAmount + discountAmount > totalCustomerDue) {
          throw new Error(
            `মোট বকেয়া ৳${totalCustomerDue.toLocaleString()}-এর চেয়ে বেশি আদায়/ডিসকাউন্ট দেওয়া যাবে না`
          )
        }

        let remCash = payAmount
        let remDiscount = discountAmount
        const updatedSales = []
        let totalNonInstReduced = 0
        let totalInstReduced = 0

        for (const s of customer.sales) {
          if (remCash <= 0 && remDiscount <= 0) break
          const currentDue = Number(s.dueAmount)
          const cashAlloc = Math.min(currentDue, remCash)
          const discAlloc = Math.min(currentDue - cashAlloc, remDiscount)
          const totalAlloc = cashAlloc + discAlloc
          if (totalAlloc <= 0) continue

          const newDue = Math.max(0, currentDue - totalAlloc)
          const newPaid = Number(s.paidAmount) + cashAlloc
          const newDiscount = Number(s.discount || 0) + discAlloc
          const newTotal = Math.max(0, Number(s.totalAmount || 0) - discAlloc)

          const updated = await tx.sale.update({
            where: { id: s.id },
            data: {
              dueAmount: newDue,
              paidAmount: newPaid,
              discount: newDiscount,
              totalAmount: newTotal,
              grossProfit: newTotal - Number(s.costOfGoods || 0),
              status: newDue === 0 ? 'COMPLETED' : 'PARTIAL',
            },
          })
          updatedSales.push(updated)

          if (s.saleType === 'INSTALLMENT') {
            totalInstReduced += totalAlloc
            if (s.installmentPlan) {
              let remPlanCut = totalAlloc
              for (const inst of s.installmentPlan.installments) {
                if (remPlanCut <= 0) break
                const curOut = Number(inst.outstandingAmount)
                if (curOut <= 0) continue
                const instCash = Math.min(curOut, cashAlloc)
                const instCut = Math.min(curOut, remPlanCut)
                const nextOut = curOut - instCut
                await tx.installment.update({
                  where: { id: inst.id },
                  data: {
                    paidAmount: Number(inst.paidAmount) + Math.min(instCut, instCash),
                    outstandingAmount: nextOut,
                    status: nextOut === 0 ? 'PAID' : 'PARTIAL',
                    paidDate: nextOut === 0 ? new Date() : inst.paidDate,
                  },
                })
                remPlanCut -= instCut
              }
              if (newDue === 0) {
                await tx.installmentPlan.update({
                  where: { id: s.installmentPlan.id },
                  data: { status: 'COMPLETED' },
                })
              }
            }
          } else {
            totalNonInstReduced += totalAlloc
          }

          remCash -= cashAlloc
          remDiscount -= discAlloc
        }

        const payRef = await generateReference('PAY-DUE', tx)
        let payment: any = { reference: payRef, amount: payAmount }

        if (payAmount > 0) {
          payment = await tx.payment.create({
            data: {
              reference: payRef,
              customerId: customer.id,
              amount: payAmount,
              paymentMethod: methodUpper,
              accountId: cashAcc?.id,
              receivedBy: user.id,
              notes:
                body.notes ||
                (discountAmount > 0
                  ? `বকেয়া আদায় ৳${payAmount} + বিশেষ ছাড় ৳${discountAmount} - ${customer.name}`
                  : `বকেয়া আদায় - ${customer.name}`),
              status: 'COMPLETED',
            },
          })

          if (cashAcc) {
            await tx.cashAccount.update({
              where: { id: cashAcc.id },
              data: { balance: { increment: payAmount } },
            })

            await tx.cashTransaction.create({
              data: {
                accountId: cashAcc.id,
                type: 'DEPOSIT',
                amount: payAmount,
                balanceAfter: 0,
                reference: payRef,
                sourceType: 'CUSTOMER_PAYMENT',
                sourceId: payment.id,
                description: `বকেয়া আদায় - ${customer.name}`,
              },
            })
          }
        }

        const payAccCode =
          methodUpper === 'BANK'
            ? '1020'
            : methodUpper === 'BKASH'
            ? '1030'
            : methodUpper === 'NAGAD'
            ? '1031'
            : '1010'

        const journalItems: any[] = []
        if (payAmount > 0) {
          journalItems.push({
            accountCode: payAccCode,
            debit: payAmount,
            credit: 0,
            description: `Cash received from ${customer.name}`,
          })
        }
        if (discountAmount > 0) {
          journalItems.push({
            accountCode: '5060', // Sales Discounts Allowed
            debit: discountAmount,
            credit: 0,
            description: `Post-sale discount/waiver allowed to ${customer.name}`,
          })
        }
        if (totalNonInstReduced > 0) {
          journalItems.push({
            accountCode: '1100',
            debit: 0,
            credit: totalNonInstReduced,
            description: `Reduction of accounts receivable for ${customer.name}`,
          })
        }
        if (totalInstReduced > 0) {
          journalItems.push({
            accountCode: '1110',
            debit: 0,
            credit: totalInstReduced,
            description: `Reduction of installment receivable for ${customer.name}`,
          })
        }

        await createBalancedJournalEntry(
          {
            description:
              discountAmount > 0
                ? `Customer Due Collection & Discount for ${customer.name}`
                : `Customer Due Collection from ${customer.name}`,
            type: 'RECEIPT',
            sourceType: 'CUSTOMER_PAYMENT',
            sourceId: payment.id || customer.id,
            userId: user.id,
            items: journalItems,
          },
          tx
        )

        await tx.auditLog.create({
          data: {
            userId: user.id,
            action: discountAmount > 0 ? 'DISCOUNT' : 'PAYMENT',
            entity: 'CustomerDue',
            entityId: customer.id,
            ipAddress: extractRequestIp(req),
            newValues: JSON.stringify({
              customerName: customer.name,
              reference: payRef,
              cashPaid: payAmount,
              discountAmount,
              paymentMethod: methodUpper,
              updatedSalesCount: updatedSales.length,
              notes: body.notes,
            }),
          },
        })

        return { payment, discountAmount, updatedSalesCount: updatedSales.length }
      })

      return NextResponse.json({ success: true, data: result })
    }

    // Action 2: Edit Customer Details (Strictly Admin Only)
    if (action === 'EDIT_CUSTOMER') {
      const auth = await requireAuthorized({ requireEdit: true })
      if (!auth.ok) return auth.response

      const beforeCustomer = await prisma.customer.findUnique({ where: { id: customerId } })
      const updatedCustomer = await prisma.customer.update({
        where: { id: customerId },
        data: {
          name: body.name || undefined,
          phone: body.phone || undefined,
          nid: body.nid || undefined,
          address: body.address || undefined,
          area: body.area || undefined,
        },
      })

      if (body.guarantor && body.guarantor.name) {
        const existingGuarantor = await prisma.guarantor.findFirst({
          where: { customerId },
        })
        if (existingGuarantor) {
          await prisma.guarantor.update({
            where: { id: existingGuarantor.id },
            data: {
              name: body.guarantor.name,
              phone: body.guarantor.phone,
              nid: body.guarantor.nid || undefined,
              address: body.guarantor.address || undefined,
              relation: body.guarantor.relation || undefined,
            },
          })
        } else {
          await prisma.guarantor.create({
            data: {
              customerId,
              name: body.guarantor.name,
              phone: body.guarantor.phone,
              nid: body.guarantor.nid || undefined,
              address: body.guarantor.address || undefined,
              relation: body.guarantor.relation || 'জামিনদার',
            },
          })
        }
      }

      await recordAuditLog({
        userId: auth.user.id,
        action: 'UPDATE',
        entity: 'Customer',
        entityId: updatedCustomer.id,
        ipAddress: extractRequestIp(req),
        oldValues: beforeCustomer
          ? {
              name: beforeCustomer.name,
              phone: beforeCustomer.phone,
              area: beforeCustomer.area,
            }
          : undefined,
        newValues: {
          name: updatedCustomer.name,
          phone: updatedCustomer.phone,
          area: updatedCustomer.area,
        },
      })

      return NextResponse.json({ success: true, data: updatedCustomer })
    }

    const auth = await requireAuthorized({ requireEdit: true })
    if (!auth.ok) return auth.response

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
