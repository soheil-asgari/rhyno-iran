import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

// استفاده از نام دقیق متغیرهای شما
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

console.log("🔍 در حال بررسی متغیرها...");
console.log("آدرس پیدا شد:", supabaseUrl ? "✅" : "❌");
console.log("کلید پیدا شد:", supabaseKey ? "✅" : "❌");

const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
    try {
        console.log("⏳ استعلام از دیتابیس...");
        // تست روی جدول تفصیلی‌ها که در کد rahkaran.ts استفاده شده
        const { data, error } = await supabase.from('detailed_accounts').select('id').limit(1);

        if (error) throw error;

        console.log("✅ اتصال به Supabase برقرار است!");
        console.log("نمونه داده:", data);
    } catch (err) {
        console.error("❌ خطای شبکه یا دیتابیس:");
        console.error(err.message);
    }
}

check();