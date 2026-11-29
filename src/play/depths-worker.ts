import { depthAnswers, type DepthAsk } from './depths-answer.ts';

const answer = depthAnswers();
self.onmessage = (e: MessageEvent<DepthAsk>) => {
  const { reply, transfer } = answer(e.data);
  self.postMessage(reply, { transfer });
};
