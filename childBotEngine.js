require('dotenv').config();
const { Telegraf, session, Scenes, Markup } = require('telegraf');
const { PrismaClient } = require('@prisma/client');
const axios = require('axios');

// Initialize Prisma
// Initialize Prisma
module.exports = function startChildBot(botConfig, prisma) {
    const bot = new Telegraf(botConfig.token);
    const ADMIN_ID = botConfig.owner && botConfig.owner.telegramId ? botConfig.owner.telegramId.toString() : "";
    const botId = botConfig.id;


// English-Uzbek lug'at
const lugat = {
    "followers": "Obunachilar",
    "follower": "Obunachi",
    "likes": "Layklar",
    "like": "Layk",
    "views": "Ko'rishlar",
    "view": "Ko'rish",
    "members": "Azolar",
    "member": "Azo",
    "comments": "Izohlar",
    "comment": "Izoh",
    "shares": "Ulashishlar",
    "share": "Ulashish",
    "reactions": "Reaksiyalar",
    "reaction": "Reaksiya",
    "subscribers": "Obunachilar",
    "subscriber": "Obunachi",
    "guaranteed": "Kafolatli",
    "guarantee": "Kafolat",
    "non-drop": "Tushmaydigan",
    "non drop": "Tushmaydigan",
    "no drop": "Tushmaydi",
    "drop": "Tushishi mumkin",
    "refill": "Kafolat bilan (Tiklanadi)",
    "fast": "Tez",
    "slow": "Sekin",
    "cheap": "Arzon narx",
    "real": "Haqiqiy",
    "active": "Aktiv",
    "bots": "Bot",
    "bot": "Bot",
    "auto": "Avtomatik",
    "custom": "Maxsus",
    "targeted": "Maqsadli",
    "worldwide": "Jahon",
    "mix": "Aralash",
    "country": "Davlat",
    "premium": "Sifatli",
    "hq": "Yuqori Sifat",
    "lq": "Past Sifat",
    "day": "Kun",
    "days": "Kun",
    "hour": "Soat",
    "hours": "Soat",
    "month": "Oy",
    "months": "Oy",
    "year": "Yil",
    "impression": "Taassurot",
    "impressions": "Taassurotlar",
    "saves": "Saqlashlar",
    "story": "Hikoya (Story)",
    "live": "Jonli efir",
    "stream": "Jonli",
    "poll": "So'rovnoma",
    "votes": "Ovozlar"
};

function tarjimaQilish(text) {
    if (!text) return text;
    let val = text.toString();
    for (const [en, uz] of Object.entries(lugat)) {
        const reg = new RegExp(`\\b${en}\\b`, 'gi');
        val = val.replace(reg, uz);
    }
    // Qo'shimcha belgilarni tozalash (agar API da $ belgisi kelsa olib tashlash)
    val = val.replace(/\$/g, '');
    return val;
}

function getPlatform(catName) {
    if (!catName) return "Boshqa xizmatlar ⚪️";
    const lower = catName.toLowerCase();
    
    if (lower.includes("start")) return "Start 🏁";
    if (lower.includes("premium") || lower.includes("vip")) return "Premium 💎";
    if (lower.includes("bepul") || lower.includes("tekin") || lower.includes("free")) return "Bepul xizmat 🎁";
    
    if (lower.includes("instagram") || lower.includes("ig ")) return "Instagram 🟣";
    if (lower.includes("telegram") || lower.includes("tg ")) return "Telegram 🔵";
    if (lower.includes("tiktok") || lower.includes("tik tok")) return "TikTok 🎵";
    if (lower.includes("youtube") || lower.includes("yt ") || lower.includes("you tube")) return "YouTube 🔴";
    if (lower.includes("facebook") || lower.includes("fb ")) return "Facebook 🌐";
    if (lower.includes("twitter") || lower.includes(" x ")) return "Twitter (X) ❌";
    if (lower.includes("vkontakte") || lower.includes("vk ")) return "VKontakte 🟦";
    if (lower.includes("spotify")) return "Spotify 🟢";
    if (lower.includes("discord")) return "Discord 🎮";
    if (lower.includes("twitch")) return "Twitch 🟣";
    if (lower.includes("likee")) return "Likee 🧡";
    if (lower.includes("thread")) return "Threads 🕸";
    return "Boshqa xizmatlar ⚪️";
}

// Cache for services 
let cache = {
    services: [],
    categories: [],
    lastFetch: 0
};

// Helper to get or create Settings
async function getSettings() {
    return await prisma.bot.findUnique({ where: { id: botId } });
}

// Fetch cached services
async function fetchServices(settings) {
    if (Date.now() - cache.lastFetch < 300000 && cache.services.length > 0) return cache.services;
    const res = await axios.post(settings.smmApiUrl, { key: settings.smmApiKey, action: 'services' });
    if (Array.isArray(res.data)) {
        cache.services = res.data;
        const mappedRawCategories = [...new Set(res.data.map(s => s.category).filter(Boolean))];
        cache.categories = mappedRawCategories;
        cache.lastFetch = Date.now();
        return cache.services;
    }
    return [];
}

async function checkAdmin(ctx) {
    if (!ctx.from) return false;
    if (ctx.from.id.toString() === ADMIN_ID) return true;
    try {
        const user = await prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } });
        return user ? user.isAdmin : false;
    } catch(e) {}
    return false;
}

function yozishmaMenu(ctx) {
    const isOwner = ctx && ctx.from && (ctx.from.id.toString() === ADMIN_ID);
    const keys = [
        ['🚀 Buyurtma berish', '📜 Bot Qoidalari'],
        ['💰 Hisobim', '💳 Hisob to\'ldirish'],
        ['🛒 Buyurtmalarim', '👨‍💻 Qo\'llab-quvvatlash']
    ];
    if (isOwner) keys.push(['⚙️ Boshqaruv']);
    return Markup.keyboard(keys).resize();
}

// Scene for Order
const orderWizard = new Scenes.WizardScene(
    'order-wizard',
    async (ctx) => {
        if (!ctx.scene.state.serviceId) {
            await ctx.reply("Iltimos oldin xizmatni menyudan bosing!");
            return ctx.scene.leave();
        }
        ctx.wizard.state.serviceId = ctx.scene.state.serviceId;
        ctx.wizard.state.serviceName = ctx.scene.state.serviceName;
        ctx.wizard.state.basePrice = ctx.scene.state.basePrice;
        ctx.wizard.state.min = ctx.scene.state.min;
        ctx.wizard.state.max = ctx.scene.state.max;
        
        const infoText = `📊 <b>Xizmat haqida batafsil:</b>\n\n` + 
                         `📌 <b>Nomi:</b> ${tarjimaQilish(ctx.wizard.state.serviceName)}\n` + 
                         `💵 <b>1000 ta uchun narx:</b> ${ctx.wizard.state.basePrice.toLocaleString('uz-UZ', {maximumFractionDigits:0})} so'm\n` +
                         `📉 <b>Miqdor chegarasi:</b> ${ctx.wizard.state.min} tadan - ${ctx.wizard.state.max} tagacha\n\n` +
                         `⏱ <b>Taxminiy bajarilish vaqti:</b> Odatda min 1 - maks 24 soat ichida to'liq bo'ladi.\n\n` +
                         `⚠️ <i>DIQQAT: Agar yuborayotgan profil, kanal yoki guruhingiz yopiq (PRIVATE) holatda bo'lsa yoki havola xato kiritilsa buyurtma bekor qilinib pulingiz kuyishi mumkin.</i>\n\n` + 
                         `<i>Davom etishga tayyormisiz? 👇</i>`;
        
        await ctx.reply(infoText, {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([
                [Markup.button.callback("✅ Davom etish", "btn_continue")],
                [Markup.button.callback("◀️ Orqaga", "btn_cancel")]
            ])
        });
        return ctx.wizard.next();
    },
    async (ctx) => {
        if (ctx.callbackQuery) {
            if (ctx.callbackQuery.data === "btn_cancel") {
                try { await ctx.answerCbQuery("❌ Bekor qilindi."); await ctx.deleteMessage(); } catch(e){}
                await ctx.reply("Buyurtma bekor qilindi.", yozishmaMenu(ctx));
                return ctx.scene.leave();
            }
            if (ctx.callbackQuery.data === "btn_continue") {
                try { await ctx.answerCbQuery("Davom etamiz..."); await ctx.deleteMessage(); } catch(e){}
                
                await ctx.reply("🔗 <b>Havolani yuboring:</b>\n\n<i>Kerakli sahifa, kanal, guruh yoki post havolasini (Link) shu yerga tashlang.</i>", {
                    parse_mode: 'HTML',
                    ...Markup.inlineKeyboard([
                        [Markup.button.callback("❌ Bekor qilish", "btn_cancel")]
                    ])
                });
                return ctx.wizard.next();
            }
        }
        await ctx.reply("Iltimos, yuqoridagi tugmalardan birini bosing yoki bekor qiling.");
    },
    async (ctx) => {
        if (ctx.callbackQuery && ctx.callbackQuery.data === "btn_cancel") {
            try { await ctx.answerCbQuery("❌ Bekor qilindi."); await ctx.deleteMessage(); } catch(e){}
            await ctx.reply("Buyurtma bekor qilindi.", yozishmaMenu(ctx));
            return ctx.scene.leave();
        }
        
        if (!ctx.message || !ctx.message.text) return;
        if (ctx.message.text === '/cancel' || ctx.message.text === 'Bekor qilish') {
            await ctx.reply("Bekor qilindi.", yozishmaMenu(ctx));
            return ctx.scene.leave();
        }
        
        ctx.wizard.state.link = ctx.message.text;
        
        await ctx.reply(`📊 <b>Soni (Miqdori) ni kiriting:</b>\n\n<i>Faqat raqamlardan iborat miqdorni yozing: (Masalan 1000)</i>\nEng kamida: ${ctx.wizard.state.min} ta\nEng ko'pi bilan: ${ctx.wizard.state.max} ta`, {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([
                [Markup.button.callback("❌ Bekor qilish", "btn_cancel")]
            ])
        });
        return ctx.wizard.next();
    },
    async (ctx) => {
        if (ctx.callbackQuery && ctx.callbackQuery.data === "btn_cancel") {
            try { await ctx.answerCbQuery("❌ Bekor qilindi."); await ctx.deleteMessage(); } catch(e){}
            await ctx.reply("Buyurtma bekor qilindi.", yozishmaMenu(ctx));
            return ctx.scene.leave();
        }
        
        if (!ctx.message || !ctx.message.text) return;
        if (ctx.message.text === '/cancel' || ctx.message.text === 'Bekor qilish') {
            await ctx.reply("Bekor qilindi.", yozishmaMenu(ctx));
            return ctx.scene.leave();
        }
        
        const quantity = parseInt(ctx.message.text);
        if (isNaN(quantity) || quantity <= 0) {
            return ctx.reply("Iltimos, faqat raqamlarda kiriting!");
        }
        if (quantity < ctx.wizard.state.min || quantity > ctx.wizard.state.max) {
            return ctx.reply(`Miqdor noto'g'ri! Eng kamida: ${ctx.wizard.state.min}, va eng ko'pi bilan: ${ctx.wizard.state.max} miqdorida buyurtma jo'nata olasiz.`);
        }
        
        ctx.wizard.state.quantity = quantity;
        const finalPriceUZS = (ctx.wizard.state.basePrice / 1000) * quantity;
        ctx.wizard.state.finalPriceUZS = finalPriceUZS;
        
        const invoice = `📋 <b>Buyurtmani tasdiqlash:</b>\n\n` +
                        `📌 <b>Xizmat:</b> ${tarjimaQilish(ctx.wizard.state.serviceName)}\n` +
                        `🔗 <b>Havola:</b> ${ctx.wizard.state.link}\n` +
                        `📦 <b>Miqdori (Soni):</b> ${quantity.toLocaleString('uz-UZ')} ta\n` +
                        `💸 <b>Hisoblanadigan summa:</b> ${finalPriceUZS.toLocaleString('uz-UZ', {maximumFractionDigits:0})} so'm\n\n` +
                        `<i>Barcha ma'lumotlar to'g'ri bo'lsa, "✅ Tasdiqlash" tugmasini bosing:</i>`;
                        
        await ctx.reply(invoice, {
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            ...Markup.inlineKeyboard([
                [Markup.button.callback("✅ Tasdiqlash", "btn_confirm"), Markup.button.callback("❌ Orqaga", "btn_cancel")]
            ])
        });
        return ctx.wizard.next();
    },
    async (ctx) => {
        if (ctx.callbackQuery) {
            if (ctx.callbackQuery.data === "btn_cancel") {
                try { await ctx.answerCbQuery("❌ Bekor qilindi."); await ctx.deleteMessage(); } catch(e){}
                await ctx.reply("Buyurtma bekor qilindi.", yozishmaMenu(ctx));
                return ctx.scene.leave();
            }
            if (ctx.callbackQuery.data === "btn_confirm") {
                try { await ctx.answerCbQuery("Tasdiqlandi! Qabul qilinmoqda..."); } catch(e){}
                try { await ctx.editMessageText("🕒 Buyurtmangiz provayderga yuborilmoqda, biroz kuting...", { parse_mode: 'HTML' }); } catch(e){}
                
                try {
                    const settings = await getSettings();
                    const finalPriceUZS = ctx.wizard.state.finalPriceUZS;
                    const quantity = ctx.wizard.state.quantity;
                    
                    const user = await prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } });
                    if (!user || user.balance < finalPriceUZS) {
                        await ctx.reply(`💰 Hisobingizda mablag' yetarli emas!\n\nUshbu buyurtma narxi: ${finalPriceUZS.toLocaleString('uz-UZ', {maximumFractionDigits:0})} so'm.\nJoriy balansingiz: ${user ? user.balance.toLocaleString('uz-UZ', {maximumFractionDigits:0}) : 0} so'm`, yozishmaMenu(ctx));
                        return ctx.scene.leave();
                    }

                    // Deduct balance 
                    await prisma.clientUser.updateMany({
    where: { botId, telegramId: BigInt(ctx.from.id) },
                        data: { balance: { decrement: finalPriceUZS } }
                    });

                    // Send to SMM Provider
                    const orderRes = await axios.post(settings.smmApiUrl, {
                        key: settings.smmApiKey,
                        action: 'add',
                        service: ctx.wizard.state.serviceId,
                        link: ctx.wizard.state.link,
                        quantity: quantity
                    });

                    const smmOrderId = parseInt(orderRes.data.order) || null;

                    await prisma.order.create({
                        data: {
                            botId: botId, clientId: user.id,
                            serviceId: ctx.wizard.state.serviceId,
                            link: ctx.wizard.state.link,
                            quantity: quantity,
                            charge: finalPriceUZS,
                            smmOrderId: smmOrderId,
                            status: smmOrderId ? "In Progress" : "API Error"
                        }
                    });

                    await ctx.reply(`🎉 <b>Buyurtmangiz muvaffaqiyatli qabul qilindi!</b>\n\n💳 <b>Buyurtma narxi:</b> ${finalPriceUZS.toLocaleString('uz-UZ', {maximumFractionDigits:0})} so'm\n📌 <b>Xizmat:</b> ${tarjimaQilish(ctx.wizard.state.serviceName)}\n\n<i>Barcha buyurtmalaringiz holatini 🛒 "Buyurtmalarim" bo'limi orqali kuzatishingiz mumkin.</i>`, { parse_mode: 'HTML', ...yozishmaMenu(ctx) });

                } catch (error) {
                    console.error(error);
                    await ctx.reply("❌ Kechirasiz, tarmoqqa ulanishda yoxud SMM provayderida xato yuz berdi. Iltimos adminga murojaat qiling.", yozishmaMenu(ctx));
                }
                return ctx.scene.leave();
            }
        }
        await ctx.reply("Iltimos, tasdiqlang yoki bekor qiling.");
    }
);


const depositWizard = new Scenes.WizardScene(
    'deposit-wizard',
    async (ctx) => {
        await ctx.reply("💳 <b>Hisob to'ldirish</b>\n\nQaysi to'lov tizimi orqali hisobingizni to'ldirmoqchisiz? O'zingizga qulayini tanlang 👇", {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([
                [Markup.button.callback("🔵 Click", "dep_click"), Markup.button.callback("🟢 Payme", "dep_payme")],
                [Markup.button.callback("🟣 Uzum Bank", "dep_uzum"), Markup.button.callback("🟡 Paynet", "dep_paynet")],
                [Markup.button.callback("🔴 Anorbank", "dep_anor"), Markup.button.callback("🟠 Oson", "dep_oson")],
                [Markup.button.callback("💳 Humo / UzCard", "dep_karta")],
                [Markup.button.callback("❌ Bekor qilish", "dep_cancel")]
            ])
        });
        return ctx.wizard.next();
    },
    async (ctx) => {
        if (ctx.callbackQuery) {
            if (ctx.callbackQuery.data === "dep_cancel") {
                try { await ctx.deleteMessage(); } catch(e){}
                await ctx.reply("To'lov bekor qilindi.", yozishmaMenu(ctx));
                return ctx.scene.leave();
            }
            
            let sysName = "To'lov tizimi";
            if (ctx.callbackQuery.data === "dep_click") sysName = "Click";
            if (ctx.callbackQuery.data === "dep_payme") sysName = "Payme";
            if (ctx.callbackQuery.data === "dep_paynet") sysName = "Paynet";
            if (ctx.callbackQuery.data === "dep_uzum") sysName = "Uzum Bank";
            if (ctx.callbackQuery.data === "dep_anor") sysName = "Anorbank";
            if (ctx.callbackQuery.data === "dep_oson") sysName = "Oson";
            if (ctx.callbackQuery.data === "dep_karta") sysName = "Humo / UzCard";
            
            ctx.wizard.state.system = sysName;
            
            try { await ctx.answerCbQuery(sysName + " tanlandi"); await ctx.deleteMessage(); } catch(e){}
            
            await ctx.reply(`💸 <b>Summani kiriting</b>\n\nSiz <b>${sysName}</b> tizimini tanladingiz!\nHisobingizni qancha miqdorda to'ldirmoqchisiz? Raqamlarda yozing (Masalan: 50000):`, {
                parse_mode: 'HTML',
                ...Markup.inlineKeyboard([[Markup.button.callback("❌ Bekor qilish", "dep_cancel")]])
            });
            return ctx.wizard.next();
        }
        await ctx.reply("Iltimos, yuqoridagi to'lov tizimlaridan birini tanlang yoxud bekor qiling.");
    },
    async (ctx) => {
        if (ctx.callbackQuery && ctx.callbackQuery.data === "dep_cancel") {
            try { await ctx.deleteMessage(); } catch(e){}
            await ctx.reply("To'lov bekor qilindi.", yozishmaMenu(ctx));
            return ctx.scene.leave();
        }
        
        if (!ctx.message || !ctx.message.text) return;
        if (ctx.message.text === '/cancel' || ctx.message.text === 'Bekor qilish') {
            await ctx.reply("Bekor qilindi.", yozishmaMenu(ctx));
            return ctx.scene.leave();
        }
        
        const amount = parseInt(ctx.message.text);
        if (isNaN(amount) || amount < 1000) {
            return ctx.reply("Iltimos, eng kamida 1000 so'm kiriting (faqat raqamda):");
        }
        
        const settings = await getSettings();
        const cardNum = settings.paymentCard.split(' ')[0] || "Karta ulanmagan";
        const cardNameRaw = settings.paymentCard.substring(17).trim();
        const cardName = cardNameRaw ? cardNameRaw : "Karta egasi ko'rsatilmagan";
        const sysName = ctx.wizard.state.system;
        
        ctx.wizard.state.cardName = cardName;
        
        const caption = `📋 <b>TO'LOV MA'LUMOTNOMASI</b>\n\n` +
                        `🏦 <b>To'lov tizimi:</b> ${sysName}\n` +
                        `💸 <b>To'lanadigan summa:</b> ${amount.toLocaleString('uz-UZ')} so'm\n\n` +
                        `💳 <b>Karta raqami:</b> <code>${cardNum}</code>\n` +
                        `👤 <b>Karta egasi:</b> ${cardName}\n\n` +
                        `⚠️ <i>To'lovni muvaffaqiyatli o'tkazgach tasdiqlash uchun uning chekini (skrinshotini) botning o'ziga rasm qilib yuboring! Hozir shu yerga tashlang!</i>`;
                        
        await ctx.reply(caption, { 
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([
                [Markup.button.callback(`💳 Karta nusxalash`, `req_card_${cardNum}`)],
                [Markup.button.callback("◀️ Asosiy menyuga", "dep_cancel")]
            ])
        });
        
        return ctx.wizard.next();
    },
    async (ctx) => {
        if (ctx.callbackQuery) {
            if (ctx.callbackQuery.data === "dep_cancel") {
                try { await ctx.deleteMessage(); } catch(e){}
                await ctx.reply("Bosh sahifaga qaytildi.", yozishmaMenu(ctx));
                return ctx.scene.leave();
            }
            if (ctx.callbackQuery.data.startsWith("req_card_")) {
                const card = ctx.callbackQuery.data.split('_')[2];
                try { await ctx.answerCbQuery("👇 Nusxalash uchun ustiga bosing!"); } catch(e){}
                await ctx.reply(`<code>${card}</code>`, { parse_mode: 'HTML' });
                return;
            }
        }
        
        if (ctx.message && ctx.message.photo) {
            try {
                if (!ctx.from) return;
                const user = await prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } });
                if (!user || user.isBanned) return;

                const fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
                
                const pendingPayment = await prisma.clientPayment.create({
                    data: {
                        botId: botId, clientId: user.id,
                        amount: 0,
                        receiptUrl: fileId,
                        status: "Pending"
                    }
                });

                const caption = `🧾 Yangi to'lov cheki tushdi!\n👤 Foydalanuvchi: ${ctx.from.first_name} (@${ctx.from.username || "Mijoz"})\n🆔 <code>${ctx.from.id}</code>\n💼 To'lov hujjati (ID): ${pendingPayment.id}`;
                
                await ctx.telegram.sendPhoto(process.env.ADMIN_ID || "8770345323", fileId, {
                    caption: caption,
                    parse_mode: 'HTML',
                    reply_markup: Markup.inlineKeyboard([
                        [
                            Markup.button.callback("✅ Tasdiqlash (so'm)", `approve_payment_${pendingPayment.id}`),
                            Markup.button.callback("❌ Bekor qilish", `reject_payment_${pendingPayment.id}`)
                        ]
                    ]).reply_markup
                });
                
                await ctx.reply("✅ To'lov cheki mudiriyatorlarga muvaffaqiyatli jo'natildi!\nIltimos, tasdiqlanishini kuting. To'lov tasdiqlangach pulingiz avtomatik ravishda hisobingizga kelib tushadi 💸.", yozishmaMenu(ctx));
                return ctx.scene.leave();
            } catch(err) {
                console.error("Photo error in wizard:", err);
                ctx.reply("❌ Kechirasiz, chekni yuborishda xatolik yuz berdi.");
                return ctx.scene.leave();
            }
        }
        
        if (ctx.message && ctx.message.text) {
             if (ctx.message.text === '/cancel' || ctx.message.text === 'Bekor qilish' || ctx.message.text === '❌ Bekor qilish') {
                 await ctx.reply("Hisob to'ldirish bekor qilindi.", yozishmaMenu(ctx));
                 return ctx.scene.leave();
             }
             if (ctx.message.text === '/start') {
                 await ctx.reply("To'lov bekor qilindi.", yozishmaMenu(ctx));
                 return ctx.scene.leave();
             }
             return ctx.reply("⚠️ Iltimos, to'lovni tasdiqlsh uchun chekni botga faqat *Rasm* ko'rinishida yuboring!", {parse_mode: 'Markdown'});
        }
    }
);


const setCardWizard = new Scenes.WizardScene('set_card_wizard',
    (ctx) => { ctx.reply("💳 <b>Yangi karta raqamingiz va Ism-sharifingizni kiriting:</b>\n\n(Misol: <code>8600000000000000 G'anisher Aliyev</code>)\n\nBekor qilish uchun /cancel", {parse_mode: 'HTML'}); return ctx.wizard.next(); },
    async (ctx) => {
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi.", yozishmaMenu(ctx)); return ctx.scene.leave(); }
        await prisma.bot.update({ where: { id: botId }, data: { paymentCard: ctx.message.text } });
        ctx.reply("✅ <b>Muvaffaqiyatli saqlandi!</b>", {parse_mode: 'HTML', ...yozishmaMenu(ctx)});
        return ctx.scene.leave();
    }
);
const setMarkupWizard = new Scenes.WizardScene('set_markup_wizard',
    (ctx) => { ctx.reply("📈 <b>Xizmatlarga qo'shiladigan ustama foizini yozing:</b>\n\nFaqat raqam. Misol 20 yozsangiz, barcha narxlarga o'z-o'zidan foyda sifatida 20% qo'shilib klientlarga ko'rinadi.\n\nBekor qilish uchun /cancel", {parse_mode:'HTML'}); return ctx.wizard.next(); },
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
    (ctx) => { ctx.reply("🌐 <b>Yangi SMM Provider API URL ni yuboring:</b>\n\n(Misol: <code>https://universaluz.uz/api/v2</code>)\n\nBekor qilish uchun /cancel", {parse_mode:'HTML'}); return ctx.wizard.next(); },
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
    (ctx) => { ctx.reply("📣 <b>Majburiy ulanish uchun kanal linkingizni yuboring:</b>\nDiqqat: Kanal ochiq (public) bo'lishi va bot kanalda admin qilingan bo'lishi shart!\n(Misol: <code>@mening_kanalim</code>)\n\nO'chirish uchun: <code>0</code> yozing.\nBekor qilish: /cancel", {parse_mode:'HTML'}); return ctx.wizard.next(); },
    async (ctx) => {
        if(ctx.message.text === '/cancel') { ctx.reply("Bekor qilindi.", yozishmaMenu(ctx)); return ctx.scene.leave(); }
        let ch = ctx.message.text === '0' ? "" : ctx.message.text;
        await prisma.bot.update({ where: { id: botId }, data: { mandatoryChannel: ch } });
        ctx.reply("✅ <b>Muvaffaqiyatli saqlandi!</b>", {parse_mode: 'HTML', ...yozishmaMenu(ctx)});
        return ctx.scene.leave();
    }
);
const stage = new Scenes.Stage([orderWizard, depositWizard, setCardWizard, setMarkupWizard, setApiWizard, setChannelWizard]);
bot.use(session());
bot.use(stage.middleware());


bot.hears('⚙️ Boshqaruv', async (ctx) => {
    if (ctx.from.id.toString() !== ADMIN_ID) return;
    const settings = await getSettings();
    const text = '⚙️ <b>Boshqaruv Paneliga Xush Kelibsiz!</b>\n\n' +
                 'Joriy holat:\n\n' +
                 '💳 Karta: <code>' + (settings.paymentCard || 'O\'rnatilmagan') + '</code>\n'+
                 '📈 Foiz: ' + settings.markupPercent + ' %\n'+
                 '📣 Obuna kanali: ' + (settings.mandatoryChannel || 'O\'rnatilmagan') + '\n'+
                 '🌐 API URL: ' + settings.smmApiUrl + '\n\n'+
                 'O\'zgartirish kiritish tugmalari:';
    await ctx.reply(text, {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([
            [Markup.button.callback('💳 Karta O\'zgartirish', 'set_card'), Markup.button.callback('📈 Foizni O\'zgartirish', 'set_markup')],
            [Markup.button.callback('🔌 API Kalit O\'zgartirish', 'set_api'), Markup.button.callback('📣 Majburiy Kanal', 'set_channel')]
        ])
    });
});
bot.action('set_card', (ctx) => { if(ctx.from.id.toString()!==ADMIN_ID)return; ctx.scene.enter('set_card_wizard'); });
bot.action('set_markup', (ctx) => { if(ctx.from.id.toString()!==ADMIN_ID)return; ctx.scene.enter('set_markup_wizard'); });
bot.action('set_api', (ctx) => { if(ctx.from.id.toString()!==ADMIN_ID)return; ctx.scene.enter('set_api_wizard'); });
bot.action('set_channel', (ctx) => { if(ctx.from.id.toString()!==ADMIN_ID)return; ctx.scene.enter('set_channel_wizard'); });

bot.use(async (ctx, next) => {
    if (ctx.from) {
        try {
            const user = await prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } });
            if (user && user.isBanned) {
                if (ctx.callbackQuery) {
                    return ctx.answerCbQuery("Siz botdan bloklangansiz!", { show_alert: true });
                } else {
                    return ctx.reply("🚫 Siz qoidalarni buzganingiz sababli botdan bloklangansiz.");
                }
            }
            

            // Majburiy a'zolik
            const settings = await getSettings();
            if (settings.mandatoryChannel) {
                if (ctx.callbackQuery && ctx.callbackQuery.data === 'check_sub') return next();
                
                const adminStatus = await checkAdmin(ctx);
                if (!adminStatus) {
                    try {
                        const member = await ctx.telegram.getChatMember(settings.mandatoryChannel, ctx.from.id);
                        if (['left', 'kicked'].includes(member.status)) throw new Error("not_member");
                    } catch(e) {
                        const ch = settings.mandatoryChannel.replace('@', '');
                        const subMarkup = Markup.inlineKeyboard([
                            [Markup.button.url("📢 Kanalimizga a'zo bo'lish", `https://t.me/${ch}`)],
                            [Markup.button.callback("✅ A'zo bo'ldim", 'check_sub')]
                        ]);
                        if (ctx.callbackQuery) {
                            return ctx.editMessageText(`Iltimos, botdan foydalanish uchun avval kanalimizga a'zo bo'ling!`, subMarkup).catch(()=>{});
                        } else {
                            return ctx.reply(`Botdan to'liq foydalanish uchu quyidagi kanalimizga a'zo bo'lishingiz shart:`, subMarkup);
                        }
                    }
                }
            }
        } catch(e) {}
    }
    return next();
});

bot.action('check_sub', async (ctx) => {
    try {
        const settings = await getSettings();
        if (!settings.mandatoryChannel) {
            await ctx.deleteMessage().catch(()=>{});
            return ctx.reply("A'zo bo'lish qoidasi ochiq, bemalol davom etavering. /start");
        }
        
        const member = await ctx.telegram.getChatMember(settings.mandatoryChannel, ctx.from.id);
        if (['left', 'kicked'].includes(member.status)) {
            return ctx.answerCbQuery("Siz hali kanalga a'zo bo'lmagansiz!", { show_alert: true });
        } else {
            await ctx.answerCbQuery("✅ Rahmat! Qabul qilindi.");
            await ctx.deleteMessage().catch(()=>{});
            await ctx.reply("Ajoyib, endi botdan to'liq foydalanishingiz mumkin. Davom etish uchun quyidagi menyudan foydalaning:", yozishmaMenu(ctx));
        }
    } catch(e) {
        return ctx.answerCbQuery("Xatolik: Bot kanalda admin qilinmagan yoxud kanal xato.", { show_alert: true });
    }
});

bot.start(async (ctx) => {
    try {
        const telegramId = BigInt(ctx.from.id);
        const adminIdStr = ADMIN_ID ? ADMIN_ID.toString() : "";
        
        // Foydalanuvchini bazaga qo'shish yoki yangilash
        // Upsert -> Find and Update/Create for ClientUser
        let userAcc = await prisma.clientUser.findFirst({ where: { botId, telegramId }});
        if (userAcc) {
            await prisma.clientUser.updateMany({ where: { botId, telegramId }, data: { 
                firstName: ctx.from.first_name || "Foydalanuvchi" 
            } });
        } else {
            await prisma.clientUser.create({ data: { botId, ...{
                telegramId,
                firstName: ctx.from.first_name || "Foydalanuvchi",
                isAdmin: telegramId.toString() === adminIdStr
            } } });
        }


        const welcomeText = `👋 <b>Assalomu alaykum, ${ctx.from.first_name || "do'stim"}!</b>\n\n` + 
                            `🚀 <b>Eng sifatli va arzon SMM xizmatlar botiga xush kelibsiz!</b>\n\n` + 
                            `Bu yerda siz ijtimoiy tarmoqlardagi sahifalaringizni osongina va tezkor rivojlantirishingiz mumkin.\n\n` + 
                            `👇 <b>Davom etish uchun quyidagi menyudan foydalaning:</b>`;

        const settings = await getSettings();
        if (settings.welcomeVideoId) {
            await ctx.replyWithVideo(settings.welcomeVideoId, {
                caption: welcomeText,
                parse_mode: 'HTML',
                ...yozishmaMenu(ctx)
            }).catch(async (e) => {
                await ctx.reply(welcomeText, { parse_mode: 'HTML', ...yozishmaMenu(ctx) });
            });
        } else {
            await ctx.reply(welcomeText, {
                parse_mode: 'HTML',
                ...yozishmaMenu(ctx)
            });
        }
    } catch (e) {
        console.error("Qo'shishda xatolik:", e);
        await ctx.reply("Tizimda kichik nosozlik yuz berdi. Iltimos keyinroq qayta urinib ko'ring yoki adminga murojaat qiling.");
    }
});

bot.hears('🚀 Buyurtma berish', async (ctx) => {
    try {
        const settings = await getSettings();
        if (!settings.smmApiKey) return ctx.reply("SMM provayder ulanmagan!");
        
        await ctx.reply("Kategoriyalar yuklanmoqda...");
        let services = await fetchServices(settings);
        if(!services.length) return ctx.reply("Xizmatlar topilmadi.");
        
        if (settings.validServices && settings.validServices !== "ALL") {
            if (settings.validServices === "NONE") {
                return ctx.reply("Hozircha hech qanday ruxsat etilgan xizmatlar mavjud emas!");
            }
            const validIds = settings.validServices.split(',').map(s=>s.trim());
            services = services.filter(s => validIds.includes(s.service.toString()));
            if(!services.length) return ctx.reply("Ruxsat etilgan xizmatlar topilmadi (apida bu ID lar yo'q bo'lishi mumkin).");
        }
        
        const filteredCategories = [...new Set(services.map(s => s.category).filter(Boolean))];
        const platforms = new Set();
        filteredCategories.forEach(cat => platforms.add(getPlatform(cat)));
        
        const platformArray = Array.from(platforms).sort((a, b) => {
            const getPriority = (name) => {
                if (name.includes("Bepul")) return 1;
                if (name.includes("Premium")) return 2;
                if (name.includes("Start")) return 3;
                if (name.includes("Telegram")) return 4;
                if (name.includes("Instagram")) return 5;
                if (name.includes("TikTok")) return 6;
                if (name.includes("YouTube")) return 7;
                return 99;
            };
            return getPriority(a) - getPriority(b) || a.localeCompare(b);
        });
        
        let buttons = [];
        platformArray.forEach((plat) => {
            const platCode = plat.split(' ')[0];
            buttons.push([Markup.button.callback(`${plat}`, `p_${platCode}`)]);
        });
        
        await ctx.reply(`📱 *Qaysi ijtimoiy tarmoq uchun xizmat kerak?*\n\nTarmoqni tanlang:`, {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: buttons }
        });
    } catch(err) {
        console.error(err);
        ctx.reply("Kechirasiz, xatolik yuz berdi.");
    }
});

bot.action(/p_([A-Za-z0-9_\-]+)/, async (ctx) => {
    try {
        const platCode = ctx.match[1];
        
        const settings = await getSettings();
        let services = await fetchServices(settings);
        if (settings.validServices && settings.validServices !== "ALL") {
            const validIds = settings.validServices.split(',').map(s=>s.trim());
            services = services.filter(s => validIds.includes(s.service.toString()));
        }
        
        const filteredCategories = [...new Set(services.map(s => s.category).filter(Boolean))];
        
        let buttons = [];
        filteredCategories.forEach((cat) => {
            const plat = getPlatform(cat).split(' ')[0];
            if (plat === platCode) {
                const index = cache.categories.indexOf(cat);
                const trz = tarjimaQilish(cat);
                const safeTitle = trz ? Array.from(trz).slice(0, 50).join('') : "Kategoriya";
                buttons.push([Markup.button.callback(`📂 ` + safeTitle, `c_${index}`)]);
            }
        });
        
        if (buttons.length === 0) {
            return ctx.answerCbQuery("Bu tarmoqda ruxsat etilgan xizmat qolmadi.", { show_alert: true });
        }
        
        const chunkSize = 99;
        for (let i = 0; i < buttons.length; i += chunkSize) {
            const chunk = buttons.slice(i, i + chunkSize);
            if (i === 0) {
                await ctx.editMessageText(`📌 Tanlandi: *${platCode}*\n\n👇 Quyidagi xizmat turini (kategoriyani) tanlang:`, {
                    parse_mode: 'Markdown',
                    reply_markup: { inline_keyboard: chunk }
                });
            } else {
                await ctx.reply(`⏬ davomi...`, {reply_markup: { inline_keyboard: chunk }});
            }
        }
    } catch(e) { console.error(e); }
});

// Category Click
bot.action(/c_(\d+)/, async (ctx) => {
    try {
        const catIndex = parseInt(ctx.match[1]);
        const catNameRaw = cache.categories[catIndex];
        if (!catNameRaw) return ctx.answerCbQuery("Bunday bo'lim yo'q.");
        
        const settings = await getSettings();
        let services = cache.services.filter(s => s.category === catNameRaw);
        
        if (settings.validServices && settings.validServices !== "ALL") {
            if (settings.validServices === "NONE") {
                return ctx.answerCbQuery("Bu bo'limda ochiq xizmat qolmadi.", { show_alert: true });
            }
            const validIds = settings.validServices.split(',').map(s=>s.trim());
            services = services.filter(s => validIds.includes(s.service.toString()));
        }
        
        if(!services.length) return ctx.answerCbQuery("Bu bo'limda xizmat qolmadi.", { show_alert: true });

        let buttons = [];
        // Har xizmatni narxini hisoblaymiz va chiramiz
        services.forEach(s => {
            const calculatedPrice = parseFloat(s.rate) + (parseFloat(s.rate) * (settings.markupPercent / 100));
            const priceUZS = calculatedPrice.toLocaleString('uz-UZ', {maximumFractionDigits: 0});
            
            const translatedName = tarjimaQilish(s.name);
            const title = `[${priceUZS} so'm] ${translatedName}`;
            
            // Xizmat ID sini uzoq kalitga olamiz. Emoji uzilishi (Unicode error) bo'lmasligi uchun Array.from:
            const safeTitle = Array.from(title).slice(0, 55).join('');
            buttons.push([Markup.button.callback(safeTitle.length > 0 ? safeTitle : "Xizmat", `s_${s.service}`)]);
        });
        
        const translatedTitle = tarjimaQilish(catNameRaw);
        const chunkSize = 99;
        for (let i = 0; i < buttons.length; i += chunkSize) {
            const chunk = buttons.slice(i, i + chunkSize);
            if (i === 0) {
                await ctx.editMessageText(`📌 Tanlandi: *${translatedTitle}*\n\nKerakli buyurtmangizni tanlang:\n*(Ko'rsatilgan narxlar 1000 ta obuna/layk uchun so'mda ifodalangan)*`, {
                    parse_mode: 'Markdown',
                    reply_markup: { inline_keyboard: chunk }
                });
            } else {
                await ctx.reply(`⏬ ${translatedTitle} (davomi):`, {
                    reply_markup: { inline_keyboard: chunk }
                });
            }
        }
    } catch (e) { console.error(e); }
});

bot.action(/s_(\d+)/, async (ctx) => {
    try {
        const serviceId = parseInt(ctx.match[1]);
        if (!cache.services || cache.services.length === 0) {
            const settings = await getSettings();
            await fetchServices(settings);
        }
        const service = cache.services.find(s => s.service == serviceId);
        if (!service) {
            try { await ctx.answerCbQuery("Kechirasiz xizmat vaqtincha ishlamayapti."); } catch(e){}
            return;
        }
        
        const settings = await getSettings();
        const baseRate = parseFloat(service.rate);
        const finalPriceFor1000 = baseRate + (baseRate * (settings.markupPercent / 100));

        try { await ctx.answerCbQuery("Ajoyib, tanlandi!"); } catch(e){}
        try { await ctx.deleteMessage(); } catch(e){}
        
        ctx.scene.enter('order-wizard', { 
            serviceId: serviceId, 
            serviceName: service.name,
            basePrice: finalPriceFor1000,
            min: parseInt(service.min) || 10,
            max: parseInt(service.max) || 100000 
        });
    } catch(err) {
        console.error(err);
    }
});

bot.hears('💰 Hisobim', async (ctx) => {
    const user = await prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } });
    if(user) {
        const totalDeposits = await prisma.clientPayment.aggregate({
    _sum: { amount: true },
    where: { botId, clientId: user.id, status: 'Approved' }
});
        const dSum = totalDeposits._sum.amount || 0;

        await ctx.reply(`<b>👤 Foydalanuvchi ma'lumotlari:</b>\n\n` +
                        `<b>🔹 Ism:</b> ${ctx.from.first_name}\n` +
                        `<b>🆔 ID raqam:</b> <code>${ctx.from.id}</code>\n` +
                        `<b>💳 Hisobingiz:</b> ${(user.balance).toLocaleString('uz-UZ', {maximumFractionDigits: 0})} so'm\n` +
                        `<b>📈 Jami kiritilgan pul:</b> ${dSum.toLocaleString('uz-UZ', {maximumFractionDigits: 0})} so'm\n\n` +
                        `<i>Botdan bemalol foydalanishingiz mumkin.</i>`, { parse_mode: 'HTML' });
    }
});

bot.hears('💳 Hisob to\'ldirish', async (ctx) => {
    ctx.scene.enter('deposit-wizard');
});

bot.hears('📜 Bot Qoidalari', (ctx) => {
    const qoidalar = `⚠️ *BOTDAN FOYDALANISH QOIDALARI*\n\n` + 
                     `Hurmatli foydalanuvchi, bot orqali xizmatlardan foydalanishdan oldin quyidagi qoidalar bilan tanishib chiqing:\n\n` + 
                     `1️⃣ *Noto'g'ri havolalar:* Buyurtma berishda sahifa (yoki post) havolasini xato yoki noto'g'ri shaklda yozsangiz, ketgan mablag' qaytarilmaydi! Havolani kiritishda doim e'tiborli bo'ling (masalan, yopiq (profil) sahifalarga obunachi qo'shib bo'lmaydi).\n\n` + 
                     `2️⃣ *To'lovlar vizualizatsiyasi:* Bot hisobiga pul kiritilib bo'lingach, kiritilgan pul mablag'i ortga (karta yoxud hamyonga) qaytarib berilmaydi. Mablag' faqat bot ichidagi SMM xizmatlarni xarid qilish uchu sarflanadi.\n\n` + 
                     `3️⃣ *Firibgarlik holatlari:* Hisobni to'ldirish vaqtida yuborilgan to'lov cheki yoxud rasm (skrinshot) soxta bo'lsa yoki bitta chekdan qayta-qayta foydalanishga harakat qilinsa, foydalanuvchi ushbu botdan bloklanadi!\n\n` + 
                     `4️⃣ *Buyurtma tezligi:* SMM xizmatlarning bajarilish tezligi tarmoqdagi yuklamalarga qarab farq qilishi mumkin. Agar xizmat kechiksa, toqat qilib kutish maqsadga muvofiq bo'ladi.\n\n` + 
                     `*Ushbu botdan foydalanar ekansiz, bu qoidalar bilan avtomatik tarzda rozi bo'lgan hisoblanasiz.*`;
    
    ctx.reply(qoidalar, { parse_mode: 'Markdown' });
});

bot.hears('👨‍💻 Qo\'llab-quvvatlash', async (ctx) => {
    const settings = await getSettings();
    ctx.reply(`Agar sizda biron savol yoki muammo bo'lsa, iltimos bosh admin bilan bog'laning:\n\n👉 Bosh admin: ${settings.supportLink}`);
});

bot.hears('🛒 Buyurtmalarim', async (ctx) => {
    try {
        const user = await prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } });
        if (!user) return ctx.reply("Sizning ma'lumotlaringiz topilmadi.");

        await ctx.reply("Buyurtmalar holati tekshirilmoqda, kuting... ⏳");

        // Bazadan oxirgi 10 ta buyurtmani smmOrderId borlarini olish
        const orders = await prisma.order.findMany({
            where: { botId: botId, clientId: user.id, smmOrderId: { not: null } },
            orderBy: { id: "desc" },
            take: 10
        });

        if (orders.length === 0) {
            return ctx.reply("Sizda hali hech qanday faol buyurtmalar mavjud emas.");
        }

        const settings = await getSettings();
        if (!settings.smmApiKey) return ctx.reply("SMM provayder ulanmagan!");

        const smmOrderIds = orders.map(o => o.smmOrderId).join(',');

        let apiData = {};
        try {
            const apiRes = await axios.post(settings.smmApiUrl, {
                key: settings.smmApiKey,
                action: 'status',
                orders: smmOrderIds
            });
            if (typeof apiRes.data === 'object') {
                apiData = apiRes.data;
            }
        } catch(e) {
            console.error("API error for status fallback", e);
        }

        const statusLugat = {
            "Pending": "Kutilmoqda ⏳",
            "Processing": "Bajarish uchun qabul qilindi ⚙️",
            "In progress": "Bajarilmoqda 🔄",
            "Completed": "To'liq bajarildi ✅",
            "Partial": "Qisman bajarildi ⚠️",
            "Canceled": "Bekor qilingan ❌",
            "Canceled...": "Bekor qilingan ❌"
        };

        let xabar = `📊 <b>Sizning oxirgi buyurtmalaringiz holati:</b>\n\n`;

        for (let o of orders) {
            const apiStatusObj = apiData[o.smmOrderId];
            let s_status = o.status;
            let startCount = "-";
            let remains = "-";

            if (apiStatusObj && !apiStatusObj.error) {
                // SMM dan joriy javob kelsa
                s_status = statusLugat[apiStatusObj.status] || apiStatusObj.status;
                startCount = apiStatusObj.start_count || "-";
                remains = apiStatusObj.remains || "-";

                // Agar bajarilgan yoki bekor bo'lsa bazada ham statusni yopib qo'ysa bo'ladi
                if (apiStatusObj.status === "Completed" || apiStatusObj.status === "Canceled" || apiStatusObj.status === "Partial") {
                    await prisma.order.update({
                        where: { id: o.id },
                        data: { status: apiStatusObj.status }
                    });
                }
            } else {
                s_status = statusLugat[o.status] || o.status; 
            }

            xabar += `🆔 <b>Buyurtma:</b> #${o.id} (SMM: ${o.smmOrderId})\n`;
            xabar += `🔗 <b>Havola:</b> ${o.link}\n`;
            xabar += `💳 <b>Jami to'lov:</b> ${o.charge.toLocaleString('uz-UZ')} so'm\n`;
            xabar += `📦 <b>Buyurtma qilingan soni:</b> ${o.quantity}\n`;
            xabar += `📊 <b>Joriy holat:</b> ${s_status}\n`;
            if (startCount !== "-") xabar += `🟢 <b>Boshlang'ich raqam:</b> ${startCount}\n`;
            if (remains !== "-") xabar += `🔄 <b>Qolgani:</b> ${remains}\n`;
            xabar += `〰️〰️〰️〰️〰️〰️〰️〰️〰️〰️\n`;
        }

        await ctx.reply(xabar, { parse_mode: 'HTML', disable_web_page_preview: true });

    } catch (e) {
        console.error(e);
        ctx.reply("Kechirasiz, yuklashda xatolik yuz berdi.");
    }
});

// Receipt Handler
bot.on('photo', async (ctx) => {
    const fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
    const user = await prisma.clientUser.findFirst({ where: { botId, telegramId: BigInt(ctx.from.id) } });

    if (!user) return;

    const pendingPayment = await prisma.clientPayment.create({
        data: {
            botId: botId, clientId: user.id,
            amount: 0,
            receiptUrl: fileId,
            status: "Pending"
        }
    });

    const caption = `🧾 Yangi to'lov cheki tushdi!\n👤 Foydalanuvchi: ${ctx.from.first_name} (@${ctx.from.username})\n🆔 ${ctx.from.id}\n💼 To'lov hujjati (ID): ${pendingPayment.id}`;
    
    // Send to admin
    await ctx.telegram.sendPhoto(ADMIN_ID, fileId, {
        caption: caption,
        reply_markup: Markup.inlineKeyboard([
            [
                Markup.button.callback('✅ Tasdiqlash (so\'m)', `approve_payment_${pendingPayment.id}`),
                Markup.button.callback('❌ Bekor qilish', `reject_payment_${pendingPayment.id}`)
            ]
        ]).reply_markup
    });

    await ctx.reply("Chekingiz muvaffaqiyatli qabul qilindi! Admin ko'rib tasdiqlaganidan keyin balansingiz oshadi.");
});

// Admin Callbacks
bot.action(/approve_(\d+)/, async (ctx) => {
    if (!(await checkAdmin(ctx))) return ctx.answerCbQuery("Siz admin emassiz!", { show_alert: true });
    const paymentId = parseInt(ctx.match[1]);
    ctx.session = ctx.session || {};
    ctx.session.approvePaymentId = paymentId;
    await ctx.reply(`Iltimos, tasdiqlanayotgan summani SO'Mda yozing (Masalan: 32000):`);
    await ctx.answerCbQuery();
});

bot.action(/reject_(\d+)/, async (ctx) => {
    if (!(await checkAdmin(ctx))) return ctx.answerCbQuery("Siz admin emassiz!", { show_alert: true });
    const paymentId = parseInt(ctx.match[1]);
    const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { user: true } });
    if (payment && payment.status === 'Pending') {
        await prisma.payment.update({
            where: { id: paymentId },
            data: { status: 'Rejected' }
        });
        await ctx.telegram.sendMessage(payment.user.telegramId.toString(), "Sizning chekingiz tasdiqlanmadi!");
        await ctx.editMessageCaption(ctx.callbackQuery.message.caption + "\n\n❌ Rad etildi.");
    }
    await ctx.answerCbQuery();
});

bot.on('text', async (ctx, next) => {
    if (ctx.session && ctx.session.approvePaymentId) {
        if (!(await checkAdmin(ctx))) {
            delete ctx.session.approvePaymentId;
            return next();
        }
        const paymentId = ctx.session.approvePaymentId;
        const amountStr = ctx.message.text.replace(',', '').replace(' ', ''); // remove spaces
        const amount = parseInt(amountStr);

        if (!isNaN(amount) && amount > 0) {
            const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { user: true } });
            if (payment && payment.status === 'Pending') {
                await prisma.$transaction([
                    prisma.payment.update({
                        where: { id: paymentId },
                        data: { status: 'Approved', amount: amount }
                    }),
                    prisma.user.update({
                        where: { id: payment.userId },
                        data: { balance: { increment: amount } }
                    })
                ]);
                await ctx.telegram.sendMessage(payment.user.telegramId.toString(), `Tabriklaymiz! Hisobingiz tasdiqlandi. Balansingizga ${amount.toLocaleString('uz-UZ')} so'm kelib tushdi.`);
                await ctx.reply(`${amount.toLocaleString('uz-UZ')} so'm summa muvaffaqiyatli qabul qilindi va foydalanuvchi hisobiga yozib qo'yildi!`);
            }
            delete ctx.session.approvePaymentId;
        } else {
            await ctx.reply("Faqat natural son kiriting (masalan 12000).");
        }
        return; // done handling text
    }
    return next();
});

// Admin Configuration Commands
bot.command('admin', async (ctx) => {
    if (!(await checkAdmin(ctx))) {
        return ctx.reply("Siz admin emassiz!");
    }
    const settings = await getSettings();
    const adminText = `👨‍💻 *Boshqaruv Paneli (Admin)*\n\n` +
                      `📈 *Joriy ustama foiz:* ${settings.markupPercent}%\n` +
                      `💳 *To'lov kartasi:* ${settings.paymentCard || "Kiritilmagan"}\n` +
                      `🔗 *API Manzili:* ${settings.smmApiUrl}\n` +
                      `🔑 *API Kaliti:* ${settings.smmApiKey ? "Ulangan ✅" : "Yo'q ❌"}\n` +
                      `👨‍💻 *Bosh admin:* ${settings.supportLink}\n` +
                      `📦 *Maxsus xizmatlar (Whitelist):* ${settings.validServices === '' ? "Barchasi ochiq (Avto)" : (settings.validServices === 'NONE' ? "Hechnima qolmagan" : "Qo'lda tanlangan")}\n` +
                      `📢 *Majburiy kanal:* ${settings.mandatoryChannel ? settings.mandatoryChannel : "Yo'q"}\n` +
                      `🎥 *Start Videosi (reklama):* ${settings.welcomeVideoId ? "O'rnatilgan ✅" : "Yo'q ❌"}\n\n` +
                      `👇 *Sozlamalarni o'zgartirish uchun quyidagi buyruqlarni botga yuboring:*\n\n` +
                      `🛠 **Eng oson usul (Menyu orqali):**\n\`/manageservices\` — Tugmalar orqali qaysi xizmatlar ko'rinishini qo'lda (xandaq) belgilab chiqing!\n\n` +
                      `🔹 Start berilganda video yuborish (Video ustiga 'Reply/Javob' qilib yozing):\n\`/setwelcomevid\`\n\n` +
                      `🔹 Start videosini olib tashlash:\n\`/delwelcomevid\`\n\n` +
                      `🔹 Majburiy obuna kanal qo'yish (bot kanalda admin qilinishi shart):\n\`/setchannel @kanalnomi\`\n\n` +
                      `🔹 Majburiy obunani olib tashlash:\n\`/delchannel\`\n\n` +
                      `🔹 Maxsus xizmat qo'shish (Qo'lda ID orqali):\n\`/addservice ID\` yoxud \`/addservice 12,34\`\n\n` +
                      `🔹 Barcha xizmatlarni yana hammaga ochish:\n\`/clearservices\`\n\n` +
                      `🔹 Ustama narx qo'shish:\n\`/setmarkup foiz\` (Masalan: /setmarkup 30)\n\n` +
                      `🔹 To'lov kartani o'zgartirish:\n\`/setcard raqam ism\` (Masalan: /setcard 8600111122223333 Ali)\n\n` +
                      `🔹 Provayder apini ulanishi:\n\`/setapikey kalitmantni\`\n\n` +
                      `🔹 Provayder havolasi:\n\`/seturl https://sayt/api/v2\`\n\n` +
                      `🔹 Qo'llab-quvvatlash manzili:\n\`/setsupport url\` (Masalan: /setsupport https://t.me/admin)\n\n` +
                      `🔹 Boshqa admin qo'shish/olish:\n\`/addadmin ID\` va \`/deladmin ID\`\n\n` +
                      `🔹 Userni qora ro'yxatga olish/olish:\n\`/ban ID\` va \`/unban ID\`\n\n` +
                      `🔹 Barchaga xabar yuborish:\n\`/send xabar matni\``;
    
    await ctx.reply(adminText, { parse_mode: 'Markdown', disable_web_page_preview: true });
});

bot.command('setapikey', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const key = ctx.message.text.split(' ').slice(1).join(' ');
    if (!key) return ctx.reply("Format: /setapikey <sizning_api_kalitingiz>");
    await prisma.settings.update({ where: { id: 1 }, data: { smmApiKey: key } });
    ctx.reply("SMM API Kalit muvaffaqiyatli saqlandi!");
});

bot.command('seturl', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const url = ctx.message.text.split(' ').slice(1).join(' ');
    if (!url) return ctx.reply("Format: /seturl <smm_url>");
    await prisma.settings.update({ where: { id: 1 }, data: { smmApiUrl: url } });
    ctx.reply("SMM URL muvaffaqiyatli saqlandi!");
});

bot.command('setcard', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const card = ctx.message.text.split(' ').slice(1).join(' ');
    if (!card) return ctx.reply("Format: /setcard <karta raqami yoxud ism sharif>");
    await prisma.settings.update({ where: { id: 1 }, data: { paymentCard: card } });
    ctx.reply("Plastik karta ma'lumotlari saqlandi!");
});

bot.command('setmarkup', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const markup = parseFloat(ctx.message.text.split(' ')[1]);
    if (isNaN(markup)) return ctx.reply("Format: /setmarkup <foiz>");
    await prisma.settings.update({ where: { id: 1 }, data: { markupPercent: markup } });
    ctx.reply(`Ustama narx ${markup}% ga o'zgardi!`);
});

bot.command('setsupport', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const url = ctx.message.text.split(' ').slice(1).join(' ');
    if (!url) return ctx.reply("Format: /setsupport <url>");
    await prisma.settings.update({ where: { id: 1 }, data: { supportLink: url } });
    ctx.reply("Qo'llab-quvvatlash manzili saqlandi!");
});

bot.command('setchannel', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const channel = ctx.message.text.split(' ')[1];
    if (!channel || !channel.startsWith('@')) return ctx.reply("Format: /setchannel @kanal_nomi\nDiqqat: Bot o'sha kanalda albatta admin qilingan bo'lishi shart!");
    
    await prisma.settings.update({ where: { id: 1 }, data: { mandatoryChannel: channel } });
    ctx.reply(`Majburiy obuna qoidasi qo'shildi! Endi botdan faqat ${channel} ga ulanganlargina foydalana oladi! (Bot o'sha kanalda admin ekanligiga ishonch xosil qiling)`);
});

bot.command('delchannel', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    await prisma.settings.update({ where: { id: 1 }, data: { mandatoryChannel: "" } });
    ctx.reply("Majburiy obuna qoidasi bekor qilindi!");
});

bot.command('setwelcomevid', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const repliedMsg = ctx.message.reply_to_message;
    if (repliedMsg && repliedMsg.video) {
        await prisma.settings.update({ where: { id: 1 }, data: { welcomeVideoId: repliedMsg.video.file_id } });
        return ctx.reply("✅ Zo'r! Start berilganda huddi shu kompozitsiya muzikasi va videosi bilan har bir foydalanuvchiga yuboriladi.");
    } else if (repliedMsg && repliedMsg.animation) {
        await prisma.settings.update({ where: { id: 1 }, data: { welcomeVideoId: repliedMsg.animation.file_id } });
        return ctx.reply("✅ Zo'r! Start berilganda shu GIF mijozlarga yuboriladi.");
    } else {
        return ctx.reply("Format: Qaysi video reklama sifatida startda ketishini xohlasangiz, Telegramdan botga bitta chiroyli video tashlang va o'sha video ustiga 'Reply' (Javob berish) qilib /setwelcomevid deb yozing.");
    }
});

bot.command('delwelcomevid', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    await prisma.settings.update({ where: { id: 1 }, data: { welcomeVideoId: "" } });
    ctx.reply("Start videosi bekor qilindi. Endi start urilganda odatiy matn boradi.");
});

bot.command('manageservices', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const settings = await getSettings();
    if (!settings.smmApiKey) return ctx.reply("SMM ulanmagan!");
    
    await ctx.reply("Kategoriyalar yuklanmoqda...");
    const services = await fetchServices(settings);
    if (!services.length) return ctx.reply("Apida xizmatlar topilmadi.");
    
    let buttons = [];
    cache.categories.forEach((cat, index) => {
        const trz = tarjimaQilish(cat);
        const safeTitle = trz ? Array.from(trz).slice(0, 50).join('') : "Kategoriya";
        buttons.push([Markup.button.callback(safeTitle, `admin_c_${index}`)]);
    });
    
    const chunkSize = 99;
    for (let i = 0; i < buttons.length; i += chunkSize) {
        const chunk = buttons.slice(i, i + chunkSize);
        await ctx.reply(`⚙️ *Xizmatlarni boshqarish*\n\nQaysi kategoriyadagi xizmatlarni mijozlar uchun yoqib/o'chirmoqchisiz? Kategoriyani tanlang:`, {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: chunk }
        });
    }
});

bot.action(/admin_c_(\d+)/, async (ctx) => {
    try {
        const catIndex = parseInt(ctx.match[1]);
        const catNameRaw = cache.categories[catIndex];
        if (!catNameRaw) return ctx.answerCbQuery("Bunday bo'lim yo'q.");
        
        const settings = await getSettings();
        const services = cache.services.filter(s => s.category === catNameRaw);
        
        const isAllSelected = (settings.validServices === "" || settings.validServices === "ALL");
        const validIds = settings.validServices ? settings.validServices.split(',').map(s=>s.trim()) : [];
        
        let buttons = [];
        services.forEach(s => {
            const isSelected = isAllSelected || validIds.includes(s.service.toString());
            const icon = isSelected ? "✅" : "❌";
            const title = `${icon} [ID:${s.service}] ${tarjimaQilish(s.name)}`;
            const safeTitle = Array.from(title).slice(0, 55).join('');
            buttons.push([Markup.button.callback(safeTitle, `admin_s_${s.service}`)]);
        });
        
        const chunks = [];
        const chunkSize = 99;
        for (let i = 0; i < buttons.length; i += chunkSize) {
            chunks.push(buttons.slice(i, i + chunkSize));
        }

        const translatedTitle = tarjimaQilish(catNameRaw);
        await ctx.reply(`⚙️ Kategoriya: *${translatedTitle}*\n\n✅ = Mijozlarga ko'rinadi\n❌ = Faqat sizga ko'rinadi (yashirilgan)\n\nHolatini o'zgartirish uchun (yoqish/o'chirish) ustiga bosing:`, {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: chunks[0] }
        });
        
        for (let i = 1; i < chunks.length; i++) {
            await ctx.reply(`⏬ davomi...`, {
                reply_markup: { inline_keyboard: chunks[i] }
            });
        }
        await ctx.answerCbQuery();
    } catch(e) { console.error(e); }
});

bot.action(/admin_s_(\d+)/, async (ctx) => {
    try {
        const serviceId = ctx.match[1];
        const settings = await getSettings();
        
        let validIds = [];
        if (settings.validServices === "" || settings.validServices === "ALL") {
            // Mode change: Default all was on. Copy ALL service IDs explicitly to states, so we can toggle off just this one.
            validIds = cache.services.map(s => s.service.toString());
        } else {
            validIds = settings.validServices.split(',').map(s=>s.trim()).filter(Boolean);
        }
        
        let isSelected = validIds.includes(serviceId);
        
        if (isSelected) {
            // Turn off
            validIds = validIds.filter(id => id !== serviceId);
        } else {
            // Turn on
            validIds.push(serviceId);
        }
        
        let newValidServices = validIds.join(',');
        if (newValidServices === "") newValidServices = "NONE";
        
        await prisma.settings.update({ where: { id: 1 }, data: { validServices: newValidServices } });
        
        // Rerender markup
        const markup = ctx.callbackQuery.message.reply_markup;
        if (markup && markup.inline_keyboard) {
            for (let row of markup.inline_keyboard) {
                for (let btn of row) {
                    if (btn.callback_data === `admin_s_${serviceId}`) {
                        if (isSelected) {
                            btn.text = btn.text.replace('✅', '❌');
                        } else {
                            btn.text = btn.text.replace('❌', '✅');
                        }
                    }
                }
            }
            await ctx.editMessageReplyMarkup(markup);
        }
        await ctx.answerCbQuery();
    } catch(err) {
        console.error(err);
    }
});

bot.command('addservice', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const args = ctx.message.text.split(' ').slice(1).join('').split(',').filter(Boolean);
    if (args.length === 0) return ctx.reply("Format: /addservice 12 yoki /addservice 12,34");
    
    const settings = await getSettings();
    let current = settings.validServices ? settings.validServices.split(',').map(s=>s.trim()) : [];
    
    args.forEach(id => {
        if (!current.includes(id)) current.push(id);
    });
    
    await prisma.settings.update({ where: { id: 1 }, data: { validServices: current.join(',') } });
    ctx.reply("Maxsus xizmatlar saqlandi! Endi bot ichida faqat shu ID dagi xizmatlar ko'rinadi.");
});

bot.command('delservice', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const targetId = ctx.message.text.split(' ')[1];
    if (!targetId) return ctx.reply("Format: /delservice 12");
    
    const settings = await getSettings();
    let current = settings.validServices ? settings.validServices.split(',').map(s=>s.trim()) : [];
    current = current.filter(id => id !== targetId);
    
    await prisma.settings.update({ where: { id: 1 }, data: { validServices: current.join(',') } });
    ctx.reply("ID o'chirildi! (Agar ro'yxat bo'sh qolsa, yana hammaga barcha xizmatlar ko'rinishni boshlaydi)");
});

bot.command('clearservices', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    await prisma.settings.update({ where: { id: 1 }, data: { validServices: "" } });
    ctx.reply("Maxsus filtr tozalandi! Endi SMM apidagi barcha xizmatlar hamma uchun yana ko'rinadi va faqatgina o'chirib chiqishingiz mumkin bemalol.");
});

bot.command('addadmin', async (ctx) => {
    if (ctx.from.id.toString() !== ADMIN_ID) return ctx.reply("Bu buyruq faqat bosh admin uchun ruxsat etilgan!");
    const uid = ctx.message.text.split(' ')[1];
    if (!uid) return ctx.reply("Format: /addadmin <id>");
    try {
        await prisma.user.update({ where: { telegramId: BigInt(uid) }, data: { isAdmin: true } });
        ctx.reply("Yangi admin muvaffaqiyatli qo'shildi!");
    } catch(e) { ctx.reply("Foydalanuvchi topilmadi yoki xatolik."); }
});

bot.command('deladmin', async (ctx) => {
    if (ctx.from.id.toString() !== ADMIN_ID) return ctx.reply("Bu buyruq faqat bosh admin uchun ruxsat etilgan!");
    const uid = ctx.message.text.split(' ')[1];
    if (!uid) return ctx.reply("Format: /deladmin <id>");
    try {
        await prisma.user.update({ where: { telegramId: BigInt(uid) }, data: { isAdmin: false } });
        ctx.reply("Admin olib tashlandi!");
    } catch(e) { ctx.reply("Xatolik yuz berdi."); }
});

bot.command('ban', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const uid = ctx.message.text.split(' ')[1];
    if (!uid) return ctx.reply("Format: /ban <id>");
    try {
        await prisma.user.update({ where: { telegramId: BigInt(uid) }, data: { isBanned: true } });
        ctx.reply("Foydalanuvchi bloklandi!");
    } catch(e) { ctx.reply("Foydalanuvchi topilmadi."); }
});

bot.command('unban', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const uid = ctx.message.text.split(' ')[1];
    if (!uid) return ctx.reply("Format: /unban <id>");
    try {
        await prisma.user.update({ where: { telegramId: BigInt(uid) }, data: { isBanned: false } });
        ctx.reply("Foydalanuvchidan blok yechildi!");
    } catch(e) { ctx.reply("Foydalanuvchi topilmadi."); }
});

bot.command('send', async (ctx) => {
    if (!(await checkAdmin(ctx))) return;
    const text = ctx.message.text.split(' ').slice(1).join(' ');
    if (!text) return ctx.reply("Format: /send <xabar matni>");
    ctx.reply("Xabarni yuborish boshlandi...");
    const users = await prisma.clientUser.findMany({ where: { botId }, select: { telegramId: true } });
    let success = 0;
    for (const u of users) {
        try {
            await bot.telegram.sendMessage(u.telegramId.toString(), text);
            success++;
        } catch(e) {}
    }
    ctx.reply(`Xabar umumiy ${users.length} ta foydalanuvchilarning ${success} tasiga muvaffaqiyatli yuborildi!`);
});

bot.catch((err, ctx) => {
    console.error(`Global xatolik (update ${ctx.updateType}):`, err);
});

// Internet uzilib qolishi va boshqa xatoliklarda Node.js o'chib qolmasligi uchun himoya:
process.on('uncaughtException', (err) => {
    console.error("Kutilmagan xatolik (uncaughtException):", err);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error("Kutilmagan xatolik (unhandledRejection):", reason);
});

// Auto Status Checker Job
setInterval(async () => {
    try {
        const settings = await getSettings();
        if (!settings.smmApiKey) return;
        
        // Bazadan yopilmagan buyurtmalarni olish
        const pendingOrders = await prisma.order.findMany({
            where: {
                botId: botId,
                status: {
                    in: ["In Progress", "Pending", "Processing"]
                }
            },
            include: { client: true }
        });
        
        if (pendingOrders.length === 0) return;
        
        // Chunklarga ajratish (maks 100 tadan)
        for (let i = 0; i < pendingOrders.length; i += 100) {
            const chunk = pendingOrders.slice(i, i + 100);
            const smmOrderIds = chunk.map(o => o.smmOrderId).join(',');
            
            try {
                const apiRes = await axios.post(settings.smmApiUrl, {
                    key: settings.smmApiKey,
                    action: 'status',
                    orders: smmOrderIds
                });
                
                const apiData = typeof apiRes.data === 'object' ? apiRes.data : {};
                
                for (const o of chunk) {
                    const apiStatusObj = apiData[o.smmOrderId];
                    if (apiStatusObj && !apiStatusObj.error) {
                        const newStatus = apiStatusObj.status;
                        
                        // Faqatgina yakuniy statuslarga o'zgarganda xabar beramiz
                        if (["Completed", "Canceled", "Partial"].includes(newStatus) && o.status !== newStatus) {
                            
                            // Bazada statusni yangilaymiz
                            await prisma.order.update({
                                where: { id: o.id },
                                data: { status: newStatus }
                            });
                            
                            // Status xabar yozamiz
                            const emoji = newStatus === 'Completed' ? '✅' : (newStatus === 'Canceled' ? '❌' : '⚠️');
                            const valStr = newStatus === 'Completed' ? 'To\'liq bajarildi' : (newStatus === 'Canceled' ? 'Bekor qilindi' : 'Qisman bajarildi');
                            
                            let xaridorXabari = `🔔 <b>Buyurtmangiz yakunlandi!</b>\n\n` +
                                                `🆔 <b>SMM Buyurtma ID:</b> #${o.smmOrderId}\n` +
                                                `🔗 <b>Havola:</b> ${o.link}\n` +
                                                `📦 <b>Soni:</b> ${o.quantity}\n` +
                                                `📉 <b>Yangi Holat:</b> ${emoji} ${valStr}`;
                            
                            // Joyiga habar tashlaymiz
                            bot.telegram.sendMessage(o.client.telegramId.toString(), xaridorXabari, { parse_mode: 'HTML', disable_web_page_preview: true }).catch(e => console.error("Holat xabar yuborishda xato: ", e));
                        }
                    }
                }
            } catch (errApi) {
                console.error("Auto checker API err: ", errApi.message);
            }
        }
    } catch(err) {
        console.error("Auto checker error: ", err);
    }
}, 5 * 60 * 1000); // Har 5 daqiqada bir marta tekshiruv

bot.launch({
    drop_pending_updates: false
}).then(() => {
    console.log("Bot to'liq ulanib ishga tayyor!");
}).catch(err => {
    console.error("Botni ishga tushirishda xatolik (reconnect): ", err);
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));


    bot.launch().catch(console.error);
    return bot;
}
