const stack: (() => void)[] = []
export const modalStack = {
  push(close: () => void) {
    stack.push(close)
    return () => {
      const i = stack.lastIndexOf(close)
      if (i >= 0) stack.splice(i, 1)
    }
  },
  size: () => stack.length,
  closeTop: () => stack[stack.length - 1]?.(),
}
