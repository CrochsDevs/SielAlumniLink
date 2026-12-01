import { useLayoutEffect, useRef } from 'react';

function fitTextarea(element) {
  if (!element) return;
  element.style.height = 'auto';
  const borders = element.offsetHeight - element.clientHeight;
  element.style.height = `${element.scrollHeight + borders}px`;
}

export default function AutoGrowTextarea({ value, rows = 1, ...props }) {
  const field = useRef(null);
  useLayoutEffect(() => { fitTextarea(field.current); }, [value]);
  useLayoutEffect(() => {
    const element = field.current;
    let width = element.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const nextWidth = element.getBoundingClientRect().width;
      if (nextWidth !== width) {
        width = nextWidth;
        fitTextarea(element);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <textarea {...props} ref={field} value={value} rows={rows} />;
}
