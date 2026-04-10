const fs = require('fs');

let code = fs.readFileSync('childBotEngine.js', 'utf8');

// 1. Module export wrap: Replace line 8-10 with the function signature
code = code.replace(
/const prisma = new PrismaClient\(\);\r?\nconst bot = new Telegraf\(process\.env\.BOT_TOKEN\);\r?\nconst ADMIN_ID = process\.env\.ADMIN_ID;/g, 
`module.exports = function startChildBot(botConfig, prisma) {
    const bot = new Telegraf(botConfig.token);
    const ADMIN_ID = botConfig.ownerId.toString();
    const botId = botConfig.id;
`
);

// Add the closing of function at the end of the file
code += '\n\n    bot.launch().catch(console.error);\n    return bot;\n}\n';

// 2. getSettings: make it synchronous or async resolving to botConfig
code = code.replace(/async function getSettings\(\) \{[\s\S]*?return await prisma.settings.upsert\(\{[\s\S]*?\}\);\r?\n\}/g,
`async function getSettings() {
    return botConfig;
}`);

// 3. User ops -> ClientUser ops 
// prisma.user.findUnique({ where: { telegramId: BigInt(ctx.from.id) } }) -> prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } })
code = code.replace(/prisma\.user\.findUnique\(\{ where: \{ telegramId: BigInt\(ctx\.from\.id\) \} \}\)/g, 'prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } })');
code = code.replace(/prisma\.user\.update\(\{[\s\S]*?where: \{ telegramId: BigInt\(ctx\.from\.id\) \},/g, 
`prisma.clientUser.updateMany({
    where: { botId, telegramId: BigInt(ctx.from.id) },`);

code = code.replace(/prisma\.user\.upsert\(\{[\s\S]*?where: \{ telegramId \},[\s\S]*?update: \{([\s\S]*?)\},[\s\S]*?create: \{([\s\S]*?)\}[\s\S]*?\}\);/g,
`// Upsert -> Find and Update/Create for ClientUser
        let userAcc = await prisma.clientUser.findFirst({ where: { botId, telegramId }});
        if (userAcc) {
            await prisma.clientUser.updateMany({ where: { botId, telegramId }, data: {$1} });
        } else {
            await prisma.clientUser.create({ data: { botId, ...{$2} } });
        }
`);

code = code.replace(/prisma\.user\.findMany\(/g, 'prisma.clientUser.findMany({ where: { botId }, ');
code = code.replace(/prisma\.user\.count\(/g, 'prisma.clientUser.count({ where: { botId }, ');

// 4. Order ops
code = code.replace(/prisma\.order\.create\(\{[\s\S]*?data: \{[\s\S]*?userId: user\.id,([^\}]+)\} \}\);/g, 
`prisma.order.create({ data: { botId, clientId: user.id,$1 } });`);

code = code.replace(/prisma\.order\.findMany\(\{[\s\S]*?where: \{ userId: user\.id \}(.*?)\} \)/g, 
`prisma.order.findMany({ where: { botId, clientId: user.id }$1 })`);

// 5. Payment ops
code = code.replace(/prisma\.payment\.aggregate\(\{[\s\S]*?_sum: \{ amount: true \},[\s\S]*?where: \{ userId: user\.id, status: 'Approved' \}[\s\S]*?\}\);/g, 
`prisma.clientPayment.aggregate({
    _sum: { amount: true },
    where: { botId, clientId: user.id, status: 'Approved' }
});`);

code = code.replace(/prisma\.payment\.create\(\{[\s\S]*?data: \{[\s\S]*?userId: user\.id,([^\}]+)\} \}\);/g, 
`prisma.clientPayment.create({ data: { botId, clientId: user.id,$1 } });`);

// Admin approval in deposit wizard
code = code.replace(/approve_\$\{pendingPayment\.id\}/g, `approve_payment_\${pendingPayment.id}`);
code = code.replace(/reject_\$\{pendingPayment\.id\}/g, `reject_payment_\${pendingPayment.id}`);

fs.writeFileSync('childBotEngine.js', code);
console.log('childBotEngine.js has been successfully refactored');
