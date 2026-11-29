import { sounder, type Sounding } from './depths-answer.ts';

const answer = sounder();
self.onmessage = (e: MessageEvent<Sounding>) => {
  const { reply, transfer } = answer(e.data);
  self.postMessage(reply, { transfer });
};
