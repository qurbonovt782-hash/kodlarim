require('dotenv').config();
const { Telegraf, session, Scenes, Markup } = require('telegraf');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const cron = require('node-cron');
const startChildBot = require('./childBotEngine');

const MAIN_BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_ID;
const bot = new Telegraf(MAIN_BOT_TOKEN);

// Global store for active sub-bots
const activeBots = new Map();

async function initActiveBots() {
    console.log("Loading active child bots...");
    const bots = await prisma.bot.findMany({ where: { status: 'active' }, include: { owner: true }});
    for (const b of bots) {
        try {
            const childBot = startChildBot(b, prisma);
            activeBots.set(b.id, childBot);
            console.log(`Bot ${b.id} started.`);
        } catch(e) {
            console.error(`Failed to start bot ${b.id}`, e);
        }
    }
}

// Cronjob for Daily Fee (Run at midnight)
cron.schedule('0 0 * * *', async () => {
    console.log("Running daily fee deduction...");
    const bots = await prisma.bot.findMany({ where: { status: 'active' }, include: { owner: true }});
    for (const b of bots) {
        const owner = b.owner;
        if (owner.balance >= 1000) {
            await prisma.user.update({
                where: { id: owner.id },
                data: { balance: { decrement: 1000 } }
            });
            await prisma.bot.update({
                where: { id: b.id },
                data: { lastBilledAt: new Date() }
            });
            bot.telegram.sendMessage(owner.telegramId.toString(), `🤖 Botingiz (ID: ${b.id}) uchun kunlik 1000 so'm ijara yechildi.`).catch(()=>{});
        } else {
            await prisma.bot.update({ where: { id: b.id }, data: { status: 'inactive' }});
            bot.telegram.sendMessage(owner.telegramId.toString(), `⚠️ Diqqat! Botingiz (ID: ${b.id}) ijarasi uchun balansingizda mablag' yetmadi (1000 so'm kerak) va bot to'xtatildi. Iltimos hisobni to'ldirib, botingizni faollashtiring.`).catch(()=>{});
            const runningBot = activeBots.get(b.id);
            if (runningBot) {
                runningBot.stop();
                activeBots.delete(b.id);
            }
        }
    }
});

// -- MENUS AND SCENES --
function mainKeyboard(isAdmin = false) {
    const keys = [
        ['🤖 Mening botlarim', '➕ Yangi bot yaratish'],
        ['💰 Hisobim', '💳 Hisob to\'ldirish'],
        ['👨‍💻 Admin bilan aloqa']
    ];
    if (isAdmin) keys.push(['👑 Admin Panel']);
    return Markup.keyboard(keys).resize();
}

// Scene to create bot
const createBotWizard = new Scenes.WizardScene(
    'create_bot_wizard',
    async (ctx) => {
        const user = await prisma.user.findUnique({ where: { telegramId: BigInt(ctx.from.id) }});
        if (user.balance < 1000) {
            ctx.reply("❌ Yangi bot yaratish uchun hisobingizda kamida 1000 so'm bo'lishi kerak. Iltimos oldin hisobni to'ldiring.");
            return ctx.scene.leave();
        }
        ctx.reply("🛠 <b>Bot yaratish - 1-Qadam</b>\n\n1. @BotFather ga kiring va <code>/newbot</code> orqali yangi bot yarating.\n2. Yaratilgan botning <b>API TOKEN</b> ining nusxasini oling.\n3. Shu yerga bot tokenini yuboring:\n\n<i>Bekor qilish uchun /cancel so'zini yuboring.</i>", { parse_mode: 'HTML' });
        return ctx.wizard.next();
    },
    async (ctx) => {
        const isAdmin = String(ctx.from.id) === String(ADMIN_ID);
        if(!ctx.message.text) return;
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi", mainKeyboard(isAdmin)); return ctx.scene.leave(); }
        
        ctx.wizard.state.token = ctx.message.text;
        
        if(ctx.wizard.state.token.length < 30 || !ctx.wizard.state.token.includes(':')) {
            return ctx.reply("Token noto'g'ri ko'rinishda. @BotFather dan aniq nusxalab olib qaytadan kiriting:");
        }
        
        ctx.reply("🌐 <b>2-Qadam: API Provayder manzili</b>\n\nQaysi SMM panel orqali xizmatlarni sotasiz?\n(Masalan: <code>https://universaluz.uz/api/v2</code> yoki boshqasi)\n\n<i>Agar Universaluz.uz ni ulamoqchi bo'lsangiz pasdagi tugmani bosing:</i>", {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([[Markup.button.callback("UniversalUz API", "skip_api")]])
        });
        return ctx.wizard.next();
    },
    async (ctx) => {
        const isAdmin = String(ctx.from.id) === String(ADMIN_ID);
        let apiUrl = "https://universaluz.uz/api/v2";
        if (ctx.callbackQuery && ctx.callbackQuery.data === "skip_api") {
           await ctx.answerCbQuery();
           await ctx.editMessageText("UniversalUz API manzili tanlandi.");
        } else if (ctx.message && ctx.message.text) {
           if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi", mainKeyboard(isAdmin)); return ctx.scene.leave(); }
           apiUrl = ctx.message.text;
        } else {
            return ctx.reply("Iltimos, manzil yozing yoxud tugmani bosing.");
        }
        ctx.wizard.state.apiUrl = apiUrl;
        
        ctx.reply("🔑 <b>3-Qadam (Oxirgi): API Kalit</b>\n\nTanlangan SMM panelidan ro'yxatdan o'tib, profil sozlamalaridan API Kalitini (Key) nusxalab oling va shu yerga yuboring:");
        return ctx.wizard.next();
    },
    async (ctx) => {
        const isAdmin = String(ctx.from.id) === String(ADMIN_ID);
        if(!ctx.message.text) return;
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi", mainKeyboard(isAdmin)); return ctx.scene.leave(); }
        
        const apiKey = ctx.message.text;
        
        try {
            const user = await prisma.user.findUnique({ where: { telegramId: BigInt(ctx.from.id) } });
            
            await prisma.user.update({ where: { id: user.id }, data: { balance: { decrement: 1000 } }});
            
            const newBot = await prisma.bot.create({
                data: {
                    ownerId: user.id,
                    token: ctx.wizard.state.token,
                    smmApiUrl: ctx.wizard.state.apiUrl,
                smmApiKey: apiKey,
                status: 'active'
            },
            include: { owner: true }
        });
            
            try {
                const childBot = startChildBot(newBot, prisma);
                activeBots.set(newBot.id, childBot);
                ctx.reply(`🎉 <b>Tabriklaymiz! Botingiz muvaffaqiyatli ishga tushirildi.</b>\n\nHozir botga kirib tekshirib ko'rishingiz mumkin. Sizdan 1 kunlik ijara to'lovi (1000 so'm) yechib olindi.\n\nBotingiz ID: <code>${newBot.id}</code>\nUlangan API: ${newBot.smmApiUrl}`, { parse_mode: 'HTML', ...mainKeyboard(isAdmin) });
            } catch(botStartError) {
                console.error(botStartError);
                await prisma.bot.update({ where: {id: newBot.id}, data: {status: 'error'} });
                ctx.reply("⚠️ Bot bazaga yozildi, lekin qandaydir sababga ko'ra ishga tushmadi. Token to'gri ekanligini tekshiring.");
            }
            
        } catch(e) {
            console.error(e);
            ctx.reply("❌ Kechirasiz xatolik yuz berdi. Balki bu token allaqachon botda yaratilgan yoxud u band bo'lishi mumkin.");
        }
        return ctx.scene.leave();
    }
);

const stage = new Scenes.Stage([createBotWizard]);
bot.use(session());
bot.use(stage.middleware());

bot.start(async (ctx) => {
    try {
        const isAdmin = String(ctx.from.id) === String(ADMIN_ID);
        await prisma.user.upsert({
            where: { telegramId: BigInt(ctx.from.id) },
            update: { firstName: ctx.from.first_name || "Mijoz" },
            create: { telegramId: BigInt(ctx.from.id), firstName: ctx.from.first_name || "Mijoz", isAdmin: isAdmin }
        });
        await ctx.reply(`👋 Assalomu alaykum! <b>SMM Bot Creator</b> platformasiga xush kelibsiz.\n\nBu yerda siz o'zingizning shaxsiy SMM botingizni yaratib, tarmoqlar (Telegram, Instagram, TikTok) orqali daromad qilishingiz mumkin!\n\n💸 <b>Bot ijara narxi:</b> Kunlik 1000 so'm xolos.`, {
            parse_mode: 'HTML',
            ...mainKeyboard(isAdmin)
        });
    } catch(err) {
        console.error("Start command error:", err);
    }
});

bot.hears('💰 Hisobim', async (ctx) => {
    const user = await prisma.user.findUnique({ where: { telegramId: BigInt(ctx.from.id) }});
    if(!user) return;
    ctx.reply(`💳 <b>Sizning ID raqamingiz:</b> <code>${ctx.from.id}</code>\n<b>Sizning balansingiz:</b> ${user.balance} so'm.\n\nUshbu balans faqatgina siz yaratgan SMM botlaringizning kunlik ijara to'lovini qoplash uchun ishlatiladi.`, { parse_mode: 'HTML' });
});

bot.hears('💳 Hisob to\'ldirish', async (ctx) => {
    ctx.reply(`💳 <b>Hisob to'ldirish</b>\n\nQuyidagi karta raqamiga yoki raqamga kerakli summani o'tkazing:\n\n💳 <code>8600000000000000</code>\n👤 (Ism Familiya)\n📞 +998901234567\n\nTo'lovni amalga oshirgach, tasdiqlash uchun <b>to'lov chekini (skrinshotni) qilib to'g'ridan to'g'ri shu botga yuboring!</b>\n\nO'zingizning shaxsiy ID raqamingiz: <code>${ctx.from.id}</code>\n<i>(Chek yuborayotganda hech qanday maxsus menyuga kirish shart emas, shunchaki rasmni botga tashlang)</i>`, { parse_mode: 'HTML' });
});

bot.on('photo', async (ctx) => {
    if (String(ctx.from.id) === String(ADMIN_ID)) return; // Admin o'zi rasm tashlasa ignor qilinadi
    
    const photoArray = ctx.message.photo;
    const bestPhoto = photoArray[photoArray.length - 1].file_id;
    
    const captionText = `🧾 <b>YANGI TO'LOV CHEKI!</b>\n\n👤 <b>Kimdan:</b> <a href="tg://user?id=${ctx.from.id}">${ctx.from.first_name || 'Ismsiz'}</a>\n🆔 <b>Foydalanuvchi ID:</b> <code>${ctx.from.id}</code>\n\n👇 <i>Tasdiqlash uchun tugmaga bosing yoki quyidagi buyruqdan nusxa oling:</i>\n\n<code>/addbalance ${ctx.from.id} 10000</code>`;
    
    try {
        await ctx.telegram.sendPhoto(ADMIN_ID, bestPhoto, {
            caption: captionText,
            parse_mode: 'HTML'
        });
        ctx.reply("✅ <b>Yaxshi!</b> To'lov cheki adminga yetkazildi. U tez orada tekshiriladi va hisobingiz to'ldiriladi.", { parse_mode: 'HTML' });
    } catch(e) {
        console.error("Failed to forward photo to admin", e);
        ctx.reply("⚠️ Adminga xat yetkazishda xatolik ro'y berdi. Iltimos shaxsan yozing.");
    }
});

bot.hears('👨‍💻 Admin bilan aloqa', async (ctx) => {
    ctx.reply(`Savollar yoki to'lov bo'yicha admin: @AdminUser`);
});

bot.hears('👑 Admin Panel', (ctx) => {
    if (String(ctx.from.id) !== String(ADMIN_ID)) return;
    ctx.reply(`👑 <b>Admin Paneli</b>\n\nFoydalanuvchiga pul qo'shish uchun quidagi buyruqdan foydalaning:\n\n<code>/addbalance foydalanuvchi_ID summa</code>\n\nMisol uchun: <code>/addbalance 123456789 50000</code>`, { parse_mode: 'HTML'});
});

bot.command('addbalance', async (ctx) => {
    if (String(ctx.from.id) !== String(ADMIN_ID)) return;
    const parts = ctx.message.text.split(' ');
    if (parts.length < 3) return ctx.reply("Format: /addbalance <telegramId> <summa>");
    const targetId = parts[1];
    const amount = Number(parts[2]);
    try {
        const targetUser = await prisma.user.findUnique({ where: { telegramId: BigInt(targetId) }});
        if (!targetUser) return ctx.reply("Bunday foydalanuvchi bazada topilmadi.");
        await prisma.user.update({
            where: { telegramId: BigInt(targetId) },
            data: { balance: { increment: amount } }
        });
        ctx.reply(`✅ Foydalanuvchi ${targetId} balansiga ${amount} so'm qo'shildi!\nYangi balansi: ${targetUser.balance + amount} so'm`);
        bot.telegram.sendMessage(targetId.toString(), `💰 Tabriklaymiz, sizning hisobingizga admin tomonidan ${amount} so'm qo'shildi!`).catch(()=>{});
    } catch(e) {
        ctx.reply("Xatolik ro'y berdi.");
    }
});

bot.hears('➕ Yangi bot yaratish', (ctx) => ctx.scene.enter('create_bot_wizard'));

bot.hears('🤖 Mening botlarim', async (ctx) => {
    const user = await prisma.user.findUnique({ where: { telegramId: BigInt(ctx.from.id) }, include: { bots: true } });
    if (!user || user.bots.length === 0) {
        return ctx.reply("Sizda hali botlar yo'q.");
    }
    
    let text = "<b>Sizning botlaringiz:</b>\n\n";
    for(const b of user.bots) {
        text += `🆔 <b>ID:</b> ${b.id}\n📊 <b>Status:</b> ${b.status === 'active' ? 'Faol ✅' : "To'xtatilgan ❌"}\n🌐 <b>API URL:</b> ${b.smmApiUrl}\n💰 <b>Ustama:</b> ${b.markupPercent}%\n\n`;
    }
    ctx.reply(text, { parse_mode: 'HTML' });
});

bot.launch().then(async () => {
    console.log("Main Bot started!");
    await initActiveBots();
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
