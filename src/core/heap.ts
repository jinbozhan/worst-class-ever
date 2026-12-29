/** 最小堆优先队列。 */
export class MinHeap<T> {
  private readonly items: { value: T; key: number }[] = [];

  push(value: T, key: number): void {
    const { items } = this;
    let i = items.length;
    const item = { value, key };
    items.push(item);
    while (i > 0) {
      const p = (i - 1) >> 1;
      const parent = items[p];
      if (!parent || parent.key <= key) break;
      items[i] = parent;
      i = p;
    }
    items[i] = item;
  }

  pop(): T | undefined {
    const { items } = this;
    const top = items[0];
    const last = items.pop();
    if (!top || !last || items.length === 0) return top?.value;
    let i = 0;
    for (;;) {
      const left = items[2 * i + 1];
      const right = items[2 * i + 2];
      const useRight = right !== undefined && left !== undefined && right.key < left.key;
      const child = useRight ? right : left;
      if (!child || child.key >= last.key) break;
      items[i] = child;
      i = 2 * i + (useRight ? 2 : 1);
    }
    items[i] = last;
    return top.value;
  }
}
