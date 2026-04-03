import { tool } from 'ai';
import { z } from 'zod';

// 定义 getCurrentTime 工具
export const getCurrentTime = tool({
  description: '获取当前的时间，格式为 YYYY-MM-DD HH:mm:ss',
  inputSchema: z.object({}), // 无需参数
  execute: async () => {
  const now = new Date(); // 或从 API 获取更精确时间
    return {
      time: now.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZone: 'Asia/Shanghai'
      })
    };
  },
}); 