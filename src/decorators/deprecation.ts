const warned: Set<string> = new Set();

export function warnDeprecatedOnce(id: string, message: string): void {
  if (warned.has(id)) {
    return;
  }
  warned.add(id);
  console.warn(message);
}

export function resetDecoratorDeprecationForTests(): void {
  warned.clear();
}
