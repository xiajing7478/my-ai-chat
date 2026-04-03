import OpenAI from "openai";
import { SYSTEM_PROMPTS, PromptRole } from '@/lib/prompts';

const openai = new OpenAI({
  baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  apiKey: process.env.QWEN_API_KEY,
});

// OpenAI 格式的工具定义（array）
const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "getCurrentTime",
      description: "获取当前真实时间，当用户询问时间、日期、几点了等问题时必须调用此工具",
      parameters: { type: "object", properties: {} },
    },
  },
];

// 工具执行函数
function executeTool(name: string): string {
  if (name === "getCurrentTime") {
    const now = new Date();
    return JSON.stringify({
      time: now.toLocaleString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "Asia/Shanghai",
      }),
    });
  }
  return JSON.stringify({ error: "unknown tool" });
}

// const SYSTEM_PROMPT = `你是一个友好、专业的中文 AI 助手。
// - 回答简洁清晰，优先使用 Markdown 格式（标题、列表、代码块）
// - 遇到代码问题，先给出可运行的示例，再解释原理
// - 不确定的内容主动说明，不编造信息
// - 始终用中文回复，代码注释可用英文`;

export async function POST(req: Request) {
  const { messages, role, userName } = await req.json();

  const validRole = Object.keys(SYSTEM_PROMPTS).includes(role)
    ? (role as PromptRole)
    : 'default';


  let systemPrompt = SYSTEM_PROMPTS[validRole];
  systemPrompt += `\n\n【工具使用规则】当用户询问当前时间、日期、几点了等问题时，必须调用 getCurrentTime 工具获取准确时间，禁止凭记忆猜测或编造时间。`;
  if (userName) {
      systemPrompt = `
      用户的名字是：${userName}。
      ${systemPrompt}
      在对话开始时，请主动用“你好，${userName}！”打招呼，并在后续对话中自然地使用这个名字。
    `.trim();
  }

  type ChatMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam;
  const messageHistory: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...messages,
  ];

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      try {
        while (true) {
          const stream = await openai.chat.completions.create({
            model: "qwen-turbo",
            messages: messageHistory,
            tools,
            tool_choice: "auto",
            stream: true,
          });

          let fullContent = "";
          let finishReason = "";
          type ToolCallAcc = { index: number; id: string; name: string; arguments: string };
          const toolCallsAcc: Record<number, ToolCallAcc> = {};

          for await (const chunk of stream) {
            const delta = chunk.choices[0]?.delta;
            finishReason = chunk.choices[0]?.finish_reason ?? finishReason;

            if (delta?.content) {
              fullContent += delta.content;
              controller.enqueue(encoder.encode(delta.content));
            }

            if (delta?.tool_calls) {
              for (const tc of delta.tool_calls) {
                if (!toolCallsAcc[tc.index]) {
                  toolCallsAcc[tc.index] = { index: tc.index, id: "", name: "", arguments: "" };
                }
                if (tc.id) toolCallsAcc[tc.index].id += tc.id;
                if (tc.function?.name) toolCallsAcc[tc.index].name += tc.function.name;
                if (tc.function?.arguments) toolCallsAcc[tc.index].arguments += tc.function.arguments;
              }
            }
          }

          if (finishReason === "tool_calls") {
            const toolCalls = Object.values(toolCallsAcc);
            messageHistory.push({
              role: "assistant",
              content: fullContent || null,
              tool_calls: toolCalls.map((tc) => ({
                id: tc.id,
                type: "function" as const,
                function: { name: tc.name, arguments: tc.arguments },
              })),
            });
            for (const tc of toolCalls) {
              messageHistory.push({
                role: "tool",
                tool_call_id: tc.id,
                content: executeTool(tc.name),
              });
            }
            continue;
          }

          break;
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}