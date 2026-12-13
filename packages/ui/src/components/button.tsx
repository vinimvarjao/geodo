import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cn } from "../cn";

export const buttonVariants = cva(
  "inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-full px-5 font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-action text-on-action hover:bg-action-hover",
        accent: "bg-accent text-on-accent hover:brightness-95",
        soft: "bg-action-soft text-on-action-soft hover:brightness-95",
        ghost: "text-fg hover:bg-sunken",
        danger: "bg-danger text-on-danger hover:brightness-95",
      },
      size: {
        md: "text-base",
        lg: "min-h-14 px-7 text-lg",
        icon: "px-0",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  ref?: Ref<HTMLButtonElement>;
}

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
