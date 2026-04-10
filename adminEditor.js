const fs = require('fs');
let code = fs.readFileSync('childBotEngine.js', 'utf8');

code = code.replace(
/async function getSettings\(\) \{\r?\n    return botConfig;\r?\n\}/g,
"async function getSettings() {\n    return await prisma.bot.findUnique({ where: { id: botId } });\n}"
);

code = code.replace(
/function yozishmaMenu\(\) \{\r?\n    return Markup\.keyboard\(\[\r?\n        \['🚀 Buyurtma berish', '📜 Bot Qoidalari'\],\r?\n        \['💰 Hisobim', '💳 Hisob to\\'ldirish'\],\r?\n        \['🛒 Buyurtmalarim', '👨‍💻 Qo\\'llab-quvvatlash'\]\r?\n    \]\)\.resize\(\);\r?\n\}/g,
"function yozishmaMenu(ctx) {\n    const isOwner = ctx && ctx.from && (ctx.from.id.toString() === ADMIN_ID);\n    const keys = [\n        ['🚀 Buyurtma berish', '📜 Bot Qoidalari'],\n        ['💰 Hisobim', '💳 Hisob to\\'ldirish'],\n        ['🛒 Buyurtmalarim', '👨‍💻 Qo\\'llab-quvvatlash']\n    ];\n    if (isOwner) keys.push(['⚙️ Boshqaruv']);\n    return Markup.keyboard(keys).resize();\n}"
);

// Admin Wizards
const adminScenes = `
const setCardWizard = new Scenes.WizardScene('set_card_wizard',
    (ctx) => { ctx.reply("💳 <b>Yangi karta raqamingiz va Ism-sharifingizni kiriting:</b>\\n\\n(Misol: <code>8600000000000000 G'anisher Aliyev</code>)\\n\\nBekor qilish uchun /cancel", {parse_mode: 'HTML'}); return ctx.wizard.next(); },
    async (ctx) => {
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi.", yozishmaMenu(ctx)); return ctx.scene.leave(); }
        await prisma.bot.update({ where: { id: botId }, data: { paymentCard: ctx.message.text } });
        ctx.reply("✅ <b>Muvaffaqiyatli saqlandi!</b>", {parse_mode: 'HTML', ...yozishmaMenu(ctx)});
        return ctx.scene.leave();
    }
);
const setMarkupWizard = new Scenes.WizardScene('set_markup_wizard',
    (ctx) => { ctx.reply("📈 <b>Xizmatlarga qo'shiladigan ustama foizini yozing:</b>\\n\\nFaqat raqam. Misol 20 yozsangiz, barcha narxlarga o'z-o'zidan foyda sifatida 20% qo'shilib klientlarga ko'rinadi.\\n\\nBekor qilish uchun /cancel", {parse_mode:'HTML'}); return ctx.wizard.next(); },
    async (ctx) => {
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi.", yozishmaMenu(ctx)); return ctx.scene.leave(); }
        const p = parseFloat(ctx.message.text);
        if(isNaN(p)) return ctx.reply("Faqat raqam kiriting!");
        await prisma.bot.update({ where: { id: botId }, data: { markupPercent: p } });
        ctx.reply("✅ <b>Muvaffaqiyatli saqlandi!</b>", {parse_mode: 'HTML', ...yozishmaMenu(ctx)});
        return ctx.scene.leave();
    }
);
const setApiWizard = new Scenes.WizardScene('set_api_wizard',
    (ctx) => { ctx.reply("🌐 <b>Yangi SMM Provider API URL ni yuboring:</b>\\n\\n(Misol: <code>https://universaluz.uz/api/v2</code>)\\n\\nBekor qilish uchun /cancel", {parse_mode:'HTML'}); return ctx.wizard.next(); },
    async (ctx) => {
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi.", yozishmaMenu(ctx)); return ctx.scene.leave(); }
        ctx.wizard.state.apiUrl = ctx.message.text;
        ctx.reply("Yaxshi, endi o'sha saytdagi yangi API Key (Kalit) ni yuboring:");
        return ctx.wizard.next();
    },
    async (ctx) => {
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi.", yozishmaMenu(ctx)); return ctx.scene.leave(); }
        await prisma.bot.update({ where: { id: botId }, data: { smmApiUrl: ctx.wizard.state.apiUrl, smmApiKey: ctx.message.text } });
        ctx.reply("✅ <b>Muvaffaqiyatli saqlandi!</b>", {parse_mode: 'HTML', ...yozishmaMenu(ctx)});
        return ctx.scene.leave();
    }
);
const setChannelWizard = new Scenes.WizardScene('set_channel_wizard',
    (ctx) => { ctx.reply("📣 <b>Majburiy ulanish uchun kanal linkingizni yuboring:</b>\\nDiqqat: Kanal ochiq (public) bo'lishi va bot kanalda admin qilingan bo'lishi shart!\\n(Misol: <code>@mening_kanalim</code>)\\n\\nO'chirish uchun: <code>0</code> yozing.\\nBekor qilish: /cancel", {parse_mode:'HTML'}); return ctx.wizard.next(); },
    async (ctx) => {
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi.", yozishmaMenu(ctx)); return ctx.scene.leave(); }
        let ch = ctx.message.text === '0' ? "" : ctx.message.text;
        await prisma.bot.update({ where: { id: botId }, data: { mandatoryChannel: ch } });
        ctx.reply("✅ <b>Muvaffaqiyatli saqlandi!</b>", {parse_mode: 'HTML', ...yozishmaMenu(ctx)});
        return ctx.scene.leave();
    }
);\n`;

code = code.replace(
    /const stage = new Scenes\.Stage\(\[orderWizard, depositWizard\]\);/g,
    adminScenes + "const stage = new Scenes.Stage([orderWizard, depositWizard, setCardWizard, setMarkupWizard, setApiWizard, setChannelWizard]);"
);

// Add bot.hears for admin panel
const adminHears = "\nbot.hears('⚙️ Boshqaruv', async (ctx) => {\n" +
"    if (ctx.from.id.toString() !== ADMIN_ID) return;\n" +
"    const settings = await getSettings();\n" +
"    const text = '⚙️ <b>Boshqaruv Paneliga Xush Kelibsiz!</b>\\n\\n' +\n" +
"                 'Joriy holat:\\n\\n' +\n" +
"                 '💳 Karta: <code>' + (settings.paymentCard || 'O\\'rnatilmagan') + '</code>\\n'+\n" +
"                 '📈 Foiz: ' + settings.markupPercent + ' %\\n'+\n" +
"                 '📣 Obuna kanali: ' + (settings.mandatoryChannel || 'O\\'rnatilmagan') + '\\n'+\n" +
"                 '🌐 API URL: ' + settings.smmApiUrl + '\\n\\n'+\n" +
"                 'O\\'zgartirish kiritish tugmalari:';\n" +
"    await ctx.reply(text, {\n" +
"        parse_mode: 'HTML',\n" +
"        ...Markup.inlineKeyboard([\n" +
"            [Markup.button.callback('💳 Karta O\\'zgartirish', 'set_card'), Markup.button.callback('📈 Foizni O\\'zgartirish', 'set_markup')],\n" +
"            [Markup.button.callback('🔌 API Kalit O\\'zgartirish', 'set_api'), Markup.button.callback('📣 Majburiy Kanal', 'set_channel')]\n" +
"        ])\n" +
"    });\n" +
"});\n" +
"bot.action('set_card', (ctx) => { if(ctx.from.id.toString()!==ADMIN_ID)return; ctx.scene.enter('set_card_wizard'); });\n" +
"bot.action('set_markup', (ctx) => { if(ctx.from.id.toString()!==ADMIN_ID)return; ctx.scene.enter('set_markup_wizard'); });\n" +
"bot.action('set_api', (ctx) => { if(ctx.from.id.toString()!==ADMIN_ID)return; ctx.scene.enter('set_api_wizard'); });\n" +
"bot.action('set_channel', (ctx) => { if(ctx.from.id.toString()!==ADMIN_ID)return; ctx.scene.enter('set_channel_wizard'); });\n";

code = code.replace(/bot\.use\(async \(ctx, next\) => \{/g, adminHears + '\nbot.use(async (ctx, next) => {');

code = code.replace(/prisma\.payment\.create/g, "prisma.clientPayment.create");
code = code.replace(/userId: user\.id/g, "botId: botId, clientId: user.id");
code = code.replace(/yozishmaMenu\(\)/g, "yozishmaMenu(ctx)");

fs.writeFileSync('childBotEngine.js', code);
console.log('childBotEngine.js applied via literal concats!');
