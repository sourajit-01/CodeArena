import { cn } from "@/lib/utils";

export function Button({
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button">) {
  return <button className={cn("button", className)} type={type} {...props} />;
}
