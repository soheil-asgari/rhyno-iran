"use server"
import { env } from '@xenova/transformers';

// اصلاح تنظیمات برای جلوگیری از کرش در ویندوز
if (typeof window === 'undefined') {
    env.allowLocalModels = true;
    env.useBrowserCache = false;

    // این خط بسیار حیاتی است:
    env.backends.onnx.wasm.proxy = false;
    env.backends.onnx.wasm.numThreads = 1;

    // اضافه کردن این خط برای جلوگیری از ساخت ورکر جدید
    (env as any).allowRemoteModels = true;
}
const arvanClient = new OpenAI({
  apiKey: process.env.ARVAN_API_KEY, // کلید خود را در .env قرار دهید
  baseURL: "https://arvancloudai.ir/gateway/models/Gemini-2.5-Pro/1_JS1NTxmEW4GkOR_6rOkB4LeL4VYdgfmDe6IvW1B6aH8m-6On7cHNaT7Vk5jb42YAeFbZPMr0ZglWI8Dhf9JqC9eHZrOpBSlvvIWfvYtDFagF4I2rnhgutxiiFJlLOz8KLOpt5TqmoXnDoKQ0_TF25Qi74gmoOOV3HgCZG8HCZNEX_fXsOAPMUoWra9sRCdL0fkmpi8QPp-xvW5rxCTZeL2qnc9HVNOH640aRTvQHYXEXBXKiSYNeDZpqR-UmPoKCM/v1" // آدرس پایه طبق مستندات آروان
});
import {
    detectBankInfoByNumber,
    findSmartRule,
    generateCleanDescription
} from "@/lib/services/bankIntelligence"
import { findAccountCode } from "@/lib/services/rahkaran"
import OpenAI from 'openai';
import { withRetry, toEnglishDigits, getSafeDate, sanitizeSql } from "@/lib/utils/finance-utils"
import { createClient } from "@supabase/supabase-js"

const PROXY_URL = process.env.RAHKARAN_PROXY_URL
const PROXY_KEY = process.env.RAHKARAN_PROXY_KEY

const openai = new OpenAI({
     baseURL: "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY!
})
const AI_MODEL = "Gemini-2-5-Pro-toh3v"

export interface SinglePageResult {
    success: boolean
    data?: any
    error?: string
}
// -
export interface SmartRuleResult {
    type: "SL" | "DL"
    code: string
    title: string
    source?: "HARDCODE" | "AI_DB"
}


export interface SinglePageResult {
    success: boolean
    data?: any
    error?: string
}
//


export async function analyzeSinglePage(
    fileUrl: string,

    pageNumber: number,

    pageText: string = ""
): Promise<SinglePageResult> {
    // مدل AI_MODEL باید قبلاً در فایل شما تعریف شده باشد

    try {
        console.log(
            `📡 Analyzing Bank Statement directly with AI (Conditional Logic new code)...`
        )

        // 1. دانلود فایل

        const fileRes = await fetch(fileUrl, { cache: "no-store" })

        if (!fileRes.ok) throw new Error("دانلود فایل ناموفق بود")

        const fileBuffer = await fileRes.arrayBuffer()

        const base64Data = Buffer.from(fileBuffer).toString("base64")

        const mimeType = fileUrl.toLowerCase().endsWith(".pdf")
            ? "application/pdf"
            : "image/jpeg"

        // 2. ارسال به هوش مصنوعی با دستورالعمل شرطی و مقتدر

        const aiResponse = await withRetry(
            async () => {
                return await arvanClient.chat.completions.create({
                    model: AI_MODEL,

                    messages: [
                        {
                            role: "system",

                            content: `You are an expert Bank Statement Auditor and Data Extractor for Persian Documents.

           

            YOUR TASK: Extract ALL transactions from the table and header information.



            CRITICAL COLUMN AUTHORITY RULES:

           

            1. **COLUMN CHECK (CONDITIONAL LOGIC):**

               a. **IF** you see separate columns named "بدهکار" (Debit) AND "بستانکار" (Credit):

                  - Use them strictly. Put amount from "بدهکار" into 'withdrawal' and "بستانکار" into 'deposit'.

               b. **IF** you see only ONE amount column (e.g., "مبلغ تراکنش"):

                  - Amounts with a MINUS sign (-) must be put into 'withdrawal'.

                  - Amounts without a minus sign (positive) must be put into 'deposit'.

           

            2. **VETO RULE (مانده):** You MUST ignore the "مانده" (Balance) column. Do NOT extract its value as a transaction amount under any circumstance.

           

            3. **HANDWRITING & METADATA:** Look closely for handwritten notes (متن‌های دست‌نویس) and faint text (e.g., payer/payee names or transfer reasons). You MUST append any such found text to the 'description' field.

           

            4. **Data Quality:** Extract "شماره سند/پیگیری" as tracking_code. Remove all separators (commas, dots, etc.) from numbers. Ensure no transaction amount is 0 unless the row is truly empty.

          CRITICAL NEW RULE (HANDWRITING):
- Look specifically for HANDWRITTEN notes on the statement row (usually describing the nature of transaction).
- Extract this text into a separate field called "handwritten_text".
- Set "is_handwritten": true if such text exists.

            OUTPUT JSON FORMAT:

            {

              "header": { "account_number": "string (digits only)", "owner_name": "string" },

              "transactions": [

                {

                 "date": "YYYY/MM/DD (Extract exactly as printed on the doc. If it is Jalali e.g. 1403/09/29, keep it as 1403. Do NOT convert year to Gregorian)",

                  "time": "HH:MM",

                  "description": "string (full description + appended handwritten text)",
                  "handwritten_text": "string (extracted handwriting)", 
                  "is_handwritten": boolean,

                  "tracking_code": "string (from 'شماره سند/پیگیری', digits only)",

                  "withdrawal": number (amount from Bedekhar column, or negative amount from single column),

                  "deposit": number (amount from Bestankar column, or positive amount from single column)

                }

              ]

            }`
                        },

                        {
                            role: "user",

                            content: [
                                {
                                    type: "text",
                                    text: "Extract table data accurately. Trust the column position and the conditional logic."
                                },

                               {
                    type: "image_url",
                    // اصلاح شده: به جای imageUrl باید از image_url (با underscore) استفاده کنید
                    image_url: { 
                        url: `data:${mimeType};base64,${base64Data}` 
                    }
                }
                            ]
                        }
                    ],

                    response_format: { type: "json_object" },

                    temperature: 0
                })
            },
            2,
            2000
        )

        const content = aiResponse.choices[0].message.content as string
        const aiJson = JSON.parse(content || "{}")

        if (!aiJson.transactions) {
            throw new Error("AI could not extract transactions structure.")
        }

        // 3. پردازش هدر و تشخیص بانک میزبان

        const headerFromAI = aiJson.header || {}

        const extractedAccNum = headerFromAI.account_number
            ? headerFromAI.account_number.replace(/[^0-9]/g, "")
            : ""

        console.log(`🔍 AI Detected Header Account: ${extractedAccNum}`)

        // تشخیص بانک میزبان (نیاز به detectBankInfoByNumber در bankIntelligence.ts)

        let bankDetails = detectBankInfoByNumber(extractedAccNum)

        if (bankDetails.dlCode !== "200001") {
            console.log(
                `🎯 Host Bank Resolved: ${bankDetails.bankName} (DL: ${bankDetails.dlCode})`
            )
        } else {
            console.warn(`⚠️ Host Bank NOT resolved from header: ${extractedAccNum}`)
        }

        const rawTransactions = aiJson.transactions || []

        console.log(`✅ AI Extracted ${rawTransactions.length} items.`)

        // 4. حلقه غنی‌سازی (فقط از خروجی AI استفاده می‌کند)

        const enrichedTransactions = await Promise.all(
            rawTransactions.map(async (tx: any) => {
                // ادغام دست‌نویس با شرح (دست‌نویس اولویت دارد و اول می‌آید)
                let fullDescription = tx.description || ""
                if (tx.is_handwritten && tx.handwritten_text) {
                    fullDescription = `${tx.handwritten_text} - ${fullDescription}`
                }

                // منطق تعیین نوع و مبلغ دقیق

                let type: "deposit" | "withdrawal" = "withdrawal"

                let amount = 0

                // چون AI حالا تمام حالت‌ها را در دو فیلد deposit و withdrawal جمع‌آوری کرده، فقط کافی است یکی را انتخاب کنیم

                if (tx.deposit && Number(tx.deposit) > 0) {
                    type = "deposit"

                    amount = Number(tx.deposit)
                } else if (tx.withdrawal && Number(tx.withdrawal) > 0) {
                    type = "withdrawal"

                    // نکته: اگر خروجی AI منفی بود (برای ستون تک‌مقداری)، اینجا آن را مثبت می‌کنیم

                    amount = Math.abs(Number(tx.withdrawal))
                }

                const safeDate = toEnglishDigits(tx.date)

                const safeTrack = toEnglishDigits(tx.tracking_code)

                const currentTx = {
                    date: safeDate,

                    time: tx.time || "00:00",

                    type: type,

                    amount: amount,

                    description: fullDescription,

                    partyName: "نامشخص",

                    tracking_code: safeTrack,

                    dl_code: null as string | null,

                    dl_type: null as number | null,

                    sl_code: null as string | null,

                    ai_verification_status: "pending"
                }

                // الف: قوانین هوشمند

                // الف: قوانین هوشمند (شامل قوانین ثابت و هوش مصنوعی دیتابیس)
                const smartMatch = await findSmartRule(
                    tx.description,
                    currentTx.partyName || ""
                )

                if (smartMatch) {
                    // تعیین کد معین یا تفصیلی بر اساس نوع بازگشتی
                    if (smartMatch.type === "DL") {
                        currentTx.dl_code = smartMatch.code
                    } else if (smartMatch.type === "SL") {
                        currentTx.sl_code = smartMatch.code
                    }

                    currentTx.partyName = smartMatch.title

                    // ✅ تغییر مهم: وضعیت را "verified" می‌زنیم تا در پنل سبز شود
                    currentTx.ai_verification_status = "verified"

                    // چون قانون هوشمند پیدا شد، دیگر جستجوهای بعدی را انجام نده و برگرد
                    return currentTx
                }
                // ب: استخراج نام

                const extractedName = await extractNameFromDesc(tx.description);

                if (extractedName) {
                    currentTx.partyName = extractedName;
                }

                // ج: جستجوی در راهکاران

                if (currentTx.partyName !== "نامشخص") {
                    try {
                        const matchedEntity = await findAccountCode(currentTx.partyName)

                        if (matchedEntity && matchedEntity.dlCode) {
                            currentTx.dl_code = matchedEntity.dlCode

                            currentTx.dl_type = matchedEntity.dlType || null

                            currentTx.partyName = matchedEntity.foundName
                        }
                    } catch (e) {
                        console.error(`Search failed for ${currentTx.partyName}`, e)
                    }
                }

                return currentTx
            })
        )

        return {
            success: true,

            data: {
                header_info: { ...headerFromAI, number: extractedAccNum },

                bank_details: bankDetails,

                transactions: enrichedTransactions
            }
        }
    } catch (e: any) {
        console.error("AI Bridge Failed:", e)

        return { success: false, error: e.message }
    }
}




export async function analyzeInvoice(fileUrl: string) {
    try {
        const fileRes = await fetch(fileUrl, { cache: "no-store" })
        if (!fileRes.ok) throw new Error("دانلود فایل ناموفق بود")

        const fileBuffer = await fileRes.arrayBuffer()
        const base64Data = Buffer.from(fileBuffer).toString("base64")
        const mimeType = fileUrl.toLowerCase().endsWith(".pdf")
            ? "application/pdf"
            : "image/jpeg"
        //net error
        const response = await openai.chat.completions.create({
            model: "openai/gpt-5-mini", // مدل مناسب و سریع
            messages: [
                {
                    role: "system",
                    content:
                        "You are an expert accountant AI. Extract the 'Total Amount' (مبلغ قابل پرداخت/جمع کل) and 'Seller Name' (فروشنده) from this invoice image/pdf. Return JSON only."
                },
                {
                    role: "user",
                    content: [
                        {
                            type: "text",
                            text: `Extract data. Return JSON: { "total_amount": 123000, "seller_name": "string", "invoice_date": "YYYY/MM/DD" }. Ignore commas in numbers.`
                        },
                       {
                    type: "image_url",
                    // اصلاح شده: به جای imageUrl باید از image_url (با underscore) استفاده کنید
                    image_url: { 
                        url: `data:${mimeType};base64,${base64Data}` 
                    }
                }
                    ]
                }
            ],
            response_format: { type: "json_object" }
        })

        const content = response.choices[0].message.content as string
        const data = JSON.parse(content || "{}")

        return { success: true, data }
    } catch (error: any) {
        console.error("Invoice OCR Error:", error)
        return { success: false, error: error.message }
    }
}


export async function extractNameFromDesc(desc: string): Promise<string | null> {
    if (!desc) return null;
    const keywords = [
        "فرستنده:",
        "گیرنده:",
        "به نام",
        "شرکت",
        "فروشگاه",
        "آقای",
        "خانم",
        "در وجه"
    ]
    for (const key of keywords) {
        if (desc.includes(key)) {
            const parts = desc.split(key)
            if (parts.length > 1) {
                let nameCandidate = parts[1].trim().split(" ").slice(0, 5).join(" ")
                nameCandidate = nameCandidate.split(/[\-\/]/)[0].trim()
                if (nameCandidate.length > 2) return nameCandidate
            }
        }
    }
    return null
}

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)
export async function batchMatchAccountsAI(
    transactions: { id: string; description: string; partyName: string; amount: number; type: string }[],
    workspaceId: string
): Promise<Record<string, SmartRuleResult>> {
    try {
        if (transactions.length === 0) return {};

        // ۱. استخراج کلمات کلیدی برای جستجو در دیتابیس
        // نام طرف حساب‌ها را جمع‌آوری می‌کنیم تا فقط حساب‌های مرتبط را از دیتابیس بگیریم
        const searchTerms = transactions
            .map(t => t.partyName)
            .filter(name => name && name !== "نامشخص" && name.length > 2);

        let accountsList = "";

        if (searchTerms.length > 0) {
            // ساخت فیلتر برای Supabase (جستجوی مشابهت در عنوان حساب‌ها)
            const orFilter = searchTerms.map(term => `title.ilike.%${term}%`).join(',');

            const { data: accounts, error } = await supabase
                .from("rahkaran_accounts")
                .select("code, title, account_type")
                .or(orFilter) // فقط حساب‌هایی که نامشان شبیه طرف حساب‌های ماست
                .limit(5); // محدود کردن برای جلوگیری از سنگین شدن پرامپت

            if (accounts && accounts.length > 0) {
                accountsList = accounts.map(a => 
                    `[${a.code}] ${a.title} (${a.account_type})`
                ).join("\n");
            }
        }

        // ۲. اگر هیچ موردی پیدا نشد، چند حساب پیش‌فرض مهم را بفرست تا هوش مصنوعی کاملا خالی نماند
        if (!accountsList) {
            accountsList = "[111005] موجودی بانک ریالی\n[621105] هزینه کارمزد بانکی\n[211002] سایر حساب های پرداختنی";
        }

        // ۳. آماده‌سازی لیست تراکنش‌ها
        const txList = transactions.map(t =>
            `ID: ${t.id} | Desc: ${t.description} | Name: ${t.partyName} | Type: ${t.type}`
        ).join("\n");

        // ۴. فراخوانی هوش مصنوعی با حجم داده بسیار کمتر
        const response = await openai.chat.completions.create({
            model: AI_MODEL,
            messages: [
                {
                    role: "system",
                    content: `You are a professional accountant. Match each transaction to the best provided Account Code. 
                    Priority: 
                    1. If it's a Project name, use the corresponding code.
                    2. If it's a Bank Fee, use 621105.
                    Return JSON where keys are Transaction IDs.`
                },
                {
                    role: "user",
                    content: `CANDIDATE ACCOUNTS FROM DATABASE:\n${accountsList}\n\nTRANSACTIONS TO MATCH:\n${txList}`
                }
            ],
            response_format: { type: "json_object" },
            temperature: 0
        });

        const content = response.choices[0].message.content as string;
        return JSON.parse(content || "{}");

    } catch (e) {
        console.error("❌ Optimized Batch AI Matching Failed:", e);
        return {};
    }
}


// اضافه کردن به انتهای فایل ai-service.ts
// export async function batchMatchTransactionsAI(transactions: any[], mode: string) {
//     try {
//         // ۱. دریافت لیست حساب‌ها از دیتابیس برای راهنمایی AI
//         const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
//         const { data: accounts } = await supabase.from("rahkaran_accounts").select("code, title");
//         const accountsList = accounts?.map(a => `[${a.code}] ${a.title}`).join("\n") || "";

//         // ۲. آماده‌سازی لیست تراکنش‌ها
//         const txList = transactions.map(t =>
//             `ID: ${t.id} | Desc: ${t.description} | Name: ${t.partyName}`
//         ).join("\n");

//         const response = await openai.chat.completions.create({
//             model: "openai/gpt-4o-mini", // برای سرعت بالا حتما از Flash استفاده کنید
//             messages: [
//                 {
//                     role: "system",
//                     content: `You are a professional accountant. For each transaction:
//                 1. Match it to the best Account Code.
//                 2. Write a professional, concise Persian description (humanized) for a bank voucher.
//                 Example of humanized desc: "واریز وجه بابت قرارداد فاز ۲ - شرکت آوند"
//                Return ONLY a JSON object:
//             { "ID": { "code": "string", "title": "string", "humanDesc": "string", "isFee": boolean } }`
//                 },
//                 {
//                     role: "user",
//                     content: `ACCOUNTS:\n${accountsList}\n\nTRANSACTIONS:\n${txList}`
//                 }
//             ],
//             response_format: { type: "json_object" }
//         });

//         return JSON.parse(response.choices[0].message.content as string);
//     } catch (error) {
//         console.error("Batch AI Error:", error);
//         return {};
//     }
// }



export async function batchMatchTransactionsAI(transactions: any[], mode: string) {
    try {
        const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
        
        // ۱. استخراج نام‌های طرف حساب برای جستجوی هدفمند
        const partyNames = transactions.map(t => t.partyName).filter(name => name && name !== "نامشخص");
        
        // ۲. کوئری هوشمند به Supabase: فقط حساب‌هایی را بیار که نامشان شبیه طرف حساب‌های ماست
        // این کار حجم داده را ۹۰٪ کاهش می‌دهد
        let accountsList = "";
        if (partyNames.length > 0) {
            const searchFilters = partyNames.map(name => `title.ilike.%${name}%`).join(',');
            const { data: matchedAccounts } = await supabase
                .from("rahkaran_accounts")
                .select("code, title")
                .or(searchFilters) // فقط موارد مشابه را پیدا می‌کند
                .limit(5); 

            accountsList = matchedAccounts?.map(a => `[${a.code}] ${a.title}`).join("\n") || "";
        }

        // اگر هیچ مشابهی پیدا نشد، چند حساب عمومی (مثل هزینه‌های بانکی) را به عنوان راهنما بفرست
        if (!accountsList) {
            accountsList = "111005 - موجودی بانک\n621105 - هزینه کارمزد بانکی\n211002 - سایر حساب های پرداختنی";
        }

        // ۳. آماده‌سازی لیست تراکنش‌ها
        const txList = transactions.map(t =>
            `ID: ${t.id} | Desc: ${t.description} | Name: ${t.partyName}`
        ).join("\n");

        // ۴. ارسال به OpenAI (حالا با حجم بسیار کمتر و سرعت بسیار بالاتر)
        const response = await openai.chat.completions.create({
           model: "openai/gpt-4o-mini",
            messages: [
                {
                    role: "system",
                    content: "You are an expert accountant. Match transactions to the provided Account Codes. If no exact match, use the most logical general code.Return the results in json format."
                },
                {
                    role: "user",
                    content: `CANDIDATE ACCOUNTS:\n${accountsList}\n\nTRANSACTIONS TO PROCESS:\n${txList}`
                }
            ],
            response_format: { type: "json_object" }
        });

        return JSON.parse(response.choices[0].message.content as string);
    } catch (error) {
        console.error("❌ Optimized Batch AI Error:", error);
        return {};
    }
}