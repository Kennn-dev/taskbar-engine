import { useRef, type HTMLAttributes } from "react";
import { useLeave } from "./leave";

/** Một `div` mờ dần khi bị gỡ. */
export function Fading(props: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useLeave(ref);
  return <div ref={ref} {...props} />;
}
