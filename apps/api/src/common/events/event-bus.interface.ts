export const EVENT_BUS = Symbol('EVENT_BUS');

export interface IEventBus {
  publish<T extends object>(eventName: string, payload: T): Promise<void>;
  subscribe<T extends object>(
    eventName: string,
    handler: (payload: T) => Promise<void>,
  ): Promise<void>;
}
