import { store } from '../store';
import { updatePrice } from '../store/marketSlice';

interface Trade {
  s: string;   // symbol
  p: number;   // price
  t: number;   // timestamp
  v: number;   // volume
}

interface FinnhubMessage {
  type: 'trade' | 'ping';
  data?: Trade[];
}

const RECONNECT_DELAY_MS = 3000;
const API_KEY = process.env.FINNHUB_API_KEY ?? '';

export class FinnhubWebSocket {
  private ws: WebSocket | null = null;
  private subscribedSymbols = new Set<string>();
  private isConnected = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  connect(): void {
    if (this.ws) return;

    this.ws = new WebSocket(`wss://ws.finnhub.io?token=${API_KEY}`);

    this.ws.onopen = () => {
      this.isConnected = true;
      // Re-subscribe to all symbols after reconnect
      this.subscribedSymbols.forEach(sym => this.sendSubscribe(sym));
    };

    this.ws.onmessage = (event: MessageEvent) => {
      const msg: FinnhubMessage = JSON.parse(event.data as string);
      if (msg.type === 'trade' && msg.data) {
        msg.data.forEach(trade => {
          store.dispatch(updatePrice({ symbol: trade.s, price: trade.p, timestamp: trade.t }));
        });
      }
    };

    this.ws.onerror = () => {
      this.isConnected = false;
    };

    this.ws.onclose = () => {
      this.isConnected = false;
      this.ws = null;
      this.scheduleReconnect();
    };
  }

  subscribe(symbol: string): void {
    this.subscribedSymbols.add(symbol);
    if (this.isConnected) this.sendSubscribe(symbol);
  }

  unsubscribe(symbol: string): void {
    this.subscribedSymbols.delete(symbol);
    if (this.isConnected) {
      this.ws?.send(JSON.stringify({ type: 'unsubscribe', symbol }));
    }
  }

  disconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }

  private sendSubscribe(symbol: string): void {
    this.ws?.send(JSON.stringify({ type: 'subscribe', symbol }));
  }

  private scheduleReconnect(): void {
    this.reconnectTimer = setTimeout(() => this.connect(), RECONNECT_DELAY_MS);
  }
}

export const finnhubWS = new FinnhubWebSocket();
