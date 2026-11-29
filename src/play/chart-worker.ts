import { charted } from './chart-answer.ts';

self.onmessage = (e: MessageEvent<{ name: string }>) => {
  const { reply, transfer } = charted(e.data.name);
  self.postMessage(reply, { transfer });
};
