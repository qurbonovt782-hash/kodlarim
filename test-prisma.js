const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    try {
        const id = BigInt("8770345323");
        await prisma.user.upsert({
            where: { telegramId: id },
            update: { firstName: "Test" },
            create: { telegramId: id, firstName: "Test" }
        });
        console.log("Upsert success");
    } catch (e) {
        console.error(e);
    }
}
main();
