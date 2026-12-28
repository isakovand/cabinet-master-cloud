export function createEventElement(initial = {}) {
  const listeners = new Map();
  return {
    value: "", checked: false, disabled: false, indeterminate: false, hidden: false,
    dataset: {}, ...initial,
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    dispatch(type, overrides = {}) {
      const event = {
        type, currentTarget: this, target: this,
        preventDefault() { this.defaultPrevented = true; },
        ...overrides
      };
      for (const handler of listeners.get(type) || []) handler(event);
      return event;
    }
  };
}

export function createElementGroup(children = []) {
  return {
    children,
    querySelectorAll() { return children; }
  };
}
