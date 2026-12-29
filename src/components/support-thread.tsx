export const supportStatus = { open: "Yanıt bekliyor", in_progress: "İlgileniliyor", resolved: "Çözüldü" };

export function SupportThread({ messages, time }: {
  messages: { id: string; body: string; at: Date; author: string }[]; time: Intl.DateTimeFormat;
}) {
  if (!messages.length) return null;
  return <ol className="support-thread">{messages.map((message) => <li key={message.id}>
    <p className="whitespace-pre-wrap">{message.body}</p><small>{message.author} · {time.format(message.at)}</small>
  </li>)}</ol>;
}
