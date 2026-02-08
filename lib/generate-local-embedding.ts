import { pipeline } from "@xenova/transformers"
import { env } from '@xenova/transformers';

// این تنظیمات باعث می‌شود کتابخانه دنبال فایل‌های اضافی در مسیرهای اشتباه نگردد
env.allowLocalModels = true;
env.useBrowserCache = false;
env.allowRemoteModels = true;



export async function generateLocalEmbedding(content: string) {
  const generateEmbedding = await pipeline(
    "feature-extraction",
    "Xenova/all-MiniLM-L6-v2"
  )

  const output = await generateEmbedding(content, {
    pooling: "mean",
    normalize: true
  })

  const embedding = Array.from(output.data)

  return embedding
}
