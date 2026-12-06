import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import fs from 'fs'
import path from 'path'

const DEFAULT_SETTINGS: Record<string, { value: string; group: string; description: string }> = {
  showroomName: {
    value: 'Sultan Showroom Manager',
    group: 'GENERAL',
    description: 'Showroom display name',
  },
  showroomAddress: {
    value: 'Dhaka, Bangladesh',
    group: 'GENERAL',
    description: 'Showroom physical address',
  },
  showroomPhone: {
    value: '01700-000000',
    group: 'GENERAL',
    description: 'Showroom hotline phone',
  },
  vatRate: {
    value: '0',
    group: 'VAT',
    description: 'Default VAT percentage',
  },
  installmentServiceCharge: {
    value: '0',
    group: 'INSTALLMENT',
    description: 'Default installment service charge %',
  },
  invoiceFooter: {
    value: 'বিক্রিত পণ্য ফেরতযোগ্য নয়। ওয়্যারেন্টি সেবার জন্য ক্যাশ মেমো ও ওয়ারেন্টি কার্ড সংরক্ষণ করুন।',
    group: 'INVOICE',
    description: 'Cash memo footer terms',
  },
  smsGateway: {
    value: 'BulkSMSBD',
    group: 'SMS',
    description: 'SMS provider',
  },
  smsSenderId: {
    value: 'SULTAN-ERP',
    group: 'SMS',
    description: 'SMS Sender ID',
  },
}

function getDbPath() {
  return path.join(process.cwd(), 'prisma', 'dev.db')
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const downloadBackup = searchParams.get('downloadBackup')

    // Stream live SQLite backup file for download
    if (downloadBackup === '1') {
      const dbPath = getDbPath()
      if (!fs.existsSync(dbPath)) {
        return NextResponse.json({ error: 'Database file not found' }, { status: 404 })
      }

      const fileBuffer = fs.readFileSync(dbPath)
      const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const filename = `sultan_showroom_backup_${dateStr}.db`

      await prisma.backup.create({
        data: {
          filename,
          size: fileBuffer.length,
          type: 'MANUAL',
          status: 'COMPLETED',
        },
      })

      return new NextResponse(fileBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(fileBuffer.length),
        },
      })
    }

    const [
      settingsRows,
      mainBranch,
      cashAccounts,
      users,
      backups,
      productsCount,
      salesCount,
      customersCount,
      journalsCount,
    ] = await Promise.all([
      prisma.setting.findMany(),
      prisma.branch.findFirst({ where: { isMain: true } }),
      prisma.cashAccount.findMany({ where: { isActive: true }, orderBy: { createdAt: 'asc' } }),
      prisma.user.findMany({
        select: {
          id: true,
          username: true,
          fullName: true,
          phone: true,
          email: true,
          role: true,
          isActive: true,
          lastLogin: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.backup.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
      prisma.product.count({ where: { isActive: true } }),
      prisma.sale.count(),
      prisma.customer.count({ where: { isActive: true } }),
      prisma.journalEntry.count(),
    ])

    const settingsMap: Record<string, string> = {}
    for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
      settingsMap[k] = def.value
    }
    if (mainBranch) {
      settingsMap.showroomName = mainBranch.name
      if (mainBranch.address) settingsMap.showroomAddress = mainBranch.address
      if (mainBranch.phone) settingsMap.showroomPhone = mainBranch.phone
    }
    for (const row of settingsRows) {
      settingsMap[row.key] = row.value
    }

    const dbPath = getDbPath()
    const dbSizeBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0

    return NextResponse.json({
      success: true,
      data: {
        settings: settingsMap,
        branch: mainBranch,
        cashAccounts: cashAccounts.map((c) => ({
          ...c,
          balance: Number(c.balance),
        })),
        users,
        backups,
        dbStats: {
          sizeBytes: dbSizeBytes,
          productsCount,
          salesCount,
          customersCount,
          journalsCount,
        },
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { action } = body

    if (action === 'SAVE_SETTINGS') {
      const incoming = body.settings || {}

      await prisma.$transaction(async (tx) => {
        for (const [key, val] of Object.entries(incoming)) {
          const def = DEFAULT_SETTINGS[key]
          await tx.setting.upsert({
            where: { key },
            update: { value: String(val ?? '') },
            create: {
              key,
              value: String(val ?? ''),
              group: def?.group || 'GENERAL',
              description: def?.description || key,
            },
          })
        }

        const mainBranch = await tx.branch.findFirst({ where: { isMain: true } })
        if (mainBranch && (incoming.showroomName || incoming.showroomAddress || incoming.showroomPhone)) {
          await tx.branch.update({
            where: { id: mainBranch.id },
            data: {
              name: incoming.showroomName ? String(incoming.showroomName) : mainBranch.name,
              address:
                incoming.showroomAddress !== undefined
                  ? String(incoming.showroomAddress)
                  : mainBranch.address,
              phone:
                incoming.showroomPhone !== undefined
                  ? String(incoming.showroomPhone)
                  : mainBranch.phone,
            },
          })
        }
      })

      return NextResponse.json({ success: true })
    }

    if (action === 'CREATE_BACKUP') {
      const dbPath = getDbPath()
      if (!fs.existsSync(dbPath)) {
        return NextResponse.json({ error: 'Database file not found' }, { status: 404 })
      }

      const backupDir = path.join(process.cwd(), 'backups')
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true })
      }

      const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const filename = `sultan_backup_${dateStr}.db`
      const targetPath = path.join(backupDir, filename)

      fs.copyFileSync(dbPath, targetPath)
      const stat = fs.statSync(targetPath)

      const backup = await prisma.backup.create({
        data: {
          filename,
          size: stat.size,
          type: 'MANUAL',
          status: 'COMPLETED',
        },
      })

      return NextResponse.json({ success: true, data: backup }, { status: 201 })
    }

    if (action === 'ADD_CASH_ACCOUNT') {
      const { name, type, accountNumber, balance } = body
      if (!name || !type) {
        return NextResponse.json({ error: 'অ্যাকাউন্টের নাম ও ধরন দিন' }, { status: 400 })
      }

      const mainBranch = await prisma.branch.findFirst({ where: { isMain: true } })
      if (!mainBranch) {
        return NextResponse.json({ error: 'Main branch not found' }, { status: 400 })
      }

      const acc = await prisma.cashAccount.create({
        data: {
          name: String(name).trim(),
          type: String(type).toUpperCase(),
          accountNumber: accountNumber ? String(accountNumber).trim() : null,
          balance: Number(balance || 0),
          branchId: mainBranch.id,
        },
      })

      return NextResponse.json({ success: true, data: acc }, { status: 201 })
    }

    if (action === 'ADD_USER') {
      const { username, fullName, phone, role, password } = body
      if (!username || !fullName || !password) {
        return NextResponse.json({ error: 'ইউজারনেম, পূর্ণ নাম ও পাসওয়ার্ড দিন' }, { status: 400 })
      }

      const existing = await prisma.user.findUnique({ where: { username: String(username).trim() } })
      if (existing) {
        return NextResponse.json({ error: 'এই ইউজারনেম ইতিমধ্যেই ব্যবহৃত হয়েছে' }, { status: 400 })
      }

      const mainBranch = await prisma.branch.findFirst({ where: { isMain: true } })
      const hashedPassword = await hashPassword(String(password))

      const user = await prisma.user.create({
        data: {
          username: String(username).trim(),
          fullName: String(fullName).trim(),
          phone: phone ? String(phone).trim() : null,
          role: role || 'SALES_EXECUTIVE',
          password: hashedPassword,
          branchId: mainBranch?.id,
        },
        select: {
          id: true,
          username: true,
          fullName: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      })

      return NextResponse.json({ success: true, data: user }, { status: 201 })
    }

    if (action === 'TOGGLE_USER') {
      const { userId } = body
      const target = await prisma.user.findUnique({ where: { id: userId } })
      if (!target) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }
      if (target.role === 'SUPER_ADMIN') {
        return NextResponse.json(
          { error: 'সুপার অ্যাডমিন অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না' },
          { status: 400 }
        )
      }

      const updated = await prisma.user.update({
        where: { id: userId },
        data: { isActive: !target.isActive },
      })

      return NextResponse.json({ success: true, data: updated })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
