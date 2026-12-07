import { PrismaClient } from '@prisma/client'
import { seedDatabase } from '../src/lib/seedDatabase'

const prisma = new PrismaClient()

async function main() {
  console.log('--- Seeding Sultan Showroom Database ---')
  await seedDatabase(prisma)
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
