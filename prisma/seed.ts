import { PrismaClient } from '@prisma/client'
import { seedDatabase } from '../src/lib/seedDatabase'

const prisma = new PrismaClient()

async function main() {
  console.log('--- Seeding Royal Taj Electronic Database ---')
  await seedDatabase(prisma)
  console.log('========================================================')
  console.log('🎉 ROYAL TAJ ELECTRONIC DATABASE SEEDED SUCCESSFULLY!')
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
