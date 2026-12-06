import { PrismaClient } from '@prisma/client'
import bcryptjs from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('--- Seeding Sultan Showroom Database ---')

  // 1. Create Main Branch
  const mainBranch = await prisma.branch.upsert({
    where: { code: 'MAIN-01' },
    update: {},
    create: {
      name: 'Sultan Showroom (Main Outlet)',
      code: 'MAIN-01',
      address: 'Shop #12-14, Ground Floor, Central Plaza, Dhaka',
      phone: '01700-000000',
      isMain: true,
      isActive: true,
    },
  })
  console.log('✓ Main branch created:', mainBranch.name)

  // 2. Create Users
  const hashedPassword = await bcryptjs.hash('admin123', 12)
  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@sultanshowroom.com',
      password: hashedPassword,
      fullName: 'Sultan Ahmed (Owner)',
      phone: '01711-111111',
      role: 'SUPER_ADMIN',
      isActive: true,
      branchId: mainBranch.id,
    },
  })

  const managerUser = await prisma.user.upsert({
    where: { username: 'manager' },
    update: {},
    create: {
      username: 'manager',
      email: 'manager@sultanshowroom.com',
      password: hashedPassword,
      fullName: 'Shariful Islam (Manager)',
      phone: '01811-111111',
      role: 'MANAGER',
      isActive: true,
      branchId: mainBranch.id,
    },
  })
  console.log('✓ Admin and Manager users created')

  // 3. Chart of Accounts (Standard Double-Entry for Showroom)
  const defaultAccounts = [
    // ASSETS (1000s)
    { code: '1010', name: 'Cash in Hand (শোরুম ক্যাশ)', type: 'ASSET', isSystem: true },
    { code: '1020', name: 'Bank Account - Islami Bank', type: 'ASSET', isSystem: true },
    { code: '1021', name: 'Bank Account - DBBL', type: 'ASSET', isSystem: true },
    { code: '1030', name: 'bKash Merchant Account', type: 'ASSET', isSystem: true },
    { code: '1031', name: 'Nagad Merchant Account', type: 'ASSET', isSystem: true },
    { code: '1100', name: 'Accounts Receivable (কাস্টমার বাকি/বকেয়া)', type: 'ASSET', isSystem: true },
    { code: '1110', name: 'Installment Receivables (কিস্তি বাকি)', type: 'ASSET', isSystem: true },
    { code: '1200', name: 'Merchandise Inventory (পণ্য স্টক)', type: 'ASSET', isSystem: true },

    // LIABILITIES (2000s)
    { code: '2010', name: 'Accounts Payable - Suppliers (কোম্পানি দেনা)', type: 'LIABILITY', isSystem: true },
    { code: '2020', name: 'Customer Advances (অগ্রিম জমা)', type: 'LIABILITY', isSystem: true },
    { code: '2030', name: 'VAT Payable (ভ্যাট বকেয়া)', type: 'LIABILITY', isSystem: true },

    // EQUITY (3000s)
    { code: '3010', name: 'Owner Capital (মালিকের মূলধন)', type: 'EQUITY', isSystem: true },
    { code: '3020', name: 'Retained Earnings (জমানো লাভ)', type: 'EQUITY', isSystem: true },

    // REVENUE (4000s)
    { code: '4010', name: 'Sales Revenue (পণ্য বিক্রি আয়)', type: 'REVENUE', isSystem: true },
    { code: '4020', name: 'Installment Service Charge Income (কিস্তি সার্ভিস চার্জ)', type: 'REVENUE', isSystem: true },
    { code: '4030', name: 'Late Fee / Fine Income (লেট ফি আদায়)', type: 'REVENUE', isSystem: true },

    // EXPENSES (5000s)
    { code: '5010', name: 'Cost of Goods Sold - COGS (বিক্রিত পণ্যের ক্রয়মূল্য)', type: 'EXPENSE', isSystem: true },
    { code: '5020', name: 'Showroom Rent (শোরুম ভাড়া)', type: 'EXPENSE', isSystem: false },
    { code: '5030', name: 'Staff Salaries (কর্মচারী বেতন)', type: 'EXPENSE', isSystem: false },
    { code: '5040', name: 'Electricity & Utility Bills (বিদ্যুৎ ও বিল)', type: 'EXPENSE', isSystem: false },
    { code: '5050', name: 'Transportation & Delivery (পরিবহন খরচ)', type: 'EXPENSE', isSystem: false },
    { code: '5060', name: 'Sales Discounts Allowed (বিক্রয় ছাড়)', type: 'EXPENSE', isSystem: true },
    { code: '5070', name: 'Warranty & Repair Expenses (সার্ভিসিং খরচ)', type: 'EXPENSE', isSystem: false },
  ]

  for (const acc of defaultAccounts) {
    await prisma.chartOfAccount.upsert({
      where: { code: acc.code },
      update: {},
      create: acc,
    })
  }
  console.log('✓ Chart of Accounts initialized (22 accounts)')

  // 4. Cash Accounts
  const cashInHand = await prisma.cashAccount.upsert({
    where: { id: 'cash-main' },
    update: {},
    create: {
      id: 'cash-main',
      name: 'Showroom Cash Box (ক্যাশ কাউন্টার)',
      type: 'CASH',
      balance: 50000,
      branchId: mainBranch.id,
    },
  })

  await prisma.cashAccount.upsert({
    where: { id: 'bank-dbbl' },
    update: {},
    create: {
      id: 'bank-dbbl',
      name: 'Dutch Bangla Bank (Current A/C)',
      type: 'BANK',
      accountNumber: '115.110.123456',
      balance: 250000,
      branchId: mainBranch.id,
    },
  })

  await prisma.cashAccount.upsert({
    where: { id: 'mfs-bkash' },
    update: {},
    create: {
      id: 'mfs-bkash',
      name: 'bKash Merchant (01700-000000)',
      type: 'BKASH',
      accountNumber: '01700000000',
      balance: 15000,
      branchId: mainBranch.id,
    },
  })

  // 5. Brands
  const initialBrands = [
    { name: 'Singer', nameBn: 'সিঙ্গার', contactInfo: 'Singer Bangladesh Ltd.' },
    { name: 'Walton', nameBn: 'ওয়ালটন', contactInfo: 'Walton Hi-Tech Industries PLC' },
    { name: 'Beko', nameBn: 'বেকো', contactInfo: 'Beko Appliances Bangladesh' },
    { name: 'Vision', nameBn: 'ভিশন', contactInfo: 'RFL Vision Electronics' },
    { name: 'Marcel', nameBn: 'মার্সেল', contactInfo: 'Marcel Electronics' },
    { name: 'Jamuna', nameBn: 'যমুনা', contactInfo: 'Jamuna Electronics & Automobiles' },
    { name: 'Minister', nameBn: 'মিনিস্টার', contactInfo: 'Minister Hi-Tech Park Ltd.' },
  ]

  const brandMap: Record<string, string> = {}
  for (const b of initialBrands) {
    const brand = await prisma.brand.upsert({
      where: { name: b.name },
      update: {},
      create: b,
    })
    brandMap[b.name] = brand.id
  }
  console.log('✓ Brands created:', Object.keys(brandMap).join(', '))

  // 6. Categories
  const categories = [
    { name: 'Refrigerator', nameBn: 'রেফ্রিজারেটর / ফ্রিজ', slug: 'refrigerator' },
    { name: 'Deep Freezer', nameBn: 'ডিপ ফ্রিজার', slug: 'deep-freezer' },
    { name: 'LED TV', nameBn: 'এলইডি টিভি', slug: 'led-tv' },
    { name: 'Air Conditioner', nameBn: 'এয়ার কন্ডিশনার (এসি)', slug: 'air-conditioner' },
    { name: 'Washing Machine', nameBn: 'ওয়াশিং মেশিন', slug: 'washing-machine' },
    { name: 'Microwave Oven', nameBn: 'মাইক্রোওয়েভ ওভেন', slug: 'microwave-oven' },
    { name: 'Small Home Appliances', nameBn: 'ছোট গৃহস্থালি সামগ্রী', slug: 'small-appliances' },
  ]

  const categoryMap: Record<string, string> = {}
  for (const c of categories) {
    const cat = await prisma.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: c,
    })
    categoryMap[c.slug] = cat.id
  }
  console.log('✓ Categories created:', Object.keys(categoryMap).join(', '))

  // 7. Seed Real Products from the Uploaded Image
  const sampleProducts = [
    // Singer Refrigerators from User's Sheet
    {
      name: 'Singer Refrigerator SS 300-FTDS-185-BUG',
      sku: 'SNG-REF-0001',
      brand: 'Singer',
      category: 'refrigerator',
      purchasePrice: 32000,
      sellingPrice: 35490,
      warrantyMonths: 120, // 10 years compressor
      initialQty: 2,
    },
    {
      name: 'Singer Refrigerator SS 300-FTDS-200-BUG 200 L',
      sku: 'SNG-REF-0002',
      brand: 'Singer',
      category: 'refrigerator',
      purchasePrice: 35000,
      sellingPrice: 38990,
      warrantyMonths: 120,
      initialQty: 2,
    },
    {
      name: 'Singer Refrigerator SS 300-FTDS-230-RG 230 L',
      sku: 'SNG-REF-0003',
      brand: 'Singer',
      category: 'refrigerator',
      purchasePrice: 37500,
      sellingPrice: 41490,
      warrantyMonths: 120,
      initialQty: 1,
    },
    {
      name: 'Singer Refrigerator BCD-243R-RG-243 L',
      sku: 'SNG-REF-0004',
      brand: 'Singer',
      category: 'refrigerator',
      purchasePrice: 36000,
      sellingPrice: 39990,
      warrantyMonths: 120,
      initialQty: 1,
    },
    {
      name: 'Singer Refrigerator SS 300-FTDS-257-BG252L',
      sku: 'SNG-REF-0005',
      brand: 'Singer',
      category: 'refrigerator',
      purchasePrice: 43000,
      sellingPrice: 47490,
      warrantyMonths: 120,
      initialQty: 1,
    },
    {
      name: 'Singer Refrigerator SS300FFTDS257BG',
      sku: 'SNG-REF-0006',
      brand: 'Singer',
      category: 'refrigerator',
      purchasePrice: 34500,
      sellingPrice: 38000,
      warrantyMonths: 120,
      initialQty: 1,
    },

    // Singer Freezers from User's Sheet
    {
      name: 'Singer Freezer S300-GT-150RG 148L (Deep)',
      sku: 'SNG-FRZ-0001',
      brand: 'Singer',
      category: 'deep-freezer',
      purchasePrice: 28000,
      sellingPrice: 31000,
      warrantyMonths: 120,
      initialQty: 1,
    },
    {
      name: 'Singer Freezer ICF-256-LP (146L)',
      sku: 'SNG-FRZ-0002',
      brand: 'Singer',
      category: 'deep-freezer',
      purchasePrice: 39000,
      sellingPrice: 43000,
      warrantyMonths: 120,
      initialQty: 1,
    },

    // Singer LED TV from User's Sheet
    {
      name: 'Singer LED TV SRTV-SLE32E3AHDTV 32"',
      sku: 'SNG-TV-0001',
      brand: 'Singer',
      category: 'led-tv',
      purchasePrice: 15500,
      sellingPrice: 17990,
      warrantyMonths: 36,
      initialQty: 1,
    },
    {
      name: 'Singer LED TV SLF32GP6100TV 32" Smart',
      sku: 'SNG-TV-0002',
      brand: 'Singer',
      category: 'led-tv',
      purchasePrice: 23500,
      sellingPrice: 26990,
      warrantyMonths: 36,
      initialQty: 2,
    },
    {
      name: 'Singer LED TV SLE43GA500TV 43" 4K Google TV',
      sku: 'SNG-TV-0003',
      brand: 'Singer',
      category: 'led-tv',
      purchasePrice: 34000,
      sellingPrice: 38990,
      warrantyMonths: 36,
      initialQty: 2,
    },

    // Singer Washing Machine
    {
      name: 'Singer Washing Machine S300AR 90ISMJG1 9KG Top Load',
      sku: 'SNG-WM-0001',
      brand: 'Singer',
      category: 'washing-machine',
      purchasePrice: 34500,
      sellingPrice: 38990,
      warrantyMonths: 60,
      initialQty: 1,
    },

    // Walton Flagship Products
    {
      name: 'Walton Refrigerator WNI-6A9-GDNE-DD Inverter',
      sku: 'WLT-REF-0001',
      brand: 'Walton',
      category: 'refrigerator',
      purchasePrice: 58000,
      sellingPrice: 65900,
      warrantyMonths: 144, // 12 years compressor
      initialQty: 2,
    },
    {
      name: 'Walton 43" 4K Google TV W43E24G',
      sku: 'WLT-TV-0001',
      brand: 'Walton',
      category: 'led-tv',
      purchasePrice: 33000,
      sellingPrice: 37900,
      warrantyMonths: 60,
      initialQty: 3,
    },
    {
      name: 'Walton 1.5 Ton Inverter AC WSI-KRYPTON-18H',
      sku: 'WLT-AC-0001',
      brand: 'Walton',
      category: 'air-conditioner',
      purchasePrice: 51000,
      sellingPrice: 58500,
      warrantyMonths: 120,
      initialQty: 2,
    },

    // Beko Product
    {
      name: 'Beko 1.5 Ton Split Inverter Air Conditioner 18000 BTU',
      sku: 'BKO-AC-0001',
      brand: 'Beko',
      category: 'air-conditioner',
      purchasePrice: 54000,
      sellingPrice: 62000,
      warrantyMonths: 120,
      initialQty: 2,
    },
  ]

  let prodIndex = 1000
  for (const sp of sampleProducts) {
    prodIndex++
    const barcodeVal = `880${String(prodIndex).padStart(9, '0')}`
    const product = await prisma.product.upsert({
      where: { sku: sp.sku },
      update: {},
      create: {
        name: sp.name,
        sku: sp.sku,
        barcode: barcodeVal,
        brandId: brandMap[sp.brand],
        categoryId: categoryMap[sp.category],
        purchasePrice: sp.purchasePrice,
        sellingPrice: sp.sellingPrice,
        warrantyMonths: sp.warrantyMonths,
        hasSerialNumber: true,
      },
    })

    // Create Initial Stock
    await prisma.stock.upsert({
      where: {
        productId_branchId: {
          productId: product.id,
          branchId: mainBranch.id,
        },
      },
      update: {
        quantity: sp.initialQty,
        avgCost: sp.purchasePrice,
      },
      create: {
        productId: product.id,
        branchId: mainBranch.id,
        quantity: sp.initialQty,
        avgCost: sp.purchasePrice,
      },
    })

    // Generate individual serial numbers for electronics traceability
    for (let i = 1; i <= sp.initialQty; i++) {
      const serialStr = `SN-${sp.sku}-${String(i).padStart(3, '0')}`
      await prisma.serialNumber.upsert({
        where: { serial: serialStr },
        update: {},
        create: {
          serial: serialStr,
          productId: product.id,
          branchId: mainBranch.id,
          status: 'IN_STOCK',
        },
      })
    }
  }
  console.log(`✓ Products created with physical serial numbers: ${sampleProducts.length} models`)

  // 8. Suppliers
  const suppliers = [
    {
      name: 'Singer Bangladesh Central Warehouse',
      company: 'Singer Bangladesh Ltd.',
      phone: '09606600600',
      address: '39 Dilkusha C/A, Dhaka-1000',
      openingBalance: 0,
    },
    {
      name: 'Walton Plaza Distribution Hub',
      company: 'Walton Hi-Tech Industries PLC',
      phone: '09612316267',
      address: 'Chandra, Gazipur, Bangladesh',
      openingBalance: 0,
    },
  ]

  for (const sup of suppliers) {
    await prisma.supplier.create({
      data: sup,
    })
  }

  // 9. Sample Customers
  const customer1 = await prisma.customer.upsert({
    where: { phone: '01712-345678' },
    update: {},
    create: {
      name: 'Al-Haj Md. Rafiqul Islam',
      phone: '01712-345678',
      nid: '19801234567890123',
      address: 'House #45, Road #5, Mirpur-10, Dhaka',
      area: 'Mirpur',
      guarantors: {
        create: {
          name: 'Md. Tareq Islam',
          phone: '01712-998877',
          nid: '19951234567890123',
          relation: 'Son (পুত্র)',
          address: 'Mirpur-10, Dhaka',
        },
      },
    },
  })

  const customer2 = await prisma.customer.upsert({
    where: { phone: '01819-876543' },
    update: {},
    create: {
      name: 'Kamrul Hasan',
      phone: '01819-876543',
      nid: '19859876543210987',
      address: 'Shop #12, Market Road, Uttara, Dhaka',
      area: 'Uttara',
    },
  })
  console.log('✓ Customers and Guarantors created')

  // 10. Initial Expense Categories
  const expenseCats = [
    { name: 'Shop Rent (শোরুম ভাড়া)', nameBn: 'দোকান ভাড়া' },
    { name: 'Staff Salaries (কর্মচারী বেতন)', nameBn: 'বেতন' },
    { name: 'Electricity & Utilities (বিদ্যুৎ বিল)', nameBn: 'বিদ্যুৎ বিল' },
    { name: 'Transportation (পরিবহন ও ভ্যান ভাড়া)', nameBn: 'পরিবহন' },
    { name: 'Tea & Entertainment (আপ্যায়ন)', nameBn: 'আপ্যায়ন' },
    { name: 'Shop Maintenance (মেরামত ও রক্ষণাবেক্ষণ)', nameBn: 'মেরামত' },
  ]
  for (const ec of expenseCats) {
    await prisma.expenseCategory.upsert({
      where: { name: ec.name },
      update: {},
      create: ec,
    })
  }

  // 11. Initial Accounting Period
  const now = new Date()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59)
  await prisma.accountingPeriod.create({
    data: {
      name: `November 2026`,
      startDate: startOfMonth,
      endDate: endOfMonth,
      isClosed: false,
    },
  })

  console.log('========================================================')
  console.log('🎉 SULTAN SHOWROOM DATABASE SEEDED SUCCESSFULLY!')
  console.log('Admin login: username "admin", password "admin123"')
  console.log('========================================================')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
