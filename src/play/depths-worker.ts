import { depthAnswer, type DepthAsk, type Measured } from './depths-answer.ts';

function answering() {
  let waters: Measured | null = null;
  return (e: MessageEvent<DepthAsk>) => {
    const answered = depthAnswer(waters, e.data);
    waters = answered.waters;
    self.postMessage(answered.reply, { transfer: answered.transfer });
  };
}

self.onmessage = answering();
