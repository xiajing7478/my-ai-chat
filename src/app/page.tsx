'use client';

import { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { PromptRole, SYSTEM_PROMPTS } from '@/lib/prompts'
type Message = {
  role: 'user' | 'assistant';
  content: string;
};

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [role, setRole] = useState<PromptRole>('default');
  const [userName, setUserName] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const name = localStorage.getItem('userName');
    if (name) {
      setUserName(name);
    }
  }, []);


  const handleSetName = (name: string) => {
    setUserName(name);
    localStorage.setItem('userName', name);
  };

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage: Message = { role: 'user', content: input.trim() };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    setMessages(prev => [...prev, { role: 'assistant', content: '' }]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: newMessages, role, userName }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || '请求失败');
      }
      if (!res.body) throw new Error('请求失败');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setMessages(prev => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: 'assistant',
            content: updated[updated.length - 1].content + chunk,
          };
          return updated;
        });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : '请求出错';
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: 'assistant',
          content: `⚠️ ${errMsg}`,
        };
        return updated;
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-screen bg-zinc-50 dark:bg-zinc-950">
      {/* Header */}
      <header className="flex items-center justify-center h-14 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          DeepSeek AI 对话
        </h1>
      </header>

      {/* 👇 新增：输入用户名 */}
      {!userName ? (
        <div className="mb-4">
          <input
            type="text"
            placeholder="请输入你的名字"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                handleSetName(e.currentTarget.value.trim());
              }
            }}
            className="border p-2 rounded mr-2"
          />
          <button
            onClick={() => {
              const input = document.querySelector('input[placeholder="请输入你的名字"]') as HTMLInputElement;
              if (input?.value.trim()) handleSetName(input.value.trim());
            }}
            className="bg-blue-500 text-white px-3 py-2 rounded"
          >
            确认
          </button>
        </div>
      ) : (
        <div className="mb-2 text-green-600">你好，{userName}！</div>
      )}

      {/* 角色选择器 */}
      <div className="mb-4 flex gap-2">
        {Object.keys(SYSTEM_PROMPTS).map((key) => (
          <button
            key={key}
            onClick={() => setRole(key as PromptRole)}
            className={`px-3 py-1 rounded ${
              role === key ? 'bg-blue-500 text-white' : 'bg-gray-200'
            }`}
          >
            {key === 'default' ? '通用' : key === 'frontend' ? '前端专家' : '文案'}
          </button>
        ))}
      </div>

      {/* Messages */}
      <main className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-2xl mx-auto space-y-4">
          {messages.length === 0 && (
            <p className="text-center text-zinc-400 dark:text-zinc-500 mt-20">
              发送消息开始与 AI 对话
            </p>
          )}
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-white text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700'
                }`}
              >
                {msg.content || (
                  <span className="animate-pulse text-zinc-400">▍</span>
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </main>



      {/* Input */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-4 shrink-0">
        <div className="max-w-2xl mx-auto flex gap-2 items-end">
          <textarea
            className="flex-1 resize-none rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-500 min-h-12 max-h-40"
            rows={1}
            placeholder="输入消息… (Enter 发送，Shift+Enter 换行)"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
          />
          <button
            onClick={sendMessage}
            disabled={loading || !input.trim()}
            className="h-12 px-5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:bg-zinc-700 dark:hover:bg-zinc-300 disabled:opacity-40 transition-colors"
          >
            {loading ? '…' : '发送'}
          </button>
        </div>
      </footer>
    </div>
  );
}


