const paths = {local:'./synth.js',expressive:'./expressive-worker.js'};

export class SpeechWorkers {
  #worker;
  #engine;
  #job;
  #sequence = 0;

  stop() {
    if (this.#job) this.#job(new DOMException('Обработка остановлена.','AbortError'));
    else this.#dispose();
  }

  #dispose() {
    this.#worker?.terminate();
    this.#worker = undefined;
    this.#engine = undefined;
  }

  select(engine) {
    if (this.#engine !== engine) this.stop();
  }

  async run(engine,payload,{signal,onProgress} = {}) {
    if (signal?.aborted) throw signal.reason;
    if (this.#job) throw new Error('Дождись завершения текущей обработки.');
    this.select(engine);
    try {
      if (!this.#worker) {
        this.#worker = new Worker(new URL(paths[engine],import.meta.url),{type:'module'});
        this.#engine = engine;
      }
      const worker = this.#worker;
      const id = ++this.#sequence;
      return await new Promise((resolve,reject) => {
        const onAbort = () => finish(signal.reason);
        const onError = event => {
          event.preventDefault?.();
          finish(new Error('Браузер остановил движок. Возможно, не хватило памяти.'));
        };
        const onMessage = ({data}) => {
          if (data?.id !== id) return;
          if (data.stage) {
            onProgress?.(data);
          } else if (data.error) {
            finish(new Error(data.error));
          } else {
            finish(null,data);
          }
        };
        const finish = (error,data) => {
          worker.removeEventListener('message',onMessage);
          worker.removeEventListener('error',onError);
          worker.removeEventListener('messageerror',onError);
          signal?.removeEventListener('abort',onAbort);
          this.#job = undefined;
          if (error) reject(error);
          else resolve(data);
        };
        this.#job = finish;
        worker.addEventListener('message',onMessage);
        worker.addEventListener('error',onError);
        worker.addEventListener('messageerror',onError);
        signal?.addEventListener('abort',onAbort,{once:true});
        try {
          worker.postMessage({...payload,id},payload.audio ? [payload.audio.buffer] : []);
        } catch {
          onError();
        }
      });
    } catch (error) {
      this.#dispose();
      throw error;
    }
  }
}

export const fragmentLimitMs = 45_000;

export function timeoutSignal(milliseconds,message) {
  const controller = new AbortController();
  let timer;
  const clear = () => clearTimeout(timer);
  const reset = (delay = milliseconds, reason = message) => {
    clear();
    timer = setTimeout(() => controller.abort(new DOMException(reason,'TimeoutError')),delay);
  };
  reset();
  return {signal:controller.signal,clear,reset};
}

export function combineSignals(...signals) {
  if (AbortSignal.any) return AbortSignal.any(signals);
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener('abort',() => controller.abort(signal.reason),{once:true});
  }
  return controller.signal;
}
