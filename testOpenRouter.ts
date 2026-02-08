import { OpenRouter } from "@openrouter/sdk";

async function testOpenRouter() {
  try {
    const openRouter = new OpenRouter({
      apiKey: process.env.OPENROUTER_API_KEY!
    });

    const response = await openRouter.chat.send({
      model: "google/gemini-2.5-pro",
      messages: [
        {
          role: "system",
          content: "You are a helpful assistant."
        },
        {
          role: "user",
          content: "Hello! Just testing if I can reach OpenRouter."
        }
      ],
      temperature: 0
    });

    console.log("✅ OpenRouter Response:", response.choices[0].message.content);
  } catch (err: any) {
    console.error("❌ OpenRouter Test Failed:", err.message);
  }
}

testOpenRouter();
